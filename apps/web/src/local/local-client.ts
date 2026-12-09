/**
 * Yerel kipin istemci tarafi: colyseus.js `Client` ve `Room` taklitleri.
 *
 * Oyun (menu ve `GameScene`) sunucuyla colyseus.js uzerinden konusuyor ve
 * odadan yalnizca kucuk bir yuzey kullaniyor: `send`, `onMessage`, `onLeave`,
 * `leave`, `roomId`, `sessionId`, `reconnectionToken`. Burada ayni yuzey bir
 * Web Worker'a (`local-room.worker.ts`) bagli: mesajlar ag yerine
 * `postMessage` ile gidip geliyor, oyun kodu farki gormuyor.
 *
 * Yalnizca tek kisilik oda var: katilma, yeniden baglanma ve oda listesi
 * hemen reddediliyor.
 */
import type { Client, Room } from "colyseus.js";
import type { HostInbound, HostOutbound } from "./local-room-host";

type MessageHandler = (message: unknown) => void;
type LeaveHandler = (code: number) => void;

/** Odanin worker'la konustugu uc; testler sahte bir worker veriyor. */
export type LocalRoomWorker = {
  postMessage(message: HostInbound): void;
  terminate(): void;
  onmessage: ((event: { data: HostOutbound }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
};

export class LocalRoom {
  roomId = "";
  sessionId = "";
  /** Bos: yeniden baglanma kaydi hic yazilmiyor (`saveMatchReconnect`). */
  readonly reconnectionToken = "";
  readonly name = "match";
  private readonly handlers = new Map<string | number, Set<MessageHandler>>();
  private readonly leaveHandlers = new Set<LeaveHandler>();
  /** Odaya katilmadan ve dinleyiciler kurulmadan gelen mesajlar, sirasiyla. */
  private buffered: Array<{ type: string | number; message?: unknown }> | undefined = [];
  private closedCode: number | undefined;
  private leaveWaiters: Array<(code: number) => void> = [];

  constructor(private readonly worker: LocalRoomWorker) {}

  send(type: string | number, message?: unknown) {
    if (this.closedCode !== undefined) return;
    this.worker.postMessage({ kind: "send", type, message });
  }

  onMessage(type: string | number, handler: MessageHandler) {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, set = new Set());
    set.add(handler);
    return () => { set!.delete(handler); };
  }

  onLeave(handler: LeaveHandler) {
    this.leaveHandlers.add(handler);
    return () => { this.leaveHandlers.delete(handler); };
  }

  /** Oyuncu menuye donuyor: oda kapanir, worker sonlanir. */
  leave(consented = true): Promise<number> {
    if (this.closedCode !== undefined) return Promise.resolve(this.closedCode);
    return new Promise((resolve) => {
      this.leaveWaiters.push(resolve);
      this.worker.postMessage({ kind: "leave", consented });
    });
  }

  removeAllListeners() {
    this.handlers.clear();
    this.leaveHandlers.clear();
  }

  /** Worker'dan gelen mesaj. Katilmadan once gelenler bekletiliyor. */
  receive(type: string | number, message: unknown) {
    if (this.buffered) {
      this.buffered.push({ type, message });
      return;
    }
    this.dispatch(type, message);
  }

  /**
   * Bekleyenleri teslim eder. Oda `create`in sozunden sonra, ayri bir gorevde
   * cagriliyor: oyun dinleyicilerini sozun devaminda kuruyor ve `onJoin`
   * sirasinda giden mesajlar (harita, ilk durum) kaybolmamali. O ana kadar
   * gelen her mesaj da araya girmesin diye kuyruga ekleniyor.
   */
  flush() {
    const pending = this.buffered;
    this.buffered = undefined;
    for (const entry of pending ?? []) this.dispatch(entry.type, entry.message);
  }

  close(code: number) {
    if (this.closedCode !== undefined) return;
    this.flush();
    this.closedCode = code;
    this.worker.terminate();
    for (const handler of [...this.leaveHandlers]) handler(code);
    for (const resolve of this.leaveWaiters.splice(0)) resolve(code);
  }

  private dispatch(type: string | number, message: unknown) {
    for (const handler of [...(this.handlers.get(type) ?? [])]) handler(message);
  }
}

export class LocalClient {
  constructor(private readonly createWorker: () => LocalRoomWorker) {}

  /** Tek kisilik odayi cihazda kurar. Oda adi yok sayiliyor: tek oda turu var. */
  create(_roomName: string, options: Record<string, unknown> = {}): Promise<Room> {
    const worker = this.createWorker();
    const room = new LocalRoom(worker);
    return new Promise((resolve, reject) => {
      let joined = false;
      worker.onmessage = ({ data }) => {
        if (data.kind === "message") {
          room.receive(data.type, data.message);
        } else if (data.kind === "joined") {
          joined = true;
          room.roomId = data.roomId;
          room.sessionId = data.sessionId;
          resolve(room as unknown as Room);
          setTimeout(() => room.flush(), 0);
        } else if (data.kind === "error") {
          if (!joined) reject(new Error(data.message));
          else console.error(data.message);
        } else if (data.kind === "closed") {
          if (!joined) reject(new Error("local room closed"));
          room.close(data.code);
        }
      };
      worker.onerror = (event) => {
        const error = new Error(event.message || "local room worker failed");
        if (!joined) reject(error);
        else room.close(4002);
      };
      worker.postMessage({ kind: "create", options: JSON.parse(JSON.stringify(options)) });
    });
  }

  joinById(): Promise<Room> {
    return Promise.reject(new Error("local mode: online rooms are not available"));
  }

  join(): Promise<Room> {
    return this.joinById();
  }

  joinOrCreate(roomName: string, options?: Record<string, unknown>): Promise<Room> {
    return this.create(roomName, options);
  }

  reconnect(): Promise<Room> {
    return Promise.reject(new Error("local mode: reconnection is not available"));
  }

  getAvailableRooms() {
    return Promise.resolve([]);
  }
}

/** Gercek worker ile yerel istemci (yalnizca `boot-local.ts`). */
export function createLocalClient(): Client {
  const client = new LocalClient(() => new Worker(new URL("./local-room.worker.ts", import.meta.url), { type: "module" }) as unknown as LocalRoomWorker);
  return client as unknown as Client;
}

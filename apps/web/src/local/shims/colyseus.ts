/**
 * Yerel kipte `colyseus` (sunucu paketi) yerine gecen taklit.
 *
 * `MatchRoom` Colyseus'un `Room` sinifindan turuyor. Telefonda sunucu yok:
 * oda bir Web Worker'da calisiyor ve Colyseus'un ag, eslestirme ve durum
 * eslemesi katmanlarina ihtiyac duymuyor. Burada yalnizca odanin gercekten
 * kullandigi yuzey var (mesaj kaydi, yayin, simulasyon araligi, saat, durum,
 * kapanis); geri kalan cagrilar zararsiz bos islemler.
 *
 * Vite yerel kipte `colyseus` ice aktarimini buraya yonlendiriyor
 * (`apps/web/local-room-aliases.mjs`). Web derlemesi bu dosyayi icermiyor.
 */

/** Odanin istemcisi: tek oyuncu, worker icindeki sahte baglanti. */
export type LocalRoomClient = {
  sessionId: string;
  id: string;
  /** `getClientBufferedAmount` soket tamponunu okuyor; yerelde tampon yok. */
  ref: { bufferedAmount: number };
  send(type: string | number, message?: unknown): void;
  leave(code?: number): void;
};

/** Simulasyon zamanlayicisi; testler elle surebilsin diye degistirilebilir. */
export const roomScheduler = {
  now: () => performance.now(),
  setInterval: (callback: () => void, ms: number): unknown => setInterval(callback, ms),
  clearInterval: (handle: unknown) => clearInterval(handle as ReturnType<typeof setInterval>)
};

/** Colyseus `Clock` taklidi; oda yalnizca `clear` ve `stop` cagiriyor. */
class LocalClock {
  currentTime = 0;
  deltaTime = 0;
  running = true;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  setTimeout(callback: () => void, ms: number) {
    const handle = setTimeout(() => {
      this.timers.delete(handle);
      callback();
    }, ms);
    this.timers.add(handle);
    return { clear: () => { clearTimeout(handle); this.timers.delete(handle); } };
  }

  clear() {
    for (const handle of this.timers) clearTimeout(handle);
    this.timers.clear();
  }

  start() {
    this.running = true;
  }

  stop() {
    this.running = false;
  }
}

/** Colyseus `Room` taklidi. */
export class Room<State = unknown> {
  roomId = "local";
  roomName = "match";
  clients: LocalRoomClient[] = [];
  state!: State;
  maxClients = Number.POSITIVE_INFINITY;
  metadata: unknown = undefined;
  locked = false;
  autoDispose = true;
  patchRate: number | null = 50;
  readonly clock = new LocalClock();
  /** `onMessage` kayitlari; yerel barindirici gelen mesaji buradan dagitiyor. */
  readonly messageHandlers = new Map<string | number, (client: LocalRoomClient, message: unknown) => void>();
  /** Oda kendini kapatinca (terk, iptal) yerel barindiriciya haber. */
  localDisposeListener?: () => void;
  private simulation: unknown;
  private disposed = false;

  onMessage(type: string | number, handler: (client: LocalRoomClient, message: unknown) => void) {
    this.messageHandlers.set(type, handler);
    return () => this.messageHandlers.delete(type);
  }

  broadcast(type: string | number, message?: unknown, options?: { except?: LocalRoomClient | LocalRoomClient[] }) {
    const except = options?.except === undefined ? [] : Array.isArray(options.except) ? options.except : [options.except];
    for (const client of this.clients) {
      if (!except.includes(client)) client.send(type, message);
    }
  }

  setState(state: State) {
    this.state = state;
  }

  /** Colyseus gibi: varsayilan 60 Hz, `deltaTime` gecen gercek sure. */
  setSimulationInterval(callback?: (deltaTime: number) => void, delay = 1000 / 60) {
    if (this.simulation !== undefined) {
      roomScheduler.clearInterval(this.simulation);
      this.simulation = undefined;
    }
    if (!callback) return;
    let last = roomScheduler.now();
    this.simulation = roomScheduler.setInterval(() => {
      const now = roomScheduler.now();
      const deltaTime = now - last;
      last = now;
      this.clock.deltaTime = deltaTime;
      this.clock.currentTime += deltaTime;
      callback(deltaTime);
    }, delay);
  }

  setPatchRate(milliseconds: number | null) {
    this.patchRate = milliseconds;
  }

  setPrivate(_value = true) {
    return Promise.resolve();
  }

  setMetadata(metadata: unknown) {
    this.metadata = metadata;
    return Promise.resolve();
  }

  setSeatReservationTime(_seconds: number) {
    return this;
  }

  lock() {
    this.locked = true;
    return Promise.resolve();
  }

  unlock() {
    this.locked = false;
    return Promise.resolve();
  }

  /** Yerelde kopma yok: tek istemci ayni sayfada, oyuncu hep kendi istegiyle cikiyor. */
  allowReconnection(_client: LocalRoomClient, _seconds?: number): Promise<LocalRoomClient> {
    return Promise.reject(new Error("local room: reconnection is not available"));
  }

  /** Odayi kapatir: simulasyon durur, `onDispose` calisir, barindiriciya haber gider. */
  async disconnect() {
    if (this.disposed) return;
    this.disposed = true;
    this.setSimulationInterval(undefined);
    this.clock.clear();
    this.clock.stop();
    this.clients.length = 0;
    const dispose = (this as { onDispose?: () => unknown }).onDispose;
    if (typeof dispose === "function") await dispose.call(this);
    this.localDisposeListener?.();
  }
}

/** Yalnizca tip olarak kullaniliyor; deger ice aktarimi kirilmasin. */
export class Client {}

export class ServerError extends Error {
  constructor(readonly code: number, message?: string) {
    super(message);
    this.name = "ServerError";
  }
}

/** Oda bunlari yalnizca istemci `enqueueRaw` tasiyorsa kullaniyor; yerel istemci tasimiyor. */
export const Protocol = { ROOM_DATA: 13 } as const;
export const getMessageBytes = {
  raw: (_protocol: number, _type: string, _message: unknown) => new Uint8Array(0)
};

export type AuthContext = { req?: unknown; token?: string; headers?: unknown; ip?: string };

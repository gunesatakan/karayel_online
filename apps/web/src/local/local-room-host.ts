/**
 * Yerel oda barindiricisi: worker icinde `MatchRoom`u kurar ve tek istemcinin
 * mesajlarini ona tasir.
 *
 * Saf bir fonksiyon: odayi ureten fabrika ve disari mesaj yollayan `post`
 * disaridan geliyor. Worker (`local-room.worker.ts`) ikisini baglar; testler
 * ayni kodu worker'siz, dogrudan surer.
 *
 * Akis Colyseus'unkiyle ayni sirada: `onCreate`, istemci odaya eklenir,
 * `onJoin`, sonra istemciye "katildin". `onJoin` sirasinda istemciye giden
 * mesajlar "katildin"dan once gider; istemci taklidi onlari biriktirip
 * dinleyiciler kurulduktan sonra sirasiyla teslim ediyor.
 */
import type { LocalRoomClient } from "./shims/colyseus";

export const LOCAL_ROOM_ID = "local";
export const LOCAL_SESSION_ID = "local-player";
/** colyseus.js `CloseCode.CONSENTED`: oyuncu kendi istegiyle cikti. */
export const LOCAL_CONSENTED_CLOSE_CODE = 4000;
/** Oda kendini kapatti (terk edildi, iptal) ya da kurulamadi. */
export const LOCAL_ROOM_CLOSED_CODE = 4002;

export type HostInbound =
  | { kind: "create"; options: Record<string, unknown> }
  | { kind: "send"; type: string | number; message?: unknown }
  | { kind: "leave"; consented: boolean };

export type HostOutbound =
  | { kind: "joined"; roomId: string; sessionId: string }
  | { kind: "message"; type: string | number; message?: unknown }
  | { kind: "error"; message: string }
  | { kind: "closed"; code: number };

/** Barindiricinin odadan bekledigi yuzey (`MatchRoom` + `shims/colyseus` tabani). */
export type LocalRoomLike = {
  roomId: string;
  clients: LocalRoomClient[];
  readonly messageHandlers: Map<string | number, (client: LocalRoomClient, message: unknown) => void>;
  localDisposeListener?: () => void;
  onCreate(options: Record<string, unknown>): unknown;
  onJoin(client: LocalRoomClient, options: Record<string, unknown>): unknown;
  onLeave(client: LocalRoomClient, consented?: boolean): unknown;
  disconnect(): unknown;
};

export function createLocalRoomHost(createRoom: () => LocalRoomLike, post: (message: HostOutbound) => void) {
  let room: LocalRoomLike | undefined;
  let closed = false;
  const close = (code: number) => {
    if (closed) return;
    closed = true;
    post({ kind: "closed", code });
  };
  const client: LocalRoomClient = {
    sessionId: LOCAL_SESSION_ID,
    id: LOCAL_SESSION_ID,
    ref: { bufferedAmount: 0 },
    send: (type, message) => {
      if (!closed) post({ kind: "message", type, message });
    },
    leave: () => undefined
  };

  return {
    /** Kurulan oda (testler okuyor). */
    get room() {
      return room;
    },

    async handle(message: HostInbound) {
      if (closed) return;
      if (message.kind === "create") {
        if (room) return;
        try {
          room = createRoom();
          room.roomId = LOCAL_ROOM_ID;
          room.localDisposeListener = () => close(LOCAL_ROOM_CLOSED_CODE);
          await room.onCreate(message.options);
          room.clients.push(client);
          await room.onJoin(client, message.options);
          post({ kind: "joined", roomId: room.roomId, sessionId: client.sessionId });
        } catch (error) {
          post({ kind: "error", message: error instanceof Error ? error.message : String(error) });
          close(LOCAL_ROOM_CLOSED_CODE);
        }
        return;
      }
      if (!room) return;
      if (message.kind === "send") {
        const handler = room.messageHandlers.get(message.type);
        try {
          handler?.(client, message.message);
        } catch (error) {
          // Sunucuda da bir mesaj isleyicisinin hatasi odayi dusurmuyor.
          console.error(error);
        }
        return;
      }
      if (message.kind === "leave") {
        const index = room.clients.indexOf(client);
        if (index >= 0) room.clients.splice(index, 1);
        // Kapanisi cikis bildiriyor: odanin kendi "kapandim" bildirimi
        // kendi istegiyle cikan oyuncuya "oda kapandi" dememeli.
        room.localDisposeListener = undefined;
        try {
          await room.onLeave(client, message.consented);
          await room.disconnect();
        } finally {
          close(message.consented ? LOCAL_CONSENTED_CLOSE_CODE : LOCAL_ROOM_CLOSED_CODE);
        }
      }
    }
  };
}

/**
 * Yerel oda worker'i: oyunun mantigi (`MatchRoom`) cihazda, cizimden ayri bir
 * is parcaciginda calisiyor. Yogun anda simulasyon gecikse de cizim donmuyor.
 *
 * `@karayel/local-match-room` Vite takma adi: yerel kipte sunucunun
 * `MatchRoom.ts`ini gosteriyor, `colyseus` ve Node modulleri taklitlere
 * yonleniyor (`apps/web/local-room-aliases.mjs`).
 */
import { MatchRoom } from "@karayel/local-match-room";
import { createLocalRoomHost, type HostInbound, type HostOutbound } from "./local-room-host";

const scope = self as unknown as {
  postMessage(message: HostOutbound): void;
  onmessage: ((event: MessageEvent<HostInbound>) => void) | null;
};

const host = createLocalRoomHost(() => new MatchRoom(), (message) => scope.postMessage(message));
scope.onmessage = (event) => {
  void host.handle(event.data);
};

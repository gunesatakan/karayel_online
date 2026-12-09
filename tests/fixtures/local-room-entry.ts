// Yerel oda testlerinin paket girisi: worker'in calistirdigi kodun aynisi,
// worker'siz (tests/local-room.test.mjs tarayici kurallariyla paketliyor).
export { createLocalRoomHost, LOCAL_CONSENTED_CLOSE_CODE, LOCAL_ROOM_ID, LOCAL_SESSION_ID } from "../../apps/web/src/local/local-room-host";
export { roomScheduler } from "../../apps/web/src/local/shims/colyseus";
export { MatchRoom } from "@karayel/local-match-room";

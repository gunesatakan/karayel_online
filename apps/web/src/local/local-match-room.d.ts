/**
 * Yerel kipte sunucunun `MatchRoom`u (Vite takma adi, `local-room-aliases.mjs`).
 *
 * Web derleyicisi sunucu kaynagini (Node turleri, eski usul dekoratorler)
 * denetlemesin diye yalnizca barindiricinin bekledigi yuzeyle tanimli; odanin
 * kendisi sunucunun kendi `tsc`siyle denetleniyor.
 */
declare module "@karayel/local-match-room" {
  export const MatchRoom: new () => import("./local-room-host").LocalRoomLike;
}

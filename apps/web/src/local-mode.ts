/**
 * Yerel (internetsiz, tek kisilik) kip.
 *
 * Telefon paketi (APK) oyun mantigini sunucuda degil cihazda calistiriyor:
 * `MatchRoom` bir Web Worker'da, istemci onunla sahte bir Colyseus odasi
 * uzerinden konusuyor (`local/local-client.ts`). Kip yalnizca yerel giris
 * noktasi (`local/boot-local.ts`) tarafindan, oyun yuklenmeden once aciliyor.
 *
 * Web derlemesi (Vercel, itch.io, Bounty Board) bu modulun yalnizca "kapali"
 * dalini goruyor: sahte oda ve worker kodu ona hic girmiyor.
 */
import type { Client } from "colyseus.js";

let localClient: Client | undefined;

/** Yerel kipi acar; yalnizca `boot-local.ts`, oyun yuklenmeden once. */
export function enableLocalMode(client: Client) {
  localClient = client;
}

export function isLocalMode() {
  return localClient !== undefined;
}

/** Yerel kipte sunucu istemcisinin yerine gecen istemci. */
export function getLocalClient() {
  return localClient;
}

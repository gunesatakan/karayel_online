/**
 * Yerel (internetsiz, tek kisilik) giris noktasi: telefon paketi (APK).
 *
 * Yalnizca `vite build --mode offline` bunu kullaniyor (`vite.config.ts`):
 * `index.html`deki giris `boot.ts` yerine buraya cevriliyor. Oyun mantigi
 * cihazda bir worker'da calisiyor; sunucu, Bounty Board depolama katmani,
 * telemetri ve Google yazi tipleri yok. Yazi tipleri paketten.
 *
 * Yerel kip oyun yuklenmeden once acilmali: menu ve oyun sahnesi istemciyi
 * ve kipi ilk kullanimda okuyor.
 */
import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/cinzel/900.css";
import "@fontsource/rajdhani/500.css";
import "@fontsource/rajdhani/600.css";
import "@fontsource/rajdhani/700.css";
import "@fontsource/share-tech-mono/400.css";
import "../style.css";
import { enableLocalMode } from "../local-mode";
import { createLocalClient } from "./local-client";

enableLocalMode(createLocalClient());
void import("../main");

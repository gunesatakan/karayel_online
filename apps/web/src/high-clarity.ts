import { getRenderScale } from "@karayel/shared";

/**
 * "Yuksek netlik": telefonda tuval ekranin gercek cozunurlugune yaklasir (en
 * cok 3 kat). Kapali gelir; acikken cizilen piksel ~2,25 kat, telefon daha cok
 * isinabilir. Fareli cihazda tuval zaten ekrani birebir kapliyor.
 */
const STORAGE_KEY = "karayel.highClarity";
export const RENDER_SCALE_EVENT = "karayel:render-scale";

let current: boolean | undefined;

export function readHighClarity() {
  if (current === undefined) {
    try {
      current = window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      current = false;
    }
  }
  return current;
}

/** Tuval aninda yeniden boyutlanir (main.ts dinliyor). */
export function setHighClarity(on: boolean) {
  current = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "1" : "0");
  } catch {
    // Depo kapali: secim bu oturumda gecerli.
  }
  window.dispatchEvent(new Event(RENDER_SCALE_EVENT));
}

type ScaleOptions = Omit<Parameters<typeof getRenderScale>[0], "highClarity">;

/** Bu ekranda fark yaratmayan dugme gosterilmiyor. */
export function highClarityMatters(options: ScaleOptions) {
  return getRenderScale({ ...options, highClarity: true }) > getRenderScale(options) + 0.05;
}

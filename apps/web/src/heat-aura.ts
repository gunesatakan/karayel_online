/**
 * Isi halesinin rengi, boyu ve alfasi: hepsi kulenin isisindan (0-100), surekli.
 *
 * Renkler yildiz siniflarindan (sahibin istegi): soguk yildiz kirmizi, en
 * sicak yildiz mavi. Yedi durak esit aralikli ve aradaki her derece kendi
 * rengini aliyor; basamak yok. Goruntu `tools/build-heat-aura.py`den, beyaz.
 */

/** M, K, G, F, A, B, O: kirmizi, turuncu, sari, beyaz-sari, beyaz, mavi-beyaz, mavi. */
export const HEAT_AURA_STOPS = [0xe20511, 0xfe5b05, 0xffb805, 0xfcd66e, 0xe5e5e5, 0x55a0fb, 0x228bfd] as const;
export const HEAT_AURA_FRAMES = 64;
export const HEAT_AURA_FRAME_MS = 42;
/** Halenin tam belirdigi derece; altinda sogukla birlikte sonuyor. */
const FADE_IN_TEMPERATURE = 12;
/** Halenin iki yani bu kadar derece farkli boyaniyor: tek duz renk degil, gecis. */
const TINT_SPREAD = 7;

const clampHeat = (temperature: number) => Number.isFinite(temperature) ? Math.max(0, Math.min(100, temperature)) : 0;

/** Derecenin rengi: iki komsu duragin arasi. */
export function getHeatColor(temperature: number) {
  const position = clampHeat(temperature) / 100 * (HEAT_AURA_STOPS.length - 1);
  const index = Math.min(HEAT_AURA_STOPS.length - 2, Math.floor(position));
  const share = position - index;
  const from = HEAT_AURA_STOPS[index];
  const to = HEAT_AURA_STOPS[index + 1];
  const mix = (shift: number) => {
    const start = from >> shift & 0xff;
    return Math.round(start + ((to >> shift & 0xff) - start) * share) << shift;
  };
  return mix(16) | mix(8) | mix(0);
}

/** Ayni renk DOM icin: kule panelinin isi cubugu haleyle ayni dili konusuyor. */
export function getHeatCssColor(temperature: number) {
  return `#${getHeatColor(temperature).toString(16).padStart(6, "0")}`;
}

/** Halenin serin ve sicak yaninin rengi. */
export function getHeatAuraTints(temperature: number): [cool: number, warm: number] {
  const heat = clampHeat(temperature);
  return [getHeatColor(heat - TINT_SPREAD), getHeatColor(heat + TINT_SPREAD)];
}

/** 0: hale yok. */
export function getHeatAuraAlpha(temperature: number) {
  const heat = clampHeat(temperature);
  return Math.min(1, heat / FADE_IN_TEMPERATURE) * (0.7 + 0.3 * heat / 100);
}

/** Karenin boyu, govdenin kati; sayfada govdenin kenari kare yarisinin yarisinda. */
export function getHeatAuraScale(temperature: number) {
  return 1.95 + 0.45 * clampHeat(temperature) / 100;
}

/** Gosterilen isi hedefe kayiyor: atis isiyi bir anda sicratiyor, renk sicramasin. */
export function stepShownHeat(shown: number, target: number, deltaMs: number) {
  const next = shown + (target - shown) * (1 - Math.exp(-Math.max(0, deltaMs) / 220));
  return Math.abs(target - next) < 0.2 ? target : next;
}

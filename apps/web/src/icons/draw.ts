/**
 * Simge dilinin ortak parcalari (sahibin onayladigi tarz, 2026-12-28).
 *
 * Cizim 48x48, iki tonlu. Renk aileyi soyluyor, sekil isi. Kirmizi aile yok:
 * kirmizi oyunda yalnizca dusman demek. Siniflar `icons.css`te: f govde
 * dolgusu, s govde cizgisi, A vurgu dolgusu, a vurgu cizgisi, k koyu kesik,
 * h koyu dolgu.
 */
export type IconFamily =
  | "buz" | "ates" | "sok" | "zirh" | "nisan" | "mermi" | "bosluk" | "ganimet" | "isi" | "can" | "ulti";
export type IconDrawing = { family: IconFamily; body: string };

export const p = (cls: string, d: string) => `<path class="${cls}" d="${d}"/>`;
export const c = (cls: string, x: number, y: number, r: number) => `<circle class="${cls}" cx="${x}" cy="${y}" r="${r}"/>`;
/** Kucuk isaret: 18x18 kutu, varsayilan yeri sag ust. */
export const at = (mark: string, x = 29, y = 1) => `<g transform="translate(${x} ${y})">${mark}</g>`;

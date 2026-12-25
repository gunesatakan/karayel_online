import type Phaser from "phaser";
import { getHealthBars } from "@karayel/shared";
import { mixColor } from "./kit";
import type { ShapeStamp, ShapeStamps } from "./shape-stamps";
import type { StampLayer } from "./stamp-layer";

/**
 * Dusmanin kalan canini sayi olarak yazmak ("9", kalkanliysa "9+2",
 * 99'dan kalinsa "52×3": son cubukta 52, toplam 3 cubuk).
 *
 * Rakamlar bir kez cizilip can cubuklarinin katmanina basiliyor
 * (`StampLayer`): 80 dusmanda 80 metin nesnesi yerine ayni cizimin icinde
 * birkac dortgen.
 */
const W = 4;
const H = 7;
/** Rakamlarin cizgileri, sol ust kosesi (0, 0) olan 4 x 7 birimlik kutuda. */
const GLYPHS: Readonly<Record<string, readonly (readonly number[])[]>> = {
  "0": [[0, 0, 4, 0, 4, 7, 0, 7, 0, 0]],
  "1": [[0.8, 1.2, 2.2, 0, 2.2, 7]],
  "2": [[0, 0, 4, 0, 4, 3.5, 0, 3.5, 0, 7, 4, 7]],
  "3": [[0, 0, 4, 0, 4, 7, 0, 7], [0.8, 3.5, 4, 3.5]],
  "4": [[0, 0, 0, 3.5, 4, 3.5], [4, 0, 4, 7]],
  "5": [[4, 0, 0, 0, 0, 3.5, 4, 3.5, 4, 7, 0, 7]],
  "6": [[4, 0, 0, 0, 0, 7, 4, 7, 4, 3.5, 0, 3.5]],
  "7": [[0, 0, 4, 0, 1.6, 7]],
  "8": [[0, 0, 4, 0, 4, 7, 0, 7, 0, 0], [0, 3.5, 4, 3.5]],
  "9": [[4, 3.5, 0, 3.5, 0, 0, 4, 0, 4, 7, 0, 7]],
  "+": [[2, 1.8, 2, 5.2], [0.3, 3.5, 3.7, 3.5]],
  "×": [[0.6, 2.1, 3.4, 4.9], [3.4, 2.1, 0.6, 4.9]]
};
const OUTLINE = 0x020617;
const HP_TINT = 0xffffff;
const SHIELD_TINT = 0x7dd3fc;
const BARS_TINT = 0xd9b779;
const ADVANCE = W + 2.2;
/** Sayinin yuksekligi (dunya birimi), konturuyla. */
export const HEALTH_NUMBER_HEIGHT = H + 2.6;

export type HealthNumberPart = { text: string; tint: number };

/** Yazilacak parcalar; kalkani biten ya da olen dusmanda o parca yok. */
export function getHealthNumberParts(hp: number, shield: number): HealthNumberPart[] {
  if (!(hp > 0)) return [];
  const { value, bars } = getHealthBars(hp);
  const parts: HealthNumberPart[] = [{ text: String(value), tint: HP_TINT }];
  if (bars > 1) parts.push({ text: `×${bars}`, tint: BARS_TINT });
  if (shield > 0) parts.push({ text: `+${Math.ceil(shield)}`, tint: SHIELD_TINT });
  return parts;
}

function drawGlyph(graphics: Phaser.GameObjects.Graphics, glyph: string) {
  for (const [width, color] of [[3.4, OUTLINE], [1.25, 0xffffff]] as const) {
    graphics.lineStyle(width, color, 1).fillStyle(color, 1);
    for (const line of GLYPHS[glyph]) {
      for (let index = 0; index < line.length; index += 2) {
        const x = line[index] - W / 2;
        const y = line[index + 1] - H / 2;
        graphics.fillCircle(x, y, width / 2);
        if (index > 0) graphics.lineBetween(line[index - 2] - W / 2, line[index - 1] - H / 2, x, y);
      }
    }
  }
}

export type HealthGlyphs = Readonly<Record<string, ShapeStamp>>;

/** Rakamlarin damgalari; karede bir kez isteniyor, dusman basina degil. */
export function getHealthGlyphs(stamps: ShapeStamps): HealthGlyphs {
  const glyphs: Record<string, ShapeStamp> = {};
  for (const glyph in GLYPHS) glyphs[glyph] = stamps.get(`glyph|${glyph}`, H / 2 + 2, (graphics) => drawGlyph(graphics, glyph));
  return glyphs;
}

const PARTS_CACHE_LIMIT = 2000;
const partsCache = new Map<number, HealthNumberPart[]>();

/** `getHealthNumberParts`, ayni can ve kalkan icin ayni dizi: karede yeni nesne yok. */
export function getCachedHealthNumberParts(hp: number, shield: number) {
  const key = Math.ceil(hp) * 100_000 + Math.ceil(shield);
  let parts = partsCache.get(key);
  if (!parts) {
    if (partsCache.size >= PARTS_CACHE_LIMIT) partsCache.clear();
    parts = getHealthNumberParts(hp, shield);
    partsCache.set(key, parts);
  }
  return parts;
}

/** Sayiyi (x, y) merkezine basar; `light` rakamin parlakligi (koyu cevresi ayni). */
export function stampHealthNumber(layer: StampLayer, glyphs: HealthGlyphs, x: number, y: number, parts: readonly HealthNumberPart[], scale = 1, light = 1) {
  let length = 0;
  for (const part of parts) length += part.text.length;
  let cursor = x - (length - 1) * ADVANCE * scale / 2;
  for (const part of parts) {
    const tint = light < 1 ? mixColor(0x000000, part.tint, light) : part.tint;
    for (let index = 0; index < part.text.length; index += 1) {
      layer.add(glyphs[part.text[index]], cursor, y, 1, scale, tint);
      cursor += ADVANCE * scale;
    }
  }
}

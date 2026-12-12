/**
 * Kule mermilerinin fosfor isimasi.
 *
 * Sahibin istegi (2026-12-06): "Tum kulelerin mermileri biraz fosforlu gibi
 * gorunsun parlasin. 1-5-10 lvle yukselince bu fosforlu gorunum miktari
 * artsin." Her kule mermisi kendi tonunda, kendi isigini sacar gibi:
 * govdenin arkasinda ADD bir hale (tek dortgen damga, `GlowStampPool`).
 * Kademe (seviye 1-4 / 5-9 / 10) haleyi buyutup parlatiyor; 5. seviyeden
 * sonra govdenin dibinde dar, daha parlak ikinci bir isik.
 *
 * Agir dil korunuyor (vfx-profiles): yalnizca isik. Kivilcim, parilti,
 * titresim ya da yanip sonme yok; govde, iz ve carpma degismedi.
 */
import { GROUNDED_MAX_SATURATION, fromHsl, toHsl, type VfxTier } from "./kit";

export type PhosphorLayer = {
  /** Damganin capi; govdenin yaricapi biriminde. */
  size: number;
  alpha: number;
};

export type PhosphorTier = {
  /** Genis, yumusak hale. */
  halo: PhosphorLayer;
  /** Govdenin dibinde dar ve parlak isik (5. seviyeden sonra). */
  bloom?: PhosphorLayer;
};

/**
 * Kademe basina isima: 1 biraz, 2 daha cok, 3 en cok. Sahibin istegi
 * (2026-12-13, "derecesini biraz yukseltelim"): isik ~%25, hale ~%13 buyudu
 * (once hale 4.6/0.3, 6/0.42, 7.6/0.55; cekirdek 2.4/0.3, 2.8/0.45).
 * Dusmanlarin fosfor siniri bunlarin altinda (`enemy-phosphor`).
 */
export const PHOSPHOR_GLOW: readonly [PhosphorTier, PhosphorTier, PhosphorTier] = [
  { halo: { size: 5.2, alpha: 0.38 } },
  { halo: { size: 6.8, alpha: 0.53 }, bloom: { size: 2.7, alpha: 0.38 } },
  { halo: { size: 8.6, alpha: 0.69 }, bloom: { size: 3.2, alpha: 0.56 } }
];

export function getPhosphorGlow(tier: VfxTier): PhosphorTier {
  return PHOSPHOR_GLOW[tier - 1];
}

/** Isigin acikligi: tonun kendisinden biraz acik (isik sacan madde). */
export const PHOSPHOR_LIGHTNESS = 0.62;

const TONE_CACHE = new Map<number, number>();

/**
 * Fosfor tonu: ayni ton, isik sacan acik hali. Yere indirilmis sinirlarin
 * icinde (doygunluk en fazla `GROUNDED_MAX_SATURATION`, aciklik 0,7'nin
 * altinda): seker renk degil, tonun parlayan hali. Gri gri kaliyor.
 */
export function getPhosphorTone(hue: number) {
  let tone = TONE_CACHE.get(hue);
  if (tone === undefined) {
    const hsl = toHsl(hue);
    tone = fromHsl({ h: hsl.h, s: Math.min(GROUNDED_MAX_SATURATION, hsl.s), l: Math.max(hsl.l, PHOSPHOR_LIGHTNESS) });
    if (TONE_CACHE.size < 256) TONE_CACHE.set(hue, tone);
  }
  return tone;
}

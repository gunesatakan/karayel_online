/**
 * Kule mermilerinin fosfor isimasi.
 *
 * Sahibin istegi (2026-12-06): "Tum kulelerin mermileri biraz fosforlu gibi
 * gorunsun parlasin. 1-5-10 lvle yukselince bu fosforlu gorunum miktari
 * artsin." Her kule mermisi kendi tonunda, kendi isigini sacar gibi:
 * govdenin arkasinda ADD bir hale (tek dortgen damga, `GlowStampPool`).
 * Kademe (seviye 1-4 / 5-9 / 10) haleyi buyutup parlatiyor; 5. seviyeden
 * sonra govdenin dibinde dar, daha parlak ikinci bir isik (2026-12-25'ten beri
 * her seviyede: neon mermi kucukken de secilsin). Ton merminin neon rengi
 * (`neon-shots`).
 *
 * Agir dil korunuyor (vfx-profiles): yalnizca isik. Kivilcim, parilti,
 * titresim ya da yanip sonme yok; govde, iz ve carpma degismedi.
 */
import type { VfxTier } from "./kit";

export type PhosphorLayer = {
  /** Damganin capi; govdenin yaricapi biriminde. */
  size: number;
  alpha: number;
};

export type PhosphorTier = {
  /** Genis, yumusak hale. */
  halo: PhosphorLayer;
  /** Govdenin dibinde dar ve parlak isik; kalabalikta hale solunca da kaliyor. */
  bloom: PhosphorLayer;
};

/**
 * Kademe basina isima: 1 biraz, 2 daha cok, 3 en cok. Sahibin istegi
 * (2026-12-13, "derecesini biraz yukseltelim"): isik ~%25, hale ~%13 buyudu
 * (once hale 4.6/0.3, 6/0.42, 7.6/0.55; cekirdek 2.4/0.3, 2.8/0.45).
 * 2026-12-25 ("mermilerin neonik parlakligini artir"): dar isik guclendi ve
 * govdenin USTUNE alindi (`SHOT_GLOW_DEPTH`): eskiden govde onu ortuyordu.
 * Genis hale ayni: isik etrafa yayilmasin, keskin kalsin.
 * Dusmanlarin fosfor siniri bunlarin altinda (`enemy-phosphor`).
 */
export const PHOSPHOR_GLOW: readonly [PhosphorTier, PhosphorTier, PhosphorTier] = [
  { halo: { size: 5.2, alpha: 0.38 }, bloom: { size: 3.6, alpha: 0.92 } },
  { halo: { size: 6.8, alpha: 0.53 }, bloom: { size: 3.9, alpha: 0.96 } },
  { halo: { size: 8.6, alpha: 0.69 }, bloom: { size: 4.3, alpha: 1 } }
];

/**
 * Merminin koyu cevresi (govde yaricapi biriminde cap): duz karisimli siyah,
 * yumusak bir leke. Isik onun ustune basiliyor; mermi acik renkli dusmanin,
 * parlamanin ya da topragin onunde de kendi karanliginda okunuyor.
 */
export const SHOT_SHADE: PhosphorLayer = { size: 6.4, alpha: 0.8 };

/** Hiz cizgisi: merminin arkasinda sivrilen neon kama (dunya birimi, kademe basina). Dusmanda boyle bir bicim yok. */
export const SHOT_STREAK = [34, 40, 46] as const;
/** Cizginin tam boya ulastigi iz noktasi sayisi: namludan cikan mermide uzayarak basliyor. */
export const SHOT_STREAK_POINTS = 5;

/**
 * Hiz cizgisinin isigi: cizginin boyunca tek ince ADD damga, neon tup gibi.
 * `width` cizginin yari kalinligi biriminde; dar, isik etrafa yayilmiyor.
 */
export const SHOT_STREAK_GLOW = { width: 9, alpha: 1 };

export function getPhosphorGlow(tier: VfxTier): PhosphorTier {
  return PHOSPHOR_GLOW[tier - 1];
}

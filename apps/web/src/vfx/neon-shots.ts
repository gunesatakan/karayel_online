/**
 * Kule mermilerinin neon rengi.
 *
 * Sahibin istegi (2026-12-25): "Mermiler dusmanlardan ayirt edilemiyor. Neon
 * renklerde olurlarsa odaklanmadan bile fark edilebilir." Eskiden mermi yere
 * indirilmis tondaydi (doygunluk en cok 0,6), cekirdegi neredeyse beyazdi ve
 * kalabalikta gri-maviye cekiliyordu: haritada soluk noktalar kaliyordu.
 *
 * Iki kural:
 * - Mermi tam doygun: govde, iz ve hale ayni neon ton; cekirdek tonun acigi.
 * - Kizil yalnizca dusmanin (`ENEMY_PHOSPHOR_TONE`). Tonu kizil ya da pembe
 *   olan kuleler eflatuna, bronz ve turuncu olanlar kehribara kayiyor.
 *
 * Yalnizca ucan mermi. Namlu, carpma, isin ve kule halkasi eski agir dilinde.
 */
import { fromHsl, toHsl, type VfxTier } from "./kit";

/** Dusman kizilinin iki yani (derece): mermi tonu bu araliga giremiyor. */
export const SHOT_HUE_MAX = 318;
export const SHOT_HUE_MIN = 40;
/** Kizilin eflatuna mi kehribara mi kaydigi sinir (derece). */
const RED_SPLIT = 12;

const CACHE = new Map<number, number>();

/** Mavi ve mor goze karanlik geliyor: o tonlar daha acik. */
function neonLightness(degrees: number) {
  if (degrees >= 200 && degrees < 290) return 0.66;
  if (degrees >= 290) return 0.6;
  return 0.54;
}

/** Tonun neon hali: ayni ton (kizil bolgeden cikarilmis), tam doygun. */
export function getNeonShotColor(color: number) {
  let neon = CACHE.get(color);
  if (neon === undefined) {
    const { h, s } = toHsl(color);
    let degrees = h * 360;
    // Gri ya da siyah mermi (renksiz): buz mavisi.
    if (s < 0.05) degrees = 195;
    else if (degrees > SHOT_HUE_MAX || degrees < RED_SPLIT) degrees = SHOT_HUE_MAX;
    else if (degrees < SHOT_HUE_MIN) degrees = SHOT_HUE_MIN;
    neon = fromHsl({ h: degrees / 360, s: 1, l: neonLightness(degrees) });
    if (CACHE.size < 256) CACHE.set(color, neon);
  }
  return neon;
}

/** Obsesyon: mor, eflatun, sicak pembe (eski son kademe kan kirmizisiydi: dusman rengi). */
export const OBSESSION_NEON = [0xa866ff, 0xe04dff, 0xff4dd2] as const;
/** Ucube: limon, iyon yesili, elektrik mavisi. */
export const UCUBE_NEON = [0xa6ff1f, 0x1fffa0, 0x33b5ff] as const;
/** Cift Hiza mizragi: bronz, celik, altin; Kin mizragi dusman kizili yerine mor. */
export const DUAL_LANCE_NEON = [0xffb01f, 0x4dd2ff, 0xffe62e] as const;
export const KIN_LANCE_NEON = 0xb06bff;

/** Taht mizraginin kuyruk kertigi: uyenin neonu; Kin kendi morunda (Hiza'yla ayni eflatuna dusmesin). */
export function getSigilNeon(color: number, kin: number) {
  return color === kin ? KIN_LANCE_NEON : getNeonShotColor(color);
}

/** Merminin neon rengi; elle secilmis kademeler disinda `base`in neonu. */
export function getShotColor(definitionId: string | undefined, silhouette: string, tier: VfxTier, base: number) {
  if (silhouette === "gaze") return OBSESSION_NEON[tier - 1];
  if (silhouette === "arc") return UCUBE_NEON[tier - 1];
  if (definitionId === "zeynep-3") return DUAL_LANCE_NEON[tier - 1];
  if (definitionId === "zeynep-3-kin-projectile") return KIN_LANCE_NEON;
  return getNeonShotColor(base);
}

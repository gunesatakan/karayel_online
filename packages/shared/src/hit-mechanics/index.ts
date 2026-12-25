/**
 * Vurus turu (2026-12-25): hasari yuzdeyle degil duz tam sayiyla, bir kosula
 * bagli artiran kart ve esyalar; ve cephane, soguma, yapi savunmasi ile
 * becerileri birbirine baglayanlar.
 *
 * Tek haneli denge: puanlar dogrudan vurusa, butun carpanlardan sonra
 * ekleniyor ("+1 hasar" gercekten bir vurus basina 1). Sureli tikler, sicrama
 * ve efsanevi etkilerin kendi hasari puan almiyor.
 */

/** Son Atis: depoda bu kadar ya da daha az muhimmat varken atilan mermiler guclu. Atis sayisi degil muhimmat: Gosteri bir atista 2,5 harciyor, "8 atis" butun deposu olurdu. */
export const LAST_SHOTS_AMMO = 8;
/** Namlu Molasi: bu kadar oyun ms bos kalan kule kendine bu kadar muhimmat koyuyor. */
export const BARREL_REST_MS = 6000;
export const BARREL_REST_AMMO = 10;
/** Bosalan Sarjor: bos kule kanamayi bu aralikla (oyun ms) tazeliyor. */
export const EMPTY_BLEED_REPEAT_MS = 1000;

/** `lowHealthHit` (Bitirici Uc): hedefin cani azami caninin bu payinda ya da altinda. */
export const LOW_HEALTH_HIT_RATIO = 0.5;
/** `neighborHit` (Omuz Omuza): en fazla bu kadar bitisik dost kule sayiliyor. */
export const NEIGHBOR_HIT_MAX_TOWERS = 2;
/** `hotHit` (Kor Namlu): kule bu sicaklikta ya da ustunde. */
export const HOT_HIT_TEMPERATURE = 70;
/** `coldHit` (Buz Ignesi): kule bu sicakligin altinda. */
export const COLD_HIT_TEMPERATURE = 30;
/** `farHit` (Uzak Atis): hedef menzilin bu payindan uzakta. */
export const FAR_HIT_RANGE_RATIO = 0.5;
/** `killGrowthHit` (Av Hatirasi): bu kadar oldurmede bir basamak, en fazla bu kadar basamak. */
export const KILL_GROWTH_KILLS_PER_STEP = 10;
export const KILL_GROWTH_MAX_STEPS = 3;
/** `fifthShotHit` (Besinci Mermi): her kacinci atis guclu. */
export const POWER_SHOT_INTERVAL = 5;
/** `overkillCarry` (Tasan Guc): artan hasar bu kadar kare icindeki en yakin dusmana. */
export const OVERKILL_CARRY_RADIUS_CELLS = 2;
/** `fullAmmoHeatRelief` (Dolu Sarjor): depo bu payda ya da ustunde. */
export const FULL_AMMO_RATIO = 0.75;

/** Bu atis deponun son muhimmatiyla mi; `ammoBefore` atistan onceki depo. */
export function isAmongLastShots(ammoBefore: number, ammoCost: number) {
  return ammoCost > 0 && ammoBefore <= LAST_SHOTS_AMMO;
}

/** Av Hatirasi: oldurme sayisinin verdigi basamak. */
export function getKillGrowthSteps(kills: number) {
  return Math.min(KILL_GROWTH_MAX_STEPS, Math.floor(Math.max(0, kills) / KILL_GROWTH_KILLS_PER_STEP));
}

/** Vurus patlamalarinin (`critBlast`, `fifthHitBlast`, `killBlast`) yaricapi, izgara karesi. */
export const HIT_BLAST_RADIUS_CELLS = 1.5;
/** `critHaste` (Kritik Ivme, Kritik Tetik): kritik vurustan sonraki pencere (oyun ms). */
export const CRIT_HASTE_MS = 2000;
/** Patlama gorselinin kule basina en sik araligi (oyun ms): hasar her patlamada, cizim seyrek. */
export const HIT_BLAST_VISUAL_GAP_MS = 300;

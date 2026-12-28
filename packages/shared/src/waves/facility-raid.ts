import { getEnemyStructureDamageMultiplier } from "../balance/index.js";

/**
 * Bina akincilari: Yikici ve Kundakci (sahibin istegi, 2026-12-27).
 *
 * Ikisi de nexusa degil uc binaya yuruyor (`isCoreFacility`: cephanelik,
 * hammadde deposu, tamir merkezi). Yenisi 5000 altin oldugu icin oyuncu
 * bunlari korumak zorunda; olcumde 1. asamada cephanelige hicbir sey
 * dokunmuyordu. Bu yuzden butun asamalarda, dalganin kendi dusmanlarina
 * **ek** olarak geliyorlar (Hasatci akini gibi): ozel dusman butcesine de
 * dalga zarina da dokunmuyorlar.
 *
 * - Yikici: yavas ve saglam. Balyozla agir vuruyor, duvari iki kat hizli kiriyor:
 *   onu duvar degil ates gucu durduruyor.
 * - Kundakci: hizli ve kirilgan. Binayi atese verip yanmayan siradaki binaya
 *   kosuyor. Yangin o olse de suruyor; tamirci ya da altinla onarim sonduruyor.
 *   Duvari ancak kendi zayif vurusuyla kirabiliyor.
 *
 * Oyun sahanin bosalmasini beklerken (8. dalga molasindan once ve son dalgada)
 * sahada yalniz akincilar kaldiysa nexusa yuruyorlar (`areFacilityRaidersReleased`).
 *
 * Bombaci'dan farki: o tek kez, alana patliyor ve yalnizca cephaneligi ariyor.
 */
export type FacilityRaiderKind = "wrecker" | "arsonist";

/** Turun ilk geldigi dalga, butun asamalarda ayni. */
export const FACILITY_RAIDER_FIRST_WAVE: Readonly<Record<FacilityRaiderKind, number>> = { arsonist: 4, wrecker: 7 };
/** Ilk dalgadan sonra her kac dalgada bir tane daha. */
export const FACILITY_RAIDER_GROWTH_WAVES: Readonly<Record<FacilityRaiderKind, number>> = { arsonist: 6, wrecker: 7 };

/** Dalgadaki sayisi. Kundakci 4: 1, 10: 2, 16: 3; Yikici 7: 1, 14: 2. */
export function getFacilityRaiderCount(kind: FacilityRaiderKind, wave: number) {
  const steps = Math.floor(wave) - FACILITY_RAIDER_FIRST_WAVE[kind];
  return steps >= 0 ? 1 + Math.floor(steps / FACILITY_RAIDER_GROWTH_WAVES[kind]) : 0;
}

export type FacilityRaidSpawn = {
  /** Dalganin gercek dogum sirasi (0'dan): o dogumla birlikte geliyor. */
  index: number;
  kind: FacilityRaiderKind;
};

/**
 * Dalganin akini: her tur dalgaya esit aralikla yayiliyor, ilk dogumla
 * hicbiri gelmiyor. Zar yok: dalganin zari kaymiyor.
 */
export function planFacilityRaid(wave: number, spawnCount: number): FacilityRaidSpawn[] {
  const last = Math.floor(spawnCount) - 1;
  if (!(last >= 0)) return [];
  const spawns: FacilityRaidSpawn[] = [];
  for (const kind of ["arsonist", "wrecker"] as const) {
    const count = getFacilityRaiderCount(kind, wave);
    for (let k = 0; k < count; k += 1) {
      spawns.push({ kind, index: Math.min(last, Math.max(1, Math.floor((k + 0.5) * (last + 1) / count))) });
    }
  }
  return spawns.sort((left, right) => left.index - right.index);
}

// --- Yikici ----------------------------------------------------------------------

/** Zirhli Ezici govdesinin cani kati (kalkan ve yenilenme de). */
export const WRECKER_HP_MULTIPLIER = 2;
export const WRECKER_ARMOR_BONUS = 1;
/**
 * Balyozun tabani, zirhtan ve dalga carpanindan once. 100 canli, 3 zirhli bina
 * 7. dalgada 4 (32 ham), 20. dalgada 3 (48 ham) vurusta yikiliyor.
 */
export const WRECKER_HIT_DAMAGE = 24;
export const WRECKER_ATTACK_INTERVAL_MS = 1700;
export const WRECKER_WALL_MULTIPLIER = 2;

/** Balyozun ham hasari: tam sayi. */
export function getWreckerHitDamage(wave: number, wall = false) {
  return Math.round(WRECKER_HIT_DAMAGE * getEnemyStructureDamageMultiplier(wave)) * (wall ? WRECKER_WALL_MULTIPLIER : 1);
}

// --- Kundakci ---------------------------------------------------------------------

/** Catlak Kosucu govdesinin cani kati. */
export const ARSONIST_HP_MULTIPLIER = 2.5;
/** Binanin yaninda bu kadar durunca tutusturuyor (oyun ms). */
export const ARSONIST_IGNITE_MS = 1200;
/** Yanginin suresi (oyun ms); yeniden tutusturma bastan baslatiyor, ust uste binmiyor. */
export const FACILITY_FIRE_MS = 12_000;
export const FACILITY_FIRE_TICK_MS = 1000;
/** Yanginin saniyelik hasarinin tabani; zirhi deliyor. */
export const FACILITY_FIRE_DAMAGE = 5;

/**
 * Saniyelik yangin hasari, tam sayi. Tek yangin 4. dalgada 72, 20. dalgada
 * 120 can: erken dalgada bina bir yangini atlatiyor, gecte sondurmek sart.
 */
export function getFacilityFireDamage(wave: number) {
  return Math.round(FACILITY_FIRE_DAMAGE * getEnemyStructureDamageMultiplier(wave));
}

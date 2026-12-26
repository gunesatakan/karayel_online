/**
 * Yeni esya turleri (2026-12-26): elle tetiklenenler, atis bicimini
 * degistirenler, isabet esyalari ve gizli birlesenlerin sabitleri.
 *
 * Sureler oyun ms'si (`scaleGameDuration` ile gercek zamana), uzakliklar
 * izgara karesi. Hasarlar duz tam sayi (tek haneli denge).
 */

// --- Elle tetiklenenler: her biri dalga basina bir kez ---
/** `lastMagazine` (Son Sarjor): butun muhimmat bu surede atiliyor... */
export const LAST_MAGAZINE_BURST_MS = 3000;
/** ...ve ardindan kule bu kadar susuyor. */
export const LAST_MAGAZINE_SILENCE_MS = 8000;
/** `timeLock` (Zaman Kilidi): sampiyonun donma suresi (oyun sn); obur dusmanlarinki stat. */
export const TIME_LOCK_CHAMPION_SECONDS = 1;

/** Elle tetiklenen esyanin isini soyleyen statlar. */
export const ACTIVE_ITEM_STATS = ["pushback", "lastMagazine", "focusOrder", "timeLock"] as const;
export type ActiveItemKind = (typeof ACTIVE_ITEM_STATS)[number];

/** Esya elle tetikleniyorsa turu; degilse yok. */
export function getActiveItemKind(item: { effects: ReadonlyArray<{ stat: string }> } | undefined): ActiveItemKind | undefined {
  return ACTIVE_ITEM_STATS.find((stat) => item?.effects.some((modifier) => modifier.stat === stat));
}

// --- Atis bicimi ---
/** `splitShot` (Catal Mermi): iki parcanin ana yoldan sapmasi. */
export const SPLIT_SHOT_ANGLE = Math.PI * 25 / 180;
/** `stickyCharge` (Yapiskan Funye): ilk mermiden patlamaya kadar. */
export const STICKY_CHARGE_FUSE_MS = 2000;

// --- Isabet ---
/** `missAccuracy` (Duzeltme Vidasi): en fazla bu kadar iska birikiyor (3 x %25 = %75). */
export const MISS_ACCURACY_MAX_STACKS = 3;
/** `missGrudge` (Biriken Hinc): en fazla bu kadar iska birikiyor (+4 hasar). */
export const MISS_GRUDGE_MAX_STACKS = 4;

// --- Gizli birlesenler ---
/** `absoluteZero` (Mutlak Sifir): olumun cevresinin donma suresi; yaricap stat. */
export const ABSOLUTE_ZERO_FREEZE_MS = 1000;
/** `vengeance` (Intikam Kabugu): her kacinci darbede dalga; hasar stat. */
export const VENGEANCE_HITS = 10;
/** `endlessBelt` (Sonsuz Serit): iki bedava ates arasi, birincinin basindan. */
export const ENDLESS_BELT_COOLDOWN_MS = 15000;

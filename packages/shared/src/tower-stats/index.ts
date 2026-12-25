import { TOWER_GRID_SIZE, getTowerGridSpan } from "../index.js";
import type { TowerDefinition } from "../characters/common/types.js";
import { wholeDamage } from "../combat.js";
import { calculateTowerScaledBaseDamage } from "../tower-rules.js";
import { ZEYNEP_PALACE_AURA_RADIUS, ZEYNEP_PALACE_ID } from "../zeynep-palace/index.js";

/**
 * Single source of truth for what a tower is worth at a given level.
 *
 * These formulas used to live twice: once in MatchRoom, which decides what
 * actually happens, and once in the web codex, which tells the player what to
 * expect. The copies drifted — every balance pass landed on the server and left
 * the codex showing stale numbers, so the panel understated damage by the whole
 * base multiplier and overstated Jackpot's DPS fivefold.
 *
 * The server is authoritative, so the server's formulas moved here verbatim and
 * both sides now read them. `tower-codex-parity.test.mjs` drives a real
 * MatchRoom and asserts the display helpers below still match it, which is what
 * stops the two from separating again.
 */

/** Simulation runs slower than wall clock, so defined intervals are game-time. */
export const GAME_SPEED_MULTIPLIER = 0.8;
export const GLOBAL_TOWER_RANGE_MULTIPLIER = 2 / 3;
export const TOWER_RANGE_PER_LEVEL = 11;
export const TOWER_MIN_FIRE_INTERVAL_MS = 80;
export const ZEYNEP_SHOWCASE_BASE_LENGTH = 100;
export const ZEYNEP_SHOWCASE_LENGTH_PER_LEVEL = 18;

const clampLevel = (level: number) => Math.min(Math.max(Math.round(level), 1), 10);

/**
 * Gorsel kademe: on seviyenin uc esigi.
 *
 * Seviye on adimda buyuyor ama on ayri gorsel dil ne uretilebilir ne de 34
 * pikselde ayirt edilebilir; iki komsu seviye arasindaki fark algi esiginin
 * altinda kalir ve oyuncu "hep ayni sey" hisseder. Uc esik ise her birinin
 * arasinda gercek bir siçrama birakir ve gecis anini kutlanacak bir olaya
 * cevirir.
 *
 * Sinirlar Takipci'nin zaten uretilmis uc resmiyle ayni (1-4 / 5-9 / 10), yani
 * bu bolme yeni bir kural degil, var olan boluntunun tek yerde adlandirilmasi.
 * Sunucu mermiye hangi kademeyi yazacagini, istemci hangi dokuyu ve efekt
 * buyuklugunu secegini buradan okur -- ikisi ayrilirsa seviye atlayan kule
 * yanlis mermiyi atar.
 */
export type TowerTier = 1 | 2 | 3;

export const TOWER_TIER_2_LEVEL = 5;
export const TOWER_TIER_3_LEVEL = 10;

export function getTowerTier(level: number): TowerTier {
  const clamped = clampLevel(level);
  if (clamped >= TOWER_TIER_3_LEVEL) return 3;
  return clamped >= TOWER_TIER_2_LEVEL ? 2 : 1;
}

const levelRatio = (level: number) => (clampLevel(level) - 1) / 9;

/** Debug Lazer'in asiri yuklemesi vurus basina bu kadar fazla vuruyor (ustune iki kat sik). */
export const DEBUG_LASER_OVERDRIVE_DAMAGE_BONUS = 1;

/** Debug Lazer'in asiri yuklemesi bu seviyeden itibaren tetiklenebiliyor. */
export const DEBUG_LASER_OVERDRIVE_UNLOCK_LEVEL = 5;
/**
 * Debug Lazer isininin kalinligi (dunya birimi): normal ve asiri yukleme.
 * Istemci butun cizimi (kesit, hale, uc noktalari) bundan orantiliyor. Eskiden
 * 4 ve 8'di; boyali kulenin ince nozuluna gore kalin kaliyordu, 2/3'une indi.
 * Asiri yukleme sonra bir kez daha yariya indi (8 -> 16/3 -> 8/3): artik
 * normal lazerle ayni kalinlikta, farki hale ve kivilcimlarda.
 * Yalnizca cizim: hasar hesabi genislige bakmiyor.
 */
export const DEBUG_LASER_BEAM_WIDTH = 8 / 3;
export const DEBUG_LASER_OVERDRIVE_BEAM_WIDTH = 8 / 3;
/**
 * Bu seviyede asiri yuklemenin tek kirisi yerini iki kirise birakiyor: ikisi
 * de ayni yonden cikip biri saat yonunde, digeri tersine tam tur atiyor.
 */
export const DEBUG_LASER_TWIN_OVERDRIVE_LEVEL = 10;
/**
 * Asiri yuklemenin suresi (oyun ms'si; gercek sure oyun hizina bolunuyor):
 * 5-9. seviyede 3 sn, 10. seviyede 4 sn. Sahibin istegi (2026-12-06): us
 * haritanin ortasinda, dusman dort yandan geliyor; kiris tam tur atiyor ve
 * tur eskisinden (2 ve 3 sn) uzun.
 */
export const DEBUG_LASER_OVERDRIVE_DURATION_MS = 3000;
export const DEBUG_LASER_TWIN_OVERDRIVE_DURATION_MS = 4000;
/**
 * Asiri yuklemede atis basina hasar tiki: atisin kendisi ve sayacin esit
 * dilimlerinde ara tikler. Sahibin istegi (2026-12-09): kiris normal lazerin
 * iki kati sik vuruyor. Kaynak ve isi yalnizca atista harcaniyor, yani
 * saniyedeki tuketim normal lazerle ayni; ara tik yalnizca vuruyor.
 */
export const DEBUG_LASER_OVERDRIVE_TICKS_PER_SHOT = 2;
/**
 * Iki kirisin kimlik ekleri, kulenin kendi kirisine (`beam-<kule>`)
 * eklenerek: `-b` saat yonunun tersine, `-c` saat yonunde donen.
 */
export const DEBUG_LASER_TWIN_BEAM_SUFFIXES = ["-b", "-c"] as const;

/** Iki kirisin kimligi: saat yonunun tersine donen once. */
export function getDebugLaserTwinBeamIds(towerId: string) {
  return DEBUG_LASER_TWIN_BEAM_SUFFIXES.map((suffix) => `beam-${towerId}${suffix}`);
}

/**
 * Asiri yukleme turunun ne kadari donuldu (0..1), surenin gecen payina
 * (`progress`, 0..1) gore.
 *
 * Kiris yavas basliyor, ortada en hizli, sonda yine yavasliyor (sahibin
 * istegi): yarim kosinus egrisi. Hiz basta ve sonda sifir, ortada ortalamanin
 * pi/2 kati. Tur tam: sonda kiris basladigi yone donmus oluyor.
 */
export function getDebugLaserOverdriveTurn(progress: number) {
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  return (1 - Math.cos(Math.PI * t)) / 2;
}

/**
 * Atis araligi (1. seviyede saniyede ~3, 10. seviyede ~4 vurus): sayilar
 * okunabilsin diye 2026-12-24'te 1,7 kat seyreldi, hasar buna gore artti. Asiri yuklemede de ayni: kiris normal lazerin ritminde
 * vuruyor (bir donem yarisi yaziyordu ama hic uygulanmiyordu).
 */
export function getDebugLaserFireInterval(level: number) {
  const clampedLevel = clampLevel(level);
  const realMs = clampedLevel <= 5
    ? 340 - (clampedLevel - 1) * 10
    : 300 - (clampedLevel - 5) * 12;
  return realMs * GAME_SPEED_MULTIPLIER;
}

export function getTrackerFireInterval(level: number) {
  return 720 - ((clampLevel(level) - 1) / 9) * (720 - 333);
}

export function getZeynepHizaFireInterval(level: number) {
  return 900 - ((clampLevel(level) - 1) / 9) * 500;
}

export function getKinFireInterval(level: number) {
  return 5000 - ((clampLevel(level) - 1) / 9) * 2000;
}

export function getZeynepShowcaseBeamLength(level: number) {
  return ZEYNEP_SHOWCASE_BASE_LENGTH + (Math.max(1, level) - 1) * ZEYNEP_SHOWCASE_LENGTH_PER_LEVEL;
}

/**
 * Seviye basina atis araligi kazanci.
 *
 * Hasar egrisiyle birlikte kisildi: -%10 iken 10. seviyede aralik taban degerin
 * onda birine iniyordu ve hasar buyumesiyle carpilinca seviye tek basina her
 * seyi belirliyordu. Detay icin `DAMAGE_PER_LEVEL`.
 */
export const FIRE_INTERVAL_PER_LEVEL = 0.06;

/**
 * Obsesyon'un ayri bir adimi vardi (-%17) ama bu hicbir zaman atis hizina
 * donusmuyordu: `impact` kuleleri sabit aralikla ateS ediyor ve kazanilmayan
 * hiz `getTowerImpactDamageCompensation` uzerinden hasara ceviriliyor. Yani ayri
 * adim yalnizca gizli bir hasar carpani uretiyordu ve 10. seviyede kuleyi genel
 * egrinin bes katina ciakriyordu. Kimlik artik gorunur yerde: ayni hedefte
 * biriken stack.
 */
export function getTowerLevelIntervalMultiplier(_definitionId: string, level: number) {
  return 1 - (level - 1) * FIRE_INTERVAL_PER_LEVEL;
}

/**
 * Impact towers do not fire faster with level, so the fire-rate they would have
 * gained is paid back as damage instead.
 */
export function getTowerImpactDamageCompensation(definition: TowerDefinition, level: number) {
  const previousInterval = Math.max(
    TOWER_MIN_FIRE_INTERVAL_MS,
    definition.fireIntervalMs * getTowerLevelIntervalMultiplier(definition.id, level)
  );
  const currentInterval = Math.max(TOWER_MIN_FIRE_INTERVAL_MS, definition.fireIntervalMs);
  return currentInterval / Math.max(1, previousInterval);
}

/** Damage a single shot lands with no auras, cards, shop items or streaks. */
export function getTowerBaseLevelDamage(definition: TowerDefinition, level: number) {
  const damage = calculateTowerScaledBaseDamage(definition, level);
  if (!definition.damageByLevel && definition.hitType === "impact") {
    return wholeDamage(damage * getTowerImpactDamageCompensation(definition, level));
  }
  return damage;
}

/** Game-time milliseconds between shots with no haste, stacks or passives. */
export function getTowerBaseLevelFireIntervalMs(definition: TowerDefinition, level: number) {
  if (definition.engine?.fixedFireInterval) return definition.fireIntervalMs;
  if (definition.id === "warrior-5") return getDebugLaserFireInterval(level);
  if (definition.hitType === "impact") return Math.max(TOWER_MIN_FIRE_INTERVAL_MS, definition.fireIntervalMs);
  if (definition.id === "warrior-1") return getTrackerFireInterval(level);
  if (definition.id === "zeynep-1") return getZeynepHizaFireInterval(level);
  if (definition.id === "zeynep-6") return getKinFireInterval(level);

  return Math.max(
    TOWER_MIN_FIRE_INTERVAL_MS,
    definition.fireIntervalMs * getTowerLevelIntervalMultiplier(definition.id, level)
  );
}

/** Wall-clock milliseconds between shots, which is what a player actually feels. */
export function getTowerRealFireIntervalMs(definition: TowerDefinition, level: number) {
  return getTowerBaseLevelFireIntervalMs(definition, level) / GAME_SPEED_MULTIPLIER;
}

/** Sunucu covers the whole arena, so no single number describes its reach. */
export function hasGlobalTowerRange(definitionId: string) {
  return definitionId === "warrior-2";
}

/** World-unit attack radius on an unscaled map with no range auras. */
/** Kulenin seviye basina menzil artisi: tanimdaki deger ya da ortak artis. */
export function getTowerRangePerLevel(definition: Pick<TowerDefinition, "rangePerLevel">) {
  return definition.rangePerLevel ?? TOWER_RANGE_PER_LEVEL;
}

export function getTowerBaseLevelRange(definition: TowerDefinition, level: number) {
  if (hasGlobalTowerRange(definition.id)) return Infinity;
  // Saray Arsivi'nin menzili aura yaricapi: seviyeyle buyumuyor, global
  // menzil carpani islemiyor (2,5 kare sabit).
  if (definition.id === ZEYNEP_PALACE_ID) return ZEYNEP_PALACE_AURA_RADIUS;

  const scaledRange = definition.id === "zeynep-2"
    ? getZeynepShowcaseBeamLength(level) * GLOBAL_TOWER_RANGE_MULTIPLIER
    : (definition.range + (level - 1) * getTowerRangePerLevel(definition)) * GLOBAL_TOWER_RANGE_MULTIPLIER;

  if (!definition.engine?.attack.rangeStartsAtFootprint) return scaledRange;

  return TOWER_GRID_SIZE * getTowerGridSpan(definition.id) / 2 + scaledRange;
}

/** Closest distance a tower will engage at; non-zero only for dead-zone towers. */
export function getTowerBaseLevelMinimumRange(definition: TowerDefinition, level: number) {
  const multiplier = Math.max(0, definition.engine?.attack.minimumRangeMultiplier ?? 0);
  if (multiplier <= 0) return 0;

  const range = getTowerBaseLevelRange(definition, level);
  if (!definition.engine?.attack.rangeStartsAtFootprint) return range * multiplier;

  const footprintRadius = TOWER_GRID_SIZE * getTowerGridSpan(definition.id) / 2;
  return footprintRadius + Math.max(0, range - footprintRadius) * multiplier;
}

/** Damage per wall-clock second, so it is comparable across fire rates. */
export function getTowerRealDps(definition: TowerDefinition, level: number) {
  const damage = getTowerBaseLevelDamage(definition, level);
  const intervalMs = getTowerRealFireIntervalMs(definition, level);
  if (damage <= 0 || intervalMs <= 0) return 0;
  return damage / (intervalMs / 1000);
}

export type TowerDisplayStats = {
  damage: number;
  fireIntervalMs: number;
  realFireIntervalMs: number;
  range: number;
  minimumRange: number;
  dps: number;
  hasGlobalRange: boolean;
  hasFixedFireInterval: boolean;
};

export function getTowerDisplayStats(definition: TowerDefinition, level: number): TowerDisplayStats {
  return {
    damage: getTowerBaseLevelDamage(definition, level),
    fireIntervalMs: getTowerBaseLevelFireIntervalMs(definition, level),
    realFireIntervalMs: getTowerRealFireIntervalMs(definition, level),
    range: getTowerBaseLevelRange(definition, level),
    minimumRange: getTowerBaseLevelMinimumRange(definition, level),
    dps: getTowerRealDps(definition, level),
    hasGlobalRange: hasGlobalTowerRange(definition.id),
    hasFixedFireInterval: Boolean(definition.engine?.fixedFireInterval)
  };
}

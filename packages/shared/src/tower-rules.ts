import { wholeDamage, type DamageType, type HitType } from "./combat.js";
import type { AmmoType, TowerDefinition, TowerSlowCurve, TowerStatusEffectDefinition } from "./characters/common/types.js";
import { getModifierAdd, type Modifier } from "./modifiers/index.js";
import { towerNeverAttacks } from "./ballistics/index.js";

export const TOWER_BASE_AMMO_COST = 1;
export const TOWER_BASE_ENERGY_COST = 4.1;
export const TOWER_BASE_CRITICAL_CHANCE = 0.01;
export const TOWER_BASE_CRITICAL_DAMAGE_MULTIPLIER = 2;
export const FUEL_NORMALIZATION_INTERVAL_MS = 700;
export const FUEL_NORMALIZATION_EXPONENT = 0.75;
export const PASSIVE_TOWER_INTERVAL_THRESHOLD_MS = 10000;
export const NON_FIRING_INTERVAL_MS = 999999;
export const PASSIVE_AURA_TICK_INTERVAL_MS = 2000;
/**
 * Alan isinlarinin tik araliklari (oyun zamani). Sunucu hasari bu aralikla
 * uyguluyor, istemci alanin vurus sesini ayni ritimle caliyor; ikisi tek
 * yerden okunsun diye burada.
 */
export const ZEYNEP_SYNTHESIS_BURN_TICK_MS = 333;
export const MELIS_CURSE_POOL_TICK_MS = 500;
export const AURA_REFRESH_DURATION_MULTIPLIER = 2;
export const ORBIT_BLADE_LENGTH_MAX_MULTIPLIER = 2.5;
export const ORBIT_CONTINUOUS_ENERGY_PER_SECOND = 1;
export const ORBIT_CONTINUOUS_HEAT_PER_SECOND = 4.5;
export const ENERGY_OUTAGE_TRACKING_DELAY_MS = 1000;
export const ENERGY_OUTAGE_AURA_DELAY_MS = 2000;
/** Kulenin seviye basamagi: 1-4 -> 1, 5-9 -> 2, 10 -> 3 (Takipci'nin isareti, Obsesyon'un yigini). */
export function getTowerLevelTier(level: number): 1 | 2 | 3 {
  return level >= 10 ? 3 : level >= 5 ? 2 : 1;
}

/**
 * Takipci'nin Takip isareti: isaretli dusmanin tum takimdan aldigi fazla
 * hasar, yigin sayisina gore (sahibin karari, 2026-12-25: %15 / %30 / %60).
 * Yigin tavani kulenin seviyesinden (`getTowerLevelTier`), yani 1. seviyede
 * %15, 5. seviyede %30, 10. seviyede %60. Vurus tam sayiya yuvarlaniyor ve
 * isaret en az +1 ekliyor (`amplifyWholeDamage`). Motor tanimindaki
 * `appliesMark.damageMultiplier` da bu tablodan: tek yigin.
 */
export const TRACKING_MARK_DAMAGE_BY_STACKS: readonly [number, number, number] = [0.15, 0.3, 0.6];

/** Isaretin fazla hasar payi; yigin yoksa 0. */
export function getTrackingMarkDamage(stacks: number) {
  if (!(stacks >= 1)) return 0;
  return TRACKING_MARK_DAMAGE_BY_STACKS[Math.min(TRACKING_MARK_DAMAGE_BY_STACKS.length, Math.floor(stacks)) - 1];
}
export const TOWER_OPERATING_ENERGY_BY_HIT_TYPE: Record<HitType, number> = {
  none: 0,
  projectile: 0.6,
  impact: 0.9,
  wave: 0.9,
  curse: 0.9,
  contamination: 0.9,
  focus: 1.4,
  slash: 1.4,
  aura: 1.2
};

export function getTowerFuelCostMultiplier(fireIntervalMs: number) {
  if (fireIntervalMs > PASSIVE_TOWER_INTERVAL_THRESHOLD_MS) return 0;
  return Math.pow(Math.max(1, fireIntervalMs) / FUEL_NORMALIZATION_INTERVAL_MS, FUEL_NORMALIZATION_EXPONENT);
}

export function getTowerShotFuel(hitType: HitType | undefined): "ammo" | "energy" {
  return hitType === "focus" || hitType === "aura" || hitType === "slash" ? "energy" : "ammo";
}

export function getTowerOperatingEnergyPerSecond(hitType: HitType | undefined) {
  return TOWER_OPERATING_ENERGY_BY_HIT_TYPE[hitType ?? "projectile"];
}

/** Kulenin esyasiz soguma hizi, saniyede derece. */
export const TOWER_COOLING_PER_SECOND = 3;

/**
 * Atis basina isi.
 *
 * Isi vurus basina odenir: hizli atesleyen kule daha cabuk isinir, cunku isiyi
 * ureten sey atisin kendisidir. Sogutma saniyede 3 derece, yani bir kulenin
 * kilitlenip kilitlenmedigini bu sayinin atis araligina bolumu belirler.
 *
 * `focus` degeri digerlerinin yaninda kasitli olarak cok dusuk: bu tipteki
 * kuleler saniyede birkac kez vurdugu icin normal bir atis isisi onlari
 * saniyeler icinde kilitler -- Debug Lazer 0.2 saniyede bir atesliyor.
 *
 * 2026-12-26 (sahibin karari): butun degerler yariya indi, Yorunge'nin
 * surekli isisi da (`ORBIT_CONTINUOUS_HEAT_PER_SECOND`). Soguma ayni.
 */
export const TOWER_HEAT_BY_HIT_TYPE: Record<HitType, number> = {
  none: 0,
  impact: 11,
  wave: 10,
  projectile: 5,
  focus: 0.5,
  aura: 0.5,
  slash: 0.6,
  curse: 0.25,
  contamination: 0.25
};

/**
 * "Sicak kule" esigi. Fren artik burada baslamiyor (`getHeatFireRateMultiplier`
 * 0 dereceden itibaren isliyor); esik yalnizca metninde 50 derece yazan kart
 * ve esyalarin (Fren Sogutucusu, Isil Esik Rolesi, Asiri Hiz, Yeniden
 * Atesleme Bobini) ve panelin uyari renginin siniri.
 */
export const TOWER_HEAT_BRAKE_TEMPERATURE = 50;

/**
 * Isi freni: atis hizi 0 dereceden itibaren logaritmik duser, sona dogru
 * sertlesir ve 100 derecede sifirlanir: `log10(10 - 0,09 * sicaklik)`.
 * 25'te %89, 50'de %74, 75'te %51, 90'da %28. Savas, kule durumu ve panel
 * ayni fonksiyonu okuyor.
 */
export function getHeatFireRateMultiplier(temperature: number) {
  return Math.log10(10 - 0.09 * Math.max(0, Math.min(100, temperature)));
}

export function getOrbitRotationSpeed(rotationSpeed: number, definedFireIntervalMs: number, effectiveFireIntervalMs: number) {
  return Math.max(0, rotationSpeed) * Math.max(1, definedFireIntervalMs) / Math.max(1, effectiveFireIntervalMs);
}

export function getOrbitBladeLength(bladeLength: number, rangeMultiplier: number) {
  return Math.min(
    Math.max(0, bladeLength) * ORBIT_BLADE_LENGTH_MAX_MULTIPLIER,
    Math.max(0, bladeLength) * Math.sqrt(Math.max(0, rangeMultiplier))
  );
}

export function calculateOrbitContinuousCosts(rotationRatio: number, seconds: number) {
  const scale = Math.max(0, rotationRatio) * Math.max(0, seconds);
  return {
    energy: ORBIT_CONTINUOUS_ENERGY_PER_SECOND * scale,
    heat: ORBIT_CONTINUOUS_HEAT_PER_SECOND * scale
  };
}

export const TOWER_HEAT_DAMAGE_TYPE_MULTIPLIER: Record<DamageType, number> = {
  fire: 1.6,
  electric: 1.3,
  light: 1.1,
  physical: 1,
  true: 1,
  psychic: 0.4,
  cellular: 0.3,
  none: 1
};

/**
 * Performans kolunun isi bedeli.
 *
 * Alt yari duz: kol kapaliyken isi yok, yarida bir birim. Ust yari dik --
 * kol sonuna kadar acildiginda atis hizi ikiye katlanirken atisin isisi uce
 * katlaniyor (sahibin karari, 2026-12-28; once dort). Oyunun her dalga
 * pazarlik ettigi takas bu egim.
 *
 * `overdriveCost` yalnizca **ust yarinin** egimini olcekliyor. Alt yariya
 * dokunmamasi kasitli: kolu asagida tutan bir kuleye indirim vermek, kolu
 * yukari itmeyi ucuzlatmak degil, kule basina duz bir isi indirimi olurdu
 * -- onu zaten `heat` stati yapiyor.
 */
export function getTowerPerformanceHeatMultiplier(performance: number, overdriveCost = 1) {
  const safePerformance = Math.max(0, Math.min(1, performance));
  return safePerformance <= 0.5
    ? safePerformance * 2
    : 1 + (safePerformance - 0.5) * 4 * Math.max(0, overdriveCost);
}

/** Kolun enerji bedeli; simdi isiyla ayni egim, ayri ayarlanabilsin diye ayri. */
export function getTowerPerformanceEnergyMultiplier(performance: number, overdriveCost = 1) {
  const safePerformance = Math.max(0, Math.min(1, performance));
  return safePerformance <= 0.5
    ? safePerformance * 2
    : 1 + (safePerformance - 0.5) * 4 * Math.max(0, overdriveCost);
}

/** Kol yarinin altinda mi; rolanti odulu veren kilitler buna bakiyor. */
export function isTowerPerformanceIdle(performance: number) {
  return Math.max(0, Math.min(1, performance)) < 0.5;
}

export function calculateTowerShotHeat(definition: TowerDefinition, performance: number, towerSpecialMultiplier = 1, overdriveCost = 1) {
  const hitType = definition.hitType ?? "projectile";
  const damageType = definition.damageType ?? "physical";
  return TOWER_HEAT_BY_HIT_TYPE[hitType]
    * TOWER_HEAT_DAMAGE_TYPE_MULTIPLIER[damageType]
    * getTowerPerformanceHeatMultiplier(performance, overdriveCost)
    * towerSpecialMultiplier
    * (definition.engine?.resources.heatMultiplier ?? 1);
}

export function calculateTowerShotEnergy(performance: number, energyCostMultiplier = 1, overdriveCost = 1) {
  return TOWER_BASE_ENERGY_COST * getTowerPerformanceEnergyMultiplier(performance, overdriveCost) * energyCostMultiplier;
}

export function calculateTowerAmmoCost(definition: TowerDefinition, modifierMultiplier = 1) {
  if (definition.engine?.resources.shotFuel !== "ammo") return 0;
  return TOWER_BASE_AMMO_COST * (definition.engine.resources.ammoCostMultiplier ?? 1) * modifierMultiplier;
}

export function calculateTowerShotEnergyCost(definition: TowerDefinition, performance: number, modifierMultiplier = 1, overdriveCost = 1) {
  if (definition.engine?.resources.shotFuel !== "energy") return 0;
  return calculateTowerShotEnergy(performance, definition.engine.resources.energyCostMultiplier ?? 1, overdriveCost) * modifierMultiplier;
}

/** Atis yakitinin inebilecegi en dusuk pay: yigilan indirimler atisi bedava yapmasin. */
const SHOT_FUEL_MIN_MULTIPLIER = 0.1;

export function getTowerShotFuelModifierMultiplier(modifiers: readonly Modifier[], specific: "ammoCost" | "energyCost") {
  return Math.max(SHOT_FUEL_MIN_MULTIPLIER, 1 + getModifierAdd(modifiers, specific) + getModifierAdd(modifiers, "shotFuelCost"));
}

export function calculateTowerOperatingEnergy(definition: TowerDefinition, seconds: number, modifierMultiplier = 1) {
  if (definition.resourceProvider) return 0;
  return Math.max(0, definition.engine?.resources.operatingEnergyPerSecond ?? 0) * Math.max(0, seconds) * modifierMultiplier;
}

/**
 * Kulenin ritmi bir **etki araligi** mi, yoksa atis mi.
 *
 * Ikisi ayni sey degil ve saldiri hizi yalnizca atisa isler. Etki araligi
 * kulenin alanini ne siklikta tazeledigi: Izolasyon Kulesi'nin aurasi,
 * Saray Arsivi'nin ve Abarti'nin tazeleme tiki, focus kulelerinin surekli
 * kirisi. Bunlarin hizlanmasi diye bir sey yok -- alan zaten hep orada.
 *
 * Olcut iki sey: focus vurusu ya da motorunda dusmana/kuleye isleyen bir
 * aura. Kin Kulesi disarida kaliyor: `hitType` alani "aura" ama motorunda
 * aura yok, her tetikte bir dalga firlatiyor -- o bir atis, ve atislar
 * hizlanabilir.
 */
/**
 * Yapi yakitla mi calisiyor: ates ediyor ya da bir aura yurutuyor mu.
 *
 * Mühimmat akisi, performans kolu, beklemeye alma, hedefleme, depo -- hepsi
 * yalnizca bunun icin var. Olcut bir donem "kaynak binasi degilse" idi ve
 * duvar oradan sizip butun kule islemlerini miras almisti: isciler ona ates
 * etmeyecegi mühimmati tasiyor, oyuncu ona performans kolu cekiyordu. Tamir
 * Merkezi eklenince ayni tuzak ikinci kez kuruldu.
 *
 * `NON_FIRING_INTERVAL_MS` bu ayrimi tam yapiyor: duvar, Tamir Merkezi ve
 * alti lojistik binasi oradadir; Abarti ile Saray Arsivi degildir, cunku
 * auralari gercekten enerji yakiyor.
 */
export function isOperationalTower(definition: Pick<TowerDefinition, "fireIntervalMs">) {
  return definition.fireIntervalMs !== NON_FIRING_INTERVAL_MS;
}

export function usesEffectInterval(definition: TowerDefinition) {
  if (definition.resourceProvider) return false;
  if (definition.hitType === "focus") return true;
  return Boolean(definition.engine?.auras?.length);
}

export function isPeriodicTowerAura(definition: TowerDefinition) {
  return !definition.resourceProvider
    && Boolean(definition.engine?.auras?.length);
}

export function calculateTowerEnergyPerSecond(definition: TowerDefinition, performance = 0.5) {
  const intervalSeconds = Math.max(0.001, definition.fireIntervalMs / 1000);
  return calculateTowerShotEnergyCost(definition, performance) / intervalSeconds
    + calculateTowerOperatingEnergy(definition, 1);
}

export function shouldConsumeTowerOperatingEnergy(definition: TowerDefinition, setupPhase: boolean, standby: boolean) {
  return !definition.resourceProvider && !setupPhase && !standby;
}

export type TowerEnergyState = "powered" | "fire-off" | "tracking-off" | "offline";

export function getTowerEnergyState(energy: number, depletedAt: number, now: number): TowerEnergyState {
  if (energy > 0 || depletedAt <= 0) return "powered";
  const elapsed = Math.max(0, now - depletedAt);
  if (elapsed < ENERGY_OUTAGE_TRACKING_DELAY_MS) return "fire-off";
  if (elapsed < ENERGY_OUTAGE_AURA_DELAY_MS) return "tracking-off";
  return "offline";
}

/**
 * Yavaslatma durumu altindaki dusmanin hiz tavani -- duz yavaslatma.
 *
 * Yavaslatmanin `magnitude` degeri hiza **islemiyor**: gucunu tanimda
 * `slowByLevel` ile bildirmeyen her yavaslatma hizi duz olarak buraya
 * indiriyor. Kulenin durum etkisi gucu ise kesri carpiyor
 * (`scaleSlowFraction`). Sabit burada duruyor ki arayuz de ayni sayiyi okusun -- kule
 * panelinde bir donem `magnitude` yaziyordu ve "-%100 yavaslatma" gibi
 * gercekte olmayan bir sey gosteriyordu.
 */
export const SLOW_STATUS_SPEED_MULTIPLIER = 0.48;

/** Duz yavaslatmanin kesri: dusman %52 yavas yurur. */
export const SLOW_STATUS_FRACTION = 1 - SLOW_STATUS_SPEED_MULTIPLIER;

/**
 * Buz Kirigi: kritik gelen yavaslatmanin kesri bu katla buyur.
 *
 * Kesir buyuyor, hiz carpani degil: %40 yavaslatma %60 olur (hiz 0,6'dan
 * 0,4'e), duz %52 ise %78.
 */
export const SLOW_CRIT_MULTIPLIER = 1.5;

/**
 * Kritik yavaslatmanin tavani. Kesir 1'e ulasirsa dusman durur; durdurmak
 * Derin Dondurma'nin isi, yavaslatmanin degil. %90'da dusman hala yurur.
 */
export const SLOW_CRIT_MAX_FRACTION = 0.9;

/**
 * Izolasyon Kulesi'nin yavaslatma egrisinin uclari: 1. seviyede %10,
 * 10. seviyede %50. Ayar tek satir: egri yalnizca bu iki sayidan.
 */
export const ISOLATION_SLOW_FRACTION_LEVEL_1 = 0.1;
export const ISOLATION_SLOW_FRACTION_LEVEL_10 = 0.5;
export const ISOLATION_SLOW_CURVE: TowerSlowCurve = {
  level1: ISOLATION_SLOW_FRACTION_LEVEL_1,
  level10: ISOLATION_SLOW_FRACTION_LEVEL_10
};

/**
 * Kin yavaslatmasinin menzil ucundaki kesri; kulenin dibinde sifir, arasi
 * dogrusal (kuleye uzaklik / menzil). Sunucu, panel ve kodeks buradan.
 */
export const KIN_SLOW_FAR_FRACTION = 0.4;

const SLOW_CURVE_MAX_LEVEL = 10;

/**
 * Seviyeyle buyuyen yavaslatmanin kesri.
 *
 * Dogrusal: `level1 + (seviye - 1) * (level10 - level1) / 9`, seviye 1-10
 * araligina kirpiliyor. Izolasyon icin 1. seviye %10, 5. seviye ~%27,8,
 * 10. seviye %50.
 */
export function getLevelScaledSlowFraction(curve: TowerSlowCurve, level: number) {
  const safeLevel = Math.max(1, Math.min(SLOW_CURVE_MAX_LEVEL, Number.isFinite(level) ? level : 1));
  return curve.level1 + (safeLevel - 1) * (curve.level10 - curve.level1) / (SLOW_CURVE_MAX_LEVEL - 1);
}

export function getIsolationSlowFraction(level: number) {
  return getLevelScaledSlowFraction(ISOLATION_SLOW_CURVE, level);
}

/**
 * Bir yavaslatma durumunun kesri: egrisi varsa seviyeden, yoksa duz %52.
 */
export function getStatusSlowFraction(definition: Pick<TowerStatusEffectDefinition, "slowByLevel"> | undefined, level: number) {
  return definition?.slowByLevel ? getLevelScaledSlowFraction(definition.slowByLevel, level) : SLOW_STATUS_FRACTION;
}

/** Kritik yavaslatmanin kesri: 1,5 kat, %90 tavanla. */
export function getCriticalSlowFraction(fraction: number) {
  return Math.min(SLOW_CRIT_MAX_FRACTION, Math.max(0, fraction) * SLOW_CRIT_MULTIPLIER);
}

/**
 * Durum etkisi gucunun (`statusMagnitude`) yavaslatmaya islemesi.
 *
 * Yavaslatmanin hizi `magnitude`dan degil kesirden geliyor; esyalarin "durum
 * etkisi gucu +%X" sozu (Yanki Odasi, Buz Cekirdegi, Koni Yayici, Agir
 * Metabolizma'nin -%25'i) bu yuzden kesri carpiyor. Sonuc kritikle ayni
 * tavanda (%90): carpim hizi sifira indirip dusmani durduramaz. Etki
 * anahtari degismiyor, yani olceklenmis yavaslatma da kendi etkisinde
 * en guclusuyle yarisiyor ve farkli etkilerle carpiliyor.
 */
export function scaleSlowFraction(fraction: number, magnitudeMultiplier: number) {
  return Math.min(SLOW_CRIT_MAX_FRACTION, Math.max(0, fraction) * Math.max(0, magnitudeMultiplier));
}

/**
 * Yavaslatma aurasinin suresi yok: dusman aurada oldugu surece yavas,
 * ciktigi an hizlaniyor. Sure esyalari (Uzun Fitil, Kalici Iz, Agir
 * Metabolizma) auraya bu yuzden **arta kalan** bir yavaslatma olarak
 * isliyor: sure bonusunun her %1'i dusman auradan ciktiktan sonra 10 ms
 * daha yavas yurumesi demek (+%35 -> 350 ms). Bonus yoksa iz de yok.
 */
export const AURA_SLOW_LINGER_MS_PER_DURATION = 1000;

export function getAuraSlowLingerMs(statusDurationMultiplier: number) {
  return Math.max(0, statusDurationMultiplier - 1) * AURA_SLOW_LINGER_MS_PER_DURATION;
}

/**
 * Kulenin vurus yavaslatmasinin kesri; kule yavaslatmiyorsa `undefined`.
 * Arayuz (panel, kodeks) ve sunucu ayni fonksiyonu okuyor.
 */
export function getTowerHitSlowFraction(definition: TowerDefinition, level: number) {
  const slow = definition.engine?.statusEffects?.find((effect) => effect.type === "slow");
  if (!slow && !((definition.slowMs ?? 0) > 0)) return undefined;
  return getStatusSlowFraction(slow, level);
}

export function calculateTowerScaledBaseDamage(definition: TowerDefinition, level: number) {
  const safeLevel = Math.max(1, Math.min(10, Math.round(level)));
  // Oynanan kulelerde seviye tablosu elle yazili; oyuncu ezberleyebilsin.
  if (definition.damageByLevel) return definition.damageByLevel[safeLevel - 1] ?? definition.damage;
  const damagePerLevel = definition.engine?.levelScaling
    .filter((scaling) => scaling.stat === "damage")
    .reduce((total, scaling) => total + scaling.perLevel, 0) ?? 0;
  return wholeDamage(definition.damage * (1 + (safeLevel - 1) * damagePerLevel));
}

export function inferTowerAmmoType(definition: TowerDefinition): AmmoType {
  if (definition.engine) {
    return definition.engine.resources.ammoType;
  }
  if (definition.hitType === "focus") {
    return "powerCrystal";
  }
  if (definition.hitType && ["aura", "wave", "curse"].includes(definition.hitType)) {
    return "auraCrystal";
  }
  return "bullet";
}

/**
 * Kulenin oyuncuya soylenen mühimmati: ne yakiyor, depo ne getirmeli.
 *
 * Motorun `ammoType` alani her kulede dolu (duvar ve depolarda bile), ama
 * yalnizca mühimmatla ates eden kulede anlami var. Uc durum:
 *   - ates etmeyen yapi ya da kaynak binasi (duvar, Tamir Merkezi, depo,
 *     cephanelik, reaktor) ve hic tetiklemeyen Sunucu: mühimmat kullanmaz;
 *   - `shotFuel === "energy"` (focus, aura, Testere): enerjiyle ateslenir,
 *     atis mühimmattan dusmez (`calculateTowerAmmoCost` 0);
 *   - kalanlar: sunucunun ikmal hattinin kullandigi `inferTowerAmmoType`.
 * Arayuzun uc yeri (cekmece, kule paneli, kodeks) bunu okuyor; sunucuyla
 * ayni kaynaktan.
 */
export type TowerAmmoUsage = { kind: "ammo"; ammoType: AmmoType } | { kind: "energy" } | { kind: "none" };

export function getTowerAmmoUsage(definition: TowerDefinition): TowerAmmoUsage {
  if (definition.resourceProvider || definition.engine?.resourceProvider || !isOperationalTower(definition) || towerNeverAttacks(definition)) {
    return { kind: "none" };
  }
  if (definition.engine?.resources.shotFuel === "energy") {
    return { kind: "energy" };
  }
  return { kind: "ammo", ammoType: inferTowerAmmoType(definition) };
}

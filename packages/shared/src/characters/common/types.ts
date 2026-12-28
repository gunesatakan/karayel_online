import type { CharacterId } from "../../index.js";
import type { DamageType, HitType } from "../../combat.js";

export type AmmoType = "bullet" | "auraCrystal" | "powerCrystal";
export type TowerResourceProvider = "ammunition" | "energy";
export type TowerAxis = "amplify" | "dps" | "cc" | "economy" | "barricade";
export type TowerTargetingMode = "first" | "last" | "strongest" | "weakest" | "closest" | "marked" | "random";
export type TowerAttackShape = "single" | "line" | "cone" | "circle" | "beam" | "orbit";
/**
 * `freeze` yavaslatmanin sonu degil baskasi: yavaslatma hizi carpar, donma
 * hareketi tumden keser. Ayri bir tip olmasinin sebebi tam da bu -- "cok
 * yavaslamis" ile "durmus" ayni sey olsaydi kritik kosulu, direnc tablosu
 * ve gorsel de ayrilamazdi.
 */
export type TowerStatusEffectType = "slow" | "stun" | "fear" | "bind" | "convert" | "burn" | "bleed" | "chill" | "curse" | "mark" | "freeze";
export type TowerTriggerEvent = "kill" | "towerDeath" | "escape" | "overheat" | "ammoEmpty";
export type TowerTriggerCondition = "targetMarked";
export type TowerTriggerDefinition = {
  event: TowerTriggerEvent;
  effect: string;
  cooldownMs?: number;
  condition?: TowerTriggerCondition;
};
/**
 * Seviyeyle buyuyen yavaslatma gucu: 1. ve 10. seviyedeki yavaslatma
 * kesri (0.1 = dusman %10 yavas yurur). Aradaki seviyeler dogrusal.
 */
export type TowerSlowCurve = {
  level1: number;
  level10: number;
};
export type TowerStatusEffectDefinition = {
  type: TowerStatusEffectType;
  magnitude: number;
  durationMs: number;
  /**
   * `strongest`: ayni etki (`effectKey`) kendisiyle yiginlanmiyor -- her guc
   * kendi suresiyle tutuluyor ve etkin olanlarin en guclusu gecerli. Zayif
   * bir uygulama guclu olani ezmiyor, suresini de uzatmiyor. Farkli etkiler
   * ise carpimla birlesiyor (bkz. `applyTowerStatusEffect`).
   */
  stacking?: "none" | "refresh" | "add" | "strongest";
  /**
   * Yalnizca `strongest` icin: "ayni etki"nin anahtari. Ayni anahtarli
   * uygulamalar (ayni kart bircok kuleden) en guclusune iner; farkli
   * anahtarlilar (Zincirleme Buz + Buz Serpintisi) carpimla birlesir.
   * Yoksa durum turu (`type`), yani turun butun anahtarsizlari tek etki.
   */
  effectKey?: string;
  maxStacks?: number;
  scaling?: "none" | "distance";
  /**
   * Yalnizca `slow` icin: vurusun yavaslatma gucu seviyeyle bu egriden.
   * Yoksa oyunun duz yavaslatmasi (`SLOW_STATUS_SPEED_MULTIPLIER`).
   */
  slowByLevel?: TowerSlowCurve;
};
export type TowerStackTrigger = "hit" | "kill" | "wave" | "sameTarget" | "activeSecond";
/** fireRate is attack-speed gain; fireIntervalReduction explicitly shortens the interval; damageFlat adds whole damage points per hit. */
export type TowerStackStat = "damage" | "damageFlat" | "fireRate" | "fireIntervalReduction" | "slow" | "storedDamage";
export type TowerStackResetReason = "targetChange" | "noTarget" | "waveEnd";
export type TowerStackDefinition = {
  id: string;
  trigger: TowerStackTrigger;
  stat: TowerStackStat;
  perStack: number;
  /** damageFlat: puan kulenin seviye basamagiyla carpilir (`getTowerLevelTier`: x1, x2, x3). */
  perLevelTier?: boolean;
  max?: number;
  decayMs?: number;
  resetOn?: TowerStackResetReason;
  /** Hedef degisince birikimin kalan payi: son vurustan sonra `windowMs` (oyun ms) icinde yeni vurus gelirse. */
  carry?: { share: number; windowMs: number };
};
export type TowerAuraStat = "damage" | "range" | "slow" | "armor" | "synthesis";
export type TowerAuraDefinition = {
  affects: "towers" | "enemies";
  shape: "circle" | "line";
  radius: number;
  stat: TowerAuraStat;
  multiplier: number;
  stacking?: "strongest" | "multiply";
  scope?: "owner" | "team";
  tickIntervalMs?: number;
  refreshDurationMultiplier?: number;
  activation?: "always" | "isolated";
  multiplierPerLevel?: number;
  minMultiplier?: number;
  maxMultiplier?: number;
  /**
   * Yalnizca dusman yavaslatan aura icin: hiz carpani `1 - egri(seviye)`.
   * Varsa `multiplier`/`multiplierPerLevel` seviye olceginde yok sayilir.
   */
  slowByLevel?: TowerSlowCurve;
};
export type TowerLevelScalingDefinition = {
  stat: "damage";
  perLevel: number;
  source?: "base" | "keystone";
};

export type TowerEngineConfig = {
  targeting?: TowerTargetingMode;
  targetingByState?: Partial<Record<"approval" | "stress" | "balanced", TowerTargetingMode>>;
  attack: {
    shape: TowerAttackShape;
    executor?: "ballistic" | "debug-laser" | "showcase-beam" | "synthesis" | "kin-wave" | "curse-burst" | "whisper-chorus" | "orbit";
    width?: number;
    length?: number;
    angle?: number;
    radius?: number;
    pierceCount?: number;
    bladeCount?: number;
    bladeLength?: number;
    minimumRangeMultiplier?: number;
    rangeStartsAtFootprint?: boolean;
    /**
     * Merminin ciktigi namlu agzi, kulenin baktigi yonde: kule izinin yari
     * genisligi cinsinden (1 = izin kenari). Yoksa mermi merkezden cikar.
     */
    muzzleOffset?: number;
  };
  statusEffects?: TowerStatusEffectDefinition[];
  stacks?: TowerStackDefinition[];
  auras?: TowerAuraDefinition[];
  triggers?: TowerTriggerDefinition[];
  damageTypeByMode?: Record<string, DamageType>;
  levelScaling: TowerLevelScalingDefinition[];
  appliesMark?: { id: string; damageMultiplier: number; durationMs: number };
  placement?: {
    requiresEdge?: boolean;
    footprintSpan?: number;
    minDistanceFromTowers?: number;
    requiresPathAdjacent?: boolean;
  };
  resources: {
    ammoType: AmmoType;
    shotFuel: "ammo" | "energy";
    operatingEnergyPerSecond: number;
    ammoCostMultiplier: number;
    energyCostMultiplier: number;
    heatMultiplier: number;
  };
  canHitAir: boolean;
  locksTarget?: boolean;
  fixedFireInterval?: boolean;
  critical?: {
    baseChance?: number;
    damageMultiplier?: number;
    bonusChanceAgainstStatus?: { type: TowerStatusEffectType; chance: number };
  };
  resourceProvider?: TowerResourceProvider;
};

export type TowerDefinition = {
  readonly attackProfile?: import("./attack-profile.js").TowerAttackProfile;
  id: string;
  characterId: CharacterId;
  name: string;
  role: string;
  description?: string;
  classType?: "damage" | "support" | "control" | "hybrid";
  damageType?: DamageType;
  hitType?: HitType;
  axes?: TowerAxis[];
  engine?: TowerEngineConfig;
  /** Duvar gibi dayanikliliga oynayan yapilar icin taban can carpani. */
  structureHealthMultiplier?: number;
  /** Kalinlastirma: seviye basina eklenen can orani. */
  structureHealthPerLevel?: number;
  cost: number;
  upgradeCost: number;
  range: number;
  /** Seviye basina menzil artisi (dunya birimi); yoksa ortak TOWER_RANGE_PER_LEVEL. */
  rangePerLevel?: number;
  damage: number;
  /** 1-10. seviyenin vurus hasari, tam sayi. Yoksa `damage` motorun seviye artisiyla buyuyor. */
  damageByLevel?: readonly number[];
  fireIntervalMs: number;
  projectileSpeed: number;
  /** @deprecated Engine attack.radius is authoritative. */
  aoeRadius?: number;
  /** @deprecated Engine statusEffects is authoritative. */
  slowMs?: number;
  color: number;
  resourceProvider?: TowerResourceProvider;
};

export type SkillDefinition = {
  id: string;
  name: string;
  description: string;
  cooldownMs: number;
};

export type CharacterDefinition = {
  id: CharacterId;
  displayName: string;
  role: string;
  theme?: string;
  summary: string;
  maxHp: number;
  speed: number;
  damage: number;
  fireIntervalMs: number;
  projectileSpeed: number;
  passive: string;
  ultimate: string;
  towers: TowerDefinition[];
  skills: SkillDefinition[];
};

export type DamageType = "physical" | "electric" | "psychic" | "fire" | "light" | "cellular" | "true" | "none";
export type HitType = "projectile" | "impact" | "focus" | "aura" | "contamination" | "curse" | "wave" | "slash" | "none";
export type MovementKind = "ground" | "air";
export type StatusEffectId = "slow" | "stun" | "fear" | "bind" | "convert" | "burn" | "bleed" | "chill" | "curse" | "mark" | "tracking" | "freeze";
export type EnemyRace = "meka" | "spaceBug" | "fourthDimensional" | "holyGuardian" | "fallen" | "golem";

export type ResistanceTable<T extends string> = Partial<Record<T, number>>;

export type EnemyCombatDefinition = {
  race: EnemyRace;
  maxHp: number;
  armor: number;
  healthRegenPerSecond: number;
  speed: number;
  shield: number;
  movementKind: MovementKind;
  reward: number;
  /**
   * Yapilara vurusun gucu.
   *
   * Tek bir sayi cunku dusmanin hedefi ne olursa olsun -- kule, duvar,
   * isci -- ayni kolu sallıyor. Yapida zirh dusuluyor, iscide dusulmuyor:
   * iscinin zirhi yok.
   *
   * Bu taban deger. Yapiya vurusta uzerine dalga carpani biniyor
   * (`getEnemyStructureDamageMultiplier`: 1. dalga x1, 20. dalga x2);
   * isciye temas hasari tabanin kendisi.
   */
  attack: number;
  /**
   * Menzilli vurus mesafesi. Yazilmayan dusman yalnizca bitisigine vurur.
   *
   * Kule menzilleriyle ayni olcekte (cogu kule 104-134): menzilli dusman
   * kuleye biraz daha yakindan vurur, yani duello kulenin lehine acilir
   * ama dusman bedava hedef degildir.
   */
  attackRange?: number;
  damageResistances?: ResistanceTable<DamageType>;
  hitTypeResistances?: ResistanceTable<HitType>;
  statusResistances?: ResistanceTable<StatusEffectId>;
  abilities?: string[];
};

export type EnemyRaceDefinition = {
  damageResistances: ResistanceTable<DamageType>;
};

export type DamagePacket = {
  amount: number;
  damageType: DamageType;
  hitType?: HitType;
};

export type DamageResult = {
  rawDamage: number;
  shieldDamage: number;
  hpDamage: number;
  totalDamage: number;
  remainingShield: number;
};

/**
 * Tek ve iki haneli sayilar (sahibin karari, 2026-12-24): "Hasarlar ve canlar
 * tek haneli olsa, yukselterek en fazla iki haneye cikilsa oyunun hesap
 * yapilabilirligi artar." Vurusun butun kurali:
 *
 *   hasar (tam sayi) -> zayifsa x2, direncliyse yarisi -> eksi zirh -> en az 1
 *
 * Kalkanin bir puani canin bir puani gibi tek hasarla gidiyor.
 */
/** Bir can cubugunun tasidigi en buyuk sayi; daha kalin dusmanda birden cok cubuk var. */
export const MAX_HP_PER_BAR = 99;

/** Kalan canin son cubuktaki sayisi ve kalan cubuk sayisi: 250 -> 52, 3 cubuk. */
export function getHealthBars(hp: number) {
  const left = Math.max(0, Math.ceil(hp - 1e-6));
  const bars = Math.max(1, Math.ceil(left / MAX_HP_PER_BAR));
  return { value: left - (bars - 1) * MAX_HP_PER_BAR, bars };
}

/** Bir pay ya da carpan uygulanmis hasarin tam sayisi: yuvarlanir, inen vurus en az 1. */
export function wholeDamage(amount: number) {
  return amount > 0 ? Math.max(1, Math.floor(amount + 0.5 + 1e-9)) : 0;
}

/**
 * Isaret gibi kosullu bir bonusun tam sayi karsiligi: yuvarlanir ama bonus
 * varsa en az +1 (2 hasarda "+%30" da gorunsun).
 */
export function amplifyWholeDamage(damage: number, multiplier: number) {
  if (damage <= 0 || multiplier === 1) return damage;
  return multiplier > 1 ? Math.max(damage + 1, wholeDamage(damage * multiplier)) : wholeDamage(damage * multiplier);
}

/**
 * Kart ve esyalarin yuzdeleri henuz duz sayiya cevrilmedi: 2 hasarin "+%8"i
 * 2,16. Kusurat atilmiyor, birikiyor; bir tam sayiya varinca vurus 1 fazla
 * vuruyor. Yuzdesiz kulede kusurat hic yok, her vurus kunyedeki sayi.
 */
export function takeWholeDamage(amount: number, carry = 0) {
  const total = Math.max(0, amount) + Math.max(0, carry);
  const damage = Math.floor(total + 1e-6);
  return { damage, carry: Math.max(0, total - damage) };
}

/**
 * Irkin zayif oldugu hasar tipi iki kat, direncli oldugu tip yari vuruyor.
 * Alti irkin hepsi ayni; menu ve bestiyer sayiyi bu tablodan okuyor.
 */
export const RACE_WEAKNESS = 1;
export const RACE_RESISTANCE = 0.5;

export const enemyRaceDefinitions = {
  meka: {
    damageResistances: {
      electric: -RACE_WEAKNESS,
      psychic: RACE_RESISTANCE
    }
  },
  spaceBug: {
    damageResistances: {
      cellular: -RACE_WEAKNESS,
      fire: RACE_RESISTANCE
    }
  },
  fourthDimensional: {
    damageResistances: {
      psychic: -RACE_WEAKNESS,
      physical: RACE_RESISTANCE
    }
  },
  holyGuardian: {
    damageResistances: {
      fire: -RACE_WEAKNESS,
      light: RACE_RESISTANCE
    }
  },
  fallen: {
    damageResistances: {
      light: -RACE_WEAKNESS,
      electric: RACE_RESISTANCE
    }
  },
  golem: {
    damageResistances: {
      physical: -RACE_WEAKNESS,
      cellular: RACE_RESISTANCE
    }
  }
} as const satisfies Record<EnemyRace, EnemyRaceDefinition>;

export const enemyCombatDefinitions = {
  grunt: {
    race: "meka",
    maxHp: 6,
    armor: 0,
    healthRegenPerSecond: 0,
    speed: 50,
    shield: 0,
    movementKind: "ground",
    reward: 12,
    attack: 12,
    damageResistances: {},
    hitTypeResistances: {},
    statusResistances: {}
  },
  /**
   * Kusatma: turtle stratejisinin cezasi.
   *
   * Yapilara belirgin sekilde artirilmis hasar verir ama canı dusuktur; duvar
   * ormek her seye cozum olmasin diye var. Kuleler onu kolay dusurur, yani
   * karsi-oyunu duvarin arkasina ates gucu koymak.
   */
  siege: {
    race: "meka",
    maxHp: 4.5,
    armor: 0,
    healthRegenPerSecond: 0,
    speed: 42,
    shield: 0,
    movementKind: "ground",
    reward: 15,
    attack: 10,
    damageResistances: {},
    hitTypeResistances: {},
    statusResistances: {}
  },
  /**
   * Zirhli Ezici: tank sinifi. Sahibin istegi (2026-12-09): cani ve kalkani
   * 1.5 kat (76 -> 114, 18 -> 27). Ayni govdeyle dogan Hasatci bundan
   * etkilenmiyor (`HARVESTER_BASE_MAX_HP`).
   */
  brute: {
    race: "meka",
    maxHp: 9.9,
    armor: 1,
    healthRegenPerSecond: 0.01,
    speed: 34,
    shield: 2.2,
    movementKind: "ground",
    reward: 18,
    attack: 24,
    damageResistances: {},
    hitTypeResistances: {},
    statusResistances: {
      slow: 0.2,
      fear: 0.25
    },
    abilities: ["heavy-body"]
  },
  runner: {
    race: "meka",
    maxHp: 4,
    armor: 0,
    healthRegenPerSecond: 0,
    speed: 90,
    shield: 0,
    movementKind: "ground",
    reward: 11,
    attack: 6,
    damageResistances: {},
    hitTypeResistances: {},
    statusResistances: {
      slow: 0.35
    },
    abilities: ["fast"]
  },
  shooter: {
    race: "meka",
    maxHp: 5.5,
    armor: 0,
    healthRegenPerSecond: 0.01,
    speed: 44,
    shield: 2.5,
    movementKind: "ground",
    reward: 14,
    attack: 9,
    attackRange: 108,
    damageResistances: {},
    hitTypeResistances: {},
    statusResistances: {},
    abilities: ["ranged-shot"]
  }
} as const satisfies Record<string, EnemyCombatDefinition>;

export function getEnemyCombatDefinition(enemyType: keyof typeof enemyCombatDefinitions): EnemyCombatDefinition {
  return enemyCombatDefinitions[enemyType];
}

export function getEnemyDamageResistances(
  definition: EnemyCombatDefinition,
  race: EnemyRace = definition.race
): ResistanceTable<DamageType> {
  return combineResistanceTables(enemyRaceDefinitions[race].damageResistances, definition.damageResistances);
}

export function combineResistanceTables<T extends string>(
  first: ResistanceTable<T> | undefined,
  second: ResistanceTable<T> | undefined
): ResistanceTable<T> {
  const combined: ResistanceTable<T> = {};
  for (const [key, value] of Object.entries(first ?? {}) as Array<[T, number]>) {
    combined[key] = value;
  }
  for (const [key, value] of Object.entries(second ?? {}) as Array<[T, number]>) {
    combined[key] = (combined[key] ?? 0) + value;
  }
  return combined;
}

/**
 * Dalga butcesinde zirhin agirligi (efektif can). Zirh hasardan cikarildigi
 * icin gercek etkisi kuleye bagli: 2 vurandan yarisini, 20 vurandan yirmide
 * birini aliyor. Butce orta bir kuleyi (5 hasar) olcu aliyor.
 */
export const ARMOR_BUDGET_REFERENCE_DAMAGE = 5;

export function getArmorBudgetMultiplier(armor: number) {
  const reference = ARMOR_BUDGET_REFERENCE_DAMAGE;
  return reference / Math.max(1, reference - armor);
}

/**
 * Direnci oyuncunun icerigine gore yeniden sekillendirir.
 *
 * Pozitif deger direnc, negatif deger zaaf. Delme yalnizca direnci,
 * buyutme yalnizca zaafi tutuyor: tek bir sayi ikisini birden kaydirsaydi
 * direnc delen bir kart, zaafi da kortelterek dogru hasar tipini
 * cezalandirirdi.
 */
export function shapeEnemyResistance(
  resistance: number,
  shaping: { resistancePierce?: number; weaknessBonus?: number } = {}
) {
  if (resistance > 0) {
    const pierce = Math.max(0, Math.min(1, shaping.resistancePierce ?? 0));
    return resistance * (1 - pierce);
  }
  if (resistance < 0) {
    return resistance * (1 + Math.max(0, shaping.weaknessBonus ?? 0));
  }
  return 0;
}

export function calculateDamageTaken(
  packet: DamagePacket,
  target: {
    armor: number;
    shield: number;
    damageResistances?: ResistanceTable<DamageType>;
    hitTypeResistances?: ResistanceTable<HitType>;
  },
  shaping: {
    resistancePierce?: number;
    weaknessBonus?: number;
    /** Kalkana giden hasarin ek carpani (Sunucu'nun Atici bilgisi). Kalkani asan kisim degismiyor. */
    shieldDamageMultiplier?: number;
  } = {}
): DamageResult {
  const amount = wholeDamage(packet.amount);
  const resistance = shapeEnemyResistance(target.damageResistances?.[packet.damageType] ?? 0, shaping);
  const resistanceMultiplier = Math.max(0, 1 - resistance);
  const rawHitTypeResistance = packet.damageType !== "true" && packet.hitType ? target.hitTypeResistances?.[packet.hitType] ?? 0 : 0;
  const hitTypeResistance = shapeEnemyResistance(rawHitTypeResistance, shaping);
  const hitTypeResistanceMultiplier = Math.max(0, 1 - hitTypeResistance);
  const typedDamage = wholeDamage(amount * resistanceMultiplier * hitTypeResistanceMultiplier);
  const armor = packet.damageType === "true" ? 0 : target.armor;
  const rawDamage = typedDamage > 0 ? Math.max(1, typedDamage - Math.round(armor)) : 0;
  const shieldMultiplier = Math.max(0, shaping.shieldDamageMultiplier ?? 1);
  const shieldDamage = Math.min(target.shield, Math.round(rawDamage * shieldMultiplier));
  const rawDamageAbsorbedByShield = shieldMultiplier > 0 ? Math.ceil(shieldDamage / shieldMultiplier) : 0;
  const hpDamage = Math.max(0, rawDamage - rawDamageAbsorbedByShield);

  return {
    rawDamage,
    shieldDamage,
    hpDamage,
    totalDamage: shieldDamage + hpDamage,
    remainingShield: Math.max(0, target.shield - shieldDamage)
  };
}

export function applyStatusResistance(durationMs: number, resistance = 0) {
  return Math.max(0, durationMs * Math.max(0, 1 - resistance));
}

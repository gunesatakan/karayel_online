import type { DamageType } from "../../combat.js";
import type { TowerDefinition } from "./types.js";

/** Delivery is independent of the hit type used by resistances, heat and cards.
 * Transfer roles gate field emission and projectile charging independently. */
export type TowerAttackProfile = Readonly<{
  delivery: "projectile" | "beam" | "spray" | "wave" | "aura" | "direct" | "orbit" | "none";
  damageType: DamageType;
  scope: "single" | "multi" | "area" | "chain" | "piercing" | "none";
  transfer: "giver" | "receiver" | "none";
}>;

function attack(delivery: TowerAttackProfile["delivery"], damageType: DamageType,
  scope: TowerAttackProfile["scope"], transfer: TowerAttackProfile["transfer"]): TowerAttackProfile {
  return { delivery, damageType, scope, transfer };
}

const idle = attack("none", "none", "none", "none");
const projectile = (type: DamageType, scope: TowerAttackProfile["scope"] = "single") =>
  attack("projectile", type, scope, "receiver");
const lightBeam = (scope: TowerAttackProfile["scope"]) => attack("beam", "light", scope, "giver");
const slowWave = attack("wave", "none", "area", "none");
const piercing = projectile("physical", "piercing");

const synthesis = {
  "dual-projectile": piercing,
  "copy-projectile": piercing,
  "kin-projectile": piercing,
  "copy-showcase": lightBeam("area"),
  "mirror-beam": lightBeam("piercing"),
  "burn-impact": lightBeam("area"),
  "kin-wave": slowWave,
  "kin-showcase": lightBeam("area")
};
export type ZeynepSynthesisMode = keyof typeof synthesis;

const variants = {
  "warrior-3": { isolated: attack("aura", "none", "area", "none") },
  "warrior-5": { overdrive: lightBeam("area") },
  "warrior-6": { chain: projectile("electric", "chain") },
  "zeynep-3": synthesis,
  "archer-2": { burst: attack("wave", "psychic", "area", "none") },
  "archer-3": { detonation: attack("direct", "psychic", "area", "none") },
  "archer-4": { links: attack("beam", "psychic", "multi", "none"), execute: attack("direct", "true", "single", "none") },
  "archer-5": { release: attack("direct", "psychic", "single", "none") }
};
type VariantMap = typeof variants;
export type TowerAttackMode = { [K in keyof VariantMap]: keyof VariantMap[K] }[keyof VariantMap];
type Definition = Pick<TowerDefinition, "id" | "damageType" | "resourceProvider" | "aoeRadius" | "engine">;

export function baseTowerAttackProfile(tower: Definition): TowerAttackProfile {
  const damage = tower.damageType ?? "physical";
  if (tower.resourceProvider) return idle;
  switch (tower.id) {
    case "wall-1":
    case "warehouse-1":
    case "repair-depot-1":
    case "warrior-2": // Sunucu relays another tower's attack.
    case "zeynep-3": // No shot without a valid formation.
      return idle;
    // With neighbours, Isolation launches a slowing shot via the default executor.
    case "warrior-3": return attack("projectile", "none", "single", "none");
    case "warrior-5": return attack("beam", damage, "single", "giver");
    case "zeynep-1": return projectile(damage, "piercing");
    case "zeynep-2": return attack("beam", damage, "area", "giver");
    case "zeynep-6": return slowWave;
    case "zeynep-7": return attack("aura", "none", "area", "none");
    case "zeynep-8": return attack("aura", "none", "area", "giver");
    case "archer-3": return attack("direct", damage, "area", "none");
    case "archer-4": return attack("beam", damage, "single", "none");
    case "archer-6": return projectile(damage, "area");
    case "onur-1": return attack("orbit", damage, "area", "none");
    // The default server executor launches a ballistic shot, including the
    // generated towers whose absent damage type resolves to physical.
    default: return projectile(damage, (tower.engine?.attack.radius ?? tower.aoeRadius ?? 0) > 0 ? "area" : "single");
  }
}

function modesFor(id: string): Partial<Record<TowerAttackMode, TowerAttackProfile>> | undefined {
  return variants[id as keyof VariantMap];
}

export function getTowerAttackProfile(tower: TowerDefinition, mode?: TowerAttackMode): TowerAttackProfile {
  const selected = mode && modesFor(tower.id)?.[mode];
  return selected ?? tower.attackProfile ?? baseTowerAttackProfile(tower);
}

/** The archive describes every supported form. The selected tower shows just its current form. */
export function getTowerAttackProfiles(tower: TowerDefinition): TowerAttackProfile[] {
  const modes = Object.values(modesFor(tower.id) ?? {});
  return tower.id === "zeynep-3" ? modes : [getTowerAttackProfile(tower), ...modes];
}

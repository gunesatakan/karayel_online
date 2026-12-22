import {
  enemyRaceDefinitions, getTowerAmmoUsage, isOperationalTower, towerCatalog, towerNeverAttacks,
  REPAIR_DEPOT_TOWER_ID, WALL_TOWER_ID, type DamageType, type EnemyRace, type TowerDefinition, type TowerSnapshot
} from "@karayel/shared";

export type BuildGroup = "towers" | "wall" | "supply";
export function buildGroupFor(definition: TowerDefinition): BuildGroup {
  if (definition.id === WALL_TOWER_ID) return "wall";
  if (definition.resourceProvider || definition.id === REPAIR_DEPOT_TOWER_ID || definition.id === "warehouse-1") return "supply";
  return "towers";
}

/** Only the stage modifier, before armor, unit-specific modifiers and cards. */
export function getRaceMatch(definition: TowerDefinition, race: EnemyRace) {
  if (towerNeverAttacks(definition) || definition.damage <= 0) return;
  // The tower tag selects cards. MatchRoom applies psychic damage on the curse death burst.
  const burst = definition.engine?.attack.executor === "curse-burst";
  const type = burst ? "psychic" : definition.damageType;
  if (!type || type === "none") return;
  const table: Partial<Record<DamageType, number>> = enemyRaceDefinitions[race].damageResistances;
  const resistance = table[type];
  return { type, burst, bonus: resistance ? Math.round(-resistance * 100) : 0 };
}

const consumers = new Map(Object.values(towerCatalog).flat()
  .filter((definition) => isOperationalTower(definition) && !definition.resourceProvider)
  .map((definition) => [definition.id, getTowerAmmoUsage(definition).kind]));

/** Show the lowest reserve among the player's active consumers, never stock in storage buildings. */
export function getSupplyOverview(towers: Iterable<TowerSnapshot>, ownerId?: string) {
  let energy: number | undefined;
  let ammo: number | undefined;
  for (const tower of towers) {
    if (!ownerId || tower.ownerId !== ownerId || (tower.hp ?? 1) <= 0 || tower.standby || tower.resourceProvider) continue;
    const usage = consumers.get(tower.definitionId);
    if (usage === undefined) continue;
    if (tower.energy !== undefined && tower.maxEnergy) energy = Math.min(energy ?? 1, tower.energy / tower.maxEnergy);
    if (usage === "ammo" && tower.shotFuel !== "energy" && tower.ammo !== undefined && tower.maxAmmo) {
      ammo = Math.min(ammo ?? 1, tower.ammo / tower.maxAmmo);
    }
  }
  const reserve = (value?: number): "empty" | "low" | "ok" | undefined =>
    value === undefined ? undefined : value <= 0 ? "empty" : value < 0.15 ? "low" : "ok";
  return { energy: reserve(energy), ammo: reserve(ammo) };
}

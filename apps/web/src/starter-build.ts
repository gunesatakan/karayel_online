import { getNextBuildCost, type TowerDefinition } from "@karayel/shared";
import { classifyTutorialBuild } from "./tutorial";

/**
 * Oyunun basinda sirayla kurdurulan dort bina (sahibin istegi, 2026-12-26):
 * enerji deposu, hammadde deposu, cephanelik, tamir merkezi. Sira sahadaki
 * yapilardan okunuyor; satilan ya da geri alinan bina yeniden isteniyor.
 */
export const STARTER_BUILD_KINDS = ["energy", "depot", "armory", "repairDepot"] as const;

export type StarterBuild = { definition: TowerDefinition; step: number; total: number; cost: number };

/** Siradaki bina. Hepsi kurulduysa ya da altin yetmiyorsa yok: oyuncu kilitli kalmasin. */
export function getNextStarterBuild(catalog: readonly TowerDefinition[], builtIds: readonly string[], gold: number, builtFacilityIds: readonly string[] = []): StarterBuild | undefined {
  const built = new Set<string>(builtIds.map(classifyTutorialBuild));
  const index = STARTER_BUILD_KINDS.findIndex((kind) => !built.has(kind));
  const definition = index < 0 ? undefined : catalog.find((entry) => classifyTutorialBuild(entry.id) === STARTER_BUILD_KINDS[index]);
  if (!definition) return undefined;
  const cost = getNextBuildCost(definition, builtFacilityIds);
  return gold < cost ? undefined : { definition, step: index + 1, total: STARTER_BUILD_KINDS.length, cost };
}

const TAP_SLOP_PX = 16;
type TapEvent = { pointerId: number; clientX: number; clientY: number };

/** Son birakisin tek parmakla ve kaymadan yapilip yapilmadigi; ikinci parmak basisi iptal ediyor. */
export class SingleTapTracker {
  isTap = false;
  private readonly active = new Set<number>();
  private start?: TapEvent;

  down(event: TapEvent) {
    this.active.add(event.pointerId);
    this.start = this.active.size === 1 ? event : undefined;
  }

  up(event: TapEvent) {
    const { start } = this;
    this.isTap = start?.pointerId === event.pointerId
      && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) <= TAP_SLOP_PX;
    this.cancel(event);
  }

  /** Birakmasi gelmeyecek basis (ya da birakistan sonraki yakalama kaybi). */
  cancel(event: { pointerId: number }) {
    this.active.delete(event.pointerId);
    if (this.start?.pointerId === event.pointerId) this.start = undefined;
  }
}

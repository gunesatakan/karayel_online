import type { AmmoType } from "./characters/common/types.js";

/**
 * Cephaneliklerin mermi is bolumu (sahibin istegi, 2026-12-27):
 *
 * - tek cephanelik turleri sirayla uretir;
 * - ikinci cephanelige bir tur ayrilir, o tur yalnizca orada uretilir;
 * - ucuncuyle her cephanelikte bir tur sabit;
 * - oyuncunun elle sectigi tur her zaman gecerli, otomatikler kalanlari paylasir.
 */
export const AMMO_PRODUCTION_TYPES: readonly AmmoType[] = ["bullet", "auraCrystal", "powerCrystal"];
/** Sirayla ureten cephanelik bu kadar mermiden sonra oteki ture geciyor. */
export const AMMO_PRODUCTION_BATCH = 5;

export type AmmoFactoryPlanInput = {
  /** Oyuncunun elle sectigi tur; yoksa otomatik. */
  manual?: AmmoType;
  /** Onceki planda bu cephanelige ayrilan tur: ayrilan is yer degistirmesin. */
  reserved?: AmmoType;
};
export type AmmoFactoryPlan = { types: AmmoType[]; reserved?: AmmoType };

/** `factories` kurulus sirasinda; `demand` o turu atan kule sayisi. */
export function planAmmoFactories(factories: readonly AmmoFactoryPlanInput[], demand: Partial<Record<AmmoType, number>>): AmmoFactoryPlan[] {
  const need = (type: AmmoType) => demand[type] ?? 0;
  const byNeed = (types: readonly AmmoType[]) => [...types].sort((a, b) => need(b) - need(a));
  const pinned = new Set(factories.flatMap(({ manual }) => manual ? [manual] : []));
  const unpinned = AMMO_PRODUCTION_TYPES.filter((type) => !pinned.has(type));
  const pool = unpinned.length > 0 ? unpinned : [...AMMO_PRODUCTION_TYPES];
  let open = [...pool];
  const plans: AmmoFactoryPlan[] = factories.map(({ manual }) => ({ types: manual ? [manual] : [] }));
  const reserve = (index: number, type: AmmoType) => {
    plans[index] = { types: [type], reserved: type };
    open = open.filter((entry) => entry !== type);
  };
  // Ilk otomatik cephanelik otekilere ayrilmayan turleri uretiyor; ilkine en az bir tur kaliyor.
  const [rotating, ...others] = factories.flatMap(({ manual }, index) => manual ? [] : [index]);
  // Once eski ayrimlar: sonradan otomatige donen cephanelik baskasinin turunu almasin.
  const waiting = others.filter((index) => {
    const { reserved } = factories[index];
    if (!reserved || open.length <= 1 || !open.includes(reserved)) return true;
    const top = byNeed(open)[0];
    if (need(reserved) === 0 && open.some((type) => type !== top && need(type) > 0)) return true;
    reserve(index, reserved);
    return false;
  });
  for (const index of waiting) {
    // En cok istenen tur, tasiyicisi hazir olan ilk cephanelikte kaliyor.
    if (open.length > 1) { reserve(index, byNeed(open)[1]); continue; }
    // Turden cok cephanelik: en cok istenen tur tekrarlaniyor.
    const { reserved } = factories[index];
    const type = reserved && pool.includes(reserved) && need(reserved) > 0 ? reserved : byNeed(pool)[0];
    plans[index] = { types: [type], reserved: type };
  }
  if (rotating !== undefined) {
    // Hicbir kulenin atmadigi tur sirayi yavaslatmasin; hic talep yoksa hepsi.
    const wanted = open.filter((type) => need(type) > 0);
    plans[rotating] = { types: wanted.length > 0 ? wanted : open };
  }
  return plans;
}

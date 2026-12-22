/**
 * Gaz: oyuncunun butun kulelerinin performansini gecici olarak iten pedal.
 *
 * Istemci yalnizca parmagin yerini (hedef, 0-1) yolluyor. Kulelere isleyen
 * deger sunucuda: basinca hizla hedefe cikiyor, birakinca arabanin gazdan ayak
 * cekilmis hali gibi suzulerek iniyor. Kulenin kendi kolu (`performance`) hic
 * degismiyor; gaz onun ustune, kalan payin orani kadar biniyor. Isi ve enerji
 * bedeli gazli degerden okundugu icin surekli basmak kuleleri kilitliyor.
 */
import type { TowerDefinition } from "./characters/common/types.js";
import { isOperationalTower } from "./tower-rules.js";

/** Kolun varsayilan yeri; ekranda %0. */
export const TOWER_PERFORMANCE_DEFAULT = 0.5;

/** Sifirdan tam gaza cikis suresi (duvar saati). */
export const THROTTLE_RISE_MS = 450;
/** Suzulme: hizla orantili surtunme ve sabit fren; tam gazdan sifira ~2.4 sn. */
const THROTTLE_COAST_DRAG_PER_SECOND = 0.9;
const THROTTLE_COAST_BRAKE_PER_SECOND = 0.12;

export function clampThrottle(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

/** Gazin `deltaMs` sonraki degeri. Tick suresinden bagimsiz: iki yarim adim bir tam adim. */
export function stepThrottle(current: number, target: number, deltaMs: number) {
  const from = clampThrottle(current);
  const goal = clampThrottle(target);
  const elapsed = Math.max(0, deltaMs);
  if (goal >= from) return Math.min(goal, from + elapsed / THROTTLE_RISE_MS);
  const floor = THROTTLE_COAST_BRAKE_PER_SECOND / THROTTLE_COAST_DRAG_PER_SECOND;
  const coasted = (from + floor) * Math.exp(-THROTTLE_COAST_DRAG_PER_SECOND * elapsed / 1000) - floor;
  return Math.max(goal, coasted);
}

/**
 * Kolun gazli degeri. Kapali kule (0) kapali kaliyor: oyuncu onu bilerek
 * susturdu. Tam gazda acik her kule sonuna kadar acik.
 */
export function applyThrottle(performance: number, throttle: number) {
  if (throttle <= 0 || performance <= 0 || performance >= 1) return performance;
  return performance + (1 - performance) * Math.min(1, throttle);
}

/**
 * Gaz bu kuleye isliyor mu. Araligi sabit kulede kol ritmi degistirmiyor;
 * gaz ona yalnizca isi ve enerji bedeli yazardi.
 */
export function respondsToThrottle(definition: Pick<TowerDefinition, "fireIntervalMs" | "resourceProvider" | "engine">) {
  if (definition.resourceProvider || !isOperationalTower(definition)) return false;
  return !definition.engine?.fixedFireInterval || Boolean(definition.engine.auras?.length);
}

/** Ekrandaki yuzde: varsayilan 0, tam acik 100, kapali -100; tel gibi iki haneye yuvarli. */
export function performanceToPercent(performance: number) {
  return Math.round(Math.max(0, Math.min(1, performance)) * 100) * 2 - 100;
}

export function percentToPerformance(percent: number) {
  return Math.max(0, Math.min(1, TOWER_PERFORMANCE_DEFAULT + percent / 200));
}

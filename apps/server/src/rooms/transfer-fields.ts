import { getSegmentRectEntry, type AbartiRailRect, type TransferField } from "@karayel/shared";

/** Local coordinates along a beam. Precomputed once per tick, shared by all shots. */
export type TransferBand = {
  towerId: string; field: TransferField; level: number;
  x: number; y: number; ux: number; uy: number; length: number; half: number; cone: boolean;
  bounds: AbartiRailRect;
};

export function transferBand(towerId: string, field: TransferField, level: number,
  x: number, y: number, endX: number, endY: number, width: number, cone = false): TransferBand | undefined {
  const length = Math.hypot(endX - x, endY - y);
  if (!(length > 0 && width > 0)) return;
  const ux = (endX - x) / length, uy = (endY - y) / length, half = width * 0.5;
  const dx = Math.abs(uy * half), dy = Math.abs(ux * half);
  return { towerId, field, level, x, y, ux, uy, length, half, cone, bounds: {
    left: Math.min(x, endX) - dx, right: Math.max(x, endX) + dx,
    top: Math.min(y, endY) - dy, bottom: Math.max(y, endY) + dy
  } };
}

const local = { left: 0, right: 0, top: 0, bottom: 0 };

/** First overlap of a swept projectile segment with a finite strip or a Kin cone.
 * The caller truncates the sweep at the first physical contact. Never sample just the end. */
export function transferEntry(band: TransferBand, x: number, y: number, endX: number, endY: number, radius: number) {
  const { bounds, ux, uy, length, half } = band;
  if (Math.max(x, endX) + radius < bounds.left || Math.min(x, endX) - radius > bounds.right ||
      Math.max(y, endY) + radius < bounds.top || Math.min(y, endY) - radius > bounds.bottom) return;
  const a = (x - band.x) * ux + (y - band.y) * uy;
  const b = (y - band.y) * ux - (x - band.x) * uy;
  const c = (endX - band.x) * ux + (endY - band.y) * uy;
  const d = (endY - band.y) * ux - (endX - band.x) * uy;
  if (!band.cone) {
    local.left = -radius;
    local.right = length + radius;
    local.top = -half - radius;
    local.bottom = half + radius;
    return getSegmentRectEntry(a, b, c, d, local);
  }
  // Clip against the two sloping edges and the flat end of the triangle.
  const slope = half / length;
  const pad = radius * Math.hypot(1, slope);
  let enter = 0, exit = 1;
  for (let edge = -1; edge <= 1; edge++) {
    const from = edge ? a * slope + pad + edge * b : length + radius - a;
    const to = edge ? c * slope + pad + edge * d : length + radius - c;
    if (from < 0 && to < 0) return;
    if (from < 0) enter = Math.max(enter, from / (from - to));
    if (to < 0) exit = Math.min(exit, from / (from - to));
  }
  return enter <= exit ? enter : undefined;
}

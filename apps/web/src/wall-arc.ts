/**
 * Elektrik duvari: karenin iki kosesindeki uclar arasinda ince, haki yesil ark.
 *
 * Goruntu `tools/build-wall-arc.py`den; kare duzeni ve olculer orayla ayni.
 * Duvar basina tek goruntu ve hepsi ayni doku ile derinlikte, yani tek cizim
 * cagrisi: her karede ucgenlenen bir Graphics degil.
 */
export const WALL_ARC_FRAME_WIDTH = 256;
export const WALL_ARC_FRAME_HEIGHT = 32;
/** Karenin iki ucu arasindaki mesafe, dokunun pikselinde. */
export const WALL_ARC_CELL_PX = 208;
export const WALL_ARC_FULL_FRAMES = 32;
export const WALL_ARC_GATE_FRAMES = 31;
/** Guc yok: ark sonuk, yalnizca uclar. */
export const WALL_ARC_OFF_FRAME = 63;
/** Dongu ~2,9 sn: ark titremiyor, agir agir dalgalaniyor. */
export const WALL_ARC_FRAME_MS = 90;
/** Secili duvarin arki bu kat kalin. */
export const WALL_ARC_SELECTED_WIDEN = 1.5;

/** `seed` duvarin yerinden: komsu duvarlar ayni kareyi gostermesin. */
export function getWallArcFrame(now: number, seed: number, gate: boolean, off: boolean) {
  if (off) return WALL_ARC_OFF_FRAME;
  const step = Math.floor(now / WALL_ARC_FRAME_MS) + seed;
  return gate ? WALL_ARC_FULL_FRAMES + step % WALL_ARC_GATE_FRAMES : step % WALL_ARC_FULL_FRAMES;
}

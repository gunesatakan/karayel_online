import type { DamageType } from "./combat.js";

/** A projectile keeps its own damage type. The first crossed field adds a single charge. */
export const TRANSFERS = {
  prism:   { field: "light", shot: "physical", radius: 1.65, targets: 2, fraction: 0.35 },
  surge:   { field: "light", shot: "electric", shieldMultiplier: 2, unshielded: 0.2 },
  expose:  { field: "light", shot: "psychic", bonus: 0.12, duration: 2000 },
  focus:   { field: "light", shot: "light", bonus: 0.35 },
  notch:   { field: "rail", shot: "physical" },
  arc:     { field: "rail", shot: "electric", radius: 2.25, targets: 1, fraction: 0.55 },
  drag:    { field: "rail", shot: "psychic", slow: 0.3, duration: 1600 },
  halo:    { field: "rail", shot: "light", radius: 1.35, targets: 4, fraction: 0.25 }
} as const;

export type TransferId = keyof typeof TRANSFERS;
export type TransferField = typeof TRANSFERS[TransferId]["field"];
export const TRANSFER_IDS = Object.keys(TRANSFERS) as TransferId[];
export type ProjectileTransferEvent = { id: string; kind: TransferId; x: number; y: number; angle: number };

const recipes: Record<TransferField, Partial<Record<DamageType, TransferId>>> = { light: {}, rail: {} };
for (const id of TRANSFER_IDS) {
  const { field, shot } = TRANSFERS[id];
  recipes[field][shot] = id;
}

export function getTransfer(field: TransferField, shot: DamageType) {
  return recipes[field][shot];
}

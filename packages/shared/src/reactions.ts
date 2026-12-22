import type { DamageType } from "./combat.js";

export type ReactionElement = Exclude<DamageType, "true" | "none">;

// Radii in map cells. The simulation and the client use the same footprint.
export const REACTIONS = {
  plasma:     { first: "fire", second: "electric", radius: 1.65, ordered: true },
  overheat:   { first: "electric", second: "fire", radius: 0, ordered: true },
  melt:       { first: "physical", second: "fire", radius: 0 },
  magnetic:   { first: "physical", second: "electric", radius: 0 },
  shatter:    { first: "physical", second: "light", radius: 1.8 },
  neural:     { first: "psychic", second: "electric", radius: 0 },
  panic:      { first: "psychic", second: "fire", radius: 0 },
  fracture:   { first: "psychic", second: "light", radius: 0 },
  combustion: { first: "cellular", second: "fire", radius: 0 },
  mutation:   { first: "cellular", second: "electric", radius: 1.75 },
  hemorrhage: { first: "cellular", second: "physical", radius: 0 },
  overload:   { first: "light", second: "electric", radius: 1.5 },
  solar:      { first: "light", second: "fire", radius: 1.45 }
} as const satisfies Record<string, { first: ReactionElement; second: ReactionElement; radius: number; ordered?: boolean }>;

export type ReactionId = keyof typeof REACTIONS;
export const TRACE_MS = 3000;
export const REACTION_LOCK_MS = 1500;
export const SOLAR_MS = 2400;
export const REACTION_IDS = Object.keys(REACTIONS) as ReactionId[];

const pairs = new Map<string, ReactionId>();
for (const key of REACTION_IDS) {
  const pair = REACTIONS[key];
  pairs.set(pair.first + "/" + pair.second, key);
  if (!("ordered" in pair)) pairs.set(pair.second + "/" + pair.first, key);
}

export function getReaction(first: DamageType, second: DamageType) {
  return pairs.get(first + "/" + second);
}

export type ReactionHit = { type: ReactionElement; tower: string; power: number };
export type ReactionState = {
  trace?: ReactionHit & { expires: number };
  readyAt?: number;
};

// Times are in game milliseconds. Only independent direct hits enter this function.
export function registerReactionHit(state: ReactionState, hit: ReactionHit, now: number) {
  if (now < (state.readyAt ?? 0) || hit.power <= 0) return;
  const old = state.trace;
  if (old && old.expires > now && old.tower !== hit.tower && old.type !== hit.type) {
    const kind = getReaction(old.type, hit.type);
    if (kind) {
      state.trace = undefined;
      state.readyAt = now + REACTION_LOCK_MS;
      // One powerful opener cannot turn every tiny laser hit into a full strength blast.
      const power = Math.min(Math.sqrt(old.power * hit.power), 3 * Math.min(old.power, hit.power));
      return { kind, power };
    }
  }
  state.trace = { ...hit, expires: now + TRACE_MS };
}

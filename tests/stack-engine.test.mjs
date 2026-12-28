import test from "node:test";
import assert from "node:assert/strict";
import { GAME_SPEED_MULTIPLIER, applyTowerStack, carryTowerStack, getTowerStackFlatDamage, getTowerStackMultiplier, resetTowerStack } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const damageStack = { id: "obsession", trigger: "sameTarget", stat: "damage", perStack: 0.2, max: 10, resetOn: "targetChange" };

test("stack eklenir ve üst sınırı aşmaz", () => {
  let state;
  for (let index = 0; index < 20; index += 1) {
    state = applyTowerStack(state, damageStack, { trigger: "sameTarget", now: index, targetId: "enemy-1" });
  }
  assert.equal(state.count, 10);
  assert.ok(Math.abs(state.value - 2) < 1e-9);
  assert.ok(Math.abs(getTowerStackMultiplier(state, damageStack, 20) - 3) < 1e-9);
});

test("sameTarget stack hedef değişince sıfırlanır", () => {
  let state = applyTowerStack(undefined, damageStack, { trigger: "sameTarget", now: 1, targetId: "enemy-1" });
  state = applyTowerStack(state, damageStack, { trigger: "sameTarget", now: 2, targetId: "enemy-2" });
  assert.equal(state.count, 1);
  assert.equal(state.targetId, "enemy-2");
});

test("storedDamage stack verilen miktarı kapasiteye kadar biriktirir", () => {
  const storage = { id: "mirror", trigger: "hit", stat: "storedDamage", perStack: 0.35 };
  let state = applyTowerStack(undefined, storage, { trigger: "hit", now: 1, amount: 100, maxValue: 50 });
  state = applyTowerStack(state, storage, { trigger: "hit", now: 2, amount: 100, maxValue: 50 });
  assert.equal(state.value, 50);
});

test("decayMs dolunca eski stackler temizlenir", () => {
  const expiring = { id: "doubt", trigger: "hit", stat: "slow", perStack: 0.1, decayMs: 1000 };
  const first = applyTowerStack(undefined, expiring, { trigger: "hit", now: 100 });
  const next = applyTowerStack(first, expiring, { trigger: "hit", now: 1100 });
  assert.equal(next.count, 1);
});

test("yalnız tanımlı reset sebebi stacki temizler", () => {
  const noTarget = { id: "rhythm", trigger: "hit", stat: "fireRate", perStack: 0.05, resetOn: "noTarget" };
  const state = applyTowerStack(undefined, noTarget, { trigger: "hit", now: 1 });
  assert.equal(resetTowerStack(state, noTarget, "waveEnd"), state);
  assert.equal(resetTowerStack(state, noTarget, "noTarget"), undefined);
});

test("uyuşmayan olay stack oluşturmaz", () => {
  assert.equal(applyTowerStack(undefined, damageStack, { trigger: "kill", now: 1 }), undefined);
});

test("kill ve wave tetikleyicileri kendi olaylarında stack üretir", () => {
  const killDefinition = { id: "kill-rage", trigger: "kill", stat: "damage", perStack: 0.1, max: 3 };
  const waveDefinition = { id: "wave-growth", trigger: "wave", stat: "damage", perStack: 0.2 };
  assert.equal(applyTowerStack(undefined, killDefinition, { trigger: "kill", now: 100 })?.value, 0.1);
  assert.equal(applyTowerStack(undefined, waveDefinition, { trigger: "wave", now: 100 })?.value, 0.2);
});

test("hedef değişince birikimin yarısı pencere içinde devrolur, geç kalınca biter", () => {
  const obsession = { id: "obsession", trigger: "sameTarget", stat: "damageFlat", perStack: 1, perLevelTier: true, max: 10, resetOn: "targetChange", carry: { share: 0.5, windowMs: 2000 } };
  const build = (hits) => {
    let state;
    for (let index = 0; index < hits; index += 1) state = applyTowerStack(state, obsession, { trigger: "sameTarget", now: 1000, targetId: "a" });
    return state;
  };
  const carry = (state, now) => carryTowerStack(state, obsession, { now, targetId: "b", windowMs: 2000 });
  assert.deepEqual([1, 5, 10].map((hits) => carry(build(hits), 3000)?.count ?? 0), [0, 2, 5]);
  assert.equal(carry(build(10), 3001), undefined);
  assert.equal(carryTowerStack(build(10), { ...obsession, carry: undefined }, { now: 1000, targetId: "b", windowMs: 2000 }), undefined);
  // Yarımın üstüne ekleniyor, hasar tam sayı kalıyor.
  const next = applyTowerStack(carry(build(5), 1500), obsession, { trigger: "sameTarget", now: 1600, targetId: "b" });
  assert.equal(next.count, 3);
  assert.deepEqual([1, 5, 10].map((level) => getTowerStackFlatDamage(next, obsession, level, 1600)), [3, 6, 9]);
});

test("sunucu: Obsesyon 2 oyun saniyesi içinde yeni hedefe yarım birikimle vuruyor, geç kalınca sıfırdan", () => {
  const vur = (gecikme) => {
    const room = createRoom("warrior");
    const client = { sessionId: "p1", send() {} };
    room.state.players.get("p1").gold = 100_000;
    room.placeTower(client, { ...findBuildableSpot(room, "warrior-4"), definitionId: "warrior-4" });
    const tower = [...room.towers.values()].at(-1);
    room.spawnEnemy();
    room.spawnEnemy();
    const [a, b] = [...room.enemies.values()];
    const realNow = Date.now;
    let now = realNow();
    Date.now = () => now;
    try {
      const taban = room.getTowerDamage(tower);
      for (let shot = 0; shot < 9; shot += 1) room.prepareTowerShot(tower, a);
      assert.equal(room.getTowerDamage(tower) - taban, 8);
      now += gecikme / GAME_SPEED_MULTIPLIER;
      room.prepareTowerShot(tower, b);
      const ilk = room.getTowerDamage(tower) - taban;
      room.prepareTowerShot(tower, b);
      return [ilk, room.getTowerDamage(tower) - taban, tower.focusStacks];
    } finally {
      Date.now = realNow;
    }
  };
  assert.deepEqual(vur(1900), [4, 5, 5]);
  assert.deepEqual(vur(2100), [0, 1, 1]);
});

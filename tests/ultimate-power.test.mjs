/**
 * Ulti gucu.
 *
 * Ulti hasari eskiden dalgayla kendiliginden buyuyordu; oyuncunun ustunde soz
 * hakki yoktu. Artik hasar sabit, buyumesi altina bagli: bes kademe, her
 * biri hasari ikiye katliyor, bedeli %50 artiyor.
 *
 * Buradaki testlerin tuttugu sozler: hasar dalgadan bagimsiz ve kademe egrisi
 * dogru. AttackLord ultisinde kademe sureyi uzatiyor
 * (atakan-drone-sequence.test.mjs).
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  ULTIMATE_POWER_BASE_COST,
  ULTIMATE_POWER_MAX_LEVEL,
  ZEYNEP_COLUMN_ULTIMATE_DAMAGE,
  canUpgradeUltimatePower,
  getUltimatePowerMultiplier,
  getUltimatePowerUpgradeCost
} from "../packages/shared/dist/index.js";
import { createRoom } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };

test("bes kademe var, her biri hasari ikiye katlar", () => {
  assert.equal(ULTIMATE_POWER_MAX_LEVEL, 5);
  assert.deepEqual(
    Array.from({ length: 6 }, (_, level) => getUltimatePowerMultiplier(level)),
    [1, 2, 4, 8, 16, 32]
  );
  // Sinirin otesi son kademede kalir; carpani ustunde bir sey yok.
  assert.equal(getUltimatePowerMultiplier(9), 32);
  assert.equal(getUltimatePowerMultiplier(-3), 1);
});

test("bedel 100'den baslar ve her kademede %50 artar", () => {
  assert.equal(ULTIMATE_POWER_BASE_COST, 100);
  assert.deepEqual(
    Array.from({ length: 5 }, (_, level) => getUltimatePowerUpgradeCost(level)),
    [100, 150, 225, 338, 506]
  );
  assert.equal(getUltimatePowerUpgradeCost(5), undefined, "son kademeden sonra alinacak sey yok");
});

test("odeyemeyen gelistiremez, tamamlayan da", () => {
  assert.equal(canUpgradeUltimatePower(0, 99), false);
  assert.equal(canUpgradeUltimatePower(0, 100), true);
  assert.equal(canUpgradeUltimatePower(5, 1_000_000), false);
});

test("Zeynep sutun ultisi dalgadan bagimsizdir", () => {
  const room = createRoom("zeynep");
  const olculen = new Set();
  for (const wave of [1, 3, 10, 20]) {
    room.waveStep = wave;
    olculen.add(room.getZeynepColumnUltimateDamage("p1"));
  }

  assert.equal(olculen.size, 1, `hasar dalgayla degisti: ${[...olculen].join(", ")}`);
  assert.equal([...olculen][0], ZEYNEP_COLUMN_ULTIMATE_DAMAGE);
});

test("gelistirme altini duser, kademeyi yukseltir ve hasari iki katlar", () => {
  const room = createRoom("zeynep");
  const player = room.state.players.get("p1");
  player.gold = 100;

  const oncekiHasar = room.getZeynepColumnUltimateDamage("p1");
  room.upgradeUltimatePower(client);

  assert.equal(player.ultimatePower, 1);
  assert.equal(player.gold, 0, "bedel dusulmedi");
  assert.equal(player.goldSpent, 100, "harcama kaydedilmedi");
  assert.equal(room.getZeynepColumnUltimateDamage("p1"), oncekiHasar * 2);
});

test("altin yetmiyorsa gelistirme olmaz", () => {
  const room = createRoom("warrior");
  const player = room.state.players.get("p1");
  player.gold = 99;

  room.upgradeUltimatePower(client);

  assert.equal(player.ultimatePower, 0, "bedava gelistirildi");
  assert.equal(player.gold, 99, "altin dusuruldu");
});

test("bes kademeden fazlasi alinamaz", () => {
  const room = createRoom("zeynep");
  const player = room.state.players.get("p1");
  player.gold = 1_000_000;

  let odenen = 0;
  for (let deneme = 0; deneme < 8; deneme += 1) {
    const oncekiAltin = player.gold;
    room.upgradeUltimatePower(client);
    odenen += oncekiAltin - player.gold;
  }

  assert.equal(player.ultimatePower, ULTIMATE_POWER_MAX_LEVEL);
  assert.equal(odenen, 100 + 150 + 225 + 338 + 506, "toplam bedel egriyle uyusmuyor");
  assert.equal(room.getZeynepColumnUltimateDamage("p1"), ZEYNEP_COLUMN_ULTIMATE_DAMAGE * 32);
});

test("ulti gucu anlik goruntude oyuncuya bildirilir", () => {
  // Istemci kademeyi kendi sayamaz: bedel ve carpan sunucudan gelmeli, yoksa
  // dugmedeki fiyat ile gercek fiyat ayrisir.
  const room = createRoom("warrior");
  const player = room.state.players.get("p1");
  player.gold = 250;
  room.upgradeUltimatePower(client);

  const own = room.getSnapshot().players.find((entry) => entry.id === "p1");
  assert.equal(own?.ultimatePower, 1);
});

/**
 * Cephanelik, hammadde deposu ve tamir merkezi (sahibin kararı, 2026-12-27):
 * ilki normal bedelle, sonraki her biri 5000 altın. Yıkılan binanın yerine
 * yenisi de 5000: oyuncu ilkini korumak zorunda.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { EXTRA_FACILITY_COST, getNextBuildCost, getTowerBuildCost, isCoreFacility, PLAYABLE_CHARACTER_IDS, resolveTowerRefund, towerCatalog } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const { getNextStarterBuild } = await importWebModule("apps/web/src/starter-build.ts");
const client = { sessionId: "p1", send() {} };
const KINDS = ["warrior-7", "warehouse-1", "repair-depot-1"];

function start(gold = 20_000) {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  room.clients = [client];
  room.setupPhase = true;
  const player = room.state.players.get("p1");
  player.gold = gold;
  return { room, player };
}

function build(room, definitionId, options) {
  const result = room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId }, options);
  return result === "placed" ? [...room.towers.values()].at(-1) : result;
}

/** Kurulumun altın bedeli. */
function pay(room, player, definitionId) {
  const before = player.gold;
  assert.equal(typeof build(room, definitionId), "object", `${definitionId} kurulamadı`);
  return before - player.gold;
}

test("bedel 5000 ve yalnız bu üç bina türünde", () => {
  assert.equal(EXTRA_FACILITY_COST, 5000);
  for (const character of PLAYABLE_CHARACTER_IDS) {
    const paid = towerCatalog[character].filter(isCoreFacility);
    assert.equal(paid.length, 3, character);
    for (const definition of towerCatalog[character]) {
      assert.equal(getNextBuildCost(definition, []), getTowerBuildCost(definition.cost));
      assert.equal(getNextBuildCost(definition, [definition.id]), paid.includes(definition) ? 5000 : getTowerBuildCost(definition.cost), definition.id);
    }
  }
});

for (const id of KINDS) {
  test(`${id}: ilki normal, ikincisi ve yıkılanın yenisi 5000`, () => {
    const { room, player } = start();
    const normal = getTowerBuildCost(towerCatalog.warrior.find((entry) => entry.id === id).cost);
    assert.equal(pay(room, player, id), normal);
    assert.equal(pay(room, player, id), 5000);
    for (const tower of room.towers.values()) tower.hp = 0;
    room.clearDestroyedStructures();
    assert.equal(room.towers.size, 0);
    assert.equal(pay(room, player, id), 5000);
    player.gold = 4999;
    assert.equal(build(room, id), "gold");
  });
}

test("hazırlıkta geri alınan ilk bina yeniden normal bedelle kuruluyor; dalgada satılan kurulmuyor", () => {
  const { room, player } = start();
  const first = build(room, "warrior-7");
  room.sellTower(client, { towerId: first.id });
  assert.equal(player.gold, 20_000);
  const again = build(room, "warrior-7");
  assert.equal(again.buildGold, first.buildGold);
  room.setupPhase = false;
  room.sellTower(client, { towerId: again.id });
  assert.equal(pay(room, player, "warrior-7"), 5000);
});

test("satış ödenenin yarısını veriyor; iade çarpanı kâr ettirmiyor", () => {
  const tower = { cost: 48, level: 1, buildGold: 5000 };
  assert.equal(resolveTowerRefund(tower, {}).amount, 2500);
  assert.equal(resolveTowerRefund(tower, { refundMultiplier: 3 }).amount, 5000);
});

test("kuyrukta bekleyen ilk bina ikinciyi pahalı yapıyor", () => {
  const { room } = start();
  const out = {};
  const spot = findBuildableSpot(room, "warehouse-1");
  room.placeTower(client, { ...spot, definitionId: "warehouse-1" }, { validateOnly: true, pendingIds: ["warehouse-1"], out });
  assert.equal(out.cost, 5000);
});

test("eski kayıtta ayakta duran bina ilk hakkı kullanmış sayılıyor", () => {
  const { room, player } = start();
  player.shopOffers = [];
  build(room, "warehouse-1");
  player.builtFacilityIds = [];
  room.migrateLegacyLoadout();
  room.migrateLegacyLoadout();
  assert.deepEqual(player.builtFacilityIds, ["warehouse-1"]);
});

test("başlangıç şeridi 5000'lik binayı normal bedelle göstermiyor", () => {
  const catalog = towerCatalog.warrior;
  const built = ["warrior-8", "repair-depot-1", "warrior-7"];
  assert.equal(getNextStarterBuild(catalog, built, 2000, ["warehouse-1"]), undefined);
  assert.equal(getNextStarterBuild(catalog, built, 6000, ["warehouse-1"]).cost, 5000);
});

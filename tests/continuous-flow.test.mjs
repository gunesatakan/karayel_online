import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheckpointStore } from "../apps/server/dist/rooms/checkpoint-store.js";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import { cardCatalog, drawCards, drawShopOffers, getChestItem, isWaveEndOnlyChoice, shopCatalog, FINAL_WAVE } from "../packages/shared/dist/index.js";
import { findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { finishWave } from "./helpers/flow.mjs";

const base = { autoStart: true, ownerSecret: "f".repeat(48), characterId: "warrior", playerName: "Test", stage: 1 };

async function create(t, id, config = {}) {
  const options = { ...base, ...config };
  const room = new MatchRoom();
  room.roomId = id;
  room.setSimulationInterval = () => {};
  room.broadcast = () => {};
  room.setPrivate = async () => {};
  room.reportRoomError = (source, error) => { throw error; };
  await room.onCreate(options);
  const sent = [];
  const client = { sessionId: id, send: (type, payload) => sent.push({ type, payload }), ref: { bufferedAmount: 0 } };
  room.clients.push(client);
  room.onJoin(client, options);
  t.after(() => room.onDispose());
  return { room, client, sent, player: room.state.players.get(id) };
}

function start(room, client) {
  room.setupReadyPlayerIds.add(client.sessionId);
  room.tryFinishSetupPhase();
  assert.equal(room.setupPhase, false);
}

test("kayittan donen macta ilk hazirligin kulesi tam iadeyle satilamiyor; hazirlik kaydinda geri alim suruyor", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nexhold-flow-"));
  MatchRoom.checkpoints = new CheckpointStore(dir);
  t.after(() => { MatchRoom.checkpoints = undefined; rmSync(dir, { recursive: true, force: true }); });
  const { room, client, player } = await create(t, "ilk");
  player.gold = 5000;
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()][0];
  const cost = 5000 - player.gold;
  assert.ok(cost > 0);
  const sell = (target, by) => {
    const owner = target.state.players.get(by.sessionId);
    const before = owner.gold;
    target.sellTower(by, { towerId: tower.id });
    return owner.gold - before;
  };
  start(room, client);
  room.onDispose();
  const first = await create(t, "hazirlik", { resumeCheckpoint: true });
  assert.equal(first.room.setupPhase, true);
  assert.equal(sell(first.room, first.client), cost, "dalga baslamadan geri alim tam iade");
  first.room.onDispose();

  const again = await create(t, "ikinci", { resumeCheckpoint: true });
  start(again.room, again.client);
  finishWave(again.room);
  again.room.onDispose();
  const later = await create(t, "ucuncu", { resumeCheckpoint: true });
  assert.equal(later.room.wave, 2);
  assert.equal(later.room.setupPhase, true);
  const refund = sell(later.room, later.client);
  assert.ok(refund > 0 && refund < cost, `iade ${refund}, bedel ${cost}`);
});

test("yaratici mod secilen dalgada kaliyor ve deneme bitince akis duruyor", async (t) => {
  const { room, client } = await create(t, "yaratici", { creative: true });
  room.creativeSetWave(client, { wave: 9 });
  room.creativeSpawnEnemies(client, { count: 1 });
  assert.equal(room.setupPhase, false);
  room.waveSpawned = room.waveTarget;
  room.spawnCooldownMs = 0;
  room.updateSpawning(5000);
  assert.equal(room.wave, 9);
  room.enemies.clear();
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    room.updateSpawning(1);
    now += 3000;
    room.updateSpawning(1);
  } finally {
    Date.now = realNow;
  }
  assert.equal(room.wave, 9);
  assert.equal(room.setupPhase, true);
  assert.equal(room.waveSpawned, 0);
  assert.equal(room.matchResult, undefined);
});

test("Nexus Kalkani dalga ortasinda alininca o dalgada da tutuyor, hazirlikta dalga basini bekliyor", async (t) => {
  const buy = ({ room, client, player }) => {
    player.gold = 50_000;
    player.shopOffers = [getChestItem("nexus-kalkani")];
    room.buyShopItem(client, { itemId: "nexus-kalkani" });
    assert.deepEqual(player.ownedCardIds, ["nexus-kalkani"]);
  };
  const setup = await create(t, "hazir");
  buy(setup);
  assert.equal(setup.player.nexusShieldCharges, 0);
  start(setup.room, setup.client);
  assert.equal(setup.player.nexusShieldCharges, 1);
  const mid = await create(t, "orta");
  start(mid.room, mid.client);
  buy(mid);
  assert.equal(mid.player.nexusShieldCharges, 1);
});

test("son dalgada yalnizca dalga sonunda isleyen esya cikmiyor ve satilmiyor", async (t) => {
  const dead = new Set([...cardCatalog, ...shopCatalog].filter(isWaveEndOnlyChoice).map(({ id }) => id));
  for (const id of ["nexus-tamiri", "muharebe-odenegi", "temiz-sicil", "garnizon-maasi", "harp-akademisi", "temiz-ders", "savas-tazminati", "ders-defteri", "darphane-modulu"]) assert.ok(dead.has(id), id);
  assert.ok(!dead.has("nexus-kalkani"));
  const all = (wave) => {
    const towers = [];
    return [
      ...drawCards({ wave, count: 999, preferredAxes: ["dps"], towers, ownedCardIds: [] }),
      ...drawShopOffers({ wave, count: 999, preferredAxes: ["dps"], towers, ownedItemIds: [] })
    ].map(({ id }) => id).filter((id) => dead.has(id));
  };
  assert.deepEqual(all(FINAL_WAVE), []);
  assert.equal(all(FINAL_WAVE - 1).length, dead.size);

  const { room, client, player, sent } = await create(t, "son");
  start(room, client);
  room.wave = FINAL_WAVE;
  player.gold = 50_000;
  player.shopOffers = [getChestItem("muharebe-odenegi")];
  room.buyShopItem(client, { itemId: "muharebe-odenegi" });
  assert.equal(player.gold, 50_000);
  assert.equal(sent.at(-1).payload.key, "shop.depositTooLate");
});

test("istemci: altinla onarim dalgada da acik; sesler yalniz dogmamis dusmani sayiyor; fiyat acik pencerede tazeleniyor", () => {
  const scene = readFileSync(new URL("../apps/web/src/scenes/GameScene.ts", import.meta.url), "utf8");
  const repair = scene.slice(scene.indexOf("private getRepairState("), scene.indexOf("private getRepairState(") + 1400);
  assert.doesNotMatch(repair, /setupPhase/);
  assert.equal(scene.match(/enemiesLeft: this\.getUnspawnedEnemyCount\(snapshot\)/g)?.length, 2);
  assert.match(scene, /this\.refreshPurchaseDialogPrice\(\);/);
});

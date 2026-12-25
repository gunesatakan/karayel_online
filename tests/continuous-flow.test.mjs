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

function useStore(t) {
  const dir = mkdtempSync(join(tmpdir(), "nexhold-flow-"));
  MatchRoom.checkpoints = new CheckpointStore(dir);
  t.after(() => { MatchRoom.checkpoints = undefined; rmSync(dir, { recursive: true, force: true }); });
}

/** Sahte saat: irk zamanlayicilari ve yavaslatmalar duvar saatiyle. */
function fakeClock(t) {
  const real = Date.now;
  const clock = { now: real() };
  Date.now = () => clock.now;
  t.after(() => { Date.now = real; });
  clock.run = (room, ms) => { for (let at = 0; at < ms; at += 50) { clock.now += 50; room.update(50); } };
  return clock;
}

const view = (enemies) => [...enemies].map(({ id, type, race, x, y, hp, maxHp, shield, champion, special, raceTrait }) => ({
  id, type, race, x, y, hp, maxHp, shield, champion: Boolean(champion), special: special?.kind, cargo: special?.harvest?.total,
  trait: raceTrait?.trait, stacks: raceTrait?.stacks
}));

for (const stage of [1, 2, 3, 4, 5]) {
  test(`kayittan donen macta sahadaki dusmanlar yerinde ve canlariyla donuyor (asama ${stage})`, async (t) => {
    useStore(t);
    const clock = fakeClock(t);
    const { room, client } = await create(t, "ilk", { stage });
    room.bases.get("team").maxHp = room.bases.get("team").hp = 1e6;
    start(room, client);
    room.wave = 11;
    room.planWaveSpawns(11);
    for (let guard = 0; room.wave === 11 && guard < 400; guard += 1) {
      clock.run(room, 500);
      for (const enemy of room.enemies.values()) if (enemy.hp > 3) enemy.hp -= 1;
    }
    assert.equal(room.wave, 12);
    // Ayni sahayi gecisten hemen sonra, uzerinde etkiler varken kaydet.
    const [slowed] = room.enemies.values();
    slowed.slowUntil = clock.now + 60_000;
    slowed.dominatedUntil = clock.now + 60_000;
    slowed.dominatedOwnerId = "ilk";
    room.saveCheckpoint(true);
    const before = view(room.enemies.values());
    assert.ok(before.length > 5, `${before.length} dusman`);
    room.onDispose();
    clock.now += 3_600_000;

    const back = await create(t, "ikinci", { stage, resumeCheckpoint: true });
    assert.equal(back.room.setupPhase, true);
    assert.deepEqual(view(back.room.pausedField.enemies), before);
    assert.equal(back.room.enemies.size, 0, "bekleyen saha hedef olmuyor");
    const wire = back.room.getSnapshot();
    assert.deepEqual(wire.enemies.map(({ id }) => id), before.map(({ id }) => id));
    assert.ok(wire.team.enemiesLeft >= before.length);
    back.room.onMessageHandlers["snapshot:requestFull"].callback(back.client, {});
    const full = back.sent.findLast(({ type }) => type === "snapshot:full").payload;
    assert.deepEqual(full.enemies.map(({ id, type, race }) => ({ id, type, race })), before.map(({ id, type, race }) => ({ id, type, race })));

    // Bekleme mola degil: saha donuk, sogutma ve beceri sayaci duruyor.
    back.player.skill1CooldownMs = 5000;
    back.player.ultimateCharge = 10;
    clock.run(back.room, 5000);
    assert.deepEqual(view(back.room.pausedField.enemies), before);
    assert.equal(back.player.skill1CooldownMs, 5000);
    assert.equal(back.player.ultimateCharge, 10);

    // Hazirlikta yeniden cikmak sahayi silmiyor.
    back.room.saveCheckpoint();
    back.room.onDispose();
    clock.now += 60_000;
    const again = await create(t, "ucuncu", { stage, resumeCheckpoint: true });
    assert.deepEqual(view(again.room.pausedField.enemies), before);
    start(again.room, again.client);
    assert.equal(again.room.pausedField, undefined);
    assert.deepEqual(view(again.room.enemies.values()), before);
    const freed = again.room.enemies.get(slowed.id);
    assert.equal(freed.dominatedUntil, 0);
    assert.equal(freed.slowUntil, 0);
    for (const { raceTrait } of again.room.enemies.values()) {
      if (raceTrait) assert.ok(raceTrait.phaseAt > clock.now - 60_000, "irk saati kaydirilmadi");
    }
    again.room.bases.get("team").hp = 1e6;
    clock.run(again.room, 20_000);
    const moved = before.filter(({ id, x, y }) => { const enemy = again.room.enemies.get(id); return !enemy || enemy.x !== x || enemy.y !== y; });
    assert.ok(moved.length > before.length / 2, `${moved.length}/${before.length} yurudu`);
  });
}

test("kayittan donen macta kule sogumuyor; mac basi hazirliginda soguyor", async (t) => {
  useStore(t);
  const clock = fakeClock(t);
  const { room, client, player } = await create(t, "ilk");
  player.gold = 5000;
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()][0];
  tower.temperature = 80;
  clock.run(room, 2000);
  assert.ok(tower.temperature < 80);
  start(room, client);
  tower.temperature = 80;
  finishWave(room);
  room.onDispose();
  const back = await create(t, "ikinci", { resumeCheckpoint: true });
  clock.run(back.room, 5000);
  assert.equal(back.room.towers.get(tower.id).temperature, 80);
  start(back.room, back.client);
  clock.run(back.room, 1000);
  assert.ok(back.room.towers.get(tower.id).temperature < 80);
});

test("kayittan donen saha beklerken bedava kazanc yok: operator, isci, isi, beceri ve dolu kare", async (t) => {
  useStore(t);
  const clock = fakeClock(t);
  const { room, client, player } = await create(t, "ilk");
  start(room, client);
  room.bases.get("team").maxHp = room.bases.get("team").hp = 1e6;
  clock.run(room, 12_000);
  finishWave(room, { keepFirst: true });
  assert.ok(room.enemies.size > 0);
  const [body] = room.operatorBodies.values();
  body.hp = 72;
  body.lastDamageAt = clock.now;
  const [worker] = [...room.drones.values()].filter(({ maxHp }) => maxHp !== undefined);
  room.drones.delete(worker.id);
  room.workerRespawnAt.set(worker.id, clock.now + 20_000);
  player.ultimateCharge = 100;
  room.saveCheckpoint(true);
  room.onDispose();
  clock.now += 3_600_000;

  const back = await create(t, "ikinci", { resumeCheckpoint: true });
  const workers = () => [...back.room.drones.values()].filter(({ maxHp }) => maxHp !== undefined).length;
  const [again] = back.room.operatorBodies.values();
  const count = workers();
  clock.run(back.room, 60_000);
  assert.equal(again.hp, 72, "operator beklerken iyilesti");
  assert.equal(workers(), count, "olen isci beklerken dondu");

  const exchanged = [];
  back.room.updateHeatExchange = () => exchanged.push("degisim");
  back.room.updateHeatBleed = () => exchanged.push("kopru");
  clock.run(back.room, 200);
  assert.deepEqual(exchanged, []);

  back.room.useUltimate(back.client, {});
  back.room.useSkill(back.client, { slot: 0 });
  assert.equal(back.player.ultimateCharge, 100);
  assert.equal(back.player.skill1CooldownMs, 0);
  assert.deepEqual(back.sent.filter(({ type }) => type === "skill:rejected").map(({ payload }) => payload), [{ slot: -1, reason: "paused" }, { slot: 0, reason: "paused" }]);

  const ground = back.room.pausedField.enemies.filter(({ movementKind }) => movementKind !== "air");
  assert.ok(ground.length > 0);
  for (const { x, y } of ground) assert.equal(back.room.canPlaceTower(x, y, "warrior-1"), false, "dusmanin ustune kule");

  const reach = Math.max(...back.room.pausedField.enemies.map((enemy) => enemy.body.reach));
  start(back.room, back.client);
  assert.ok(back.room.enemyBodyReachMax >= reach, "govde payi sifir kaldi");
  clock.run(back.room, 1000);
  assert.equal(workers(), count, "isci bekleme suresi kaymadi");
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

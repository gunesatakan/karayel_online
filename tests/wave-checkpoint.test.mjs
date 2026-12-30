import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheckpointStore } from "../apps/server/dist/rooms/checkpoint-store.js";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import { cardCatalog, getShopItem, getWaveFirstStep, getShopItemPrice, shopCatalog } from "../packages/shared/dist/index.js";
import { findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { clearWave, finishWave } from "./helpers/flow.mjs";

const options = { autoStart: true, ownerSecret: "f".repeat(48), characterId: "warrior", playerName: "Atakan", stage: 2 };

async function create(id, config = options) {
  const room = new MatchRoom();
  room.roomId = id;
  room.setSimulationInterval = () => {};
  room.broadcast = () => {};
  room.setPrivate = async () => {};
  room.reportRoomError = (source, error) => { throw error; };
  await room.onCreate(config);
  const client = { sessionId: id, send() {}, ref: { bufferedAmount: 0 } };
  room.clients.push(client);
  room.onJoin(client, config);
  return { room, client };
}

function useStore(t) {
  const dir = mkdtempSync(join(tmpdir(), "nexhold-"));
  MatchRoom.checkpoints = new CheckpointStore(dir);
  t.after(() => {
    for (const room of MatchRoom.rooms.values()) room.onDispose();
    MatchRoom.checkpoints = undefined;
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test("wave boundary survives disposal with rewards, open shop, towers and ownership intact", async t => {
  const dir = useStore(t);
  const { room, client } = await create("first");
  assert.equal(readdirSync(dir).length, 1);
  const player = room.state.players.get("first");
  player.gold = 950;
  const spot = findBuildableSpot(room, "warrior-1");
  room.placeTower(client, { ...spot, definitionId: "warrior-1" });
  const tower = [...room.towers.values()][0];
  assert.ok(tower);
  tower.waveDamageDealt = 123;
  tower.hp = 5;
  room.bases.get("team").hp = 61;
  room.resourceNodeRemaining.set("test", 25);
  clearWave(room);
  // Kartlar secildi, magaza acik.
  Object.assign(player, { cardPicksLeft: 0, cardOffers: [], shopOffers: [getShopItem("peltier-plakasi")] });
  room.saveCheckpoint();
  assert.equal(room.wave, 2);
  const gold = player.gold;
  player.gold = 1;
  await assert.rejects(create("duplicate", { ...options, resumeCheckpoint: true }), /MATCH_ACTIVE/);
  room.onDispose();
  await assert.rejects(create("wrong", { ...options, resumeCheckpoint: true, ownerSecret: "x".repeat(48) }), /CHECKPOINT_MISSING/);
  const { room: next, client: returned } = await create("second", { ...options, resumeCheckpoint: true, stage: 1 });
  assert.equal(next.stage, 2);
  assert.equal(next.wave, 2);
  // Kurulum molasina donuldu (dalga ortasindaki dolu saha: continuous-flow).
  assert.equal(next.setupPhase, true);
  assert.equal(next.waveSpawned, 0);
  assert.equal(next.enemies.size, 0);
  assert.equal(next.runId, room.runId);
  assert.equal(next.state.players.get("second").gold, gold);
  assert.deepEqual([...next.bases.keys()], ["team"]);
  assert.equal(next.bases.get("team").hp, 61);
  assert.equal(next.towers.get(tower.id).hp, tower.maxHp, "dalga sonunda kule yenilenmedi");
  assert.equal(next.towers.get(tower.id).ownerId, "second");
  assert.equal(next.towers.get(tower.id).lastWaveDamage, 123);
  assert.equal(next.resourceNodeRemaining.get("test"), 25);
  assert.deepEqual(next.state.players.get("second").shopOffers.map(({ id }) => id), ["peltier-plakasi"]);
  assert.deepEqual(next.runLedger.latestWave, room.runLedger.latestWave);
  assert.equal(next.getSnapshot().team.wave, 2);
  next.update(50);
  next.onMessageHandlers["match:end"].callback(returned, {});
  await next.onLeave(returned, true);
  assert.deepEqual(readdirSync(dir), []);
});

test("co-op resumes one shared room, admits only the right seats and keeps teammates after End", async t => {
  const dir = useStore(t);
  const a = { ...options, autoStart: false };
  const b = { ...a, ownerSecret: "b".repeat(48), playerName: "B", characterId: "zeynep" };
  const { room, client } = await create("party", a);
  const join = (target, sessionId, config) => {
    const user = { sessionId, ref: { bufferedAmount: 0 }, send() {} };
    target.onJoin(user, config);
    target.clients.push(user);
    return user;
  };
  join(room, "friend", b);
  for (const p of room.state.players.values()) p.ready = true;
  room.startLobbyMatch(client);
  assert.ok(room.gameStarted);
  room.state.players.get("friend").gold = 875;
  finishWave(room);
  assert.equal(room.wave, 2);
  const gold = room.state.players.get("friend").gold;
  assert.equal(readdirSync(dir).length, 1);
  room.onDispose();
  const resume = { resumeSeat: true, resumeCheckpoint: true, resumeRoomId: "party" };
  await assert.rejects(create("intruder", { ...resume, ownerSecret: "c".repeat(48) }), /SEAT_UNAVAILABLE/);
  const { room: next, client: friend } = await create("second", { ...b, ...resume });
  assert.equal(next.roomId, "party");
  assert.equal(next.state.players.get("second").gold, gold);
  await assert.rejects(create("duplicate", { ...a, ...resume }), /MATCH_ACTIVE/);
  assert.throws(() => join(next, "fake", { ...resume, ownerSecret: "c".repeat(48) }), /SEAT_UNAVAILABLE/);
  join(next, "first", { ...a, resumeSeat: true });
  assert.equal(next.state.players.size, 2);
  assert.equal(next.wave, 2);
  next.setupPhase = false;
  next.onMessageHandlers["match:end"].callback(friend, {});
  assert.equal(next.seatOwners.size, 1);
  assert.equal(next.endedByOwner, false);
  next.onDispose();
  await assert.rejects(create("left", { ...b, ...resume }), /SEAT_UNAVAILABLE/);
  const { room: final } = await create("third", { ...a, ...resume });
  final.finishMatch("defeat");
  assert.deepEqual(readdirSync(dir), []);
});

test("empty room does not spawn, and combat disconnect keeps pre-wave setup", async t => {
  useStore(t);
  const { room, client } = await create("first");
  room.state.players.get("first").gold = 888;
  room.setupReadyPlayerIds.add(client.sessionId);
  room.tryFinishSetupPhase();
  assert.equal(room.setupPhase, false);
  room.state.players.get("first").gold = 777;
  room.clients.splice(0);
  room.allowReconnection = () => Promise.reject(new Error("timeout"));
  await room.onLeave(client, false);
  for (let i = 0; i < 50; i++) room.update(50);
  assert.equal(room.waveSpawned, 0);
  room.onDispose();
  const { room: next } = await create("second", { ...options, resumeCheckpoint: true });
  assert.equal(next.state.players.get("second").gold, 888);
  assert.equal(next.setupPhase, true);
});

test("eski kayittaki envanter: takilmamis esya duser, dalganin taban fiyati altin olarak doner", async t => {
  useStore(t);
  const { room } = await create("first");
  const player = room.state.players.get("first");
  player.gold = 500;
  // Envanterli surumun kaydi: iki takilmamis esya ve uc teklif.
  player.inventoryItemIds = ["peltier-plakasi", "kaldirilmis-esya"];
  player.ownedShopItemIds = ["peltier-plakasi", "kaldirilmis-esya"];
  player.shopOffers = shopCatalog.slice(0, 3);
  room.saveCheckpoint();
  room.onDispose();
  const { room: next } = await create("second", { ...options, resumeCheckpoint: true });
  const restored = next.state.players.get("second");
  assert.equal(restored.gold, 500 + getShopItemPrice(getShopItem("peltier-plakasi"), [], undefined, getWaveFirstStep(next.wave)));
  assert.deepEqual(restored.ownedShopItemIds, []);
  assert.equal("inventoryItemIds" in restored, false);
  assert.equal(restored.shopOffers.length, 3);
});

test("katalogdan kalkan hiz esyalari: kayit yukleniyor, bedava el yeniden dagitiliyor", async t => {
  useStore(t);
  const { room, client } = await create("first");
  const player = room.state.players.get("first");
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  [...room.towers.values()][0].equippedShopItemIds = ["seri-atis", "sogutma-sivisi"];
  player.ownedCardIds = ["asiri-hiz", "genis-ufuk"];
  player.shopOffers = [getShopItem("peltier-plakasi"), { ...getShopItem("peltier-plakasi"), id: "kritik-tetik" }];
  player.cardPicksLeft = 2;
  player.cardOffers = ["asiri-hiz", "tork-aktarimi", "genis-ufuk"];
  room.saveCheckpoint();
  room.onDispose();
  const { room: next, client: nextClient } = await create("second", { ...options, resumeCheckpoint: true });
  const restored = next.state.players.get("second");
  assert.deepEqual([...next.towers.values()][0].equippedShopItemIds, ["sogutma-sivisi"]);
  assert.deepEqual(restored.ownedCardIds, ["genis-ufuk"]);
  assert.deepEqual(restored.shopOffers.map(({ id }) => id), ["peltier-plakasi"]);
  assert.equal(restored.cardOffers.length, 3);
  assert.ok(restored.cardOffers.every((id) => cardCatalog.some((card) => card.id === id)), "silinmis kart elde kaldi");
  next.pickFreeCard(nextClient, { cardId: restored.cardOffers[0] });
  assert.equal(restored.cardPicksLeft, 1, "secim ilerlemedi");
});

test("eski kayittaki hedefli kart takili esyaya, herkese etki eden esya karta donuyor", async t => {
  useStore(t);
  const { room, client } = await create("first");
  const player = room.state.players.get("first");
  player.gold = 950;
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()][0];
  // 2026-12-25 oncesinin kaydi: Zirhli Govde kuleye bagli kart, Celik Yelek ve Vardiya Amiri kuresel esya.
  const effects = getShopItem("zirhli-govde").effects.map(modifier => ({ ...modifier, source: "card:zirhli-govde" }));
  tower.targetedCardIds = ["zirhli-govde"];
  tower.runModifiers.push(...effects);
  player.ownedCardIds = ["zirhli-govde", "genis-ufuk"];
  player.ownedShopItemIds = ["celik-yelek", "vardiya-amiri", "ek-yuva-magaza"];
  room.shopPlacementCharges = new Map([["first", { bariyer: 1, "ziftli-zemin": 0 }]]);
  const checkpointData = room.checkpointData.bind(room);
  room.checkpointData = () => { const data = checkpointData(); delete data.world.cardTileCharges; data.world.shopPlacementCharges = room.shopPlacementCharges; return data; };
  player.shopOffers = [getShopItem("peltier-plakasi"), { ...getShopItem("peltier-plakasi"), id: "bariyer" }];
  const interval = room.getTowerFireInterval(tower);
  room.saveCheckpoint();
  room.onDispose();

  const { room: next } = await create("second", { ...options, resumeCheckpoint: true });
  const restored = next.state.players.get("second");
  const restoredTower = [...next.towers.values()][0];
  assert.deepEqual(restoredTower.equippedShopItemIds, ["zirhli-govde"]);
  assert.equal("targetedCardIds" in restoredTower, false);
  assert.equal(next.getTowerFireInterval(restoredTower), interval, "etki iki kez ya da hic islemedi");
  assert.deepEqual(restored.ownedShopItemIds, ["zirhli-govde"]);
  assert.deepEqual(restored.ownedCardIds, ["genis-ufuk", "celik-yelek", "lojistik-doktrini"]);
  assert.deepEqual(restored.shopOffers.map(({ id }) => id), ["peltier-plakasi"], "kart olan teklif vitrinde kaldi");
  assert.deepEqual([...next.cardTileCharges.values()], [{ bariyer: 1, "ziftli-zemin": 0 }], "parasi odenmis bariyer kayboldu");
});

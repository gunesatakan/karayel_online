/**
 * Sağ kenar açılmadan önceki kurulum molası (sahibin isteği, 2026-12-27):
 * 7. dalganın sahası temizlenince üç bedava kart, sonra kurulum, sonra başlat.
 * İlk yedi dalgada düşman yarıya iniyor; süre ve toplam ödül aynı.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheckpointStore } from "../apps/server/dist/rooms/checkpoint-store.js";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import {
  SETUP_BREAK_CARD_PICKS, getArenaWaveEnemyCount, getCardDefinition, getEarlyWaveRewardMultiplier,
  getSpecialEnemyDurability, getWaveEnemyCount, getWaveSpawnIntervalMs, gridToWorld, hasSetupBreakBefore
} from "../packages/shared/dist/index.js";
import { finishWave, startWave } from "./helpers/flow.mjs";
import { findBuildableSpot } from "./helpers/match-room-harness.mjs";

const base = { autoStart: true, ownerSecret: "b".repeat(48), characterId: "warrior", playerName: "Test", stage: 1 };

async function create(t, id, config = {}) {
  const room = new MatchRoom();
  room.roomId = id;
  room.setSimulationInterval = () => {};
  room.broadcast = () => {};
  room.setPrivate = async () => {};
  room.reportRoomError = (source, error) => { throw error; };
  await room.onCreate({ ...base, ...config });
  const sent = [];
  const client = { sessionId: id, send: (type, payload) => sent.push({ type, payload }), ref: { bufferedAmount: 0 } };
  room.clients.push(client);
  room.onJoin(client, { ...base, ...config });
  t.after(() => room.onDispose());
  return { room, client, sent, player: room.state.players.get(id) };
}

/** 7. dalganın doğumları bitti; sahada `enemies` düşman kaldı. */
function endOfWaveSeven(room, { keepFirst = false } = {}) {
  startWave(room, 7, { keepFirst });
  room.waveSpawned = room.waveTarget;
  room.facilityRaid = [];
}

/** Saha boşken molaya kadar olan kısa beklemeyi sahte saatle geçirir. */
function passClearPause(room) {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    room.updateSpawning(16);
    now += 3000;
    room.updateSpawning(16);
  } finally {
    Date.now = realNow;
  }
}

function reachBreak(room) {
  endOfWaveSeven(room);
  room.enemies.clear();
  passClearPause(room);
  assert.equal(room.wave, 8);
  assert.equal(room.setupPhase, true);
}

test("yalniz kalan Kundakci molayi kilitlemiyor: binayi birakip nexusa yuruyor", async (t) => {
  const { room, client, player } = await create(t, "kundakci-mola");
  player.gold = 100_000;
  const spot = findBuildableSpot(room, "warehouse-1");
  room.placeTower(client, { ...spot, definitionId: "warehouse-1" });
  const depo = [...room.towers.values()].find((tower) => tower.definition.id === "warehouse-1");
  assert.ok(depo, "depo kurulamadi");
  endOfWaveSeven(room);
  room.enemies.clear();
  room.spawnEnemy(undefined, { kind: "arsonist", type: "runner", ...getSpecialEnemyDurability("arsonist"), start: gridToWorld(6, 1, room.activeMap) });
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    for (let i = 0; i < 1800 && !room.setupPhase; i += 1) {
      now += 50;
      room.updateEnemies(0.05);
      room.updateFacilityFires(0.05);
      room.updateSpawning(50);
    }
  } finally {
    Date.now = realNow;
  }
  assert.equal(room.setupPhase, true, "mola gelmedi");
  assert.equal(room.wave, 8);
  assert.equal(depo.hp, depo.maxHp, "depo yakildi");
});

test("yalniz 8. dalgadan once mola var", () => {
  for (let wave = 1; wave <= 20; wave += 1) assert.equal(hasSetupBreakBefore(wave), wave === 8, `dalga ${wave}`);
});

test("ilk yedi dalgada dusman yarida, sure ve toplam odul ayni", () => {
  for (let wave = 1; wave <= 20; wave += 1) {
    const share = wave < 8 ? 0.5 : 1;
    assert.equal(getArenaWaveEnemyCount(wave, 1, 1), Math.round(getWaveEnemyCount(wave) * 2 * share), `dalga ${wave}`);
    assert.equal(getWaveSpawnIntervalMs(wave), Math.max(310, 980 - wave * 34) / share, `dalga ${wave} araligi`);
    assert.equal(getEarlyWaveRewardMultiplier(wave), 1 / share);
  }
});

test("oldurme odulu ilk yedi dalgada iki kat; ek gelen akincininki ayni", async (t) => {
  const { room, player } = await create(t, "odul");
  room.setupPhase = false;
  room.spawnNextWaveEnemy();
  const enemy = [...room.enemies.values()][0];
  const gain = (wave, special) => {
    room.wave = wave;
    enemy.special = special;
    const gold = player.gold;
    const exp = player.experience;
    room.awardEnemyGold(enemy, "odul");
    room.awardEnemyExperience(enemy);
    return { gold: player.gold - gold, exp: player.experience - exp };
  };
  const normal = gain(7);
  const raider = gain(7, { kind: "wrecker" });
  assert.ok(Math.abs(normal.gold - raider.gold * 2) < 1e-6);
  assert.ok(Math.abs(normal.exp - raider.exp * 2) < 1e-6);
  const later = gain(8);
  const laterRaider = gain(8, { kind: "wrecker" });
  assert.ok(Math.abs(later.gold - laterRaider.gold) < 1e-6);
});

test("7. dalgadan sonra saha temizlenmeden 8. dalga baslamiyor; oteki dalgalar beklemiyor", async (t) => {
  const { room } = await create(t, "bekleme");
  endOfWaveSeven(room, { keepFirst: true });
  assert.ok(room.enemies.size > 0);
  room.spawnCooldownMs = 0;
  passClearPause(room);
  assert.equal(room.wave, 7);
  assert.equal(room.setupPhase, false);
  room.enemies.clear();
  passClearPause(room);
  assert.equal(room.wave, 8);
  assert.equal(room.setupPhase, true);

  const other = await create(t, "akis");
  startWave(other.room, 6, { keepFirst: true });
  finishWave(other.room, { keepFirst: true });
  assert.equal(other.room.wave, 7);
  assert.equal(other.room.setupPhase, false, "6'dan 7'ye mola yok");
});

test("molada uc bedava genel kart seciliyor", async (t) => {
  const { room, client, player } = await create(t, "kart");
  reachBreak(room);
  const gold = player.gold;
  const owned = player.ownedCardIds.length;
  let previous = [];
  for (let step = 0; step < SETUP_BREAK_CARD_PICKS; step += 1) {
    assert.equal(player.cardPicksLeft, SETUP_BREAK_CARD_PICKS - step);
    assert.equal(player.cardOffers.length, 3);
    assert.ok(player.cardOffers.every((id) => getCardDefinition(id) && !previous.includes(id)), "genel kart, az once gosterilen degil");
    const wire = room.getSnapshot().players.find((entry) => entry.id === "kart");
    assert.deepEqual(wire.cardDraft, { left: player.cardPicksLeft, offers: player.cardOffers });
    previous = [...player.cardOffers];
    // Altin getiren ya da nexus caniyla odeyen kart altin sayimini bozmasin.
    const pick = previous.find((id) => !getCardDefinition(id).onPick) ?? previous[0];
    room.pickFreeCard(client, { cardId: "yok-boyle-kart" });
    room.pickFreeCard(client, { cardId: pick });
    assert.ok(player.ownedCardIds.includes(pick));
  }
  assert.equal(player.ownedCardIds.length, owned + 3);
  assert.ok(player.gold >= gold, "altin kesilmedi");
  assert.equal(player.cardPicksLeft, 0);
  room.pickFreeCard(client, { cardId: previous[0] });
  assert.equal(player.ownedCardIds.length, owned + 3, "dorduncu secim yok");
  assert.equal(room.getSnapshot().players[0].cardDraft, undefined);
  room.markSetupReady(client);
  assert.equal(room.setupPhase, false);
  assert.equal(room.wave, 8);
});

test("kart ekranini bilmeyen eski istemci molada kilitlenmiyor: kalan kartlar kendiliginden", async (t) => {
  const { room, client, player } = await create(t, "eski");
  reachBreak(room);
  room.pickFreeCard(client, { cardId: player.cardOffers[1] });
  const owned = player.ownedCardIds.length;
  room.markSetupReady(client);
  assert.equal(room.setupPhase, false);
  assert.equal(player.ownedCardIds.length, owned + 2);
  assert.equal(player.cardPicksLeft, 0);
});

test("hazir oyuncu kopukken hazir olmayan cikarsa donuste dalga basliyor", async (t) => {
  const { room, client, player } = await create(t, "a");
  reachBreak(room);
  player.cardPicksLeft = 0;
  room.setupReadyPlayerIds.add("a");
  player.connected = false;
  room.allowReconnection = () => Promise.resolve(client);
  await room.onLeave(client, false);
  assert.equal(player.connected, true);
  assert.equal(room.setupPhase, false);
});

test("mola bedava kazanc vermiyor: saha duruyor sayiliyor, dalga basi etkileri baslatinca bir kez", async (t) => {
  const { room, client, player } = await create(t, "bedel");
  let effects = 0;
  const original = room.startWaveEffects.bind(room);
  room.startWaveEffects = () => { effects += 1; original(); };
  reachBreak(room);
  const before = effects;
  assert.equal(room.isFieldPaused(), true);
  player.gold = 10_000;
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()][0];
  assert.ok(tower, "kule kurulamadi");
  tower.overheatMs = 5000;
  room.updateTowers(1000);
  assert.equal(tower.overheatMs, 5000, "asiri isinan kule molada acilmiyor");
  player.cardPicksLeft = 0;
  room.markSetupReady(client);
  assert.equal(effects, before + 1);
  assert.equal(room.isFieldPaused(), false);
  room.updateTowers(1000);
  assert.equal(tower.overheatMs, 4000, "akis baslayinca yine aciliyor");
});

test("molada cikilan mac ayni elle geri geliyor", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nexhold-mola-"));
  MatchRoom.checkpoints = new CheckpointStore(dir);
  t.after(() => { MatchRoom.checkpoints = undefined; rmSync(dir, { recursive: true, force: true }); });
  const first = await create(t, "ilk");
  reachBreak(first.room);
  first.room.pickFreeCard(first.client, { cardId: first.player.cardOffers[0] });
  first.room.saveCheckpoint();
  const offers = [...first.player.cardOffers];
  const owned = [...first.player.ownedCardIds];
  first.room.onDispose();
  const back = await create(t, "donus", { resumeCheckpoint: true });
  assert.equal(back.room.wave, 8);
  assert.equal(back.room.setupPhase, true);
  assert.equal(back.room.isFieldPaused(), true);
  assert.equal(back.player.cardPicksLeft, 2);
  assert.deepEqual(back.player.cardOffers, offers);
  assert.deepEqual(back.player.ownedCardIds, owned);
});

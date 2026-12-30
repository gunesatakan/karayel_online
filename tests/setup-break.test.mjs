/**
 * Dalga sonu molası (sahibin isteği, 2026-12-30): 10 dalga, her birinden sonra
 * saha temizlenince oyun duruyor; iki bedava kart (sağ kenar açılmadan önce
 * üç), sonra eşya mağazası ve kurulum. Dalganın iki yarısı aralıksız.
 * İlk dört dalgada düşman yarıya iniyor; süre ve toplam ödül aynı.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheckpointStore } from "../apps/server/dist/rooms/checkpoint-store.js";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import {
  FINAL_STEP, FINAL_WAVE, SIDE_EDGE_FROM_WAVE, getArenaWaveEnemyCount, getCardDefinition, getEarlyWaveRewardMultiplier,
  getSetupCardPicks, getSpecialEnemyDurability, getStepWave, getWaveEnemyCount, getWaveFirstStep, getWaveSpawnIntervalMs,
  gridToWorld, isWaveLastStep
} from "../packages/shared/dist/index.js";
import { clearWave, passClearPause, reachLastHalf, skipSetup, startWave } from "./helpers/flow.mjs";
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

function useStore(t) {
  const dir = mkdtempSync(join(tmpdir(), "nexhold-mola-"));
  MatchRoom.checkpoints = new CheckpointStore(dir);
  t.after(() => { MatchRoom.checkpoints = undefined; rmSync(dir, { recursive: true, force: true }); });
}

/** `wave` dalgasından önceki mola. */
function reachBreak(room, wave) {
  startWave(room, wave - 1);
  clearWave(room);
  assert.equal(room.wave, wave);
  assert.equal(room.setupPhase, true);
}

test("20 kademe 10 dalga: ikişer ikişer", () => {
  assert.deepEqual([FINAL_WAVE, FINAL_STEP], [10, 20]);
  for (let step = 1; step <= FINAL_STEP; step += 1) {
    assert.equal(getStepWave(step), Math.ceil(step / 2));
    assert.equal(isWaveLastStep(step), step % 2 === 0);
  }
  assert.deepEqual([1, 2, 10].map(getWaveFirstStep), [1, 3, 19]);
});

test("ilk dört dalgada düşman yarıda, süre ve toplam ödül aynı", () => {
  for (let step = 1; step <= FINAL_STEP; step += 1) {
    const share = step <= 8 ? 0.5 : 1;
    assert.equal(getArenaWaveEnemyCount(step, 1, 1), Math.round(getWaveEnemyCount(step) * 2 * share), `kademe ${step}`);
    assert.equal(getWaveSpawnIntervalMs(step), Math.max(310, 980 - step * 34) / share, `kademe ${step} aralığı`);
    assert.equal(getEarlyWaveRewardMultiplier(step), 1 / share);
  }
});

test("öldürme ödülü ilk dört dalgada iki kat; ek gelen akıncınınki aynı", async (t) => {
  const { room, player } = await create(t, "odul");
  room.setupPhase = false;
  room.spawnNextWaveEnemy();
  const enemy = [...room.enemies.values()][0];
  const gain = (step, special) => {
    room.waveStep = step;
    enemy.special = special;
    const { gold, experience } = player;
    room.awardEnemyGold(enemy, "odul");
    room.awardEnemyExperience(enemy);
    return { gold: player.gold - gold, exp: player.experience - experience };
  };
  const normal = gain(8);
  const raider = gain(8, { kind: "wrecker" });
  assert.ok(Math.abs(normal.gold - raider.gold * 2) < 1e-6);
  assert.ok(Math.abs(normal.exp - raider.exp * 2) < 1e-6);
  assert.ok(Math.abs(gain(9).gold - gain(9, { kind: "wrecker" }).gold) < 1e-6);
});

test("her dalgadan sonra mola var: 2 kart, sağ kenardan önce 3; toplam 19", async (t) => {
  const { room, player } = await create(t, "takvim");
  assert.equal(room.setupPhase, true);
  assert.equal(player.cardPicksLeft ?? 0, 0, "maç başı kurulumunda kart yok");
  assert.deepEqual(player.shopOffers, [], "maç başı kurulumunda mağaza yok");
  skipSetup(room);
  const picks = [];
  for (let wave = 1; wave < FINAL_WAVE; wave += 1) {
    clearWave(room);
    assert.equal(room.waveStep, wave * 2 + 1);
    assert.equal(player.cardPicksLeft, getSetupCardPicks(room.wave));
    picks.push(player.cardPicksLeft);
    skipSetup(room);
  }
  assert.deepEqual(picks, [2, 2, 2, 3, 2, 2, 2, 2, 2]);
  assert.equal(SIDE_EDGE_FROM_WAVE, 5);
  assert.equal(room.matchResult, undefined);
  clearWave(room);
  assert.equal(room.matchResult, "victory");
});

test("saha temizlenmeden mola gelmiyor; iki yarı arasında ise durmuyor", async (t) => {
  const { room } = await create(t, "bekleme");
  startWave(room, 6);
  room.updateSpawning(5000);
  assert.ok(room.enemies.size > 0);
  reachLastHalf(room);
  assert.equal(room.waveStep, 12);
  assert.equal(room.setupPhase, false, "dalganın ortasında mola");
  room.waveSpawned = room.waveTarget;
  room.facilityRaid = [];
  passClearPause(room);
  assert.deepEqual([room.wave, room.setupPhase], [6, false]);
  room.enemies.clear();
  room.counterSurges = [];
  passClearPause(room);
  assert.deepEqual([room.wave, room.setupPhase], [7, true]);
});

test("yalnız kalan Kundakçı molayı kilitlemiyor: binayı bırakıp nexusa yürüyor", async (t) => {
  const { room, client, player } = await create(t, "kundakci-mola");
  player.gold = 100_000;
  room.placeTower(client, { ...findBuildableSpot(room, "warehouse-1"), definitionId: "warehouse-1" });
  const depo = [...room.towers.values()].find((tower) => tower.definition.id === "warehouse-1");
  assert.ok(depo, "depo kurulamadı");
  startWave(room, 4);
  reachLastHalf(room);
  room.waveSpawned = room.waveTarget;
  room.facilityRaid = [];
  room.enemies.clear();
  room.spawnEnemy(undefined, { kind: "arsonist", type: "runner", ...getSpecialEnemyDurability("arsonist"), start: gridToWorld(6, 1, room.activeMap) });
  // Mola yapıları yeniliyor: hasar mola gelmeden izleniyor.
  let enAz = depo.hp;
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    for (let i = 0; i < 1800 && !room.setupPhase; i += 1) {
      now += 50;
      room.updateEnemies(0.05);
      room.updateFacilityFires(0.05);
      room.updateSpawning(50);
      enAz = Math.min(enAz, depo.hp);
    }
  } finally {
    Date.now = realNow;
  }
  assert.equal(room.setupPhase, true, "mola gelmedi");
  assert.equal(room.wave, 5);
  assert.equal(enAz, depo.maxHp, "depo yakıldı");
});

for (const [wave, picks] of [[2, 2], [5, 3]]) {
  test(`${wave}. dalgadan önce art arda ${picks} bedava kart, sonra kendiliğinden 3 eşya`, async (t) => {
    const { room, client, player } = await create(t, "kart");
    reachBreak(room, wave);
    const { gold } = player;
    let previous = [];
    for (let step = 0; step < picks; step += 1) {
      assert.equal(player.cardPicksLeft, picks - step);
      assert.equal(player.cardOffers.length, 3);
      assert.ok(player.cardOffers.every((id) => getCardDefinition(id) && !previous.includes(id)), "az önce gösterilen kart");
      assert.deepEqual(player.shopOffers, [], "kart seçilmeden mağaza açıldı");
      const wire = room.getSnapshot().players[0];
      assert.deepEqual(wire.cardDraft, { left: player.cardPicksLeft, offers: player.cardOffers, reroll: true });
      previous = [...player.cardOffers];
      // Altın getiren ya da nexus canıyla ödeyen kart altın sayımını bozmasın.
      const pick = previous.find((id) => !getCardDefinition(id).onPick) ?? previous[0];
      room.pickFreeCard(client, { cardId: "yok-boyle-kart" });
      room.pickFreeCard(client, { cardId: pick });
      assert.ok(player.ownedCardIds.includes(pick));
    }
    assert.equal(player.ownedCardIds.length, picks);
    assert.ok(player.gold >= gold, "altın kesildi");
    assert.equal(player.cardPicksLeft, 0);
    room.pickFreeCard(client, { cardId: previous[0] });
    assert.equal(player.ownedCardIds.length, picks, "fazladan seçim");
    assert.equal(room.getSnapshot().players[0].cardDraft, undefined);
    assert.equal(new Set(player.shopOffers.map(({ id }) => id)).size, 3);
    room.markSetupReady(client);
    assert.equal(room.setupPhase, false);
    assert.equal(room.wave, wave);
    assert.deepEqual(player.shopOffers, [], "dalga başladı, mağaza kapanmadı");
  });
}

test("el bir kez bedava değişiyor; yeni elde hak yenileniyor", async (t) => {
  const { room, client, player } = await create(t, "degistir");
  reachBreak(room, 2);
  const first = [...player.cardOffers];
  room.rerollFreeCards(client);
  const second = [...player.cardOffers];
  assert.equal(second.length, 3);
  assert.ok(second.every((id) => !first.includes(id)));
  assert.equal(room.getSnapshot().players[0].cardDraft.reroll, undefined);
  room.rerollFreeCards(client);
  assert.deepEqual(player.cardOffers, second, "ikinci değiştirme");
  room.pickFreeCard(client, { cardId: first[0] });
  assert.equal(player.cardPicksLeft, 2, "değişen elin kartı alındı");
  room.pickFreeCard(client, { cardId: second[0] });
  assert.equal(room.getSnapshot().players[0].cardDraft.reroll, true);
});

test("kart seçmeden başlatan eski istemci molada kilitlenmiyor: kalan kartlar kendiliğinden", async (t) => {
  const { room, client, player } = await create(t, "eski");
  reachBreak(room, 5);
  room.pickFreeCard(client, { cardId: player.cardOffers[1] });
  const owned = player.ownedCardIds.length;
  room.markSetupReady(client);
  assert.equal(room.setupPhase, false);
  assert.equal(player.ownedCardIds.length, owned + 2);
  assert.equal(player.cardPicksLeft, 0);
});

test("molada kopuk takım arkadaşının kartları dalganın üstüne açılmıyor, sonraki molaya devrediyor", async (t) => {
  const { room, client, player } = await create(t, "a", { autoStart: false });
  const mate = { sessionId: "b", send: () => {}, ref: { bufferedAmount: 0 } };
  room.clients.push(mate);
  room.onJoin(mate, { ...base, autoStart: false, ownerSecret: "c".repeat(48), characterId: "zeynep" });
  const absent = room.state.players.get("b");
  player.ready = absent.ready = true;
  room.startLobbyMatch(client);
  reachBreak(room, 3);
  absent.connected = false;
  player.cardPicksLeft = 0;
  room.markSetupReady(client);
  assert.equal(room.setupPhase, false);
  absent.connected = true;
  absent.gold = 5000;
  room.rerollFreeCards(mate);
  assert.deepEqual([absent.cardOffers, absent.shopOffers], [[], []], "dalgada el ya da vitrin açıldı");
  room.rerollShop(mate);
  assert.equal(absent.gold, 5000);
  clearWave(room);
  assert.equal(absent.cardPicksLeft, 4);
  assert.equal(absent.cardOffers.length, 3);
});

test("hazır oyuncu kopukken hazır olmayan çıkarsa dönüşte dalga başlıyor", async (t) => {
  const { room, client, player } = await create(t, "a");
  reachBreak(room, 3);
  player.cardPicksLeft = 0;
  room.setupReadyPlayerIds.add("a");
  player.connected = false;
  room.allowReconnection = () => Promise.resolve(client);
  await room.onLeave(client, false);
  assert.equal(player.connected, true);
  assert.equal(room.setupPhase, false);
});

test("dalga sonunda kuleler tam can ve sıfır ısı; beklemek kazanç vermiyor, dalga başı etkileri bir kez", async (t) => {
  const { room, client, player } = await create(t, "yenilenme");
  player.gold = 10_000;
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()][0];
  assert.ok(tower, "kule kurulamadı");
  let effects = 0;
  const original = room.startWaveEffects.bind(room);
  room.startWaveEffects = () => { effects += 1; original(); };
  startWave(room, 2);
  Object.assign(tower, { hp: 3, temperature: 90, heatLocked: true, overheatMs: 5000 });
  const before = effects;
  reachLastHalf(room);
  assert.deepEqual([tower.hp, tower.temperature, effects], [3, 90, before], "yarı geçişi yeniledi");
  clearWave(room);
  assert.deepEqual([tower.hp, tower.temperature, tower.heatLocked, tower.overheatMs], [tower.maxHp, 0, false, 0]);

  assert.equal(room.isFieldPaused(), true);
  tower.overheatMs = 5000;
  room.updateTowers(1000);
  assert.equal(tower.overheatMs, 5000, "molada saat işliyor");
  player.cardPicksLeft = 0;
  room.markSetupReady(client);
  assert.equal(effects, before + 1);
  assert.equal(room.isFieldPaused(), false);
  room.updateTowers(1000);
  assert.equal(tower.overheatMs, 4000);
});

test("molada çıkılan maç aynı elle geri geliyor; değiştirme hakkı da", async (t) => {
  useStore(t);
  const first = await create(t, "ilk");
  reachBreak(first.room, 5);
  first.room.pickFreeCard(first.client, { cardId: first.player.cardOffers[0] });
  first.room.rerollFreeCards(first.client);
  first.room.saveCheckpoint();
  const offers = [...first.player.cardOffers];
  const owned = [...first.player.ownedCardIds];
  first.room.onDispose();
  const back = await create(t, "donus", { resumeCheckpoint: true });
  assert.equal(back.room.wave, 5);
  assert.equal(back.room.setupPhase, true);
  assert.equal(back.room.isFieldPaused(), true);
  assert.equal(back.player.cardPicksLeft, 2);
  assert.deepEqual(back.player.cardOffers, offers);
  assert.deepEqual(back.player.ownedCardIds, owned);
  back.room.rerollFreeCards(back.client);
  assert.deepEqual(back.player.cardOffers, offers, "çıkıp girmek hakkı yeniledi");
});

test("20 dalgalık eski kayıt 10 dalgalık oyunda kaldığı zorlukta sürüyor", async (t) => {
  useStore(t);
  const { room, player } = await create(t, "eski-kayit");
  skipSetup(room);
  room.waveStep = 13;
  room.planWaveSpawns(13);
  room.setupPhase = true;
  player.goldDeposits = [{ amount: 200, dueWave: 15 }, { amount: 300, dueWave: 19 }];
  player.runModifiers = [{ source: "muharebe-odenegi", stat: "waveIncome", add: 160 }, { source: "x", stat: "damage", add: 1 }];
  const data = room.checkpointData.bind(room);
  room.checkpointData = () => {
    const saved = data();
    const { waveStep, ...world } = saved.world;
    return { ...saved, world: { ...world, wave: waveStep } };
  };
  room.saveCheckpoint();
  room.onDispose();
  const back = await create(t, "yeni", { resumeCheckpoint: true });
  assert.equal(back.room.waveStep, 13);
  assert.equal(back.room.wave, 7);
  assert.deepEqual(back.player.goldDeposits, [{ amount: 200, dueWave: 8 }, { amount: 300, dueWave: 9 }]);
  assert.deepEqual(back.player.runModifiers.map(({ add }) => add), [320, 1], "dalga geliri iki yarıya bedel");
  skipSetup(back.room);
  clearWave(back.room);
  assert.equal(back.room.wave, 8);
});

/** Dalga akarken oyunu durduran bir şey yok; bekleme yalnız molada (sahibin isteği, 2026-12-31). */
test("dalga içinde panel oyunu durduramıyor: istemci istemiyor, sunucuda karşılığı yok", async (t) => {
  const { room } = await create(t, "panel");
  startWave(room, 3);
  const run = (ticks) => { for (let index = 0; index < ticks; index += 1) room.runTick(50); };
  run(60);
  const places = () => JSON.stringify([...room.enemies.values()].map(({ id, x, y }) => [id, x, y]));
  const before = places();
  const clock = room.getSnapshot().team.clock;
  run(60);
  assert.notEqual(places(), before);
  const snapshot = room.getSnapshot();
  assert.equal(snapshot.team.clock, clock + 3);
  assert.ok(!("frozen" in snapshot) && !("panelHold" in snapshot));
  for (const file of ["apps/web/src/scenes/GameScene.ts", "apps/server/src/rooms/MatchRoom.ts"]) {
    assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), /panel:hold|setPaused|panelHold/, file);
  }
});

test("dalga arasında gün ilerlemiyor, sonraki dalga kaldığı saatten sürüyor", async (t) => {
  const { room } = await create(t, "gun");
  const clock = () => room.getSnapshot().team.clock;
  const run = (seconds) => { for (let index = 0; index < seconds * 20; index += 1) room.runTick(50); };
  startWave(room, 2);
  run(5);
  const start = clock();
  assert.equal(start, 5, "dalgada gün akmıyor");
  clearWave(room);
  assert.equal(room.setupPhase, true);
  run(200);
  assert.equal(clock(), start, "molada gün ilerledi");
  skipSetup(room);
  run(4);
  assert.equal(clock(), start + 4);
});

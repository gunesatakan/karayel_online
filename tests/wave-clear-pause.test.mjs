/**
 * Aralıksız akış (sahibin kararı, 2026-12-25): oyun 20 dalga boyunca durmuyor.
 *
 * Kilitlenen sözler: dalganın doğumu bitince sıradaki, sahada düşman varken de
 * aynı ritimde başlıyor; geçişte ne kurulum açılıyor ne kule can ya da ısı
 * kazanıyor; zafer son dalganın düşmanları bitip kısa bekleme dolunca geliyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { FINAL_WAVE, getWaveCompletionGold } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { finishWave, startWave } from "./helpers/flow.mjs";

const PAUSE_MS = 2000;

function withClock(run) {
  const real = Date.now;
  let now = 1_700_000_000_000;
  Date.now = () => now;
  try {
    return run((ms) => { now += ms; });
  } finally {
    Date.now = real;
  }
}

function createFlowRoom() {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  Object.assign(room.state.players.get("p1"), { connected: true, shopOffers: [], shopRerolls: 0, nexusShieldCharges: 0 });
  return room;
}

test("doğumu biten dalga, sahada düşman varken sıradakine geçiyor ve kurulum açılmıyor", () => {
  const room = createFlowRoom();
  room.spawnEnemy();
  const survivor = [...room.enemies.keys()][0];
  const player = room.state.players.get("p1");
  const gold = player.gold;
  finishWave(room, { keepFirst: true });
  assert.equal(room.wave, 2);
  assert.equal(room.setupPhase, false, "kurulum arası açıldı");
  assert.ok(room.enemies.has(survivor), "sahadaki düşman silindi");
  assert.equal(room.waveSpawned, 1, "yeni dalganın ilk düşmanı sırasında doğmadı");
  assert.equal(player.gold - gold, getWaveCompletionGold(1), "dalga altını");
  assert.deepEqual(player.shopOffers, [], "geçişte bedava eşya sunuldu");
});

test("geçiş doğum ritmini kesmiyor: aralık bir dalga içindeki kadar", () => {
  const room = createFlowRoom();
  const births = [];
  const spawn = room.spawnEnemy.bind(room);
  let clock = 0;
  room.spawnEnemy = (...args) => { births.push({ at: clock, wave: room.wave }); return spawn(...args); };
  for (; clock < 600_000 && room.wave < 4; clock += 50) {
    room.updateSpawning(50);
    room.enemies.clear();
  }
  assert.equal(room.wave, 4, "akış dördüncü dalgaya varmadı");
  let longest = 0;
  let longestAcross = 0;
  for (let index = 1; index < births.length; index += 1) {
    const gap = births[index].at - births[index - 1].at;
    if (births[index].wave === births[index - 1].wave) longest = Math.max(longest, gap);
    else longestAcross = Math.max(longestAcross, gap);
  }
  assert.ok(longestAcross > 0 && longestAcross <= longest + 50, `geçiş ${longestAcross} ms, dalga içi en uzun ${longest} ms`);
});

test("geçişte kule ne can ne serinlik kazanıyor", () => {
  const room = createFlowRoom();
  const player = room.state.players.get("p1");
  player.gold = 10_000;
  room.placeTower({ sessionId: "p1", send() {} }, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()].at(-1);
  tower.hp = 1;
  tower.heat = 80;
  finishWave(room);
  assert.equal(tower.hp, 1, "bedava can");
  assert.equal(tower.heat, 80, "bedava soğutma");
});

test("son dalga: düşman varken bitmiyor, temizlenince kısa beklemeden sonra zafer", () => {
  withClock((advance) => {
    const room = createFlowRoom();
    startWave(room, FINAL_WAVE);
    room.waveSpawned = room.waveTarget;
    room.spawnEnemy();
    room.updateSpawning(16);
    advance(PAUSE_MS * 2);
    room.updateSpawning(16);
    assert.equal(room.matchResult, undefined, "düşman varken bitti");
    room.enemies.clear();
    room.updateSpawning(16);
    advance(PAUSE_MS - 100);
    // Düşman geri geldi: yarım bekleme taşınmıyor.
    room.enemies.set("geri", { id: "geri" });
    room.updateSpawning(16);
    room.enemies.clear();
    room.updateSpawning(16);
    advance(PAUSE_MS - 100);
    room.updateSpawning(16);
    assert.equal(room.matchResult, undefined, "yarım bekleme taşındı");
    advance(200);
    room.updateSpawning(16);
    assert.equal(room.matchResult, "victory");
    assert.equal(room.wave, FINAL_WAVE);
  });
});

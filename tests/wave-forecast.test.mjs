import { getHarvesterRaidCount, planFacilityRaid } from "../packages/shared/dist/index.js";
/**
 * Dalga ongorusu ve hava duyurusu.
 *
 * 5. ve 10. dalga tamamen, 15. ve 20. dalga yari yariya havadan geliyor; ekran
 * ise uzun sure yalnizca dalga numarasini gosterdi. Havayi vuramayan bir
 * kurulum 5. dalgada tam canla, hicbir uyari gormeden siliniyordu.
 *
 * Testlerin tuttugu sozler:
 *   1. Kural tek yerde (shared): 1..20 icin dogru kip, karisik dalgada
 *      ciftler ucuyor. Sunucu dusmani bu kurala gore doguruyor.
 *   2. Dalganin basinda takim kaydi o dalganin dusman sayisini (sunucunun
 *      `waveTarget`i) ve hava kipini tasiyor; ucansiz dalgada kip alani yok.
 *   3. Hava uyarisi ucanli dalga surerken ve bir dalga onceden, oyuncunun
 *      ayakta hicbir kulesi havayi vuramiyorsa geliyor. Kilitle (Ucaksavar
 *      Kiti) acilan kule sayiliyor, takim arkadasinin kulesi sayilmiyor.
 *   4. Uyari kalkiyorsa kule ucani gercekten vuruyor: kit yorunge kulesinde
 *      de isliyor, ates etmeyen yapiya takilan kit uyariyi kaldirmiyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { FINAL_WAVE, WAVE_PATTERN_IDS, getArenaWaveEnemyCount, getWavePatternSequence, getWaveAirMode, getWaveSpawnCount, isFlyingWaveSpawn } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { startWave } from "./helpers/flow.mjs";

/** Dalgaya ek gelenler: Hasatcilar, Yikici ve Kundakci. */
const akin = (room, wave) => getHarvesterRaidCount(wave) + planFacilityRaid(wave, room.waveTarget).length;

function oda(characterId = "onur") {
  const room = createRoom(characterId);
  room.broadcast = () => {};
  const player = room.state.players.get("p1");
  player.shopOffers = [];
  player.shopRerolls = 0;
  player.nexusShieldCharges = 0;
  return room;
}

/** `wave`i odanin kendi gecis yolundan baslatir; kurulum yalnizca ilk dalgadan once var. */
function dalgayaGec(room, wave) {
  if (wave > 1) startWave(room, wave);
  assert.equal(room.wave, wave);
  room.waveSpawned = 0;
}

/** Tel uzerinden gecmis hali: `undefined` alanlar JSON'da dusuyor. */
const tel = (room) => JSON.parse(JSON.stringify(room.getSnapshot()));
const oyuncu = (snapshot, id = "p1") => snapshot.players.find((player) => player.id === id);

function kur(room, definitionId, sessionId = "p1") {
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot, `${definitionId} icin kare bulunamadi`);
  room.placeTower({ sessionId, send() {} }, { ...spot, definitionId });
  const tower = [...room.towers.values()].at(-1);
  assert.equal(tower?.definition.id, definitionId, `${definitionId} kurulamadi`);
  return tower;
}

test("hava kipi 1..20 icin tek kuraldan geliyor", () => {
  assert.equal(FINAL_WAVE, 20);
  const beklenen = { 5: "all", 10: "all", 15: "mixed", 20: "mixed" };
  for (let wave = 1; wave <= FINAL_WAVE; wave += 1) {
    assert.equal(getWaveAirMode(wave), beklenen[wave] ?? "none", `${wave}. dalga`);
  }
});

test("tam hava dalgasinda herkes, karisik dalgada ciftler ucuyor", () => {
  for (let index = 0; index < 6; index += 1) {
    assert.equal(isFlyingWaveSpawn(5, index), true);
    assert.equal(isFlyingWaveSpawn(10, index), true);
    assert.equal(isFlyingWaveSpawn(15, index), index % 2 === 0);
    assert.equal(isFlyingWaveSpawn(20, index), index % 2 === 0);
    assert.equal(isFlyingWaveSpawn(4, index), false);
  }
});

test("sunucu dusmani ayni kurala gore doguruyor", () => {
  for (const wave of [4, 5, 15]) {
    const room = oda();
    room.wave = wave;
    room.waveSpawned = 0;
    const ucanlar = [];
    for (let index = 0; index < 4; index += 1) {
      room.spawnEnemy();
      room.waveSpawned += 1;
      ucanlar.push([...room.enemies.values()].at(-1).movementKind === "air");
    }
    assert.deepEqual(ucanlar, [0, 1, 2, 3].map((index) => isFlyingWaveSpawn(wave, index)), `${wave}. dalga`);
  }
});

test("dalga basinda takim kaydi dalganin sayisini ve hava kipini tasiyor", () => {
  for (const [wave, mode] of [[5, "mixed"], [15, "mixed"]]) {
    const room = oda();
    dalgayaGec(room, wave);
    const team = tel(room).team;
    assert.equal(team.wave, wave);
    assert.equal(team.waveAirMode, mode, `${wave}. dalganin kipi`);
    assert.equal(team.waveEnemyCount, room.waveTarget + akin(room, wave));
    // Sampiyon (15. dalga) yerine gectigi dogumlari dusuruyor ve bir dusman
    // sayiliyor; tam hava dalgasinda (5) sampiyon yok, sayi aynen.
    // Orijinal sayi dalga paterninden; butcesi bugunku sayi.
    assert.equal(room.wavePatternPlan.wave, wave);
    assert.equal(room.wavePatternPlan.baseSlotCount, getArenaWaveEnemyCount(wave, room.mapScale, 1));
    assert.equal(team.waveEnemyCount, getWaveSpawnCount(wave, room.wavePatternPlan.slotCount) + akin(room, wave));
    // Henuz dusman dogmadi: kalan sayaci da ayni sayiyi soyluyor.
    assert.equal(team.enemiesLeft, team.waveEnemyCount);
    // Patern ongoruye gidiyor: hava dalgasinda hava paterni.
    assert.equal(team.wavePattern, room.wavePatternPlan.pattern);
    assert.equal(team.wavePattern, getWaveAirMode(wave) === "all" ? "airRaid" : "airMixed");
  }
});

test("dalga basinda takim kaydi dalganin paternini tasiyor; plan yoksa alan yok", () => {
  const room = oda();
  for (let wave = 2; wave <= FINAL_WAVE; wave += 1) {
    dalgayaGec(room, wave);
    const team = tel(room).team;
    assert.ok(WAVE_PATTERN_IDS.includes(team.wavePattern), `${wave}. dalga paterni ${team.wavePattern}`);
    assert.equal(team.wavePattern, room.wavePatternPlan.pattern);
    // Ayni oda tohumunun dizisi.
    assert.equal(team.wavePattern, getWavePatternSequence(room.stage, room.wavePatternSeed)[wave - 1]);
  }
  // Sayaclar elle yazilmis (plan baska dalganin): alan yok.
  room.wave = 3;
  room.wavePatternPlan = undefined;
  assert.equal("wavePattern" in tel(room).team, false);
});

test("ucansiz dalgada kip alani yok, dalga sirasinda kip su anki dalgayi anlatiyor", () => {
  const karada = oda();
  dalgayaGec(karada, 6);
  const team = tel(karada).team;
  assert.equal("waveAirMode" in team, false, "ucansiz dalga hava kipi tasiyor");
  assert.equal(team.waveEnemyCount, karada.waveTarget + akin(karada, 6));

  const havada = oda();
  dalgayaGec(havada, 15);
  havada.spawnEnemy();
  havada.waveSpawned += 1;
  const suren = tel(havada).team;
  assert.equal(suren.wave, 15);
  assert.equal(suren.waveAirMode, "mixed");
  assert.equal(suren.waveEnemyCount, havada.waveTarget + akin(havada, 15));
  assert.equal(suren.enemiesLeft, havada.waveTarget + akin(havada, 15), "dogan dusman kalan sayacindan dustu");
});

test("havayi vuramayan oyuncu uyariliyor", () => {
  const room = oda("onur");
  dalgayaGec(room, 5);
  assert.equal(oyuncu(tel(room)).noAirDefense, true, "kulesiz oyuncu uyarilmadi");

  const tower = kur(room, "onur-3");
  assert.equal(tower.definition.engine.canHitAir, false);
  assert.equal(oyuncu(tel(room)).noAirDefense, true, "yere vuran kule havayi karsiliyor sayildi");
});

test("havayi vuran kule sayiliyor, yikik olan sayilmiyor", () => {
  const room = oda("warrior");
  dalgayaGec(room, 10);
  assert.equal(oyuncu(tel(room)).noAirDefense, true);

  const tower = kur(room, "warrior-1");
  assert.equal("noAirDefense" in oyuncu(tel(room)), false, "Takipci havayi karsiliyor sayilmadi");

  tower.hp = 0;
  assert.equal(oyuncu(tel(room)).noAirDefense, true, "yikik kule havayi karsiliyor sayildi");
});

test("uyari ucanli dalgadan bir dalga once basliyor ve o dalga bitince kalkiyor", () => {
  const warned = (wave) => {
    const room = oda("onur");
    dalgayaGec(room, wave);
    return oyuncu(tel(room)).noAirDefense === true;
  };
  assert.deepEqual([3, 4, 5, 6, 8, 9, 10, 11, 14, 15, 16, 19, 20].filter(warned), [4, 5, 9, 10, 14, 15, 19, 20]);
});

test("takim arkadasinin hava kulesi oyuncunun uyarisini kaldirmiyor", () => {
  const room = oda("onur");
  const p1 = room.state.players.get("p1");
  room.state.players.set("p2", {
    ...p1,
    id: "p2",
    name: "Arkadas",
    characterId: "warrior",
    runModifiers: [],
    ownedShopItemIds: [],
    ownedCardIds: [],
    hiredWorkers: [],
    shopOffers: []
  });
  dalgayaGec(room, 5);
  kur(room, "warrior-1", "p2");

  const snapshot = tel(room);
  assert.equal(oyuncu(snapshot, "p1").noAirDefense, true, "arkadasin kulesi oyuncuyu korumus sayildi");
  assert.equal("noAirDefense" in oyuncu(snapshot, "p2"), false);
});

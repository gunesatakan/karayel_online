import { getHarvesterRaidCount, planFacilityRaid } from "../packages/shared/dist/index.js";
/**
 * Dalga ongorusu ve hava duyurusu.
 *
 * Oyuncunun dalgasi iki kademe (iki yari). 5 ve 10. kademe tamamen, 15 ve
 * 20. kademe yari yariya havadan geliyor; oyuncu bunlari 3, 5, 8 ve 10.
 * dalgada goruyor. Havayi vuramayan bir kurulum hicbir uyari gormeden
 * siliniyordu.
 *
 * Testlerin tuttugu sozler:
 *   1. Kural tek yerde (shared): 1..20 kademe icin dogru kip, karisik kademede
 *      ciftler ucuyor. Sunucu dusmani bu kurala gore doguruyor.
 *   2. Dalganin basinda takim kaydi iki yarinin toplam dusman sayisini ve
 *      dalganin hava kipini tasiyor; ucansiz dalgada kip alani yok.
 *   3. Hava uyarisi ucanli dalga surerken ve bir dalga onceden, oyuncunun
 *      ayakta hicbir kulesi havayi vuramiyorsa geliyor. Kilitle (Ucaksavar
 *      Kiti) acilan kule sayiliyor, takim arkadasinin kulesi sayilmiyor.
 *   4. Uyari kalkiyorsa kule ucani gercekten vuruyor: kit yorunge kulesinde
 *      de isliyor, ates etmeyen yapiya takilan kit uyariyi kaldirmiyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { FINAL_STEP, FINAL_WAVE, WAVE_PATTERN_IDS, getArenaWaveEnemyCount, getFullWaveAirMode, getWaveFirstStep, getWavePatternSequence, getWaveAirMode, getWaveSpawnCount, isFlyingWaveSpawn } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { clearWave, reachLastHalf, startWave } from "./helpers/flow.mjs";

/** Kademeye ek gelenler: Hasatcilar, Yikici ve Kundakci. */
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

/** `wave`i odanin kendi gecis yolundan baslatir. */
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

test("hava kipi 1..20 kademe icin tek kuraldan geliyor; dalga iki yarisinin birlesimi", () => {
  const beklenen = { 5: "all", 10: "all", 15: "mixed", 20: "mixed" };
  for (let step = 1; step <= FINAL_STEP; step += 1) {
    assert.equal(getWaveAirMode(step), beklenen[step] ?? "none", `${step}. kademe`);
  }
  for (let wave = 1; wave <= FINAL_WAVE; wave += 1) {
    assert.equal(getFullWaveAirMode(wave), [3, 5, 8, 10].includes(wave) ? "mixed" : "none", `${wave}. dalga`);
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
    room.waveStep = wave;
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

test("dalga basinda takim kaydi iki yarinin sayisini ve dalganin hava kipini tasiyor", () => {
  for (const [wave, mode, pattern] of [[3, "mixed", "airRaid"], [8, "mixed", "airMixed"]]) {
    const room = oda();
    dalgayaGec(room, wave);
    const step = getWaveFirstStep(wave);
    assert.equal(room.waveStep, step);
    const team = tel(room).team;
    assert.equal(team.wave, wave);
    assert.equal(team.waveAirMode, mode, `${wave}. dalganin kipi`);
    // Sampiyon yerine gectigi dogumlari dusuruyor ve bir dusman sayiliyor.
    // Orijinal sayi dalga paterninden; butcesi bugunku sayi.
    assert.equal(room.wavePatternPlan.wave, step);
    assert.equal(room.wavePatternPlan.baseSlotCount, getArenaWaveEnemyCount(step, room.mapScale, 1));
    const ilkYari = getWaveSpawnCount(step, room.wavePatternPlan.slotCount) + akin(room, step);
    assert.equal(ilkYari, room.waveTarget + akin(room, step));
    // Henuz dusman dogmadi: kalan sayaci da ayni sayiyi soyluyor.
    assert.equal(team.enemiesLeft, team.waveEnemyCount);
    assert.equal(team.wavePattern, room.wavePatternPlan.pattern);
    assert.equal(team.wavePattern, pattern);

    // Ongorulen ikinci yari gercekte gelenle ayni; toplam yolda degismiyor.
    reachLastHalf(room);
    assert.equal(room.waveStep, step + 1);
    const ikinci = tel(room).team;
    assert.equal(ikinci.wave, wave);
    assert.equal(ikinci.waveAirMode, mode);
    assert.equal(ilkYari + room.waveTarget + akin(room, step + 1), team.waveEnemyCount, `${wave}. dalganin toplami`);
    assert.equal(ikinci.waveEnemyCount, team.waveEnemyCount);
  }
});

test("takim kaydi suren yarinin paternini tasiyor, molada ikisini birden; plan yoksa alan yok", () => {
  const room = oda();
  for (let wave = 2; wave <= FINAL_WAVE; wave += 1) {
    dalgayaGec(room, wave);
    const step = getWaveFirstStep(wave);
    // Tohum ilk planda seciliyor; oda boyunca ayni dizi.
    const sira = getWavePatternSequence(room.stage, room.wavePatternSeed);
    const team = tel(room).team;
    assert.ok(WAVE_PATTERN_IDS.includes(team.wavePattern), `${wave}. dalga paterni ${team.wavePattern}`);
    assert.equal(team.wavePattern, sira[step - 1]);
    assert.equal("laterWavePattern" in team, false, "savasta yalniz suren patern");
    reachLastHalf(room);
    assert.equal(tel(room).team.wavePattern, sira[step]);
    if (wave === FINAL_WAVE) break;
    clearWave(room);
    const mola = tel(room).team;
    assert.deepEqual([mola.wave, mola.wavePattern, mola.laterWavePattern], [wave + 1, sira[step + 1], sira[step + 2]]);
  }
  // Sayaclar elle yazilmis (plan baska dalganin): alan yok.
  room.waveStep = 3;
  room.wavePatternPlan = undefined;
  assert.equal("wavePattern" in tel(room).team, false);
});

test("ucansiz dalgada kip alani yok, dalga sirasinda kip su anki dalgayi anlatiyor", () => {
  const karada = oda();
  dalgayaGec(karada, 6);
  const team = tel(karada).team;
  assert.equal("waveAirMode" in team, false, "ucansiz dalga hava kipi tasiyor");

  const havada = oda();
  dalgayaGec(havada, 8);
  const once = tel(havada).team;
  havada.spawnEnemy();
  havada.waveSpawned += 1;
  const suren = tel(havada).team;
  assert.equal(suren.wave, 8);
  assert.equal(suren.waveAirMode, "mixed");
  assert.equal(suren.waveEnemyCount, once.waveEnemyCount);
  assert.equal(suren.enemiesLeft, once.enemiesLeft, "dogan dusman kalan sayacindan dustu");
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
  dalgayaGec(room, 5);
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
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter(warned), [2, 3, 4, 5, 7, 8, 9, 10]);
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

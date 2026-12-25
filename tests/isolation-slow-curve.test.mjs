/**
 * Izolasyon yavaslatma egrisi, Buz Kirigi kritigi ve Derin Dondurma esigi.
 *
 * Izolasyon'un iki yavaslatmasi (vurus ve yalniz kalinca acilan aura) ayni
 * seviye egrisinde: 1. seviyede %10, 10. seviyede %50. Ikisinin de egride
 * olmasi sart -- biri duz %52'de kalsaydi `min` icinde oteki hic
 * gorunmezdi.
 *
 * Buz Kirigi yavaslatma **kesrini** 1,5 kat buyutuyor (%40 -> %60, duz %52
 * -> %78), %90 tavanla. Kart uzun sure yapilandirilmis yavaslatmalarda bir
 * sey yapmiyordu: zar `magnitude`u buyutuyordu ama hiz duz bir tavana
 * iniyordu. Bu testler hizin kendisini olcuyor.
 *
 * Derin Dondurma hizi 0,4'e ya da altina inen (%60 ya da daha fazla
 * yavaslayan) dusmani donduruyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEEP_FREEZE_SPEED_THRESHOLD,
  ISOLATION_SLOW_CURVE,
  ISOLATION_SLOW_FRACTION_LEVEL_1,
  ISOLATION_SLOW_FRACTION_LEVEL_10,
  SLOW_STATUS_SPEED_MULTIPLIER,
  cardCatalog,
  getCriticalSlowFraction,
  getIsolationSlowFraction,
  getLevelScaledSlowFraction,
  getTowerAuraLevelMultiplier,
  getTowerHitSlowFraction,
  isStatusEffectActive,
  towerCatalog,
  getShopItem
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot, takeTowerItem } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };
const yakin = (actual, expected, message, epsilon = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${message}: ${actual} (beklenen ${expected})`);

function oda(characterId = "warrior") {
  const room = createRoom(characterId);
  room.broadcasts = [];
  room.broadcast = (type, message) => room.broadcasts.push({ type, message });
  room.clients = [client];
  room.setupPhase = false;
  return room;
}

function kur(room, definitionId = "warrior-3", level = 1) {
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot, `${definitionId} icin yer yok`);
  room.placeTower(client, { x: spot.x, y: spot.y, definitionId });
  const tower = [...room.towers.values()].at(-1);
  assert.equal(tower.definition.id, definitionId);
  tower.level = level;
  return tower;
}

function kartAl(room, cardId, towerId) {
  const kart = cardCatalog.find((card) => card.id === cardId);
  assert.ok(kart, `${cardId} katalogda yok`);
  room.pendingCardChoices = new Map([["p1", [kart]]]);
  room.chooseCard(client, { cardId, towerId });
  return kart;
}

/**
 * Dogdugu yerde, sabit hizli ve direncsiz bir dusman.
 *
 * Elle tasinan dusmanin yolu olmuyor ve yurumuyor; tur de rastgele. Hiz
 * olcen testler bunlari sabitlemezse carpani degil gurultuyu olcer.
 */
function dusman(room) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  enemy.hp = enemy.maxHp = 100000;
  enemy.statusResistances = {};
  enemy.shield = 0;
  enemy.maxShield = 0;
  enemy.speed = 100;
  enemy.auraSlowMultiplier = 1;
  return enemy;
}

/**
 * Aurayi acik tutar: periyodik aura tikte tazeleniyor ve kule yeni kuruldugunda
 * uyanma suresi var. Test tiki surmeden auranin kendisini olcuyor.
 */
function auraAcik(tower) {
  tower.auraExpiresAt = Date.now() + 60_000;
  tower.wakeReadyAt = 0;
  tower.offlineUntil = 0;
}

/** Kisa bir tikte alinan yolun taban hiza orani: hareketin gercek carpani. */
function olculenHiz(room, enemy) {
  const onceX = enemy.x;
  const onceY = enemy.y;
  room.updateEnemies(0.02);
  return Math.hypot(enemy.x - onceX, enemy.y - onceY) / (100 * 0.02);
}

/** Kulenin gercek vurus yolu: hasar 0 (Izolasyon vurmaz), yavaslatma suresi tanimdan. */
function vur(room, tower, enemy) {
  const slowMs = tower.definition.engine.statusEffects.find((effect) => effect.type === "slow").durationMs;
  room.damageEnemyFromTower(tower, enemy, 0, slowMs);
}

const izolasyon = towerCatalog.warrior.find((tower) => tower.id === "warrior-3");
const izolasyonAurasi = izolasyon.engine.auras.find((aura) => aura.stat === "slow");

// ------------------------------------------------------------------- Egri

test("egri 1. seviyede %10, 5. seviyede ~%27,8, 10. seviyede %50", () => {
  assert.equal(ISOLATION_SLOW_FRACTION_LEVEL_1, 0.1);
  assert.equal(ISOLATION_SLOW_FRACTION_LEVEL_10, 0.5);
  yakin(getIsolationSlowFraction(1), 0.1, "L1");
  yakin(getIsolationSlowFraction(5), 0.1 + 4 * 0.4 / 9, "L5");
  yakin(getIsolationSlowFraction(5), 0.27778, "L5 yaklasik", 1e-4);
  yakin(getIsolationSlowFraction(10), 0.5, "L10");
  // Dogrusal: her seviye ayni miktar.
  for (let level = 2; level <= 10; level += 1) {
    yakin(getIsolationSlowFraction(level) - getIsolationSlowFraction(level - 1), 0.4 / 9, `L${level} adimi`);
  }
});

test("egri 1-10 araligina kirpiliyor", () => {
  yakin(getIsolationSlowFraction(0), 0.1, "L0");
  yakin(getIsolationSlowFraction(-5), 0.1, "L-5");
  yakin(getIsolationSlowFraction(11), 0.5, "L11");
  yakin(getIsolationSlowFraction(99), 0.5, "L99");
  yakin(getLevelScaledSlowFraction({ level1: 0.2, level10: 0.2 }, 7), 0.2, "duz egri");
});

test("Izolasyon'un iki yavaslatmasi da ayni egride", () => {
  const vurus = izolasyon.engine.statusEffects.find((effect) => effect.type === "slow");
  assert.deepEqual(vurus.slowByLevel, ISOLATION_SLOW_CURVE);
  assert.deepEqual(izolasyonAurasi.slowByLevel, ISOLATION_SLOW_CURVE);
  for (const level of [1, 5, 10]) {
    yakin(getTowerHitSlowFraction(izolasyon, level), getIsolationSlowFraction(level), `vurus L${level}`);
    yakin(1 - getTowerAuraLevelMultiplier(izolasyonAurasi, level), getIsolationSlowFraction(level), `aura L${level}`);
  }
});

test("aura carpani 1. seviyede 0,9, 10. seviyede 0,5 -- sahadaki oda da ayni", () => {
  yakin(getTowerAuraLevelMultiplier(izolasyonAurasi, 1), 0.9, "tanim L1");
  yakin(getTowerAuraLevelMultiplier(izolasyonAurasi, 10), 0.5, "tanim L10");

  for (const [level, beklenen] of [[1, 0.9], [10, 0.5]]) {
    const room = oda();
    const tower = kur(room, "warrior-3", level);
    // Yalniz: aura acik. Dusman kulenin dibinde.
    assert.equal(room.isTowerIsolated(tower), true, "tek kule izole sayilmadi");
    const enemy = dusman(room);
    enemy.x = tower.x + 4;
    enemy.y = tower.y;
    auraAcik(tower);
    room.resetAuraSlows();
    room.applyTowerEnemyAuras(tower);
    yakin(enemy.auraSlowMultiplier, beklenen, `oda aurasi L${level}`);
    yakin(room.getTowerAuraSlowMultiplier(tower), beklenen, `panel aurasi L${level}`);
  }
});

// ----------------------------------------------------------- Vurus yavaslatmasi

test("Izolasyon'un vurusu 1. seviyede %10, 10. seviyede %50 yavaslatiyor", () => {
  for (const [level, beklenenHiz] of [[1, 0.9], [10, 0.5]]) {
    const room = oda();
    const tower = kur(room, "warrior-3", level);
    const enemy = dusman(room);
    vur(room, tower, enemy);
    yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), beklenenHiz, `taban L${level}`);
    yakin(olculenHiz(room, enemy), beklenenHiz, `olculen hiz L${level}`, 0.01);
    yakin(room.getTowerSlowStatus(tower).speedMultiplier, beklenenHiz, `panel L${level}`, 1e-3);
  }
});

test("oteki kulelerin yavaslatmasi degismedi: duz 0,48", () => {
  // Agir Zincir: tanimi yavaslatma bildiren ama egri bildirmeyen bir kule.
  const room = oda("tank");
  const tower = kur(room, "tank-1", 1);
  const enemy = dusman(room);
  vur(room, tower, enemy);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), SLOW_STATUS_SPEED_MULTIPLIER, "taban");
  yakin(olculenHiz(room, enemy), 0.48, "olculen hiz", 0.01);
  // Seviye duz yavaslatmayi degistirmiyor.
  tower.level = 10;
  yakin(room.getTowerSlowStatus(tower).speedMultiplier, 0.48, "panel L10", 1e-3);
  yakin(getTowerHitSlowFraction(tower.definition, 10), 0.52, "kodeks");
});

test("iki Izolasyon ayni etki: en guclusu sayiliyor; baska bir etki carpiliyor", () => {
  const room = oda();
  const zayif = kur(room, "warrior-3", 2);
  const enemy = dusman(room);
  vur(room, zayif, enemy);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), 1 - getIsolationSlowFraction(2), "tek kule");

  // Ikinci, daha guclu bir Izolasyon (ayri kule, ayri kayit, ayni etki).
  const guclu = kur(room, "warrior-3", 9);
  assert.notEqual(guclu.id, zayif.id);
  vur(room, guclu, enemy);
  vur(room, zayif, enemy);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), 1 - getIsolationSlowFraction(9), "guclu kazanmadi ya da ikisi carpildi");

  // Duz bir yavaslatma (isci mermisi, ulti) farkli etki: carpimla biniyor.
  room.extendFlatSlow(enemy, Date.now() + 2000, Date.now());
  yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), 0.48 * (1 - getIsolationSlowFraction(9)), "duz yavaslatma carpilmadi");
});

test("duz yavaslatmayi zayif bir Izolasyon ezemiyor, ustune carpiliyor", () => {
  // Duz yavaslatma aktifken %10'luk bir vurus hizi 0,48'den 0,9'a
  // cikarmamali; farkli etki oldugu icin 0,48 x 0,9.
  const room = oda();
  const tower = kur(room, "warrior-3", 1);
  const enemy = dusman(room);
  const now = Date.now();
  room.applyEnemyStatusEffect(enemy, { type: "slow", magnitude: 0.5, durationMs: 5000, stacking: "refresh" }, now);
  vur(room, tower, enemy);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, now), 0.48 * 0.9, "duz yavaslatma");
});

// --------------------------------------------------------------- Buz Kirigi

test("kritik yavaslatma kesri 1,5 kat, %90 tavanla", () => {
  yakin(getCriticalSlowFraction(0.4), 0.6, "%40");
  yakin(getCriticalSlowFraction(0.1), 0.15, "%10");
  yakin(getCriticalSlowFraction(0.52), 0.78, "duz %52");
  yakin(getCriticalSlowFraction(0.7), 0.9, "tavan");
  yakin(getCriticalSlowFraction(1), 0.9, "tavan, hiz hic sifir olmuyor");
});

test("Buz Kirigi olmadan zar 0 gelse de kritik yok", () => {
  const room = oda();
  const tower = kur(room, "warrior-3", 10);
  room.towerCriticalRandom = () => 0;
  const enemy = dusman(room);
  vur(room, tower, enemy);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), 0.5, "kartsiz");
});

// ----------------------------------------------------------- Derin Dondurma

test("Derin Dondurma esigi %60 yavaslama: hiz 0,39 ve tam 0,4 donuyor, 0,41 donmuyor", () => {
  assert.equal(DEEP_FREEZE_SPEED_THRESHOLD, 0.4);
  for (const [hiz, donmali] of [[0.39, true], [1 - 0.4 * 1.5, true], [0.4, true], [0.41, false]]) {
    const room = oda();
    const tower = kur(room, "warrior-1", 1);
    takeTowerItem(room, "derin-dondurma", tower.id);
    const enemy = dusman(room);
    enemy.x = tower.x + 8;
    enemy.y = tower.y;
    const now = Date.now();
    room.tryDeepFreeze(enemy, hiz, room.collectDeepFreezeTowers(), now);
    assert.equal(isStatusEffectActive(enemy.statusEffects.freeze, now), donmali, `hiz ${hiz}`);
  }
});

test("esya metni esigi soyluyor", () => {
  const esya = getShopItem("derin-dondurma");
  assert.match(esya.description, /%60 ya da daha fazla yavaşlayan/);
  assert.doesNotMatch(esya.description, /yarıya/);
});

// ------------------------------------------------------- Bayat durum, yayin

test("tahakkumden sonra eski yavaslatma durumu zayif vurusa bitis devretmiyor", () => {
  // Hata yolu: uzun bir yavaslatma durumu kalir, tahakkum `slowUntil`i ve
  // tabanlari siler; sonraki zayif vurus durumun eski bitisini `slowUntil`a
  // yazar ve kendi tabani bitince hiz kayitsiz yedege (duz 0,48) duserdi.
  // Tahakkum dogrudan cagriliyor: yalnizca hedefi ve sahibini kullaniyor.
  const room = oda();
  const tower = kur(room, "warrior-3", 1);
  const enemy = dusman(room);
  enemy.type = "brute";
  const now = Date.now();
  room.applyEnemyStatusEffect(enemy, { type: "slow", magnitude: 0.5, durationMs: 20_000, stacking: "refresh" }, now);
  assert.equal(room.useMelisBully("p1", { x: enemy.x, y: enemy.y }), true, "tahakkum tutmadi");
  assert.equal(enemy.statusEffects.slow, undefined, "yavaslatma durumu tahakkumde silinmedi");
  enemy.dominatedUntil = 0; // tahakkum bitti

  vur(room, tower, enemy);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, now), 0.9, "zayif vurus");
  assert.ok(enemy.slowUntil < now + 5_000, `slowUntil eski bitisi devraldi: ${enemy.slowUntil - now} ms`);
  assert.equal(room.getEnemySlowSpeedMultiplier(enemy, now + 5_000), 1, "taban bittikten sonra duz yavaslatmaya dustu");
});

test("slowUntil durumun en gec bitisinden degil tabanlardan buyuyor", () => {
  const room = oda();
  const tower = kur(room, "warrior-3", 1);
  const enemy = dusman(room);
  vur(room, tower, enemy);
  const enGec = Math.max(...Object.values(enemy.slowSpeedFloors).map((floor) => floor.expiresAt));
  assert.equal(enemy.slowUntil, enGec);
});

// ------------------------------------------------------------------- Kin

/** Kin Kulesi ve Kin mermisinin ortak yolu: `applyKinSlow`, gercek mesafe orani. */
function kinOdasi(definitionId = "zeynep-6") {
  const room = oda("zeynep");
  const tower = kur(room, definitionId, 1);
  return { room, tower, range: room.getTowerRange(tower) };
}

test("Kin dibinde yavaslatmiyor, ortada %20, menzil ucunda %40", () => {
  for (const definitionId of ["zeynep-6", "zeynep-3"]) {
    for (const [oran, beklenenHiz] of [[0, 1], [0.5, 0.8], [1, 0.6]]) {
      const { room, tower, range } = kinOdasi(definitionId);
      const enemy = dusman(room);
      room.applyKinSlow(enemy, tower, range * oran, range, 1150);
      const now = Date.now();
      yakin(room.getEnemySlowSpeedMultiplier(enemy, now), beklenenHiz, `${definitionId} oran ${oran}`);
      yakin(olculenHiz(room, enemy), beklenenHiz, `${definitionId} olculen oran ${oran}`, 0.01);
    }
  }
});

test("Kin dibindeki vurus kayit birakmiyor ve duz 0,48 yedegine dusmuyor", () => {
  const { room, tower, range } = kinOdasi();
  const enemy = dusman(room);
  const now = Date.now();
  room.applyKinSlow(enemy, tower, 0, range, 1150);
  assert.equal(Object.keys(enemy.slowSpeedFloors ?? {}).length, 0, "sifir kesir kayit birakti");
  assert.ok(enemy.slowUntil <= now, "sifir kesir slowUntil'i buyuttu");
  assert.equal(room.getEnemySlowSpeedMultiplier(enemy, now), 1);
  assert.equal(enemy.statusEffects.slow, undefined, "sifir kesir yavaslatma durumu yazdi");
});

test("Kin her temasta yeniden hesaplaniyor: uzak vurustan sonra yakin temas zayiflatiyor", () => {
  const { room, tower, range } = kinOdasi();
  const enemy = dusman(room);
  room.applyKinSlow(enemy, tower, range, range, 1150);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), 0.6, "uzak");
  room.applyKinSlow(enemy, tower, range * 0.25, range, 1150);
  yakin(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), 0.9, "yakin temas yeniden hesaplanmadi");
  room.applyKinSlow(enemy, tower, 0, range, 1150);
  assert.equal(room.getEnemySlowSpeedMultiplier(enemy, Date.now()), 1, "dipteki temas eski yavaslatmayi silmedi");
  assert.ok(enemy.slowUntil <= Date.now(), "silinen kayittan sonra slowUntil kaldi");
});

test("Kin paneli gercegi soyluyor: -%0...-%40", () => {
  const { room, tower } = kinOdasi();
  const status = room.getTowerSlowStatus(tower);
  assert.equal(status.speedMultiplier, 1);
  yakin(status.farSpeedMultiplier, 0.6, "uzak uc");
});

test("Taht'in Kin mermisi hedef alinamayan dusmani yavaslatmiyor", () => {
  const { room, tower } = kinOdasi("zeynep-3");
  const projectile = { definitionId: "zeynep-3-kin-projectile", towerId: tower.id };
  for (const [ad, hazirla] of [
    ["tahakkum", (enemy) => { enemy.dominatedUntil = Date.now() + 5000; }],
    ["olu", (enemy) => { enemy.melisUndeadUntil = Date.now() + 5000; }],
    ["fisilti", (enemy) => { enemy.melisWhisperTurnedUntil = Date.now() + 5000; }]
  ]) {
    const enemy = dusman(room);
    enemy.x = tower.x + room.getTowerRange(tower);
    enemy.y = tower.y;
    hazirla(enemy);
    room.applyKinProjectileSlow(projectile, enemy);
    assert.equal(Object.keys(enemy.slowSpeedFloors ?? {}).length, 0, `${ad}: yavaslatma kaydi yazildi`);
    assert.equal(enemy.statusEffects.slow, undefined, `${ad}: yavaslatma durumu yazildi`);
  }

  // Kontrol: siradan dusman yavasliyor.
  const enemy = dusman(room);
  enemy.x = tower.x + room.getTowerRange(tower);
  enemy.y = tower.y;
  room.applyKinProjectileSlow(projectile, enemy);
  assert.ok(room.getEnemySlowSpeedMultiplier(enemy, Date.now()) < 1, "siradan dusman yavaslamadi");
});

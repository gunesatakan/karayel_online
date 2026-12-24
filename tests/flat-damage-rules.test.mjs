/**
 * Duz hasar ve can puanlari (sahibin karari, 2026-12-25): "+%20 hasar" yerine
 * "+1 hasar", "+%80 can" yerine "+80 can", "%40 az hasar" yerine "5 az hasar".
 *
 * - Puanlar carpanlardan ve yuvarlamadan **sonra** ekleniyor: "+1" her kulede
 *   gercekten 1 hasar.
 * - Hasar azaltma zirhla toplaniyor; vurus en az 1.
 * - Yonlendirme isaret degil duz puan: Takipci'nin isaretini ezmiyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  ATAKAN_ISOLATION_DAMAGE_MULTIPLIER,
  getStructureMaxHealth,
  getTowerLevelTier,
  getTowerStackFlatDamage,
  getTrackingMarkDamage,
  towerCatalog
} from "../packages/shared/dist/index.js";
import { clearBuildZones, createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };

function oda() {
  const room = clearBuildZones(createRoom("warrior"));
  room.broadcast = () => {};
  room.setupPhase = false;
  room.towerCriticalRandom = () => 1;
  return room;
}

function kur(room, definitionId) {
  room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId });
  return [...room.towers.values()].at(-1);
}

function hedef(room) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  return Object.assign(enemy, { hp: 1e6, maxHp: 1e6, shield: 0, armor: 0, damageResistances: {}, hitTypeResistances: {}, type: "grunt", movementKind: "ground" });
}

function vur(room, tower, enemy, amount) {
  const before = enemy.hp;
  room.damageEnemy(enemy, amount, 0, tower.definition.id, "p1", "true", 0, tower.level, tower.id, "projectile");
  return before - enemy.hp;
}

test("basamaklar: seviye 1-4 / 5-9 / 10; Takipci %15 / %30 / %60", () => {
  assert.deepEqual([1, 4, 5, 9, 10].map(getTowerLevelTier), [1, 1, 2, 2, 3]);
  assert.deepEqual([0, 1, 2, 3, 9].map(getTrackingMarkDamage), [0, 0.15, 0.3, 0.6, 0.6]);
});

test("Obsesyon: yigin basina +1 / +2 / +3; carpan ve yuvarlamadan sonra", () => {
  const obsession = Object.values(towerCatalog).flat().find(({ id }) => id === "warrior-4").engine.stacks[0];
  const state = { count: 10, value: 10 * obsession.perStack, expiresAt: 0 };
  assert.deepEqual([1, 5, 10].map((level) => getTowerStackFlatDamage(state, obsession, level, 0)), [10, 20, 30]);

  const room = oda();
  const tower = kur(room, "warrior-4");
  const enemy = hedef(room);
  const sade = room.getTowerDamage(tower);
  assert.equal(room.getAtakanPassiveMultiplier(tower), ATAKAN_ISOLATION_DAMAGE_MULTIPLIER, "olcum bos: carpan yok");
  for (let shot = 1; shot <= 4; shot += 1) {
    room.prepareTowerShot(tower, enemy);
    assert.equal(room.getTowerDamage(tower), sade + tower.focusStacks, "yigin puani carpilmamali");
  }
  assert.ok(tower.focusStacks > 0);
});

test("seri puani her kulede ayni: +N hasar", () => {
  const room = oda();
  for (const id of ["warrior-1", "warrior-4"]) {
    const tower = kur(room, id);
    const sade = room.getTowerDamage(tower);
    tower.streakDamageBonus = 3;
    tower.streakDamageUntil = Date.now() + 5000;
    assert.equal(room.getTowerDamage(tower), sade + 3, id);
  }
});

test("Yonlendirme +2 hasar; Takipci isaretini ve payini ezmiyor", () => {
  const room = oda();
  const tower = kur(room, "warrior-4");
  const sade = vur(room, tower, hedef(room), 10);
  assert.equal(sade, 10);
  let guided = false;
  room.isEnemyInProjectileGuidance = () => guided;
  guided = true;
  assert.equal(vur(room, tower, hedef(room), 10), 12);

  const isaretli = hedef(room);
  room.applyTrackingStacks(isaretli, Date.now() + 60_000, 3);
  assert.equal(vur(room, tower, isaretli, 10), Math.round(12 * 1.6));
  assert.equal(isaretli.activeMarkId, "tracking", "beceri Takip isaretini sildi");
});

test("azami can: duz puanlar toplaniyor, seviye carpani puani buyutmuyor", () => {
  const base = { base: 100, flat: 0, veteranPerWave: 0, veteranWaves: 0 };
  assert.equal(getStructureMaxHealth({ ...base, flat: 80 }), 180);
  assert.equal(getStructureMaxHealth({ ...base, base: 200, flat: 80 }), 280);
  assert.equal(getStructureMaxHealth({ ...base, flat: 50, veteranPerWave: 10, veteranWaves: 3 }), 180);
  assert.equal(getStructureMaxHealth({ ...base, flat: 80, multiplier: 2 }), 360, "Genis Govde sonucu ikiye katliyor");
  assert.equal(getStructureMaxHealth({ ...base, flat: -500 }), 1, "en az 1");
});

test("isci kasasi vurustan 3 dusuyor, kucuk vurusta en az 1 kaliyor", () => {
  const room = oda();
  const plain = kur(room, "warrior-1");
  const armored = kur(room, "warrior-1");
  room.grantWorkerBoost(armored, "damageTaken", 3, 60_000);
  const kayip = (tower, damage) => { const before = tower.hp; room.damageTower(tower, damage); return before - tower.hp; };
  assert.equal(kayip(plain, 20) - kayip(armored, 20), 3);
  assert.equal(kayip(armored, 2), 1);
});

test("sureli tikler duz puan almiyor; ikinci hasar parcasi puani ikinci kez eklemiyor", () => {
  const room = oda();
  const tower = kur(room, "warrior-4");
  room.isEnemyInProjectileGuidance = () => true;
  const tik = (source) => {
    const enemy = hedef(room);
    const before = enemy.hp;
    room.damageEnemy(enemy, 5, 0, source, "p1", "true", 0, 1, tower.id, "aura");
    return before - enemy.hp;
  };
  assert.equal(tik("zeynep-3-burn"), 5);
  assert.equal(tik("archer-4-underworld-link"), 5);
  assert.equal(tik("warrior-4"), 7, "kontrol: vurus puan aliyor");
  room.hitFlatSpent = true;
  assert.equal(tik("warrior-4"), 5);
});

test("Kirik Ayna'nin iki parcali patlamasi Yonlendirme'nin +2'sini bir kez aliyor", () => {
  const kayip = (guided) => {
    const room = clearBuildZones(createRoom("archer"));
    room.broadcast = () => {};
    room.setupPhase = false;
    room.towerCriticalRandom = () => 1;
    const tower = kur(room, "archer-5");
    tower.melisEvolutionLevel = 2;
    tower.melisMirrorCharge = 100;
    const enemy = hedef(room);
    room.isEnemyInProjectileGuidance = () => guided;
    const calls = [];
    const damage = room.damageEnemy.bind(room);
    room.damageEnemy = (...args) => { calls.push(args[0].id); return damage(...args); };
    room.fireMelisBrokenMirrorExplosion(tower, enemy);
    assert.equal(calls.length, 2, "olcum bos: patlama iki parca degil");
    assert.equal(room.hitFlatSpent, false);
    return 1e6 - enemy.hp;
  };
  assert.equal(kayip(true) - kayip(false), 2);
});

test("Yuk Dagitici Kiris'e giden payda duz azaltma ikinci kez dusulmuyor", () => {
  const room = oda();
  const carrier = kur(room, "warrior-1");
  room.grantWorkerBoost(carrier, "damageTaken", 3, 60_000);
  const before = carrier.hp;
  room.damageTower(carrier, 10, { pierceArmor: true, shared: true });
  assert.equal(before - carrier.hp, 10);
});

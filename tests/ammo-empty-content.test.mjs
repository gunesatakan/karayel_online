/**
 * Muhimmati biten kuleye bakan icerik: Son Atis, Bosalan Sarjor, Namlu Molasi,
 * Acil Sarjor; ve Cifte Namlu'nun ikinci mermisinin isisi.
 *
 * Atis bedeli kesirli oldugu icin depo tam sifira inmiyor, bedelin altinda
 * takiliyor (olcum: 0,85 / 0,59 / 0,16). "Tam sifir" bakan kurallar canli
 * macta hic islemiyordu; eski testler `ammo = 0` yazdigi icin bunu gormuyordu.
 * Buradaki testler depoyu elle sifirlamiyor, atisla bitiriyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { GAME_SPEED_MULTIPLIER, cardCatalog } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot, takeTowerItem } from "./helpers/match-room-harness.mjs";
import { takeCard } from "./helpers/cards.mjs";

const client = { sessionId: "p1", send() {} };

function kuleliOda(cardId, definitionId = "warrior-1") {
  const room = createRoom("warrior");
  room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId }, { free: true, ignoreLimit: true });
  const tower = [...room.towers.values()].at(-1);
  if (cardId) kartAl(room, cardId);
  tower.energy = tower.maxEnergy;
  return { room, tower };
}

function kartAl(room, cardId) {
  const card = cardCatalog.find((entry) => entry.id === cardId);
  takeCard(room, client, cardId);
  assert.ok(room.state.players.get("p1").ownedCardIds.includes(cardId), `${cardId} alinamadi`);
}

function dusman(room, tower) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { x: tower.x + 20, y: tower.y, hp: 1e6, maxHp: 1e6, type: "grunt", movementKind: "ground" });
  room.enemySpatialGrid.rebuild(room.enemies.values());
  return enemy;
}

/** Depoda bir atislik ve kesirli bir artik birak: atis onu bitirir ama sifirlamaz. */
function sonAtisaGetir(room, tower) {
  const bedel = room.getTowerAmmoCost(tower);
  assert.ok(bedel > 0);
  tower.ammo = bedel * 1.6;
}

/** Kule gercek dongude bir kez ates edene kadar ilerletir; cikan mermilerin hasarini doner. */
function atesEt(room, tower) {
  const hasarlar = [];
  const asil = room.spawnTowerProjectile.bind(room);
  room.spawnTowerProjectile = (...args) => { hasarlar.push(room.getTowerDamage(tower)); return asil(...args); };
  for (let tik = 0; tik < 200 && hasarlar.length === 0; tik += 1) room.updateTowers(50);
  room.spawnTowerProjectile = asil;
  return hasarlar;
}

test("Son Atış: son 8 muhimmatla atilanlar 2x, oncesi ve bos kule 1x", () => {
  const { room, tower } = kuleliOda("son-atis");
  dusman(room, tower);
  const sade = room.getTowerDamage(tower);
  const bedel = room.getTowerAmmoCost(tower);
  tower.ammo = 8 + bedel * 0.6;
  assert.deepEqual(atesEt(room, tower), [sade], "erken tetiklendi");
  const adet = Math.floor(tower.ammo / bedel);
  assert.ok(adet >= 7);
  const sonlar = Array.from({ length: adet }, () => atesEt(room, tower)[0]);
  const son = sonlar[0];
  assert.deepEqual(sonlar, Array(adet).fill(son), "son atislar ayni degil");
  assert.ok(tower.ammo > 0, "olcum bos: depo tam sifira indi");
  assert.equal(room.canTowerFire(tower), false);
  // Kesirli taban sonuc yuvarlaniyor: 2x, goruneni degil tabani buyutuyor.
  assert.ok(Math.abs(son - sade * 2) <= 1, `${sade} -> ${son}`);
  // Bos bekleyen kulenin paneli ve onu kopyalayan Taht Muhru 1x okuyor.
  assert.equal(room.getTowerDamage(tower), sade, "bos kule 2x tasiyor");
});

test("Son Atış: son 8 muhimmatla atilan mermi isi uretmiyor, oncesi uretiyor", () => {
  const { room, tower } = kuleliOda("son-atis");
  tower.temperature = 0;
  tower.ammo = 8.5;
  room.consumeTowerResources(tower);
  const isi = tower.temperature;
  assert.ok(isi > 0);
  room.consumeTowerResources(tower);
  assert.equal(tower.temperature, isi);
});

test("Yedek Hat surerken depo bitmis sayilmiyor, son atisinda sayiliyor", () => {
  const { room, tower } = kuleliOda("yedek-hat");
  room.getTowerAmmoCost = () => 5;
  tower.energy = 0;
  tower.energyDepletedAt = room.runtime.now();
  tower.ammo = 5.5;
  let bosaldi = 0;
  room.onTowerAmmoEmptied = () => { bosaldi += 1; };
  room.consumeTowerResources(tower);
  assert.equal(room.isTowerOutOfAmmo(tower), false, "3,5 muhimmat hala atiyor");
  assert.equal(bosaldi, 0);
  room.consumeTowerResources(tower);
  assert.equal(bosaldi, 1);
  assert.equal(room.canTowerFire(tower), false);
});

test("Acil Şarjör atisi depodaki artigi yakmiyor", () => {
  const { room, tower } = kuleliOda();
  const artik = room.getTowerAmmoCost(tower) * 0.6;
  tower.ammo = artik;
  tower.ammoEmergencyShots = 3;
  assert.equal(room.consumeTowerResources(tower), false);
  assert.equal(tower.ammo, artik);
  assert.equal(tower.ammoEmergencyShots, 2);
});

test("isi indirimi kartlari toplansa da atis isisiz kalmiyor", () => {
  const { room, tower } = kuleliOda();
  const isi = room.getTowerShotHeat(tower);
  for (const id of ["termal-kutle", "basincli-hazne", "basincli-hazne", "hizlandirici-bobin"]) kartAl(room, id);
  tower.runModifiers.push({ source: "test", scope: "tower", stat: "heat", add: -0.25 });
  assert.ok(Math.abs(room.getTowerShotHeat(tower) / isi - 0.2) < 1e-9);
});

test("Boşalan Şarjör: depoyu bitiren atis menzildeki dusmani bir kez kanatiyor", () => {
  const { room, tower } = kuleliOda("bosalan-sarjor");
  let kanama = 0;
  const asil = room.applyAmmoEmptyBleed.bind(room);
  room.applyAmmoEmptyBleed = (...args) => { kanama += 1; return asil(...args); };
  const enemy = dusman(room, tower);
  sonAtisaGetir(room, tower);
  room.consumeTowerResources(tower);
  assert.equal(kanama, 1);
  assert.ok(enemy.id);
  // Bos kulenin bedava atisi (Acil Sarjor) yeniden kanatmiyor.
  tower.ammoEmergencyShots = 1;
  room.consumeTowerResources(tower);
  assert.equal(kanama, 1);
});

test("Namlu Molası: depo bedelin altinda kalinca da uc kat soguyor", () => {
  const { room, tower } = kuleliOda("namlu-molasi");
  tower.temperature = 80;
  tower.ammo = tower.maxAmmo;
  const dolu = room.getTowerCoolingPerSecond(tower);
  tower.ammo = room.getTowerAmmoCost(tower) * 0.6;
  assert.ok(Math.abs(room.getTowerCoolingPerSecond(tower) / dolu - 3) < 1e-9);
});

test("Boşalan Şarjör: bos kule kanamayi saniyede bir tazeliyor, ikmalle duruyor", (t) => {
  const real = Date.now;
  let clock = 1_900_000_000_000;
  Date.now = () => clock;
  t.after(() => { Date.now = real; });
  const { room, tower } = kuleliOda("bosalan-sarjor");
  let kanama = 0;
  room.applyEnemyStatusEffect = (enemy, effect) => { if (effect.type === "bleed") kanama += 1; };
  dusman(room, tower);
  room.setupPhase = false;
  tower.ammo = 0;
  room.updateTowerHeatItems(tower, clock);
  room.updateTowerHeatItems(tower, clock);
  assert.equal(kanama, 1);
  clock += 2000;
  room.updateTowerHeatItems(tower, clock);
  assert.equal(kanama, 2);
  clock += 2000;
  tower.ammo = tower.maxAmmo;
  room.updateTowerHeatItems(tower, clock);
  assert.equal(kanama, 2, "dolu kule kanatiyor");
});

test("Namlu Molası: 6 oyun saniyesi bos kalan kule 10 muhimmat dolduruyor; ikmal gelirse sayac sifirdan", (t) => {
  const real = Date.now;
  let clock = 1_900_000_000_000;
  Date.now = () => clock;
  t.after(() => { Date.now = real; });
  const { room, tower } = kuleliOda("namlu-molasi");
  room.setupPhase = false;
  const ilerle = (gameMs) => { clock += gameMs / GAME_SPEED_MULTIPLIER; room.updateTowerHeatItems(tower, clock); };
  tower.ammo = 0;
  ilerle(0);
  ilerle(5900);
  assert.equal(tower.ammo, 0);
  // Ikmal geldi, sonra yeniden bitti: mola bastan.
  tower.ammo = 5;
  ilerle(50);
  tower.ammo = 0;
  ilerle(50);
  ilerle(5900);
  assert.equal(tower.ammo, 0);
  ilerle(200);
  assert.equal(tower.ammo, 10);
  ilerle(7000);
  assert.equal(tower.ammo, 10, "dolu kule de doluyor");
});

test("Üçlü Namlu: ek mermiler muhimmati tam, isinin ceyregini oduyor", () => {
  const { room, tower } = kuleliOda();
  takeTowerItem(room, "cifte-namlu", tower.id);
  tower.temperature = 0;
  tower.ammo = tower.maxAmmo;
  const isi = room.getTowerShotHeat(tower);
  const bedel = room.getTowerAmmoCost(tower);
  room.consumeTowerResources(tower);
  room.consumeTowerResources(tower, true);
  room.consumeTowerResources(tower, true);
  assert.ok(Math.abs(tower.temperature - isi * 1.5) < 1e-9, `isi ${tower.temperature}`);
  assert.ok(Math.abs(room.getTowerTriggerHeat(tower) - isi * 1.5) < 1e-9, "panel savastan farkli");
  assert.ok(Math.abs(tower.maxAmmo - tower.ammo - bedel * 3) < 1e-9);
  assert.equal(tower.lastShotHeat, isi, "tetigin asil atisi ezildi");
});

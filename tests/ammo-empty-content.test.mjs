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
import { cardCatalog } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };

function kuleliOda(cardId, definitionId = "warrior-1") {
  const room = createRoom("warrior");
  room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId }, { free: true, ignoreLimit: true });
  const tower = [...room.towers.values()].at(-1);
  if (cardId) kartAl(room, cardId, tower.id);
  tower.energy = tower.maxEnergy;
  return { room, tower };
}

function kartAl(room, cardId, towerId) {
  const card = cardCatalog.find((entry) => entry.id === cardId);
  room.pendingCardChoices.set("p1", [card]);
  room.chooseCard(client, card.scope.kind === "targeted" ? { cardId, towerId } : { cardId });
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

test("Son Atış: depoyu bitiren atis 3x, ondan onceki ve sonraki 1x", () => {
  const { room, tower } = kuleliOda("son-atis");
  dusman(room, tower);
  const sade = room.getTowerDamage(tower);
  tower.ammo = room.getTowerAmmoCost(tower) * 2.6;
  assert.deepEqual(atesEt(room, tower), [sade], "erken tetiklendi");
  const [son] = atesEt(room, tower);
  assert.ok(tower.ammo > 0, "olcum bos: depo tam sifira indi");
  assert.equal(room.canTowerFire(tower), false);
  // Kesirli taban sonuc yuvarlaniyor: 3x, goruneni degil tabani buyutuyor.
  assert.ok(Math.abs(son - sade * 3) <= 1.5, `${sade} -> ${son}`);
  // Bos bekleyen kulenin paneli ve onu kopyalayan Taht Muhru 1x okuyor.
  assert.equal(room.getTowerDamage(tower), sade, "bos kule 3x tasiyor");
});

test("Yedek Hat surerken depo bitmis sayilmiyor, son atisinda sayiliyor", () => {
  const { room, tower } = kuleliOda("yedek-hat");
  room.getTowerAmmoCost = () => 5;
  tower.energy = 0;
  tower.energyDepletedAt = room.runtime.now();
  tower.ammo = 5.5;
  assert.equal(room.consumeTowerResources(tower), false);
  assert.equal(room.isTowerOutOfAmmo(tower), false, "3,5 muhimmat hala atiyor");
  assert.equal(room.consumeTowerResources(tower), true);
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
  for (const id of ["termal-kutle", "asiri-hiz", "basincli-hazne", "basincli-hazne", "hizlandirici-bobin"]) kartAl(room, id);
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

test("Çifte Namlu: ikinci mermi muhimmati tam, isinin ceyregini oduyor", () => {
  const { room, tower } = kuleliOda("cifte-namlu");
  tower.temperature = 0;
  tower.ammo = tower.maxAmmo;
  const isi = room.getTowerShotHeat(tower);
  const bedel = room.getTowerAmmoCost(tower);
  room.consumeTowerResources(tower);
  room.consumeTowerResources(tower, true);
  assert.ok(Math.abs(tower.temperature - isi * 1.25) < 1e-9, `isi ${tower.temperature}`);
  assert.ok(Math.abs(room.getTowerTriggerHeat(tower) - isi * 1.25) < 1e-9, "panel savastan farkli");
  assert.ok(Math.abs(tower.maxAmmo - tower.ammo - bedel * 2) < 1e-9);
  assert.equal(tower.lastShotHeat, isi, "tetigin asil atisi ezildi");
});

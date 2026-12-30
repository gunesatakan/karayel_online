/**
 * Vurus turu: kosula bagli duz hasar puani, cephane, soguma ve savunma
 * baglantilari (`hit-mechanics`). Her madde gercek odada, kosul tutarken ve
 * tutmazken olculuyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { canEquipShopItem, cardCatalog, getCharacterTowers, getMapGridSize, getShopItem } from "../packages/shared/dist/index.js";
import { importWebModule } from "./helpers/web-module.mjs";
import { clearBuildZones, createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { takeCard } from "./helpers/cards.mjs";

const { enCards } = await importWebModule("apps/web/src/locales/catalog/en-cards.ts");
const { enShopItems } = await importWebModule("apps/web/src/locales/catalog/en-shop.ts");
const client = { sessionId: "p1", send() {} };
const KARTLAR = ["ilk-temas", "omuz-omuza", "kor-namlu", "besinci-mermi", "uzak-atis", "dolu-sarjor", "zincirleme-tahliye", "savas-cagrisi",
  "dikenli-siper", "kendini-onaran-govde", "ayaz-namlu", "ikinci-ruzgar", "yuksek-kaide"];
const ESYALAR = ["bitirici-uc", "av-hatirasi", "yalniz-yuva", "buz-ignesi", "tasan-guc", "koc-basi", "yedek-sarjor", "soguk-hazne",
  "rolanti-fani", "kilit-mercegi", "dikenli-zirh", "son-kale"];

function oda() {
  const room = clearBuildZones(createRoom("warrior"));
  room.broadcast = () => {};
  room.setupPhase = false;
  room.towerCriticalRandom = () => 1;
  return room;
}
function kur(room, definitionId = "warrior-1") {
  room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId }, { free: true, ignoreLimit: true });
  const tower = [...room.towers.values()].at(-1);
  tower.energy = tower.maxEnergy;
  tower.temperature = 50;
  return tower;
}
function kart(room, cardId) {
  const card = cardCatalog.find((entry) => entry.id === cardId);
  takeCard(room, client, cardId);
  assert.ok(room.state.players.get("p1").ownedCardIds.includes(cardId), cardId);
}
function esya(room, tower, itemId) {
  room.state.players.get("p1").ownedShopItemIds.push(itemId);
  room.equipShopItem(client, { itemId, towerId: tower.id });
  assert.ok(tower.equippedShopItemIds.includes(itemId), `${itemId} takilamadi`);
}
function dusman(room, x, y, overrides = {}) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { x, y, hp: 1000, maxHp: 2000, shield: 0, maxShield: 0, armor: 0, type: "grunt", movementKind: "ground",
    damageResistances: {}, hitTypeResistances: {}, statusResistances: {}, ...overrides });
  room.enemySpatialGrid.rebuild(room.enemies.values());
  return enemy;
}
/** Kulenin dogrudan 10'luk gercek hasar vurusunun dusurdugu can. */
function vur(room, tower, enemy, damage = 10, source = tower.definition.id) {
  const before = enemy.hp;
  room.damageEnemy(enemy, damage, 0, source, "p1", "true", 0, 1, tower.id, "projectile");
  return before - enemy.hp;
}
/** Esikten uzak hedef: %75 can, kulenin dibinde. */
const orta = (room, tower, overrides = {}) => dusman(room, tower.x + 5, tower.y, { hp: 1500, ...overrides });

test("katalog: 13 kart ve 12 esya, iki dilde metin, aciklamada sayi", () => {
  for (const id of KARTLAR) {
    assert.ok(cardCatalog.some((entry) => entry.id === id), id);
    assert.match(enCards[id].description, /\d/, id);
  }
  for (const id of ESYALAR) {
    assert.ok(getShopItem(id), id);
    assert.match(getShopItem(id).description, /\d/, id);
    assert.ok(enShopItems[id].description, id);
  }
});

test("İlk Temas: cani tam dusmana +2, yarasi olana ve durum tikine yok", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "ilk-temas");
  const enemy = orta(room, tower, { hp: 2000 });
  assert.equal(vur(room, tower, enemy), 12);
  assert.equal(vur(room, tower, enemy), 10);
  // Takip isareti tasimayan taze dusman: tik yalin.
  assert.equal(vur(room, tower, orta(room, tower, { hp: 2000 }), 10, "status:burn"), 10);
});

test("İlk Temas: kalkan inerken tekrar etmiyor", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "ilk-temas");
  const enemy = orta(room, tower, { hp: 2000, shield: 100, maxShield: 100 });
  const kalkan = () => { const once = enemy.shield; vur(room, tower, enemy); return once - enemy.shield; };
  assert.equal(kalkan(), 12);
  assert.equal(kalkan(), 10);
});

test("Asiri isinma patlamasi ve Termal Sok kosullu puan almiyor", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "kor-namlu");
  tower.temperature = 90;
  assert.equal(vur(room, tower, orta(room, tower)), 12);
  assert.equal(vur(room, tower, orta(room, tower), 2, "unlock:overheat-burst"), 2);
  assert.equal(vur(room, tower, orta(room, tower), 5, "item:termal-sok"), 5);
});

test("Omuz Omuza: 2x2 Ucube'nin dort yanindaki kule de bitisik", () => {
  const room = oda();
  const ucube = kur(room, "warrior-6");
  const komsu = kur(room);
  assert.equal(room.getTowerPlacementSpan("warrior-6"), 2);
  const grid = getMapGridSize(room.activeMap);
  for (const [dx, dy] of [[1.5, 0.5], [-1.5, 0.5], [0.5, 1.5], [0.5, -1.5]]) {
    Object.assign(komsu, { x: ucube.x + dx * grid, y: ucube.y + dy * grid });
    assert.equal(room.countAdjacentFriendlyTowers(ucube), 1, `${dx},${dy}`);
  }
  Object.assign(komsu, { x: ucube.x + 2.5 * grid, y: ucube.y + 0.5 * grid });
  assert.equal(room.countAdjacentFriendlyTowers(ucube), 0);
});

test("Kin Kulesi vurusa bakan esyayi almiyor", () => {
  const kin = getCharacterTowers("zeynep").find((entry) => entry.id === "zeynep-6");
  for (const id of ["bitirici-uc", "av-hatirasi", "yalniz-yuva", "buz-ignesi", "tasan-guc", "koc-basi"]) {
    assert.equal(canEquipShopItem(getShopItem(id), kin, []).ok, false, id);
  }
});

test("Omuz Omuza: bitisik kule basina +1, tavan +2, uzaktaki sayilmiyor", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "omuz-omuza");
  const enemy = orta(room, tower);
  assert.equal(vur(room, tower, enemy), 10);
  for (const beklenen of [11, 12, 12]) {
    const other = kur(room);
    Object.assign(other, { x: tower.x + 1, y: tower.y + 1 });
    assert.equal(vur(room, tower, enemy), beklenen);
  }
});

test("Kor Namlu 70 derecede, Buz İğnesi 30 derecenin altinda", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "kor-namlu");
  esya(room, tower, "buz-ignesi");
  const enemy = orta(room, tower);
  for (const [isi, beklenen] of [[69, 10], [70, 12], [30, 10], [29, 13]]) {
    tower.temperature = isi;
    assert.equal(vur(room, tower, enemy), beklenen, `${isi} derece`);
  }
});

test("Uzak Atış: yalnizca menzilin dis yarisinda", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "uzak-atis");
  const menzil = room.getTowerRange(tower);
  assert.equal(vur(room, tower, orta(room, tower, { x: tower.x + menzil * 0.4 })), 10);
  assert.equal(vur(room, tower, orta(room, tower, { x: tower.x + menzil * 0.6 })), 11);
});

test("Beşinci Mermi: besinci atis +4, isaret atistan sonra kapaniyor", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "besinci-mermi");
  dusman(room, tower.x + 20, tower.y, { hp: 1e6, maxHp: 1e6 });
  const sade = room.getTowerDamage(tower);
  const hasarlar = [];
  const asil = room.spawnTowerProjectile.bind(room);
  room.spawnTowerProjectile = (...args) => { hasarlar.push(room.getTowerDamage(tower)); return asil(...args); };
  for (let tik = 0; tik < 2000 && hasarlar.length < 10; tik += 1) {
    tower.temperature = 0;
    tower.ammo = tower.maxAmmo;
    room.updateTowers(50);
  }
  assert.deepEqual(hasarlar, [0, 0, 0, 0, 4, 0, 0, 0, 0, 4].map((ek) => sade + ek));
  assert.equal(room.getTowerDamage(tower), sade);
});

test("Dolu Şarjör: depo %75'in ustundeyken isi -%25", () => {
  const room = oda();
  const tower = kur(room);
  tower.ammo = tower.maxAmmo;
  const isi = room.getTowerShotHeat(tower);
  kart(room, "dolu-sarjor");
  assert.ok(Math.abs(room.getTowerShotHeat(tower) / isi - 0.75) < 1e-9);
  tower.ammo = tower.maxAmmo * 0.7;
  assert.equal(room.getTowerShotHeat(tower), isi);
  // Muhimmat yakmayan kulenin deposu hic inmez: kalici indirim olurdu.
  const lazer = kur(room, "warrior-5");
  lazer.ammo = lazer.maxAmmo;
  assert.equal(room.getFullAmmoHeatRelief(lazer, room.getTowerRunModifiers(lazer)), 0);
});

test("Ayaz Namlu ve Soğuk Zincir: Izolasyon aurasinin yavaslattigi dusman da sayiliyor", () => {
  const room = oda();
  const tower = kur(room);
  const enemy = orta(room, tower);
  room.getTowerCurrentTarget = () => enemy;
  const isi = room.getTowerShotHeat(tower);
  const soguma = room.getTowerCoolingPerSecond(tower);
  kart(room, "ayaz-namlu");
  kart(room, "soguk-zincir");
  assert.equal(room.getTowerShotHeat(tower), isi);
  assert.equal(room.getTowerCoolingPerSecond(tower), soguma);
  // Hareket hesabinin son tikte yazdigi carpan: aura buradan geliyor.
  enemy.movementSlowMultiplier = 0.7;
  assert.ok(Math.abs(room.getTowerShotHeat(tower) / isi - 0.75) < 1e-9);
  assert.ok(room.getTowerCoolingPerSecond(tower) > soguma * 1.4);
});

test("Zincirleme Tahliye: oldurme bitisik kuleyi 4 derece sogutuyor, kilidi aciyor", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "zincirleme-tahliye");
  const other = kur(room);
  Object.assign(other, { x: tower.x + 1, y: tower.y + 1, temperature: 32, heatLocked: true });
  const uzak = kur(room);
  Object.assign(uzak, { x: tower.x + 5000, temperature: 60 });
  tower.temperature = 60;
  vur(room, tower, orta(room, tower, { hp: 5 }));
  assert.equal(other.temperature, 28);
  assert.equal(other.heatLocked, false);
  assert.equal(tower.temperature, 60);
  assert.equal(uzak.temperature, 60);
});

test("Savaş Çağrısı: tutan beceri kuleleri 15 derece sogutuyor, tutmayan sogutmuyor", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "savas-cagrisi");
  tower.temperature = 60;
  room.useSkill(client, { slot: 0 });
  assert.equal(tower.temperature, 60, "reddedilen beceri sogutuyor");
  room.useSkill(client, { slot: 0, x: tower.x, y: tower.y });
  assert.equal(tower.temperature, 45);
});

test("Dikenler: yapiya vuran dusman 2 (kart) + 6 (esya) hasar aliyor; oldurebiliyor", () => {
  const room = oda();
  const tower = kur(room);
  kart(room, "dikenli-siper");
  const enemy = orta(room, tower);
  room.strikeStructure(enemy, tower);
  assert.equal(enemy.hp, 1498);
  esya(room, tower, "dikenli-zirh");
  room.strikeStructure(enemy, tower);
  assert.equal(enemy.hp, 1490);
  enemy.hp = 3;
  room.strikeStructure(enemy, tower);
  assert.equal(room.enemies.has(enemy.id), false);
});

test("Bitirici Uç: can yarida ve altinda +3", () => {
  const room = oda();
  const tower = kur(room);
  esya(room, tower, "bitirici-uc");
  const enemy = orta(room, tower, { hp: 1005 });
  assert.equal(vur(room, tower, enemy), 10);
  assert.equal(vur(room, tower, enemy), 13);
});

test("Av Hatırası: 7 oldurmede bir +1, en fazla +5", () => {
  const room = oda();
  const tower = kur(room);
  esya(room, tower, "av-hatirasi");
  const enemy = orta(room, tower);
  for (const [oldurme, beklenen] of [[0, 10], [6, 10], [7, 11], [35, 15], [500, 15]]) {
    tower.killCount = oldurme;
    assert.equal(vur(room, tower, enemy), beklenen, `${oldurme} oldurme`);
  }
});

test("Yalnız Yuva: tek esyayken +5, ikinci esyayla duruyor", () => {
  const room = oda();
  const tower = kur(room);
  esya(room, tower, "yalniz-yuva");
  const enemy = orta(room, tower);
  assert.equal(vur(room, tower, enemy), 15);
  esya(room, tower, "rolanti-fani");
  assert.equal(vur(room, tower, enemy), 10);
});

test("Taşan Güç: artan hasar en yakin dusmana, 2 karenin disina ve zincirleme degil", () => {
  const room = oda();
  const tower = kur(room);
  esya(room, tower, "tasan-guc");
  const x = tower.x + 5;
  const kurban = dusman(room, x, tower.y, { hp: 4, maxHp: 100 });
  const yakin = dusman(room, x + 5, tower.y, { hp: 3, maxHp: 100 });
  const sonraki = dusman(room, x + 9, tower.y);
  vur(room, tower, kurban);
  assert.equal(room.enemies.has(yakin.id), false, "6 artan hasar 3 canliyi oldurmeliydi");
  assert.equal(sonraki.hp, 1000, "tasma zincirlendi");
  const ikinci = dusman(room, x, tower.y + 5000, { hp: 4, maxHp: 100 });
  vur(room, tower, ikinci);
  assert.equal(sonraki.hp, 1000, "uzaga tasti");
});

test("Taşan Güç: canin ustunde kalan hasarin 1,5 kati, yuzde ekleri ikinci kez islemeden", () => {
  const room = oda();
  const tower = kur(room);
  esya(room, tower, "tasan-guc");
  const kurban = dusman(room, tower.x + 5, tower.y, { hp: 1, maxHp: 5 });
  const yakin = dusman(room, tower.x + 10, tower.y);
  room.getTowerHitDamageAdd = () => 0.5;
  vur(room, tower, kurban, 20);
  assert.equal(yakin.hp, 1000 - 44);
});

test("Yedek Şarjör: bosken takilan kule bosaltan atisi beklemiyor", () => {
  const room = oda();
  const tower = kur(room);
  tower.ammo = 0;
  esya(room, tower, "yedek-sarjor");
  room.updateTowerHeatItems(tower, room.runtime.now());
  assert.equal(tower.ammo, tower.maxAmmo);
  tower.ammo = 0;
  room.updateTowerHeatItems(tower, room.runtime.now());
  assert.equal(tower.ammo, tower.maxAmmo, "ikinci dolum");
  tower.ammo = 0;
  room.updateTowerHeatItems(tower, room.runtime.now());
  assert.equal(tower.ammo, 0, "ayni dalgada ucuncu dolum");
  room.wave += 1;
  room.updateTowerHeatItems(tower, room.runtime.now());
  assert.equal(tower.ammo, tower.maxAmmo);
});

test("Yedek Şarjör: dalga basina iki kez doluyor", () => {
  const room = oda();
  const tower = kur(room);
  esya(room, tower, "yedek-sarjor");
  const bitir = () => { tower.ammo = room.getTowerAmmoCost(tower) * 1.2; room.consumeTowerResources(tower); };
  bitir();
  assert.equal(tower.ammo, tower.maxAmmo);
  bitir();
  assert.equal(tower.ammo, tower.maxAmmo, "ikinci dolum");
  bitir();
  assert.ok(tower.ammo < 1, "ayni dalgada ucuncu kez doldu");
  room.wave += 1;
  bitir();
  assert.equal(tower.ammo, tower.maxAmmo);
});

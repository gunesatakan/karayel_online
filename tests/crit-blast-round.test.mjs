/**
 * Kritik ve patlama turu: kritik ihtimali yuzde puani, kritik ve patlama
 * hasari duz puan. Her mekanik gercek odada, kosul tutarken ve tutmazken.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  CRIT_HASTE_MS, HIT_BLAST_RADIUS_CELLS, canEquipShopItem, cardCatalog, getMapGridSize, getShopItem, shopCatalog, towerCatalog
} from "../packages/shared/dist/index.js";
import { importWebModule } from "./helpers/web-module.mjs";
import { clearBuildZones, createRoom, findBuildableSpot, takeTowerItem } from "./helpers/match-room-harness.mjs";

const { enCards } = await importWebModule("apps/web/src/locales/catalog/en-cards.ts");
const { enShopItems } = await importWebModule("apps/web/src/locales/catalog/en-shop.ts");
const client = { sessionId: "p1", send() {} };
const kule = (id) => Object.values(towerCatalog).flat().find((tower) => tower.id === id);
const KARTLAR = ["keskin-goz", "agir-darbe", "kritik-ivme", "merkezkac", "ses-duvari", "patlayici-dolgu", "yuksek-infilak"];
const ESYALAR = ["hassas-tetik", "sans-mercegi", "agir-cekirdek", "infilak-basligi", "sabir-yayi", "savurma-mili", "avci-dislisi",
  "kritik-tetik", "tungsten-cekirdek", "patlayici-uc", "sarapnel-kilifi"];

function oda(zar = () => 1) {
  const room = clearBuildZones(createRoom("warrior"));
  room.broadcast = () => {};
  room.setupPhase = false;
  room.towerCriticalRandom = zar;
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
  room.pendingCardChoices.set("p1", [cardCatalog.find(({ id }) => id === cardId)]);
  room.chooseCard(client, { cardId });
  assert.ok(room.state.players.get("p1").ownedCardIds.includes(cardId), cardId);
}
function dusman(room, x, y, overrides = {}) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { x, y, hp: 1500, maxHp: 2000, shield: 0, maxShield: 0, armor: 0, type: "grunt", movementKind: "ground",
    damageResistances: {}, hitTypeResistances: {}, statusResistances: {}, ...overrides });
  room.enemySpatialGrid.rebuild(room.enemies.values());
  return enemy;
}
const yakin = (room, tower, overrides) => dusman(room, tower.x + 5, tower.y, overrides);
function vur(room, tower, enemy, damage = 10, source = tower.definition.id) {
  const before = enemy.hp;
  room.damageEnemy(enemy, damage, 0, source, "p1", "true", 0, 1, tower.id, "projectile");
  return before - enemy.hp;
}
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-6, `${label ?? ""} ${actual} != ${expected}`);

test("katalog: kritik ihtimali yuzde adiminda, kritik ve patlama hasari duz tam sayi; iki dilde sayi", () => {
  const duz = ["critHit", "critBlast", "fifthHitBlast", "killBlast", "blastHit"];
  for (const entry of [...cardCatalog, ...shopCatalog]) {
    for (const { stat, add } of entry.effects) {
      assert.notEqual(stat, "critDamage", `${entry.id}: yuzde kritik hasari geri gelmis`);
      if (duz.includes(stat)) assert.ok(Number.isInteger(add) && add >= 1 && add <= 9, `${entry.id}: ${stat} ${add}`);
      if (stat === "critChance") assert.ok([0.05, 0.1, 0.25, 0.5].includes(add), `${entry.id}: ${add}`);
    }
  }
  for (const id of KARTLAR) {
    assert.match(cardCatalog.find((card) => card.id === id).description, /\d/, id);
    assert.match(enCards[id].description, /\d/, id);
  }
  for (const id of ESYALAR) {
    assert.match(getShopItem(id).description, /\d/, id);
    assert.match(enShopItems[id].description, /\d/, id);
  }
});

test("Ağır Darbe ve Ağır Çekirdek: yalnizca kritik vurusa duz puan, carpandan sonra", () => {
  const room = oda(() => 0);
  const tower = kur(room);
  const yalin = vur(room, tower, yakin(room, tower));
  kart(room, "agir-darbe");
  assert.equal(vur(room, tower, yakin(room, tower)), yalin + 2);
  takeTowerItem(room, "agir-cekirdek", tower.id);
  assert.equal(vur(room, tower, yakin(room, tower)), yalin + 4);
  room.towerCriticalRandom = () => 1;
  assert.equal(vur(room, tower, yakin(room, tower)), 10, "kritiksiz vurus");
});

test("Kritik İvme: yalnizca kritikten sonra ve suresi kadar atis hizi", () => {
  const room = oda();
  const tower = kur(room);
  let now = 100_000;
  room.runtime = { ...room.runtime, now: () => now };
  kart(room, "kritik-ivme");
  const taban = room.getTowerFireInterval(tower);
  vur(room, tower, yakin(room, tower));
  near(room.getTowerFireInterval(tower), taban, "kritiksiz");
  room.towerCriticalRandom = () => 0;
  vur(room, tower, yakin(room, tower));
  assert.ok(room.getTowerFireInterval(tower) < taban * 0.9, "pencere acilmadi");
  now += CRIT_HASTE_MS * 2;
  near(room.getTowerFireInterval(tower), taban, "sure bitti");
});

test("Sabır Yayı: kritiksiz vurus birikiyor, kritik sifirliyor", () => {
  const room = oda();
  const tower = kur(room);
  takeTowerItem(room, "sabir-yayi", tower.id);
  const enemy = yakin(room, tower);
  const pay = () => room.getTowerHitHistoryCritChance(tower, enemy, room.getTowerRunModifiers(tower));
  near(pay(), 0);
  for (let index = 0; index < 4; index += 1) vur(room, tower, enemy);
  near(pay(), 0.2);
  room.towerCriticalRandom = () => 0;
  vur(room, tower, enemy);
  near(pay(), 0, "kritik sifirlamadi");
});

test("Avcı Dişlisi: baska dusmana gecince ihtimal, ayni dusmanda yok", () => {
  const room = oda();
  const tower = kur(room);
  takeTowerItem(room, "avci-dislisi", tower.id);
  const [a, b] = [yakin(room, tower), yakin(room, tower)];
  const pay = (enemy) => room.getTowerHitHistoryCritChance(tower, enemy, room.getTowerRunModifiers(tower));
  near(pay(a), 0, "ilk vurus");
  vur(room, tower, a);
  near(pay(a), 0, "ayni dusman");
  near(pay(b), 0.25, "baska dusman");
});

test("Merkezkaç ve Ses Duvarı: donus ve mermi hizi bonusu kritige ceviriyor", () => {
  const room = oda();
  const tower = kur(room);
  const once = room.getTowerCritChance(tower);
  kart(room, "merkezkac");
  near(room.getTowerCritChance(tower) - once, 0.1, "donus +%50 -> +%10");
  assert.equal(room.getTowerCritHitFlat(tower), 0);
  kart(room, "ses-duvari");
  assert.equal(room.getTowerCritHitFlat(tower), 1, "mermi hizi +%50 -> +1");
});

/** Hedef, patlama icindeki komsu ve disindaki dusman. */
function uclu(room, tower, overrides) {
  const grid = getMapGridSize(room.activeMap);
  const hedef = yakin(room, tower, overrides);
  const komsu = dusman(room, hedef.x + grid, hedef.y);
  const uzak = dusman(room, hedef.x + grid * (HIT_BLAST_RADIUS_CELLS + 3), hedef.y);
  return { hedef, komsu, uzak, kayip: (enemy) => 1500 - enemy.hp };
}

test("Patlayıcı Uç: her 5. vurus patliyor, hedef dahil; uzaktaki etkilenmiyor", () => {
  const room = oda();
  const tower = kur(room);
  takeTowerItem(room, "patlayici-uc", tower.id);
  const { hedef, komsu, uzak, kayip } = uclu(room, tower);
  for (let index = 0; index < 4; index += 1) assert.equal(vur(room, tower, hedef), 10);
  assert.equal(kayip(komsu), 0);
  assert.equal(vur(room, tower, hedef), 13);
  assert.equal(kayip(komsu), 3);
  assert.equal(kayip(uzak), 0);
});

test("İnfilak Başlığı: kritik patliyor, patlama kritik atmiyor ve yeniden patlamiyor", () => {
  const room = oda(() => 0);
  const tower = kur(room);
  takeTowerItem(room, "infilak-basligi", tower.id);
  const { hedef, komsu, kayip } = uclu(room, tower);
  vur(room, tower, hedef);
  assert.equal(kayip(komsu), 3);
  room.towerCriticalRandom = () => 1;
  vur(room, tower, hedef);
  assert.equal(kayip(komsu), 3, "kritiksiz vurus patladi");
});

test("kritik ile 5. vurus cakisinca tek patlama, puanlar toplaniyor", () => {
  const room = oda();
  const tower = kur(room);
  takeTowerItem(room, "infilak-basligi", tower.id);
  takeTowerItem(room, "patlayici-uc", tower.id);
  const { hedef, komsu, kayip } = uclu(room, tower);
  for (let index = 0; index < 4; index += 1) vur(room, tower, hedef);
  assert.equal(kayip(komsu), 0);
  room.towerCriticalRandom = () => 0;
  vur(room, tower, hedef);
  assert.equal(kayip(komsu), 6);
});

test("Şarapnel Kılıfı ve Yüksek İnfilak: oldurunce patlama; patlamayla olen yeniden patlamiyor", () => {
  const room = oda();
  const tower = kur(room);
  takeTowerItem(room, "sarapnel-kilifi", tower.id);
  const { hedef, komsu, kayip } = uclu(room, tower, { hp: 5 });
  const grid = getMapGridSize(room.activeMap);
  // Zincirin sinavi: komsunun obur yaninda, ilk patlamanin disinda.
  const ince = dusman(room, hedef.x - grid, hedef.y, { hp: 1 });
  const zincir = dusman(room, hedef.x - grid * (HIT_BLAST_RADIUS_CELLS + 1.1), hedef.y);
  vur(room, tower, hedef);
  assert.equal(room.enemies.has(hedef.id), false);
  assert.equal(kayip(komsu), 3, "2 hasar +1 patlama puani");
  assert.equal(room.enemies.has(ince.id), false, "patlama oldurmedi");
  assert.equal(kayip(zincir), 0, "patlama zincirlendi");
  kart(room, "yuksek-infilak");
  assert.equal(room.getTowerBlastHitFlat(tower), 2);
});

test("durum tiki, sentetik kaynak: kritik ve patlama sayaclari islemiyor", () => {
  const room = oda();
  const tower = kur(room);
  takeTowerItem(room, "patlayici-uc", tower.id);
  takeTowerItem(room, "sabir-yayi", tower.id);
  const { hedef, komsu, kayip } = uclu(room, tower);
  for (let index = 0; index < 10; index += 1) vur(room, tower, hedef, 1, "status:burn");
  assert.equal(kayip(komsu), 0);
  assert.equal(tower.critPatienceHits ?? 0, 0);
});

test("ise yaramayacagi kuleye takilmiyor", () => {
  for (const id of ["agir-cekirdek", "patlayici-uc", "sarapnel-kilifi", "infilak-basligi", "kritik-tetik"]) {
    assert.equal(canEquipShopItem(getShopItem(id), kule("wall-1"), []).ok, false, `${id} / duvar`);
    assert.equal(canEquipShopItem(getShopItem(id), kule("warrior-3"), []).ok, false, `${id} / aura`);
    assert.equal(canEquipShopItem(getShopItem(id), kule("warrior-1"), []).ok, true, `${id} / Takipçi`);
  }
  assert.equal(canEquipShopItem(getShopItem("tungsten-cekirdek"), kule("warrior-5"), []).ok, false, "isin kulesi mermi atmiyor");
});

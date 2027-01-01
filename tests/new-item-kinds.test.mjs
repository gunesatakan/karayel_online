/**
 * Yeni esya turleri (sahibin karari, 2026-12-26): elle tetiklenenler, atis
 * bicimini degistirenler, isabet esyalari ve gizli birlesenler.
 *
 * Her mekanik gercek odada, sunucunun kendi yollariyla olculuyor: atis
 * `updateTowers` ya da `spawnTowerProjectile`, ucus `updateProjectiles`,
 * tetik `activateItem`. Saat sahte, yani hicbir test beklemiyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ENDLESS_BELT_COOLDOWN_MS,
  LAST_MAGAZINE_BURST_MS,
  LAST_MAGAZINE_SILENCE_MS,
  SHOP_FUSIONS,
  STICKY_CHARGE_FUSE_MS,
  VENGEANCE_HITS,
  NEW_KIND_OFFER_WEIGHT,
  canEquipShopItem,
  cardCatalog,
  findShopFusion,
  fusedItemCatalog,
  getLinearProjectilePosition,
  getMapGridSize,
  getModifierAdd,
  getShopItem,
  getShopPurchaseCue,
  GAME_SPEED_MULTIPLIER,
  shopCatalog,
  towerCatalog,
  towerFiresAlongFacing,
  turnLinearProjectile
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot, takeTowerItem } from "./helpers/match-room-harness.mjs";
import { takeCard } from "./helpers/cards.mjs";

const near = (actual, expected, label = "", epsilon = 1e-6) => assert.ok(Math.abs(actual - expected) < epsilon, `${label} ${actual} != ${expected}`);
const scaleGameDuration = (ms) => ms / GAME_SPEED_MULTIPLIER;
const SHAPE_ITEMS = ["bumerang-namlu", "catal-mermi", "yapiskan-funye", "seken-mermi"];
const ACCURACY_ITEMS = ["duzeltme-vidasi", "iz-mermisi", "kivrilan-mermi", "bos-kovan", "biriken-hinc"];
const ACTIVE_TOWER_ITEMS = ["geri-tepme", "son-sarjor"];
const ACTIVE_GLOBALS = ["ortak-hedef", "zaman-kilidi"];

/** Sahte saat: `ileri(ms)` duvar saatini yurutuyor. */
function saatli(run) {
  const real = Date.now;
  let now = real();
  Date.now = () => now;
  try {
    return run((ms) => { now += ms; });
  } finally {
    Date.now = real;
  }
}

function oda(characterId = "warrior") {
  const room = createRoom(characterId);
  const yayin = [];
  const sent = [];
  room.broadcast = (type, payload) => yayin.push({ type, payload });
  const client = { sessionId: "p1", send: (type, payload) => sent.push({ type, payload }) };
  room.clients = [client];
  room.setupPhase = false;
  room.waveStep = 3;
  room.towerCriticalRandom = () => 1;
  return { room, client, yayin, sent, player: room.state.players.get("p1") };
}

function kur(room, client, definitionId) {
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot, `${definitionId} icin yer yok`);
  room.placeTower(client, { ...spot, definitionId });
  const tower = [...room.towers.values()].at(-1);
  assert.equal(tower.definition.id, definitionId);
  // Tasima isi: kule tam dolu ve soguk baslasin.
  tower.ammo = tower.maxAmmo;
  tower.energy = tower.maxEnergy;
  tower.temperature = 0;
  tower.cooldownMs = 0;
  return tower;
}

function dusman(room, x, y, overrides = {}) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, {
    x, y, hp: 1000, maxHp: 1000, shield: 0, maxShield: 0, armor: 0, golemStacks: undefined, type: "grunt", special: undefined, movementKind: "ground",
    champion: undefined, moveVx: 0, moveVy: 0, damageResistances: {}, hitTypeResistances: {}, statusResistances: {}, ...overrides
  });
  room.syncEnemyBody(enemy);
  room.enemySpatialGrid.rebuild(room.enemies.values());
  return enemy;
}

/** Namluyu noktaya cevirip gercek atis yolundan bir mermi cikarir. */
function atesle(room, tower, target) {
  const before = new Set(room.projectiles.keys());
  tower.facing = Math.atan2(target.y - tower.y, target.x - tower.x);
  room.consumeTowerResources(tower);
  room.spawnTowerProjectile(tower, target);
  tower.currentShot = undefined;
  const projectile = [...room.projectiles.values()].find((entry) => !before.has(entry.id));
  assert.ok(projectile, "mermi cikmadi");
  return projectile;
}

/** Mermiler bitene (ya da `sayi` tike) kadar ucurur. */
function ucur(room, sayi = 2000, seconds = 0.02) {
  for (let index = 0; index < sayi && room.projectiles.size > 0; index += 1) room.updateProjectiles(seconds);
}

const cell = (room) => getMapGridSize(room.activeMap);

// ------------------------------------------------------------ 1. Katalog

test("yeni turler sandikta 3 kat sik; atis bicimi ve isabet esyalari yalnizca iskalayabilen kulelere", () => {
  const towers = [...new Map(Object.values(towerCatalog).flat().map((tower) => [tower.id, tower])).values()];
  for (const id of [...SHAPE_ITEMS, ...ACCURACY_ITEMS, ...ACTIVE_TOWER_ITEMS]) assert.equal(getShopItem(id).offerWeight, NEW_KIND_OFFER_WEIGHT, id);
  for (const id of ACTIVE_GLOBALS) assert.equal(cardCatalog.find((card) => card.id === id).offerWeight, NEW_KIND_OFFER_WEIGHT, id);
  assert.equal(NEW_KIND_OFFER_WEIGHT, 3);
  for (const id of [...SHAPE_ITEMS, ...ACCURACY_ITEMS]) {
    for (const tower of towers) {
      if (canEquipShopItem(getShopItem(id), tower, []).ok) assert.ok(towerFiresAlongFacing(tower), `${id} / ${tower.id}`);
    }
  }
  const prices = {
    "geri-tepme": 210, "son-sarjor": 180, "bumerang-namlu": 240, "catal-mermi": 225, "yapiskan-funye": 255, "seken-mermi": 165,
    "duzeltme-vidasi": 105, "iz-mermisi": 165, "kivrilan-mermi": 225, "bos-kovan": 90, "biriken-hinc": 180
  };
  for (const [id, price] of Object.entries(prices)) assert.equal(getShopItem(id).price, price, id);
});

test("gizli birlesim satilmiyor, tarifi hicbir metinde yok", () => {
  const sold = new Set([...shopCatalog, ...cardCatalog].map(({ id }) => id));
  for (const { parts, result } of SHOP_FUSIONS) {
    assert.equal(sold.has(result), false, `${result} satiliyor`);
    const fused = getShopItem(result);
    for (const part of parts) {
      assert.ok(sold.has(part), part);
      assert.equal(shopCatalog.some((item) => item.description.includes(fused.name)), false, `${fused.name} bir aciklamada geciyor`);
      assert.equal(fused.description.includes(getShopItem(part).name), false, `${result} parcasini soyluyor`);
    }
  }
  assert.equal(fusedItemCatalog.length, 4);
});

// ------------------------------------------------------------ 2. Birlesim

for (const [parts, result, definitionId, extra] of [
  [["buz-ignesi", "kriyo-kovan"], "mutlak-sifir", "warrior-1", "absoluteZero"],
  [["kilit-mercegi", "takinti"], "tek-goz", "warrior-1", "singleEye"],
  [["dikenli-zirh", "reaktif-zirh"], "intikam-kabugu", "warrior-1", "vengeance"],
  [["yedek-sarjor", "soguk-hazne"], "sonsuz-serit", "warrior-1", "endlessBelt"]
]) {
  test(`${parts.join(" + ")} ayni kulede ${result} oluyor: eski etkiler duruyor, bir yuva bosaliyor`, () => {
    const { room, client, player, sent } = oda();
    const tower = kur(room, client, definitionId);
    takeTowerItem(room, parts[0], tower.id, client);
    assert.deepEqual(tower.equippedShopItemIds, [parts[0]], "tek parca birlesmemeli");

    // Ikinci parca gercek alimdan: bildirim birlesimi yalnizca olunca soyluyor.
    player.shopOffers = [{ id: parts[1] }];
    room.buyShopItem(client, { itemId: parts[1], towerId: tower.id });
    assert.deepEqual(tower.equippedShopItemIds, [result]);
    const purchased = sent.filter(({ type }) => type === "shop:purchased").at(-1).payload;
    assert.equal(purchased.fusedItemId, result);
    assert.match(getShopPurchaseCue(purchased).text, new RegExp(getShopItem(result).name));

    const own = tower.runModifiers.filter(({ source }) => source.startsWith("shop:"));
    assert.ok(own.every(({ source }) => source === `shop:${result}`), "parcanin etkisi iki kez yaziyor");
    for (const part of parts) {
      for (const { stat } of getShopItem(part).effects) {
        const expected = parts.reduce((sum, id) => sum + getModifierAdd(getShopItem(id).effects, stat), 0);
        near(getModifierAdd(own, stat), expected, `${part} ${stat}`);
      }
      assert.equal(canEquipShopItem(getShopItem(part), tower.definition, tower.equippedShopItemIds).reason, "itemLimit", `${part} yeniden takiliyor`);
    }
    assert.ok(getModifierAdd(own, extra) > 0);
  });
}

test("eski kayit: kalkan esyanin kimligi yuvayi tutmuyor, iki parca kayittan da birlesiyor", () => {
  const { room, client, player } = oda();
  const tower = kur(room, client, "warrior-1");
  tower.equippedShopItemIds = ["sabot-fisegi", "dikenli-zirh", "reaktif-zirh"];
  player.shopOffers = [];
  room.migrateLegacyLoadout();
  assert.deepEqual(tower.equippedShopItemIds, ["intikam-kabugu"]);
});

test("yaratici mod: birlesen parca sokulunce obur parca kulede kaliyor", () => {
  const { room, client, player } = oda();
  room.creativeMode = true;
  room.getCreativePlayer = () => player;
  const tower = kur(room, client, "warrior-1");
  const dugme = (itemId, on) => room.creativeToggleItem(client, { itemId, towerId: tower.id, on });
  dugme("dikenli-zirh", true);
  dugme("reaktif-zirh", true);
  assert.deepEqual(tower.equippedShopItemIds, ["intikam-kabugu"]);
  dugme("dikenli-zirh", false);
  assert.deepEqual(tower.equippedShopItemIds, ["reaktif-zirh"]);
  assert.equal(getModifierAdd(room.getTowerRunModifiers(tower), "vengeance"), 0, "birlesimin etkisi kaldi");
  assert.equal(getModifierAdd(room.getTowerRunModifiers(tower), "thorns"), getModifierAdd(getShopItem("reaktif-zirh").effects, "thorns"));
});

// ------------------------------------------------------------ 3. Elle tetiklenenler

const kullanildi = (yayin) => yayin.filter(({ type }) => type === "item:activated").length;
const sonRet = (sent) => sent.filter(({ type }) => type === "item:rejected").at(-1)?.payload.reason;

test("tetik dalga basina bir kez; bosa gidecek kullanim hakki harcamiyor; sahip olmayan kullanamiyor", () => saatli(() => {
  const { room, client, yayin, sent } = oda();
  const tower = kur(room, client, "warrior-1");
  const mesaj = { itemId: "geri-tepme", towerId: tower.id };
  room.activateItem(client, mesaj);
  assert.equal(kullanildi(yayin), 0, "takili olmayan esya calisti");
  takeTowerItem(room, "geri-tepme", tower.id, client);
  room.activateItem({ sessionId: "p2", send() {} }, mesaj);
  assert.equal(kullanildi(yayin), 0, "baskasi kullandi");

  room.activateItem(client, mesaj);
  assert.equal(sonRet(sent), "noTarget");
  dusman(room, tower.x, tower.y - cell(room), { moveVy: 20 });
  room.setupPhase = true;
  room.activateItem(client, mesaj);
  assert.equal(sonRet(sent), "setup");
  room.setupPhase = false;
  room.activateItem(client, mesaj);
  assert.equal(kullanildi(yayin), 1, "bosa giden deneme hakki yemis");
  assert.deepEqual(room.getUsedItemIds(tower.itemUses), ["geri-tepme"]);
  room.activateItem(client, mesaj);
  assert.equal(sonRet(sent), "used");
  room.wave += 1;
  assert.equal(room.getUsedItemIds(tower.itemUses), undefined, "yeni dalgada hala kullanildi gorunuyor");
  // Ilk itis dusmani menzilden cikardi: yeni bir hedef.
  dusman(room, tower.x, tower.y - cell(room), { moveVy: 20 });
  room.activateItem(client, mesaj);
  assert.equal(kullanildi(yayin), 2);
}));

test("Geri Tepme menzildeki dusmani geldigi yone 3 kare itiyor, menzil disindakine dokunmuyor", () => saatli(() => {
  const { room, client } = oda();
  const tower = kur(room, client, "warrior-1");
  takeTowerItem(room, "geri-tepme", tower.id, client);
  const range = room.getTowerRange(tower);
  const yakin = dusman(room, tower.x, tower.y - cell(room), { movementKind: "air", moveVy: 30 });
  const uzak = dusman(room, tower.x, tower.y - range - cell(room) * 3, { movementKind: "air", moveVy: 30 });
  const [y1, y2] = [yakin.y, uzak.y];
  room.activateItem(client, { itemId: "geri-tepme", towerId: tower.id });
  near(y1 - yakin.y, cell(room) * 3, "itilen yol", 0.01);
  assert.equal(uzak.y, y2, "menzil disindaki itildi");
}));

test("Son Sarjor butun muhimmati 3 saniyede isinmadan atiyor, sonra 5 saniye susuyor", () => saatli((ileri) => {
  const { room, client, sent } = oda();
  const tower = kur(room, client, "warrior-1");
  takeTowerItem(room, "son-sarjor", tower.id, client);
  room.activateItem(client, { itemId: "son-sarjor", towerId: tower.id });
  assert.equal(sonRet(sent), "noTarget");
  const enemy = dusman(room, tower.x, tower.y - cell(room) * 1.5, { hp: 1e6, maxHp: 1e6 });
  tower.facing = -Math.PI / 2;
  tower.temperature = 50;
  assert.ok(tower.ammo > 5);
  room.activateItem(client, { itemId: "son-sarjor", towerId: tower.id });
  assert.equal(room.getTowerStatus(tower), "Son Şarjör");
  const tik = 50;
  let sure = 0;
  while (room.isLastMagazineActive(tower, Date.now()) && sure < LAST_MAGAZINE_BURST_MS + 1000) {
    enemy.hp = 1e6;
    room.updateTowers(tik);
    ileri(scaleGameDuration(tik));
    sure += tik;
  }
  assert.ok(tower.ammo < room.getTowerAmmoCost(tower), `muhimmat kaldi: ${tower.ammo}`);
  assert.ok(sure <= LAST_MAGAZINE_BURST_MS + tik * 2, `salvo ${sure} ms surdu`);
  assert.ok(sure > LAST_MAGAZINE_BURST_MS * 0.6, `salvo ${sure} ms'de bitti`);
  assert.ok(tower.temperature <= 50, `salvo isitti: ${tower.temperature}`);

  room.updateTowers(tik);
  tower.ammo = tower.maxAmmo;
  assert.equal(room.canTowerFire(tower), false, "susma yok");
  assert.equal(room.getTowerStatus(tower), "Namlu Suskun");
  ileri(scaleGameDuration(LAST_MAGAZINE_SILENCE_MS - 200));
  assert.equal(room.canTowerFire(tower), false, "erken acildi");
  ileri(scaleGameDuration(400));
  assert.equal(room.canTowerFire(tower), true, "susma bitmedi");
}));

test("Ortak Hedef: menzili yeten kuleler 5 saniye secilen dusmana bakiyor; kimsenin yetismedigi dusman reddediliyor", () => saatli((ileri) => {
  const { room, client, sent } = oda();
  assert.ok(takeCard(room, client, "ortak-hedef"));
  const a = kur(room, client, "warrior-1");
  const b = kur(room, client, "warrior-4");
  const on = dusman(room, a.x, a.y + cell(room), { pathDistance: 900 });
  const secilen = dusman(room, a.x, a.y - cell(room), { pathDistance: 1 });
  const uzak = dusman(room, a.x, a.y - 5000);
  assert.notEqual(room.findTowerTarget(a)?.id, secilen.id, "kurulum: kule zaten onu seciyor");
  room.activateItem(client, { itemId: "ortak-hedef", enemyId: uzak.id });
  assert.equal(sonRet(sent), "noTarget");
  room.activateItem(client, { itemId: "ortak-hedef", enemyId: secilen.id });
  for (const tower of [a, b]) {
    if (room.canTowerReachEnemy(tower, secilen)) assert.equal(room.findTowerTarget(tower)?.id, secilen.id, tower.definition.id);
  }
  assert.equal(room.findTowerTarget(a)?.id, secilen.id);
  ileri(scaleGameDuration(5000) + 1);
  a.aimTargetId = "";
  assert.equal(room.findTowerTarget(a)?.id, on.id, "emir bitmedi");
}));

test("Zaman Kilidi butun dusmanlari 3 saniye donduruyor, sampiyonu 1 saniye", () => saatli((ileri) => {
  const { room, client, yayin, sent } = oda();
  assert.ok(takeCard(room, client, "zaman-kilidi"));
  room.activateItem(client, { itemId: "zaman-kilidi" });
  assert.equal(sonRet(sent), "noTarget");
  const tower = kur(room, client, "warrior-1");
  const a = dusman(room, tower.x, tower.y - 300);
  const kral = dusman(room, tower.x, tower.y - 360, { champion: true });
  room.activateItem(client, { itemId: "zaman-kilidi" });
  assert.equal(kullanildi(yayin), 1);
  const donuk = (enemy) => (enemy.statusEffects.freeze?.expiresAt ?? 0) > Date.now();
  assert.equal(donuk(a), true);
  assert.equal(donuk(kral), true);
  ileri(scaleGameDuration(1500));
  assert.equal(donuk(a), true, "erken cozuldu");
  assert.equal(donuk(kral), false, "sampiyon uzun dondu");
  ileri(scaleGameDuration(1600));
  assert.equal(donuk(a), false, "3 saniyeden uzun");
}));

// ------------------------------------------------------------ 4. Atis bicimi

/** Kulenin sagina bakan, tek mermilik duzenek. */
function menzilde(definitionId = "warrior-1", itemIds = []) {
  const kurulum = oda();
  const tower = kur(kurulum.room, kurulum.client, definitionId);
  // Birlesen ikili yuva sayisini artirmiyor: yardimcinin "+1" denetimi burada olmaz.
  for (const itemId of itemIds) assert.ok(kurulum.room.equipShopItem(kurulum.client, { itemId, towerId: tower.id }), itemId);
  return { ...kurulum, tower };
}

test("Bumerang Namlu: delen mermi donuste ve kuleden yeniden atilinca ayni dusmana yine vuruyor", () => saatli(() => {
  const vurus = (itemIds) => {
    const { room, tower, yayin } = menzilde("warrior-1", itemIds);
    const enemy = dusman(room, tower.x, tower.y - cell(room) * 1.5);
    const projectile = atesle(room, tower, enemy);
    // Donusun olculebilmesi icin mermi dusmani delip geciyor.
    projectile.pierceLimit = 3;
    ucur(room);
    return { temas: yayin.filter(({ type }) => type === "projectile:contact").length, donus: yayin.filter(({ type }) => type === "projectile:turn").map(({ payload }) => payload) };
  };
  assert.deepEqual(vurus([]), { temas: 1, donus: [] });
  const { temas, donus } = vurus(["bumerang-namlu"]);
  assert.equal(temas, 3, "her geciste vurmadi");
  assert.equal(donus.length, 2, "bir donus, bir yeniden atis");
  assert.ok(donus[1].vy < 0, "kuleden yeniden ileri atilmadi");
  assert.ok(donus[0].vy > 0, "mermi kuleye donmuyor");
}));

test("Catal Mermi ilk isabette iki parcaya ayriliyor; parca 3 duz hasar veriyor ve bir daha bolunmuyor", () => saatli(() => {
  const { room, tower, yayin } = menzilde("warrior-1", ["catal-mermi"]);
  const enemy = dusman(room, tower.x, tower.y - cell(room));
  const projectile = atesle(room, tower, enemy);
  for (let index = 0; index < 500 && ![...room.projectiles.values()].some((entry) => entry.fragment); index += 1) room.updateProjectiles(0.01);
  const parcalar = [...room.projectiles.values()].filter((entry) => entry.fragment);
  assert.equal(parcalar.length, 2);
  assert.ok(parcalar.every((entry) => entry.fragment === projectile.id));
  assert.equal(yayin.filter(({ type, payload }) => type === "projectile:spawn" && payload.fragment === projectile.id).length, 2, "istemci parcayi bilmiyor");
  // Her parcanin yolunda bir dusman.
  const yol = cell(room);
  const hedefler = parcalar.map((entry) => {
    const speed = Math.hypot(entry.vx, entry.vy);
    return dusman(room, entry.x + entry.vx / speed * yol, entry.y + entry.vy / speed * yol);
  });
  const once = enemy.hp;
  ucur(room);
  for (const hedef of hedefler) assert.equal(1000 - hedef.hp, 3);
  assert.equal(enemy.hp, once, "parca bolundugu dusmana vurdu");
  assert.equal(yayin.filter(({ type, payload }) => type === "projectile:spawn" && payload.fragment).length, 2, "parca yeniden bolundu");
}));

test("Yapiskan Funye 2 saniye sonra mermi basina 3 hasarla patliyor", () => saatli((ileri) => {
  const { room, tower } = menzilde("warrior-1", ["yapiskan-funye"]);
  const enemy = dusman(room, tower.x, tower.y - cell(room));
  const komsu = dusman(room, tower.x + 6, tower.y - cell(room) - 6, { untargetable: true });
  for (let index = 0; index < 3; index += 1) {
    atesle(room, tower, enemy);
    ucur(room);
  }
  komsu.untargetable = false;
  const once = enemy.hp;
  ileri(scaleGameDuration(STICKY_CHARGE_FUSE_MS) - 5);
  room.updateStickyCharges();
  assert.equal(enemy.hp, once, "erken patladi");
  ileri(10);
  room.updateStickyCharges();
  assert.equal(once - enemy.hp, 9, "uc mermi 9 hasar");
  assert.equal(1000 - komsu.hp, 9, "patlama komsuya ulasmadi");
  room.updateStickyCharges();
  assert.equal(once - enemy.hp, 9, "yuk ikinci kez patladi");
}));

test("Seken Mermi harita kenarindan en yakin dusmana donuyor", () => saatli(() => {
  const { room, tower, yayin } = menzilde("warrior-1", ["seken-mermi"]);
  const enemy = dusman(room, tower.x + cell(room) * 2, tower.y + 4);
  const bos = { ...enemy, x: tower.x, y: tower.y - 100 };
  atesle(room, tower, bos);
  ucur(room, 4000);
  assert.equal(yayin.filter(({ type }) => type === "projectile:turn").length, 1);
  assert.ok(enemy.hp < 1000, "seken mermi vurmadi");
  assert.equal(tower.missStreak ?? 0, 0);
}));

// ------------------------------------------------------------ 5. Isabet

/** Kimsenin olmadigi yone bir atis: kesin iska. */
function iskala(room, tower) {
  atesle(room, tower, { ...tower, id: "yok", x: tower.x - 100, y: tower.y, moveVx: 0, moveVy: 0, body: undefined, hp: 1 });
  ucur(room, 4000);
}

test("Duzeltme Vidasi: her iska isabeti +%40 artiriyor, en cok +%120, isabet sifirliyor", () => saatli(() => {
  const { room, tower } = menzilde("warrior-1", ["duzeltme-vidasi"]);
  const isabet = () => room.getTowerConditionalStatAdd(tower, "accuracy", room.getTowerRunModifiers(tower));
  const taban = isabet();
  for (const beklenen of [0.4, 0.8, 1.2, 1.2]) {
    iskala(room, tower);
    near(isabet() - taban, beklenen, "iska payi");
  }
  const enemy = dusman(room, tower.x, tower.y - cell(room));
  atesle(room, tower, enemy);
  ucur(room);
  near(isabet(), taban, "isabet sifirlamadi");
}));

test("Biriken Hinc: iska basina sonraki isabete +1, en cok +6, sonra sifir", () => saatli(() => {
  const { room, tower } = menzilde("warrior-1", ["biriken-hinc"]);
  const enemy = dusman(room, tower.x, tower.y - cell(room));
  const vur = () => { const once = enemy.hp; atesle(room, tower, enemy); ucur(room); return once - enemy.hp; };
  const sade = vur();
  assert.ok(sade > 0);
  iskala(room, tower);
  iskala(room, tower);
  assert.equal(vur() - sade, 2);
  assert.equal(vur(), sade, "hinc harcanmadi");
  for (let index = 0; index < 6; index += 1) iskala(room, tower);
  assert.equal(vur() - sade, 6);
}));

test("Bos Kovan iskalayan atisin muhimmatini geri veriyor; isabet geri vermiyor", () => saatli(() => {
  const { room, tower } = menzilde("warrior-1", ["bos-kovan"]);
  const once = tower.ammo;
  iskala(room, tower);
  assert.equal(tower.ammo, once);
  const enemy = dusman(room, tower.x, tower.y - cell(room));
  atesle(room, tower, enemy);
  ucur(room);
  near(once - tower.ammo, room.getTowerAmmoCost(tower), "isabetin bedeli");
}));

test("Iz Mermisi: vurulan yuruyen dusmana bitisik kulenin mermisi 3 saniye bulusma noktasina gidiyor", () => saatli((ileri) => {
  const { room, client, tower } = menzilde("warrior-1", ["iz-mermisi"]);
  const komsu = kur(room, client, "warrior-4");
  komsu.x = tower.x + 1;
  komsu.y = tower.y + 1;
  const enemy = dusman(room, tower.x, tower.y - cell(room) * 1.2, { moveVx: 25, moveVy: 0 });
  assert.equal(room.isTargetTraced(komsu, enemy.id), false);
  atesle(room, tower, { ...enemy, moveVx: 0 });
  ucur(room);
  assert.equal(room.isTargetTraced(komsu, enemy.id), true);
  assert.equal(room.isTargetTraced(tower, enemy.id), false, "atan kendine isaretliyor");
  const nokta = room.getTowerLeadAimPoint(komsu, enemy);
  // Namlu once bulusma noktasina tam donuyor, mermi namlunun yonunde.
  for (let index = 0; index < 400 && !room.aimTowerAt(komsu, enemy, 0.05); index += 1);
  const onceki = new Set(room.projectiles.keys());
  room.spawnTowerProjectile(komsu, enemy);
  const projectile = [...room.projectiles.values()].find((entry) => !onceki.has(entry.id));
  near(Math.atan2(projectile.vy, projectile.vx), komsu.facing, "mermi namludan yamuk cikti", 1e-9);
  near(Math.atan2(projectile.vy, projectile.vx), Math.atan2(nokta.y - komsu.y, nokta.x - komsu.x), "bulusma noktasi", 2e-6);
  ileri(scaleGameDuration(3000) + 1);
  assert.equal(room.isTargetTraced(komsu, enemy.id), false, "iz silinmedi");
}));

test("Kivrilan Mermi 1 kare yakinindan gectigi dusmana bir kez donup vuruyor", () => saatli(() => {
  const olc = (itemIds) => {
    const { room, tower, yayin } = menzilde("warrior-1", itemIds);
    const enemy = dusman(room, tower.x + cell(room) * 0.9, tower.y - cell(room) * 1.5);
    atesle(room, tower, { ...enemy, x: tower.x, y: tower.y - 100 });
    ucur(room, 4000);
    return { hasar: 1000 - enemy.hp, donus: yayin.filter(({ type }) => type === "projectile:turn").length };
  };
  assert.deepEqual(olc([]), { hasar: 0, donus: 0 });
  const kivrik = olc(["kivrilan-mermi"]);
  assert.ok(kivrik.hasar > 0, "kivrilan mermi vurmadi");
  assert.equal(kivrik.donus, 1);
}));

test("yeni esyasi olmayan kulenin mermisi ayni: hal alani yok, donus yayini yok", () => saatli(() => {
  const { room, tower, yayin } = menzilde();
  const enemy = dusman(room, tower.x, tower.y - cell(room));
  const projectile = atesle(room, tower, enemy);
  assert.equal(projectile.trick, undefined);
  ucur(room);
  iskala(room, tower);
  assert.equal(tower.missStreak, undefined);
  assert.equal(yayin.some(({ type }) => type === "projectile:turn"), false);
}));

// ------------------------------------------------------------ 6. Birlesimlerin yeni etkileri

test("Mutlak Sifir: oldurulen yavaslamis dusmanin cevresi donuyor, yavaslamamisin donmuyor", () => saatli(() => {
  const olc = (yavas) => {
    const { room, tower } = menzilde("warrior-1", ["buz-ignesi", "kriyo-kovan"]);
    const hedef = dusman(room, tower.x, tower.y - cell(room), { hp: 1, maxHp: 1 });
    dusman(room, tower.x + cell(room) * 0.8, tower.y - cell(room));
    if (yavas) room.applyEnemyStatusEffect(hedef, { type: "slow", magnitude: 0.5, durationMs: 5000, stacking: "refresh" }, Date.now(), { durationMs: 5000 });
    atesle(room, tower, hedef);
    ucur(room);
    assert.equal(room.enemies.has(hedef.id), false, "hedef olmedi");
    return room.pendingLegendaryProcs.filter((entry) => entry.k === "freeze").length;
  };
  assert.equal(olc(false), 0);
  assert.ok(olc(true) > 0, "cevre donmadi");
}));

test("Tek Goz kilitlendigi hedefi menzil disinda da birakmiyor", () => saatli(() => {
  const olc = (itemIds) => {
    const { room, tower } = menzilde("warrior-1", itemIds);
    const enemy = dusman(room, tower.x, tower.y - cell(room));
    tower.aimTargetId = enemy.id;
    enemy.y = tower.y - room.getTowerRange(tower) * 1.8;
    room.syncEnemyBody(enemy);
    room.enemySpatialGrid.rebuild(room.enemies.values());
    return room.findTowerTarget(tower)?.id === enemy.id;
  };
  assert.equal(olc([]), false);
  assert.equal(olc(["kilit-mercegi", "takinti"]), true);
}));

test("Intikam Kabugu: her 10 darbede cevreye 8 hasar", () => saatli(() => {
  const { room, tower } = menzilde("warrior-1", ["dikenli-zirh", "reaktif-zirh"]);
  const enemy = dusman(room, tower.x + cell(room) * 0.8, tower.y);
  for (let hit = 1; hit < VENGEANCE_HITS; hit += 1) room.countVengeanceHit(tower);
  assert.equal(enemy.hp, 1000);
  room.countVengeanceHit(tower);
  assert.equal(1000 - enemy.hp, 8);
  assert.equal(tower.vengeanceHits, 0);
}));

test("Sonsuz Serit: muhimmat bitince 4,5 saniye bedava ve isisiz ates, 15 saniyede bir", () => saatli((ileri) => {
  const { room, tower } = menzilde("warrior-1", ["yedek-sarjor", "soguk-hazne"]);
  dusman(room, tower.x, tower.y - cell(room));
  // Yedek sarjorun bu dalgaki iki hakki da harcanmis: sarjor dolmuyor.
  tower.reserveMagazineWave = room.wave;
  tower.reserveMagazineUses = 2;
  tower.ammo = 0;
  assert.equal(room.canTowerFire(tower), false);
  room.updateMagazineItems(tower, Date.now());
  assert.equal(room.canTowerFire(tower), true);
  assert.equal(room.getTowerStatus(tower), "Sonsuz Şerit");
  tower.coldSalvoShots = 0;
  tower.temperature = 40;
  room.consumeTowerResources(tower);
  assert.equal(tower.ammo, 0);
  assert.ok(tower.temperature <= 40, "bedava atis isitti");
  ileri(scaleGameDuration(4500) + 1);
  room.updateMagazineItems(tower, Date.now());
  assert.equal(room.canTowerFire(tower), false, "4,5 saniyeden uzun");
  ileri(scaleGameDuration(ENDLESS_BELT_COOLDOWN_MS - 4500) + 1);
  room.updateMagazineItems(tower, Date.now());
  assert.equal(room.canTowerFire(tower), true, "15 saniye sonra yeniden baslamadi");
}));

// ------------------------------------------------------------ 7. Inceleme bulgulari

test("iska ancak mermi bitince sayiliyor: menzil otesinde vuran atis muhimmat iadesi ve hinc almiyor", () => saatli(() => {
  const { room, tower } = menzilde("warrior-1", ["bos-kovan", "biriken-hinc"]);
  const enemy = dusman(room, tower.x, tower.y - room.getTowerRange(tower) * 1.6);
  const sade = dusman(room, tower.x, tower.y - room.getTowerRange(tower) * 0.5);
  atesle(room, tower, sade);
  ucur(room, 4000);
  const taban = 1000 - sade.hp;
  room.enemies.delete(sade.id);
  room.enemySpatialGrid.rebuild(room.enemies.values());
  const once = tower.ammo;
  atesle(room, tower, enemy);
  ucur(room, 4000);
  assert.equal(1000 - enemy.hp, taban);
  near(once - tower.ammo, room.getTowerAmmoCost(tower), "bedel");
  assert.equal(tower.missStreak ?? 0, 0);
}));

test("Tek Goz, kilidin bosa gidecegi kulede birlesmiyor", () => {
  const parts = ["kilit-mercegi", "takinti"];
  assert.equal(findShopFusion(parts, "warrior-1")?.result, "tek-goz");
  for (const id of ["zeynep-3", "zeynep-6", "archer-4"]) assert.equal(findShopFusion(parts, id), undefined, id);
});

test("Sonsuz Serit dusman yokken ve kule bekletilirken harcanmiyor", () => saatli(() => {
  const { room, tower } = menzilde("warrior-1", ["yedek-sarjor", "soguk-hazne"]);
  tower.reserveMagazineWave = room.wave;
  tower.ammo = 0;
  room.updateMagazineItems(tower, Date.now());
  assert.equal(tower.endlessBeltReadyAt, undefined);
  dusman(room, tower.x, tower.y - cell(room));
  room.updateMagazineItems(tower, Date.now());
  assert.ok(tower.endlessBeltReadyAt > Date.now());
}));

test("Yapiskan Funye patlama puanini aliyor", () => saatli((ileri) => {
  const { room, tower } = menzilde("warrior-1", ["yapiskan-funye", "sarapnel-kilifi"]);
  const enemy = dusman(room, tower.x, tower.y - cell(room));
  const puan = room.getTowerBlastHitFlat(tower);
  assert.ok(puan > 0);
  atesle(room, tower, enemy);
  ucur(room);
  const once = enemy.hp;
  ileri(scaleGameDuration(STICKY_CHARGE_FUSE_MS) + 1);
  room.updateStickyCharges();
  assert.equal(once - enemy.hp, 3 + puan);
}));

test("Son Sarjor surerken Yedek Sarjor dolmuyor; salvodan sonra doluyor", () => saatli((ileri) => {
  const { room, client, tower } = menzilde("warrior-1", ["son-sarjor", "yedek-sarjor"]);
  dusman(room, tower.x, tower.y - cell(room), { hp: 1e6, maxHp: 1e6 });
  tower.facing = -Math.PI / 2;
  room.activateItem(client, { itemId: "son-sarjor", towerId: tower.id });
  for (let sure = 0; sure < LAST_MAGAZINE_BURST_MS + 500; sure += 50) {
    room.updateTowers(50);
    ileri(scaleGameDuration(50));
    if (room.isLastMagazineActive(tower, Date.now())) assert.notEqual(tower.reserveMagazineWave, room.wave, "yedek salvo ortasinda harcandi");
  }
  assert.ok(tower.silencedUntil > Date.now());
  assert.equal(tower.reserveMagazineWave, room.wave);
  assert.ok(tower.ammo > tower.maxAmmo * 0.9);
}));

test("Bumerang ile Seken birlikte: iskalayan mermi once kenardan sekiyor", () => saatli(() => {
  const { room, tower, yayin } = menzilde("warrior-1", ["bumerang-namlu", "seken-mermi"]);
  const enemy = dusman(room, tower.x + cell(room) * 2, tower.y + 4);
  atesle(room, tower, { ...enemy, x: tower.x, y: tower.y - 100 });
  ucur(room, 6000);
  assert.ok(enemy.hp < 1000, "sekme iptal oldu");
  assert.equal(room.projectiles.size, 0);
  assert.ok(yayin.some(({ type }) => type === "projectile:turn"));
}));

test("Ortak Hedef oyuncu basina: ikinci emir ilkini silmiyor", () => saatli(() => {
  const { room, client } = oda();
  const tower = kur(room, client, "warrior-1");
  const a = dusman(room, tower.x, tower.y - cell(room));
  const b = dusman(room, tower.x, tower.y + cell(room));
  room.activateFocusOrder("p1", a.id, 5, Date.now());
  room.activateFocusOrder("p2", b.id, 5, Date.now());
  assert.equal(room.findTowerTarget(tower)?.id, a.id);
  room.enemies.delete(a.id);
  assert.equal(room.findTowerTarget(tower)?.id, b.id, "sahibin emri bitince takiminki");
}));

// ------------------------------------------------------------ 8. Istemci

test("istemci: donen mermi yeni noktadan yeni hizla ilerliyor", () => {
  const spawn = { id: "p1", x: 0, y: 0, vx: 100, vy: 0, spawnedAt: 1000, kind: "projectile", definitionId: "warrior-1" };
  const turned = turnLinearProjectile(spawn, { id: "p1", x: 50, y: 0, vx: 0, vy: 100, at: 1500 });
  const once = getLinearProjectilePosition(spawn, 1500);
  const an = getLinearProjectilePosition(turned, 1500);
  assert.deepEqual([an.x, an.y], [50, 0]);
  const sonra = getLinearProjectilePosition(turned, 2000);
  assert.equal(sonra.x, 50);
  assert.ok(sonra.y > 0 && once.x > 0);
  assert.equal(turned.definitionId, "warrior-1");
});

test("istemci sunucunun her yeni mesajini dinliyor ve tetigi yolluyor", async () => {
  const scene = await readFile(new URL("../apps/web/src/scenes/GameScene.ts", import.meta.url), "utf8");
  for (const type of ["projectile:turn", "item:activated", "item:rejected"]) assert.ok(scene.includes(`room.onMessage("${type}"`), type);
  assert.ok(scene.includes('send("item:activate"'));
});

test("Sonsuz Serit, Tam Otomasyon (AttackLord ultisi) surerken bosa harcanmiyor", () => saatli(() => {
  const { room, tower } = menzilde("warrior-1", ["yedek-sarjor", "soguk-hazne"]);
  tower.reserveMagazineWave = room.wave;
  tower.ammo = 0;
  dusman(room, tower.x, tower.y - cell(room));
  tower.automationUntil = Date.now() + 1000;
  room.updateMagazineItems(tower, Date.now());
  assert.equal(tower.endlessBeltReadyAt, undefined);
  tower.automationUntil = Date.now();
  room.updateMagazineItems(tower, Date.now());
  assert.ok(tower.endlessBeltReadyAt > Date.now());
}));

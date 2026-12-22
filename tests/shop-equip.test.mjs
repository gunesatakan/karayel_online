/**
 * Magaza alimi ve kuleye takma (sahibin karari, 2026-12-22): envanter yok.
 *
 * Kule esyasi alinirken haritadan secilen kuleye takiliyor ve bir daha
 * sokulemiyor; takilabilecegi kule yoksa satin alinamiyor, altin kesilmiyor.
 * Kuleye takilmasi anlamsiz olan esyalar (isci, nexus, altin, harita) global
 * kaldi ve alinir alinmaz calisiyor. Vitrinde en fazla 3 esya.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  GLOBAL_SHOP_ITEM_IDS,
  MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER,
  canEquipShopItem,
  getEquipRejectedCue,
  getShopItem,
  getShopItemPrice,
  isGlobalShopItem,
  isShopItemAvailable,
  shopCatalog,
  towerCatalog
} from "../packages/shared/dist/index.js";
import { MESSAGE_RULES } from "../apps/server/dist/rooms/MatchRoom.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

function setupTower(definitionId = "onur-3", characterId = "onur") {
  const room = createRoom(characterId);
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot, `${definitionId} icin kare bulunamadi`);
  room.placeTower({ sessionId: "p1" }, { x: spot.x, y: spot.y, definitionId });
  const tower = [...room.towers.values()][0];
  assert.ok(tower);
  return { room, tower, player: room.state.players.get("p1") };
}

const client = { sessionId: "p1", send() {} };

/**
 * Magaza yalnizca hazirlik fazinda ve teklif listesindeki esyalari satar.
 * Testin konusu takma oldugu icin bu iki on kosul burada kuruluyor.
 */
function buy(room, player, itemId, towerId, by = client) {
  player.shopOffers = [getShopItem(itemId)];
  const previousSetupPhase = room.setupPhase;
  room.setupPhase = true;
  room.buyShopItem(by, { itemId, towerId });
  room.setupPhase = previousSetupPhase;
}

/** Kulenin ucan hedef vurup vuramadigi gercek hedefleme kuralindan okunur. */
function canHitAir(room, tower) {
  return room.canTowerTargetEnemy(tower, {
    movementKind: "air",
    dominatedUntil: 0,
    melisUndeadUntil: 0,
    melisWhisperTurnedUntil: 0
  });
}

test("katalogdaki her esya ya kuleye takilir ya da globaldir", () => {
  for (const item of shopCatalog) {
    assert.ok(item.target === "tower" || item.target === "global", `${item.id} hedefi tanimsiz`);
    assert.equal(isGlobalShopItem(item), GLOBAL_SHOP_ITEM_IDS.includes(item.id), `${item.id} hedefi listeyle uyumsuz`);
  }
  assert.equal(shopCatalog.filter(isGlobalShopItem).length, GLOBAL_SHOP_ITEM_IDS.length);
});

test("kuleye takilan esyalarin modifierlari tower kapsaminda", () => {
  for (const item of shopCatalog) {
    const expected = item.target === "global" ? "player" : "tower";
    for (const modifier of item.effects) {
      assert.equal(modifier.scope, expected, `${item.id} efekti yanlis kapsamda`);
    }
  }
});

test("kule esyasi alinirken secilen kuleye takilir, altin bir kez kesilir", () => {
  const { room, tower, player } = setupTower();
  player.gold = 100000;
  const before = room.getTowerDamage(tower);
  const price = getShopItemPrice(getShopItem("kritik-sistem"), [], room.getPlayerShopLoadout("p1"), room.wave);

  buy(room, player, "kritik-sistem", tower.id);

  assert.equal(100000 - player.gold, price);
  assert.deepEqual(tower.equippedShopItemIds, ["kritik-sistem"]);
  assert.deepEqual(player.ownedShopItemIds, ["kritik-sistem"]);
  assert.deepEqual(player.shopOffers, []);
  assert.ok(tower.runModifiers.some((modifier) => modifier.source === "shop:kritik-sistem"));
  assert.equal(player.runModifiers.length, 0, "kule esyasi oyuncu modifierlarina yazilmamali");
  // Kritik sistem hasar statini degistirmez ama modifier kuleye baglanmis olmali.
  assert.equal(room.getTowerDamage(tower), before);
  assert.equal("inventoryItemIds" in player, false, "envanter geri gelmis");
});

/** Alim olmadi: altin, vitrin, sahiplik ve kule yerinde. */
function assertNotBought(player, tower, itemId, message) {
  assert.equal(player.gold, 100000, `${message}: altin kesildi`);
  assert.deepEqual(player.ownedShopItemIds, [], message);
  assert.deepEqual(player.shopOffers.map(({ id }) => id), [itemId], `${message}: teklif dustu`);
  assert.equal(tower.equippedShopItemIds.includes(itemId), false, message);
}

test("kule secilmeden, yanlis ya da uygunsuz kuleyle kule esyasi alinamaz", () => {
  const { room, tower, player } = setupTower();
  player.gold = 100000;
  buy(room, player, "kritik-sistem");
  assertNotBought(player, tower, "kritik-sistem", "kulesiz");
  buy(room, player, "kritik-sistem", "yok-boyle-kule");
  assertNotBought(player, tower, "kritik-sistem", "bilinmeyen kule");
  // Odak mercegi yalnizca focus vurusu olan kulelere takilir; onur-3 mermi atar.
  buy(room, player, "odak-mercegi", tower.id);
  assertNotBought(player, tower, "odak-mercegi", "uyumsuz kule");
  tower.ownerId = "p2";
  buy(room, player, "kritik-sistem", tower.id);
  assertNotBought(player, tower, "kritik-sistem", "baskasinin kulesi");
  tower.ownerId = "p1";
  tower.hp = 0;
  buy(room, player, "kritik-sistem", tower.id);
  assertNotBought(player, tower, "kritik-sistem", "yikik kule");
});

test("altin yetmezse ya da esya vitrinde degilse takilmaz", () => {
  const { room, tower, player } = setupTower();
  player.gold = 0;
  buy(room, player, "kritik-sistem", tower.id);
  assert.deepEqual(tower.equippedShopItemIds, []);
  assert.equal(player.gold, 0);
  player.gold = 100000;
  player.shopOffers = [];
  room.setupPhase = true;
  room.buyShopItem(client, { itemId: "kritik-sistem", towerId: tower.id });
  assert.deepEqual(tower.equippedShopItemIds, []);
  assert.equal(player.gold, 100000);
});

test("ag mesajiyla alim: kule kimligi kapidan geciyor, ayri takma mesaji yok", () => {
  assert.deepEqual(MESSAGE_RULES["shop:buy"].fields, { itemId: "string", towerId: "string" });
  assert.equal("equipShopItem" in MESSAGE_RULES, false);
});

test("global esya kule istemez, dogrudan etki eder", () => {
  const { room, player } = setupTower();
  player.gold = 100000;
  buy(room, player, "ek-yuva-magaza");
  assert.ok(player.runModifiers.some((modifier) => modifier.source === "shop:ek-yuva-magaza"));
});

test("takilan esya baska kuleyi etkilemez", () => {
  // Delici Cekirdek yalnizca mermi vuruslu kulelere takilir; Jackpot oyle.
  const { room, tower, player } = setupTower("onur-2");
  player.gold = 100000;
  const secondSpot = findBuildableSpot(room, "onur-2");
  room.placeTower({ sessionId: "p1" }, { x: secondSpot.x, y: secondSpot.y, definitionId: "onur-2" });
  const other = [...room.towers.values()].find((candidate) => candidate.id !== tower.id);
  assert.ok(other);
  const otherBefore = room.getTowerDamage(other);
  buy(room, player, "delici-cekirdek", tower.id);
  assert.ok(room.getTowerDamage(tower) > otherBefore, "takilan kule guclenmeliydi");
  assert.equal(room.getTowerDamage(other), otherBefore, "diger kule etkilenmemeliydi");
});

test("global esya kuleye takilamaz", () => {
  const { tower } = setupTower();
  const result = canEquipShopItem(getShopItem("ek-yuva-magaza"), tower.definition, []);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "globalItem");
});

test("bir kuleye en fazla on esya takilir", () => {
  const { room, tower, player } = setupTower();
  player.gold = 1000000;
  assert.equal(MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER, 10);

  // Yiginli esyalarin kule basina sinirlariyla tavani doldur: 5 + 3 + 2.
  const fill = [
    ...Array(5).fill("sogutucu-kanatlar"),
    ...Array(3).fill("sogutma-sivisi"),
    ...Array(2).fill("celik-dokum")
  ];
  for (const itemId of fill) {
    buy(room, player, itemId, tower.id);
  }
  assert.equal(tower.equippedShopItemIds.length, MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER);

  const gold = player.gold;
  buy(room, player, "kritik-sistem", tower.id);

  assert.equal(tower.equippedShopItemIds.length, MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER, "tavan asildi");
  assert.equal(player.gold, gold, "takilamayan esya altin kesti");
});

test("uyumsuz kuleye takilamaz", () => {
  // Odak mercegi yalnizca focus vurusu olan kulelere takilir; onur-3 mermi atar.
  const { tower } = setupTower();
  const result = canEquipShopItem(getShopItem("odak-mercegi"), tower.definition, []);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "incompatibleTower");
});

test("kilit acan esya yalnizca takildigi kulede calisir", () => {
  const { room, tower, player } = setupTower();
  player.gold = 100000;
  const secondSpot = findBuildableSpot(room, "onur-3");
  room.placeTower({ sessionId: "p1" }, { x: secondSpot.x, y: secondSpot.y, definitionId: "onur-3" });
  const other = [...room.towers.values()].find((candidate) => candidate.id !== tower.id);

  assert.equal(canHitAir(room,tower), false);
  buy(room, player, "ucaksavar-kiti", tower.id);

  assert.equal(canHitAir(room,tower), true, "takilan kule havayi vurabilmeliydi");
  assert.equal(canHitAir(room,other), false, "diger kule havayi vuramamaliydi");
});

test("takilan esya sokulemez: kaldiran bir yol yok", () => {
  const { room, tower, player } = setupTower();
  player.gold = 100000;
  buy(room, player, "kritik-sistem", tower.id);

  // Ayni istegi tekrarlamak esyayi geri almaz ve kopyalamaz.
  buy(room, player, "kritik-sistem", tower.id);

  assert.deepEqual(tower.equippedShopItemIds, ["kritik-sistem"]);
  assert.equal(typeof room.unequipShopItem, "undefined", "sokme yolu eklenmemeli");
});

/*
 * Kule esyalarinin sinirlari kule basina. Eskiden oyuncu basina sayiliyordu:
 * bir Debug Lazer'e dort Hassas Tetik takan oyuncu ikinci Debug Lazer'ine hic
 * Hassas Tetik alamiyordu.
 */
const kule = (id) => Object.values(towerCatalog).flat().find((tower) => tower.id === id);
const loadout = (towers) => ({
  towers: towers.map(([id, equippedItemIds = []]) => ({ definition: kule(id), equippedItemIds }))
});

function setupTwoTowers(definitionId = "warrior-5", characterId = "warrior") {
  const { room, tower, player } = setupTower(definitionId, characterId);
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot);
  room.placeTower({ sessionId: "p1" }, { x: spot.x, y: spot.y, definitionId });
  const other = [...room.towers.values()].find((candidate) => candidate.id !== tower.id);
  assert.ok(other, "ikinci kule kurulamadi");
  return { room, tower, other, player };
}

function recordingClient() {
  const sent = [];
  return { sessionId: "p1", sent, send(type, payload) { sent.push({ type, payload }); } };
}

test("Debug Lazer: bir kulede dolan esya ayni tipten ikinci kuleye yine satilir ve takilir", () => {
  const { room, tower, other, player } = setupTwoTowers();
  const entry = getShopItem("hassas-tetik");
  const recorder = recordingClient();
  for (let index = 0; index < 4; index += 1) {
    buy(room, player, entry.id, tower.id);
  }
  assert.deepEqual(tower.equippedShopItemIds, Array(4).fill(entry.id));
  assert.equal(isShopItemAvailable(entry, 5, player.ownedShopItemIds, room.getPlayerShopLoadout("p1")), true, "ikinci kule icin vitrine cikmali");

  buy(room, player, entry.id, tower.id, recorder);
  assert.deepEqual(recorder.sent.at(-1), { type: "shop:equip-rejected", payload: { itemId: entry.id, towerId: tower.id, reason: "itemLimit" } });
  assert.equal(tower.equippedShopItemIds.length, 4, "besinci kopya ilk kuleye takildi");
  buy(room, player, entry.id, other.id, recorder);
  assert.deepEqual(other.equippedShopItemIds, [entry.id]);
});

test("tek seferlik esya iki kuleye birer kez takilir", () => {
  const { room, tower, other, player } = setupTwoTowers();
  player.gold = 100000;
  const recorder = recordingClient();
  buy(room, player, "kritik-sistem", tower.id, recorder);
  assert.equal(isShopItemAvailable(getShopItem("kritik-sistem"), 5, player.ownedShopItemIds, room.getPlayerShopLoadout("p1")), true);
  buy(room, player, "kritik-sistem", tower.id, recorder);
  assert.equal(recorder.sent.at(-1).payload.reason, "itemLimit");
  buy(room, player, "kritik-sistem", other.id, recorder);
  assert.deepEqual(tower.equippedShopItemIds, ["kritik-sistem"]);
  assert.deepEqual(other.equippedShopItemIds, ["kritik-sistem"]);
  // Iki kule de dolu: artik vitrine cikmaz.
  assert.equal(isShopItemAvailable(getShopItem("kritik-sistem"), 5, player.ownedShopItemIds, room.getPlayerShopLoadout("p1")), false);
});

test("kopya siniri asan takma itemLimit ile reddedilir; ret metni sinirini soyler", () => {
  const debug = kule("warrior-5");
  const tetik = getShopItem("hassas-tetik");
  assert.deepEqual(canEquipShopItem(tetik, debug, Array(3).fill(tetik.id)), { ok: true });
  assert.deepEqual(canEquipShopItem(tetik, debug, Array(4).fill(tetik.id)), { ok: false, reason: "itemLimit" });
  assert.deepEqual(canEquipShopItem(getShopItem("kritik-sistem"), debug, ["kritik-sistem"]), { ok: false, reason: "itemLimit" });
  assert.equal(getEquipRejectedCue({ itemId: tetik.id, reason: "itemLimit" }).text, "Hassas Tetik bir kuleye en fazla 4 kez takılır");
  assert.equal(getEquipRejectedCue({ itemId: "kritik-sistem", reason: "itemLimit" }).text, `${getShopItem("kritik-sistem").name} bir kuleye en fazla 1 kez takılır`);
  // Yuva tavani kopya sinirindan once soyleniyor.
  assert.deepEqual(canEquipShopItem(tetik, debug, Array(MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER).fill("sogutucu-kanatlar")), { ok: false, reason: "towerFull" });
  assert.equal(getEquipRejectedCue({ itemId: tetik.id, reason: "towerFull" }).text, "Bu kulede boş yuva yok · en fazla 10 eşya");
});

test("karsit esyalar ayni kuleye takilamaz, ayri kulelere takilir", () => {
  const onur = kule("onur-3");
  const bitisik = getShopItem("bitisik-devre");
  const yalniz = getShopItem("yalniz-kurt");
  assert.deepEqual(canEquipShopItem(yalniz, onur, [bitisik.id]), { ok: false, reason: "itemConflict" });
  assert.deepEqual(canEquipShopItem(bitisik, onur, [yalniz.id]), { ok: false, reason: "itemConflict" });
  assert.deepEqual(canEquipShopItem(yalniz, onur, []), { ok: true });
  assert.equal(getEquipRejectedCue({ itemId: yalniz.id, reason: "itemConflict" }).text, "Yalnız Kurt, Bitişik Devre ile aynı kuleye takılamaz");
  assert.equal(isShopItemAvailable(yalniz, 5, [bitisik.id], loadout([["onur-3", [bitisik.id]]])), false, "tek kule karsit esyayi tasiyor");
  assert.equal(isShopItemAvailable(yalniz, 5, [bitisik.id], loadout([["onur-3", [bitisik.id]], ["onur-3"]])), true, "ikinci kule bos");
});

test("vitrin: uyumlu kulelerde bos hak varsa sunulur", () => {
  const tetik = getShopItem("hassas-tetik");
  const one = [["warrior-5"]];
  assert.equal(isShopItemAvailable(tetik, 5, [], loadout([["warrior-5", Array(3).fill(tetik.id)]])), true, "4 hak, 3 takili");
  assert.equal(isShopItemAvailable(tetik, 5, [], loadout([["warrior-5", Array(4).fill(tetik.id)]])), false, "4 hak, 4 takili");
  assert.equal(isShopItemAvailable(tetik, 5, [], loadout([["warrior-5", Array(4).fill(tetik.id)], ["warrior-5"]])), true, "ikinci kule 4 hak daha acar");
  // Dolu yuva hakki kapatir.
  assert.equal(isShopItemAvailable(tetik, 5, [], loadout([["warrior-5", Array(10).fill("sogutucu-kanatlar")]])), false);
  // Uyumlu kule henuz yoksa sunulmaya devam eder (Duvar hasar vermez).
  assert.equal(canEquipShopItem(tetik, kule("wall-1"), []).ok, false);
  assert.equal(isShopItemAvailable(tetik, 5, [], loadout([])), true);
  assert.equal(isShopItemAvailable(tetik, 5, [], loadout([["wall-1"]])), true);
  // Dalga kilidi degismedi.
  assert.equal(isShopItemAvailable({ ...tetik, unlockWave: 6 }, 5, [], loadout(one)), false);
});

test("kule esyasinin fiyati alacak kuledeki sirasina gore buyur", () => {
  const tetik = getShopItem("hassas-tetik");
  const base = tetik.price;
  const step = (count) => Math.ceil(base * tetik.priceGrowth ** count);
  assert.equal(getShopItemPrice(tetik, [], loadout([["warrior-5"]])), base);
  // Birinci kule dolu, ikinci bos: ikinci kulenin ilk kopyasi taban fiyat.
  assert.equal(getShopItemPrice(tetik, Array(4).fill(tetik.id), loadout([["warrior-5", Array(4).fill(tetik.id)], ["warrior-5"]])), base);
  // En az kopya tasiyan acik kuleye gore: 2 ve 1 -> ikinci kopya fiyati.
  assert.equal(getShopItemPrice(tetik, [], loadout([["warrior-5", Array(2).fill(tetik.id)], ["warrior-5", [tetik.id]]])), step(1));
  // Uyumlu kule yokken taban fiyat.
  assert.equal(getShopItemPrice(tetik, Array(4).fill(tetik.id), loadout([])), base);
  // Yuk verilmezse eski davranis: sahip olunan liste tek kule gibi.
  assert.equal(getShopItemPrice(tetik, [tetik.id, tetik.id]), step(2));
});

test("sunucu kule esyasini alacak kuledeki fiyattan satar", () => {
  const { room, tower, other, player } = setupTwoTowers();
  const tetik = getShopItem("hassas-tetik");
  for (let index = 0; index < 4; index += 1) {
    buy(room, player, tetik.id, tower.id);
  }
  const before = player.gold;
  buy(room, player, tetik.id, other.id);
  assert.equal(before - player.gold, tetik.price, "ikinci kulenin ilk kopyasi taban fiyat olmali");
  // Ikinci kulede bir kopya var: sonraki ikinci kopya fiyati.
  const next = player.gold;
  buy(room, player, tetik.id, other.id);
  assert.equal(next - player.gold, Math.ceil(tetik.price * tetik.priceGrowth));
});

test("global esyalarin sinirlari oyuncu basina kaldi", () => {
  const towers = loadout([["warrior-5"], ["warrior-5"]]);
  // Fiyati kopya basina buyuyen, sinirli herhangi bir kuresel esya.
  const katli = shopCatalog.find((entry) => entry.target === "global" && entry.price > 0 && entry.repeatable && entry.maxStacks >= 2 && entry.priceGrowth > 1);
  assert.ok(katli);
  assert.equal(isShopItemAvailable(katli, 5, Array(katli.maxStacks - 1).fill(katli.id), towers), true);
  assert.equal(isShopItemAvailable(katli, 5, Array(katli.maxStacks).fill(katli.id), towers), false);
  assert.equal(getShopItemPrice(katli, [katli.id], towers), Math.ceil(katli.price * katli.priceGrowth));
  const mevduat = getShopItem("vadeli-mevduat");
  assert.equal(isShopItemAvailable(mevduat, 5, Array(2).fill(mevduat.id), towers), false);
  assert.equal(isShopItemAvailable(getShopItem("ek-yuva-magaza"), 5, ["ek-yuva-magaza", "ek-yuva-magaza"], towers), false);
});

test("Darphane Modulu bina basina en fazla uc kez", () => {
  const darphane = getShopItem("darphane-modulu");
  const merkez = kule("warrior-7");
  assert.equal(darphane.target, "tower");
  assert.deepEqual(canEquipShopItem(darphane, merkez, Array(2).fill(darphane.id)), { ok: true });
  assert.deepEqual(canEquipShopItem(darphane, merkez, Array(3).fill(darphane.id)), { ok: false, reason: "itemLimit" });
  assert.equal(isShopItemAvailable(darphane, 5, [], loadout([["warrior-7", Array(3).fill(darphane.id)]])), false);
  assert.equal(isShopItemAvailable(darphane, 5, [], loadout([["warrior-7", Array(3).fill(darphane.id)], ["warrior-7"]])), true);
  assert.match(darphane.description, /bir binaya en fazla 3 kez takılır/);
});

test("kule esyasi aciklamalari kule basina siniri soyluyor", () => {
  for (const entry of shopCatalog) {
    if (!entry.repeatable || entry.maxStacks === undefined) continue;
    if (entry.target === "tower") {
      assert.match(entry.description, new RegExp(`bir (kuleye|binaya) en fazla ${entry.maxStacks} kez takılır`), entry.id);
      assert.doesNotMatch(entry.description, /kez alınır/, entry.id);
    }
  }
});

test("bariyer ve zift: yapinin karesine konmaz, hak dusmez, yer yeniden sorulur", () => {
  const { room, tower } = setupTower();
  const recorder = recordingClient();
  for (const itemId of ["bariyer", "ziftli-zemin"]) {
    room.shopPlacementCharges.set("p1", { bariyer: 1, "ziftli-zemin": 1 });
    room.setupPhase = true;
    const before = JSON.stringify(room.activeMap.tiles);
    room.placeShopMapItem(recorder, { itemId, x: tower.x + 1, y: tower.y + 1 });
    assert.equal(room.shopPlacementCharges.get("p1")[itemId], 1, `${itemId} hakki yandi`);
    assert.equal(JSON.stringify(room.activeMap.tiles), before);
    assert.deepEqual(recorder.sent.at(-1), { type: "shop:placement-required", payload: { itemId } });
  }
});

/**
 * Eşya sandığı (sahibin kararı, 2026-12-25): oyuncu istediği an altınla sandık
 * açıyor, içinden 3 farklı eşya çıkıyor, her birinin kendi fiyatı var ve
 * satılmayanlar parayla değişiyor. Eski kartlar aynı sandıktan "genel" eşya
 * olarak çıkıyor ve kule eşyalarından pahalı.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { MESSAGE_RULES } from "../apps/server/dist/rooms/MatchRoom.js";
import {
  CHEST_PRICE, cardCatalog, drawCards, drawChestOffers, getChestItem, getChestPrice, getGlobalItemPrice, getShopRerollPrice,
  globalItemCatalog, shopCatalog
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function setup(seed = 7) {
  const room = createRoom("warrior");
  const sent = [];
  const client = { sessionId: "p1", send: (type, payload) => sent.push({ type, payload }) };
  room.broadcast = () => {};
  room.cardRandom = seeded(seed);
  const player = room.state.players.get("p1");
  Object.assign(player, { gold: 10_000, goldSpent: 0, shopOffers: [], shopRerolls: 0 });
  room.setupPhase = false;
  return { room, client, player, sent };
}

const ids = (items) => items.map(({ id }) => id);

test("sandık savaş sırasında altınla açılıyor: 3 farklı eşya; parası yetmeyene açılmıyor", () => {
  const { room, client, player } = setup();
  assert.deepEqual(MESSAGE_RULES["chest:open"].fields, { hold: "boolean" });
  assert.deepEqual(MESSAGE_RULES["chest:close"].fields, {});
  assert.equal(MESSAGE_RULES["card:choose"], undefined, "eski kart seçimi hâlâ kayıtlı");
  assert.equal(getChestPrice(1), CHEST_PRICE);
  player.gold = getChestPrice(room.wave) - 1;
  room.openChest(client);
  assert.deepEqual(player.shopOffers, []);
  player.gold = 1000;
  room.openChest(client);
  assert.equal(player.gold, 1000 - getChestPrice(room.wave));
  assert.equal(player.goldSpent, getChestPrice(room.wave));
  assert.equal(new Set(ids(player.shopOffers)).size, 3);
  // Yeni sandık eskisinin yerine geçiyor.
  room.openChest(client);
  assert.equal(player.shopOffers.length, 3);
  assert.equal(player.gold, 1000 - 2 * getChestPrice(room.wave));
});

test("genel eşya kulesiz alınıyor, fiyatı düşüyor ve etkisi hemen işliyor", () => {
  const { room, client, player, sent } = setup();
  const card = cardCatalog.find(({ id }) => id === "verimli-namlu");
  const other = shopCatalog[0];
  player.shopOffers = [getChestItem(card.id), other];
  const price = getGlobalItemPrice(getChestItem(card.id), [], room.wave);
  player.gold = price - 1;
  room.buyShopItem(client, { itemId: card.id });
  assert.deepEqual(player.ownedCardIds, [], "parasız alındı");
  player.gold = price;
  room.buyShopItem(client, { itemId: card.id });
  assert.equal(player.gold, 0);
  assert.deepEqual(player.ownedCardIds, [card.id]);
  assert.ok(player.runModifiers.length >= card.effects.length);
  assert.deepEqual(ids(player.shopOffers), [other.id], "alınan eşya sandıkta kaldı");
  assert.equal(sent.at(-1).type, "shop:purchased");
  // Sandıkta olmayan ya da uydurma eşya alınamıyor.
  player.gold = 1e6;
  room.buyShopItem(client, { itemId: card.id });
  room.buyShopItem(client, { itemId: "olmayan" });
  assert.equal(player.gold, 1e6);
});

test("kule eşyası tek kuleye takılıyor; kule yoksa altın kesilmiyor", () => {
  const { room, client, player } = setup();
  const item = getChestItem("hassas-tetik");
  player.shopOffers = [item];
  room.buyShopItem(client, { itemId: item.id });
  assert.equal(player.gold, 10_000);
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()].at(-1);
  const gold = player.gold;
  room.buyShopItem(client, { itemId: item.id, towerId: tower.id });
  assert.deepEqual(tower.equippedShopItemIds, [item.id]);
  assert.ok(player.gold < gold);
});

test("değiştirme: satılmayanlar parayla başka eşyalara dönüyor, her seferinde pahalanıyor; boş sandıkta işlemiyor", () => {
  const { room, client, player } = setup();
  room.rerollShop(client);
  assert.equal(player.gold, 10_000, "boş sandık değiştirildi");
  room.openChest(client);
  player.shopOffers = player.shopOffers.slice(0, 2); // biri alınmış
  const before = ids(player.shopOffers);
  const first = getShopRerollPrice(0, room.wave);
  const gold = player.gold;
  room.rerollShop(client);
  assert.equal(gold - player.gold, first);
  assert.equal(player.shopOffers.length, 2, "alınan eşyanın yeri geri doldu");
  assert.ok(ids(player.shopOffers).every((id) => !before.includes(id)), "az önce gösterilen eşya yine çıktı");
  assert.ok(getShopRerollPrice(1, room.wave) > first);
  // Yeni sandıkta değiştirme bedeli başa dönüyor.
  room.openChest(client);
  assert.equal(player.shopRerolls, 0);
});

test("genel eşyalar pahalı: her kart sandıkta, en ucuzu bile kule eşyalarının ortancasının iki katı", () => {
  assert.deepEqual(ids(globalItemCatalog), ids(cardCatalog));
  assert.ok(globalItemCatalog.every((item) => item.category === "global"));
  const prices = shopCatalog.map((item) => item.price).sort((a, b) => a - b);
  const median = prices[Math.floor(prices.length / 2)];
  assert.ok(Math.min(...globalItemCatalog.map((item) => item.price)) >= median * 2);
  // Yığınlı eşyanın ikinci kopyası daha pahalı; fiyat dalgayla artıyor.
  const item = getChestItem("verimli-namlu");
  assert.ok(getGlobalItemPrice(item, [item.id], 1) > getGlobalItemPrice(item, [], 1));
  assert.ok(getGlobalItemPrice(item, [], 10) > getGlobalItemPrice(item, [], 1));
  // Sabit altın ödeyen eşyanın fiyatı da sabit.
  const deposit = getChestItem("riskli-yatirim");
  assert.equal(getGlobalItemPrice(deposit, [], 18), getGlobalItemPrice(deposit, [], 1));
});

test("sandık iki tür eşyayı da veriyor; bir havuz bitse de üç dolu, tekrar yok", () => {
  const cards = { preferredAxes: [], towers: [], ownedCardIds: [] };
  const shop = { preferredAxes: [], towers: [], ownedItemIds: [], loadout: undefined };
  let globals = 0;
  const random = seeded(3);
  for (let draw = 0; draw < 300; draw += 1) {
    const offers = drawChestOffers({ random, shop, cards });
    assert.equal(new Set(ids(offers)).size, 3);
    globals += offers.filter((item) => item.category === "global").length;
  }
  const share = globals / 900;
  assert.ok(share > 0.27 && share < 0.4, `genel eşya payı ${share}`);
  const empty = drawChestOffers({ random: seeded(5), cards, shop: { ...shop, excludeItemIds: ids(shopCatalog) } });
  assert.equal(new Set(ids(empty)).size, 3);
});

test("çekiliş: dışlanan kartlar yalnızca havuz eli dolduramazsa geri geliyor", () => {
  const options = { preferredAxes: ["dps"], towers: [], ownedCardIds: [], random: seeded(1) };
  const hand = drawCards({ ...options, excludeCardIds: cardCatalog.slice(1).map((card) => card.id) });
  assert.equal(hand.length, 3);
  assert.equal(hand[0].id, cardCatalog[0].id);
  assert.deepEqual(ids(drawCards({ ...options, random: seeded(4) })), ids(drawCards({ ...options, random: seeded(4), excludeCardIds: [] })));
});

test("yeniden bağlanan oyuncunun açık sandığı yerinde", () => {
  const { room, client, player } = setup();
  room.openChest(client);
  const offers = ids(player.shopOffers);
  room.transferPlayerSession("p1", "yeni", player, "Test");
  assert.deepEqual(ids(room.state.players.get("yeni").shopOffers), offers);
});

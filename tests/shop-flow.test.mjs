/**
 * Eşya mağazası (sahibin isteği, 2026-12-30: "eskisi gibi"): yalnızca kurulum
 * molasında, bedava kartlar bitince kendiliğinden 3 kule eşyası. Her eşyanın
 * kendi fiyatı var, satılmayanlar parayla değişiyor. Kartlar mağazada değil.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { MESSAGE_RULES } from "../apps/server/dist/rooms/MatchRoom.js";
import * as shared from "../packages/shared/dist/index.js";
import { clearWave, skipSetup, startWave } from "./helpers/flow.mjs";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const { cardCatalog, drawCards, drawShopOffers, getShopItem, getShopItemPrice, getShopRerollPrice, getWaveFirstStep, shopCatalog } = shared;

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

/** 3. dalganın molası; kartlar seçilmiş sayılıyor. */
function setup(seed = 7) {
  const room = createRoom("warrior");
  const sent = [];
  const client = { sessionId: "p1", send: (type, payload) => sent.push({ type, payload }) };
  room.broadcast = () => {};
  room.cardRandom = seeded(seed);
  const player = room.state.players.get("p1");
  Object.assign(player, { gold: 10_000, goldSpent: 0, shopOffers: [], shopRerolls: 0 });
  startWave(room, 2);
  clearWave(room);
  Object.assign(player, { gold: 10_000, goldSpent: 0, cardPicksLeft: 1 });
  room.dealFreeCards("p1", player);
  return { room, client, player, sent, step: getWaveFirstStep(3) };
}

/** Son kartı seçer: mağaza bununla açılıyor. */
function openShop(seed) {
  const env = setup(seed);
  env.room.pickFreeCard(env.client, { cardId: env.player.cardOffers.find((id) => !shared.getCardDefinition(id).onPick) ?? env.player.cardOffers[0] });
  Object.assign(env.player, { gold: 10_000, goldSpent: 0 });
  return env;
}

const ids = (items) => items.map(({ id }) => id);

test("sandık kalktı: mesajı, fiyatı ve genel eşyası yok", () => {
  for (const type of ["chest:open", "chest:close"]) assert.equal(MESSAGE_RULES[type], undefined, type);
  assert.ok(MESSAGE_RULES["card:reroll"]);
  for (const name of ["CHEST_PRICE", "getChestPrice", "getChestItem", "drawChestOffers", "globalItemCatalog"]) assert.equal(name in shared, false, name);
  const cards = new Set(ids(cardCatalog));
  assert.ok(shopCatalog.every((item) => item.category !== "global" && !cards.has(item.id)));
});

test("mağaza kartlardan sonra bedava açılıyor, dalga başlayınca boşalıyor, savaşta açılmıyor", () => {
  const { room, player, client } = setup();
  assert.deepEqual(player.shopOffers, []);
  const { gold } = player;
  room.pickFreeCard(client, { cardId: player.cardOffers.find((id) => !shared.getCardDefinition(id).onPick) ?? player.cardOffers[0] });
  assert.equal(new Set(ids(player.shopOffers)).size, 3);
  assert.ok(player.gold >= gold, "açılış para istedi");
  const [offer] = player.shopOffers;
  skipSetup(room);
  assert.deepEqual(player.shopOffers, []);
  const before = player.gold;
  room.rerollShop(client);
  room.buyShopItem(client, { itemId: offer.id });
  assert.equal(player.gold, before);
  assert.deepEqual(player.shopOffers, []);
});

test("kule eşyası tek kuleye takılıyor; kule ya da para yoksa altın kesilmiyor, vitrinde olmayan alınmıyor", () => {
  const { room, client, player, sent, step } = openShop();
  const item = getShopItem("hassas-tetik");
  player.shopOffers = [item, getShopItem("peltier-plakasi")];
  room.buyShopItem(client, { itemId: item.id });
  assert.equal(player.gold, 10_000);
  room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const tower = [...room.towers.values()].at(-1);
  const price = getShopItemPrice(item, [], room.getPlayerShopLoadout("p1"), step);
  player.gold = price - 1;
  room.buyShopItem(client, { itemId: item.id, towerId: tower.id });
  assert.deepEqual(tower.equippedShopItemIds, [], "parasız alındı");
  player.gold = price;
  room.buyShopItem(client, { itemId: item.id, towerId: tower.id });
  assert.equal(player.gold, 0);
  assert.deepEqual(tower.equippedShopItemIds, [item.id]);
  assert.deepEqual(ids(player.shopOffers), ["peltier-plakasi"], "alınan eşya vitrinde kaldı");
  assert.equal(sent.at(-1).type, "shop:purchased");
  player.gold = 1e6;
  room.buyShopItem(client, { itemId: item.id, towerId: tower.id });
  room.buyShopItem(client, { itemId: "olmayan", towerId: tower.id });
  assert.equal(player.gold, 1e6);
});

test("değiştirme: satılmayanlar parayla başka eşyalara dönüyor, her seferinde pahalanıyor; sonraki molada başa dönüyor", () => {
  const { room, client, player, step } = openShop();
  player.shopOffers = player.shopOffers.slice(0, 2); // biri alınmış
  const before = ids(player.shopOffers);
  const first = getShopRerollPrice(0, step);
  assert.equal(room.getSnapshot().players[0].shopRerollPrice, first);
  room.rerollShop(client);
  assert.equal(player.gold, 10_000 - first);
  assert.equal(player.shopOffers.length, 2, "alınan eşyanın yeri geri doldu");
  assert.ok(ids(player.shopOffers).every((id) => !before.includes(id)), "az önce gösterilen eşya yine çıktı");
  assert.ok(getShopRerollPrice(1, step) > first);
  player.gold = 1;
  room.rerollShop(client);
  assert.equal(player.gold, 1, "parasız değişti");
  skipSetup(room);
  clearWave(room);
  assert.equal(player.shopRerolls, 0);
});

test("mağaza çekilişi: üç farklı kule eşyası", () => {
  const random = seeded(3);
  for (let draw = 0; draw < 100; draw += 1) {
    const offers = drawShopOffers({ random, wave: 3, preferredAxes: [], towers: [], ownedItemIds: [], loadout: undefined });
    assert.equal(new Set(ids(offers)).size, 3);
    assert.ok(offers.every((item) => getShopItem(item.id)));
  }
});

test("çekiliş: dışlanan kartlar yalnızca havuz eli dolduramazsa geri geliyor", () => {
  const options = { preferredAxes: ["dps"], towers: [], ownedCardIds: [], random: seeded(1) };
  const hand = drawCards({ ...options, excludeCardIds: cardCatalog.slice(1).map((card) => card.id) });
  assert.equal(hand.length, 3);
  assert.equal(hand[0].id, cardCatalog[0].id);
  assert.deepEqual(ids(drawCards({ ...options, random: seeded(4) })), ids(drawCards({ ...options, random: seeded(4), excludeCardIds: [] })));
});

test("yeniden bağlanan oyuncunun açık mağazası ve kart eli yerinde", () => {
  const shop = openShop();
  const offers = ids(shop.player.shopOffers);
  shop.room.transferPlayerSession("p1", "yeni", shop.player, "Test");
  assert.deepEqual(ids(shop.room.state.players.get("yeni").shopOffers), offers);

  const draft = setup();
  const hand = [...draft.player.cardOffers];
  draft.room.transferPlayerSession("p1", "yeni", draft.player, "Test");
  assert.deepEqual(draft.room.state.players.get("yeni").cardOffers, hand);
});

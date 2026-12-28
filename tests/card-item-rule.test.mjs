/**
 * Sahibin kalici kurali (2026-12-25): herkese etki eden sey yalnizca kart,
 * tek kuleye etki eden sey yalnizca esya. Katalogun tamami uzerinde kilit;
 * yeni icerik eklenirken bu test dusuyorsa icerik yanlis katalogda.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { canEquipShopItem, cardCatalog, getMapGridSize, getShopItem, shopCatalog, towerCatalog } from "../packages/shared/dist/index.js";
import { importWebModule } from "./helpers/web-module.mjs";
import { clearBuildZones, createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { buyGlobal } from "./helpers/chest.mjs";

const { enCards } = await importWebModule("apps/web/src/locales/catalog/en-cards.ts");
const { enShopItems } = await importWebModule("apps/web/src/locales/catalog/en-shop.ts");
const kuleler = Object.values(towerCatalog).flat();

test("kart: kapsam herkes ya da bir turun butun kuleleri; metin tek kule demiyor", () => {
  for (const card of cardCatalog) {
    assert.ok(["global", "tagged"].includes(card.scope.kind), `${card.id}: ${card.scope.kind}`);
    assert.doesNotMatch(card.description, /takıldığı|seçtiğin kule|bir kuleye|seçilen kule/i, card.id);
    assert.doesNotMatch(enCards[card.id].description, /equipped tower|chosen tower|selected tower/i, card.id);
  }
});

test("esya: her biri bir kuleye takiliyor, etkisi kuleye yaziliyor, metin 'takildigi' ile basliyor", () => {
  for (const item of shopCatalog) {
    assert.equal("target" in item, false, `${item.id}: kuresel/kule ayrimi geri gelmis`);
    assert.ok(kuleler.some((tower) => canEquipShopItem(item, tower, []).ok), `${item.id} hicbir kuleye takilamiyor`);
    for (const modifier of item.effects) assert.equal(modifier.scope, "tower", `${item.id}: ${modifier.stat}`);
    assert.match(item.description, /takıl/i, item.id);
    assert.ok(enShopItems[item.id].description, item.id);
  }
});

test("kart ve esya kimlikleri cakismiyor", () => {
  const cards = new Set(cardCatalog.map(({ id }) => id));
  for (const { id } of shopCatalog) assert.equal(cards.has(id), false, id);
});

function oda() {
  const room = clearBuildZones(createRoom("warrior"));
  room.broadcast = () => {};
  room.setupPhase = true;
  const sent = [];
  const client = { sessionId: "p1", send: (type, payload) => sent.push([type, payload]) };
  return { room, client, sent, player: room.state.players.get("p1") };
}
const sec = (room, client, cardId) => {
  buyGlobal(room, client, cardId);
};

test("kulesiz alim reddediliyor: altin gitmiyor, esya sahiplenilmiyor", () => {
  const { room, client, sent, player } = oda();
  player.gold = 5000;
  player.shopOffers = [getShopItem("peltier-plakasi")];
  room.buyShopItem(client, { itemId: "peltier-plakasi" });
  assert.equal(player.gold, 5000);
  assert.deepEqual(player.ownedShopItemIds, []);
  assert.equal(sent.some(([type]) => type === "shop:purchased"), false);
});

test("bir kuleye takilan esya otekine islemiyor", () => {
  const { room, client, player } = oda();
  player.gold = 5000;
  const kur = () => {
    room.placeTower(client, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" }, { free: true, ignoreLimit: true });
    return [...room.towers.values()].at(-1);
  };
  const [takili, bos] = [kur(), kur()];
  const once = room.getTowerCritChance(bos);
  player.shopOffers = [getShopItem("sans-mercegi")];
  room.buyShopItem(client, { itemId: "sans-mercegi", towerId: takili.id });
  assert.deepEqual(takili.equippedShopItemIds, ["sans-mercegi"]);
  assert.equal(room.getTowerCritChance(bos), once);
  assert.ok(Math.abs(room.getTowerCritChance(takili) - once - 0.25) < 1e-9);
});

test("Bariyer: iki kare hakki tek tek isteniyor, bitince istek kesiliyor", () => {
  const { room, client, sent } = oda();
  room.resourceNodesSolid = false;
  sec(room, client, "bariyer");
  const istekler = () => sent.filter(([type]) => type === "card:tile-required").map(([, { kind, left }]) => `${kind}:${left}`);
  assert.deepEqual(istekler(), ["bariyer:2"]);
  const kare = findBuildableSpot(room, "warrior-1");
  room.placeCardTile(client, { kind: "bariyer", ...kare });
  assert.deepEqual(istekler(), ["bariyer:2", "bariyer:1"]);
  // Dolu kare: hak dusmuyor, yer yeniden isteniyor.
  room.placeCardTile(client, { kind: "bariyer", ...kare });
  assert.equal(room.cardTileCharges.get("p1").bariyer, 1);
  assert.deepEqual(istekler(), ["bariyer:2", "bariyer:1", "bariyer:1"]);
  room.placeCardTile(client, { kind: "bariyer", x: kare.x + getMapGridSize(room.activeMap), y: kare.y });
  assert.equal(istekler().length, 3, "hak bitti ama istek surdu");
  assert.equal(room.cardTileCharges.get("p1").bariyer, 0);
});

test("Nexus Kalkani: her dalganin basinda bir hak; secim aninda yok, ust uste birikmiyor", () => {
  const { room, client, player } = oda();
  sec(room, client, "nexus-kalkani");
  assert.ok(player.ownedCardIds.includes("nexus-kalkani"));
  assert.equal(player.nexusShieldCharges ?? 0, 0, "secim aninda degil, dalga basinda");
  player.nexusShieldCharges = 0;
  player.connected = true;
  room.saveCheckpoint = () => {};
  for (let dalga = 0; dalga < 2; dalga += 1) {
    room.setupPhase = true;
    room.setupReadyPlayerIds.add("p1");
    room.tryFinishSetupPhase();
    assert.equal(room.setupPhase, false, "dalga baslamadi");
    assert.equal(player.nexusShieldCharges, 1);
    player.nexusShieldCharges = 0;
  }
});

test("yaratici mod: cikarilan kart secildigi an yaptigini geri aliyor", () => {
  const { room, client, sent, player } = oda();
  room.creativeMode = true;
  room.teamHealth = 90;
  const altin = player.gold;
  const cevir = (cardId, on) => room.creativeToggleCard(client, { cardId, on });
  cevir("riskli-yatirim", true);
  assert.equal(room.teamHealth, 80);
  cevir("riskli-yatirim", false);
  assert.equal(player.gold, altin);
  assert.equal(room.teamHealth, 90);
  cevir("bariyer", true);
  const istek = () => sent.filter(([type]) => type === "card:tile-required").length;
  assert.equal(istek(), 1);
  cevir("bariyer", false);
  assert.equal(room.cardTileCharges.get("p1").bariyer, 0);
  assert.equal(istek(), 1, "cikarma yer istedi");
});

test("atis hizi ve ikinci namlu, islemedigi kuleye takilmiyor", () => {
  const kule = (id) => kuleler.find((tower) => tower.id === id);
  // Katalogda yalnizca hiz veren esya kalmadi (2026-12-28); kural yine de duruyor.
  const hiz = { ...getShopItem("hassas-tetik"), id: "test-hiz", scope: { kind: "global" }, effects: [{ source: "test-hiz", scope: "tower", stat: "fireRate", add: 0.25 }] };
  for (const tower of ["warrior-3", "warrior-5"]) assert.equal(canEquipShopItem(hiz, kule(tower), []).ok, false, tower);
  assert.equal(canEquipShopItem(hiz, kule("warrior-1"), []).ok, true);
  for (const tower of ["warrior-3", "archer-4", "onur-1"]) assert.equal(canEquipShopItem(getShopItem("cifte-namlu"), kule(tower), []).ok, false, tower);
  assert.equal(canEquipShopItem(getShopItem("cifte-namlu"), kule("warrior-5"), []).ok, true, "lazer iki isin cikariyor");
});

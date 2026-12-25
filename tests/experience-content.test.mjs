/**
 * Tecrube kartlari ve esyalari (2026-10).
 *
 * Sahibin istegi: "Tecrube de yetmiyor. Tecrube kazanimini artiran kart ve
 * esyalar olustur. Bazilari yuzeysel olsun bazilari derin olsun."
 * Yuzeysel: Hizli Ogrenme, Ogrenci Bursu (altindan takas), Egitim Kilavuzu
 * (`experienceGain`). Derin: Harp Akademisi (dalga sonu ayakta kule), Temiz
 * Ders (sizintisiz dalga), Tecrube Aktarimi (gelistirme bedelinden geri
 * donen pay), Ders Defteri (kulenin dalga hasari), Zor Ders (agir hedefin
 * tecrubesi). Hepsi gercek oda yoluyla (kart secimi, magaza, takma).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { cardCatalog, getTowerLevelExpCost, shopCatalog } from "../packages/shared/dist/index.js";
import { importWebModule } from "./helpers/web-module.mjs";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const { enCards } = await importWebModule("apps/web/src/locales/catalog/en-cards.ts");
const { enShopItems } = await importWebModule("apps/web/src/locales/catalog/en-shop.ts");
const client = { sessionId: "p1", send() {} };
const card = (id) => cardCatalog.find((entry) => entry.id === id);
const item = (id) => shopCatalog.find((entry) => entry.id === id);

function oda() {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  room.clients = [client];
  return room;
}

function kur(room, definitionId = "warrior-1") {
  const spot = findBuildableSpot(room, definitionId);
  room.placeTower(client, { ...spot, definitionId });
  return [...room.towers.values()].at(-1);
}

function kartAl(room, cardId) {
  room.pendingCardChoices = new Map([[client.sessionId, [card(cardId)]]]);
  room.chooseCard(client, { cardId });
}

function satinAl(room, itemId) {
  const player = room.state.players.get("p1");
  room.setupPhase = true;
  player.gold = 1e6;
  player.shopOffers = [item(itemId)];
  const before = player.ownedShopItemIds.length;
  room.buyShopItem(client, { itemId });
  room.setupPhase = false;
  return player.ownedShopItemIds.length === before + 1;
}

function esyaTak(room, tower, itemId) {
  const player = room.state.players.get("p1");
  player.ownedShopItemIds.push(itemId);
  const before = tower.equippedShopItemIds.length;
  room.equipShopItem(client, { itemId, towerId: tower.id });
  return tower.equippedShopItemIds.length === before + 1;
}

/** Olduren kuleyle bir dusmanin tecrubesi (verilen tur). */
function oldurTecrube(room, tower, type = "grunt", extra = {}) {
  const player = room.state.players.get("p1");
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { type, champion: undefined, special: undefined, ...extra });
  player.experience = 0;
  room.awardEnemyExperience(enemy, tower);
  return player.experience;
}

test("katalog: 2 kart ve 1 esya, Turkce ve Ingilizce metinli, kart ve esya kurallarina uygun", () => {
  for (const id of ["harp-akademisi", "temiz-ders"]) {
    assert.ok(card(id), id);
    assert.ok(enCards[id]?.name && enCards[id]?.description, `${id}: Ingilizce metin`);
  }
  for (const id of ["ders-defteri"]) {
    assert.ok(item(id), id);
    assert.ok(enShopItems[id]?.name && enShopItems[id]?.description, `${id}: Ingilizce metin`);
  }
  assert.equal(item("ders-defteri").target, "tower");
});

test("tecrube yuzdesi: kart kalmadi ama eski kayittaki bonus islemeye devam ediyor", () => {
  const room = oda();
  const tower = kur(room);
  const base = oldurTecrube(room, tower);
  assert.ok(base > 0);
  room.state.players.get("p1").runModifiers.push({ source: "card:hizli-ogrenme", stat: "experienceGain", add: 0.2, scope: "player" });
  assert.ok(Math.abs(oldurTecrube(room, tower) - base * 1.2) < 1e-9);
});

test("Harp Akademisi: dalga sonunda ayakta olan her hasar veren kule icin +10 tecrube", () => {
  const room = oda();
  kur(room); kur(room); kur(room);
  const duvar = kur(room, "wall-1");
  const player = room.state.players.get("p1");
  kartAl(room, "harp-akademisi");
  player.experience = 0;
  room.awardWaveEndBonusExperience(false);
  assert.equal(player.experience, 30, "uc hasar kulesi (duvar sayilmaz)");
  [...room.towers.values()][0].hp = 0;
  player.experience = 0;
  room.awardWaveEndBonusExperience(false);
  assert.equal(player.experience, 20, "yikilan kule sayilmaz");
  assert.ok(duvar);
});

test("Temiz Ders: yalnizca sizintisiz dalgada +80 tecrube", () => {
  const room = oda();
  const player = room.state.players.get("p1");
  kartAl(room, "temiz-ders");
  player.experience = 0;
  room.awardWaveEndBonusExperience(false);
  assert.equal(player.experience, 0);
  room.awardWaveEndBonusExperience(true);
  assert.equal(player.experience, 80);
});

test("gelistirme iadesi (katalogda veren kart yok): tecrube bedelinin %20'si geri donuyor, altin bedeli ayni", () => {
  const room = oda();
  const tower = kur(room);
  const player = room.state.players.get("p1");
  player.runModifiers.push({ source: "card:test", scope: "player", stat: "upgradeExperienceRefund", add: 0.2 });
  const cost = getTowerLevelExpCost(tower.definition.cost, tower.level);
  player.experience = cost;
  player.gold = 1e6;
  room.upgradeTower(client, { towerId: tower.id });
  assert.equal(tower.level, 2);
  assert.ok(Math.abs(player.experience - cost * 0.2) < 1e-9, `kalan ${player.experience}`);
  // Bedelin tamami yine gerekiyor: eksik tecrubeyle gelistirilmiyor.
  player.experience = getTowerLevelExpCost(tower.definition.cost, tower.level) - 1;
  room.upgradeTower(client, { towerId: tower.id });
  assert.equal(tower.level, 2);
});

test("Ders Defteri: takildigi kule dalga sonunda o dalga verdigi her 40 hasar icin +10 tecrube", () => {
  const room = oda();
  const tower = kur(room);
  const other = kur(room);
  const player = room.state.players.get("p1");
  assert.ok(esyaTak(room, tower, "ders-defteri"));
  tower.waveDamageDealt = 140;
  other.waveDamageDealt = 360;
  player.experience = 0;
  room.awardWaveEndBonusExperience(false);
  assert.equal(player.experience, 30, "yalnizca takildigi kule, tam kirklar");
  // Altin primi ayni dalgada sayaci sifirliyor; tecrube ondan once okunuyor.
  room.awardWaveEndBonusGold(room.wave, false);
  assert.equal(tower.waveDamageDealt, 0);
});

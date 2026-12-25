/**
 * Davranis kilitleri.
 *
 * `unlocks` alani uzun sure yalnizca dokumantasyondu: sunucu her davranisi
 * `equippedShopItemIds.includes("bir-esya-kimligi")` seklinde elle kontrol
 * ediyordu, dolayisiyla ayni davranisi veren bir kart eklemek imkansizdi.
 * Artik kart ve esya ayni veriyi bildiriyor ve tek bir cozumleyici okuyor.
 *
 * Buradaki testler o cozumlemenin kaynagi ayirt etmedigini, kapsami dogru
 * uyguladigini ve kilidin yanlis kuleye sizmadigini dogrular.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_UNLOCKS,
  MAX_ENCODABLE_UNLOCKS,
  cardCatalog,
  decodeUnlocks,
  encodeUnlocks,
  getShopItem,
  hasUnlockBit,
  shopCatalog
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };

function setup(definitionId = "onur-3", characterId = "onur") {
  const room = createRoom(characterId);
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot, `${definitionId} icin kare bulunamadi`);
  room.placeTower({ sessionId: "p1" }, { x: spot.x, y: spot.y, definitionId });
  const tower = [...room.towers.values()][0];
  return { room, tower, player: room.state.players.get("p1") };
}

function buy(room, player, itemId) {
  player.shopOffers = [getShopItem(itemId)];
  const previous = room.setupPhase;
  room.setupPhase = true;
  room.buyShopItem(client, { itemId });
  room.setupPhase = previous;
}

test("kilitler bit maskesine sigar ve maske tur kaybetmeden gidip gelir", () => {
  // Maske 32 bitlik bir sayi; liste tasarsa sondaki kilitler sessizce kaybolur.
  assert.ok(ALL_UNLOCKS.length <= MAX_ENCODABLE_UNLOCKS, `kilit sayisi maskeye sigmiyor: ${ALL_UNLOCKS.length}`);
  assert.deepEqual(decodeUnlocks(encodeUnlocks(ALL_UNLOCKS)), ALL_UNLOCKS);
  assert.equal(encodeUnlocks([]), 0);
  assert.deepEqual(decodeUnlocks(0), []);

  const sample = ["canHitAir", "stack:kill", "heat:runHot"];
  const bits = encodeUnlocks(sample);
  for (const unlock of ALL_UNLOCKS) {
    assert.equal(hasUnlockBit(bits, unlock), sample.includes(unlock), `${unlock} maskede yanlis`);
  }
});

/**
 * Maske 32. bitin otesinde de calisiyor.
 *
 * Kodlama bir donem `1 << index` kullaniyordu ve JavaScript bit islemlerini 32
 * bitlik isaretli tam sayiya kirpiyor: 31. sirada duran kilit isaret bitine
 * dusuyor, sonrakiler tumden kayboluyordu. Sessiz bir kayipti -- hicbir yerde
 * hata vermeden kule kilitleri eksik gorunurdu.
 *
 * Bu test listenin **sonundaki** kilitleri ayrica sinamak icin var: liste
 * kisayken uctaki bitler hic denenmiyordu.
 */
test("maske otuz ikinci bitin otesinde de kilit tasir", () => {
  const sondakiler = ALL_UNLOCKS.slice(-4);
  assert.ok(ALL_UNLOCKS.length > 31, `liste henuz eski tavanin altinda: ${ALL_UNLOCKS.length}`);

  const bits = encodeUnlocks(sondakiler);
  assert.ok(Number.isSafeInteger(bits), `maske guvenli tam sayi araligini asti: ${bits}`);
  assert.deepEqual(decodeUnlocks(bits), sondakiler);
  for (const unlock of ALL_UNLOCKS) {
    assert.equal(hasUnlockBit(bits, unlock), sondakiler.includes(unlock), `${unlock} maskede yanlis`);
  }

  // Tam liste de bozulmadan gidip gelmeli: en pahali durum bu.
  assert.ok(Number.isSafeInteger(encodeUnlocks(ALL_UNLOCKS)));
});

test("kilit listesi tip birlesimiyle ayni", () => {
  assert.equal(new Set(ALL_UNLOCKS).size, ALL_UNLOCKS.length, "yinelenen kilit var");
  const declared = new Set();
  for (const entry of [...cardCatalog, ...shopCatalog]) {
    for (const unlock of entry.unlocks ?? []) declared.add(unlock);
  }
  for (const unlock of declared) {
    assert.ok(ALL_UNLOCKS.includes(unlock), `${unlock} ALL_UNLOCKS listesinde yok`);
  }
});

/**
 * Hasar ve kritik yuzdesi veren icerik sahibin istegiyle kalkti (2026-12-24);
 * bu kilitleri artik hicbir kart ya da esya vermiyor. Kurallar sunucuda duruyor.
 */
const VERENI_KALKAN_KILITLER = new Set([
  "status:burn", "status:chill", "canHitAir", "stack:kill", "stack:wave", "adjacencyBonus", "isolationBonus", "bloodBank",
  "heat:runHot", "heat:coldCrit", "performance:idleEdge", "repair:damageBoost", "tower:coldStart", "logistics:selfSufficient",
  "status:slowCrit", "crit:vsFrozen", "crit:vsMarked", "crit:fromAccuracy", "crit:isolated", "gold:critKill"
]);

test("her kilit en az bir kart veya esya tarafindan veriliyor", () => {
  const declared = new Set();
  for (const entry of [...cardCatalog, ...shopCatalog]) {
    for (const unlock of entry.unlocks ?? []) declared.add(unlock);
  }
  const missing = ALL_UNLOCKS.filter((unlock) => !declared.has(unlock) && !VERENI_KALKAN_KILITLER.has(unlock));
  assert.deepEqual(missing, [], `hicbir icerigin vermedigi kilit: ${missing.join(", ")}`);
});

test("kartlar da esyalar da davranis kilidi verebiliyor", () => {
  const cardUnlocks = cardCatalog.filter((card) => (card.unlocks?.length ?? 0) > 0);
  const itemUnlocks = shopCatalog.filter((item) => (item.unlocks?.length ?? 0) > 0);
  assert.ok(cardUnlocks.length >= 8, `kilit veren kart sayisi az: ${cardUnlocks.length}`);
  assert.ok(itemUnlocks.length > 0);
});

test("takili esyanin kilidi yalnizca o kulede acilir", () => {
  const { room, tower, player } = setup();
  player.gold = 100000;
  const second = findBuildableSpot(room, "onur-3");
  room.placeTower({ sessionId: "p1" }, { x: second.x, y: second.y, definitionId: "onur-3" });
  const other = [...room.towers.values()].find((candidate) => candidate.id !== tower.id);

  assert.equal(room.towerHasUnlock(tower, "heat:radiator"), false);
  buy(room, player, "dokme-radyator");
  room.equipShopItem(client, { itemId: "dokme-radyator", towerId: tower.id });

  assert.equal(room.towerHasUnlock(tower, "heat:radiator"), true);
  assert.equal(room.towerHasUnlock(other, "heat:radiator"), false);
});

test("hedefli kart kilidi yalnizca takildigi kuleye verir", () => {
  const { room, tower, player } = setup();
  const second = findBuildableSpot(room, "onur-3");
  room.placeTower({ sessionId: "p1" }, { x: second.x, y: second.y, definitionId: "onur-3" });
  const other = [...room.towers.values()].find((candidate) => candidate.id !== tower.id);

  const card = cardCatalog.find((candidate) => candidate.id === "cifte-namlu");
  room.pendingCardChoices.set("p1", [card]);
  room.chooseCard(client, { cardId: card.id, towerId: tower.id });

  assert.deepEqual(tower.targetedCardIds, [card.id]);
  assert.equal(room.towerHasUnlock(tower, "attack:doubleShot"), true, "kart takildigi kulede acmadi");
  assert.equal(room.towerHasUnlock(other, "attack:doubleShot"), false, "kilit baska kuleye sizdi");
  assert.equal(player.ownedCardIds.includes(card.id), true);
});

test("genel kart kilidi oyuncunun tum kulelerinde acilir", () => {
  const { room, tower, player } = setup();
  const second = findBuildableSpot(room, "onur-3");
  room.placeTower({ sessionId: "p1" }, { x: second.x, y: second.y, definitionId: "onur-3" });
  const other = [...room.towers.values()].find((candidate) => candidate.id !== tower.id);

  const card = cardCatalog.find((candidate) => candidate.id === "soguk-dus");
  room.pendingCardChoices.set("p1", [card]);
  room.chooseCard(client, { cardId: card.id });

  assert.equal(room.towerHasUnlock(tower, "heat:quickRelease"), true);
  assert.equal(room.towerHasUnlock(other, "heat:quickRelease"), true);
  assert.ok(player.ownedCardIds.includes(card.id));
});

test("etiketli kart kilidi yalnizca kapsamina uyan kulede acilir", () => {
  // Av Refleksi yalnizca nisan alan kulelere kilit verir; Izolasyon nisan almiyor.
  const { room, tower, player } = setup("warrior-3", "warrior");
  const card = cardCatalog.find((candidate) => candidate.id === "av-refleksi");
  room.pendingCardChoices.set("p1", [card]);
  room.chooseCard(client, { cardId: card.id });

  assert.ok(player.ownedCardIds.includes(card.id));
  assert.equal(room.towerHasUnlock(tower, "aim:killSnap"), false, "kapsam disi kuleye kilit sizdi");
});

test("kilit kaynagi ayirt edilmez: kart da esya da ayni davranisi acar", () => {
  const viaItem = setup();
  viaItem.player.gold = 100000;
  buy(viaItem.room, viaItem.player, "dokme-radyator");
  viaItem.room.equipShopItem(client, { itemId: "dokme-radyator", towerId: viaItem.tower.id });

  const viaCard = setup();
  const card = cardCatalog.find((candidate) => candidate.id === "radyator");
  viaCard.room.pendingCardChoices.set("p1", [card]);
  viaCard.room.chooseCard(client, { cardId: card.id });

  assert.equal(viaItem.room.towerHasUnlock(viaItem.tower, "heat:radiator"), true);
  assert.equal(viaCard.room.towerHasUnlock(viaCard.tower, "heat:radiator"), true);
});

test("kilitsiz kule sinirli hedefleme moduna sahiptir", () => {
  const { room, tower, player } = setup();
  room.setTowerTargeting(client, { towerId: tower.id, mode: "weakest" });
  assert.notEqual(tower.targetingMode, "weakest", "kilitsiz mod uygulandi");

  const card = cardCatalog.find((candidate) => candidate.id === "avci-egitimi");
  room.pendingCardChoices.set("p1", [card]);
  room.chooseCard(client, { cardId: card.id });
  assert.ok(player.ownedCardIds.includes(card.id));

  room.setTowerTargeting(client, { towerId: tower.id, mode: "weakest" });
  assert.equal(tower.targetingMode, "weakest", "kart acmasina ragmen mod uygulanmadi");
});

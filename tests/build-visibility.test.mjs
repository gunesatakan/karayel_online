/**
 * Kurulus gorunur olmali: secilen kartlar tele cikiyor.
 *
 * Kartlar bir donem yalnizca sunucuda duruyordu. Oyuncu secim ekranindan
 * sonra ne sectigini, hangi kartin hangi kuleye bagli oldugunu ve bir kuleye
 * gercekte neyin isledigini hicbir yerde goremiyordu; yaratici mod disinda
 * kart kimligi tasiyan tek bir mesaj yoktu.
 *
 * Testlerin tuttugu sozler:
 *   1. Secilen kart oyuncu kaydinda gorunuyor; kartsiz kayit alani hic
 *      tasimiyor. Kartlar herkese etki ediyor: kule kaydinda kart yok.
 *   2. Kule kayitlari delta ile gidiyor; takilan esya deltada bir kez gidiyor
 *      ve tam yeniden gonderim onu tasiyor.
 *   3. Sunucunun motor cozumlemesi deste kuralini (`ownedCardAppliesToTower`)
 *      kullaniyor. "Bu kuleye etki edenler" listesi bunun alt kumesi olan
 *      `cardReachesTower`'i okuyor (card-reach testi); liste kuralin
 *      isletmedigi bir karti hicbir zaman gostermiyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  cardAppliesToTower,
  cardCatalog,
  mergeDynamicTowerSnapshots,
  ownedCardAppliesToTower,
  towerCatalog
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot, takeTowerItem } from "./helpers/match-room-harness.mjs";
import { buyGlobal } from "./helpers/chest.mjs";

const client = { sessionId: "p1", send() {} };
const GENEL = "genis-ufuk";
const ESYA = "hassas-tetik";

function kart(id) {
  const card = cardCatalog.find((entry) => entry.id === id);
  assert.ok(card, `${id} katalogda yok`);
  return card;
}

function kuleliOda() {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  const spot = findBuildableSpot(room, "warrior-1");
  assert.ok(spot, "kule icin kare bulunamadi");
  room.placeTower(client, { ...spot, definitionId: "warrior-1" }, { free: true, ignoreLimit: true });
  const tower = [...room.towers.values()].at(-1);
  return { room, tower };
}

function sec(room, cardId) {
  buyGlobal(room, client, cardId);
  assert.ok(room.state.players.get("p1").ownedCardIds.includes(cardId), `${cardId} alinamadi`);
}

const oyuncuKaydi = (room) => JSON.parse(JSON.stringify(room.getSnapshot())).players.find((player) => player.id === "p1");
const kuleKaydi = (room, towerId) => JSON.parse(JSON.stringify(room.getSnapshot())).towers.find((tower) => tower.id === towerId);

test("kart secilmeden oyuncu ve kule kaydi kart alani tasimiyor", () => {
  // Oyuncu kaydi her karede tam gidiyor; kartsiz oyuncuya bos dizi yazmak
  // her karede bosuna bayt demek.
  const { room, tower } = kuleliOda();
  assert.equal("ownedCardIds" in oyuncuKaydi(room), false);
  assert.deepEqual(kuleKaydi(room, tower.id).equippedShopItemIds ?? [], []);
});

test("secilen kart oyuncu kaydinda gorunuyor; yigilan kart her alimda bir kez yaziliyor", () => {
  const { room, tower } = kuleliOda();
  sec(room, GENEL);
  assert.deepEqual(oyuncuKaydi(room).ownedCardIds, [GENEL]);
  takeTowerItem(room, ESYA, tower.id);
  assert.deepEqual(oyuncuKaydi(room).ownedCardIds, [GENEL], "esya kart destesine yazildi");
  // Arayuz sayiyi buradan cikariyor.
  sec(room, GENEL);
  assert.deepEqual(oyuncuKaydi(room).ownedCardIds, [GENEL, GENEL]);
});

test("takilan esya kule deltasinda bir kez gidiyor, tam kayit onu tasiyor", () => {
  const { room, tower } = kuleliOda();
  const onbellek = new Map();
  const gonder = () => {
    const { wire, towerBaseline, enemyBaseline } = room.applyWireDelta(room.getSnapshot());
    room.commitWireBaseline(towerBaseline, enemyBaseline);
    // Tel gibi: JSON'dan gecince `undefined` alanlar dusuyor.
    const kayitlar = JSON.parse(JSON.stringify(wire.towers));
    mergeDynamicTowerSnapshots(onbellek, kayitlar);
    return kayitlar.find((entry) => entry.id === tower.id);
  };

  gonder();
  assert.equal(gonder().equippedShopItemIds, undefined, "degismeyen alan deltada tekrar gitti");
  takeTowerItem(room, ESYA, tower.id);
  assert.deepEqual(gonder().equippedShopItemIds, [ESYA], "takilan esya deltada yok");
  assert.deepEqual(onbellek.get(tower.id).equippedShopItemIds, [ESYA]);
  assert.equal(gonder().equippedShopItemIds, undefined, "degismeyen liste her karede tekrar gitti");
  // Tam yeniden gonderim (yeniden baglanma, `snapshot:requestFull`) listeyi tasiyor.
  room.markTowerWireStale();
  assert.deepEqual(gonder().equippedShopItemIds, [ESYA], "tam kayit esyayi tasimiyor");
});

test("deste kurali: genel kart her yapiya, etiketli uyana isler", () => {
  const kuleler = [...new Map(Object.values(towerCatalog).flat().map((tower) => [tower.id, tower])).values()];
  const kaynakBinasi = kuleler.find((tower) => tower.resourceProvider);
  assert.ok(kaynakBinasi, "katalogda kaynak binasi yok");

  for (const card of cardCatalog) {
    for (const tower of kuleler) {
      const beklenen = card.scope.kind === "global" || cardAppliesToTower(card, tower);
      assert.equal(ownedCardAppliesToTower(card, tower), beklenen, `${card.id} / ${tower.id}`);
    }
  }
  // Genel kart kaynak binasina da isler: sunucu genel kartin modifier ve
  // motor eklerini kapsama bakmadan dagitiyor.
  assert.equal(ownedCardAppliesToTower(kart(GENEL), kaynakBinasi), true);
  const etiketli = cardCatalog.find((card) => card.scope.kind === "tagged" && kuleler.some((tower) => !cardAppliesToTower(card, tower)));
  assert.ok(etiketli, "uymayan kulesi olan etiketli kart yok");
});

test("sunucu motoru ayni kuralla cozuyor: etiketli kart yalnizca uyan kuleye isliyor", () => {
  const card = kart("uzun-namlu");
  const uyan = towerCatalog.warrior.find((tower) => tower.id === "warrior-1");
  const uymayan = towerCatalog.warrior.find((tower) => tower.id === "warrior-5");
  assert.equal(ownedCardAppliesToTower(card, uyan), true);
  assert.equal(ownedCardAppliesToTower(card, uymayan), false);

  const { room, tower: uyanKule } = kuleliOda();
  const spot = findBuildableSpot(room, "warrior-5");
  assert.ok(spot, "warrior-5 icin kare bulunamadi");
  room.placeTower(client, { ...spot, definitionId: "warrior-5" }, { free: true, ignoreLimit: true });
  const uymayanKule = [...room.towers.values()].at(-1);
  assert.equal(uymayanKule.definition.id, "warrior-5");

  const takipci = room.getTowerRange(uyanKule);
  const lazer = room.getTowerRange(uymayanKule);
  sec(room, card.id);
  assert.ok(room.getTowerRange(uyanKule) > takipci);
  assert.equal(room.getTowerRange(uymayanKule), lazer);
});

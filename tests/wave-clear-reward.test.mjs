/**
 * Dalga temizleme damgasi ve dalga sonunun gercek sonuclari:
 *
 *   1. Damga yalnizca gercek bir temizlenmede: ayni dalgada once kalan dusman
 *      gorulmus, sonra kurulum disinda sifira inmis. Molada katilan oyuncu,
 *      ikinci kez sifira inen dalga ve son dalga damga almiyor.
 *   2. Satirlar dogru: dusman sayisi takimin bu dalgadaki gercek oldurmesi,
 *      altin oyuncunun bu dalgada gercekten kazandigi (harcama ve satis
 *      degistirmiyor), bonus sunucunun molanin sonunda yazdigi altinla ayni.
 *      Gercek MatchRoom'un kapanis yolu surulerek olculuyor.
 *   3. Dalga sonunda ayakta kalan yapilar tam cana donuyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  CARD_RARITY_WEIGHT,
  FEEDBACK_KIND_RULES,
  FINAL_WAVE,
  WAVE_CLEAR_STAMP_MS,
  WaveClearWatch,
  cardCatalog,
  getCardRarity,
  getWaveClearStampText,
  getShopRerollPrice,
  getWaveCompletionGold,
  getWaveFirstStep,
  towerCatalog
} from "../packages/shared/dist/index.js";
import { clearWave, passClearPause, reachLastHalf, skipSetup } from "./helpers/flow.mjs";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };

/** Snapshot'tan damga kuralinin okudugu alanlar; istemcideki `watchWaveClear` ile ayni. */
function gozlem(snapshot, playerId = "p1") {
  const player = snapshot.players.find((entry) => entry.id === playerId);
  return {
    wave: snapshot.team.wave,
    enemiesLeft: snapshot.team.enemiesLeft,
    setupPhase: Boolean(snapshot.setupPhase),
    over: Boolean(snapshot.result),
    kills: snapshot.team.kills,
    earned: player ? player.gold + player.goldSpent : undefined
  };
}

/** Tel uzerinden gecmis hali: `undefined` alanlar JSON'da dusuyor. */
const tel = (room) => JSON.parse(JSON.stringify(room.getSnapshot()));

function oda() {
  const room = createRoom("onur");
  room.broadcast = () => {};
  const player = room.state.players.get("p1");
  Object.assign(player, { gold: 400, goldSpent: 0, connected: true, shopOffers: [], shopRerolls: 0, nexusShieldCharges: 0 });
  return room;
}

/** Odanin kendi kapanis yoluyla `wave` icin kurulumu acar. */
function kurulumaGec(room, wave) {
  room.wave = wave - 1;
  room.planWaveSpawns(room.waveStep);
  clearWave(room);
  assert.equal(room.wave, wave);
}

test("Wave end restores surviving structures for free and reports only that wave's tower damage until play resumes", () => {
  const room = oda();
  const player = room.state.players.get("p1");
  player.gold = 10000;
  const build = definitionId => {
    const spot = findBuildableSpot(room, definitionId);
    assert.ok(spot);
    room.placeTower(client, { ...spot, definitionId });
    const tower = [...room.towers.values()].at(-1);
    assert.equal(tower.definition.id, definitionId);
    return tower;
  };
  const tower = build("onur-1");
  const idle = build("onur-2");
  const depot = build("warehouse-1");
  for (const structure of [tower, depot]) {
    structure.hp = 1;
    structure.breachAnnounced = true;
  }
  player.gold = 0;
  const spent = player.goldSpent;
  Object.assign(tower, { temperature: 90, heatLocked: true, overheatMs: 4000 });
  tower.damageDealt = 4000;
  tower.waveDamageDealt = 139.7;
  const reports = () => new Map(tel(room).towers.map(t => [t.id, t.lastWaveDamage]));
  assert.equal(reports().get(tower.id), undefined);
  kurulumaGec(room, 2);
  for (const structure of [tower, depot]) {
    assert.equal(structure.hp, structure.maxHp);
    assert.equal(structure.breachAnnounced, false);
  }
  assert.deepEqual([tower.temperature, tower.heatLocked, tower.overheatMs], [0, false, 0]);
  assert.equal(player.goldSpent, spent);
  assert.equal(player.gold, getWaveCompletionGold(1));
  assert.equal(tower.waveDamageDealt, 0);
  assert.equal(tower.damageDealt, 4000);
  assert.equal(reports().get(tower.id), 140);
  assert.equal(reports().get(idle.id), 0);
  assert.equal(reports().get(depot.id), undefined);
  skipSetup(room);
  assert.equal(reports().get(tower.id), undefined);
  tower.waveDamageDealt = 17;
  kurulumaGec(room, 3);
  assert.equal(reports().get(tower.id), 17);
});

test("Shop reroll preview, affordability and payment use the current wave", () => {
  const room = oda();
  kurulumaGec(room, 3);
  const player = room.state.players.get("p1");
  Object.assign(player, { cardPicksLeft: 0, cardOffers: [] });
  room.fillShop("p1", player);
  const price = getShopRerollPrice(0, getWaveFirstStep(3));
  assert.equal(tel(room).players[0].shopRerollPrice, price);
  player.gold = price - 1;
  room.rerollShop(client);
  assert.equal(player.gold, price - 1);
  player.gold = price;
  room.rerollShop(client);
  assert.equal(player.gold, 0);
  assert.equal(tel(room).players[0].shopRerollPrice, getShopRerollPrice(1, getWaveFirstStep(3)));
});

/** Tek vurusta olen, zirhsiz dusman. */
function kirilganDusman(room) {
  room.spawnEnemy();
  room.waveSpawned += 1;
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { hp: 5, maxHp: 5, shield: 0, maxShield: 0, armor: 0, damageResistances: {}, hitTypeResistances: {}, statusResistances: {} });
  return enemy;
}

test("sunucu: damganin dusman, altin ve bonus satirlari odanin gercekten verdigiyle ayni", () => {
  const room = oda();
  kurulumaGec(room, 3);
  const player = room.state.players.get("p1");
  const watch = new WaveClearWatch();
  watch.observe(gozlem(tel(room)));
  const killsAtStart = room.kills;

  skipSetup(room);
  reachLastHalf(room);
  room.enemies.clear();
  room.facilityRaid = [];
  room.waveTarget = 3;
  room.waveSpawned = 0;
  const enemies = [kirilganDusman(room), kirilganDusman(room), kirilganDusman(room)];
  watch.observe(gozlem(tel(room)));

  let killGold = 0;
  for (const enemy of enemies.slice(0, 2)) {
    const before = player.gold;
    room.damageEnemy(enemy, 50, 0, "skill", "p1", "true");
    killGold += player.gold - before;
  }
  // Dalga ortasinda kule kurup satmak: harcama ve iade "kazanc" degil.
  const definition = towerCatalog.onur[0];
  const spot = findBuildableSpot(room, definition.id);
  assert.ok(spot, "kule icin kare yok");
  const spentBefore = player.goldSpent;
  room.placeTower(client, { ...spot, definitionId: definition.id });
  const tower = [...room.towers.values()].at(-1);
  assert.ok(tower && player.goldSpent > spentBefore, "kule altinla kurulmali");
  const goldBeforeSale = player.gold;
  room.sellTower(client, { towerId: tower.id });
  assert.ok(player.gold > goldBeforeSale, "satis iade vermeli");
  // Ucuncu dusman sizdi: oldurme olayi yok, sayilmiyor.
  room.enemies.delete(enemies[2].id);

  const pauseSnapshot = tel(room);
  assert.equal(pauseSnapshot.team.enemiesLeft, 0);
  assert.equal(pauseSnapshot.setupPhase, false, "mola kurulum degil");
  const summary = watch.observe(gozlem(pauseSnapshot));
  assert.ok(summary, "temizlenmede damga cikmali");
  assert.equal(summary.wave, 3);
  assert.equal(summary.finalWave, FINAL_WAVE);
  assert.equal(summary.kills, 2, "sizan dusman sayilmiyor");
  assert.equal(summary.kills, room.kills - killsAtStart);
  assert.equal(summary.gold, Math.floor(killGold), "yalnizca oldurme altini; kurup satmak degistirmiyor");
  assert.equal(summary.bonus, getWaveCompletionGold(3));

  // Molanin sonunda sunucunun yazdigi bonus damgadaki sayiyla ayni.
  const goldBefore = player.gold;
  passClearPause(room);
  assert.equal(room.setupPhase, true);
  assert.equal(player.gold - goldBefore, summary.bonus, "damgadaki bonus = sunucunun verdigi");
  assert.equal(player.cardPicksLeft, 2, "kartlar ayni adimda");
  const setupSnapshot = tel(room);
  assert.equal(watch.observe(gozlem(setupSnapshot)), undefined, "kurulumda ikinci damga yok");
});

test("sunucu: son dalgada damga yok, sonuc ekrani konusuyor", () => {
  const room = oda();
  kurulumaGec(room, FINAL_WAVE);
  const watch = new WaveClearWatch();
  watch.observe(gozlem(tel(room)));
  skipSetup(room);
  reachLastHalf(room);
  room.enemies.clear();
  room.facilityRaid = [];
  room.waveTarget = 1;
  room.waveSpawned = 0;
  const enemy = kirilganDusman(room);
  watch.observe(gozlem(tel(room)));
  room.damageEnemy(enemy, 50, 0, "skill", "p1", "true");
  assert.equal(watch.observe(gozlem(tel(room))), undefined);
  passClearPause(room);
  assert.equal(room.matchResult, "victory");
  assert.equal(watch.observe(gozlem(tel(room))), undefined);
});

test("damga: molada katilan oyuncu, geri gelen dusman ve biten mac damga almiyor", () => {
  const base = { setupPhase: false, over: false, kills: 10, earned: 500 };

  // Oyuna molada katildi: ilk gordugu "0 kaldi"; onun icin temizlenme degil.
  const joiner = new WaveClearWatch();
  assert.equal(joiner.observe({ ...base, wave: 4, enemiesLeft: 0 }), undefined);

  // Once kurulum (taban), sonra savas, sonra sifir: tek damga.
  const watch = new WaveClearWatch();
  watch.observe({ ...base, wave: 4, enemiesLeft: 12, setupPhase: true });
  watch.observe({ ...base, wave: 4, enemiesLeft: 12 });
  const summary = watch.observe({ ...base, wave: 4, enemiesLeft: 0, kills: 22, earned: 700 });
  assert.deepEqual(summary, { wave: 4, finalWave: FINAL_WAVE, kills: 12, gold: 200, bonus: getWaveCompletionGold(4) });
  // Molada bir dusman geri gelip yeniden oldu: ikinci damga yok.
  assert.equal(watch.observe({ ...base, wave: 4, enemiesLeft: 1, kills: 22, earned: 700 }), undefined);
  assert.equal(watch.observe({ ...base, wave: 4, enemiesLeft: 0, kills: 23, earned: 718 }), undefined);

  // Mac bitti: sonuc ekrani var, damga yok.
  const over = new WaveClearWatch();
  over.observe({ ...base, wave: 6, enemiesLeft: 3 });
  assert.equal(over.observe({ ...base, wave: 6, enemiesLeft: 0, over: true }), undefined);
});

test("damga: dalganin basi gorulmediyse sayi yerine satir yok", () => {
  // Oyuna dalga ortasinda girildi: taban yok. Baslik ve bonus dogru, sayilar yok.
  const midJoin = new WaveClearWatch();
  midJoin.observe({ wave: 7, enemiesLeft: 5, setupPhase: false, over: false, kills: 90, earned: 2000 });
  const summary = midJoin.observe({ wave: 7, enemiesLeft: 0, setupPhase: false, over: false, kills: 95, earned: 2100 });
  assert.equal(summary.kills, undefined);
  assert.equal(summary.gold, undefined);
  assert.equal(summary.bonus, getWaveCompletionGold(7));

  // Yaratici modda dalga savas icinde degisti: eski dalganin tabani yeni dalgaya uymuyor.
  const creative = new WaveClearWatch();
  creative.observe({ wave: 3, enemiesLeft: 10, setupPhase: true, over: false, kills: 20, earned: 600 });
  creative.observe({ wave: 9, enemiesLeft: 4, setupPhase: false, over: false, kills: 20, earned: 600 });
  const jumped = creative.observe({ wave: 9, enemiesLeft: 0, setupPhase: false, over: false, kills: 24, earned: 680 });
  assert.equal(jumped.kills, undefined);
  assert.equal(jumped.gold, undefined);

  // Oyuncu kaydi yok: altin satiri yok, oldurme var.
  const spectator = new WaveClearWatch();
  spectator.observe({ wave: 2, enemiesLeft: 10, setupPhase: true, over: false, kills: 10 });
  spectator.observe({ wave: 2, enemiesLeft: 10, setupPhase: false, over: false, kills: 10 });
  const noPlayer = spectator.observe({ wave: 2, enemiesLeft: 0, setupPhase: false, over: false, kills: 21 });
  assert.equal(noPlayer.kills, 11);
  assert.equal(noPlayer.gold, undefined);
});

test("damga metni: baslik, satir sirasi; sifir altin yazilmaz, sifir oldurme yazilir", () => {
  const text = getWaveClearStampText({ wave: 7, finalWave: 10, kills: 31, gold: 412, bonus: 44 });
  assert.equal(text.title, "DALGA 7/10 TEMİZLENDİ");
  assert.deepEqual(text.lines, [
    { kind: "kills", text: "31 düşman" },
    { kind: "gold", text: "+412 ◆" },
    { kind: "bonus", text: "+44 dalga bonusu" }
  ]);
  assert.deepEqual(
    getWaveClearStampText({ wave: 2, finalWave: 10, kills: 0, gold: 0, bonus: 29 }).lines.map((line) => line.kind),
    ["kills", "bonus"]
  );
  assert.deepEqual(
    getWaveClearStampText({ wave: 2, finalWave: 10, bonus: 29 }).lines.map((line) => line.kind),
    ["bonus"]
  );
  assert.equal(WAVE_CLEAR_STAMP_MS, FEEDBACK_KIND_RULES.waveClear.visualMs, "ekran ve etiket butcesi ayni anda bosalir");
  assert.ok(WAVE_CLEAR_STAMP_MS >= 1200 && WAVE_CLEAR_STAMP_MS <= 1400, "damga 2 sn'lik molanin icinde kalir");
});

test("nadirlik: her kartin cercevesi var; nadir kart gercekten seyrek", () => {
  const counts = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };
  for (const card of cardCatalog) {
    const rarity = getCardRarity(card);
    assert.ok(rarity in counts, `${card.id}: ${rarity}`);
    counts[rarity] += 1;
  }
  assert.ok(counts.rare > 0, "katalogda nadir kart var");
  assert.ok(CARD_RARITY_WEIGHT.rare < CARD_RARITY_WEIGHT.uncommon && CARD_RARITY_WEIGHT.uncommon < CARD_RARITY_WEIGHT.common);
  assert.ok(counts.epic > 0, "katalogda epik kart var");
  assert.ok(CARD_RARITY_WEIGHT.epic <= CARD_RARITY_WEIGHT.rare, "epik nadirden sik degil");
  assert.ok(counts.legendary > 0, "katalogda efsanevi kart var");
  assert.ok(CARD_RARITY_WEIGHT.legendary < CARD_RARITY_WEIGHT.epic, "efsanevi epikten seyrek");
});

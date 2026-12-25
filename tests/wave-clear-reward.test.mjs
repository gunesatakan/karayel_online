/**
 * Dalga gecisi: damga, kule hasar ozeti ve sandigin yenileme bedeli.
 *
 * Oyun dalga aralarinda durmuyor (2026-12-25). Kilitlenen sozler:
 *   1. Gecis yapilari onarmiyor; biten dalganin kule hasari bir dalga boyunca
 *      telde.
 *   2. Damga yalnizca sayi tam bir ilerleyince; satirlari odanin gercekten
 *      verdigiyle ayni (harcama ve satis kazanc degil). Dalganin basini
 *      gormeyen oyuncuda sayi yok.
 *   3. Nadirlik: her genel esyanin cercevesi var, nadir olan seyrek.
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
  getWaveCompletionGold,
  towerCatalog
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { finishWave } from "./helpers/flow.mjs";

const client = { sessionId: "p1", send() {} };

/** Snapshot'tan damga kuralinin okudugu alanlar; istemcideki `watchWaveClear` ile ayni. */
function gozlem(snapshot, playerId = "p1") {
  const player = snapshot.players.find((entry) => entry.id === playerId);
  return {
    wave: snapshot.team.wave,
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

test("Dalga gecisi yapilari onarmiyor; biten dalganin kule hasari sonraki gecise kadar telde", () => {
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
  tower.damageDealt = 4000;
  tower.waveDamageDealt = 139.7;
  const reports = () => new Map(tel(room).towers.map(t => [t.id, t.lastWaveDamage]));
  assert.equal(reports().get(tower.id), undefined);
  room.wave = 1;
  room.planWaveSpawns(1);
  finishWave(room);
  assert.equal(room.setupPhase, false, "dalga arasi yok");
  for (const structure of [tower, depot]) assert.equal(structure.hp, 1);
  assert.equal(player.goldSpent, spent);
  assert.equal(player.gold, getWaveCompletionGold(1));
  assert.equal(tower.waveDamageDealt, 0);
  assert.equal(tower.damageDealt, 4000);
  assert.equal(reports().get(tower.id), 140);
  assert.equal(reports().get(idle.id), 0);
  assert.equal(reports().get(depot.id), undefined);
  tower.waveDamageDealt = 17;
  finishWave(room);
  assert.equal(reports().get(tower.id), 17);
});

test("Sandigi yenileme: gosterilen bedel, yeterlilik ve odeme ayni dalga fiyatindan", () => {
  const room = oda();
  room.wave = 3;
  const player = room.state.players.get("p1");
  player.gold = 1000;
  room.openChest(client);
  assert.equal(tel(room).players[0].shopRerollPrice, 49);
  player.gold = 48;
  room.rerollShop(client);
  assert.equal(player.gold, 48);
  player.gold = 49;
  room.rerollShop(client);
  assert.equal(player.gold, 0);
  assert.equal(tel(room).players[0].shopRerollPrice, 73);
});

/** Tek vurusta olen, zirhsiz dusman. */
function kirilganDusman(room) {
  room.spawnEnemy();
  room.waveSpawned += 1;
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { hp: 5, maxHp: 5, shield: 0, maxShield: 0, armor: 0, damageResistances: {}, hitTypeResistances: {}, statusResistances: {} });
  return enemy;
}

test("sunucu: damganin dusman ve altin satirlari odanin gercekten verdigiyle ayni", () => {
  const room = oda();
  room.wave = 3;
  room.planWaveSpawns(3);
  room.setupPhase = true;
  const player = room.state.players.get("p1");
  const watch = new WaveClearWatch();
  watch.observe(gozlem(tel(room)));
  const killsAtStart = room.kills;

  room.setupPhase = false;
  room.waveTarget = 3;
  room.waveSpawned = 0;
  const enemies = [kirilganDusman(room), kirilganDusman(room), kirilganDusman(room)];
  assert.equal(watch.observe(gozlem(tel(room))), undefined, "dalga surerken damga yok");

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

  finishWave(room);
  const summary = watch.observe(gozlem(tel(room)));
  assert.deepEqual(summary, {
    wave: 3, nextWave: 4, finalWave: FINAL_WAVE, kills: 2,
    gold: Math.floor(killGold) + getWaveCompletionGold(3)
  }, "sizan dusman sayilmiyor; kurup satmak altini degistirmiyor");
  assert.equal(summary.kills, room.kills - killsAtStart);
  assert.equal(watch.observe(gozlem(tel(room))), undefined, "ayni dalgada ikinci damga yok");
});

test("sunucu: son dalganin bitisinde damga yok, sonuc ekrani konusuyor", () => {
  const room = oda();
  room.wave = FINAL_WAVE;
  room.planWaveSpawns(FINAL_WAVE);
  room.setupPhase = false;
  const watch = new WaveClearWatch();
  watch.observe(gozlem(tel(room)));
  finishWave(room);
  assert.equal(room.matchResult, "victory");
  assert.equal(watch.observe(gozlem(tel(room))), undefined);
});

test("damga: yalnizca sayi tam bir ilerleyince; ortada katilanin ilk gecisinde sayi yok", () => {
  const at = (wave, kills, earned, extra = {}) => ({ wave, setupPhase: false, over: false, kills, earned, ...extra });

  // Kurulum taban; savasa gecis damga degil, sonra her artis bir damga.
  const watch = new WaveClearWatch();
  assert.equal(watch.observe(at(1, 0, 500, { setupPhase: true })), undefined);
  assert.equal(watch.observe(at(1, 0, 500)), undefined);
  assert.deepEqual(watch.observe(at(2, 12, 700)), { wave: 1, nextWave: 2, finalWave: FINAL_WAVE, kills: 12, gold: 200 });
  assert.equal(watch.observe(at(2, 15, 720)), undefined);
  assert.deepEqual(watch.observe(at(3, 22, 760)), { wave: 2, nextWave: 3, finalWave: FINAL_WAVE, kills: 10, gold: 60 });

  // Dalganin ortasinda katildi: ilk gecisin sayilari yok, sonrakinin var.
  const joiner = new WaveClearWatch();
  assert.equal(joiner.observe(at(7, 90, 2000)), undefined);
  assert.deepEqual(joiner.observe(at(8, 95, 2100)), { wave: 7, nextWave: 8, finalWave: FINAL_WAVE, kills: undefined, gold: undefined });
  assert.equal(joiner.observe(at(9, 99, 2200)).kills, 4);

  // Yaratici modda atlanan ya da geri sarilan dalga ve biten mac damgasiz.
  assert.equal(joiner.observe(at(12, 99, 2200)), undefined);
  assert.equal(joiner.observe(at(3, 99, 2200)), undefined);
  assert.equal(joiner.observe(at(4, 99, 2200, { over: true })), undefined);
  assert.equal(joiner.observe(at(5, 99, 2200)), undefined, "biten macin tabani tasinmiyor");

  // Oyuncu kaydi yok: altin yok, oldurme var.
  const spectator = new WaveClearWatch();
  spectator.observe(at(2, 10, undefined, { setupPhase: true }));
  const noPlayer = spectator.observe(at(3, 21, undefined));
  assert.equal(noPlayer.kills, 11);
  assert.equal(noPlayer.gold, undefined);
});

test("damga metni: yeni dalga, satir sirasi; sifir altin yazilmaz, sifir oldurme yazilir", () => {
  const text = getWaveClearStampText({ wave: 7, nextWave: 8, finalWave: 20, kills: 31, gold: 412 });
  assert.equal(text.title, "DALGA 8/20");
  assert.deepEqual(text.lines, [{ kind: "kills", text: "31 düşman" }, { kind: "gold", text: "+412 ◆" }]);
  assert.deepEqual(getWaveClearStampText({ wave: 2, nextWave: 3, finalWave: 20, kills: 0, gold: 0 }).lines.map((line) => line.kind), ["kills"]);
  assert.deepEqual(getWaveClearStampText({ wave: 2, nextWave: 3, finalWave: 20 }).lines, []);
  assert.equal(WAVE_CLEAR_STAMP_MS, FEEDBACK_KIND_RULES.waveClear.visualMs, "ekran ve etiket butcesi ayni anda bosalir");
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

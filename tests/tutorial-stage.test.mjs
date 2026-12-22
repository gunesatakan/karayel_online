/**
 * Ogretici asamasi (Eğitim), sunucu tarafi.
 *
 * Sozler: oda yalnizca dogrudan baslatilan tek kisilik kurulumda ogretici
 * oluyor; nexus hic olmuyor; dusmanlar tek tuk, cok yavas ve sampiyonsuz;
 * dalga sayaci ilerlemiyor ve son dalga zaferi hic gelmiyor; zafer yalnizca
 * `tutorial:complete` ile ve ilerleme kapilarindan gecemiyor. Adim olcumu
 * yalnizca gercekten is yapan istekte `tutorial:progress` yolluyor.
 *
 * Tek tip isci: alim rol tasimiyor, isci bosta doguyor; atama olcumu isin
 * kipini ve binanin gorev yeri turunu yaziyor. Olcum istemcinin adim
 * motoruna (apps/web/src/tutorial.ts) dogrudan veriliyor: iki taraf ayni
 * sozlesmeyi okuyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { MESSAGE_RULES, MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import {
  FINAL_WAVE,
  TUTORIAL_ENEMY_SPEED_MULTIPLIER,
  TUTORIAL_EXPERIENCE_FLOOR,
  TUTORIAL_GOLD_FLOOR,
  TUTORIAL_NEXUS_FLOOR,
  TUTORIAL_REPUTATION,
  TUTORIAL_SPAWN_INTERVAL_MS,
  TUTORIAL_TRACKED_MESSAGES,
  TUTORIAL_WAVE_ENEMY_COUNT,
  getBaseCenter,
  getMapGridSize,
  getMapOrigin,
  canEquipShopItem,
  canRecordProgress
} from "../packages/shared/dist/index.js";
import { findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const { isTutorialStepCompletedBy } = await importWebModule("apps/web/src/tutorial.ts");

let roomCounter = 0;

function fakeClient(sessionId) {
  const client = {
    sessionId,
    ref: { bufferedAmount: 0 },
    sent: [],
    send(type, payload) { client.sent.push({ type, payload }); }
  };
  return client;
}

/** `onCreate`'ten gecen gercek oda; simulasyon saati baglanmiyor, yayinlar toplaniyor. */
async function realRoom(options) {
  const room = new MatchRoom();
  room.roomId = `ogretici-${roomCounter += 1}`;
  room.setSimulationInterval = () => {};
  const broadcasts = [];
  room.broadcast = (type, payload) => broadcasts.push({ type, payload });
  await room.onCreate(options);
  return { room, broadcasts };
}

function cleanup(room) {
  MatchRoom.rooms.delete(room.roomId);
  MatchRoom.publicRooms.delete(room.roomId);
}

function joinClient(room, sessionId, options = {}) {
  const client = fakeClient(sessionId);
  room.clients.push(client);
  room.onJoin(client, { playerName: sessionId, ...options });
  return client;
}

function send(room, client, type, payload = {}) {
  room.messageBuckets?.clear();
  const handler = room.onMessageHandlers[type];
  assert.ok(handler, `${type} kayitli degil`);
  handler.callback(client, payload);
}

const progressOf = (client) => client.sent.filter((entry) => entry.type === "tutorial:progress").map((entry) => entry.payload);

/**
 * Operator bedeninin kuyrugunu gercek tick yoluyla ucurarak bitirir. Kurulum,
 * duvar, onarim, AttackLord becerisi ve ulti beden varinca oluyor; adim da o an.
 */
function arrive(room, client) {
  const clock = withClock();
  try {
    for (let step = 0; step < 400 && (room.operatorBodies.get(client.sessionId)?.tasks.length ?? 0) > 0; step += 1) {
      clock.advance(50);
      room.updateOperatorBodies(0.05, 0.04);
    }
  } finally {
    clock.restore();
  }
  assert.equal(room.operatorBodies.get(client.sessionId)?.tasks.length ?? 0, 0, "beden isini bitirmedi");
}

/** Yapilari oyuncunun yolundan (komut, beden varisi) kurar; tanim kimligine gore doner. */
function buildStructures(room, client, definitionIds) {
  const built = {};
  for (const definitionId of definitionIds) {
    const spot = findBuildableSpot(room, definitionId);
    assert.ok(spot, `${definitionId} icin yer yok`);
    send(room, client, "placeTower", { ...spot, definitionId });
    arrive(room, client);
    built[definitionId] = [...room.towers.values()].find((tower) => tower.definition.id === definitionId);
    assert.ok(built[definitionId], `${definitionId} kurulamadi`);
  }
  return built;
}

/** Son alimin `worker:hired` mesaji: yeni iscinin kimligi (istemci onu secili getiriyor). */
const lastHired = (client) => client.sent.filter((entry) => entry.type === "worker:hired").at(-1)?.payload;

/** ZentaX ile baslamis ogretici odasi (kurulum evresinde). */
async function tutorialRoom(extra = {}) {
  const { room, broadcasts } = await realRoom({ roomName: "Egitim", mapScale: 1, autoStart: true, tutorial: true, ...extra });
  const client = joinClient(room, "solo", { characterId: "zeynep" });
  assert.equal(room.gameStarted, true, "ogretici maci baslamadi");
  return { room, client, broadcasts, player: room.state.players.get("solo") };
}

/** Kurulumu odanin kendi kuraliyla bitirir (Devam). */
function startCombat(room, client) {
  send(room, client, "wave:continue");
  assert.equal(room.setupPhase, false, "kurulum bitmedi");
}

/**
 * Bir dusmani sizinti dalindan ussune sokar. Ogretici arenada: ussu bilmeyen
 * (testin) istemcinin ussunu sunucu kuruyor, dusman ona yuruyor.
 */
function leak(room) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { type: "grunt", movementKind: "ground" });
  const base = room.bases.get(enemy.targetBaseOwnerId);
  const centre = getBaseCenter(base, getMapGridSize(room.activeMap), getMapOrigin(room.activeMap));
  enemy.x = centre.x;
  enemy.y = centre.y;
  room.updateEnemies(0.016);
  return enemy;
}

function withClock(start = Date.now()) {
  const realNow = Date.now;
  let now = start;
  Date.now = () => now;
  return {
    advance(ms) { now += ms; },
    restore() { Date.now = realNow; }
  };
}

test("ogretici yalnizca dogrudan baslatilan tek kisilik odada; asama hep 1, sampiyon kapali", async () => {
  const { room } = await tutorialRoom({ stage: 4 });
  try {
    assert.equal(room.tutorialMode, true);
    assert.equal(room.creativeMode, false);
    assert.equal(room.stage, 1, "ogretici istenen asamayi aldi");
    assert.equal(room.maxClients, 1);
    assert.equal(room.hasJoinableSeat(), false);
    assert.equal(room.championsEnabled, false);
  } finally {
    cleanup(room);
  }

  const lobby = await realRoom({ roomName: "Lobi", mapScale: 1, tutorial: true });
  assert.equal(lobby.room.tutorialMode, false, "lobi yolundan ogretici acildi");
  cleanup(lobby.room);

  const both = await realRoom({ roomName: "Ikisi", mapScale: 1, autoStart: true, tutorial: true, creative: true });
  assert.equal(both.room.creativeMode, true);
  assert.equal(both.room.tutorialMode, false, "yaratici istegiyle ogretici birlikte acildi");
  cleanup(both.room);
});

test("ogretici bol altin ve tecrubeyle basliyor", async () => {
  const { room, player } = await tutorialRoom();
  try {
    assert.ok(player.gold >= TUTORIAL_GOLD_FLOOR, `altin ${player.gold}`);
    assert.ok(player.experience >= TUTORIAL_EXPERIENCE_FLOOR, `tecrube ${player.experience}`);
  } finally {
    cleanup(room);
  }
});

test("dalga: birkac dusman, uzun aralik; sampiyon, ozel dusman ve serit yok", async () => {
  const { room, client } = await tutorialRoom();
  try {
    assert.equal(room.waveTarget, TUTORIAL_WAVE_ENEMY_COUNT);
    assert.equal(room.waveChampionPlan, undefined);
    assert.equal(room.waveSpecialPlan, undefined);
    assert.equal(room.wavePatternPlan, undefined);
    startCombat(room, client);

    // Dusmanlar yurumuyor (yalnizca dogum saati): bir dakikada en fazla dalga kadar.
    const spawnTimes = [];
    for (let ms = 0; ms <= 60_000; ms += 100) {
      const before = room.enemies.size;
      room.updateSpawning(100);
      if (room.enemies.size > before) spawnTimes.push(ms);
    }
    assert.equal(room.enemies.size, TUTORIAL_WAVE_ENEMY_COUNT, "dakikada dalgadan fazla dusman dogdu");
    for (let index = 1; index < spawnTimes.length; index += 1) {
      assert.ok(spawnTimes[index] - spawnTimes[index - 1] >= TUTORIAL_SPAWN_INTERVAL_MS * 0.7 - 100, `dogumlar arasi ${spawnTimes[index] - spawnTimes[index - 1]} ms`);
    }
    for (const enemy of room.enemies.values()) {
      assert.equal(enemy.champion, undefined, "sampiyon dogdu");
      assert.equal(enemy.special, undefined, "ozel dusman dogdu");
    }
    assert.equal(room.counterSurges.length, 0, "karsi atak seridi basladi");
  } finally {
    cleanup(room);
  }
});

test("dusman normal yuruyusun cok altinda", async () => {
  const { room } = await tutorialRoom();
  const realRandom = Math.random;
  Math.random = () => 0.3;
  try {
    room.spawnEnemy();
    const slow = [...room.enemies.values()].at(-1);
    room.tutorialMode = false;
    room.spawnEnemy();
    const normal = [...room.enemies.values()].at(-1);
    assert.equal(slow.type, normal.type);
    assert.ok(Math.abs(slow.speed / normal.speed - TUTORIAL_ENEMY_SPEED_MULTIPLIER) < 1e-9, `oran ${slow.speed / normal.speed}`);
    assert.ok(TUTORIAL_ENEMY_SPEED_MULTIPLIER <= 0.5);
  } finally {
    Math.random = realRandom;
    cleanup(room);
  }
});

test("nexus olmuyor: sizinti can aliyor ama tabanda kaliyor, yenilgi yok", async () => {
  const { room, client } = await tutorialRoom();
  try {
    startCombat(room, client);
    // Can oyuncunun ussunde (us duzeni).
    const base = room.bases.get("solo");
    assert.ok(base, "ogreticide us kurulmadi");
    const before = base.hp;
    leak(room);
    assert.ok(base.hp < before, "sizinti usse hic vurmadi");
    base.hp = 2;
    for (let index = 0; index < 6; index += 1) leak(room);
    assert.equal(base.hp, TUTORIAL_NEXUS_FLOOR);
    assert.equal(base.destroyed, false, "ogreticide us dustu");
    assert.equal(room.matchResult, undefined, "ogreticide yenilgi geldi");
  } finally {
    cleanup(room);
  }
});

test("temizlenen dalga yeniden doguyor: sayac, karne, kart ve kurulum yok; son dalga zaferi yok", async () => {
  const { room, client, broadcasts } = await tutorialRoom();
  const clock = withClock();
  try {
    startCombat(room, client);
    room.wave = FINAL_WAVE;
    room.teamHealth = 10;
    room.enemies.clear();
    room.waveSpawned = room.waveTarget;
    room.waveClearedAt = 0;
    room.updateSpawning(16);
    clock.advance(3000);
    room.updateSpawning(16);
    assert.equal(room.matchResult, undefined, "son dalga zaferi geldi");
    assert.equal(room.wave, FINAL_WAVE, "dalga sayaci ilerledi");
    assert.equal(room.setupPhase, false, "kurulum acildi");
    assert.equal(room.waveSpawned, 0, "dalga yeniden kurulmadi");
    assert.equal(room.waveTarget, TUTORIAL_WAVE_ENEMY_COUNT);
    assert.ok(room.teamHealth > 10, "nexus dongude dolmadi");
    assert.equal(broadcasts.filter((entry) => entry.type === "wave:report").length, 0, "karne yollandi");
    assert.equal(client.sent.filter((entry) => entry.type === "card:choices").length, 0, "kart eli acildi");
  } finally {
    clock.restore();
    cleanup(room);
  }
});

test("tutorial:complete zafer getiriyor; sonuc ilerleme kapilarindan gecemiyor", async () => {
  const { room, client, broadcasts } = await tutorialRoom();
  try {
    startCombat(room, client);
    send(room, client, "tutorial:complete");
    assert.equal(room.matchResult, "victory");
    send(room, client, "tutorial:complete");
    const results = broadcasts.filter((entry) => entry.type === "match:victory");
    assert.equal(results.length, 1, "zafer iki kez yollandi");
    const payload = results[0].payload;
    assert.equal(payload.tutorial, true);
    assert.equal(payload.creative, true);
    assert.equal(payload.run.creative, true);
    assert.equal(canRecordProgress(payload), false);
    assert.equal(canRecordProgress(payload.run), false);
  } finally {
    cleanup(room);
  }
});

test("ogretici olmayan odada ogretici mesajlari is yapmiyor, govdeyi okumuyor", async () => {
  const { room } = await realRoom({ roomName: "Solo", mapScale: 1, autoStart: true });
  const client = joinClient(room, "solo", { characterId: "zeynep" });
  try {
    assert.equal(room.tutorialMode, false);
    const player = room.state.players.get("solo");
    const reads = [];
    const payload = new Proxy({ step: "ultimate" }, {
      get(target, key) { reads.push(key); return target[key]; },
      has(target, key) { reads.push(key); return key in target; },
      getOwnPropertyDescriptor(target, key) { reads.push(key); return Object.getOwnPropertyDescriptor(target, key); },
      ownKeys(target) { reads.push("ownKeys"); return Reflect.ownKeys(target); }
    });
    for (const type of Object.keys(MESSAGE_RULES).filter((name) => name.startsWith("tutorial:"))) {
      send(room, client, type, payload);
    }
    assert.deepEqual(reads, [], "kapidan once govde okundu");
    assert.equal(player.ultimateCharge, 0);
    assert.equal(room.matchResult, undefined, "ogretici disinda zafer geldi");

    // Izleme de yalnizca ogreticide: normal odada adim mesaji hic gitmiyor.
    const spot = findBuildableSpot(room, "zeynep-1");
    send(room, client, "placeTower", { ...spot, definitionId: "zeynep-1" });
    arrive(room, client);
    assert.equal(room.towers.size, 1);
    assert.deepEqual(progressOf(client), []);
  } finally {
    cleanup(room);
  }
});

test("hazirlik: ulti sarji, beceri itibari, kart eli ve dalga icinde magaza", async () => {
  const { room, client, player } = await tutorialRoom();
  try {
    startCombat(room, client);
    player.gold = 0;
    player.experience = 0;
    send(room, client, "tutorial:prepare", { step: "resources" });
    assert.equal(player.gold, TUTORIAL_GOLD_FLOOR);
    assert.equal(player.experience, TUTORIAL_EXPERIENCE_FLOOR);

    send(room, client, "tutorial:prepare", { step: "ultimate" });
    assert.equal(player.ultimateCharge, 100);

    player.skill1CooldownMs = 5000;
    send(room, client, "tutorial:prepare", { step: "skill" });
    assert.equal(player.reputation, TUTORIAL_REPUTATION);
    assert.equal(player.skill1CooldownMs, 0);

    send(room, client, "tutorial:prepare", { step: "bilinmeyen" });

    // Kart: el aciliyor, secim ilerleme sayiliyor ve magazayi aciyor.
    const spot = findBuildableSpot(room, "zeynep-1");
    send(room, client, "placeTower", { ...spot, definitionId: "zeynep-1" });
    arrive(room, client);
    send(room, client, "tutorial:prepare", { step: "cards" });
    const hand = client.sent.filter((entry) => entry.type === "card:choices").at(-1)?.payload;
    assert.ok(hand?.length > 0, "kart eli gelmedi");
    const card = hand.find((choice) => choice.scope.kind !== "targeted") ?? hand[0];
    send(room, client, "card:choose", { cardId: card.id, towerId: [...room.towers.keys()][0] });
    assert.ok(progressOf(client).some((entry) => entry.action === "card"), "kart secimi sayilmadi");
    assert.ok(player.shopOffers.length > 0, "kart seciminden sonra vitrin acilmadi");
    for (const offer of player.shopOffers) {
      assert.ok(!["riskli-yatirim", "bariyer", "ziftli-zemin"].includes(offer.id), `${offer.id} ogretici vitrininde`);
    }

    // Magaza dalga icinde de satiyor; tek alimdan sonra vitrin kapaniyor.
    assert.equal(room.setupPhase, false);
    player.gold = 100_000;
    // Kule esyasi haritadaki kuleye takilarak aliniyor; ogretici vitrininde
    // takilacak kulesi olmayan esya yok (adim tikanmasin).
    const targetOf = (offer) => [...room.towers.values()].find((tower) => canEquipShopItem(offer, tower.definition, tower.equippedShopItemIds).ok)?.id;
    for (const offer of player.shopOffers) assert.ok(offer.target === "global" || targetOf(offer), `${offer.id} hicbir kuleye takilamiyor`);
    send(room, client, "shop:buy", { itemId: player.shopOffers[0].id, towerId: targetOf(player.shopOffers[0]) });
    assert.ok(progressOf(client).some((entry) => entry.action === "shop"), "alim sayilmadi");
    assert.equal(player.shopOffers.length, 0, "vitrin acik kaldi");
    send(room, client, "tutorial:prepare", { step: "shop" });
    assert.ok(player.shopOffers.length > 0, "hazirlik vitrini acmadi");
  } finally {
    cleanup(room);
  }
});

test("adim olcumu: yalnizca is yapan istek sayiliyor", async () => {
  const { room, client, player } = await tutorialRoom();
  try {
    const spot = findBuildableSpot(room, "zeynep-1");
    send(room, client, "placeTower", { ...spot, definitionId: "zeynep-1" });
    // Komut adimi gecirmiyor; beden varip kuleyi kurdugunda geciyor.
    assert.deepEqual(progressOf(client), []);
    arrive(room, client);
    assert.deepEqual(progressOf(client), [{ action: "build", definitionIds: ["zeynep-1"] }]);
    // Ayni kareye ikinci kule: reddediliyor, sayilmiyor.
    send(room, client, "placeTower", { ...spot, definitionId: "zeynep-1" });
    arrive(room, client);
    assert.equal(progressOf(client).length, 1);

    const tower = [...room.towers.values()][0];
    player.experience = 0;
    send(room, client, "upgradeTower", { towerId: tower.id });
    assert.equal(progressOf(client).length, 1, "tecrubesiz gelistirme sayildi");
    player.experience = 10_000;
    send(room, client, "upgradeTower", { towerId: tower.id });
    assert.equal(progressOf(client).at(-1).action, "upgrade");

    send(room, client, "setTowerPerformance", { towerId: tower.id, performance: tower.performance });
    assert.equal(progressOf(client).at(-1).action, "upgrade", "degismeyen kol sayildi");
    send(room, client, "setTowerPerformance", { towerId: tower.id, performance: tower.performance > 0.5 ? 0.25 : 0.75 });
    assert.equal(progressOf(client).at(-1).action, "settings");

    // Tek tip isci: eski istemcinin yolladigi rol yok sayiliyor, alim rol
    // tasimiyor; isci bosta doguyor ve kimligi istemciye gidiyor.
    send(room, client, "worker:hire", { role: "repairer", advanced: false });
    assert.deepEqual(progressOf(client).at(-1), { action: "hire" });
    assert.equal(isTutorialStepCompletedBy("hire", progressOf(client).at(-1)), true);
    assert.equal(isTutorialStepCompletedBy("repairer", progressOf(client).at(-1)), false, "alim tamirci adimini gecirdi");
    const hiredWorker = room.drones.get(lastHired(client)?.workerId);
    assert.ok(hiredWorker, "alinan isci sahada degil");
    assert.equal(hiredWorker.assignment, undefined, "alinan isci bir ise atandi");
    assert.notEqual(hiredWorker.mode, "repairer", "alimdaki rol uygulandi");
    assert.equal(player.hiredWorkers.at(-1).role, undefined);
    // Altinsiz alim reddediliyor, sayilmiyor.
    const counted = progressOf(client).length;
    player.gold = 0;
    send(room, client, "worker:hire", { advanced: false });
    assert.equal(progressOf(client).length, counted, "altinsiz alim sayildi");
    assert.equal(player.hiredWorkers.length, 1);
    player.gold = TUTORIAL_GOLD_FLOOR;
    // Uzmanlik secimi kalkti: ne kayitli ne izleniyor.
    assert.equal(MESSAGE_RULES["worker:specialization"], undefined);
    assert.equal(room.onMessageHandlers["worker:specialization"], undefined);
    assert.equal(TUTORIAL_TRACKED_MESSAGES["worker:specialization"], undefined);
    assert.ok(!Object.values(TUTORIAL_TRACKED_MESSAGES).includes("specialize"), "uzmanlik hala izleniyor");

    // Ulti sarjsiz is yapmiyor; sarjla ve gecerli sutunla sayiliyor.
    startCombat(room, client);
    send(room, client, "useUltimate", { column: 2 });
    arrive(room, client);
    assert.notEqual(progressOf(client).at(-1).action, "ultimate");
    send(room, client, "tutorial:prepare", { step: "ultimate" });
    send(room, client, "useUltimate", { column: 2 });
    assert.notEqual(progressOf(client).at(-1).action, "ultimate", "ulti beden varmadan sayildi");
    arrive(room, client);
    assert.equal(progressOf(client).at(-1).action, "ultimate");

    // Itibarsiz komut reddediliyor; hazirliktan sonra sayiliyor.
    player.reputation = 0;
    send(room, client, "useSkill", { slot: 0, commandTier: "small" });
    assert.notEqual(progressOf(client).at(-1).action, "skill");
    send(room, client, "tutorial:prepare", { step: "skill" });
    send(room, client, "useSkill", { slot: 0, commandTier: "small" });
    assert.equal(progressOf(client).at(-1).action, "skill");

    // Izlenen her mesajin bir kurali var (kayitli tur).
    for (const type of Object.keys(TUTORIAL_TRACKED_MESSAGES)) assert.ok(MESSAGE_RULES[type], `${type} kuralsiz`);
  } finally {
    cleanup(room);
  }
});

test("atama olcumu: is atandigi yerden; tamirci adimini yalnizca Tamir Merkezi'ne atama geciriyor", async () => {
  const { room, client } = await tutorialRoom();
  try {
    const built = buildStructures(room, client, ["warehouse-1", "zeynep-10", "zeynep-9", "repair-depot-1", "zeynep-1"]);
    send(room, client, "worker:hire", { advanced: false });
    const workerId = lastHired(client)?.workerId;
    const worker = room.drones.get(workerId);
    assert.ok(worker, "alinan isci yok");
    const assign = (target) => {
      const before = progressOf(client).length;
      send(room, client, "worker:assign", { workerId, ...target });
      return progressOf(client).slice(before);
    };

    // Bina: gorev yeri turu ve isin kipi (kip isin aynasi).
    for (const [definitionId, postKind, role] of [
      ["warehouse-1", "warehouse", "energyTransport"],
      ["zeynep-10", "energy", "energyTransport"],
      ["zeynep-9", "factory", "energyTransport"],
      ["repair-depot-1", "repair", "repairer"]
    ]) {
      const sent = assign({ sourceTowerId: built[definitionId].id });
      assert.deepEqual(sent, [{ action: "assign", role, postKind }], definitionId);
      assert.equal(worker.mode, role, `${definitionId}: kip isi yansitmiyor`);
      assert.equal(isTutorialStepCompletedBy("assign", sent[0]), true, definitionId);
      assert.equal(isTutorialStepCompletedBy("repairer", sent[0]), postKind === "repair", `${definitionId}: tamirci adimi`);
      assert.equal(isTutorialStepCompletedBy("hire", sent[0]), false, definitionId);
    }
    // Kaynak: toplama; gorev yeri yok.
    const node = room.getEconomyNodes().find((entry) => entry.kind === "gunpowder");
    const gathering = assign({ nodeId: node.id });
    assert.deepEqual(gathering, [{ action: "assign", role: "crystalCollector" }]);
    assert.equal(isTutorialStepCompletedBy("repairer", gathering[0]), false, "kaynaga atama tamirci yapti");

    // Is yapmayan atama sayilmiyor: ayni yere yeniden, isci almayan kule,
    // baskasinin binasi, bilinmeyen isci.
    assert.deepEqual(assign({ nodeId: node.id }), [], "ayni atama sayildi");
    assert.deepEqual(assign({ sourceTowerId: built["zeynep-1"].id }), [], "kuleye atama sayildi");
    built["repair-depot-1"].ownerId = "baska";
    assert.deepEqual(assign({ sourceTowerId: built["repair-depot-1"].id }), [], "baskasinin binasi sayildi");
    built["repair-depot-1"].ownerId = "solo";
    const before = progressOf(client).length;
    send(room, client, "worker:assign", { workerId: "yok-boyle", sourceTowerId: built["repair-depot-1"].id });
    assert.equal(progressOf(client).length, before, "bilinmeyen isci sayildi");

    // Elde yuk: is teslimden sonra degisiyor ama olcum oyuncunun sectigi isi yaziyor.
    worker.cargo = 3;
    const pending = assign({ sourceTowerId: built["repair-depot-1"].id });
    assert.deepEqual(pending, [{ action: "assign", role: "repairer", postKind: "repair" }]);
    assert.equal(worker.mode, "crystalCollector", "yuk teslim edilmeden is degisti");
    assert.equal(isTutorialStepCompletedBy("repairer", pending[0]), true);
  } finally {
    cleanup(room);
  }
});

test("uretim secimi tur degismese de sayiliyor; baskasinin ya da gecersiz secim sayilmiyor", async () => {
  const { room, client } = await tutorialRoom();
  try {
    const spot = findBuildableSpot(room, "zeynep-9");
    send(room, client, "placeTower", { ...spot, definitionId: "zeynep-9" });
    arrive(room, client);
    const armory = [...room.towers.values()].find((tower) => tower.definition.id === "zeynep-9");
    assert.ok(armory, "cephanelik kurulamadi");
    const current = armory.productionAmmo ?? "bullet";
    const count = () => progressOf(client).filter((entry) => entry.action === "production").length;
    send(room, client, "factory:production", { towerId: armory.id, ammoType: current });
    assert.equal(count(), 1, "ayni tur secimi sayilmadi");
    send(room, client, "factory:production", { towerId: armory.id, ammoType: "yok-boyle" });
    assert.equal(count(), 1, "gecersiz tur sayildi");
    const tower = [...room.towers.values()].find((entry) => entry.definition.id !== "zeynep-9");
    if (tower) {
      send(room, client, "factory:production", { towerId: tower.id, ammoType: "bullet" });
      assert.equal(count(), 1, "cephanelik olmayan yapi sayildi");
    }
    armory.ownerId = "baska";
    send(room, client, "factory:production", { towerId: armory.id, ammoType: current });
    assert.equal(count(), 1, "baskasinin cephaneligi sayildi");
  } finally {
    cleanup(room);
  }
});

test("teslimat bildirimi: yalnizca elle cephanelige atanmis isci, ogreticide ve seyrek", async () => {
  const { room, client } = await tutorialRoom();
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    room.ensureLogisticsWorkers();
    const built = buildStructures(room, client, ["zeynep-1", "zeynep-9", "zeynep-10", "warehouse-1", "repair-depot-1"]);
    const tower = built["zeynep-1"];
    // Baslangictaki cephanelik tasiyicisi: varsayilan isi otomatik, elle atanmamis.
    const worker = [...room.drones.values()].find((drone) => drone.ownerId === "solo" && drone.assignment?.postKind === "factory");
    assert.ok(worker, "otomatik cephanelik tasiyicisi yok");
    assert.equal(room.workerAssignments.has(worker.id), false);
    const delivered = () => progressOf(client).filter((entry) => entry.action === "ammoDelivered").length;
    const assign = (target) => send(room, client, "worker:assign", { workerId: worker.id, ...target });

    room.applyAmmoTransportArrival(worker, tower, false);
    assert.equal(delivered(), 0, "otomatik cephanelik tasiyicisi sayildi");
    for (const definitionId of ["zeynep-10", "warehouse-1", "repair-depot-1"]) {
      assign({ sourceTowerId: built[definitionId].id });
      room.applyAmmoTransportArrival(worker, tower, false);
      assert.equal(delivered(), 0, `${definitionId} gorev yerindeki isci sayildi`);
    }
    assign({ nodeId: room.getEconomyNodes().find((entry) => entry.kind === "gunpowder").id });
    room.applyAmmoTransportArrival(worker, tower, false);
    assert.equal(delivered(), 0, "kaynaktaki isci sayildi");

    assign({ sourceTowerId: built["zeynep-9"].id });
    assert.deepEqual(room.workerAssignments.get(worker.id), { sourceTowerId: built["zeynep-9"].id, postKind: "factory" });
    room.applyAmmoTransportArrival(worker, tower, false);
    assert.equal(delivered(), 1);
    room.applyAmmoTransportArrival(worker, tower, false);
    assert.equal(delivered(), 1, "iki saniyede ikinci bildirim");
    now += 2500;
    room.applyAmmoTransportArrival(worker, tower, false);
    assert.equal(delivered(), 2);

    room.tutorialMode = false;
    now += 2500;
    room.applyAmmoTransportArrival(worker, tower, false);
    assert.equal(delivered(), 2, "ogretici disinda bildirim");
  } finally {
    Date.now = realNow;
    cleanup(room);
  }
});

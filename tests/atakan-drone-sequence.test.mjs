/**
 * AttackLord ultisi, Tam Otomasyon.
 *
 * Tamir: drone'lar birer birer cikiyor. Ayni anda bedenin icinden cikinca ust
 * uste binip tek drone gibi gorunuyordu. Ilki atis aninda, gerisi kule
 * sirasiyla `ATAKAN_ULTIMATE_DRONE_LAUNCH_GAP_MS` arayla; karne son drone
 * cikip dusmeden gitmiyor; satilan kulenin drone'u cikmiyor; mac bitince sira
 * bosaliyor.
 *
 * Saldiri: kuleler kisa sure muhimmatsiz, enerjisiz ve isisiz ates ediyor;
 * hizlari degismiyor, sonunda kapanmiyorlar.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ATAKAN_ULTIMATE_DRONE_LAUNCH_GAP_MS, SNAPSHOT_SEND_INTERVAL_MS } from "../apps/server/dist/rooms/MatchRoom.js";
import { GAME_SPEED_MULTIPLIER, getAtakanAutomationMs } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot, syncEnemyBodies } from "./helpers/match-room-harness.mjs";

const GAP = ATAKAN_ULTIMATE_DRONE_LAUNCH_GAP_MS;

/** Gonderilen mesajlari kaydeden istemciler ve yayin. */
function wire(room, sessionIds = ["p1"]) {
  const sent = new Map(sessionIds.map((id) => [id, []]));
  const clients = sessionIds.map((sessionId) => ({
    sessionId,
    send(type, payload) {
      sent.get(sessionId).push({ type, payload });
    }
  }));
  const broadcasts = [];
  room.clients = clients;
  room.broadcast = (type, payload, options) => broadcasts.push({ type, payload, options });
  const resultsFor = (sessionId) => sent.get(sessionId).filter((entry) => entry.type === "ultimate:result").map((entry) => entry.payload);
  return { clients, owner: clients[0], resultsFor, results: () => resultsFor("p1"), casts: () => broadcasts.filter((entry) => entry.type === "ultimate:cast") };
}

function atakanTowers(room, count) {
  const client = { sessionId: "p1", send() {} };
  const towers = [];
  for (let index = 0; index < count; index += 1) {
    const spot = findBuildableSpot(room, "warrior-1");
    assert.ok(spot, "Atakan kulesi icin yer yok");
    room.placeTower(client, { x: spot.x, y: spot.y, definitionId: "warrior-1" });
    towers.push([...room.towers.values()].at(-1));
  }
  return towers;
}

/** Dusman; verilen yerde. Drone baslangicta ustundeyse ilk adimda vuruyor. */
function enemyAt(room, x, y, hp = 6) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { x, y, hp, maxHp: hp, shield: 0, maxShield: 0, armor: 0, movementKind: "ground", damageResistances: {}, hitTypeResistances: {}, statusResistances: {} });
  // Govde yeni konumda (uretimde tikin basinda): ulti ve dron govdeye vuruyor.
  syncEnemyBodies(room);
  return enemy;
}

const ultimateDrones = (room) => [...room.drones.values()].filter((drone) => drone.mode === "repair");

function step(room, ms) {
  room.updateDrones(ms, ms / 1000);
  room.settleUltimateReports();
}

function flyAll(room, ms = 50, steps = 400) {
  for (let index = 0; index < steps && (room.pendingAtakanDrones.length > 0 || ultimateDrones(room).length > 0); index += 1) step(room, ms);
  room.settleUltimateReports();
}

function cast(room, io, mode = "repair") {
  room.state.players.get("p1").ultimateCharge = 100;
  room.useUltimate(io.owner, { mode });
}

test("aralik oyun suresi; duvar saatinde snapshot araligindan kisa degil", () => {
  assert.equal(GAP, 60);
  // 60 oyun ms = 75 duvar ms >= 60 ms'lik yayin: her karede en fazla bir yeni drone.
  assert.ok(GAP / GAME_SPEED_MULTIPLIER >= SNAPSHOT_SEND_INTERVAL_MS);
});

test("tamir drone'lari kule sirasiyla aralikla cikiyor; ilki atis aninda, kuleler kapanmiyor", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  const towers = atakanTowers(room, 3);
  cast(room, io);

  const seen = () => ultimateDrones(room);
  assert.equal(seen().length, 1, "ilk drone atis aninda");
  assert.deepEqual({ x: seen()[0].x, y: seen()[0].y }, { x: towers[0].x, y: towers[0].y }, "bedeni olmayan operatorde kuleden");
  assert.equal(room.pendingAtakanDrones.length, 2);
  for (const tower of towers) {
    assert.ok(!(tower.offlineUntil > Date.now()), "ulti kuleyi kapatti");
    assert.equal(tower.automationUntil, undefined, "tamir bedava ates vermemeli");
  }

  const timeline = [];
  for (let elapsed = 20; elapsed <= 2 * GAP; elapsed += 20) {
    step(room, 20);
    timeline.push([elapsed, seen().length]);
  }
  assert.deepEqual(timeline, [[20, 1], [40, 1], [60, 2], [80, 2], [100, 2], [120, 3]]);
  const [first, second, third] = seen();
  assert.deepEqual({ x: third.x, y: third.y }, { x: towers[2].x, y: towers[2].y });
  assert.equal(third.ttlMs, 6500);
  assert.equal(second.ttlMs, 6500 - GAP, "omur kendi cikisindan sayiliyor");
  assert.equal(first.ttlMs, 6500 - 2 * GAP);
  assert.equal(io.results().length, 0, "drone'lar havadayken karne gitmemeli");
  assert.equal(room.getSnapshot().drones.filter((drone) => drone.mode === "repair").length, 3);
});

test("karne hepsinin usse getirdigini sayiyor", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  atakanTowers(room, 3);
  room.teamHealth = 50;
  cast(room, io);
  flyAll(room, 50, 1000);
  assert.equal(room.teamHealth, 59);
  assert.deepEqual(io.results(), [{ kind: "repair", hits: 0, kills: 0, heal: 9 }]);
  assert.equal(io.casts().length, 1);
  assert.equal(room.openUltimateReports.length, 0);
});

test("sirasini bekleyen kule satilirsa drone'u cikmiyor", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  const towers = atakanTowers(room, 3);
  room.teamHealth = 50;
  cast(room, io);
  room.sellTower(io.owner, { towerId: towers[1].id });
  flyAll(room, 50, 1000);
  assert.equal(room.teamHealth, 56);
});

test("yeniden baglanan oyuncunun siradaki drone'lari ve karnesi yeni oturumun", () => {
  const room = createRoom("warrior");
  const io = wire(room, ["p1", "p1-yeni"]);
  atakanTowers(room, 2);
  room.teamHealth = 50;
  cast(room, io);
  room.transferPlayerSession("p1", "p1-yeni", room.state.players.get("p1"));
  step(room, GAP);
  assert.ok(ultimateDrones(room).every((drone) => drone.ownerId === "p1-yeni"));
  flyAll(room, 50, 1000);
  assert.equal(io.results().length, 0, "eski oturuma karne gitmemeli");
  assert.deepEqual(io.resultsFor("p1-yeni"), [{ kind: "repair", hits: 0, kills: 0, heal: 6 }]);
});

test("mac bitince sirasi gelmemis drone cikmiyor", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  atakanTowers(room, 3);
  room.teamHealth = 50;
  cast(room, io);
  room.finishMatch("defeat");
  assert.equal(room.pendingAtakanDrones.length, 0);
  assert.equal(ultimateDrones(room).length, 1);
});

test("sira bitmeden yeniden atilan ulti ayri sira ve ayri karne; takilan tikte ulti basina bir drone", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  atakanTowers(room, 3);
  cast(room, io);
  cast(room, io);
  assert.equal(ultimateDrones(room).length, 2, "iki atisin ilk drone'lari");
  // Iki araligi birden asan tek uzun tik: ulti basina yine bir drone.
  step(room, 3 * GAP);
  assert.equal(ultimateDrones(room).length, 4);
  step(room, 16);
  assert.equal(ultimateDrones(room).length, 6);
  const [first, second] = room.openUltimateReports;
  assert.ok([...first.droneIds].every((id) => !second.droneIds.has(id)));
});

// ------------------------------------------------------------------ Saldiri: bedava ates

/** Bir atisin harcadigi muhimmat, enerji ve urettigi isi. */
function shotCost(room, tower) {
  const before = { ammo: tower.ammo, energy: tower.energy, heat: tower.temperature };
  room.consumeTowerResources(tower);
  room.endTowerShot(tower);
  return { ammo: before.ammo - tower.ammo, energy: before.energy - tower.energy, heat: tower.temperature - before.heat };
}

test("saldiri: kuleler suresince muhimmat, enerji ve isi harcamadan ates ediyor; drone yok, hiz ayni", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  const [tower] = atakanTowers(room, 1);
  room.setupPhase = false;
  Object.assign(tower, { ammo: tower.maxAmmo, energy: tower.maxEnergy, temperature: 40 });
  const paid = shotCost(room, tower);
  assert.ok(paid.ammo > 0 && paid.heat > 0, "test kulesi zaten bedava ates ediyor");
  const interval = room.getTowerRawFireInterval(tower);

  const at = Date.now();
  cast(room, io, "attack");
  assert.equal(room.state.players.get("p1").ultimateCharge, 0);
  assert.equal(ultimateDrones(room).length, 0);
  assert.ok(Math.abs(tower.automationUntil - at - 3000 / GAME_SPEED_MULTIPLIER) < 50, "sure 3 oyun saniyesi degil");
  assert.deepEqual(shotCost(room, tower), { ammo: 0, energy: 0, heat: 0 });
  assert.equal(room.getTowerRawFireInterval(tower), interval, "ulti atis hizini degistirdi");
  assert.equal(room.getTowerStatus(tower), "Otomasyon");

  // Bos ve enerjisiz kule de ates edebiliyor.
  Object.assign(tower, { ammo: 0, energy: 0, energyDepletedAt: 1 });
  assert.equal(room.canTowerFire(tower), true);

  // Sure dolunca eski haline donuyor, kapanmiyor.
  tower.automationUntil = Date.now() - 1;
  assert.equal(room.canTowerFire(tower), false);
  Object.assign(tower, { ammo: tower.maxAmmo, energy: tower.maxEnergy, energyDepletedAt: 0 });
  assert.equal(room.canTowerFire(tower), true);
  assert.ok(shotCost(room, tower).ammo > 0);
  assert.ok(!(tower.offlineUntil > Date.now()));
});

test("saldiri: enerjisi coktan bitmis kule nisan da aliyor ve ates ediyor; Son Atis katlamiyor", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  const [tower] = atakanTowers(room, 1);
  room.setupPhase = false;
  const enemy = enemyAt(room, tower.x, tower.y - 20, 1_000_000);
  Object.assign(tower, { ammo: 0, energy: 0, energyDepletedAt: Date.now() - 10_000, facingAngle: 0 });
  assert.equal(room.aimTowerAt(tower, enemy, 0.05), false, "enerjisiz kule zaten nisan aliyor");
  cast(room, io, "attack");
  let aimed = false;
  for (let i = 0; i < 200 && !aimed; i += 1) aimed = room.aimTowerAt(tower, enemy, 0.05);
  assert.equal(aimed, true, "ulti sirasinda bos depo namluyu durduruyor");

  tower.ammo = room.getTowerAmmoCost(tower) * 2;
  assert.equal(room.consumeTowerResources(tower), false, "azalmayan son mermi her atista katlaniyor");
});

test("ulti gucu sureyi uzatiyor: 3 / 3,5 / 4 / 4,5 / 5 / 5,5 saniye", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9, -1].map(getAtakanAutomationMs), [3000, 3500, 4000, 4500, 5000, 5500, 5500, 3000]);
  const room = createRoom("warrior");
  const io = wire(room);
  const [tower] = atakanTowers(room, 1);
  room.state.players.get("p1").ultimatePower = 5;
  const at = Date.now();
  cast(room, io, "attack");
  assert.ok(Math.abs(tower.automationUntil - at - 5500 / GAME_SPEED_MULTIPLIER) < 50);
});

test("saldiri karnesi: suredeki kendi kule vuruslari sayiliyor, durum tiki ve sonraki vurus sayilmiyor", () => {
  const room = createRoom("warrior");
  const io = wire(room);
  const [tower] = atakanTowers(room, 1);
  const weak = enemyAt(room, tower.x, tower.y, 5);
  const strong = enemyAt(room, tower.x, tower.y, 1_000_000);
  const hit = (enemy, source = "warrior-1", ownerId = "p1", towerId = tower.id) => room.damageEnemy(enemy, 10, 0, source, ownerId, "physical", 0, 1, towerId);
  cast(room, io, "attack");
  hit(weak);
  hit(strong);
  hit(strong, "status:burn");
  hit(strong, "ultimate", "p1", "");
  room.settleUltimateReports();
  assert.equal(io.results().length, 0, "sure bitmeden karne gitmemeli");
  room.openUltimateReports[0].until = Date.now() - 1;
  hit(strong);
  room.settleUltimateReports();
  assert.deepEqual(io.results(), [{ kind: "automation", hits: 2, kills: 1 }]);
});

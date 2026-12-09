/**
 * Yikilan yapi haritadan kalkiyor (sahibin istegi, 2026-12-08): "tamamen
 * yikilan bir bina yok olsun. Enkaz kalmasin."
 *
 * Eskiden cani sifira inen yapi enkaz olarak duruyor, karesini ve kule
 * hakkini satilana kadar tutuyordu. Simdi tick sonunda (snapshot'tan once)
 * kayit siliniyor: kare bosaliyor, kule hakki geri geliyor, istemci
 * `tower:destroyed` ile yikilis halkasini oynatiyor.
 *
 * "Yikilan yapi para etmemeli" (sahibin karari): iade yok, tick disinda
 * yikilip silinmeyi bekleyen yapi da satilmiyor; dalga ortasinda yikilan
 * kulenin dalga sonu altin primi (Savas Tazminati) yok. Deneyim primi (Ders
 * Defteri) para olmadigi icin oduyor.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import { WALL_TOWER_ID, getMapGridSize, getMapOrigin, getWallSegmentCenter } from "../packages/shared/dist/index.js";

MatchRoom.maxConcurrentRooms = 1000;

let roomCounter = 0;
function fakeClient(sessionId) {
  const client = { sessionId, ref: { bufferedAmount: 0 }, sent: [], send(type, payload) { client.sent.push({ type, payload }); } };
  return client;
}

async function startedRoom() {
  const room = new MatchRoom();
  room.roomId = `yikilan-yapi-${roomCounter += 1}`;
  room.setSimulationInterval = () => {};
  const broadcasts = [];
  room.broadcast = (type, payload) => broadcasts.push({ type, payload });
  await room.onCreate({ roomName: "Test", mapScale: 1 });
  const client = fakeClient("p1");
  room.clients.push(client);
  room.onJoin(client, { playerName: "p1", characterId: "warrior" });
  room.onMessageHandlers["lobby:setReady"].callback(client, { ready: true });
  room.onMessageHandlers["lobby:start"].callback(client);
  assert.equal(room.gameStarted, true);
  room.buildZones = undefined;
  // Komutlar aninda islensin (bedenin yurumesi bu testin konusu degil).
  const body = room.getOperatorBody("p1");
  if (body) body.dead = true;
  room.state.players.get("p1").gold = 100_000;
  return { room, client, broadcasts };
}

function cleanup(room) {
  MatchRoom.rooms.delete(room.roomId);
  MatchRoom.publicRooms.delete(room.roomId);
}

const towersOf = (room, definitionId) => [...room.towers.values()].filter((tower) => tower.ownerId === "p1" && tower.definition.id === definitionId);

/** Bos bir kare: haritanin ortasina yakin, kurulabilir ilk yer. */
function freeCellCenter(room, definitionId) {
  const grid = getMapGridSize(room.activeMap);
  const origin = getMapOrigin(room.activeMap);
  for (let row = 4; row < room.activeMap.rows - 4; row += 1) {
    for (let col = 3; col < room.activeMap.cols - 3; col += 1) {
      const x = origin.x + (col + 0.5) * grid;
      const y = origin.y + (row + 0.5) * grid;
      if (room.canPlaceTower(x, y, definitionId, "horizontal")) return { x, y };
    }
  }
  throw new Error("bos kare yok");
}

test("yikilan kule tick sonunda kalkiyor: kare ve kule hakki bosaliyor, istemciye yikilis haberi", async () => {
  const { room, client, broadcasts } = await startedRoom();
  try {
    const spot = freeCellCenter(room, "warrior-1");
    room.placeTower(client, { definitionId: "warrior-1", x: spot.x, y: spot.y });
    const [tower] = towersOf(room, "warrior-1");
    assert.ok(tower, "kule kurulmadi");
    const player = room.state.players.get("p1");
    const slotsBefore = player.towersBuilt;
    const goldBefore = player.gold;

    room.damageTower(tower, tower.maxHp * 10, { destroy: true });
    // Olum ani: kayit tick'in geri kalaninda cani sifir olarak duruyor.
    assert.equal(tower.hp, 0);
    assert.ok(room.towers.has(tower.id));

    room.update(1000 / 60);
    assert.equal(room.towers.has(tower.id), false, "enkaz kaldi");
    assert.equal(player.towersBuilt, slotsBefore - 1, "kule hakki bosalmadi");
    assert.equal(player.gold, goldBefore, "yikilan yapiya iade yok");
    const destroyed = broadcasts.find((entry) => entry.type === "tower:destroyed");
    assert.deepEqual(destroyed?.payload, { id: tower.id, ownerId: "p1", definitionId: "warrior-1", x: tower.x, y: tower.y });
    assert.ok(broadcasts.some((entry) => entry.type === "tower:remove" && entry.payload.id === tower.id));
    assert.ok(broadcasts.findIndex((entry) => entry.type === "tower:destroyed") < broadcasts.findIndex((entry) => entry.type === "tower:remove"));
    // Snapshot yapiyi hic enkaz olarak gostermiyor.
    assert.equal(room.getSnapshot().towers.some((entry) => entry.id === tower.id), false);
    // Kare bos: ayni yere yeni kule kuruluyor.
    assert.ok(room.canPlaceTower(spot.x, spot.y, "warrior-1", "horizontal"), "kare bosalmadi");
  } finally {
    cleanup(room);
  }
});

test("yikilan duvar kalkiyor: kenar yeniden orulebilir", async () => {
  const { room, client } = await startedRoom();
  try {
    const center = getWallSegmentCenter({ orientation: "horizontal", col: 5, row: 9 }, { gridSize: getMapGridSize(room.activeMap), origin: getMapOrigin(room.activeMap) });
    room.placeTower(client, { definitionId: WALL_TOWER_ID, x: center.x, y: center.y });
    const [wall] = towersOf(room, WALL_TOWER_ID);
    assert.ok(wall);
    room.damageTower(wall, wall.maxHp * 10, { destroy: true });
    room.update(1000 / 60);
    assert.equal(towersOf(room, WALL_TOWER_ID).length, 0, "duvar enkazi kaldi");
    room.placeTower(client, { definitionId: WALL_TOWER_ID, x: center.x, y: center.y });
    assert.equal(towersOf(room, WALL_TOWER_ID).length, 1, "kenar yeniden orulemedi");
  } finally {
    cleanup(room);
  }
});

test("silinmeyi bekleyen yikik yapi satilmiyor, gelistirilmiyor, esya almiyor", async () => {
  const { room, client } = await startedRoom();
  try {
    const spot = freeCellCenter(room, "warrior-1");
    room.placeTower(client, { definitionId: "warrior-1", x: spot.x, y: spot.y });
    const [tower] = towersOf(room, "warrior-1");
    const player = room.state.players.get("p1");
    player.inventoryItemIds.push("savas-tazminati");
    // Tick disinda yikiliyor (or. becerinin patlattigi bombaci): kayit bir sonraki tick'e kadar duruyor.
    room.damageTower(tower, tower.maxHp * 10, { destroy: true });
    const gold = player.gold;
    room.sellTower(client, { towerId: tower.id });
    assert.equal(player.gold, gold, "yikik yapi para etti");
    assert.ok(room.towers.has(tower.id));
    room.upgradeTower(client, { towerId: tower.id });
    assert.equal(tower.level, 1);
    assert.equal(player.gold, gold);
    room.equipShopItem(client, { itemId: "savas-tazminati", towerId: tower.id });
    assert.deepEqual(player.inventoryItemIds, ["savas-tazminati"], "esya yikik yapiya gitti");
    room.update(1000 / 60);
    assert.equal(room.towers.has(tower.id), false);
    assert.equal(player.gold, gold);
  } finally {
    cleanup(room);
  }
});

test("dalga ortasinda yikilan kule: altin primi yok, deneyim primi dalga sonunda", async () => {
  const { room, client } = await startedRoom();
  try {
    const spot = freeCellCenter(room, "warrior-1");
    room.placeTower(client, { definitionId: "warrior-1", x: spot.x, y: spot.y });
    const [tower] = towersOf(room, "warrior-1");
    const player = room.state.players.get("p1");
    player.inventoryItemIds.push("savas-tazminati", "ders-defteri");
    room.equipShopItem(client, { itemId: "savas-tazminati", towerId: tower.id });
    room.equipShopItem(client, { itemId: "ders-defteri", towerId: tower.id });
    assert.deepEqual([...tower.equippedShopItemIds].sort(), ["ders-defteri", "savas-tazminati"]);
    tower.waveDamageDealt = 12_000;
    room.damageTower(tower, tower.maxHp * 10, { destroy: true });
    room.update(1000 / 60);
    assert.equal(room.towers.has(tower.id), false);

    const experience = player.experience ?? 0;
    room.awardWaveEndBonusExperience(false);
    // Ders Defteri: her 1000 hasara +10 deneyim.
    assert.equal((player.experience ?? 0) - experience, 12 * 10);
    // Ikinci dalga sonu yeniden odemiyor.
    room.awardWaveEndBonusExperience(false);
    assert.equal((player.experience ?? 0) - experience, 12 * 10);

    const income = room.getPlayerWaveIncome("p1");
    const gold = player.gold;
    room.awardWaveEndBonusGold(room.wave, false);
    assert.equal(player.gold - gold, income, "yikilan kulenin Savas Tazminati odendi");
  } finally {
    cleanup(room);
  }
});

test("Son Nefes'in kurtardigi yapi tick sonunda kalkmiyor", async () => {
  const { room, client } = await startedRoom();
  try {
    const spot = freeCellCenter(room, "warrior-1");
    room.placeTower(client, { definitionId: "warrior-1", x: spot.x, y: spot.y });
    const [tower] = towersOf(room, "warrior-1");
    const player = room.state.players.get("p1");
    player.runModifiers.push({ source: "test-son-nefes", scope: { kind: "global" }, stat: "lastStand", add: 3 });
    room.damageTower(tower, tower.maxHp * 10);
    assert.ok(tower.hp > 0, "Son Nefes devreye girmedi");
    room.update(1000 / 60);
    assert.ok(room.towers.has(tower.id), "kurtarilan yapi kalkti");
  } finally {
    cleanup(room);
  }
});

test("ayakta ve hasarli yapi kalkmiyor", async () => {
  const { room, client, broadcasts } = await startedRoom();
  try {
    const spot = freeCellCenter(room, "warrior-1");
    room.placeTower(client, { definitionId: "warrior-1", x: spot.x, y: spot.y });
    const [tower] = towersOf(room, "warrior-1");
    room.damageTower(tower, tower.maxHp * 0.5, { destroy: true });
    assert.ok(tower.hp > 0);
    room.update(1000 / 60);
    assert.ok(room.towers.has(tower.id));
    assert.equal(broadcasts.some((entry) => entry.type === "tower:destroyed"), false);
  } finally {
    cleanup(room);
  }
});

// -------------------------------------------------------------------- istemci

const root = fileURLToPath(new URL("..", import.meta.url));
const scene = readFileSync(join(root, "apps/web/src/scenes/GameScene.ts"), "utf8").replace(/\r\n/g, "\n");

function method(name) {
  const start = scene.search(new RegExp(`\\n  (private )?${name}\\(`));
  assert.ok(start >= 0, `${name} yok`);
  const rest = scene.slice(start + 1);
  const next = rest.slice(1).search(/\n  (\/\*\*|private |public |protected |[a-zA-Z]+\()/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

test("istemci: yikilis halkasi, secili yapi birakiliyor, kendi kulesinde ATLAS sozu (duvarda yok)", () => {
  assert.match(scene, /room\.onMessage\("tower:destroyed", \(message: [^)]*\) => this\.showStructureDestroyed\(message\)\);/);
  const show = method("showStructureDestroyed");
  assert.match(show, /if \(!id \|\| !Number\.isFinite\(x\) \|\| !Number\.isFinite\(y\)\) return;/);
  assert.match(show, /if \(this\.selectedPlacedTowerId === id\) this\.clearPlacedTowerSelection\(\);/);
  assert.match(show, /this\.tweens\.add\(/);
  assert.match(show, /onComplete: \(\) => ring\.destroy\(\)/);
  assert.match(show, /message\.ownerId === this\.localSessionId && definitionId !== WALL_TOWER_ID && !this\.matchResultShown\) this\.atlas\?\.towerDestroyed\(\);/);
});

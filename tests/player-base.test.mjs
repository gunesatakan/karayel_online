/**
 * Ortak nexus (gercek oda).
 *
 * Tek nexus sol alt kosede, en dipte; cani butun takimin (sahibin karari,
 * 2026-12-25). Dusmanlar ilk 7 dalgada yalnizca ustten, 8. dalgadan sonra
 * ustten ve sagdan geliyor; soldan ve alttan hicbir zaman. Nexus duserse
 * herkes kaybediyor. Kurallarin saf parcasi `packages/shared/src/base`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import "./helpers/match-room-harness.mjs";
import {
  BASE_MAX_HP,
  TEAM_BASE_OWNER_ID,
  BUG_BURROWER,
  COUNTER_SURGE_KIND_TABLE,
  COUNTER_SURGE_TRAVEL_CODES,
  FOURTH_FOLD_JUMP,
  createSpecialRandom,
  decodeCounterSurgeTravel,
  getCounterSurgeGeometry,
  getCounterSurgeTravelAxis,
  pickBurrowEmergenceToward,
  pickFoldDestination,
  planCounterSurges,
  getBaseCenter,
  getBaseRect,
  getCellEdges,
  getMapGridSize,
  getMapOrigin,
  getNewWaveEdges,
  getNexusFootprint,
  getRunMapKey,
  getWaveEdges,
  gridToWorld,
  worldToGrid
} from "../packages/shared/dist/index.js";

MatchRoom.maxConcurrentRooms = 1000;
let roomCounter = 0;

function fakeClient(sessionId) {
  const client = { sessionId, ref: { bufferedAmount: 0 }, sent: [], send(type, payload) { client.sent.push({ type, payload }); } };
  return client;
}

function send(room, client, type, payload = {}) {
  room.messageBuckets?.clear();
  const handler = room.onMessageHandlers[type];
  assert.ok(handler, `${type} kayitli degil`);
  handler.callback(client, payload);
}

function cleanup(room) {
  MatchRoom.rooms?.delete(room.roomId);
  MatchRoom.publicRooms?.delete(room.roomId);
}

async function soloRoom({ characterId = "warrior" } = {}) {
  const room = new MatchRoom();
  room.roomId = `us-solo-${roomCounter += 1}`;
  room.setSimulationInterval = () => {};
  const broadcasts = [];
  room.broadcast = (type, payload) => broadcasts.push({ type, payload });
  room.allowReconnection = () => Promise.reject(new Error("yok"));
  await room.onCreate({ roomName: "Us", mapScale: 1, autoStart: true });
  const client = fakeClient("solo");
  room.clients.push(client);
  room.onJoin(client, { playerName: "solo", characterId, autoStart: true });
  assert.equal(room.gameStarted, true);
  return { room, client, broadcasts };
}

/** Lobiden baslayan iki kisilik oda. */
async function coopRoom() {
  const room = new MatchRoom();
  room.roomId = `us-ekip-${roomCounter += 1}`;
  room.setSimulationInterval = () => {};
  const broadcasts = [];
  room.broadcast = (type, payload) => broadcasts.push({ type, payload });
  room.allowReconnection = () => Promise.reject(new Error("yok"));
  await room.onCreate({ roomName: "Ekip", mapScale: 1 });
  const clients = ["warrior", "zeynep"].map((characterId, index) => {
    const client = fakeClient(`p${index + 1}`);
    room.clients.push(client);
    room.onJoin(client, { playerName: client.sessionId, characterId });
    return client;
  });
  for (const client of clients) send(room, client, "lobby:setReady", { ready: true });
  send(room, clients[0], "lobby:start");
  assert.equal(room.gameStarted, true);
  return { room, clients, broadcasts };
}

/** Dusmani ussunun ortasina koyup bir tik yurutur: sizinti. */
function leakInto(room, enemy, base) {
  const centre = getBaseCenter(base, getMapGridSize(room.activeMap), getMapOrigin(room.activeMap));
  enemy.x = centre.x;
  enemy.y = centre.y;
  room.updateEnemies(0.016);
}

test("kenarlar: ilk dort dalga yalnizca ust, 5. dalgadan sonra ust ve sag; sol ve alt hic", () => {
  for (let wave = 1; wave <= 10; wave += 1) {
    assert.deepEqual(getWaveEdges(wave), wave <= 4 ? [0] : [0, 1], `${wave}. dalga`);
    assert.deepEqual(getNewWaveEdges(wave), wave === 1 ? [0] : wave === 5 ? [1] : [], `${wave}. dalganin yeni kenari`);
  }
});

test("rekor anahtari 10 dalgalik duzenin: w10@2 ve w10@4", () => {
  assert.deepEqual([1, 2].map((scale) => getRunMapKey(scale)), ["w10@2", "w10@4"]);
});

test("nexus mac baslarken sol alt kosede, en dipte; tasinmiyor, ustune kule kurulmuyor", async () => {
  const { room } = await soloRoom();
  try {
    assert.equal(room.bases.size, 1);
    const base = room.bases.get(TEAM_BASE_OWNER_ID);
    const { rows } = room.activeMap;
    assert.deepEqual({ col: base.col, row: base.row }, getNexusFootprint(rows));
    assert.deepEqual(getBaseRect(base), { colMin: 0, colMax: 1, rowMin: rows - 2, rowMax: rows - 1 });
    assert.equal(base.hp, BASE_MAX_HP);
    assert.equal(room.onMessageHandlers["base:place"], undefined, "nexus hala tasinabiliyor");
    const inside = gridToWorld(base.col, base.row, room.activeMap);
    assert.equal(room.canPlaceTower(inside.x, inside.y, "warrior-1", "horizontal"), false, "nexusun ustune kule");
    // Kaynak dugumleri nexusun karesine dusmuyor.
    for (const cell of Object.values(room.getResourceNodeCells())) assert.ok(!(cell.col <= 1 && cell.row >= rows - 2), "nexusun ustunde dugum");
    // Isciler nexusun yaninda, haritanin icinde.
    room.ensureLogisticsWorkers();
    const gridSize = getMapGridSize(room.activeMap);
    const centre = getBaseCenter(base, gridSize, getMapOrigin(room.activeMap));
    const workers = [...room.drones.values()].filter((drone) => drone.id.startsWith("logistics-solo-"));
    assert.ok(workers.length >= 4, `${workers.length} isci`);
    const bounds = room.getActiveWorldBounds();
    for (const worker of workers) {
      assert.ok(Math.hypot(worker.x - centre.x, worker.y - centre.y) <= gridSize * 2.5, `${worker.id} nexusun dibinde degil`);
      assert.ok(worker.x > bounds.left && worker.x < bounds.right && worker.y > bounds.top && worker.y < bounds.bottom, `${worker.id} harita disinda`);
    }
  } finally {
    cleanup(room);
  }
});

test("dogumlar yalnizca acik kenarlardan; dusman nexusa bakarak doguyor ve ona yuruyor", async () => {
  // Kademeler: 7 = 4. dalganin ilk yarisi, 11 = 6. dalganin ilk yarisi.
  for (const wave of [7, 11]) {
    const { room, client } = await soloRoom();
    try {
      const base = room.bases.get(TEAM_BASE_OWNER_ID);
      base.hp = 1e9; // sizintilar dogum sayilirken maci bitirmesin
      room.waveStep = wave;
      room.planWaveSpawns(wave);
      const edges = room.getCurrentWaveEdges();
      assert.deepEqual(edges, wave <= 7 ? [0] : [0, 1]);
      const spawned = [];
      const spawn = room.spawnEnemy.bind(room);
      room.spawnEnemy = (...args) => {
        const before = new Set(room.enemies.keys());
        spawn(...args);
        for (const [id, enemy] of room.enemies) {
          if (!before.has(id)) spawned.push({ id, wave: room.waveStep, x: enemy.x, y: enemy.y, target: enemy.targetBaseOwnerId, hx: enemy.body.headingX, hy: enemy.body.headingY });
        }
      };
      send(room, client, "wave:continue");
      for (let step = 0; step < 60 * 40 && spawned.length < 24 && room.waveStep === wave; step += 1) room.update(1000 / 60);
      const own = spawned.filter((entry) => entry.wave === wave);
      assert.ok(own.length >= 15, `${own.length} dogum`);
      const centre = getBaseCenter(base, getMapGridSize(room.activeMap), getMapOrigin(room.activeMap));
      const seen = new Set();
      for (const entry of own) {
        const cell = worldToGrid(entry.x, entry.y, room.activeMap);
        const used = getCellEdges(cell.col, cell.row, room.activeMap.cols, room.activeMap.rows).filter((edge) => edges.includes(edge));
        assert.ok(used.length > 0, `${entry.id} (${cell.col},${cell.row}) acik kenarda dogmadi (acik: ${edges})`);
        for (const edge of used) seen.add(edge);
        assert.equal(entry.target, TEAM_BASE_OWNER_ID);
        const length = Math.hypot(centre.x - entry.x, centre.y - entry.y);
        assert.ok((entry.hx * (centre.x - entry.x) + entry.hy * (centre.y - entry.y)) / length > 0.999, `${entry.id} nexusa bakmiyor`);
      }
      for (const edge of edges) assert.ok(seen.has(edge), `${edge}. kenar kullanilmadi`);
    } finally {
      cleanup(room);
    }
  }
});

test("acik arenada kara dusmani nexusa capraz yuruyup sizar; can nexusun canindan", async () => {
  const { room } = await soloRoom();
  try {
    room.resourceNodesSolid = false;
    room.spawnEnemy();
    const enemy = [...room.enemies.values()].at(-1);
    Object.assign(enemy, { type: "grunt", movementKind: "ground", speed: 120 });
    const corner = gridToWorld(room.activeMap.cols - 1, 0, room.activeMap);
    enemy.x = corner.x;
    enemy.y = corner.y;
    room.syncEnemyBody?.(enemy);
    const base = room.bases.get(TEAM_BASE_OWNER_ID);
    let diagonal = 0;
    let previous = worldToGrid(enemy.x, enemy.y, room.activeMap);
    for (let step = 0; step < 4000 && room.enemies.has(enemy.id); step += 1) {
      room.updateEnemies(0.02);
      const cell = worldToGrid(enemy.x, enemy.y, room.activeMap);
      if (cell.col !== previous.col && cell.row !== previous.row) diagonal += 1;
      previous = cell;
    }
    assert.equal(room.enemies.has(enemy.id), false, "dusman nexusa varmadi");
    assert.ok(base.hp < BASE_MAX_HP, "sizinti nexusun canindan dusmedi");
    assert.ok(diagonal >= 4, `capraz adim yok (${diagonal})`);
  } finally {
    cleanup(room);
  }
});

test("telde nexus ve kenarlar; sag kenar bir dalga once haber veriliyor", async () => {
  const { room, client } = await soloRoom();
  try {
    const first = room.getSnapshot();
    const { col, row } = getNexusFootprint(room.activeMap.rows);
    assert.deepEqual(first.bases, [{ ownerId: TEAM_BASE_OWNER_ID, col, row, hp: BASE_MAX_HP, maxHp: BASE_MAX_HP }]);
    assert.deepEqual([first.team.edges, first.team.newEdges], [[0], [0]]);
    assert.equal(first.team.health, BASE_MAX_HP);
    assert.equal(first.team.maxHealth, BASE_MAX_HP);
    send(room, client, "wave:continue");
    const edgesAt = (wave) => { room.wave = wave; room.planWaveSpawns(room.waveStep); const { edges, newEdges } = room.getSnapshot().team; return [edges, newEdges]; };
    assert.deepEqual(edgesAt(3), [[0], undefined]);
    assert.deepEqual(edgesAt(4), [[0], [1]], "4. dalgada sag kenar haberi yok");
    assert.deepEqual(edgesAt(5), [[0, 1], undefined]);
  } finally {
    cleanup(room);
  }
});

test("ekip: tek nexus, can ortak; iyilestiren herkesi iyilestiriyor, dusunce herkes kaybediyor", async () => {
  const { room, clients } = await coopRoom();
  try {
    assert.equal(room.bases.size, 1);
    const base = room.bases.get(TEAM_BASE_OWNER_ID);
    assert.equal(room.getSnapshot().team.maxHealth, BASE_MAX_HP);
    base.hp = 50;
    room.useSecondSkill("healer", "p2");
    assert.equal(base.hp, 64);
    for (const client of clients) send(room, client, "wave:continue");
    assert.equal(room.setupPhase, false, "dalga baslamadi");
    const leak = () => {
      room.spawnEnemy();
      const enemy = [...room.enemies.values()].at(-1);
      Object.assign(enemy, { type: "grunt", movementKind: "ground" });
      leakInto(room, enemy, base);
    };
    leak();
    assert.ok(base.hp < 64 && !base.destroyed);
    // Arkadasi ayrilsa da nexus ayakta: mac suruyor.
    await room.onLeave(clients[1], true);
    assert.equal(room.matchResult, undefined);
    base.hp = 1;
    leak();
    assert.equal(base.destroyed, true);
    assert.equal(room.matchResult, "defeat");
  } finally {
    cleanup(room);
  }
});

test("karsi atak us duzeninde dalganin acik kenarlarindan giriyor; capraz kenarin kosesinden; yukari yollar dogru", () => {
  const inward = { 0: "down", 1: "left", 2: "up", 3: "right" };
  const corners = { 0: ["downRight", "downLeft"], 1: ["downLeft"], 2: ["upRight", "upLeft"], 3: ["downRight", "upRight"] };
  const cols = 16;
  const rows = 24;
  let seen = 0;
  const travels = new Set();
  for (let seed = 1; seed <= 300; seed += 1) {
    const edges = seed % 2 === 0 ? getWaveEdges(12) : [2, 3];
    const random = createSpecialRandom(seed, 12);
    const plan = planCounterSurges({ stage: 4, wave: 12, spawnCount: 40, cols, rows, random, edges });
    for (const surge of plan) {
      seen += 1;
      travels.add(surge.travel);
      const route = COUNTER_SURGE_KIND_TABLE[surge.kind].route;
      const allowed = route === "diagonal" ? edges.flatMap((edge) => corners[edge]) : edges.map((edge) => inward[edge]);
      assert.ok(allowed.includes(surge.travel), `tohum ${seed}: ${surge.kind} ${surge.travel} acik kenarlardan (${edges}) degil`);
      const axis = getCounterSurgeTravelAxis(surge.travel);
      if (axis !== "diagonal") {
        const across = axis === "rows" ? rows : cols;
        assert.ok(surge.lane >= 0 && surge.lane + surge.width <= across, `tohum ${seed}: serit haritadan tasiyor`);
      }
    }
  }
  assert.ok(seen > 200, `${seen} serit`);
  assert.ok(travels.has("up") && travels.has("left") && travels.has("right"), `yollar: ${[...travels]}`);

  // Geometri: alttan yukari ve alt koselerden capraz.
  const origin = { x: 10, y: 20 };
  const grid = 34;
  const up = getCounterSurgeGeometry("up", 3, 2, origin, grid, cols, rows);
  assert.deepEqual([up.dirX, up.dirY, up.originY, up.length], [0, -1, origin.y + rows * grid, rows * grid]);
  assert.equal(up.originX, origin.x + 3 * grid + grid);
  const upRight = getCounterSurgeGeometry("upRight", 0, 3, origin, grid, cols, rows);
  assert.ok(upRight.dirX > 0 && upRight.dirY < 0);
  assert.equal(upRight.originX, origin.x);
  assert.equal(upRight.originY, origin.y + rows * grid);
  const upLeft = getCounterSurgeGeometry("upLeft", 0, 3, origin, grid, cols, rows);
  assert.ok(upLeft.dirX < 0 && upLeft.dirY < 0);
  assert.equal(upLeft.originX, origin.x + cols * grid);

  // Tel kodlari: sekiz yol gidip donuyor; bilinmeyen kod eski serit (asagi).
  for (const [travel, code] of Object.entries(COUNTER_SURGE_TRAVEL_CODES)) assert.equal(decodeCounterSurgeTravel(code), travel);
  assert.equal(decodeCounterSurgeTravel(99), "down");
});

test("kazici us duzeninde ussune dogru kaziyor ve hicbir ussun dibinde cikmiyor; katlanma ussun dibine sicramiyor", () => {
  const goal = { colMin: 7, colMax: 8, rowMin: 11, rowMax: 12 };
  const other = { colMin: 2, colMax: 3, rowMin: 4, rowMax: 5 };
  const distance = (rect, col, row) => Math.max(rect.colMin - col, 0, col - rect.colMax) + Math.max(rect.rowMin - row, 0, row - rect.rowMax);
  for (const start of [{ col: 0, row: 0 }, { col: 15, row: 23 }, { col: 0, row: 12 }, { col: 15, row: 5 }, { col: 7, row: 1 }]) {
    let seed = start.col * 31 + start.row + 1;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const cell = pickBurrowEmergenceToward({ col: start.col, row: start.row, goal, avoid: [goal, other], cols: 16, rows: 24, random, isFree: () => true });
      assert.ok(cell, `${start.col},${start.row}: cikis yok`);
      assert.ok(cell.col >= 1 && cell.col <= 14 && cell.row >= 1 && cell.row <= 22, "kenar payi");
      assert.ok(distance(goal, cell.col, cell.row) > BUG_BURROWER.nexusClearRows, "ussun dibinde cikti");
      assert.ok(distance(other, cell.col, cell.row) > BUG_BURROWER.nexusClearRows, "oteki ussun dibinde cikti");
      if (distance(goal, start.col, start.row) > BUG_BURROWER.emergeMaxRows + 4) {
        assert.ok(distance(goal, cell.col, cell.row) < distance(goal, start.col, start.row), `${start.col},${start.row}: usse yaklasmadi`);
      }
    }
  }
  // Katlanma: hedef ussun dibindeyse kisaltiyor; hic olmuyorsa yok.
  const clear = (col, row) => distance(goal, col, row) > FOURTH_FOLD_JUMP.nexusClearRows;
  const jump = pickFoldDestination({ col: 7, row: 6, dc: 0, dr: 1, cols: 16, rows: 24, isFree: () => true, crossesShield: () => false, isClear: clear });
  assert.deepEqual(jump, { col: 7, row: 9 });
  // (7,8)'den: 3 ve 2 hucre ussun icine/dibine dusuyor, 1 hucre (7,9) uygun: kisaltiyor.
  const short = pickFoldDestination({ col: 7, row: 8, dc: 0, dr: 1, cols: 16, rows: 24, isFree: () => true, crossesShield: () => false, isClear: clear });
  assert.deepEqual(short, { col: 7, row: 9 });
  // (7,9)'dan: uc aday da ussun icinde ya da dibinde: sicrama yok.
  const none = pickFoldDestination({ col: 7, row: 9, dc: 0, dr: 1, cols: 16, rows: 24, isFree: () => true, crossesShield: () => false, isClear: clear });
  assert.equal(none, undefined, "ussun dibine sicradi");
});

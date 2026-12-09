/**
 * Us duzeni (gercek oda).
 *
 * Oyuncu mac basinda kendi ussunu kuruyor; dusmanlar dalganin acik
 * kenarlarindan dogup en yakin ayakta usse yuruyor ve icine girince o ussun
 * canindan payini alip kayboluyor. Ussu dusen oyuncu eleniyor, mac kalanlarla
 * suruyor; hepsi dusunce yenilgi. Kurallarin saf parcasi `packages/shared/src/base`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import "./helpers/match-room-harness.mjs";
import {
  BASE_MAX_HP,
  BASE_PROTOCOL,
  BUG_BURROWER,
  COUNTER_SURGE_KIND_TABLE,
  COUNTER_SURGE_TRAVEL_CODES,
  FOURTH_FOLD_JUMP,
  createSpecialRandom,
  decodeCounterSurgeTravel,
  findDefaultBaseFootprint,
  getBasePlacementIssue,
  getCounterSurgeGeometry,
  getCounterSurgeTravelAxis,
  pickBurrowEmergenceToward,
  pickFoldDestination,
  planCounterSurges,
  getBaseCenter,
  getBaseEdgeMargin,
  getBaseRect,
  getCellEdges,
  getMapGridSize,
  getMapOrigin,
  getNewWaveEdges,
  getRunMapKey,
  getStageEdgeOrder,
  getWaveEdgeCount,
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

/** Solo oda: varsayilan ussu bilen istemci; `legacy` eski istemci (`bases` secenegi yok). */
async function soloRoom({ legacy = false, characterId = "warrior" } = {}) {
  const room = new MatchRoom();
  room.roomId = `us-solo-${roomCounter += 1}`;
  room.setSimulationInterval = () => {};
  const broadcasts = [];
  room.broadcast = (type, payload) => broadcasts.push({ type, payload });
  room.allowReconnection = () => Promise.reject(new Error("yok"));
  await room.onCreate({ roomName: "Us", mapScale: 1, autoStart: true });
  const client = fakeClient("solo");
  room.clients.push(client);
  room.onJoin(client, { playerName: "solo", characterId, autoStart: true, ...(legacy ? {} : { bases: BASE_PROTOCOL }) });
  assert.equal(room.gameStarted, true);
  return { room, client, broadcasts };
}

/** Lobiden baslayan iki kisilik oda, ikisi de ussu biliyor. */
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
    room.onJoin(client, { playerName: client.sessionId, characterId, bases: BASE_PROTOCOL });
    return client;
  });
  for (const client of clients) send(room, client, "lobby:setReady", { ready: true });
  send(room, clients[0], "lobby:start");
  assert.equal(room.gameStarted, true);
  return { room, clients, broadcasts };
}

/** Izgara kosesinin dunya noktasi (us bu noktayi ortaliyor). */
function vertex(room, col, row) {
  const gridSize = getMapGridSize(room.activeMap);
  const origin = getMapOrigin(room.activeMap);
  return { x: origin.x + col * gridSize, y: origin.y + row * gridSize };
}

/** Hedefe en yakin, odanin kendi kuralina gore kurulabilen kose. */
function freeVertex(room, ownerId, target) {
  for (let radius = 0; radius < 12; radius += 1) {
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
        const col = target.col + dc;
        const row = target.row + dr;
        if (room.getBasePlacementIssueFor({ col: col - 1, row: row - 1 }, ownerId) === undefined) return { col, row };
      }
    }
  }
  throw new Error("kurulabilir kose yok");
}

const rejections = (client) => client.sent.filter((entry) => entry.type === "base:rejected").map((entry) => entry.payload.reason);

/** Dusmani ussunun ortasina koyup bir tik yurutur: sizinti. */
function leakInto(room, enemy, base) {
  const centre = getBaseCenter(base, getMapGridSize(room.activeMap), getMapOrigin(room.activeMap));
  enemy.x = centre.x;
  enemy.y = centre.y;
  room.updateEnemies(0.016);
}

test("kenar plani: 1-4 tek, 5-9 iki, 10-14 uc, 15'ten sonra dort kenar; acilan kapanmiyor, tohumdan", () => {
  const counts = Array.from({ length: 20 }, (_, index) => getWaveEdgeCount(index + 1));
  assert.deepEqual(counts, [1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4]);
  for (const seed of [1, 77, 123456789]) {
    for (const stage of [1, 3, 5]) {
      const order = getStageEdgeOrder(seed, stage);
      assert.deepEqual([...order].sort(), [0, 1, 2, 3], "dort farkli kenar");
      assert.deepEqual(getStageEdgeOrder(seed, stage), order, "ayni tohum ayni sira");
      for (let wave = 1; wave <= 20; wave += 1) {
        const edges = getWaveEdges(seed, stage, wave);
        assert.deepEqual(edges, order.slice(0, counts[wave - 1]));
        const opened = getNewWaveEdges(seed, stage, wave);
        const previous = wave > 1 ? getWaveEdges(seed, stage, wave - 1) : [];
        assert.deepEqual(opened, edges.filter((edge) => !previous.includes(edge)), `${wave}. dalganin yeni kenari`);
      }
    }
  }
  // Tohum gercekten karistiriyor: ilk kenar her tohumda ayni degil.
  const firsts = new Set(Array.from({ length: 40 }, (_, seed) => getStageEdgeOrder(seed, 1)[0]));
  assert.ok(firsts.size >= 3, `ilk kenar ${[...firsts]}`);
});

test("rekor anahtari us duzeninin: base@2 ve base@4", () => {
  assert.deepEqual([1, 2].map((scale) => getRunMapKey(scale)), ["base@2", "base@4"]);
});

test("us kurma: en yakin koseye oturuyor; kenar payi, dolu kare ve baska us reddediliyor; ilk dalgadan sonra tasinmiyor", async () => {
  const { room, client } = await soloRoom();
  try {
    assert.equal(room.bases.size, 0, "ussu bilen istemcinin ussunu sunucu kurdu");
    const { cols, rows } = room.activeMap;
    const margin = getBaseEdgeMargin(cols, rows);
    assert.equal(margin, 4, "1x arenada kenar payi");
    const gridSize = getMapGridSize(room.activeMap);

    // Kenara cok yakin: sol kenardan 2 kare.
    send(room, client, "base:place", vertex(room, 2, 12));
    assert.deepEqual(rejections(client), ["edge"]);
    assert.equal(room.bases.size, 0);

    // Ortaya yakin uygun kose; dokunus kosenin biraz yaninda, en yakin koseye oturuyor.
    const spot = freeVertex(room, "solo", { col: 8, row: 12 });
    const point = vertex(room, spot.col, spot.row);
    send(room, client, "base:place", { x: point.x + gridSize * 0.3, y: point.y - gridSize * 0.4 });
    const base = room.bases.get("solo");
    assert.ok(base, "us kurulmadi");
    assert.deepEqual({ col: base.col, row: base.row }, { col: spot.col - 1, row: spot.row - 1 });
    assert.equal(base.hp, BASE_MAX_HP);
    assert.equal(base.auto, undefined);

    // Ussun karesine kule kurulmuyor; hemen yanina kuruluyor.
    const inside = gridToWorld(base.col, base.row, room.activeMap);
    assert.equal(room.canPlaceTower(inside.x, inside.y, "warrior-1", "horizontal"), false, "ussun ustune kule");

    // Yapi olan kareye us tasinmiyor.
    const towerSpot = freeVertex(room, "solo", { col: spot.col + 4, row: spot.row });
    const towerAt = gridToWorld(towerSpot.col - 1, towerSpot.row - 1, room.activeMap);
    room.placeTower(client, { x: towerAt.x, y: towerAt.y, definitionId: "warrior-1" });
    assert.ok([...room.towers.values()].some((tower) => tower.x === towerAt.x && tower.y === towerAt.y), "kule kurulamadi");
    send(room, client, "base:place", vertex(room, towerSpot.col, towerSpot.row));
    assert.equal(rejections(client).at(-1), "blocked");
    assert.deepEqual({ col: room.bases.get("solo").col, row: room.bases.get("solo").row }, { col: spot.col - 1, row: spot.row - 1 }, "us yapinin ustune tasindi");

    // Ilk dalgadan once tasinabiliyor.
    const moved = freeVertex(room, "solo", { col: spot.col - 3, row: spot.row + 3 });
    send(room, client, "base:place", vertex(room, moved.col, moved.row));
    assert.deepEqual({ col: room.bases.get("solo").col, row: room.bases.get("solo").row }, { col: moved.col - 1, row: moved.row - 1 });

    // Dalga basladi: artik tasinmiyor.
    send(room, client, "wave:continue");
    assert.equal(room.setupPhase, false, "dalga baslamadi");
    const again = freeVertex(room, "solo", { col: moved.col + 3, row: moved.row - 3 });
    send(room, client, "base:place", vertex(room, again.col, again.row));
    assert.equal(rejections(client).at(-1), "locked");
    assert.deepEqual({ col: room.bases.get("solo").col, row: room.bases.get("solo").row }, { col: moved.col - 1, row: moved.row - 1 });
  } finally {
    cleanup(room);
  }
});

test("eski istemci ussunu kuramiyor: sunucu mac baslarken kuruyor (kenarlardan uzak, dugumsuz)", async () => {
  const { room } = await soloRoom({ legacy: true });
  try {
    const base = room.bases.get("solo");
    assert.ok(base, "eski istemcinin ussu kurulmadi");
    assert.equal(base.auto, true);
    assert.equal(room.getBasePlacementIssueFor(base, "solo"), undefined, "sunucunun kurdugu us kurala uymuyor");
    // Ekip ussuyle iniyor: isciler ussun dibinde.
    room.ensureLogisticsWorkers();
    const workers = [...room.drones.values()].filter((drone) => drone.id.startsWith("logistics-solo-"));
    assert.ok(workers.length >= 4, `${workers.length} isci`);
    const centre = getBaseCenter(base, getMapGridSize(room.activeMap), getMapOrigin(room.activeMap));
    for (const worker of workers) {
      assert.ok(Math.hypot(worker.x - centre.x, worker.y - centre.y) <= getMapGridSize(room.activeMap) * 2.5, `${worker.id} ussun dibinde degil`);
    }
  } finally {
    cleanup(room);
  }
});

test("ussunu kurmadan hazir diyen oyuncunun ussunu sunucu kuruyor; dalga ussuz baslamiyor", async () => {
  const { room, client } = await soloRoom();
  try {
    assert.equal(room.bases.size, 0);
    send(room, client, "wave:continue");
    const base = room.bases.get("solo");
    assert.ok(base, "hazir diyen oyuncunun ussu kurulmadi");
    assert.equal(base.auto, true);
    assert.equal(room.setupPhase, false);
  } finally {
    cleanup(room);
  }
});

test("dogumlar yalnizca dalganin acik kenarlarindan; dusman ussune bakarak doguyor ve ona yuruyor", async () => {
  const { room, client } = await soloRoom();
  try {
    const spot = freeVertex(room, "solo", { col: 8, row: 12 });
    send(room, client, "base:place", vertex(room, spot.col, spot.row));
    // Sizintilar dogum sayilirken maci bitirmesin.
    room.bases.get("solo").hp = 1e9;
    // 10. dalga: uc kenar acik.
    room.wave = 10;
    room.planWaveSpawns(10);
    const edges = room.getCurrentWaveEdges();
    assert.equal(edges.length, 3);
    const spawned = [];
    const spawn = room.spawnEnemy.bind(room);
    room.spawnEnemy = (...args) => {
      const before = new Set(room.enemies.keys());
      spawn(...args);
      for (const [id, enemy] of room.enemies) {
        if (!before.has(id)) spawned.push({ id, x: enemy.x, y: enemy.y, target: enemy.targetBaseOwnerId, hx: enemy.body.headingX, hy: enemy.body.headingY });
      }
    };
    send(room, client, "wave:continue");
    for (let step = 0; step < 60 * 40 && spawned.length < 24 && !room.matchResult; step += 1) room.update(1000 / 60);
    assert.ok(spawned.length >= 24, `${spawned.length} dogum`);
    const base = room.bases.get("solo");
    const centre = getBaseCenter(base, getMapGridSize(room.activeMap), getMapOrigin(room.activeMap));
    const seen = new Set();
    for (const entry of spawned) {
      const cell = worldToGrid(entry.x, entry.y, room.activeMap);
      const cellEdges = getCellEdges(cell.col, cell.row, room.activeMap.cols, room.activeMap.rows);
      const used = cellEdges.filter((edge) => edges.includes(edge));
      assert.ok(used.length > 0, `${entry.id} (${cell.col},${cell.row}) acik kenarda dogmadi (acik: ${edges})`);
      for (const edge of used) seen.add(edge);
      assert.equal(entry.target, "solo");
      const length = Math.hypot(centre.x - entry.x, centre.y - entry.y);
      const dot = (entry.hx * (centre.x - entry.x) + entry.hy * (centre.y - entry.y)) / length;
      assert.ok(dot > 0.999, `${entry.id} ussune bakmiyor`);
    }
    assert.deepEqual([...seen].sort(), [...edges].sort(), "acik kenarlarin hepsi kullanilmadi");
  } finally {
    cleanup(room);
  }
});

test("acik arenada kara dusmani ussune capraz yuruyup sizar; can ussun canindan", async () => {
  const { room, client } = await soloRoom();
  try {
    const spot = freeVertex(room, "solo", { col: 8, row: 12 });
    send(room, client, "base:place", vertex(room, spot.col, spot.row));
    room.resourceNodesSolid = false;
    room.spawnEnemy();
    const enemy = [...room.enemies.values()].at(-1);
    Object.assign(enemy, { type: "grunt", movementKind: "ground", speed: 120 });
    const corner = gridToWorld(0, 0, room.activeMap);
    enemy.x = corner.x;
    enemy.y = corner.y;
    room.syncEnemyBody?.(enemy);
    const base = room.bases.get("solo");
    const before = base.hp;
    let diagonal = 0;
    let previous = worldToGrid(enemy.x, enemy.y, room.activeMap);
    for (let step = 0; step < 4000 && room.enemies.has(enemy.id); step += 1) {
      room.updateEnemies(0.02);
      const cell = worldToGrid(enemy.x, enemy.y, room.activeMap);
      if (cell.col !== previous.col && cell.row !== previous.row) diagonal += 1;
      previous = cell;
    }
    assert.equal(room.enemies.has(enemy.id), false, "dusman ussune varmadi");
    assert.ok(base.hp < before, "sizinti ussun canindan dusmedi");
    assert.equal(room.teamHealth, 100, "eski takim cani kullanildi");
    assert.ok(diagonal >= 4, `capraz adim yok (${diagonal})`);
  } finally {
    cleanup(room);
  }
});

test("telde usler ve dalganin kenarlari", async () => {
  const { room, client } = await soloRoom();
  try {
    assert.equal(room.getSnapshot().bases, undefined, "us yokken anahtar var");
    const spot = freeVertex(room, "solo", { col: 8, row: 12 });
    send(room, client, "base:place", vertex(room, spot.col, spot.row));
    const snapshot = room.getSnapshot();
    assert.deepEqual(snapshot.bases, [{ ownerId: "solo", col: spot.col - 1, row: spot.row - 1, hp: BASE_MAX_HP, maxHp: BASE_MAX_HP }]);
    assert.deepEqual(snapshot.team.edges, room.getCurrentWaveEdges());
    // 1. dalga: tek kenar ve ilk kez aciliyor.
    assert.equal(snapshot.team.edges.length, 1);
    assert.deepEqual(snapshot.team.newEdges, snapshot.team.edges);
    assert.equal(snapshot.team.health, BASE_MAX_HP);
    assert.equal(snapshot.team.maxHealth, BASE_MAX_HP);
  } finally {
    cleanup(room);
  }
});

test("ekip: herkes kendi ussunu kuruyor, usler birbirine yapismiyor; dusen ussun sahibi eleniyor, dusmanlar oteki usse donuyor, hepsi dusunce yenilgi", async () => {
  const { room, clients, broadcasts } = await coopRoom();
  const [first, second] = clients;
  try {
    assert.equal(room.bases.size, 0);
    const a = freeVertex(room, "p1", { col: 5, row: 8 });
    send(room, first, "base:place", vertex(room, a.col, a.row));
    const baseA = room.bases.get("p1");
    assert.ok(baseA);
    // Baska ussun ustune (ya da dibine) ikinci us olmuyor. Ayni kose: kareleri
    // dugumsuz oldugu kesin (A oraya kuruldu), sebep yalnizca oteki us.
    send(room, second, "base:place", vertex(room, a.col, a.row));
    assert.equal(rejections(second).at(-1), "base");
    assert.equal(room.bases.has("p2"), false);
    const b = freeVertex(room, "p2", { col: 11, row: 16 });
    send(room, second, "base:place", vertex(room, b.col, b.row));
    const baseB = room.bases.get("p2");
    assert.ok(baseB);

    // Her oyuncunun cani kendi ussunde; telde takimin cani toplam.
    assert.equal(room.getSnapshot().team.maxHealth, 2 * BASE_MAX_HP);
    send(room, first, "wave:continue");
    send(room, second, "wave:continue");
    assert.equal(room.setupPhase, false, "dalga baslamadi");

    room.spawnEnemy();
    const hitter = [...room.enemies.values()].at(-1);
    Object.assign(hitter, { type: "grunt", movementKind: "ground" });
    leakInto(room, hitter, baseA);
    assert.ok(baseA.hp < BASE_MAX_HP, "A'nin cani dusmedi");
    assert.equal(baseB.hp, BASE_MAX_HP, "B'nin cani da dustu");

    // A'ya yuruyen bir dusman; A dusunce B'ye donuyor.
    room.spawnEnemy();
    const walker = [...room.enemies.values()].at(-1);
    walker.targetBaseOwnerId = "p1";
    baseA.hp = 1;
    room.spawnEnemy();
    const finisher = [...room.enemies.values()].at(-1);
    Object.assign(finisher, { type: "grunt", movementKind: "ground" });
    leakInto(room, finisher, baseA);
    assert.equal(baseA.destroyed, true, "A dusmedi");
    assert.ok(broadcasts.some((entry) => entry.type === "base:destroyed" && entry.payload.ownerId === "p1"), "dusus yayinlanmadi");
    assert.equal(room.isPlayerEliminated("p1"), true);
    assert.equal(room.matchResult, undefined, "tek us dustu, mac bitti");
    assert.equal(room.getEnemyTargetBase(walker), baseB, "A'ya yuruyen dusman B'ye donmedi");

    // Elenen oyuncunun mac komutu islemiyor.
    const towersBefore = room.towers.size;
    const free = freeVertex(room, "p2", { col: 8, row: 4 });
    const at = gridToWorld(free.col - 1, free.row - 1, room.activeMap);
    send(room, first, "placeTower", { x: at.x, y: at.y, definitionId: "warrior-1" });
    assert.equal(room.towers.size, towersBefore, "elenen oyuncu kule kurdu");

    // B de duserse yenilgi.
    baseB.hp = 1;
    room.spawnEnemy();
    const last = [...room.enemies.values()].at(-1);
    Object.assign(last, { type: "grunt", movementKind: "ground" });
    leakInto(room, last, baseB);
    assert.equal(baseB.destroyed, true);
    assert.equal(room.matchResult, "defeat");
  } finally {
    cleanup(room);
  }
});

test("can etkileri kullananin ussune: sifaci becerisi yalnizca kendi ussunu iyilestiriyor", async () => {
  const { room, clients } = await coopRoom();
  try {
    send(room, clients[0], "base:place", (() => { const v = freeVertex(room, "p1", { col: 5, row: 8 }); return vertex(room, v.col, v.row); })());
    send(room, clients[1], "base:place", (() => { const v = freeVertex(room, "p2", { col: 11, row: 16 }); return vertex(room, v.col, v.row); })());
    const baseA = room.bases.get("p1");
    const baseB = room.bases.get("p2");
    baseA.hp = 50;
    baseB.hp = 50;
    room.useSecondSkill("healer", "p2");
    assert.equal(baseA.hp, 50, "baskasinin ussu iyilesti");
    assert.equal(baseB.hp, 64);
  } finally {
    cleanup(room);
  }
});

test("kenar payi uslerin dikdortgeninde: 2x arenada 6 kare", async () => {
  const rect = getBaseRect({ col: 6, row: 6 });
  assert.deepEqual(rect, { colMin: 6, colMax: 7, rowMin: 6, rowMax: 7 });
  assert.equal(getBaseEdgeMargin(24, 36), 6);
  assert.equal(getBaseEdgeMargin(16, 24), 4);
});

test("karsi atak us duzeninde dalganin acik kenarlarindan giriyor; capraz kenarin kosesinden; yukari yollar dogru", () => {
  const inward = { 0: "down", 1: "left", 2: "up", 3: "right" };
  const corners = { 0: ["downRight", "downLeft"], 1: ["downLeft", "upLeft"], 2: ["upRight", "upLeft"], 3: ["downRight", "upRight"] };
  const cols = 16;
  const rows = 24;
  let seen = 0;
  const travels = new Set();
  for (let seed = 1; seed <= 300; seed += 1) {
    const edges = getWaveEdges(seed, 4, 12);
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

test("sunucunun son care yerlesimi yalnizca kenar payini gevsetiyor: dolu kareye ve baska ussun dibine kurmuyor", () => {
  // 12x12 harita, ortadaki her kare dolu: kenar payi icinde yer yok.
  const blocked = (col, row) => col >= 3 && col <= 8 && row >= 3 && row <= 8;
  const others = [{ col: 0, row: 0 }];
  const spot = findDefaultBaseFootprint({ cols: 12, rows: 12, isCellBlocked: blocked, others });
  assert.ok(spot, "son care yer bulunamadi");
  assert.equal(getBasePlacementIssue(spot, { cols: 12, rows: 12, isCellBlocked: blocked, others, margin: 0 }), undefined, "dolu kareye ya da oteki ussun dibine kuruldu");
});

test("ekip: bagli herkes elenince ayrilmis oyuncunun ussu ayakta olsa da yenilgi; elenmis yuvayi yeni gelen devralmiyor", async () => {
  const { room, clients } = await coopRoom();
  const [first, second] = clients;
  try {
    send(room, first, "base:place", (() => { const v = freeVertex(room, "p1", { col: 5, row: 8 }); return vertex(room, v.col, v.row); })());
    send(room, second, "base:place", (() => { const v = freeVertex(room, "p2", { col: 11, row: 16 }); return vertex(room, v.col, v.row); })());
    send(room, first, "wave:continue");
    send(room, second, "wave:continue");
    // B menuye dondu (yeniden baglanma yok): ussu ve kuleleri sahada kaliyor.
    await room.onLeave(second, true);
    assert.equal(room.matchResult, undefined, "A ayaktayken mac bitti");
    assert.equal(room.bases.get("p2").destroyed, false);
    // A'nin ussu dustu: oynayan kimse kalmadi.
    room.bases.get("p1").hp = 1;
    room.spawnEnemy();
    const enemy = [...room.enemies.values()].at(-1);
    Object.assign(enemy, { type: "grunt", movementKind: "ground" });
    leakInto(room, enemy, room.bases.get("p1"));
    assert.equal(room.bases.get("p1").destroyed, true);
    assert.equal(room.matchResult, "defeat", "kimse oynamiyorken mac surdu");
  } finally {
    cleanup(room);
  }

  const second_ = await coopRoom();
  try {
    const { room: other, clients: [a, b] } = second_;
    send(other, a, "base:place", (() => { const v = freeVertex(other, "p1", { col: 5, row: 8 }); return vertex(other, v.col, v.row); })());
    send(other, b, "base:place", (() => { const v = freeVertex(other, "p2", { col: 11, row: 16 }); return vertex(other, v.col, v.row); })());
    send(other, a, "wave:continue");
    send(other, b, "wave:continue");
    // A elendi ve cikti; B oynuyor.
    other.bases.get("p1").hp = 1;
    other.spawnEnemy();
    const enemy = [...other.enemies.values()].at(-1);
    Object.assign(enemy, { type: "grunt", movementKind: "ground" });
    leakInto(other, enemy, other.bases.get("p1"));
    await other.onLeave(a, true);
    assert.equal(other.matchResult, undefined);
    // Yeni gelen elenmis yuvayi almiyor: kendi koltugu ve kendi ussu.
    const newcomer = fakeClient("p3");
    other.clients.push(newcomer);
    other.onJoin(newcomer, { playerName: "p3", characterId: "mage" });
    assert.ok(other.state.players.has("p3"), "yeni gelen kendi koltugunu almadi");
    assert.equal(other.isPlayerEliminated("p3"), false);
    assert.ok(other.bases.get("p3") && !other.bases.get("p3").destroyed, "eski istemciye us kurulmadi");
    assert.equal(other.bases.get("p1").destroyed, true, "elenmis yuva devredildi");
  } finally {
    cleanup(second_.room);
  }
});

/**
 * Kartla haritaya konan kareler: Bariyer kara dusmanini durduruyor (dolasiyor),
 * ussu kapatamiyor, ustune kule kurulmuyor; ikisi de istemciye gidip ciziliyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import "./helpers/match-room-harness.mjs";
import { BASE_PROTOCOL, getMapGridSize, gridToWorld, normalizeMapData, worldToGrid } from "../packages/shared/dist/index.js";
import { createRecorder, importWebModule } from "./helpers/web-module.mjs";

MatchRoom.maxConcurrentRooms = 1000;
const tiles = await importWebModule("apps/web/src/vfx/card-tiles.ts");

/** Us (7..8, 11..12); kaynak dugumleri kapali ki dizilim zari karismasin. */
async function oda() {
  const room = new MatchRoom();
  room.roomId = `kare-${Math.random().toString(36).slice(2)}`;
  room.setSimulationInterval = () => {};
  const maps = [];
  room.broadcast = (type, payload) => { if (type === "match:map") maps.push(structuredClone(payload)); };
  room.allowReconnection = () => Promise.reject(new Error("yok"));
  await room.onCreate({ roomName: "Kare", mapScale: 1, autoStart: true });
  const client = { sessionId: "solo", ref: { bufferedAmount: 0 }, sent: [], send(type, payload) { this.sent.push({ type, payload }); } };
  room.clients.push(client);
  room.onJoin(client, { playerName: "solo", characterId: "warrior", autoStart: true, bases: BASE_PROTOCOL });
  room.resourceNodesSolid = false;
  const corner = gridToWorld(7, 11, room.activeMap);
  const half = getMapGridSize(room.activeMap) / 2;
  room.placeBase(client, { x: corner.x + half, y: corner.y + half });
  assert.equal(room.bases.size, 1);
  room.setupPhase = true;
  const koy = (kind, col, row) => {
    room.cardTileCharges.set("solo", { bariyer: 0, "ziftli-zemin": 0, [kind]: 1 });
    room.placeCardTile(client, { kind, ...gridToWorld(col, row, room.activeMap) });
    return room.cardTileCharges.get("solo")[kind] === 0;
  };
  return { room, client, maps, koy };
}

function yuru(room, col, row) {
  let now = Date.now();
  const real = Date.now;
  Date.now = () => now;
  try {
    room.spawnEnemy();
    const enemy = [...room.enemies.values()].at(-1);
    Object.assign(enemy, {
      type: "grunt", movementKind: "ground", speed: 120, hp: 1e9, maxHp: 1e9, shield: 0, maxShield: 0,
      special: undefined, champion: undefined, raceTrait: undefined, abilities: [], ...gridToWorld(col, row, room.activeMap)
    });
    room.syncEnemyBody?.(enemy);
    const cells = new Set();
    for (let i = 0; i < 6000 && room.enemies.has(enemy.id); i += 1) {
      now += 20;
      room.updateEnemies(0.02);
      const cell = worldToGrid(enemy.x, enemy.y, room.activeMap);
      cells.add(`${cell.col}:${cell.row}`);
    }
    return { cells, reached: !room.enemies.has(enemy.id) };
  } finally {
    Date.now = real;
  }
}

test("Bariyer: kara dusmani kareden gecmiyor, dolasip usse variyor", async () => {
  const { room, koy } = await oda();
  const once = yuru(room, 7, 2);
  assert.ok(once.reached && once.cells.has("7:6"), "bariyersiz yol bu kareden gecmeliydi");
  for (const col of [6, 7, 8]) assert.ok(koy("bariyer", col, 6), `${col}:6 konamadi`);
  const sonra = yuru(room, 7, 2);
  assert.ok(sonra.reached, "usse varamadi");
  for (const col of [6, 7, 8]) assert.equal(sonra.cells.has(`${col}:6`), false, `${col}:6 karesinden gecti`);
});

test("Bariyer ussu tamamen kapatamiyor: son kare reddediliyor, hak duruyor", async () => {
  const { room, client, koy } = await oda();
  const halka = [[7, 10], [8, 10], [7, 13], [8, 13], [6, 11], [6, 12], [9, 11]];
  for (const [col, row] of halka) assert.ok(koy("bariyer", col, row), `${col}:${row}`);
  client.sent.length = 0;
  assert.equal(koy("bariyer", 9, 12), false);
  assert.ok(client.sent.some(({ type, payload }) => type === "placement:rejected" && payload.key === "placement.barrierSeals"), JSON.stringify(client.sent));
  assert.ok(client.sent.some(({ type }) => type === "card:tile-required"), "yer yeniden istenmedi");
  assert.equal(yuru(room, 2, 2).reached, true, "acik kalan kapidan giremedi");
});

test("Bariyer kristalin cevresini kapatamiyor, kenar sutununa konmuyor; ziplayan dusman ustune inmiyor", async () => {
  const { room, koy } = await oda();
  room.resourceNodesSolid = true;
  room.getResourceNodeCellIndexes = () => new Set([5 * room.activeMap.cols + 3]);
  for (const [col, row] of [[3, 4], [2, 5], [4, 5]]) assert.ok(koy("bariyer", col, row), `${col}:${row}`);
  assert.equal(koy("bariyer", 3, 6), false, "kristalin son kenari kapandi");
  assert.equal(koy("bariyer", 3, 5), false, "kristalin ustune kondu");
  assert.equal(room.isRaceLandingFree(3, 4), false);
  assert.equal(room.isRaceLandingFree(3, 5), false);
  assert.equal(room.isRaceLandingFree(3, 6), true);
  // Us kurulmadan once de (yaratici mod) kenar dogum yeri.
  room.bases.clear();
  assert.equal(koy("bariyer", 0, 5), false);
});

test("Bariyerin ustune kule kurulmuyor; ziftin ustune kuruluyor", async () => {
  const { room, koy } = await oda();
  const kur = (col, row) => { const point = gridToWorld(col, row, room.activeMap); return room.canPlaceTower(point.x, point.y, "warrior-1"); };
  assert.ok(kur(3, 6) && kur(5, 16));
  koy("bariyer", 3, 6);
  koy("ziftli-zemin", 5, 16);
  assert.equal(kur(3, 6), false);
  assert.equal(kur(5, 16), true);
});

test("konan kareler istemciye gidiyor ve harita dogrulamasindan geciyor", async () => {
  const { maps, koy } = await oda();
  koy("bariyer", 3, 6);
  koy("ziftli-zemin", 5, 16);
  const beklenen = [{ kind: "bariyer", col: 3, row: 6 }, { kind: "ziftli-zemin", col: 5, row: 16 }];
  const map = normalizeMapData(maps.at(-1));
  assert.deepEqual(map.cardTiles, beklenen);
  assert.equal("cardTiles" in normalizeMapData({ ...map, cardTiles: [{ kind: "x", col: 1, row: 1 }, { kind: "bariyer", col: 99, row: 0 }] }), false);
  assert.notEqual(tiles.getCardTileRenderKey(map), tiles.getCardTileRenderKey(normalizeMapData(maps[0])));
  assert.equal(tiles.isBarrierCell(map, 3, 6), true);
  assert.equal(tiles.isBarrierCell(map, 5, 16), false);
});

test("eski kayit: haritada adi yazili olmayan bariyer ve zift geri geliyor", async () => {
  const { room, koy } = await oda();
  koy("bariyer", 3, 6);
  koy("ziftli-zemin", 5, 16);
  delete room.activeMap.cardTiles;
  room.barrierCells = new Set();
  room.migrateLegacyLoadout();
  assert.deepEqual(room.activeMap.cardTiles, [{ kind: "bariyer", col: 3, row: 6 }, { kind: "ziftli-zemin", col: 5, row: 16 }]);
  assert.equal(room.isSolidCell(3, 6), true);
});

test("cizim: kare basina tek resim, sekil karenin icinde ve hareketsiz", () => {
  const map = { cardTiles: [{ kind: "bariyer", col: 2, row: 3 }, { kind: "bariyer", col: 4, row: 3 }, { kind: "ziftli-zemin", col: 5, row: 5 }] };
  const cizilen = [];
  const basilan = [];
  const seen = new Map();
  const stamps = { get(id, half, draw) { if (!seen.has(id)) { const g = createRecorder(); draw(g); cizilen.push(g.calls); seen.set(id, { id, half }); } return seen.get(id); } };
  const layer = { begin() { basilan.length = 0; }, add(stamp, x, y) { basilan.push([stamp.id.split("|")[0], x, y]); } };
  tiles.stampCardTiles(layer, stamps, map, { originX: 10, originY: 20, cellSize: 40 });
  assert.deepEqual(basilan, [["bariyer", 110, 160], ["bariyer", 190, 160], ["ziftli-zemin", 230, 240]]);
  assert.equal(cizilen.length, 2, "ayni sekil iki kez basildi");
  for (let variant = 0; variant < tiles.TAR_VARIANTS; variant += 1) {
    for (const { x, y } of tiles.getTarOutline(40, variant)) assert.ok(Math.hypot(x, y) <= 20, "zift komsu kareye tasiyor");
  }
});

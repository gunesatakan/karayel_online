/**
 * Kosesinden kosesine duvar cercevesi ve "Duvarla çevrele".
 *
 * Sahibin istegi (2026-12-07): duvar cizgisiyle duz cizgi kolay ama bir
 * kulenin cevresine kare cekmek dort ayri hamle istiyordu. Secilen yol iki
 * parca: (1) ayni durakla-sabitle jesti capadan sonra capraz giderse cerceve
 * (capa kenarinin bir ucu bir kose, parmak karsi kose), (2) kule panelinde ve
 * kurulum kutusunda tek dokunusla "Duvarla çevrele".
 *
 * Duvar isciyi de durduruyor (kapi yapilan duvardan isci gecer, dusman
 * gecmez). Kapali cerceve kuleye mermi tasiyan isciyi disarida, ussun
 * iscisini iceride birakmasin diye bir parcasi kapi olarak kuruluyor.
 *
 * Kilitlenen: saf geometri (cevre sirasi, jestin esigi, ayak izinin
 * cevresi, kapi secimi), sunucunun `wall:rect` mesaji (cizgiyle ayni
 * kural ve beden yolu, kapi bayragi, bozuk govde) ve istemci baglantisi.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MESSAGE_RULES, MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import {
  ARENA_SCALES,
  TUTORIAL_TRACKED_MESSAGES,
  WALL_RECT_MIN_RATIO,
  WALL_RECT_MIN_SPAN,
  WALL_RECT_SERVER_MAX_PIECES,
  WALL_TOWER_ID,
  getMapGridSize,
  getMapOrigin,
  getTowerBuildCost,
  getWallRectAround,
  getWallRectFromGesture,
  getWallRectSegments,
  getWallSegmentCenter,
  pickWallGateIndex,
  wallTower
} from "../packages/shared/dist/index.js";

// ----------------------------------------------------------------- saf modul

const board = { cols: 12, rows: 18 };
const geometry = { gridSize: 34, origin: { x: 10, y: 20 }, board };
const h = (col, row) => ({ orientation: "horizontal", col, row });
const v = (col, row) => ({ orientation: "vertical", col, row });
const key = (segment) => `${segment.orientation === "horizontal" ? "h" : "v"}:${segment.col}:${segment.row}`;
const corner = (col, row) => ({ x: geometry.origin.x + col * geometry.gridSize, y: geometry.origin.y + row * geometry.gridSize });
const point = (col, row) => corner(col, row);
const centerOf = (segment) => getWallSegmentCenter(segment, geometry);

test("sabitler: esik 0,75 kare ve ~31 derece; tek mesaj en buyuk arenanin cevresi kadar", () => {
  assert.equal(WALL_RECT_MIN_SPAN, 0.75);
  assert.equal(WALL_RECT_MIN_RATIO, 0.6);
  // Her arenanin tam cevresi tek mesaja sigmali.
  for (const { cols, rows } of Object.values(ARENA_SCALES)) assert.ok(WALL_RECT_SERVER_MAX_PIECES >= 2 * (cols + rows), `${cols}x${rows} cevresi sigmiyor`);
});

test("cevre: 1x1 kare dort kenar, kosesinden baslayip dolasarak; ilk eksen secilebilir", () => {
  assert.deepEqual(getWallRectSegments({ col: 3, row: 4 }, { col: 4, row: 5 }, "horizontal", board), [h(3, 4), v(4, 4), h(3, 5), v(3, 4)]);
  assert.deepEqual(getWallRectSegments({ col: 3, row: 4 }, { col: 4, row: 5 }, "vertical", board), [v(3, 4), h(3, 5), v(4, 4), h(3, 4)]);
});

test("cevre: dikdortgen kapali, tekrarsiz; ters yondeki koseler ayni cerceve", () => {
  const forward = getWallRectSegments({ col: 2, row: 2 }, { col: 4, row: 5 }, "horizontal", board);
  assert.equal(forward.length, 2 * (2 + 3));
  assert.equal(new Set(forward.map(key)).size, forward.length, "ayni kenar iki kez");
  // Her kose iki kenara degiyor: cerceve kapali.
  const degree = new Map();
  for (const segment of forward) {
    const ends = segment.orientation === "horizontal"
      ? [[segment.col, segment.row], [segment.col + 1, segment.row]]
      : [[segment.col, segment.row], [segment.col, segment.row + 1]];
    for (const [col, row] of ends) degree.set(`${col}:${row}`, (degree.get(`${col}:${row}`) ?? 0) + 1);
  }
  assert.ok([...degree.values()].every((count) => count === 2), "cerceve kapali degil");
  const backward = getWallRectSegments({ col: 4, row: 5 }, { col: 2, row: 2 }, "horizontal", board);
  assert.deepEqual(new Set(backward.map(key)), new Set(forward.map(key)));
  // Tahtanin kenarina oturan cerceve de olur (sinir cizgileri).
  assert.equal(getWallRectSegments({ col: 0, row: 0 }, { col: board.cols, row: board.rows }, "horizontal", board).length, 2 * (board.cols + board.rows));
});

test("cevre: tahta disi, sifir genislik ya da kesirli kose bos", () => {
  assert.deepEqual(getWallRectSegments({ col: -1, row: 2 }, { col: 2, row: 4 }, "horizontal", board), []);
  assert.deepEqual(getWallRectSegments({ col: 1, row: 2 }, { col: board.cols + 1, row: 4 }, "horizontal", board), []);
  assert.deepEqual(getWallRectSegments({ col: 3, row: 2 }, { col: 3, row: 6 }, "horizontal", board), []);
  assert.deepEqual(getWallRectSegments({ col: 2, row: 6 }, { col: 5, row: 6 }, "vertical", board), []);
  assert.deepEqual(getWallRectSegments({ col: 2.5, row: 2 }, { col: 4, row: 4 }, "horizontal", board), []);
});

test("jest: ust kenarda sabitleyip kulenin karsi kosesine capraz -> kulenin cercevesi, capa ilk parca", () => {
  const anchor = centerOf(h(3, 4));
  const right = getWallRectFromGesture({ ...geometry, anchor, finger: point(4, 5) });
  assert.ok(right, "capraz jest cerceve acmadi");
  assert.deepEqual([right.from, right.to, right.firstAxis], [{ col: 3, row: 4 }, { col: 4, row: 5 }, "horizontal"]);
  assert.deepEqual(right.segments[0], h(3, 4));
  // Sol alt koseye giden parmak da ayni kareyi cevirir; capa yine ilk parca.
  const left = getWallRectFromGesture({ ...geometry, anchor, finger: point(3, 5) });
  assert.ok(left);
  assert.deepEqual(left.from, { col: 4, row: 4 });
  assert.deepEqual(left.segments[0], h(3, 4));
  assert.deepEqual(new Set(left.segments.map(key)), new Set(right.segments.map(key)));
});

test("jest: duz giden, yana kayan ya da capa kenarindan dik cizgiye inen parmak cizgi kalir", () => {
  const anchor = centerOf(h(3, 4));
  // Yatay cizgi, parmak 0,4 kare asagi kaymis.
  assert.equal(getWallRectFromGesture({ ...geometry, anchor, finger: point(8.5, 4.4) }), undefined);
  // Capa kenarindan asagi: dikey cizgi capa kenarinin ucundaki cizgide (x = 4)
  // ciziliyor. Cizilen cizgiyi izleyen, ortadan inen ya da biraz kayan parmak cizgi.
  for (const x of [3.4, 3.5, 3.6, 3.8, 4, 4.2]) {
    assert.equal(getWallRectFromGesture({ ...geometry, anchor, finger: point(x, 9) }), undefined, `x=${x} cerceve acti`);
  }
  // Iki kare inen kisa dikey cizgi de cizgi (1x2 cerceve jestle yok).
  assert.equal(getWallRectFromGesture({ ...geometry, anchor, finger: point(4, 6) }), undefined);
  // Uzun cizgide birkac derecelik kayma: dikey 15 kare, 0,8 yana; yatay 10 kare, 0,9 asagi.
  assert.equal(getWallRectFromGesture({ ...geometry, anchor: centerOf(v(4, 1)), finger: point(4.8, 16) }), undefined);
  assert.equal(getWallRectFromGesture({ ...geometry, anchor: centerOf(h(1, 4)), finger: point(11, 4.9) }), undefined);
  // Esigin hemen alti cizgi, esik ve ustu cerceve.
  assert.equal(getWallRectFromGesture({ ...geometry, anchor, finger: point(3.74, 4.9) }), undefined);
  const edge = getWallRectFromGesture({ ...geometry, anchor, finger: point(3.75, 4.75) });
  assert.ok(edge);
  assert.deepEqual(edge.to, { col: 4, row: 5 });
  // Kare ve kareye yakin cerceve aciliyor; parmak koseyi biraz kacirsa da.
  assert.ok(getWallRectFromGesture({ ...geometry, anchor, finger: point(3.85, 5.2) }));
  assert.deepEqual(getWallRectFromGesture({ ...geometry, anchor, finger: point(5, 6) })?.to, { col: 5, row: 6 });
  assert.deepEqual(getWallRectFromGesture({ ...geometry, anchor, finger: point(6, 9) })?.to, { col: 6, row: 9 });
});

test("jest: dikey capa kenari; parmak en yakin koseye oturur, tahtaya kirpilir", () => {
  const anchor = centerOf(v(5, 6));
  const rect = getWallRectFromGesture({ ...geometry, anchor, finger: point(7.2, 8.3) });
  assert.ok(rect);
  assert.deepEqual([rect.from, rect.to, rect.firstAxis], [{ col: 5, row: 6 }, { col: 7, row: 8 }, "vertical"]);
  assert.deepEqual(rect.segments[0], v(5, 6));
  const clipped = getWallRectFromGesture({ ...geometry, anchor, finger: point(40, 60) });
  assert.ok(clipped);
  assert.deepEqual(clipped.to, { col: board.cols, row: board.rows });
});

test("ayak izinin cevresi: 1x1 ve 2x2; bos ya da tahta disi yok", () => {
  assert.deepEqual(getWallRectAround([{ col: 2, row: 3 }], board), { from: { col: 2, row: 3 }, to: { col: 3, row: 4 } });
  assert.deepEqual(getWallRectAround([{ col: 5, row: 5 }, { col: 6, row: 5 }, { col: 5, row: 6 }, { col: 6, row: 6 }], board), { from: { col: 5, row: 5 }, to: { col: 7, row: 7 } });
  assert.equal(getWallRectAround([], board), undefined);
  assert.equal(getWallRectAround([{ col: board.cols, row: 2 }], board), undefined);
});

test("kapi: kurulacak parcalardan hedefe en yakini; uygun parca yoksa -1", () => {
  const centers = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }];
  assert.equal(pickWallGateIndex(centers, [true, true, true], { x: 11, y: 0 }), 1);
  assert.equal(pickWallGateIndex(centers, [true, false, true], { x: 11, y: 0 }), 2);
  assert.equal(pickWallGateIndex(centers, [false, false, false], { x: 11, y: 0 }), -1);
});

// -------------------------------------------------------------------- sunucu

MatchRoom.maxConcurrentRooms = 1000;

let roomCounter = 0;
function fakeClient(sessionId) {
  const client = { sessionId, ref: { bufferedAmount: 0 }, sent: [], send(type, payload) { client.sent.push({ type, payload }); } };
  return client;
}

async function realRoom() {
  const room = new MatchRoom();
  room.roomId = `duvar-cercevesi-${roomCounter += 1}`;
  room.setSimulationInterval = () => {};
  room.broadcast = () => {};
  await room.onCreate({ roomName: "Test", mapScale: 1 });
  return room;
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

function handlerOf(room, type) {
  const handler = room.onMessageHandlers[type];
  assert.ok(handler, `${type} kayitli degil`);
  return (client, payload) => handler.callback(client, payload);
}

/** Bedenli oyuncu: parcalar beden gectikce kuruluyor; saat ilerletiliyor. */
function arrive(room) {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const busy = () => [...room.operatorBodies.values()].some((body) => body.tasks.length > 0);
    for (let step = 0; step < 4000 && busy(); step += 1) {
      now += 50;
      room.updateOperatorBodies(0.05, 0.04);
    }
    assert.equal(busy(), false, "beden isini bitirmedi");
  } finally {
    Date.now = realNow;
  }
}

async function startedRoom(characters = ["warrior", "zeynep"]) {
  const room = await realRoom();
  const clients = characters.map((characterId, index) => joinClient(room, `p${index + 1}`, { characterId }));
  for (const client of clients) handlerOf(room, "lobby:setReady")(client, { ready: true });
  handlerOf(room, "lobby:start")(clients[0]);
  assert.equal(room.gameStarted, true);
  room.buildZones = undefined;
  return { room, clients };
}

const unit = getTowerBuildCost(wallTower.cost);

/**
 * Oynanabilen iki operatorun de bedeni var; komut aninda kurulum (bedensiz
 * yol) bedeni dusmus oyuncunun yolu. Gercek isleyici o yoldan geciyor.
 */
function dropBody(room, sessionId) {
  const body = room.getOperatorBody(sessionId);
  assert.ok(body, "beden kurulmadi");
  body.dead = true;
  assert.equal(room.getCommandBody({ sessionId }), undefined);
}
const walls = (room, sessionId) => [...room.towers.values()].filter((tower) => tower.ownerId === sessionId && tower.definition.id === WALL_TOWER_ID);
const types = (client, type) => client.sent.filter((message) => message.type === type);

/** Kurulu duvarin kenari ("h:c:r" / "v:c:r"). */
function edgeOf(room, tower) {
  const grid = getMapGridSize(room.activeMap);
  const origin = getMapOrigin(room.activeMap);
  const fx = (tower.x - origin.x) / grid;
  const fy = (tower.y - origin.y) / grid;
  return Math.abs(fx - Math.round(fx)) < 1e-6 ? `v:${Math.round(fx)}:${Math.floor(fy)}` : `h:${Math.floor(fx)}:${Math.round(fy)}`;
}

const rectMessage = (c1, r1, c2, r2, extra = {}) => ({ definitionId: WALL_TOWER_ID, c1, r1, c2, r2, axis: "horizontal", ...extra });

test("wall:rect kurali var; alanlar ve kova cizgininkiyle ayni", () => {
  const rule = MESSAGE_RULES["wall:rect"];
  assert.equal(rule.phase, "match");
  assert.deepEqual(rule.fields, { definitionId: "string", c1: "number", r1: "number", c2: "number", r2: "number", axis: "string", gate: "number" });
  assert.deepEqual(rule.rate, MESSAGE_RULES["wall:line"].rate);
  // Ogretici cerceveyi de cizgi gibi "kur" adimi sayiyor.
  assert.equal(TUTORIAL_TRACKED_MESSAGES["wall:rect"], TUTORIAL_TRACKED_MESSAGES["wall:line"]);
});

test("wall:rect hucrenin cevresine dort duvar kurar; kapi parcasi kapi, gerisi kapali", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 100_000;
    const before = room.state.players.get("p1").gold;
    a.sent = [];
    handlerOf(room, "wall:rect")(a, rectMessage(3, 9, 4, 10, { gate: 2 }));
    // Bedel komut aninda ayrildi; beden cerceveyi dolasarak oruyor.
    assert.equal(room.state.players.get("p1").gold, before - 4 * unit);
    assert.equal(walls(room, "p1").length, 0, "beden varmadan duvar kuruldu");
    assert.ok(room.operatorBodies.get("p1").tasks.some((task) => task.kind === "wall" && task.segments[2].gate === true), "kapi bayragi bedenin isinde degil");
    arrive(room);
    const built = walls(room, "p1");
    assert.deepEqual(new Set(built.map((tower) => edgeOf(room, tower))), new Set(["h:3:9", "v:4:9", "h:3:10", "v:3:9"]));
    assert.deepEqual(built.filter((tower) => tower.gate).map((tower) => edgeOf(room, tower)), ["h:3:10"]);
    assert.equal(room.state.players.get("p1").gold, before - 4 * unit);
    assert.deepEqual(types(a, "wall:line-result")[0].payload, { requested: 4, placed: 4, skipped: 0, skippedZone: 0, skippedBlocked: 0, skippedGold: 0 });
    assert.equal(types(a, "placement:rejected").length, 0);
  } finally {
    cleanup(room);
  }
});

test("wall:rect cevredeki dolu kenari atlar, gerisini kurar", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 100_000;
    const spot = getWallSegmentCenter(v(4, 9), { gridSize: getMapGridSize(room.activeMap), origin: getMapOrigin(room.activeMap) });
    room.placeTower(a, { x: spot.x, y: spot.y, definitionId: WALL_TOWER_ID });
    a.sent = [];
    handlerOf(room, "wall:rect")(a, rectMessage(3, 9, 4, 10));
    arrive(room);
    assert.equal(walls(room, "p1").length, 4, "dolu kenara ikinci duvar kuruldu");
    assert.deepEqual(types(a, "wall:line-result")[0].payload, { requested: 4, placed: 3, skipped: 1, skippedZone: 0, skippedBlocked: 1, skippedGold: 0 });
    // Kapi istenmedi: hepsi kapali.
    assert.equal(walls(room, "p1").filter((tower) => tower.gate).length, 0);
  } finally {
    cleanup(room);
  }
});

test("wall:rect altin yetmezse capa kosesinden baslayarak kesilir", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 2 * unit;
    a.sent = [];
    handlerOf(room, "wall:rect")(a, rectMessage(3, 9, 4, 10));
    arrive(room);
    assert.deepEqual(new Set(walls(room, "p1").map((tower) => edgeOf(room, tower))), new Set(["h:3:9", "v:4:9"]));
    assert.deepEqual(types(a, "wall:line-result")[0].payload, { requested: 4, placed: 2, skipped: 2, skippedZone: 0, skippedBlocked: 0, skippedGold: 2 });
  } finally {
    cleanup(room);
  }
});

test("wall:rect bozuk cerceveyi sessizce yutar: tahta disi, sifir genislik, kesirli, baska yapi", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 100_000;
    const handler = handlerOf(room, "wall:rect");
    // Her govde isleyiciye ulassin: kova (6 mesaj) yedinciyi dusururdu.
    const send = (client, payload) => {
      room.messageBuckets.clear();
      handler(client, payload);
    };
    const cols = room.activeMap.cols;
    send(a, rectMessage(3, 9, cols + 1, 10));
    send(a, rectMessage(3, 9, 3, 12));
    send(a, rectMessage(3.5, 9, 5, 10));
    send(a, rectMessage(3, 9, 4, 10, { definitionId: "warrior-1" }));
    send(a, rectMessage(3, 9, 4, 10, { definitionId: "zeynep-8" }));
    send(a);
    send(a, { c1: "3", r1: 9, c2: 4, r2: 10 });
    arrive(room);
    assert.equal(walls(room, "p1").length, 0);
    assert.equal(room.towers.size, 0);
  } finally {
    cleanup(room);
  }
});

test("wall:rect gecersiz kapi sirasi yok sayilir", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 100_000;
    handlerOf(room, "wall:rect")(a, { definitionId: WALL_TOWER_ID, c1: 3, r1: 9, c2: 4, r2: 10, gate: 99 });
    handlerOf(room, "wall:rect")(a, { definitionId: WALL_TOWER_ID, c1: 6, r1: 9, c2: 7, r2: 10, gate: 1.5 });
    handlerOf(room, "wall:rect")(a, { definitionId: WALL_TOWER_ID, c1: 9, r1: 9, c2: 10, r2: 10, gate: -1 });
    arrive(room);
    assert.equal(walls(room, "p1").length, 12);
    assert.equal(walls(room, "p1").filter((tower) => tower.gate).length, 0);
  } finally {
    cleanup(room);
  }
});

test("wall:rect kapi sirasi dolasin ekseninde: eksen yoksa yatay, dikeyde ilk parca dikey kenar", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 100_000;
    // Yatay dolas (eksen yok): h(3,9), v(4,9), h(3,10), v(3,9) -> 1. sira v(4,9).
    handlerOf(room, "wall:rect")(a, { definitionId: WALL_TOWER_ID, c1: 3, r1: 9, c2: 4, r2: 10, gate: 1 });
    // Dikey dolas: v(6,9), h(6,10), v(7,9), h(6,9) -> 1. sira h(6,10).
    handlerOf(room, "wall:rect")(a, { definitionId: WALL_TOWER_ID, c1: 6, r1: 9, c2: 7, r2: 10, axis: "vertical", gate: 1 });
    arrive(room);
    assert.deepEqual(new Set(walls(room, "p1").filter((tower) => tower.gate).map((tower) => edgeOf(room, tower))), new Set(["v:4:9", "h:6:10"]));
  } finally {
    cleanup(room);
  }
});

test("bedeni dusmus oyuncu: wall:rect aninda kurar, kapi bayragi tekli kurulumdan geciyor", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    dropBody(room, "p1");
    room.state.players.get("p1").gold = 100_000;
    a.sent = [];
    handlerOf(room, "wall:rect")(a, rectMessage(5, 4, 7, 6, { gate: 0 }));
    const built = walls(room, "p1");
    assert.equal(built.length, 8);
    assert.deepEqual(built.filter((tower) => tower.gate).map((tower) => edgeOf(room, tower)), ["h:5:4"]);
    assert.equal(types(a, "wall:line-result").length, 1);
    // Tekli duvar ve cizgi hep kapali kuruluyor.
    const spot = getWallSegmentCenter(h(1, 2), { gridSize: getMapGridSize(room.activeMap), origin: getMapOrigin(room.activeMap) });
    room.placeTower(a, { x: spot.x, y: spot.y, definitionId: WALL_TOWER_ID });
    assert.equal(walls(room, "p1").filter((tower) => tower.gate).length, 1);
  } finally {
    cleanup(room);
  }
});

test("wall:rect yalnizca macta calisir", async () => {
  const room = await realRoom();
  try {
    const a = joinClient(room, "p1", { characterId: "warrior" });
    room.state.players.get("p1").gold = 100_000;
    handlerOf(room, "wall:rect")(a, rectMessage(3, 9, 4, 10));
    room.placeWallRect(a, rectMessage(3, 9, 4, 10));
    assert.equal(room.towers.size, 0);
  } finally {
    cleanup(room);
  }
});

const roomCenter = (room, segment) => getWallSegmentCenter(segment, { gridSize: getMapGridSize(room.activeMap), origin: getMapOrigin(room.activeMap) });

test("bedenli oyuncu: ayni cerceveye ikinci dokunus kuyruktaki parcalari yeniden ayirmaz, hata da gostermez", async () => {
  const { room, clients: [a] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 10 * unit;
    const before = room.state.players.get("p1").gold;
    a.sent = [];
    const send = handlerOf(room, "wall:rect");
    send(a, rectMessage(3, 9, 4, 10, { gate: 2 }));
    send(a, rectMessage(3, 9, 4, 10, { gate: 2 }));
    assert.equal(room.state.players.get("p1").gold, before - 4 * unit, "ikinci dokunus bedeli yeniden ayirdi");
    assert.equal(room.operatorBodies.get("p1").tasks.filter((task) => task.kind === "wall").length, 1);
    // Ortusen buyuk cerceve: yalnizca kuyrukta olmayan parcalar ayriliyor.
    send(a, rectMessage(3, 9, 5, 10));
    assert.equal(room.state.players.get("p1").gold, before - 4 * unit - 3 * unit);
    arrive(room);
    assert.equal(walls(room, "p1").length, 7);
    assert.equal(types(a, "placement:rejected").length, 0, "tekrar dokunus hata gosterdi");
    assert.deepEqual(types(a, "wall:line-result").map((message) => message.payload.placed), [4, 3]);
    assert.equal(room.state.players.get("p1").gold, before - 7 * unit);
  } finally {
    cleanup(room);
  }
});

test("kapi parcasi kurulamazsa kapi en yakin kurulan parcaya geciyor (bedensiz)", async () => {
  const { room, clients: [a, b] } = await startedRoom();
  try {
    dropBody(room, "p1");
    room.state.players.get("p1").gold = 100_000;
    room.state.players.get("p2").gold = 100_000;
    // Takim arkadasi kapi olacak kenari onceden ormus.
    const spot = roomCenter(room, h(3, 10));
    room.placeTower(b, { x: spot.x, y: spot.y, definitionId: WALL_TOWER_ID });
    handlerOf(room, "wall:rect")(a, rectMessage(3, 9, 4, 10, { gate: 2 }));
    const own = walls(room, "p1");
    assert.equal(own.length, 3);
    const gates = own.filter((tower) => tower.gate).map((tower) => edgeOf(room, tower));
    assert.equal(gates.length, 1, "cerceve kapisiz kaldi");
    assert.ok(["v:4:9", "v:3:9"].includes(gates[0]), `kapi uzak parcada: ${gates[0]}`);
  } finally {
    cleanup(room);
  }
});

test("kapi parcasi varista kurulamazsa kapi en yakin kurulan parcaya geciyor (bedenli)", async () => {
  const { room, clients: [a, b] } = await startedRoom();
  try {
    room.state.players.get("p1").gold = 100_000;
    room.state.players.get("p2").gold = 100_000;
    handlerOf(room, "wall:rect")(a, rectMessage(3, 9, 4, 10, { gate: 2 }));
    // Beden yoldayken takim arkadasi kapi kenarini oruyor.
    const spot = roomCenter(room, h(3, 10));
    room.placeTower(b, { x: spot.x, y: spot.y, definitionId: WALL_TOWER_ID });
    arrive(room);
    const own = walls(room, "p1");
    assert.equal(own.length, 3);
    const gates = own.filter((tower) => tower.gate).map((tower) => edgeOf(room, tower));
    assert.equal(gates.length, 1, "cerceve kapisiz kaldi");
    assert.ok(["v:4:9", "v:3:9"].includes(gates[0]), `kapi uzak parcada: ${gates[0]}`);
    // Ayrilan bedelin kurulamayan parcaya dusen payi geri geldi.
    assert.equal(room.state.players.get("p1").gold, 100_000 - 3 * unit);
  } finally {
    cleanup(room);
  }
});

// -------------------------------------------------------------------- istemci

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const scene = read("apps/web/src/scenes/GameScene.ts");
const controls = read("apps/web/src/game-control-ui.ts");
const locales = read("apps/web/src/locales/areas/scene.ts");

function method(name) {
  const start = scene.search(new RegExp(`\\n  (private )?${name}\\(`));
  assert.ok(start >= 0, `${name} yok`);
  const rest = scene.slice(start + 1);
  const next = rest.slice(1).search(/\n  (\/\*\*|private |public |protected |[a-zA-Z]+\()/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

test("istemci: cerceve mesaji sunucu alanlariyla birebir; kurulamayan cerceve gitmez; tutamac yok", () => {
  const send = method("sendWallRect");
  assert.ok(send.indexOf("preview.validCount === 0") < send.indexOf('send("wall:rect"'));
  assert.ok(send.indexOf("preview.placed.length === 0") < send.indexOf('send("wall:rect"'));
  assert.match(send, /getWallRectSegments\(rect\.from, rect\.to, rect\.firstAxis, this\.getWallLineGeometry\(\)\.board\)/);
  assert.match(send, /definitionId: WALL_TOWER_ID,\n\s+c1: rect\.from\.col,\n\s+r1: rect\.from\.row,\n\s+c2: rect\.to\.col,\n\s+r2: rect\.to\.row,\n\s+axis: rect\.firstAxis,\n\s+\.\.\.\(gate >= 0 \? \{ gate \} : \{\}\)/);
  assert.match(send, /this\.hideWallHandles\(\);/);
});

test("istemci: kapi kurulacak parcalardan isciye en yakini; cevrede kendi kapisi varsa yeni kapi yok", () => {
  const gate = method("pickWallRectGate");
  assert.match(gate, /tower\.ownerId !== this\.localSessionId \|\| tower\.gate !== true/);
  assert.match(gate, /if \(edge && perimeter\.has\(key\(edge\)\)\) return -1;/);
  assert.match(gate, /pickWallGateIndex\(\n\s+preview\.pieces\.map\(\(piece\) => piece\.center\),\n\s+preview\.pieces\.map\(\(piece\) => piece\.funded\),\n\s+this\.getWallGateTarget\(rect\)\n\s+\)/);
  const target = method("getWallGateTarget");
  assert.match(target, /if \(!enclosesBase\) return centre;/);
  assert.match(target, /this\.resourceSprites\.values\(\)/);
  // Onizleme kapinin yerini gosteriyor (ortasi bos parca) ve etikette "1 kapı".
  const draw = method("drawWallPreview");
  assert.match(draw, /if \(frame && index === frame\.gate\) \{/);
  assert.match(draw, /t\("scene\.rect\.gate"\)/);
});

test("istemci: cevrele dugmeleri kule panelinde ve kurulum kutusunda; yaratici modda ve elenince yok", () => {
  assert.match(scene, /surround: this\.getSurroundButtonState\(this\.getSelectedTowerSurroundRect\(\), "scene\.surround\.tower"\)/);
  assert.match(scene, /this\.getSurroundButtonState\(this\.getLocalBaseSurroundRect\(\), "scene\.surround\.base"\)/);
  assert.match(scene, /case "surroundTower":\n(.*\n)?\s+this\.surroundSelectedTower\(\);/);
  assert.match(scene, /case "surroundBase":\n(.*\n)?\s+this\.surroundLocalBase\(\);/);
  const can = method("canSurroundWithWalls");
  assert.match(can, /!this\.creativeMode && !this\.localEliminated/);
  const towerRect = method("getSelectedTowerSurroundRect");
  assert.match(towerRect, /tower\.ownerId !== this\.localSessionId/);
  assert.match(towerRect, /this\.isEdgePlacedDefinition\(tower\.definitionId\)/);
  assert.match(towerRect, /getWallRectAround\(cells, this\.getWallLineGeometry\(\)\.board\)/);
  const state = method("getSurroundButtonState");
  // Cevre kapali mi kurulamiyor mu: her kenarda ayakta duvar varsa "Çevrili".
  assert.match(state, /t\(closed \? "scene\.surround\.done" : "scene\.surround\.blocked"\), enabled: false, done: true/);
  // Yollanan cerceve orulurken "Örülüyor…" ve kapali: ikinci dokunus yok.
  assert.match(state, /pendingUntil > performance\.now\(\)\) return \{ label: t\("scene\.surround\.pending"\), enabled: false, done: false \}/);
  assert.match(method("sendWallRect"), /this\.pendingWallRects\.set\(getWallRectKey\(rect\), performance\.now\(\) \+ WALL_RECT_PENDING_MS\);/);
  // Kurulum kutusunda cevrili us icin bos dugme yok.
  assert.match(scene, /hudPatch\.baseSurroundLabel = baseSurround && !baseSurround\.done \? baseSurround\.label : undefined;/);
  assert.match(state, /enabled: preview\.placed\.length === preview\.validCount/);
  assert.match(controls, /dispatch\(\{ action: "surroundTower" \}\)/);
  assert.match(controls, /data-hud="surround-base"/);
  assert.match(controls, /if \(action === "surround-base"\) dispatch\("surroundBase"\);/);
  assert.match(controls, /setHidden\(surroundBaseButton, !next\.baseSurroundLabel\);/);
});

test("metinler iki dilde", () => {
  for (const name of ["scene.rect.cost", "scene.rect.costShort", "scene.rect.none", "scene.rect.gate", "scene.surround.tower", "scene.surround.base", "scene.surround.done", "scene.surround.pending", "scene.surround.blocked"]) {
    const count = locales.split(`"${name}":`).length - 1;
    assert.equal(count, 2, `${name} iki dilde degil`);
  }
});

/**
 * Gorusle gezinme (us duzeni): `packages/shared/src/navigation/sighted.ts`
 * ve odanin `findSightedRoute`u.
 *
 * Sahibin karari (2026-12-09): kor gezinmede dusman, oyuncunun kurdugu yolun
 * ussten uzaklastigi yerde geri donup duvari kiriyordu (kanca tuzagi);
 * haritanin tamamini bilmesi de istenmedi. Dusman 4 kare yaricapi goruyor,
 * duvarin arkasini gormuyor, dalganin dusmanlari gorduklerini paylasiyor,
 * gorulmemis kare 3 kat pahali (ihtiyat).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import "./helpers/match-room-harness.mjs";
import {
  BASE_PROTOCOL,
  ENEMY_SIGHT_RADIUS_CELLS,
  ENEMY_UNSEEN_CELL_COST,
  WALL_TOWER_ID,
  castSight,
  computeGoalField,
  getMapGridSize,
  getMapOrigin,
  gridToWorld,
  pickFieldStep,
  walkGoalField,
  worldToGrid
} from "../packages/shared/dist/index.js";

MatchRoom.maxConcurrentRooms = 1000;

// ---------------------------------------------------------------- paylasilan hesap

/** Hucre duvarli izgara: `walls` "col:row" anahtarlari, kapali hucre. */
function cellGraph(cols, rows, walls, extra = {}) {
  return {
    cols,
    rows,
    diagonals: true,
    passCost: (_fc, _fr, tc, tr) => (walls.has(`${tc}:${tr}`) ? Number.POSITIVE_INFINITY : 0),
    ...extra
  };
}

test("sabitler: gorus 4 kare, ihtiyat 3", () => {
  assert.equal(ENEMY_SIGHT_RADIUS_CELLS, 4);
  assert.equal(ENEMY_UNSEEN_CELL_COST, 3);
});

test("alan: acik izgarada sekiz yonlu uzaklik; hedef 0; kapali hucre ulasilamaz", () => {
  const walls = new Set(["5:5"]);
  const field = computeGoalField(cellGraph(8, 8, walls), [{ col: 0, row: 0 }]);
  assert.equal(field[0], 0);
  // (3,1): bir capraz + iki dik.
  assert.ok(Math.abs(field[1 * 8 + 3] - (Math.SQRT2 + 2)) < 1e-9);
  // (4,4): dort capraz.
  assert.ok(Math.abs(field[4 * 8 + 4] - 4 * Math.SQRT2) < 1e-9);
  // Kapali hucreye girilemiyor: degeri var ama kimse oradan gecemiyor.
  const blocked = computeGoalField(cellGraph(3, 1, new Set(["1:0"])), [{ col: 0, row: 0 }]);
  assert.equal(blocked[2], Number.POSITIVE_INFINITY, "kapali hucrenin otesi ulasilabilir");
});

test("alan: capraz adim kose kesmiyor", () => {
  // (1,0) kapali: (0,0) -> (1,1) caprazi kosesinden geciyor, yasak.
  const field = computeGoalField(cellGraph(2, 2, new Set(["1:0"])), [{ col: 1, row: 1 }]);
  assert.equal(field[0], 2, "kose kesildi (kok 2 olurdu)");
});

test("adim: esitlikte capraz, sonra yon; gercekte kapali aday atlaniyor", () => {
  const graph = cellGraph(10, 10, new Set());
  const field = computeGoalField(graph, [{ col: 9, row: 9 }]);
  const first = pickFieldStep(graph, field, { col: 0, row: 3 });
  assert.deepEqual([first.col, first.row, first.diagonal], [1, 4, true]);
  // Asagi ve capraz esit degil ama sag kapaliysa capraz da yok (kose).
  const blocked = pickFieldStep(graph, field, { col: 0, row: 3 }, { canStep: (_fc, _fr, tc, tr) => !(tc === 1 && tr === 3) });
  assert.equal(blocked.diagonal, false);
});

test("gorus: daire, duvarin arkasi yok, duvara bitisik hucre goruluyor, simetrik", () => {
  const seen = new Set();
  castSight({
    cols: 20, rows: 20, origin: { col: 10, row: 10 }, radius: 4,
    isEdgeOpaque: (fc, fr, tc, tr) => fr === tr && Math.max(fc, tc) === 12 && fr >= 8 && fr <= 12, // x=12 cizgisinde dikey duvar
    isCellOpaque: () => false,
    visit: (c, r) => seen.add(`${c}:${r}`)
  });
  assert.ok(seen.has("10:6") && seen.has("6:10") && seen.has("10:14"), "yaricap 4 eksende gorunmuyor");
  assert.ok(!seen.has("13:13") && !seen.has("7:7"), "daire degil kare");
  assert.ok(seen.has("11:10"), "duvarin onu gorunmuyor");
  assert.ok(!seen.has("12:10") && !seen.has("13:10"), "duvarin arkasi gorunuyor");

  // Rastgele duvarlarda gorus simetrik: A B'yi goruyorsa B de A'yi.
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const edges = new Set();
  for (let i = 0; i < 60; i += 1) edges.add(`${Math.floor(rand() * 12)}:${Math.floor(rand() * 12)}:${rand() < 0.5 ? "v" : "h"}`);
  const opaque = (fc, fr, tc, tr) => fr === tr ? edges.has(`${Math.max(fc, tc)}:${fr}:v`) : edges.has(`${fc}:${Math.max(fr, tr)}:h`);
  const sees = (a) => { const s = new Set(); castSight({ cols: 12, rows: 12, origin: a, radius: 4, isEdgeOpaque: opaque, isCellOpaque: () => false, visit: (c, r) => s.add(`${c}:${r}`) }); return s; };
  for (let i = 0; i < 40; i += 1) {
    const a = { col: Math.floor(rand() * 12), row: Math.floor(rand() * 12) };
    for (const key of sees(a)) {
      const [col, row] = key.split(":").map(Number);
      assert.ok(sees({ col, row }).has(`${a.col}:${a.row}`), `gorus simetrik degil: ${a.col}:${a.row} -> ${key}`);
    }
  }
});

test("ihtiyat: gorulmus yol, biraz kisa ama gorulmemis kestirmeye yegleniyor", () => {
  // Iki koridor: ust (gorulmus) 6 hucre, alt (gorulmemis) 5 hucre.
  const walls = new Set();
  for (let col = 1; col <= 5; col += 1) walls.add(`${col}:1`);
  const seenCells = new Set(["0:0", "1:0", "2:0", "3:0", "4:0", "5:0", "6:0"]);
  const graph = cellGraph(7, 3, walls, {
    diagonals: false,
    enterPenalty: (c, r) => (seenCells.has(`${c}:${r}`) ? 0 : ENEMY_UNSEEN_CELL_COST - 1)
  });
  const field = computeGoalField(graph, [{ col: 6, row: 1 }]);
  const step = pickFieldStep(graph, field, { col: 0, row: 1 });
  assert.deepEqual([step.col, step.row], [0, 0], "gorulmemis kestirmeye yoneldi");
});

test("her seyi bilen yuruyus kancayi dolasiyor", () => {
  const walls = new Set();
  for (let c = 0; c <= 11; c += 1) walls.add(`${c}:9`);
  for (let r = 2; r <= 9; r += 1) walls.add(`11:${r}`);
  const graph = cellGraph(16, 16, walls);
  const goals = [{ col: 13, row: 13 }, { col: 14, row: 13 }, { col: 13, row: 14 }, { col: 14, row: 14 }];
  const field = computeGoalField(graph, goals);
  const visited = [];
  assert.equal(walkGoalField(graph, field, { col: 2, row: 3 }, { visit: (cell) => visited.push(cell) }), true);
  assert.ok(visited.some((cell) => cell.row <= 1), "kancanin ustunden gecmedi");
});

// ---------------------------------------------------------------- oda (us duzeni)

/** Duvar saati elle: gorus ve kurulma anlari sirali olsun. */
function withClock(fn) {
  const real = Date.now;
  const clock = { now: 1_900_000_000_000 };
  Date.now = () => clock.now;
  return Promise.resolve()
    .then(() => fn(clock))
    .finally(() => { Date.now = real; });
}

async function baseRoom(clock) {
  const room = new MatchRoom();
  room.roomId = `gorus-${Math.random().toString(36).slice(2)}`;
  room.setSimulationInterval = () => {};
  room.broadcast = () => {};
  room.allowReconnection = () => Promise.reject(new Error("yok"));
  await room.onCreate({ roomName: "Gorus", mapScale: 1, autoStart: true });
  const client = { sessionId: "solo", ref: { bufferedAmount: 0 }, sent: [], send(type, payload) { this.sent.push({ type, payload }); } };
  room.clients.push(client);
  room.onJoin(client, { playerName: "solo", characterId: "warrior", autoStart: true, bases: BASE_PROTOCOL });
  const grid = getMapGridSize(room.activeMap);
  const origin = getMapOrigin(room.activeMap);
  // Rastgele dizilen kaynak dugumleri ve yasak bolgeler bu testlerin konusu
  // degil: ussun ve duvarlarin yerini tutmasinlar (dugum engeli ayri testte).
  room.resourceNodesSolid = false;
  room.buildZones = undefined;
  room.placeBase(client, { x: origin.x + 8 * grid, y: origin.y + 12 * grid }); // us: (7..8, 11..12)
  assert.equal(room.bases.size, 1, "us kurulamadi");
  const player = room.state.players.get("solo");
  player.gold = 1e7;
  player.runModifiers.push({ source: "test", scope: "player", stat: "towerCapacity", add: 400 });
  const wall = (orientation, col, row) => {
    const point = orientation === "vertical"
      ? { x: origin.x + col * grid, y: origin.y + row * grid + grid / 2 }
      : { x: origin.x + col * grid + grid / 2, y: origin.y + row * grid };
    const before = room.towers.size;
    room.placeTower(client, { x: point.x, y: point.y, definitionId: WALL_TOWER_ID, orientation });
    assert.equal(room.towers.size, before + 1, `duvar kurulamadi: ${orientation} ${col},${row}`);
    return [...room.towers.values()].at(-1);
  };
  const spawn = (col, row) => {
    room.spawnEnemy();
    const enemy = [...room.enemies.values()].at(-1);
    const point = gridToWorld(col, row, room.activeMap);
    Object.assign(enemy, {
      type: "grunt", movementKind: "ground", speed: 120, hp: 1e9, maxHp: 1e9, shield: 0, maxShield: 0,
      special: undefined, champion: undefined, raceTrait: undefined, abilities: [], x: point.x, y: point.y
    });
    room.syncEnemyBody?.(enemy);
    return enemy;
  };
  const run = (enemy, ticks = 20000) => {
    const cells = [];
    let breaking = 0;
    for (let i = 0; i < ticks && room.enemies.has(enemy.id); i += 1) {
      clock.now += 20;
      room.updateEnemies(0.02);
      const cell = worldToGrid(enemy.x, enemy.y, room.activeMap);
      const key = `${cell.col},${cell.row}`;
      if (cells.at(-1) !== key) cells.push(key);
      if (enemy.structureTargetId) breaking += 1;
    }
    return { reached: !room.enemies.has(enemy.id), cells, breaking };
  };
  return { room, client, wall, spawn, run };
}

/** Kanca: haritanin sol kenarina dayali yatay duvar (satir 9), dogu ucunda yukari donen kol (sutun 11, satir 3-8). */
function buildHook(wall) {
  for (let col = 0; col <= 10; col += 1) wall("horizontal", col, 9);
  for (let row = 3; row <= 8; row += 1) wall("vertical", 11, row);
}

test("kanca: dusman ussten uzaklasan yolu izliyor, kirmadan usse variyor", () => withClock(async (clock) => {
  const { room, wall, spawn, run } = await baseRoom(clock);
  buildHook(wall);
  const result = run(spawn(2, 1));
  assert.equal(result.reached, true, "usse varmadi");
  assert.equal(result.breaking, 0, "duvar kirdi");
  // Yolu kolun ustunden (satir 2 ya da yukari) geciyor: once ussten uzaklasti.
  assert.ok(result.cells.some((key) => key === "11,2" || key === "11,1" || key === "11,0"), `kancanin ustunden gecmedi: ${result.cells.join(" ")}`);
}));

test("ortak hafiza: arkadan gelen, oncunun ogrendigi yoldan daha kisa yuruyor", () => withClock(async (clock) => {
  const { wall, spawn, run } = await baseRoom(clock);
  buildHook(wall);
  const first = run(spawn(2, 1));
  const second = run(spawn(2, 1));
  assert.equal(first.reached && second.reached, true);
  assert.ok(second.cells.length < first.cells.length, `takipci kisaltmadi: ${first.cells.length} -> ${second.cells.length}`);
}));

test("gorulmeden kurulan duvar bilinmiyor; gorulunce biliniyor", () => withClock(async (clock) => {
  const { room, wall, spawn } = await baseRoom(clock);
  const enemy = spawn(3, 3);
  clock.now += 20;
  room.updateEnemies(0.02); // bakis: (3,3) cevresi goruldu
  clock.now += 1000;
  const fresh = wall("vertical", 4, 3); // gorulmus alana, gorulduktan SONRA
  void fresh;
  const graph = room.getSightGraph(false);
  assert.equal(graph.passCost(3, 3, 4, 3), 0, "gorulmeden kurulan duvar biliniyor");
  room.lookAround(enemy, { col: 3, row: 3 });
  assert.equal(room.getSightGraph(false).passCost(3, 3, 4, 3), Number.POSITIVE_INFINITY, "gorulen duvar bilinmiyor");
}));

test("duvarin arkasi gorunmuyor: arkadaki duvar bilinmiyor", () => withClock(async (clock) => {
  const { room, wall, spawn } = await baseRoom(clock);
  wall("vertical", 4, 3); // onde: (3,3)-(4,3) arasi
  wall("vertical", 6, 3); // arkada: (5,3)-(6,3) arasi
  clock.now += 1000;
  const enemy = spawn(2, 3);
  room.lookAround(enemy, { col: 2, row: 3 });
  const graph = room.getSightGraph(false);
  assert.equal(graph.passCost(3, 3, 4, 3), Number.POSITIVE_INFINITY, "ondeki duvar bilinmiyor");
  assert.equal(graph.passCost(5, 3, 6, 3), 0, "arkadaki duvar biliniyor");
}));

test("hafiza dalgayla bitiyor", () => withClock(async (clock) => {
  const { room, wall, spawn } = await baseRoom(clock);
  wall("vertical", 4, 3);
  clock.now += 1000;
  const enemy = spawn(3, 3);
  room.lookAround(enemy, { col: 3, row: 3 });
  assert.equal(room.getSightGraph(false).passCost(3, 3, 4, 3), Number.POSITIVE_INFINITY);
  clock.now += 1000;
  room.planWaveSpawns(room.wave + 1);
  assert.equal(room.getSightGraph(false).passCost(3, 3, 4, 3), 0, "yeni dalga eski dalganin bildigini biliyor");
}));

test("tamamen kapali us: dusman arayip bulamayinca kirmaya basliyor", () => withClock(async (clock) => {
  const { room, wall, spawn, run } = await baseRoom(clock);
  // Ussun cevresinde 6x6 kapali halka: sutun 5..10, satir 9..14 kareleri icerde.
  for (let col = 5; col <= 10; col += 1) { wall("horizontal", col, 9); wall("horizontal", col, 15); }
  for (let row = 9; row <= 14; row += 1) { wall("vertical", 5, row); wall("vertical", 11, row); }
  const enemy = spawn(7, 3);
  const result = run(enemy, 6000);
  assert.ok(result.breaking > 0, "kapali usse ragmen kirmadi");
  const target = room.towers.get(enemy.structureTargetId) ?? [...room.towers.values()].find((tower) => tower.hp < tower.maxHp);
  assert.ok(target === undefined || target.definition.id === WALL_TOWER_ID, "duvar disinda bir sey kirildi");
}));

test("kalkan kalkinca kalkan yuzunden baslayan kirma kilidi dusuyor", () => withClock(async (clock) => {
  const { room, client, wall, spawn } = await baseRoom(clock);
  const grid = getMapGridSize(room.activeMap);
  const origin = getMapOrigin(room.activeMap);
  // Ussun cevresinde halka (ic kareler 6..9 x 10..13): ust kapi (9,10) acik,
  // alt yuzde (7,14) duvar yerine kule.
  for (let col = 6; col <= 9; col += 1) {
    if (col !== 9) wall("horizontal", col, 10);
    if (col !== 7) wall("horizontal", col, 14);
  }
  for (let row = 10; row <= 13; row += 1) {
    wall("vertical", 6, row);
    wall("vertical", 10, row);
  }
  const point = gridToWorld(7, 14, room.activeMap);
  room.placeTower(client, { x: point.x, y: point.y, definitionId: "warrior-1" });
  const tower = [...room.towers.values()].at(-1);
  clock.now += 1000;
  // Kapiyi Metal Kalkan kapatiyor; halkanin her yuzu gorulmus: yol yalnizca kalkan yuzunden kapali.
  const shield = { id: 999, ownerId: "solo", x1: origin.x + 8.9 * grid, y1: origin.y + 10 * grid, x2: origin.x + 10.1 * grid, y2: origin.y + 10 * grid, expiresAt: clock.now + 60_000 };
  room.metalShields.push(shield);
  room.markShieldNavigationDirty();
  const enemy = spawn(7, 16);
  for (let col = 3; col <= 13; col += 1) for (let row = 6; row <= 18; row += 1) room.lookAround(enemy, { col, row });
  for (let i = 0; i < 100; i += 1) {
    clock.now += 20;
    room.updateEnemies(0.02);
  }
  assert.equal(enemy.structureTargetId, tower.id, "kalkan dururken kuleyi kirmiyor");
  shield.expiresAt = clock.now + 10;
  const hp = tower.hp;
  let locked = 0;
  for (let i = 0; i < 400 && room.enemies.has(enemy.id); i += 1) {
    clock.now += 20;
    room.updateEnemies(0.02);
    if (enemy.structureTargetId === tower.id) locked += 1;
  }
  assert.equal(locked, 0, "kalkan kalktiktan sonra kilit surdu");
  assert.equal(tower.hp, hp, "kapi acikken kule dovuldu");
  assert.equal(room.enemies.has(enemy.id), false, "acilan kapidan usse varmadi");
}));

test("kalkan hucreyi dusmanla merkezi arasindan kesince dusman donmuyor, kalkani dolasiyor", () => withClock(async (clock) => {
  const { room, spawn } = await baseRoom(clock);
  const grid = getMapGridSize(room.activeMap);
  const origin = getMapOrigin(room.activeMap);
  const enemy = spawn(8, 5);
  enemy.y = origin.y + 5.2 * grid; // hucre (8,5) icinde, merkezin (5,5) ustunde
  room.syncEnemyBody?.(enemy);
  clock.now += 20;
  room.updateEnemies(0.02);
  // Kalkan y=5,4'te: dusmanla kendi hucresinin merkezi arasindan geciyor.
  const shield = { id: 1, ownerId: "solo", x1: origin.x + 3 * grid, y1: origin.y + 5.4 * grid, x2: origin.x + 13 * grid, y2: origin.y + 5.4 * grid, expiresAt: clock.now + 3000 };
  room.metalShields.push(shield);
  room.markShieldNavigationDirty();
  enemy.navigatorStep = undefined;
  let idle = 0;
  for (let i = 0; i < 140; i += 1) {
    const x = enemy.x;
    const y = enemy.y;
    clock.now += 20;
    room.updateEnemies(0.02);
    if (Math.hypot(enemy.x - x, enemy.y - y) < 0.01) idle += 1;
  }
  assert.ok(idle < 20, `kalkan dururken dusman dondu (${idle}/140 tik)`);
}));

test("son bakisla ayni ms'de kurulan yapi gorulmus sayilmiyor", () => withClock(async (clock) => {
  const { room, wall, spawn } = await baseRoom(clock);
  spawn(3, 3);
  clock.now += 20;
  room.updateEnemies(0.02); // bakis
  wall("vertical", 4, 3); // saat ilerlemeden (ayni tikten sonraki mesaj)
  assert.equal(room.getSightGraph(false).passCost(3, 3, 4, 3), 0, "ayni ms'de kurulan duvar biliniyor");
}));

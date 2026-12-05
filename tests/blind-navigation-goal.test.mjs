/**
 * Kor gezinmenin hedefli hali (us duzeni).
 *
 * Dusman artik alt satira degil, haritanin herhangi bir yerindeki usse
 * yuruyor. Kural ayni: haritayi bilmeden hedefe dogru yuru, onune cikani
 * duvari tutarak dolas, takildigin yerden daha yakina inebildigin an duvari
 * birak. Eski kural (`BLIND_DOWN_GOAL`) bunun ozel hali; eski testler
 * (blind-navigation, enemy-routing) onu birebir koruyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  BLIND_DIRECTIONS,
  BLIND_DOWN_GOAL,
  createBlindNavigatorState,
  createBlindRectGoal,
  stepBlindNavigator
} from "../packages/shared/dist/index.js";

const COLS = 16;
const ROWS = 24;
const BASE = { colMin: 7, colMax: 8, rowMin: 11, rowMax: 12 };

/** Hucreden hedefe yuruyus; `blocked` kapali hucreler, `diagonal` capraz adim acik mi. */
function walk(start, goal, { blocked = new Set(), diagonal = false, hand = "left", limit = 2000 } = {}) {
  const open = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS && !blocked.has(`${col}:${row}`);
  let cell = start;
  let state = createBlindNavigatorState(hand);
  const path = [cell];
  for (let step = 0; step < limit; step += 1) {
    if (goal.distance(cell.col, cell.row) === 0) return { reached: true, path };
    const from = cell;
    const result = stepBlindNavigator(from, state, open, () => hand, goal,
      diagonal ? (col, row) => open(col, row) && open(col, from.row) && open(from.col, row) : undefined);
    state = result.state;
    if (result.kind === "attack") return { reached: false, attack: { col: result.col, row: result.row }, path };
    cell = { col: result.col, row: result.row };
    path.push(cell);
  }
  return { reached: false, path };
}

test("dikdortgen hedef: mesafe Manhattan, yaklasan yonler once buyuk fark, icerde bos", () => {
  const goal = createBlindRectGoal(BASE);
  assert.equal(goal.distance(7, 11), 0);
  assert.equal(goal.distance(8, 12), 0);
  assert.equal(goal.distance(0, 0), 7 + 11);
  assert.equal(goal.distance(15, 23), 7 + 11);
  assert.equal(goal.distance(7, 0), 11);
  assert.deepEqual(goal.toward(7, 11), []);
  // Ustte: yalniz asagi. Solda: yalniz sag. Sag altta: once dikey (11 > 7), sonra sol.
  assert.deepEqual(goal.toward(7, 0), [0]);
  assert.deepEqual(goal.toward(0, 11), [1]);
  assert.deepEqual(goal.toward(15, 23), [2, 3]);
  // Esitlikte dikey once.
  assert.deepEqual(goal.toward(3, 7), [0, 1]);
  for (const [col, row] of [[0, 0], [15, 0], [0, 23], [15, 23], [7, 0], [0, 12]]) {
    for (const heading of goal.toward(col, row)) {
      const direction = BLIND_DIRECTIONS[heading];
      assert.equal(goal.distance(col + direction.col, row + direction.row), goal.distance(col, row) - 1, `${col},${row} -> ${heading}`);
    }
  }
});

test("acik haritada dort kenardan ve dort koseden de usse varir; her adim yaklastirir", () => {
  const goal = createBlindRectGoal(BASE);
  const starts = [];
  for (let col = 0; col < COLS; col += 1) starts.push({ col, row: 0 }, { col, row: ROWS - 1 });
  for (let row = 1; row < ROWS - 1; row += 1) starts.push({ col: 0, row }, { col: COLS - 1, row });
  for (const diagonal of [false, true]) {
    for (const start of starts) {
      const result = walk(start, goal, { diagonal });
      assert.ok(result.reached, `${start.col},${start.row} (capraz ${diagonal}) usse varmadi`);
      for (let index = 1; index < result.path.length; index += 1) {
        const before = goal.distance(result.path[index - 1].col, result.path[index - 1].row);
        const after = goal.distance(result.path[index].col, result.path[index].row);
        assert.ok(after < before, `${start.col},${start.row}: ${index}. adim yaklastirmadi`);
      }
      // Engelsiz yol en kisa: capraz yokken Manhattan, caprazla Chebyshev kadar adim.
      const dx = Math.max(BASE.colMin - start.col, 0, start.col - BASE.colMax);
      const dy = Math.max(BASE.rowMin - start.row, 0, start.row - BASE.rowMax);
      assert.equal(result.path.length - 1, diagonal ? Math.max(dx, dy) : dx + dy, `${start.col},${start.row}: adim sayisi`);
    }
  }
});

test("capraz adim yalniz kose kesmeden: ara karelerden biri kapaliysa duz adim", () => {
  const goal = createBlindRectGoal(BASE);
  // (1,1)'den (2,2)'ye capraz; (2,1) kapali -> capraz yok, once acik yaklasan yon (asagi).
  const blocked = new Set(["2:1"]);
  const open = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS && !blocked.has(`${col}:${row}`);
  const from = { col: 1, row: 1 };
  const result = stepBlindNavigator(from, createBlindNavigatorState("left"), open, () => "left", goal,
    (col, row) => open(col, row) && open(col, from.row) && open(from.col, row));
  assert.equal(result.kind, "move");
  assert.deepEqual({ col: result.col, row: result.row }, { col: 1, row: 2 });
});

test("ussun onundeki duvar gedikten dolasiliyor; gedik yoksa kirma karari", () => {
  const goal = createBlindRectGoal(BASE);
  // Ussun ustunde, 4. satirda yatay duvar; 13. sutunda gedik.
  const wall = new Set();
  for (let col = 0; col < COLS; col += 1) if (col !== 13) wall.add(`${col}:4`);
  for (const hand of ["left", "right"]) {
    const result = walk({ col: 3, row: 0 }, goal, { blocked: wall, hand });
    assert.ok(result.reached, `${hand}: gedikten gecmedi`);
    assert.ok(result.path.some((cell) => cell.col === 13 && cell.row === 4), `${hand}: gedik kullanilmadi`);
  }
  // Ussu tamamen ceviren halka: yol yok. Gezgin birkac turdan sonra kesin
  // kurala geciyor, halkaya yapisik dolasiyor ve cevrimi gorunce kirma karari
  // veriyor -- halkanin dibinde (oda kiracak yapiyi komsulardan seciyor).
  const ring = new Set();
  for (let col = BASE.colMin - 1; col <= BASE.colMax + 1; col += 1) ring.add(`${col}:${BASE.rowMin - 1}`).add(`${col}:${BASE.rowMax + 1}`);
  for (let row = BASE.rowMin; row <= BASE.rowMax; row += 1) ring.add(`${BASE.colMin - 1}:${row}`).add(`${BASE.colMax + 1}:${row}`);
  for (const hand of ["left", "right"]) {
    for (const start of [{ col: 0, row: 0 }, { col: 15, row: 23 }, { col: 8, row: 0 }, { col: 0, row: 12 }]) {
      const closed = walk(start, goal, { blocked: ring, hand });
      assert.equal(closed.reached, false);
      assert.ok(closed.attack, `${hand} ${start.col},${start.row}: kapali usse karsi kirma karari verilmedi`);
      const at = closed.path.at(-1);
      const touching = [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dc, dr]) => ring.has(`${at.col + dc}:${at.row + dr}`));
      assert.ok(touching, `${hand} ${start.col},${start.row}: kirma karari halkanin dibinde degil (${at.col},${at.row})`);
      assert.ok(closed.path.length < 200, `${hand} ${start.col},${start.row}: ${closed.path.length} adim`);
    }
  }
});

test("eski kural: hedef verilmezse ve asagi hedefi verilince ayni adimlar", () => {
  const blocked = new Set();
  for (let col = 2; col < 12; col += 1) blocked.add(`${col}:6`);
  const open = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS && !blocked.has(`${col}:${row}`);
  for (const hand of ["left", "right"]) {
    let a = { col: 6, row: 0 };
    let b = { col: 6, row: 0 };
    let stateA = createBlindNavigatorState(hand);
    let stateB = createBlindNavigatorState(hand);
    for (let step = 0; step < 60 && a.row < ROWS - 1; step += 1) {
      const resultA = stepBlindNavigator(a, stateA, open, () => hand);
      const resultB = stepBlindNavigator(b, stateB, open, () => hand, BLIND_DOWN_GOAL);
      assert.deepEqual([resultA.kind, resultA.col, resultA.row], [resultB.kind, resultB.col, resultB.row], `${hand}: ${step}. adim`);
      stateA = resultA.state;
      stateB = resultB.state;
      a = { col: resultA.col, row: resultA.row };
      b = { col: resultB.col, row: resultB.row };
    }
    assert.equal(a.row, ROWS - 1, `${hand}: alt satira inmedi`);
  }
});

test("eski kural kesin kipe gecmiyor: itilen dusman ayni satira tekrar toslasa da eski siralama", () => {
  // Dort tur gelismeden gecmis gibi: en iyi giris daha asagida (satir 10), simdi satir 5'te duvara tosluyor.
  const open = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS && row !== 6;
  const stale = { mode: "seek", hand: "left", heading: 0, entryCol: -1, entryRow: -1, entryHeading: 0, bestEntry: -10, stagnantTours: 3 };
  const legacy = stepBlindNavigator({ col: 4, row: 5 }, stale, open, () => "left");
  assert.equal(legacy.state.strict, false, "eski kuralda kesin kip acildi");
  // Us hedefinde ussun sutununda (tek yaklasan yon asagi, kapali): dorduncu gelismeyen tur kesin kip.
  const rect = stepBlindNavigator({ col: 7, row: 5 }, { ...stale, bestEntry: 0 }, open, () => "left", createBlindRectGoal(BASE));
  assert.equal(rect.state.mode, "wall");
  assert.equal(rect.state.strict, true, "us hedefinde gelismeyen dorduncu turdan sonra kesin kip yok");
});

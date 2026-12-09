/**
 * Gorusle gezinme (us duzeni).
 *
 * Kor gezinme (`stepBlindNavigator`) dusmani yalnizca komsu karelere
 * bakarak yurutuyordu ve "ussten uzaklastiran yon en sona" kurali yuzunden
 * oyuncunun kurdugu yolu izleyemiyordu: yol bir an ussten uzaklasmayi
 * gerektirdigi yerde dusman geri donuyor, sonra "cikis yok" deyip duvari
 * kiriyordu (kanca tuzagi). Her seyi bilen dusman da istenmedi: haritanin
 * tamamini gorup yolu bilmesi sacma (sahibin karari, 2026-12-09).
 *
 * Ara cozum:
 *
 * - **Gorus.** Dusman `ENEMY_SIGHT_RADIUS_CELLS` kare yaricapli daireyi
 *   goruyor; duvarlar ve kare kaplayan yapilar gorusu kesiyor (duvarin
 *   arkasi gorunmuyor). Bakis her yeni kareye girildiginde (`castSight`).
 * - **Ortak hafiza.** Dalganin dusmanlari gorduklerini paylasiyor: ondekiler
 *   kesfediyor, arkadakiler ogrenilen yoldan gidiyor. Hafiza dalgayla
 *   bitiyor. Bir yapi ancak kurulduktan sonra yeri gorulmusse biliniyor;
 *   gorulmeden kurulan duvar bilinmiyor.
 * - **Iyimser plan.** Usse giden yol, bilinenlerle cizilmis haritada
 *   aranıyor; gorulmemis kare acik sayiliyor ama ihtiyat kadar pahali
 *   (`ENEMY_UNSEEN_CELL_COST`): dusman gordugu yolu, hayali kestirmeye
 *   yegliyor. Yanildigini gorunce plan yenileniyor.
 * - **Kirma.** Bilinen haritada usse hic yol yoksa (us bilinen duvarlarla
 *   tamamen kapali) ikinci alan: yapilar kirilabilir sayiliyor ve en ucuz
 *   gecis seciliyor.
 *
 * Alan usten geriye Dijkstra (`computeGoalField`); adim alanin en dusuk
 * komsusu (`pickFieldStep`). Capraz adim kose kesmiyor: iki ara kare de
 * gecilebilir olmali. Prototip olcumu (16x24 arena, 300 rastgele duzen):
 * ilk dusman en kisa yoldan ortalama ~%14 fazla yuruyor, ortak hafizali
 * takipci ~%6.
 *
 * Bu dosyada kural yok, yalnizca hesap: neyin kapali, neyin bilindigi
 * cagiranin geri cagrilarindan. Sunucu, ana kapi uyarisi ve bot ayni
 * fonksiyonlari kullaniyor.
 */

/** Dusmanin gorus yaricapi (kare, Oklid). */
export const ENEMY_SIGHT_RADIUS_CELLS = 4;

/**
 * Ihtiyat: dalgada hic gorulmemis bir kareyi gecmenin bedeli, gorulmus
 * kareye gore (dik adimda 1 yerine 3).
 *
 * 1 olsaydi plan saf iyimser olurdu: takipci, bir yapinin gorulmemis yuzunu
 * acik sanip oraya yoneliyordu (kose kapili halkada kapiyi bildigi halde
 * halkanin tamamini dolasti, 49 adim; en kisa 18). 3 ile 21.
 *
 * Carpan olarak degil, girilen kare basina ek bedel olarak uygulaniyor
 * (`ENEMY_UNSEEN_CELL_COST - 1`): carpan capraz adimi da 3 katina cikarip
 * yolun seklini bozuyordu -- plan gordugu ucuz alani dik adimlarla harcayip
 * caprazlari pahali bolgeye birakiyor, dusman acik arenada merdiven
 * ciziyordu.
 */
export const ENEMY_UNSEEN_CELL_COST = 3;

/**
 * Kirma alaninda bir yapidan gecmenin taban bedeli (kare cinsinden). Yapinin
 * canina gore `ENEMY_BREAK_HP_PER_CELL` basina bir kare daha.
 */
export const ENEMY_BREAK_STRUCTURE_COST = 12;
export const ENEMY_BREAK_HP_PER_CELL = 100;

/**
 * Bilgi degistikce alan en sik bu kadar oyun ms'de bir yeniden kuruluyor.
 * Dalga basinda her bakis yeni kare acar; her birinde alan kurmak bos is.
 * Yapi degisimi (kurma, yikma, kalkan) beklemeden kuruyor.
 */
export const ENEMY_FIELD_REFRESH_MS = 100;

export type FieldCell = { col: number; row: number };

export type GoalFieldGraph = {
  cols: number;
  rows: number;
  /**
   * Dik komsuya gecisin ek bedeli: 0 acik, `Infinity` kapali, arada bir
   * sayi kirilacak bir yapi (kirma alani). `from` ve `to` komsu ve harita
   * icinde.
   */
  passCost: (fromCol: number, fromRow: number, toCol: number, toRow: number) => number;
  /**
   * Girilen kareye eklenen bedel (ihtiyat): 0 bilinen kare. Verilmezse 0;
   * hedef karelerinde hep 0.
   */
  enterPenalty?: (col: number, row: number) => number;
  /** Capraz adim (kose kesmeden). Metal Kalkan sahadayken kapali. */
  diagonals?: boolean;
};

/** Sekiz yon: once dik (asagi, sag, yukari, sol), sonra capraz. */
export const FIELD_DIRECTIONS: ReadonlyArray<{ col: number; row: number; diagonal: boolean }> = [
  { col: 0, row: 1, diagonal: false },
  { col: 1, row: 0, diagonal: false },
  { col: 0, row: -1, diagonal: false },
  { col: -1, row: 0, diagonal: false },
  { col: 1, row: 1, diagonal: true },
  { col: -1, row: 1, diagonal: true },
  { col: 1, row: -1, diagonal: true },
  { col: -1, row: -1, diagonal: true }
];

const SQRT2 = Math.SQRT2;

/** Belirlenimli kucuk ikili yigin: esitlikte ekleme sirasi. */
class FieldHeap {
  private readonly indices: number[] = [];
  private readonly costs: number[] = [];
  private readonly orders: number[] = [];
  private counter = 0;

  get size() {
    return this.indices.length;
  }

  push(index: number, cost: number) {
    this.indices.push(index);
    this.costs.push(cost);
    this.orders.push(this.counter++);
    let child = this.indices.length - 1;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (!this.less(child, parent)) break;
      this.swap(child, parent);
      child = parent;
    }
  }

  /** En ucuz kayit: [indeks, maliyet]. */
  pop(): [number, number] {
    const top: [number, number] = [this.indices[0], this.costs[0]];
    const last = this.indices.length - 1;
    this.swap(0, last);
    this.indices.pop();
    this.costs.pop();
    this.orders.pop();
    let parent = 0;
    for (;;) {
      const left = parent * 2 + 1;
      const right = left + 1;
      let smallest = parent;
      if (left < this.indices.length && this.less(left, smallest)) smallest = left;
      if (right < this.indices.length && this.less(right, smallest)) smallest = right;
      if (smallest === parent) break;
      this.swap(parent, smallest);
      parent = smallest;
    }
    return top;
  }

  private less(a: number, b: number) {
    return this.costs[a] < this.costs[b] || (this.costs[a] === this.costs[b] && this.orders[a] < this.orders[b]);
  }

  private swap(a: number, b: number) {
    [this.indices[a], this.indices[b]] = [this.indices[b], this.indices[a]];
    [this.costs[a], this.costs[b]] = [this.costs[b], this.costs[a]];
    [this.orders[a], this.orders[b]] = [this.orders[b], this.orders[a]];
  }
}

/**
 * Capraz gecis acik mi: dort ara gecis de bedelsiz acik olmali (kose
 * kesilmiyor, kirilacak yapinin kosesinden sizilmiyor).
 */
function isDiagonalPassable(graph: GoalFieldGraph, fromCol: number, fromRow: number, toCol: number, toRow: number) {
  return graph.passCost(fromCol, fromRow, toCol, fromRow) === 0
    && graph.passCost(fromCol, fromRow, fromCol, toRow) === 0
    && graph.passCost(toCol, fromRow, toCol, toRow) === 0
    && graph.passCost(fromCol, toRow, toCol, toRow) === 0;
}

/**
 * Hedeften geriye yol alani: her karenin hedefe kalan en ucuz bedeli
 * (`Infinity` ulasilamaz). Dik adim 1, capraz kok 2; girilen karenin ek
 * bedeli (`enterPenalty`) ve dik gecisin ek bedeli (`passCost`) uzerine.
 */
export function computeGoalField(graph: GoalFieldGraph, goals: Iterable<FieldCell>): Float64Array {
  const { cols, rows } = graph;
  const field = new Float64Array(cols * rows).fill(Number.POSITIVE_INFINITY);
  const goal = new Uint8Array(cols * rows);
  const heap = new FieldHeap();
  for (const cell of goals) {
    if (cell.col < 0 || cell.col >= cols || cell.row < 0 || cell.row >= rows) continue;
    const index = cell.row * cols + cell.col;
    if (goal[index]) continue;
    goal[index] = 1;
    field[index] = 0;
    heap.push(index, 0);
  }
  while (heap.size > 0) {
    const [current, cost] = heap.pop();
    if (cost > field[current]) continue;
    const col = current % cols;
    const row = (current - col) / cols;
    const penalty = goal[current] ? 0 : graph.enterPenalty?.(col, row) ?? 0;
    for (const direction of FIELD_DIRECTIONS) {
      // Gecis komsudan (from) bu kareye (to): dusman komsudayken buraya adim atar.
      const fromCol = col - direction.col;
      const fromRow = row - direction.row;
      if (fromCol < 0 || fromCol >= cols || fromRow < 0 || fromRow >= rows) continue;
      const from = fromRow * cols + fromCol;
      if (goal[from]) continue;
      let total: number;
      if (direction.diagonal) {
        if (!graph.diagonals || !isDiagonalPassable(graph, fromCol, fromRow, col, row)) continue;
        total = cost + SQRT2 + penalty;
      } else {
        const pass = graph.passCost(fromCol, fromRow, col, row);
        if (!Number.isFinite(pass)) continue;
        total = cost + 1 + penalty + pass;
      }
      if (total < field[from]) {
        field[from] = total;
        heap.push(from, total);
      }
    }
  }
  return field;
}

export type FieldStep = FieldCell & {
  /** Adimin dik gecis bedeli: 0 acik, buyuk olan kirilacak yapi (kirma alani). */
  pass: number;
  diagonal: boolean;
};

/**
 * Alanda bir adim: gecis bedeli + komsunun degeri en kucuk olan komsu.
 *
 * `canStep` gercek gecilebilirlik (dik); alan dusmanin bildigiyle kurulu,
 * adim ise gercekte atiliyor. Kapali cikan aday atlaniyor (cagiran ayrica
 * yeniden bakmali). Ulasilabilir komsu yoksa `undefined`.
 *
 * Esitlikte once capraz: acik alanda esit uzunlukta cok yol var ve kor
 * gezinme iki eksende de mesafe varken once capraz yuruyordu. Duz adimlar
 * one alininca dusman once dumduz inip caprazi sona birakiyordu; hucre
 * merkezinden cikmayan capraz koseden gecmiyor, hucreler arasinda zikzak
 * ciziyor. Sonra dusmanin yonu (`heading`), sonra `FIELD_DIRECTIONS` sirasi.
 */
export function pickFieldStep(
  graph: GoalFieldGraph,
  field: Float64Array,
  from: FieldCell,
  options: {
    canStep?: (fromCol: number, fromRow: number, toCol: number, toRow: number) => boolean;
    heading?: { col: number; row: number };
  } = {}
): FieldStep | undefined {
  const { cols, rows } = graph;
  const canStep = options.canStep;
  let best: FieldStep | undefined;
  let bestTotal = Number.POSITIVE_INFINITY;
  let bestAligned = false;
  for (const direction of FIELD_DIRECTIONS) {
    const col = from.col + direction.col;
    const row = from.row + direction.row;
    if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
    const value = field[row * cols + col];
    if (!Number.isFinite(value)) continue;
    const penalty = value === 0 ? 0 : graph.enterPenalty?.(col, row) ?? 0;
    let total: number;
    let pass = 0;
    if (direction.diagonal) {
      if (!graph.diagonals || !isDiagonalPassable(graph, from.col, from.row, col, row)) continue;
      if (canStep && !(canStep(from.col, from.row, col, from.row) && canStep(from.col, from.row, from.col, row)
        && canStep(col, from.row, col, row) && canStep(from.col, row, col, row))) continue;
      total = value + SQRT2 + penalty;
    } else {
      pass = graph.passCost(from.col, from.row, col, row);
      if (!Number.isFinite(pass)) continue;
      // Kirilacak yapiya dogru adim gercekte kapali: o adimi cagiran kirarak atiyor.
      if (pass === 0 && canStep && !canStep(from.col, from.row, col, row)) continue;
      total = value + 1 + penalty + pass;
    }
    const aligned = options.heading !== undefined && options.heading.col === direction.col && options.heading.row === direction.row;
    // Kucuk bir pay: kayan nokta toplamindaki esit yollar esit sayilsin.
    const tie = best !== undefined && Math.abs(total - bestTotal) <= 1e-9;
    const better = total < bestTotal - 1e-9
      || (tie && direction.diagonal && !best!.diagonal)
      || (tie && direction.diagonal === best!.diagonal && aligned && !bestAligned);
    if (better) {
      best = { col, row, pass, diagonal: direction.diagonal };
      bestTotal = total;
      bestAligned = aligned;
    }
  }
  return best;
}

/**
 * Gorus: `origin`den `radius` kare yaricapli dairede gorulen her kare icin
 * `visit`. Bakis kare merkezinden kare merkezine; `isEdgeOpaque` iki dik
 * komsu arasindaki gecisi kapatan duvari, `isCellOpaque` kareyi dolduran
 * yapiyi soruyor. Hedef karenin kendisi gorunur (onu dolduran yapi
 * goruluyor), arkasi degil. Cizgi bir koseden gecerken iki yoldan biri
 * aciksa gorus geciyor.
 *
 * Ornekleme tek sayida adimla: cizgi hicbir zaman tam yarim kareye
 * dusmuyor, yuvarlama yone gore degismiyor (simetrik).
 */
export function castSight(options: {
  cols: number;
  rows: number;
  origin: FieldCell;
  radius: number;
  isEdgeOpaque: (fromCol: number, fromRow: number, toCol: number, toRow: number) => boolean;
  isCellOpaque: (col: number, row: number) => boolean;
  visit: (col: number, row: number) => void;
}) {
  const { cols, rows, origin, radius, isEdgeOpaque, isCellOpaque, visit } = options;
  const reach = Math.floor(radius);
  const limit = radius * radius + 1e-6;
  for (let dr = -reach; dr <= reach; dr += 1) {
    for (let dc = -reach; dc <= reach; dc += 1) {
      if (dc * dc + dr * dr > limit) continue;
      const col = origin.col + dc;
      const row = origin.row + dr;
      if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
      if (dc === 0 && dr === 0) {
        visit(col, row);
        continue;
      }
      const samples = 8 * Math.max(Math.abs(dc), Math.abs(dr)) + 1;
      let prevCol = origin.col;
      let prevRow = origin.row;
      let blocked = false;
      for (let step = 1; step <= samples && !blocked; step += 1) {
        const sampleCol = Math.round(origin.col + (dc * step) / samples);
        const sampleRow = Math.round(origin.row + (dr * step) / samples);
        if (sampleCol === prevCol && sampleRow === prevRow) continue;
        const target = sampleCol === col && sampleRow === row;
        if (sampleCol !== prevCol && sampleRow !== prevRow) {
          // Koseden gecis: iki ara yoldan biri acik olmali.
          const viaColOpen = !isEdgeOpaque(prevCol, prevRow, sampleCol, prevRow)
            && !isCellOpaque(sampleCol, prevRow)
            && !isEdgeOpaque(sampleCol, prevRow, sampleCol, sampleRow);
          const viaRowOpen = !isEdgeOpaque(prevCol, prevRow, prevCol, sampleRow)
            && !isCellOpaque(prevCol, sampleRow)
            && !isEdgeOpaque(prevCol, sampleRow, sampleCol, sampleRow);
          if (!viaColOpen && !viaRowOpen) blocked = true;
        } else if (isEdgeOpaque(prevCol, prevRow, sampleCol, sampleRow)) {
          blocked = true;
        }
        if (!blocked && !target && isCellOpaque(sampleCol, sampleRow)) blocked = true;
        prevCol = sampleCol;
        prevRow = sampleRow;
      }
      if (!blocked) visit(col, row);
    }
  }
}

/**
 * Alanda bastan sona yuruyus (her seyi bilen tahmin): ana kapi uyarisi ve
 * bot, surunun ogrenilmis yolunu boyle cikariyor. Hedefe varinca `true`;
 * yol yoksa ya da kirmak gerekiyorsa `false`. Ugranan her kare (baslangic
 * dahil, hedef haric) `visit`e.
 */
export function walkGoalField(
  graph: GoalFieldGraph,
  field: Float64Array,
  start: FieldCell,
  options: { limit?: number; visit?: (cell: FieldCell) => void } = {}
): boolean {
  const limit = options.limit ?? graph.cols * graph.rows;
  let cell = start;
  let heading: { col: number; row: number } | undefined;
  for (let step = 0; step < limit; step += 1) {
    if (field[cell.row * graph.cols + cell.col] === 0) return true;
    options.visit?.(cell);
    const next = pickFieldStep(graph, field, cell, { heading });
    if (!next || next.pass > 0) return false;
    heading = { col: next.col - cell.col, row: next.row - cell.row };
    cell = { col: next.col, row: next.row };
  }
  return false;
}

/**
 * Us (ana us).
 *
 * Lore: gezegene iniyoruz ve kendimize bir us kuruyoruz; dusmanlar o ussu
 * yok edip bizi gondermeye calisiyor. Eskiden dusmanlar ust kenardan dogup
 * alt kenara (nexus satiri) yuruyordu. Artik:
 *
 * - Her oyuncu mac basinda **kendi** ussunu kuruyor (cok oyunculuda ortak us
 *   yok); her ussun kendi cani var.
 * - Us 2x2 kare (dort kare) kapliyor ve 2x2 kuleler gibi bir izgara kosesine
 *   oturuyor: dokunulan nokta en yakin koseye cekiliyor.
 * - Kenarlardan uzak her yere kurulabiliyor (`getBaseEdgeMargin`); kaynak
 *   dugumunun, yasak bolgenin, yapinin ve baska bir ussun ustune degil.
 * - Dusmanlar haritanin dort kenarindan geliyor; hangi kenarlarin acik oldugu
 *   dalgaya gore kademeli artiyor ve dalgadan once gosteriliyor
 *   (`getWaveEdges`).
 * - Dusman ussune ulasinca eskiden nexusa vardigi gibi carpip kayboluyor:
 *   ussun canindan payini aliyor.
 * - Ussu dusen oyuncu eleniyor; kuleleri yerinde kaliyor. O usse giden
 *   dusmanlar ayakta kalan en yakin usse donuyor. Butun usler dusunce yenilgi.
 *
 * Bu dosya kurallarin saf (oda bilmeyen) parcasi: olculer, yerlesim kurali,
 * kenar hucreleri ve dalga kenar plani. Oda tarafi `MatchRoom`da.
 */

/** Ussun bir kenari kac kare: 2x2, yani dort kare. */
export const BASE_SIZE_CELLS = 2;
/** Ussun cani. Eski takim caniyla ayni olcek (sizinti hasarlari degismedi). */
export const BASE_MAX_HP = 100;
/** Iki us arasinda en az bu kadar bos kare: usler birbirine yapisip tek us gibi gorunmesin. */
export const BASE_MIN_GAP_CELLS = 1;
/**
 * Ussu bilen istemcinin katilim secenegi (`bases`). Bildirmeyen eski istemci
 * ussunu kuramaz; sunucu onun ussunu mac baslarken kendisi kuruyor ki mac
 * takilmasin.
 */
export const BASE_PROTOCOL = 1;

/** Harita kenari. Saat yonunde: 0 ust, 1 sag, 2 alt, 3 sol. Telde de bu sayilar gidiyor. */
export type ArenaEdge = 0 | 1 | 2 | 3;
export const ARENA_EDGES: readonly ArenaEdge[] = [0, 1, 2, 3];
/** Kenardan iceri dogru yon (dusman o kenardan bu yone yuruyerek giriyor). */
export const ARENA_EDGE_INWARD: Readonly<Record<ArenaEdge, { col: number; row: number }>> = {
  0: { col: 0, row: 1 },
  1: { col: -1, row: 0 },
  2: { col: 0, row: -1 },
  3: { col: 1, row: 0 }
};

/** Ussun sol ust karesi. */
export type BaseFootprint = { col: number; row: number };
/** Ussun kapladigi kareler (dahil sinirlar). */
export type BaseRect = { colMin: number; colMax: number; rowMin: number; rowMax: number };

/** Telde us. Her karede tam gidiyor (en fazla dort kayit). */
export type BaseSnapshot = {
  ownerId: string;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  /** Us dustu; sahibi elendi. Kalinti yerinde duruyor (ustune yapi kurulmuyor). */
  destroyed?: true;
};

/** Yerlesimin reddedilme sebebi; istemci oyuncuya bunu gosteriyor. */
export type BasePlacementIssue =
  /** Haritanin disina tasiyor. */
  | "outside"
  /** Kenara cok yakin. */
  | "edge"
  /** Kaynak dugumu, yasak bolge ya da yapi var. */
  | "blocked"
  /** Baska bir usse cok yakin. */
  | "base"
  /** Ilk dalga basladi: us artik tasinmiyor. */
  | "locked";

/**
 * Ussun kenarlara en az uzakligi (kare). Kisa kenarin dortte biri: 1x arenada
 * (16x24) 4, 2x arenada (24x36) 6. Yakin kenardan gelen dusman birkac adimda
 * sizmasin; ussun etrafinda savunma kurulacak yer kalsin.
 */
export function getBaseEdgeMargin(cols: number, rows: number) {
  return Math.max(3, Math.round(Math.min(cols, rows) / 4));
}

export function getBaseRect(base: BaseFootprint): BaseRect {
  return {
    colMin: base.col,
    colMax: base.col + BASE_SIZE_CELLS - 1,
    rowMin: base.row,
    rowMax: base.row + BASE_SIZE_CELLS - 1
  };
}

export function getBaseCells(base: BaseFootprint): Array<{ col: number; row: number }> {
  const cells: Array<{ col: number; row: number }> = [];
  for (let row = base.row; row < base.row + BASE_SIZE_CELLS; row += 1) {
    for (let col = base.col; col < base.col + BASE_SIZE_CELLS; col += 1) cells.push({ col, row });
  }
  return cells;
}

export function isCellInBase(base: BaseFootprint, col: number, row: number) {
  return col >= base.col && col < base.col + BASE_SIZE_CELLS && row >= base.row && row < base.row + BASE_SIZE_CELLS;
}

/** Hucrenin usse kare cinsinden uzakligi (Manhattan, dikdortgene). Ussun icinde 0. */
export function getCellDistanceToRect(rect: BaseRect, col: number, row: number) {
  const dx = col < rect.colMin ? rect.colMin - col : col > rect.colMax ? col - rect.colMax : 0;
  const dy = row < rect.rowMin ? rect.rowMin - row : row > rect.rowMax ? row - rect.rowMax : 0;
  return dx + dy;
}

/**
 * Dunya noktasindan us: 2x2 kuleler gibi en yakin izgara kosesine oturuyor,
 * kose ussun ortasi. `gridSize` ve `origin` haritanin olcusu.
 */
export function getBaseFootprintAt(x: number, y: number, gridSize: number, origin: { x: number; y: number }): BaseFootprint {
  const vertexCol = Math.round((x - origin.x) / gridSize);
  const vertexRow = Math.round((y - origin.y) / gridSize);
  return { col: vertexCol - BASE_SIZE_CELLS / 2, row: vertexRow - BASE_SIZE_CELLS / 2 };
}

/** Ussun ortasi (dunya): dort karenin ortak kosesi. */
export function getBaseCenter(base: BaseFootprint, gridSize: number, origin: { x: number; y: number }) {
  return {
    x: origin.x + (base.col + BASE_SIZE_CELLS / 2) * gridSize,
    y: origin.y + (base.row + BASE_SIZE_CELLS / 2) * gridSize
  };
}

/** Ussun dunya dikdortgeni. */
export function getBaseWorldRect(base: BaseFootprint, gridSize: number, origin: { x: number; y: number }) {
  return {
    left: origin.x + base.col * gridSize,
    top: origin.y + base.row * gridSize,
    right: origin.x + (base.col + BASE_SIZE_CELLS) * gridSize,
    bottom: origin.y + (base.row + BASE_SIZE_CELLS) * gridSize
  };
}

export type BasePlacementContext = {
  cols: number;
  rows: number;
  /** Hucre dolu mu (kaynak dugumu, yasak bolge, yapi). */
  isCellBlocked: (col: number, row: number) => boolean;
  /** Ayakta olsun olmasin oteki usler (kalinti da yer kapliyor). */
  others: readonly BaseFootprint[];
  /** Kenar payi; verilmezse `getBaseEdgeMargin`. Sunucunun son care yerlesimi 0 veriyor. */
  margin?: number;
};

/** Us buraya kurulabilir mi; kurulamazsa ilk sebep. */
export function getBasePlacementIssue(base: BaseFootprint, context: BasePlacementContext): BasePlacementIssue | undefined {
  const rect = getBaseRect(base);
  if (rect.colMin < 0 || rect.rowMin < 0 || rect.colMax >= context.cols || rect.rowMax >= context.rows) return "outside";
  const margin = context.margin ?? getBaseEdgeMargin(context.cols, context.rows);
  if (rect.colMin < margin || rect.rowMin < margin || rect.colMax > context.cols - 1 - margin || rect.rowMax > context.rows - 1 - margin) {
    return "edge";
  }
  for (const cell of getBaseCells(base)) {
    if (context.isCellBlocked(cell.col, cell.row)) return "blocked";
  }
  for (const other of context.others) {
    const otherRect = getBaseRect(other);
    const gapCols = Math.max(otherRect.colMin - rect.colMax, rect.colMin - otherRect.colMax) - 1;
    const gapRows = Math.max(otherRect.rowMin - rect.rowMax, rect.rowMin - otherRect.rowMax) - 1;
    if (Math.max(gapCols, gapRows) < BASE_MIN_GAP_CELLS) return "base";
  }
  return undefined;
}

/**
 * Sunucunun kendi kurdugu us (eski istemci, kurmadan hazir diyen oyuncu).
 *
 * Haritanin ortasindan baslayip halka halka disari tariyor; ilk uygun yer.
 * Yuva numarasi baslangici kaydiriyor: cok oyunculuda ayni anda kurulan
 * usler ust uste binmeyi denemesin (yine de `others` kurali tutuyor).
 * Hicbir yer uymazsa (cok kucuk ya da dolu harita) yalnizca kenar payini
 * kaldirip bir daha bakiyor -- dolu kare ve oteki us kurali yine gecerli; o
 * da olmazsa `undefined`.
 */
export function findDefaultBaseFootprint(context: BasePlacementContext & { slot?: number }): BaseFootprint | undefined {
  const centre = {
    col: Math.floor(context.cols / 2) - BASE_SIZE_CELLS / 2,
    row: Math.floor(context.rows / 2) - BASE_SIZE_CELLS / 2
  };
  const slot = Math.max(0, Math.floor(context.slot ?? 0));
  // Yuvalar ortanin cevresine dagiliyor: ilk oyuncu ortada, digerleri yanlarda.
  const slotOffsets = [{ col: 0, row: 0 }, { col: -3, row: 2 }, { col: 3, row: -2 }, { col: 3, row: 2 }];
  const offset = slotOffsets[slot % slotOffsets.length];
  const start = { col: centre.col + offset.col, row: centre.row + offset.row };
  const maxRadius = Math.max(context.cols, context.rows);
  const tryRing = (relaxed: boolean) => {
    const check = relaxed ? { ...context, margin: 0 } : context;
    for (let radius = 0; radius <= maxRadius; radius += 1) {
      for (let dr = -radius; dr <= radius; dr += 1) {
        for (let dc = -radius; dc <= radius; dc += 1) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
          const candidate = { col: start.col + dc, row: start.row + dr };
          if (!getBasePlacementIssue(candidate, check)) return candidate;
        }
      }
    }
    return undefined;
  };
  return tryRing(false) ?? tryRing(true);
}

/** Kenarin uzunlugu (kare). */
export function getEdgeLength(edge: ArenaEdge, cols: number, rows: number) {
  return edge === 0 || edge === 2 ? cols : rows;
}

/**
 * Kenarin `index`. hucresi. Ust ve alt soldan saga, sag ve sol yukaridan
 * asagi. Koseler iki kenarda da var: kose iki yonden de girilebilen kare.
 */
export function getEdgeCell(edge: ArenaEdge, index: number, cols: number, rows: number) {
  const i = Math.max(0, Math.min(getEdgeLength(edge, cols, rows) - 1, Math.floor(index)));
  switch (edge) {
    case 0: return { col: i, row: 0 };
    case 1: return { col: cols - 1, row: i };
    case 2: return { col: i, row: rows - 1 };
    default: return { col: 0, row: i };
  }
}

/** Hucre hangi kenarlarda (kose iki kenarda). */
export function getCellEdges(col: number, row: number, cols: number, rows: number): ArenaEdge[] {
  const edges: ArenaEdge[] = [];
  if (row === 0) edges.push(0);
  if (col === cols - 1) edges.push(1);
  if (row === rows - 1) edges.push(2);
  if (col === 0) edges.push(3);
  return edges;
}

/**
 * Dalgada kac kenar acik. Kademeli: 1-4. dalga tek kenar, 5-9 iki, 10-14
 * uc, 15'ten sonra dordu birden. Oyuncu ilk kenari savunurken ussunun
 * cevresini yavas yavas kapatmayi ogreniyor.
 */
export function getWaveEdgeCount(wave: number) {
  const w = Math.max(1, Math.floor(Number.isFinite(wave) ? wave : 1));
  if (w >= 15) return 4;
  if (w >= 10) return 3;
  if (w >= 5) return 2;
  return 1;
}

/**
 * Asamanin kenar sirasi: tohumdan karistirilmis dort kenar. Dalga ilk `n`
 * kenari kullaniyor, yani acilan kenar kapanmiyor; yeni dalga en fazla bir
 * kenar ekliyor. Ayni tohum ayni sira (tekrar oynatma ve testler).
 */
export function getStageEdgeOrder(seed: number, stage: number): ArenaEdge[] {
  let state = (Math.imul((seed >>> 0) ^ 0x2f6b1d3a, 0x9e3779b1) ^ Math.imul(Math.floor(stage) + 3, 0x85ebca77)) >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order: ArenaEdge[] = [...ARENA_EDGES];
  for (let index = order.length - 1; index > 0; index -= 1) {
    const pick = Math.floor(random() * (index + 1));
    [order[index], order[pick]] = [order[pick], order[index]];
  }
  return order;
}

/** Dalganin acik kenarlari (ilk acilan once). */
export function getWaveEdges(seed: number, stage: number, wave: number): ArenaEdge[] {
  return getStageEdgeOrder(seed, stage).slice(0, getWaveEdgeCount(wave));
}

/** Bu dalgada ilk kez acilan kenarlar (onceki dalgada yoktu). */
export function getNewWaveEdges(seed: number, stage: number, wave: number): ArenaEdge[] {
  const previous = wave > 1 ? getWaveEdgeCount(wave - 1) : 0;
  return getStageEdgeOrder(seed, stage).slice(previous, getWaveEdgeCount(wave));
}

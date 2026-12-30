/**
 * Us (nexus).
 *
 * Lore: gezegene iniyoruz ve kendimize bir us kuruyoruz; dusmanlar o ussu
 * yok edip bizi gondermeye calisiyor. Sahibin karari (2026-12-25):
 *
 * - Takimin tek, ortak nexusu var; yeri sabit: haritanin sol alt kosesi
 *   (`getNexusFootprint`). Kurulmuyor, tasinmiyor.
 * - 2x2 kare (dort kare) kapliyor. Cani takimin ortagi; dusunce yenilgi.
 * - Dusman ilk 4 dalgada yalnizca ustten, 5. dalgadan sonra hem ustten hem
 *   sagdan geliyor. Soldan ve alttan hicbir zaman (`getWaveEdges`).
 * - Dusman nexusa ulasinca carpip kayboluyor, canindan payini aliyor.
 *
 * Bu dosya kurallarin saf (oda bilmeyen) parcasi: olculer, nexusun yeri,
 * kenar hucreleri ve dalga kenar plani. Oda tarafi `MatchRoom`da.
 */

/** Ussun bir kenari kac kare: 2x2, yani dort kare. */
export const BASE_SIZE_CELLS = 2;
/** Ussun cani. Eski takim caniyla ayni olcek (sizinti hasarlari degismedi). */
export const BASE_MAX_HP = 100;
/** Ortak nexusun sahibi: hicbir oyuncunun oturumu degil, butun takim. */
export const TEAM_BASE_OWNER_ID = "team";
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

/** Telde nexus; her karede tam gidiyor. */
export type BaseSnapshot = {
  ownerId: string;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  /** Nexus dustu: mac bitti, kalintisi yerinde duruyor. */
  destroyed?: true;
};

/** Nexusun yeri: sol alt kose, dipte. */
export function getNexusFootprint(rows: number): BaseFootprint {
  return { col: 0, row: rows - BASE_SIZE_CELLS };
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

/** Bu dalgadan itibaren sag kenar da acik; oncesinde yalnizca ust kenar. */
export const SIDE_EDGE_FROM_WAVE = 5;

/** Her dalgadan sonraki kurulumda oyuncunun arka arkaya sectigi bedava kart (sahibin karari, 2026-12-30). */
export const SETUP_CARD_PICKS = 2;
/** Sag kenar acilmadan onceki kurulumda. */
export const SIDE_EDGE_CARD_PICKS = 3;

/** `wave` dalgasindan onceki kurulumun bedava kartlari; mac basinda kart yok. */
export function getSetupCardPicks(wave: number) {
  if (wave <= 1) return 0;
  return wave === SIDE_EDGE_FROM_WAVE ? SIDE_EDGE_CARD_PICKS : SETUP_CARD_PICKS;
}

/** Dalganin acik kenarlari (ilk acilan once). Sol ve alt kenar hic acilmiyor. */
export function getWaveEdges(wave: number): ArenaEdge[] {
  return wave >= SIDE_EDGE_FROM_WAVE ? [0, 1] : [0];
}

/** Bu dalgada ilk kez acilan kenarlar (onceki dalgada yoktu). */
export function getNewWaveEdges(wave: number): ArenaEdge[] {
  return wave === SIDE_EDGE_FROM_WAVE ? [1] : wave <= 1 ? [0] : [];
}

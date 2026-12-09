import Phaser from "phaser";
import {
  ARENA_EDGE_INWARD,
  BASE_SIZE_CELLS,
  getBaseCenter,
  getBaseFootprintAt,
  getBasePlacementIssue,
  getBaseWorldRect,
  type ArenaEdge,
  type BaseFootprint,
  type BasePlacementIssue,
  type BaseSnapshot
} from "@karayel/shared";
import type { FlashSink } from "./flash-pool";
import { clamp01, hashNoise, type VfxGraphics } from "./kit";

/**
 * Us duzeni (istemci): oyuncu usleri, acik kenarlarin isareti ve us kurma
 * kipinin hayaleti.
 *
 * Kurallar paylasilan modulde (`packages/shared/src/base`); burada yalnizca
 * gorunus. Us 2x2 karenin ortak kosesine oturuyor, resmi ~2.15 kare. Isik
 * katmani sahibin renginde ADD ile ustunde, yavas ve sik olmayan bir nabizla.
 * Vurulan us kisa bir beyaz flas ve kucuk bir sarsinti aliyor; dusen us
 * kararmis bir enkaz olarak yerinde kaliyor (isiklar sonuk).
 *
 * Acik kenarlar: kenar boyunca koyu zeminli amber tehlike seridi ve iceri
 * bakan oklar. Kurulumda ilk kez acilan kenar nabizla "YENİ" yaziyor.
 *
 * Dil agir ve sert: az renk, yere indirilmis tonlar, parilti ve yaldiz yok.
 * Saf cizim fonksiyonlari Phaser'a dokunmuyor; testler kayitci Graphics ile
 * cagrilari okuyor.
 */

export const PLAYER_BASE_TEXTURE = "player-base";
export const PLAYER_BASE_LIGHTS_TEXTURE = "player-base-lights";
/** Tepeden bakis, 512x512 saydam, ortalanmis (`apps/web/public/images/base`). */
export const PLAYER_BASE_TEXTURE_PATHS: Readonly<Record<string, string>> = Object.freeze({
  [PLAYER_BASE_TEXTURE]: "images/base/player-base.png",
  [PLAYER_BASE_LIGHTS_TEXTURE]: "images/base/player-base-lights.png"
});

/** Ussun resminin eni, kare cinsinden (2x2 ayak izinin biraz disina tasiyor). */
export const PLAYER_BASE_DISPLAY_CELLS = 2.15;

/**
 * Derinlikler: kenar seridi ve kurma kusagi zeminde (yasak bolgelerin 1.05
 * ustunde); us kule zemin golgesinin (2) ustunde, dusmanlarin (8) altinda;
 * can cubugu diger cubuklarla (16); hayalet kule hayaletiyle (28) ayni yerde.
 */
export const PLAYER_BASE_DEPTHS = Object.freeze({
  edges: 1.1,
  forbidden: 1.12,
  ground: 2.04,
  body: 3,
  lights: 3.05,
  edgeTag: 15.5,
  bar: 16,
  ghostCells: 24,
  ghost: 28,
  ghostLabel: 28.5
});

export const PLAYER_BASE_COLORS = Object.freeze({
  /** Yerel oyuncunun isiklari: yere indirilmis camgobegi. */
  local: 0x4fb8c8,
  /** Dusen ussun enkazi: koyu, renksiz. */
  wreck: 0x4a4a4a,
  scorch: 0x14110f,
  barBack: 0x0b0f14,
  barFrame: 0x39414b,
  hpHigh: 0x5f9e6e,
  hpMid: 0xc08a2e,
  hpLow: 0xb8402f,
  /** Kenar seridi: koyu zemin, amber tarama, amber oklar. */
  hazardBase: 0x0c0e12,
  hazardStripe: 0xb7832f,
  hazardChevron: 0xc58f35,
  hazardEdge: 0x8a6428,
  /** Us kurulamayan kenar kusagi (kurma kipinde). */
  forbiddenFill: 0x2a0f0c,
  forbiddenHatch: 0x8f3a2a,
  forbiddenLine: 0xa0503a,
  /** Dusus flasi: mac sonu patlamasiyla ayni kor ve sok tonu. */
  ember: 0xb0582e,
  shock: 0xd6d3d1,
  /** Hayalet: kule hayaletinin yesil/kirmizi tonu. */
  ghostValid: 0x86efac,
  ghostInvalid: 0xf87171,
  ghostCellValid: 0x22c55e,
  ghostCellInvalid: 0xef4444,
  ghostLineValid: 0x86efac,
  ghostLineInvalid: 0xfca5a5
});

/** Vurus flasi ve sarsintisi (ms). */
const BASE_HIT_FLASH_MS = 70;
const BASE_HIT_SHAKE_MS = 240;
/** Isik nabzi: ~5,6 sn'lik yavas soluk. */
const BASE_LIGHT_PULSE_RATE = 1 / 900;

type Point = { x: number; y: number };
type Bounds = { left: number; top: number; right: number; bottom: number };

/** Arena olcusu: kareler, kare boyu ve sol ust kose. */
export type ArenaGeometry = { cols: number; rows: number; cellSize: number; origin: Point };

export function getArenaBounds(geometry: ArenaGeometry): Bounds {
  return {
    left: geometry.origin.x,
    top: geometry.origin.y,
    right: geometry.origin.x + geometry.cols * geometry.cellSize,
    bottom: geometry.origin.y + geometry.rows * geometry.cellSize
  };
}

const PLACEMENT_ISSUES: readonly BasePlacementIssue[] = ["outside", "edge", "blocked", "base", "locked"];

/** Sunucunun red sebebi bilinen bir deger mi (telden gelen veri). */
export function isBasePlacementIssue(value: unknown): value is BasePlacementIssue {
  return typeof value === "string" && (PLACEMENT_ISSUES as readonly string[]).includes(value);
}

/** Telden gelen kenar listesi: yalnizca 0-3, tekrarsiz, sira korunuyor. */
export function sanitizeArenaEdges(edges: unknown): ArenaEdge[] {
  if (!Array.isArray(edges)) return [];
  const result: ArenaEdge[] = [];
  for (const value of edges) {
    if ((value === 0 || value === 1 || value === 2 || value === 3) && !result.includes(value)) result.push(value);
  }
  return result;
}

/** Rengin HSL'i (0-1). */
function toHsl(color: number) {
  const r = ((color >> 16) & 0xff) / 255;
  const g = ((color >> 8) & 0xff) / 255;
  const b = (color & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) / 6 : max === g ? ((b - r) / d + 2) / 6 : ((r - g) / d + 4) / 6;
  return { h, s, l };
}

function fromHsl(h: number, s: number, l: number) {
  const hue = (p: number, q: number, t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  let r = l;
  let g = l;
  let b = l;
  if (s > 0) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue(p, q, h + 1 / 3);
    g = hue(p, q, h);
    b = hue(p, q, h - 1 / 3);
  }
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}

/**
 * Rengi yere indirir: doygunluk en fazla 0.55, aciklik 0.38-0.58. Sinif
 * renkleri (pembe, mor) olduklari gibi ADD isikta seker gibi parliyordu.
 */
export function groundBaseColor(color: number) {
  const { h, s, l } = toHsl(color);
  return fromHsl(h, Math.min(s, 0.55), Math.min(0.58, Math.max(0.38, l)));
}

/**
 * Ussun isik rengi: yerel oyuncu camgobegi; takim arkadasi kendi sinif
 * renginin (lobide ve toast'larda gordugu renk) yere indirilmis hali.
 */
export function getBaseLightColor(isLocal: boolean, classColor: number | undefined) {
  if (isLocal || classColor === undefined) return PLAYER_BASE_COLORS.local;
  return groundBaseColor(classColor);
}

/** Can cubugu rengi: %60 ustu yesil, %30 ustu amber, alti kirmizi. */
export function getBaseHpColor(ratio: number) {
  if (ratio > 0.6) return PLAYER_BASE_COLORS.hpHigh;
  if (ratio > 0.3) return PLAYER_BASE_COLORS.hpMid;
  return PLAYER_BASE_COLORS.hpLow;
}

/**
 * Us tasinabilir mi: kurulumda, ilk dalgadan once, yerel us ayakta ve
 * sunucu kilitli demedi. Ilk dalga baslayinca sunucu usleri kilitliyor.
 */
export function isBaseMovable(input: { setupPhase: boolean; wave: number; base: BaseSnapshot | undefined; locked: boolean }) {
  return input.setupPhase && input.wave === 1 && Boolean(input.base) && input.base?.destroyed !== true && !input.locked;
}

/** Dokunulan noktadan us: oturdugu kose, ortasi, dunya dikdortgeni ve (varsa) neden kurulamadigi. */
export type BasePlacementPreview = {
  footprint: BaseFootprint;
  center: Point;
  rect: Bounds;
  issue?: BasePlacementIssue;
};

/**
 * Sunucunun yerlesim kuralinin aynasi (hayaletin rengi): ayni kose, ayni
 * kural (`getBasePlacementIssue`). Sunucu yine kendisi dogruluyor.
 */
export function resolveBasePlacement(
  x: number,
  y: number,
  context: ArenaGeometry & { isCellBlocked: (col: number, row: number) => boolean; others: readonly BaseFootprint[] }
): BasePlacementPreview {
  const footprint = getBaseFootprintAt(x, y, context.cellSize, context.origin);
  const issue = getBasePlacementIssue(footprint, {
    cols: context.cols,
    rows: context.rows,
    isCellBlocked: context.isCellBlocked,
    others: context.others
  });
  return {
    footprint,
    center: getBaseCenter(footprint, context.cellSize, context.origin),
    rect: getBaseWorldRect(footprint, context.cellSize, context.origin),
    ...(issue ? { issue } : {})
  };
}

/**
 * Mac sonu sahnesinin "nexus" noktasi: zaferde ayakta olan (once yerel)
 * us, yenilgide yerel oyuncunun ussu; yerel us yoksa son dusen. Us yoksa
 * (eski kural) `undefined`.
 */
export function pickMatchEndBase(
  bases: readonly BaseSnapshot[] | undefined,
  localId: string | undefined,
  lastFallenOwnerId: string | undefined,
  result: "victory" | "defeat"
) {
  if (!bases || bases.length === 0) return undefined;
  const local = localId ? bases.find((base) => base.ownerId === localId) : undefined;
  if (result === "victory") {
    if (local && !local.destroyed) return local;
    const living = bases.find((base) => !base.destroyed);
    if (living) return living;
  }
  if (local) return local;
  return (lastFallenOwnerId ? bases.find((base) => base.ownerId === lastFallenOwnerId) : undefined) ?? bases[0];
}

/** Kenarin dunya cizgisi (uclari) ve iceri yonu. */
export function getArenaEdgeLine(edge: ArenaEdge, bounds: Bounds) {
  const inward = ARENA_EDGE_INWARD[edge];
  switch (edge) {
    case 0: return { x1: bounds.left, y1: bounds.top, x2: bounds.right, y2: bounds.top, nx: inward.col, ny: inward.row };
    case 1: return { x1: bounds.right, y1: bounds.top, x2: bounds.right, y2: bounds.bottom, nx: inward.col, ny: inward.row };
    case 2: return { x1: bounds.left, y1: bounds.bottom, x2: bounds.right, y2: bounds.bottom, nx: inward.col, ny: inward.row };
    default: return { x1: bounds.left, y1: bounds.top, x2: bounds.left, y2: bounds.bottom, nx: inward.col, ny: inward.row };
  }
}

/** Kenarin ortasi, iceri `inset` kadar (etiket ve Gotik Kabus kilidi). */
export function getArenaEdgeMidpoint(edge: ArenaEdge, bounds: Bounds, inset: number): Point {
  const line = getArenaEdgeLine(edge, bounds);
  return { x: (line.x1 + line.x2) / 2 + line.nx * inset, y: (line.y1 + line.y2) / 2 + line.ny * inset };
}

/** Tehlike seridinin kalinligi: karenin ~uctebiri. */
export function getEdgeBandThickness(cellSize: number) {
  return Math.max(4, cellSize * 0.34);
}

/**
 * Oklarin yerleri: kenar boyunca her `step` karede bir, kare ortalarinda,
 * kenara ortalanmis. Iceri yon kenarin kendi yonu.
 */
export function getEdgeChevronAnchors(edge: ArenaEdge, geometry: ArenaGeometry, step = 3): Point[] {
  const length = edge === 0 || edge === 2 ? geometry.cols : geometry.rows;
  if (length <= 0) return [];
  const count = Math.floor((length - 1) / step) + 1;
  const first = Math.floor((length - 1 - (count - 1) * step) / 2);
  const bounds = getArenaBounds(geometry);
  const line = getArenaEdgeLine(edge, bounds);
  const depth = getEdgeBandThickness(geometry.cellSize) + geometry.cellSize * 0.42;
  const anchors: Point[] = [];
  for (let index = first; index < length; index += step) {
    const along = (index + 0.5) * geometry.cellSize;
    const horizontal = edge === 0 || edge === 2;
    anchors.push({
      x: (horizontal ? line.x1 + along : line.x1) + line.nx * depth,
      y: (horizontal ? line.y1 : line.y1 + along) + line.ny * depth
    });
  }
  return anchors;
}

/**
 * Acik kenarin zemin isareti: koyu serit, ustunde 45 derece amber tarama,
 * ic kenarinda ince cizgi ve iceri bakan oklar. `alpha` butun cizimin carpani.
 */
export function drawArenaEdgeHazard(g: VfxGraphics, edge: ArenaEdge, geometry: ArenaGeometry, alpha = 1) {
  const bounds = getArenaBounds(geometry);
  const cell = geometry.cellSize;
  const thickness = getEdgeBandThickness(cell);
  const horizontal = edge === 0 || edge === 2;
  // Seridin dikdortgeni (arena icinde).
  const rect = edge === 0
    ? { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.top + thickness }
    : edge === 2
      ? { left: bounds.left, top: bounds.bottom - thickness, right: bounds.right, bottom: bounds.bottom }
      : edge === 3
        ? { left: bounds.left, top: bounds.top, right: bounds.left + thickness, bottom: bounds.bottom }
        : { left: bounds.right - thickness, top: bounds.top, right: bounds.right, bottom: bounds.bottom };
  g.fillStyle(PLAYER_BASE_COLORS.hazardBase, 0.62 * alpha);
  g.fillRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);

  // Tarama: seridin boyunca egik dortgenler, uclarda seride kirpilmis.
  const period = thickness * 1.25;
  const stripe = thickness * 0.55;
  const start = horizontal ? rect.left : rect.top;
  const end = horizontal ? rect.right : rect.bottom;
  const clampAlong = (value: number) => Math.max(start, Math.min(end, value));
  g.fillStyle(PLAYER_BASE_COLORS.hazardStripe, 0.5 * alpha);
  for (let along = start - thickness; along < end; along += period) {
    // Uzun eksende dort kose: dis kenarda [a, a+w], ic kenarda thickness kadar kaymis.
    const a0 = clampAlong(along);
    const a1 = clampAlong(along + stripe);
    const b0 = clampAlong(along + thickness);
    const b1 = clampAlong(along + thickness + stripe);
    if (a1 - a0 <= 0.01 && b1 - b0 <= 0.01) continue;
    const points = horizontal
      ? [{ x: a0, y: rect.bottom }, { x: a1, y: rect.bottom }, { x: b1, y: rect.top }, { x: b0, y: rect.top }]
      : [{ x: rect.right, y: a0 }, { x: rect.right, y: a1 }, { x: rect.left, y: b1 }, { x: rect.left, y: b0 }];
    g.fillTriangle(points[0].x, points[0].y, points[1].x, points[1].y, points[2].x, points[2].y);
    g.fillTriangle(points[0].x, points[0].y, points[2].x, points[2].y, points[3].x, points[3].y);
  }

  // Ic kenar cizgisi: seridin arenaya bakan siniri.
  g.lineStyle(Math.max(1, cell * 0.035), PLAYER_BASE_COLORS.hazardEdge, 0.85 * alpha);
  if (edge === 0) g.lineBetween(rect.left, rect.bottom, rect.right, rect.bottom);
  else if (edge === 2) g.lineBetween(rect.left, rect.top, rect.right, rect.top);
  else if (edge === 3) g.lineBetween(rect.right, rect.top, rect.right, rect.bottom);
  else g.lineBetween(rect.left, rect.top, rect.left, rect.bottom);

  // Oklar: iceri bakan "V"; altinda koyu bir golge cizgi okunsun diye.
  const line = getArenaEdgeLine(edge, bounds);
  const halfWidth = cell * 0.25;
  const halfDepth = cell * 0.13;
  const tx = horizontal ? 1 : 0;
  const ty = horizontal ? 0 : 1;
  const width = Math.max(1.5, cell * 0.08);
  const anchors = getEdgeChevronAnchors(edge, geometry);
  for (const pass of [0, 1] as const) {
    if (pass === 0) g.lineStyle(width + 2, PLAYER_BASE_COLORS.hazardBase, 0.55 * alpha);
    else g.lineStyle(width, PLAYER_BASE_COLORS.hazardChevron, 0.82 * alpha);
    for (const anchor of anchors) {
      const tipX = anchor.x + line.nx * halfDepth;
      const tipY = anchor.y + line.ny * halfDepth;
      const backX = anchor.x - line.nx * halfDepth;
      const backY = anchor.y - line.ny * halfDepth;
      g.lineBetween(backX - tx * halfWidth, backY - ty * halfWidth, tipX, tipY);
      g.lineBetween(backX + tx * halfWidth, backY + ty * halfWidth, tipX, tipY);
    }
  }
}

/**
 * Us kurulamayan kenar kusagi (`getBaseEdgeMargin`): koyu kirmizi soluk
 * zemin, kare basina tek egik tarama ve ic siniri. Kurma kipinde gorunuyor.
 */
export function drawBaseForbiddenBand(g: VfxGraphics, geometry: ArenaGeometry, margin: number) {
  const { cols, rows, cellSize: cell, origin } = geometry;
  const m = Math.max(0, Math.min(Math.floor(margin), Math.floor(Math.min(cols, rows) / 2)));
  if (m <= 0) return;
  const inBand = (col: number, row: number) => col < m || row < m || col >= cols - m || row >= rows - m;
  g.fillStyle(PLAYER_BASE_COLORS.forbiddenFill, 0.3);
  const width = cols * cell;
  const height = rows * cell;
  g.fillRect(origin.x, origin.y, width, m * cell);
  g.fillRect(origin.x, origin.y + (rows - m) * cell, width, m * cell);
  g.fillRect(origin.x, origin.y + m * cell, m * cell, (rows - 2 * m) * cell);
  g.fillRect(origin.x + (cols - m) * cell, origin.y + m * cell, m * cell, (rows - 2 * m) * cell);
  g.lineStyle(Math.max(1, cell * 0.03), PLAYER_BASE_COLORS.forbiddenHatch, 0.24);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if (!inBand(col, row)) continue;
      const x = origin.x + col * cell;
      const y = origin.y + row * cell;
      g.lineBetween(x, y + cell, x + cell, y);
    }
  }
  g.lineStyle(Math.max(1, cell * 0.04), PLAYER_BASE_COLORS.forbiddenLine, 0.55);
  g.strokeRect(origin.x + m * cell, origin.y + m * cell, (cols - 2 * m) * cell, (rows - 2 * m) * cell);
}

/** Ussun can cubugu: ince, ussun ustunde; renk orana gore. */
export function drawBaseHealthBar(g: VfxGraphics, center: Point, cellSize: number, ratio: number) {
  const width = cellSize * 1.5;
  const height = Math.max(2, cellSize * 0.09);
  const x = center.x - width / 2;
  const y = center.y - cellSize * PLAYER_BASE_DISPLAY_CELLS * 0.5 - height - 2;
  const fill = clamp01(ratio);
  g.fillStyle(PLAYER_BASE_COLORS.barBack, 0.82);
  g.fillRect(x - 1, y - 1, width + 2, height + 2);
  if (fill > 0) {
    g.fillStyle(getBaseHpColor(fill), 0.95);
    g.fillRect(x, y, width * fill, height);
  }
  g.lineStyle(1, PLAYER_BASE_COLORS.barFrame, 0.9);
  g.strokeRect(x - 1, y - 1, width + 2, height + 2);
}

// ---------------------------------------------------------------- Ussun cizimi

export type PlayerBaseSyncInput = {
  bases: readonly BaseSnapshot[] | undefined;
  cellSize: number;
  origin: Point;
  now: number;
  /** Sahibin isik rengi (`getBaseLightColor`). */
  colorOf: (ownerId: string) => number;
};

/** Snapshot'tan cikan an: us vuruldu (can dustu) ya da dustu. */
export type PlayerBaseEvent = { kind: "hit" | "destroyed"; ownerId: string; x: number; y: number; size: number; amount: number };

type BaseView = {
  ownerId: string;
  body: Phaser.GameObjects.Image;
  lights: Phaser.GameObjects.Image;
  col: number;
  row: number;
  x: number;
  y: number;
  size: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  color: number;
  seed: number;
  hitAt: number;
  hitStrength: number;
  /** Son karede gosterilen hal: ayni hal yeniden yazilmiyor. */
  shownState: "normal" | "flash" | "wreck" | "";
};

export type PlayerBaseViewDeps = {
  reducedMotion: () => boolean;
  flash?: FlashSink;
};

export class PlayerBaseView {
  private readonly views = new Map<string, BaseView>();
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly bars: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene, private readonly deps: PlayerBaseViewDeps) {
    this.ground = scene.add.graphics().setDepth(PLAYER_BASE_DEPTHS.ground);
    this.bars = scene.add.graphics().setDepth(PLAYER_BASE_DEPTHS.bar);
  }

  /** Cizilen usler (Gotik Kabus kilidi, mac sonu, dokunus). */
  list() {
    return [...this.views.values()].map((view) => ({ ownerId: view.ownerId, x: view.x, y: view.y, size: view.size, destroyed: view.destroyed }));
  }

  /**
   * Snapshot basina: kayitlar, konum, can. Canin dustugu ve ussun dustugu
   * anlar doner; ilk gorulen us (katilma, yeniden baglanma) an uretmiyor.
   */
  sync(input: PlayerBaseSyncInput): PlayerBaseEvent[] {
    const list = Array.isArray(input.bases) ? input.bases : [];
    const events: PlayerBaseEvent[] = [];
    for (const [ownerId, view] of this.views) {
      if (list.some((base) => base.ownerId === ownerId)) continue;
      view.body.destroy();
      view.lights.destroy();
      this.views.delete(ownerId);
    }
    this.ground.clear();
    this.bars.clear();
    const size = input.cellSize * PLAYER_BASE_DISPLAY_CELLS;
    for (const base of list) {
      if (!base || typeof base.ownerId !== "string" || !Number.isFinite(base.col) || !Number.isFinite(base.row)) continue;
      const center = getBaseCenter(base, input.cellSize, input.origin);
      const destroyed = base.destroyed === true;
      const hp = Number.isFinite(base.hp) ? Math.max(0, base.hp) : 0;
      const maxHp = Number.isFinite(base.maxHp) && base.maxHp > 0 ? base.maxHp : 1;
      let view = this.views.get(base.ownerId);
      if (!view) {
        const body = this.scene.add.image(center.x, center.y, PLAYER_BASE_TEXTURE).setDepth(PLAYER_BASE_DEPTHS.body);
        const lights = this.scene.add.image(center.x, center.y, PLAYER_BASE_LIGHTS_TEXTURE)
          .setDepth(PLAYER_BASE_DEPTHS.lights)
          .setBlendMode(Phaser.BlendModes.ADD);
        view = {
          ownerId: base.ownerId,
          body,
          lights,
          col: base.col,
          row: base.row,
          x: center.x,
          y: center.y,
          size,
          hp,
          maxHp,
          destroyed,
          color: input.colorOf(base.ownerId),
          seed: hashNoise(base.col * 31 + base.row * 17) * Math.PI * 2,
          hitAt: Number.NEGATIVE_INFINITY,
          hitStrength: 0,
          shownState: ""
        };
        this.views.set(base.ownerId, view);
      } else {
        const moved = view.col !== base.col || view.row !== base.row;
        if (destroyed && !view.destroyed) {
          events.push({ kind: "destroyed", ownerId: base.ownerId, x: center.x, y: center.y, size, amount: view.hp });
        } else if (!destroyed && !moved && hp < view.hp - 0.01) {
          const amount = view.hp - hp;
          view.hitAt = input.now;
          view.hitStrength = clamp01(0.35 + amount / Math.max(1, maxHp) * 4);
          events.push({ kind: "hit", ownerId: base.ownerId, x: center.x, y: center.y, size, amount });
        }
        if (moved) view.hitAt = Number.NEGATIVE_INFINITY;
      }
      view.col = base.col;
      view.row = base.row;
      view.x = center.x;
      view.y = center.y;
      view.size = size;
      view.hp = hp;
      view.maxHp = maxHp;
      view.destroyed = destroyed;
      view.color = input.colorOf(base.ownerId);
      view.body.setPosition(center.x, center.y).setDisplaySize(size, size);
      view.lights.setPosition(center.x, center.y).setDisplaySize(size, size).setTint(view.color).setVisible(!destroyed);
      // Golge: agir yapi zemine oturuyor; enkazin altinda is lekesi.
      this.ground.fillStyle(0x000000, destroyed ? 0.5 : 0.4);
      this.ground.fillEllipse(center.x + size * 0.03, center.y + size * 0.05, size * 0.84, size * 0.78);
      if (destroyed) {
        this.ground.fillStyle(PLAYER_BASE_COLORS.scorch, 0.55);
        this.ground.fillEllipse(center.x, center.y, size * 1.02, size * 0.92);
      } else {
        drawBaseHealthBar(this.bars, center, input.cellSize, hp / maxHp);
      }
    }
    for (const event of events) {
      if (event.kind === "destroyed") this.flashWreck(event, input.now);
    }
    this.tick(input.now);
    return events;
  }

  /** Kare basina: isik nabzi, vurus flasi ve sarsinti; enkaz sabit. */
  tick(now: number) {
    const still = this.deps.reducedMotion();
    for (const view of this.views.values()) {
      if (view.destroyed) {
        if (view.shownState !== "wreck") {
          view.shownState = "wreck";
          view.body.setTint(PLAYER_BASE_COLORS.wreck).setPosition(view.x, view.y);
          view.lights.setVisible(false);
        }
        continue;
      }
      const age = now - view.hitAt;
      const flashing = !still && age >= 0 && age < BASE_HIT_FLASH_MS;
      const state = flashing ? "flash" : "normal";
      if (view.shownState !== state) {
        view.shownState = state;
        if (flashing) view.body.setTintFill(0xffffff);
        else view.body.clearTint();
      }
      // Kucuk sarsinti: vurusun gucuyle, sonumlenerek; hareket azaltmada yok.
      let dx = 0;
      let dy = 0;
      if (!still && age >= 0 && age < BASE_HIT_SHAKE_MS) {
        const fade = 1 - age / BASE_HIT_SHAKE_MS;
        const amplitude = Math.max(1, view.size * 0.028) * view.hitStrength * fade;
        dx = Math.sin(age * 0.11 + view.seed) * amplitude;
        dy = Math.cos(age * 0.083 + view.seed) * amplitude * 0.7;
      }
      view.body.setPosition(view.x + dx, view.y + dy);
      view.lights.setPosition(view.x + dx, view.y + dy);
      // Isik nabzi: yavas ve sik degil; vurusta kisa bir sonme.
      const pulse = still ? 0.7 : 0.6 + 0.22 * Math.sin(now * BASE_LIGHT_PULSE_RATE + view.seed);
      const dip = !still && age >= 0 && age < BASE_HIT_SHAKE_MS ? 0.45 + 0.55 * (age / BASE_HIT_SHAKE_MS) : 1;
      view.lights.setAlpha(clamp01(pulse * dip));
    }
  }

  /** Dusus ani: sert kor flasi ve gri sok halkasi (mac sonu patlamasinin tonlari). */
  private flashWreck(event: PlayerBaseEvent, now: number) {
    const flash = this.deps.flash;
    if (!flash) return;
    const still = this.deps.reducedMotion();
    flash.flash({ x: event.x, y: event.y, texture: "glow", tint: PLAYER_BASE_COLORS.ember, alpha: 0.85, sizeFrom: event.size * 0.6, sizeTo: event.size * (still ? 0.6 : 1.5), durationMs: 420, bornAt: now });
    flash.flash({ x: event.x, y: event.y, texture: "ring", tint: PLAYER_BASE_COLORS.shock, alpha: 0.7, sizeFrom: event.size * 0.5, sizeTo: event.size * (still ? 0.5 : 2.1), durationMs: 560, bornAt: now });
  }

  clear() {
    for (const view of this.views.values()) {
      view.body.destroy();
      view.lights.destroy();
    }
    this.views.clear();
    this.ground.clear();
    this.bars.clear();
  }

  destroy() {
    this.clear();
    this.ground.destroy();
    this.bars.destroy();
  }
}

// ---------------------------------------------------------------- Acik kenarlar

export type ArenaEdgeViewInput = ArenaGeometry & {
  edges: readonly ArenaEdge[] | undefined;
  newEdges: readonly ArenaEdge[] | undefined;
  /** Kurulum: ilk kez acilacak kenarlar nabizla ve etiketle. */
  setup: boolean;
  /** "YENİ" / "NEW". */
  newLabel: string;
};

export class ArenaEdgeView {
  private readonly steady: Phaser.GameObjects.Graphics;
  private readonly fresh: Phaser.GameObjects.Graphics;
  private readonly tags = new Map<ArenaEdge, Phaser.GameObjects.Text>();
  private key = "";
  private freshActive = false;

  constructor(private readonly scene: Phaser.Scene, private readonly deps: { reducedMotion: () => boolean }) {
    this.steady = scene.add.graphics().setDepth(PLAYER_BASE_DEPTHS.edges);
    this.fresh = scene.add.graphics().setDepth(PLAYER_BASE_DEPTHS.edges);
  }

  /** Snapshot basina; kenarlar degismedikce yeniden cizilmiyor. */
  render(input: ArenaEdgeViewInput) {
    const edges = sanitizeArenaEdges(input.edges);
    const fresh = input.setup ? sanitizeArenaEdges(input.newEdges).filter((edge) => edges.includes(edge)) : [];
    const key = `${edges.join(",")}|${fresh.join(",")}|${input.cols}x${input.rows}|${input.cellSize}|${input.origin.x},${input.origin.y}|${input.newLabel}`;
    if (key === this.key) return;
    this.key = key;
    this.steady.clear();
    this.fresh.clear();
    for (const edge of edges) drawArenaEdgeHazard(fresh.includes(edge) ? this.fresh : this.steady, edge, input);
    for (const [edge, tag] of this.tags) {
      if (fresh.includes(edge)) continue;
      tag.destroy();
      this.tags.delete(edge);
    }
    const bounds = getArenaBounds(input);
    const fontSize = Math.max(10, Math.round(input.cellSize * 0.34));
    for (const edge of fresh) {
      const point = getArenaEdgeMidpoint(edge, bounds, getEdgeBandThickness(input.cellSize) + input.cellSize * 0.95);
      let tag = this.tags.get(edge);
      if (!tag) {
        tag = this.scene.add.text(point.x, point.y, input.newLabel, {
          fontFamily: "Rajdhani, \"Exo 2\", Arial, sans-serif",
          fontSize: `${fontSize}px`,
          fontStyle: "bold",
          color: "#d9a14a",
          backgroundColor: "rgba(8, 10, 14, 0.86)",
          padding: { x: 5, y: 2 }
        }).setOrigin(0.5).setDepth(PLAYER_BASE_DEPTHS.edgeTag);
        this.tags.set(edge, tag);
      }
      tag.setText(input.newLabel).setPosition(point.x, point.y).setFontSize(fontSize);
    }
    this.freshActive = fresh.length > 0;
    if (!this.freshActive) this.fresh.setAlpha(1);
  }

  /** Kare basina: yeni kenarin nabzi (hareket azaltmada sabit). */
  tick(now: number) {
    if (!this.freshActive) return;
    const pulse = this.deps.reducedMotion() ? 1 : 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(now / 260));
    this.fresh.setAlpha(pulse);
    for (const tag of this.tags.values()) tag.setAlpha(0.7 + 0.3 * pulse);
  }

  clear() {
    this.key = "";
    this.freshActive = false;
    this.steady.clear();
    this.fresh.clear();
    for (const tag of this.tags.values()) tag.destroy();
    this.tags.clear();
  }

  destroy() {
    this.clear();
    this.steady.destroy();
    this.fresh.destroy();
  }
}

// ---------------------------------------------------------------- Us kurma kipi

export type BaseGhostInput = {
  preview: BasePlacementPreview;
  cellSize: number;
  /** Kurulamiyorsa kisa sebep (TR/EN, sahneden). */
  reason?: string;
};

/**
 * Us kurma kipinin cizimi: kenar kusagi (zeminde), 2x2 ayak izi ve ussun
 * hayaleti (yesil/kirmizi), sebep yazisi ve gonderilen istegin soluk yankisi.
 */
export class BasePickView {
  private readonly band: Phaser.GameObjects.Graphics;
  private readonly cells: Phaser.GameObjects.Graphics;
  private ghost?: Phaser.GameObjects.Image;
  private echo?: Phaser.GameObjects.Image;
  private label?: Phaser.GameObjects.Text;
  private bandKey = "";

  constructor(private readonly scene: Phaser.Scene, private readonly deps: { reducedMotion: () => boolean }) {
    this.band = scene.add.graphics().setDepth(PLAYER_BASE_DEPTHS.forbidden).setVisible(false);
    this.cells = scene.add.graphics().setDepth(PLAYER_BASE_DEPTHS.ghostCells).setVisible(false);
  }

  /** Kenar kusagi; olcu degismedikce yeniden cizilmiyor. */
  showBand(geometry: ArenaGeometry, margin: number) {
    const key = `${geometry.cols}x${geometry.rows}|${geometry.cellSize}|${geometry.origin.x},${geometry.origin.y}|${margin}`;
    if (key !== this.bandKey) {
      this.bandKey = key;
      this.band.clear();
      drawBaseForbiddenBand(this.band, geometry, margin);
    }
    this.band.setVisible(true);
  }

  showGhost(input: BaseGhostInput) {
    const { preview, cellSize } = input;
    const valid = !preview.issue;
    const size = cellSize * PLAYER_BASE_DISPLAY_CELLS;
    const ghost = this.ghost ?? this.scene.add.image(preview.center.x, preview.center.y, PLAYER_BASE_TEXTURE).setDepth(PLAYER_BASE_DEPTHS.ghost).setAlpha(0.78);
    this.ghost = ghost;
    ghost.setVisible(true).setPosition(preview.center.x, preview.center.y).setDisplaySize(size, size)
      .setTint(valid ? PLAYER_BASE_COLORS.ghostValid : PLAYER_BASE_COLORS.ghostInvalid);
    const rect = preview.rect;
    this.cells.clear().setVisible(true);
    this.cells.fillStyle(valid ? PLAYER_BASE_COLORS.ghostCellValid : PLAYER_BASE_COLORS.ghostCellInvalid, 0.26);
    this.cells.fillRect(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    this.cells.lineStyle(1, valid ? PLAYER_BASE_COLORS.ghostLineValid : PLAYER_BASE_COLORS.ghostLineInvalid, 0.92);
    for (let index = 0; index < BASE_SIZE_CELLS; index += 1) {
      for (let other = 0; other < BASE_SIZE_CELLS; other += 1) {
        this.cells.strokeRect(rect.left + index * cellSize, rect.top + other * cellSize, cellSize, cellSize);
      }
    }
    const reason = valid ? "" : input.reason ?? "";
    if (!reason) {
      this.label?.setVisible(false);
      return;
    }
    const fontSize = Math.max(11, Math.round(cellSize * 0.36));
    const label = this.label ?? this.scene.add.text(0, 0, "", {
      fontFamily: "Rajdhani, \"Exo 2\", Arial, sans-serif",
      fontSize: `${fontSize}px`,
      fontStyle: "bold",
      color: "#fca5a5",
      backgroundColor: "rgba(8, 10, 14, 0.88)",
      padding: { x: 5, y: 2 }
    }).setOrigin(0.5, 0).setDepth(PLAYER_BASE_DEPTHS.ghostLabel);
    this.label = label;
    label.setText(reason).setFontSize(fontSize).setVisible(true).setPosition(preview.center.x, preview.rect.bottom + cellSize * 0.2);
  }

  hideGhost() {
    this.ghost?.setVisible(false);
    this.label?.setVisible(false);
    this.cells.clear().setVisible(false);
  }

  /** Gonderilen istegin yankisi: soluk, nabizli; sunucu onaylayana kadar. */
  showEcho(center: Point, cellSize: number) {
    const size = cellSize * PLAYER_BASE_DISPLAY_CELLS;
    const echo = this.echo ?? this.scene.add.image(center.x, center.y, PLAYER_BASE_TEXTURE).setDepth(PLAYER_BASE_DEPTHS.ghost - 0.5);
    this.echo = echo;
    echo.setVisible(true).setPosition(center.x, center.y).setDisplaySize(size, size).setAlpha(0.5);
  }

  hideEcho() {
    this.echo?.setVisible(false);
  }

  tick(now: number) {
    if (!this.echo?.visible) return;
    this.echo.setAlpha(this.deps.reducedMotion() ? 0.45 : 0.32 + 0.2 * (0.5 + 0.5 * Math.sin(now / 140)));
  }

  /** Kip kapandi: kusak, hayalet ve yanki gidiyor. */
  hide() {
    this.band.setVisible(false);
    this.hideGhost();
    this.hideEcho();
  }

  destroy() {
    this.band.destroy();
    this.cells.destroy();
    this.ghost?.destroy();
    this.echo?.destroy();
    this.label?.destroy();
    this.ghost = undefined;
    this.echo = undefined;
    this.label = undefined;
  }
}

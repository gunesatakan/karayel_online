import type Phaser from "phaser";
import type { CardTileKind, EditableMapData } from "@karayel/shared";
import type { ShapeStamps } from "./shape-stamps";
import type { StampLayer } from "./stamp-layer";

/**
 * Kartla haritaya konan kareler: Bariyer ve Ziftli Zemin.
 *
 * Bariyer celik bir blok: kare kapali. Zift koyu, mat bir leke: dusman
 * ustunden yavas geciyor. Ikisi de duran
 * zemin isareti; hareket ve parilti yok. Sekil bir kez resme basiliyor
 * (`ShapeStamps`), butun kareler tek nesnede (`StampLayer`).
 */
export const CARD_TILE_STYLE = {
  shadow: 0x000000,
  shadowAlpha: 0.5,
  steelEdge: 0x0b0f14,
  steel: 0x4a535d,
  steelPlate: 0x5f6a75,
  steelLight: 0xa7b1bc,
  groove: 0x1f252c,
  tar: 0x0d0a08,
  tarAlpha: 0.9,
  tarBody: 0x2c2118,
  tarBodyAlpha: 0.85,
  tarSheen: 0x8f7a60,
  tarSheenAlpha: 0.6
} as const;

/** Zift lekesinin kac ayri bicimi var; yan yana kareler ayni gorunmesin. */
export const TAR_VARIANTS = 4;

export function getTarVariant(col: number, row: number) {
  return (col * 7 + row * 3) % TAR_VARIANTS;
}

/** Lekenin kenari: merkezden 0,36-0,5 kare uzakta 28 nokta, akmis gibi dilimli. */
export function getTarOutline(size: number, variant: number, scale = 1) {
  return Array.from({ length: 28 }, (_, index) => {
    const angle = index / 28 * Math.PI * 2;
    const wave = Math.sin(angle * 3 + variant * 1.7) * 0.55 + Math.sin(angle * 5 + variant * 2.9) * 0.45;
    const radius = size * (0.43 + wave * 0.065) * scale;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
}

/** Koyu, yapiskan leke: cukur gibi okunmasin diye ic govdesi kenarindan acik, ustunde mat isik. */
export function drawTarTile(graphics: Phaser.GameObjects.Graphics, size: number, variant: number) {
  const style = CARD_TILE_STYLE;
  graphics.fillStyle(style.tar, style.tarAlpha).fillPoints(getTarOutline(size, variant), true);
  graphics.fillStyle(style.tarBody, style.tarBodyAlpha).fillPoints(getTarOutline(size, variant, 0.8), true);
  const turn = variant * 1.3;
  // Kenardan kopmus iki damla.
  for (const [angle, distance, radius] of [[0.9, 0.44, 0.045], [3.6, 0.45, 0.035]]) {
    graphics.fillStyle(style.tar, style.tarAlpha).fillCircle(Math.cos(angle + turn) * size * distance, Math.sin(angle + turn) * size * distance, size * radius);
  }
  // Isik sol ustten: govdenin kenarini izleyen tek yay ve ucunda bir nokta.
  graphics.lineStyle(Math.max(0.6, size * 0.035), style.tarSheen, style.tarSheenAlpha);
  graphics.beginPath();
  graphics.arc(0, 0, size * 0.25, Math.PI * 0.95, Math.PI * 1.45, false);
  graphics.strokePath();
  graphics.fillStyle(style.tarSheen, style.tarSheenAlpha).fillCircle(size * 0.07, -size * 0.24, size * 0.02);
}

function chamfer(reach: number, cut: number) {
  return [
    { x: -reach + cut, y: -reach }, { x: reach - cut, y: -reach }, { x: reach, y: -reach + cut }, { x: reach, y: reach - cut },
    { x: reach - cut, y: reach }, { x: -reach + cut, y: reach }, { x: -reach, y: reach - cut }, { x: -reach, y: -reach + cut }
  ];
}

/** Koseleri pahli celik blok: ustunde ayri bir levha, iki oluk ve dort civata. */
export function drawBarrierTile(graphics: Phaser.GameObjects.Graphics, size: number) {
  const style = CARD_TILE_STYLE;
  const reach = size * 0.43;
  const plate = size * 0.32;
  graphics.fillStyle(style.shadow, style.shadowAlpha).fillPoints(chamfer(reach, size * 0.12).map(({ x, y }) => ({ x: x + size * 0.04, y: y + size * 0.06 })), true);
  graphics.fillStyle(style.steelEdge, 1).fillPoints(chamfer(reach, size * 0.12), true);
  graphics.fillStyle(style.steel, 1).fillPoints(chamfer(reach - size * 0.03, size * 0.11), true);
  graphics.fillStyle(style.steelPlate, 1).fillPoints(chamfer(plate, size * 0.07), true);
  graphics.lineStyle(Math.max(0.6, size * 0.05), style.groove, 1);
  graphics.lineBetween(-plate, -size * 0.1, plate, -size * 0.1);
  graphics.lineBetween(-plate, size * 0.1, plate, size * 0.1);
  // Isik sol ustten: blogun ust ve sol kenarinda ince cizgi.
  graphics.lineStyle(Math.max(0.5, size * 0.03), style.steelLight, 0.85);
  const edge = reach - size * 0.03;
  graphics.strokePoints([{ x: -edge, y: edge - size * 0.11 }, { x: -edge, y: -edge + size * 0.11 }, { x: -edge + size * 0.11, y: -edge }, { x: edge - size * 0.11, y: -edge }], false, false);
  for (const x of [-1, 1]) for (const y of [-1, 1]) graphics.fillStyle(style.groove, 1).fillCircle(x * size * 0.24, y * size * 0.21, size * 0.035);
}

/** Harita anahtarinin eki: kart karesi degisince harita yeniden ciziliyor. */
export function getCardTileRenderKey(map: Pick<EditableMapData, "cardTiles">) {
  return (map.cardTiles ?? []).map((tile) => `${tile.kind}:${tile.col}:${tile.row}`).join(",");
}

/** Bariyer karesi mi: ustune kule kurulmuyor (sunucudaki kural). */
export function isBarrierCell(map: Pick<EditableMapData, "cardTiles">, col: number, row: number) {
  return (map.cardTiles ?? []).some((tile) => tile.kind === "bariyer" && tile.col === col && tile.row === row);
}

export function stampCardTiles(
  layer: StampLayer,
  stamps: ShapeStamps,
  map: Pick<EditableMapData, "cardTiles">,
  metrics: { originX: number; originY: number; cellSize: number }
) {
  const size = metrics.cellSize;
  layer.begin();
  for (const { kind, col, row } of map.cardTiles ?? []) {
    const variant = getTarVariant(col, row);
    const id: `${CardTileKind}|${string}` = kind === "bariyer" ? `bariyer|${size}` : `ziftli-zemin|${size}|${variant}`;
    const stamp = stamps.get(id, size * 0.55, (graphics) => (kind === "bariyer" ? drawBarrierTile(graphics, size) : drawTarTile(graphics, size, variant)));
    layer.add(stamp, metrics.originX + (col + 0.5) * size, metrics.originY + (row + 0.5) * size);
  }
}

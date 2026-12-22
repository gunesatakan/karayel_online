import Phaser from "phaser";

/**
 * Dusmanlarin fosfor siniri: incecik, yogun ve parlak bir hare.
 *
 * Sahibin istegi (2026-12-13): "Dusman gorsellerinin sinirlarina onlari
 * cevreleyecek sekilde bir fosforlu efekt koyalim ki belli olsunlar ...
 * oyunu kastirmasin." 2026-12-22: "yine de yeterli degil. Incecik ama keskin
 * bir hare daha iyi olur", "renk daha yogun parlak ve keskin; dusman
 * gorselini tam sarmalayacak". Eskisi soluk tonda, tek boy dokudandi: dusman
 * ekranda kuculunce renk dagiliyordu. Artik ekrandaki piksel boyunda pisiyor:
 * her dusmanda ayni incelikte, govdenin seklini birebir saran tam opak canli
 * bir cizgi ve disinda ayni rengin cok dar bir parlamasi. Duz karisimli (ADD
 * parlak isinin ustunde kayboluyordu), ici bos; kivilcim, titresim ya da yanip sonme yok.
 *
 * Ucuz: her dusman dokusu ve boy basamagi icin bir kez pisiriliyor (tarayici
 * filtresi yok: siluet cevresinde damgalanip ici oyuluyor). Karede dusman
 * basina tek bir goruntu; kare basina filtre ya da shader yok.
 */

/** Konturun saydamligi. */
export const ENEMY_PHOSPHOR_ALPHA = 1;
/** Parlak cizginin kalinligi, dunya biriminde (kule karesi 34). */
export const ENEMY_CONTOUR_LINE = 0.95;
/** Cizginin disindaki dar parlamanin genisligi, dunya biriminde. */
export const ENEMY_CONTOUR_GLOW_WIDTH = 0.9;
/** Dusuk cozunurlukte cizgi bundan ince olmuyor (tuval pikseli): yoksa kopuk kopuk gorunur. */
const MIN_LINE_PX = 1.4;
/**
 * Konturun tonu: tam doygun kor kizili. Yere indirilmis tonlarin
 * (`getPhosphorTone`) bilerek disinda: soluk hali yetmedi. Kalabalikta
 * atislar soguk tona cekiliyor (`clarity`), bu renk yalnizca dusmanda.
 */
export const ENEMY_PHOSPHOR_TONE = 0xff4326;
/** Parlamanin halkalari: distan ice; ust uste binen damgalar iceri dogru yogunlasiyor. */
const GLOW_RINGS = [{ reach: 1, alpha: 0.05 }, { reach: 0.5, alpha: 0.09 }] as const;

/** Doku ekrandakinin iki kati: govde donerken de kenar keskin kaliyor. */
const OVERSAMPLE = 2;
const MIN_SIZE = 24;
const MAX_SIZE = 384;
/** Boy basamaklari arasindaki oran: yakin boylar ayni dokuyu paylasiyor. */
const SIZE_STEP = 1.15;
/** Doku, boy bundan fazla kayinca degisiyor (nabiz ve sampiyon buyumesi titretmesin). */
const SIZE_HOLD = 1.12;
const STAMPS = 24;

export type EnemyPhosphorTexture = {
  key: string;
  /** Siluetin dokudaki kenari (piksel). */
  size: number;
  /**
   * Isima goruntusunun olcegi = dusman sprite'inin olcegi x bu: isima
   * dokusundaki siluet, kaynak dokunun tamamina karsilik geliyor.
   */
  scaleX: number;
  scaleY: number;
};

const baked = new Map<string, EnemyPhosphorTexture>();

/** Ekranda `screenSize` tuval pikseli kaplayan dusman icin dokudaki siluet kenari. */
export function getEnemyContourSize(screenSize: number) {
  const wanted = Math.min(MAX_SIZE, Math.max(MIN_SIZE, screenSize * OVERSAMPLE));
  return Math.min(MAX_SIZE, Math.round(MIN_SIZE * SIZE_STEP ** Math.round(Math.log(wanted / MIN_SIZE) / Math.log(SIZE_STEP))));
}

/** Eldeki doku bu boya hala uyuyor mu. */
export function fitsEnemyContour(texture: EnemyPhosphorTexture, screenSize: number) {
  const ratio = Math.min(MAX_SIZE, Math.max(MIN_SIZE, screenSize * OVERSAMPLE)) / texture.size;
  return ratio < SIZE_HOLD && ratio > 1 / SIZE_HOLD;
}

/** Cizgi ve parlamanin dokudaki kalinligi (piksel); `renderScale` = dunya birimi basina tuval pikseli. */
export function getEnemyContourWidths(renderScale: number) {
  const line = Math.max(MIN_LINE_PX, ENEMY_CONTOUR_LINE * renderScale) * OVERSAMPLE;
  return { line, glow: line * (ENEMY_CONTOUR_GLOW_WIDTH / ENEMY_CONTOUR_LINE) };
}

/**
 * Dusman dokusunun kontur dokusu: ilk istekte pisiriliyor, sonra onbellekten.
 * Kaynak doku henuz yoksa `undefined` (sonraki karede yeniden deneniyor).
 */
export function getEnemyPhosphorTexture(scene: Phaser.Scene, textureKey: string, screenSize: number, renderScale: number): EnemyPhosphorTexture | undefined {
  const size = getEnemyContourSize(screenSize);
  const widths = getEnemyContourWidths(renderScale);
  const key = `${textureKey}::fosfor:${size}:${Math.round(widths.line * 4)}`;
  const cached = baked.get(key);
  if (cached && scene.textures.exists(cached.key)) return cached;
  const texture = bakeEnemyPhosphor(scene, textureKey, key, size, widths);
  if (texture) baked.set(key, texture);
  return texture;
}

function bakeEnemyPhosphor(scene: Phaser.Scene, textureKey: string, key: string, size: number, widths: { line: number; glow: number }): EnemyPhosphorTexture | undefined {
  if (!scene.textures.exists(textureKey)) return undefined;
  const source = scene.textures.get(textureKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  const width = source?.width ?? 0;
  const height = source?.height ?? 0;
  if (!source || width <= 0 || height <= 0) return undefined;

  const pad = Math.ceil(widths.line + widths.glow) + 2;
  const silhouette = document.createElement("canvas");
  silhouette.width = size;
  silhouette.height = size;
  const shape = silhouette.getContext("2d");
  if (!shape) return undefined;
  shape.imageSmoothingQuality = "high";
  // Uc kez ust uste: yari saydam kenar doluyor, cizgi keskin basliyor.
  for (let pass = 0; pass < 3; pass += 1) shape.drawImage(source, 0, 0, size, size);

  if (scene.textures.exists(key)) scene.textures.remove(key);
  const canvas = scene.textures.createCanvas(key, size + pad * 2, size + pad * 2);
  const context = canvas?.getContext();
  if (!canvas || !context) return undefined;
  shape.globalCompositeOperation = "source-in";
  shape.fillStyle = `#${ENEMY_PHOSPHOR_TONE.toString(16).padStart(6, "0")}`;
  shape.fillRect(0, 0, size, size);
  const stamp = (radius: number, alpha: number) => {
    context.globalAlpha = alpha;
    for (let index = 0; index < STAMPS; index += 1) {
      const angle = (index / STAMPS) * Math.PI * 2;
      context.drawImage(silhouette, pad + Math.cos(angle) * radius, pad + Math.sin(angle) * radius);
    }
  };
  for (const ring of GLOW_RINGS) stamp(widths.line + widths.glow * ring.reach, ring.alpha);
  // Tam opak cizgi; yarim yaricap da damgalaniyor ki ince bacaklarda bosluk kalmasin.
  stamp(widths.line, 1);
  stamp(widths.line / 2, 1);
  context.globalAlpha = 1;
  // Ici oyuluyor: yarali (yari saydam) govdenin icinden cizgi gorunmuyor.
  context.globalCompositeOperation = "destination-out";
  context.drawImage(source, pad, pad, size, size);
  context.globalCompositeOperation = "source-over";
  canvas.refresh();
  return { key, size, scaleX: width / size, scaleY: height / size };
}

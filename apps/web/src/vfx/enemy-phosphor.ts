import Phaser from "phaser";

/**
 * Dusmanlarin fosfor siniri: kil inceliginde, keskin ve parlak bir hare.
 *
 * Sahibin istegi (2026-12-13): "Dusman gorsellerinin sinirlarina onlari
 * cevreleyecek sekilde bir fosforlu efekt koyalim ki belli olsunlar ...
 * oyunu kastirmasin." 2026-12-22: "yine de yeterli degil. Incecik ama keskin
 * bir hare daha iyi olur", "renk daha yogun parlak ve keskin; dusman
 * gorselini tam sarmalayacak". Eskisi soluk tonda, tek boy dokudandi: dusman
 * ekranda kuculunce renk dagiliyordu. Artik ekrandaki piksel boyunda pisiyor:
 * her dusmanda ayni incelikte, govdenin seklini birebir saran tam opak canli
 * bir cizgi. Kenarindaki yari saydam pikseller sertlestiriliyor, disinda
 * parlama yok ("biraz daha incelt ve keskinligi yukselt"). Duz karisimli (ADD
 * parlak isinin ustunde kayboluyordu), ici bos; kivilcim, titresim ya da
 * yanip sonme yok.
 *
 * Ucuz: her dusman dokusu ve boy basamagi icin bir kez pisiriliyor (tarayici
 * filtresi yok: siluet cevresinde damgalanip ici oyuluyor). Karede dusman
 * basina tek bir goruntu; kare basina filtre ya da shader yok.
 */

/** Konturun saydamligi. */
export const ENEMY_PHOSPHOR_ALPHA = 1;
/** Parlak cizginin kalinligi, dunya biriminde (kule karesi 34). */
export const ENEMY_CONTOUR_LINE = 0.34;
/** Dusuk cozunurlukte cizgi bundan ince olmuyor (tuval pikseli): yoksa kopuk kopuk gorunur. */
const MIN_LINE_PX = 1;
/**
 * Konturun tonu: tam doygun neon kizil ("neonsal parlaklik ekle ama cevreye
 * yayilmasin"); turuncuya kayinca toprakta pas gibi kaliyor. Yere indirilmis
 * tonlarin (`getPhosphorTone`) bilerek disinda: soluk hali yetmedi. Kalabalikta
 * atislar soguk tona cekiliyor (`clarity`), bu renk yalnizca dusmanda.
 */
export const ENEMY_PHOSPHOR_TONE = 0xff4141;

/** Doku ekrandakinin iki kati: govde donerken de kenar keskin kaliyor. */
const OVERSAMPLE = 2;
const MIN_SIZE = 24;
const MAX_SIZE = 384;
/** Boy basamaklari arasindaki oran: yakin boylar ayni dokuyu paylasiyor. */
const SIZE_STEP = 1.15;
/** Doku, boy bundan fazla kayinca degisiyor (nabiz ve sampiyon buyumesi titretmesin). */
const SIZE_HOLD = 1.12;
const STAMPS = 24;
/** Cizginin kenari: bu opakligin (0-255) alti atiliyor, ustu hizla doluyor. */
const EDGE_ALPHA = 96;
const EDGE_GAIN = 4;
/** Siluetin bu orandan kucuk kopuk parcalari leke: cevresine cizgi cekilmiyor. */
const SPECK_AREA = 0.0009;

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

/** Cizginin dokudaki kalinligi (piksel); `renderScale` = dunya birimi basina tuval pikseli. */
export function getEnemyContourLine(renderScale: number) {
  return Math.max(MIN_LINE_PX, ENEMY_CONTOUR_LINE * renderScale) * OVERSAMPLE;
}

/**
 * Dusman dokusunun kontur dokusu: ilk istekte pisiriliyor, sonra onbellekten.
 * Kaynak doku henuz yoksa `undefined` (sonraki karede yeniden deneniyor).
 */
export function getEnemyPhosphorTexture(scene: Phaser.Scene, textureKey: string, screenSize: number, renderScale: number): EnemyPhosphorTexture | undefined {
  const size = getEnemyContourSize(screenSize);
  const line = getEnemyContourLine(renderScale);
  const key = `${textureKey}::fosfor:${size}:${Math.round(line * 4)}`;
  const cached = baked.get(key);
  if (cached && scene.textures.exists(cached.key)) return cached;
  const texture = bakeEnemyPhosphor(scene, textureKey, key, size, line);
  if (texture) baked.set(key, texture);
  return texture;
}

/** RGBA pikselerde govdeden kopuk kucuk lekeleri siler (`data` yerinde degisiyor). */
export function clearContourSpecks(data: Uint8ClampedArray, size: number) {
  const limit = size * size * SPECK_AREA;
  const seen = new Uint8Array(size * size);
  for (let start = 0; start < seen.length; start += 1) {
    if (seen[start] || data[start * 4 + 3] === 0) continue;
    const part = [start];
    seen[start] = 1;
    for (let head = 0; head < part.length; head += 1) {
      const x = part[head] % size;
      const y = (part[head] - x) / size;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(size - 1, y + 1); ny += 1) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(size - 1, x + 1); nx += 1) {
          const next = ny * size + nx;
          if (seen[next] || data[next * 4 + 3] === 0) continue;
          seen[next] = 1;
          part.push(next);
        }
      }
    }
    if (part.length < limit) for (const index of part) data[index * 4 + 3] = 0;
  }
}

function bakeEnemyPhosphor(scene: Phaser.Scene, textureKey: string, key: string, size: number, line: number): EnemyPhosphorTexture | undefined {
  if (!scene.textures.exists(textureKey)) return undefined;
  const source = scene.textures.get(textureKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  const width = source?.width ?? 0;
  const height = source?.height ?? 0;
  if (!source || width <= 0 || height <= 0) return undefined;

  const pad = Math.ceil(line) + 2;
  const silhouette = document.createElement("canvas");
  silhouette.width = size;
  silhouette.height = size;
  const shape = silhouette.getContext("2d", { willReadFrequently: true });
  if (!shape) return undefined;
  shape.imageSmoothingQuality = "high";
  // Uc kez ust uste: yari saydam kenar doluyor, cizgi keskin basliyor.
  for (let pass = 0; pass < 3; pass += 1) shape.drawImage(source, 0, 0, size, size);
  const body = shape.getImageData(0, 0, size, size);
  clearContourSpecks(body.data, size);
  shape.putImageData(body, 0, 0);

  if (scene.textures.exists(key)) scene.textures.remove(key);
  const canvas = scene.textures.createCanvas(key, size + pad * 2, size + pad * 2);
  const context = canvas?.getContext();
  if (!canvas || !context) return undefined;
  shape.globalCompositeOperation = "source-in";
  shape.fillStyle = `#${ENEMY_PHOSPHOR_TONE.toString(16).padStart(6, "0")}`;
  shape.fillRect(0, 0, size, size);
  // Yarim yaricap da damgalaniyor ki ince bacaklarda bosluk kalmasin.
  for (const radius of [line, line / 2]) {
    for (let index = 0; index < STAMPS; index += 1) {
      const angle = (index / STAMPS) * Math.PI * 2;
      context.drawImage(silhouette, pad + Math.cos(angle) * radius, pad + Math.sin(angle) * radius);
    }
  }
  // Ust uste binen damgalarin yumusak kenari sertlesiyor: cizgi keskin bitiyor.
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let index = 0; index < pixels.data.length; index += 4) {
    pixels.data[index] = ENEMY_PHOSPHOR_TONE >> 16;
    pixels.data[index + 1] = (ENEMY_PHOSPHOR_TONE >> 8) & 0xff;
    pixels.data[index + 2] = ENEMY_PHOSPHOR_TONE & 0xff;
    pixels.data[index + 3] = Math.max(0, Math.min(255, (pixels.data[index + 3] - EDGE_ALPHA) * EDGE_GAIN));
  }
  context.putImageData(pixels, 0, 0);
  // Ici oyuluyor: yarali (yari saydam) govdenin icinden cizgi gorunmuyor.
  // Oyuk govdeden bir doku pikseli dar: govdenin yumusak kenarinin altinda
  // cizgi tam renkte kaliyor, incecik cizgi solmuyor.
  shape.clearRect(0, 0, size, size);
  shape.globalCompositeOperation = "source-over";
  shape.drawImage(source, 0, 0, size, size);
  shape.globalCompositeOperation = "destination-in";
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) shape.drawImage(source, x, y, size, size);
  context.globalCompositeOperation = "destination-out";
  context.drawImage(silhouette, pad, pad);
  context.globalCompositeOperation = "source-over";
  canvas.refresh();
  return { key, size, scaleX: width / size, scaleY: height / size };
}

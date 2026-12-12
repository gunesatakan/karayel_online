import Phaser from "phaser";
import { getPhosphorTone } from "./phosphor";

/**
 * Dusmanlarin fosfor siniri.
 *
 * Sahibin istegi (2026-12-13): "Dusman gorsellerinin sinirlarina onlari
 * cevreleyecek sekilde bir fosforlu efekt koyalim ki belli olsunlar.
 * Dusmanlarin fosforlu efekti mermilere gore daha dusuk olsun ve oyunu
 * kastirmasin." Govdenin silueti boyunca, disinda ince bir ADD isima; ici
 * bos (govde ustunu ortuyor). Mermilerin fosforu gibi yalnizca isik:
 * kivilcim, titresim ya da yanip sonme yok.
 *
 * Ucuz: her dusman dokusu icin bir kez, kucuk bir tuvalde siluetten isima
 * dokusu pisiriliyor (tarayici filtresi yok: siluet cevresinde halkalar
 * halinde damgalanip ici oyuluyor). Karede dusman basina tek bir ADD
 * goruntu, hepsi ayni derinlikte toplu ciziliyor; kare basina filtre ya da
 * shader yok.
 */

/** Isimanin saydamligi: mermilerin en sonuk halesinden (seviye 1) belirgin asagi. */
export const ENEMY_PHOSPHOR_ALPHA = 0.36;
/**
 * Siluetin isima dokusundaki kenari (piksel). Ekranda dusman ~30-90 piksel;
 * isima yumusak oldugu icin bu kadari yetiyor (kaynak doku 512).
 */
export const ENEMY_PHOSPHOR_TEXTURE_SIZE = 128;
/** Isimanin siluetten disari tastigi: siluet kenarinin orani. */
export const ENEMY_PHOSPHOR_SPREAD = 0.09;
/**
 * Isimanin tonu: dusmani "dusman" diye okutan, yere indirilmis bir kizil
 * (`getPhosphorTone`: doygunluk sinirli, seker renk degil).
 */
export const ENEMY_PHOSPHOR_TONE = getPhosphorTone(0xc2413b);

/** Halkalar: siluete yakin olan koyu, distaki sonuk; her halkada esit aralikli damga. */
const RINGS: readonly { radius: number; alpha: number }[] = [
  { radius: 0.34, alpha: 0.45 },
  { radius: 0.67, alpha: 0.24 },
  { radius: 1, alpha: 0.1 }
];
const STAMPS_PER_RING = 12;

export type EnemyPhosphorTexture = {
  key: string;
  /**
   * Isima goruntusunun olcegi = dusman sprite'inin olcegi x bu: isima
   * dokusundaki siluet, kaynak dokunun tamamina karsilik geliyor.
   */
  scaleX: number;
  scaleY: number;
};

const baked = new Map<string, EnemyPhosphorTexture>();

export function getEnemyPhosphorTextureKey(textureKey: string) {
  return `${textureKey}::fosfor`;
}

/**
 * Dusman dokusunun isima dokusu: ilk istekte pisiriliyor, sonra onbellekten.
 * Kaynak doku henuz yoksa `undefined` (sonraki karede yeniden deneniyor).
 */
export function getEnemyPhosphorTexture(scene: Phaser.Scene, textureKey: string): EnemyPhosphorTexture | undefined {
  const cached = baked.get(textureKey);
  if (cached && scene.textures.exists(cached.key)) return cached;
  const texture = bakeEnemyPhosphor(scene, textureKey);
  if (texture) baked.set(textureKey, texture);
  return texture;
}

function bakeEnemyPhosphor(scene: Phaser.Scene, textureKey: string): EnemyPhosphorTexture | undefined {
  if (!scene.textures.exists(textureKey)) return undefined;
  const source = scene.textures.get(textureKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  const width = source?.width ?? 0;
  const height = source?.height ?? 0;
  if (!source || width <= 0 || height <= 0) return undefined;

  const size = ENEMY_PHOSPHOR_TEXTURE_SIZE;
  const spread = Math.max(2, Math.round(size * ENEMY_PHOSPHOR_SPREAD));
  const pad = spread + 2;
  // Siluet: dokunun alfasi, beyaz.
  const silhouette = document.createElement("canvas");
  silhouette.width = size;
  silhouette.height = size;
  const shape = silhouette.getContext("2d");
  if (!shape) return undefined;
  shape.drawImage(source, 0, 0, size, size);
  shape.globalCompositeOperation = "source-in";
  shape.fillStyle = "#ffffff";
  shape.fillRect(0, 0, size, size);

  const key = getEnemyPhosphorTextureKey(textureKey);
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const canvas = scene.textures.createCanvas(key, size + pad * 2, size + pad * 2);
  const context = canvas?.getContext();
  if (!canvas || !context) return undefined;
  // Siluetin cevresinde halkalar: ust uste binen damgalar kenarda koyu,
  // disa dogru sonen yumusak bir isima birakiyor.
  for (const ring of RINGS) {
    context.globalAlpha = ring.alpha;
    for (let index = 0; index < STAMPS_PER_RING; index += 1) {
      const angle = (index / STAMPS_PER_RING) * Math.PI * 2 + ring.radius;
      context.drawImage(silhouette, pad + Math.cos(angle) * spread * ring.radius, pad + Math.sin(angle) * spread * ring.radius);
    }
  }
  // Ici oyuluyor: govde ustunu ortuyor, isima yalnizca disinda kaliyor.
  context.globalAlpha = 1;
  context.globalCompositeOperation = "destination-out";
  context.drawImage(silhouette, pad, pad);
  context.globalCompositeOperation = "source-over";
  canvas.refresh();
  return { key, scaleX: width / size, scaleY: height / size };
}

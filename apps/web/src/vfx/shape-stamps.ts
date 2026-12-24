import type Phaser from "phaser";

/**
 * Degismeyen cizgisel sekilleri bir kez cizip resim olarak kullanmak.
 *
 * Phaser'da `Graphics` degismese de her karede bastan ucgenleniyor: bir halka
 * cizgisi 100 parca, kalinsa parca basina uc dortgen. 17 kulenin seviye
 * halkasi tek basina karede 82 bin kose ve 2,3 MB yukleme ediyordu
 * (2026-12-24, butun cizimin %90'i) ve telefonu isitan buydu. Burada ayni
 * `Graphics` ayni cizim komutlariyla bir kez dokuya basiliyor; karede sekil
 * basina tek dortgen kaliyor.
 *
 * Doku ekrandakinin iki kati; sekil bir kez de onun iki katina cizilip
 * indiriliyor, yani piksel basina 16 ornek. Dogrudan basilinca (4 duzgun
 * ornek) halkanin kenari ekranin yumusatmasindan basamakli kaliyordu.
 */
export const STAMP_OVERSAMPLE = 2;
/** Bu kadar doku birikince kullanilmayanlar birakiliyor. */
export const STAMP_PRUNE_AT = 48;

/** `half`: dokunun yari kenari, dunya biriminde. */
export type ShapeStamp = { key: string; scale: number; half: number };

/**
 * Dokunun kenari (piksel): dordun kati, boylece merkez ekran pikselleriyle
 * hizali. Ikinin kuvveti degil: Phaser o boylara mipmap suzgeci takiyor ama
 * cizilen dokunun mipmap'i yok, sekil bos gorunurdu.
 */
export function getStampSide(half: number, pixelsPerUnit: number) {
  const side = Math.max(12, Math.ceil(half * 2 * pixelsPerUnit / 4) * 4);
  return (side & (side - 1)) === 0 ? side + 4 : side;
}

export class ShapeStamps {
  /** Doku kaybolunca (WebGL baglami yenilendi) artiyor: kullananlar yeniden istiyor. */
  version = 0;
  private readonly stamps = new Map<string, ShapeStamp>();
  private serial = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly getRenderScale: () => number) {
    // Baglam donunce Phaser cizilmis dokulari bos olarak geri kuruyor.
    scene.game.renderer.on("restorewebgl", this.invalidate, this);
  }

  get size() {
    return this.stamps.size;
  }

  /**
   * `id` seklin butun girdilerini tasimali. `draw` sekli (0, 0) merkezine
   * dunya biriminde ciziyor; `half` merkezden en uzak noktasini kapsamali.
   */
  get(id: string, half: number, draw: (graphics: Phaser.GameObjects.Graphics) => void): ShapeStamp {
    const pixelsPerUnit = this.getRenderScale() * STAMP_OVERSAMPLE;
    const stampId = `${id}@${pixelsPerUnit.toFixed(3)}`;
    const known = this.stamps.get(stampId);
    if (known) return known;
    const side = getStampSide(half, pixelsPerUnit);
    this.serial += 1;
    const key = `shape-stamp-${this.serial}`;
    if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    const fineKey = `${key}-fine`;
    const fine = this.scene.textures.addDynamicTexture(fineKey, side * 2, side * 2);
    const graphics = this.scene.make.graphics({}, false);
    draw(graphics);
    graphics.setScale(pixelsPerUnit * 2);
    fine?.draw(graphics, side, side);
    graphics.destroy();
    const texture = this.scene.textures.addDynamicTexture(key, side, side);
    const image = this.scene.make.image({ key: fineKey }, false).setScale(0.5);
    texture?.draw(image, side / 2, side / 2);
    image.destroy();
    this.scene.textures.remove(fineKey);
    const stamp = { key, scale: 1 / pixelsPerUnit, half: side / 2 / pixelsPerUnit };
    this.stamps.set(stampId, stamp);
    return stamp;
  }

  /** Ekran olcegi degistikce eski boylar birikmesin; `used` hala gorunen dokular. */
  prune(used: ReadonlySet<string>) {
    if (this.stamps.size <= STAMP_PRUNE_AT) return;
    for (const [id, stamp] of this.stamps) {
      if (used.has(stamp.key)) continue;
      this.stamps.delete(id);
      this.scene.textures.remove(stamp.key);
    }
  }

  destroy() {
    this.scene.game.renderer.off("restorewebgl", this.invalidate, this);
    for (const stamp of this.stamps.values()) this.scene.textures.remove(stamp.key);
    this.stamps.clear();
  }

  private invalidate() {
    this.version += 1;
    // Dokular hemen silinmiyor: goruntuler yenisini alana kadar onlara bagli.
    this.stamps.clear();
  }
}

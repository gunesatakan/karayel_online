import type Phaser from "phaser";
import type { ShapeStamp } from "./shape-stamps";

/**
 * Cok sayida kucuk hazir resmi tek nesneyle basmak.
 *
 * Phaser'da her nesnenin kendi gideri var: dusman basina iki can cubugu ve
 * iki halka resmi, 80 dusmanda karede 320 nesne demek ve kazanci geri yerdi.
 * Katman kendi listesindeki dortgenleri ayni toplu cizime pes pese ekliyor;
 * sahnede tek nesne olarak duruyor. Liste her karede bastan kuruluyor
 * (`begin`, `add`, `addBar`).
 */
type LayerQuad = {
  frame: Phaser.Textures.Frame;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Dokunun yatay dilimi (0..1); dikeyde hep tamami. */
  s0: number;
  s1: number;
  alpha: number;
  /** Carpim rengi: beyaz sekil bu renge boyaniyor (0xffffff: oldugu gibi). */
  color: number;
};

/** Ortasi uzayan cubuk: uclari `radius` yaricapli, basildigi genislik `width`. */
export type BarStamp = { stamp: ShapeStamp; width: number; height: number };

/** Cubugun basildigi genislik: iki yuvarlak uc ve aralarinda 2 birim duz orta. */
export function getBarStampWidth(radius: number) {
  return radius * 2 + 2;
}

export type BarSlice = { x0: number; x1: number; s0: number; s1: number };

/**
 * `x`ten baslayan `width` genisligindeki cubugun yatay dilimleri: uclar
 * oldugu gibi, orta uzuyor. Basildigindan dar cubuk tek dilim, sikisik.
 */
export function getBarSlices(x: number, width: number, stampWidth: number, half: number): BarSlice[] {
  if (width <= stampWidth) {
    const reach = half * width / stampWidth;
    const center = x + width / 2;
    return [{ x0: center - reach, x1: center + reach, s0: 0, s1: 1 }];
  }
  const margin = half - stampWidth / 2;
  const cap = stampWidth / 2 - 0.5;
  const s = (half - 0.5) / (half * 2);
  return [
    { x0: x - margin, x1: x + cap, s0: 0, s1: s },
    { x0: x + cap, x1: x + width - cap, s0: s, s1: 1 - s },
    { x0: x + width - cap, x1: x + width + margin, s0: 1 - s, s1: 1 }
  ];
}

export class StampLayer {
  private readonly object: Phaser.GameObjects.Image;
  private readonly quads: LayerQuad[] = [];
  private count = 0;

  constructor(private readonly scene: Phaser.Scene, depth: number) {
    this.object = scene.add.image(0, 0, "__DEFAULT").setDepth(depth).setVisible(false);
    const target = this.object as unknown as { renderWebGL: unknown; renderCanvas: unknown };
    target.renderWebGL = (_renderer: unknown, _src: unknown, camera: Phaser.Cameras.Scene2D.Camera) => this.renderWebGL(camera);
    target.renderCanvas = (renderer: Phaser.Renderer.Canvas.CanvasRenderer, _src: unknown, camera: Phaser.Cameras.Scene2D.Camera) => this.renderCanvas(renderer, camera);
  }

  get size() {
    return this.count;
  }

  begin() {
    this.count = 0;
    this.object.setVisible(false);
  }

  /** Damgayi (x, y) merkezine basar; `grow` basildigi boya gore buyutme. */
  add(stamp: ShapeStamp, x: number, y: number, alpha = 1, grow = 1, color = 0xffffff) {
    const reach = stamp.half * grow;
    this.push(stamp, x - reach, y - reach, x + reach, y + reach, 0, 1, alpha, color);
  }

  /** Sol ust kosesi (x, y) olan `width` genisliginde cubuk. */
  addBar(bar: BarStamp, x: number, y: number, width: number, alpha = 1) {
    if (!(width > 0)) return;
    const { stamp } = bar;
    const center = y + bar.height / 2;
    for (const slice of getBarSlices(x, width, bar.width, stamp.half)) {
      this.push(stamp, slice.x0, center - stamp.half, slice.x1, center + stamp.half, slice.s0, slice.s1, alpha);
    }
  }

  /** Listedeki dokular: `ShapeStamps.prune` bunlari birakmasin. */
  collectKeys(used: Set<string>) {
    for (let index = 0; index < this.count; index += 1) used.add(this.quads[index].frame.texture.key);
  }

  private push(stamp: ShapeStamp, x0: number, y0: number, x1: number, y1: number, s0: number, s1: number, alpha: number, color = 0xffffff) {
    if (this.count === 0) this.object.setVisible(true);
    const frame = this.scene.textures.getFrame(stamp.key);
    const quad = this.quads[this.count];
    if (quad) {
      quad.frame = frame;
      quad.x0 = x0;
      quad.y0 = y0;
      quad.x1 = x1;
      quad.y1 = y1;
      quad.s0 = s0;
      quad.s1 = s1;
      quad.alpha = alpha;
      quad.color = color;
    } else {
      this.quads.push({ frame, x0, y0, x1, y1, s0, s1, alpha, color });
    }
    this.count += 1;
  }

  /** `MultiPipeline.batchSprite` ile ayni yol, dortgen basina nesne olmadan. */
  private renderWebGL(camera: Phaser.Cameras.Scene2D.Camera) {
    const object = this.object;
    const pipeline = object.pipeline as Phaser.Renderer.WebGL.Pipelines.MultiPipeline;
    (camera as unknown as { addToRenderList(child: unknown): void }).addToRenderList(object);
    pipeline.manager?.set(pipeline, object);
    const { a, b, c, d, e, f } = (camera as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix }).matrix;
    const { scrollX, scrollY } = camera;
    for (let index = 0; index < this.count; index += 1) {
      const quad = this.quads[index];
      const { frame } = quad;
      const x0 = quad.x0 - scrollX;
      const y0 = quad.y0 - scrollY;
      const x1 = quad.x1 - scrollX;
      const y1 = quad.y1 - scrollY;
      const span = frame.u1 - frame.u0;
      // Ton alt baytlarda, sahnenin alfasi ust baytta (`getTintAppendFloatAlpha`).
      const tint = ((((quad.alpha * camera.alpha * 255) & 0xff) << 24) | quad.color) >>> 0;
      if (pipeline.shouldFlush(6)) pipeline.flush();
      const unit = pipeline.setGameObject(object, frame);
      pipeline.batchQuad(
        object,
        x0 * a + y0 * c + e, x0 * b + y0 * d + f,
        x0 * a + y1 * c + e, x0 * b + y1 * d + f,
        x1 * a + y1 * c + e, x1 * b + y1 * d + f,
        x1 * a + y0 * c + e, x1 * b + y0 * d + f,
        frame.u0 + span * quad.s0, frame.v0, frame.u0 + span * quad.s1, frame.v1,
        tint, tint, tint, tint, 0, frame.source.glTexture!, unit
      );
    }
  }

  private renderCanvas(renderer: Phaser.Renderer.Canvas.CanvasRenderer, camera: Phaser.Cameras.Scene2D.Camera) {
    const context = renderer.currentContext;
    const { a, b, c, d, e, f } = (camera as unknown as { matrix: Phaser.GameObjects.Components.TransformMatrix }).matrix;
    context.save();
    context.setTransform(a, b, c, d, e, f);
    for (let index = 0; index < this.count; index += 1) {
      const quad = this.quads[index];
      const { width, height, source } = quad.frame;
      context.globalAlpha = quad.alpha * camera.alpha;
      context.drawImage(
        source.image as CanvasImageSource,
        width * quad.s0, 0, width * (quad.s1 - quad.s0), height,
        quad.x0 - camera.scrollX, quad.y0 - camera.scrollY, quad.x1 - quad.x0, quad.y1 - quad.y0
      );
    }
    context.restore();
  }
}

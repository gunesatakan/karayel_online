import type Phaser from "phaser";

/**
 * Gece ve gunduz: zeminin isigi oyun saatiyle doner.
 *
 * Yalnizca zemin degisiyor. Dusman, mermi, kule ve yazilar ayni parlaklikta
 * kaliyor; gece secilebilirlik azalmiyor, artiyor. Oyun kurali yok.
 *
 * Maliyet: zeminin renk carpani (bedava), gunduz gunesin, gece lambalarin tek
 * resmi (ikisi birden yalnizca gecislerde). Butun
 * lambalar tek resme basiliyor; resim yalnizca kule ya da kaynak degisince
 * yenileniyor. "lighten" ile basildigi icin yan yana kulelerin isigi toplanip
 * zemini beyazlatmiyor.
 */
export const DAY_SECONDS = 80;
export const DUSK_SECONDS = 20;
export const NIGHT_SECONDS = 60;
export const DAWN_SECONDS = 20;
export const DAY_CYCLE_SECONDS = DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS + DAWN_SECONDS;

export const DAY_TINT = 0xfff2dc;
export const DUSK_TINT = 0xd88a60;
export const NIGHT_TINT = 0x3a58a8;
export const DAWN_TINT = 0xb08ca8;
/** Gunesin zemine ekledigi isik: carpan zemini kendi renginden acik yapamiyor. */
export const SUN_COLOR = 0xffd9a0;
export const SUN_STRENGTH = 0.045;

/** Zeminle ayni yerde, arena disini orten katmanin (1) altinda: isik disari tasmiyor. */
export const LAMP_DEPTH = 0.97;
/** Isik haritasinin cozunurlugu: dunya birimi basina piksel. Yumusak lekeye yetiyor. */
export const LAMP_MAP_SCALE = 0.5;
/** Lambanin merkezden kenara sonumu (uzaklik payi, siddet). */
export const LAMP_FALLOFF: readonly (readonly [number, number])[] = [[0, 1], [0.35, 0.5], [0.7, 0.13], [1, 0]];

/** Isik renkleri; kizil yalnizca dusmanin oldugu icin hicbiri kirmizi degil. */
export const NIGHT_LAMP_COLORS = {
  tower: 0xffb868, nexus: 0x6fc8ff,
  energy: 0x4fd8ff, gunpowder: 0xffb050, mystic: 0xa06cff, plasma: 0xff9a4a, iron: 0xc8a888
} as const;

export type DayLight = { tint: number; lamps: number };
/** `strength`: merkezde zemine eklenen isik (0..1). */
export type Lamp = { x: number; y: number; radius: number; color: number; strength: number };

const smooth = (value: number) => value * value * (3 - 2 * value);

function mixTint(from: number, to: number, amount: number) {
  let mixed = 0;
  for (const shift of [16, 8, 0]) {
    const a = (from >> shift) & 255;
    const b = (to >> shift) & 255;
    mixed |= Math.round(a + (b - a) * amount) << shift;
  }
  return mixed;
}

/** Oyun saatinin (saniye) isigi. Sifir gunduzun basi: oyun aydinlikta basliyor. */
export function getDayLight(clockSeconds: number): DayLight {
  const clock = Number.isFinite(clockSeconds) ? clockSeconds : 0;
  let time = ((clock % DAY_CYCLE_SECONDS) + DAY_CYCLE_SECONDS) % DAY_CYCLE_SECONDS;
  if (time < DAY_SECONDS) return { tint: DAY_TINT, lamps: 0 };
  time -= DAY_SECONDS;
  if (time < DUSK_SECONDS) return blendThrough(DAY_TINT, DUSK_TINT, NIGHT_TINT, time / DUSK_SECONDS, false);
  time -= DUSK_SECONDS;
  if (time < NIGHT_SECONDS) return { tint: NIGHT_TINT, lamps: 1 };
  time -= NIGHT_SECONDS;
  return blendThrough(NIGHT_TINT, DAWN_TINT, DAY_TINT, time / DAWN_SECONDS, true);
}

function blendThrough(from: number, middle: number, to: number, progress: number, rising: boolean): DayLight {
  const tint = progress < 0.5 ? mixTint(from, middle, smooth(progress * 2)) : mixTint(middle, to, smooth(progress * 2 - 1));
  const lamps = smooth(progress);
  return { tint, lamps: rising ? 1 - lamps : lamps };
}

/**
 * Sunucu saati saniyede bir atliyor; gosterilen saat arada kendi akiyor.
 * Sunucu durursa (duraklatma) en fazla bir saniye ileride bekliyor.
 */
export function advanceShownClock(shown: number | undefined, server: number, frameMs: number) {
  if (shown === undefined || shown < server - 2 || shown > server + 2) return server;
  return Math.max(shown, Math.min(server + 1, shown + Math.max(0, frameMs) / 1000));
}

export type LampBounds = { left: number; top: number; width: number; height: number };

const LAMP_TEXTURE_KEY = "day-night-lamps";

export class DayNightView {
  private image?: Phaser.GameObjects.Image;
  private sun?: Phaser.GameObjects.Image;
  private lampKey = "";
  private shownClock?: number;
  private light: DayLight = getDayLight(0);

  constructor(private readonly scene: Phaser.Scene) {}

  get tint() {
    return this.light.tint;
  }

  get lampStrength() {
    return this.light.lamps;
  }

  /** Kare basina. `serverClock` yoksa (eski sunucu) gunduz. */
  tick(serverClock: number | undefined, frameMs: number, terrain: Phaser.GameObjects.Image | undefined) {
    this.shownClock = advanceShownClock(this.shownClock, serverClock ?? 0, frameMs);
    this.light = getDayLight(this.shownClock);
    if (terrain?.active && terrain.tintTopLeft !== this.light.tint) terrain.setTint(this.light.tint);
    this.image?.setAlpha(this.light.lamps).setVisible(this.light.lamps > 0.004);
    if (!terrain?.active) return;
    // 1: Phaser.BlendModes.ADD (bu dosya testte Phaser'siz yukleniyor).
    if (!this.sun?.active) this.sun = this.scene.add.image(0, 0, "__WHITE").setDepth(LAMP_DEPTH).setBlendMode(1).setTint(SUN_COLOR);
    const sun = (1 - this.light.lamps) * SUN_STRENGTH;
    this.sun.setPosition(terrain.x, terrain.y).setDisplaySize(terrain.displayWidth, terrain.displayHeight).setAlpha(sun).setVisible(sun > 0.002);
  }

  /** Lambalar ya da arena degismedikce hicbir sey cizmiyor. */
  setLamps(lamps: readonly Lamp[], bounds: LampBounds) {
    const key = `${bounds.left},${bounds.top},${bounds.width},${bounds.height}|${lamps
      .map((lamp) => `${Math.round(lamp.x)},${Math.round(lamp.y)},${Math.round(lamp.radius)},${lamp.color},${lamp.strength}`)
      .join(";")}`;
    if (key === this.lampKey && this.image?.active) return;
    const width = Math.max(2, Math.ceil(bounds.width * LAMP_MAP_SCALE));
    const height = Math.max(2, Math.ceil(bounds.height * LAMP_MAP_SCALE));
    const textures = this.scene.textures;
    let texture = textures.exists(LAMP_TEXTURE_KEY) ? textures.get(LAMP_TEXTURE_KEY) as Phaser.Textures.CanvasTexture : undefined;
    if (texture && (texture.width !== width || texture.height !== height)) {
      this.image?.destroy();
      this.image = undefined;
      textures.remove(LAMP_TEXTURE_KEY);
      texture = undefined;
    }
    texture ??= textures.createCanvas(LAMP_TEXTURE_KEY, width, height) ?? undefined;
    if (!texture) return;
    this.lampKey = key;
    paintLamps(texture.getContext(), lamps, bounds, width, height);
    texture.refresh();
    if (!this.image?.active) this.image = this.scene.add.image(0, 0, LAMP_TEXTURE_KEY).setDepth(LAMP_DEPTH).setBlendMode(1);
    this.image.setPosition(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
      .setDisplaySize(bounds.width, bounds.height)
      .setAlpha(this.light.lamps).setVisible(this.light.lamps > 0.004);
  }

  destroy() {
    this.image?.destroy();
    this.image = undefined;
    this.sun?.destroy();
    this.sun = undefined;
    this.lampKey = "";
    this.shownClock = undefined;
    if (this.scene.textures.exists(LAMP_TEXTURE_KEY)) this.scene.textures.remove(LAMP_TEXTURE_KEY);
  }
}

function paintLamps(context: CanvasRenderingContext2D, lamps: readonly Lamp[], bounds: LampBounds, width: number, height: number) {
  context.globalCompositeOperation = "source-over";
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "lighten";
  for (const lamp of lamps) {
    const x = (lamp.x - bounds.left) * LAMP_MAP_SCALE;
    const y = (lamp.y - bounds.top) * LAMP_MAP_SCALE;
    const radius = lamp.radius * LAMP_MAP_SCALE;
    const glow = context.createRadialGradient(x, y, 0, x, y, radius);
    for (const [at, share] of LAMP_FALLOFF) {
      const [r, g, b] = [16, 8, 0].map((shift) => Math.round(((lamp.color >> shift) & 255) * lamp.strength * share));
      glow.addColorStop(at, `rgb(${r}, ${g}, ${b})`);
    }
    context.fillStyle = glow;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  context.globalCompositeOperation = "source-over";
}

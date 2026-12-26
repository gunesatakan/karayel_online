import type Phaser from "phaser";

/**
 * Gece ve gunduz: zeminin gorseli oyun saatiyle degisir.
 *
 * Her bolumun gunun bes saatine ayri harita gorseli var
 * (`tools/build-terrain-hours.py`). Taslarin yeri hepsinde ayni, o yuzden
 * gecis iki gorseli ust uste soldurmek. Yalnizca zemin degisiyor: dusman,
 * mermi, kule ve yazilar ayni parlaklikta kaliyor. Oyun kurali yok.
 *
 * Maliyet: tek zemin resmi, yalnizca gecislerde ikinci resim, karanlikta bir
 * de isik haritasi. Bellekte bolumlerin sabahi ve yalnizca oynanan bolumun
 * oteki saatleri duruyor.
 */
export const TERRAIN_HOURS = ["morning", "noon", "evening", "night", "midnight"] as const;
export type TerrainHour = typeof TERRAIN_HOURS[number];
/** Oyun bununla basliyor; onyuklemede her bolum icin yalnizca bu geliyor. */
export const FIRST_HOUR: TerrainHour = "morning";

/** `hold`: goruntunun tam durdugu, `fade`: sonrakine gectigi sure (saniye). `lamps`: kaynak ve nexus isigi. */
export const DAY_PLAN: readonly { hour: TerrainHour; hold: number; fade: number; lamps: number }[] = [
  { hour: "morning", hold: 25, fade: 12, lamps: 0 },
  { hour: "noon", hold: 40, fade: 12, lamps: 0 },
  { hour: "evening", hold: 18, fade: 12, lamps: 0.2 },
  { hour: "night", hold: 15, fade: 10, lamps: 0.85 },
  { hour: "midnight", hold: 25, fade: 11, lamps: 1 }
];
export const DAY_CYCLE_SECONDS = DAY_PLAN.reduce((sum, step) => sum + step.hold + step.fade, 0);

export const getTerrainKey = (stage: number, hour: TerrainHour) => `terrain-stage-${stage}-${hour}`;
export const getTerrainPath = (stage: number, hour: TerrainHour) => `images/terrain/stage-${stage}-${hour}.webp`;

export const TERRAIN_DEPTH = 0.9;
const TERRAIN_FADE_DEPTH = 0.92;
/** Arena disini orten katmanin (1) altinda: isik disari tasmiyor. */
export const LAMP_DEPTH = 0.97;
/** Isik haritasinin cozunurlugu: dunya birimi basina piksel. Yumusak lekeye yetiyor. */
export const LAMP_MAP_SCALE = 0.5;
/** Lambanin merkezden kenara sonumu (uzaklik payi, siddet). */
export const LAMP_FALLOFF: readonly (readonly [number, number])[] = [[0, 1], [0.35, 0.5], [0.7, 0.13], [1, 0]];

/** Isik renkleri; kizil yalnizca dusmanin oldugu icin hicbiri kirmizi degil. */
export const NIGHT_LAMP_COLORS = {
  nexus: 0x6fc8ff,
  energy: 0x4fd8ff, gunpowder: 0xffb050, mystic: 0xa06cff, plasma: 0xff9a4a, iron: 0xc8a888
} as const;

/** Zemin `from`; ustunde `mix` kadar `to`. */
export type DayLight = { from: TerrainHour; to: TerrainHour; mix: number; lamps: number };
/** `strength`: merkezde zemine eklenen isik (0..1). */
export type Lamp = { x: number; y: number; radius: number; color: number; strength: number };
export type ArenaBounds = { left: number; top: number; width: number; height: number };

const smooth = (value: number) => value * value * (3 - 2 * value);

/** Oyun saatinin (saniye) isigi. Sifir sabahin basi: oyun aydinlikta basliyor. */
export function getDayLight(clockSeconds: number): DayLight {
  const clock = Number.isFinite(clockSeconds) ? clockSeconds : 0;
  let time = ((clock % DAY_CYCLE_SECONDS) + DAY_CYCLE_SECONDS) % DAY_CYCLE_SECONDS;
  for (let index = 0; index < DAY_PLAN.length; index += 1) {
    const step = DAY_PLAN[index];
    const next = DAY_PLAN[(index + 1) % DAY_PLAN.length];
    if (time < step.hold) return { from: step.hour, to: step.hour, mix: 0, lamps: step.lamps };
    time -= step.hold;
    if (time < step.fade) {
      const mix = smooth(time / step.fade);
      return { from: step.hour, to: next.hour, mix, lamps: step.lamps + (next.lamps - step.lamps) * mix };
    }
    time -= step.fade;
  }
  return { from: FIRST_HOUR, to: FIRST_HOUR, mix: 0, lamps: 0 };
}

/**
 * Sunucu saati saniyede bir atliyor; gosterilen saat arada kendi akiyor.
 * Sunucu durursa (duraklatma) en fazla bir saniye ileride bekliyor.
 */
export function advanceShownClock(shown: number | undefined, server: number, frameMs: number) {
  if (shown === undefined || shown < server - 2 || shown > server + 2) return server;
  return Math.max(shown, Math.min(server + 1, shown + Math.max(0, frameMs) / 1000));
}

const LAMP_TEXTURE_KEY = "day-night-lamps";

export class DayNightView {
  private ground?: Phaser.GameObjects.Image;
  private fade?: Phaser.GameObjects.Image;
  private lampImage?: Phaser.GameObjects.Image;
  private lampKey = "";
  private shownClock?: number;
  private light: DayLight = getDayLight(0);
  private stage = 1;
  private bounds?: ArenaBounds;
  private readonly requested = new Set<string>();

  constructor(private readonly scene: Phaser.Scene, private readonly resolveUrl: (path: string) => string) {}

  get lampStrength() {
    return this.light.lamps;
  }

  /** Harita cizildikce. Bolum degisince yeni bolumun saatleri yukleniyor, eskisininkiler birakiliyor. */
  place(stage: number, bounds: ArenaBounds) {
    const changed = stage !== this.stage;
    const previous = this.stage;
    this.stage = stage;
    this.bounds = bounds;
    this.ground ??= this.scene.add.image(0, 0, getTerrainKey(stage, FIRST_HOUR)).setDepth(TERRAIN_DEPTH);
    this.fade ??= this.scene.add.image(0, 0, getTerrainKey(stage, FIRST_HOUR)).setDepth(TERRAIN_FADE_DEPTH).setVisible(false);
    this.show(this.ground, this.light.from, true);
    this.show(this.fade, this.light.to, true);
    // Goruntuler yeni bolume gectikten sonra: cizilen doku silinmiyor.
    if (changed) this.release(previous);
    this.loadHours(stage);
  }

  /** Kare basina. `serverClock` yoksa (eski sunucu) sabah. */
  tick(serverClock: number | undefined, frameMs: number) {
    this.shownClock = advanceShownClock(this.shownClock, serverClock ?? 0, frameMs);
    this.light = getDayLight(this.shownClock);
    if (this.ground && this.fade) {
      this.show(this.ground, this.light.from);
      this.show(this.fade, this.light.to);
      this.fade.setAlpha(this.light.mix).setVisible(this.light.mix > 0.002);
    }
    this.lampImage?.setAlpha(this.light.lamps).setVisible(this.light.lamps > 0.004);
  }

  /** Gorsel henuz inmediyse sabah kaliyor. */
  private show(image: Phaser.GameObjects.Image, hour: TerrainHour, move = false) {
    const wanted = getTerrainKey(this.stage, hour);
    const key = this.scene.textures.exists(wanted) ? wanted : getTerrainKey(this.stage, FIRST_HOUR);
    const swapped = image.texture.key !== key;
    if (swapped) image.setTexture(key);
    // Gece gorselleri yari cozunurlukte: boyut her degisimde yeniden yaziliyor.
    if ((swapped || move) && this.bounds) {
      const { left, top, width, height } = this.bounds;
      image.setPosition(left + width / 2, top + height / 2).setDisplaySize(width, height);
    }
  }

  private loadHours(stage: number) {
    let queued = false;
    for (const hour of TERRAIN_HOURS) {
      const key = getTerrainKey(stage, hour);
      if (this.requested.has(key) || this.scene.textures.exists(key)) continue;
      this.requested.add(key);
      this.scene.load.image(key, this.resolveUrl(getTerrainPath(stage, hour)));
      queued = true;
    }
    if (!queued) return;
    // Yukleme surerken bolum degistiyse gec inenler bellekte kalmasin.
    this.scene.load.once("complete", () => { if (stage !== this.stage) this.release(stage); });
    if (!this.scene.load.isLoading()) this.scene.load.start();
  }

  private release(stage: number) {
    for (const hour of TERRAIN_HOURS) {
      const key = getTerrainKey(stage, hour);
      this.requested.delete(key);
      if (hour !== FIRST_HOUR && this.scene.textures.exists(key)) this.scene.textures.remove(key);
    }
  }

  /** Lambalar ya da arena degismedikce hicbir sey cizmiyor; butun lambalar tek resim. */
  setLamps(lamps: readonly Lamp[], bounds: ArenaBounds) {
    const key = `${bounds.left},${bounds.top},${bounds.width},${bounds.height}|${lamps
      .map((lamp) => `${Math.round(lamp.x)},${Math.round(lamp.y)},${Math.round(lamp.radius)},${lamp.color},${lamp.strength}`)
      .join(";")}`;
    if (key === this.lampKey && this.lampImage?.active) return;
    const width = Math.max(2, Math.ceil(bounds.width * LAMP_MAP_SCALE));
    const height = Math.max(2, Math.ceil(bounds.height * LAMP_MAP_SCALE));
    const textures = this.scene.textures;
    let texture = textures.exists(LAMP_TEXTURE_KEY) ? textures.get(LAMP_TEXTURE_KEY) as Phaser.Textures.CanvasTexture : undefined;
    if (texture && (texture.width !== width || texture.height !== height)) {
      this.lampImage?.destroy();
      this.lampImage = undefined;
      textures.remove(LAMP_TEXTURE_KEY);
      texture = undefined;
    }
    texture ??= textures.createCanvas(LAMP_TEXTURE_KEY, width, height) ?? undefined;
    if (!texture) return;
    this.lampKey = key;
    paintLamps(texture.getContext(), lamps, bounds, width, height);
    texture.refresh();
    // 1: Phaser.BlendModes.ADD (bu dosya testte Phaser'siz yukleniyor).
    if (!this.lampImage?.active) this.lampImage = this.scene.add.image(0, 0, LAMP_TEXTURE_KEY).setDepth(LAMP_DEPTH).setBlendMode(1);
    this.lampImage.setPosition(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
      .setDisplaySize(bounds.width, bounds.height)
      .setAlpha(this.light.lamps).setVisible(this.light.lamps > 0.004);
  }

  destroy() {
    for (const image of [this.ground, this.fade, this.lampImage]) image?.destroy();
    this.ground = undefined;
    this.fade = undefined;
    this.lampImage = undefined;
    this.lampKey = "";
    this.shownClock = undefined;
    this.release(this.stage);
    if (this.scene.textures.exists(LAMP_TEXTURE_KEY)) this.scene.textures.remove(LAMP_TEXTURE_KEY);
  }
}

/** "lighten": yan yana lambalarin isigi toplanip zemini beyazlatmiyor. */
function paintLamps(context: CanvasRenderingContext2D, lamps: readonly Lamp[], bounds: ArenaBounds, width: number, height: number) {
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

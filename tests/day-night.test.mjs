/**
 * Gece ve gunduz (apps/web/src/vfx/day-night.ts + takim kaydindaki `clock`).
 *
 * Sahibin istegi (2026-12-26): "Dongu halinde gece gunduz olacak. Haritanin ve
 * oyun alaninin isiklandirmasi da buna gore degismeli." Kilitlenen: oyun
 * gunduz basliyor, gecisler sicramiyor, zemin gunun hicbir aninda dusmandan
 * parlak degil, saat duran sahada akmiyor ve kayittan devam ediyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheckpointStore } from "../apps/server/dist/rooms/checkpoint-store.js";
import { MatchRoom } from "../apps/server/dist/rooms/MatchRoom.js";
import { importWebModule } from "./helpers/web-module.mjs";

const dayNight = await importWebModule("apps/web/src/vfx/day-night.ts");
const { getDayLight, advanceShownClock, DayNightView, DAY_CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, DAY_TINT, NIGHT_TINT, SUN_COLOR, SUN_STRENGTH, LAMP_FALLOFF, LAMP_DEPTH, NIGHT_LAMP_COLORS } = dayNight;
const scene = readFileSync(new URL("../apps/web/src/scenes/GameScene.ts", import.meta.url), "utf8").replaceAll("\r\n", "\n");

const channels = (color) => [16, 8, 0].map((shift) => (color >> shift) & 255);
const luminance = (rgb) => rgb.reduce((sum, part, index) => {
  const value = Math.min(255, part) / 255;
  return sum + [0.2126, 0.7152, 0.0722][index] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
}, 0);

test("dongu gunduz basliyor, geceye iniyor ve basa donuyor", () => {
  assert.deepEqual(getDayLight(0), { tint: DAY_TINT, lamps: 0 });
  assert.deepEqual(getDayLight(DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS / 2), { tint: NIGHT_TINT, lamps: 1 });
  for (const clock of [0, 55, 93, 130, 171]) assert.deepEqual(getDayLight(clock), getDayLight(clock + DAY_CYCLE_SECONDS * 3));
  assert.deepEqual(getDayLight(Number.NaN), getDayLight(0));
});

test("gecis hicbir anda sicramiyor", () => {
  let before = getDayLight(0);
  for (let clock = 0.1; clock <= DAY_CYCLE_SECONDS + 0.1; clock += 0.1) {
    const light = getDayLight(clock);
    const step = Math.max(...channels(light.tint).map((part, index) => Math.abs(part - channels(before.tint)[index])));
    assert.ok(step <= 4, `${clock.toFixed(1)}. saniyede renk ${step} atladi`);
    assert.ok(Math.abs(light.lamps - before.lamps) <= 0.02);
    before = light;
  }
});

test("zemin gunun hicbir aninda dusmani yutacak kadar parlak degil", () => {
  // Bes zeminin en aciginin ortanca rengi (stage-1). En koyu dusmanin parlakligi
  // combat-clarity.test'in sinirindan: 0,03'luk zeminden 2,5 kat ayriliyor.
  const ground = [46, 44, 42];
  const enemy = 2.5 * (0.03 + 0.05);
  for (let clock = 0; clock < DAY_CYCLE_SECONDS; clock += 1) {
    const light = getDayLight(clock);
    const lit = channels(light.tint).map((part, index) => part * ground[index] / 255 + channels(SUN_COLOR)[index] * SUN_STRENGTH * (1 - light.lamps));
    assert.ok(enemy / (luminance(lit) + 0.05) >= 2.2, `${clock}. saniye: ${luminance(lit).toFixed(3)}`);
  }
  // Lambanin altinda da: kaynagin resminin disinda (yaricapin dortte biri) dusman 2 kattan fazla ayriliyor.
  const share = LAMP_FALLOFF[0][1] + (LAMP_FALLOFF[1][1] - LAMP_FALLOFF[0][1]) * (0.25 / LAMP_FALLOFF[1][0]);
  const strengths = [...scene.slice(scene.indexOf("private getNightLamps(")).matchAll(/strength: (0\.\d+)/g)].slice(0, 2).map((match) => Number(match[1]));
  assert.equal(strengths.length, 2);
  const night = channels(NIGHT_TINT).map((part, index) => part * ground[index] / 255);
  for (const color of Object.values(NIGHT_LAMP_COLORS)) {
    const lit = channels(color).map((part, index) => part * Math.max(...strengths) * share + night[index]);
    assert.ok(enemy / (luminance(lit) + 0.05) >= 2, `${color.toString(16)}: ${luminance(lit).toFixed(3)}`);
    const [r, g] = channels(color);
    assert.ok(g > r * 0.5 || color === NIGHT_LAMP_COLORS.mystic, "kizil yalnizca dusmanin");
  }
});

test("gosterilen saat sunucunun saniyeleri arasinda akiyor, durunca bekliyor", () => {
  let shown = advanceShownClock(undefined, 90, 16);
  assert.equal(shown, 90);
  for (let frame = 0; frame < 30; frame += 1) shown = advanceShownClock(shown, 90, 16);
  assert.ok(shown > 90.4 && shown < 90.6);
  for (let frame = 0; frame < 500; frame += 1) shown = advanceShownClock(shown, 90, 16);
  assert.equal(shown, 91, "duran saat en fazla bir saniye ileride");
  assert.equal(advanceShownClock(shown, 91, 16), 91.016);
  assert.equal(advanceShownClock(shown, 140, 16), 140, "geri donen oyuncu oldugu ana gidiyor");
  assert.equal(advanceShownClock(140, 0, 16), 0, "yeni mac bastan");
});

function fakeScene() {
  const stats = { paints: 0, uploads: 0, images: [] };
  const store = new Map();
  const context = { fillRect: () => { stats.paints += 1; }, createRadialGradient: () => ({ addColorStop() {} }) };
  const image = (_x, _y, key) => {
    const item = { key, active: true, visible: true, alpha: 1, destroy() { this.active = false; } };
    for (const [name, key] of [["setAlpha", "alpha"], ["setVisible", "visible"], ["setDepth", "depth"], ["setBlendMode", "blend"], ["setPosition", "at"], ["setDisplaySize", "size"], ["setTint", "tint"]]) {
      item[name] = function set(value) { this[key] = value; return this; };
    }
    stats.images.push(item);
    return item;
  };
  return {
    stats, add: { image },
    textures: {
      exists: (key) => store.has(key), get: (key) => store.get(key), remove: (key) => store.delete(key),
      createCanvas: (key, width, height) => { const texture = { width, height, getContext: () => context, refresh: () => { stats.uploads += 1; } }; store.set(key, texture); return texture; }
    }
  };
}

test("isik haritasi yalnizca lambalar degisince basiliyor; butun lambalar tek resim, gunduz gizli", () => {
  const fake = fakeScene();
  const view = new DayNightView(fake);
  const tinted = [];
  const terrain = { x: 200, y: 400, displayWidth: 400, displayHeight: 800, active: true, tintTopLeft: 0, setTint(tint) { this.tintTopLeft = tint; tinted.push(tint); } };
  const bounds = { left: 0, top: 0, width: 400, height: 800 };
  const lamps = [{ x: 50, y: 50, radius: 70, color: NIGHT_LAMP_COLORS.energy, strength: 0.3 }, { x: 90, y: 50, radius: 70, color: NIGHT_LAMP_COLORS.energy, strength: 0.3 }];
  const midnight = DAY_SECONDS + DUSK_SECONDS + 5;
  view.tick(midnight, 16, terrain);
  for (let index = 0; index < 20; index += 1) view.setLamps(lamps.map((lamp) => ({ ...lamp })), bounds);
  assert.equal(fake.stats.uploads, 1);
  assert.deepEqual(fake.stats.images.map((image) => image.key), ["__WHITE", "day-night-lamps"], "yalniz gunes ve lambalar");
  const [sun, night] = fake.stats.images;
  assert.deepEqual([sun.visible, night.visible, night.alpha, night.depth], [false, true, 1, LAMP_DEPTH]);
  view.setLamps(lamps.slice(1), bounds);
  assert.equal(fake.stats.uploads, 2);
  for (let index = 0; index < 20; index += 1) view.tick(midnight, 16, terrain);
  assert.deepEqual(tinted, [NIGHT_TINT], "degismeyen ton yeniden yazilmiyor");
  view.tick(10, 16, terrain);
  assert.deepEqual([sun.visible, night.visible], [true, false]);
  view.destroy();
  assert.deepEqual([sun.active, night.active], [false, false]);
});

test("isik yalnizca zeminde: arena disini orten katmanin ve oyun nesnelerinin altinda", () => {
  assert.ok(LAMP_DEPTH > 0.9 && LAMP_DEPTH < 1);
  const tick = scene.slice(scene.indexOf("private tickDayNight("), scene.indexOf("private getNightLamps("));
  assert.match(tick, /view\.tick\(snapshot\.team\.clock, frameMs, this\.terrainImage\)/);
  // Sahibin istegi: kulelerin cevresine isik yok; isi efekti ve namlu neonu yetiyor.
  const lamps = scene.slice(scene.indexOf("private getNightLamps("), scene.indexOf("private applyCombatClarity("));
  assert.doesNotMatch(lamps, /snapshot\.towers/);
  assert.ok(!("tower" in NIGHT_LAMP_COLORS));
});

test("sunucu saati oynanirken akiyor, hazirlikta duruyor, kayittan devam ediyor", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nexhold-daynight-"));
  MatchRoom.checkpoints = new CheckpointStore(dir);
  t.after(() => { MatchRoom.checkpoints = undefined; rmSync(dir, { recursive: true, force: true }); });
  const open = async (id, config = {}) => {
    const options = { autoStart: true, ownerSecret: "d".repeat(48), characterId: "warrior", playerName: "Test", stage: 1, ...config };
    const room = new MatchRoom();
    room.roomId = id;
    room.setSimulationInterval = () => {};
    room.broadcast = () => {};
    room.setPrivate = async () => {};
    room.reportRoomError = (source, error) => { throw error; };
    await room.onCreate(options);
    const client = { sessionId: id, send() {}, ref: { bufferedAmount: 0 } };
    room.clients.push(client);
    room.onJoin(client, options);
    t.after(() => room.onDispose());
    return { room, client };
  };
  const clock = (room) => room.getSnapshot().team.clock;
  const { room, client } = await open("ilk");
  assert.equal(room.setupPhase, true);
  for (let index = 0; index < 40; index += 1) room.runTick(50);
  assert.equal(clock(room), 0, "hazirlikta gun ilerledi");
  room.setupReadyPlayerIds.add(client.sessionId);
  room.tryFinishSetupPhase();
  for (let index = 0; index < 60; index += 1) room.runTick(50);
  assert.equal(clock(room), 3);
  // Kayit dalga basinda yaziliyor (`advanceWave`).
  room.saveCheckpoint(true);
  room.onDispose();
  const creative = await open("yaratici", { creative: true, ownerSecret: "e".repeat(48) });
  for (let index = 0; index < 40; index += 1) creative.room.runTick(50);
  assert.equal(creative.room.creativeMode, true);
  assert.equal(clock(creative.room), 2, "yaratici modda gun donmuyor");
  const again = await open("ikinci", { resumeCheckpoint: true });
  assert.equal(clock(again.room), 3, "kayittan donen macta gun bastan basladi");
});

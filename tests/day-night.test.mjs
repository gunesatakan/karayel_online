/**
 * Gece ve gunduz (apps/web/src/vfx/day-night.ts + takim kaydindaki `clock`).
 *
 * Sahibin istegi (2026-12-26): "Dongu halinde gece gunduz olacak. Haritanin ve
 * oyun alaninin isiklandirmasi da buna gore degismeli." Kilitlenen: oyun
 * sabah basliyor, gunun bes saatinin ayri gorseli var ("5 farkli harita gorseli
 * ile olustur. Gecenin koru bundan bile karanlik olsun"), gecisler sicramiyor,
 * zemin dusmandan hep koyu, saat duran sahada akmiyor ve kayittan devam ediyor.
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
const { getDayLight, advanceShownClock, DayNightView, DAY_PLAN, DAY_CYCLE_SECONDS, TERRAIN_HOURS, FIRST_HOUR, getTerrainKey, getTerrainPath, LAMP_FALLOFF, LAMP_DEPTH, NIGHT_LAMP_COLORS } = dayNight;
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const scene = read("apps/web/src/scenes/GameScene.ts");
/** Goruntunun tam durdugu an. */
const at = (hour) => {
  let time = 0;
  for (const step of DAY_PLAN) {
    if (step.hour === hour) return time + step.hold / 2;
    time += step.hold + step.fade;
  }
  throw new Error(hour);
};

const channels = (color) => [16, 8, 0].map((shift) => (color >> shift) & 255);
const luminance = (rgb) => rgb.reduce((sum, part, index) => {
  const value = Math.min(255, part) / 255;
  return sum + [0.2126, 0.7152, 0.0722][index] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
}, 0);

test("bes saat sirayla: sabah, ogle, aksam, gece, gecenin koru; oyun sabah basliyor", () => {
  assert.deepEqual(DAY_PLAN.map((step) => step.hour), [...TERRAIN_HOURS]);
  assert.deepEqual([...TERRAIN_HOURS], ["morning", "noon", "evening", "night", "midnight"]);
  assert.equal(DAY_CYCLE_SECONDS, 180);
  assert.deepEqual(getDayLight(0), { from: FIRST_HOUR, to: FIRST_HOUR, mix: 0, lamps: 0 });
  for (const step of DAY_PLAN) assert.deepEqual(getDayLight(at(step.hour)), { from: step.hour, to: step.hour, mix: 0, lamps: step.lamps });
  for (const clock of [0, 55, 93, 130, 171]) {
    const [now, later] = [getDayLight(clock), getDayLight(clock + DAY_CYCLE_SECONDS * 3)];
    assert.deepEqual([now.from, now.to], [later.from, later.to]);
    assert.ok(Math.abs(now.mix - later.mix) < 1e-9);
  }
  assert.deepEqual(getDayLight(Number.NaN), getDayLight(0));
});

test("gecis hicbir anda sicramiyor", () => {
  const weights = (light) => Object.fromEntries(TERRAIN_HOURS.map((hour) => [hour, (light.from === hour ? 1 - light.mix : 0) + (light.to === hour ? light.mix : 0)]));
  let before = getDayLight(0);
  for (let clock = 0.1; clock <= DAY_CYCLE_SECONDS + 0.1; clock += 0.1) {
    const light = getDayLight(clock);
    const [now, last] = [weights(light), weights(before)];
    for (const hour of TERRAIN_HOURS) assert.ok(Math.abs(now[hour] - last[hour]) <= 0.02, `${clock.toFixed(1)}. saniyede ${hour} atladi`);
    assert.ok(Math.abs(light.lamps - before.lamps) <= 0.02);
    before = light;
  }
});

test("her bolumun bes saati de var; ogle en aydinlik, gecenin koru geceden cok daha karanlik", () => {
  for (let stage = 1; stage <= 5; stage += 1) {
    for (const hour of TERRAIN_HOURS) {
      const file = readFileSync(new URL(`../apps/web/public/${getTerrainPath(stage, hour)}`, import.meta.url));
      assert.equal(file.toString("latin1", 8, 12), "WEBP", `${stage} ${hour}`);
    }
  }
  const tool = read("tools/build-terrain-hours.py");
  const median = Object.fromEntries([...tool.matchAll(/"(\w+)": dict\(median=([\d.]+)/g)].map((match) => [match[1], Number(match[2])]));
  assert.deepEqual(Object.keys(median), [...TERRAIN_HOURS]);
  assert.equal(Math.max(...Object.values(median)), median.noon);
  assert.ok(median.midnight <= median.night * 0.5);
  // En koyu dusmanin parlakligi combat-clarity.test'in sinirindan. Sahip ogleni
  // aydinlik istedi; dusman yine de ayrilmali, bundan parlak zemin onu yutar.
  const enemy = 2.5 * (0.03 + 0.05);
  const contrast = (hour) => enemy / (luminance([median[hour], median[hour], median[hour]]) + 0.05);
  assert.ok(contrast("noon") >= 1.3, `ogle ${contrast("noon").toFixed(2)}`);
  for (const hour of ["morning", "evening", "night", "midnight"]) assert.ok(contrast(hour) >= 2, `${hour} ${contrast(hour).toFixed(2)}`);
  // Lambanin altinda da: kaynagin resminin disinda (yaricapin dortte biri).
  const share = LAMP_FALLOFF[0][1] + (LAMP_FALLOFF[1][1] - LAMP_FALLOFF[0][1]) * (0.25 / LAMP_FALLOFF[1][0]);
  const strengths = [...scene.slice(scene.indexOf("private getNightLamps(")).matchAll(/strength: (0\.\d+)/g)].slice(0, 2).map((match) => Number(match[1]));
  assert.equal(strengths.length, 2);
  for (const color of Object.values(NIGHT_LAMP_COLORS)) {
    const lit = channels(color).map((part) => part * Math.max(...strengths) * share + median.night);
    assert.ok(enemy / (luminance(lit) + 0.05) >= 1.9, `${color.toString(16)}: ${luminance(lit).toFixed(3)}`);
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

function fakeScene(present = []) {
  const stats = { uploads: 0, images: [], loads: [], starts: 0 };
  const store = new Map(present.map((key) => [key, {}]));
  const context = { fillRect() {}, createRadialGradient: () => ({ addColorStop() {} }) };
  const image = (_x, _y, key) => {
    const item = { texture: { key }, active: true, visible: true, alpha: 1, destroy() { this.active = false; }, setTexture(next) { this.texture = { key: next }; this.size = undefined; return this; } };
    for (const [name, field] of [["setAlpha", "alpha"], ["setVisible", "visible"], ["setDepth", "depth"], ["setBlendMode", "blend"], ["setPosition", "at"], ["setDisplaySize", "size"]]) {
      item[name] = function set(value) { this[field] = value; return this; };
    }
    stats.images.push(item);
    return item;
  };
  let done = [];
  const scene = {
    stats, store, add: { image },
    load: {
      image: (key, url) => stats.loads.push([key, url]), isLoading: () => false,
      once: (_event, run) => done.push(run), start: () => { stats.starts += 1; }
    },
    finishLoad() { for (const [key] of stats.loads) store.set(key, {}); const runs = done; done = []; for (const run of runs) run(); },
    textures: {
      exists: (key) => store.has(key), get: (key) => store.get(key), remove: (key) => store.delete(key),
      createCanvas: (key, width, height) => { const texture = { width, height, getContext: () => context, refresh: () => { stats.uploads += 1; } }; store.set(key, texture); return texture; }
    }
  };
  return scene;
}
const mornings = [1, 2, 3, 4, 5].map((stage) => getTerrainKey(stage, FIRST_HOUR));
const bounds = { left: 0, top: 0, width: 400, height: 800 };

test("gorsel inene kadar sabah kaliyor; gecisin disinda tek zemin ciziliyor", () => {
  const fake = fakeScene(mornings);
  const view = new DayNightView(fake, (path) => `/${path}`);
  view.place(1, bounds);
  assert.deepEqual(fake.stats.loads.map(([key]) => key), TERRAIN_HOURS.slice(1).map((hour) => getTerrainKey(1, hour)));
  assert.equal(fake.stats.loads[0][1], "/images/terrain/stage-1-noon.webp");
  view.place(1, bounds);
  assert.equal(fake.stats.starts, 1, "ayni gorseller iki kez istenmiyor");
  const [ground, fade] = fake.stats.images;
  view.tick(at("midnight"), 16);
  assert.equal(ground.texture.key, getTerrainKey(1, "morning"));
  fake.finishLoad();
  view.tick(at("midnight"), 16);
  assert.equal(ground.texture.key, getTerrainKey(1, "midnight"));
  assert.equal(ground.size, 400, "yari cozunurluklu gorsel de arenayi dolduruyor");
  assert.equal(fade.visible, false);
  view.tick(25 + 6, 16);
  assert.deepEqual([ground.texture.key, fade.texture.key, fade.visible], [getTerrainKey(1, "morning"), getTerrainKey(1, "noon"), true]);
  assert.ok(fade.alpha > 0.45 && fade.alpha < 0.55);
  assert.ok(ground.depth < fade.depth && fade.depth < LAMP_DEPTH);
});

test("bolum degisince eskisinin saatleri bellekten kalkiyor, gec inenler de", () => {
  const fake = fakeScene(mornings);
  const view = new DayNightView(fake, (path) => path);
  view.place(1, bounds);
  fake.finishLoad();
  view.tick(at("noon"), 16);
  view.place(2, bounds);
  assert.ok(!fake.store.has(getTerrainKey(1, "noon")) && fake.store.has(getTerrainKey(1, "morning")));
  for (const image of fake.stats.images) assert.ok(fake.store.has(image.texture.key), "silinen doku ciziliyor");
  view.place(3, bounds);
  fake.finishLoad();
  assert.ok(!fake.store.has(getTerrainKey(2, "noon")), "gec inen gorsel bellekte kaldi");
  assert.ok(fake.store.has(getTerrainKey(3, "noon")));
  view.destroy();
  assert.deepEqual([...fake.store.keys()].filter((key) => key.startsWith("terrain") && !mornings.includes(key)).filter((key) => key.includes("-3-")), []);
  assert.ok(fake.stats.images.every((image) => !image.active));
});

test("isik haritasi yalnizca lambalar degisince basiliyor; butun lambalar tek resim, gunduz gizli", () => {
  const fake = fakeScene(mornings);
  const view = new DayNightView(fake, (path) => path);
  view.place(1, bounds);
  const lamps = [50, 90].map((x) => ({ x, y: 50, radius: 70, color: NIGHT_LAMP_COLORS.energy, strength: 0.3 }));
  view.tick(at("midnight"), 16);
  for (let index = 0; index < 20; index += 1) view.setLamps(lamps.map((lamp) => ({ ...lamp })), bounds);
  assert.equal(fake.stats.uploads, 1);
  assert.equal(fake.stats.images.length, 3, "zemin, gecis, lambalar");
  const night = fake.stats.images[2];
  assert.deepEqual([night.visible, night.alpha, night.depth], [true, 1, LAMP_DEPTH]);
  view.setLamps(lamps.slice(1), bounds);
  assert.equal(fake.stats.uploads, 2);
  view.tick(at("noon"), 16);
  assert.equal(night.visible, false);
});

test("isik yalnizca zeminde: arena disini orten katmanin ve oyun nesnelerinin altinda", () => {
  assert.ok(LAMP_DEPTH > 0.9 && LAMP_DEPTH < 1);
  const tick = scene.slice(scene.indexOf("private tickDayNight("), scene.indexOf("private getNightLamps("));
  assert.match(tick, /view\.tick\(snapshot\.team\.clock, frameMs\)/);
  assert.match(read("apps/web/src/scenes/PreloaderScene.ts"), /this\.load\.image\(getTerrainKey\(stage, FIRST_HOUR\)/);
  // Sahibin istegi: kulelerin cevresine isik yok; isi efekti ve namlu neonu yetiyor.
  const lamps = scene.slice(scene.indexOf("private getNightLamps("), scene.indexOf("private applyCombatClarity("));
  assert.doesNotMatch(lamps, /snapshot\.towers/);
  // Kaynak isigi dar (sahibin istegi): yaricap 0,7 kare.
  assert.match(lamps, /x: node\.x, y: node\.y, radius: cell \* 0\.7,/);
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

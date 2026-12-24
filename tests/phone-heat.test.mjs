/** Telefonu isitan bosa isler: kare siniri, bir kez basilan sekiller, macta kapanan menu. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const { FrameCap, capFrameStep } = await importWebModule("apps/web/src/frame-cap.ts");
const { ShapeStamps, getStampSide, STAMP_PRUNE_AT } = await importWebModule("apps/web/src/vfx/shape-stamps.ts");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

/** `hz` ekranda `seconds` saniye; titreme belirlenimci (en cok `jitter` ms). */
function run(hz, { seconds = 10, jitter = 0 } = {}) {
  const cap = new FrameCap();
  const drawn = [];
  for (let tick = 0; tick < hz * seconds; tick += 1) {
    const now = 1000 + tick * 1000 / hz + Math.sin(tick * 12.9898) * jitter;
    if (cap.shouldDraw(now)) drawn.push(now);
  }
  // Ilk saniye yenileme olcumu.
  const steady = drawn.filter((time) => time > 2000);
  const gaps = steady.slice(1).map((time, index) => time - steady[index]);
  return { fps: steady.length / (seconds - 1), longest: Math.max(...gaps), shortest: Math.min(...gaps) };
}

test("60 Hz ekranda hicbir kare atlanmiyor", () => {
  for (const hz of [50, 59.94, 60, 60.3]) {
    const result = run(hz, { jitter: 2 });
    assert.ok(Math.abs(result.fps - hz) < 0.5, `${hz} Hz: ${result.fps}`);
    assert.ok(result.longest < 1000 / hz + 5, `${hz} Hz: ${result.longest}`);
  }
});

test("120 ve 240 Hz ekranda esit aralikli 60 kare, titremede 40'a dusmuyor", () => {
  for (const hz of [119.6, 120, 120.4, 240]) {
    const result = run(hz, { jitter: 1 });
    assert.ok(result.fps > 59 && result.fps < 61.5, `${hz} Hz: ${result.fps}`);
    assert.ok(result.longest < 19.5 && result.shortest > 13.5, `${hz} Hz: ${result.shortest}-${result.longest}`);
  }
});

test("90 ve 144 Hz ekranda ortalama 60 kare", () => {
  for (const hz of [90, 144]) {
    const result = run(hz, { jitter: 0.5 });
    assert.ok(result.fps > 57 && result.fps < 62, `${hz} Hz: ${result.fps}`);
    assert.ok(result.longest < 24, `${hz} Hz: ${result.longest}`);
  }
});

test("atlanan yenilemenin suresi kaybolmuyor", () => {
  let total = 0;
  let steps = 0;
  const step = capFrameStep((_time, delta) => { total += delta; steps += 1; });
  for (let tick = 0; tick < 1200; tick += 1) step(tick * 1000 / 120, 1000 / 120);
  assert.ok(steps < 640, String(steps));
  assert.ok(Math.abs(total - 10_000) < 20, String(total));
});

function fakeScene() {
  const textures = new Map();
  const listeners = new Map();
  let drawn = 0;
  const shape = { setScale() { return this; }, destroy() {} };
  return {
    textures: {
      exists: (key) => textures.has(key),
      remove: (key) => textures.delete(key),
      addDynamicTexture: (key, width, height) => {
        textures.set(key, { width, height });
        return { draw() { if (!key.endsWith("-fine")) drawn += 1; } };
      }
    },
    make: { graphics: () => shape, image: () => shape },
    game: { renderer: {
      on: (name, handler, self) => listeners.set(name, handler.bind(self)),
      off: (name) => listeners.delete(name)
    } },
    get drawn() { return drawn; },
    all: textures,
    restore: () => listeners.get("restorewebgl")?.(),
    listeners
  };
}

test("ayni sekil bir kez basiliyor; olcek degisince ve baglam donunce yeniden", () => {
  const scene = fakeScene();
  let scale = 2;
  const stamps = new ShapeStamps(scene, () => scale);
  const first = stamps.get("halo|15|7", 29, () => {});
  for (let frame = 0; frame < 100; frame += 1) assert.equal(stamps.get("halo|15|7", 29, () => {}), first);
  assert.equal(scene.drawn, 1);
  assert.equal(first.scale, 1 / 4);
  scale = 3;
  assert.notEqual(stamps.get("halo|15|7", 29, () => {}).key, first.key);
  scene.restore();
  assert.equal(stamps.version, 1);
  stamps.get("halo|15|7", 29, () => {});
  assert.equal(scene.drawn, 3);
  stamps.destroy();
  assert.equal(scene.listeners.size, 0);
});

test("kullanilmayan dokular birikmiyor, gorunenler kaliyor", () => {
  const scene = fakeScene();
  const stamps = new ShapeStamps(scene, () => 2);
  const kept = stamps.get("kept", 20, () => {});
  for (let index = 0; index < STAMP_PRUNE_AT; index += 1) stamps.get(`old-${index}`, 20, () => {});
  stamps.prune(new Set([kept.key]));
  assert.deepEqual([...scene.all.keys()], [kept.key]);
});

test("doku kenari dordun kati, ikinin kuvveti degil ve sekli kapsiyor", () => {
  for (const half of [1, 8, 15.3, 16, 29, 32, 64, 128]) {
    for (const pixels of [2, 4, 6.6, 13]) {
      const side = getStampSide(half, pixels);
      assert.equal(side % 4, 0);
      assert.notEqual(side & (side - 1), 0);
      assert.ok(side >= half * 2 * pixels);
    }
  }
});

test("kule halkasi, golgesi ve seri parlamasi her karede ucgenlenen Graphics degil", () => {
  const scene = read("apps/web/src/scenes/GameScene.ts");
  assert.match(scene, /const halo = this\.add\.image\(/);
  assert.match(scene, /const ground = this\.add\.image\(/);
  assert.doesNotMatch(scene, /towerGroundGraphics|streakGlowGraphics/);
});

test("mac baslayinca menu solduktan sonra sayfadan kalkiyor", () => {
  assert.match(read("apps/web/src/style.css"), /#menu-root\.menu-root--gone \{\n  display: none;\n\}/);
  const menu = read("apps/web/src/menu-ui.ts");
  assert.equal(menu.match(/classList\.add\("menu-root--hidden"\)/g).length, 1, "tek yol: hideMenu");
  assert.equal(menu.match(/^    hideMenu\(\);$/gm).length, 2);
});

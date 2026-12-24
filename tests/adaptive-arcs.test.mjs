/** Dolu yaylar boyuna gore noktayla: egri ayni, nokta sayisi az; cizgiler Phaser'da. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const arcs = await importWebModule("apps/web/src/vfx/adaptive-arcs.ts");
const TAU = Math.PI * 2;

/** Phaser'in cizicisi: 100 parca + bitis noktasi (GraphicsWebGLRenderer, ARC). */
function phaserSpan(start, end, anticlockwise) {
  let span = end - start;
  if (anticlockwise) {
    if (span < -TAU) span = -TAU;
    else if (span > 0) span = -TAU + span % TAU;
  } else if (span > TAU) span = TAU;
  else if (span < 0) span = TAU + span % TAU;
  return span;
}

function fakeGraphics() {
  const calls = [];
  const prototype = {
    arc(...args) { calls.push(["arc", ...args]); return this; },
    lineTo(x, y) { calls.push(["lineTo", x, y]); return this; },
    // Phaser'in kendi sirasi: dolgu yardimcilari yayi `arc` ile ciziyor.
    fillCircle(...args) { return this.arc(...args); },
    fillRoundedRect(...args) { return this.arc(...args); }
  };
  arcs.installAdaptiveArcs(prototype);
  return { calls, graphics: Object.create(prototype), prototype };
}

test("kiris egriden 0,003 birimden fazla sapmiyor, buyuk yay eski 100 parcada", () => {
  for (const radius of [0.5, 1, 2, 5]) {
    const segments = arcs.getArcSegments(radius, TAU);
    assert.ok(segments < 100, `${radius}: ${segments}`);
    assert.ok(radius * (1 - Math.cos(TAU / segments / 2)) <= arcs.ARC_TOLERANCE + 1e-9, `${radius} birimde kaba`);
  }
  for (const radius of [25, 100, 900]) assert.equal(arcs.getArcSegments(radius, TAU), 100);
  assert.ok(arcs.getArcSegments(2, Math.PI / 2) <= 16, "can cubugu kosesi hala pahali");
});

test("yay Phaser'in cizdigi egrinin ustunde: ayni baslangic, bitis ve yon", () => {
  for (const [start, end, anticlockwise] of [[0, TAU, false], [-Math.PI / 2, 0, false], [Math.PI, Math.PI / 2, true], [0, -Math.PI / 2, true], [1, 0.5, false], [0, 9, false], [2, 5, true]]) {
    const { calls, graphics } = fakeGraphics();
    graphics.fillCircle(10, 20, 6, start, end, anticlockwise);
    const span = phaserSpan(start, end, anticlockwise);
    assert.ok(calls.every(([name]) => name === "lineTo"));
    calls.forEach(([, x, y], index) => {
      const angle = start + span * index / (calls.length - 1);
      assert.ok(Math.hypot(x - 10 - Math.cos(angle) * 6, y - 20 - Math.sin(angle) * 6) < 1e-9, `${start}-${end} nokta ${index}`);
    });
  }
});

test("tasmali ya da gecersiz yay Phaser'a kaliyor, ikinci kurulum ust uste binmiyor", () => {
  const { calls, graphics, prototype } = fakeGraphics();
  const installed = prototype.arc;
  arcs.installAdaptiveArcs(prototype);
  assert.equal(prototype.arc, installed);
  graphics.fillCircle(0, 0, 5, 0, TAU, false, 0.01);
  graphics.fillCircle(0, 0, Number.NaN, 0, TAU);
  assert.deepEqual(calls.map(([name]) => name), ["arc", "arc"]);
});

test("cizgi yaylari (seviye halkasi, cerceve) Phaser'da kaliyor, dolgudan sonra da", () => {
  const { calls, graphics } = fakeGraphics();
  graphics.fillRoundedRect(0, 0, 2, 0, 1);
  const filled = calls.length;
  graphics.arc(0, 0, 14, 0, 3, false);
  assert.deepEqual(calls.slice(filled), [["arc", 0, 0, 14, 0, 3, false, 0]]);
});

test("oyun sahnesi kuruyor, yukleme sahnesi kurmuyor (uretilen dokular ayni kalsin)", () => {
  const read = (path) => readFileSync(new URL(`../apps/web/src/${path}`, import.meta.url), "utf8");
  assert.match(read("scenes/GameScene.ts"), /create\(\) \{\s+installAdaptiveArcs\(Phaser\.GameObjects\.Graphics\.prototype\)/);
  assert.doesNotMatch(read("scenes/PreloaderScene.ts"), /installAdaptiveArcs/);
});

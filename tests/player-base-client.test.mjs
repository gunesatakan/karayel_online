/**
 * Ortak nexus, istemci tarafi (apps/web/src/vfx/player-bases.ts ve GameScene
 * baglantisi).
 *
 * Kilitlenen sozler:
 *   1. Renkler yere indirilmis (sert dil): isik, can cubugu, kenar seridi.
 *   2. Kenar seridi arenanin icinde, oklar iceri bakiyor.
 *   3. Nexus cizimi: resim ve isik katmani, vurusta flas ve sarsinti, dusen
 *      enkaz; ilk gorulen kalinti an degil; hareket azaltmada ikisi de yok.
 *   4. Yaklasan kenar nabizli ve etiketli.
 *   5. Sahne: nexusu oyuncu kurmuyor ve tasimiyor, eleme yok; kule onizlemesi,
 *      kilitler, mac sonu ve HUD ortak nexusu okuyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRecorder, importWebModule } from "./helpers/web-module.mjs";
import { createOpenArenaMap, getMapGridSize, getMapOrigin } from "../packages/shared/dist/index.js";

const bases = await importWebModule("apps/web/src/vfx/player-bases.ts");
const ui = await importWebModule("apps/web/src/game-control-ui.ts");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const scene = read("apps/web/src/scenes/GameScene.ts");
const method = (name) => {
  const start = scene.indexOf(`  private ${name}(`);
  assert.ok(start >= 0, `${name} yok`);
  const next = scene.indexOf("\n  private ", start + 10);
  return scene.slice(start, next);
};

const map = createOpenArenaMap(16, 24);
const cellSize = getMapGridSize(map);
const origin = getMapOrigin(map);
const geometry = { cols: map.cols, rows: map.rows, cellSize, origin };
const vertex = (col, row) => ({ x: origin.x + col * cellSize, y: origin.y + row * cellSize });

/** tests/vfx-hard-language.test.mjs ile ayni kural: ton, beyaz-sicak ya da koyu; pastel bant yok. */
const channels = (color) => [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff].map((value) => value / 255);
function hsl(color) {
  const [r, g, b] = channels(color);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
  return { s, l };
}
const grounded = (color) => {
  const { s, l } = hsl(color);
  if (l <= 0.22 || l >= 0.9) return true;
  if (l > 0.7) return s <= 0.35;
  return s <= 0.625;
};

test("renkler yere indirilmis: isik, can cubugu, kenar seridi", () => {
  const colors = bases.PLAYER_BASE_COLORS;
  for (const name of ["local", "wreck", "scorch", "barBack", "barFrame", "hpHigh", "hpMid", "hpLow", "hazardBase", "hazardStripe", "hazardChevron", "hazardEdge", "ember", "shock"]) {
    assert.ok(grounded(colors[name]), `${name}: ${colors[name].toString(16)}`);
  }
  assert.equal(bases.getBaseLightColor(true, 0xec4899), colors.local, "yerel oyuncu camgobegi");
  assert.equal(bases.getBaseLightColor(false, undefined), colors.local);
  // Takim arkadasi: sinif rengi (CHARACTER_CLASS_COLORS) yere indirilmis.
  for (const classColor of [0xec4899, 0x22c55e, 0x38bdf8, 0xa78bfa, 0xf9a8d4, 0xfacc15, 0x14b8a6]) {
    const light = bases.getBaseLightColor(false, classColor);
    const { s, l } = hsl(light);
    assert.ok(s <= 0.56 && l >= 0.37 && l <= 0.59, `${classColor.toString(16)} -> ${light.toString(16)}`);
    assert.ok(grounded(light));
  }
  assert.equal(bases.getBaseHpColor(1), colors.hpHigh);
  assert.equal(bases.getBaseHpColor(0.5), colors.hpMid);
  assert.equal(bases.getBaseHpColor(0.2), colors.hpLow);
});

const coordinatesOf = (recorder) => recorder.calls.flatMap(([name, ...args]) => {
  if (name === "fillRect" || name === "strokeRect") return [[args[0], args[1]], [args[0] + args[2], args[1] + args[3]]];
  if (name === "lineBetween") return [[args[0], args[1]], [args[2], args[3]]];
  if (name === "fillTriangle") return [[args[0], args[1]], [args[2], args[3]], [args[4], args[5]]];
  return [];
});

test("kenar seridi arenanin icinde, oklar iceri bakiyor", () => {
  const bounds = bases.getArenaBounds(geometry);
  const thickness = bases.getEdgeBandThickness(cellSize);
  for (const edge of [0, 1, 2, 3]) {
    const recorder = createRecorder();
    bases.drawArenaEdgeHazard(recorder, edge, geometry);
    const points = coordinatesOf(recorder);
    assert.ok(points.length > 20, `${edge}: cizim yok`);
    for (const [x, y] of points) {
      assert.ok(x >= bounds.left - 0.01 && x <= bounds.right + 0.01 && y >= bounds.top - 0.01 && y <= bounds.bottom + 0.01, `${edge}: arena disi ${x},${y}`);
    }
    const colors = recorder.calls.filter(([name]) => name === "fillStyle" || name === "lineStyle").map(([name, a, b]) => (name === "lineStyle" ? b : a));
    for (const color of colors) assert.ok(grounded(color), `${edge}: ${color.toString(16)}`);
    // Oklar: kenar boyunca her 3 karede, seridin hemen icinde.
    const length = edge === 0 || edge === 2 ? map.cols : map.rows;
    const anchors = bases.getEdgeChevronAnchors(edge, geometry);
    assert.equal(anchors.length, Math.floor((length - 1) / 3) + 1);
    const line = bases.getArenaEdgeLine(edge, bounds);
    for (const anchor of anchors) {
      const depth = (anchor.x - line.x1) * line.nx + (anchor.y - line.y1) * line.ny;
      assert.ok(depth > thickness && depth < cellSize * 1.5, `${edge}: ok derinligi ${depth}`);
    }
    // Iceri yon: ust kenarda asagi, sagda sola, altta yukari, solda saga.
    assert.deepEqual([line.nx, line.ny], [[0, 1], [-1, 0], [0, -1], [1, 0]][edge]);
  }
});

function fakeScene() {
  const images = [];
  const texts = [];
  const graphics = [];
  const chain = (object, names) => {
    for (const name of names) {
      object[name] = (...args) => {
        object.calls.push([name, ...args]);
        return object;
      };
    }
    return object;
  };
  const scene = {
    add: {
      graphics() {
        const recorder = createRecorder();
        graphics.push(recorder);
        return recorder;
      },
      image(x, y, key) {
        const image = { key, x, y, alpha: 1, visible: true, tint: undefined, fill: false, displayWidth: 0, destroyed: false, calls: [] };
        chain(image, ["setDepth", "setBlendMode"]);
        image.setPosition = (px, py) => { image.x = px; image.y = py; return image; };
        image.setDisplaySize = (width) => { image.displayWidth = width; return image; };
        image.setAlpha = (alpha) => { image.alpha = alpha; return image; };
        image.setVisible = (visible) => { image.visible = visible; return image; };
        image.setTint = (tint) => { image.tint = tint; image.fill = false; return image; };
        image.setTintFill = (tint) => { image.tint = tint; image.fill = true; return image; };
        image.clearTint = () => { image.tint = undefined; image.fill = false; return image; };
        image.destroy = () => { image.destroyed = true; };
        images.push(image);
        return image;
      },
      text(x, y, value) {
        const text = { x, y, value, alpha: 1, destroyed: false, calls: [] };
        chain(text, ["setOrigin", "setDepth", "setFontSize"]);
        text.setText = (next) => { text.value = next; return text; };
        text.setPosition = (px, py) => { text.x = px; text.y = py; return text; };
        text.setAlpha = (alpha) => { text.alpha = alpha; return text; };
        text.destroy = () => { text.destroyed = true; };
        texts.push(text);
        return text;
      }
    }
  };
  return { scene, images, texts, graphics };
}

test("us cizimi: resim ve isik, vurusta flas ve sarsinti, duseni enkaz; ilk gorulen kalinti an degil", () => {
  const { scene: fake, images } = fakeScene();
  const flashes = [];
  let still = false;
  const view = new bases.PlayerBaseView(fake, { reducedMotion: () => still, flash: { flash: (spec) => flashes.push(spec) } });
  const base = { ownerId: "a", col: 7, row: 11, hp: 100, maxHp: 100 };
  const input = (list, now) => ({ bases: list, cellSize, origin, now, colorOf: (ownerId) => (ownerId === "a" ? bases.PLAYER_BASE_COLORS.local : 0x775566) });
  assert.deepEqual(view.sync(input([base], 1000)), []);
  assert.deepEqual(images.map((image) => image.key), [bases.PLAYER_BASE_TEXTURE, bases.PLAYER_BASE_LIGHTS_TEXTURE]);
  const [body, lights] = images;
  const center = vertex(8, 12);
  assert.deepEqual([body.x, body.y], [center.x, center.y]);
  assert.ok(Math.abs(body.displayWidth - cellSize * 2.15) < 1e-9, "~2.15 kare");
  assert.equal(lights.tint, bases.PLAYER_BASE_COLORS.local);
  assert.ok(lights.calls.some(([name, mode]) => name === "setBlendMode" && mode === 1), "isik ADD");

  // Vurus: kisa beyaz flas, sonra sarsinti sonumleniyor.
  const hit = view.sync(input([{ ...base, hp: 88 }], 2000));
  assert.deepEqual(hit.map((event) => [event.kind, event.ownerId, event.amount]), [["hit", "a", 12]]);
  view.tick(2010);
  assert.equal(body.fill, true, "flas yok");
  view.tick(2100);
  assert.equal(body.fill, false, "flas surdu");
  assert.ok(Math.hypot(body.x - center.x, body.y - center.y) <= cellSize * 2.15 * 0.03 + 1, "sarsinti kucuk");
  view.tick(2500);
  assert.deepEqual([body.x, body.y], [center.x, center.y], "sarsinti bitti");
  assert.ok(lights.alpha > 0.3 && lights.alpha < 0.9, "isik nabzi soluk");

  // Dusus: tek an, iki flas (kor ve sok halkasi); enkaz koyu, isiklar sonuk.
  const fall = view.sync(input([{ ...base, hp: 0, destroyed: true }], 3000));
  assert.deepEqual(fall.map((event) => event.kind), ["destroyed"]);
  assert.equal(flashes.length, 2);
  for (const spec of flashes) assert.ok(grounded(spec.tint), spec.tint.toString(16));
  assert.equal(body.tint, bases.PLAYER_BASE_COLORS.wreck);
  assert.equal(lights.visible, false);
  assert.deepEqual(view.sync(input([{ ...base, hp: 0, destroyed: true }], 3100)), [], "ikinci kez an yok");

  // Katilan oyuncu: kalintiyi ilk kez goruyor, an yok; hareket azaltmada flas ve sarsinti yok.
  const { scene: other, images: otherImages } = fakeScene();
  still = true;
  const late = new bases.PlayerBaseView(other, { reducedMotion: () => still, flash: { flash: (spec) => flashes.push(spec) } });
  assert.deepEqual(late.sync(input([{ ...base, hp: 0, destroyed: true }, { ...base, ownerId: "b", col: 3, row: 5 }], 1000)), []);
  late.sync(input([{ ...base, hp: 0, destroyed: true }, { ...base, ownerId: "b", col: 3, row: 5, hp: 50 }], 1100));
  late.tick(1110);
  const mateBody = otherImages[2];
  assert.equal(mateBody.fill, false, "hareket azaltmada flas");
  assert.deepEqual([mateBody.x, mateBody.y], [vertex(4, 6).x, vertex(4, 6).y], "hareket azaltmada sarsinti");
  assert.equal(flashes.length, 2);
  // Kayit telden kalkinca resimler gidiyor.
  late.sync(input([], 1200));
  assert.ok(otherImages.every((image) => image.destroyed));
});

test("kenarlar: yaklasan kenar nabizli ve etiketli; ayni kenarlar yeniden cizilmiyor", () => {
  const { scene: fake, texts, graphics } = fakeScene();
  const view = new bases.ArenaEdgeView(fake, { reducedMotion: () => false });
  const [steady, fresh] = graphics;
  // 7. dalga: ust acik, sag bir sonraki dalgada aciliyor.
  view.render({ ...geometry, edges: [0], newEdges: [1], newLabel: "DALGA 8" });
  assert.ok(steady.calls.some(([name]) => name === "fillRect"), "ust kenar cizilmedi");
  assert.ok(fresh.calls.some(([name]) => name === "fillRect"), "yaklasan kenar cizilmedi");
  assert.equal(texts.length, 1);
  assert.equal(texts[0].value, "DALGA 8");
  const before = steady.calls.length;
  view.render({ ...geometry, edges: [0], newEdges: [1], newLabel: "DALGA 8" });
  assert.equal(steady.calls.length, before, "ayni kenarlar yeniden cizildi");
  view.tick(1000);
  view.tick(1400);
  const alphas = fresh.calls.filter(([name]) => name === "setAlpha").map(([, alpha]) => alpha);
  assert.ok(alphas.length >= 2 && alphas[0] !== alphas[1], "nabiz yok");
  // 8. dalga basladi: sag kenar artik siradan, etiket yok.
  view.render({ ...geometry, edges: [0, 1], newEdges: undefined, newLabel: "DALGA 9" });
  assert.equal(texts[0].destroyed, true);
  // Eski kural: kenar yok, cizim yok.
  view.render({ ...geometry, edges: undefined, newEdges: undefined, newLabel: "DALGA 9" });
  assert.equal(steady.calls.filter(([name]) => name === "clear").length >= 3, true);
  assert.deepEqual(bases.sanitizeArenaEdges([1, 1, 7, "2", 3, 0]), [1, 3, 0]);
});

test("sahne: nexusu oyuncu kurmuyor ve tasimiyor, eleme yok; kule nexusun ustune kurulmuyor", () => {
  for (const source of [scene, read("apps/web/src/game-control-ui.ts"), read("apps/web/src/online-session.ts"), read("apps/web/src/tutorial.ts")]) {
    assert.doesNotMatch(source, /base:place|basePick|localEliminated|moveBase|move-base|BASE_PROTOCOL/);
  }
  assert.match(read("apps/web/src/scenes/PreloaderScene.ts"), /for \(const \[key, path\] of Object\.entries\(PLAYER_BASE_TEXTURE_PATHS\)\) this\.load\.image\(key, assetUrl\(path\)\);/);
  assert.deepEqual({ ...bases.PLAYER_BASE_TEXTURE_PATHS }, { "player-base": "images/base/player-base.png", "player-base-lights": "images/base/player-base-lights.png" });
  // Nexus kurulum kutusundan ve HUD'dan once; kare basina nabiz.
  const payload = method("renderSnapshotPayload");
  assert.ok(payload.indexOf("this.syncPlayerBases(snapshot);") >= 0 && payload.indexOf("this.syncPlayerBases(snapshot);") < payload.indexOf("this.renderSetupPhase(snapshot);"));
  assert.match(scene, /this\.renderWorkerPickMarks\(now\);\n\s+this\.renderEquipPickMarks\(now\);\n\s+this\.tickPlayerBases\(now\);/);
  assert.match(method("syncPlayerBases"), /this\.baseServer = Array\.isArray\(snapshot\.team\.edges\) \|\| Array\.isArray\(bases\);/);
  const preview = method("canPlaceTowerPreview");
  assert.ok(preview.indexOf("this.isPreviewOnBase(x, y)") > preview.indexOf("this.isEdgePlacedDefinition(definitionId)"), "kenar yapilari nexusun kenarina oturabiliyor");
  assert.match(method("finishTowerDragAt"), /\} else if \(this\.isPreviewOnBase\(cell\.x, cell\.y\)\) \{\n(?:\s*\/\/.*\n)?\s*this\.showNotice\(t\("scene\.place\.onBase"\)\);/);
});

test("sahne: eski kenar cizgileri yalnizca nexussuz; kilitler, mac sonu ve HUD ortak nexusta", () => {
  const map = method("drawMap");
  assert.match(map, /const baseLayout = this\.isBaseLayout\(\);/);
  const legacy = map.slice(map.indexOf("} else {"));
  assert.ok(legacy.includes("0x67e8f9") && legacy.includes("0xf9a8d4"), "eski ust/alt renkler yalnizca eski kuralda");
  assert.ok(!map.slice(0, map.indexOf("} else {")).includes("0x67e8f9"));
  const locks = method("renderMelisNightmareMapLocks");
  assert.match(locks, /if \(base\.destroyed\) continue;/);
  assert.match(locks, /for \(const edge of this\.waveEdges\)/);
  assert.match(method("getMatchEndNexus"), /const base = this\.getNexus\(\);\n\s+if \(base\) return getBaseCenter\(base,/);
  assert.match(method("beginMatchEnd"), /nexus: this\.getMatchEndNexus\(result\),/);
  const vfx = read("apps/web/src/vfx/match-end-vfx.ts");
  assert.match(vfx, /heading: undefined, fan: 0, gravity: size \* 10,/);
  assert.match(method("renderHud"), /const health = this\.getHealthView\(snapshot\);/);
  assert.match(method("getHealthView"), /return \{ health: nexus\.destroyed \? 0 : nexus\.hp, maxHealth: nexus\.maxHp \};/);
});

test("HUD: kurulum kutusunda yon satiri; metinler iki dilde", async () => {
  assert.deepEqual(ui.parseForecastEdges("0,1"), [0, 1]);
  assert.deepEqual(ui.parseForecastEdges("3,,9,1,1,-1"), [3, 1]);
  assert.deepEqual(ui.parseForecastEdges(undefined), []);
  assert.deepEqual(ui.parseForecastEdges(""), []);
  const hud = read("apps/web/src/game-control-ui.ts");
  assert.match(hud, /<span class="game-hud__forecast-edges" data-hud-forecast-edges hidden><\/span>/);
  assert.match(hud, /root\.style\.setProperty\("--hud-forecast-drop", drop\)/);
  assert.match(read("apps/web/src/style.css"), /\.game-hud__forecast:not\(\[hidden\]\) ~ \.game-hud__team-streaks \{ top: calc\(100% \+ var\(--hud-forecast-drop, 38px\)\); \}/);
  assert.match(method("renderSetupPhase"), /forecastEdges: forecastVisible \? sanitizeArenaEdges\(snapshot\.team\.edges\)\.join\(","\) \|\| undefined : undefined,/);
  const i18n = await importWebModule("tests/fixtures/i18n-entry.ts");
  for (const [key, [tr, en]] of Object.entries({
    "scene.base.edgeNew": ["DALGA {wave}", "WAVE {wave}"],
    "scene.surround.base": ["Nexusu çevrele {cost}g", "Wall in nexus {cost}g"],
    "hud.forecast.edges": ["Geliş: {list}", "From: {list}"],
    "hud.forecast.edge.0": ["üstten", "top"],
    "hud.forecast.edge.1": ["sağdan", "right"]
  })) {
    assert.equal(i18n.tr[key], tr, key);
    assert.equal(i18n.en[key], en, key);
  }
});

/**
 * Us duzeni, istemci tarafi (apps/web/src/vfx/player-bases.ts ve GameScene
 * baglantisi).
 *
 * Kilitlenen sozler:
 *   1. Hayaletin rengi sunucunun yerlesim kuralinin aynasi: ayni kose, ayni
 *      sebep (kenar, dolu, us, harita disi); ussun ortasi kosede.
 *   2. Tasima yalnizca kurulumda, ilk dalgadan once, ayakta ve kilitsiz us.
 *   3. Mac sonu sahnesinin noktasi: zaferde ayakta us, yenilgide yerel us,
 *      yoksa son dusen.
 *   4. Renkler yere indirilmis (sert dil): isik, can cubugu, kenar seridi,
 *      kurma kusagi; takim arkadasinin sinif rengi de.
 *   5. Kenar seridi arenanin icinde, oklar iceri bakiyor; kurma kusagi kenar
 *      payi kadar.
 *   6. Us cizimi: resim ve isik katmani, vurusta flas ve sarsinti, duseni
 *      enkaz ve tek flas; ilk gorulen kalinti an degil; hareket azaltmada
 *      flas ve sarsinti yok.
 *   7. Yeni kenar yalnizca kurulumda nabizli ve "YENİ" etiketli.
 *   8. Sahne: katilim secenegi, kurma kipi ve dokunus yolu, red ve dusus
 *      mesajlari, kule onizlemesi, eski kenar cizgileri, kilitler, mac sonu,
 *      HUD satirlari, ogretici ve metinler.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRecorder, importWebModule } from "./helpers/web-module.mjs";
import {
  BASE_PROTOCOL,
  createOpenArenaMap,
  getBaseCenter,
  getBaseEdgeMargin,
  getBaseFootprintAt,
  getBasePlacementIssue,
  getMapGridSize,
  getMapOrigin
} from "../packages/shared/dist/index.js";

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

test("yerlesim: hayalet sunucunun kuralinin aynasi, ussun ortasi kosede", () => {
  const free = { ...geometry, isCellBlocked: () => false, others: [] };
  const centre = bases.resolveBasePlacement(vertex(8, 12).x + 3, vertex(8, 12).y - 4, free);
  assert.deepEqual(centre.footprint, { col: 7, row: 11 });
  assert.equal(centre.issue, undefined);
  assert.deepEqual(centre.center, getBaseCenter(centre.footprint, cellSize, origin));
  assert.deepEqual(centre.center, vertex(8, 12), "us 2x2 kuleler gibi koseye oturuyor");
  assert.equal(centre.rect.right - centre.rect.left, cellSize * 2);
  assert.equal(bases.resolveBasePlacement(vertex(0, 0).x, vertex(0, 0).y, free).issue, "outside");
  assert.equal(bases.resolveBasePlacement(vertex(2, 2).x, vertex(2, 2).y, free).issue, "edge");
  assert.equal(bases.resolveBasePlacement(vertex(8, 12).x, vertex(8, 12).y, { ...free, isCellBlocked: (col, row) => col === 8 && row === 12 }).issue, "blocked");
  assert.equal(bases.resolveBasePlacement(vertex(8, 12).x, vertex(8, 12).y, { ...free, others: [{ col: 9, row: 11 }] }).issue, "base");
  // Butun koselerde paylasilan kuralla ayni sonuc.
  const blocked = (col, row) => (col * 7 + row * 3) % 11 === 0;
  const others = [{ col: 4, row: 5 }];
  for (let row = 0; row <= map.rows; row += 1) {
    for (let col = 0; col <= map.cols; col += 1) {
      const point = vertex(col, row);
      const preview = bases.resolveBasePlacement(point.x, point.y, { ...geometry, isCellBlocked: blocked, others });
      const footprint = getBaseFootprintAt(point.x, point.y, cellSize, origin);
      assert.deepEqual(preview.footprint, footprint);
      assert.equal(preview.issue, getBasePlacementIssue(footprint, { cols: map.cols, rows: map.rows, isCellBlocked: blocked, others }), `${col},${row}`);
    }
  }
  assert.equal(bases.isBasePlacementIssue("edge"), true);
  assert.equal(bases.isBasePlacementIssue("locked"), true);
  assert.equal(bases.isBasePlacementIssue("nope"), false);
  assert.equal(bases.isBasePlacementIssue(3), false);
});

test("tasima: kurulumda, ilk dalgadan once, ayakta ve kilitsiz us", () => {
  const base = { ownerId: "a", col: 7, row: 11, hp: 100, maxHp: 100 };
  assert.equal(bases.isBaseMovable({ setupPhase: true, wave: 1, base, locked: false }), true);
  assert.equal(bases.isBaseMovable({ setupPhase: false, wave: 1, base, locked: false }), false, "dalga suruyor");
  assert.equal(bases.isBaseMovable({ setupPhase: true, wave: 2, base, locked: false }), false, "ikinci dalganin kurulumu");
  assert.equal(bases.isBaseMovable({ setupPhase: true, wave: 1, base, locked: true }), false, "sunucu kilitli dedi");
  assert.equal(bases.isBaseMovable({ setupPhase: true, wave: 1, base: undefined, locked: false }), false, "us yok");
  assert.equal(bases.isBaseMovable({ setupPhase: true, wave: 1, base: { ...base, destroyed: true }, locked: false }), false, "us dustu");
});

test("mac sonu noktasi: zaferde ayakta us, yenilgide yerel us, yoksa son dusen", () => {
  const local = { ownerId: "a", col: 7, row: 11, hp: 0, maxHp: 100, destroyed: true };
  const mate = { ownerId: "b", col: 3, row: 5, hp: 40, maxHp: 100 };
  const third = { ownerId: "c", col: 10, row: 16, hp: 0, maxHp: 100, destroyed: true };
  assert.equal(bases.pickMatchEndBase(undefined, "a", undefined, "defeat"), undefined, "eski kural");
  assert.equal(bases.pickMatchEndBase([], "a", undefined, "victory"), undefined);
  assert.equal(bases.pickMatchEndBase([local, mate], "a", "b", "victory"), mate, "zafer: ayakta us");
  assert.equal(bases.pickMatchEndBase([{ ...local, destroyed: undefined, hp: 50 }, mate], "a", undefined, "victory").ownerId, "a", "zafer: once yerel");
  assert.equal(bases.pickMatchEndBase([local, third], "a", "c", "defeat"), local, "yenilgi: yerel us");
  assert.equal(bases.pickMatchEndBase([mate, third], "z", "c", "defeat"), third, "ussuz izleyici: son dusen");
});

test("renkler yere indirilmis: isik, can cubugu, kenar seridi, kurma kusagi", () => {
  const colors = bases.PLAYER_BASE_COLORS;
  for (const name of ["local", "wreck", "scorch", "barBack", "barFrame", "hpHigh", "hpMid", "hpLow", "hazardBase", "hazardStripe", "hazardChevron", "hazardEdge", "forbiddenFill", "forbiddenHatch", "forbiddenLine", "ember", "shock"]) {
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

test("kenar seridi arenanin icinde, oklar iceri bakiyor; kurma kusagi kenar payi kadar", () => {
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
  // Kurma kusagi: ic siniri kenar payi kadar iceride (1x arenada 4 kare).
  const margin = getBaseEdgeMargin(map.cols, map.rows);
  assert.equal(margin, 4);
  const band = createRecorder();
  bases.drawBaseForbiddenBand(band, geometry, margin);
  const inner = band.calls.find(([name]) => name === "strokeRect");
  assert.deepEqual(inner.slice(1), [origin.x + margin * cellSize, origin.y + margin * cellSize, (map.cols - 2 * margin) * cellSize, (map.rows - 2 * margin) * cellSize]);
  const hatches = band.calls.filter(([name]) => name === "lineBetween").length;
  assert.equal(hatches, map.cols * map.rows - (map.cols - 2 * margin) * (map.rows - 2 * margin), "kusaktaki her karede bir tarama");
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

test("kenarlar: yeni kenar yalnizca kurulumda nabizli ve YENİ etiketli; ayni kenarlar yeniden cizilmiyor", () => {
  const { scene: fake, texts, graphics } = fakeScene();
  const view = new bases.ArenaEdgeView(fake, { reducedMotion: () => false });
  const [steady, fresh] = graphics;
  view.render({ ...geometry, edges: [0, 1], newEdges: [1], setup: true, newLabel: "YENİ" });
  assert.ok(steady.calls.some(([name]) => name === "fillRect"), "ust kenar cizilmedi");
  assert.ok(fresh.calls.some(([name]) => name === "fillRect"), "yeni kenar cizilmedi");
  assert.equal(texts.length, 1);
  assert.equal(texts[0].value, "YENİ");
  const before = steady.calls.length;
  view.render({ ...geometry, edges: [0, 1], newEdges: [1], setup: true, newLabel: "YENİ" });
  assert.equal(steady.calls.length, before, "ayni kenarlar yeniden cizildi");
  view.tick(1000);
  view.tick(1400);
  const alphas = fresh.calls.filter(([name]) => name === "setAlpha").map(([, alpha]) => alpha);
  assert.ok(alphas.length >= 2 && alphas[0] !== alphas[1], "nabiz yok");
  // Dalga basladi: yeni kenar artik siradan, etiket yok.
  view.render({ ...geometry, edges: [0, 1], newEdges: [1], setup: false, newLabel: "YENİ" });
  assert.equal(texts[0].destroyed, true);
  // Eski sunucu: kenar yok, cizim yok.
  view.render({ ...geometry, edges: undefined, newEdges: undefined, setup: false, newLabel: "YENİ" });
  assert.equal(steady.calls.filter(([name]) => name === "clear").length >= 3, true);
  assert.deepEqual(bases.sanitizeArenaEdges([1, 1, 7, "2", 3, 0]), [1, 3, 0]);
});

test("sahne: katilim secenegi, kurma kipi, dokunus yolu, mesajlar ve kule onizlemesi", () => {
  // Katilim: her giris us surumunu da bildiriyor.
  assert.match(read("apps/web/src/online-session.ts"), /return \{ \.\.\.options, wireDelta: WIRE_DELTA_PROTOCOL, bases: BASE_PROTOCOL \};/);
  assert.equal(BASE_PROTOCOL, 1);
  // Dokular onyukleyicide.
  assert.match(read("apps/web/src/scenes/PreloaderScene.ts"), /for \(const \[key, path\] of Object\.entries\(PLAYER_BASE_TEXTURE_PATHS\)\) this\.load\.image\(key, assetUrl\(path\)\);/);
  assert.deepEqual({ ...bases.PLAYER_BASE_TEXTURE_PATHS }, { "player-base": "images/base/player-base.png", "player-base-lights": "images/base/player-base-lights.png" });
  // Usler kurulum kutusundan ve HUD'dan once; kare basina nabiz.
  const payload = method("renderSnapshotPayload");
  assert.ok(payload.indexOf("this.syncPlayerBases(snapshot);") >= 0 && payload.indexOf("this.syncPlayerBases(snapshot);") < payload.indexOf("this.renderSetupPhase(snapshot);"));
  assert.match(scene, /this\.renderWorkerPickMarks\(now\);\n\s+this\.renderEquipPickMarks\(now\);\n\s+this\.tickPlayerBases\(now\);/);
  // Kurma kipi: yalnizca us duzenindeki sunucuda (arena kurulunca kenarlar telde),
  // ussu olmayan oyuncuda kendiliginden; kart perdesi acikken bekliyor.
  const sync = method("syncPlayerBases");
  assert.match(sync, /this\.baseServer = Array\.isArray\(snapshot\.team\.edges\) \|\| Array\.isArray\(bases\);/);
  assert.match(sync, /this\.localBaseMissing = live && localPresent && !local && this\.baseServer;/);
  assert.match(sync, /this\.localBaseMissing && !this\.basePick && !this\.cardChoiceRoot && !this\.cardTargetPick\) \{\n\s+this\.startBasePick\("place"\);/);
  // Dokunus: kurma kipi butun dallardan once, jestler bittikten sonra.
  const pointer = method("handleMapPointer");
  const pick = pointer.indexOf("if (this.basePick) {");
  assert.ok(pick > pointer.indexOf("const skillGestureConsumed = this.finishMapSkillGesture(pointer);"));
  assert.ok(pick < pointer.indexOf("this.resolveWorkerPickTap(pointer)") && pick < pointer.indexOf("this.hitSellButton(pointer)"));
  assert.match(method("resolveBasePickTap"), /this\.room\.send\("base:place", \{ x: preview\.center\.x, y: preview\.center\.y \}\);/);
  assert.match(method("handleMapPointerDown"), /^  private handleMapPointerDown\(pointer: Phaser\.Input\.Pointer\) \{\n(?:\s*\/\/.*\n)*\s*if \(this\.basePick\) \{/);
  for (const blocked of ["isShieldGestureBlocked", "isWallHandleBlocked"]) {
    assert.match(method(blocked), /this\.basePick \|\| this\.localEliminated/, `${blocked} kipi bilmiyor`);
  }
  // Red ve dusus mesajlari.
  assert.match(scene, /room\.onMessage\("base:rejected", \(message: \{ reason\?: unknown \}\) => this\.receiveBaseRejected\(message\)\);/);
  assert.match(scene, /room\.onMessage\("base:destroyed", \(message: \{ ownerId\?: unknown \}\) => \{/);
  assert.match(method("receiveBaseRejected"), /if \(reason === "locked"\) \{[\s\S]*this\.baseMoveLocked = true;/);
  // Ussuz ve elenen oyuncu kule kuramiyor; kule ussun karesine kurulmuyor.
  assert.match(method("startTowerDragAt"), /if \(this\.isBuildBlockedByBase\(\)\) \{\n\s+this\.showNotice\(t\(this\.localEliminated \? "scene\.base\.eliminatedNotice" : "scene\.base\.needed"\)\);\n\s+return;/);
  const preview = method("canPlaceTowerPreview");
  assert.ok(preview.indexOf("this.isPreviewOnBase(x, y)") > preview.indexOf("this.isEdgePlacedDefinition(definitionId)"), "kenar yapilari ussun kenarina oturabiliyor");
  assert.doesNotMatch(preview, /getMapWorldBounds\(this\.selectedMapData\)\.bottom/, "yalnizca alt kenar sinamasi kalkti");
  assert.match(method("finishTowerDragAt"), /\} else if \(this\.isPreviewOnBase\(cell\.x, cell\.y\)\) \{\n(?:\s*\/\/.*\n)?\s*this\.showNotice\(t\("scene\.place\.onBase"\)\);/);
  // Elenen oyuncunun becerisi ve ultisi yok.
  for (const name of ["handleSkillButton", "handleUltimateButton"]) {
    assert.match(method(name), /if \(this\.localEliminated\) \{\n\s+this\.showNotice\(t\("scene\.base\.eliminatedNotice"\)\);\n\s+return;/, name);
  }
});

test("sahne: eski kenar cizgileri yalnizca ussuz, kilitler us ve kenarda, mac sonu ussun ortasinda", () => {
  const map = method("drawMap");
  assert.match(map, /const baseLayout = this\.isBaseLayout\(\);/);
  const legacy = map.slice(map.indexOf("} else {"));
  assert.ok(legacy.includes("0x67e8f9") && legacy.includes("0xf9a8d4"), "eski ust/alt renkler yalnizca eski kuralda");
  assert.ok(!map.slice(0, map.indexOf("} else {")).includes("0x67e8f9"));
  const locks = method("renderMelisNightmareMapLocks");
  assert.match(locks, /if \(base\.destroyed\) continue;/);
  assert.match(locks, /for \(const edge of this\.waveEdges\)/);
  assert.match(method("getMatchEndNexus"), /pickMatchEndBase\(this\.basesSnapshot, this\.localSessionId, this\.lastFallenBaseOwnerId, result\)/);
  assert.match(method("beginMatchEnd"), /nexus: this\.getMatchEndNexus\(result\),/);
  // Ussun enkazindan cikan kirinti her yone (eskiden nexus alt kenarda, yukari yelpaze).
  const vfx = read("apps/web/src/vfx/match-end-vfx.ts");
  assert.match(vfx, /heading: undefined, fan: 0, gravity: size \* 10,/);
  assert.doesNotMatch(vfx, /heading: nexus \? -Math\.PI \/ 2/);
});

test("HUD: yon satiri, Üssü taşı, kendi ussunun cani; elenen oyuncuda cekmeceler kapali", () => {
  assert.deepEqual(ui.parseForecastEdges("0,1"), [0, 1]);
  assert.deepEqual(ui.parseForecastEdges("3,,9,1,1,-1"), [3, 1]);
  assert.deepEqual(ui.parseForecastEdges(undefined), []);
  assert.deepEqual(ui.parseForecastEdges(""), []);
  const hud = read("apps/web/src/game-control-ui.ts");
  assert.match(hud, /<p class="game-hud__forecast-edges" data-hud-forecast-edges hidden><\/p>/);
  // Ayni satirda "Üssü çevrele" de var (tests/wall-rect.test.mjs).
  assert.match(hud, /<p class="game-hud__forecast-base" data-hud-forecast-base hidden><button type="button" data-hud="move-base"><\/button><button type="button" data-hud="surround-base" hidden><\/button><\/p>/);
  assert.match(hud, /if \(action === "move-base"\) dispatch\("moveBase"\);/);
  assert.match(hud, /root\.style\.setProperty\("--hud-forecast-drop", drop\)/);
  assert.match(hud, /makeLaunchButton\(t\("controls\.launch\.towers"\), "towers", eliminated\)/);
  assert.match(hud, /if \(state\.eliminated && \(openDrawer === "towers" \|\| openDrawer === "skills"\)\) openDrawer = undefined;/);
  const css = read("apps/web/src/style.css");
  assert.match(css, /\.game-hud__forecast:not\(\[hidden\]\) ~ \.game-hud__team-streaks \{ top: calc\(100% \+ var\(--hud-forecast-drop, 38px\)\); \}/);
  assert.match(css, /\.map-pick-banner--base \{ --pick-color: #4fb8c8; \}/);
  assert.match(css, /\.map-pick-banner--eliminated \{[\s\S]*pointer-events: none;/);
  const setup = method("renderSetupPhase");
  assert.match(setup, /forecastEdges: forecastVisible \? sanitizeArenaEdges\(snapshot\.team\.edges\)\.join\(","\) \|\| undefined : undefined,/);
  assert.match(setup, /baseMovable: forecastVisible && this\.canMoveLocalBase\(snapshot\),/);
  assert.match(setup, /continueVisible: active && !this\.localEliminated,/);
  assert.match(method("renderHud"), /const health = this\.getHealthView\(snapshot\);/);
  assert.match(method("getHealthView"), /if \(local\) return \{ health: local\.destroyed \? 0 : local\.hp, maxHealth: local\.maxHp \};/);
  assert.match(scene, /case "moveBase":\n(?:\s*\/\/.*\n)?\s*if \(this\.canMoveLocalBase\(\)\) this\.startBasePick\("move"\);/);
});

test("ogretici ve metinler: once us adimi; TR ve EN", async () => {
  const tutorial = await importWebModule("apps/web/src/tutorial.ts");
  assert.equal(tutorial.TUTORIAL_STEPS[0], "base");
  assert.equal(tutorial.isTutorialStepSatisfied("base", { definitionIds: [], upgraded: false, hired: 0, manualAssignments: 0, repairers: 0, treeUnlocks: 0, base: true }), true);
  assert.equal(tutorial.isTutorialStepSatisfied("base", { definitionIds: ["zeynep-1"], upgraded: false, hired: 0, manualAssignments: 0, repairers: 0, treeUnlocks: 0 }), false);
  assert.deepEqual([...tutorial.TUTORIAL_TARGETS.base], [".map-pick-banner--base"]);
  assert.match(scene, /base: Boolean\(this\.getLocalBase\(\)\) \|\| this\.baseServer === false,/);
  const i18n = await importWebModule("tests/fixtures/i18n-entry.ts");
  const pairs = {
    "scene.base.pickTitle": ["Üssünü kur: haritada bir yere dokun", "Set up your base: tap a spot on the map"],
    "scene.base.issue.edge": ["Kenara çok yakın", "Too close to the edge"],
    "scene.base.issue.blocked": ["Burası dolu", "Something is in the way"],
    "scene.base.issue.base": ["Başka bir üsse çok yakın", "Too close to another base"],
    "scene.base.issue.outside": ["Harita dışı", "Outside the map"],
    "scene.base.issue.locked": ["Üs artık taşınamaz", "The base can no longer move"],
    "scene.base.needed": ["Önce üssünü kur", "Set up your base first"],
    "scene.base.eliminatedTitle": ["Üssün düştü: elendin. Takımın savaşı sürdürüyor.", "Your base has fallen: you are out. Your team fights on."],
    "scene.base.teammateLost": ["{name} üssünü kaybetti", "{name} lost their base"],
    "scene.place.onBase": ["Üssün üstüne kurulamaz", "Can't build on a base"],
    "hud.forecast.moveBase": ["Üssü taşı", "Move base"],
    "hud.forecast.edges": ["Geliş: {list}", "From: {list}"],
    "tutorial.base.title": ["ÜSSÜNÜ KUR", "SET UP YOUR BASE"]
  };
  for (const [key, [tr, en]] of Object.entries(pairs)) {
    assert.equal(i18n.tr[key], tr, key);
    assert.equal(i18n.en[key], en, key);
  }
  assert.deepEqual([0, 1, 2, 3].map((edge) => i18n.tr[`hud.forecast.edge.${edge}`]), ["üstten", "sağdan", "alttan", "soldan"]);
  assert.deepEqual([0, 1, 2, 3].map((edge) => i18n.en[`hud.forecast.edge.${edge}`]), ["top", "right", "bottom", "left"]);
  assert.ok(i18n.tr["tutorial.base.body"].length <= 170 && i18n.en["tutorial.base.body"].length <= 170);
});

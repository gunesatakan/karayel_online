/**
 * Elektrik duvari: iki uc arasinda ince ark. Kare duzeni goruntuyu ureten
 * betikle ayni; duvar basina tek goruntu ve dokunma alani inceltilmedi.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const arc = await importWebModule("apps/web/src/wall-arc.ts");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const scene = read("apps/web/src/scenes/GameScene.ts");
const method = (name) => {
  const start = scene.indexOf(`  private ${name}(`);
  assert.ok(start >= 0, `${name} yok`);
  return scene.slice(start, scene.indexOf("\n  }\n", start));
};

test("kareler: kapali duvar 0-31, kapi 32-62, gucsuz 63; dongu tasmiyor", () => {
  const seen = { full: new Set(), gate: new Set() };
  for (let step = 0; step < 200; step += 1) {
    seen.full.add(arc.getWallArcFrame(step * arc.WALL_ARC_FRAME_MS, 5, false, false));
    seen.gate.add(arc.getWallArcFrame(step * arc.WALL_ARC_FRAME_MS, 5, true, false));
  }
  assert.deepEqual([...seen.full].sort((a, b) => a - b), Array.from({ length: 32 }, (_, i) => i));
  assert.deepEqual([...seen.gate].sort((a, b) => a - b), Array.from({ length: 31 }, (_, i) => 32 + i));
  assert.equal(arc.getWallArcFrame(1234, 5, true, true), 63);
  assert.notEqual(arc.getWallArcFrame(0, 1, false, false), arc.getWallArcFrame(0, 2, false, false));
});

test("kare duzeni goruntuyu ureten betikle ayni", () => {
  const tool = read("tools/build-wall-arc.py");
  assert.match(tool, new RegExp(`^W, H, COLS, ROWS, SS = ${arc.WALL_ARC_FRAME_WIDTH}, ${arc.WALL_ARC_FRAME_HEIGHT}, 4, 16, 2$`, "m"));
  assert.match(tool, new RegExp(`^CELL_PX, CELL = ${arc.WALL_ARC_CELL_PX}, 34$`, "m"));
  assert.match(tool, new RegExp(`^FULL, GATE = ${arc.WALL_ARC_FULL_FRAMES}, ${arc.WALL_ARC_GATE_FRAMES}$`, "m"));
  assert.match(read("apps/web/src/scenes/PreloaderScene.ts"), /spritesheet\("wall-arc", assetUrl\("images\/vfx\/wall-arc\.webp"\), \{ frameWidth: WALL_ARC_FRAME_WIDTH, frameHeight: WALL_ARC_FRAME_HEIGHT \}\)/);
});

test("sahne: duvar basina tek goruntu, her karede ucgenleme yok; eski mor govde yalnizca Abarti'da", () => {
  const draw = method("renderWallArc");
  assert.match(draw, /rendered\.wallArc \?\?= this\.add\.image\(/);
  assert.match(draw, /reducedMotion \? 0 : now/);
  assert.doesNotMatch(draw, /graphics|lineBetween|setVisible/);
  assert.match(method("renderAbartiEdgeBody"), /\|\| tower\.definitionId === WALL_TOWER_ID\) \{\n\s+return;/);
  assert.match(scene, /tower\.heatAura\?\.destroy\(\);\n\s+tower\.fire\?\.destroy\(\);\n\s+tower\.wallArc\?\.destroy\(\);/);
  // Mac sonu: patlayan duvarin arki gidiyor, gucu kesilenin arki sonuyor.
  const end = method("updateMatchEnd");
  assert.match(end, /if \(state === "husk"\) tower\.wallArc\?\.setVisible\(false\);\n\s+else tower\.wallArc\?\.setFrame\(WALL_ARC_OFF_FRAME\);/);
});

test("onizleme ince, dokunma alani tam kalinlikta", () => {
  assert.match(scene, /const WALL_PREVIEW_THICKNESS = 0\.5;/);
  assert.match(method("drawWallPreview"), /getAbartiEdgeSegmentRect\(piece\.segment, WALL_PREVIEW_THICKNESS\)/);
  assert.match(method("findTowerAt"), /getAbartiEdgeSegmentRect\(segment\);/);
});

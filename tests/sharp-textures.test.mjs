/**
 * Keskin gorsel yamasi: Phaser'in sprite golgelendiricileri gercekten degisiyor
 * mu. Phaser guncellenip metni degisirse yama sessizce dusmesin.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const source = read("apps/web/src/sharp-textures.ts");
const pattern = new RegExp(source.match(/source\.replace\(\s*\/(.+)\/g,/)[1], "g");
const names = new RegExp(source.match(/SPRITE_SHADERS = \/(.+)\/;/)[1]);
const single = require("phaser/src/renderer/webgl/shaders/Single-frag.js");
const multi = require("phaser/src/renderer/webgl/shaders/Multi-frag.js");
const mobilePipeline = read("node_modules/phaser/src/renderer/webgl/pipelines/MobilePipeline.js");

test("telefon ve masaustu golgelendiricileri yamanin aradigi bicimde", () => {
  assert.match(mobilePipeline, /ShaderSourceFS = require\('\.\.\/shaders\/Single-frag'\)/, "telefon hatti baska metne gecti");
  assert.equal(single.match(pattern)?.length, 1);
  assert.match(single, names);
  assert.match(multi, names);
  const utils = read("node_modules/phaser/src/renderer/webgl/Utils.js");
  assert.ok(utils.includes("texture = texture2D(uMainSampler[' + i + '], outTexCoord);"), "Phaser'in dongu metni degisti");
  assert.equal("texture = texture2D(uMainSampler[3], outTexCoord);".match(pattern)?.length, 1);
});

test("yama oyun kurulmadan once; secim tuvali aninda yeniden olcuyor", () => {
  const main = read("apps/web/src/main.ts");
  assert.ok(main.indexOf("installSharpTextures();") < main.indexOf("new Phaser.Game("));
  assert.match(main, /addEventListener\(RENDER_SCALE_EVENT, refreshScaleBounds\)/);
  const hud = read("apps/web/src/game-control-ui.ts");
  assert.match(hud, /canUseHighClarity\(\) \? toggleTile\(t\("hud\.clarity\.label"\)/);
  assert.match(hud, /setHighClarity\(input\.checked\)/);
});

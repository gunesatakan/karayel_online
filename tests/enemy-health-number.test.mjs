import assert from "node:assert/strict";
import test from "node:test";
import { importWebModule } from "./helpers/web-module.mjs";

const { getCachedHealthNumberParts, getHealthGlyphs, getHealthNumberParts, stampHealthNumber } = await importWebModule("apps/web/src/vfx/enemy-health-number.ts");
const text = (hp, shield) => getHealthNumberParts(hp, shield).map((part) => part.text).join("");

test("dusmanin altindaki sayi: can, kalkan ve sampiyonun cubuk sayisi", () => {
  assert.equal(text(9, 0), "9");
  assert.equal(text(9, 2), "9+2");
  assert.equal(text(99, 0), "99");
  assert.equal(text(250, 0), "52×3");
  assert.equal(text(250, 7), "52×3+7");
  assert.equal(text(0, 3), "", "olen dusmanda sayi yok");
  assert.equal(getCachedHealthNumberParts(9, 2), getCachedHealthNumberParts(9, 2), "ayni can icin yeni dizi kurulmaz");
  assert.notDeepEqual(getCachedHealthNumberParts(9, 2), getCachedHealthNumberParts(9, 3));
});

test("sayi (x) merkezinde ve her karakter bir damga", () => {
  const glyphs = getHealthGlyphs({ get: (key) => ({ key, scale: 1, half: 5 }) });
  const placed = [];
  stampHealthNumber({ add: (stamp, x) => placed.push([stamp.key, x]) }, glyphs, 100, 0, getHealthNumberParts(52, 13));
  assert.deepEqual(placed.map(([key]) => key), ["glyph|5", "glyph|2", "glyph|+", "glyph|1", "glyph|3"]);
  assert.ok(Math.abs((placed[0][1] + placed.at(-1)[1]) / 2 - 100) < 1e-9);
});

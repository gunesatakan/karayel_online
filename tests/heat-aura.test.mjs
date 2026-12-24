/** Isi halesi: rengi yildiz siniflarindan, isiyla kesintisiz akan gecis. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const aura = await importWebModule("apps/web/src/heat-aura.ts");
const channels = (color) => [color >> 16 & 255, color >> 8 & 255, color & 255];

test("duraklar: soguk kirmizi, orta beyaza dogru, en sicak mavi", () => {
  aura.HEAT_AURA_STOPS.forEach((stop, index) => assert.equal(aura.getHeatColor(index * 100 / 6), stop));
  const [r, , b] = channels(aura.getHeatColor(100));
  assert.ok(b > r * 3);
  assert.equal(aura.getHeatColor(-20), aura.HEAT_AURA_STOPS[0]);
  assert.equal(aura.getHeatColor(400), aura.HEAT_AURA_STOPS[6]);
  assert.equal(aura.getHeatColor(Number.NaN), aura.HEAT_AURA_STOPS[0]);
});

test("gecis basamaksiz: her yarim derece yeni renk, komsu renkler yakin", () => {
  for (let heat = 0; heat < 100; heat += 0.5) {
    const from = channels(aura.getHeatColor(heat));
    const to = channels(aura.getHeatColor(heat + 0.5));
    const step = Math.max(...from.map((value, index) => Math.abs(value - to[index])));
    assert.ok(step > 0 && step <= 6, `${heat}: ${step}`);
  }
});

test("hale soguk kulede yok, isindikca belirip buyuyor", () => {
  assert.equal(aura.getHeatAuraAlpha(0), 0);
  for (let heat = 0; heat < 100; heat += 5) {
    assert.ok(aura.getHeatAuraAlpha(heat + 5) > aura.getHeatAuraAlpha(heat));
    assert.ok(aura.getHeatAuraScale(heat + 5) > aura.getHeatAuraScale(heat));
  }
  assert.equal(aura.getHeatAuraAlpha(100), 1);
});

test("gosterilen isi hedefe kayiyor ve orada duruyor", () => {
  let shown = 20;
  const first = aura.stepShownHeat(shown, 60, 16);
  assert.ok(first > 20 && first < 26, "atis rengi sicratiyor");
  for (let index = 0; index < 120; index += 1) shown = aura.stepShownHeat(shown, 60, 16);
  assert.equal(shown, 60);
});

test("kule panelinin isi cubuklari halenin rengini kullaniyor", () => {
  assert.equal(aura.getHeatCssColor(0), "#e20511");
  assert.equal(aura.getHeatCssColor(100), "#228bfd");
  const read = (path) => readFileSync(new URL(`../apps/web/src/${path}`, import.meta.url), "utf8");
  assert.equal(read("tower-sheet.ts").match(/color: getHeatCssColor\(temperature\)/g).length, 2);
  assert.match(read("scenes/GameScene.ts"), /isAmmoFactory \? 0x84cc16 : getHeatColor\(temperatureRatio \* 100\)/);
});

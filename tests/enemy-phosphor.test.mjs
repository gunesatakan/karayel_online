/**
 * Dusmanlarin fosfor siniri (apps/web/src/vfx/enemy-phosphor.ts) ve mermi
 * isimasinin yukseltilmesi (apps/web/src/vfx/phosphor.ts).
 *
 * Sahibin istegi (2026-12-13): "Mermilere yapmis oldugumuz fosforlu efektin
 * derecesini biraz yukseltelim. Ayrica dusman gorsellerinin sinirlarina da
 * onlari cevreleyecek sekilde bir fosforlu efekt koyalim ki belli olsunlar.
 * Dusmanlarin fosforlu efekti mermilere gore daha dusuk olsun ve oyunu
 * kastirmasin." Kilitlenen:
 * - dusman konturu ince ve duz karisimli (2026-12-22, `combat-clarity`);
 * - ton yere indirilmis (seker renk yok);
 * - mermi isimasi eskisinden biraz guclu (seviye sirasi korunuyor, ayri testte);
 * - ucuz: doku dusman dokusu basina bir kez pisiriliyor, karede arama yok;
 *   dusman kalkinca isima da kalkiyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const enemyPhosphor = await importWebModule("apps/web/src/vfx/enemy-phosphor.ts");
const phosphor = await importWebModule("apps/web/src/vfx/phosphor.ts");
const kit = await importWebModule("apps/web/src/vfx/kit.ts");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("dusman konturu isik degil cizgi: ince, disinda koyu golge", () => {
  // 2026-12-22: ADD isima parlak isinin ustunde kayboluyordu. Cizgi mermi
  // halesinden cok daha dar kaliyor ("daha ince olsun", 2026-12-13).
  assert.ok(enemyPhosphor.ENEMY_PHOSPHOR_SPREAD > 0 && enemyPhosphor.ENEMY_PHOSPHOR_SPREAD <= 0.09);
  assert.ok(kit.toHsl(enemyPhosphor.ENEMY_CONTOUR_SHADE).l < 0.05, "golge koyu degil");
});

test("dusman isimasinin tonu yere indirilmis: seker renk yok", () => {
  const hsl = kit.toHsl(enemyPhosphor.ENEMY_PHOSPHOR_TONE);
  assert.ok(hsl.s <= kit.GROUNDED_MAX_SATURATION + 1e-6, `doygunluk ${hsl.s}`);
  // 8 bitlik renk yuvarlamasi: 0,62 -> 0,6196.
  assert.ok(hsl.l >= phosphor.PHOSPHOR_LIGHTNESS - 0.01 && hsl.l < 0.9, `aciklik ${hsl.l}`);
});

test("mermi isimasi eskisinden biraz guclu (2026-12-13)", () => {
  // Once: hale 4.6/0.3, 6/0.42, 7.6/0.55; cekirdek 2.4/0.3, 2.8/0.45.
  const before = [
    { halo: { size: 4.6, alpha: 0.3 } },
    { halo: { size: 6, alpha: 0.42 }, bloom: { size: 2.4, alpha: 0.3 } },
    { halo: { size: 7.6, alpha: 0.55 }, bloom: { size: 2.8, alpha: 0.45 } }
  ];
  phosphor.PHOSPHOR_GLOW.forEach((tier, index) => {
    for (const layer of ["halo", "bloom"]) {
      if (!before[index][layer]) continue;
      const ratio = tier[layer].alpha / before[index][layer].alpha;
      assert.ok(ratio > 1.1 && ratio < 1.5, `seviye ${index + 1} ${layer}: isik x${ratio.toFixed(2)}`);
      assert.ok(tier[layer].size > before[index][layer].size, `seviye ${index + 1} ${layer} buyumedi`);
    }
  });
});

test("ucuz: isima dokusu dusman dokusu basina bir kez, karede arama ve filtre yok", () => {
  const source = read("apps/web/src/scenes/GameScene.ts");
  const sync = source.slice(source.indexOf("private syncEnemyPhosphor("), source.indexOf("private drawEnemyFrostEffect("));
  assert.ok(sync.length > 0, "senkron bulunamadi");
  // Doku yalnizca govdenin dokusu degisince araniyor.
  assert.match(sync, /mover\.phosphorSource === source \? mover\.phosphorTexture : undefined/);
  assert.doesNotMatch(sync, /BlendModes\.ADD/, "kontur parlak efektin ustunde de gorunmeli");
  assert.doesNotMatch(sync, /preFX|postFX|addGlow|filter/, "karede filtre/shader yok");
  const module = read("apps/web/src/vfx/enemy-phosphor.ts");
  assert.doesNotMatch(module, /\.filter\s*=/, "tarayici filtresi yok (her tarayicida ayni)");
  assert.match(module, /const baked = new Map/);
});

test("dusman kalkinca isima da kalkiyor", () => {
  const source = read("apps/web/src/scenes/GameScene.ts");
  assert.match(source, /mover\.raceEffect\?\.destroy\(\);\s*mover\.phosphor\?\.destroy\(\);/);
  assert.match(source, /for \(const mover of this\.enemies\.values\(\)\) this\.syncEnemyPhosphor\(mover\);/);
});

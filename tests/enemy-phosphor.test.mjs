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
 * - kontur tam opak, tonu yogun ve parlak; ekrandaki piksel boyunda pisiyor,
 *   her boyda ayni incelikte (2026-12-22, "renk daha yogun parlak ve keskin");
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

test("dusman konturu incecik, tam opak bir cizgi; disinda parlama yok", () => {
  assert.equal(enemyPhosphor.ENEMY_PHOSPHOR_ALPHA, 1);
  // Kule karesi 34 birim: cizgi bunun %1,5'inden ince ("daha da ince olmali", "biraz daha incelt ve keskinligi yukselt").
  assert.ok(enemyPhosphor.ENEMY_CONTOUR_LINE > 0.25 && enemyPhosphor.ENEMY_CONTOUR_LINE <= 34 * 0.015);
  assert.equal(enemyPhosphor.ENEMY_CONTOUR_GLOW_WIDTH, undefined);
});

test("dusman konturunun tonu yogun ve parlak: tam doygun, ne koyu ne pastel", () => {
  const hsl = kit.toHsl(enemyPhosphor.ENEMY_PHOSPHOR_TONE);
  assert.ok(hsl.s >= 0.95, `doygunluk ${hsl.s}`);
  assert.ok(hsl.l >= 0.5 && hsl.l <= 0.65, `aciklik ${hsl.l}`);
});

test("kontur ekrandaki boyda pisiyor: her boyda doku en az ekran cozunurlugunde, cizgi ayni kalinlikta", () => {
  for (const renderScale of [1, 1.8, 3]) {
    const line = enemyPhosphor.getEnemyContourLine(renderScale);
    for (let screen = 14 * renderScale; screen <= 55 * renderScale; screen += 1) {
      const size = enemyPhosphor.getEnemyContourSize(screen);
      const texture = { key: "k", size, scaleX: 1, scaleY: 1 };
      assert.ok(size >= screen * 1.5, `${screen} piksel icin ${size}: bulanik`);
      assert.ok(enemyPhosphor.fitsEnemyContour(texture, screen), `${screen}: secilen doku uymuyor, her karede aranir`);
      // Ekrandaki kalinlik: doku ekrana kuculunce.
      const drawn = (line * screen) / size;
      const wanted = Math.max(1, enemyPhosphor.ENEMY_CONTOUR_LINE * renderScale);
      assert.ok(drawn > wanted * 0.85 && drawn < wanted * 1.2, `${screen}: cizgi ${drawn.toFixed(2)} / ${wanted.toFixed(2)}`);
    }
  }
});

test("govdeden kopuk lekenin cevresine cizgi cekilmiyor, gercek parca kaliyor", () => {
  const size = 100;
  const data = new Uint8ClampedArray(size * size * 4);
  const fill = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) data[(y * size + x) * 4 + 3] = 255;
  };
  const alpha = (x, y) => data[(y * size + x) * 4 + 3];
  fill(30, 30, 40, 40); // govde
  fill(5, 5, 2, 2); // leke
  fill(80, 40, 5, 5); // kopuk boynuz
  enemyPhosphor.clearContourSpecks(data, size);
  assert.equal(alpha(5, 5), 0, "leke kaldi");
  assert.equal(alpha(50, 50), 255, "govde silindi");
  assert.equal(alpha(82, 42), 255, "boynuz silindi");
});

test("mermi halesi eskisinden biraz guclu, dar isik neon icin daha da guclu", () => {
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
      // Dar isik 2026-12-25'te uc kez guclendi (son istek: "neonik parlakligini artir"); genis hale yayilmasin diye ayni.
      assert.ok(ratio > 1.1 && (layer === "bloom" || ratio < 1.5), `seviye ${index + 1} ${layer}: isik x${ratio.toFixed(2)}`);
      assert.ok(tier[layer].size > before[index][layer].size, `seviye ${index + 1} ${layer} buyumedi`);
    }
    assert.ok(tier.bloom.alpha >= 0.9 && tier.bloom.size <= tier.halo.size * 0.7, `seviye ${index + 1}: dar isik sonuk ya da yayvan`);
  });
});

test("ucuz: isima dokusu dusman dokusu basina bir kez, karede arama ve filtre yok", () => {
  const source = read("apps/web/src/scenes/GameScene.ts");
  const sync = source.slice(source.indexOf("private syncEnemyPhosphor("), source.indexOf("private drawEnemyFrostEffect("));
  assert.ok(sync.length > 0, "senkron bulunamadi");
  // Doku yalnizca govdenin dokusu ya da boy basamagi degisince araniyor.
  assert.match(sync, /mover\.phosphorSource === source \? mover\.phosphorTexture : undefined/);
  assert.match(sync, /if \(!glow \|\| !fitsEnemyContour\(glow, screenSize\)\)/);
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

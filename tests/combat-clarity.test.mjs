/**
 * Kalabalikta okunurluk (apps/web/src/vfx/clarity.ts).
 *
 * Sahibin istegi (2026-12-22): "Ozellikle oyun sonunda ne yasandigini anlamak
 * mumkun degil ... Vuruslar ile dusmanlar kaotik bir renk solenine donuyor. Ve
 * birbirinden ayirmak guc." Kilitlenen:
 * - sakin sahnede efektler aynen; kalabalikta soluyor ama kaybolmuyor;
 * - dusman isin ve carpmalarin ustunde; olum efektleri ve kulelerin altinda;
 * - zemin koyu, dusman orta, ucan mermi en ustte ve en parlak (2026-12-25: "Dusmanlar
 *   ile mermiler arasinda belirgin bir kontrast farki olmali");
 * - kalabalikta tepkimeler soguk, dusman konturu sicak (mermi neon: projectile-phosphor);
 * - kalabalikta vurulan dusman beyaz lekeye donmuyor, yazilar kalkiyor;
 * - kule seviye kadrani dusman kizilini kullanmiyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { decodePng } from "../tools/measure-enemy-hitboxes.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const clarityModule = await importWebModule("apps/web/src/vfx/clarity.ts");
const { toHsl, mixColor, shotCore } = await importWebModule("apps/web/src/vfx/kit.ts");
const { ENEMY_PHOSPHOR_TONE } = await importWebModule("apps/web/src/vfx/enemy-phosphor.ts");
const { getNeonShotColor, OBSESSION_NEON, UCUBE_NEON, DUAL_LANCE_NEON } = await importWebModule("apps/web/src/vfx/neon-shots.ts");
const { reactionColors } = await importWebModule("apps/web/src/vfx/reactions.ts");
const { CombatClarity, CROWD_FULL, CROWD_START, CROWD_SHOT_TONE, CROWD_TONE_MIX } = clarityModule;

const scene = readFileSync(new URL("../apps/web/src/scenes/GameScene.ts", import.meta.url), "utf8").replaceAll("\r\n", "\n");

function settle(clarity, enemies, shots, from = 0, ms = 6000) {
  for (let now = from; now <= from + ms; now += 16) clarity.note(enemies, shots, now);
  return from + ms;
}
const factors = (clarity) => [clarity.shot, clarity.glow, clarity.impact, clarity.reaction];

test("sakin sahnede efektler aynen", () => {
  const clarity = new CombatClarity();
  settle(clarity, CROWD_START, 0);
  assert.equal(clarity.level, 0);
  assert.equal(clarity.busy, false);
  assert.deepEqual(factors(clarity), [1, 1, 1, 1]);
  assert.equal(clarity.tone, 0);
});

test("kalabalikta efektler soluyor ama kaybolmuyor; atisin yonu en okunur katman", () => {
  const clarity = new CombatClarity();
  settle(clarity, CROWD_FULL, 0);
  assert.ok(clarity.level > 0.99 && clarity.busy);
  for (const value of factors(clarity)) assert.ok(value >= 0.2 && value < 1, `${value}`);
  assert.equal(Math.max(...factors(clarity)), clarity.shot);
  assert.equal(Math.min(...factors(clarity)), clarity.glow);
});

test("seviye tek karede ziplamiyor, esikte titremiyor", () => {
  const clarity = new CombatClarity();
  clarity.note(200, 0, 0);
  clarity.note(200, 0, 16);
  assert.ok(clarity.level < 0.05, `${clarity.level}`);
  const middle = (share) => CROWD_START + share * (CROWD_FULL - CROWD_START);
  let now = settle(clarity, CROWD_FULL, 0, 32);
  now = settle(clarity, middle(0.45), 0, now);
  assert.equal(clarity.busy, true, "kalabaliktan inerken ara deger kalabalik kaliyor");
  now = settle(clarity, middle(0.1), 0, now);
  assert.equal(clarity.busy, false);
  settle(clarity, middle(0.45), 0, now);
  assert.equal(clarity.busy, false, "sakinden cikarken ayni ara deger sakin kaliyor");
});

/** WCAG goreli parlaklik. */
const luminance = (color) => [16, 8, 0].reduce((sum, shift, index) => {
  const value = ((color >> shift) & 255) / 255;
  return sum + [0.2126, 0.7152, 0.0722][index] * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
}, 0);

/** Bes bolum zemininin en aciginin ortanca parlakligi (oyundaki 0xb8b8b8 tonu haric). */
const BRIGHTEST_GROUND = 0.03;

test("dusman resimleri koyu haritadan ayriliyor, mermi onlardan da parlak", () => {
  const folder = new URL("../apps/web/public/images/enemies/", import.meta.url);
  const files = readdirSync(folder).filter((file) => file.endsWith(".png"));
  assert.ok(files.length >= 37);
  for (const file of files) {
    const { width, height, alpha, pixels, channels } = decodePng(fileURLToPath(new URL(file, folder)));
    const values = [];
    for (let index = 0; index < width * height; index += 7) {
      const at = index * channels;
      if (alpha[index] > 150) values.push(luminance((pixels[at] << 16) | (pixels[at + 1] << 8) | pixels[at + 2]));
    }
    values.sort((x, y) => x - y);
    const middle = values[values.length >> 1];
    assert.ok((middle + 0.05) / (BRIGHTEST_GROUND + 0.05) >= 2.5, `${file} zemine karisiyor (${middle.toFixed(3)}): tools/lift-enemy-art.py`);
  }
  // Kalabalikta dusman karartilmiyor (denendi: kontrast 1,05).
  assert.ok(!("enemy" in CombatClarity.prototype) && !("enemyLine" in CombatClarity.prototype));
  // Vurulan dusmanin konturu beyaz degil: beyaz merminin.
  assert.match(scene, /image\.setTintFill\(ENEMY_CONTOUR_FLASH_COLOR\)/);
  for (const color of [0xadf765, 0x4dffbd, 0x58d9ff, 0x8b5cf6, 0xc2367f, 0xe0a030, ...OBSESSION_NEON, ...UCUBE_NEON, ...DUAL_LANCE_NEON]) {
    const core = shotCore(getNeonShotColor(color), 0.5);
    assert.ok((luminance(core) + 0.05) / (0.17 + 0.05) >= 2, `${color.toString(16)} orta parlakliktaki govdeye karsi sonuk`);
  }
});

test("ucan mermi dusmanin ve olum efektinin ustunde, kulenin altinda", () => {
  const { ENEMY_AIR_DEPTH, SHOT_SHADE_DEPTH, SHOT_GLOW_DEPTH, SHOT_BODY_DEPTH, SHOT_SPRITE_DEPTH } = clarityModule;
  const order = [ENEMY_AIR_DEPTH + 0.15, 11.7, SHOT_SHADE_DEPTH, SHOT_GLOW_DEPTH, SHOT_BODY_DEPTH, SHOT_SPRITE_DEPTH, 11.8];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(new Set(order).size, order.length);
  assert.match(scene, /new GlowStampPool\(this, SHOT_SHADE_DEPTH, GLOW_STAMP_CAP, Phaser\.BlendModes\.NORMAL\)/);
});

test("dusman isin ve carpmalarin ustunde, olum efektleri ve kulelerin altinda", () => {
  const { ENEMY_GROUND_DEPTH, ENEMY_AIR_DEPTH, CROWD_IMPACT_DEPTH, getEnemyDepth } = clarityModule;
  assert.equal(getEnemyDepth(false), ENEMY_GROUND_DEPTH);
  assert.equal(getEnemyDepth(true), ENEMY_AIR_DEPTH);
  // Dusmana bagli yuzeyler -0.08 .. +0.15.
  assert.ok(ENEMY_GROUND_DEPTH - 0.08 > CROWD_IMPACT_DEPTH + 0.01);
  assert.ok(ENEMY_AIR_DEPTH - 0.08 > ENEMY_GROUND_DEPTH + 0.15, "yer ve hava yuzeyleri karisiyor");
  assert.ok(ENEMY_AIR_DEPTH + 0.15 < 11.7, "olum efekti dusmanin altinda kaliyor");
  assert.doesNotMatch(scene, /movementKind === "air" \? 9/, "eski sabit derinlik kalmis");
});

test("kalabalikta tepkimeler soguk, dusman konturu sicak", () => {
  const hue = (color) => toHsl(color).h;
  const cold = hue(CROWD_SHOT_TONE);
  const turn = cold <= 1 ? 1 : 360;
  assert.ok(cold / turn > 0.5 && cold / turn < 0.65, `atis tonu ${cold}`);
  const warm = hue(ENEMY_PHOSPHOR_TONE) / turn;
  assert.ok(warm < 0.06 || warm > 0.96, `kontur ${warm}`);
  for (const [kind, color] of Object.entries(reactionColors)) {
    const quiet = mixColor(color, CROWD_SHOT_TONE, CROWD_TONE_MIX);
    const spread = (value) => Math.max(value >> 16, (value >> 8) & 255, value & 255) - Math.min(value >> 16, (value >> 8) & 255, value & 255);
    assert.ok(spread(quiet) < 110, `${kind} kalabalikta hala cok doygun: ${spread(quiet)}`);
  }
});

test("kalabalikta beyaz leke, yazi yigini ve ikinci cubuk yok", () => {
  assert.match(scene, /if \(flashing && !this\.clarity\.busy\) \{\n\s*mover\.sprite\.setTintFill/);
  assert.match(scene, /mover\.contourFlash = flashing && this\.clarity\.busy;/);
  assert.match(scene, /setVisible\(Boolean\(ownSide \|\| !this\.clarity\.busy && /);
  assert.match(scene, /if \(enemy\.maxShield > 0 && !busy\)/);
  const numbers = scene.slice(scene.indexOf("private showDamageNumber("));
  const hidden = numbers.indexOf("if (this.clarity.busy && !(own && crit && event.r === 2)) {");
  assert.ok(hidden > 0 && hidden < numbers.indexOf("pool.spawn("));
  // Sayi gizlenince geri bildirim susmuyor: titresim once, kritik sesi ve jackpot dalin icinde.
  assert.ok(numbers.indexOf("kill.vibrateMs") < hidden, "kritik son vurusun titresimi atlaniyor");
  assert.match(numbers.slice(hidden, hidden + 260), /playSfx\("crit"\);\n\s*if \(event\.j\) this\.showJackpotStamp\(event\);/);
});

test("kule seviye kadrani dusman kizilini kullanmiyor", () => {
  const start = scene.indexOf("function getTowerLevelStyle(");
  const colors = scene.slice(start, scene.indexOf("];", start)).match(/0x[0-9a-f]{6}/g).map(Number);
  assert.equal(colors.length, 10);
  colors.slice(0, 9).forEach((color, index) => {
    const { h, s } = toHsl(color);
    const turn = h <= 1 ? h * 360 : h;
    assert.ok(s < 0.2 || turn > 40 && turn < 330, `seviye ${index + 1} kizil: ${turn}`);
  });
});

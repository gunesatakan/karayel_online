/**
 * Envanterden esya secimi (sahibin istegi, 2026-12-08): "Envanterdeki bir
 * esyaya tiklandiginda tum sekmeler kapatilip, o esyanin takilabilecegi
 * kuleler isaretlenmeli."
 *
 * Kaynak duzeyinde (wall-line-client gibi): sahnenin ve arayuzun dogru
 * yerlere baglandigi kilitleniyor.
 * - Esya secilince butun cekmeceler ve kule paneli kapaniyor; cekmecenin
 *   yerinde tek satirlik serit (esyanin adi, kac kule, Vazgec).
 * - Takilabilecek kuleler haritada halkali (oyuncunun kendi, ayakta,
 *   `canEquipShopItem` izin veren); takilamayanlar eskisi gibi soluk.
 * - Esya seciliyken kuleye dokunmak takma: kule paneli acilmiyor.
 * - Baska bir cekmece acmak secimi birakiyor (isci hedef seridiyle ayni).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");
const scene = read("apps/web/src/scenes/GameScene.ts");
const controls = read("apps/web/src/game-control-ui.ts");
const locales = read("apps/web/src/locales/areas/controls.ts");
const style = read("apps/web/src/style.css");

function method(source, name) {
  const start = source.search(new RegExp(`\\n  (private )?${name}\\(`));
  assert.ok(start >= 0, `${name} yok`);
  const rest = source.slice(start + 1);
  const next = rest.slice(1).search(/\n  (\/\*\*|private |public |protected |[a-zA-Z]+\()/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

/** `case "ad":` dalinin govdesi (bir sonraki case'e kadar). */
function caseBody(name) {
  const start = scene.indexOf(`case "${name}":`);
  assert.ok(start >= 0, `case ${name} yok`);
  const rest = scene.slice(start);
  const next = rest.slice(1).search(/\n\s+case "/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

test("esya secilince kule paneli ve Zeynep secimleri kapaniyor, sahne kule bekliyor", () => {
  const select = caseBody("selectInventoryItem");
  assert.match(select, /this\.pendingEquipItemId = detail\.itemId;/);
  assert.match(select, /this\.inventoryOpen = false;/);
  assert.match(select, /this\.hideZeynepTierChoicesIfOpen\(\);/);
  assert.match(select, /this\.clearPlacedTowerSelection\(\);/);
  assert.match(select, /this\.emitControlState\(\);/);
  assert.match(caseBody("cancelEquip"), /this\.pendingEquipItemId = undefined;/);
});

test("arayuz: secim baslayinca butun cekmeceler kapaniyor, yerinde serit; baska cekmece secimi birakiyor", () => {
  assert.match(controls, /const equipping = Boolean\(state\.inventory\?\.pendingItemId\);\n\s+if \(equipping && !equipPickActive\) openDrawer = undefined;\n\s+equipPickActive = equipping;/);
  // Serit cekmece zincirinin basinda: acik cekmece yokken.
  assert.match(controls, /if \(state\.inventory\?\.pendingItemId && !openDrawer\) \{\n\s+drawerId = "equip:pick";\n\s+drawer = buildEquipPickStrip\(state\.inventory\);/);
  // Cekmece acmak secimi birakiyor.
  const toggle = controls.slice(controls.indexOf("const toggleDrawer = (next: DrawerId) => {"));
  assert.match(toggle.slice(0, 900), /if \(latestState\?\.inventory\?\.pendingItemId\) dispatch\(\{ action: "cancelEquip" \}\);/);
  // Envanter cekmecesinde artik iptal dugmesi yok: secim acikken cekmece kapali.
  const inventory = controls.slice(controls.indexOf("const buildInventoryDrawer = "), controls.indexOf("const buildInventoryDrawer = ") + 2400);
  assert.doesNotMatch(inventory, /cancelEquip/);
});

test("serit: esyanin adi, halkali kule sayisi ya da 'kule yok', Vazgec", () => {
  const strip = controls.slice(controls.indexOf("const buildEquipPickStrip = "), controls.indexOf("const buildEquipPickStrip = ") + 1600);
  assert.match(strip, /strip\.className = "game-controls__drawer worker-pick equip-pick";/);
  assert.match(strip, /inventory\.pendingItemName/);
  assert.match(strip, /targets > 0 \? t\("controls\.equip\.pickHint", \{ n: targets \}\) : t\("controls\.equip\.noTarget"\)/);
  assert.match(strip, /dispatch\(\{ action: "cancelEquip" \}\)/);
  assert.match(scene, /pendingItemName: this\.pendingEquipItemId \? getShopItem\(this\.pendingEquipItemId\)\?\.name : undefined,/);
  assert.match(scene, /pendingTargets: this\.pendingEquipItemId \? this\.getEquipTargetTowers\(\)\.length : undefined,/);
  assert.match(style, /\.game-controls__drawer\.equip-pick \{ border-color:/);
});

test("halkalar: takilabilecek kendi kuleleri, isci halkalariyla ayni dil; hareket azaltmada nabiz yok", () => {
  const targets = method(scene, "getEquipTargetTowers");
  assert.match(targets, /tower\.ownerId !== this\.localSessionId \|\| \(tower\.hp \?\? 1\) <= 0/);
  assert.match(targets, /canEquipShopItem\(item, definition, tower\.equippedShopItemIds \?\? \[\]\)\.ok/);
  const marks = method(scene, "renderEquipPickMarks");
  assert.match(marks, /const targets = this\.getEquipTargetTowers\(\);/);
  assert.match(marks, /this\.add\.graphics\(\)\.setDepth\(57\)/);
  assert.match(marks, /this\.feedback\?\.reducedMotion \? 1 :/);
  assert.match(marks, /strokeCircle\(tower\.x, tower\.y, radius\)/);
  assert.match(scene, /this\.renderWorkerPickMarks\(now\);\n\s+this\.renderEquipPickMarks\(now\);/);
  // Takilamayanlar eskisi gibi soluk.
  assert.match(method(scene, "getTowerEquipAlpha"), /this\.getPendingEquipRejection\(itemId, tower\) \? 0\.35 : 1/);
});

test("esya seciliyken kuleye dokunmak takma: kule paneli acilmiyor", () => {
  assert.match(scene, /if \(this\.tryEquipPendingItem\(tower\.id\)\) \{\n\s+return;\n\s+\}\n\s+this\.selectedPlacedTowerId = tower\.id;/);
});

test("metinler iki dilde", () => {
  for (const name of ["controls.equip.pickLabel", "controls.equip.pickHint", "controls.equip.noTarget"]) {
    assert.equal(locales.split(`"${name}":`).length - 1, 2, `${name} iki dilde degil`);
  }
});

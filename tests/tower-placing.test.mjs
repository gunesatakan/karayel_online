/**
 * Kule kurma iki dokunus (sahibin istegi, 2027-01-01: "gereken tiklama
 * sayisini her yerde minimalize et"): cekmecede karo, haritada yer. Surukleyerek
 * kurmak ayni kaldi (tests/tower-drawer-touch).
 *
 * Kaynak duzeyinde: sahnenin dogru yerlere baglandigi kilitleniyor.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const scene = read("apps/web/src/scenes/GameScene.ts");
const ui = read("apps/web/src/game-control-ui.ts");

function method(name) {
  const start = scene.search(new RegExp(`\\n  private ${name}\\(`));
  assert.ok(start >= 0, `${name} yok`);
  const rest = scene.slice(start + 1);
  return rest.slice(0, rest.indexOf("\n  }\n") + 4);
}
const caseBody = (name) => {
  const start = scene.indexOf(`case "${name}":`);
  assert.ok(start >= 0, `case ${name} yok`);
  const rest = scene.slice(start + 1);
  return rest.slice(0, rest.search(/\n\s+case "/));
};

test("karoya dokunmak kuleyi aliyor; altin yetmiyorsa almiyor, haritadaki obur secimler birakiliyor", () => {
  const arm = method("armTower");
  assert.ok(arm.indexOf('t("scene.line.noGold")') < arm.indexOf("this.armedTower = tower;"));
  for (const cleared of ["this.pendingAction = undefined", "this.pendingUltimateColumn = false", "this.pendingEquipItemId = undefined", "this.workerBanMode = false", "this.workerPick = undefined"]) {
    assert.ok(arm.includes(`${cleared};`), cleared);
  }
});

test("haritaya dokunmak suruklemenin kurallariyla kuruyor; kaydirma kurmuyor, duvar secili kaliyor", () => {
  const place = method("tryPlaceArmedTower");
  assert.match(place, /if \(!this\.mapTaps\.isTap\) return true;/);
  assert.match(place, /this\.startTowerDragAt\(definition, point\);/);
  assert.match(place, /this\.finishTowerDragAt\(point\);/);
  assert.match(place, /if \(placeable && definition\.id !== WALL_TOWER_ID\) this\.armedTower = undefined;/);
  // Kurulamayan yerdeki kule: oyuncu onu secmek istiyor.
  assert.match(place, /if \(!placeable && this\.findTowerAt\(point\.x, point\.y\)\) \{\n\s+this\.cancelTowerDrag\(\);\n\s+this\.disarmTower\(\);\n\s+return false;/);
  // Baslangic binasindan once bakiliyor.
  const tap = method("handleMapPointer");
  assert.ok(tap.indexOf("this.tryPlaceArmedTower(pointer)") < tap.indexOf("this.tryPlaceStarterBuild(pointer"));
  assert.match(tap, /if \(performance\.now\(\) < this\.panelTapUntil\) return;/);
});

test("baska bir secim ya da perde alinan kuleyi birakiyor", () => {
  for (const name of ["useSkill", "useUltimate", "cancelPlacing"]) assert.match(caseBody(name), /this\.disarmTower\(\);/, name);
  for (const name of ["towerDragStart", "selectWorker", "toggleWorkerBanMode", "openShop"]) assert.match(caseBody(name), /this\.armedTower = undefined;/, name);
  assert.match(method("beginItemPurchase"), /this\.armedTower = undefined;/);
  assert.match(method("closePanels"), /^[^\n]*\n\s+this\.disarmTower\(\);/);
  assert.match(ui, /if \(latestState\?\.placing\) dispatch\(\{ action: "cancelPlacing" \}\);/);
});

test("serit: adi, bedeli, Vazgeç ya da duvarda Bitti", () => {
  const strip = ui.slice(ui.indexOf("const buildPlacingStrip = "), ui.indexOf("const buildMapPickStrip = "));
  assert.match(strip, /\$\{placing\.name\} · \$\{placing\.cost\}g/);
  assert.match(strip, /placing\.repeat \? "controls\.build\.done" : "controls\.equip\.cancel"/);
  // Kurulumda secili esya once, baslangic seridi sonra.
  assert.ok(ui.indexOf("state.equipPick && !openDrawer") < ui.indexOf("state.placing && !openDrawer"));
});

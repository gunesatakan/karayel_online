/**
 * Kurulum kutusu (siradaki dalga) ile uste yaslanan kule paneli.
 *
 * Sahibin istegi (2026-12-08): "Panel ustteyken dalga kutusu paneli
 * ortmesin." Kutu ust cubugun altina asili; kule ekranin alt yarisindayken
 * panel de cubugun altina yaslaniyor ve kutu panelin basligini ve
 * sekmelerini ortuyordu. Panelin yeri (`getTowerSheetDock`) yalnizca cubugu
 * sayiyor; paneli kutunun altina itmek seçili kuleyi ortebilirdi. Kutu o
 * sirada gizli, panel kapaninca ya da alta gecince geri geliyor.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const scene = readFileSync(join(root, "apps/web/src/scenes/GameScene.ts"), "utf8").replace(/\r\n/g, "\n");

function method(name) {
  const start = scene.search(new RegExp(`\\n  (private )?${name}\\(`));
  assert.ok(start >= 0, `${name} yok`);
  const rest = scene.slice(start + 1);
  const next = rest.slice(1).search(/\n  (\/\*\*|private |public |protected |[a-zA-Z]+\()/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

test("kule paneli ustteyken kurulum kutusu gizli; alttayken ve kapaliyken gorunur", () => {
  const onTop = method("isTowerSheetOnTop");
  assert.match(onTop, /Boolean\(this\.selectedPlacedTowerId\) && this\.towerSheetReport\.visible && this\.towerSheetDock === "top"/);
  const setup = method("renderSetupPhase");
  assert.match(setup, /const forecastVisible = active && !choosingCard && !this\.isGoldShopOpen\(snapshot, localPlayer\) && !this\.basePick && !this\.localEliminated && !this\.isTowerSheetOnTop\(\);/);
  // Kutunun butun alanlari ayni bayraktan: kutu ve dugmeleri birlikte gidiyor.
  assert.match(setup, /forecastEnemyCount: forecastVisible \?/);
  assert.match(setup, /baseMovable: forecastVisible && this\.canMoveLocalBase\(snapshot\),/);
});

test("panel acilip kapaninca ya da kenar degistirince kutu beklemeden yenileniyor", () => {
  const report = method("applyTowerSheetReport");
  assert.match(report, /const visibilityChanged = report\.visible !== this\.towerSheetReport\.visible;/);
  assert.match(report, /if \(visibilityChanged\) this\.refreshSetupForecast\(\);/);
  assert.match(method("applyTowerSheetRect"), /this\.refreshSetupForecast\(\);/);
});

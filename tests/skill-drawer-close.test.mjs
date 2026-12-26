/**
 * Beceri secilince cekmece kapaniyor (sahibin istegi, 2026-12-09): "Oyunda
 * bir beceri secildiginde panel kapanmiyor. Paneli kendim kapatip sonra
 * beceriyi kullanmak zorunda kaliyorum."
 *
 * Kaynak duzeyinde (equip-pick gibi): sahnenin ve arayuzun dogru yerlere
 * baglandigi kilitleniyor.
 * - Haritada hedef bekleyen beceri ya da ulti (Yonlendirme, Infaz, Zeynep'in
 *   sutun ultisi) kontrol durumunda `mapTargeting`; hedefleme basladigi an
 *   acik cekmece kapaniyor. Hedefleme surerken cekmeceyi acmak serbest.
 * - Hazir jest becerisi (Metal Kalkan, haritada cekiliyor) dokunusta
 *   cekmeceyi kapatiyor; beklemedeyken yalnizca bilgi.
 * - Aninda etki eden beceriler ve cekmecenin icinde ikinci secim isteyenler
 *   (Zeynep'in komut kademesi, AttackLord ultisinin kip secimi) cekmeceyi
 *   kapatmiyor: art arda kullanilabilsinler, secim satiri cekmecede.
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

function method(source, name) {
  const start = source.search(new RegExp(`\\n  (private )?${name}\\(`));
  assert.ok(start >= 0, `${name} yok`);
  const rest = source.slice(start + 1);
  const next = rest.slice(1).search(/\n  (\/\*\*|private |public |protected |[a-zA-Z]+\()/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

test("kontrol durumu haritada hedef bekleyen beceriyi tasiyor", () => {
  assert.match(controls, /mapTargeting\?: "guidance" \| "execute" \| "ultimateColumn";/);
  const emit = method(scene, "emitControlState");
  assert.match(emit, /mapTargeting: this\.pendingAction\?\.type === "guidance" \? "guidance"/);
  assert.match(emit, /this\.pendingAction\?\.type === "execute" \|\| this\.pendingAction\?\.type === "focusOrder" \? "execute"/);
  assert.match(emit, /this\.pendingUltimateColumn \? "ultimateColumn"/);
});

test("hedefleme baslayinca cekmece kapaniyor; surerken yeniden acilabiliyor", () => {
  assert.match(controls, /if \(state\.mapTargeting && state\.mapTargeting !== mapTargetingActive\) openDrawer = undefined;\n\s*mapTargetingActive = state\.mapTargeting;/);
});

test("hedefleme acan dugmeler durumu hemen yayinliyor", () => {
  const skill = method(scene, "handleSkillButton");
  // Yonlendirme (AttackLord ve Melis): silahlanir, durum hemen yayinlanir.
  const guidance = skill.match(/this\.pendingAction = \{ type: "guidance" \};[\s\S]*?return;/g) ?? [];
  assert.ok(guidance.length >= 2, "Yonlendirme dallari bulunamadi");
  for (const branch of guidance) assert.match(branch, /this\.emitControlState\(\);/, "Yonlendirme durumu yayinlamiyor");
  // Infaz ve sutun ultisi zaten yayinliyordu.
  assert.match(skill, /this\.pendingAction = \{ type: "execute" \};[\s\S]*?this\.emitControlState\(\);/);
  assert.match(method(scene, "handleUltimateButton"), /this\.pendingUltimateColumn = !this\.pendingUltimateColumn;[\s\S]*?this\.emitControlState\(\);/);
});

test("hazir jest becerisi cekmeceyi kapatiyor, beklemedeyken kapatmiyor", () => {
  const drawer = controls.slice(controls.indexOf("const buildSkillsDrawer"), controls.indexOf("const getWorkerTab"));
  assert.match(drawer, /if \(skill\.gesture\?\.ready && openDrawer === "skills"\) toggleDrawer\("skills"\);\n\s*dispatch\(\{ action: "useSkill", slot: skill\.slot \}\);/);
});

test("Zeynep komut kademesi ve ulti kip secimi cekmecede kaliyor", () => {
  // Kademe ve kip secimi satirlari cekmecenin icinde: hedefleme sayilmiyor.
  const emit = method(scene, "emitControlState");
  const targeting = emit.slice(emit.indexOf("mapTargeting:"), emit.indexOf("mapTargeting:") + 260);
  assert.doesNotMatch(targeting, /pendingZeynepCommandSlot|ultimateChoiceOpen/);
});

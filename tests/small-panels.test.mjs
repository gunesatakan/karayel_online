/**
 * Kucuk panellerin davranisi (`panel-kit.ts`, `tower-sheet.ts`).
 *
 * Kural her panelde ayni: ilk dokunus bilgi, ikinci dokunus is. Kapali karo
 * da neden kapali oldugunu yazar. Geri alinabilir secim tek dokunusla calisir.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";
import { installMiniDom, MiniElement } from "./helpers/mini-dom.mjs";

installMiniDom();
const web = await importWebModule("tests/fixtures/small-panel-entry.ts");
const { createPanelInfo, makeTileButton, buildTowerSheetModel, getTowerSheetChips, getTowerSheetIntro, renderTowerSheet, patchTowerSheet } = web;
web.installCatalogLocale();
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const panel = (focusKey) => {
  const state = { focus: focusKey };
  const info = createPanelInfo({ focusKey, onFocus: (key) => { state.focus = key; }, intro: "640g", introTitle: "Sandık", introDetail: "Dokun" });
  return { info, state };
};

test("ilk dokunus bilgiyi yazar, ikincisi yapar; is yapilinca secim kalkar", () => {
  const { info, state } = panel();
  assert.equal(info.line.textContent, "Sandık640g");
  assert.equal(info.go.hidden, true);
  let bought = 0;
  const tile = info.tile({ key: "a", title: "Peltier", note: "Yardımcı", text: "Soğutur.", icon: "hasar", use: () => { bought += 1; }, useLabel: "Al · 180g" });
  tile.tap();
  assert.equal(bought, 0, "ilk dokunus satin aldi");
  assert.equal(info.line.textContent, "PeltierYardımcı");
  assert.equal(info.detail.textContent, "Soğutur.");
  assert.equal(info.go.hidden, false);
  assert.equal(info.go.textContent, "Al · 180g");
  assert.ok(tile.classList.contains("is-focused"));
  tile.tap();
  assert.equal(bought, 1);
  assert.equal(state.focus, undefined, "ucuncu dokunus ikinci kez alirdi");
  tile.tap();
  assert.equal(bought, 1);
  // Satirdaki dugme ikinci dokunusla ayni isi yapar.
  info.go.tap();
  assert.equal(bought, 2);
});

test("baska karoya dokunmak yalnizca bilgiyi degistirir", () => {
  const { info } = panel();
  const calls = [];
  const a = info.tile({ key: "a", title: "A", icon: "hasar", use: () => calls.push("a") });
  const b = info.tile({ key: "b", title: "B", icon: "hiz", use: () => calls.push("b") });
  a.tap(); b.tap(); a.tap();
  assert.deepEqual(calls, []);
  a.tap();
  assert.deepEqual(calls, ["a"]);
});

test("kapali karo bilgisini yazar ama is yapmaz; `disabled` degil", () => {
  const { info } = panel();
  let used = 0;
  const tile = info.tile({ key: "a", title: "Pahalı", note: "Altın yetmiyor", icon: "hasar", enabled: false, use: () => { used += 1; } });
  tile.tap(); tile.tap(); tile.tap();
  assert.equal(used, 0);
  assert.equal(info.line.textContent, "PahalıAltın yetmiyor");
  assert.equal(info.go.hidden, true);
  assert.equal(tile.disabled, undefined);
  assert.equal(tile.getAttribute("aria-disabled"), "true");
});

test("geri alinabilir secim ilk dokunusta; art arda alinan sey secili kalir", () => {
  const { info, state } = panel();
  let mode = 0;
  let level = 0;
  const first = info.tile({ key: "m", title: "İlk hedef", icon: "hedef", instant: true, use: () => { mode += 1; } });
  const upgrade = info.tile({ key: "u", title: "Geliştir", icon: "yukselt", repeat: true, use: () => { level += 1; } });
  first.tap();
  assert.equal(mode, 1);
  assert.equal(info.go.hidden, true);
  upgrade.tap(); upgrade.tap(); upgrade.tap();
  assert.equal(level, 2, "yukseltme: ilk dokunus bilgi, sonrakiler art arda");
  assert.equal(state.focus, "u");
});

test("panel yeniden kurulunca secim suruyor: ikinci dokunus yine ikinci", () => {
  const before = panel();
  let used = 0;
  before.info.tile({ key: "skill:0", title: "Yönlendirme", icon: "yonlendir", use: () => { used += 1; } }).tap();
  const after = panel(before.state.focus);
  const tile = after.info.tile({ key: "skill:0", title: "Yönlendirme", icon: "yonlendir", use: () => { used += 1; } });
  assert.equal(after.info.line.textContent, "Yönlendirme");
  tile.tap();
  assert.equal(used, 1);
});

test("karo ekran okuyucuya adini ve durumunu soyluyor", () => {
  const tile = makeTileButton({ key: "a", title: "Peltier Plakası", note: "180g", icon: "hasar", below: "180g" });
  assert.equal(tile.getAttribute("aria-label"), "Peltier Plakası, 180g");
});

// ---------------------------------------------------------------- kule paneli

const input = (live = {}, extra = {}) => ({
  towerId: "t1", definitionId: "warrior-1", characterId: "warrior", name: "Takipçi", level: 1, color: "#22c55e", dock: "bottom",
  live: { hp: 100, maxHp: 120, temperature: 20, ammo: 18, maxAmmo: 20, energy: 60, maxEnergy: 100, performance: 0.5, shotFuel: "ammo", ...live },
  notes: [], stats: { id: "t1", hs: 10, hc: 1, su: 0.1, ec: 0.5, oe: 0.2, am: 1, tm: "first", dt: "physical", ht: "projectile", r: { v: 100, b: 100 }, d: { v: 6, b: 6 }, f: { v: 1, b: 1 } }, ...extra
});

test("kule paneli: sayilar cip, dokununca ne oldugu ustte; canli sayi yerinde yaziliyor", () => {
  const model = buildTowerSheetModel(input());
  const { info } = panel();
  const sheet = new MiniElement("section");
  const body = renderTowerSheet(sheet, model, info, { close() {} });
  assert.ok(body.classList.contains("tower-sheet__body"));
  const chip = (key) => sheet.all((element) => element.dataset.key === key)[0];
  assert.equal(chip("ammo").querySelector(".pk-chip__value").textContent, "18/20");
  chip("ammo").tap();
  assert.match(info.line.textContent, /18\/20/);
  const same = chip("ammo");
  patchTowerSheet(sheet, buildTowerSheetModel(input({ ammo: 3 })));
  assert.equal(chip("ammo"), same, "cip yeniden kuruldu");
  assert.equal(same.querySelector(".pk-chip__value").textContent, "3/20");
  assert.match(info.line.textContent, /3\/20/, "bilgi satiri eski sayida kaldi");
});

test("kule paneli: her cipin adi ve kendi kimligi var; hicbiri isimsiz simge degil", () => {
  for (const definitionId of ["warrior-1", "warrior-3", "warrior-5", "warrior-7", "warehouse-1", "repair-depot-1", "zeynep-1", "wall-1"]) {
    const chips = getTowerSheetChips(buildTowerSheetModel(input({}, { definitionId })));
    const all = [...chips.stock.flat(), ...chips.basic, ...chips.advanced, ...chips.effects];
    assert.ok(all.length > 0, definitionId);
    assert.equal(new Set(all.map((entry) => entry.id)).size, all.length, `${definitionId}: ayni kimlik iki kez`);
    for (const entry of all) {
      assert.ok(entry.title.trim(), `${definitionId}/${entry.id} adsiz`);
      assert.ok(web.hasIcon(entry.icon), `${definitionId}/${entry.id}: ${entry.icon}`);
    }
  }
  assert.match(getTowerSheetIntro(buildTowerSheetModel(input())).introDetail, /Sv 1\/10/);
});

// ---------------------------------------------------------------- baglanti

test("isci agaci: yana kaydirma parmagi birakiyor, yoksa dal degisimi ertelenirdi", () => {
  const ui = read("apps/web/src/game-control-ui.ts");
  assert.match(ui, /if \(Math\.abs\(moved\) < TREE_SWIPE_PX\) return;\n[^]{0,200}event\.stopPropagation\(\);\n\s+releasePointer\(event\);/);
});

test("kucuk panel stili en son yukleniyor; dokunma boyu en az 44 px, sekme alani genisletilmis", () => {
  const main = read("apps/web/src/main.ts");
  assert.ok(main.indexOf('"./compact.css"') > main.indexOf('"./panels.css"'));
  const css = read("apps/web/src/compact.css");
  assert.match(css, /:is\(\.game-controls, \.pk-root\) button\.pk-tile \{[^}]*min-height: 62px;/);
  assert.match(css, /:is\(\.pk-grid--dense, \.pk-grid--items\) button\.pk-tile \{ min-height: 44px; \}/);
  assert.match(css, /button:is\(\.pk-tab, \.pk-go\)::before \{ content: ""; position: absolute; inset: -5px -2px; \}/);
  // Uzun aciklama panelin icinde kayar, haritayi yutmaz.
  assert.match(css, /\.pk-detail \{[^}]*max-height: 88px;[^}]*overflow-y: auto;/);
  assert.doesNotMatch(css, /animation:|@keyframes/);
});

test("yalniz bilgi veren karo: ikinci dokunus panelin kendi satirini geri getirir", () => {
  const { info, state } = panel();
  const tile = info.tile({ key: "can", title: "Can", text: "12/20", icon: "can" });
  tile.tap();
  assert.equal(info.line.textContent, "Can");
  tile.tap();
  assert.equal(info.line.textContent, "Sandık640g");
  assert.equal(state.focus, undefined);
});

test("basili tutulan tus iki dokunus sayilmaz", () => {
  const kit = read("apps/web/src/panel-kit.ts");
  assert.match(kit, /if \(!event\.repeat\) action\(\);/);
});

test("kule surukleme: tarayici karonun dokunusunu devralamaz, devralirsa kule kurulmaz", () => {
  // `pan-y` iken yukari surukleme pointercancel (0,0) uretiyordu ve kule parmagin altina kurulmuyordu.
  const css = read("apps/web/src/compact.css");
  const tile = css.indexOf(":is(.game-controls, .pk-root) button.pk-tile {");
  const tower = css.indexOf(":is(.game-controls, .pk-root) button.pk-tile.game-controls__tower { touch-action: none; }");
  assert.ok(tile >= 0 && tower > tile);
  const ui = read("apps/web/src/game-control-ui.ts");
  const end = ui.slice(ui.indexOf("const handleTowerDragEnd = "), ui.indexOf('action: "towerDragEnd"'));
  assert.match(end, /if \(event\.type === "pointercancel"\) \{\n[^\n]*\n\s+handleTowerDragLost\(\);\n\s+return;/);
});

test("ikinci secim becerilerin ustunde acilir: fazladan dokunus kademe atmaz", () => {
  const ui = read("apps/web/src/game-control-ui.ts");
  assert.match(ui, /if \(choices\.length > 0\) body\.unshift\(makeGrid\(choices\)\);/);
});

test("eksik kaynak uyarisi panelin boyunu, dolayisiyla haritayi oynatmaz", () => {
  assert.match(read("apps/web/src/compact.css"), /\.game-controls \.supply-line \{ position: absolute; bottom: calc\(100% \+ 4px\);/);
});

test("kart secimi: ilk dokunus anlatir, ikincisi alir; yanit beklerken kapali", () => {
  const root = new MiniElement("div");
  const picked = [];
  const option = (id) => ({ id, name: id.toUpperCase(), description: id + " aciklamasi", icon: "hasar" });
  web.renderCardPick(root, { label: "x", title: "Bir kart seç", step: "1/3", hint: "ipucu", pickLabel: "Seç", options: [option("a"), option("b")], onPick: (id) => picked.push(id) });
  const [a, b] = root.querySelectorAll(".pk-tile");
  a.tap(); b.tap();
  assert.deepEqual(picked, []);
  assert.match(root.textContent, /b aciklamasi/);
  b.tap();
  assert.deepEqual(picked, ["b"]);
  web.setCardPickPending(root, true, "", "b");
  assert.equal(a.disabled, true);
  web.setCardPickPending(root, false, "Olmadı");
  assert.equal(a.disabled, false);
});

test("siradaki dalga kutusu: nexusu cevrelemek iki dokunus", () => {
  const ui = read("apps/web/src/game-control-ui.ts");
  const start = ui.indexOf('if (action === "surround-base" || action === "forecast-info") {');
  assert.ok(start > 0);
  const block = ui.slice(start, start + 700);
  assert.match(block, /const again = forecastFocus === focus;/);
  assert.match(block, /again && focus === "surround"|focus === "surround" && again/);
  assert.match(block, /dispatch\("surroundBase"\)/);
});

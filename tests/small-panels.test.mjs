/**
 * Kucuk panellerin davranisi (`panel-kit.ts`, `tower-sheet.ts`).
 *
 * Kural her panelde ayni (sahibin istegi, 2027-01-01): tek dokunus is, basili
 * tutmak bilgi. Yalnizca `confirm` karosu (isci agaci) iki dokunus. Kapali karo
 * neden kapali oldugunu yazar.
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

const far = (n) => ({ clientX: n * 100, clientY: 0 });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("tek dokunus isi yapar ve ne oldugunu yazar", () => {
  const { info } = panel();
  assert.equal(info.line.textContent, "Sandık640g");
  assert.equal(info.go.hidden, true);
  let bought = 0;
  const tile = info.tile({ key: "a", title: "Peltier", note: "Yardımcı", text: "Soğutur.", icon: "hasar", use: () => { bought += 1; } });
  tile.tap(far(1));
  assert.equal(bought, 1);
  assert.equal(info.line.textContent, "PeltierYardımcı");
  assert.equal(info.detail.textContent, "Soğutur.");
  assert.equal(info.go.hidden, true, "tek dokunusluk karoda ikinci dugme olmaz");
});

test("ayni yere aninda gelen ikinci dokunus sayilmiyor; panel yeniden kurulsa da", async () => {
  const calls = [];
  panel().info.tile({ key: "a", title: "A", icon: "hasar", use: () => calls.push("a") }).tap(far(2));
  const rebuilt = panel().info.tile({ key: "b", title: "B", icon: "hiz", use: () => calls.push("b") });
  rebuilt.tap(far(2));
  assert.deepEqual(calls, ["a"], "cift dokunma ikinci isi de yapti");
  rebuilt.tap(far(3));
  assert.deepEqual(calls, ["a", "b"], "baska yere dokunmak beklemez");
  await wait(380);
  rebuilt.tap(far(3));
  assert.deepEqual(calls, ["a", "b", "b"]);
});

test("basili tutmak yalnizca anlatir; kaydirma ve baska karoda baslayan basma is yapmaz", async () => {
  const { info } = panel();
  let used = 0;
  const tile = info.tile({ key: "a", title: "Peltier", text: "Soğutur.", icon: "hasar", use: () => { used += 1; } });
  const at = { pointerId: 1, pointerType: "touch", button: 0, ...far(4) };
  tile.emit("pointerdown", at);
  await wait(400);
  assert.equal(info.detail.textContent, "Soğutur.");
  tile.emit("pointerup", at);
  assert.equal(used, 0, "basili tutmak is yapti");
  tile.emit("pointerup", at);
  assert.equal(used, 0, "basma baska yerde baslamisti");
  tile.emit("pointerdown", at);
  tile.emit("pointermove", { ...at, clientY: 30 });
  tile.emit("pointerup", { ...at, clientY: 30 });
  assert.equal(used, 0, "kaydirma is yapti");
  tile.emit("pointerdown", at);
  tile.emit("pointercancel", at);
  tile.emit("pointerup", at);
  assert.equal(used, 0, "iptal edilen dokunus is yapti");
});

test("fareyle ustune gelmek anlatir, `confirm` icin dokunus sayilmaz", () => {
  const { info, state } = panel();
  let used = 0;
  const tile = info.tile({ key: "a", title: "Çevik Eller", icon: "hasar", confirm: true, useLabel: "Seç", use: () => { used += 1; } });
  tile.emit("pointerenter", { pointerType: "mouse" });
  assert.equal(info.line.textContent, "Çevik Eller");
  assert.equal(info.go.hidden, true);
  assert.equal(state.focus, undefined);
  tile.tap(far(5));
  assert.equal(used, 0);
  tile.emit("pointerleave", { pointerType: "mouse" });
  tile.tap(far(5));
  assert.equal(used, 1);
});

test("geri alinamayan secim (`confirm`): ilk dokunus anlatir, ikincisi yapar; is yapilinca secim kalkar", () => {
  const { info, state } = panel();
  let used = 0;
  const tile = info.tile({ key: "a", title: "Çevik Eller", icon: "hasar", confirm: true, useLabel: "Seç", use: () => { used += 1; } });
  tile.tap(far(6));
  assert.equal(used, 0);
  assert.equal(info.go.hidden, false);
  assert.equal(info.go.textContent, "Seç");
  tile.tap(far(6));
  assert.equal(used, 1);
  assert.equal(state.focus, undefined, "ucuncu dokunus ikinci kez yapardi");
  // Satirdaki dugme ikinci dokunusla ayni isi yapar.
  tile.tap(far(7));
  info.go.tap(far(8));
  assert.equal(used, 2);
  // Yalnizca isci agaci iki dokunus.
  assert.equal((read("apps/web/src/game-control-ui.ts").match(/confirm: true/g) ?? []).length, 1);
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

test("art arda alinan sey (`repeat`) hizli dokunuslari saymaya devam eder", () => {
  const { info, state } = panel();
  let level = 0;
  const upgrade = info.tile({ key: "u", title: "Geliştir", icon: "yukselt", repeat: true, use: () => { level += 1; } });
  upgrade.tap(far(9)); upgrade.tap(far(9)); upgrade.tap(far(9));
  assert.equal(level, 3);
  assert.equal(state.focus, "u");
});

test("baska karo is yaptiysa `repeat` karosu cift dokunmayla alinmiyor; haritadaki dokunus da sayiliyor", () => {
  const { info } = panel();
  const calls = [];
  const ult = info.tile({ key: "ult", title: "Ulti", icon: "etki", use: () => calls.push("ult") });
  const power = info.tile({ key: "power", title: "Ulti gücü", icon: "yukselt", repeat: true, use: () => calls.push("power") });
  ult.tap(far(20)); power.tap(far(20));
  assert.deepEqual(calls, ["ult"], "yerine kayan karo altin harcadi");
  web.noteMapAct(far(21));
  power.tap(far(21));
  assert.deepEqual(calls, ["ult"], "haritadaki cift dokunma karoya dustu");
  power.tap(far(22)); power.tap(far(22));
  assert.deepEqual(calls, ["ult", "power", "power"]);
});

test("bilgisi karonun icinde yazan kartta yavas dokunus da sayiliyor", async () => {
  const root = new MiniElement("div");
  const picked = [];
  web.renderCardPick(root, { label: "x", title: "t", step: "1/2", hint: "", options: [{ id: "a", name: "A", description: "d", icon: "hasar" }], onPick: (id) => picked.push(id) });
  const [card] = root.querySelectorAll(".pk-tile");
  const at = { pointerId: 1, pointerType: "touch", button: 0, ...far(23) };
  card.emit("pointerdown", at);
  await wait(400);
  card.emit("pointerup", at);
  assert.deepEqual(picked, ["a"]);
});

test("panel yeniden kurulunca bilgi suruyor; `confirm` karosunda ikinci dokunus yine ikinci", () => {
  const before = panel();
  let used = 0;
  const spec = { key: "o:1", title: "Çevik Eller", icon: "yonlendir", confirm: true, use: () => { used += 1; } };
  before.info.tile(spec).tap(far(10));
  const after = panel(before.state.focus);
  const tile = after.info.tile(spec);
  assert.equal(after.info.line.textContent, "Çevik Eller");
  tile.tap(far(10));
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

test("kart secimi: aciklama karonun icinde, tek dokunus alir; yanit beklerken kapali", () => {
  const root = new MiniElement("div");
  const picked = [];
  const option = (id) => ({ id, name: id.toUpperCase(), description: id + " aciklamasi", icon: "hasar" });
  web.renderCardPick(root, { label: "x", title: "Bir kart seç", step: "1/3", hint: "ipucu", options: [option("a"), option("b")], onPick: (id) => picked.push(id) });
  const [a, b] = root.querySelectorAll(".pk-tile");
  assert.match(a.textContent, /a aciklamasi/);
  assert.match(b.textContent, /b aciklamasi/);
  b.tap(far(11));
  assert.deepEqual(picked, ["b"]);
  web.setCardPickPending(root, true, "", "b");
  assert.equal(a.disabled, true);
  web.setCardPickPending(root, false, "Olmadı");
  assert.equal(a.disabled, false);
});

test("perde acilir acilmaz gelen dokunus kart, yenileme ya da Uçube secmez", () => {
  const scene = read("apps/web/src/scenes/GameScene.ts");
  assert.equal((scene.match(/if \(performance\.now\(\) - shownAt < CARD_DRAFT_GUARD_MS\) return;/g) ?? []).length, 3);
});

test("siradaki dalga kutusu: nexusu cevrelemek tek dokunus", () => {
  assert.match(read("apps/web/src/game-control-ui.ts"), /if \(action === "surround-base"\) dispatch\("surroundBase"\);/);
});

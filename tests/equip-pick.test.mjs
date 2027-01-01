/**
 * Kule esyasi satin alma (sahibin istegi, 2026-12-22): "Envanter diye bir yer
 * olmayacak ... alinan esya harita uzerinden bir kuleye hemen takilmak
 * zorunda. Eger esyanin takilabilecegi uygun bir kule yoksa satin alinamaz."
 *
 * Kaynak duzeyinde (wall-line-client gibi): sahnenin ve arayuzun dogru
 * yerlere baglandigi kilitleniyor. Sunucu tarafi: shop-equip.
 * - Vitrinde kule esyasina dokunmak satin almiyor: magaza ve cekmeceler
 *   kapaniyor, takilabilecek kuleler halkali, tek satirlik serit.
 * - Kuleye dokunmak tek istekle alip takiyor (onay penceresi yok, 2027-01-01);
 *   kulede ne degistigi bildirimde yaziyor.
 * - Vazgec magazaya donduruyor, altin kesilmiyor.
 * - Takilacak kulesi olmayan esyanin dugmesi kapali, sebebi yaziyor.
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

test("envanter yok: cekmece, dugme, durum ve takma mesaji kalkti", () => {
  assert.doesNotMatch(controls, /[iI]nventory/);
  assert.doesNotMatch(scene, /[iI]nventory/);
  assert.doesNotMatch(scene, /"equipShopItem"/);
  assert.doesNotMatch(locales, /"controls\.[^"]*": "[^"]*(Envanter|Inventory|envanter|inventory)/);
  // Cekmecenin oteki icerigi yerinde: kartlar kendi cekmecesinde, isci yasagi
  // Isci'de, ulti gucu Beceriler'de.
  assert.match(controls, /makeLaunchButton\(t\("controls\.launch\.cards"\), "cards"\)/);
  assert.match(controls, /if \(state\.workerBan\) list\.append\(info\.tile\(workerBanTile\(state\.workerBan\)\)\);/);
  assert.match(controls, /tiles\.push\(info\.tile\(ultimatePowerTile\(ulti\)\)\);/);
});

test("vitrinde kule esyasina dokunmak kule secmeyi baslatiyor; satin alma istegi gitmiyor", () => {
  assert.match(caseBody("buyShopItem"), /if \(detail\.itemId && getShopItem\(detail\.itemId\)\) this\.beginItemPurchase\(detail\.itemId\);/);
  const begin = method(scene, "beginItemPurchase");
  assert.match(begin, /if \(this\.countEquippableLocalTowers\(itemId\) === 0\) \{\n\s+this\.showNotice\(t\("controls\.equip\.noTarget"\)\);\n\s+return;/);
  assert.match(begin, /this\.pendingEquipItemId = itemId;/);
  assert.match(begin, /this\.hideZeynepTierChoicesIfOpen\(\);/);
  assert.match(begin, /this\.clearPlacedTowerSelection\(\);/);
  assert.doesNotMatch(begin, /room\?\.send/);
  assert.match(caseBody("cancelEquip"), /this\.pendingEquipItemId = undefined;/);
});

test("kuleye dokunmak tek istekle alip takiyor; ne degistigi bildirimde", () => {
  const equip = method(scene, "tryEquipPendingItem");
  assert.match(equip, /if \(!this\.mapTaps\.isTap\) return true;/, "kaydirma satin alirdi");
  assert.match(equip, /noteMapAct\(/, "cift dokunmanin ikincisi magazaya duserdi");
  // Onizleme alimdan once soruluyor: once/sonra degerleri dogru kalsin.
  assert.match(equip, /send\("tower:preview", \{ itemId, towerId, requestId \}\);\n\s+this\.room\?\.send\("shop:buy", \{ itemId, towerId \}\);/);
  assert.doesNotMatch(scene, /previewTowerChange|purchaseDialog|scene\.preview\./);
  assert.match(scene, /\[cue\.text, \.\.\.changes\]\.join\(" · "\)/);
});

test("kilidi zaten acik kulede ilk dokunus yalnizca uyariyor, ikincisi aliyor", () => {
  const equip = method(scene, "tryEquipPendingItem");
  const warn = equip.indexOf("this.equipWarned !== target");
  assert.ok(warn > 0 && warn < equip.indexOf('send("shop:buy"'));
  assert.match(equip, /this\.equipWarned = target;\n[^\n]*\n\s+this\.panelTapUntil = [^\n]*\n\s+this\.showNotice\(t\("scene\.equip\.alreadyUnlocked"[^\n]*\n\s+return true;/);
  assert.match(method(scene, "beginItemPurchase"), /this\.equipWarned = undefined;/);
});

test("magaza yalniz kurulumda, kart ve kare secimi bitince aciliyor; kapatilan dugmeden geri geliyor", () => {
  const available = method(scene, "isShopAvailable");
  assert.match(available, /this\.latestPerfSnapshot\?\.setupPhase \|\| this\.tutorialMode/);
  assert.match(available, /!this\.cardChoiceRoot && !this\.pendingCardTile && this\.getShopOfferIds\(\)\.length > 0/);
  assert.match(method(scene, "isGoldShopOpen"), /this\.isShopAvailable\(\) && this\.shopDismissedWave !== this\.latestPerfSnapshot\?\.team\.wave/);
  assert.match(caseBody("openShop"), /this\.shopDismissedWave = 0;/);
  assert.match(caseBody("closeShop"), /this\.dismissShop\(\);/);
  assert.match(controls, /if \(state\.shopAvailable\) \{/);
  assert.match(controls, /className: "gold-shop__reroll", enabled: shop\.gold >= shop\.rerollPrice, use: \(\) => dispatch\(\{ action: "rerollShop" \}\)/);
  for (const source of [scene, controls]) assert.doesNotMatch(source, /[cC]hestPrice|"chest:|openChest/);
});

test("teklif vitrinden duserse secim kapaniyor", () => {
  const drop = method(scene, "dropStaleItemPurchase");
  assert.match(drop, /shopOffers\?\.some\(\(offer\) => offer\.id === itemId\)\) return;/);
  assert.match(drop, /this\.cancelItemPurchase\(\);/);
  assert.match(method(scene, "handleTutorialCommand"), /case "closeShop":[\s\S]*?this\.cancelItemPurchase\(\);/);
  assert.match(method(scene, "cancelItemPurchase"), /this\.pendingEquipItemId = undefined;/);
  assert.match(scene, /this\.dropStaleItemPurchase\(\);/);
});

test("arayuz: secim baslayinca magaza ve cekmeceler kapaniyor, yerinde serit; baska cekmece secimi birakiyor", () => {
  assert.match(controls, /const shop = state\.goldShop && !state\.equipPick \? state\.goldShop : undefined;\n\s+if \(shop\) \{/);
  assert.match(controls, /const equipping = Boolean\(state\.equipPick\);\n\s+if \(equipping && !equipPickActive\) openDrawer = undefined;\n\s+equipPickActive = equipping;/);
  // Serit cekmece zincirinin basinda: acik cekmece yokken.
  assert.match(controls, /if \(state\.equipPick && !openDrawer\) \{\n\s+drawerId = "equip:pick";\n\s+drawer = buildEquipPickStrip\(state\.equipPick\);/);
  const toggle = controls.slice(controls.indexOf("const toggleDrawer = (next: DrawerId) => {"));
  assert.match(toggle.slice(0, 1200), /if \(latestState\?\.equipPick\) dispatch\(\{ action: "cancelEquip" \}\);/);
});

test("takilacak kulesi olmayan esyanin dugmesi kapali ve sebebi yaziyor", () => {
  assert.match(controls, /const enabled = item\.affordable && item\.noTower !== true;/);
  assert.match(controls, /note: \[[^\]]*formatShopCategory\(item\.category\),\n\s+item\.noTower \? t\("controls\.shop\.noTower"\)/);
  assert.match(scene, /noTower: this\.countEquippableLocalTowers\(id\) === 0/);
});

test("serit: esyanin adi ve fiyati, halkali kule sayisi, Vazgec", () => {
  const strip = controls.slice(controls.indexOf("const buildEquipPickStrip = "), controls.indexOf("const buildEquipPickStrip = ") + 2400);
  assert.match(strip, /className: "equip-pick"/);
  assert.match(strip, /text: pick\.description,/);
  assert.match(strip, /strip\.className = `game-controls__drawer worker-pick \$\{view\.className\}`;/);
  assert.match(strip, /`\$\{pick\.itemName\} · \$\{pick\.price\}g`/);
  assert.match(strip, /pick\.targets > 0 \? t\("controls\.equip\.pickHint", \{ n: pick\.targets \}\) : t\("controls\.equip\.noTarget"\)/);
  assert.match(strip, /dispatch\(\{ action: "cancelEquip" \}\)/);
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
  // Takilamayanlar soluk.
  assert.match(method(scene, "getTowerEquipAlpha"), /this\.getPendingEquipRejection\(itemId, tower\) \? 0\.35 : 1/);
});

test("esya seciliyken kuleye dokunmak alim: kule paneli acilmiyor", () => {
  assert.match(scene, /if \(this\.tryEquipPendingItem\(tower\.id\)\) \{\n\s+return;\n\s+\}\n\s+this\.selectedPlacedTowerId = tower\.id;/);
});

test("bekleyen kart karesi ve isci kipleri kule secimini yutmuyor", () => {
  assert.match(scene, /if \(this\.pendingCardTile && !this\.pendingEquipItemId && !this\.armedTower && this\.isBattlePointer\(pointer\) && !this\.findTowerAt\(pointer\.worldX, pointer\.worldY\)\) \{/);
  assert.match(method(scene, "beginItemPurchase"), /this\.workerBanMode = false;\n\s+this\.workerPick = undefined;/);
});

test("magaza acikken alt bar yerinde: cekmece dugmesi magazayi kapatip kendi cekmecesini aciyor", () => {
  const toggle = controls.slice(controls.indexOf("const toggleDrawer = (next: DrawerId) => {")).slice(0, 1200);
  assert.match(toggle, /openDrawer = openDrawer === next && !shop \? undefined : next;/);
  assert.match(toggle, /if \(shop\) dispatch\(\{ action: "closeShop" \}\);/);
  assert.match(controls, /\n    panel\.append\(buildLauncher\(state\)\);/);
  assert.match(controls, /const waveActions = state\.setup === true && !\(shop && state\.tutorial\) &&/);
});

test("metinler iki dilde", () => {
  for (const name of ["controls.equip.pickLabel", "controls.equip.pickHint", "controls.equip.noTarget", "controls.equip.cancel", "controls.shop.noTower", "controls.launch.cards"]) {
    assert.equal(locales.split(`"${name}":`).length - 1, 2, `${name} iki dilde degil`);
  }
});

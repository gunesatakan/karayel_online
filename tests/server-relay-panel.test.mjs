/**
 * Kule panelinde Sunucu'nun Yuk Dengelemesi (apps/web/src/tower-sheet.ts
 * "Yük dengeleme") ve kodeksi.
 *
 * Sahibin istegi (8 Aralik 2026): Sunucu panelinde aktarilan hasar (2026-12-25'ten beri
 * yuzde degil duz kayip; 10. seviyede tam), aktarim sirasindaki enerji ve bagli iki kule; bagli kulede
 * "boştayken ortağının alanına ateş eder". Panelin sayilari gercek
 * saatte (kural oyun saniyesinde 12 enerji: gercek saniyede 9,6).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const web = await importWebModule("tests/fixtures/tower-ammo-entry.ts");
const { buildTowerSheetModel, setLocaleForTest, installCatalogLocale, tr, en } = web;
installCatalogLocale();
const shared = await import("../packages/shared/dist/index.js");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const serverRelay = (level, links = 1) => ({
  role: "server",
  loss: shared.getServerRelayDamageLoss(level),
  nextLoss: level < 10 ? shared.getServerRelayDamageLoss(level + 1) : undefined,
  energyPerSecond: shared.SERVER_RELAY_ENERGY_PER_SECOND,
  links,
  linkLimit: shared.SERVER_LINK_LIMIT
});
const model = (definitionId, relay, notes = []) => buildTowerSheetModel({
  towerId: "t1", definitionId, characterId: "warrior", name: "x", level: 1, color: "#22c55e",
  live: { hp: 100, maxHp: 100 }, notes, relay
});

test("Sunucu paneli: bolum en ustte; aktarim gucu, sonraki seviye, aktarim enerjisi (gercek saniye) ve bag; nasil calistigi notta", () => {
  setLocaleForTest("tr");
  const sheet = model("warrior-2", serverRelay(1), [{ section: "relay", text: "Bağlı kule 1/2 · bağlamak için kuleye dokun" }]);
  const section = sheet.sections[0];
  assert.equal(section.id, "relay", "bolum en ustte");
  assert.equal(section.title, "Yük dengeleme");
  assert.equal(section.summary, "aktarım −9 hasar · 9,6/sn");
  const rows = Object.fromEntries(section.rows.map((row) => [row.key, row]));
  assert.equal(rows["relay:power"].value, "−9 hasar");
  assert.equal(rows["relay:power"].sub, "sonraki seviye −8 hasar");
  assert.equal(rows["relay:energy"].value, "9,6/sn");
  assert.equal(rows["relay:energy"].sub, "yalnız aktarım sırasında");
  assert.equal(rows["relay:links"].value, "1/2");
  assert.equal(section.notes[0], "Bağlı kule 1/2 · bağlamak için kuleye dokun", "sahnenin notu once");
  assert.ok(section.notes.some((note) => /ortağının menzilindeki düşmana ateş eder/.test(note)));
  assert.ok(section.notes.some((note) => /Sunucu'nun seviyesine göre eksik vurur/.test(note)));
  assert.ok(section.notes.some((note) => /Debug Lazer'in normal ışını aktarır/.test(note)));
  const figures = Object.fromEntries(sheet.figures.map((figure) => [figure.key, figure]));
  assert.equal(figures.relay.value, "−9 hasar");
  assert.equal(figures.links.value, "1/2");
  // 10. seviye: tam guc, sonraki yok.
  const ten = model("warrior-2", serverRelay(10, 2)).sections[0];
  assert.equal(ten.rows[0].value, "tam hasar");
  assert.equal(ten.rows[0].sub, "son seviye");
  assert.equal(ten.rows.find((row) => row.key === "relay:links").value, "2/2");
});

test("bagli kule: ortaginin alanina hangi gucle ates ettigi; aktarmayan kule 'aktarmaz'; Ingilizce de", () => {
  setLocaleForTest("tr");
  const linked = model("warrior-1", { role: "linked", loss: shared.getServerRelayDamageLoss(3), serverLevel: 3, relays: true },
    [{ section: "relay", text: "Sunucu'ya bağlı · boştayken ortağının alanına ateş eder (−7 hasar)" }]);
  const section = linked.sections.find((candidate) => candidate.id === "relay");
  assert.equal(section.title, "Sunucu bağı");
  assert.equal(section.summary, "boştayken ortağın alanına, −7 hasar");
  assert.equal(section.rows[0].value, "−7 hasar");
  assert.equal(section.rows[0].sub, "Sunucu Sv 3");
  assert.deepEqual(section.notes, ["Sunucu'ya bağlı · boştayken ortağının alanına ateş eder (−7 hasar)"]);
  assert.equal(linked.figures.some((figure) => figure.key === "relay"), false, "bagli kulenin ust sayilari kendi");
  const host = model("warrior-3", { role: "linked", loss: 9, serverLevel: 1, relays: false }).sections.find((candidate) => candidate.id === "relay");
  assert.equal(host.rows[0].value, "aktarmaz");
  assert.equal(host.summary, "bu kule aktarmaz");
  setLocaleForTest("en");
  const english = model("warrior-2", serverRelay(1)).sections[0];
  assert.equal(english.title, "Load balancing");
  assert.equal(english.summary, "relay −9 damage · 9.6/s");
  assert.equal(model("warrior-1", { role: "linked", loss: 9, serverLevel: 1, relays: true }).sections[0].title, "Server link");
  setLocaleForTest("tr");
});

test("metinler iki dilde: panel ve sahne notlari ayni anahtarlarla; eski bilgi metinleri yok", () => {
  const keys = (table) => Object.keys(table).filter((key) => key.startsWith("sheet.relay.") || key === "sheet.section.relay" || key === "sheet.section.serverLink").sort();
  assert.deepEqual(keys(tr), keys(en));
  assert.ok(keys(tr).length >= 15);
  for (const table of [tr, en]) {
    assert.equal(Object.keys(table).some((key) => key.startsWith("sheet.knowledge.")), false, "eski bilgi metni kaldi");
  }
  const scene = read("apps/web/src/locales/areas/scene.ts");
  assert.match(scene, /"scene\.sheet\.serverLinked": "Sunucu'ya bağlı · boştayken ortağının alanına ateş eder \(\{v\}\)"/);
  assert.match(scene, /"scene\.sheet\.serverLinked": "Linked to a Server · when idle, fires into its partner's range \(\{v\}\)"/);
  assert.doesNotMatch(scene, /scene\.sheet\.knowledge\./);
});

test("sahne: panel girdisi Sunucu'nun kendisinden; bagli kulede en yuksek seviyeli Sunucu ve paylasilan aktarim kurali", () => {
  const scene = read("apps/web/src/scenes/GameScene.ts");
  assert.match(scene, /relay: this\.getTowerSheetRelay\(tower\),/);
  assert.match(scene, /if \(!best \|\| candidate\.level > best\.level\) best = candidate;/, "birden cok Sunucu: en yuksek seviyelisi (sunucudaki kural)");
  assert.match(scene, /return definition \? canTowerRelayThroughServer\(definition\) : false;/);
  assert.doesNotMatch(scene, /serverKnowledge|getServerKnowledge|SERVER_KNOWLEDGE/);
});

test("kodeks: Sunucu'nun Yuk Dengeleme blogu ve carpanli deneyim bedeli", () => {
  const menu = read("apps/web/src/menu-ui.ts");
  assert.match(menu, /if \(tower\.id === "warrior-2"\) \{/);
  assert.match(menu, /label: t\("menu\.tower\.relay"\)/);
  assert.match(menu, /getTowerLevelExpCost\(tower\.cost, level - 1, tower\.id\)/);
  const locale = read("apps/web/src/locales/areas/menu.ts");
  assert.match(locale, /"menu\.tower\.balance\.warrior-2": "Aktarılan atış 1\. seviyede 9 eksik vurur/);
  assert.match(locale, /"menu\.tower\.balance\.warrior-2": "A relayed shot deals 9 less damage at level 1/);
  assert.doesNotMatch(locale, /Bilgi artışı|Knowledge bonus/);
});

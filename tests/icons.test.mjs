/**
 * Simgeler (sahibin istegi, 2026-12-28): "her sey icin o kadar benzersiz
 * simgeler koyacagiz ki, bu kucuk panel ile her seyi anlatacagiz."
 *
 * Kucuk panelde ad yazmiyor: simgesi olmayan ya da baskasiyla ayni olan
 * kalem oyuncuya gorunmez olurdu. Yeni esya ya da kart simgesiyle gelir.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { ACTIVE_WORKER_ROLES, cardCatalog, characters, shopCatalog, WORKER_DEVELOPMENT_CELLS } from "../packages/shared/dist/index.js";
import { importWebModule } from "./helpers/web-module.mjs";

const web = await importWebModule("tests/fixtures/small-panel-entry.ts");
const { glyphs, itemIcons, hasIcon, iconMarkup } = web;
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("sandiktan cikan her esyanin ve kartin kendi simgesi var", () => {
  const ids = [...shopCatalog, ...cardCatalog].map((entry) => entry.id);
  assert.ok(ids.length > 150);
  assert.deepEqual(ids.filter((id) => !(id in itemIcons)), []);
  // Katalogdan silinen kalemin cizimi de silinir.
  assert.deepEqual(Object.keys(itemIcons).filter((id) => !ids.includes(id)), []);
});

test("hicbir iki simge ayni cizimde degil; adlar cakismiyor", () => {
  const seen = new Map();
  for (const [name, icon] of [...Object.entries(glyphs), ...Object.entries(itemIcons)]) {
    const key = `${icon.family}|${icon.body}`;
    assert.equal(seen.get(icon.body), undefined, `${name} ile ${seen.get(icon.body)} ayni (${key.slice(0, 20)})`);
    seen.set(icon.body, name);
  }
  assert.deepEqual(Object.keys(glyphs).filter((name) => name in itemIcons), []);
});

test("arayuzun kullandigi her simge adi cizili", () => {
  const used = new Set();
  for (const table of ["LAUNCH_ICONS", "BUILD_GROUP_ICONS", "ULTIMATE_ICONS", "AMMO_ICONS", "DAMAGE_ICONS", "TARGETING_ICONS", "WORKER_ROLE_ICONS"]) {
    for (const name of Object.values(web[table])) used.add(name);
  }
  for (const list of Object.values(web.SKILL_ICONS)) for (const name of list) used.add(name);
  for (const cells of ACTIVE_WORKER_ROLES.map((role) => WORKER_DEVELOPMENT_CELLS[role])) {
    for (const option of cells.flatMap((cell) => cell.options ?? [])) {
      const icon = web.getWorkerSkillIcon(option.id);
      used.add(icon.icon);
      if (icon.badge) used.add(icon.badge);
    }
  }
  // Kaynakta dogrudan yazilan adlar.
  const sources = ["game-control-ui.ts", "tower-sheet.ts", "worker-roster.ts"].map((file) => read(`apps/web/src/${file}`)).join("\n");
  for (const pattern of [/\bicon: "([^"]+)"/g, /makeIcon\("([^"]+)"\)/g, /makeIconTab\("([^"]+)"/g, /iconMarkup\("([^"]+)"\)/g, /\bicon: [^,\n"]*\? "([^"]+)" : "([^"]+)"/g]) {
    for (const match of sources.matchAll(pattern)) for (const name of match.slice(1)) used.add(name);
  }
  assert.ok(used.size > 60, `az simge bulundu: ${used.size}`);
  assert.deepEqual([...used].filter((name) => !hasIcon(name)), []);
});

test("oynanan karakterlerin uc becerisinin ve ultisinin simgesi var", () => {
  for (const id of ["warrior", "zeynep"]) {
    const character = characters.find((entry) => entry.id === id);
    assert.equal(web.SKILL_ICONS[id].length, character.skills.length, id);
    assert.ok(web.ULTIMATE_ICONS[id], id);
  }
});

test("kule panelinin her sayisinin simgesi var; kirmizi aile yok", () => {
  const sheet = read("apps/web/src/tower-sheet.ts");
  const keys = new Set([...sheet.matchAll(/\bkey: "([^"]+)"/g)].map((match) => match[1]));
  assert.ok(keys.size > 20);
  for (const key of keys) assert.ok(hasIcon(web.getStatIcon(key)), `${key} -> ${web.getStatIcon(key)}`);
  // Durum etkileri: sunucudan gelen her tur.
  for (const match of read("apps/web/src/locales/tr.ts").matchAll(/"sheet\.status\.([^"]+)":/g)) {
    assert.ok(hasIcon(web.getStatIcon(`fx:${match[1]}`)), `durum ${match[1]}`);
  }
  // Kirmizi yalnizca dusman demek.
  const css = read("apps/web/src/icons/icons.css");
  for (const [, hex] of css.matchAll(/#([0-9a-f]{6})\b/gi)) {
    const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));
    assert.ok(!(r > 150 && g < r * 0.5 && b < r * 0.5), `kirmizi ton #${hex}`);
  }
});

test("bilinmeyen ad bos kare degil, isaretli kutu", () => {
  assert.equal(iconMarkup("boyle-bir-sey-yok"), iconMarkup("kayitsiz"));
  assert.match(iconMarkup("hasar"), /^<svg class="ic ic--ates" viewBox="0 0 48 48" aria-hidden="true">/);
});

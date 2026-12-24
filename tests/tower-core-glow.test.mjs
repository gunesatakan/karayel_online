/** Kulenin enerji parlamasi: kristalden namluya yuruyen isik (apps/web/src/tower-core-glow.ts). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const core = await importWebModule("apps/web/src/tower-core-glow.ts");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const at = (glow, now, still = false) => ({ ...core.stepCoreGlow(glow, now, still) });

test("ates eden her AttackLord ve ZentaX kulesinin ve kademesinin kendi satiri var; otekilerde yok", () => {
  const rows = new Set();
  for (const id of ["warrior-1", "warrior-2", "warrior-3", "warrior-4", "warrior-5", "warrior-6"]) {
    for (const level of [1, 5, 10]) rows.add(core.getCoreGlowRow(id, level));
    assert.equal(core.getCoreGlowRow(id, 4), core.getCoreGlowRow(id, 1));
  }
  assert.equal(rows.size, 18);
  assert.equal(Math.max(...rows), 17 * 9);
  // ZentaX: her seviyede ayni gorsel, tek satir.
  for (const id of ["zeynep-1", "zeynep-2", "zeynep-3", "zeynep-6"]) {
    rows.add(core.getCoreGlowRow(id, 1));
    assert.equal(core.getCoreGlowRow(id, 10), core.getCoreGlowRow(id, 1));
  }
  assert.equal(rows.size, 22);
  assert.equal(Math.max(...rows), 21 * 9);
  // Ates etmeyenler: Saray Arsivi, Abarti, ikmal kuleleri.
  for (const id of ["warrior-7", "zeynep-7", "zeynep-8", "zeynep-9", "archer-1", "warehouse-1"]) assert.equal(core.getCoreGlowRow(id, 1), -1);
});

test("isik atistan once kristalde basliyor, atis aninda namluda, sonra sonuyor", () => {
  const glow = core.createCoreGlow();
  core.noteCoreShot(glow, 1000);
  assert.equal(at(glow, 1000 - core.CORE_GLOW_LEAD_MS - 1).alpha, 0);
  assert.equal(at(glow, 1000 - core.CORE_GLOW_LEAD_MS).frame, 0);
  let last = 0;
  for (let now = 1000 - core.CORE_GLOW_LEAD_MS; now < 1000; now += 8) {
    const view = at(glow, now);
    assert.ok(view.alpha > 0 && view.frame >= last);
    last = view.frame;
  }
  assert.equal(at(glow, 1000).frame, 6);
  assert.equal(at(glow, 1000 - core.CORE_GLOW_LEAD_MS + core.CORE_GLOW_WAVE_MS).alpha, 0);
  assert.equal(glow.starts.length, 0);
});

test("hizli atista yeni dalga eskisinin yerine geciyor, parlaklik birikmiyor", () => {
  const glow = core.createCoreGlow();
  for (const shot of [1100, 1000, 1200]) core.noteCoreShot(glow, shot);
  assert.deepEqual(glow.starts, [1000, 1100, 1200].map((shot) => shot - core.CORE_GLOW_LEAD_MS));
  assert.equal(at(glow, 1100 - core.CORE_GLOW_LEAD_MS).frame, 0);
  assert.equal(glow.starts.length, 2);
  for (let now = 950; now < 1300; now += 5) assert.ok(at(glow, now).alpha <= core.CORE_GLOW_WAVE_ALPHA);
  for (let shot = 0; shot < 40; shot += 1) core.noteCoreShot(glow, 5000 + shot);
  assert.ok(glow.starts.length <= 8, "bekleyen atis sinirsiz birikiyor");
});

test("surekli isin boyunca renkli parcalar yanik kaliyor, isin bitince yumusakca sonuyor", () => {
  const glow = core.createCoreGlow();
  at(glow, 0);
  for (let now = 16; now <= 1600; now += 16) {
    glow.beamAt = now;
    const view = at(glow, now);
    assert.equal(view.frame, core.CORE_GLOW_FULL_FRAME);
    if (now > 100) assert.ok(view.alpha > 0.45 && view.alpha < 0.75);
  }
  const fading = [1700, 1760, 1820].map((now) => at(glow, now).alpha);
  assert.ok(fading[0] > fading[1] && fading[1] > fading[2]);
  assert.equal(at(glow, 2100).alpha, 0);
});

test("hareket azaltmada dalga yok, isinin parlakligi sabit", () => {
  const glow = core.createCoreGlow();
  core.noteCoreShot(glow, 1000);
  for (let now = 800; now < 1100; now += 16) assert.equal(at(glow, now, true).alpha, 0);
  const levels = new Set();
  for (let now = 2000; now < 3000; now += 16) {
    glow.beamAt = now;
    if (now > 2200) levels.add(at(glow, now, true).alpha);
    else at(glow, now, true);
  }
  assert.equal(levels.size, 1);
});

test("isinin kulesi kimliginden, cift kiriste de", () => {
  const has = (id) => id === "t-1";
  for (const id of ["beam-t-1", "beam-t-1-b", "beam-t-1-c"]) assert.equal(core.getBeamTowerId(id, has), "t-1");
  assert.equal(core.getBeamTowerId("beam-t-2", has), undefined);
  assert.equal(core.getBeamTowerId("showcase-t-1", has), undefined);
});

test("ZentaX'in isinla vuran kulesi: atis isin ilk goruldugunde bir kez, atan kulenin kimligiyle", async () => {
  const zeynep = await importWebModule("apps/web/src/vfx/zeynep-signatures.ts");
  const shots = [];
  const tracker = new zeynep.ZeynepReceiptTracker(() => {}, (towerId, definitionId) => shots.push(`${towerId}:${definitionId}`));
  const towers = [
    { id: "gosteri", definitionId: "zeynep-2", x: 100, y: 100, level: 1, ownerId: "me" },
    { id: "taht", definitionId: "zeynep-3", x: 300, y: 100, level: 1, ownerId: "me" },
    { id: "kin", definitionId: "zeynep-6", x: 500, y: 100, level: 1, ownerId: "me" }
  ];
  const context = { gridSize: 34, worldScale: 1, isOwnOwner: () => true };
  const beam = (id, definitionId, x) => ({ id, definitionId, x1: x, y1: 100, x2: x, y2: 200, width: 8, color: 0xffffff });
  // Taht Gosteri'yi kopyalayinca isin "zeynep-2" kimlikli ama Taht'tan cikiyor.
  const beams = [beam("a", "zeynep-2", 100), beam("b", "zeynep-2", 300), beam("c", "zeynep-6", 500)];
  tracker.noteSnapshot(beams, [], towers, context, 0);
  tracker.noteSnapshot(beams, [], towers, context, 66);
  assert.deepEqual(shots, ["gosteri:zeynep-2", "taht:zeynep-3", "kin:zeynep-6"]);
  tracker.noteSnapshot([], [], towers, context, 132);
  tracker.noteSnapshot([beam("d", "zeynep-3-kin-showcase", 300), beam("e", "zeynep-3-burn", 300), beam("f", "zeynep-3-burn-trail", 300)], [], towers, context, 198);
  assert.deepEqual(shots.slice(3), ["taht:zeynep-3", "taht:zeynep-3"], "yanigin izi ayri atis degil");
  // Ayna isini: kuyrugu ilk goruldugunde Taht'tan 50 birim uzakta ve Kin'in yaninda; atan yine Taht.
  const near = [...towers, { id: "kin2", definitionId: "zeynep-6", x: 352, y: 104, level: 1, ownerId: "me" }];
  const ray = { ...beam("g", "zeynep-3-ray", 350), x2: 440, y2: 100 };
  tracker.noteSnapshot([ray], [], near, context, 264);
  assert.equal(shots.at(-1), "taht:zeynep-3");
  assert.equal(shots.length, 6);
  // Baska yone giden uzak isin kimseye yazilmiyor.
  tracker.noteSnapshot([ray, { ...ray, id: "h", y1: 300, y2: 300 }], [], near, context, 330);
  assert.equal(shots.length, 6);
});

test("sahne: isik govdenin tepmesi yazildiktan sonra ciziliyor, kuleyle birlikte siliniyor", () => {
  const scene = read("apps/web/src/scenes/GameScene.ts").replaceAll("\r\n", "\n");
  assert.match(scene, /this\.updateAnimatedTowers\(now\);\n\s+this\.renderTowerCoreGlows\(now\);/);
  assert.match(scene, /tower\.coreGlow\?\.destroy\(\);\n\s+this\.coreGlows\.delete\(id\);/);
  assert.match(scene, /setDisplaySize\(base\.displayWidth, base\.displayHeight\)\.setAlpha\(alpha \* base\.alpha\)/);
});

test("sayfa araciyla ve yukleyiciyle ayni olcude", () => {
  const bytes = readFileSync(new URL("../apps/web/public/images/vfx/tower-core-glow.webp", import.meta.url));
  assert.equal(bytes.subarray(12, 16).toString("latin1"), "VP8X");
  assert.equal(bytes.readUIntLE(24, 3) + 1, core.CORE_GLOW_CELL * 9);
  assert.equal(bytes.readUIntLE(27, 3) + 1, core.CORE_GLOW_CELL * 22);
  const tool = read("tools/build-tower-core-glow.py");
  assert.match(tool, new RegExp(`CELL = ${core.CORE_GLOW_CELL}\\b`));
  assert.match(tool, /TOWERS = \["warrior-1", "warrior-3", "warrior-4", "warrior-5", "warrior-6", "warrior-2"\]/);
  assert.match(tool, /COURT = \{"zeynep-1": .*"zeynep-2": .*"zeynep-3": .*"zeynep-6": /);
  assert.match(read("apps/web/src/scenes/PreloaderScene.ts"), /spritesheet\("tower-core-glow"/);
});

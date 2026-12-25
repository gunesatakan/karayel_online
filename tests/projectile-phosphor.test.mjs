/**
 * Kule mermilerinin fosfor isimasi (apps/web/src/vfx/phosphor.ts) ve
 * iscilerin parlakligi (apps/web/src/worker-look.ts).
 *
 * Sahibin istegi (2026-12-06): "Tum kulelerin mermileri biraz fosforlu gibi
 * gorunsun parlasin. 1-5-10 lvle yukselince bu fosforlu gorunum miktari
 * artsin. Ayrica iscilerin parlakligini %25 azalt." Kilitlenen:
 * - cizilen her kule mermisi her kademede isiyor (ADD damga);
 * - isigin miktari ve halenin capi seviye 1 < 5 < 10;
 * - isik ve govde merminin neon tonunda (2026-12-25: "Neon renklerde
 *   olurlarsa odaklanmadan bile fark edilebilir"), dusman kizilina girmiyor;
 * - kalabalikta yalnizca genis hale soluyor;
 * - takim arkadasinin mermisi %70 isiyor, gomulen mermi sonuyor;
 * - lojistik isci %25 sonuk: ADD dokuda alfa, gelismis govde
 *   ayni oranda; rol renkleri (liste, agac) degismedi.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { towerCatalog } from "../packages/shared/dist/index.js";
import { createRecorder, importWebModule } from "./helpers/web-module.mjs";

const profiles = await importWebModule("apps/web/src/vfx/vfx-profiles.ts");
const { AttackVfx } = await importWebModule("apps/web/src/vfx/attack-vfx.ts");
const { VfxLod } = await importWebModule("apps/web/src/vfx/lod.ts");
const kit = await importWebModule("apps/web/src/vfx/kit.ts");
const phosphor = await importWebModule("apps/web/src/vfx/phosphor.ts");
const { transferColors } = await importWebModule("apps/web/src/vfx/transfers.ts");
const neon = await importWebModule("apps/web/src/vfx/neon-shots.ts");
const { ENEMY_PHOSPHOR_TONE } = await importWebModule("apps/web/src/vfx/enemy-phosphor.ts");
const workerLook = await importWebModule("apps/web/src/worker-look.ts");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Mermisi cizilen saldiran kuleler (Debug Lazer gibi isinlar ve gosteriler disinda). */
const drawn = [...new Map(Object.values(towerCatalog).flat().map((tower) => [tower.id, tower])).values()]
  .filter((tower) => profiles.isAttackingDefinition(tower) && profiles.getVfxProfile(tower.id).silhouette !== "none");

const lodAt0 = () => {
  const lod = new VfxLod();
  lod.force(0);
  return lod;
};

/** Tek karede tek merminin isik damgalari. */
function stampsOf(definitionId, tier, { own = true, sink, halo } = {}) {
  const stamps = [];
  const pool = {
    beginFrame() {
      stamps.length = 0;
    },
    stamp(x, y, tint, size, alpha) {
      stamps.push({ x, y, tint, size, alpha });
    },
    endFrame() {}
  };
  const vfx = new AttackVfx(createRecorder(), createRecorder(), createRecorder(), undefined, { lod: lodAt0(), stamps: pool, ...(halo === undefined ? {} : { halo: () => halo }) });
  const projectile = { id: "p1", kind: "tower", source: "tower", definitionId, x: 100, y: 200, vx: 240, vy: 0, tier: tier === 1 ? undefined : tier };
  if (sink !== undefined) projectile.sink = sink;
  vfx.renderProjectiles([projectile], 1000, 1, () => own);
  return stamps;
}

const lightOf = (stamps) => stamps.reduce((sum, stamp) => sum + stamp.alpha * stamp.size * stamp.size, 0);

test("her kule mermisi her kademede ışıyor; ışık ve hale seviye 1 < 5 < 10", () => {
  assert.ok(drawn.length >= 20, `mermili kule sayisi ${drawn.length}`);
  for (const tower of drawn) {
    const light = [];
    const widest = [];
    for (const tier of [1, 2, 3]) {
      const stamps = stampsOf(tower.id, tier);
      assert.ok(stamps.length > 0, `${tower.id} seviye ${tier === 1 ? 1 : tier === 2 ? 5 : 10} isimiyor`);
      for (const stamp of stamps) assert.ok(stamp.x === 100 && stamp.y === 200, `${tower.id} isik merminin uzerinde degil`);
      light.push(lightOf(stamps));
      widest.push(Math.max(...stamps.map((stamp) => stamp.size)));
    }
    assert.ok(light[0] < light[1] && light[1] < light[2], `${tower.id} isik artmiyor: ${light.map((value) => value.toFixed(1)).join(" / ")}`);
    assert.ok(widest[0] < widest[1] && widest[1] < widest[2], `${tower.id} hale buyumuyor: ${widest.map((value) => value.toFixed(1)).join(" / ")}`);
  }
});

test("hız çizgisi neon tüp gibi ışıyor: merminin arkasında, ince, kendi tonunda", () => {
  // Sahibin istegi (2026-12-25): "mermilerin neonik parlakligini artir"; isik etrafa yayilmiyor.
  for (const tier of [1, 2, 3]) {
    const stamps = [];
    const pool = {
      beginFrame() { stamps.length = 0; },
      stamp(x, y, tint, size, alpha, angle = 0, stretch = 1) { stamps.push({ x, y, tint, size, alpha, angle, stretch }); },
      endFrame() {}
    };
    const vfx = new AttackVfx(createRecorder(), createRecorder(), createRecorder(), undefined, { lod: lodAt0(), stamps: pool });
    for (let frame = 0; frame < 8; frame += 1) {
      vfx.renderProjectiles([{ id: "p1", kind: "tower", source: "tower", definitionId: "warrior-1", x: 100, y: 200 + frame * 4, vx: 0, vy: 240, tier }], 1000 + frame * 16, 1);
    }
    const streak = stamps.filter((stamp) => stamp.stretch > 1);
    assert.equal(stamps.length, 3, `kademe ${tier}`);
    assert.equal(streak.length, 1, `kademe ${tier} cizgisi isimiyor`);
    const [glow] = streak;
    assert.ok(glow.y < 228 && Math.abs(glow.x - 100) < 1e-6 && Math.abs(glow.angle - Math.PI / 2) < 1e-9, "isik cizginin uzerinde degil");
    assert.ok(glow.alpha >= 0.9 && glow.stretch >= 2, `kademe ${tier}: sonuk ya da yayvan (${glow.stretch.toFixed(1)})`);
    assert.equal(glow.tint, stamps.at(-1).tint);
  }
});

/** Dusman konturundan en az bu kadar uzak (derece). */
const ENEMY_HUE_GAP = 35;

test("mermi neon: tam doygun, parlak ve düşman kızılından uzak", () => {
  const tones = new Map(drawn.flatMap((tower) => [1, 2, 3].map((tier) => [`${tower.id} kademe ${tier}`, stampsOf(tower.id, tier).map((stamp) => stamp.tint)])));
  tones.set("Kin mizragi", stampsOf("zeynep-3-kin-projectile", 2).map((stamp) => stamp.tint));
  for (const [name, tints] of tones) {
    for (const tint of tints) {
      const { s, l } = kit.toHsl(tint);
      assert.ok(s >= 0.95, `${name}: soluk ${tint.toString(16)} (s ${s.toFixed(2)})`);
      assert.ok(l >= 0.5 && l <= 0.72, `${name}: karanlik ya da pastel ${tint.toString(16)} (l ${l.toFixed(2)})`);
      assert.ok(profiles.hueDistance(tint, ENEMY_PHOSPHOR_TONE) >= ENEMY_HUE_GAP, `${name}: dusman kizilina yakin ${tint.toString(16)}`);
    }
  }
  // Aktarim mermileri de ayni kuralda (kehribar en yakini).
  for (const [kind, color] of Object.entries(transferColors)) {
    assert.ok(profiles.hueDistance(color, ENEMY_PHOSPHOR_TONE) >= ENEMY_HUE_GAP, `${kind} dusman kizilina yakin`);
  }
  // Kizil bolgenin disindaki ton kaymiyor: kulenin rengi mermide de okunuyor.
  for (const color of [0x4dffbd, 0x58d9ff, 0xadf765, 0x8b5cf6]) {
    assert.ok(profiles.hueDistance(neon.getNeonShotColor(color), color) <= 3, `${color.toString(16)} tonu kayiyor`);
  }
});

test("kalabalıkta yalnızca geniş hale soluyor; dar ışık ve renk aynı", () => {
  for (const definitionId of ["warrior-1", "warrior-6", "zeynep-1"]) {
    const calm = stampsOf(definitionId, 1);
    const crowd = stampsOf(definitionId, 1, { halo: 0.25 });
    assert.equal(calm.length, 2);
    assert.ok(Math.abs(crowd[0].alpha - calm[0].alpha * 0.25) < 1e-9);
    assert.deepEqual(crowd[1], calm[1]);
    assert.equal(crowd[0].tint, calm[0].tint);
  }
  const scene = read("apps/web/src/scenes/GameScene.ts");
  assert.match(scene, /halo: \(\) => this\.clarity\.glow,/);
  assert.doesNotMatch(scene, /projectileTrailGraphics\?\.setAlpha|glowStamps\.dim =/);
});

test("takım arkadaşının mermisi %70 ışıyor, gömülen mermi sönüyor", () => {
  for (const tier of [1, 2, 3]) {
    const own = stampsOf("warrior-1", tier);
    const mate = stampsOf("warrior-1", tier, { own: false });
    assert.equal(mate.length, own.length);
    own.forEach((stamp, index) => {
      assert.ok(Math.abs(mate[index].alpha - stamp.alpha * kit.TEAMMATE_EXTRA_ALPHA) < 1e-9, `kademe ${tier} arkadas isigi %70 degil`);
      assert.equal(mate[index].size, stamp.size);
    });
    const sinking = stampsOf("warrior-1", tier, { sink: 0.5 });
    sinking.forEach((stamp, index) => {
      assert.ok(stamp.alpha < own[index].alpha && stamp.size < own[index].size, `kademe ${tier} gomulen mermi sonmuyor`);
    });
  }
});

test("damga havuzu yokken ışık ADD katmanına gidiyor (her kademede)", () => {
  for (const definitionId of ["warrior-1", "archer-1", "zeynep-1", "warrior-6"]) {
    for (const tier of [1, 2, 3]) {
      const glow = createRecorder();
      const vfx = new AttackVfx(createRecorder(), glow, createRecorder(), undefined, { lod: lodAt0() });
      vfx.renderProjectiles([{ id: "p1", kind: "tower", source: "tower", definitionId, x: 100, y: 200, vx: 240, vy: 0, tier: tier === 1 ? undefined : tier }], 1000, 1);
      assert.ok(glow.calls.some(([name]) => name === "fillStyle"), `${definitionId} kademe ${tier} ADD katmanina isik yok`);
    }
  }
});

test("işçiler %25 sönük: ADD dokuda alfa, gelişmiş gövde aynı oranda", () => {
  assert.equal(workerLook.WORKER_BRIGHTNESS, 0.75);
  assert.equal(workerLook.dimWorkerColor(0xffffff), 0xbfbfbf);
  assert.equal(workerLook.dimWorkerColor(0x000000), 0x000000);
  for (const look of Object.values(workerLook.WORKER_LOOKS)) {
    const dim = workerLook.dimWorkerColor(look.color);
    for (const shift of [16, 8, 0]) {
      assert.ok(Math.abs(((dim >> shift) & 0xff) - ((look.color >> shift) & 0xff) * 0.75) <= 0.5, `${look.texture} kanali %75 degil`);
    }
  }
  // Rol renkleri ayni (liste satiri ve agac basligi haritadaki renkle eslesiyor).
  assert.equal(workerLook.WORKER_LOOKS.gatherer.color, 0x9b7ee0);
  assert.equal(workerLook.WORKER_LOOKS.repairer.color, 0x4cc77a);

  const scene = read("apps/web/src/scenes/GameScene.ts");
  // Doku ADD karisimda: alfa isigin kendisi. Ulti dronlari eski parlakliginda.
  assert.match(scene, /sprite\.setBlendMode\(Phaser\.BlendModes\.ADD\);/);
  assert.match(scene, /sprite\.setAlpha\(drone\.mode === "attack" \? 1 : isLogisticsWorker \? 0\.95 \* WORKER_BRIGHTNESS : 0\.95\);/);
  assert.match(scene, /graphics\.fillStyle\(dimWorkerColor\(tint\), 0\.92\);/);
  assert.match(scene, /graphics\.lineStyle\(Math\.max\(1, radius \* 0\.18\), dimWorkerColor\(0xffffff\), 0\.7\);/);
});

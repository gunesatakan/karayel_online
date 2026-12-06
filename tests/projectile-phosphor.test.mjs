/**
 * Kule mermilerinin fosfor isimasi (apps/web/src/vfx/phosphor.ts) ve
 * iscilerin parlakligi (apps/web/src/worker-look.ts).
 *
 * Sahibin istegi (2026-12-06): "Tum kulelerin mermileri biraz fosforlu gibi
 * gorunsun parlasin. 1-5-10 lvle yukselince bu fosforlu gorunum miktari
 * artsin. Ayrica iscilerin parlakligini %25 azalt." Kilitlenen:
 * - cizilen her kule mermisi her kademede isiyor (ADD damga);
 * - isigin miktari ve halenin capi seviye 1 < 5 < 10;
 * - isik merminin tonunda ve yere indirilmis (seker renk yok);
 * - takim arkadasinin mermisi %70 isiyor, gomulen mermi sonuyor;
 * - lojistik isci %25 sonuk: ADD dokuda alfa, gelismis govde ve 3D halka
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
function stampsOf(definitionId, tier, { own = true, sink } = {}) {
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
  const vfx = new AttackVfx(createRecorder(), createRecorder(), createRecorder(), undefined, { lod: lodAt0(), stamps: pool });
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

test("ışık merminin tonunda ve yere indirilmiş: şeker renk yok", () => {
  for (const tower of drawn) {
    for (const tier of [1, 2, 3]) {
      for (const stamp of stampsOf(tower.id, tier)) {
        const { s, l } = kit.toHsl(stamp.tint);
        assert.ok(s <= kit.GROUNDED_MAX_SATURATION + 1e-9, `${tower.id} kademe ${tier}: doygun isik ${stamp.tint.toString(16)} (s ${s.toFixed(2)})`);
        assert.ok(l <= 0.7, `${tower.id} kademe ${tier}: pastel isik ${stamp.tint.toString(16)} (l ${l.toFixed(2)})`);
      }
    }
  }
  // Ton ayni, yalnizca acik: kulenin rengi isikta da okunuyor.
  for (const tower of drawn) {
    const { hue } = profiles.getVfxProfile(tower.id);
    const tone = phosphor.getPhosphorTone(hue);
    assert.ok(profiles.hueDistance(tone, hue) <= 3, `${tower.id} isigin tonu kayiyor`);
    assert.ok(kit.toHsl(tone).l >= phosphor.PHOSPHOR_LIGHTNESS - 0.01, `${tower.id} isik tonun kendisinden sonuk`);
  }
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

test("işçiler %25 sönük: ADD dokuda alfa, gelişmiş gövde ve 3D halka aynı oranda", () => {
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
  assert.match(scene, /color: look \? dimWorkerColor\(look\.color\) : drone\.mode === "attack" \? 0xef4444 : 0x22d3ee,/);
});

/**
 * Oyunun başında sırayla kurdurulan dört bina (sahibin isteği, 2026-12-26):
 * enerji deposu, hammadde deposu, cephanelik, tamir merkezi.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { PLAYABLE_CHARACTER_IDS, towerCatalog } from "../packages/shared/dist/index.js";
import { importWebModule } from "./helpers/web-module.mjs";

const { getNextStarterBuild, SingleTapTracker } = await importWebModule("apps/web/src/starter-build.ts");

for (const character of PLAYABLE_CHARACTER_IDS) {
  const catalog = towerCatalog[character];
  test(`${character}: dört bina sırayla isteniyor, sonra bitiyor`, () => {
    const built = [];
    const roles = [];
    for (let step = 1; step <= 4; step += 1) {
      const next = getNextStarterBuild(catalog, built, 2000);
      assert.ok(next, `${step}. adım yok`);
      assert.deepEqual([next.step, next.total], [step, 4]);
      roles.push(next.definition.engine?.resourceProvider ?? next.definition.id);
      built.push(next.definition.id);
    }
    assert.deepEqual(roles, ["energy", "warehouse-1", "ammunition", "repair-depot-1"]);
    assert.equal(getNextStarterBuild(catalog, built, 2000), undefined);
  });
}

test("satılan bina yeniden isteniyor; altın yetmiyorsa oyuncu kilitlenmiyor", () => {
  const catalog = towerCatalog.warrior;
  const energy = getNextStarterBuild(catalog, [], 2000);
  assert.equal(getNextStarterBuild(catalog, ["warehouse-1", "repair-depot-1"], 2000).definition.id, energy.definition.id);
  assert.equal(getNextStarterBuild(catalog, [], energy.cost - 1), undefined);
  assert.ok(getNextStarterBuild(catalog, [], energy.cost));
});

test("yakınlaştırma ve kaydırma dokunuş sayılmıyor, sonraki tek dokunuş sayılıyor", () => {
  const at = (pointerId, clientX = 100, clientY = 100) => ({ pointerId, clientX, clientY });
  const taps = new SingleTapTracker();
  const release = (event) => { taps.up(event); return taps.isTap; };
  taps.down(at(1));
  assert.equal(release(at(1, 105, 104)), true);
  taps.cancel(at(1)); // yakalama kaybı her bırakıştan sonra geliyor
  taps.down(at(1));
  taps.down(at(2));
  assert.equal(release(at(1)), false);
  assert.equal(release(at(2)), false);
  taps.down(at(1));
  assert.equal(release(at(1, 160, 100)), false);
  taps.down(at(1));
  taps.cancel(at(1));
  taps.down(at(2));
  assert.equal(release(at(2)), true, "yarıda kalan parmak sonraki dokunuşu kilitledi");
});

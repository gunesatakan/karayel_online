import assert from "node:assert/strict";
import test from "node:test";
import { towerCatalog } from "../packages/shared/dist/index.js";
import { importWebModule } from "./helpers/web-module.mjs";

const { buildGroupFor, getRaceMatch, getSupplyOverview } = await importWebModule("apps/web/src/match-overview.ts");
const byId = id => Object.values(towerCatalog).flat().find(tower => tower.id === id);

test("inşa menüsünde duvar ve üretim yapıları ayrı gruplarda", () => {
  assert.equal(buildGroupFor(byId("wall-1")), "wall");
  for (const id of ["zeynep-9", "warrior-8", "warehouse-1", "repair-depot-1"]) {
    assert.equal(buildGroupFor(byId(id)), "supply");
  }
  assert.equal(buildGroupFor(byId("warrior-2")), "towers");
});

test("ırk bonusu gerçek vuruşa göre hesaplanır, saldırmayan kuleye öneri verilmez", () => {
  assert.equal(getRaceMatch(byId("warrior-1"), "golem").bonus, 100);
  assert.equal(getRaceMatch(byId("warrior-1"), "fourthDimensional").bonus, -50);
  assert.equal(getRaceMatch(byId("warrior-1"), "meka").bonus, 0);
  assert.equal(getRaceMatch(byId("warrior-2"), "meka"), undefined);
  assert.equal(getRaceMatch(byId("wall-1"), "golem"), undefined);
  assert.deepEqual(getRaceMatch(byId("archer-3"), "spaceBug"), { type: "psychic", burst: true, bonus: 0 });
});

test("ikmal özeti etkin kulelerin en düşük stoğunu gösterir", () => {
  const tower = { definitionId: "warrior-1", ownerId: "p", hp: 100, ammo: 20, maxAmmo: 20, energy: 100, maxEnergy: 100 };
  const empty = { ...tower, ammo: 0, energy: 0 };
  const skipped = [{ ...empty, ownerId: "q" }, { ...empty, hp: 0 }, { ...empty, standby: true },
    { ...empty, resourceProvider: "energy" }, { ...empty, definitionId: "wall-1" }];
  assert.deepEqual(getSupplyOverview(skipped, "p"), { energy: undefined, ammo: undefined });
  assert.deepEqual(getSupplyOverview([...skipped, tower, { ...tower, ammo: 0, energy: 14 }], "p"), { energy: "low", ammo: "empty" });
  assert.deepEqual(getSupplyOverview([{ ...tower, energy: 15, ammo: 3 }], "p"), { energy: "ok", ammo: "ok" });
  assert.deepEqual(getSupplyOverview([{ ...tower, ammo: 0, definitionId: "warrior-5" }], "p"), { energy: "ok", ammo: undefined });
});

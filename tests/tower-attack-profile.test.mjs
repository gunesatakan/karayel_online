import test from "node:test";
import assert from "node:assert/strict";
import {
  towerCatalog, getTowerAttackProfile, getTowerAttackProfiles, getMapGridSize, getTowerModeDamageType
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const towers = new Map(Object.values(towerCatalog).flat().map(t => [t.id, t]));
const web = await importWebModule("tests/fixtures/tower-ammo-entry.ts");
const { archiveAttackRows } = await importWebModule("apps/web/src/tower-attack-profile.ts");
web.installCatalogLocale();
const fields = ["delivery", "damageType", "scope", "transfer"];
const values = profile => fields.map(key => profile[key]);
const model = (definitionId, stats) => web.buildTowerSheetModel({
  towerId: "x", definitionId, characterId: towers.get(definitionId).characterId,
  name: towers.get(definitionId).name, level: 5, color: "#fff", live: {}, notes: [],
  stats: stats && { ...stats, id: "x" }
});

function setup(character, ...ids) {
  const room = createRoom(character);
  room.broadcast = () => {};
  const placed = ids.map(definitionId => {
    const spot = findBuildableSpot(room, definitionId);
    assert.ok(spot, definitionId);
    room.placeTower({ sessionId: "p1" }, { ...spot, definitionId });
    const tower = [...room.towers.values()].at(-1);
    assert.equal(tower.definition.id, definitionId);
    return tower;
  });
  const stats = tower => room.getTowerStatsBlock(tower, "p1");
  const profile = tower => values(getTowerAttackProfile(tower.definition, stats(tower).attackMode));
  return { room, placed, stats, profile };
}

test("Every definition, including generated towers and shared structures, has four explicit fields", () => {
  for (const tower of towers.values()) {
    assert.deepEqual(Object.keys(tower.attackProfile), fields, tower.id);
    for (const form of getTowerAttackProfiles(tower)) {
      assert.ok(values(form).every(Boolean), tower.id);
      assert.ok(["none", "giver", "receiver"].includes(form.transfer));
    }
    const archive = archiveAttackRows(tower);
    assert.deepEqual(archive.map(row => row.key), fields);
    assert.ok(archive.every(row => row.value && !row.value.includes("undefined")));
    for (const stats of [undefined, {}]) {
      const live = model(tower.id, stats);
      assert.deepEqual(live.attackProfile.map(row => row.key), fields);
      assert.ok(live.attackProfile.every(row => row.value));
    }
  }
});

test("Hit type, projectile delivery, area and non-attacking structures remain independent", () => {
  const read = id => values(getTowerAttackProfile(towers.get(id)));
  for (const id of ["warrior-4", "warrior-6"]) {
    assert.equal(towers.get(id).hitType, "impact");
    assert.equal(read(id)[0], "projectile");
  }
  assert.deepEqual(read("zeynep-1"), ["projectile", "physical", "piercing", "receiver"]);
  assert.deepEqual(read("zeynep-2"), ["beam", "light", "area", "giver"]);
  assert.deepEqual(read("archer-6"), ["projectile", "psychic", "area", "receiver"]);
  assert.deepEqual(read("mage-1"), ["projectile", "physical", "area", "receiver"]);
  assert.deepEqual(read("zeynep-6"), ["wave", "none", "area", "none"]);
  assert.deepEqual(read("onur-1"), ["orbit", "physical", "area", "none"]);
  for (const id of ["wall-1", "repair-depot-1", "warehouse-1", "warrior-2", "warrior-7", "warrior-8"]) {
    assert.deepEqual(read(id), ["none", "none", "none", "none"]);
  }
});

test("Stats and selected panel follow overdrive, return to single target, and ignore stale stats", () => {
  const { room, placed: [laser], stats, profile } = setup("warrior", "warrior-5");
  assert.deepEqual(profile(laser), ["beam", "light", "single", "giver"]);
  laser.debugOverdriveUntil = room.runtime.now() + 5000;
  assert.deepEqual(profile(laser), ["beam", "light", "area", "giver"]);
  const block = stats(laser);
  assert.equal(block.a, undefined);
  assert.equal(model("warrior-5", block).attackProfile[2].value, "Alan");
  assert.equal(model("warrior-1", block).attackProfile[0].value, "Projektil");
  laser.debugOverdriveUntil = 0;
  assert.equal(stats(laser).attackMode, undefined);
  assert.equal(model("warrior-5", stats(laser)).attackProfile[2].value, "Tek hedef");
  assert.equal(model("warrior-1", { pl: 2 }).attackProfile[2].value, "Delici");
});

test("Conditional control, chain and multiple links use the tower's active mode", () => {
  const a = setup("warrior", "warrior-3");
  assert.deepEqual(a.profile(a.placed[0]), ["aura", "none", "area", "none"]);
  const u = setup("warrior", "warrior-6");
  u.placed[0].ucubePerks.push("chain");
  assert.deepEqual(u.profile(u.placed[0]), ["projectile", "electric", "chain", "receiver"]);
  const b = setup("archer", "archer-4");
  b.placed[0].melisEvolutionLevel = 2;
  assert.equal(b.profile(b.placed[0])[2], "multi");
});

test("Every seal triangle selects its own form, independent of the dormant base profile", () => {
  for (const [a, b, mode, delivery, type, scope] of [
    [1, 1, "dual-projectile", "projectile", "physical", "piercing"],
    [1, 2, "mirror-beam", "beam", "light", "piercing"],
    [2, 2, "burn-impact", "beam", "light", "area"],
    [1, 3, "copy-projectile", "projectile", "physical", "piercing"],
    [2, 3, "copy-showcase", "beam", "light", "area"],
    [6, 6, "kin-wave", "wave", "none", "area"],
    [1, 6, "kin-projectile", "projectile", "physical", "piercing"],
    [2, 6, "kin-showcase", "beam", "light", "area"]
  ]) {
    const { room, placed: [seal, left, right], stats, profile } = setup("zeynep", "zeynep-3", "zeynep-" + a, "zeynep-" + b);
    const cell = getMapGridSize(room.activeMap);
    Object.assign(left, { x: seal.x + cell, y: seal.y });
    Object.assign(right, { x: seal.x, y: seal.y + cell });
    assert.equal(stats(seal).attackMode, mode);
    assert.deepEqual(profile(seal).slice(0, 3), [delivery, type, scope]);
    if (seal.definition.engine.damageTypeByMode[mode]) assert.equal(getTowerModeDamageType(seal.definition, mode), type);
    assert.equal(seal.definition.attackProfile.delivery, "none");
  }
});

test("Both languages identify inactive transfer roles, without an activation control", () => {
  try {
    for (const [locale, expected] of [
      ["tr", ["Işın", "Işık", "Tek hedef", "Verici (kapalı)"]],
      ["en", ["Beam", "Light", "Single target", "Giver (off)"]]
    ]) {
      web.setLocaleForTest(locale);
      assert.deepEqual(model("warrior-5", {}).attackProfile.map(r => r.value), expected);
      assert.equal(model("warrior-1", {}).attackProfile[0].value, locale === "tr" ? "Projektil" : "Projectile");
      assert.equal(web.describeTowerAmmo(web.towerCatalog.warrior.find(t => t.id === "warrior-1")).label,
        locale === "tr" ? "Kurşun" : "Bullet");
    }
  } finally { web.setLocaleForTest("tr"); }
});

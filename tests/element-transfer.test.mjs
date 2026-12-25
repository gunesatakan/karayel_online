import test from "node:test";
import assert from "node:assert/strict";
import { TRANSFERS, TRANSFER_IDS, getTransfer, towerCatalog, getMapGridSize, GAME_SPEED_MULTIPLIER, getTowerAttackProfiles } from "../packages/shared/dist/index.js";
import { transferBand, transferEntry } from "../apps/server/dist/rooms/transfer-fields.js";
import { createRoom, findBuildableSpot, syncEnemyBodies } from "./helpers/match-room-harness.mjs";
import { createGeometryRecorder } from "./helpers/geometry-recorder.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const ids = { physical: "warrior-1", psychic: "warrior-4", electric: "warrior-6", light: "archer-2" };
const definition = id => Object.values(towerCatalog).flat().find(t => t.id === id);

function scene(shot = "physical", id = ids[shot]) {
  const room = createRoom(id.split("-")[0]);
  let time = 100000;
  room.runtime = { ...room.runtime, now: () => time, random: () => 0.65 };
  room.towerCriticalRandom = () => 1;
  const messages = [];
  room.broadcast = (key, data) => messages.push({ key, data });
  const place = definitionId => {
    const loc = findBuildableSpot(room, definitionId);
    room.placeTower({ sessionId: "p1" }, { ...loc, definitionId });
    return [...room.towers.values()].at(-1);
  };
  const tower = place(id);
  assert.equal(tower.definition.id, id);
  const bounds = room.getActiveWorldBounds();
  const x = (bounds.left + bounds.right) / 2, y = bounds.top + (bounds.bottom - bounds.top) * 0.3;
  const cell = getMapGridSize(room.activeMap);
  tower.x = x - 125;
  tower.y = y;
  tower.facing = 0;
  const spawn = (dx, dy) => {
    room.spawnEnemy();
    const e = [...room.enemies.values()].at(-1);
    Object.assign(e, { x: x + dx, y: y + dy, hp: 10000, maxHp: 10000, speed: 0, shield: 0, armor: 0,
      golemStacks: undefined, raceTrait: undefined, damageResistances: {}, hitTypeResistances: {}, statusResistances: {}, movementKind: "ground" });
    e.body.fromX = e.x;
    e.body.fromY = e.y;
    return e;
  };
  const target = spawn(0, 0);
  const nearby = [1, 2, 3, 4, 5].map(i => spawn(i * 2, cell * 0.86));
  const far = spawn(0, cell * 5);
  syncEnemyBodies(room);
  room.spawnTowerProjectile(tower, target);
  const p = [...room.projectiles.values()].at(-1);
  Object.assign(p, { x: x - 110, y, vx: 1100, vy: 0, damage: 100, flown: 400 });
  assert.equal(p.damageType, shot);
  const field = (key, offset = -60, level = 1, ownerId = "p2") => {
    const rail = key === "rail";
    const giver = { ...tower, id: "giver-" + room.towers.size, definition: definition(rail ? "zeynep-8" : "warrior-5"),
      level, ownerId, characterId: rail ? "zeynep" : "warrior", x: x + offset, y: rail ? y : y - 85, orientation: "vertical", facing: Math.PI / 2 };
    room.towers.set(giver.id, giver);
    if (!rail) room.setBeam(giver, x + offset, y + 50, false);
    return giver;
  };
  return { room, x, y, p, target, nearby, far, tower, field, spawn, advance: ms => { time += ms / GAME_SPEED_MULTIPLIER; },
    events: name => messages.filter(m => m.key === "projectile:" + name).map(m => m.data) };
}

test("Each eligible receiver element has one recipe per live emitter", async () => {
  const { transferGuide } = await importWebModule("apps/web/src/tower-attack-profile.ts");
  const types = new Set();
  for (const t of new Set(Object.values(towerCatalog).flat())) {
    const profiles = getTowerAttackProfiles(t);
    for (const p of profiles) if (p.transfer === "receiver") types.add(p.damageType);
    assert.equal(transferGuide(t).length > 0, profiles.some(p => p.transfer !== "none"), t.id);
  }
  for (const field of ["rail", "light"]) {
    for (const type of types) assert.ok(getTransfer(field, type), type);
    for (const type of ["none", "true"]) assert.equal(getTransfer(field, type), undefined);
  }
  assert.equal(new Set(TRANSFER_IDS.map(k => TRANSFERS[k].field + TRANSFERS[k].shot)).size, 2 * types.size);
});

for (const [kind, recipe] of Object.entries(TRANSFERS)) {
  test("Swept allied transfer and first impact · " + kind, () => {
    const { room, p, x, target, nearby, far, field, events, advance } = scene(recipe.shot);
    field(recipe.field);
    if (kind === "surge") target.shield = 500;
    room.updateProjectiles(0.16);
    const transfers = events("transfer");
    assert.equal(transfers.length, 1);
    assert.equal(transfers[0].kind, kind);
    assert.equal(transfers[0].id, p.id);
    assert.ok(transfers[0].x < x - 40 && transfers[0].x > x - 90);
    assert.equal(events("contact")[0]?.tx, kind);
    assert.equal(p.damageType, recipe.shot);
    assert.equal(p.transferSpent, true);
    assert.equal(p.transfer, undefined);
    assert.equal(target.reactions.trace.type, recipe.shot);
    assert.equal(far.hp, far.maxHp);
    assert.equal(nearby.filter(e => e.hp < e.maxHp).length, recipe.targets ?? 0);
    assert.ok(nearby.every(e => !e.reactions?.trace));
    if (recipe.targets) assert.equal(10000 - nearby[0].hp, Math.round(recipe.fraction * 100));
    if (kind === "surge") assert.equal(target.shield, 500 - 100 * 2);
    if (kind === "focus") assert.equal(target.hp, 9865);
    if (kind === "notch") assert.equal(target.armor, -1);
    if (kind === "drag") assert.equal(target.statusEffects.slow.magnitude, 0.3);
    if (kind === "expose") {
      let before = target.hp;
      room.damageEnemy(target, 100, 0, "status:probe", "p1", "physical");
      assert.equal(before - target.hp, 112);
      advance(2100);
      before = target.hp;
      room.damageEnemy(target, 100, 0, "status:probe", "p1", "physical");
      assert.equal(before - target.hp, 100);
    }
  });
}

test("Only the first crossing charges a piercing shot, never a field beyond contact", () => {
  const a = scene();
  a.field("rail", -47);
  a.field("light", -83);
  a.p.pierceLimit = 3;
  a.room.updateProjectiles(0.04);
  assert.equal(a.p.transfer, "prism");
  a.room.updateProjectiles(0.13);
  const second = a.spawn(105, 0);
  a.field("rail", 42);
  syncEnemyBodies(a.room);
  a.room.updateProjectiles(0.15);
  assert.equal(a.events("transfer").length, 1);
  assert.equal(a.events("contact").length, 2);
  assert.equal(a.events("contact")[1].tx, undefined);
  assert.equal(second.armor, 0);
  const b = scene();
  b.field("light", 41);
  b.room.updateProjectiles(0.3);
  assert.equal(b.events("transfer").length, 0);
  assert.ok(!("tx" in b.events("contact")[0]));
});

test("Inactive, delayed, unrelated or own beams and fields behind blockers are excluded", () => {
  for (const condition of ["inactive", "delay", "cosmetic", "own", "expired", "blocked"]) {
    const s = scene();
    const giver = s.field("light");
    const beam = [...s.room.beams.values()][0];
    if (condition === "inactive") giver.standby = true;
    if (condition === "delay") beam.delayMs = 250;
    if (condition === "cosmetic") delete beam.transferSource;
    if (condition === "own") beam.transferSource = s.tower.id;
    if (condition === "expired") s.room.updateBeams(5000);
    if (condition === "blocked") s.room.getProjectileBlockCrossing = () => 15;
    s.room.updateProjectiles(0.2);
    assert.equal(s.events("transfer").length, 0, condition);
  }
});

test("Hyperbole preserves its own armor bonus exactly once, including a maximum level rail", () => {
  const s = scene("physical", "zeynep-1");
  s.field("rail", -55, 10, "p1");
  s.target.armor = 5;
  s.room.updateProjectiles(0.18);
  // 3 zirh, bir kez: iki kez islese -1 tabanina inerdi.
  assert.equal(s.target.armor, 2);
  assert.equal(s.events("contact")[0].tx, "notch");
});

test("Finite beam, rotated beam, triangular spread and high speed geometry", () => {
  const line = transferBand("b", "light", 1, 0, -5, 0, 5, 2);
  assert.equal(transferEntry(line, -100, 0, 100, 0, 0), 0.495);
  assert.equal(transferEntry(line, -100, 8, 100, 8, 1), undefined);
  assert.equal(transferEntry(line, 0, 1, 8, 1, 0), 0);
  const cone = transferBand("c", "light", 1, 0, 0, 20, 0, 20, true);
  assert.equal(transferEntry(cone, 0, 6, 20, 6, 0), 0.6);
  assert.equal(transferEntry(cone, 0, 6, 9, 6, 0), undefined);
  const diagonal = transferBand("b", "light", 1, 0, 0, 10, 10, 2);
  assert.ok(transferEntry(diagonal, 0, 10, 10, 0, 0) < 0.5);
});

function transferPen() {
  const calls = [], alphas = [];
  const pen = new Proxy({}, { get: (_, name) => (...args) => {
    assert.ok(args.every(Number.isFinite));
    if (name === "clear") calls.length = alphas.length = 0;
    else if (name === "lineStyle" || name === "fillStyle") alphas.push(args.at(-1));
    else if (name !== "setDepth") calls.push([name, ...args]);
    return pen;
  } });
  return { pen, calls, alphas };
}

test("Eight different still silhouettes in low detail without color cues", async () => {
  const { drawTransfer } = await importWebModule("apps/web/src/vfx/transfers.ts");
  const forms = new Set();
  for (const kind of TRANSFER_IDS) {
    const { pen, calls } = transferPen();
    drawTransfer(pen, kind, 0, 0, 34, 0.45, true, true);
    assert.ok(calls.some(([op, x]) => op === "fillTriangle" && x < -4), kind);
    forms.add(JSON.stringify(calls));
    const frame = calls.splice(0);
    drawTransfer(pen, kind, 0, 0, 34, 0.9, true, true);
    assert.deepEqual(calls, frame, kind);
  }
  assert.equal(forms.size, TRANSFER_IDS.length);
});

test("Every transfer keeps a distinct compact silhouette with reduced motion and no color cues", async () => {
  const { drawTransfer } = await importWebModule("apps/web/src/vfx/transfers.ts");
  const forms = new Set();
  for (const kind of TRANSFER_IDS) {
    const { pen, calls, alphas } = transferPen();
    drawTransfer(pen, kind, 0, 0, 5, 0.45, true, false);
    assert.deepEqual(calls.filter(([op]) => op === "scaleCanvas").slice(0, 2),
      [["scaleCanvas", 5, 5], ["scaleCanvas", 0.75, 1]]);
    assert.equal(Math.max(...alphas), 0.8);
    const full = calls.splice(0);
    drawTransfer(pen, kind, 0, 0, 5, 0.45, true, true, 0, 1, 1, 1);
    assert.ok(calls.length < full.length, kind);
    forms.add(JSON.stringify(calls));
  }
  assert.equal(forms.size, TRANSFER_IDS.length);
});

test("Crowding dims only nearby transfers and recovers as shots separate, regardless of draw order", async () => {
  const { TransferVfx } = await importWebModule("apps/web/src/vfx/transfers.ts");
  const { AttackVfx } = await importWebModule("apps/web/src/vfx/attack-vfx.ts");
  const { VfxLod } = await importWebModule("apps/web/src/vfx/lod.ts");
  const { pen, calls } = transferPen();
  const transfers = new TransferVfx({ add: { graphics: () => pen } });
  const glow = new Map();
  const stamps = { beginFrame() { glow.clear(); }, endFrame() {},
    stamp(x, y, tint, size, alpha) { glow.set(x, (glow.get(x) ?? 0) + alpha); } };
  const attack = new AttackVfx(createGeometryRecorder(), createGeometryRecorder(), createGeometryRecorder(),
    undefined, { lod: new VfxLod(), transfers, stamps });
  const shots = [100, 101, 102, 103, 104, 105, 106, 400].map(x =>
    ({ id: String(x), source: "tower", definitionId: "warrior-1", x, y: 40, vx: 90, vy: 0 }));
  for (const p of shots) transfers.charge({ ...p, kind: "halo", x: p.x - 80, angle: 0 }, 0);
  const ringCount = () => calls.filter(([op]) => op === "strokeEllipse").length;
  for (const order of [shots, [...shots].reverse()]) {
    attack.renderProjectiles(order, 60, 1);
    assert.equal(ringCount(), 7 * 2 + 3);
    assert.ok(glow.get(100) > 0 && glow.get(100) < glow.get(400));
  }
  const full = glow.get(400);
  attack.renderProjectiles([shots[0], shots[7]], 80, 1);
  assert.equal(ringCount(), 6);
  assert.equal(glow.get(100), full);
  assert.equal(glow.get(400), full);
});

test("Teammate attenuation applies to the moving shot, glow and same-tick trace", async () => {
  const { TransferVfx } = await importWebModule("apps/web/src/vfx/transfers.ts");
  const { TEAMMATE_EXTRA_ALPHA } = await importWebModule("apps/web/src/vfx/kit.ts");
  const { pen, alphas } = transferPen();
  const transfers = new TransferVfx({ add: { graphics: () => pen } });
  const event = { id: "mate", kind: "arc", x: 0, y: 0, angle: 0 };
  const expected = 0.8 * TEAMMATE_EXTRA_ALPHA;
  transfers.charge(event, 0);
  transfers.beginFrame(10, 1, false, false);
  const style = transfers.drawShot({ id: event.id, x: 42, y: 0 }, 5, 1, 0, false);
  assert.equal(style.glowAlpha, expected);
  assert.equal(Math.max(...alphas), expected);
  transfers.contact(event.id, 42, 0, 110);
  transfers.charge(event, 120, false);
  transfers.contact(event.id, 43, 0, 120);
  transfers.beginFrame(120, 1, false, true);
  assert.equal(Math.max(...alphas), expected);
});

test("Transfer replaces the normal trail at the crossing, follows the shot and ends on first contact", async () => {
  const { TransferVfx } = await importWebModule("apps/web/src/vfx/transfers.ts");
  const { AttackVfx } = await importWebModule("apps/web/src/vfx/attack-vfx.ts");
  const { VfxLod } = await importWebModule("apps/web/src/vfx/lod.ts");
  const { pen, calls } = transferPen();
  const transfers = new TransferVfx({ add: { graphics: () => pen } });
  const attack = new AttackVfx(createGeometryRecorder(), createGeometryRecorder(), createGeometryRecorder(),
    undefined, { lod: new VfxLod(), transfers });
  const shot = { id: "p", source: "tower", definitionId: "warrior-1", x: 12, y: 27, vx: 0, vy: 90 };
  transfers.charge({ id: shot.id, kind: "prism", x: 12, y: 30, angle: Math.PI / 2 }, 0);
  attack.renderProjectiles([shot], 10, 1);
  assert.deepEqual(calls, []);
  assert.equal(attack.trailCount, 1);
  for (const y of [32, 70]) {
    attack.renderProjectiles([{ ...shot, y }], y, 1);
    assert.equal(attack.trailCount, 0);
    assert.deepEqual(calls.filter(([op]) => op === "translateCanvas"), [["translateCanvas", 12, y]]);
    assert.deepEqual(calls.find(([op]) => op === "rotateCanvas"), ["rotateCanvas", Math.PI / 2]);
  }
  transfers.contact(shot.id, 12, 90, 180);
  attack.renderProjectiles([{ ...shot, y: 100 }], 190, 1);
  assert.deepEqual(calls, []);
  assert.equal(attack.trailCount, 1);
});

test("Same-frame contact keeps just one short directional trace, then clears", async () => {
  const { TransferVfx } = await importWebModule("apps/web/src/vfx/transfers.ts");
  const { pen, calls } = transferPen();
  const transfers = new TransferVfx({ add: { graphics: () => pen } });
  transfers.charge({ id: "q", kind: "arc", x: 40, y: 50, angle: Math.PI }, 100);
  transfers.contact("q", 28, 50, 100);
  transfers.beginFrame(120, 1, true, true);
  assert.deepEqual(calls.filter(([op]) => op === "translateCanvas"), [["translateCanvas", 28, 50]]);
  assert.deepEqual(calls.find(([op]) => op === "rotateCanvas"), ["rotateCanvas", Math.PI]);
  transfers.beginFrame(220, 1, true, true);
  assert.deepEqual(calls, []);
});

import test from "node:test";
import assert from "node:assert/strict";
import { GAME_SPEED_MULTIPLIER, getReaction, registerReactionHit, REACTIONS, REACTION_IDS, getMapGridSize } from "../packages/shared/dist/index.js";
import { toDamageEventWire } from "../apps/server/dist/rooms/MatchRoom.js";
import { createRoom, findBuildableSpot, syncEnemyBodies } from "./helpers/match-room-harness.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

test("In-match reaction bursts render without creating text labels", async () => {
  const { ReactionVfx } = await importWebModule("apps/web/src/vfx/reactions.ts");
  const calls = [];
  const pen = new Proxy({}, { get: (_, op) => () => { calls.push(op); return pen; } });
  const vfx = new ReactionVfx({ add: { graphics: () => pen } });
  vfx.emit("first", "combustion", 20, 10, 0, 34);
  vfx.render(80, 34, false, false);
  assert.ok(calls.includes("fillStyle"));
});

const ids = { physical: "warrior-1", light: "warrior-5", electric: "warrior-6", psychic: "warrior-4", fire: "zeynep-2", cellular: "archer-3" };

function setup(first, second, shield = 0, towers = [ids[first], ids[second]]) {
  const room = createRoom("warrior");
  let clock = 100000;
  room.runtime = { ...room.runtime, now: () => clock, random: () => 0.66 };
  room.towerCriticalRandom = () => 1;
  room.broadcast = () => {};
  const placed = towers.map((definitionId, i) => {
    const characterId = definitionId.split("-")[0];
    const owner = i === 1 && towers[0].split("-")[0] !== characterId ? "p2" : "p1";
    room.state.players.set(owner, { ...room.state.players.get("p1"), characterId, id: owner, slot: owner === "p2" ? 1 : 0 });
    const spot = findBuildableSpot(room, definitionId);
    assert.ok(spot);
    room.placeTower({ sessionId: owner }, { ...spot, definitionId });
    assert.equal(room.towers.size, i + 1, definitionId);
    const tower = [...room.towers.values()].at(-1);
    // Fire has no direct tower in the current roster. Only these fixtures simulate one.
    if ([first, second][i] === "fire") tower.definition = { ...tower.definition, damageType: "fire" };
    return tower;
  });
  const cell = getMapGridSize(room.activeMap);
  const spawn = (offset) => {
    room.spawnEnemy();
    const mob = [...room.enemies.values()].at(-1);
    Object.assign(mob, { x: 170 + offset, y: 288, maxHp: 1000, hp: 1000, shield, maxShield: shield, armor: 0, golemStacks: undefined, raceTrait: undefined,
      damageResistances: {}, hitTypeResistances: {}, statusResistances: {}, moveVx: 0, moveVy: 30, speed: 45, towerAttackCooldownMs: 1000 });
    return mob;
  };
  const enemy = spawn(0), near = spawn(cell), far = spawn(cell * 4);
  syncEnemyBodies(room);
  const hit = (i, amount = 10, type = i ? second : first) => {
    const tower = placed[i];
    return room.damageEnemy(enemy, amount, 0, tower.definition.id, tower.ownerId, type, 0, tower.level, tower.id, tower.definition.hitType);
  };
  const advance = ms => { clock += ms / GAME_SPEED_MULTIPLIER; };
  return { room, enemy, near, far, hit, advance, placed, cell, now: () => clock };
}

test("One trace, one cooldown, two independent towers, no true or unsupported pair", () => {
  const state = {};
  const apply = (type, tower, now) => registerReactionHit(state, { type, tower, power: 25 }, now);
  assert.equal(apply("electric", "a", 0), undefined);
  assert.equal(apply("fire", "a", 500), undefined);
  assert.equal(apply("electric", "b", 3500), undefined);
  assert.equal(apply("fire", "a", 3600).kind, "overheat");
  assert.equal(state.trace, undefined);
  assert.equal(apply("electric", "b", 5099), undefined);
  assert.equal(state.trace, undefined);
  apply("fire", "a", 5100);
  assert.equal(apply("electric", "b", 5200).kind, "plasma");
  assert.equal(getReaction("true", "fire"), undefined);
  assert.equal(getReaction("none", "physical"), undefined);
  assert.equal(getReaction("physical", "psychic"), undefined);
  assert.equal(REACTION_IDS.length, 13);
});

for (const [kind, recipe] of Object.entries(REACTIONS)) {
  test("MatchRoom and damage event · " + kind, () => {
    const { first, second } = recipe;
    if (!recipe.ordered) assert.equal(getReaction(second, first), kind);
    const sh = kind === "overload" ? 17 : kind === "overheat" ? 40 : 0;
    const { room, enemy, near, far, hit, advance, now, placed, cell } = setup(first, second, sh);
    if (kind === "mutation") room.applyEnemyStatusEffect(enemy, { type: "burn", magnitude: 0.02, durationMs: 4000 }, now());
    hit(0);
    assert.equal(enemy.reactions.trace.type, first);
    advance(90);
    hit(1);
    const events = [...room.damageEvents.values()].map(toDamageEventWire);
    assert.equal(events.filter(e => e.rx).length, 1);
    assert.deepEqual(events.find(e => e.rx).rx, { kind, x: 170, y: 288 });
    assert.equal(events[0].rx, undefined);
    assert.equal(enemy.reactions.trace, undefined);
    assert.equal(near.reactions, undefined);
    switch (kind) {
      case "plasma":
      case "shatter": assert.ok(near.hp < near.maxHp); break;
      case "overload":
        assert.equal(enemy.shield, 0);
        assert.ok(near.shield < sh);
        break;
      case "overheat":
        assert.equal(enemy.shield, 25);
        assert.ok(enemy.statusEffects.burn);
        break;
      case "melt": {
        enemy.armor = 100;
        const hp = enemy.hp;
        hit(1, 17);
        assert.ok(Math.abs(hp - enemy.hp - 10 * (1 + enemy.activeMarkAdd)) < 1e-5);
        assert.equal(enemy.armor, 100);
        assert.equal(room.getSnapshot().enemies.find(e => e.id === enemy.id).armor, 70);
        break;
      }
      case "magnetic": assert.ok(enemy.melisDoubtHesitateUntil > now()); break;
      case "neural":
        room.updateEnemies(0.1);
        assert.ok(enemy.movementSlowMultiplier < 1);
        assert.equal(enemy.towerAttackCooldownMs, 930);
        break;
      case "panic":
        room.updateEnemies(0.1);
        assert.ok(enemy.y < 288);
        break;
      case "fracture": {
        const hp = enemy.hp;
        hit(1, 100);
        assert.equal(hp - enemy.hp, 118);
        break;
      }
      case "combustion":
        assert.ok(enemy.statusEffects.burn.magnitude > 0.02);
        break;
      case "mutation":
        assert.ok(near.statusEffects.burn);
        assert.ok(!far.statusEffects.burn);
        break;
      case "hemorrhage": {
        const hp = enemy.hp;
        room.tickMovementBleed(enemy, now());
        assert.equal(enemy.hp, hp);
        enemy.x += cell * 0.6;
        room.tickMovementBleed(enemy, now());
        assert.ok(enemy.hp < hp);
        break;
      }
      case "solar":
        room.updateSolarZones();
        assert.ok(near.hp < near.maxHp);
        advance(2500);
        room.updateSolarZones();
        assert.equal(room.solarZones.length, 0);
        break;
    }
    assert.equal(far.hp, far.maxHp);
    assert.equal(far.shield, sh);
    assert.ok(placed[1].waveDamageDealt > 0);
    assert.equal([...room.damageEvents.values()].filter(e => e.rx).length, 1);
  });
}

test("Item hits, status ticks and a single ZentaX seal cannot self-combine", () => {
  const { room, enemy, placed, hit } = setup("physical", "light", 0, ["zeynep-3", "zeynep-2"]);
  hit(0);
  hit(0, 10, "light");
  room.damageEnemy(enemy, 4, 0, "status:burn", "p1", "fire", 0, 1, placed[0].id);
  room.damageEnemy(enemy, 4, 0, "item:termal-sok", "p1", "fire", 0, 1, placed[1].id);
  hit(1, 1, "true");
  assert.equal([...room.damageEvents.values()].filter(e => e.rx).length, 0);
  assert.equal(enemy.reactions.trace.type, "light");
});

test("Each reaction has distinct geometry even without colour, animation or high detail", async () => {
  const { drawReaction, reactionName } = await importWebModule("apps/web/src/vfx/reactions.ts");
  const shapes = new Set(), labels = new Set();
  for (const kind of REACTION_IDS) {
    const calls = [];
    const pen = new Proxy({}, { get: (_, method) => (...args) => {
      assert.ok(args.every(Number.isFinite));
      if (!["lineStyle", "fillStyle"].includes(method)) calls.push([method, ...args]);
      return pen;
    } });
    drawReaction(pen, kind, 50, 50, 34, 0.5, true, true);
    assert.ok(calls.length > 0);
    shapes.add(JSON.stringify(calls));
    labels.add(reactionName(kind));
  }
  assert.equal(shapes.size, 13);
  assert.equal(labels.size, 13);
});

test("Reaction strokes stay thin: no line wider than 14% of a map cell", async () => {
  const { drawReaction } = await importWebModule("apps/web/src/vfx/reactions.ts");
  for (const cell of [25, 34]) for (const kind of REACTION_IDS) {
    const pen = new Proxy({}, { get: (_, method) => (...args) => {
      if (method === "lineStyle") assert.ok(args[0] <= cell * 0.14, `${kind}: ${args[0].toFixed(1)} / ${cell}`);
      return pen;
    } });
    drawReaction(pen, kind, 50, 50, cell, 0.4, false, false);
  }
});

test("A real Hiza → Gösteri sequence scatters 3 fragments, 5 in a mixed Hat Mührü triangle", () => {
  for (const seal of [false, true]) {
    const {room, enemy, near, placed, cell} = setup("physical", "light", 0, seal
      ? ["zeynep-1", "zeynep-2", "zeynep-3"] : ["zeynep-1", "zeynep-2"]);
    const [hiza, light, mirror] = placed;
    light.x = hiza.x + cell;
    light.y = hiza.y;
    if (mirror) {
      mirror.x = hiza.x;
      mirror.y = hiza.y + cell;
      assert.equal(room.getZeynepSynthesisComposition(mirror).mode, "mirror-beam");
    }
    for (let i = 1; i <= 5; i++) {
      room.spawnEnemy();
      const other = [...room.enemies.values()].at(-1);
      Object.assign(other, { x: near.x, y: near.y + i, maxHp: 1000, hp: 1000, shield: 0 });
    }
    syncEnemyBodies(room);
    room.damageEnemyFromTower(hiza, enemy, 10, 0);
    assert.equal(room.getSnapshot().enemies.find(e => e.id === enemy.id).et, "physical");
    room.damageEnemyFromTower(light, enemy, 10, 0);
    assert.equal(room.getSnapshot().enemies.find(e => e.id === enemy.id).et, undefined);
    assert.equal([...room.enemies.values()].filter(e => e !== enemy && e.hp < 1000).length, seal ? 5 : 3);
  }
});

test("Tracker and Debug Laser trigger Splinter in either order, even against fire immunity", () => {
  for (const reverse of [false, true]) {
    const { room, enemy, placed: [tracker, laser], near } = setup("physical", "light");
    enemy.damageResistances.fire = 1;
    const mark = () => room.damageEnemyFromTower(tracker, enemy, 10, 0);
    if (!reverse) mark();
    room.fireDebugLaser(laser, enemy);
    if (reverse) mark();
    assert.deepEqual(room.getSnapshot().damageEvents.filter(e => e.rx).map(e => e.rx.kind), ["shatter"]);
    assert.ok(near.hp < near.maxHp);
  }
});

test("Curse contact carries a cellular trace without fake damage, in both orders", () => {
  for (const reverse of [true, false]) {
    const {room, enemy, placed} = setup("cellular", "fire");
    const [curse, fireTower] = placed;
    enemy.x = curse.x + 6;
    enemy.y = curse.y;
    enemy.movementKind = "ground";
    syncEnemyBodies(room);
    if (reverse) room.damageEnemyFromTower(fireTower, enemy, 10, 0);
    const before = enemy.hp;
    room.fireMelisCurse(curse, enemy);
    assert.equal(enemy.hp, before);
    if (!reverse) {
      assert.equal(enemy.reactions.trace.type, "cellular");
      room.damageEnemyFromTower(fireTower, enemy, 10, 0);
    }
    const rx = room.getSnapshot().damageEvents.filter(e => e.rx);
    assert.equal(rx.length, 1);
    assert.equal(rx[0].rx.kind, "combustion");
    if (reverse) assert.equal(rx[0].amount, 0);
  }
});

test("Armor returns to its current value, control is shorter on champions and a lethal hit still splashes", () => {
  const a = setup("physical", "fire");
  a.hit(0); a.hit(1);
  a.advance(3200);
  a.enemy.armor = 50;
  const hp = a.enemy.hp;
  a.hit(0, 15); // The tracking tower does not benefit from its own mark.
  assert.equal(hp - a.enemy.hp, 10);
  const b = setup("physical", "electric");
  b.enemy.champion = { replaced: 2 };
  b.hit(0); b.hit(1);
  assert.equal((b.enemy.reactions.stun - b.now()) * GAME_SPEED_MULTIPLIER, 180);
  const c = setup("fire", "electric");
  c.hit(0);
  c.enemy.hp = 1;
  assert.ok(c.hit(1));
  assert.ok(!c.room.enemies.has(c.enemy.id));
  assert.ok(c.near.hp < c.near.maxHp);
});

test("Immune hits neither consume a trace nor start the reaction cooldown", () => {
  const { enemy, hit, room } = setup("fire", "electric");
  hit(0);
  enemy.damageResistances.electric = 1;
  hit(1);
  assert.equal(enemy.reactions.trace.type, "fire");
  assert.equal(enemy.reactions.readyAt, undefined);
  enemy.damageResistances.electric = 0;
  hit(1);
  assert.equal(room.getSnapshot().damageEvents.filter(e => e.rx?.kind === "plasma").length, 1);
});

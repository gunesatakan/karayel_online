import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

// Psisik hasarin temel ozelligi: son vurus psisikse kuleye 1 Aura Kristali
// doner. Son vurusu baska tur yaptiysa onceki psisik vuruslar saymaz.

function kur(definitionId, characterId = "warrior") {
  const room = createRoom(characterId);
  room.placeTower({ sessionId: "p1", send() {} }, { ...findBuildableSpot(room, definitionId), definitionId });
  const tower = [...room.towers.values()].at(-1);
  tower.ammo = 5;
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, { hp: 6, maxHp: 6, shield: 0, maxShield: 0, armor: 0, resistances: {} });
  const vur = (damage, type, kaynak = tower) => room.damageEnemy(enemy, damage, 0, kaynak.definition.id, "p1", type, 0, 1, kaynak.id, "impact");
  return { room, tower, enemy, vur };
}

test("psişik son vuruş kuleye 1 Aura Kristali döndürüyor, öldürmeyen vuruş döndürmüyor", () => {
  const { room, tower, enemy, vur } = kur("warrior-4");
  vur(1, "psychic");
  assert.ok(room.enemies.has(enemy.id));
  assert.equal(tower.ammo, 5);
  vur(99, "psychic");
  assert.ok(!room.enemies.has(enemy.id));
  assert.equal(tower.ammo, 6);
});

test("psişik vurdu ama başka tür öldürdüyse kristal dönmüyor", () => {
  const { room, tower, enemy, vur } = kur("warrior-4");
  vur(1, "psychic");
  vur(99, "fire");
  assert.ok(!room.enemies.has(enemy.id));
  assert.equal(tower.ammo, 5);
});

test("başka kule öldürürse psişik vuran kuleye kristal dönmüyor", () => {
  const { room, tower, enemy, vur } = kur("warrior-4");
  room.placeTower({ sessionId: "p1", send() {} }, { ...findBuildableSpot(room, "warrior-1"), definitionId: "warrior-1" });
  const takipci = [...room.towers.values()].at(-1);
  assert.equal(takipci.definition.id, "warrior-1");
  takipci.ammo = 5;
  vur(1, "psychic");
  vur(99, "physical", takipci);
  assert.ok(!room.enemies.has(enemy.id));
  assert.equal(tower.ammo, 5);
  assert.equal(takipci.ammo, 5);
});

test("dolu depo taşmıyor; mermi atan ve enerjiyle atan kuleye kristal dönmüyor", () => {
  const dolu = kur("warrior-4");
  dolu.tower.ammo = dolu.tower.maxAmmo;
  dolu.vur(99, "psychic");
  assert.equal(dolu.tower.ammo, dolu.tower.maxAmmo);

  for (const id of ["warrior-1", "warrior-5"]) {
    const { room, tower, enemy, vur } = kur(id);
    vur(99, "psychic");
    assert.ok(!room.enemies.has(enemy.id));
    assert.equal(tower.ammo, 5, id);
  }
});

test("lanet zinciri aynı düşmanı iki kez öldürmüyor: öldürme ve kristal birer kez", () => {
  const { room, tower, enemy, vur } = kur("archer-3", "archer");
  room.spawnEnemy();
  room.spawnEnemy();
  const hepsi = [...room.enemies.values()];
  assert.equal(hepsi.length, 3);
  for (const target of hepsi) {
    Object.assign(target, { hp: 2, maxHp: 2, shield: 0, maxShield: 0, armor: 0, resistances: {}, x: enemy.x, y: enemy.y, body: enemy.body });
    Object.assign(target, { melisCurseLoad: 5, melisCurseUntil: Date.now() + 60_000, melisCurseBurstDamage: 5, melisCurseOwnerId: "p1", melisCurseTowerId: tower.id, melisCurseEvolutionLevel: 0 });
  }
  const once = room.kills;
  vur(99, "cellular");
  assert.equal(room.enemies.size, 0);
  assert.equal(room.kills - once, 3);
  // Ilkini hucresel vurus oldurdu; oteki ikisini psisik patlama.
  assert.equal(tower.ammo, 7);
});

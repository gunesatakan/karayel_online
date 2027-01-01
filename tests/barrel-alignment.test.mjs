/**
 * Hicbir atis namludan yamuk cikmiyor (sahibin istegi, 2027-01-01): "Debug
 * Lazer dusmana tam donmeden vurabiliyor. Oyundaki hicbir kulenin namlu
 * ucundan yamuk/acili cikis yapan vuruslari olamaz."
 *
 * Gercek oda dongusu: nisan alan her kule, yuruyen dusmanlara ates ederken her
 * tikte cikan mermi, isin, dalga ve isin parcasi kulenin o anki yonunde; isin
 * gorundugu surece namluyla ayni dogrultuda.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { shortestAngleDelta, towerAims, towerCatalog } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const client = { sessionId: "p1", send() {} };
const TICK_MS = 16;
/** Melis oynanmiyor; kuleleri kendi testlerinde. */
const towers = [...towerCatalog.warrior, ...towerCatalog.zeynep].map((entry) => entry.id).filter((id) => towerAims(id));
const sapma = (a, b) => Math.abs(shortestAngleDelta(a, b));

function saatli(run) {
  const original = Date.now;
  let now = original();
  Date.now = () => now;
  try { return run((ms) => { now += ms; }); } finally { Date.now = original; }
}

function kur(definitionId, level = 1) {
  const room = createRoom(definitionId.startsWith("zeynep") ? "zeynep" : "warrior");
  room.broadcast = () => {};
  room.setupPhase = false;
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot, `${definitionId} icin yer yok`);
  room.placeTower(client, { ...spot, definitionId }, { free: true, ignoreLimit: true });
  const tower = [...room.towers.values()].find((entry) => entry.definition.id === definitionId);
  tower.level = level;
  return { room, tower };
}

/** Kulenin cevresinde donen dusmanlar: `hiz` radyan/sn. */
function halka(room, tower, sayi, hiz, oran = 0.6) {
  const r = room.getTowerRange(tower) * oran;
  const list = [];
  for (let index = 0; index < sayi; index += 1) {
    room.spawnEnemy();
    const enemy = [...room.enemies.values()].at(-1);
    Object.assign(enemy, { type: "grunt", movementKind: "ground", hp: 1e9, maxHp: 1e9, shield: 0, maxShield: 0, armor: 0, damageResistances: {}, hitTypeResistances: {}, statusResistances: {} });
    list.push({ enemy, aci: index * 2.1 + 0.9 });
  }
  return (dt) => {
    for (const item of list) {
      item.aci += hiz * dt;
      item.enemy.x = tower.x + Math.cos(item.aci) * r;
      item.enemy.y = tower.y + Math.sin(item.aci) * r;
      item.enemy.moveVx = -Math.sin(item.aci) * r * hiz;
      item.enemy.moveVy = Math.cos(item.aci) * r * hiz;
      room.assignEnemyBody(item.enemy);
    }
    room.enemySpatialGrid.rebuild(room.enemies.values());
  };
}

/** Odanin kule dongusu; her tikte yeni cikan atislar ve yanan isinlar denetleniyor. */
function oynat(room, tower, yurut, saniye, ileri, kontrol) {
  const gorulen = new Set();
  let atis = 0;
  for (let t = 0; t < saniye * 1000; t += TICK_MS) {
    ileri(TICK_MS);
    yurut(TICK_MS / 1000);
    tower.ammo = tower.definition.maxAmmo ?? 100;
    tower.energy = 100;
    tower.temperature = 0;
    room.updateBeams?.(TICK_MS);
    room.updateTowers(TICK_MS);
    for (const [tur, map] of [["mermi", room.projectiles], ["dalga", room.kinWaves], ["isin parcasi", room.zeynepRays]]) {
      for (const entry of map.values()) {
        if (entry.towerId !== tower.id || gorulen.has(entry.id)) continue;
        gorulen.add(entry.id);
        atis += 1;
        const ilk = entry.segments?.[0];
        const yon = tur === "mermi" ? Math.atan2(entry.vy, entry.vx) : ilk ? Math.atan2(ilk.y2 - ilk.y1, ilk.x2 - ilk.x1) : entry.angle;
        assert.ok(Number.isFinite(yon), `${tur}: yon okunamadi (${Object.keys(entry)})`);
        assert.ok(sapma(yon, tower.facing) < 1e-6, `${tower.definition.id} ${tur} namludan ${(sapma(yon, tower.facing) * 180 / Math.PI).toFixed(2)} derece yamuk`);
      }
    }
    for (const beam of room.beams.values()) {
      if (!beam.id.includes(tower.id) || beam.definitionId.includes("trail") || beam.id.startsWith("kin-wave")) continue;
      if (!gorulen.has(beam.id)) { gorulen.add(beam.id); atis += 1; }
      if (beam.id.endsWith("-b")) {
        assert.equal(beam.x1, tower.x, "ters kiris prizmadan");
        continue;
      }
      if (Math.hypot(beam.x2 - beam.x1, beam.y2 - beam.y1) < 4) continue;
      const yon = Math.atan2(beam.y2 - beam.y1, beam.x2 - beam.x1);
      assert.ok(sapma(yon, tower.facing) < 0.01, `${beam.definitionId} isini namludan ${(sapma(yon, tower.facing) * 180 / Math.PI).toFixed(2)} derece yamuk`);
    }
    kontrol?.();
    room.updateProjectiles(TICK_MS / 1000);
  }
  return atis;
}

/** Taht Muhru'nun dizilimleri; dizilim kurali kendi testlerinde, burada yalnizca sonucu. */
const MODLAR = ["copy-projectile", "copy-showcase", "dual-projectile", "burn-impact", "kin-wave", "mirror-beam", "kin-projectile", "kin-showcase"];
for (const mode of MODLAR) {
  test(`zeynep-3 ${mode}: hicbir atis namludan yamuk cikmiyor`, () => saatli((ileri) => {
    const { room, tower } = kur("zeynep-3");
    tower.facing = -1.2;
    const kaynak = { ...tower, id: "kaynak", definition: towerCatalog.zeynep.find((entry) => entry.id === (mode === "copy-showcase" ? "zeynep-2" : "zeynep-1")) };
    room.getZeynepSynthesisComposition = () => ({ mode, hizaCount: 1, showcaseCount: 1, kinCount: 1, linkedTowers: [], synthesisTowerCount: 1, copySourceTower: kaynak });
    const atis = oynat(room, tower, halka(room, tower, 3, 0.25), 20, ileri);
    assert.ok(atis >= 2, `${atis} atis`);
  }));
}

for (const definitionId of towers.filter((id) => id !== "zeynep-3")) {
  test(`${definitionId}: hicbir atis namludan yamuk cikmiyor`, () => saatli((ileri) => {
    const { room, tower } = kur(definitionId);
    tower.facing = -1.2;
    const atis = oynat(room, tower, halka(room, tower, 3, 0.25), 14, ileri);
    // Lazerin isini tek ve kesintisiz: vurdugu candan sayiliyor.
    const vurdu = [...room.enemies.values()].some((enemy) => enemy.hp < 1e9);
    assert.ok(atis >= 2 || (definitionId === "warrior-5" && vurdu), `${atis} atis`);
  }));
}

test("oncul nisan ve Uclu Namlu: her mermi namlunun yonunde", () => saatli((ileri) => {
  const { room, tower } = kur("warrior-1");
  tower.runModifiers.push({ source: "test", scope: "tower", stat: "leadTargeting", add: 0.4 });
  const unlock = room.towerHasUnlock.bind(room);
  room.towerHasUnlock = (entry, key) => key === "attack:doubleShot" || unlock(entry, key);
  const atis = oynat(room, tower, halka(room, tower, 2, 0.3), 14, ileri);
  assert.ok(atis >= 4, `${atis} atis`);
}));

test("Son Sarjor: Gosteri'nin sik atisi yuruyen dusmanlara da cikiyor, hepsi namlunun yonunde", () => saatli((ileri) => {
  const { room, tower } = kur("zeynep-2");
  const yurut = halka(room, tower, 3, 0.2);
  oynat(room, tower, yurut, 3, ileri);
  // Salvonun ritmi: 73 ms'de bir atis.
  const atis = oynat(room, tower, yurut, 3, ileri, () => { tower.cooldownMs = Math.min(tower.cooldownMs, 73); });
  assert.ok(atis >= 24, `${atis} atis`);
}));

test("Uclu Namlu: hatti ilk atis bosaltirsa ek atis mermi harcamiyor", () => saatli((ileri) => {
  const { room, tower } = kur("zeynep-2");
  const yurut = halka(room, tower, 1, 0);
  const [enemy] = room.enemies.values();
  enemy.hp = 1;
  enemy.maxHp = 1;
  room.towerHasUnlock = (_tower, key) => key === "attack:doubleShot";
  let odeme = 0;
  const tuket = room.consumeTowerResources.bind(room);
  room.consumeTowerResources = (...args) => { odeme += 1; return tuket(...args); };
  for (let t = 0; t < 8000 && room.enemies.size > 0; t += TICK_MS) {
    ileri(TICK_MS);
    yurut(0);
    Object.assign(tower, { ammo: 100, energy: 100, temperature: 0 });
    room.updateTowers(TICK_MS);
  }
  assert.equal(room.enemies.size, 0, "dusman olmedi");
  assert.equal(odeme, 1);
}));

/** Sunucu'nun aktardigi atis (sahibin karari, 2027-01-01): ortagin namlusundan, baktigi yone. */
for (const [atan, ortak] of [["warrior-1", "warrior-1"], ["warrior-1", "warrior-5"], ["warrior-6", "warrior-4"], ["warrior-5", "warrior-1"], ["warrior-5", "warrior-6"], ["warrior-5", "zeynep-2"], ["zeynep-1", "warrior-5"]]) {
  test(`Sunucu: ${atan} atisi ${ortak} namlusundan yamuk cikmiyor`, () => saatli((ileri) => {
    const { room, tower: host } = kur(ortak);
    const kule = (definitionId) => {
      const once = new Set(room.towers.keys());
      room.state.players.get("p1").characterId = definitionId.startsWith("zeynep") ? "zeynep" : "warrior";
      room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId }, { free: true, ignoreLimit: true });
      return [...room.towers.values()].find((entry) => !once.has(entry.id));
    };
    const atanKule = kule(atan);
    const sunucu = kule("warrior-2");
    assert.ok(atanKule && sunucu);
    for (const hedef of [atanKule, host]) room.linkServerTower(client, { serverTowerId: sunucu.id, targetTowerId: hedef.id });
    assert.equal(sunucu.linkedTowerIds.length, 2);
    // Atan kulenin kendi menzili yok: her atisi aktarim. Dongude ortaktan once de sonra da olabilir.
    const sec = room.findTowerTarget.bind(room);
    room.findTowerTarget = (tower) => tower === atanKule ? undefined : sec(tower);
    const yurut = halka(room, host, 3, 0.25);
    const gorulen = new Set();
    let atis = 0;
    for (let t = 0; t < 20_000; t += TICK_MS) {
      ileri(TICK_MS);
      yurut(TICK_MS / 1000);
      for (const tower of [host, atanKule, sunucu]) { tower.ammo = tower.maxAmmo; tower.energy = 100; tower.temperature = 0; tower.heatLocked = false; }
      room.updateBeams(TICK_MS);
      room.updateTowers(TICK_MS);
      for (const mermi of room.projectiles.values()) {
        if (!mermi.relay || gorulen.has(mermi.id)) continue;
        gorulen.add(mermi.id);
        atis += 1;
        assert.ok(sapma(Math.atan2(mermi.vy, mermi.vx), host.facing) < 1e-6, "mermi ortagin namlusundan yamuk");
        const uzak = Math.hypot(mermi.x - host.x, mermi.y - host.y);
        if (uzak > 1) assert.ok(sapma(Math.atan2(mermi.y - host.y, mermi.x - host.x), host.facing) < 1e-6, "mermi namlu agzinda dogmuyor");
      }
      for (const isin of room.beams.values()) {
        if (!isin.relay) continue;
        atis += 1;
        if (Math.hypot(isin.x2 - isin.x1, isin.y2 - isin.y1) < 4) continue;
        assert.ok(sapma(Math.atan2(isin.y2 - isin.y1, isin.x2 - isin.x1), host.facing) < 1e-6, "isin ortagin namlusundan yamuk");
      }
      room.updateProjectiles(TICK_MS / 1000);
    }
    assert.ok(atis >= 2, `${atis} atis`);
    assert.ok(atanKule.damageDealt > 0, "aktarilan atis hic vurmadi");
  }));
}

test("Debug Lazer hedefe tam donmeden vurmuyor", () => saatli((ileri) => {
  const { room, tower } = kur("warrior-5");
  const yurut = halka(room, tower, 1, 0);
  const [enemy] = room.enemies.values();
  yurut(0);
  const hedef = Math.atan2(enemy.y - tower.y, enemy.x - tower.x);
  tower.facing = hedef - 0.3;
  let ilk;
  oynat(room, tower, yurut, 2, ileri, () => {
    if (enemy.hp < 1e9 && ilk === undefined) ilk = sapma(tower.facing, hedef);
    if (enemy.hp < 1e9) return;
    assert.equal(room.beams.size, 0, "donerken isin cikti");
  });
  assert.ok(ilk < 1e-6, `ilk vurus ${ilk} radyan yandan`);
}));

test("asiri yuklemede namlu kirisle donuyor; 10. seviyede saat yonundekiyle", () => {
  for (const level of [1, 10]) saatli((ileri) => {
    const { room, tower } = kur("warrior-5", level);
    const yurut = halka(room, tower, 1, 0);
    yurut(0);
    room.startDebugLaserOverdrive(tower, [...room.enemies.values()][0], Date.now());
    const yonler = new Set();
    oynat(room, tower, yurut, 2, ileri, () => yonler.add(tower.facing.toFixed(2)));
    assert.ok(yonler.size > 20, `namlu donmedi (${yonler.size})`);
  });
});

test("istemci: namlu snapshotlar arasinda ara degerleniyor, yanan isinin acisinda duruyor", async () => {
  const { TowerFacings, getBarrelBeamTowerId, lerpAngle } = await importWebModule("apps/web/src/tower-facing.ts");
  assert.ok(Math.abs(lerpAngle(3.1, -3.1, 0.5) - Math.PI) < 1e-9, "kisa yoldan donmuyor");
  const facings = new TowerFacings();
  const once = [{ id: "t1", facing: 0 }, { id: "t2", facing: 1 }];
  const sonra = [{ id: "t1", facing: 0.4 }, { id: "t2", facing: 1 }];
  const beam = { id: "beam-t2", definitionId: "warrior-5", x1: 0, y1: 0, x2: 0, y2: 50 };
  const yonler = facings.update(once, sonra, 0.25, 100, [beam]);
  assert.ok(Math.abs(yonler.get("t1") - 0.1) < 1e-9);
  assert.ok(Math.abs(yonler.get("t2") - Math.PI / 2) < 1e-9);
  facings.noteShot("t1", 0.3);
  assert.equal(facings.update(once, sonra, 0.5, 100, []).get("t1"), 0.3);
  assert.equal(facings.update(once, sonra, 0.9, 100, []).get("t1"), 0.3);
  assert.equal(facings.update(sonra, sonra, 0.1, 160, []).get("t1"), 0.4, "araligin sonunda birakmadi");
  assert.equal(getBarrelBeamTowerId({ id: "beam-t2-b" }), undefined, "ters kiris namluyu cevirmiyor");
  assert.equal(getBarrelBeamTowerId({ id: "beam-t2", relay: { partnerId: "t5" } }), "t5", "aktarilan isin ortagin namlusundan");
  assert.equal(getBarrelBeamTowerId({ id: "showcase-t2-14" }), "t2");
});

/**
 * Yikici ve Kundakci: cephanelik, hammadde deposu ve tamir merkezine yuruyen
 * ek dusmanlar. Testler gercek odayi suruyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  ARSONIST_IGNITE_MS,
  FACILITY_FIRE_MS,
  WRECKER_ATTACK_INTERVAL_MS,
  getFacilityFireDamage,
  getFacilityRaiderCount,
  getHarvesterRaidCount,
  getSpecialEnemyDurability,
  getWreckerHitDamage,
  gridToWorld,
  isCoreFacility,
  planFacilityRaid
} from "../packages/shared/dist/index.js";
import { startWave } from "./helpers/flow.mjs";
import { clearBuildZones, createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };

function oda(stage = 1) {
  const room = createRoom("warrior");
  const sent = [];
  room.broadcast = (type, payload) => sent.push({ type, payload });
  room.clients = [client];
  room.mapScale = 1;
  room.configureArenaForScale();
  clearBuildZones(room);
  room.stage = stage;
  room.sent = sent;
  room.state.players.get("p1").gold = 100_000;
  return room;
}

function kur(room, definitionId, col, row) {
  const before = room.towers.size;
  room.placeTower(client, { ...gridToWorld(col, row, room.activeMap), definitionId });
  assert.equal(room.towers.size, before + 1, `${definitionId} (${col},${row}) kurulamadi`);
  return [...room.towers.values()].at(-1);
}

function akinci(room, kind, col, row) {
  room.spawnEnemy(undefined, {
    kind,
    type: kind === "wrecker" ? "brute" : "runner",
    ...getSpecialEnemyDurability(kind),
    start: gridToWorld(col, row, room.activeMap)
  });
  return [...room.enemies.values()].at(-1);
}

/** Dusman ve yangin tikini surer; kosul tutunca durur. */
function sur(room, saniye, kosul = () => false, dt = 0.05) {
  for (let elapsed = 0; elapsed < saniye; elapsed += dt) {
    room.updateEnemies(dt);
    room.updateFacilityFires(dt);
    if (kosul()) return true;
  }
  return false;
}

const yan = (room, saniye, dt = 0.05) => {
  for (let elapsed = 0; elapsed < saniye - 1e-9; elapsed += dt) room.updateFacilityFires(dt);
};

test("akin takvimi: Kundakci 4., Yikici 7. kademede baslar (2. ve 4. dalga); hicbiri ilk dogumla gelmez", () => {
  const sayilar = (kind) => [1, 3, 4, 7, 9, 10, 13, 14, 16, 20].map((wave) => getFacilityRaiderCount(kind, wave));
  assert.deepEqual(sayilar("arsonist"), [0, 0, 1, 1, 1, 2, 2, 2, 3, 3]);
  assert.deepEqual(sayilar("wrecker"), [0, 0, 0, 1, 1, 1, 1, 2, 2, 2]);
  for (let wave = 1; wave <= 20; wave += 1) {
    const plan = planFacilityRaid(wave, 30);
    assert.equal(plan.length, getFacilityRaiderCount("arsonist", wave) + getFacilityRaiderCount("wrecker", wave));
    assert.ok(plan.every((spawn, index) => spawn.index >= 1 && spawn.index < 30 && (index === 0 || spawn.index >= plan[index - 1].index)));
  }
  // Tek dogumluk dalgada bile akin dalgayla birlikte geliyor.
  assert.ok(planFacilityRaid(20, 1).every((spawn) => spawn.index === 0));
  assert.deepEqual(planFacilityRaid(20, 0), []);
});

test("butun asamalarda dalgaya ek geliyor, sayac onlari bastan sayiyor, ogreticide gelmiyor", () => {
  for (const stage of [1, 3]) {
    const room = oda(stage);
    for (const wave of [3, 4, 7, 20]) {
      room.enemies.clear();
      room.waveStep = wave;
      room.waveSpawned = 0;
      room.planWaveSpawns(wave);
      const beklenen = planFacilityRaid(wave, room.waveTarget);
      const kalan = () => room.getSnapshot().team.enemiesLeft;
      // Sayac oyuncunun dalgasini soyluyor: ilk yaridayken ikinci yari da kalanin icinde.
      const yari = room.waveTarget + getHarvesterRaidCount(wave) + beklenen.length;
      const toplam = yari + (wave % 2 === 0 ? 0 : room.otherHalfEnemyCount);
      assert.ok(room.otherHalfEnemyCount > 0);
      assert.equal(room.getSnapshot().team.waveEnemyCount, yari + room.otherHalfEnemyCount);
      assert.equal(kalan(), toplam, `${stage}/${wave}: dogumdan once kalan`);
      for (let index = 0; index < room.waveTarget; index += 1) {
        room.spawnNextWaveEnemy();
        assert.equal(kalan(), toplam, `${stage}/${wave}: ${index}. dogumdan sonra kalan`);
      }
      const gelen = [...room.enemies.values()].map((enemy) => enemy.special?.kind).filter((kind) => kind === "wrecker" || kind === "arsonist");
      assert.deepEqual(gelen, beklenen.map((spawn) => spawn.kind), `${stage}/${wave}`);
    }
  }
  const ogretici = oda();
  ogretici.tutorialMode = true;
  ogretici.planWaveSpawns(20);
  assert.equal(ogretici.facilityRaid.length, 0);
});

test("ikisi de yakindaki kuleyi ve enerji binasini gecip uc binadan birine yuruyor", () => {
  for (const kind of ["wrecker", "arsonist"]) {
    for (const hedefId of ["warrior-7", "warehouse-1", "repair-depot-1"]) {
      const room = oda();
      const kule = kur(room, "warrior-1", 2, 3);
      const enerji = kur(room, "warrior-8", 6, 3);
      const hedef = kur(room, hedefId, 8, 9);
      assert.ok(isCoreFacility(hedef.definition));
      akinci(room, kind, 4, 1);
      assert.ok(sur(room, 60, () => hedef.hp < hedef.maxHp), `${kind} ${hedefId} binasina ulasmadi`);
      assert.equal(kule.hp, kule.maxHp, `${kind} kuleye vurdu`);
      assert.equal(enerji.hp, enerji.maxHp, `${kind} enerji binasina vurdu`);
    }
  }
});

test("bina kalmayinca ikisi de normal dusman gibi nexusa yuruyor", () => {
  for (const kind of ["wrecker", "arsonist"]) {
    const room = oda();
    const kule = kur(room, "warrior-1", 2, 3);
    const enemy = akinci(room, kind, 6, 1);
    const once = enemy.y;
    sur(room, 4);
    assert.ok(enemy.y > once + 30, `${kind} ilerlemedi`);
    assert.equal(kule.hp, kule.maxHp);
    assert.equal(enemy.special.drainId, undefined);
  }
});

test("saha beklenirken yalniz kalan akinci binayi birakip nexusa yuruyor; dogum surerken ya da baska dusman varken hayir", () => {
  for (const kind of ["wrecker", "arsonist"]) {
    const dene = (wave, { baska = false, dogumBitti = true } = {}) => {
      const room = oda();
      const depo = kur(room, "warehouse-1", 8, 3);
      room.waveStep = wave;
      room.planWaveSpawns(wave);
      room.waveSpawned = dogumBitti ? room.waveTarget : room.waveTarget - 1;
      const enemy = akinci(room, kind, 6, 3);
      if (baska) {
        room.spawnEnemy();
        [...room.enemies.values()].at(-1).speed = 0;
      }
      const once = enemy.y;
      const vurdu = sur(room, 12, () => depo.hp < depo.maxHp || !room.enemies.has(enemy.id));
      return { hasarli: depo.hp < depo.maxHp, vurdu, indi: enemy.y - once, room, enemy, depo };
    };
    // Son dalga: ondan baska dusman yok, zafer onu bekliyor.
    const son = dene(20);
    assert.equal(son.hasarli, false, `${kind} yalnizken binaya vurdu`);
    assert.ok(son.indi > 60, `${kind} nexusa yurumedi: ${son.indi}`);
    assert.equal(son.enemy.special.drainId, undefined);
    assert.ok(sur(son.room, 120, () => !son.room.enemies.has(son.enemy.id)), `${kind} sahada kaldi`);
    assert.equal(son.depo.hp, son.depo.maxHp);
    // Baska dusman, bitmemis dogum ya da suren akis: isi hala bina.
    assert.ok(dene(20, { baska: true }).hasarli, `${kind} baska dusman varken binayi birakti`);
    assert.ok(dene(20, { dogumBitti: false }).hasarli, `${kind} dogum surerken binayi birakti`);
    // Ilk yari: dogumlari bitse de ikinci yari geliyor, saha beklenmiyor.
    assert.ok(dene(9).hasarli, `${kind} ilk yarida binayi birakti`);
    assert.equal(dene(10).hasarli, false, `${kind} molayi kilitledi`);
  }
});

test("Yikici'nin balyozu tam sayi, dalgayla sertlesiyor, duvara iki kat", () => {
  assert.deepEqual([1, 7, 20].map((wave) => getWreckerHitDamage(wave)), [24, 32, 48]);
  assert.equal(getWreckerHitDamage(7, true), 64);
  for (const [wave, beklenenVurus] of [[7, 4], [20, 3]]) {
    const room = oda();
    room.waveStep = wave;
    const depo = kur(room, "warehouse-1", 5, 4);
    const net = getWreckerHitDamage(wave) - depo.armor;
    akinci(room, "wrecker", 5, 3);
    let gecen = 0;
    while (depo.hp > 0 && gecen < 30) {
      room.updateEnemies(0.05);
      gecen += 0.05;
    }
    const vurus = room.sent.filter((entry) => entry.type === "wrecker:hit").length;
    assert.equal(vurus, Math.ceil(depo.maxHp / net), `${wave}. dalga`);
    if (depo.maxHp === 100) assert.equal(vurus, beklenenVurus);
    assert.ok(gecen >= (vurus - 1) * WRECKER_ATTACK_INTERVAL_MS / 1000 - 0.1, `${wave}. dalga: ${gecen} sn cok hizli`);
  }
});

test("Kundakci tutusturup yanmayan siradaki binaya geciyor; tel yaniyor bayragini tasiyor", () => {
  const room = oda();
  room.waveStep = 4;
  const depo = kur(room, "warehouse-1", 5, 4);
  const cephanelik = kur(room, "warrior-7", 5, 9);
  akinci(room, "arsonist", 5, 3);
  let temas = 0;
  assert.ok(sur(room, 10, () => { temas += 0.05; return Boolean(depo.fire); }));
  assert.ok(temas * 1000 >= ARSONIST_IGNITE_MS, "beklemeden tutusturdu");
  assert.ok(sur(room, 20, () => Boolean(cephanelik.fire)), "siradaki binaya gecmedi");
  const tel = room.getSnapshot().towers;
  assert.equal(tel.find((tower) => tower.id === cephanelik.id).fire, true);
  room.enemies.clear();
  const yeni = akinci(room, "arsonist", 5, 8);
  room.extinguishTower(cephanelik);
  assert.ok(sur(room, 10, () => Boolean(cephanelik.fire)), "sonen binaya donmedi");
  room.enemies.delete(yeni.id);
  room.extinguishTower(cephanelik);
  assert.equal(room.getSnapshot().towers.find((tower) => tower.id === cephanelik.id).fire, undefined);
});

test("yangin: saniyede tam sayi, zirhi delen hasar; Kundakci olse de surup kendiliginden sonuyor, ust uste binmiyor", () => {
  assert.deepEqual([4, 10, 20].map(getFacilityFireDamage), [6, 7, 10]);
  const room = oda();
  room.waveStep = 4;
  const depo = kur(room, "warehouse-1", 5, 4);
  akinci(room, "arsonist", 5, 3);
  assert.ok(sur(room, 10, () => Boolean(depo.fire)));
  room.enemies.clear();
  depo.hp = depo.maxHp;
  depo.fire = { leftMs: FACILITY_FIRE_MS, tickMs: 0, damage: getFacilityFireDamage(4) };
  yan(room, 1);
  assert.equal(depo.maxHp - depo.hp, 6);
  yan(room, FACILITY_FIRE_MS / 1000);
  assert.equal(depo.maxHp - depo.hp, 72, "tek yanginin toplami");
  assert.equal(depo.fire, undefined);
  yan(room, 5);
  assert.equal(depo.maxHp - depo.hp, 72, "sonen yangin yakiyor");
});

test("altinla onarim ve tamircinin dokunusu yangini sonduruyor; tamirci once yanana gidiyor", () => {
  // Isci kadrosu hazir arenada; olceklenen test arenasinda sahaya cikmiyor.
  const room = createRoom("warrior");
  room.broadcast = () => {};
  room.clients = [client];
  room.state.players.get("p1").gold = 100_000;
  const yer = (definitionId) => {
    const spot = findBuildableSpot(room, definitionId);
    room.placeTower(client, { x: spot.x, y: spot.y, definitionId });
    return [...room.towers.values()].at(-1);
  };
  const depo = yer("warehouse-1");
  const kule = yer("warrior-1");
  const yak = () => { depo.fire = { leftMs: FACILITY_FIRE_MS, tickMs: 0, damage: 6 }; depo.hp = depo.maxHp - 6; };
  yak();
  room.repairStructure(client, { towerId: depo.id });
  assert.equal(depo.fire, undefined);
  assert.equal(depo.hp, depo.maxHp);

  room.updateDrones(16, 0.016);
  const tamirci = [...room.drones.values()].find((drone) => drone.mode === "repairer");
  assert.ok(tamirci, "tamirci sahaya cikmadi");
  tamirci.cargo = 20;
  // Tamirci baska bir yapiya kilitliyken de yanan binaya donuyor.
  kule.hp = 1;
  tamirci.targetTowerId = kule.id;
  assert.equal(room.getRepairWorkerTarget(tamirci), kule, "duzenek: kilit tutmuyor");
  yak();
  assert.equal(room.getRepairWorkerTarget(tamirci), depo, "yanan bina once gelmiyor");
  tamirci.x = depo.x;
  tamirci.y = depo.y;
  for (let k = 0; k < 40 && depo.fire; k += 1) room.updateDrones(50, 0.05);
  assert.equal(depo.fire, undefined, "tamirci sondurmedi");
});

test("binayi yikimdan kurtaran beceriler yangini da sonduruyor", () => {
  const ates = () => ({ leftMs: FACILITY_FIRE_MS, tickMs: 0, damage: 10 });
  const room = oda();
  room.hasWorkerSkillForOwner = () => true;
  const cephanelik = kur(room, "warrior-7", 5, 4);
  cephanelik.fire = ates();
  assert.equal(room.tryAmmoFactoryBlackBox(cephanelik), true);
  assert.equal(cephanelik.fire, undefined);
  const merkez = kur(room, "repair-depot-1", 8, 9);
  merkez.repairParts = 100;
  const depo = kur(room, "warehouse-1", 2, 9);
  depo.fire = ates();
  assert.equal(room.tryEmergencyRebuild(depo), true);
  assert.equal(depo.fire, undefined);
});

test("Yikici duvara iki kat vuruyor; sersemleyen ya da donan Kundakci bastan basliyor, hepsi yaniyorsa atesi tazeliyor", () => {
  const room = oda();
  room.waveStep = 7;
  const vuruslar = [];
  const damage = room.damageTower;
  room.damageTower = function (tower, raw, options) { vuruslar.push([tower.definition.id, raw]); return damage.call(this, tower, raw, options); };
  const grid = gridToWorld(5, 4, room.activeMap);
  const half = Math.abs(gridToWorld(5, 5, room.activeMap).y - grid.y) / 2;
  room.placeTower(client, { x: grid.x, y: grid.y + half, definitionId: "wall-1" });
  const duvar = [...room.towers.values()].at(-1);
  const depo = kur(room, "warehouse-1", 9, 9);
  const yikici = akinci(room, "wrecker", 5, 3);
  room.strikeStructure(yikici, duvar);
  room.strikeStructure(yikici, depo);
  assert.deepEqual(vuruslar, [["wall-1", 64], ["warehouse-1", 32]]);
  room.enemies.clear();

  const kundakci = akinci(room, "arsonist", 9, 8);
  assert.ok(sur(room, 5, () => (kundakci.special.drainContactMs ?? 0) >= 500));
  kundakci.reactions = { stun: room.runtime.now() + 60_000 };
  sur(room, 2);
  assert.equal(kundakci.special.drainId, undefined, "sersem Kundakci alevi tutuyor");
  assert.equal(depo.fire, undefined);
  kundakci.reactions = undefined;
  assert.ok(sur(room, 5, () => Boolean(depo.fire)));
  room.updateFacilityFires(5);
  assert.ok(depo.fire.leftMs < FACILITY_FIRE_MS - 3000);
  assert.ok(sur(room, 5, () => depo.fire?.leftMs === FACILITY_FIRE_MS || depo.fire?.leftMs > FACILITY_FIRE_MS - 100), "tek bina yanarken tazelemedi");
});

test("yangin gercek oyun tikinde yaniyor; panel donmasinda ve kurulum arasinda duruyor", () => {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  room.soloRoom = true;
  room.gameStarted = true;
  startWave(room, 1);
  const player = room.state.players.get("p1");
  Object.assign(player, { gold: 100_000, shopOffers: [], shopRerolls: 0 });
  const spot = findBuildableSpot(room, "warehouse-1");
  room.placeTower(client, { x: spot.x, y: spot.y, definitionId: "warehouse-1" });
  const depo = [...room.towers.values()].at(-1);
  // Tamirci sondurmesin: olculen yalnizca yanginin kendisi.
  room.extinguishTower = () => {};
  depo.fire = { leftMs: FACILITY_FIRE_MS, tickMs: 0, damage: 6 };
  const tik = (n) => { for (let k = 0; k < n; k += 1) room.runTick(16); };
  tik(30);
  const kalan = depo.fire.leftMs;
  assert.ok(kalan < FACILITY_FIRE_MS, "yangin oyun tikinde yanmiyor");
  room.holdForPanel(client, true);
  tik(60);
  assert.equal(depo.fire.leftMs, kalan, "donmus oyunda yandi");
  room.holdForPanel(client, false);
  tik(30);
  const sonra = depo.fire.leftMs;
  assert.ok(sonra < kalan);
  room.isFieldPaused = () => true;
  tik(30);
  assert.equal(depo.fire.leftMs, sonra, "duran sahada yandi");
});

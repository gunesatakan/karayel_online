/**
 * Debug Lazer'in asiri yuklemesi: tam tur.
 *
 * Takipte isaretli bir hedefi oldurunce lazer haritanin kenarina kadar uzanan
 * bir kirise donusuyor. Us haritanin ortasinda, dusman dort yandan geldigi
 * icin (2026-12-06, sahibin istegi) kiris artik dusman zinciri izlemiyor:
 * oldurdugu dusmanin yonunden cikip saat yonunde tam tur atiyor. Yavas
 * basliyor, ortada hizlaniyor, sonda yavaslayip basladigi yone donuyor.
 * 5-9. seviyede tek kiris 3 sn; 10. seviyede iki kiris 4 sn: ikisi de ayni
 * yonden cikiyor, biri saat yonunde biri tersine tam tur atip basladiklari
 * yerde bulusuyor. Kulenin normal menzilinin disina ciktigi tek an bu.
 *
 * Tuzak: turun acisi duvar saatinden okunuyor, tikten degil. Testler saati
 * kendileri ilerletmezse kiris hic donmez ve hicbir sey olcmus olmazlar.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEBUG_LASER_OVERDRIVE_DURATION_MS,
  DEBUG_LASER_TWIN_OVERDRIVE_DURATION_MS,
  GAME_SPEED_MULTIPLIER,
  getDebugLaserOverdriveTurn
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const TICK_MS = 50;
/** Asiri yuklemenin gercek suresi: oyun suresi / oyun hizi. */
const OVERDRIVE_REAL_MS = DEBUG_LASER_OVERDRIVE_DURATION_MS / GAME_SPEED_MULTIPLIER;
const TWIN_REAL_MS = DEBUG_LASER_TWIN_OVERDRIVE_DURATION_MS / GAME_SPEED_MULTIPLIER;

/** Testin ilerletebildigi bir saatle calistirir. */
function withClock(run) {
  const gercekNow = Date.now;
  let simdi = gercekNow();
  Date.now = () => simdi;
  try {
    return run((ms) => {
      simdi += ms;
    });
  } finally {
    Date.now = gercekNow;
  }
}

function degrees(radians) {
  return (radians * 180) / Math.PI;
}

function radians(angleDegrees) {
  return (angleDegrees * Math.PI) / 180;
}

function shortestAngleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function angleOf(room, tower, id) {
  const beam = room.beams.get(id);
  return beam ? Math.atan2(beam.y2 - tower.y, beam.x2 - tower.x) : undefined;
}

function mainBeamId(tower) {
  return `beam-${tower.id}`;
}

/** 10. seviyenin iki kirisi: `-b` saat yonunun tersine, `-c` saat yonunde donen. */
function twinBeamIds(tower) {
  return [`beam-${tower.id}-b`, `beam-${tower.id}-c`];
}

/**
 * Kuleyi kurar ve verilen (aci, uzaklik) noktalarina birer dusman koyar.
 * `origin` turun basladigi aci (derece): asiri yukleme o yondeki bir
 * hedefin oldurulmesiyle aciliyormus gibi baslatiliyor.
 */
function overdriveScene(spots, { level = 5, overdrive = true, origin = 0 } = {}) {
  const room = createRoom("warrior");
  const spot = findBuildableSpot(room, "warrior-5");
  assert.ok(spot, "Debug Lazer icin yer bulunamadi");
  room.placeTower({ sessionId: "p1" }, { x: spot.x, y: spot.y, definitionId: "warrior-5" });

  const tower = [...room.towers.values()][0];
  assert.ok(tower, "Debug Lazer kurulamadi");
  // Asiri yukleme 5. seviyede aciliyor; testler varsayilan olarak oradan.
  tower.level = level;
  tower.ammo = tower.maxAmmo;
  tower.energy = tower.maxEnergy;

  const enemies = spots.map(({ degrees: angleDegrees, distance }) => {
    room.spawnEnemy();
    const enemy = [...room.enemies.values()].at(-1);
    enemy.x = tower.x + distance * Math.cos(radians(angleDegrees));
    enemy.y = tower.y + distance * Math.sin(radians(angleDegrees));
    // Olmesinler: olcunun konusu kirisin nereye baktigi, kimin oldugu degil.
    enemy.hp = 1_000_000;
    enemy.maxHp = enemy.hp;
    enemy.shield = 0;
    enemy.armor = 0;
    enemy.damageResistances = {};
    enemy.hitTypeResistances = {};
    enemy.statusResistances = {};
    return enemy;
  });

  room.enemySpatialGrid.rebuild(room.enemies.values());
  if (overdrive) {
    const killed = { x: tower.x + 100 * Math.cos(radians(origin)), y: tower.y + 100 * Math.sin(radians(origin)) };
    room.startDebugLaserOverdrive(tower, killed, Date.now());
  }
  return { room, tower, enemies };
}

/** Kuleyi surer; dusmanlar yerinde kalir ki olcum yalnizca kirisi gostersin. */
function runTicks(room, ilerlet, durationMs) {
  for (let elapsed = 0; elapsed < durationMs; elapsed += TICK_MS) {
    ilerlet(TICK_MS);
    room.enemySpatialGrid.rebuild(room.enemies.values());
    room.resetAuraSlows();
    room.updateTowers(TICK_MS);
    room.updateBeams(TICK_MS);
  }
}

/**
 * Kuleyi surer ve kulenin her vurusunu (zaman, dusman) olarak kaydeder.
 * Isi ve yakit her tikte tazeleniyor: olculen sey ritim, isi freni degil.
 */
function recordHits(room, tower, advance, durationMs) {
  const hits = [];
  room.damageEnemyFromTower = function (source, target, ...rest) {
    if (source === tower) hits.push({ at: Date.now(), id: target.id });
    return Object.getPrototypeOf(this).damageEnemyFromTower.call(this, source, target, ...rest);
  };
  try {
    for (let elapsed = 0; elapsed < durationMs; elapsed += TICK_MS) {
      advance(TICK_MS);
      tower.temperature = 0;
      tower.ammo = tower.maxAmmo;
      tower.energy = tower.maxEnergy;
      room.enemySpatialGrid.rebuild(room.enemies.values());
      room.resetAuraSlows();
      room.updateTowers(TICK_MS);
      room.updateBeams(TICK_MS);
    }
  } finally {
    delete room.damageEnemyFromTower;
  }
  return hits;
}

/**
 * Asiri yukleme boyunca kirisin acisini her tikte kaydeder; acilar acilmis
 * (unwrap) ve turun basladigi aciya gore (derece). Ilk ornek baslangic.
 */
function sampleTurn(room, tower, advance, id, origin) {
  const samples = [{ at: 0, turned: degrees(shortestAngleDelta(radians(origin), angleOf(room, tower, id))) }];
  const startedAt = Date.now();
  let previous = angleOf(room, tower, id);
  let turned = samples[0].turned;
  while (tower.debugOverdriveUntil > Date.now() + TICK_MS) {
    recordHits(room, tower, advance, TICK_MS);
    const angle = angleOf(room, tower, id);
    assert.ok(angle !== undefined, `${Date.now() - startedAt} ms: ${id} yok`);
    turned += degrees(shortestAngleDelta(previous, angle));
    previous = angle;
    samples.push({ at: Date.now() - startedAt, turned });
  }
  return samples;
}

function meanGap(times) {
  const gaps = times.slice(1).map((time, index) => time - times[index]);
  return gaps.reduce((total, gap) => total + gap, 0) / Math.max(1, gaps.length);
}

function assertOneHitPerShot(hits) {
  const seen = new Set();
  for (const hit of hits) {
    const key = `${hit.at}:${hit.id}`;
    assert.ok(!seen.has(key), `${hit.id} ayni atista iki kez vuruldu`);
    seen.add(key);
  }
}

/** Kulenin cevresinde `count` dusmanlik halka (`first` dereceden baslayarak). */
function ringSpots(count, distance, first = 0) {
  return Array.from({ length: count }, (_, index) => ({ degrees: first + (360 / count) * index, distance }));
}

/* ------------------------------------------------------------------ */
/* Turun egrisi ve suresi                                             */
/* ------------------------------------------------------------------ */

test("sureler: 5-9. seviyede 3 sn, 10. seviyede 4 sn (oyun saati)", () => {
  assert.equal(DEBUG_LASER_OVERDRIVE_DURATION_MS, 3000);
  assert.equal(DEBUG_LASER_TWIN_OVERDRIVE_DURATION_MS, 4000);
  for (const [level, realMs] of [[5, OVERDRIVE_REAL_MS], [9, OVERDRIVE_REAL_MS], [10, TWIN_REAL_MS]]) {
    withClock(() => {
      const { tower } = overdriveScene([], { level });
      assert.equal(tower.debugOverdriveUntil - Date.now(), realMs, `${level}. seviye`);
    });
  }
});

test("tur egrisi: tam tur, yavas baslar, ortada en hizli, sonda yavaslar", () => {
  assert.equal(getDebugLaserOverdriveTurn(0), 0);
  assert.equal(getDebugLaserOverdriveTurn(1), 1);
  assert.ok(Math.abs(getDebugLaserOverdriveTurn(0.5) - 0.5) < 1e-12);
  assert.equal(getDebugLaserOverdriveTurn(-1), 0);
  assert.equal(getDebugLaserOverdriveTurn(2), 1);
  assert.equal(getDebugLaserOverdriveTurn(Number.NaN), 0);
  const step = 0.01;
  const speed = (t) => (getDebugLaserOverdriveTurn(t + step) - getDebugLaserOverdriveTurn(t)) / step;
  let previous = 0;
  for (let t = 0; t <= 1; t += 0.05) {
    const value = getDebugLaserOverdriveTurn(t);
    assert.ok(value >= previous - 1e-12, `geri donuyor: ${t}`);
    previous = value;
  }
  // Basta ve sonda neredeyse durgun, ortada ortalamanin ~pi/2 kati.
  assert.ok(speed(0) < 0.05, `baslangic hizi ${speed(0)}`);
  assert.ok(speed(1 - step) < 0.05, `bitis hizi ${speed(1 - step)}`);
  assert.ok(Math.abs(speed(0.5 - step / 2) - Math.PI / 2) < 0.01, `orta hiz ${speed(0.5)}`);
  assert.ok(speed(0.1) < speed(0.3) && speed(0.3) < speed(0.45), "hizlanmiyor");
  assert.ok(speed(0.55) > speed(0.7) && speed(0.7) > speed(0.9), "yavaslamiyor");
});

test("5-9. seviye: kiris oldurulen dusmanin yonunden baslar, saat yonunde tam tur atip ayni yonde biter", () => {
  for (const level of [5, 9]) {
    for (const origin of [30, -120]) {
      withClock((advance) => {
        const { room, tower } = overdriveScene([], { level, origin });
        const samples = sampleTurn(room, tower, advance, mainBeamId(tower), origin);
        assert.ok(Math.abs(samples[0].turned) < 0.5, `${level}. seviye: kiris ${samples[0].turned.toFixed(1)} derecede dogdu`);
        // Saat yonu ekranda aci artiyor (y asagi): hic geri donmuyor.
        samples.slice(1).forEach((sample, index) => {
          assert.ok(sample.turned >= samples[index].turned - 1e-6, `${sample.at} ms: kiris geri dondu`);
        });
        const last = samples.at(-1).turned;
        assert.ok(last > 355 && last <= 360.5, `${level}. seviye: tur ${last.toFixed(1)} derece`);
        for (const id of twinBeamIds(tower)) assert.equal(room.beams.has(id), false, `${level}. seviyede ${id} var`);
      });
    }
  }
});

test("5. seviye: yavas baslar, hizlanir, sonda yavaslar", () => {
  withClock((advance) => {
    const { room, tower } = overdriveScene([], { level: 5 });
    const samples = sampleTurn(room, tower, advance, mainBeamId(tower), 0);
    const steps = samples.slice(1).map((sample, index) => sample.turned - samples[index].turned);
    const tenth = Math.max(1, Math.floor(steps.length / 10));
    const mean = (list) => list.reduce((total, value) => total + value, 0) / list.length;
    const start = mean(steps.slice(0, tenth));
    const middle = mean(steps.slice(Math.floor(steps.length / 2) - Math.floor(tenth / 2), Math.floor(steps.length / 2) + Math.ceil(tenth / 2)));
    const end = mean(steps.slice(-tenth));
    assert.ok(start < middle / 3, `baslangic ${start.toFixed(2)}, orta ${middle.toFixed(2)} derece/tik`);
    assert.ok(end < middle / 3, `bitis ${end.toFixed(2)}, orta ${middle.toFixed(2)} derece/tik`);
    // Orta hiz ortalamanin pi/2 kati: 360 derece / tur suresi * pi/2.
    const peak = (360 / OVERDRIVE_REAL_MS) * TICK_MS * (Math.PI / 2);
    assert.ok(Math.abs(Math.max(...steps) - peak) < 0.5, `en hizli ${Math.max(...steps).toFixed(2)}, beklenen ${peak.toFixed(2)} derece/tik`);
  });
});

test("10. seviye: iki isin ayni yonden cikar, biri saat yonunde biri tersine tam tur atip basladiklari yerde bulusur", () => {
  withClock((advance) => {
    const origin = 60;
    const { room, tower } = overdriveScene([], { level: 10, origin });
    const [counter, clockwise] = twinBeamIds(tower);
    for (const id of [counter, clockwise]) {
      assert.ok(Math.abs(degrees(shortestAngleDelta(radians(origin), angleOf(room, tower, id)))) < 0.5, `${id} baslangic yonunde dogmadi`);
    }
    assert.equal(room.beams.has(mainBeamId(tower)), false, "tek kiris de acik");
    const startedAt = Date.now();
    const angles = { [counter]: angleOf(room, tower, counter), [clockwise]: angleOf(room, tower, clockwise) };
    const turned = { [counter]: 0, [clockwise]: 0 };
    let atHalf;
    while (tower.debugOverdriveUntil > Date.now() + TICK_MS) {
      recordHits(room, tower, advance, TICK_MS);
      assert.equal(room.beams.has(mainBeamId(tower)), false, `${Date.now() - startedAt} ms: tek kiris ya da normal lazer acik`);
      for (const id of [counter, clockwise]) {
        const angle = angleOf(room, tower, id);
        turned[id] += degrees(shortestAngleDelta(angles[id], angle));
        angles[id] = angle;
      }
      if (atHalf === undefined && Date.now() - startedAt >= TWIN_REAL_MS / 2) atHalf = { ...turned };
    }
    assert.ok(turned[clockwise] > 355 && turned[clockwise] <= 360.5, `saat yonundeki ${turned[clockwise].toFixed(1)} derece dondu`);
    assert.ok(turned[counter] < -355 && turned[counter] >= -360.5, `tersine donen ${turned[counter].toFixed(1)} derece dondu`);
    // Yarida ikisi de baslangicin tam tersinde: arkada kesisiyorlar.
    assert.ok(Math.abs(atHalf[clockwise] - 180) < 6 && Math.abs(atHalf[counter] + 180) < 6, `yarida ${atHalf[clockwise].toFixed(1)} / ${atHalf[counter].toFixed(1)}`);
  });
});

test("10. seviye: tur boyunca yalnizca iki isin; tek kiris de normal lazer de susar", () => {
  withClock((advance) => {
    const { room, tower } = overdriveScene(ringSpots(4, 90, 45), { level: 10 });
    let ticks = 0;
    while (tower.debugOverdriveUntil > Date.now()) {
      assert.equal(room.beams.has(mainBeamId(tower)), false, `${ticks * TICK_MS} ms: tek kiris ya da normal kiris acik`);
      for (const id of twinBeamIds(tower)) assert.equal(room.beams.get(id)?.overdrive, true, `${ticks * TICK_MS} ms: ${id} yok`);
      recordHits(room, tower, advance, TICK_MS);
      ticks += 1;
    }
    assert.ok(ticks * TICK_MS >= TWIN_REAL_MS - TICK_MS, `asiri yukleme ${ticks * TICK_MS} ms surdu`);
  });
});

/* ------------------------------------------------------------------ */
/* Tetik                                                              */
/* ------------------------------------------------------------------ */

for (const [level, opens] of [[1, false], [4, false], [5, true], [9, true], [10, true]]) {
  test(`işaretli öldürme ${level}. seviyede overdrive ${opens ? "açar" : "açmaz"}`, () => {
    withClock(() => {
      const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }], { level, overdrive: false });
      const target = enemies[0];
      target.hp = 1;
      target.trackingStackUntil = [Date.now() + 5000];
      room.fireDebugLaser(tower, target);
      assert.equal(room.enemies.has(target.id), false, "hedef olmedi");
      assert.equal(tower.debugOverdriveUntil > Date.now(), opens);
    });
  });
}

test("tur oldurulen isaretli dusmanin yonunden baslar", () => {
  for (const [level, angle] of [[5, 135], [10, -45]]) {
    withClock(() => {
      const { room, tower, enemies } = overdriveScene([{ degrees: angle, distance: 70 }], { level, overdrive: false });
      const target = enemies[0];
      target.hp = 1;
      target.trackingStackUntil = [Date.now() + 5000];
      room.fireDebugLaser(tower, target);
      assert.ok(tower.debugOverdriveUntil > Date.now(), "asiri yukleme acilmadi");
      const ids = level >= 10 ? twinBeamIds(tower) : [mainBeamId(tower)];
      for (const id of ids) {
        const delta = degrees(shortestAngleDelta(radians(angle), angleOf(room, tower, id)));
        assert.ok(Math.abs(delta) < 0.5, `${level}. seviye ${id}: ${delta.toFixed(1)} derece sapma`);
      }
    });
  }
});

test("son işaretli düşmana son vuruş boş haritada kesintisiz lazer açar", () => {
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }], { overdrive: false });
    const target = enemies[0];
    target.hp = 1;
    target.trackingStackUntil = [Date.now() + 5000];
    room.fireDebugLaser(tower, target);
    assert.equal(room.enemies.size, 0);
    assert.ok(tower.debugOverdriveUntil > Date.now());
    for (let i = 0; i < 30; i++) {
      runTicks(room, advance, TICK_MS);
      assert.equal(room.beams.get(mainBeamId(tower))?.overdrive, true);
    }
  });
});

for (const scenario of ["unmarked-kill", "marked-survivor", "expired-mark-kill", "other-tower-kill"]) {
  test(`özel mod açılmaz: ${scenario}`, () => {
    withClock(() => {
      const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }], { overdrive: false });
      const target = enemies[0];
      target.trackingStackUntil = scenario === "unmarked-kill" ? [] : [Date.now() + (scenario === "expired-mark-kill" ? -1 : 5000)];
      target.hp = scenario === "marked-survivor" ? 1_000_000 : 1;
      if (scenario === "other-tower-kill") {
        const spot = findBuildableSpot(room, "warrior-1");
        room.placeTower({ sessionId: "p1" }, { ...spot, definitionId: "warrior-1" });
        const other = [...room.towers.values()].find((entry) => entry !== tower);
        room.damageEnemyFromTower(other, target, 1_000_000, 0);
      } else {
        room.fireDebugLaser(tower, target);
      }
      assert.equal(tower.debugOverdriveUntil, 0);
    });
  });
}

/* ------------------------------------------------------------------ */
/* Vurus                                                              */
/* ------------------------------------------------------------------ */

for (const level of [5, 10]) {
  test(`${level}. seviye: tam tur cevredeki her yer dusmanini vurur, atis basina bir kez`, () => {
    withClock((advance) => {
      const { room, tower, enemies } = overdriveScene([...ringSpots(8, 110, 10), ...ringSpots(4, 240, 55)], { level, origin: 10 });
      const hits = recordHits(room, tower, advance, (level >= 10 ? TWIN_REAL_MS : OVERDRIVE_REAL_MS) + 200);
      assertOneHitPerShot(hits);
      for (const enemy of enemies) {
        assert.equal(enemy.reactions?.trace?.type, "light");
        assert.ok(hits.some((hit) => hit.id === enemy.id), `${enemy.id} hic vurulmadi`);
      }
    });
  });
}

test("asiri yukleme kirisi kulenin normal menzilinin otesini vurur", () => {
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: 200, distance: 260 }], { origin: 0 });
    const uzak = enemies[0];
    const uzaklik = Math.hypot(uzak.x - tower.x, uzak.y - tower.y);
    assert.ok(uzaklik > tower.definition.range, `dusman zaten menzil icinde (${uzaklik.toFixed(0)})`);
    const oncekiCan = uzak.hp;
    recordHits(room, tower, advance, OVERDRIVE_REAL_MS);
    assert.ok(uzak.hp < oncekiCan, `menzil disindaki dusman vurulmadi (${uzaklik.toFixed(0)} birim)`);
  });
});

test("asiri yukleme bitince uzaktan vurma da biter", () => {
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }, { degrees: 200, distance: 260 }]);
    runTicks(room, advance, OVERDRIVE_REAL_MS + 4 * TICK_MS);
    assert.ok(tower.debugOverdriveUntil <= Date.now(), "asiri yukleme bitmedi");
    const bitisteki = enemies[1].hp;
    runTicks(room, advance, 1000);
    assert.equal(enemies[1].hp, bitisteki, "asiri yukleme bittikten sonra da menzil disindan vuruyor");
  });
});

for (const level of [5, 10]) {
  test(`${level}. seviye: baslangic yonundeki dusman yavas baslangicta normal lazerin iki kati sik vurulur`, () => {
    // Tur yavas basladigi icin kiris ilk anlarda oldurulen dusmanin yonunde
    // kaliyor: oradaki dusman her tikte vuruluyor. Asiri yuklemede atis basina
    // iki tik var (sahibin istegi, 2026-12-09), yani normal lazerin iki kati
    // sik. 10. seviyede iki kiris birden ustunde: tik basina yine bir kez.
    const normal = withClock((advance) => {
      const { room, tower } = overdriveScene([{ degrees: 0, distance: 60 }], { level, overdrive: false });
      recordHits(room, tower, advance, 1000); // nisan alma
      return recordHits(room, tower, advance, 4000).map((hit) => hit.at);
    });
    const overdrive = withClock((advance) => {
      const { room, tower } = overdriveScene([{ degrees: 0, distance: 60 }], { level, origin: 0 });
      const hits = recordHits(room, tower, advance, 600);
      assertOneHitPerShot(hits);
      return hits.map((hit) => hit.at);
    });
    assert.ok(normal.length >= 10, `normal lazer olculemedi: ${normal.length} vurus`);
    assert.ok(overdrive.length >= 3, `baslangicta yalnizca ${overdrive.length} vurus`);
    // Testin tiki kaba (50 ms): ara tik ve atis arasi araliklar tik sinirina
    // yuvarlaniyor, ortalama yine normal araligin yarisi (yarim tik payla).
    assert.ok(Math.abs(2 * meanGap(overdrive) - meanGap(normal)) <= TICK_MS / 2, `asiri yukleme araligi ${meanGap(overdrive).toFixed(1)} ms, normal ${meanGap(normal).toFixed(1)} ms (yarisi bekleniyordu)`);
  });
}

for (const level of [5, 10]) {
  test(`${level}. seviye: atis basina iki tik; kaynak ve isi yalnizca atista, normal lazerin ritminde harcaniyor`, () => {
    // Kulenin cevresi dusmanla dolu: her tik en az birini vuruyor, yani ayri
    // vurus anlari tik sayisi. Atis (kaynak ve isi tuketimi) normal lazerle ayni
    // ritimde; ara tik yalnizca vuruyor.
    const durationMs = (level >= 10 ? TWIN_REAL_MS : OVERDRIVE_REAL_MS) - 2 * TICK_MS;
    const normalShots = withClock((advance) => {
      const { room, tower } = overdriveScene([{ degrees: 0, distance: 60 }], { level, overdrive: false });
      recordHits(room, tower, advance, 1000); // nisan alma
      return recordHits(room, tower, advance, durationMs).length;
    });
    const { ticks, paid } = withClock((advance) => {
      const { room, tower } = overdriveScene(ringSpots(24, 60), { level, origin: 0 });
      let paid = 0;
      room.consumeTowerResources = function (source, ...rest) {
        if (source === tower) paid += 1;
        return Object.getPrototypeOf(this).consumeTowerResources.call(this, source, ...rest);
      };
      const hits = recordHits(room, tower, advance, durationMs);
      delete room.consumeTowerResources;
      assertOneHitPerShot(hits);
      return { ticks: new Set(hits.map((hit) => hit.at)).size, paid };
    });
    assert.ok(normalShots >= 10, `normal lazer olculemedi: ${normalShots} atis`);
    assert.ok(Math.abs(paid - normalShots) <= 1, `asiri yuklemede ${paid} atis, normal lazerde ${normalShots}`);
    assert.ok(Math.abs(ticks - 2 * paid) <= 1, `${paid} atista ${ticks} tik (iki kati bekleniyordu)`);
  });
}

for (const level of [5, 10]) {
  test(`${level}. seviye: overdrive kirişleri havadaki düşmanı da vurur`, () => {
    withClock((advance) => {
      const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }, { degrees: 0, distance: 120 }, { degrees: 180, distance: 90 }], { level });
      const air = [enemies[1], enemies[2]];
      for (const enemy of air) enemy.movementKind = "air";
      const before = air.map((enemy) => enemy.hp);
      const hits = recordHits(room, tower, advance, (level >= 10 ? TWIN_REAL_MS : OVERDRIVE_REAL_MS) + 200);
      assert.ok(hits.some((hit) => hit.id === enemies[0].id), "yerdeki dusman vurulmadi");
      air.forEach((enemy, index) => assert.ok(enemy.hp < before[index], `havadaki ${enemy.id} vurulmadi`));
    });
  });
}

test("ates edemedigi surede donulen yay sonradan vurulmuyor", () => {
  withClock((advance) => {
    // 3,75 sn'lik turda %40 ile %56 arasi ~124 ile ~214 derece. Dusman 170
    // derecede: kiris onun ustunden tam o sure icinde, enerjisizken geciyor.
    const { room, tower, enemies } = overdriveScene([{ degrees: 170, distance: 100 }], { origin: 0 });
    const startedAt = Date.now();
    const hpBefore = enemies[0].hp;
    recordHits(room, tower, advance, OVERDRIVE_REAL_MS * 0.4);
    // Enerji yok: kiris sonuyor, tur suruyor. Sayac sifir ki kesinti hemen
    // gorulsun (yoksa kiris sayac dolana kadar bir iki tik daha ciziliyor).
    tower.cooldownMs = 0;
    for (let elapsed = 0; Date.now() - startedAt < OVERDRIVE_REAL_MS * 0.56; elapsed += TICK_MS) {
      tower.energy = 0;
      runTicks(room, advance, TICK_MS);
      assert.equal(room.beams.has(mainBeamId(tower)), false, "enerjisiz kiris cizildi");
    }
    assert.equal(enemies[0].hp, hpBefore, "enerjisizken vuruldu");
    recordHits(room, tower, advance, OVERDRIVE_REAL_MS * 0.1);
    assert.equal(enemies[0].hp, hpBefore, "enerjisiz donulen yay enerji gelince vuruldu");
  });
});

test("kule dongude atlandiginda (askida) karanlikta donulen yay da vurulmuyor", () => {
  // Atakan ultisi kendi kulelerini 3 sn askiya aliyor (`offlineUntil`): kule
  // dongude hic calismiyor, kiris cizilmiyor. 10. seviyede 5 sn'lik turun
  // %10'u ile %70'i arasinda iki kiris birlikte ~9 ile ~351 derece arasini
  // karanlikta donuyor; 180 derecedeki dusmanin ustunden yalnizca o sirada
  // geciyorlar. Geri donen ilk atis o yayi toptan vurmamali. 330 derecedeki
  // dusmanin ustunden saat yonundeki kiris donuste geciyor: kule ates ediyor.
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: 180, distance: 150 }, { degrees: 330, distance: 150 }], { level: 10, origin: 0 });
    const [behind, after] = enemies;
    const hpBefore = behind.hp;
    recordHits(room, tower, advance, TWIN_REAL_MS * 0.1);
    tower.offlineUntil = Date.now() + TWIN_REAL_MS * 0.6;
    while (tower.offlineUntil > Date.now()) runTicks(room, advance, TICK_MS);
    const hits = recordHits(room, tower, advance, TWIN_REAL_MS * 0.3 + 4 * TICK_MS);
    assert.ok(hits.some((hit) => hit.id === after.id), "askidan donen kule donus yayindaki dusmani vurmadi");
    assert.equal(behind.hp, hpBefore, "askida donulen yay geri donunce vuruldu");
  });
});

test("sicak kulede de turun sonu vuruluyor: son atis bitise kadar tariyor", () => {
  // Isi freni atis araligini uzatiyor (95 derecede ~10 kat). Son atis bitisten
  // cok once kalabiliyordu: 3,75 sn'lik turda 2. sn'deki atis 199 derecede,
  // sonraki atis bitisten sonraya; 199-360 arasi hic vurulmuyordu. Son atis
  // artik kirisin bitise kadar gececegi yayi da tariyor.
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: -90, distance: 150 }], { level: 5, origin: 0 });
    const enemy = enemies[0];
    const hpBefore = enemy.hp;
    while (tower.debugOverdriveUntil > Date.now()) {
      Object.assign(tower, { temperature: 95, ammo: tower.maxAmmo, energy: tower.maxEnergy });
      runTicks(room, advance, TICK_MS);
    }
    assert.ok(room.getTowerFireInterval(tower) > 5 * room.getTowerFireInterval({ ...tower, temperature: 0 }), "isi freni araligi uzatmiyor, test bir sey olcmez");
    assert.ok(enemy.hp < hpBefore, "turun son ceyregindeki dusman hic vurulmadi");
  });
});

test("enerji bittiğinde özel lazer hasar vermez ve kiriş kesilir", () => {
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }]);
    tower.energy = 0;
    tower.cooldownMs = 0;
    const hp = enemies[0].hp;
    runTicks(room, advance, TICK_MS);
    assert.equal(enemies[0].hp, hp);
    assert.equal(room.beams.has(mainBeamId(tower)), false);
  });
});

test("ara tik de ates edebilmeyi istiyor: enerjisi biten kule ara tikte vurmaz, kiris kesilir", () => {
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }]);
    // Ilk atis ara tiki kuruyor; ara tik sayac yarilaninca vuracak.
    for (let i = 0; i < 20 && tower.debugOverdriveSubTicksLeft === 0; i++) recordHits(room, tower, advance, TICK_MS);
    assert.equal(tower.debugOverdriveSubTicksLeft, 1, "atis ara tik kurmadi");
    tower.energy = 0;
    const hp = enemies[0].hp;
    while (tower.cooldownMs > tower.debugOverdriveSubTickStepMs * tower.debugOverdriveSubTicksLeft) runTicks(room, advance, TICK_MS);
    assert.ok(tower.cooldownMs > 0, "olcum ara tik yerine atisa denk geldi");
    assert.equal(enemies[0].hp, hp, "ates edemeyen kule ara tikte vurdu");
    assert.equal(room.beams.has(mainBeamId(tower)), false, "kiris kesilmedi");
  });
});

test("asiri yuklemeyi baslatan atisin sayacinda da ara tik var: tur ilk atisindan once vurur", () => {
  withClock((advance) => {
    // Isaretli hedef menzilde; arkasindaki dusman menzil disinda, turun
    // basladigi yonde: yavas baslangicta turun ilk tikleri onu vuruyor.
    const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 40 }, { degrees: 0, distance: 120 }], { overdrive: false });
    const [target, behind] = enemies;
    target.hp = 1;
    target.trackingStackUntil = [Date.now() + 60_000];
    tower.facing = 0;
    let paid = 0;
    room.consumeTowerResources = function (source, ...rest) {
      if (source === tower) paid += 1;
      return Object.getPrototypeOf(this).consumeTowerResources.call(this, source, ...rest);
    };
    try {
      // Normal lazer isaretli hedefi olduruyor: asiri yukleme oldurme atisinin icinde basliyor.
      for (let i = 0; i < 40 && !(tower.debugOverdriveUntil > Date.now()); i++) recordHits(room, tower, advance, TICK_MS);
      assert.ok(tower.debugOverdriveUntil > Date.now(), "isaretli oldurme asiri yuklemeyi baslatmadi");
      assert.equal(room.enemies.has(target.id), false, "isaretli hedef olmedi");
      const paidAtStart = paid;
      let paidBeforeFirstHit;
      for (let i = 0; i < 10 && paidBeforeFirstHit === undefined; i++) {
        if (recordHits(room, tower, advance, TICK_MS).some((hit) => hit.id === behind.id)) paidBeforeFirstHit = paid - paidAtStart;
      }
      assert.equal(paidBeforeFirstHit, 0, "turun ilk vurusu atisla geldi: oldurme atisinin sayacinda ara tik yok");
    } finally {
      delete room.consumeTowerResources;
    }
  });
});

/* ------------------------------------------------------------------ */
/* Bitis, satis, isi                                                  */
/* ------------------------------------------------------------------ */

for (const level of [5, 9, 10]) {
  test(`${level}. seviye: kapanis vurusu yok; bitiste namlu basladigi yonden devam eder, normal lazer doner`, () => {
    withClock((advance) => {
      // Dusmanlar normal lazerin menzilinde: overdrive bitince normal lazer onlara donuyor.
      const origin = -90;
      const { room, tower } = overdriveScene(ringSpots(3, 70, -90), { level, origin });
      const afterEnd = [];
      room.damageEnemyFromTower = function (source, target, damage, ...rest) {
        if (source === tower && tower.debugSweepStartedAt > 0 && tower.debugOverdriveUntil <= Date.now()) afterEnd.push(target.id);
        return Object.getPrototypeOf(this).damageEnemyFromTower.call(this, source, target, damage, ...rest);
      };
      while (tower.debugOverdriveUntil > Date.now()) {
        Object.assign(tower, { temperature: 0, ammo: tower.maxAmmo, energy: tower.maxEnergy });
        runTicks(room, advance, TICK_MS);
      }
      Object.assign(tower, { temperature: 0, ammo: tower.maxAmmo, energy: tower.maxEnergy });
      runTicks(room, advance, TICK_MS);
      delete room.damageEnemyFromTower;
      assert.deepEqual(afterEnd, [], "bitisten sonra ritim disi vurus oldu");
      for (const id of twinBeamIds(tower)) assert.equal(room.beams.has(id), false, `${id} bitiste kalmadi`);
      assert.equal(tower.debugSweepStartedAt, 0, "tur kaydi kapanmadi");
      assert.ok(Math.abs(degrees(shortestAngleDelta(radians(origin), tower.facing))) < 1, `namlu ${degrees(tower.facing).toFixed(1)} derecede`);
      let normal = false;
      for (let elapsed = 0; elapsed < 800 && !normal; elapsed += TICK_MS) {
        normal = room.beams.get(mainBeamId(tower))?.overdrive === false;
        if (!normal) recordHits(room, tower, advance, TICK_MS);
      }
      assert.ok(normal, "normal lazer geri donmedi");
    });
  });
}

test("10. seviye: ates edemeyince ve hararette isinlar kalkar", () => {
  withClock((advance) => {
    const { room, tower } = overdriveScene([{ degrees: 0, distance: 60 }], { level: 10 });
    for (const id of twinBeamIds(tower)) assert.ok(room.beams.has(id));
    tower.energy = 0;
    tower.cooldownMs = 0;
    runTicks(room, advance, TICK_MS);
    for (const id of [mainBeamId(tower), ...twinBeamIds(tower)]) assert.equal(room.beams.has(id), false, `${id} kalmadi mi`);
  });

  withClock(() => {
    const { room, tower } = overdriveScene([{ degrees: 0, distance: 60 }], { level: 10 });
    room.triggerDebugLaserOverheat(tower);
    for (const id of [mainBeamId(tower), ...twinBeamIds(tower)]) assert.equal(room.beams.has(id), false);
    assert.equal(tower.debugSweepTwin, false);
    assert.equal(tower.debugOverdriveUntil, 0);
  });
});

test("asiri yuklemede satilan Debug Lazer'in kirisleri hemen kalkar", () => {
  withClock((advance) => {
    const { room, tower } = overdriveScene([{ degrees: 0, distance: 60 }], { level: 10 });
    room.broadcast = () => {};
    recordHits(room, tower, advance, TICK_MS);
    for (const id of twinBeamIds(tower)) assert.ok(room.beams.has(id));
    room.sellTower({ sessionId: "p1" }, { towerId: tower.id });
    assert.equal(room.towers.has(tower.id), false, "kule satilmadi");
    for (const id of [mainBeamId(tower), ...twinBeamIds(tower)]) assert.equal(room.beams.has(id), false, `${id} satistan sonra kaldi`);
  });
});

test("turun oldurmeleri \"Tarama\" damgasina giriyor", () => {
  withClock((advance) => {
    const { room, tower, enemies } = overdriveScene([{ degrees: 0, distance: 60 }, ...ringSpots(5, 130, 40)], { level: 5, overdrive: false });
    const stamps = [];
    room.sendComboStamp = (kind, source, options = {}) => {
      stamps.push({ kind, towerId: source.id, kills: options.kills });
      return true;
    };
    for (const enemy of enemies) Object.assign(enemy, { hp: 1, maxHp: 1 });
    const target = enemies[0];
    target.trackingStackUntil = [Date.now() + 5000];
    room.fireDebugLaser(tower, target);
    assert.ok(stamps.some((stamp) => stamp.kind === "markOverdrive"), "isaret damgasi yok");
    recordHits(room, tower, advance, OVERDRIVE_REAL_MS + 4 * TICK_MS);
    const sweep = stamps.filter((stamp) => stamp.kind === "sweepKills");
    assert.equal(sweep.length, 1, "tarama damgasi yok");
    assert.equal(sweep[0].kills, 5, "turun oldurmeleri sayilmadi");
    assert.equal(room.debugSweepRuns.has(tower.id), false, "kayit kapanmadi");
  });
});

/** Asiri yukleme boyunca dusmanlara inen toplam hasar ve vurulan dusman sayisi. */
function overdriveDamage(level, spots) {
  return withClock((advance) => {
    const { room, tower, enemies } = overdriveScene(spots, { level });
    room.towerDamageRandom = () => 0.5;
    const before = enemies.map((enemy) => enemy.hp);
    recordHits(room, tower, advance, (level >= 10 ? TWIN_REAL_MS : OVERDRIVE_REAL_MS) + 200);
    const dealt = enemies.map((enemy, index) => before[index] - enemy.hp);
    return { total: dealt.reduce((sum, value) => sum + value, 0), touched: dealt.filter((value) => value > 0).length };
  });
}

test("10. seviye gercek bir yukseltme: tek hedefte de cevredeki kalabalikta da 9. seviyeden guclu", () => {
  const single = [{ degrees: 0, distance: 60 }];
  assert.ok(overdriveDamage(10, single).total >= overdriveDamage(9, single).total, "tek hedefte 10. seviye 9'un altinda");
  const ring = ringSpots(9, 150, 20);
  const nine = overdriveDamage(9, ring);
  const ten = overdriveDamage(10, ring);
  assert.equal(nine.touched, 9, "9. seviyenin turu halkanin tamamina degmedi");
  assert.equal(ten.touched, 9, "10. seviyenin turu halkanin tamamina degmedi");
  assert.ok(ten.total >= nine.total * 1.5, `halkada 10. seviye ${ten.total.toFixed(0)}, 9. seviye ${nine.total.toFixed(0)}`);
});

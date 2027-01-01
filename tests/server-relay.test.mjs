/**
 * Sunucu (warrior-2): Yuk Dengeleme (MatchRoom + packages/shared/src/server-relay).
 *
 * Sahibin kurallari (8 Aralik 2026):
 * - Bagli kule (A) kendi menzilinde hedef bulamazsa ortaginin (B) konumundan
 *   ve B'nin menzilinde ates ediyor. 1 Ocak 2027: hedef B'nin nisan aldigi
 *   dusman, atis B'nin namlusundan ve baktigi yone (namlusu olmayan B'de eski
 *   kural: A'nin hedefleme kipi, B'nin govde merkezi). A kendi araligi ve kendi mermi/enerji/isisiyla
 *   atiyor; B hicbir sey harcamiyor.
 * - Hasar A'nin hasari eksi aktarim kaybi (10 - Sunucu seviyesi, en az 1 hasar;
 *   10. seviyede %100); birden cok Sunucu ayni cifti bagliyorsa en yuksek
 *   seviyelisi. Oldurme A'nin.
 * - Aktaranlar yalnizca standart tek hedef atis ve Debug Lazer'in normal
 *   isini. Aktarilan isinin oldurdugu isaretli dusman asiri yuklemeyi acmiyor.
 * - Sunucu: 100'luk enerji deposu, mermi deposu yok, bosta isletme enerjisi
 *   yok; aktarimda atis basina 12 x A'nin atis araligi (sn). Yetmezse aktarim
 *   yok. Yikik ya da Tukenmis Sunucu aktarmiyor.
 * - Deneyim bedeli yalnizca Sunucu icin carpanli: 6-9. seviye x2, 10. x4.
 * - Menzil ve soguma paylasimi ve bilgi sistemi yok.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom } from "./helpers/match-room-harness.mjs";
import {
  SERVER_LINK_LIMIT,
  SERVER_RELAY_ENERGY_PER_SECOND,
  TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS,
  canTowerHostServerRelay,
  canTowerRelayThroughServer,
  getServerLevelExpMultiplier,
  getServerRelayDamage,
  getServerRelayDamageLoss,
  getServerRelayShotEnergy,
  getTowerLevelExpCost,
  cardCatalog,
  gridToWorld,
  towerCatalog
} from "../packages/shared/dist/index.js";
import { takeCard, RITIM_YIGINI, ritimEsyasi } from "./helpers/cards.mjs";

const RITIM = ritimEsyasi(cardCatalog);

const client = { sessionId: "p1", send() {} };
const definitions = new Map(Object.values(towerCatalog).flat().map((definition) => [definition.id, definition]));
const definition = (id) => definitions.get(id);

test("aktarim kaybi seviyeye gore 9 -> 0; tasan seviye kirpiliyor, atis en az 1 hasar", () => {
  for (let level = 1; level <= 10; level += 1) assert.equal(getServerRelayDamageLoss(level), 10 - level);
  assert.equal(getServerRelayDamageLoss(0), 9);
  assert.equal(getServerRelayDamageLoss(14), 0);
  assert.equal(getServerRelayDamageLoss(Number.NaN), 9);
  assert.equal(getServerRelayDamage(12, 9), 3);
  assert.equal(getServerRelayDamage(5, 9), 1, "en az 1");
  assert.equal(getServerRelayDamage(12, 0), 12);
  assert.equal(getServerRelayDamage(0, 9), 0, "hasarsiz atis hasar kazanmiyor");
  assert.equal(SERVER_LINK_LIMIT, 2);
});

test("aktarimin enerjisi: saniyede 12, atis basina 12 x atis araligi (sn)", () => {
  assert.equal(SERVER_RELAY_ENERGY_PER_SECOND, 12);
  assert.ok(Math.abs(getServerRelayShotEnergy(720) - 8.64) < 1e-9);
  assert.equal(getServerRelayShotEnergy(1000), 12);
  assert.equal(getServerRelayShotEnergy(-5), 0);
});

test("deneyim bedeli: yalnizca Sunucu 6-9. seviyede x2, 10. seviyede x4; toplam 14.504", () => {
  const server = definition("warrior-2");
  const steps = Array.from({ length: 9 }, (_, index) => getTowerLevelExpCost(server.cost, index + 1, server.id));
  assert.deepEqual(steps, [148, 296, 444, 592, 1480, 1776, 2072, 2368, 5328]);
  assert.equal(steps.reduce((sum, value) => sum + value, 0), 14504);
  const normal = Array.from({ length: 9 }, (_, index) => getTowerLevelExpCost(server.cost, index + 1));
  assert.equal(normal.reduce((sum, value) => sum + value, 0), 6660, "kimliksiz cagri normal bedel");
  const laser = definition("warrior-5");
  for (let level = 1; level < 10; level += 1) {
    assert.equal(getTowerLevelExpCost(laser.cost, level, laser.id), getTowerLevelExpCost(laser.cost, level), "oteki kulede kimlik bir sey degistirmiyor");
  }
  assert.deepEqual([2, 5, 6, 9, 10].map(getServerLevelExpMultiplier), [1, 1, 2, 2, 4]);
});

test("kim aktarir: tek hedef balistik atis ve Debug Lazer; aura, kaynak, duvar, ozel yurutucu ve kendi dongusu olanlar aktarmaz", () => {
  for (const id of ["warrior-1", "warrior-4", "warrior-5", "warrior-6", "zeynep-1", "onur-2"]) {
    assert.equal(canTowerRelayThroughServer(definition(id)), true, `${id} aktarmali`);
  }
  for (const id of ["warrior-2", "warrior-3", "warrior-7", "warrior-8", "wall-1", "repair-depot-1", "warehouse-1", "zeynep-2", "zeynep-3", "zeynep-6", "zeynep-7", "zeynep-8", "zeynep-9", "archer-1", "archer-2", "archer-3", "archer-4", "archer-5", "archer-6", "onur-1"]) {
    assert.equal(canTowerRelayThroughServer(definition(id)), false, `${id} aktarmamali`);
  }
  // Alan olarak (ortak): ates eden ya da aura yuruten her kule; kaynak, duvar, depo ve Sunucu degil.
  for (const id of ["warrior-1", "warrior-3", "warrior-5", "zeynep-2", "zeynep-7"]) assert.equal(canTowerHostServerRelay(definition(id)), true, id);
  for (const id of ["warrior-2", "warrior-7", "warrior-8", "wall-1", "repair-depot-1", "warehouse-1"]) assert.equal(canTowerHostServerRelay(definition(id)), false, id);
});

/** Haritayi tarayip kosulu tutan ilk kurulabilir kareye kurar (`characterId`: baska operatorun kulesi). */
function buildWhere(room, definitionId, accepts = () => true, characterId) {
  const map = room.activeMap;
  const player = room.state.players.get("p1");
  const own = player.characterId;
  if (characterId) player.characterId = characterId;
  try {
    for (let row = 1; row < map.rows - 1; row += 1) {
      for (let col = 1; col < map.cols - 1; col += 1) {
        const world = gridToWorld(col, row, map);
        if (!accepts(world) || !room.canPlaceTower(world.x, world.y, definitionId, "horizontal")) continue;
        room.placeTower(client, { x: world.x, y: world.y, definitionId }, { free: true, ignoreLimit: true });
        const tower = [...room.towers.values()].at(-1);
        if (tower?.definition.id === definitionId && Math.hypot(tower.x - world.x, tower.y - world.y) < 34) return tower;
      }
    }
  } finally {
    player.characterId = own;
  }
  throw new Error(`${definitionId} icin uygun yer yok`);
}

const near = (other, min, max) => (world) => {
  const gap = Math.hypot(world.x - other.x, world.y - other.y);
  return gap >= min && gap <= max;
};

const far = (others, gap) => (world) => others.every((other) => Math.hypot(world.x - other.x, world.y - other.y) >= gap);

/**
 * Sunucu, A ve B kuruluyor; A ve B birbirinden uzak (A'nin menzili B'nin
 * alanina degmiyor), Sunucu ikisinden de uzak. Ikisi de baglaniyor.
 */
function setup(shooterId = "warrior-1", hostId = "warrior-4", options = {}) {
  const room = createRoom("warrior");
  const messages = [];
  room.broadcast = (type, payload) => messages.push({ type, payload });
  room.clients = [client];
  room.towerCriticalRandom = () => 1;
  const server = buildWhere(room, "warrior-2");
  const shooter = buildWhere(room, shooterId, far([server], 4 * 34));
  const host = buildWhere(room, hostId, far([server, shooter], options.gap ?? 9 * 34), hostId.startsWith("zeynep") ? "zeynep" : undefined);
  const link = (serverTower, tower) => room.linkServerTower(client, { serverTowerId: serverTower.id, targetTowerId: tower.id });
  link(server, shooter);
  link(server, host);
  // Mermi ayni tikte carpip silinebiliyor: dogan merminin kaydi dogum aninda.
  const born = new Map();
  const broadcastSpawn = room.broadcastProjectileSpawn.bind(room);
  room.broadcastProjectileSpawn = (projectile) => {
    born.set(projectile.id, { ...projectile });
    return broadcastSpawn(projectile);
  };
  return { room, messages, server, shooter, host, link, born };
}

function spawnAt(room, x, y, overrides = {}) {
  room.spawnEnemy();
  const enemy = [...room.enemies.values()].at(-1);
  Object.assign(enemy, {
    type: "grunt", x, y, hp: 1_000_000, maxHp: 1_000_000, shield: 0, maxShield: 0, armor: 0,
    moveVx: 0, moveVy: 0, golemStacks: undefined,
    damageResistances: {}, hitTypeResistances: {}, statusResistances: {}, ...overrides
  });
  room.rebuildEnemyGrid();
  return enemy;
}

/** Ortak kendi atisini yapmiyor (mermisi bitik) ama namlusu dusmani izliyor: harcama ve hasar aktarimdan. */
function silence(tower) {
  tower.ammo = 0;
  tower.rawAmmo = 0;
}

/** Ortagin alaninin icinde, namlusundan uzakta bir nokta: menzilin `share` kati. */
const inside = (room, host, angle = 0, share = 0.75) => {
  const reach = room.getServerRelayRange(host) * share;
  return [host.x + Math.cos(angle) * reach, host.y + Math.sin(angle) * reach];
};

const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Tik: dusmanlar yurumuyor (konum sabit), kuleler ve mermiler isliyor. */
function tick(room, ms = 50) {
  room.rebuildEnemyGrid();
  room.resetAuraSlows();
  room.updateTowers(ms);
  room.updateProjectiles(ms / 1000);
  room.updateBeams(ms);
}

const spawns = (messages) => messages.filter((message) => message.type === "projectile:spawn").map((message) => message.payload);

test("bosta kalan bagli kule ortaginin alanindaki dusmana ates ediyor: namlu doner, mermi ortagin namlusundan, hasar eksi 9, oldurme A'nin", () => {
  const { room, messages, server, shooter, host, born } = setup();
  const enemy = spawnAt(room, ...inside(room, host, 0.6));
  assert.ok(Math.hypot(enemy.x - shooter.x, enemy.y - shooter.y) > room.getTowerRange(shooter) + 20, "dusman A'nin menzilinde: test bir sey olcmez");
  assert.ok(Math.hypot(enemy.x - host.x, enemy.y - host.y) < room.getTowerRange(host), "dusman B'nin alaninda degil");
  // B kendi atisini yapmasin: B'nin harcamasi aktarimdan gelmemeli.
  silence(host);
  // B'nin calisma enerjisi aktarimdan bagimsiz; atis bedeli odemedigi cagridan.
  const hostBefore = { ammo: host.ammo, temperature: host.temperature, damageDealt: host.damageDealt };
  const paid = [];
  const pay = room.consumeTowerResources.bind(room);
  room.consumeTowerResources = (tower, ...rest) => { paid.push(tower.id); return pay(tower, ...rest); };
  const drawn = [];
  // Bedel atistan onceki araliktan: atisin kendi isisi sonraki araligi uzatiyor.
  const interval = room.getTowerFireInterval(shooter);
  const consume = room.consumeTowerEnergy.bind(room);
  room.consumeTowerEnergy = (tower, amount, now) => {
    if (tower === server) drawn.push({ amount, interval });
    return consume(tower, amount, now);
  };
  const damageOf = room.getTowerDamage(shooter);
  let relayed;
  for (let index = 0; index < 120 && !relayed; index += 1) {
    tick(room);
    relayed = spawns(messages).find((payload) => payload.relay);
  }
  assert.ok(relayed, "aktarim yok");
  assert.deepEqual(relayed.relay, { serverId: server.id, towerId: shooter.id, partnerId: host.id });
  assert.equal(relayed.definitionId, shooter.definition.id, "A'nin kendi mermisi");
  const projectile = born.get(relayed.id);
  assert.ok(projectile, "merminin kaydi yok");
  assert.equal(projectile.towerId, shooter.id);
  assert.ok(Math.abs(projectile.damage - getServerRelayDamage(damageOf, 9)) < 1e-6, `hasar ${projectile.damage} != ${damageOf} - 9`);
  // Mermi B'nin namlu agzindan, namlunun baktigi yone.
  const heading = Math.atan2(projectile.vy, projectile.vx);
  assert.ok(angleGap(heading, host.facing) < 1e-9, "mermi B'nin namlusundan yamuk");
  const muzzle = room.getTowerMuzzleDistance(host);
  assert.ok(muzzle > 0);
  assert.ok(Math.hypot(projectile.x - host.x - Math.cos(host.facing) * muzzle, projectile.y - host.y - Math.sin(host.facing) * muzzle) < 1e-6, "mermi B'nin namlu agzindan cikmiyor");
  // A hedefe dondu: kaba nisanda namlu hedefi konisine alinca duruyor
  // (sahibin istegi, 2026-12-10), hedefin tam yerine oturmuyor.
  const facingError = Math.abs(Math.atan2(Math.sin(shooter.facing - Math.atan2(enemy.y - shooter.y, enemy.x - shooter.x)), Math.cos(shooter.facing - Math.atan2(enemy.y - shooter.y, enemy.x - shooter.x))));
  assert.ok(facingError <= TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS + 1e-9, `A hedefe donmedi (${facingError})`);
  // Sunucu'nun enerjisi: 12 x A'nin atis araligi (sn).
  assert.equal(drawn.length, 1);
  assert.ok(Math.abs(drawn[0].amount - getServerRelayShotEnergy(drawn[0].interval)) < 1e-9);
  assert.ok(Math.abs(server.energy - (100 - drawn[0].amount)) < 1e-9);
  // A kendi kaynagini harciyor, B hicbir sey.
  assert.ok(shooter.ammo < shooter.maxAmmo, "A mermi harcamadi");
  assert.deepEqual({ ammo: host.ammo, temperature: host.temperature, damageDealt: host.damageDealt }, hostBefore);
  assert.ok(paid.length > 0 && !paid.includes(host.id), "B atis bedeli odedi");
  // Mermi carpiyor; hasar ve oldurme A'nin.
  const hpBefore = enemy.hp;
  for (let index = 0; index < 80 && enemy.hp === hpBefore; index += 1) tick(room);
  assert.ok(enemy.hp < hpBefore, "aktarilan mermi carpmadi");
  assert.ok(shooter.damageDealt > 0);
  assert.equal(host.damageDealt, 0);
  // Panelin okumasi: aktaran kule "hedefsiz" degil.
  assert.notEqual(room.getTowerActivity(shooter), "target");
});

test("aktarilan atisin oldurmesi ates eden kulenin: oldurme sayaci ve hasar A'da", () => {
  const { room, messages, shooter, host } = setup();
  silence(host);
  const enemy = spawnAt(room, host.x + 4, host.y, { hp: 1, maxHp: 1 });
  for (let index = 0; index < 160 && room.enemies.has(enemy.id); index += 1) tick(room);
  assert.equal(room.enemies.has(enemy.id), false, "dusman olmedi");
  assert.ok(spawns(messages).some((payload) => payload.relay?.towerId === shooter.id));
  assert.equal(shooter.killCount, 1);
  assert.equal(host.killCount ?? 0, 0);
});

test("kendi menzilinde hedefi olan kule aktarmiyor; enerjisi yetmeyen Sunucu aktarmiyor; yikik ya da Tukenmis Sunucu aktarmiyor", () => {
  {
    const { room, messages, shooter, host } = setup();
    silence(host);
    spawnAt(room, host.x + 4, host.y);
    spawnAt(room, shooter.x + 8, shooter.y);
    for (let index = 0; index < 60; index += 1) tick(room);
    const shots = spawns(messages).filter((payload) => payload.definitionId === shooter.definition.id);
    assert.ok(shots.length > 0, "A atmadi");
    assert.ok(shots.every((payload) => !payload.relay), "kendi hedefi varken aktardi");
  }
  for (const disable of [
    (server) => { server.energy = 1; },
    (server) => { server.hp = 0; },
    (server, room) => { server.offlineUntil = room.runtime.now() + 60_000; },
    (server) => { server.standby = true; }
  ]) {
    const { room, messages, server, shooter, host } = setup();
    silence(host);
    disable(server, room);
    spawnAt(room, host.x + 4, host.y);
    for (let index = 0; index < 80; index += 1) tick(room);
    assert.equal(spawns(messages).some((payload) => payload.relay), false, "aktarim olmamaliydi");
    assert.equal(shooter.turnTargetId, "", "A bos kalmali");
  }
});

test("Debug Lazer ucani kendi menzilinde vuruyor", () => {
  const { room, shooter, host } = setup("warrior-5", "warrior-1");
  silence(host);
  spawnAt(room, shooter.x + 4, shooter.y, { movementKind: "air" });
  for (let index = 0; index < 80; index += 1) tick(room);
  assert.ok(shooter.damageDealt > 0, "lazer ucani vurmadi");
});

test("Debug Lazer ortaginin menzilindeki ucana da aktariyor", () => {
  const { room, shooter, host } = setup("warrior-5", "warrior-1");
  silence(host);
  spawnAt(room, host.x + 4, host.y, { movementKind: "air" });
  for (let index = 0; index < 120; index += 1) tick(room);
  assert.ok(shooter.damageDealt > 0, "lazer ucana aktarmadi");
});

test("A'nin hedefleyemedigi dusmana aktarim yok: havayi vuramayan lazer aktarmaz, Takipci aktarir", () => {
  {
    const { room, messages, shooter, host } = setup("warrior-5", "warrior-1");
    shooter.definition = { ...shooter.definition, engine: { ...shooter.definition.engine, canHitAir: false } };
    silence(host);
    spawnAt(room, host.x + 4, host.y, { movementKind: "air" });
    for (let index = 0; index < 80; index += 1) tick(room);
    assert.equal([...room.beams.values()].some((beam) => beam.relay), false, "lazer havaya aktardi");
    assert.equal(spawns(messages).some((payload) => payload.relay), false);
  }
  {
    const { room, messages, shooter, host } = setup("warrior-1", "warrior-5");
    spawnAt(room, host.x + 4, host.y, { movementKind: "air" });
    let relayed = false;
    for (let index = 0; index < 120 && !relayed; index += 1) {
      tick(room);
      relayed = spawns(messages).some((payload) => payload.relay?.towerId === shooter.id);
    }
    assert.ok(relayed, "Takipci havadaki dusmana aktarmadi");
  }
});

test("Debug Lazer'in normal isini aktariliyor (B'nin namlusundan, x guc); aktarilan isinla olen isaretli dusman asiri yuklemeyi acmiyor", () => {
  const { room, server, shooter, host } = setup("warrior-5", "warrior-1");
  silence(host);
  const enemy = spawnAt(room, ...inside(room, host));
  const damageOf = room.getTowerDamage(shooter);
  const hits = [];
  const damage = room.damageEnemy.bind(room);
  room.damageEnemy = (target, amount, ...rest) => {
    if (rest[6] === shooter.id) hits.push(amount);
    return damage(target, amount, ...rest);
  };
  let beam;
  for (let index = 0; index < 120 && !beam; index += 1) {
    tick(room);
    beam = [...room.beams.values()].find((candidate) => candidate.relay);
  }
  assert.ok(beam, "lazer aktarmadi");
  // Aktarilan kusurat kulede birikiyor (vurus tam sayi): birkac isinda bir 1 hasar iniyor.
  for (let index = 0; index < 120 && !enemy.reactions?.trace; index += 1) tick(room);
  assert.equal(enemy.reactions?.trace?.type, "light");
  assert.deepEqual(beam.relay, { serverId: server.id, towerId: shooter.id, partnerId: host.id });
  assert.equal(beam.id, `beam-${shooter.id}`);
  const muzzle = room.getTowerMuzzleDistance(host);
  assert.ok(Math.hypot(beam.x1 - host.x - Math.cos(host.facing) * muzzle, beam.y1 - host.y - Math.sin(host.facing) * muzzle) < 1e-6, "isin B'nin namlu agzindan cikmiyor");
  assert.ok(angleGap(Math.atan2(beam.y2 - beam.y1, beam.x2 - beam.x1), host.facing) < 1e-6, "isin B'nin namlusundan yamuk");
  assert.ok(hits.length > 0 && Math.abs(hits[0] - getServerRelayDamage(damageOf, 9)) < 1e-6, `isin hasari ${hits[0]} != ${damageOf} - 9`);
  const wire = room.getSnapshot().beams.find((candidate) => candidate.id === beam.id);
  assert.deepEqual(wire.relay, beam.relay, "telde aktarim alani yok");
  // Isaretli ve cani bitmek uzere: aktarilan isin olduruyor, asiri yukleme acilmiyor.
  room.applyTrackingStacks(enemy, room.runtime.now() + 60_000, 1);
  enemy.hp = 1;
  for (let index = 0; index < 60 && room.enemies.has(enemy.id); index += 1) tick(room);
  assert.equal(room.enemies.has(enemy.id), false, "dusman olmedi");
  assert.equal(shooter.debugOverdriveUntil, 0, "aktarilan isin asiri yuklemeyi acti");
});

test("aktarmayan kule (Izolasyon) bagli olsa da ortaginin alanina ates etmiyor", () => {
  const { room, messages, host } = setup("warrior-3", "warrior-1");
  silence(host);
  spawnAt(room, host.x + 4, host.y);
  for (let index = 0; index < 80; index += 1) tick(room);
  assert.equal(spawns(messages).some((payload) => payload.relay), false);
});

test("namlusu aktarima uygun olmayan ortaktan atis yok: asiri yukleme turu, bekleme, bos enerji", () => {
  for (const [name, disable] of [
    ["asiri yukleme", (host, room) => { host.debugOverdriveUntil = room.runtime.now() + 60_000; host.debugSweepStartedAt = room.runtime.now(); host.debugSweepOrigin = 0; }],
    ["bekleme", (host) => { host.standby = true; }],
    ["bos enerji", (host) => { host.energy = 0; host.energyDepletedAt = 1; }]
  ]) {
    const { room, messages, shooter, host } = setup("warrior-1", "warrior-5");
    // Once hazir: ortagin eski hedefi kalip aktarimi surdurmemeli.
    spawnAt(room, ...inside(room, host));
    for (let index = 0; index < 80; index += 1) tick(room);
    assert.ok(spawns(messages).some((payload) => payload.relay?.towerId === shooter.id), `${name}: aktarim hic baslamadi`);
    disable(host, room);
    messages.length = 0;
    for (let index = 0; index < 80; index += 1) tick(room);
    assert.equal(spawns(messages).some((payload) => payload.relay), false, name);
  }
});

test("hedef ortagin nisan aldigi dusman: ortagin vuramadigi ucana aktarim yok", () => {
  const { room, messages, host } = setup("warrior-1", "warrior-4");
  host.definition = { ...host.definition, engine: { ...host.definition.engine, canHitAir: false } };
  spawnAt(room, ...inside(room, host), { movementKind: "air" });
  for (let index = 0; index < 80; index += 1) tick(room);
  assert.equal(spawns(messages).some((payload) => payload.relay), false);
  const ground = spawnAt(room, ...inside(room, host, 1.6));
  const targets = new Set();
  const spawn = room.spawnTowerProjectile.bind(room);
  room.spawnTowerProjectile = (tower, target, relay, ...rest) => { if (relay) targets.add(target.id); return spawn(tower, target, relay, ...rest); };
  for (let index = 0; index < 160; index += 1) tick(room);
  assert.deepEqual([...targets], [ground.id]);
});

test("namlusu olmayan ortak (Izolasyon): eski kural, atis govde merkezinden hedefe", () => {
  const { room, messages, host, born } = setup("warrior-1", "warrior-3");
  const enemy = spawnAt(room, ...inside(room, host, 0.6));
  let relayed;
  for (let index = 0; index < 120 && !relayed; index += 1) {
    tick(room);
    relayed = spawns(messages).find((payload) => payload.relay);
  }
  assert.ok(relayed, "aktarim yok");
  const projectile = born.get(relayed.id);
  assert.ok(Math.hypot(projectile.x - host.x, projectile.y - host.y) < 1e-6);
  assert.ok(angleGap(Math.atan2(projectile.vy, projectile.vx), Math.atan2(enemy.y - host.y, enemy.x - host.x)) < 1e-6);
});

test("mermisi bitik kaba nisanli ortak: aktarilan atisin iskasi ortagin namlusunu aratiyor, sonunda vuruyor", () => {
  const { room, server, shooter, host } = setup("warrior-1", "warrior-1");
  silence(host);
  const enemy = spawnAt(room, ...inside(room, host, 0, 0.9));
  // Namlu koninin kenarinda: ilk yon dusmani iskaliyor.
  host.facing = TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS * 0.95;
  const hp = enemy.hp;
  const directions = new Set();
  for (let index = 0; index < 1200 && enemy.hp === hp; index += 1) {
    shooter.ammo = shooter.maxAmmo; shooter.energy = shooter.maxEnergy; shooter.temperature = 0; server.energy = 100; host.energy = host.maxEnergy;
    tick(room);
    directions.add(host.facing.toFixed(4));
  }
  assert.ok(directions.size > 1, "ortagin namlusu yerinden oynamadi");
  assert.ok(enemy.hp < hp, "aktarilan atislar hic vurmadi");
  assert.equal(host.damageDealt, 0);
});

/** Aktarilan atis sayisi; kaynaklar her tikte dolu, ortagin mermisi `silent` ise bos. */
function countRelays(state, ticks, silent = true) {
  const { room, server, shooter, host } = state;
  let shots = 0;
  const spawn = room.spawnTowerProjectile.bind(room);
  room.spawnTowerProjectile = (tower, target, relay, ...rest) => { if (relay) shots += 1; return spawn(tower, target, relay, ...rest); };
  for (let index = 0; index < ticks; index += 1) {
    for (const tower of room.towers.values()) { tower.energy = tower.maxEnergy; tower.temperature = 0; tower.heatLocked = false; tower.ammo = tower.maxAmmo; }
    if (silent) silence(host);
    tick(room);
  }
  return shots;
}

test("nisan almayan atan (Jackpot), mermisi bitik ortak: iska ortagin namlusunu aratiyor", () => {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  room.clients = [client];
  room.towerCriticalRandom = () => 1;
  const server = buildWhere(room, "warrior-2");
  const shooter = buildWhere(room, "onur-2", far([server], 4 * 34), "onur");
  const host = buildWhere(room, "warrior-1", far([server, shooter], 9 * 34));
  for (const tower of [shooter, host]) room.linkServerTower(client, { serverTowerId: server.id, targetTowerId: tower.id });
  const enemy = spawnAt(room, ...inside(room, host, 0, 0.9));
  host.facing = TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS * 0.95;
  const hp = enemy.hp;
  assert.ok(countRelays({ room, server, shooter, host }, 1200) > 1);
  assert.ok(enemy.hp < hp, "Jackpot'un aktarilan atislari hic vurmadi");
});

test("iki ortakli kule hazir olmayan ortagi beklemiyor", () => {
  const state = setup("warrior-5", "zeynep-1", { gap: 6 * 34 });
  const { room, server, shooter, host, link } = state;
  const other = buildWhere(room, "warrior-5", far([server, shooter, host], 5 * 34));
  const second = buildWhere(room, "warrior-2", far([server, shooter, host, other], 2 * 34));
  link(second, shooter);
  link(second, other);
  // Ilk ortagin namlusu hedefinde ama dogrultusu hep bos: hicbir zaman hazir degil.
  const onLine = room.isOnBarrelLine.bind(room);
  room.isOnBarrelLine = (tower, enemy) => tower !== host && onLine(tower, enemy);
  spawnAt(room, ...inside(room, host));
  spawnAt(room, ...inside(room, other));
  assert.ok(countRelays(state, 400, false) > 3, "hazir ortak denenmedi");
  assert.equal(shooter.serverRelayLock.partnerId, other.id);
});

for (const partner of ["zeynep-1", "warrior-1", "warrior-4", "warrior-6"]) {
  test(`lazer: kendisi vurabilen ${partner} ortaktan aktarim ac kalmiyor`, () => {
    for (const share of [0.5, 0.9]) for (const offset of [-0.95, -0.4, 0.4, 0.95]) {
      const state = setup("warrior-5", partner, { gap: 6 * 34 });
      const enemy = spawnAt(state.room, ...inside(state.room, state.host, 0, share));
      state.host.facing = TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS * offset;
      const shots = countRelays(state, 600, false);
      assert.ok(state.host.damageDealt > 0, "ortak vurmuyor: test bir sey olcmez");
      assert.ok(shots > 3, `menzil ${share}, sapma ${offset}: ${shots} aktarim, dusman ${enemy.type}`);
    }
  });
}

test("ayni cifti birden cok Sunucu bagliyorsa en yuksek seviyelisi: gucu o, enerji ondan", () => {
  const { room, messages, server, shooter, host, link, born } = setup();
  const second = buildWhere(room, "warrior-2", far([server, shooter, host], 2 * 34));
  second.level = 5;
  link(second, shooter);
  link(second, host);
  silence(host);
  spawnAt(room, host.x + 4, host.y);
  const damageOf = room.getTowerDamage(shooter);
  let relayed;
  for (let index = 0; index < 120 && !relayed; index += 1) {
    tick(room);
    relayed = spawns(messages).find((payload) => payload.relay);
  }
  assert.ok(relayed);
  assert.equal(relayed.relay.serverId, second.id);
  assert.ok(Math.abs(born.get(relayed.id).damage - getServerRelayDamage(damageOf, getServerRelayDamageLoss(5))) < 1e-6);
  assert.equal(server.energy, 100, "dusuk seviyeli Sunucu enerji verdi");
  assert.ok(second.energy < 100);
});

test("Sunucu: mermi deposu yok, 100'luk enerji deposu, bosta enerji yakmiyor; bag menzil ve soguma paylastirmiyor; telde bilgi yok", () => {
  const { room, server, shooter, host, link } = setup();
  assert.equal(server.maxAmmo, 0);
  assert.equal(server.ammo, 0);
  assert.equal(server.maxEnergy, 100);
  for (let index = 0; index < 40; index += 1) tick(room);
  assert.equal(server.energy, 100, "bosta enerji yakti");
  const linkedRange = room.getTowerRange(shooter);
  const linkedCooling = room.getTowerCoolingPerSecond(shooter);
  link(server, shooter);
  assert.deepEqual(server.linkedTowerIds, [host.id]);
  assert.equal(room.getTowerRange(shooter), linkedRange, "bag menzili degistiriyordu");
  assert.equal(room.getTowerCoolingPerSecond(shooter), linkedCooling, "bag sogumayi degistiriyordu");
  const wire = room.getSnapshot().towers.find((tower) => tower.id === server.id);
  assert.equal("serverKnowledge" in wire, false);
  assert.equal("serverKnowledge" in server, false);
  // Panel: Sunucu atis bedeli ve calisma enerjisi gostermiyor.
  const stats = room.getTowerStatsBlock(server, "p1");
  assert.equal(stats.am, undefined);
  assert.equal(stats.ec, undefined);
  assert.equal(stats.oe, undefined);
});

test("Sunucu'yu yukseltmek carpanli deneyim istiyor (5 -> 6: 1.480), altin normal tablo", () => {
  const { room, server } = setup();
  const player = room.state.players.get("p1");
  server.level = 5;
  player.experience = 1479;
  room.upgradeTower(client, { towerId: server.id });
  assert.equal(server.level, 5, "eksik deneyimle yukseldi");
  player.experience = 1480;
  room.upgradeTower(client, { towerId: server.id });
  assert.equal(server.level, 6);
  assert.equal(player.experience, 0);
});

test("co-op: takim arkadasinin Sunucu'su kulemi bagliyor; aktarilan atisin oldurmesi ve altini benim kulemin, enerji onun Sunucu'sundan", () => {
  const { room, messages, server, shooter, host } = setup();
  const p1 = room.state.players.get("p1");
  room.state.players.set("p2", { ...p1, id: "p2", name: "Arkadas", slot: 1, gold: 0, skillCooldowns: [], runModifiers: [], ownedCardIds: [], hiredWorkers: [] });
  p1.slot = 0;
  // Sunucu ve ortak arkadasin; ates eden kule benim.
  server.ownerId = "p2";
  host.ownerId = "p2";
  silence(host);
  const goldBefore = { p1: p1.gold, p2: room.state.players.get("p2").gold };
  const enemy = spawnAt(room, host.x + 4, host.y, { hp: 1, maxHp: 1 });
  for (let index = 0; index < 160 && room.enemies.has(enemy.id); index += 1) tick(room);
  assert.equal(room.enemies.has(enemy.id), false, "dusman olmedi");
  const relayed = spawns(messages).find((payload) => payload.relay);
  assert.deepEqual(relayed?.relay, { serverId: server.id, towerId: shooter.id, partnerId: host.id });
  assert.equal(shooter.killCount, 1, "oldurme ates eden kulenin");
  assert.ok(p1.gold > goldBefore.p1, "altin ates eden kulenin sahibine");
  assert.ok(server.energy < 100, "enerji arkadasin Sunucu'sundan cekilmedi");
  const kill = [...room.killEvents.values()].at(-1);
  assert.equal(kill?.ownerId, "p1");
});

test("olu bolgeli kule (Jackpot) aktarimda ortagin alanina vurabiliyor: olu bolge atisin ciktigi yerden, ortagin alaniyla", () => {
  const room = createRoom("warrior");
  const messages = [];
  room.broadcast = (type, payload) => messages.push({ type, payload });
  room.clients = [client];
  room.towerCriticalRandom = () => 1;
  const server = buildWhere(room, "warrior-2");
  const shooter = buildWhere(room, "onur-2", far([server], 4 * 34), "onur");
  const host = buildWhere(room, "warrior-1", near(shooter, 30, 75));
  room.linkServerTower(client, { serverTowerId: server.id, targetTowerId: shooter.id });
  room.linkServerTower(client, { serverTowerId: server.id, targetTowerId: host.id });
  silence(host);
  const deadZone = room.getTowerMinimumRange(shooter);
  const gap = Math.hypot(host.x - shooter.x, host.y - shooter.y);
  const ux = (host.x - shooter.x) / gap;
  const uy = (host.y - shooter.y) / gap;
  // A'nin olu bolgesinde, B'nin alaninda: A kendisi ateş edemez, aktarir.
  const enemy = spawnAt(room, shooter.x + ux * (deadZone * 0.66), shooter.y + uy * (deadZone * 0.66));
  assert.ok(Math.hypot(enemy.x - shooter.x, enemy.y - shooter.y) < deadZone, "dusman A'nin olu bolgesinde degil");
  const hpBefore = enemy.hp;
  for (let index = 0; index < 200 && enemy.hp === hpBefore; index += 1) tick(room);
  assert.ok(spawns(messages).some((payload) => payload.relay?.towerId === shooter.id), "aktarim yok");
  assert.ok(enemy.hp < hpBefore, "aktarilan mermi A'nin olu bolgesindeki dusmana carpmadi (enerji ve mermi bosa)");
});

test("atis ritmi yigini: ortaginin alanina ates eden kulenin yigini suruyor (hedefsiz sayilmiyor)", () => {
  const { room, server, shooter, host } = setup();
  silence(host);
  takeCard(room, client, RITIM);
  spawnAt(room, host.x + 6, host.y + 4);
  let most = 0;
  for (let index = 0; index < 100; index += 1) {
    server.energy = 100;
    shooter.ammo = shooter.maxAmmo;
    shooter.energy = shooter.maxEnergy;
    shooter.temperature = 0;
    shooter.heatLocked = false;
    tick(room);
    most = Math.max(most, shooter.stackStates[RITIM_YIGINI]?.count ?? 0);
  }
  assert.ok(most >= 3, `aktarim yaparken yigin birikmedi (${most})`);
});

test("Lazer Telemetre aktarimda ortagin alaninin dis yarisinda: atan kulenin menzilinin disi her zaman 'uzak' sayilmiyor", () => {
  const { room, shooter, host } = setup();
  const original = room.getTowerRunModifiers.bind(room);
  room.getTowerRunModifiers = (tower) => tower.id === shooter.id
    ? [...original(tower), { source: "test", scope: "tower", stat: "farCritChance", add: 0.2 }]
    : original(tower);
  const close = spawnAt(room, host.x + 4, host.y);
  const range = room.getTowerOwnRange(host, true, true);
  const edge = spawnAt(room, host.x + range * 0.9, host.y);
  // Aktarim yokken: atan kulenin menzilinin cok disindaki dusman "uzak".
  assert.ok(room.getTowerOwnConditionalCritChance(shooter, close) >= 0.2);
  room.activeRelayShot = { towerId: shooter.id, x: host.x, y: host.y, range, minimumRange: 0 };
  try {
    assert.ok(room.getTowerOwnConditionalCritChance(shooter, close) < 0.2, "ortagin dibindeki dusman uzak sayildi");
    assert.ok(room.getTowerOwnConditionalCritChance(shooter, edge) >= 0.2, "ortagin alaninin dis yarisi uzak sayilmadi");
  } finally {
    room.activeRelayShot = undefined;
  }
});

test("Sunucu'nun durumu 'Muhimmat Yok' degil: mermi deposu yok", () => {
  const { room, server } = setup();
  assert.notEqual(room.getTowerStatus(server), "Muhimmat Yok");
  assert.doesNotMatch(room.getTowerInsight(server), /Muhimmat Yok/);
});

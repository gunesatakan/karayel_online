import { getHarvesterRaidCount } from "../packages/shared/dist/index.js";
/**
 * Ozel dusmanlar ve karsi atak (2. asamadan itibaren).
 *
 * Dort mekanik normal dalganin icinde: kule avcisi, isitici, enerji yiyici ve
 * dusman olmayan karsi atak seridi. Testler gercek odayi suruyor; yol, vurus,
 * emme ve isi kurallari MatchRoom'un kendisinden geciyor. Her davranisin bir
 * de kontrolu var (dokunulmamasi gereken yapi gercekten dokunulmamis mi),
 * yoksa "her seyi vuruyor" hatasi da gecerdi.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAMPION_HP_BONUS,
  COUNTER_SURGE_CROSS_MS,
  COUNTER_SURGE_DAMAGE_RATIO_BASE,
  COUNTER_SURGE_DAMAGE_RATIO_MAX,
  COUNTER_SURGE_DAMAGE_RATIO_PER_WAVE,
  COUNTER_SURGE_FIRST_WAVE,
  COUNTER_SURGE_TELEGRAPH_MS,
  ENERGY_EATER_HP_MULTIPLIER,
  ENERGY_EATER_SPAWN_BOTTOM_MARGIN_ROWS,
  GAME_SPEED_MULTIPLIER,
  HEATER_ARMOR_MULTIPLIER,
  HEATER_HEAT_PER_SECOND_RATIO,
  HEATER_HP_MULTIPLIER,
  SPECIAL_ENEMY_COUNT_MULTIPLIER,
  SPECIAL_KIND_FIRST_WAVE,
  SPECIAL_KIND_WEIGHTS,
  getSpecialKindsForWave,
  SPECIAL_MAX_SLOT_SHARE,
  SPECIAL_MIN_NORMAL_SHARE,
  TOWER_HUNTER_ARMOR_MULTIPLIER,
  TOWER_HUNTER_ATTACK_INTERVAL_MS,
  TOWER_HUNTER_HIT_DAMAGE,
  TOWER_HUNTER_HP_MULTIPLIER,
  TOWER_HUNTER_MAX_PER_WAVE,
  createSpecialRandom,
  getArenaWaveEnemyCount,
  getCounterSurgeCount,
  getCounterSurgeDamageRatio,
  getEnemyStructureDamageMultiplier,
  getEnemyCombatDefinition,
  getEnemySpawnHealth,
  getMapGridSize,
  getMapOrigin,
  getSpecialEnemyDurability,
  getSpecialEnemyTotal,
  getWaveAirMode,
  getWaveChampionPlan,
  getWaveEnemyCount,
  getWaveSpecialEnemyCount,
  gridToWorld,
  planWaveSpecials,
  worldToGrid
} from "../packages/shared/dist/index.js";
import { createStaticEnemySnapshot } from "../apps/server/dist/snapshot/static-data.js";
import { clearBuildZones, createRoom } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };

/** Acik 12x18 arena, istenen asama. Yayinlar `room.sent`e yaziliyor. */
function oda(stage = 2) {
  const room = createRoom("warrior");
  const sent = [];
  room.broadcast = (type, payload) => sent.push({ type, payload });
  room.clients = [client];
  room.mapScale = 1;
  room.configureArenaForScale();
  // Sabit karelere yapi kuruluyor; yasak bolgeler ayri testte.
  clearBuildZones(room);
  room.stage = stage;
  room.sent = sent;
  return room;
}

function kur(room, definitionId, col, row) {
  const point = gridToWorld(col, row, room.activeMap);
  const before = room.towers.size;
  room.placeTower(client, { x: point.x, y: point.y, definitionId });
  assert.equal(room.towers.size, before + 1, `${definitionId} (${col},${row}) kurulamadi`);
  return [...room.towers.values()].at(-1);
}

/** Hucrenin bir kenarina duvar orer. */
function duvar(room, col, row, side) {
  const grid = getMapGridSize(room.activeMap);
  const origin = getMapOrigin(room.activeMap);
  const point = {
    top: { x: origin.x + col * grid + grid / 2, y: origin.y + row * grid },
    bottom: { x: origin.x + col * grid + grid / 2, y: origin.y + (row + 1) * grid },
    left: { x: origin.x + col * grid, y: origin.y + row * grid + grid / 2 },
    right: { x: origin.x + (col + 1) * grid, y: origin.y + row * grid + grid / 2 }
  }[side];
  const before = room.towers.size;
  room.placeTower(client, { ...point, definitionId: "wall-1" });
  assert.equal(room.towers.size, before + 1, `duvar (${col},${row},${side}) orulemedi`);
  return [...room.towers.values()].at(-1);
}

/** Kuleyi dort yandan duvarla cevirir; duvarlari yon adiyla dondurur. */
function cevir(room, col, row) {
  return {
    top: duvar(room, col, row, "top"),
    bottom: duvar(room, col, row, "bottom"),
    left: duvar(room, col, row, "left"),
    right: duvar(room, col, row, "right")
  };
}

function ozel(room, kind, col, row, { type = "grunt", healthMultiplier = 1 } = {}) {
  room.spawnEnemy(undefined, { kind, type, healthMultiplier, start: gridToWorld(col, row, room.activeMap) });
  return [...room.enemies.values()].at(-1);
}

/** Dusman tikini `saniye` boyunca surer; kosul tutunca durur. */
function sur(room, saniye, kosul = () => false, dt = 0.05) {
  for (let elapsed = 0; elapsed < saniye; elapsed += dt) {
    room.updateEnemies(dt);
    if (kosul()) return true;
  }
  return false;
}

function hucre(room, enemy) {
  return worldToGrid(enemy.x, enemy.y, room.activeMap);
}

/**
 * Oyun suresinin duvar saatindeki karsiligi: sunucunun `scaleGameDuration`i
 * (oyun hizi carpani). Karsi atagin sureleri oyun suresi.
 */
const oyun = (ms) => ms / GAME_SPEED_MULTIPLIER;
const SURGE_UYARI_MS = oyun(COUNTER_SURGE_TELEGRAPH_MS);
const SURGE_GECIS_MS = oyun(COUNTER_SURGE_CROSS_MS);

/** Sahte duvar saati: karsi atak duvar saatiyle ilerliyor. */
function sahteSaat(fn) {
  const gercek = Date.now;
  const saat = { now: 1_800_000_000_000 };
  Date.now = () => saat.now;
  try {
    return fn(saat);
  } finally {
    Date.now = gercek;
  }
}

/** Bir dalganin butun dogumlarini sirayla dogurur (zamanlayicisiz). */
function dalgayiDogur(room, wave) {
  room.wave = wave;
  room.waveSpawned = 0;
  room.planWaveSpawns(wave);
  const spawned = [];
  const before = new Set(room.enemies.keys());
  for (let index = 0; index < room.waveTarget; index += 1) room.spawnNextWaveEnemy();
  for (const enemy of room.enemies.values()) if (!before.has(enemy.id)) spawned.push(enemy);
  return spawned;
}

// --- Kule avcisi ------------------------------------------------------------------

test("avcı nexusa değil, yoldan en yakın kuleye yürüyüp vuruyor", () => {
  const room = oda();
  const yakin = kur(room, "warrior-1", 2, 8);
  const uzak = kur(room, "warrior-1", 9, 8);
  const avci = ozel(room, "hunter", 4, 1);
  const vurdu = sur(room, 30, () => yakin.hp < yakin.maxHp);
  assert.ok(vurdu, "avci en yakin kuleye hic vurmadi");
  assert.equal(uzak.hp, uzak.maxHp, "uzaktaki kule vuruldu");
  const yer = hucre(room, avci);
  assert.equal(Math.abs(yer.col - 2) + Math.abs(yer.row - 8), 1, "avci kuleye bitisik degil");
  assert.equal(room.teamHealth, 100, "avci nexusa gitti");
});

test("avcı kaynak binasını da hedef alıyor, duvarı hedef almıyor", () => {
  const room = oda();
  const kule = kur(room, "warrior-1", 9, 12);
  const reaktor = kur(room, "warrior-8", 4, 6);
  const ortaDuvar = duvar(room, 7, 3, "bottom");
  ozel(room, "hunter", 4, 1);
  assert.ok(sur(room, 30, () => reaktor.hp < reaktor.maxHp), "avci enerji binasina vurmadi");
  assert.equal(kule.hp, kule.maxHp);
  assert.equal(ortaDuvar.hp, ortaDuvar.maxHp, "yoldaki olmayan duvar vuruldu");
});

/** Avciyi kulenin dibine koyar ve kule devrilene kadar surer; vurus sayisi ve sure. */
function avciKuleyiYikar(wave, can) {
  const room = oda();
  room.wave = wave;
  const kule = kur(room, "warrior-1", 5, 4);
  kule.maxHp = can;
  kule.hp = can;
  const zirh = kule.armor;
  const avci = ozel(room, "hunter", 5, 3);
  let saniye = 0;
  let vurus = 0;
  let onceki = kule.hp;
  const dt = 0.05;
  while (kule.hp > 0 && saniye < 60) {
    room.updateEnemies(dt);
    saniye += dt;
    if (kule.hp < onceki) {
      vurus += 1;
      onceki = kule.hp;
    }
  }
  assert.equal(kule.hp, 0, `${wave}. dalga: avci kuleyi yikamadi`);
  assert.ok(room.enemies.has(avci.id));
  return { vurus, saniye, zirh };
}

test("avcının yapı vuruşu dalgayla sertleşiyor (taban 14 × dalga çarpanı, zırhtan önce) ama tek vuruşluk değil", () => {
  assert.equal(TOWER_HUNTER_HIT_DAMAGE, 14);
  // [dalga, kule cani, beklenen vurus]: 10. dalgada 25,8 ham / 22,8 net,
  // 20. dalgada 35 ham / 32 net (kule zirhi 3).
  const tablo = [
    [1, 100, 10], [1, 160, 15],
    [10, 100, 6], [10, 160, 10],
    [20, 100, 4], [20, 160, 7]
  ];
  for (const [wave, can, beklenenVurus] of tablo) {
    const { vurus, saniye, zirh } = avciKuleyiYikar(wave, can);
    const net = TOWER_HUNTER_HIT_DAMAGE * getEnemyStructureDamageMultiplier(wave) - zirh;
    assert.equal(vurus, Math.ceil(can / net), `${wave}. dalga, ${can} can: vurus sayisi carpani izlemiyor`);
    assert.equal(vurus, beklenenVurus, `${wave}. dalga, ${can} can`);
    // Ilk vurus yaklasinca; gerisi kadansla. Ust sinir: vurus basina bir aralik.
    assert.ok(saniye <= vurus * TOWER_HUNTER_ATTACK_INTERVAL_MS / 1000 + 0.2, `${wave}. dalga: yikim ${saniye.toFixed(1)} sn surdu`);
  }
  // Sert ama aninda degil: son dalgada bile taban kule birkac vurus dayaniyor.
  const son = avciKuleyiYikar(20, 100);
  assert.ok(son.vurus >= 3 && son.saniye >= 2, `20. dalgada kule ${son.vurus} vurusta, ${son.saniye.toFixed(1)} sn'de dustu`);
  // Dalga ilerledikce ayni kule daha cabuk dusuyor.
  assert.ok(avciKuleyiYikar(6, 130).saniye > avciKuleyiYikar(20, 130).saniye);
});

test("bütün kuleler duvarla kapalıysa en yakın kuleye giden yoldaki, kuleye en yakın duvarı kırıyor", () => {
  const room = oda();
  const kule = kur(room, "warrior-1", 5, 8);
  const duvarlar = cevir(room, 5, 8);
  const uzakKule = kur(room, "warrior-1", 10, 15);
  const uzakDuvarlar = cevir(room, 10, 15);
  ozel(room, "hunter", 5, 2);
  assert.ok(sur(room, 30, () => duvarlar.top.hp < duvarlar.top.maxHp), "ust duvar kirilmaya baslanmadi");
  for (const side of ["bottom", "left", "right"]) assert.equal(duvarlar[side].hp, duvarlar[side].maxHp, `${side} duvari vuruldu`);
  for (const wall of Object.values(uzakDuvarlar)) assert.equal(wall.hp, wall.maxHp, "uzak kulenin duvari vuruldu");
  assert.equal(kule.hp, kule.maxHp, "duvar kirilmadan kule vuruldu");
  assert.equal(uzakKule.hp, uzakKule.maxHp);

  // Duvar devrilince ayni avci kuleye geciyor.
  duvarlar.top.hp = 1;
  assert.ok(sur(room, 10, () => kule.hp < kule.maxHp), "duvardan sonra kuleye gecmedi");
  assert.equal(duvarlar.top.hp, 0);
});

test("düz bir duvar hattında avcı hat boyunca kulenin tam üstündeki duvara yürüyor", () => {
  const room = oda();
  const kule = kur(room, "warrior-1", 9, 10);
  const hat = [];
  for (let col = 0; col < room.activeMap.cols; col += 1) hat.push(duvar(room, col, 6, "top"));
  ozel(room, "hunter", 2, 2);
  assert.ok(sur(room, 40, () => hat.some((wall) => wall.hp < wall.maxHp)), "hat kirilmadi");
  const vurulan = hat.findIndex((wall) => wall.hp < wall.maxHp);
  assert.equal(vurulan, 9, `kulenin ustundeki (9) yerine ${vurulan}. duvar kirildi`);
  assert.equal(kule.hp, kule.maxHp);
});

test("avcı yıktığı kuleden sonra sıradaki kuleye dönüyor", () => {
  const room = oda();
  const ilk = kur(room, "warrior-1", 3, 5);
  const ikinci = kur(room, "warrior-1", 8, 10);
  ozel(room, "hunter", 3, 1);
  assert.ok(sur(room, 30, () => ilk.hp < ilk.maxHp), "ilk kuleye varmadi");
  assert.equal(ikinci.hp, ikinci.maxHp);
  ilk.hp = 1;
  assert.ok(sur(room, 5, () => ilk.hp === 0), "ilk kule yikilmadi");
  assert.ok(sur(room, 40, () => ikinci.hp < ikinci.maxHp), "ikinci kuleye donmedi");
});

test("yapı kalmayınca avcı normal düşman gibi nexusa iniyor", () => {
  const room = oda();
  const avci = ozel(room, "hunter", 5, 1);
  const vardi = sur(room, 120, () => !room.enemies.has(avci.id));
  assert.ok(vardi, "avci nexusa inmedi");
  assert.ok(room.teamHealth < 100, "avci sizmadi");
});

test("avcının canı o dalganın şampiyonunun 1,5 katı, zırhı türünün 3 katı; şampiyon bayrağı yok", () => {
  assert.equal(TOWER_HUNTER_HP_MULTIPLIER, 1.5);
  assert.equal(TOWER_HUNTER_ARMOR_MULTIPLIER, 3);
  // Cift dalga grunt (zirh 5 -> 15), tek dalga kusatma (zirh 8 -> 24).
  const beklenenZirh = { 6: 15, 9: 24, 14: 15 };
  for (const wave of [6, 9, 14]) {
    const room = oda(3);
    room.wave = wave;
    room.waveSpawned = 0;
    room.planWaveSpawns(wave);
    const slots = room.getScaledWaveEnemyCount(wave);
    const champion = getWaveChampionPlan(wave, slots);
    assert.ok(champion, `${wave}. dalgada sampiyon plani yok`);
    room.spawnEnemy(champion);
    const sampiyon = [...room.enemies.values()].at(-1);
    room.waveSpecialPlan = { stage: 3, wave, spawns: [{ index: 0, kind: "hunter", replaced: champion.replaced }], replaced: champion.replaced, hunter: { ...champion } };
    room.spawnSpecialEnemy({ index: 0, kind: "hunter", replaced: champion.replaced });
    const avci = [...room.enemies.values()].at(-1);
    assert.equal(avci.special.kind, "hunter");
    assert.equal(avci.type, sampiyon.type);
    // Kat sampiyonun katinin ustune biniyor; can tam sayiya yuvarlandigi icin oran binde birkac sapiyor.
    const beklenen = getEnemySpawnHealth(avci.type, wave, champion.hpMultiple * TOWER_HUNTER_HP_MULTIPLIER);
    assert.equal(avci.maxHp, beklenen.maxHp, `${wave}. dalga: avci cani sampiyonun 1,5 kati degil`);
    assert.ok(Math.abs(avci.maxHp / sampiyon.maxHp - TOWER_HUNTER_HP_MULTIPLIER) < 0.005, `${wave}. dalga: ${avci.maxHp} / ${sampiyon.maxHp}`);
    // Kalkan ve yenilenme canla ayni kati aliyor (grunt ve kusatmada ikisi de 0).
    assert.equal(avci.maxShield, beklenen.maxShield);
    assert.ok(Math.abs(avci.healthRegenPerSecond - sampiyon.healthRegenPerSecond * TOWER_HUNTER_HP_MULTIPLIER) < 1e-9);
    assert.ok(avci.maxHp >= CHAMPION_HP_BONUS * 3 * TOWER_HUNTER_HP_MULTIPLIER * getEnemySpawnHealth(avci.type, wave).maxHp, "avci kalin degil");
    // Zirh: sampiyon turunun taban zirhinda, avci uc katinda.
    const tabanZirh = getEnemyCombatDefinition(avci.type).armor;
    assert.equal(sampiyon.armor, tabanZirh, "sampiyonun zirhi degisti");
    assert.equal(avci.armor, tabanZirh * TOWER_HUNTER_ARMOR_MULTIPLIER);
    assert.equal(avci.armor, beklenenZirh[wave], `${wave}. dalga: ${avci.type} avci zirhi`);
    assert.equal(avci.champion, undefined, "avci sampiyon sayiliyor");
    const statik = createStaticEnemySnapshot(avci);
    assert.equal(statik.special, "hunter");
    assert.equal(statik.champion, undefined, "avci telde tacli");
  }
});

test("avcı öldüğünde şampiyon değil: 'şampiyon devrildi' ve şampiyon primi yok, bütçesi kadar ödül var", () => {
  const room = oda(3);
  const wave = 8;
  room.wave = wave;
  room.planWaveSpawns(wave);
  const champion = getWaveChampionPlan(wave, room.getScaledWaveEnemyCount(wave));
  room.waveSpecialPlan = { stage: 3, wave, spawns: [], replaced: 0, hunter: { ...champion } };
  room.spawnSpecialEnemy({ index: 0, kind: "hunter", replaced: champion.replaced });
  const avci = [...room.enemies.values()].at(-1);
  const player = room.state.players.get("p1");
  const gold = player.gold;
  room.damageEnemy(avci, avci.hp + avci.shield * 3 + 10, 0, "test", "p1", "true");
  assert.ok(!room.enemies.has(avci.id), "avci olmedi");
  assert.equal(room.sent.filter((entry) => entry.type === "champion:down").length, 0, "avci sampiyon gibi duyuruldu");
  assert.ok(player.gold - gold >= champion.gold, "avcinin butce altini odenmedi");
});

// --- Karsi atak ---------------------------------------------------------------------

test("karşı atak şeridindeki her yapıyı bir kez, azami canın payı kadar vuruyor; dışarısına, düşmana ve nexusa dokunmuyor", () => {
  sahteSaat((saat) => {
    const room = oda();
    const ust = kur(room, "warrior-1", 4, 3);
    const alt = kur(room, "warrior-1", 5, 14);
    const reaktor = kur(room, "warrior-8", 6, 9);
    const icDuvar = duvar(room, 5, 7, "bottom");
    const sinirDuvar = duvar(room, 3, 11, "right");
    const disari = kur(room, "warrior-1", 8, 9);
    const disariDuvar = duvar(room, 9, 5, "bottom");
    const dusman = ozel(room, "heater", 5, 6);
    const dusmanCani = dusman.hp;
    // Dikey duvar seridin sinirinda: o da serit gectigi yerde sayiliyor.
    const icerdekiler = [ust, alt, reaktor, icDuvar, sinirDuvar];
    const canlar = new Map(icerdekiler.map((tower) => [tower.id, tower.hp]));
    const maxlar = new Map(icerdekiler.map((tower) => [tower.id, tower.maxHp]));

    room.startCounterSurge(4, 3, saat.now);
    for (let t = 0; t <= SURGE_UYARI_MS + SURGE_GECIS_MS + 500; t += 50) {
      saat.now += 50;
      room.updateCounterSurge(saat.now);
    }
    for (const tower of icerdekiler) {
      const beklenen = canlar.get(tower.id) - maxlar.get(tower.id) * getCounterSurgeDamageRatio(room.wave);
      assert.ok(Math.abs(tower.hp - beklenen) < 0.001, `${tower.definition.id} bir kez vurulmadi: ${tower.hp} (beklenen ${beklenen})`);
    }
    assert.equal(disari.hp, disari.maxHp, "seridin disindaki kule vuruldu");
    assert.equal(disariDuvar.hp, disariDuvar.maxHp, "seridin disindaki duvar vuruldu");
    assert.equal(dusman.hp, dusmanCani, "serit dusmana vurdu");
    assert.equal(room.teamHealth, 100, "serit nexusa vurdu");
    assert.equal(room.counterSurge, undefined, "serit bitince kalkmadi");
    const vuruslar = room.sent.filter((entry) => entry.type === "surge:hit").flatMap((entry) => entry.payload.hits);
    const ids = vuruslar.map((hit) => hit.towerId);
    assert.equal(new Set(ids).size, ids.length, "bir yapi iki kez vuruldu");
    assert.ok(ids.includes(ust.id) && ids.includes(alt.id) && ids.includes(reaktor.id) && ids.includes(icDuvar.id));
    assert.ok(!ids.includes(disari.id));
    assert.ok(vuruslar.every((hit) => hit.amount > 0));
  });
});

test("karşı atak önce uyarılıyor, sonra yavaşça iniyor", () => {
  sahteSaat((saat) => {
    const room = oda();
    const tepe = kur(room, "warrior-1", 5, 1);
    const dip = kur(room, "warrior-1", 5, 16);
    room.startCounterSurge(4, 3, saat.now);
    // Uyari: ust satirdaki kuleye bile dokunulmuyor, telde `warn` var.
    saat.now += SURGE_UYARI_MS - 100;
    room.updateCounterSurge(saat.now);
    assert.equal(tepe.hp, tepe.maxHp, "uyari evresinde vurdu");
    const uyari = room.getSnapshot().surges;
    assert.deepEqual(uyari, [{ id: room.counterSurge.id, col: 4, w: 3, p: 0, warn: true }]);
    // Kalkistan 10 sn sonra serit haritanin yarisina bile gelmemis.
    saat.now += 100 + 10_000;
    room.updateCounterSurge(saat.now);
    const kare = room.getSnapshot().surges[0];
    assert.equal(kare.warn, undefined);
    assert.ok(kare.p > 0 && kare.p < 0.5, `ilerleme ${kare.p}`);
    assert.ok(tepe.hp < tepe.maxHp, "tepedeki kule vurulmadi");
    assert.equal(dip.hp, dip.maxHp, "dipteki kule erken vuruldu");
    // Gecis suresi 25-40 sn araliginda.
    assert.ok(COUNTER_SURGE_CROSS_MS >= 25_000 && COUNTER_SURGE_CROSS_MS <= 40_000);
    assert.ok(COUNTER_SURGE_TELEGRAPH_MS >= 2500 && COUNTER_SURGE_TELEGRAPH_MS <= 4000);
  });
});

test("karşı atağın başlangıç sütunu tohuma göre değişiyor", () => {
  const cols = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    const plan = planWaveSpecials({ stage: 5, wave: 12, slotCount: 40, cols: 12, rows: 18, random: createSpecialRandom(seed, 12) });
    for (const surge of plan?.surges ?? []) {
      if (surge.travel !== "down") continue;
      cols.add(surge.lane);
      assert.ok(surge.lane >= 0 && surge.lane + surge.width <= 12);
    }
  }
  assert.ok(cols.size >= 4, `yalnizca ${cols.size} farkli baslangic`);
  // Ayni tohum ayni plani veriyor.
  const a = planWaveSpecials({ stage: 4, wave: 9, slotCount: 30, cols: 12, rows: 18, random: createSpecialRandom(77, 9) });
  const b = planWaveSpecials({ stage: 4, wave: 9, slotCount: 30, cols: 12, rows: 18, random: createSpecialRandom(77, 9) });
  assert.deepEqual(a, b);
});

test("dalga başına karşı atak sayısı aşamaya göre (1 / 1+%35 / 1+%65 / 2); 4. dalgadan önce ve 1. aşamada hiç yok", () => {
  for (let stage = 1; stage <= 5; stage += 1) {
    for (let wave = 1; wave <= 20; wave += 1) {
      const low = getCounterSurgeCount(stage, wave, 0);
      const high = getCounterSurgeCount(stage, wave, 0.999);
      if (stage === 1 || wave < 4) {
        assert.equal(low, 0, `${stage}/${wave}`);
        assert.equal(high, 0, `${stage}/${wave}`);
        continue;
      }
      assert.equal(high, stage === 5 ? 2 : 1, `${stage}/${wave}: zar yuksekken`);
      assert.equal(low, stage === 2 ? 1 : 2, `${stage}/${wave}: zar dusukken`);
    }
  }
  assert.equal(getCounterSurgeCount(3, 10, 0.34), 2);
  assert.equal(getCounterSurgeCount(3, 10, 0.36), 1);
  assert.equal(getCounterSurgeCount(4, 10, 0.64), 2);
  assert.equal(getCounterSurgeCount(4, 10, 0.66), 1);
  // 5. asamanin ustu 5. asamanin sayisi.
  assert.equal(getCounterSurgeCount(9, 10, 0.999), 2);

  // Gercek odada: iki seritli bir dalganin butun dogumlari plandaki iki seridi baslatiyor.
  let found = false;
  for (let seed = 1; seed <= 80 && !found; seed += 1) {
    const room = oda(5);
    room.specialSeed = seed;
    room.planWaveSpawns(12);
    const planned = room.waveSpecialPlan?.surges ?? [];
    if (planned.length !== 2 || planned.some((surge) => surge.kind === "aegis")) continue;
    found = true;
    dalgayiDogur(room, 12);
    assert.equal(room.counterSurges.length, 2, "iki serit baslamadi");
    assert.equal(room.nextCounterSurgeId, 3, "planlanandan fazla serit basladi");
    assert.deepEqual(room.counterSurges.map((surge) => surge.kind), planned.map((surge) => surge.kind));
    room.maybeStartCounterSurge();
    assert.equal(room.nextCounterSurgeId, 3);
  }
  assert.ok(found, "iki seritli dalga bulunamadi");
});

test("karşı atak 1. aşamada snapshotta hiç yok; yeni dalga planı süren şeridi kaldırmıyor", () => {
  const room = oda(1);
  for (let wave = 1; wave <= 20; wave += 1) {
    dalgayiDogur(room, wave);
    assert.equal(room.counterSurge, undefined);
    assert.equal(room.waveSpecialPlan, undefined);
    assert.ok(!("surges" in room.getSnapshot()), "1. asamada surges anahtari var");
  }
  const sonraki = oda(4);
  sonraki.startCounterSurge(2, 3);
  const serit = sonraki.counterSurge;
  assert.ok(sonraki.getSnapshot().surges);
  sonraki.planWaveSpawns(5);
  assert.equal(sonraki.counterSurge, serit, "dalga plani suren seridi kaldirdi");
});

test("karşı atağın uyarı ve geçiş süresi oyun süresi: oyun hızı çarpanıyla ölçekleniyor", () => {
  // Carpan 1 olsaydi test olcekleme ile olceklemesizi ayirt edemezdi.
  assert.notEqual(GAME_SPEED_MULTIPLIER, 1);
  sahteSaat((saat) => {
    const room = oda();
    const baslangic = saat.now;
    room.startCounterSurge(4, 3, saat.now);
    const surge = room.counterSurge;
    assert.equal(surge.launchAt - baslangic, SURGE_UYARI_MS, "uyari suresi olceklenmedi");
    assert.equal(surge.crossMs, SURGE_GECIS_MS, "gecis suresi olceklenmedi");
    // Uyari oyun suresiyle bitiyor: olceksiz sure dolunca hala uyari.
    saat.now = baslangic + SURGE_UYARI_MS - 1;
    assert.equal(room.getSnapshot().surges[0].warn, true);
    saat.now = baslangic + SURGE_UYARI_MS + SURGE_GECIS_MS / 2;
    const yari = room.getSnapshot().surges[0];
    assert.equal(yari.warn, undefined);
    assert.ok(Math.abs(yari.p - 0.5) < 0.002, `gecisin yarisinda ilerleme ${yari.p}`);
    // Olceksiz gecis suresi dolunca serit hala yolda; olcekli sure dolunca bitiyor.
    saat.now = baslangic + SURGE_UYARI_MS + COUNTER_SURGE_CROSS_MS;
    room.updateCounterSurge(saat.now);
    assert.ok(room.counterSurge, "serit olceksiz surede bitti");
    assert.ok(room.getSnapshot().surges[0].p < 1);
    saat.now = baslangic + SURGE_UYARI_MS + SURGE_GECIS_MS;
    room.updateCounterSurge(saat.now);
    assert.equal(room.counterSurge, undefined, "serit olcekli surede bitmedi");
  });
});

/** Dalgayi bitirir: dusman yok, dogumlar tamam; gercek dalga kapanisi (`updateSpawning`). */
function dalgayiBitir(room, saat) {
  for (const id of [...room.enemies.keys()]) room.enemies.delete(id);
  room.waveSpawned = room.waveTarget;
  const wave = room.wave;
  room.updateSpawning(16);
  saat.now += 2500;
  room.updateSpawning(16);
  assert.equal(room.wave, wave + 1, "dalga kapanmadi");
  assert.equal(room.setupPhase, true, "dalga arasina girilmedi");
}

test("başlamış karşı atak dalga bitse de haritayı geçiyor ve alt yarıdaki yapıları vuruyor", () => {
  sahteSaat((saat) => {
    const room = oda(4);
    room.wave = 6;
    room.waveSpawned = 0;
    room.planWaveSpawns(6);
    const ust = kur(room, "warrior-1", 5, 2);
    const alt = kur(room, "warrior-1", 5, room.activeMap.rows - 2);
    room.startCounterSurge(4, 3, saat.now);
    const id = room.counterSurge.id;
    // Kalkistan biraz sonra dalga temizleniyor: serit henuz ustte.
    saat.now += SURGE_UYARI_MS + SURGE_GECIS_MS * 0.2;
    room.updateEnemies(0.05);
    assert.ok(Math.abs(ust.hp - ust.maxHp * (1 - getCounterSurgeDamageRatio(6))) < 0.001, "ust kule kalkis dalgasinin oraniyla vurulmadi");
    assert.equal(alt.hp, alt.maxHp);
    dalgayiBitir(room, saat);
    assert.equal(ust.hp, ust.maxHp, "dalga bitiminde üst kule onarılmalı");
    assert.equal(room.counterSurge?.id, id, "dalga kapaninca serit kalkti");
    // Dalga arasinda (kurulum evresi) serit inmeye devam ediyor.
    for (let t = 0; t < SURGE_GECIS_MS; t += 100) {
      saat.now += 100;
      room.updateEnemies(0.1);
      if (!room.counterSurge) break;
    }
    assert.ok(alt.hp < alt.maxHp, "alt yaridaki kule vurulmadi");
    // Serit 6. dalgada kalkti, alt kuleye 7. dalganin arasinda vardi: oran
    // kalktigi dalganin (6) orani, vardigi dalganin (7) degil.
    assert.equal(room.wave, 7);
    assert.notEqual(getCounterSurgeDamageRatio(6), getCounterSurgeDamageRatio(7));
    assert.equal(ust.hp, ust.maxHp, "üst kule iki kez vurulmamalı");
    assert.ok(Math.abs(alt.hp - alt.maxHp * (1 - getCounterSurgeDamageRatio(6))) < 0.001, `alt kule kalkis dalgasinin oraniyla bir kez vurulmadi: ${alt.hp}`);
    assert.equal(room.counterSurge, undefined, "serit haritayi gecince kalkmadi");
    const hits = room.sent.filter((entry) => entry.type === "surge:hit" && entry.payload.id === id).flatMap((entry) => entry.payload.hits);
    assert.ok(hits.some((hit) => hit.towerId === alt.id));
  });
});

test("karşı atağın hasar payı dalgayla büyüyor: 4. dalga %45, 12. dalga %65, 20. dalga %85; tavan %90", () => {
  assert.equal(COUNTER_SURGE_FIRST_WAVE, 4);
  assert.equal(COUNTER_SURGE_DAMAGE_RATIO_BASE, 0.45);
  assert.equal(COUNTER_SURGE_DAMAGE_RATIO_PER_WAVE, 0.025);
  assert.equal(COUNTER_SURGE_DAMAGE_RATIO_MAX, 0.9);
  const yakin = (a, b, mesaj) => assert.ok(Math.abs(a - b) < 1e-9, `${mesaj}: ${a} (beklenen ${b})`);
  yakin(getCounterSurgeDamageRatio(4), 0.45, "4. dalga");
  yakin(getCounterSurgeDamageRatio(5), 0.475, "5. dalga");
  yakin(getCounterSurgeDamageRatio(12), 0.65, "12. dalga");
  yakin(getCounterSurgeDamageRatio(20), 0.85, "20. dalga");
  // Sinirlar: ilk dalgadan once taban, tavanin ustu yok, bozuk girdi taban.
  yakin(getCounterSurgeDamageRatio(1), 0.45, "1. dalga");
  yakin(getCounterSurgeDamageRatio(-3), 0.45, "eksi dalga");
  yakin(getCounterSurgeDamageRatio(22), 0.9, "22. dalga");
  yakin(getCounterSurgeDamageRatio(500), 0.9, "500. dalga");
  yakin(getCounterSurgeDamageRatio(Number.NaN), 0.45, "NaN");
  for (let wave = 4; wave < 20; wave += 1) {
    yakin(getCounterSurgeDamageRatio(wave + 1) - getCounterSurgeDamageRatio(wave), COUNTER_SURGE_DAMAGE_RATIO_PER_WAVE, `${wave}. dalga adimi`);
  }

  // Gercek odada: serit kalktigi dalganin payiyla vuruyor, zirh delinerek.
  for (const [wave, pay] of [[4, 0.45], [12, 0.65], [20, 0.85]]) {
    sahteSaat((saat) => {
      const room = oda(3);
      room.wave = wave;
      const kule = kur(room, "warrior-1", 5, 3);
      const sur1 = duvar(room, 5, 8, "bottom");
      assert.ok(kule.armor > 0, "kulenin zirhi yok; delme olculemiyor");
      room.startCounterSurge(4, 3, saat.now);
      assert.ok(Math.abs(room.counterSurge.damageRatio - pay) < 1e-9, `${wave}. dalga: serit payi ${room.counterSurge.damageRatio}`);
      for (let t = 0; t <= SURGE_UYARI_MS + SURGE_GECIS_MS + 500; t += 50) {
        saat.now += 50;
        room.updateCounterSurge(saat.now);
      }
      for (const yapi of [kule, sur1]) {
        assert.ok(Math.abs(yapi.hp - yapi.maxHp * (1 - pay)) < 0.001, `${wave}. dalga, ${yapi.definition.id}: ${yapi.hp} / ${yapi.maxHp}`);
      }
      assert.equal(room.teamHealth, 100, "serit nexusa vurdu");
    });
  }
});

for (const result of ["victory", "defeat"]) {
  test(`karşı atak maç bitince (${result}) duruyor: yapı vurmuyor, telde yok`, () => {
    sahteSaat((saat) => {
      const room = oda(4);
      const alt = kur(room, "warrior-1", 5, room.activeMap.rows - 2);
      room.startCounterSurge(4, 3, saat.now);
      saat.now += SURGE_UYARI_MS + SURGE_GECIS_MS * 0.3;
      room.updateEnemies(0.05);
      assert.ok(room.counterSurge);
      room.finishMatch(result);
      assert.equal(room.counterSurge, undefined, "mac sonunda serit kalkmadi");
      assert.ok(!("surges" in room.getSnapshot()), "mac sonunda serit telde");
      const sentBefore = room.sent.filter((entry) => entry.type === "surge:hit").length;
      for (let t = 0; t < SURGE_GECIS_MS; t += 200) {
        saat.now += 200;
        room.updateEnemies(0.2);
      }
      assert.equal(alt.hp, alt.maxHp, "mac bittikten sonra serit yapi vurdu");
      assert.equal(room.sent.filter((entry) => entry.type === "surge:hit").length, sentBefore);
      // Mac bittikten sonra yeni serit de baslamiyor.
      room.waveSpecialPlan = { stage: 4, wave: room.wave, spawns: [], replaced: 0, surges: [{ atSpawn: 0, kind: "band", travel: "down", lane: 2, width: 3 }] };
      room.waveSurgeCursor = 0;
      room.waveSpawned = 1;
      room.maybeStartCounterSurge();
      assert.equal(room.counterSurge, undefined);
    });
  });
}

test("haritada en fazla iki şerit: ikisi sürerken o dalganın şeritleri atlanıyor", () => {
  sahteSaat((saat) => {
    let found = false;
    for (let seed = 1; seed <= 80 && !found; seed += 1) {
      const room = oda(5);
      room.specialSeed = seed;
      room.planWaveSpawns(12);
      if ((room.waveSpecialPlan?.surges ?? []).length === 0) continue;
      found = true;
      // Onceki dalgalardan kalan, hala yolda olan iki serit.
      room.startCounterSurge(0, 3, saat.now);
      room.startCounterSurge(6, 3, saat.now);
      const onceki = [...room.counterSurges];
      const sonrakiId = room.nextCounterSurgeId;
      dalgayiDogur(room, 12);
      assert.deepEqual(room.counterSurges, onceki, "suren seritler degisti");
      assert.equal(room.nextCounterSurgeId, sonrakiId, "ucuncu serit basladi");
      // Onceki seritler bitince de bu dalganin seritleri sonradan kalkmiyor (atlandi).
      saat.now += SURGE_UYARI_MS + SURGE_GECIS_MS + 100;
      room.updateEnemies(0.05);
      assert.equal(room.counterSurges.length, 0);
      room.maybeStartCounterSurge();
      assert.equal(room.counterSurges.length, 0, "atlanan serit sonradan basladi");
      // Sonraki seritli dalga yeniden serit kaldirabiliyor.
      for (let wave = 13; wave <= 20 && room.counterSurges.length === 0; wave += 1) {
        room.planWaveSpawns(wave);
        if ((room.waveSpecialPlan?.surges ?? []).length > 0) dalgayiDogur(room, wave);
      }
      assert.ok(room.counterSurges.length > 0, "seritler bittikten sonra yeni serit baslamadi");
      assert.ok(room.nextCounterSurgeId > sonrakiId);
    }
    assert.ok(found, "seritli dalga bulunamadi");
  });
});

// --- Enerji yiyici ------------------------------------------------------------------

test("enerji yiyici sol ya da sağ kenardan, nexusa dayanmadan doğuyor", () => {
  const sides = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    const room = oda(2);
    room.specialRandom = createSpecialRandom(seed, 3);
    room.spawnSpecialEnemy({ index: 0, kind: "eater", replaced: 1 });
    const yiyici = [...room.enemies.values()].at(-1);
    const yer = hucre(room, yiyici);
    assert.ok(yer.col === 0 || yer.col === room.activeMap.cols - 1, `sutun ${yer.col}`);
    assert.ok(yer.row >= 1 && yer.row <= room.activeMap.rows - 1 - ENERGY_EATER_SPAWN_BOTTOM_MARGIN_ROWS, `satir ${yer.row}`);
    assert.equal(yiyici.movementKind, "ground");
    sides.add(yer.col === 0 ? "sol" : "sag");
  }
  assert.deepEqual([...sides].sort(), ["sag", "sol"]);
});

test("enerji yiyicinin canı normal düşmanın 4,5 katı; zırhı türününki", () => {
  assert.equal(ENERGY_EATER_HP_MULTIPLIER, 4.5);
  const room = oda(2);
  room.wave = 7;
  room.spawnEnemy(undefined, { kind: "heater", type: "grunt", healthMultiplier: 1, start: gridToWorld(2, 0, room.activeMap) });
  const normal = [...room.enemies.values()].at(-1);
  assert.equal(normal.maxHp, getEnemySpawnHealth("grunt", 7).maxHp, "kat verilmeyen govde normal dusman degil");
  room.specialRandom = createSpecialRandom(1, 7);
  room.spawnSpecialEnemy({ index: 0, kind: "eater", replaced: 1 });
  const yiyici = [...room.enemies.values()].at(-1);
  assert.equal(yiyici.maxHp, getEnemySpawnHealth("grunt", 7, ENERGY_EATER_HP_MULTIPLIER).maxHp);
  assert.ok(Math.abs(yiyici.maxHp / normal.maxHp - ENERGY_EATER_HP_MULTIPLIER) < 0.02, `${yiyici.maxHp} / ${normal.maxHp}`);
  assert.equal(yiyici.armor, getEnemyCombatDefinition("grunt").armor, "yiyicinin zirhi degisti");
  assert.equal(yiyici.armor, 5);
});

test("ısıtıcının canı normal düşmanın 3 katı, zırhı 2 katı", () => {
  assert.equal(HEATER_HP_MULTIPLIER, 3);
  assert.equal(HEATER_ARMOR_MULTIPLIER, 2);
  for (const wave of [1, 7, 16]) {
    const room = oda(2);
    room.wave = wave;
    room.specialRandom = createSpecialRandom(1, wave);
    room.spawnSpecialEnemy({ index: 0, kind: "heater", replaced: 1 });
    const isitici = [...room.enemies.values()].at(-1);
    const normal = getEnemySpawnHealth("grunt", wave);
    assert.equal(isitici.special.kind, "heater");
    assert.equal(isitici.type, "grunt");
    assert.equal(isitici.maxHp, getEnemySpawnHealth("grunt", wave, HEATER_HP_MULTIPLIER).maxHp);
    assert.equal(isitici.hp, isitici.maxHp);
    assert.ok(Math.abs(isitici.maxHp / normal.maxHp - HEATER_HP_MULTIPLIER) < 0.02, `${wave}. dalga: ${isitici.maxHp} / ${normal.maxHp}`);
    assert.equal(isitici.armor, normal.armor * HEATER_ARMOR_MULTIPLIER);
    assert.equal(isitici.armor, 10);
    // Telde de ayni zirh: istemci govdeyi sunucunun sayisiyla gosteriyor.
    assert.equal(room.getSnapshot().enemies.find((entry) => entry.id === isitici.id).armor, 10);
  }
});

test("dayanıklılık katları paylaşılan tablodan; normal düşman ve şampiyonun zırhı tabanında", () => {
  assert.deepEqual(getSpecialEnemyDurability("heater"), { healthMultiplier: 3, armorMultiplier: 2 });
  assert.deepEqual(getSpecialEnemyDurability("eater"), { healthMultiplier: 4.5, armorMultiplier: 1 });
  assert.deepEqual(getSpecialEnemyDurability("hunter", 8), { healthMultiplier: 12, armorMultiplier: 3 });
  // Normal dogum (8. dalga: hava yok): zirh turunun tabani, can dalganin normali.
  const room = oda(3);
  room.wave = 8;
  assert.equal(getWaveAirMode(8), "none");
  for (let index = 0; index < 40; index += 1) room.spawnEnemy();
  for (const enemy of room.enemies.values()) {
    assert.equal(enemy.special, undefined);
    assert.equal(enemy.armor, getEnemyCombatDefinition(enemy.type).armor, `${enemy.type}: normal dusmanin zirhi degisti`);
    assert.equal(enemy.maxHp, getEnemySpawnHealth(enemy.type, 8).maxHp, `${enemy.type}: normal dusmanin cani degisti`);
  }
  // Zirh kati verilmeyen ozel govde (testlerin ve araclarin elle dogurdugu) tabanda.
  const elle = ozel(room, "hunter", 5, 1, { type: "siege" });
  assert.equal(elle.armor, getEnemyCombatDefinition("siege").armor);
});

test("enerji yiyici en yakın enerji binasını emiyor, boşalınca yıkıyor ve sıradakine dönüyor", () => {
  const room = oda(2);
  const kule = kur(room, "warrior-1", 3, 7);
  const ilk = kur(room, "warrior-8", 5, 8);
  const ikinci = kur(room, "warrior-8", 9, 13);
  ilk.energy = 120;
  ikinci.energy = 120;
  const yiyici = ozel(room, "eater", 0, 6);
  assert.ok(sur(room, 30, () => ilk.energy < 120), "yiyici ilk binayi emmedi");
  assert.equal(ilk.hp, ilk.maxHp, "emme can vurusu degil");
  assert.equal(room.getSnapshot().enemies.find((entry) => entry.id === yiyici.id).drain, ilk.id, "telde emme yok");
  assert.ok(sur(room, 10, () => ilk.hp === 0), "bosalan bina yikilmadi");
  assert.equal(ilk.energy, 0, "emilen enerji bir yere gitmeli degil");
  assert.equal(kule.hp, kule.maxHp, "yiyici savas kulesine vurdu");
  assert.ok(sur(room, 40, () => ikinci.energy < 120), "yiyici ikinci binaya donmedi");
  // Emmiyorken telde alan yok.
  ikinci.energy = 0;
  sur(room, 2, () => ikinci.hp === 0);
  assert.equal(ikinci.hp, 0);
  room.updateEnemies(0.05);
  assert.ok(!("drain" in room.getSnapshot().enemies.find((entry) => entry.id === yiyici.id)), "emmeden sonra drain kaldi");
});

for (const [label, donustur] of [
  ["hükmedilen", (enemy, now) => { enemy.dominatedUntil = now + 60_000; enemy.dominatedOwnerId = "p1"; }],
  ["ölümsüz", (enemy, now) => { enemy.melisUndeadUntil = now + 60_000; }],
  ["fısıltıyla çevrilen", (enemy, now) => { enemy.melisWhisperTurnedUntil = now + 60_000; enemy.melisWhisperTurnedOwnerId = "p1"; }]
]) {
  test(`${label} yiyicinin emme ışını kapanıyor: snapshotta yok, deltada null`, () => {
    const room = oda(2);
    const reaktor = kur(room, "warrior-8", 5, 8);
    reaktor.energy = 400;
    const yiyici = ozel(room, "eater", 0, 8);
    assert.ok(sur(room, 30, () => reaktor.energy < 400), "yiyici emmeye baslamadi");
    const gonder = () => {
      const { wire, towerBaseline, enemyBaseline } = room.applyWireDelta(room.getSnapshot());
      room.commitWireBaseline(towerBaseline, enemyBaseline);
      return wire.enemies.find((entry) => entry.id === yiyici.id);
    };
    assert.equal(gonder().drain, reaktor.id, "telde emme yok");
    assert.ok(!("drain" in gonder()), "degismeyen emme tekrar gitti");

    donustur(yiyici, Date.now());
    room.updateEnemies(0.05);
    assert.equal(yiyici.special.drainId, undefined, "cevrilen yiyici emiyor sayiliyor");
    assert.equal(yiyici.special.drainContactMs, 0);
    const kayit = room.getSnapshot().enemies.find((entry) => entry.id === yiyici.id);
    assert.ok(kayit && !("drain" in kayit), "snapshot kaydinda drain kaldi");
    assert.equal(gonder().drain, null, "delta drain'i null ile silmedi");
    // Cevrilen yiyici emmiyor: enerji yerinde kaliyor.
    const enerji = reaktor.energy;
    sur(room, 2);
    assert.equal(reaktor.energy, enerji, "cevrilen yiyici emmeye devam etti");
  });
}

test("enerji binası kalmayınca yiyici nexusa iniyor", () => {
  const room = oda(2);
  kur(room, "warrior-1", 3, 7);
  const yiyici = ozel(room, "eater", 0, 6);
  assert.ok(sur(room, 120, () => !room.enemies.has(yiyici.id)), "yiyici nexusa inmedi");
  assert.ok(room.teamHealth < 100);
});

test("duvarla kapalı enerji binası için yiyici duvarı kırıyor", () => {
  const room = oda(2);
  const reaktor = kur(room, "warrior-8", 6, 8);
  reaktor.energy = 50;
  const duvarlar = cevir(room, 6, 8);
  ozel(room, "eater", 0, 8);
  assert.ok(sur(room, 30, () => Object.values(duvarlar).some((wall) => wall.hp < wall.maxHp)), "yiyici duvara vurmadi");
  assert.ok(duvarlar.left.hp < duvarlar.left.maxHp, "binaya en yakin yoldaki (sol) duvar degil");
  assert.equal(reaktor.energy, 50);
});

test("işçiler yıkılan enerji binasından sonra çökmeden diğer binaya dönüyor", () => {
  const room = oda(2);
  // Arenada ekip ussuyle iniyor: once us (ortada).
  room.ensurePlayerBase("p1");
  room.setupPhase = false;
  const ilk = kur(room, "warrior-8", 2, 9);
  const ikinci = kur(room, "warrior-8", 9, 9);
  ilk.energy = 5;
  ikinci.energy = 5;
  room.ensureLogisticsWorkers();
  const toplayici = room.drones.get("logistics-p1-crystalCollector");
  const tasiyici = room.drones.get("logistics-p1-energyTransport");
  assert.ok(toplayici && tasiyici);
  for (let tick = 0; tick < 40; tick += 1) room.updateDrones(50, 0.05);
  const bagli = toplayici.targetTowerId;
  assert.ok(bagli === ilk.id || bagli === ikinci.id, "toplayici reaktore baglanmadi");
  const hedef = bagli === ilk.id ? ilk : ikinci;
  const diger = hedef === ilk ? ikinci : ilk;
  hedef.energy = 0;
  const hedefHucre = worldToGrid(hedef.x, hedef.y, room.activeMap);
  ozel(room, "eater", hedefHucre.col, hedefHucre.row - 1);
  assert.ok(sur(room, 10, () => hedef.hp === 0), "yiyici binayi yikmadi");
  assert.doesNotThrow(() => {
    for (let tick = 0; tick < 120; tick += 1) {
      room.updateDrones(50, 0.05);
      room.updateEnemies(0.05);
    }
  });
  assert.equal(toplayici.targetTowerId, diger.id, "toplayici ayakta kalan reaktore donmedi");
  assert.ok(room.drones.has(tasiyici.id), "tasiyici kayboldu");
});

// --- Isitici --------------------------------------------------------------------------

test("ısıtıcı yalnızca yakınındaki ateş eden kuleleri ısıtıyor", () => {
  const room = oda(2);
  const yakin = kur(room, "warrior-1", 5, 6);
  const uzak = kur(room, "warrior-1", 9, 6);
  const reaktor = kur(room, "warrior-8", 7, 7);
  const yakinDuvar = duvar(room, 6, 7, "top");
  const isitici = ozel(room, "heater", 6, 7);
  isitici.speed = 0;
  room.applyHeaterHeat(isitici, 1);
  const beklenen = HEATER_HEAT_PER_SECOND_RATIO * 100;
  assert.ok(Math.abs(yakin.temperature - beklenen) < 0.001, `yakin kule ${yakin.temperature}`);
  assert.equal(uzak.temperature, 0, "uzak kule isindi");
  assert.equal(reaktor.temperature, 0, "kaynak binasi isindi");
  assert.equal(yakinDuvar.temperature, 0, "duvar isindi");
});

test("ısıtıcının ısısı kilit kuralına uyuyor ve normal yolda yürüyor", () => {
  const room = oda(2);
  const kule = kur(room, "warrior-1", 5, 6);
  const isitici = ozel(room, "heater", 6, 6);
  isitici.speed = 0;
  for (let step = 0; step < 100 && !kule.heatLocked; step += 1) room.applyHeaterHeat(isitici, 0.1);
  assert.equal(kule.heatLocked, true, "kule kilide girmedi");
  assert.ok(kule.temperature <= 100);
  // Isitici kendi basina nexusa yuruyor (yol alani yok, normal yol).
  const yuruyen = ozel(room, "heater", 2, 0);
  assert.ok(sur(room, 120, () => !room.enemies.has(yuruyen.id)), "isitici nexusa inmedi");
});

// --- Dogum plani ----------------------------------------------------------------------

test("1. aşamada baskın işçileri dışında özel düşman yok ve plan zarı atılmıyor", () => {
  const room = oda(1);
  const gercek = Math.random;
  let calls = 0;
  Math.random = () => {
    calls += 1;
    return gercek();
  };
  try {
    for (let wave = 1; wave <= 20; wave += 1) room.planWaveSpawns(wave);
  } finally {
    Math.random = gercek;
  }
  assert.equal(calls, 0, "1. asama plani zar atti");
  assert.equal(room.specialSeed, undefined);
  for (let wave = 1; wave <= 20; wave += 1) {
    assert.equal(getSpecialEnemyTotal(1, wave), 0);
    const spawned = dalgayiDogur(room, wave);
    assert.ok(spawned.every((enemy) => !enemy.special || enemy.special.kind === "harvester"), `${wave}. dalgada ozel dusman`);
  }
});

test("2. aşamadan itibaren özel düşmanlar dalganın içinde doğuyor ve sayılar tabloya uyuyor", () => {
  for (const stage of [2, 3, 4, 5]) {
    for (const wave of [1, 4, 8, 13, 19]) {
      const room = oda(stage);
      room.specialSeed = 1000 + stage * 31 + wave;
      const spawned = dalgayiDogur(room, wave);
      const plan = room.waveSpecialPlan;
      assert.ok(plan, `${stage}/${wave}: plan yok`);
      const specials = spawned.filter((enemy) => enemy.special && enemy.special.kind !== "harvester");
      assert.equal(specials.length, plan.spawns.length, `${stage}/${wave}: dogan ozel sayisi plandan farkli`);
      assert.ok(specials.length >= 1, `${stage}/${wave}: hic ozel yok`);
      assert.equal(spawned.length, room.waveTarget + getHarvesterRaidCount(wave));
      for (const kind of ["hunter", "heater", "eater"]) {
        assert.equal(specials.filter((enemy) => enemy.special.kind === kind).length, plan.spawns.filter((spawn) => spawn.kind === kind).length);
      }
      assert.ok(spawned.length - specials.length >= 1, "dalga yalnizca ozel dusman");
      assert.equal(spawned[0].special, undefined, `${stage}/${wave}: ilk dogum ozel dusman`);
      const normals = spawned.filter((enemy) => !enemy.special && !enemy.champion).length;
      // Pay dalga paterninin orijinal sayisindan (zirhli kolda bugunkunden az).
      assert.ok(normals >= Math.ceil(room.wavePatternPlan.slotCount * SPECIAL_MIN_NORMAL_SHARE), `${stage}/${wave}: normal dogum ${normals}`);
    }
  }
});

test("plan tabloyu, tür kilitlerini ve payları tutuyor; dalga hiçbir zaman yalnızca özel düşman değil", () => {
  // Tablo iki kat (sahibinin istegi); 2. asama erken dalgalar adil: 1-2. dalga iki isitici.
  assert.equal(SPECIAL_ENEMY_COUNT_MULTIPLIER, 2);
  assert.equal(SPECIAL_MAX_SLOT_SHARE, 0.5);
  assert.equal(SPECIAL_MIN_NORMAL_SHARE, 0.4);
  assert.deepEqual({ ...TOWER_HUNTER_MAX_PER_WAVE }, { 2: 2, 3: 2, 4: 4, 5: 4 });
  const tablo = (stage) => Array.from({ length: 20 }, (_, index) => getSpecialEnemyTotal(stage, index + 1));
  assert.deepEqual(tablo(2), [2, 2, 2, 2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 6, 6, 6, 6, 6, 6]);
  assert.deepEqual(tablo(3), [4, 4, 4, 4, 4, 6, 6, 6, 6, 6, 8, 8, 8, 8, 8, 10, 10, 10, 10, 10]);
  assert.deepEqual(tablo(4), [6, 6, 6, 6, 8, 8, 8, 8, 10, 10, 10, 10, 12, 12, 12, 12, 14, 14, 14, 14]);
  assert.deepEqual(tablo(5), [8, 8, 8, 8, 10, 10, 10, 12, 12, 12, 14, 14, 14, 14, 16, 16, 16, 18, 18, 18]);
  // 5. asamanin ustu 5. asamanin tablosu.
  assert.deepEqual(tablo(7), tablo(5));
  for (let wave = 1; wave < 20; wave += 1) {
    for (let stage = 2; stage <= 5; stage += 1) {
      assert.ok(getSpecialEnemyTotal(stage, wave + 1) >= getSpecialEnemyTotal(stage, wave), "dalgayla azaliyor");
      if (stage < 5) assert.ok(getSpecialEnemyTotal(stage + 1, wave) > getSpecialEnemyTotal(stage, wave), "asamayla artmiyor");
    }
  }
  let hunters = 0;
  let heaters = 0;
  for (let stage = 2; stage <= 5; stage += 1) {
    for (let wave = 1; wave <= 20; wave += 1) {
      for (const [scale, players] of [[1, 1], [2, 1], [2, 4]]) {
        const slots = getArenaWaveEnemyCount(wave, scale, players);
        const champion = getWaveChampionPlan(wave, slots);
        for (let seed = 1; seed <= 6; seed += 1) {
          const plan = planWaveSpecials({
            stage,
            wave,
            slotCount: slots,
            champion: champion ? { replaced: champion.replaced, slot: champion.slot } : undefined,
            cols: 12 * scale,
            random: createSpecialRandom(seed, wave)
          });
          const total = getWaveSpecialEnemyCount(stage, wave, slots);
          assert.ok(plan.spawns.length <= total);
          if (scale === 1 && players === 1 && stage === 2) assert.equal(plan.spawns.length, total, `2/${wave}: tablodan az`);
          assert.ok(plan.replaced <= Math.floor(slots * SPECIAL_MAX_SLOT_SHARE), "ozel pay asildi");
          const normal = slots - (champion ? champion.replaced : 0) - plan.replaced;
          assert.ok(normal >= Math.ceil(slots * SPECIAL_MIN_NORMAL_SHARE), `${stage}/${wave}: normal pay ${normal}/${slots}`);
          const spawnCount = slots - (champion ? champion.replaced - 1 : 0) - plan.spawns.reduce((sum, spawn) => sum + spawn.replaced - 1, 0);
          const indices = plan.spawns.map((spawn) => spawn.index);
          assert.equal(new Set(indices).size, indices.length, "ayni yere iki ozel");
          assert.ok(indices.every((index) => index >= 1 && index < spawnCount), "yer dalga disinda");
          if (champion) assert.ok(!indices.includes(champion.slot), "sampiyonun yerine ozel kondu");
          const kindCount = (kind) => plan.spawns.filter((spawn) => spawn.kind === kind).length;
          for (const kind of ["hunter", "heater", "eater"]) {
            if (wave < SPECIAL_KIND_FIRST_WAVE[kind][stage]) assert.equal(kindCount(kind), 0, `${stage}/${wave}: ${kind} erken`);
          }
          assert.ok(kindCount("hunter") <= TOWER_HUNTER_MAX_PER_WAVE[stage]);
          hunters += kindCount("hunter");
          heaters += kindCount("heater");
        }
      }
    }
  }
  assert.ok(hunters > 0, "hic avci yok");
  assert.ok(heaters > hunters * 2, `avci (${hunters}) isiticidan (${heaters}) seyrek degil`);
});

/** Tek oyunculu standart haritada dalganin plani (sampiyonuyla). */
function soloPlan(stage, wave, seed, slots = getWaveEnemyCount(wave)) {
  const champion = getWaveChampionPlan(wave, slots);
  const plan = planWaveSpecials({
    stage,
    wave,
    slotCount: slots,
    champion: champion ? { replaced: champion.replaced, slot: champion.slot } : undefined,
    cols: 12,
    random: createSpecialRandom(seed, wave)
  });
  return { plan, champion, slots };
}

test("avcı tablonun ilk dalgasından itibaren gerçekten çıkıyor; tam hava dalgalarında yok", () => {
  // Hata: sigmayan listede once avci isiticiye donuyordu; 4. asamada ilk avci
  // 3. dalga yerine 6., 5. asamada 2. dalga yerine 7. dalgada cikiyordu.
  const SEEDS = 600;
  for (const stage of [2, 3, 4, 5]) {
    const first = SPECIAL_KIND_FIRST_WAVE.hunter[stage];
    let firstSeen;
    for (let wave = 1; wave <= 20; wave += 1) {
      let withHunter = 0;
      for (let seed = 1; seed <= SEEDS; seed += 1) {
        if (soloPlan(stage, wave, seed * 7919).plan.spawns.some((spawn) => spawn.kind === "hunter")) withHunter += 1;
      }
      const rate = withHunter / SEEDS;
      if (rate > 0 && firstSeen === undefined) firstSeen = wave;
      if (wave < first || getWaveAirMode(wave) === "all") {
        assert.equal(withHunter, 0, `${stage}/${wave}: avci olmamaliydi`);
        continue;
      }
      // Secilen avci hic feda edilmiyor: oran, zarin kirpilmamis orani
      // (aktif havuzdaki agirlik, tablodaki sayi kadar zar) ile ayni.
      const picks = getSpecialEnemyTotal(stage, wave);
      const weight = getSpecialKindsForWave(stage, wave).reduce((sum, kind) => sum + SPECIAL_KIND_WEIGHTS[kind], 0);
      const beklenen = 1 - (1 - SPECIAL_KIND_WEIGHTS.hunter / weight) ** picks;
      assert.ok(rate >= 0.2, `${stage}/${wave}: avci orani ${rate}`);
      assert.ok(Math.abs(rate - beklenen) < 0.07, `${stage}/${wave}: avci orani ${rate.toFixed(3)}, zarin orani ${beklenen.toFixed(3)}`);
    }
    assert.equal(firstSeen, first, `${stage}. asama: ilk avci dalgasi tabloyla ayni degil`);
  }
});

test("sığmayan listede avcı kalıyor, ucuz özel düşmanlar sondan atılıyor; fazla avcı ısıtıcıya dönüyor", () => {
  // 5. asama 2. dalga: 12 dogum, ozel pay 6 dogum, avci 4 dogumluk, 8 zar.
  // Avcili plan: tek avci (ikincisi sigmaz, isiticiya doner) + 2 ucuz.
  // Avcisiz plan: 6 ucuz (8'in 6'si).
  let avcili = 0;
  let avcisiz = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    const { plan, slots } = soloPlan(5, 2, seed);
    assert.equal(slots, 13);
    const hunters = plan.spawns.filter((spawn) => spawn.kind === "hunter");
    const cheap = plan.spawns.length - hunters.length;
    assert.ok(plan.replaced <= 6);
    if (hunters.length > 0) {
      avcili += 1;
      assert.equal(hunters.length, 1, `tohum ${seed}: sigmayan ikinci avci kaldi`);
      assert.equal(hunters[0].replaced, 4);
      assert.equal(cheap, 2, `tohum ${seed}: avcinin yaninda ${cheap} ucuz`);
      assert.ok(plan.hunter, "avcili planda butce yok");
    } else {
      avcisiz += 1;
      assert.equal(cheap, 6, `tohum ${seed}: avcisiz planda ${cheap} ucuz`);
      assert.equal(plan.hunter, undefined);
    }
  }
  assert.ok(avcili > 150, `avcili plan ${avcili}/300`);
  assert.ok(avcisiz > 20, `avcisiz plan ${avcisiz}/300`);
});

test("iki kat sayı her dalga boyunda payları tutuyor: ilk doğum normal, dalga yalnızca özel düşman değil", () => {
  for (let stage = 2; stage <= 5; stage += 1) {
    for (const wave of [1, 2, 3, 5, 6, 7, 10, 15, 20]) {
      for (let slots = 1; slots <= 48; slots += 1) {
        for (let seed = 1; seed <= 3; seed += 1) {
          const { plan, champion } = soloPlan(stage, wave, seed, slots);
          const championReplaced = champion ? champion.replaced : 0;
          const etiket = `${stage}/${wave}/${slots}`;
          assert.ok(plan.replaced <= Math.floor(slots * SPECIAL_MAX_SLOT_SHARE), `${etiket}: ozel pay asildi`);
          const normal = slots - championReplaced - plan.replaced;
          if (plan.spawns.length > 0) {
            assert.ok(normal >= Math.ceil(slots * SPECIAL_MIN_NORMAL_SHARE), `${etiket}: normal pay ${normal}`);
            assert.ok(normal >= 1, `${etiket}: dalga yalnizca ozel dusman`);
          }
          const spawnCount = slots - (champion ? championReplaced - 1 : 0) - plan.spawns.reduce((sum, spawn) => sum + spawn.replaced - 1, 0);
          const indices = plan.spawns.map((spawn) => spawn.index);
          assert.equal(new Set(indices).size, indices.length, `${etiket}: ayni yere iki ozel`);
          assert.ok(indices.every((index) => index >= 1 && index < spawnCount), `${etiket}: ilk dogum ozel ya da yer dalga disinda`);
          if (champion) assert.ok(!indices.includes(champion.slot), `${etiket}: sampiyonun yerine ozel kondu`);
          assert.ok(plan.spawns.filter((spawn) => spawn.kind === "hunter").length <= TOWER_HUNTER_MAX_PER_WAVE[stage]);
        }
      }
    }
  }
});

test("özel düşmanlar telde türleriyle gidiyor; normal düşmanın kaydında alan yok", () => {
  const room = oda(2);
  const normal = (room.spawnEnemy(), [...room.enemies.values()].at(-1));
  const isitici = ozel(room, "heater", 3, 0);
  assert.ok(!("special" in createStaticEnemySnapshot(normal)));
  assert.equal(createStaticEnemySnapshot(isitici).special, "heater");
  const spawnMessages = room.sent.filter((entry) => entry.type === "enemy:spawn");
  assert.equal(spawnMessages.at(-1).payload.special, "heater");
  const kare = room.getSnapshot();
  assert.ok(kare.enemies.every((entry) => !("drain" in entry)));
  assert.ok(!("surges" in kare));
});

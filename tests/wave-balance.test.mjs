import test from "node:test";
import assert from "node:assert/strict";
import {
  ENEMY_COUNT_WAVE_MULTIPLIER,
  PLAYER_TOWER_LIMIT,
  ENEMY_REWARD_MULTIPLIER,
  FINAL_STEP,
  FINAL_WAVE,
  getEnemyCombatDefinition,
  getWaveCompletionGold,
  getWaveEnemyCount,
  getArenaWaveEnemyCount,
  getWaveEnemyMaxHp,
  getWaveHpMultiplier,
  getWaveEnemyMaxShield,
  getEnemySpawnHealth,
  enemyCombatDefinitions,
  enemyRaceDefinitions,
  MAX_HP_PER_BAR,
  getTowerRealDps,
  getTowerBaseLevelDamage,
  calculateDamageTaken,
  towerCatalog
} from "../packages/shared/dist/index.js";

test("10 dalgalık (20 kademe) kazanılabilirlik eğrisini sabitler", () => {
  assert.equal(FINAL_WAVE, 10);
  assert.equal(FINAL_STEP, 20);
  // Zorluk kalinliktan kalabaliga kaydi: dalga basina dusman sayisi daha dik
  // artiyor, tek dusmanin cani daha yavas. 20. dalgada 73 kalin dusman yerine
  // 142 ince dusman var.
  assert.equal(ENEMY_COUNT_WAVE_MULTIPLIER, 1.15);
  assert.equal(getWaveEnemyCount(20), 157);

  // Tek haneli denge (2026-12-24): can elle hesaplanabilecek kadar kucuk ve duz artiyor.
  const grunt = getEnemyCombatDefinition("grunt").maxHp;
  assert.deepEqual([1, 2, 3, 4, 5, 6, 10, 15, 20].map((wave) => getWaveEnemyMaxHp(grunt, wave)), [6, 7, 9, 12, 13, 16, 24, 42, 60]);
});

/**
 * Kontenjan tek bir yerde yaziyor.
 *
 * Sunucu sinirlamayi uyguluyor, simulator ise bot ayni kontenjanla oynamazsa
 * olctugu zafer orani gercek oyunun orani olmuyor. Iki sabit ayri yasadigi
 * surece denge olcumu sessizce yanlis dayanaga oturuyordu.
 */
test("kule kontenjani herkes icin ayni ve paylasilan sabitten geliyor", () => {
  assert.equal(PLAYER_TOWER_LIMIT, 20);
});

/**
 * Seviye atlamak hicbir kuleyi kotulestiremez.
 *
 * Elle yazilmis carpan tablolari bu kurali sessizce ihlal edebiliyordu: Ucube'nin
 * tablosunda 6->7 gecisinde bir delik vardi ve oyuncu altin ile deneyim harcayip
 * kulesinin DPS'ini 59.8'den 48.5'e dusuruyordu. Yeni bir kule egrisi yazan
 * herkesin ayni tuzaga dusmesini bu test engeller.
 */
test("hiçbir kule seviye atlayınca zayıflamaz", () => {
  for (const towers of Object.values(towerCatalog)) {
    for (const tower of towers) {
      if (tower.resourceProvider || getTowerRealDps(tower, 1) <= 0) continue;
      for (let level = 2; level <= 10; level += 1) {
        const previous = getTowerRealDps(tower, level - 1);
        const current = getTowerRealDps(tower, level);
        assert.ok(
          current >= previous,
          `${tower.id}: seviye ${level - 1} -> ${level} DPS'i ${previous.toFixed(1)} -> ${current.toFixed(1)} dusuruyor`
        );
      }
    }
  }
});

/**
 * Seviye tek basina oyunu belirlememeli.
 *
 * 1'den 10'a cikmak bir donem DPS'i 48 katina cikariyordu; kart katmaninin
 * tamami x2-3, karakterlerin imza mekanikleri ise +%24 ile +%32 arasindaydi.
 * Boyle bir farkta oyunun butun ilginc kararlari anlamsizlasir ve dogru oynanis
 * "iki kuleyi maxla" olur. Ust sinir o dengesizligin geri donmesini engeller.
 */
test("seviye egrisi diger guc kaynaklarini ezmez", () => {
  for (const towers of Object.values(towerCatalog)) {
    for (const tower of towers) {
      if (tower.resourceProvider || getTowerRealDps(tower, 1) <= 0) continue;
      const ratio = getTowerRealDps(tower, 10) / getTowerRealDps(tower, 1);
      assert.ok(ratio <= 30, `${tower.id}: seviye egrisi x${ratio.toFixed(1)} ile cok dik`);
    }
  }
});

test("her düşmanın canı ve kalkanı tam sayı ve en fazla iki haneli", () => {
  for (const type of Object.keys(enemyCombatDefinitions)) {
    for (let wave = 1; wave <= FINAL_STEP; wave += 1) {
      const { maxHp, maxShield, armor } = getEnemySpawnHealth(type, wave);
      for (const value of [maxHp, maxShield, armor]) assert.ok(Number.isInteger(value), `${type} dalga ${wave}: ${value}`);
      assert.ok(maxHp >= 1 && maxHp <= MAX_HP_PER_BAR, `${type} dalga ${wave}: ${maxHp} can`);
    }
  }
});

test("her kulenin vuruşu her seviyede tam sayı ve en fazla iki haneli", () => {
  for (const towers of Object.values(towerCatalog)) {
    for (const tower of towers) {
      if (tower.resourceProvider || tower.damage <= 0) continue;
      for (let level = 1; level <= 10; level += 1) {
        const damage = getTowerBaseLevelDamage(tower, level);
        assert.ok(Number.isInteger(damage) && damage >= 1 && damage <= 99, `${tower.id} seviye ${level}: ${damage}`);
      }
    }
  }
});

/**
 * Ilk dalgalarin referans hissi.
 *
 * Sahibin karari (2026-12-08): "Dusmanlar oyun basi ilk 5-6 dalga hep tek
 * vurusta oluyor; erken oyunda canlari biraz artiralim." Notr irkta seviye 1
 * Hiza Emri er'i ilk alti dalgada hic tek atmiyor. 1. asamanin golemi
 * fiziksele zayif (iki kat hasar): orada yalnizca ilk iki dalganin er'i tek
 * vurusta gidiyor.
 */
test("ilk altı dalgada seviye 1 Hiza Emri normal düşmanı tek vuruşta düşürmez", () => {
  const hiza = towerCatalog.zeynep.find((tower) => tower.id === "zeynep-1");
  assert.ok(hiza);

  const hitsToKill = (enemyType, wave, damageResistances = {}) => {
    const enemy = getEnemyCombatDefinition(enemyType);
    let hp = getWaveEnemyMaxHp(enemy.maxHp, wave);
    let shield = getWaveEnemyMaxShield(enemy.shield, wave);
    let hits = 0;
    while (hp > 0 && hits < 50) {
      const result = calculateDamageTaken(
        { amount: getTowerBaseLevelDamage(hiza, 1), damageType: hiza.damageType, hitType: hiza.hitType },
        { armor: enemy.armor, shield, damageResistances }
      );
      shield = result.remainingShield;
      hp -= result.hpDamage;
      hits += 1;
    }
    return hits;
  };

  const golem = enemyRaceDefinitions.golem.damageResistances;
  for (const wave of [1, 2, 3, 4, 5, 6]) {
    assert.ok(hitsToKill("grunt", wave) >= 2, `dalga ${wave}: grunt tek vurusta oluyor`);
    assert.ok(hitsToKill("shooter", wave) >= 2, `dalga ${wave}: shooter tek vurusta oluyor`);
    assert.ok(hitsToKill("brute", wave) >= 3, `dalga ${wave}: brute uc vurustan once oluyor`);
    assert.equal(hitsToKill("grunt", wave, golem), wave <= 2 ? 1 : 2, `dalga ${wave}: golem grunt`);
    assert.ok(hitsToKill("brute", wave, golem) >= 2, `dalga ${wave}: golem brute tek vurusta oluyor`);
  }
});

test("dalga canı hiçbir dalgada geriye gitmez", () => {
  for (let wave = 2; wave <= FINAL_STEP; wave += 1) {
    assert.ok(
      getWaveHpMultiplier(wave) > getWaveHpMultiplier(wave - 1),
      `dalga ${wave}: can carpani onceki dalgadan dusuk`
    );
  }
});

test("düşman sayısı harita ölçeği ve oyuncu sayısıyla çarpılır", () => {
  // Carpan arenanin buyuklugu (`ARENA_SCALES`): haritalar 2026-12-05'te iki
  // katina cikti; 1x eski 2x'in sayisini (x2), 2x eski 4x'inkini (x4) aliyor.
  assert.equal(getWaveEnemyCount(1), 11);
  // Ilk sekiz kademede (dort dalga) yarisi (`EARLY_WAVE_ENEMY_SHARE`); 9'dan sonra tam.
  assert.equal(getArenaWaveEnemyCount(1, 1, 1), 11);
  assert.equal(getArenaWaveEnemyCount(7, 1, 1), 25);
  assert.equal(getArenaWaveEnemyCount(8, 1, 1), 29);
  assert.equal(getArenaWaveEnemyCount(9, 1, 1), 2 * getWaveEnemyCount(9));
  assert.equal(getArenaWaveEnemyCount(1, 2, 1), 22);
  // Eski 3x ve 4x 2x'e iniyor.
  assert.equal(getArenaWaveEnemyCount(1, 3, 1), 22);
  assert.equal(getArenaWaveEnemyCount(1, 4, 1), 22);
  // Co-op: her ek oyuncu icin +%35 (4 oyuncu: x2,05).
  assert.equal(getArenaWaveEnemyCount(1, 1, 4), 23);
  assert.equal(getArenaWaveEnemyCount(1, 2, 4), 45);
});

test("dalga ekonomisini ve rejenerasyon ölçeklemesini sabitler", () => {
  // Gelir +%30 (2026-10-21): 1,5 x (1,8 x 1,3) x 1,2; dalga sonu da 1,8 x 1,3.
  assert.ok(Math.abs(ENEMY_REWARD_MULTIPLIER - 4.212) < 1e-9, "oldurme altini 1,5 x 2,34 x 1,2");
  // Oyuncunun dalgasi iki kademenin toplami.
  assert.equal(getWaveCompletionGold(1), 61 + 68);
  assert.equal(getWaveCompletionGold(10), 187 + 194);

  const brute = getEnemyCombatDefinition("brute");
  const wave20Regen = brute.healthRegenPerSecond * getWaveHpMultiplier(20);
  assert.equal(Math.round(wave20Regen * 1000) / 1000, 0.1);
});

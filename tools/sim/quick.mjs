/**
 * HIZLI KIP (YAKLASIK): haritasiz, soyut ekonomi/DPS modeli.
 *
 * Gercek oyunu oynamiyor; isabet, donus hizi, menzil, kontrol, yerlesim,
 * lojistik (isci/mermi/enerji), ozel dusmanlar, karsi ataklar ve irk
 * mekanikleri yok. Yalnizca cok hizli taramalar icin: binlerce tohum
 * saniyeler icinde. Sonuclari gercek oda kipine (`match.mjs`) gore cok
 * iyimser; hata `node tools/sim/validate.mjs --quick` ile olculuyor ve
 * `docs/simulator.md`de yaziyor.
 *
 * Sabitler paylasilan paketten ve sunucudan okunuyor (kopya sayi yok):
 * baslangic altini (`getPlayerStartGold`), seviye altin bedeli
 * (`getTowerLevelGoldCost`), irk zaaf/direnci (`enemyRaceDefinitions`,
 * iki kat / yari), Atakan yalnizlik carpani (`ATAKAN_ISOLATION_DAMAGE_MULTIPLIER`), dalga
 * sayisi (`getArenaWaveEnemyCount`), kart ve esya degerleri katalogdan.
 */
import { getPlayerStartGold } from "../../apps/server/dist/rooms/MatchRoom.js";
import {
  getTowerLevelGoldCost,
  getTowerMaxLevel,
  getArenaWaveEnemyCount,
  pickWaveEnemyType,
  getStageRace,
  enemyRaceDefinitions,
  ATAKAN_ISOLATION_DAMAGE_MULTIPLIER,
  FINAL_WAVE,
  FINAL_STEP,
  getSetupCardPicks,
  getStepWave,
  getWaveFirstStep,
  isWaveLastStep,
  ENEMY_REWARD_MULTIPLIER,
  getEnemyGoldWaveMultiplier,
  getEarlyWaveRewardMultiplier,
  getTowerRealDps,
  canEquipShopItem,
  cardAppliesToTower,
  cardCatalog,
  drawCards,
  drawShopOffers,
  shopCatalog,
  SHOP_OFFER_COUNT,
  shopItemAppliesToTower,
  getShopItemPrice,
  getEnemyCombatDefinition,
  getModifierAdd,
  getModifierMultiplier,
  getStatConversionAdd,
  CLEAN_WAVE_GOLD,
  CRIT_KILL_GOLD,
  TOWER_BASE_CRITICAL_CHANCE,
  TOWER_BASE_CRITICAL_DAMAGE_MULTIPLIER,
  getEnemyExp,
  getTowerBuildCost,
  getTowerLevelExpCost,
  getWaveCompletionGold,
  getWaveEnemyCount,
  getWaveEnemyMaxHp,
  getWaveEnemyMaxShield,
  isFlyingWaveSpawn,
  AIR_ENEMY_HEALTH_MULTIPLIER,
  getWaveChampionPlan,
  getWaveSpawnCount,
  getEnemySpawnHealth,
  getEnemyStructureDamageMultiplier,
  getStructureRepairCost,
  getStructureHealthMultiplier,
  wallTower,
  SIEGE_STRUCTURE_DAMAGE_MULTIPLIER,
  SIEGE_FIRST_WAVE,
  SIEGE_SPAWN_RATIO,
  towerCatalog,
  PLAYER_TOWER_LIMIT,
  BASE_SIZE_CELLS,
  getWaveEdges,
  getArenaDimensions,
  createOpenArenaMap,
  getMapGridSize
} from "../../packages/shared/dist/index.js";
import { getRingRadius } from "./layout.mjs";

const BASE_TOWER_CAPACITY = PLAYER_TOWER_LIMIT;

/** Asamanin irkina gore kulenin hasar carpani (1 - direnc). */
function raceDamageMultiplier(definition, stage) {
  const resistances = enemyRaceDefinitions[getStageRace(stage)]?.damageResistances ?? {};
  return 1 - (resistances[definition.damageType] ?? 0);
}

/** Atakan kuleleri (Sunucu haric) bot gibi yalniz kuruluyor varsayimi. */
function isolationMultiplier(definition) {
  return definition.id.startsWith("warrior-") && definition.id !== "warrior-2" ? ATAKAN_ISOLATION_DAMAGE_MULTIPLIER : 1;
}

/**
 * Duvar modeli (us duzeni, 2026-12-06).
 *
 * Simulatorde harita yok, dolayisiyla duvari yerlestirmek de yok. Modellenen
 * sey gercek kipteki botun halkasinin (tools/sim/layout.mjs) ne yaptigi:
 * ussun cevresinde `getRingRadius` kare uzakta kapali bir duvar halkasi,
 * acik kenar basina bir kapi (ussun genisliginde, acik kenara bakan yuzun
 * kosesinde). Kara dusmani ussune dogru yururken halkanin yuzune carpiyor ve
 * duvar boyunca kapiya yuruyor; bu yuruyus iceri bakan kulelerin menzilinde
 * gectigi icin kulelere fazladan ates saniyesi kazandiriyor. Kapi her zaman
 * var: halka kirilmiyor (eski tek hat modelindeki tarama + kirma bedeli yok).
 *
 * Olcu gercek arenadan: 1x arena (`getArenaDimensions`), kare boyu ve halka
 * yaricapi (16x24'te 5: halka 7x7, iki yuzu 14 parca). Eski model 11 sutunluk
 * tek bir yatay hat varsayiyordu.
 *
 * Modellenmeyenler acikca soylenmeli: halkanin haritadaki yeri, yasak
 * bolgelerin actigi delikler, kulelerin halkaya gore yerlesimi; ucanlar
 * halkayi tumden atliyor (katki dalganin kara payiyla olcekleniyor; 5. ve
 * 10. dalgada sifir). Yani bu model duvarin ust sinirini degil, ortalama
 * katkisini olcer.
 */
const ARENA = getArenaDimensions(1);
const MAP_CELL_SIZE = getMapGridSize(createOpenArenaMap(ARENA.cols, ARENA.rows));
const RING_RADIUS = getRingRadius(ARENA.cols);
/** Halkanin bir yuzu (parca): nexus ve yaricap. Halka iki yuzlu: ust ve sag. */
const RING_SIDE_SEGMENTS = BASE_SIZE_CELLS + RING_RADIUS;
const RING_SEGMENTS = 2 * RING_SIDE_SEGMENTS;
/** Grunt taban hizi; oyalama suresi bununla saniyeye cevrilir. */
const REFERENCE_ENEMY_SPEED = 50;
/** Bir dalgada duvarlarin ortalama ne kadarinin hasar aldigi. */
const WALL_DAMAGE_PER_WAVE = 0.45;

/**
 * Dalganin halkasi kac duvar: cevre eksi acik kenar basina bir kapi
 * (`getWaveEdges`: sag taraf 5. dalgada aciliyor). Buradaki `step` 1..20
 * guc kademesi; bir dalga iki kademe.
 * Yeni kenar acilinca bot o kapinin duvarlarini satiyor.
 */
export function getRingWallTarget(step) {
  return RING_SEGMENTS - getWaveEdges(getStepWave(step)).length * BASE_SIZE_CELLS;
}

/**
 * Halkanin dalgaya kazandirdigi ek ates suresi.
 *
 * Dusman haritayi bilmiyor: ussune dogru yuruyor, halkaya carpinca duvari
 * tutup kapiyi ariyor. Elin yarisi yakin koseye doner (kapi o kosedeyse yarim
 * yuz), yarisi obur yone: halkayi dolasip bir sonraki kapiya (cevre / kapi
 * sayisi). Acilan her kenar bir kapi daha demek: dolasma kisaliyor.
 *
 * Delikli halka (eksik duvar) daha az oyalar: dusman delikten girer; katki
 * tamlikla dogru orantili.
 */
function getWallDelaySeconds(wallCount, wallHp, groundRatio, step) {
  if (wallCount <= 0 || wallHp <= 0 || groundRatio <= 0) return 0;
  const secondsPerCell = MAP_CELL_SIZE / REFERENCE_ENEMY_SPEED;
  const completeness = Math.min(1, wallCount / getRingWallTarget(step));
  const detourCells = (RING_SIDE_SEGMENTS / 2 + RING_SEGMENTS / getWaveEdges(getStepWave(step)).length) / 2;
  return groundRatio * completeness * detourCells * secondsPerCell;
}

/**
 * Dalganin duvara verdigi asinmanin carpani: kusatma dusmanlarinin ek
 * asinmasi ve butun dusman -> yapi hasarinin dalga carpani.
 */
function getWallWearMultiplier(step) {
  const siege = step >= SIEGE_FIRST_WAVE
    ? 1 + SIEGE_SPAWN_RATIO * (SIEGE_STRUCTURE_DAMAGE_MULTIPLIER - 1)
    : 1;
  return siege * getEnemyStructureDamageMultiplier(step);
}

export const botStrategies = {
  // `wallBias`: her hazirlik fazinda duvara ayrilan altin payi. 0 duvarsiz
  // oynayan bir botu, 1 ise hattini once oren bir botu tarif eder.
  balanced: { characterId: "warrior", axes: ["dps", "amplify"], buildBias: 1, upgradeBias: 1, combatSeconds: 20, wallBias: 0.25 },
  builder: { characterId: "warrior", axes: ["economy", "dps"], buildBias: 1.3, upgradeBias: 0.75, combatSeconds: 68, wallBias: 0.4 },
  upgrader: { characterId: "zeynep", axes: ["dps", "amplify"], buildBias: 0.75, upgradeBias: 1.3, combatSeconds: 64, wallBias: 0.15 },
  turtle: { characterId: "warrior", axes: ["barricade", "dps"], buildBias: 0.7, upgradeBias: 0.9, combatSeconds: 20, wallBias: 0.7 },
  rusher: { characterId: "warrior", axes: ["dps", "amplify"], buildBias: 1.2, upgradeBias: 1.1, combatSeconds: 20, wallBias: 0 }
};

export function createSeededRandom(seed = 1) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Asama, kulelerin irk carpani icin (simulateRun boyunca; esler zamanli). */
let currentStage = 1;

export function simulateRun({ seed = 1, strategy = "balanced", stage = 1, operator } = {}) {
  currentStage = stage;
  const random = createSeededRandom(seed);
  const baseConfig = botStrategies[strategy] ?? botStrategies.balanced;
  const config = operator ? { ...baseConfig, characterId: operator } : baseConfig;
  const definitions = towerCatalog[config.characterId].filter((tower) => !tower.resourceProvider && tower.damage > 0);
  const towers = [];
  const playerModifiers = [];
  const ownedCardIds = [];
  const cardHistory = [];
  const ownedShopItemIds = [];
  // Vadeli Mevduat: odenecegi dalga ve tutari (sunucudaki `goldDeposits`).
  const deposits = [];
  let gold = getPlayerStartGold(config.characterId);
  let experience = 0;
  let nexusHealth = 100;
  let reachedWave = 0;
  // Duvarlar tek tek degil, ortak canli bir hat olarak tutulur: simulatorde
  // konum olmadigi icin hangi duvarin nerede oldugu zaten anlamsiz.
  let wallCount = 0;
  let wallHealthRatio = 1;

  for (let step = 1; step <= FINAL_STEP; step += 1) {
    const wave = getStepWave(step);
    const setup = step === getWaveFirstStep(wave);
    spendGold({ towers, definitions, playerModifiers, config, goldRef: { get value() { return gold; }, set value(value) { gold = value; } } });
    // Esyalar kule basina takildigi icin tek bir esya artik anlamli bir yatirim
    // degil; gercek oyuncu her hazirlik fazinda parasi yettigince alir. Teklif
    // listesi tukenene veya altin bitene kadar satin alinir.
    // Kule esyalarinin sinirlari ve fiyati kule basina; bot aldigini hemen takiyor, envanteri bos.
    const shopLoadout = () => ({ towers: towers.map((tower) => ({ definition: tower.definition, equippedItemIds: tower.equippedShopItemIds })) });
    const shopOffers = !setup || wave === 1 ? [] : drawShopOffers({ preferredAxes: config.axes, towers: definitions, ownedItemIds: ownedShopItemIds, ownedCardIds, loadout: shopLoadout(), random });
    const remainingOffers = [...shopOffers];
    let shopSafety = SHOP_OFFER_COUNT;
    while (shopSafety-- > 0) {
      const purchase = remainingOffers
        .map((item) => ({ item, price: getShopItemPrice(item, ownedShopItemIds, shopLoadout(), step), score: shopItemScore(item) }))
        .filter(({ price, score }) => price <= gold && score > 0)
        .sort((a, b) => b.score / Math.max(1, b.price) - a.score / Math.max(1, a.price))[0];
      if (!purchase) break;

      const target = towers
        .filter((tower) => canEquipShopItem(purchase.item, tower.definition, tower.equippedShopItemIds).ok)
        .sort((a, b) => getTowerDps(b, playerModifiers, ownedCardIds) - getTowerDps(a, playerModifiers, ownedCardIds))[0];
      if (!target) {
        // Takilacak uygun kule yoksa bu esya su an ise yaramaz, atla.
        remainingOffers.splice(remainingOffers.indexOf(purchase.item), 1);
        continue;
      }

      gold -= purchase.price;
      ownedShopItemIds.push(purchase.item.id);
      remainingOffers.splice(remainingOffers.indexOf(purchase.item), 1);
      target.equippedShopItemIds.push(purchase.item.id);
      target.modifiers.push(...purchase.item.effects);
    }
    const wallState = !setup ? { wallCount, wallHealthRatio } : maintainWalls({
      step,
      config,
      playerModifiers,
      wallCount,
      wallHealthRatio,
      goldRef: { get value() { return gold; }, set value(value) { gold = value; } }
    });
    wallCount = wallState.wallCount;
    wallHealthRatio = wallState.wallHealthRatio;

    spendExperience({ towers, config, experienceRef: { get value() { return experience; }, set value(value) { experience = value; } }, goldRef: { get value() { return gold; }, set value(value) { gold = value; } } });
    // Orijinal dogum sayisi; sampiyon bunun ortasindaki birkac dogumun yerine
    // geciyor (sunucuyla ayni kural, `getWaveChampionPlan`).
    const slotCount = getArenaWaveEnemyCount(step, 1, 1);
    const champion = getWaveChampionPlan(step, slotCount);
    const count = getWaveSpawnCount(step, slotCount, champion);
    let totalHealth = 0;
    let totalReward = 0;
    let totalExperience = 0;
    let groundCount = 0;
    for (let index = 0; index < slotCount; index += 1) {
      // Zar yerine gecilen dogumda da atiliyor: kart ve magaza zarlari
      // sampiyonlu ve sampiyonsuz kosuda ayni kalsin, fark yalnizca sampiyondan.
      const enemyType = pickWaveEnemyType(step, random());
      if (champion && index >= champion.slot && index < champion.slot + champion.replaced) {
        if (index === champion.slot) {
          // Sampiyon karada; cani ve kalkani sunucunun dogurdugu sayilar,
          // altin ve deneyimi yerine gectigi dogumlarin beklenen toplami.
          const health = getEnemySpawnHealth(champion.type, step, champion.hpMultiple);
          groundCount += 1;
          totalHealth += health.maxHp + health.maxShield;
          totalReward += champion.gold;
          totalExperience += champion.exp;
        }
        continue;
      }
      const enemy = getEnemyCombatDefinition(enemyType);
      const isAir = isFlyingWaveSpawn(step, index);
      const airMultiplier = isAir ? AIR_ENEMY_HEALTH_MULTIPLIER : 1;
      if (!isAir) groundCount += 1;
      totalHealth += getWaveEnemyMaxHp(enemy.maxHp, step, airMultiplier) + getWaveEnemyMaxShield(enemy.shield, step, airMultiplier);
      totalReward += Math.round(enemy.reward * ENEMY_REWARD_MULTIPLIER);
      totalExperience += getEnemyExp(step, enemyType, isAir ? "air" : "ground");
    }
    // Ucanlar duvari yok sayar; duvarin katkisi dalganin kara payi kadardir.
    const groundRatio = count > 0 ? groundCount / count : 1;
    const execution = 0.82 + random() * 0.36;
    // Duvarin tek katkisi budur: dusmani oyalayip kulelere fazladan ates
    // saniyesi kazandirmak.
    const wallHp = getWallHealth(playerModifiers) * wallHealthRatio;
    const combatSeconds = config.combatSeconds + getWallDelaySeconds(wallCount, wallHp, groundRatio, step);
    const damageBudget = towers.reduce((sum, tower) => sum + getTowerDps(tower, playerModifiers, ownedCardIds), 0) * combatSeconds * execution;
    const dealt = Math.min(totalHealth, damageBudget);
    distributeDamage(towers, dealt);
    if (damageBudget < totalHealth) {
      nexusHealth -= Math.ceil((1 - damageBudget / totalHealth) * 42);
      if (nexusHealth <= 0) {
        return result(false, reachedWave, towers, cardHistory, nexusHealth, seed, strategy, gold);
      }
    }
    // Dalga duvari yipratir; kusatma dusmani bunu belirgin sekilde hizlandirir.
    wallHealthRatio = Math.max(0, wallHealthRatio - WALL_DAMAGE_PER_WAVE * getWallWearMultiplier(step));
    if (wallHealthRatio <= 0) {
      // Yikilan duvar kendiliginden geri gelmez; oyuncu yeniden insa etmeli.
      wallCount = 0;
      wallHealthRatio = 1;
    }

    reachedWave = isWaveLastStep(step) ? wave : wave - 1;
    // Dalga bitince ayakta kalan yapilar yenileniyor (sunucudaki `renewTowersAfterWave`).
    if (isWaveLastStep(step)) wallHealthRatio = 1;
    // Oldurme altini oyuncunun carpaniyla (sunucudaki `awardEnemyGold`). Bir
    // donem carpan hic okunmuyordu: altin kartlari puanlaniyor ama botun
    // kesesine hicbir sey eklemiyordu.
    gold += totalReward * getEarlyWaveRewardMultiplier(step) * getEnemyGoldWaveMultiplier(step) * getModifierMultiplier(playerModifiers, "goldGain")
      + getCritKillGold({ towers, playerModifiers, ownedCardIds, count });
    if (isWaveLastStep(step) && wave < FINAL_WAVE) {
      gold += getWaveCompletionGold(wave);
      // Faiz Hesabi: sunucuyla ayni sira, dalga altinindan sonra, primlerden once.
      // Dalga sonu primleri: odenek, temiz dalga (sizinti yoksa) ve vadesi gelen mevduat.
      gold += getModifierAdd(playerModifiers, "waveIncome");
      if (damageBudget >= totalHealth && hasOwnedUnlock("gold:cleanWave", ownedCardIds, ownedShopItemIds)) gold += CLEAN_WAVE_GOLD;
      for (let index = deposits.length - 1; index >= 0; index -= 1) {
        if (deposits[index].dueWave > wave) continue;
        gold += deposits[index].amount;
        deposits.splice(index, 1);
      }
    }
    experience += totalExperience * getEarlyWaveRewardMultiplier(step);
    if (isWaveLastStep(step) && wave < FINAL_WAVE) {
      for (let pick = getSetupCardPicks(wave + 1); pick > 0; pick -= 1) {
        const choices = drawCards({ wave: wave + 1, nexusHp: nexusHealth, preferredAxes: config.axes, towers: definitions, ownedCardIds, random });
        const card = chooseCard(choices, config.axes, towers);
        if (card) {
          ownedCardIds.push(card.id);
          cardHistory.push({ wave, id: card.id, name: card.name });
          playerModifiers.push(...card.effects);
          if (card.onPick?.gold) gold += card.onPick.gold;
          if (card.onPick?.nexusCost) nexusHealth -= card.onPick.nexusCost;
          if (card.onPick?.deposit) deposits.push({ dueWave: wave + card.onPick.deposit.waves, amount: card.onPick.deposit.payout });
        }
      }
    }
  }
  return result(true, reachedWave, towers, cardHistory, nexusHealth, seed, strategy, gold);
}

export function simulateMany({ runs = 100, seed = 1, strategy = "balanced", stage = 1, operator } = {}) {
  const results = Array.from({ length: runs }, (_, index) => simulateRun({ seed: seed + index, strategy, stage, operator }));
  const wins = results.filter(({ result }) => result === "victory").length;
  const waveDistribution = Object.fromEntries([...new Set(results.map(({ reachedWave }) => reachedWave))].sort((a, b) => a - b).map((wave) => [wave, results.filter((run) => run.reachedWave === wave).length]));
  return { runs, strategy, wins, losses: runs - wins, winRate: wins / runs, waveDistribution, sample: results[0] };
}

function spendGold({ towers, definitions, playerModifiers, config, goldRef }) {
  const capacity = BASE_TOWER_CAPACITY + Math.floor(playerModifiers.filter(({ stat }) => stat === "towerCapacity").reduce((sum, mod) => sum + mod.add, 0));
  let safety = 40;
  while (safety-- > 0) {
    const build = definitions.map((definition) => ({ definition, cost: getTowerBuildCost(definition.cost), score: definition.damage / Math.max(1, definition.fireIntervalMs) / getTowerBuildCost(definition.cost) * config.buildBias })).filter(({ cost }) => cost <= goldRef.value && towers.length < capacity).sort((a, b) => b.score - a.score)[0];
    if (!build) break;
    towers.push({ id: `t${towers.length + 1}`, definition: build.definition, level: 1, modifiers: [], equippedShopItemIds: [], damageDealt: 0 });
    goldRef.value -= build.cost;
  }
}

/** Duvarin can tavani: kart ve esya can bonuslari duvara da isler. */
function getWallHealth(playerModifiers) {
  const TOWER_BASE_HP = 100;
  return TOWER_BASE_HP
    * getStructureHealthMultiplier(wallTower, 1)
    + getModifierAdd(playerModifiers, "towerHealth");
}

/**
 * Halkayi kurar ve onarir.
 *
 * Once onarim, sonra yeni duvar: onarim ayni altin icin daha cok can geri
 * getirdigi surece gercek oyuncu da once onu yapar. Duvara ayrilan pay
 * stratejiden gelir, boylece "duvar ormeyen bot" ile "once halkasini oren
 * bot" ayni olcekte karsilastirilabilir. Yeni kenar acilinca kapinin
 * duvarlari satiliyor: halka dalganin hedefini (`getRingWallTarget`) asmiyor.
 */
function maintainWalls({ step, config, playerModifiers, wallCount, wallHealthRatio, goldRef }) {
  const wallBias = config.wallBias ?? 0;
  const target = getRingWallTarget(step);
  wallCount = Math.min(wallCount, target);
  if (wallBias <= 0) return { wallCount, wallHealthRatio };

  let budget = goldRef.value * wallBias;
  const buildCost = getTowerBuildCost(wallTower.cost);

  if (wallCount > 0 && wallHealthRatio < 1) {
    const repairCost = getStructureRepairCost(buildCost, 1 - wallHealthRatio) * wallCount;
    if (repairCost > 0 && repairCost <= budget) {
      budget -= repairCost;
      goldRef.value -= repairCost;
      wallHealthRatio = 1;
    }
  }

  // Halka tamamlaninca fazlasi ise yaramaz.
  while (wallCount < target && buildCost <= budget) {
    budget -= buildCost;
    goldRef.value -= buildCost;
    wallCount += 1;
  }
  return { wallCount, wallHealthRatio };
}

/** Seviye artik deneyim + altin istiyor (`getTowerLevelGoldCost`). */
function spendExperience({ towers, config, experienceRef, goldRef }) {
  let safety = 90;
  while (safety-- > 0) {
    const upgrade = towers
      .filter((tower) => tower.level < getTowerMaxLevel(tower.definition))
      .map((tower) => {
        const cost = getTowerLevelExpCost(tower.definition.cost, tower.level, tower.definition.id);
        const gold = getTowerLevelGoldCost(tower.definition.cost, tower.level, tower.definition.id);
        return { tower, cost, gold, score: tower.definition.damage / Math.max(1, tower.definition.fireIntervalMs) / Math.max(1, cost + gold) * config.upgradeBias };
      })
      .filter(({ cost, gold }) => cost <= experienceRef.value && gold <= goldRef.value)
      .sort((a, b) => b.score - a.score)[0];
    if (!upgrade) break;
    upgrade.tower.level += 1;
    experienceRef.value -= upgrade.cost;
    goldRef.value -= upgrade.gold;
  }
}

/**
 * Oyuncu kapsamli modifierlari kuleye gore suzer.
 *
 * MatchRoom.getTowerRunModifiers ile ayni kural: dar kapsamli bir kart yalnizca
 * uydugu kuleye isler. Bu suzgec olmadan simulator "sadece isin kulelerinde
 * +%50 hasar" gibi bir karti butun kulelere uygular ve bot gucunu birkac kat
 * fazla olcer.
 */
function modifiersForTower(tower, playerModifiers) {
  return [
    ...playerModifiers.filter((modifier) => {
      const shopId = modifier.source.startsWith("shop:") ? modifier.source.slice(5) : "";
      const shopItem = shopId ? shopCatalog.find((candidate) => candidate.id === shopId) : undefined;
      if (shopItem) return shopItem.scope.kind === "global" || shopItemAppliesToTower(shopItem, tower.definition);
      const cardId = modifier.source.startsWith("card:") ? modifier.source.slice(5) : "";
      const card = cardCatalog.find((candidate) => candidate.id === cardId);
      return !card || card.scope.kind === "global" || cardAppliesToTower(card, tower.definition);
    }),
    ...tower.modifiers
  ];
}

/**
 * Davranis kilitlerinin kaba hasar karsiligi.
 *
 * Simulator yalnizca `Modifier` okuyabiliyordu; katalogun yarisi artik sayi
 * yerine davranis verdigi icin bu, botun seceneklerinin yarisini "degersiz"
 * gormesi demekti. Buradaki degerler kesin degil, kasten kaba: amac kilitleri
 * tam modellemek degil, bir kilidin bir kartlik yer kaplamayi hak edip
 * etmedigini botun gorebilmesi.
 */
const UNLOCK_DAMAGE_ADD = {
  "heat:runHot": 0.24,
  "heat:coldCrit": 0.12,
  "heat:thermalMass": 0.15,
  "heat:overheatBurst": 0.05,
  // Sogutma kilitleri hasari dogrudan buyutmez, kulenin ates edebildigi
  // sureyi uzatir; kaba karsiliklari o yuzden mutevazi.
  "heat:radiator": 0.12,
  "heat:quickRelease": 0.08,
  "heat:killVent": 0.1,
  "heat:chillVent": 0.14,
  "heat:exchange": 0.1,
  "heat:chargedCooling": 0.12,
  "heat:emptyVent": 0.1,
  "energy:backupLine": 0.06,
  "ammo:emptyBleed": 0.1,
  "stack:kill": 0.2,
  "stack:wave": 0.2,
  "adjacencyBonus": 0.2,
  "isolationBonus": 0.15,
  "status:burn": 0.1,
  "status:chill": 0.12,
  "canHitAir": 0.05,
  "bloodBank": 0.2,
  // Kosullu kritikler: ek sans x taban kritik fazlasi (1) x kosulun tutma
  // payi. Isaretli dusman ve komsusuz kule yaklasik yari yariya, isabet
  // cevrimi ise ancak isabet yigilmis kulede anlamli.
  "crit:vsMarked": 0.08,
  "crit:isolated": 0.06,
  "crit:fromAccuracy": 0.05,
  // Donus hizi hasar degil; yalnizca hedef degistirme gecikmesini kisaltiyor.
  "aim:killSnap": 0.03,
  // Ucuncu tur: donus hizi ve isabet kosullu, hasar degil. Altin kilitleri
  // hasar vermiyor -- altinlari `simulateRun` icinde modelleniyor -- o yuzden
  // burada sifir; secim puanlari `GOLD_UNLOCK_SCORE`dan.
  "aim:fastTargets": 0.03,
  "aim:coldAccuracy": 0.03,
  "gold:cleanWave": 0,
  "gold:critKill": 0
};

/**
 * Altin kilitlerinin secim ve satin alma puani (hasar olcegine cevrilmis).
 * Kosuya katkilari puan degil gercek altin olarak modelleniyor.
 */
// Primler iki katina cikti (temiz dalga 90, kritik oldurme 6/90); puanlar da.
const GOLD_UNLOCK_SCORE = { "gold:cleanWave": 0.6, "gold:critKill": 0.3 };
const goldUnlockScore = (entry) => (entry.unlocks ?? []).reduce((sum, unlock) => sum + (GOLD_UNLOCK_SCORE[unlock] ?? 0), 0);

/** Kart ya da esya bu kilidi veriyor mu (oyuncu katmani; sunucudaki `playerHasUnlock`). */
function hasOwnedUnlock(unlock, ownedCardIds, ownedShopItemIds) {
  return ownedCardIds.some((id) => cardCatalog.find((card) => card.id === id)?.unlocks?.includes(unlock))
    || ownedShopItemIds.some((id) => shopCatalog.find((item) => item.id === id)?.unlocks?.includes(unlock));
}

/**
 * Kritik oldurme primi, beklenen deger olarak: kilidi tasiyan kulelerin hasar
 * payi kadar oldurme, her biri kulenin kritik ihtimaliyle prim; tavan yok.
 */
function getCritKillGold({ towers, playerModifiers, ownedCardIds, count }) {
  const cardUnlock = ownedCardIds.some((id) => cardCatalog.find((card) => card.id === id)?.unlocks?.includes("gold:critKill"));
  const totalDps = towers.reduce((sum, tower) => sum + getTowerDps(tower, playerModifiers, ownedCardIds), 0) || 1;
  let expected = 0;
  for (const tower of towers) {
    const itemUnlock = tower.equippedShopItemIds.some((id) => shopCatalog.find((item) => item.id === id)?.unlocks?.includes("gold:critKill"));
    if (!cardUnlock && !itemUnlock) continue;
    const modifiers = modifiersForTower(tower, playerModifiers);
    const critChance = Math.min(1, Math.max(0, TOWER_BASE_CRITICAL_CHANCE + getModifierAdd(modifiers, "critChance")));
    expected += count * (getTowerDps(tower, playerModifiers, ownedCardIds) / totalDps) * critChance * CRIT_KILL_GOLD;
  }
  return expected;
}

/**
 * Epik cevrimler: kuleye isleyen kartin kaynak statini hedefe cevirir.
 * Kosullu paylar (oldurme penceresi, soguk namlu) burada yok; menzil cevrimi
 * de yok, cunku simulatorde menzil modeli yok.
 */
function conversionAddsForTower(tower, modifiers, ownedCardIds) {
  const adds = { damage: 0, fireRate: 0 };
  for (const cardId of new Set(ownedCardIds)) {
    const card = cardCatalog.find((candidate) => candidate.id === cardId);
    if (!card?.conversions) continue;
    if (card.scope.kind !== "global" && !cardAppliesToTower(card, tower.definition)) continue;
    for (const conversion of card.conversions) {
      if (conversion.to in adds) adds[conversion.to] += getStatConversionAdd(conversion, getModifierAdd(modifiers, conversion.from));
    }
  }
  return adds;
}

/** Motor eklentilerinin kaba hasar karsiligi; ayni mantik, ayni kaba olcek. */
function grantDamageAdd(grant) {
  if (!grant) return 0;
  let add = 0;
  for (const stack of grant.stacks ?? []) {
    // Yigin ortalama yarim doluluk kabul edilir: hedef degisir, dalga biter.
    if (stack.stat === "damage") add += stack.perStack * (stack.max ?? 5) * 0.5;
    if (stack.stat === "fireRate") add += stack.perStack * (stack.max ?? 5) * 0.4;
  }
  for (const status of grant.statusEffects ?? []) {
    add += status.type === "chill" ? 0.12 : 0.08;
  }
  for (const trigger of grant.triggers ?? []) {
    add += trigger.effect === "surge" ? 0.12 : 0.05;
  }
  if (grant.attack?.pierceCount) add += 0.15 * grant.attack.pierceCount;
  if (grant.attack?.bladeCount) add += 0.3 * grant.attack.bladeCount;
  for (const key of ["radiusMultiplier", "angleMultiplier", "widthMultiplier", "lengthMultiplier"]) {
    if (grant.attack?.[key]) add += Math.max(0, grant.attack[key] - 1) * 0.4;
  }
  return add;
}

function behaviourDamageAdd(entry) {
  const unlockAdd = (entry.unlocks ?? []).reduce((sum, unlock) => sum + (UNLOCK_DAMAGE_ADD[unlock] ?? 0.04), 0);
  return unlockAdd + grantDamageAdd(entry.grants);
}

/**
 * Kuleye isleyen kart ve esyalarin davranis katkisi.
 *
 * Toplamsal donmesi sart: MatchRoom kilit hasarlarini `damage` modifierlariyla
 * ayni havuza yaziyor ve havuz `1 + toplam` olarak cozuluyor. Ayri bir carpan
 * olarak uygulamak botu oyunun izin verdiginden gucli gosterirdi.
 */
function behaviourDamageAddForTower(tower, ownedCardIds) {
  let add = 0;
  for (const itemId of tower.equippedShopItemIds) {
    const item = shopCatalog.find((candidate) => candidate.id === itemId);
    if (item) add += behaviourDamageAdd(item);
  }
  for (const cardId of ownedCardIds) {
    const card = cardCatalog.find((candidate) => candidate.id === cardId);
    if (!card) continue;
    if (card.scope.kind === "global" || cardAppliesToTower(card, tower.definition)) add += behaviourDamageAdd(card);
  }
  return add;
}

/**
 * Kulenin saniye basina hasari.
 *
 * Taban DPS `getTowerRealDps` ile aliniyor cunku seviye egrisi kule basina
 * farkli: hasar adimi ortak ama atis araligi Takipci, Hiza Emri, Kin ve Debug
 * Lazer'de elle yazilmis egrilerden, `impact` kulelerinde ise hasar telafisinden
 * geliyor. Simulator bunu kendi basina hesapliyordu ve seviyenin atis hizina
 * etkisini hic gormuyordu; seviye egrisi degistiginde bot gucunu ters yonde
 * olcup dengeyi yanlis gosterdi.
 */
function getTowerDps(tower, playerModifiers, ownedCardIds = []) {
  const modifiers = modifiersForTower(tower, playerModifiers);
  const conversions = conversionAddsForTower(tower, modifiers, ownedCardIds);
  const damageAdd = getModifierAdd(modifiers, "damage") + behaviourDamageAddForTower(tower, ownedCardIds) + conversions.damage;
  const fireRate = Math.max(0, 1 + getModifierAdd(modifiers, "fireRate") + conversions.fireRate);
  // Kritik, MatchRoom'daki gibi beklenen deger olarak katilir; aksi halde kritik
  // kartlari simulasyonda hicbir sey yapmiyor gibi gorunur.
  const critChance = Math.max(0, TOWER_BASE_CRITICAL_CHANCE + getModifierAdd(modifiers, "critChance"));
  const critDamage = Math.max(0, TOWER_BASE_CRITICAL_DAMAGE_MULTIPLIER - 1 + getModifierAdd(modifiers, "critDamage"));
  const critMultiplier = 1 + Math.min(1, critChance) * critDamage;
  return getTowerRealDps(tower.definition, tower.level)
    * raceDamageMultiplier(tower.definition, currentStage)
    * isolationMultiplier(tower.definition)
    * Math.max(0, 1 + damageAdd)
    * fireRate
    * critMultiplier;
}

/** Esyalar da artik kilit ve motor eklentisi tasiyor; puanlama ikisini de gorur. */
function shopItemScore(item) {
  const effectScore = item.effects.reduce((sum, modifier) => sum + (STAT_SCORE[modifier.stat] ?? 0.3) * modifier.add, 0);
  // Vadeli altin: getirisi (150 -> 440, %193) kabaca iki hasar esyasi kadar puanlaniyor.
  // Cevrim esyalari: hedef statin tavaninin yarisi kadar (kartlardaki gibi kaba).
  const conversionScore = (item.conversions ?? []).reduce((sum, conversion) => sum + (conversion.cap ?? conversion.ratio) * 0.5 * (STAT_SCORE[conversion.to] ?? 0.3), 0);
  return effectScore + (behaviourDamageAdd(item) + goldUnlockScore(item)) * STAT_SCORE.damage + conversionScore;
}

function chooseCard(cards, preferredAxes, towers) {
  return [...cards]
    .sort((a, b) => cardScore(b, preferredAxes, towers) - cardScore(a, preferredAxes, towers))[0];
}

/**
 * Statlarin kaba "bir kartlik deger" agirliklari.
 *
 * Acikca yazilmalari sart: eskiden bilinmeyen statlar 0.4 ile carpiliyordu ve
 * `targetLockMs: 3000` gibi milisaniye tasiyan bir alan 1200 puan uretip her
 * seceneği eziyordu. Yuzdelik olmayan her stat kendi olceginde tanimlanir.
 */
const STAT_SCORE = {
  damage: 5, fireRate: 4, critChance: 3, critDamage: 1.5, towerCapacity: 3,
  airDamage: 1, damageVsShielded: 1, damageVsBrute: 1, markAmplification: 1.5,
  range: 1.5, accuracy: 1, turnRate: 0.6, projectileSpeed: 0.5,
  shotFuelCost: -1.5, ammoCost: -1, energyCost: -1, operatingEnergyCost: -0.8,
  cooling: 1, heat: -0.8, towerHealth: 0.01, goldGain: 2,
  statusDuration: 0.8, statusMagnitude: 0.8, armorBreak: 0.15,
  ammoEmptyDamage: 0.4, ultimateCharge: 1, skillCooldown: -1,
  targetLockMs: 0.0002, resourceProduction: 0.5, ammoProduction: 0.5,
  workerGatherSpeed: 0.4, workerSpeed: 0.3,
  // Duz altin: dalga basina her 40 altin kabaca +%16 hasarlik bir kart (Muharebe Odenegi ve Darphane simdi 160).
  waveIncome: 0.02,
  // Kosullu nisan statlari: isabet ve mermi hizinin kosul tuttugunda (ucan
  // hedef, komsusuz kule) karsiligi; yaklasik yarisi kadar.
  accuracyVsAir: 0.5, projectileSpeedIsolated: 0.25,
  // Altin primleri: dalga tavanina gore, kabaca bir altin esyasi kadar. Altinlari
  // simulatorde modellenmiyor (sampiyon, ucan, toplu ve tasan oldurme ayrintisi yok).
  championGold: 0.003, airKillGold: 0.04, damageGold: 0.04, multiKillGold: 0.025, overkillGold: 6,
  garrisonGold: 0.08, upgradeGold: 0.03, heavyKillGold: 0.05, statusKillGold: 0.06,
  hotKillGold: 0.08, slowedKillGold: 0.08, deliveryGold: 0.15, longRangeKillGold: 0.06,
  // Atis hizi, soguma ve isi, ucuncu tur: kosullu, yaklasik yarisi kadar.
  woundedFireRate: 1.5, idleCooling: 0.4, critVent: 0.8, crowdFireRate: 12, lockCooling: 0.3, chilledHeatRelief: 0.8,
  // Efsanevi ihtimaller (temas saniyesi basina): 0,1 ihtimal kabaca +%30
  // hasarlik bir kart. Dondurma ve cekim hasar vermiyor; yarisi.
  chainChance: 15, blastChance: 15, executeChance: 12, shatterChance: 12, chronoChance: 15, linkChance: 15,
  freezeChance: 7, gravityChance: 7,
  // Menzil turu: kosullu; ortalama payin menzil puaniyla karsiligi (Kenetlenme
  // ~+%12, Termal Mercek ~+%6, iki duvar, ~3 oldurme, bir direk). Duz kare
  // kisa menzilde orani buyuk: ortalama ~+%15.
  focusRange: 3.6, heatRange: 0.45, wallRange: 3, rangeFlat: 0.9, killRange: 5, neighborRange: 2,
  // Ikinci kisim: uzun oldurme sayaci ~8 oldurmede; pusu yalnizca menzile ilk girista.
  killRangeLong: 12, ambushRange: 0.5,
  // Dayaniklilik turu, can puaniyla (+100 can = 1) karsiligi: Sertlesen
  // Govde kosu ortalamasinda ~+%32 (dalga basina 10 -> 0,04), Inatci Siper
  // alt yarida 1/0,6 omur ~+%33 etkin can (5 -> 0,064), Son Nefes dalga
  // basina bir vurus ve 3 sn ~+%20 (3 sn -> 0,07), Kiris komsuya ~+%35
  // (0,35 -> 1), Oz Onarim dalga ortasi molalarinda ~+%45 (3 -> 0,15),
  // Percinli Kaplama erken piyadede ~+%40, kusatmada ~%5: ortalama ~+%24 (4 -> 0,06).
  veteranHealth: 0.04, woundedDamageReduction: 0.064, lastStand: 0.07,
  damageShare: 1, idleRegen: 0.15, armorFlat: 0.06,
  // Zirh turu, ayni olcekle: Tam Govde canin ust bandinda (puanin ~yarisi),
  // Katmanli Zirh kosu ortalamasinda ~3 puan (1 -> 0,18), Reaktif Zirh alt
  // yarida zirhi ikiye katliyor (~+3 puan, 1 -> 0,1), Dehset Zirhi ~6 sn'de
  // bir vurusun dusmanlarini zirhla 1,5 sn durduruyor (0,25 -> 0,5), Kutle
  // Telemetresi ~+%150 canla ~+%18 menzil (0,12 -> 0,27).
  highHealthArmor: 0.03, veteranArmor: 0.18, woundedArmor: 0.1, armorFear: 2, healthRange: 2.25,
  // Vurus turu: duz puan. Ortalama kule vurusu ~7; +1 kosulsuz puan ~+%14
  // (0,7), kosullu olan tuttugu oranda. Soguma ve savunma payi bir kartin yarisi.
  fullHealthHit: 0.25, lowHealthHit: 0.35, farHit: 0.4, neighborHit: 0.8, hotHit: 0.3, coldHit: 0.25,
  soloHit: 0.35, killGrowthHit: 0.9, fifthShotHit: 0.14, overkillCarry: 0.5, thorns: 0.12,
  fullAmmoHeatRelief: 1.2, neighborKillVent: 0.08, skillVent: 0.02, reserveMagazine: 0.4,
  coldSalvo: 0.08, restartShots: 0.12,
  // Kritik ve patlama turu: kritik puani tuttugu oranda (~%15-25), patlama
  // kalabalikta ~2 dusman; besinci vurusunki beste bir.
  critHit: 0.13, critHaste: 0.8, critPatience: 15, switchCrit: 1.2, farCritChance: 1.5,
  critBlast: 0.25, fifthHitBlast: 0.28, killBlast: 0.4, blastHit: 0.15
};

/**
 * Katalog dar kapsamli kartlarla buyudugu icin puanlama kapsami hesaba katmak
 * zorunda: "sadece isin kulelerinde +%50 hasar" karti, isin kulesi olmayan bir
 * kurulumda sifir degerindedir. Kapsami yok sayan bir bot, gercek bir oyuncunun
 * asla yapmayacagi secimler yapip dengeyi oldugundan kotu gosterir.
 */
function cardScore(card, axes, towers) {
  const effectScore = card.effects.reduce((sum, effect) => sum + (STAT_SCORE[effect.stat] ?? 0.3) * effect.add, 0);
  // Davranis kartlarinin efekt listesi bostur; degerleri kilit ve motor
  // eklentilerinden gelir ve hasar carpani olcegine tasinir. Cevrim karti
  // secilirken kaynagin ne kadar yigilacagi belli degil: tavanin yarisi.
  // Kulenin gercek katkisi `getTowerDps` icinde, kaynagin kendisinden.
  const conversionScore = (card.conversions ?? []).reduce((sum, conversion) => sum + (conversion.cap ?? conversion.ratio) * 0.5 * (conversion.to.startsWith("crit") ? STAT_SCORE[conversion.to] : STAT_SCORE.damage), 0);
  const behaviourScore = (behaviourDamageAdd(card) + goldUnlockScore(card)) * STAT_SCORE.damage + conversionScore;
  const total = effectScore + behaviourScore;
  const axisBonus = card.axes.some((axis) => axes.includes(axis)) ? 0.5 : 0;
  if (towers.length === 0) return total + axisBonus;

  const matching = towers.filter((tower) => cardAppliesToTower(card, tower.definition)).length;
  const reach = matching / towers.length;
  return total * reach + axisBonus * (reach > 0 ? 1 : 0);
}

function distributeDamage(towers, total) {
  const weights = towers.map((tower) => getTowerDps(tower, []));
  const sum = weights.reduce((value, weight) => value + weight, 0) || 1;
  towers.forEach((tower, index) => { tower.damageDealt += total * weights[index] / sum; });
}

function result(victory, reachedWave, towers, cardHistory, nexusHealth, seed, strategy, gold = 0) {
  const axisContribution = {};
  for (const tower of towers) {
    for (const axis of tower.definition.axes ?? ["dps"]) axisContribution[axis] = (axisContribution[axis] ?? 0) + tower.damageDealt / Math.max(1, tower.definition.axes?.length ?? 1);
  }
  return {
    seed, strategy, stage: currentStage, approximate: true, reachedWave, result: victory ? "victory" : "defeat", nexusHealth: Math.max(0, nexusHealth),
    // Kosu sonunda harcanmamis altin: ekonomi icerigi degisince kaymayi olcmek icin.
    finalGold: Math.round(gold),
    towerDamage: towers.map((tower) => ({ id: tower.id, definitionId: tower.definition.id, level: tower.level, damage: Math.round(tower.damageDealt) })),
    axisContribution: Object.fromEntries(Object.entries(axisContribution).map(([axis, damage]) => [axis, Math.round(damage)])),
    cardHistory
  };
}

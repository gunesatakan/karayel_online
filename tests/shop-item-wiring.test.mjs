/**
 * Magaza esyalarinin gercekten baglanip baglanmadigi.
 *
 * Bir esyanin degistiricisi takildigi kulenin listesine yazilir (herkese etki
 * eden icerik yalnizca kart, 2026-12-25). Vaat edilen seyi okuyan kod da bir
 * katmandan okur. Ikisi tutmazsa esya satin alinir,
 * takilir, arayuzde gorunur ve **hicbir sey yapmaz** -- hata sessizdir, cunku
 * kirilan bir sey yoktur, sadece hicbir sey olmaz.
 *
 * Dort esya boyle olmustu:
 *
 *   - Ganimet Kesesi kuleye takiliyordu, altin kazanci oyuncudan okunuyordu.
 *   - Komuta Modulu kuleye takiliyordu, isaret gucu oyuncudan okunuyordu.
 *   - Vardiya Amiri ve Seyyar Depo "tum iscilerin" diyordu ama kuleye
 *     takiliyordu; ustelik isci calistiran kaynak binalarina takilamiyordu, yani
 *     hicbir isciye ulasamiyorlardi.
 *
 * Asagidaki son test bu sinifi topluca kapatir: kuleye takilan hicbir esya,
 * yalnizca oyuncu katmanindan okunan bir stat vaat edemez.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  cardCatalog,
  getModifierAdd,
  getShopItem,
  shopCatalog
} from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { buyGlobal } from "./helpers/chest.mjs";

const client = { sessionId: "p1", send() {} };

/** Esyayi satin alinmis sayar. */
function buyItem(room, itemId) {
  const item = getShopItem(itemId);
  assert.ok(item, `${itemId} katalogda yok`);
  const player = room.state.players.get("p1");
  player.ownedShopItemIds.push(itemId);
  return item;
}

test("işçi kartları bütün işçilere ulaşır", () => {
  // "Tum iscilerin" diyen kart, hangi binaya bakildigindan bagimsiz olmali.
  for (const cardId of ["lojistik-doktrini", "seyyar-depo", "celik-yelek"]) {
    const card = cardCatalog.find((entry) => entry.id === cardId);
    assert.equal(card?.scope.kind, "global", cardId);

    const room = createRoom("warrior");
    buyGlobal(room, client, cardId);
    room.ensureLogisticsWorkers();

    const workers = [...room.drones.values()].filter((worker) => worker.ownerId === "p1");
    assert.ok(workers.length > 0, "isci yok");
    for (const worker of workers) {
      const stat = card.effects[0].stat;
      assert.ok(
        getModifierAdd(room.getWorkerModifiers(worker), stat) > 0,
        `${cardId}: bir isciye ulasmadi (${stat})`
      );
    }
  }
});

test("binaya takılan işçi eşyaları o binanın işçisine ulaşmayı sürdürür", () => {
  const room = createRoom("warrior");
  const spot = findBuildableSpot(room, "warrior-8");
  assert.ok(spot, "Enerji Merkezi icin yer bulunamadi");
  room.placeTower(client, { x: spot.x, y: spot.y, definitionId: "warrior-8" });
  const bina = [...room.towers.values()].find((entry) => entry.definition.id === "warrior-8");
  assert.ok(bina);

  buyItem(room, "madenci-eldiveni");
  room.equipShopItem(client, { itemId: "madenci-eldiveni", towerId: bina.id });
  assert.ok(bina.equippedShopItemIds.includes("madenci-eldiveni"), "bina esyasi takilamadi");
  room.ensureLogisticsWorkers();

  let ulasti = false;
  for (let tick = 0; tick < 2000 && !ulasti; tick += 1) {
    room.updateDrones(50, 0.05);
    for (const worker of room.drones.values()) {
      if (worker.ownerId !== "p1") continue;
      if (getModifierAdd(room.getWorkerModifiers(worker), "workerGatherSpeed") > 0) ulasti = true;
    }
  }
  assert.ok(ulasti, "binaya takilan esya o binaya hizmet eden isciye ulasmiyor");
});

/**
 * Sinifin tamamini kapatan bekci.
 *
 * Asagidaki statlarin tek okuyucusu oyuncunun listesi. Bunlardan birini vaat
 * eden bir esya kuleye takiliyorsa, esya sessizce olu demektir -- dort esyayi
 * birden kaciran bosluk tam olarak buydu.
 */
test("kuleye takılan eşya yalnızca oyuncudan okunan bir stat vaat edemez", () => {
  const yalnizcaOyuncudanOkunanlar = new Set(["goldGain", "towerCapacity", "ultimateCharge", "skillCooldown", "championGold", "garrisonGold", "upgradeGold", "heavyKillGold", "statusKillGold"]);

  for (const item of shopCatalog) {
    for (const modifier of item.effects ?? []) {
      assert.ok(
        !yalnizcaOyuncudanOkunanlar.has(modifier.stat),
        `${item.id} ("${item.name}") kuleye takiliyor ama ${modifier.stat} yalnizca oyuncudan okunuyor: `
          + "ya kart olmali ya da stat kule katmanindan da okunmali"
      );
    }
  }
});

/**
 * Ayni sinifin obur yuzu: kule katmanindan okunmayan stat.
 *
 * Yukaridaki bekci yalnizca **bilinen** oyuncu statlarini yakaliyor. Egitim
 * Sahasi gozden kacti: tecrube kazanci o listede degildi ama yine de
 * yalnizca oyuncudan okunuyordu, yani esya takildigi kulede hicbir sey
 * yapmiyordu. Bu bekci listeyi tersine ceviriyor: kuleye takilan esyanin
 * vaat edebilecegi statlar, sunucunun kulenin listesinden okudugu
 * dogrulanmis statlar. Yeni bir stat buraya ancak okuyucusu yazildiktan
 * (ve bir davranis testiyle kanitlandiktan) sonra eklenmeli.
 */
const KULE_KATMANINDAN_OKUNANLAR = new Set([
  // Savas: `getTowerRunModifiers` -> atis, hasar, nisan, kritik, isi, durum.
  "accuracy", "airDamage", "ammoEmptyDamage", "cooling", "critChance", "critDamage", "damage",
  "damageVsBrute", "damageVsRunner", "damageVsShielded", "damageVsShooter", "damageVsGrunt", "damageVsSiege",
  "fireRate", "heat", "markAmplification", "operatingEnergyCost", "performanceCost", "projectileSpeed",
  "range", "resistancePierce", "shotFuelCost", "statusDuration", "statusMagnitude", "targetLockMs",
  "turnRate", "weaknessBonus", "towerHealth", "repairCost", "ammoCost", "energyCost", "armorBreak",
  // Binalar: uretim kulenin listesinden, isci bonusu hizmet edilen binadan.
  "ammoProduction", "resourceProduction", "workerGatherSpeed", "workerSpeed",
  // Oyuncu basina ama kule katmanindan da: dalga geliri (bina), tecrube (olduren kule).
  "waveIncome", "experienceGain",
  // Kosullu nisan statlari: `getTowerConditionalStatAdd` kulenin listesinden.
  "accuracyVsAir", "projectileSpeedIsolated",
  // Altin primleri: olduren / hasari veren kulenin listesinden.
  "airKillGold", "damageGold", "multiKillGold", "overkillGold",
  "hotKillGold", "slowedKillGold", "deliveryGold", "longRangeKillGold",
  // Tecrube primleri: hasari veren / olduren kulenin listesinden; davranislari
  // tests/experience-content.test.mjs'te gercek odada.
  "damageExperience",
  // Isi, atis hizi ve nisan, ikinci tur: hepsi kulenin listesinden okunuyor ve
  // davranislari tests/heat-aim-redesign.test.mjs'te gercek odada olculuyor.
  "leadTargeting", "damageVsFast", "retargetDamage", "farCritChance", "hitSplash",
  "slowBleed", "slowVulnerability", "coolingFlat", "brakeCooling", "ventHeat", "killCooling",
  "neighborCooling", "heatBleed", "coldFireRate", "trackRhythm", "brakeDamage", "restartShots", "heatShock",
  // Atis hizi, soguma ve isi, ucuncu tur; efsanevi vurus etkileri. Davranislari
  // tests/fire-rate-cooling-third-round.test.mjs ve tests/legendary-effects.test.mjs'te.
  "crowdFireRate", "lockCooling", "chilledHeatRelief",
  "chainChance", "blastChance", "freezeChance", "executeChance", "shatterChance", "chronoChance", "linkChance", "gravityChance",
  // Menzil turu: `getTowerOwnRange` kulenin listesinden; davranislari
  // tests/range-round.test.mjs'te gercek odada olculuyor.
  "rangeFlat", "killRange", "neighborRange", "killRangeLong",
  // Dayaniklilik turu: `damageTower`, `updateTowers` ve `getTowerArmor` kulenin
  // listesinden; davranislari tests/durability-round.test.mjs'te gercek odada.
  "damageShare", "idleRegen", "armorFlat",
  // Zirh turu: `getTowerArmor` ve `getTowerOwnRange` kulenin listesinden;
  // davranislari tests/armor-round.test.mjs'te gercek odada.
  "woundedArmor", "healthRange",
  // Vurus turu: davranislari tests/hit-round.test.mjs'te gercek odada.
  "lowHealthHit", "coldHit", "soloHit", "killGrowthHit", "overkillCarry", "reserveMagazine", "thorns",
  "idleCooling", "coldSalvo", "focusRange", "lastStand",
  // Kritik ve patlama turu ile karttan esyaya gecenler: davranislari
  // tests/crit-blast-round.test.mjs ve tests/armor-round.test.mjs'te gercek odada.
  "critHit", "critBlast", "critPatience", "switchCrit", "blastHit", "fifthHitBlast", "killBlast", "critHaste", "armorFear",
  // Yeni turler (2026-12-26): davranislari tests/new-item-kinds.test.mjs'te gercek odada.
  "pushback", "lastMagazine", "boomerang", "splitShot", "stickyCharge", "edgeBounce",
  "missAccuracy", "tracer", "curveShot", "missRefund", "missGrudge"
]);

test("kuleye takılan eşyanın her statı kule katmanından okunuyor", () => {
  for (const item of shopCatalog) {
    for (const modifier of item.effects ?? []) {
      assert.ok(
        KULE_KATMANINDAN_OKUNANLAR.has(modifier.stat),
        `${item.id} ("${item.name}") kuleye takiliyor ama ${modifier.stat} icin kule katmani okuyucusu dogrulanmadi`
      );
    }
  }
});

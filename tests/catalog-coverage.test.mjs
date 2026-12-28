/**
 * Kart ve esya kataloglarinin cesitliligini olcer.
 *
 * Kataloglar bir donem birkac statin etrafinda toplanmisti: 30 statin 18'i hic
 * bir kartta gecmiyor, ucu ise hicbir yerde kullanilmiyordu. Ayrica kod bes ayri
 * kapsam filtresi destekledigi halde kartlar yalnizca `axes` kullaniyordu.
 *
 * Buradaki testler o gerilemeyi engeller ve daha onemlisi olu icerik uretmeyi
 * yasaklar: bir karti sahada karsiligi olmayan bir ozellige kapsamak, oyuncuya
 * hicbir zaman ise yaramayacak bir secenek gostermek demektir.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  CARD_RARITY_WEIGHT,
  cardAppliesToTower,
  cardCatalog,
  drawCards,
  drawShopOffers,
  fusedItemCatalog,
  getCardRarity,
  isEmptyTowerGrant,
  resolveTowerAttackMultipliers,
  resolveTowerEngine,
  shopCatalog,
  shopItemAppliesToTower,
  towerAims,
  towerCatalog
} from "../packages/shared/dist/index.js";

/**
 * modifiers/index.ts icindeki ModifierStat birlesiminin tamami; iki istisna
 * `goldGain` ve `experienceGain`: yuzdeli altin ve tecrube icerigi sahibin
 * istegiyle kalkti (2026-12-22), stat yalnizca eski kayitli maclar icin duruyor.
 */
const ALL_STATS = [
  "damage", "fireRate", "range", "heat", "ammoCost", "energyCost", "shotFuelCost",
  "operatingEnergyCost", "towerHealth", "critChance", "critDamage", "accuracy",
  "markAmplification", "towerCapacity", "cooling", "armorBreak",
  "statusDuration", "statusMagnitude", "ammoEmptyDamage", "turnRate",
  "projectileSpeed", "resourceProduction", "ammoProduction", "workerGatherSpeed",
  "performanceCost", "resistancePierce", "weaknessBonus",
  "workerSpeed", "airDamage", "damageVsShielded", "damageVsBrute", "targetLockMs",
  "damageVsGrunt", "damageVsRunner", "damageVsShooter", "damageVsSiege",
  "repairCost", "sellRefund", "workerHireCost", "ultimateDamage",
  "shopRerollCost", "waveIncome", "accuracyVsAir", "projectileSpeedIsolated",
  "championGold", "airKillGold", "damageGold", "multiKillGold", "overkillGold",
  "garrisonGold", "upgradeGold", "heavyKillGold", "statusKillGold",
  "hotKillGold", "slowedKillGold", "deliveryGold", "longRangeKillGold",
  "garrisonExperience", "cleanWaveExperience", "upgradeExperienceRefund", "damageExperience",
  "leadTargeting", "damageVsFast", "retargetDamage", "farCritChance", "hitSplash",
  "slowBleed", "slowVulnerability", "coolingFlat", "brakeCooling", "ventHeat", "killCooling",
  "neighborCooling", "heatBleed", "fireRateHeatRelief", "coldFireRate", "trackRhythm", "brakeDamage",
  "overclock", "coldSalvo", "restartShots", "heatToDamage", "heatShock",
  "woundedFireRate", "idleCooling", "critVent", "crowdFireRate", "lockCooling", "chilledHeatRelief",
  "chainChance", "blastChance", "freezeChance", "executeChance", "shatterChance", "chronoChance", "linkChance", "gravityChance",
  "focusRange", "heatRange", "wallRange", "rangeFlat", "killRange", "neighborRange",
  "killRangeLong", "ambushRange",
  "veteranHealth", "woundedDamageReduction", "lastStand", "damageShare", "idleRegen", "armorFlat",
  "highHealthArmor", "veteranArmor", "woundedArmor", "armorFear", "healthRange",
  "fullHealthHit", "lowHealthHit", "farHit", "neighborHit", "hotHit", "coldHit", "soloHit", "killGrowthHit", "fifthShotHit",
  "overkillCarry", "thorns", "fullAmmoHeatRelief", "neighborKillVent", "skillVent", "reserveMagazine",
  "critHit", "critHaste", "critPatience", "switchCrit", "critBlast", "fifthHitBlast", "killBlast", "blastHit",
  "workerHealth", "workerCapacity", "workerRepairRate", "ultimateCharge", "skillCooldown",
  "pushback", "lastMagazine", "focusOrder", "timeLock", "boomerang", "splitShot", "stickyCharge", "edgeBounce",
  "missAccuracy", "tracer", "curveShot", "missRefund", "missGrudge"
];

/**
 * Hasar, altin ve tecrube yuzdesi veren kart ve esyalar sahibin istegiyle kalkti
 * (2026-12-24, tek haneli denge). Kritik ihtimali 2026-12-25'te sahibin istegiyle
 * geri geldi; kritik ve patlama hasari duz tam sayi veriyor (`critHit`, `blastHit`). Statlarin okuyuculari sunucuda duruyor ama
 * katalogda bunlari veren icerik yok -- ve sahip istemeden geri gelmemeli.
 */
const RETIRED_STATS = [
  "damage", "critDamage", "markAmplification", "resistancePierce", "weaknessBonus", "airDamage",
  "damageVsShielded", "damageVsBrute", "damageVsGrunt", "damageVsRunner", "damageVsShooter", "damageVsSiege", "damageVsFast",
  "ultimateDamage", "retargetDamage", "hitSplash", "slowBleed", "slowVulnerability",
  "brakeDamage", "heatToDamage",
  // Yuzdeli altin ve tecrube (2026-12-22 ve 2026-12-24).
  "goldGain", "experienceGain", "upgradeExperienceRefund",
  // Atis hizi yalnizca Boost'tan (2026-12-28); `fireRate` bedel olarak duruyor.
  "fireRateHeatRelief", "coldFireRate", "overclock", "woundedFireRate", "crowdFireRate", "critHaste"
];

/**
 * Kartlar kaynak binalarini hedefleyemez, bu yuzden yalnizca binalarda anlam
 * tasiyan dort uretim stati kart tarafinda beklenmez; onlari esyalar karsilar.
 */
const BUILDING_ONLY_STATS = ["resourceProduction", "ammoProduction", "workerGatherSpeed", "workerSpeed"];

/**
 * Yalnizca esyada anlamli kosullu statlar: bir kulenin kendi kosuluna
 * (ucan hedef, komsusuzluk) bakiyorlar ve kart tarafinda ayni kosullar
 * kilitle duruyor (Ongorulu Takip, Gozcu Yuvasi).
 */
const ITEM_ONLY_STATS = ["accuracyVsAir", "projectileSpeedIsolated", "damageExperience", "championGold", "airKillGold", "damageGold", "multiKillGold", "overkillGold", "hotKillGold", "slowedKillGold", "deliveryGold", "longRangeKillGold",
  // Isi, atis hizi ve nisan, ikinci tur: tek kuleye baglanan esya mekanikleri.
  // Kart tarafinda karsiliklari ayri (Isi Donusturucu, Asiri Hiz, Soguk Salvo,
  // Termodinamik Denge kendi statlariyla).
  "leadTargeting", "damageVsFast", "retargetDamage", "farCritChance", "hitSplash",
  "slowBleed", "slowVulnerability", "coolingFlat", "brakeCooling", "ventHeat", "killCooling",
  "neighborCooling", "heatBleed", "coldFireRate", "trackRhythm", "brakeDamage", "restartShots", "heatShock",
  // Ucuncu tur: kalabaliga, isi kilidine ve hedefin yavasligina bakan esyalar.
  // Kart tarafinda karsiliklari ayri (Av Ritmi, Rolanti Sogutmasi, Kritik Tahliye).
  "crowdFireRate", "lockCooling", "chilledHeatRelief",
  // Menzil turu: taban menzile, dalgadaki oldurmelere ve bitisikteki direge
  // bakan esyalar. Kart tarafinda karsiliklari ayri (Kenetlenme, Termal
  // Mercek, Siper Gozcusu).
  "rangeFlat", "killRange", "neighborRange",
  // Ikinci kisim: Av Kayit Defteri (Atis Haritasi sayacinin uzun tavani).
  "killRangeLong",
  // Dayaniklilik turu: bitisikteki yapilara ve hasarsiz gecen sureye bakan
  // esyalar. Kart tarafinda karsiliklari ayri (Sertlesen Govde, Inatci Siper,
  // Son Nefes). Duz zirh artik kartta da var (Takviye Levhasi, Dehset Zirhi).
  "damageShare", "idleRegen",
  // Zirh turu: yarali yapinin zirhi ve azami candan menzil tek yapiya baglanan
  // esya mekanikleri. Kart tarafinda karsiliklari ayri (Tam Govde, Katmanli Zirh).
  "woundedArmor", "healthRange",
  // Vurus turu: tek kulenin hedefine, isisina, yuvalarina ve oldurmelerine bakan esyalar.
  "lowHealthHit", "coldHit", "soloHit", "killGrowthHit", "overkillCarry", "reserveMagazine",
  // Kart/esya kurali (2026-12-25): takintili nisan ve Dehset Zirhi tek kuleye takiliyor.
  "targetLockMs", "armorFear",
  // Kritik ve patlama turu: vurulan ve degisen hedefe bakan esyalar. Kart tarafinda
  // karsiliklari ayri (critHaste, fifthHitBlast, killBlast).
  "critPatience", "switchCrit", "critBlast",
  // Yeni turler (2026-12-26): tek kulenin tetigi, mermisi ve iskasi.
  "pushback", "lastMagazine", "boomerang", "splitShot", "stickyCharge", "edgeBounce",
  "missAccuracy", "tracer", "curveShot", "missRefund", "missGrudge"];

/** Yalnizca gizli birlesen esyalarda: satilmiyorlar, katalogda gorunmuyorlar. */
const FUSED_ONLY_STATS = ["absoluteZero", "singleEye", "vengeance", "endlessBelt"];

const allTowers = Object.values(towerCatalog).flat();
const statsUsedBy = (entries) => new Set(entries.flatMap((entry) => (entry.effects ?? []).map((modifier) => modifier.stat)));

test("her modifier stati en az bir kart veya esyada kullanilir", () => {
  const used = new Set([...statsUsedBy(cardCatalog), ...statsUsedBy(shopCatalog)]);
  const missing = ALL_STATS.filter((stat) => !RETIRED_STATS.includes(stat) && !used.has(stat));
  assert.deepEqual(missing, [], `hicbir yerde kullanilmayan stat: ${missing.join(", ")}`);
});

test("birlesen esyanin yeni etkisi satilan hicbir seyde yok", () => {
  const sold = new Set([...statsUsedBy(cardCatalog), ...statsUsedBy(shopCatalog)]);
  const fused = statsUsedBy(fusedItemCatalog);
  for (const stat of FUSED_ONLY_STATS) {
    assert.ok(fused.has(stat), `${stat} hicbir birlesimde yok`);
    assert.equal(sold.has(stat), false, `${stat} satiliyor`);
  }
});

test("hasar, altin ve tecrube yuzdesi veren kart ya da esya yok", () => {
  const used = new Set([...statsUsedBy(cardCatalog), ...statsUsedBy(shopCatalog)]);
  assert.deepEqual(RETIRED_STATS.filter((stat) => used.has(stat)), []);
});

test("kartlar bina disi statlarin tamamina dokunur", () => {
  const used = statsUsedBy(cardCatalog);
  const expected = ALL_STATS.filter((stat) => !RETIRED_STATS.includes(stat) && !BUILDING_ONLY_STATS.includes(stat) && !ITEM_ONLY_STATS.includes(stat));
  const missing = expected.filter((stat) => !used.has(stat));
  assert.deepEqual(missing, [], `kartlarda eksik stat: ${missing.join(", ")}`);
});

test("kartlar tek bir statin etrafinda toplanmaz", () => {
  const counts = new Map();
  for (const card of cardCatalog) {
    for (const modifier of card.effects) {
      counts.set(modifier.stat, (counts.get(modifier.stat) ?? 0) + 1);
    }
  }
  const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
  const dominant = Math.max(...counts.values());
  assert.ok(counts.size >= 20, `kartlar yalnizca ${counts.size} stata dokunuyor`);
  assert.ok(dominant / total < 0.3, `tek stat kartlarin %${Math.round((dominant / total) * 100)}'ini kapliyor`);
});

test("kartlar kodun destekledigi her kapsam filtresini kullanir", () => {
  const filters = new Set();
  for (const card of cardCatalog) {
    if (card.scope.kind !== "tagged") continue;
    for (const key of Object.keys(card.scope)) {
      if (key !== "kind") filters.add(key);
    }
  }
  for (const filter of ["axes", "hitTypes", "damageTypes", "shapes", "ammoTypes"]) {
    assert.ok(filters.has(filter), `kartlar ${filter} kapsamini hic kullanmiyor`);
  }
});

test("her kartın sahada karşılığı var ve dağıtılıyor", () => {
  const drawn = drawCards({ towers: allTowers, preferredAxes: [], ownedCardIds: [], count: cardCatalog.length });
  const missing = cardCatalog.filter(card => !drawn.includes(card)).map(card => card.id);
  assert.deepEqual(missing.sort(), []);
  for (const card of cardCatalog) {
    if (card.scope.kind !== "tagged") continue;
    const matches = allTowers.filter((tower) => cardAppliesToTower(card, tower));
    assert.equal(drawn.includes(card), matches.length > 0, card.id);
  }
});

/**
 * Nisan alma statlari yalnizca nisan alan kulelerde is goruyor.
 *
 * "Hicbir kuleye uymuyor" testi bunu yakalamaz: isabeti auralara kapsayan bir
 * kart 12 kuleye uyar ama hicbirinde bir sey yapmaz, cunku aimTowerAt o kuleler
 * icin hic calismiyor. Olu icerigin bu turu ancak stat ile kulenin nisan alip
 * almadigi birlikte sorulunca gorunur.
 */
test("isabet ve donus hizi kartlari nisan alan en az bir kuleye ulasir", () => {
  const aimingStats = new Set(["accuracy", "turnRate"]);
  for (const entry of cardCatalog) {
    if (!entry.effects.some((modifier) => aimingStats.has(modifier.stat))) continue;
    const reached = allTowers.filter((tower) => towerAims(tower.id) && cardAppliesToTower(entry, tower));
    assert.ok(reached.length > 0, entry.id + " nisan alan hicbir kuleye ulasmiyor, olu icerik");
  }
  for (const entry of shopCatalog) {
    if (!entry.effects.some((modifier) => aimingStats.has(modifier.stat))) continue;
    const reached = allTowers.filter((tower) => towerAims(tower.id) && shopItemAppliesToTower(entry, tower));
    assert.ok(reached.length > 0, entry.id + " nisan alan hicbir kuleye ulasmiyor, olu icerik");
  }
});

/**
 * Isabet bonusu 1.0 degerinde doyuyor: kullanildigi yerde (ates konisi,
 * Goz Karari'nin kritik cevrimi) [0, 1] araligina kirpiliyor ve ustu bosa
 * gidiyor. Toplam tavani asabiliyor: tek bir kulede yalnizca kartlar bile
 * 1.0'in ustune cikiyor, esyalarla daha da fazlasi. Buradaki iddia daha
 * dar: bu kartlarin toplami kasten tavanin altinda, yani oyuncu hepsini
 * alsa bunlarin hicbiri birbirini bosa cikarmiyor.
 */
test("yeni isabet kartlarinin toplami isabet tavanini asmaz", () => {
  const ids = ["uzun-namlu", "titresim-sonumleyici"];
  let total = 0;
  for (const id of ids) {
    const card = cardCatalog.find((candidate) => candidate.id === id);
    assert.ok(card, id + " katalogda yok");
    const add = card.effects.filter((modifier) => modifier.stat === "accuracy").reduce((sum, modifier) => sum + modifier.add, 0);
    total += add * (card.stackable ? (card.maxStacks ?? 1) : 1);
  }
  assert.ok(total < 1, "yeni isabet kartlari toplami " + total.toFixed(2) + ", tavan 1.0");
});

test("sahada karşılığı olmayan eşyalar vitrinde sunulmaz", () => {
  const offers = drawShopOffers({ towers: allTowers, preferredAxes: [], ownedItemIds: [], count: shopCatalog.length });
  const missing = [];
  for (const item of shopCatalog) {
    if (item.scope.kind !== "tagged") continue;
    const matches = allTowers.filter((tower) => shopItemAppliesToTower(item, tower));
    if (matches.length === 0) {
      missing.push(item.id);
      assert.ok(!offers.includes(item), item.id);
    }
  }
  assert.deepEqual(missing, []);
});

/**
 * Kuleye takilan esya, kuleye takildigini soylemeli.
 *
 * Katalogda "Tum kulelerin calisma enerjisi tuketimi -%25" yazan bir esya
 * vardi ve tek bir kuleye takiliyordu; onlarca esya da sinif adiyla cogul
 * yazilmisti ("Projectile kulelerinin hasari +%20"), yani oyuncuya butun
 * sinifi guclendirdigini soyluyordu. Bir esyanin kac kuleyi etkiledigi satin
 * alma kararinin tamami oldugu icin bu kucuk bir dil hatasi degil.
 *
 * Olcut tek kelime: her esya (hepsi tek kuleye takiliyor) "Takildigi" demeli. Cumleyi kurma bicimini serbest birakip yalnizca oznesini
 * sabitliyor.
 */
test("kuleye takilan esyalar aciklamasinda kuleye takildigini soyler", () => {
  for (const item of shopCatalog) {
    assert.ok(item.description.includes("Takıldığı"), `${item.id} kuleye takiliyor ama aciklamasi soylemiyor: ${item.description}`);
  }
});

/**
 * Sahadaki her etiketin bir karsiligi olmali.
 *
 * "Kartlar her kapsam filtresini kullanir" testi filtrenin **turunun**
 * kullanildigini soyluyordu, degerlerinin degil: katalog `hitTypes` kapsamini
 * kullaniyor diye lanet, dalga ve kesme kulelerinin bir karti oldugu anlamina
 * gelmiyordu. Olculdugunde sekiz etiket bostu ve en kalabaligi dps ekseniydi
 * -- 37 kule, etiketli sifir icerik.
 *
 * `none` disarida: saldirisi olmayan yapilarin (duvar, kaynak binasi) vurus ve
 * hasar tipi bu ve onlari etiketten kapsamak anlamsiz. O grubun karsiligi
 * sekil ve eksen tarafinda duruyor.
 */
test("sahadaki her etiketin en az bir karti ya da esyasi var", () => {
  const kapsamlar = [...cardCatalog, ...shopCatalog]
    .filter((entry) => entry.scope.kind === "tagged")
    .map((entry) => entry.scope);
  const topla = (anahtar) => new Set(kapsamlar.flatMap((scope) => scope[anahtar] ?? []));
  const sahada = (secici) => new Set(allTowers.map(secici).filter(Boolean));

  // Vurus ve hasar tipine bakan icerigin cogu hasar yuzdesi veriyordu ve onlarla
  // birlikte kalkti (2026-12-24): bu etiketlerin karsiligi bilerek bos.
  const bilerekBos = new Set(["focus", "curse", "wave", "slash", "physical", "light", "electric", "cellular", "beam",
    // Yalniz dps eksenine bagli tek esya atis hizi veriyordu (2026-12-28); dps kulelerini `combat` kapsami tasiyor.
    "dps"]);
  const olcumler = [
    ["vurus tipi", sahada((tower) => tower.hitType), topla("hitTypes")],
    ["hasar tipi", sahada((tower) => tower.damageType), topla("damageTypes")],
    ["saldiri sekli", sahada((tower) => tower.engine?.attack?.shape), topla("shapes")],
    ["muhimmat", sahada((tower) => tower.engine?.resources?.ammoType), topla("ammoTypes")],
    ["eksen", new Set(allTowers.flatMap((tower) => tower.axes ?? [])), topla("axes")]
  ];

  for (const [ad, sahadakiler, kapsananlar] of olcumler) {
    const eksik = [...sahadakiler].filter((deger) => deger !== "none" && !bilerekBos.has(deger) && !kapsananlar.has(deger));
    assert.deepEqual(eksik, [], `${ad}: sahada var ama hicbir kart/esya kapsamiyor -> ${eksik.join(", ")}`);
  }
});

test("kart ve esya kimlikleri benzersiz", () => {
  const cardIds = cardCatalog.map((card) => card.id);
  assert.equal(new Set(cardIds).size, cardIds.length, "yinelenen kart kimligi var");
  const itemIds = shopCatalog.map((item) => item.id);
  assert.equal(new Set(itemIds).size, itemIds.length, "yinelenen esya kimligi var");
});

test("nadirlik cekilis agirligini gercekten degistirir", () => {
  const rarities = new Set(cardCatalog.map((card) => getCardRarity(card)));
  for (const rarity of ["common", "uncommon", "rare", "epic", "legendary"]) {
    assert.ok(rarities.has(rarity), `${rarity} nadirlikte hic kart yok`);
  }
  assert.ok(CARD_RARITY_WEIGHT.common > CARD_RARITY_WEIGHT.uncommon);
  assert.ok(CARD_RARITY_WEIGHT.uncommon > CARD_RARITY_WEIGHT.rare);
  // Epik nadirle esit agirlikta; seyrekligi yatirimsiz kurulustaki olu agirliktan.
  assert.ok(CARD_RARITY_WEIGHT.rare >= CARD_RARITY_WEIGHT.epic);
  // Efsanevi epigin ustunde ve cok seyrek.
  assert.ok(CARD_RARITY_WEIGHT.epic > CARD_RARITY_WEIGHT.legendary && CARD_RARITY_WEIGHT.legendary > 0);

  // Buyuyen katalogda cekirdek guc kartlari hala sik gorunmeli: 46 kartlik
  // havuzdan 3 secenek cikarken common agirligi toplamin anlamli bir payi olmali.
  const totalWeight = cardCatalog.reduce((sum, card) => sum + CARD_RARITY_WEIGHT[getCardRarity(card)], 0);
  const commonWeight = cardCatalog
    .filter((card) => getCardRarity(card) === "common")
    .reduce((sum, card) => sum + CARD_RARITY_WEIGHT[getCardRarity(card)], 0);
  assert.ok(commonWeight / totalWeight > 0.25, `common paylari cok dusuk: ${(commonWeight / totalWeight).toFixed(2)}`);
});

/**
 * Bir kart uc yoldan is yapabilir: modifier verir, kilit acar, ya da kulenin
 * motoruna stack/aura/trigger/durum etkisi ekler. Ucu de bos olan bir kart
 * oyuncuya bos bir secenek gostermek demektir.
 */
const carriesPayload = (entry) =>
  entry.effects.length > 0
  || (entry.unlocks?.length ?? 0) > 0
  || (entry.conversions?.length ?? 0) > 0
  || entry.onPick !== undefined
  || (entry.grants !== undefined && !isEmptyTowerGrant(entry.grants));

test("her kart ve esya bir sey yapar", () => {
  // Besinci Isci kimligiyle okunuyor (isci kadrosu), Nexus Kalkani kilidiyle.
  for (const card of cardCatalog) {
    assert.ok(carriesPayload(card) || card.id === "besinci-isci", `${card.id} hicbir etki tasimiyor`);
    assert.match(card.description, /\d/, `${card.id} aciklamasinda sayi yok`);
  }
  for (const item of shopCatalog) {
    assert.ok(carriesPayload(item), `${item.id} hicbir etki tasimiyor`);
  }
});

test("her kilit sunucuda okunur", async () => {
  // Kilit bildirmek ucuz, karsiligini yazmak degil. Bir kartin veya esyanin
  // bildirdigi kilidin sunucuda hicbir okuyucusu yoksa o icerik olu demektir;
  // `nexusShield` bir donem tam olarak boyleydi.
  const source = await readFile(new URL("../apps/server/src/rooms/MatchRoom.ts", import.meta.url), "utf8");
  const declared = new Set([
    ...cardCatalog.flatMap((card) => card.unlocks ?? []),
    ...shopCatalog.flatMap((item) => item.unlocks ?? [])
  ]);
  // Hedefleme kilitleri tek tek degil, gelen modun uzerinden kuruluyor; okuyucu
  // o sablon.
  const hasReader = (unlock) => source.includes(`"${unlock}"`)
    || (unlock.startsWith("targeting:") && source.includes("`targeting:${message.mode}`"));
  for (const unlock of declared) {
    assert.ok(hasReader(unlock), `${unlock} kilidini sunucuda okuyan yok`);
  }
});

test("motor eklentileri cozulmus motora gercekten giriyor", () => {
  const granting = [...cardCatalog, ...shopCatalog].filter((entry) => entry.grants);
  assert.ok(granting.length > 0, "hicbir kart veya esya motor eklentisi tasimiyor");

  for (const entry of granting) {
    // Grant tasiyan her icerigin uydugu en az bir kule olmali, yoksa eklenti
    // hicbir motora girmez.
    const target = allTowers.find((tower) => !tower.resourceProvider
      && tower.engine
      && (entry.scope.kind !== "tagged" || cardAppliesToTower({ ...entry, stackable: true }, tower)));
    assert.ok(target, `${entry.id} eklentisi hicbir motora giremiyor`);

    const base = target.engine;
    const resolved = resolveTowerEngine(base, [entry.grants]);
    const grew = (key) => (resolved?.[key]?.length ?? 0) > (base?.[key]?.length ?? 0);
    const attackChanged = JSON.stringify(resolved?.attack) !== JSON.stringify(base.attack);
    // Geometri carpanlari motora yazilmaz, ayri tasinir; ikisine de bakmak
    // zorundayiz yoksa carpan tasiyan kartlar olu gorunmeden olu kalabilir.
    const multipliers = resolveTowerAttackMultipliers([entry.grants]);
    const scales = Object.entries(multipliers).some(([, value]) => value !== 1);
    assert.ok(
      grew("stacks") || grew("auras") || grew("triggers") || grew("statusEffects") || attackChanged || scales,
      `${entry.id} cozulmus motorda hicbir sey degistirmiyor`
    );
  }
});

/**
 * Yapi cani icin gercek secenek olmali.
 *
 * Bir donem bes kartin ucunde can bir **ceza** olarak geciyordu, yani "can
 * arayan oyuncu" katalogda tek bir kart buluyordu.
 *
 * Olcut bu yuzden sayma degil, **artiya sayma**: cani dusuren bir kart o eksene
 * icerik saymaz. Aksi halde uc ceza karti eksigi kapatiyormus gibi gorunurdu.
 */
const SECENEK_ISTEYEN_STATLAR = ["towerHealth"];

function artiyaVerenler(catalog, stat) {
  return catalog.filter((entry) => entry.effects.some((modifier) => modifier.stat === stat && modifier.add > 0));
}

test("can ekseninde en az iki kart, iki esya var", () => {
  for (const stat of SECENEK_ISTEYEN_STATLAR) {
    const kartlar = artiyaVerenler(cardCatalog, stat);
    const esyalar = artiyaVerenler(shopCatalog, stat);
    assert.ok(kartlar.length >= 2, `${stat}: yalnizca ${kartlar.length} kart (${kartlar.map((k) => k.id).join(", ")})`);
    assert.ok(esyalar.length >= 2, `${stat}: yalnizca ${esyalar.length} esya (${esyalar.map((e) => e.id).join(", ")})`);
  }
});

test("hicbir kart ya da esya atis hizini artirmiyor: hizin yolu Boost (sahibin istegi, 2026-12-28)", () => {
  const hizStatlari = ["coldFireRate", "overclock", "woundedFireRate", "crowdFireRate", "critHaste"];
  for (const entry of [...cardCatalog, ...shopCatalog, ...fusedItemCatalog]) {
    for (const { stat, add } of entry.effects ?? []) {
      assert.ok(!(stat === "fireRate" && add > 0) && !hizStatlari.includes(stat), `${entry.id}: ${stat} +${add}`);
    }
    assert.ok(!(entry.conversions ?? []).some(({ to }) => to === "fireRate"), `${entry.id}: atis hizina cevrim`);
    assert.ok(!(entry.grants?.stacks ?? []).some(({ stat }) => stat === "fireRate"), `${entry.id}: atis hizi yigini`);
    assert.doesNotMatch(entry.description, /atış hızı[^.;,]{0,12}\+|\+%\d+ atış hızı|hızlı gelir/, entry.id);
  }
});

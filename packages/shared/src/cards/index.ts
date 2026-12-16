import { towerCatalog } from "../characters/index.js";
import type { DamageType, HitType } from "../combat.js";
import type { AmmoType, TowerAttackShape, TowerAxis, TowerDefinition } from "../characters/common/types.js";
import type { TowerGrant } from "../grants/index.js";
import type { Modifier, ModifierStat, StatConversion } from "../modifiers/index.js";
import { isMarkOnlyChoice } from "../marks/index.js";
import { towerAims, towerFiresAlongFacing } from "../aiming/index.js";
import { towerFiresProjectiles, towerNeverAttacks } from "../ballistics/index.js";
import {
  BLAST_DAMAGE_SECONDS, BLAST_RADIUS_CELLS, CHAIN_DAMAGE_SECONDS, CHAIN_JUMPS, CHRONO_PAYBACK_RATIO, CHRONO_SCAR_MS,
  EXECUTE_THRESHOLD, FREEZE_CHAMPION_DURATION_MS, FREEZE_DURATION_MS, FREEZE_IMMUNITY_MS,
  GRAVITY_DURATION_MS, GRAVITY_RADIUS_CELLS, LEGENDARY_CARD_CHANCE, LEGENDARY_CHANCE_STATS, LEGENDARY_EFFECTS, LINK_DURATION_MS, LINK_SHARE,
  SHATTER_CHAMPION_MAX_HP_RATIO, SHATTER_FRACTURE_MS, SHATTER_MAX_HP_RATIO, type LegendaryEffect
} from "../legendary/index.js";

export type CardScope =
  | { kind: "global" }
  | { kind: "targeted" }
  /**
   * `hasAreaRadius`, sekil etiketinin yapamadigi ayrimi yapar.
   *
   * `shape: "circle"` veride iki ayri isi goruyor: gercekten bir alana vuran
   * kuleler (Lanet Kulesi, Baransel'in altisi) ve sekli hic onemli olmayan
   * yapilar -- duvar, ambar, aura binasi, tek hedefe atan Parlama. Ikinci grup
   * `radius` yazmadan `circle` kaliyor. Alani buyuten bir kart sekle bakarsa
   * duvara da "uyar" gorunur ve yaricapi olmayan bir kule karttan yalnizca
   * hasar cezasini alir; bu yuzden olcut sekil degil, alanin kendisi.
   */
  /**
   * `aims`: yalnizca namlusu hedefe donen kuleler (`towerAims`).
   *
   * Donus hizi ve isabet yalnizca o kulelerde is goruyor ve hicbir etiket
   * bunu soylemiyor: Sunucu bir carpma kulesi ama namlusu yok, Kin Kulesi
   * bir aura kulesi ama namlusu donuyor. Donus hizini vurus tipine kapsayan
   * bir kart bu yuzden hep birkac kulede olu kaliyordu.
   */
  /**
   * `projectiles`: yalnizca mermi hizinin bir sey degistirdigi kuleler
   * (`towerFiresProjectiles`). Vurus tipi bunu soylemiyor: Gosteri Kulesi
   * bir carpma kulesi ama isin atiyor, Kin Kulesi bir aura kulesi ama
   * dalgasi ucuyor.
   */
  /**
   * `alongFacing`: atisi namlunun yonunde giden nisan alan kuleler
   * (`towerFiresAlongFacing`); isabet iceriginin kapsami. `aims` ile
   * vurus tipi birlikte bunu soylemiyordu: Gosteri Kulesi nisan alan bir
   * carpma kulesi ama isinini namludan bagimsiz seciyor.
   *
   * `combat`: hasar veren kuleler (`towerDealsDamage`). Kritik ve oldurme
   * esyalari duvara, onarim ussune ya da hasarsiz bir aura binasina
   * takilabiliyordu; orada hicbir zaman bir sey yapmazlar.
   */
  /** `boundedRange`: menzili haritayi kaplamayan kuleler (`towerHasBoundedRange`). */
  | { kind: "tagged"; axes?: TowerAxis[]; hitTypes?: HitType[]; damageTypes?: DamageType[]; shapes?: TowerAttackShape[]; ammoTypes?: AmmoType[]; hasAreaRadius?: boolean; aims?: boolean; projectiles?: boolean; alongFacing?: boolean; combat?: boolean; boundedRange?: boolean };

/**
 * Katalog buyudukce her kartin ayni sikligta cikmasi oyunu kotulestirir: oyuncu
 * 3 secenek gorurken havuz 46 karta ciktiginda kurulusunu tasiyan guclu kartlari
 * neredeyse hic goremez. Nadirlik, cekilis agirligini belirleyerek "her oyun
 * farkli" ile "hicbir oyunda istedigini bulamiyorsun" arasindaki farki kurar.
 */
/**
 * Duz sayi disindaki odullar: bir davranis acar.
 *
 * Tip burada duruyor cunku hem kartlar hem magaza esyalari ayni kilitleri
 * verebilmeli ve `shop` modulu zaten `cards`'i iceri aliyor; ters yonde bir
 * import dongu yaratirdi.
 */
export type Unlock =
  | "targeting:weakest" | "targeting:closest" | "targeting:last" | "targeting:random"
  | "status:burn" | "status:chill"
  | "canHitAir"
  | "trigger:debrisOnDeath"
  | "stack:kill" | "stack:wave"
  | "adjacencyBonus" | "isolationBonus"
  | "ammoDrop" | "goldInterest" | "nexusShield" | "bloodBank"
  // --- Isi ve enerji ekseni ---
  // Performans kolu zaten atis hizini isi ve enerjiyle takas ediyor: kol 1.0'da
  // atis hizi iki kat, ama isi dort kat ve enerji uc kat. Isi 50'yi gectiginde
  // atis hizi dusmeye baslar, 100'de kule kilitlenir. Bu kilitler o egriyi
  // pazarlik konusu yapar; birbirinin tersine cekmeleri kasitlidir.
  | "heat:runHot" | "heat:coldCrit" | "heat:thermalMass" | "heat:overheatBurst"
  | "energy:backupLine" | "ammo:emptyBleed"
  // Sogutma kolu: ilk dordu isiyi **ne zaman** urettigini pazarlik konusu
  // yapiyordu, bu ucu isiyi nasil attigini.
  | "heat:radiator" | "heat:quickRelease" | "heat:killVent"
  // Sogumayi baska sistemlere baglayanlar: kontrol, yerlesim, enerji, muhimmat.
  // Yukaridakiler isi kolunun kendi icinde pazarlik ediyordu; bunlar isiyi
  // oyuncunun zaten verdigi baska kararlarin sonucu haline getiriyor.
  | "heat:chillVent" | "heat:exchange" | "heat:chargedCooling" | "heat:emptyVent"
  // --- Performans kolu ---
  // Kol her dalga elle cekilen bir sey ama hicbir kart ona dokunmuyordu:
  // ust yari atis hizini ikiye katlarken isiyi dorde katliyor ve bu egim
  // pazarlik konusu degildi. Bu kilit alt yariya bir odul veriyor, yani
  // kolu asagida tutmak da bir secim oluyor.
  | "performance:idleEdge"
  // --- Tamirci ekseni ---
  // Onarim uzun sure yalnizca "kule yikilmasin" isiydi. Bu uc kilit onu bir
  // **pencere**ye ceviriyor: Tamircinin dokundugu kule o an baska bir sey de
  // kazaniyor, yani onarimi yonetmek savasin bir parcasi oluyor.
  | "repair:damageBoost" | "repair:coolingBoost" | "repair:performanceCeiling"
  // --- Elle cekilen ama karsiligi olmayan kollar ---
  // Nexus cani yalnizca harcanabiliyordu, bekleme modunun tek karsiligi
  // dusuk enerjiydi, muhimmat lojistigi anahtarinin iki tarafi arasinda fark
  // yoktu ve kart secimi her zaman uc secenekti. Dordu de oyuncunun eline
  // verilmis kollardi ama hicbiri bir seye baglanmiyordu.
  | "nexus:mend" | "tower:coldStart" | "logistics:selfSufficient" | "card:wideSearch"
  // --- Kontrol ve nisan ---
  // Dordu de kendi basina duruyor; hicbiri otekini gerektirmiyor. Bir
  // arada cikarlarsa oyuncu bunu fark eder ve kullanir, ama hicbiri
  // "once sunu al" demiyor -- cekilis sansi ve oyunu bilmek yeterli.
  | "status:coolantSlow" | "status:slowCrit" | "control:deepFreeze" | "crit:vsFrozen"
  // Iki mermi tek tetikte: en nadir kart, cunku kulenin her seyini
  // ikiye katliyor -- hasari da, muhimmat ve isi bedelini de.
  | "attack:doubleShot"
  // --- Nisan ve kritik ---
  // Uc kosullu kritik ve bir kosullu donus. Hicbiri yeni bir sistem degil:
  // her biri sahada zaten olan bir seye bakiyor -- dusmanin isaretine,
  // kulenin isabet bonusuna, kulenin komsusuz olup olmadigina ve kulenin
  // az once oldurup oldurmedigine.
  | "crit:vsMarked" | "crit:fromAccuracy" | "crit:isolated" | "aim:killSnap"
  // --- Nisan ve altin, ucuncu tur ---
  // Iki kosullu nisan (hedefin cinsine ve namlunun sicakligina bakiyor) ve
  // iki kosullu altin (dalganin temiz bitmesine ve oldurucu vurusun kritik
  // olmasina bakiyor). Ilk ikisi kuleye, son ikisi oyuncunun kesesine isliyor.
  | "aim:fastTargets" | "aim:coldAccuracy" | "gold:cleanWave" | "gold:critKill";

/** Uzerinde gezinilebilir tam liste; snapshot cozumlemesi bunu kullanir. */
export const ALL_UNLOCKS: Unlock[] = [
  "targeting:weakest", "targeting:closest", "targeting:last", "targeting:random",
  "status:burn", "status:chill",
  "canHitAir",
  "trigger:debrisOnDeath",
  "stack:kill", "stack:wave",
  "adjacencyBonus", "isolationBonus",
  "ammoDrop", "goldInterest", "nexusShield", "bloodBank",
  "heat:runHot", "heat:coldCrit", "heat:thermalMass", "heat:overheatBurst",
  "energy:backupLine", "ammo:emptyBleed",
  // Yeni kilitler sona eklenir: sira bit maskesini belirliyor ve ortaya
  // ekleme yapmak eski istemcilerde baska bir kilidi acardi.
  "heat:radiator", "heat:quickRelease", "heat:killVent",
  "heat:chillVent", "heat:exchange", "heat:chargedCooling", "heat:emptyVent",
  "performance:idleEdge",
  "repair:damageBoost",
  "repair:coolingBoost",
  "repair:performanceCeiling",
  "nexus:mend", "tower:coldStart", "logistics:selfSufficient", "card:wideSearch",
  "status:coolantSlow", "status:slowCrit", "control:deepFreeze", "crit:vsFrozen",
  "attack:doubleShot",
  "crit:vsMarked", "crit:fromAccuracy", "crit:isolated", "aim:killSnap",
  "aim:fastTargets", "aim:coldAccuracy", "gold:cleanWave", "gold:critKill"
];

/**
 * Kilitler telde bit maskesi olarak tasinir.
 *
 * Kilit listesi kule basina snapshot'in dinamik kismindan gidiyor ve snapshot
 * saniyede birkac kez butun istemcilere yayinlaniyor. Kimlikleri metin dizisi
 * olarak gondermek, dalga sonunda bir kez degisen bir veri icin kule basina
 * onlarca bayti her karede tekrar tekrar tasimak demekti.
 *
 * Sira `ALL_UNLOCKS` tarafindan belirlenir; listenin ortasina ekleme yapmak eski
 * istemcilerle uyumu bozar, o yuzden yeni kilitler sona eklenir.
 */
/**
 * Maskeye sigan en fazla kilit sayisi.
 *
 * Tavan bir donem 31'di cunku kodlama `1 << index` kullaniyordu: JavaScript'te
 * bit islemleri sayiyi 32 bitlik isaretli tam sayiya kirpiyor ve 31. bit isaret
 * biti. Liste 34'e cikinca sondaki kilitler sessizce kaybolacakti -- test tam
 * bunu yakalamak icin yazilmisti ve yakaladi.
 *
 * Cozum tel bicimini degistirmeden geldi: bit islemi yerine `2 ** index` ve
 * bolme. Alan yine tek bir sayi, ama tavan artik tam sayilarin bozulmadan
 * tutuldugu sinir, yani 53 kilit. Bu yol yalnizca kilit **sayisi** azken degil
 * her zaman dogru; bit islemine geri donmek sessiz veri kaybini geri getirir.
 */
export const MAX_ENCODABLE_UNLOCKS = 53;

const unlockBitByName = new Map(ALL_UNLOCKS.map((unlock, index) => [unlock, 2 ** index]));

export function encodeUnlocks(unlocks: Iterable<Unlock>) {
  // Her kilidin degeri ayri bir ikinin kuvveti oldugu icin toplama, bit
  // birlestirmesiyle ayni sonucu veriyor -- ama 32 bitte kirpilmiyor.
  let bits = 0;
  for (const unlock of new Set(unlocks)) bits += unlockBitByName.get(unlock) ?? 0;
  return bits;
}

export function hasUnlockBit(bits: number | undefined, unlock: Unlock) {
  const bit = unlockBitByName.get(unlock);
  if (!bit) return false;
  return Math.floor((bits ?? 0) / bit) % 2 === 1;
}

export function decodeUnlocks(bits: number | undefined) {
  return ALL_UNLOCKS.filter((unlock) => hasUnlockBit(bits, unlock));
}

/** `heat:runHot` acikken sicaklik basina kazanilan hasar orani. */
export const RUN_HOT_DAMAGE_PER_DEGREE = 0.006;
/** `heat:runHot` kulenin kilitlenme esigini bu degere indirir. */
export const RUN_HOT_HEAT_LOCK_THRESHOLD = 80;
/** `heat:coldCrit` bu sicakligin altinda kritik sansi ekler. */
export const COLD_CRIT_TEMPERATURE = 20;
export const COLD_CRIT_CHANCE = 0.25;
/** `energy:backupLine` enerji kesildikten sonra muhimmatla ates edilen sure. */
export const BACKUP_LINE_DURATION_MS = 4000;
/** `crit:vsMarked`: isaretli dusmana vuruslarda eklenen kritik sansi. */
export const MARKED_CRIT_CHANCE = 0.2;
/** `crit:isolated`: komsusuz kulenin kritik sansi eki; komsuluk kurali `isolationBonus` ile ayni. */
export const ISOLATED_CRIT_CHANCE = 0.15;
/**
 * `crit:fromAccuracy`: isabet bonusunun her birimi bu kadar kritik sansi
 * verir, yani her %10 isabet +%3 kritik.
 *
 * Ates konisi doyduktan sonra da isabet bonusu kritige donusmeye devam eder.
 */
export const ACCURACY_CRIT_RATIO = 0.3;
/** `aim:killSnap`: oldurmeden sonra donus hizina eklenen pay ve suresi. */
export const KILL_SNAP_TURN_RATE = 1.5;
export const KILL_SNAP_DURATION_MS = 2000;

/**
 * `aim:fastTargets`: namlu kosucuya ya da ucan hedefe donerken donus hizina
 * eklenen pay. Hizli hedef namlunun onunden yana kayiyor; donus hizinin en
 * cok ise yaradigi yer orasi.
 */
export const FAST_TARGET_TURN_RATE = 1;
/**
 * `aim:coldAccuracy`: namlu bu sicakligin altindayken isabete eklenen pay.
 * Isinan namlu genlesir; esik Soguk Celik'inkinden (20) yuksek, cunku
 * isabet bonusu kritik kadar dogrudan bir hasar degil.
 */
export const COLD_ACCURACY_TEMPERATURE = 40;
export const COLD_ACCURACY_BONUS = 0.5;
/**
 * `goldInterest` (Faiz Hesabi): dalga sonunda oyuncunun altininin bu payi.
 * Tavan yok: `GOLD_INTEREST_CAP` eski tavanin sabiti, sunucu onu okumuyor
 * (dalga basina altin tavanlarini sahibi kaldirdi).
 */
export const GOLD_INTEREST_RATE = 0.16;
export const GOLD_INTEREST_CAP = 120;
/**
 * `gold:cleanWave`: sizintisiz biten dalganin sonunda Temiz Sicil kartinin
 * odedigi altin. Ayni kilidi veren Sigorta Policesi esyasinin tutari ayri
 * (`INSURANCE_CLEAN_WAVE_GOLD`, shop modulu); ikisi birden varsa kartinki.
 */
export const CLEAN_WAVE_GOLD = 360;
/**
 * `gold:critKill`: kritik vurusla gelen her oldurmenin altini. Kart ve esya
 * ayni kilidi veriyor; ikisini birden almak primi iki katina cikarmiyor.
 * `CRIT_KILL_GOLD_WAVE_CAP` eski dalga tavaninin sabiti; sunucu okumuyor.
 */
export const CRIT_KILL_GOLD = 24;
export const CRIT_KILL_GOLD_WAVE_CAP = 90;

/**
 * Altin primlerinin eski dalga tavanlari (statlar `modifiers` modulunde).
 * Sunucu bu `*_WAVE_CAP` sabitlerinin hicbirini okumuyor: dalga basina altin
 * tavanini sahibi kaldirdi, primler tavansiz. Sabitler yalnizca gecmis ve
 * olasi bir geri donus icin duruyor; yeni kod bunlara dayanmamali.
 */
export const CHAMPION_GOLD_WAVE_CAP = 150;
export const AIR_KILL_GOLD_WAVE_CAP = 80;
/** `damageGold` bu kadar hasar basina oduyor. */
export const DAMAGE_GOLD_PER_DAMAGE = 1000;
export const DAMAGE_GOLD_WAVE_CAP = 60;
/** `multiKillGold`: bu kadar oldurme bu pencerede gelirse prim. */
export const MULTI_KILL_GOLD_COUNT = 3;
export const MULTI_KILL_GOLD_WINDOW_MS = 2000;
export const MULTI_KILL_GOLD_WAVE_CAP = 75;
export const OVERKILL_GOLD_WAVE_CAP = 50;
/** Ikinci tur altin primlerinin eski dalga tavanlari; yukaridakiler gibi sunucu okumuyor. */
export const GARRISON_GOLD_WAVE_CAP = 40;
export const UPGRADE_GOLD_WAVE_CAP = 40;
export const HEAVY_KILL_GOLD_WAVE_CAP = 60;
export const STATUS_KILL_GOLD_WAVE_CAP = 40;
export const HOT_KILL_TEMPERATURE = 50;
export const HOT_KILL_GOLD_WAVE_CAP = 45;
export const SLOWED_KILL_GOLD_WAVE_CAP = 45;
export const DELIVERY_GOLD_WAVE_CAP = 40;
/**
 * `longRangeKillGold`: dusman kulenin menzilinin bu payindan uzakta ama en
 * fazla `LONG_RANGE_KILL_MAX_FRACTION` kadarindaysa (hedefin menzilden
 * yeni cikmis olmasina pay; haritanin obur ucu sayilmiyor).
 */
export const LONG_RANGE_KILL_FRACTION = 0.75;
export const LONG_RANGE_KILL_MAX_FRACTION = 1.1;
/**
 * `deliveryGold`: Ikmal Senedi bu kadar muhimmat ya da enerji teslimati
 * basina oduyor. Birimler bir iscinin taban yukune yakin (muhimmat 4,5,
 * enerji 13,5): bir tam yuk yaklasik bir birim.
 */
export const DELIVERY_GOLD_AMMO_UNIT = 5;
export const DELIVERY_GOLD_ENERGY_UNIT = 15;

/**
 * Menzili haritayi kaplayan kuleler: Sunucu'nun baglantisi butun haritaya
 * uzaniyor. Mesafeye bakan icerik (Uzak Menzil Primi) bunlarda anlamsiz.
 * Debug Lazer'in asiri yuklemesi gecici; o sunucuda calisirken ayiklaniyor.
 */
const MAP_WIDE_RANGE_TOWER_IDS: ReadonlySet<string> = new Set(["warrior-2"]);
export function towerHasBoundedRange(tower: { id?: string }) {
  return !!tower.id && !MAP_WIDE_RANGE_TOWER_IDS.has(tower.id);
}
export const LONG_RANGE_KILL_GOLD_WAVE_CAP = 48;

/** Isabet bonusundan gelen kritik sansi; negatif bonus hicbir sey vermez. */
export function getAccuracyCritChance(accuracyBonus: number) {
  return Math.max(0, accuracyBonus) * ACCURACY_CRIT_RATIO;
}

/**
 * `epic`: bir statu baska bir stata ceviren kartlar (`conversions`).
 *
 * Her biri kendi kaynak statindan bir taban bonus da veriyor (Tork Aktarimi
 * +%50 donus hizi): tek basina isliyor, o eksene yatirimla buyuyor. Agirlik
 * bir donem nadirin yarisiydi; sahibi siklasmasini istedi ve simdi nadirle
 * esit. Uyan kulesi olmayan kurulusta olu agirlik aliyor; kaynak bonusu
 * tasimayan bir cevrim karti eklenirse yatirimsiz kurulusta da
 * (`isConversionCardReady`). Her biri tek kopya.
 */
/*
 * `legendary`: efsanevi vurus etkileri (`legendary` modulu). Epigin ustunde
 * ve cok seyrek: agirlik nadirin kucuk bir payi. Ucuncu bir kurulus
 * eksenini degil, kulelerin vurusunun kendisini degistiriyorlar; oyuncu bir
 * kosuda birini ya gorur ya gormez.
 */
export type CardRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export const CARD_RARITY_WEIGHT: Record<CardRarity, number> = {
  common: 6,
  uncommon: 3,
  rare: 1,
  epic: 1,
  legendary: 0.3
};

/** Nadirliklerin sirasi, en sikindan en seyregine (arayuz ve testler). */
export const CARD_RARITY_ORDER: readonly CardRarity[] = ["common", "uncommon", "rare", "epic", "legendary"];

export type CardDefinition = {
  id: string;
  name: string;
  description: string;
  axes: TowerAxis[];
  scope: CardScope;
  stackable: boolean;
  maxStacks?: number;
  /** Belirtilmezse geniş kapsamlı kartlar common, dar kapsamlılar uncommon sayılır. */
  rarity?: CardRarity;
  effects: Modifier[];
  /** Sayı yerine davranış veren kartlar; efekt listesi boş olabilir. */
  unlocks?: Unlock[];
  /**
   * Kulenin motoruna eklenen stack, aura, trigger, durum etkisi veya saldırı
   * geometrisi. Sunucu çözülmüş motoru okuduğu için buraya yazılanlar yeni bir
   * sunucu dalı gerektirmez.
   */
  grants?: TowerGrant;
  /**
   * Bir statin baska bir stata cevrimi (Epik kartlar). Sunucu kulenin gercek
   * kaynak bonusunu okuyup hedefe ek olarak yaziyor; kart kimligine bakan bir
   * dal yok (bkz. `StatConversion`).
   */
  conversions?: StatConversion[];
};

/**
 * Nadirligi yazilmamis kartlar kapsamlarindan turetilir. Genis kapsamli bir kart
 * her kurulusta ise yarar, bu yuzden sik cikmali; dar kapsamli olan ise ancak
 * dogru kuleyle anlamli, bu yuzden daha seyrek ama daha guclu.
 */
export function getCardRarity(card: CardDefinition): CardRarity {
  if (card.rarity) return card.rarity;
  return card.scope.kind === "global" ? "common" : "uncommon";
}

const effect = (source: string, stat: Modifier["stat"], add: number, scope: Modifier["scope"] = "player"): Modifier => ({ source: `card:${source}`, scope, stat, add });

/**
 * Efsanevi kartlar. Metindeki sayilar sabitlerden yaziliyor: denge ayari
 * metni geride birakmasin.
 */
function legendaryCards(): CardDefinition[] {
  const chance = `%${Math.round(LEGENDARY_CARD_CHANCE * 100)}`;
  const lead = `Hasar veren kuleler bir düşmanla temasta geçen her saniye ${chance} ihtimalle`;
  const card = (id: string, name: string, tail: string, stat: ModifierStat): CardDefinition => ({
    id, name, description: `${lead} ${tail}`, axes: ["dps"], scope: { kind: "tagged", combat: true }, stackable: false, rarity: "legendary",
    effects: [effect(id, stat, LEGENDARY_CARD_CHANCE)]
  });
  return LEGENDARY_EFFECTS.map((kind) => {
    const [id, name] = LEGENDARY_CARD_NAMES[kind];
    return card(id, name, describeLegendaryEffect(kind), LEGENDARY_CHANCE_STATS[kind]);
  });
}

/** Efsanevi kartlarin kimligi ve adi, etki sirasiyla. */
export const LEGENDARY_CARD_NAMES: Record<LegendaryEffect, [id: string, name: string]> = {
  chain: ["zincirleme-simsek", "Zincirleme Şimşek"],
  blast: ["vurusta-patlama", "Vuruşta Patlama"],
  freeze: ["dondurucu-darbe", "Dondurucu Darbe"],
  execute: ["infaz-protokolu", "İnfaz Protokolü"],
  shatter: ["olum-parcalanmasi", "Ölüm Parçalanması"],
  chrono: ["kronal-iz", "Kronal İz"],
  link: ["hasar-bagi", "Hasar Bağı"],
  gravity: ["kutle-cekim-capasi", "Kütle Çekim Çapası"]
};

const trNumber = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");
const trPercent = (ratio: number) => `%${trNumber(ratio * 100)}`;
const trSeconds = (ms: number) => `${trNumber(ms / 1000)} saniye`;

/**
 * Etkinin "ne yaptigi" yarisi; kart ve esya ayni cumleyi kullaniyor, ikisinin
 * farki yalnizca ihtimal ve kapsam. Sayilar `legendary` sabitlerinden.
 */
export function describeLegendaryEffect(kind: LegendaryEffect) {
  switch (kind) {
    case "chain":
      return `sıradaki vuruş yakındaki ${CHAIN_JUMPS} düşmana zincirleme sıçrar; her sıçrama kulenin ${trNumber(CHAIN_DAMAGE_SECONDS)} saniyelik hasarı kadar vurur.`;
    case "blast":
      return `sıradaki vuruş hedefin çevresinde patlar: ${trNumber(BLAST_RADIUS_CELLS)} kare içindeki düşmanlar kulenin ${trNumber(BLAST_DAMAGE_SECONDS)} saniyelik hasarını alır.`;
    case "freeze":
      return `sıradaki vuruş hedefi ${trSeconds(FREEZE_DURATION_MS)} dondurur (şampiyonu ${trSeconds(FREEZE_CHAMPION_DURATION_MS)}); aynı düşman ${trSeconds(FREEZE_IMMUNITY_MS)} bu etkiyle yeniden donmaz.`;
    case "execute":
      return `hedefi infaza işaretler: canı ${trPercent(EXECUTE_THRESHOLD)} eşiğinin altına indiği ilk vuruşta düşman bitirilir (brute, şampiyon ve avcı infaz edilmez).`;
    case "shatter":
      return `sıradaki vuruş hedefi ${trSeconds(SHATTER_FRACTURE_MS)} çatlatır: bu sürede ölürse çevresine azami canının ${trPercent(SHATTER_MAX_HP_RATIO)} oranında şarapnel saçar (şampiyonda ${trPercent(SHATTER_CHAMPION_MAX_HP_RATIO)}); şarapnelin öldürdüğü düşman da parçalanır.`;
    case "chrono":
      return `sıradaki vuruş hedefe ${trSeconds(CHRONO_SCAR_MS)} süren bir kronal iz bırakır: iz bitince düşman bu sürede aldığı bütün hasarın ${trPercent(CHRONO_PAYBACK_RATIO)} kadarını bir kez daha alır.`;
    case "link":
      return `sıradaki vuruş hedefi en yakın düşmana ${trSeconds(LINK_DURATION_MS)} bağlar: ikisinden birinin aldığı hasarın ${trPercent(LINK_SHARE)} kadarı ötekine de geçer.`;
    case "gravity":
      return `sıradaki vuruş hedefi ${trSeconds(GRAVITY_DURATION_MS)} bir çekim noktasına çevirir: ${trNumber(GRAVITY_RADIUS_CELLS)} kare içindeki düşmanlar ona doğru çekilir (şampiyonlar hariç).`;
  }
}

/**
 * Katalog iki yariya ayrilir ve oran kasitlidir.
 *
 * Ust yari sayilari buyuten "temel" kartlardir; bir kurulusu tasirlar ama yon
 * vermezler. Alt yari kulenin ne yaptigini degistirir: motora stack, aura,
 * trigger ya da durum etkisi ekler, veya isi/enerji egrisini pazarlik konusu
 * yapar. Onceki katalogda 57 kartin 46'si ust yariydi; ayni cumlenin 46
 * cesitlemesini gormek derinlik degil seyrelme uretiyordu. Simdi temel kartlar
 * birlestirilip 25'e indi, geri kalani davranis kartlari.
 */
export const cardCatalog: CardDefinition[] = [
  // --- Temel kartlar ---
  // Sayilari buyuturler. Bilerek az ve birbirinden ayrik tutuldular: ayni stata
  // dokunan iki kart varsa oyuncu ikisini de gorunce hicbir sey secmemis olur.
  { id: "namlu-asinmasi", name: "Namlu Aşınması", description: "Hasar +%25, ısı +%10.", axes: ["dps"], scope: { kind: "global" }, stackable: true, rarity: "common", effects: [effect("namlu-asinmasi", "damage", 0.25), effect("namlu-asinmasi", "heat", 0.1)] },
  { id: "kalibre-artisi", name: "Kalibre Artışı", description: "Bir kulenin hasarı +%40, atış hızı -%15.", axes: ["dps"], scope: { kind: "targeted" }, stackable: true, rarity: "common", effects: [effect("kalibre-artisi", "damage", 0.4, "tower"), effect("kalibre-artisi", "fireRate", -0.15, "tower")] },
  { id: "seri-atis", name: "Seri Atış", description: "Bir kulenin atış hızı +%20, yakıt tüketimi +%35.", axes: ["dps"], scope: { kind: "targeted" }, stackable: true, rarity: "common", effects: [effect("seri-atis", "fireRate", 0.2, "tower"), effect("seri-atis", "shotFuelCost", 0.35, "tower")] },
  // Ana etkisi soguma olan kartlar "dps" de tasiyor: 50 derecenin ustunde isi
  // atis hizini kesiyor, yani soguma surekli atis hizi demek. Yalnizca
  // "economy" iken secim rengi onlari ekonomi karti gibi gosteriyor ve
  // cekiliste atis hizi kartlarinin yari agirligiyla cikiyorlardi.
  { id: "sogutma-sistemi", name: "Soğutma Sistemi", description: "Tüm kulelerin soğuması +%50.", axes: ["dps", "economy"], scope: { kind: "global" }, stackable: true, rarity: "common", effects: [effect("sogutma-sistemi", "cooling", 0.5)] },
  { id: "kalin-zirh", name: "Kalın Zırh", description: "Tüm kulelerin canı +%80.", axes: ["barricade"], scope: { kind: "global" }, stackable: true, rarity: "common", effects: [effect("kalin-zirh", "towerHealth", 0.8)] },
  { id: "keskin-goz", name: "Keskin Göz", description: "Tüm kulelerin kritik şansı +%8.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 3, rarity: "common", effects: [effect("keskin-goz", "critChance", 0.08)] },

  // --- Yapi cani ---
  //
  // Bu eksen uzun sure olu bir yatirimdi: dusmanlar yalnizca onlerini kesen
  // yapiya vuruyordu, yani cani buyutmek "duvar orersen ise yarar" demekti.
  // Nisancilar menzilden kuleye atmaya baslayinca hat gerisindeki kule de
  // hedef oldu ve can bir tercih haline geldi. Ucu de bedelini baska bir
  // eksenden odiyor -- menzil, atis hizi, onarim -- cunku bedelsiz can
  // yalnizca "her zaman al" olurdu.
  { id: "takviyeli-temel", name: "Takviyeli Temel", description: "Tüm kulelerin canı +%50, menzili -%8.", axes: ["barricade"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("takviyeli-temel", "towerHealth", 0.5), effect("takviyeli-temel", "range", -0.08)] },
  { id: "zirhli-govde", name: "Zırhlı Gövde", description: "Bir kulenin canı +%180, atış hızı -%15.", axes: ["barricade"], scope: { kind: "targeted" }, stackable: true, maxStacks: 2, rarity: "rare", effects: [effect("zirhli-govde", "towerHealth", 1.8, "tower"), effect("zirhli-govde", "fireRate", -0.15, "tower")] },

  // --- Isci cani ---
  //
  // Isci olumu geri geldiginden beri gercek bir eksen: lojistik hatti dusman
  // yolunu kesmek zorunda ve temas eden isci saniyede dusmanin saldiri gucu
  // kadar yiyor. Ikisi de bedelini ekonominin kendisinden odiyor -- bedava
  // dayaniklilik "her zaman al" olurdu.
  { id: "zirhli-tulum", name: "Zırhlı Tulum", description: "Tüm işçilerin canı +%75, yürüme hızı -%10.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("zirhli-tulum", "workerHealth", 0.75), effect("zirhli-tulum", "workerSpeed", -0.1)] },
  { id: "agir-vardiya", name: "Ağır Vardiya", description: "Tüm işçilerin canı +%140 ama taşıma kapasitesi -%25.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("agir-vardiya", "workerHealth", 1.4), effect("agir-vardiya", "workerCapacity", -0.25)] },

  // --- Kritik sansi ---
  //
  // Taban kritik sansi %1: yani bu statin tamami kart ve esyadan geliyor,
  // uzerine bindigi bir temel yok. Kucuk sayilar burada gercekten kucuk
  // kaliyor, o yuzden ikisi de kayda deger adimlar atiyor ve karsiliginda
  // ya atis hizi ya da kapsam daraligi istiyor.
  { id: "tetik-disiplini", name: "Tetik Disiplini", description: "Tüm kulelerin kritik şansı +%10, atış hızı -%8.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("tetik-disiplini", "critChance", 0.1), effect("tetik-disiplini", "fireRate", -0.08)] },
  { id: "avci-gozu", name: "Avcı Gözü", description: "Mermili kulelerin kritik şansı +%18.", axes: ["dps"], scope: { kind: "tagged", hitTypes: ["projectile"] }, stackable: false, rarity: "uncommon", effects: [effect("avci-gozu", "critChance", 0.18)] },

  // --- Kritik hasari ---
  //
  // Taban kritik carpani 2x, yani buradaki her yuzde o carpanin ustune
  // biniyor. Kritik sansi dusukken tek basina alinan kritik hasari bosa
  // gider; ikisinin ayni kosuda bulusmasi gereken bir bahis olmasi kasitli.
  { id: "kirici-cekirdek", name: "Kırıcı Çekirdek", description: "Tüm kulelerin kritik hasarı +%80, canı -%10.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("kirici-cekirdek", "critDamage", 0.8), effect("kirici-cekirdek", "towerHealth", -0.1)] },
  { id: "oldurucu-nokta", name: "Öldürücü Nokta", description: "Bir kulenin kritik hasarı +%200, atış hızı -%25.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [effect("oldurucu-nokta", "critDamage", 2), effect("oldurucu-nokta", "fireRate", -0.25, "tower")] },
  // Bir donem isabet, donus hizi ve mermi hizi ayri ayri kartlardi ve hicbiri
  // tek basina secilmeye deger degildi; ucu burada toplandi. Nisan alma ekseni
  // asagida yeniden acildi ama duz sayi olarak degil (bkz. o bolum); bu kart
  // o eksenin ucunu birden kapsayan tek genel secenek olarak kaliyor.
  { id: "nisan-takimi", name: "Nişan Takımı", description: "Tüm kulelerin isabeti +%15, dönüş hızı +%20, mermi hızı +%25.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("nisan-takimi", "accuracy", 0.15), effect("nisan-takimi", "turnRate", 0.2), effect("nisan-takimi", "projectileSpeed", 0.25)] },
  { id: "verimli-namlu", name: "Verimli Yakıt", description: "Tüm kulelerin atış yakıtı tüketimi -%30.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("verimli-namlu", "shotFuelCost", -0.3)] },
  { id: "uyku-modu", name: "Uyku Modu", description: "Kulelerin çalışma enerjisi tüketimi -%40.", axes: ["economy"], scope: { kind: "global" }, stackable: false, effects: [effect("uyku-modu", "operatingEnergyCost", -0.4)] },
  { id: "ganimet-payi", name: "Ganimet Payı", description: "Düşman altını +%60.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 3, effects: [effect("ganimet-payi", "goldGain", 0.6)] },
  { id: "vardiya-duzeni", name: "Vardiya Düzeni", description: "Tüm işçilerin toplama hızı +%25.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 3, rarity: "common", effects: [effect("vardiya-duzeni", "workerGatherSpeed", 0.25)] },
  { id: "celik-burun", name: "Çelik Burun", description: "Tüm işçilerin yürüme hızı +%20.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 3, rarity: "common", effects: [effect("celik-burun", "workerSpeed", 0.2)] },
  { id: "lojistik-doktrini", name: "Lojistik Doktrini", description: "Tüm işçilerin toplama hızı +%30, yürüme hızı +%30.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("lojistik-doktrini", "workerGatherSpeed", 0.3), effect("lojistik-doktrini", "workerSpeed", 0.3)] },
  { id: "sirt-kayisi", name: "Sırt Kayışı", description: "İşçi taşıma kapasitesi +%35 ama yürüme hızı -%10.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("sirt-kayisi", "workerCapacity", 0.35), effect("sirt-kayisi", "workerSpeed", -0.1)] },
  { id: "zalim-darbe", name: "Zalim Darbe", description: "Kritik hasarı +%60, atış hızı -%10.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, effects: [effect("zalim-darbe", "critDamage", 0.6), effect("zalim-darbe", "fireRate", -0.1)] },
  { id: "gokyuzu-avcisi", name: "Gökyüzü Avcısı", description: "Hava hedeflerine hasar +%35.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, effects: [effect("gokyuzu-avcisi", "airDamage", 0.35)] },
  { id: "zayif-nokta", name: "Zayıf Nokta", description: "Kalkanlı ve brute düşmanlara hasar +%30.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, effects: [effect("zayif-nokta", "damageVsShielded", 0.3), effect("zayif-nokta", "damageVsBrute", 0.3)] },
  { id: "isaretleme-agi", name: "İşaretleme Ağı", description: "İşaretli düşmana hasar +%15, tavan +%100.", axes: ["amplify"], scope: { kind: "global" }, stackable: true, effects: [effect("isaretleme-agi", "markAmplification", 0.15)] },
  { id: "yanki", name: "Yankı", description: "Kontrol kulelerinde yavaşlatma süresi +%60, gücü -%25.", axes: ["cc"], scope: { kind: "tagged", axes: ["cc"] }, stackable: false, effects: [effect("yanki", "statusDuration", 0.6), effect("yanki", "statusMagnitude", -0.25)] },
  { id: "zirh-kirma", name: "Zırh Kırma", description: "Büyütme kuleleri vuruşta 3 zırh azaltır.", axes: ["amplify"], scope: { kind: "tagged", axes: ["amplify"] }, stackable: false, effects: [effect("zirh-kirma", "armorBreak", 3)] },
  { id: "takinti", name: "Takıntı", description: "Bir kule hedefini 3 saniye daha uzun korur ama menzili -%12 olur.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, effects: [effect("takinti", "targetLockMs", 3000, "tower"), effect("takinti", "range", -0.12, "tower")] },
  { id: "son-atis", name: "Son Atış", description: "Mühimmatı biten kulenin son atışı 3x hasar verir.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [effect("son-atis", "ammoEmptyDamage", 2, "tower")] },
  { id: "kanli-kazanc", name: "Kanlı Kazanç", description: "Düşman altını +%140 ama tüm kulelerin canı -%20.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("kanli-kazanc", "goldGain", 1.4), effect("kanli-kazanc", "towerHealth", -0.2)] },
  { id: "ek-yuva-plani", name: "Ek Yuva Planı", description: "Kule kapasitesi +1.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("ek-yuva-plani", "towerCapacity", 1)] },

  // --- Kimlik kartlari ---
  // Dar kapsamli ama guclu: dogru kuleyi kurmus oyuncuyu odullendirirler.
  { id: "hat-kalibresi", name: "Hat Kalibresi", description: "Hat saldıran kulelerin hasarı +%50.", axes: ["dps"], scope: { kind: "tagged", shapes: ["line"] }, stackable: false, rarity: "rare", effects: [effect("hat-kalibresi", "damage", 0.5)] },
  { id: "isin-odagi", name: "Işın Odağı", description: "Işın kulelerinin hasarı +%50, soğuması -%10.", axes: ["dps"], scope: { kind: "tagged", shapes: ["beam"] }, stackable: false, rarity: "rare", effects: [effect("isin-odagi", "damage", 0.5), effect("isin-odagi", "cooling", -0.1)] },
  { id: "yanici-karisim", name: "Yanıcı Karışım", description: "Ateş kulelerinin hasarı +%45.", axes: ["dps"], scope: { kind: "tagged", damageTypes: ["fire"] }, stackable: false, effects: [effect("yanici-karisim", "damage", 0.45)] },
  { id: "iletken-cekirdek", name: "İletken Çekirdek", description: "Elektrik kulelerinin hasarı +%45.", axes: ["dps"], scope: { kind: "tagged", damageTypes: ["electric"] }, stackable: false, effects: [effect("iletken-cekirdek", "damage", 0.45)] },
  { id: "prizma-kesiti", name: "Prizma Kesiti", description: "Işık kulelerinin hasarı +%45.", axes: ["dps"], scope: { kind: "tagged", damageTypes: ["light"] }, stackable: false, effects: [effect("prizma-kesiti", "damage", 0.45)] },
  { id: "zihin-baskisi", name: "Zihin Baskısı", description: "Psişik kulelerin durum etkisi süresi +%50.", axes: ["cc"], scope: { kind: "tagged", damageTypes: ["psychic"] }, stackable: false, effects: [effect("zihin-baskisi", "statusDuration", 0.5)] },
  { id: "kristal-ekonomisi", name: "Kristal Ekonomisi", description: "Güç çekirdeği yakan kulelerin atış enerjisi -%60.", axes: ["economy"], scope: { kind: "tagged", ammoTypes: ["powerCrystal"] }, stackable: false, rarity: "rare", effects: [effect("kristal-ekonomisi", "energyCost", -0.6)] },
  { id: "kursun-fabrikasi", name: "Kurşun Fabrikası", description: "Kurşun kullanan kulelerin mühimmat tüketimi -%50.", axes: ["economy"], scope: { kind: "tagged", ammoTypes: ["bullet"] }, stackable: false, rarity: "rare", effects: [effect("kursun-fabrikasi", "ammoCost", -0.5)] },
  { id: "agir-carpma", name: "Ağır Çarpma", description: "Çarpma kulelerinin hasarı +%40, dönüş hızı -%15.", axes: ["dps"], scope: { kind: "tagged", hitTypes: ["impact"] }, stackable: false, effects: [effect("agir-carpma", "damage", 0.4), effect("agir-carpma", "turnRate", -0.15)] },

  // --- Nisan alma ekseni ---
  // Donus hizi ve ates konisi tek bir kartta (Nisan Takimi) sikismisti, oysa
  // ikisi birbirinin bedeli: koniyi daraltmak kuleyi daha gec atesletir, hizli
  // donen bir namlu ise daralan koniyi tasiyabilir. Kartlar bu gerilimi acikca
  // pazarlik konusu yapiyor, ucer ucer ayrilmalari da bunun icin.
  //
  // Uc uyari: (a) her iki stat da yalnizca nisan alan 12 kulede is goruyor,
  // o yuzden genel olanlar kucuk sayilarla ve bir bedelle geliyor; (b) isabet
  // eksiye cekilemiyor -- bonus [0,1] araligina kirpiliyor -- bu yuzden hicbir
  // kartin cezasi "isabet -%X" degil; (c) isabet 1.0`da doyuyor ve ustu bosa
  // gidiyor, bu yuzden ucunun toplami (0,15x2 + 0,25 + 0,40 = 0,95) kasten
  // tavanin hemen altinda kaliyor -- oyuncu ucunu de alsa hicbir secimi
  // bosa gitmesin.
  { id: "hafif-kizak", name: "Hafif Kızak", description: "Tüm kulelerin dönüş hızı +%30, canı -%8.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("hafif-kizak", "turnRate", 0.3), effect("hafif-kizak", "towerHealth", -0.08)] },
  { id: "denge-agirligi", name: "Denge Ağırlığı", description: "Çarpma kulelerinin dönüş hızı +%70.", axes: ["dps"], scope: { kind: "tagged", hitTypes: ["impact"] }, stackable: false, rarity: "uncommon", effects: [effect("denge-agirligi", "turnRate", 0.7)] },
  { id: "serbest-yatak", name: "Serbest Yatak", description: "Bir kulenin dönüş hızı +%120, hasarı -%10.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [effect("serbest-yatak", "turnRate", 1.2, "tower"), effect("serbest-yatak", "damage", -0.1, "tower")] },
  { id: "sabit-kundak", name: "Sabit Kundak", description: "Tüm kulelerin isabeti +%15, dönüş hızı -%5.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("sabit-kundak", "accuracy", 0.15), effect("sabit-kundak", "turnRate", -0.05)] },
  { id: "uzun-namlu", name: "Uzun Namlu", description: "Mermi kulelerinin isabeti +%25, menzili +%20.", axes: ["dps"], scope: { kind: "tagged", hitTypes: ["projectile"] }, stackable: false, rarity: "uncommon", effects: [effect("uzun-namlu", "accuracy", 0.25), effect("uzun-namlu", "range", 0.2)] },
  { id: "atis-kontrol-birimi", name: "Atış Kontrol Birimi", description: "Bir kulenin isabeti +%40, atış hızı -%10.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [effect("atis-kontrol-birimi", "accuracy", 0.4, "tower"), effect("atis-kontrol-birimi", "fireRate", -0.1, "tower")] },

  // --- Elle cekilen kollar ---
  // Dordu de oyuncunun elinde duran ama hicbir seye baglanmayan anahtarlardi.
  // Ikisi anahtarin **az kullanilan** tarafini oduluyor: bekleme modu ve
  // lojistigi kapatmak. Bir anahtarin iki tarafi da bir sey vermiyorsa o
  // anahtar bir karar degil, bir sustur.
  { id: "nexus-tamiri", name: "Nexus Tamiri", description: "Her dalga sonunda nexus 4 can yeniler.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["nexus:mend"] },
  { id: "soguk-kalkis", name: "Soğuk Kalkış", description: "Beklemeden uyanan kule 4 saniye boyunca +%60 hasar verir.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["tower:coldStart"] },
  { id: "kendi-kendine-yeten", name: "Kendi Kendine Yeten", description: "Mühimmat lojistiği kapalı kulelerin hasarı +%25.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["logistics:selfSufficient"] },
  { id: "genis-arama", name: "Geniş Arama", description: "Kart seçiminde 3 yerine 4 seçenek görünür.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["card:wideSearch"] },
  { id: "tezgah-iliskisi", name: "Tezgâh İlişkisi", description: "Mağaza yenileme bedeli -%40.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("tezgah-iliskisi", "shopRerollCost", -0.4)] },

  // --- Kontrol ve nisan ---
  // Bes kart, bes ayri sey. Hicbiri otekini gerektirmiyor ve hicbiri
  // otekiyle birlikte cikmayi beklemiyor: her biri sahada zaten olan bir
  // seye baglaniyor -- soguma hizina, kulenin kritigine, dusmanin o anki
  // hizina, yerinde durup durmadigina. Birlikte cikarlarsa oyuncu bunu
  // gorur ve kullanir; cikmazlarsa hicbiri bos kalmaz.
  { id: "derin-dondurma", name: "Derin Dondurma", description: "Bir kulenin menzilinde %60 ya da daha fazla yavaşlayan düşmanlar 3 saniye donar. Kimin yavaşlattığı fark etmez.", axes: ["cc"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [], unlocks: ["control:deepFreeze"] },
  { id: "sogutma-kanali", name: "Soğutma Kanalı", description: "Takıldığı kulenin vuruşları, saniyedeki soğumasının %3'ü kadar yavaşlatır. Aura kuleleri her etki aralığında uygular. Kendisiyle yığılmaz.", axes: ["cc"], scope: { kind: "targeted" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["status:coolantSlow"] },
  { id: "buz-kirigi", name: "Buz Kırığı", description: "Yavaşlatmalar kritik gelebilir; kulenin kritik ihtimalini kullanır ve kritik yavaşlatma 1,5 kat derindir: %40 yavaşlatma %60 olur.", axes: ["cc"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["status:slowCrit"] },
  { id: "kirilgan-buz", name: "Kırılgan Buz", description: "Donmuş düşmanlara kritik vuruş ihtimali +%30.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["crit:vsFrozen"] },
  { id: "cifte-namlu", name: "Çifte Namlu", description: "Bir kule her atışta 2 mermi çıkarır. Mühimmat, enerji ve ısı bedeli de 2 katına çıkar. Yörünge ve aura kulelerinde, Sunucu'da ve Ölüler Bağı'nda işlemez.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [], unlocks: ["attack:doubleShot"] },

  // --- Ilerleme ve bakim ---
  // Bu bes kol oyunun her turunda cekiliyor ama hicbiri icerige bagli
  // degildi: tecrube kazanci sabitti, onarim ve isci fiyati sabitti, satis
  // hep yarisini geri veriyordu ve ultinin gucu yalnizca altinla
  // buyuyordu. Sarj hizinin bir karsiligi vardi, gucun yoktu.
  //
  // Ucu bedelli, ikisi degil: bedelsiz olanlar (onarim, isci) zaten
  // harcamayi azalttiklari icin kendi bedellerini tasiyorlar.
  { id: "saha-egitimi", name: "Saha Eğitimi", description: "Tecrübe kazancı +%35 ama tüm kulelerin canı -%15.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("saha-egitimi", "experienceGain", 0.35), effect("saha-egitimi", "towerHealth", -0.15)] },
  { id: "tamir-takimi", name: "Tamir Takımı", description: "Onarım bedeli -%40.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("tamir-takimi", "repairCost", -0.4)] },
  { id: "hurda-pazari", name: "Hurda Pazarı", description: "Kule satış iadesi +%50.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("hurda-pazari", "sellRefund", 0.5)] },
  { id: "isci-pazarligi", name: "İşçi Pazarlığı", description: "İşçi alım bedeli -%30.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("isci-pazarligi", "workerHireCost", -0.3)] },
  { id: "yikim-emri", name: "Yıkım Emri", description: "Ulti hasarı +%45 ama ulti şarj hızı -%15.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "rare", effects: [effect("yikim-emri", "ultimateDamage", 0.45), effect("yikim-emri", "ultimateCharge", -0.15)] },

  // --- Dusman turleri ---
  // Icerik uzun sure yalnizca uc hedefi taniyordu: brute, kalkanli ve ucan.
  // Piyade, kosucu, nisanci ve kusatma hicbir kartta ya da esyada
  // gecmiyordu, oysa dalgayi tasiyan cogunluk onlar.
  //
  // Dordu ayni cumlenin dort cesitlemesi olmasin diye ikiser ikiser
  // grupladim ve gruplar tehdidin cinsine gore: sayiyla gelen ikisi (piyade,
  // kosucu) bir kartta, yapiya saldiran ikisi (nisanci, kusatma) bir bedelle
  // obur kartta. Kule basina keskinlestirmek isteyen icin ayrica iki esya var.
  { id: "kalabalik-bastirma", name: "Kalabalık Bastırma", description: "Piyade ve koşucu düşmanlara hasar +%40.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("kalabalik-bastirma", "damageVsGrunt", 0.4), effect("kalabalik-bastirma", "damageVsRunner", 0.4)] },
  { id: "karsi-batarya", name: "Karşı Batarya", description: "Nişancı ve kuşatma düşmanlarına hasar +%55 ama menzil -%10.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("karsi-batarya", "damageVsShooter", 0.55), effect("karsi-batarya", "damageVsSiege", 0.55), effect("karsi-batarya", "range", -0.1)] },

  // --- Dusman direnci ekseni ---
  // Her irkin bir hasar tipine direnci, bir digerine zaafi var; irk asama
  // boyunca sabit (`getStageRace`), mac icinde degismiyor. Yanlis hasar
  // tipiyle kurulmus dizilim butun mac dirence carpiyordu: kurulu sistem
  // vardi, oyuncunun ona karsi oynayabilecegi hicbir kol yoktu. Iki kart iki cevap veriyor -- biri dalgayi okumayi gereksiz
  // kiliyor, obru okumayi daha degerli yapiyor.
  { id: "evrensel-kalibrasyon", name: "Evrensel Kalibrasyon", description: "Düşman dirençlerinin %50’si yok sayılır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("evrensel-kalibrasyon", "resistancePierce", 0.5)] },
  { id: "zaaf-okumasi", name: "Zaaf Okuması", description: "Düşmanın zayıf olduğu hasar tipinden %40 daha çok yararlanılır.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("zaaf-okumasi", "weaknessBonus", 0.4)] },

  // --- Performans kolu ---
  // Kol oyunun her dalga elle cektigi tek surekli degisken ve uzun sure
  // hicbir icerik ona dokunmuyordu. Iki kart iki ucu tutuyor: biri ust
  // yarinin egimini ucuzlatiyor, obru alt yariyi odullendiriyor. Ayni
  // oyunda ikisini birden almak kotu bir karar -- biri kolu yukari, obru
  // asagi cagiriyor.
  { id: "regulator", name: "Regülatör", description: "Performans kolunun yarısı üstündeki ısı ve enerji bedeli -%35.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("regulator", "performanceCost", -0.35)] },
  { id: "rolanti-avantaji", name: "Rölanti Avantajı", description: "Performans kolu yarısının altında olan kulelerin hasarı +%30.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["performance:idleEdge"] },

  // --- Tamirci ---
  //
  // Onarim hizi once: Tamirci hattin altin harcamayan onarim yolu ve hizi
  // bilerek yavas. Bu iki kart o yavasligi pazarlik konusu yapiyor.
  { id: "usta-cirak", name: "Usta Çırak", description: "Tamircilerin onarım hızı +%60.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("usta-cirak", "workerRepairRate", 0.6)] },
  { id: "seri-kaynak", name: "Seri Kaynak", description: "Tamircilerin onarım hızı +%130 ama yürüme hızı -%20.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("seri-kaynak", "workerRepairRate", 1.3), effect("seri-kaynak", "workerSpeed", -0.2)] },

  // Onarim penceresi: Tamircinin o an dokundugu kule baska bir sey de
  // kazaniyor. Ikisi de oyuncuyu onarimi **yonetmeye** itiyor -- hangi
  // kulenin ne zaman onarilacagi artik yalnizca can meselesi degil.
  { id: "tamir-atesi", name: "Tamir Ateşi", description: "Tamircinin onardığı kulenin hasarı, onarım sürdüğü sürece +%45.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["repair:damageBoost"] },
  { id: "sogutmali-kaynak", name: "Soğutmalı Kaynak", description: "Tamircinin onardığı kulenin soğuması, onarım sürdüğü sürece +%120.", axes: ["dps", "economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["repair:coolingBoost"] },
  // Bu ucuncusu otekilerden ayri: odul onarim bitince degil **dalga**
  // bitince kalkiyor. Tamircinin o dalga icinde dokundugu her kule sonuna
  // kadar tasiyor, yani kart onarimi bir ana degil bir yatirima ceviriyor.
  { id: "kalibrasyon-turu", name: "Kalibrasyon Turu", description: "Tamircinin onardığı kulenin performans kolu çarpanı, dalga sonuna kadar iki katına çıkar: tam açıkken x2 yerine x4. Isı ve enerji bedeli değişmez.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["repair:performanceCeiling"] },

  // --- Kapsanmayan etiketler ---
  // Kimlik kartlari uzun sure sahadaki etiketlerin yalnizca bir kismina
  // bakiyordu. Olculdugunde eksik olanlar sunlardi: fiziksel ve hucresel hasar,
  // lanet/dalga/kesme vurus tipleri, dairesel yapilar, aura kristali ve dps
  // ekseni. Sonuncusu en carpicisiydi -- 37 kuleyle en kalabalik etiketti ve
  // etiketli tek bir karti yoktu.
  //
  // Dairesel kart bilerek can veriyor, alan degil: `circle` sekli duvarlari ve
  // kaynak binalarini da kapsiyor ve onlarin yaricapi yok. Alani buyuten bir
  // kart o gruba uyar gorunup hicbir sey yapmazdi -- `hasAreaRadius`
  // kapsaminin varlik sebebi de bu.
  { id: "sertlestirilmis-celik", name: "Sertleştirilmiş Çelik", description: "Fiziksel kulelerin hasarı +%45.", axes: ["dps"], scope: { kind: "tagged", damageTypes: ["physical"] }, stackable: false, effects: [effect("sertlestirilmis-celik", "damage", 0.45)] },
  { id: "hucre-cozucu", name: "Hücre Çözücü", description: "Hücresel kulelerin hasarı +%50.", axes: ["dps"], scope: { kind: "tagged", damageTypes: ["cellular"] }, stackable: false, rarity: "rare", effects: [effect("hucre-cozucu", "damage", 0.5)] },
  { id: "bileme-tasi", name: "Bileme Taşı", description: "Kesme kulelerinin hasarı +%40, ısısı +%7.", axes: ["dps"], scope: { kind: "tagged", hitTypes: ["slash"] }, stackable: false, effects: [effect("bileme-tasi", "damage", 0.4), effect("bileme-tasi", "heat", 0.07)] },
  { id: "yuvarlak-temel", name: "Yuvarlak Temel", description: "Dairesel yapıların canı +%60.", axes: ["barricade"], scope: { kind: "tagged", shapes: ["circle"] }, stackable: false, effects: [effect("yuvarlak-temel", "towerHealth", 0.6)] },
  { id: "aura-damitimi", name: "Aura Damıtımı", description: "Aura kristali kullanan kulelerin mühimmat tüketimi -%45.", axes: ["economy"], scope: { kind: "tagged", ammoTypes: ["auraCrystal"] }, stackable: false, rarity: "rare", effects: [effect("aura-damitimi", "ammoCost", -0.45)] },

  // --- Isi ve enerji ekseni ---
  // Performans kolu zaten atis hizini isi ve enerjiyle takas ediyor ama hicbir
  // kart o kola dokunmuyordu. Bu alti kart egrinin sartlarini degistirir;
  // ilk ikisi kasten birbirinin tersidir, ayni oyunda ikisini birden almak
  // kotu bir karardir.
  { id: "kizgin-namlu", name: "Kızgın Namlu", description: "Her sıcaklık derecesi için hasar +%0,6 ama kule 80 derecede kilitlenir.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["heat:runHot"] },
  { id: "soguk-celik", name: "Soğuk Çelik", description: "Sıcaklığı 20'nin altındaki kulelerin kritik şansı +%25.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["heat:coldCrit"] },
  { id: "termal-kutle", name: "Termal Kütle", description: "50 derece üstünde atış hızı düşmez ama soğuma -%30.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("termal-kutle", "cooling", -0.3)], unlocks: ["heat:thermalMass"] },
  { id: "asiri-isinma-patlamasi", name: "Aşırı Isınma Patlaması", description: "Kilitlenen kule çevresindeki düşmanlara 40 hasar verir.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["heat:overheatBurst"] },
  { id: "yedek-hat", name: "Yedek Hat", description: "Enerjisi biten kule 4 saniye boyunca mühimmatla ateş etmeyi sürdürür.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["energy:backupLine"] },
  { id: "bosalan-sarjor", name: "Boşalan Şarjör", description: "Mühimmatı biten kule menzilindeki düşmanları 5 saniye kanatır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["ammo:emptyBleed"] },

  // --- Sogutma kolu ---
  // Isi egrisinin obur ucu. Yukaridaki kartlar isinin ne zaman ureticegini
  // ayarliyor; bunlar birikeni nasil attigini. Ucu de duz "soguma +%X" olsaydi
  // ayni cumlenin uc cesitlemesi olurdu, o yuzden yalnizca ilki sayi buyutuyor.
  { id: "isi-perdesi", name: "Isı Perdesi", description: "Tüm kulelerin soğuması +%40 ama menzili -%10.", axes: ["dps", "economy"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("isi-perdesi", "cooling", 0.4), effect("isi-perdesi", "range", -0.1)] },
  { id: "radyator", name: "Radyatör", description: "Tüm kuleler ne kadar sıcaksa o kadar hızlı soğur: 50 derecede soğuma %50 artar, 100 derecede iki katına çıkar.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["heat:radiator"] },
  { id: "soguk-dus", name: "Soğuk Duş", description: "Kilitlenen kule 30 derece yerine 60 derecede açılır ama soğuması -%7.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("soguk-dus", "cooling", -0.07)], unlocks: ["heat:quickRelease"] },

  // --- Sogumayi baska kollara baglayanlar ---
  // Buraya kadarki isi kartlari kendi iclerinde pazarlik ediyordu: daha cok
  // hasar mi, daha cok soguma mi. Asagidakilerin bedeli baska bir yerde
  // oduniyor -- yavaslatma kurmak, kuleleri yan yana dizmek, enerji hattini
  // ayakta tutmak, mermiyi bilerek tuketmek. Isi boylece ayri bir kaynak
  // olmaktan cikip zaten verilen kararlarin sonucu oluyor.
  { id: "soguk-zincir", name: "Soğuk Zincir", description: "Menzilinde yavaşlatılmış düşman varken kule +%50 hızlı soğur.", axes: ["dps", "cc"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["heat:chillVent"] },
  { id: "isi-degisimi", name: "Isı Değişimi", description: "Bitişik kuleler ısılarını paylaşır: saniyede 8 dereceye kadar sıcak olandan soğuk olana akar.", axes: ["amplify"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["heat:exchange"] },
  { id: "buz-akusu", name: "Buz Aküsü", description: "Enerjisi %70'in üzerinde olan kule +%50 hızlı soğur.", axes: ["dps", "economy"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["heat:chargedCooling"] },
  { id: "namlu-molasi", name: "Namlu Molası", description: "Mühimmatı biten kule 3 kat hızlı soğur.", axes: ["dps", "economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["heat:emptyVent"] },
  // --- Isi ve atis hizi, ikinci tur ---
  // Olcum: kuleler isiyla sinirli, surekli atis `soguma / atis isisi`. Bu
  // kartlar isiyi bir kaynak olarak okuyor: hasara ceviriyor (Isi
  // Donusturucu), freni hizlanmaya ceviriyor (Asiri Hiz, risk: kilit) ya da
  // soguk namluyu bir salvo hakkina ceviriyor (Soguk Salvo). Hepsi "dps":
  // iki oynanabilir operatorun ekseninde. Sabitler `heat-mechanics`te.
  { id: "isi-donusturucu", name: "Isı Dönüştürücü", description: "Her atış, ürettiği ısının her derecesi için +%1,5 hasar verir: ısı hasara dönüşür. Isıyı azaltan eşyalar bu kazancı da azaltır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("isi-donusturucu", "heatToDamage", 0.015)] },
  { id: "asiri-hiz", name: "Aşırı Hız", description: "50 derecenin üstünde ısı freni atış hızını düşürmez; tersine sıcaklıkla artırır: 100 derecede +%50. Kule yine 100 derecede kilitlenir.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("asiri-hiz", "overclock", 0.5)] },
  { id: "soguk-salvo", name: "Soğuk Salvo", description: "0 dereceye kadar soğuyan kulenin sonraki 3 atışı ısı üretmez ve iki kat hızlı gelir.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("soguk-salvo", "coldSalvo", 3)] },
  // Ucuncu tur: atis hizi, soguma ve isi baska bir seye -- hedefin canina,
  // kulenin bos zamanina ve kritige -- baglaniyor. Hicbiri ust turlardaki
  // bir statu buyutmuyor; sabitler `heat-mechanics`te.
  { id: "av-ritmi", name: "Av Ritmi", description: "Tüm kuleler, canı %50'nin altına inmiş bir hedefe ateş ederken atış hızı +%40 kazanır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("av-ritmi", "woundedFireRate", 0.4)] },
  { id: "rolanti-sogutmasi", name: "Rölanti Soğutması", description: "1 saniyedir vuruş yapmayan kulelerin soğuması +%120: dalga aralarında ve hedef beklerken namlu çabuk toparlanır.", axes: ["dps", "economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("rolanti-sogutmasi", "idleCooling", 1.2)] },
  { id: "kritik-tahliye", name: "Kritik Tahliye", description: "Kritik vuruş yapan kule, o vuruşu getiren atışın ısısının %100'ünü geri atar.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("kritik-tahliye", "critVent", 1)] },
  // Menzil turu: menzil duz bir yuzde degil; ayni hedefte kalma suresine,
  // namlunun sicakligina ve kulenin kenarindaki duvarlara baglaniyor.
  // Sabitler ve kosullu toplam tavani `range-mechanics`te.
  { id: "kenetlenme", name: "Kenetlenme", description: "Bir kule aynı hedefe ateş ettiği her saniye +%10 menzil kazanır; en fazla +%40. Hedef değişince sıfırlanır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("kenetlenme", "focusRange", 0.1)] },
  { id: "termal-mercek", name: "Termal Mercek", description: "Kulenin sıcaklığı 50 dereceyi aştıkça menzili artar: her 10 derece +%8, 100 derecede +%40.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("termal-mercek", "heatRange", 0.4)] },
  { id: "siper-gozcusu", name: "Siper Gözcüsü", description: "Kenarına duvar örülmüş kuleler her duvar için +%10 menzil kazanır; en fazla 3 duvar (+%30).", axes: ["barricade", "dps"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("siper-gozcusu", "wallRange", 0.1)] },
  // Menzil turu, ikinci kisim: herkese duz, kucuk bir menzil (katalogda tum
  // kulelere kosulsuz menzil veren tek kart) ve Kenetlenme'nin tersi, bosta
  // bekleyen kuleyi odullendiren pusu.
  { id: "genis-ufuk", name: "Geniş Ufuk", description: "Tüm kulelerin menzili +%16.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("genis-ufuk", "range", 0.16)] },
  { id: "pusu-nobeti", name: "Pusu Nöbeti", description: "3 saniyedir vuruş yapmayan hasar kulelerinin menzili +%40; pusudan sonraki ilk vuruştan sonra 2 saniye daha sürer.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("pusu-nobeti", "ambushRange", 0.4)] },
  // Dayaniklilik turu (`durability-mechanics`): duz "+%X can" degil. Biri
  // canini hayatta kalinan dalgaya, biri yapinin o anki canina, biri
  // oldurucu vurusa bagliyor. Uc karti da her yapi aliyor: duvar ve kaynak
  // binasi da.
  { id: "sertlesen-govde", name: "Sertleşen Gövde", description: "Dalga sonunda ayakta kalan her yapının azami canı +%8 artar; en fazla 8 dalga (+%64). Sayaç yapıya ait ve kart alındıktan sonra işler.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("sertlesen-govde", "veteranHealth", 0.08)] },
  { id: "inatci-siper", name: "İnatçı Siper", description: "Canı %50'nin altına inmiş yapılar %40 daha az hasar alır.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("inatci-siper", "woundedDamageReduction", 0.4)] },
  { id: "son-nefes", name: "Son Nefes", description: "Bir yapıyı yıkacak vuruş, dalga başına yapı başına bir kez, onu 1 canla bırakır; yapı ardından 3 saniye hasar almaz.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("son-nefes", "lastStand", 3)] },
  // Zirh turu (`durability-mechanics`): kartlarda zirh yoktu (yalnizca
  // Percinli Kaplama esyasi). Biri duz, biri canin ust bandina, biri hayatta
  // kalinan dalgaya bagli; Dehset Zirhi tek kulenin zirhini zarla gelen
  // korkuya ceviriyor (zirh buyudukce korku uzuyor).
  { id: "takviye-levhasi", name: "Takviye Levhası", description: "Tüm yapıların zırhı +2: her vuruştan 2 hasar daha düşülür (vuruş en az 1).", axes: ["barricade"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("takviye-levhasi", "armorFlat", 2)] },
  { id: "tam-govde", name: "Tam Gövde", description: "Canı %75 ve üstündeki yapıların zırhı +4; can eşiğin altına inince zırh payı kalkar, onarılınca geri gelir.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("tam-govde", "highHealthArmor", 4)] },
  { id: "katmanli-zirh", name: "Katmanlı Zırh", description: "Dalga sonunda ayakta kalan her yapının zırhı +1 artar; en fazla 5 dalga (+5). Sayaç yapıya ait ve kart alındıktan sonra işler.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("katmanli-zirh", "veteranArmor", 1)] },
  { id: "dehset-zirhi", name: "Dehşet Zırhı", description: "Bir kulenin zırhı +3. Kule her saniye zar atar; 6 gelirse sonraki vuruşu değdiği düşmanları zırh puanı başına 0,25 saniye korkutur (yürümez), en fazla 6 saniye.", axes: ["barricade", "cc"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [effect("dehset-zirhi", "armorFlat", 3, "tower"), effect("dehset-zirhi", "armorFear", 0.25, "tower")] },

  // --- Motor kartlari ---
  // Kulenin motoruna dogrudan stack, durum etkisi, trigger veya saldiri
  // geometrisi ekler. Sunucuda karsilik gelen ozel bir dal yoktur.
  { id: "sabir", name: "Sabır", description: "Aynı hedefe her vuruşta hasar +%6; hedef değişince sıfırlanır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], grants: { stacks: [{ id: "card-sabir", trigger: "sameTarget", stat: "damage", perStack: 0.06, max: 10, resetOn: "targetChange" }] } },
  { id: "isinma-turu", name: "Isınma Turu", description: "Kesintisiz ateş edilen her saniye atış hızı +%3; hedefsiz kalınca sıfırlanır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], grants: { stacks: [{ id: "card-isinma-turu", trigger: "activeSecond", stat: "fireRate", perStack: 0.03, max: 10, resetOn: "noTarget" }] } },
  { id: "zincirleme-buz", name: "Zincirleme Buz", description: "Tüm kulelerin vuruşları 2 saniye %15 yavaşlatır.", axes: ["cc"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], grants: { statusEffects: [{ type: "chill", magnitude: 0.15, durationMs: 2000, stacking: "strongest", effectKey: "card:zincirleme-buz" }] } },
  { id: "kanatan-namlu", name: "Kanatan Namlu", description: "Tüm kulelerin vuruşları 3 saniye boyunca saniyede %1 kanatır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], grants: { statusEffects: [{ type: "bleed", magnitude: 0.01, durationMs: 3000, stacking: "refresh" }] } },
  { id: "delici-cekirdek-plani", name: "Delici Çekirdek", description: "Tek hedef ve hat saldıran kuleler 1 düşman daha deler.", axes: ["dps"], scope: { kind: "tagged", shapes: ["single", "line"] }, stackable: false, rarity: "rare", effects: [], grants: { attack: { pierceCount: 1 } } },
  { id: "ikinci-bicak", name: "İkinci Bıçak", description: "Yörünge kulelerine 1 bıçak ekler, yakıt tüketimi +%40.", axes: ["dps"], scope: { kind: "tagged", shapes: ["orbit"] }, stackable: false, rarity: "rare", effects: [effect("ikinci-bicak", "shotFuelCost", 0.4)], grants: { attack: { bladeCount: 1 } } },
  { id: "genis-koni", name: "Geniş Koni", description: "Koni saldıran kulelerin açısı %50 artar, hasarı -%20 olur.", axes: ["cc"], scope: { kind: "tagged", shapes: ["cone"] }, stackable: false, rarity: "uncommon", effects: [effect("genis-koni", "damage", -0.2)], grants: { attack: { angleMultiplier: 1.5 } } },
  // "Halka saldiran kuleler" kimseye bir sey anlatmiyordu: oyuncu sekil
  // etiketini hicbir yerde gormuyor. Kule paneli ayni sayiyi "Etki alani"
  // diye yaziyor, kart da artik onu soyluyor -- ve kapsam tam olarak o sayiya
  // bakiyor, boylece metin ile davranis ayni cumle.
  { id: "genis-halka", name: "Geniş Halka", description: "Etki alanı olan kulelerin yarıçapı %35 artar, hasarı -%15 olur.", axes: ["dps"], scope: { kind: "tagged", hasAreaRadius: true }, stackable: false, rarity: "uncommon", effects: [effect("genis-halka", "damage", -0.15)], grants: { attack: { radiusMultiplier: 1.35 } } },
  { id: "ofke-nobeti", name: "Öfke Nöbeti", description: "Menzilinden düşman kaçan kule 8 saniye +%80 hasar verir.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], grants: { triggers: [{ event: "escape", effect: "surge", cooldownMs: 6000 }] } },

  // --- Beceri ve ulti ---
  // Karakterin aktif yetenekleri roguelike katmaniyla ilk kez burada kesisiyor.
  { id: "sarj-devresi", name: "Şarj Devresi", description: "Ulti şarj hızı +%25.", axes: ["amplify"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("sarj-devresi", "ultimateCharge", 0.25)] },
  { id: "kisa-devre", name: "Kısa Devre", description: "Beceri bekleme süreleri -%20.", axes: ["amplify"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "uncommon", effects: [effect("kisa-devre", "skillCooldown", -0.2)] },

  // --- Davranis kartlari ---
  // Bunlar sayi buyutmez, kulenin ne yaptigini degistirir. Kurulusun yonunu
  // belirledikleri icin nadirdirler ve cogu tek kuleye baglanir.
  { id: "hava-savunma-kiti", name: "Hava Savunma Kiti", description: "Bir kule hava hedeflerini vurabilir hale gelir ama hava hasarı %40 azalır.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [effect("hava-savunma-kiti", "airDamage", -0.4, "tower")], unlocks: ["canHitAir"] },
  { id: "atesleyici", name: "Ateşleyici", description: "Ateş kuleleri 4 saniye boyunca saniyede %1,5 yakar.", axes: ["dps"], scope: { kind: "tagged", damageTypes: ["fire"] }, stackable: false, rarity: "rare", effects: [], unlocks: ["status:burn"] },
  { id: "buzlu-namlu", name: "Buzlu Namlu", description: "Yavaşlatılmış hedefler kontrol kulelerinden %20 fazla hasar alır.", axes: ["cc"], scope: { kind: "tagged", axes: ["cc"] }, stackable: false, rarity: "rare", effects: [], unlocks: ["status:chill"] },
  { id: "zafer-sarhoslugu", name: "Zafer Sarhoşluğu", description: "Öldürme başına +%3 hasar; dalga içi tavan %45.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["stack:kill"] },
  { id: "kidem-nisani", name: "Kıdem Nişanı", description: "Tamamlanan her dalga için kalıcı hasar +%2.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["stack:wave"] },
  { id: "suru-taktigi", name: "Sürü Taktiği", description: "Bitişik her kule çifti +%8 hasar verir; en fazla 4 çift.", axes: ["amplify"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["adjacencyBonus"] },
  { id: "yalniz-nisanci", name: "Yalnız Nişancı", description: "Komşusuz kuleler +%25 hasar ve +%30 menzil kazanır.", axes: ["amplify"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["isolationBonus"] },
  { id: "yagmaci", name: "Yağmacı", description: "Düşmanlar %20 ihtimalle 4 mühimmat düşürür.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["ammoDrop"] },
  { id: "enkaz-tuzagi", name: "Enkaz Tuzağı", description: "Yıkılan kule 12 saniyelik yavaşlatıcı enkaz bırakır.", axes: ["barricade"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["trigger:debrisOnDeath"] },
  { id: "avci-egitimi", name: "Avcı Eğitimi", description: "En zayıf ve rastgele olmak üzere 2 hedefleme modu açar.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["targeting:weakest", "targeting:random"] },
  { id: "nobet-egitimi", name: "Nöbet Eğitimi", description: "En yakın ve son olmak üzere 2 hedefleme modu açar.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["targeting:closest", "targeting:last"] },

  // --- Nisan ve kritik, ikinci tur ---
  //
  // Ilk turdaki kartlar bu uc stati tek tek buyutuyordu; burada her kart ya
  // bir bedelle geliyor ya da sahadaki baska bir seye baglaniyor. Uc kural:
  //
  // (a) Donus hizi yalnizca nisan alan kulelerde is goruyor, o yuzden donus
  //     kartlari `aims` kapsamiyla geliyor; nisan almayan kuleye ne bonusu ne
  //     cezasi ulasiyor.
  // (b) Isabet yalnizca namlu yonunde ucan mermi ve carpma kulelerinde iska
  //     azaltiyor; obur nisan alan kulelerde yalnizca tetigi geciktiriyor.
  //     Isabet karti o yuzden ikisine birden kapsanmis. Goz Karari isabeti
  //     baska kulelerde de bir seye ceviriyor: kritige.
  // (c) Kritik sansi eksiye cekilebiliyor (isabetin aksine): toplam sifirin
  //     altina dusmuyor ama gercekten azaliyor. Agir Funye bunu bir bahse
  //     ceviriyor -- kritik sansi kurmamis kulede kritigi siliyor.
  { id: "doner-kaide", name: "Döner Kaide", description: "Nişan alan kulelerin dönüş hızı +%45, atış hızı -%5.", axes: ["dps"], scope: { kind: "tagged", aims: true }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("doner-kaide", "turnRate", 0.45), effect("doner-kaide", "fireRate", -0.05)] },
  { id: "nisan-kertigi", name: "Nişan Kertiği", description: "Nişan alan mermi ve çarpma kulelerinin isabeti +%30, dönüş hızı -%15.", axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, stackable: false, rarity: "uncommon", effects: [effect("nisan-kertigi", "accuracy", 0.3), effect("nisan-kertigi", "turnRate", -0.15)] },
  { id: "av-refleksi", name: "Av Refleksi", description: "Nişan alan kuleler düşman öldürdükten sonra 2 saniye boyunca dönüş hızı +%150 kazanır.", axes: ["dps"], scope: { kind: "tagged", aims: true }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["aim:killSnap"] },
  { id: "sicak-tetik", name: "Sıcak Tetik", description: "Tüm kulelerin kritik şansı +%12, ısısı +%7.", axes: ["dps"], scope: { kind: "global" }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("sicak-tetik", "critChance", 0.12), effect("sicak-tetik", "heat", 0.07)] },
  { id: "agir-funye", name: "Ağır Fünye", description: "Tüm kulelerin kritik hasarı +%150, kritik şansı -%5.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("agir-funye", "critDamage", 1.5), effect("agir-funye", "critChance", -0.05)] },
  { id: "ince-uc", name: "İnce Uç", description: "Tek hedefe saldıran kulelerin kritik hasarı +%70.", axes: ["dps"], scope: { kind: "tagged", shapes: ["single"] }, stackable: false, rarity: "uncommon", effects: [effect("ince-uc", "critDamage", 0.7)] },
  { id: "keskin-nisanci-durbunu", name: "Keskin Nişancı Dürbünü", description: "Bir kulenin kritik şansı +%25, menzili +%20, atış hızı -%20.", axes: ["dps"], scope: { kind: "targeted" }, stackable: false, rarity: "rare", effects: [effect("keskin-nisanci-durbunu", "critChance", 0.25, "tower"), effect("keskin-nisanci-durbunu", "range", 0.2, "tower"), effect("keskin-nisanci-durbunu", "fireRate", -0.2, "tower")] },
  { id: "av-izi", name: "Av İzi", description: "İşaretli düşmanlara kritik şansı +%20; kulenin kendi koyduğu takip işareti sayılmaz.", axes: ["dps", "amplify"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["crit:vsMarked"] },
  { id: "goz-karari", name: "Göz Kararı", description: "Her kulede isabet bonusunun her %10'u kritik şansına +%3 ekler.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [], unlocks: ["crit:fromAccuracy"] },
  { id: "gozcu-yuvasi", name: "Gözcü Yuvası", description: "Komşusuz kulelerin kritik şansı +%15.", axes: ["amplify"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["crit:isolated"] },

  // --- Donus hizi, isabet ve mermi hizi, ucuncu tur ---
  //
  // Her eksende iki kart: biri bedelli ve yigilabilir, obru bir kosula bagli
  // ya da daha buyuk bir bedel istiyor. Kapsamlar statin gercekten is
  // gordugu kuleler: donus hizi nisan alan kulelerde, isabet namlu yonunde
  // ucan mermi ve carpma kulelerinde, mermi hizi bir sey firlatan kulelerde
  // (`projectiles`). Bedeller isabetten hic almiyor (eksi isabet bir sey
  // yapmiyor); donus ve mermi hizi bedelleri ise baska eksenlerden geliyor.
  { id: "servo-takviyesi", name: "Servo Takviyesi", description: "Nişan alan kulelerin dönüş hızı +%60, çalışma enerjisi tüketimi +%20.", axes: ["dps"], scope: { kind: "tagged", aims: true }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("servo-takviyesi", "turnRate", 0.6), effect("servo-takviyesi", "operatingEnergyCost", 0.2)] },
  { id: "ongorulu-takip", name: "Öngörülü Takip", description: "Nişan alan kuleler koşucu ve hava hedeflerine dönerken dönüş hızı +%100 kazanır.", axes: ["dps"], scope: { kind: "tagged", aims: true }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["aim:fastTargets"] },
  { id: "titresim-sonumleyici", name: "Titreşim Sönümleyici", description: "Nişan alan mermi ve çarpma kulelerinin isabeti +%25, atış hızı -%5.", axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("titresim-sonumleyici", "accuracy", 0.25), effect("titresim-sonumleyici", "fireRate", -0.05)] },
  { id: "isil-kalibrasyon", name: "Isıl Kalibrasyon", description: "Sıcaklığı 40 derecenin altındaki nişan alan mermi ve çarpma kulelerinin isabeti +%50.", axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["aim:coldAccuracy"] },
  { id: "basincli-hazne", name: "Basınçlı Hazne", description: "Mermi atan kulelerin mermi hızı +%50, ısısı +%5.", axes: ["dps"], scope: { kind: "tagged", projectiles: true }, stackable: true, maxStacks: 2, rarity: "common", effects: [effect("basincli-hazne", "projectileSpeed", 0.5), effect("basincli-hazne", "heat", 0.05)] },
  { id: "hizlandirici-bobin", name: "Hızlandırıcı Bobin", description: "Mermi atan kulelerin mermi hızı +%100, menzili -%8.", axes: ["dps"], scope: { kind: "tagged", projectiles: true }, stackable: false, rarity: "uncommon", effects: [effect("hizlandirici-bobin", "projectileSpeed", 1), effect("hizlandirici-bobin", "range", -0.08)] },

  // --- Altin kazanimi ---
  //
  // Dort kart, dort ayri kol. Oldurme altini zaten en buyuk kaynak (kosunun
  // %90'indan fazlasi) ve tavansiz carpanlari katalogda var; buradakilerin
  // ucu o carpani buyutmuyor, yanina baska bir gelir koyuyor: dalga basina
  // duz bir odenek, temiz dalga primi ve kritik oldurme primi. Duz ve
  // tavanli olduklari icin biriktikce kendini buyuten bir dongu kurmuyorlar.
  // Hepsi oyuncunun kendi kesesine: co-op'ta herkes kendi kartinin karsiligini
  // aliyor, takim arkadasinin payi degismiyor.
  { id: "parali-asker", name: "Paralı Asker", description: "Düşman altını +%100 ama tecrübe kazancı -%20.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("parali-asker", "goldGain", 1), effect("parali-asker", "experienceGain", -0.2)] },
  { id: "muharebe-odenegi", name: "Muharebe Ödeneği", description: "Her dalga sonunda +160 altın.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("muharebe-odenegi", "waveIncome", 160)] },
  { id: "temiz-sicil", name: "Temiz Sicil", description: "Sızıntısız biten her dalga sonunda +360 altın.", axes: ["economy", "barricade"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["gold:cleanWave"] },
  // Ikinci tur altin kartlari: esyalarin bakmadigi olaylar -- dalga sonunda
  // ayakta kalan kuleler, gelistirme, agir hedef ve sureli hasarla gelen
  // olum. Hepsi oyuncunun listesinden okunuyor ve oyuncu basina tavanli.
  { id: "garnizon-maasi", name: "Garnizon Maaşı", description: "Dalga sonunda ayakta olan her hasar veren kulen için +16 altın.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("garnizon-maasi", "garrisonGold", 16)] },
  { id: "terfi-ikramiyesi", name: "Terfi İkramiyesi", description: "Her kule geliştirmende +10 altın.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("terfi-ikramiyesi", "upgradeGold", 10)] },
  { id: "agir-hedef-odulu", name: "Ağır Hedef Ödülü", description: "Öldürdüğün her brute ve kuşatma düşmanı +24 altın verir.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("agir-hedef-odulu", "heavyKillGold", 24)] },
  { id: "yavas-olum-primi", name: "Yavaş Ölüm Primi", description: "Yanma ve kanamanla ölen her düşman +16 altın verir.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("yavas-olum-primi", "statusKillGold", 16)] },
  // Tecrube kartlari: seviye ve isci agaci tecrubeyle ilerliyor, tecrube ise
  // yalnizca oldurmeden geliyordu. Ikisi yuzeysel (duz carpan; biri altindan
  // takasli), ucu derin (dalga sonu ayakta kule ve temiz dalga, gelistirmede
  // geri donen pay). Altin kartlarinin aynasi; oyuncunun kendi kesesine.
  { id: "hizli-ogrenme", name: "Hızlı Öğrenme", description: "Tecrübe kazancı +%20.", axes: ["economy"], scope: { kind: "global" }, stackable: true, maxStacks: 3, rarity: "common", effects: [effect("hizli-ogrenme", "experienceGain", 0.2)] },
  { id: "ogrenci-bursu", name: "Öğrenci Bursu", description: "Tecrübe kazancı +%80 ama düşman altını -%15.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("ogrenci-bursu", "experienceGain", 0.8), effect("ogrenci-bursu", "goldGain", -0.15)] },
  { id: "harp-akademisi", name: "Harp Akademisi", description: "Dalga sonunda ayakta olan her hasar veren kulen için +10 tecrübe.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "common", effects: [effect("harp-akademisi", "garrisonExperience", 10)] },
  { id: "temiz-ders", name: "Temiz Ders", description: "Sızıntısız biten her dalga sonunda +80 tecrübe.", axes: ["economy", "barricade"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [effect("temiz-ders", "cleanWaveExperience", 80)] },
  { id: "tecrube-aktarimi", name: "Tecrübe Aktarımı", description: "Kule geliştirmenin tecrübe bedelinin %20'si geri döner.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "rare", effects: [effect("tecrube-aktarimi", "upgradeExperienceRefund", 0.2)] },
  { id: "kelle-parasi", name: "Kelle Parası", description: "Kritik vuruşla öldürülen her düşman +24 altın verir.", axes: ["economy"], scope: { kind: "global" }, stackable: false, rarity: "uncommon", effects: [], unlocks: ["gold:critKill"] },

  // --- Epik: cevrim kartlari ---
  //
  // Her biri bir statu baska bir stata ceviriyor ve kaynagi kulenin gercek
  // bonusu: kartlar, esyalar, o anki kosullu paylar (Av Refleksi'nin
  // penceresi, Isil Kalibrasyon'un soguk namlusu). Her epik kaynak statindan
  // bir taban bonus veriyor ve cevrim onu da okuyor: kart tek basina +%10
  // civari bir sey yapiyor, yatirimla tavanina buyuyor; tavanlar yatirimin
  // nerede durmasi gerektigini soyluyor.
  //
  // Isabet cevrimi %30'un ustunu okuyor ve her %10'u +%5: kartin kendi +%50'si
  // tek basina +%10 hasar veriyor, tavan (+%50) isabet 1,3'te -- ates konisinin
  // doydugu 1,0'in ustundeki isabet de bosa gitmiyor. Altin cevrimi hasar veriyor,
  // altin degil -- altini buyuten bir altin karti co-op'ta kendini besleyen
  // bir dongu olurdu. Altin kartlari ve esyalari dort katina cikinca altin
  // cevriminin orani dortte birine indi (her %40'i +%3). Sonra altin
  // kartlari yariya indi ve oran yine ikiye katlandi (her %20'si +%3): kartin
  // kendi +%60'i yine +%9 veriyor, tavan +%200 altinda.
  { id: "tork-aktarimi", name: "Tork Aktarımı", description: "Nişan alan kulelerin dönüş hızı +%50. Dönüş hızı bonusunun her %10'u atış hızına +%2 ekler.", axes: ["dps"], scope: { kind: "tagged", aims: true }, stackable: false, rarity: "epic", effects: [effect("tork-aktarimi", "turnRate", 0.5)], conversions: [{ from: "turnRate", to: "fireRate", ratio: 0.2 }] },
  { id: "balistik-hesaplayici", name: "Balistik Hesaplayıcı", description: "Nişan alan mermi ve çarpma kulelerinin isabeti +%50. %30'u aşan isabet bonusunun her %10'u hasara +%5 ekler.", axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, stackable: false, rarity: "epic", effects: [effect("balistik-hesaplayici", "accuracy", 0.5)], conversions: [{ from: "accuracy", to: "damage", threshold: 0.3, ratio: 0.5 }] },
  { id: "kinetik-erim", name: "Kinetik Erim", description: "Mermi atan kulelerin mermi hızı +%50. Mermi hızı bonusunun her %10'u menzile +%4 ekler.", axes: ["dps"], scope: { kind: "tagged", projectiles: true }, stackable: false, rarity: "epic", effects: [effect("kinetik-erim", "projectileSpeed", 0.5)], conversions: [{ from: "projectileSpeed", to: "range", ratio: 0.4 }] },
  // Isi dengesi: atis hizi bonusunun yarisi atis isisini indiriyor. Atis
  // hizi isiya carpip bosa gidiyordu; bu kartla her atis hizi bonusu kendi
  // isi butcesini de getiriyor. Cevrim (`conversions`) degil, stat
  // (`fireRateHeatRelief`): atis hizi Tork Aktarimi'nin cevrim hedefi ve
  // cevrimler zincirlenmiyor. Okunan kulenin gercek atis hizi bonusu (Tork
  // dahil); atis isisi sifirin altina dusmez.
  { id: "termodinamik-denge", name: "Termodinamik Denge", description: "Tüm kulelerin atış hızı +%15. Atış hızı bonusunun her %10'u atış başına ısıyı %5 azaltır.", axes: ["dps"], scope: { kind: "global" }, stackable: false, rarity: "epic", effects: [effect("termodinamik-denge", "fireRate", 0.15), effect("termodinamik-denge", "fireRateHeatRelief", 0.5)] },
  { id: "savas-hazinesi", name: "Savaş Hazinesi", description: "Düşman altını +%60. Düşman altını bonusunun her %20'si tüm kulelerin hasarına +%3 ekler.", axes: ["economy", "dps"], scope: { kind: "global" }, stackable: false, rarity: "epic", effects: [effect("savas-hazinesi", "goldGain", 0.6)], conversions: [{ from: "goldGain", to: "damage", ratio: 0.15 }] },

  // --- Efsanevi: vurus etkileri ---
  //
  // Her biri hasar veren butun kulelere bir etkinin dusuk ihtimalini veriyor
  // (`LEGENDARY_CARD_CHANCE`, temas saniyesi basina); ayni etkinin esyasi tek
  // kuleye iki katini. Ihtimal vurus degil sure basina: kule dusmanla
  // temasta gecen her saniye zar atiyor, tutarsa sonraki vurus etkiyi
  // tasiyor (`legendary` modulu). Sayilar oradaki sabitlerden.
  ...legendaryCards()
];

// Keep archived choices addressable by ID, but never offer a damage type absent
// from the roster. A new tower of that type reactivates the choices automatically.
const towerDamageTypes = new Set(Object.values(towerCatalog).flat().map(tower => tower.damageType));

export function hasAvailableDamageType(scope: CardScope) {
  return scope.kind !== "tagged" || !scope.damageTypes?.length
    || scope.damageTypes.some(type => towerDamageTypes.has(type));
}

const cardsById = new Map(cardCatalog.map((card) => [card.id, card]));

/** Kimlikten kart. Katalog buyudugu ve cozumleme sicak yolda oldugu icin lineer arama degil. */
export function getCardDefinition(cardId: string) {
  return cardsById.get(cardId);
}

/**
 * `id` istege bagli: yalnizca `aims` kapsami ona bakiyor. Kimligi olmayan bir
 * profil nisan alan kule sayilmaz, yani o kapsamdaki kart ona hic uymaz --
 * yanlislikla uyan bir karttan iyidir.
 */
export type CardTowerProfile = Pick<TowerDefinition, "axes" | "hitType" | "damageType" | "resourceProvider" | "aoeRadius"> & { engine?: TowerDefinition["engine"]; id?: string; damage?: number };

/**
 * Kulenin alan yaricapi. `getTowerAttackRadius` ile ayni kural: motor degeri
 * yazmissa o, yoksa eski tanim alani. Ikisinden biri okunmadan birakilirsa
 * kapsam kulelerin bir kismini gormezden gelir.
 */
function getCardTowerAreaRadius(tower: CardTowerProfile) {
  return tower.engine?.attack.radius ?? tower.aoeRadius ?? 0;
}

/**
 * Hedefli kart bu yapiya takilabilir mi.
 *
 * Hedefli kartlarin hepsi savas istatistigi: hasar, atis hizi, isabet,
 * donus hizi, menzil, hedef kilitleme. Hicbiri hic ates etmeyen bir yapida
 * bir sey yapmaz. Duvar secim listesinde durdugu surece oyuncu kartini bir
 * hicligin uzerine harciyor ve bunu ancak is islendikten sonra anliyor --
 * kart kuleye kalici bagli, geri alinmiyor.
 *
 * Olcut "duvar mi" degil "vurusu var mi". Ileride ates etmeyen baska bir
 * yapi eklenirse kural onu da kapsar; kimsenin bu satiri hatirlamasi
 * gerekmez. Kaynak binalari zaten ayni olcutten eleniyor.
 */
export function canTowerHoldTargetedCard(tower: CardTowerProfile) {
  return tower.hitType !== "none" && !tower.resourceProvider;
}

/**
 * Hedefli kartin vurusla calisan statlari: tasiyan kule dusmana gercekten
 * vurmali (`towerDealsDamage`). Dehset Zirhi'nin korkusu dogrudan vurusla
 * geliyor; Sunucu, Izolasyon, Saray Arsivi ve Abarti hic vurmuyor, kart
 * orada yalnizca zirh verip zari bosuna doldururdu.
 */
const TARGETED_HIT_STATS: ReadonlySet<ModifierStat> = new Set<ModifierStat>(["armorFear"]);

/** Hedefli kartin vurus isteyen bir etkisi var mi (`TARGETED_HIT_STATS`). */
export function targetedCardNeedsHits(card: Pick<CardDefinition, "effects">) {
  return card.effects.some((modifier) => TARGETED_HIT_STATS.has(modifier.stat));
}

/**
 * Hedefli kart bu kuleye gidebilir mi: `canTowerHoldTargetedCard` ve vurus
 * isteyen kartta hasar veren kule. Sunucu secimde ve onizlemede, arayuz hedef
 * listesinde ve haritadaki halkada bunu soruyor: biri suzup obur suzmeseydi
 * oyuncu karti secip sonra reddedilirdi.
 */
export function canTargetedCardGoToTower(card: Pick<CardDefinition, "effects">, tower: CardTowerProfile) {
  if (!canTowerHoldTargetedCard(tower)) return false;
  return !targetedCardNeedsHits(card) || towerDealsDamage(tower);
}

/**
 * Kule dusmana hasar veriyor mu: ates eden (`canTowerHoldTargetedCard`) ve
 * hasarsiz bir aura binasi olmayan yapi. Tanimdaki `damage` alani tek basina
 * yetmiyor: Kin Kulesi ve Oluler Bagi tanimda 0 yaziyor ama dalgayla ve
 * infazla gercekten vuruyor ve olduruyor. Hasarsiz olanlar yurutucusu
 * olmayan auralar (Izolasyon, Saray Arsivi, Abarti) ve hic saldirmayan
 * Sunucu (`towerNeverAttacks`). Hasari bilinmeyen profil, aura ise hasarsiz
 * sayilir.
 */
export function towerDealsDamage(tower: CardTowerProfile) {
  if (!canTowerHoldTargetedCard(tower) || towerNeverAttacks(tower)) return false;
  return tower.hitType !== "aura" || (tower.damage ?? 0) > 0 || !!tower.engine?.attack.executor;
}

export function cardAppliesToTower(card: CardDefinition, tower: CardTowerProfile) {
  if (tower.resourceProvider) return false;
  if (card.scope.kind !== "tagged") return true;
  const { axes, hitTypes, damageTypes, shapes, ammoTypes, hasAreaRadius, aims, projectiles, alongFacing, combat, boundedRange } = card.scope;
  return (!axes?.length || axes.some((axis) => tower.axes?.includes(axis)))
    && (!hitTypes?.length || (!!tower.hitType && hitTypes.includes(tower.hitType)))
    && (!damageTypes?.length || (!!tower.damageType && damageTypes.includes(tower.damageType)))
    && (!shapes?.length || (!!tower.engine?.attack.shape && shapes.includes(tower.engine.attack.shape)))
    && (!ammoTypes?.length || (!!tower.engine?.resources.ammoType && ammoTypes.includes(tower.engine.resources.ammoType)))
    && (!hasAreaRadius || getCardTowerAreaRadius(tower) > 0)
    && (!aims || (!!tower.id && towerAims(tower.id)))
    && (!projectiles || towerFiresProjectiles(tower))
    && (!alongFacing || towerFiresAlongFacing(tower))
    && (!combat || towerDealsDamage(tower))
    && (!boundedRange || towerHasBoundedRange(tower));
}

/**
 * Oyuncunun destesindeki bir kart bu kuleye isliyor mu.
 *
 * Hedefli kart desteden sayilmaz: kuleye bagli ve kulenin kendi listesinden
 * okunuyor. Genel kart her yapiya isler -- kaynak binasina da, cunku sunucu
 * genel kartin modifier ve motor eklerini kapsama bakmadan dagitiyor.
 * Etiketli kart yalnizca uyan kuleye isler. Sunucunun modifier ve motor
 * cozumlemesi bu kurali okuyor. Arayuzun "bu kuleye etki edenler" listesi
 * ise ustune bir suzgec daha koyan `cardReachesTower`'i okuyor: kural bir
 * karti isletip kulede hicbir sey degistirmiyorsa (duvarda hasar karti)
 * liste onu gostermez, ama isleyen bir karti da hicbir zaman saklamaz.
 */
export function ownedCardAppliesToTower(card: CardDefinition, tower: CardTowerProfile) {
  if (card.scope.kind === "targeted") return false;
  return card.scope.kind === "global" || cardAppliesToTower(card, tower);
}

/**
 * Kartin etkileri nereye dokunuyor.
 *
 * Kapsam "kart hangi yapiya isler" sorusunu cevapliyor, bu ise "isledigi
 * yapida bir sey degistirir mi" sorusunu. Ikisi ayri: genel kart her yapiya
 * isliyor ama "Dusman altini +%15" hicbir kulede bir sey degistirmiyor,
 * "Hasar +%25" de ates etmeyen duvarda. Kart secimi "N kulene etki eder"
 * derken bu ayrimi yapmasaydi ekonomi kartina kule sayisi, hasar kartina
 * duvar sayisi yazardi.
 *
 * - `none`: kuleye dokunan etkisi yok (altin, isci, beceri, fiyatlar).
 * - `combat`: yalnizca vurusu olan kulede bir sey yapiyor.
 * - `structure`: ates etmeyen yapida da bir sey yapiyor (can, enkaz).
 */
export type CardTowerReach = "none" | "combat" | "structure";

/**
 * Tam kayit bilerek: yeni bir stat eklendiginde derleyici burada bir karar
 * istiyor. Varsayilan olsaydi yeni bir ekonomi stati sessizce "kuleye etki
 * eder" sayilir ve secim ekrani yine yanlis sayi yazardi.
 */
const MODIFIER_STAT_REACH: Record<ModifierStat, CardTowerReach> = {
  damage: "combat", fireRate: "combat", range: "combat", heat: "combat", cooling: "combat",
  ammoCost: "combat", energyCost: "combat", shotFuelCost: "combat", operatingEnergyCost: "combat",
  critChance: "combat", critDamage: "combat", accuracy: "combat", turnRate: "combat", projectileSpeed: "combat",
  markAmplification: "combat", armorBreak: "combat", statusDuration: "combat", statusMagnitude: "combat",
  ammoEmptyDamage: "combat", targetLockMs: "combat", performanceCost: "combat",
  airDamage: "combat", damageVsShielded: "combat", damageVsBrute: "combat", damageVsGrunt: "combat",
  damageVsRunner: "combat", damageVsShooter: "combat", damageVsSiege: "combat",
  resistancePierce: "combat", weaknessBonus: "combat",
  // Can her yapida var; uretim ise ates etmeyen kaynak binasinin isi.
  towerHealth: "structure", resourceProduction: "structure", ammoProduction: "structure",
  // Oyuncunun hesabina isleyenler. Onarim ve satis bedeli kule basina
  // cozuluyor ama kulenin yaptigi hicbir seyi degistirmiyor, yalnizca
  // oyuncunun odedigi altini.
  goldGain: "none", towerCapacity: "none", experienceGain: "none", repairCost: "none", sellRefund: "none",
  workerGatherSpeed: "none", workerSpeed: "none", workerCapacity: "none", workerHealth: "none", workerRepairRate: "none",
  workerHireCost: "none", shopRerollCost: "none", ultimateDamage: "none", ultimateCharge: "none", skillCooldown: "none",
  waveIncome: "none",
  accuracyVsAir: "combat", projectileSpeedIsolated: "combat",
  // Altin primleri kulenin yaptigi bir seyi degistirmiyor, yalnizca oyuncunun altinini.
  championGold: "none", airKillGold: "none", damageGold: "none", multiKillGold: "none", overkillGold: "none",
  garrisonGold: "none", upgradeGold: "none", heavyKillGold: "none", statusKillGold: "none",
  garrisonExperience: "none", cleanWaveExperience: "none", upgradeExperienceRefund: "none", damageExperience: "none", eliteKillExperience: "none",
  hotKillGold: "none", slowedKillGold: "none", deliveryGold: "none", longRangeKillGold: "none",
  // Isi, atis hizi ve nisan, ikinci tur: hepsi kulenin vurusuna ya da isisine
  // isliyor. Bitisik kulelerin sogumasi ve isi aktarimi ates etmeyen bir
  // yapiya takilsa da komsusunda is goruyor; erisimi o yuzden yapi.
  leadTargeting: "combat", damageVsFast: "combat", retargetDamage: "combat", critSplash: "combat",
  farCritChance: "combat", hitSplash: "combat", slowBleed: "combat", slowVulnerability: "combat",
  coolingFlat: "combat", brakeCooling: "combat", ventHeat: "combat", killCooling: "combat",
  neighborCooling: "structure", heatBleed: "combat", fireRateHeatRelief: "combat",
  coldFireRate: "combat", trackRhythm: "combat", brakeDamage: "combat", overclock: "combat",
  coldSalvo: "combat", restartShots: "combat", heatToDamage: "combat", heatShock: "combat",
  // Atis hizi, soguma ve isi, ucuncu tur; efsanevi vurus etkileri. Hepsi
  // kulenin vurusuna ya da isisine isliyor.
  woundedFireRate: "combat", idleCooling: "combat", critVent: "combat",
  crowdFireRate: "combat", lockCooling: "combat", chilledHeatRelief: "combat",
  chainChance: "combat", blastChance: "combat", freezeChance: "combat", executeChance: "combat",
  shatterChance: "combat", chronoChance: "combat", linkChance: "combat", gravityChance: "combat",
  // Menzil turu: hepsi kulenin menziline isliyor. Gozcu Diregi ates etmeyen
  // bir yapiya takilsa da komsusunda is goruyor (Rezonans Odasi gibi).
  focusRange: "combat", heatRange: "combat", wallRange: "combat", rangeFlat: "combat", killRange: "combat",
  neighborRange: "structure",
  killRangeLong: "combat", ambushRange: "combat",
  // Dayaniklilik turu: hepsi yapinin canina ya da aldigi hasara isliyor;
  // duvarda ve kaynak binasinda da.
  veteranHealth: "structure", woundedDamageReduction: "structure", lastStand: "structure",
  damageShare: "structure", idleRegen: "structure", armorFlat: "structure",
  // Zirh turu: zirh her yapida (duvar ve kaynak binasi dahil); korkutma
  // kulenin vurusuyla, menzil payi kulenin menziliyle geliyor.
  highHealthArmor: "structure", veteranArmor: "structure", woundedArmor: "structure",
  armorFear: "combat", healthRange: "combat"
};

/**
 * Kilitlerin neredeyse hepsi kulenin davranisini degistiriyor, o yuzden
 * varsayilan `combat` ve burada yalnizca istisnalar duruyor: sunucunun
 * oyuncu uzerinden okudugu kilitler (`playerHasUnlock`) ve yikilan her
 * yapida -- duvarda da -- calisan enkaz.
 */
const UNLOCK_REACH: Partial<Record<Unlock, CardTowerReach>> = {
  goldInterest: "none",
  nexusShield: "none",
  "nexus:mend": "none",
  "card:wideSearch": "none",
  // Ikisi de oyuncunun kesesine isliyor: kulenin yaptigi hicbir seyi
  // degistirmiyorlar. Kritik oldurme kilidi kuleden okunuyor (oldurenin
  // kulesi), ama "N kulene etki eder" bir altin kartina yanlis olurdu.
  "gold:cleanWave": "none",
  "gold:critKill": "none",
  "trigger:debrisOnDeath": "structure"
};

const CARD_REACH_RANK: Record<CardTowerReach, number> = { none: 0, combat: 1, structure: 2 };

/**
 * Kartin en genis erisimi. Cani da hasari da degistiren bir kart duvara
 * da dokunuyor, yani en genis etki kazaniyor. Motor ekleri (stack, aura,
 * durum, saldiri geometrisi) vurus uzerinden calistigi icin `combat`.
 */
export function getCardTowerReach(card: CardDefinition): CardTowerReach {
  let reach: CardTowerReach = card.grants ? "combat" : "none";
  const widen = (next: CardTowerReach) => {
    if (CARD_REACH_RANK[next] > CARD_REACH_RANK[reach]) reach = next;
  };
  for (const modifier of card.effects) widen(MODIFIER_STAT_REACH[modifier.stat]);
  for (const unlock of card.unlocks ?? []) widen(UNLOCK_REACH[unlock] ?? "combat");
  // Cevrimin erisimi hedef statininki: kaynak yalnizca okunuyor.
  for (const conversion of card.conversions ?? []) widen(MODIFIER_STAT_REACH[conversion.to]);
  return reach;
}

/**
 * Oyuncunun destesindeki genel ya da etiketli kart bu yapida bir sey
 * degistiriyor mu.
 *
 * Temel `ownedCardAppliesToTower` -- sunucunun modifier ve motor eklerini
 * dagittigi kural -- ve ustune tek bir suzgec: yalnizca vurusu olan kulede
 * is goren kart, vurusu olmayan yapiyi saymaz. "Vurusu var mi" olcutu hedefli
 * kartlarinkiyle ayni (`canTowerHoldTargetedCard`). Yani bu fonksiyon kuralin
 * isletmedigi bir yapiyi hicbir zaman saymaz; yalnizca kuralin isletip
 * hicbir sey degistirmedigi yapiyi eler.
 *
 * Kart secim ekraninin "N kulene etki eder" satiri ve sunucunun secimden
 * sonra parlattigi kule listesi buradan okuyor; ayri yazilsalar ekran bir
 * sayi soyleyip baska sayida kule parlatirdi. Hedefli kart burada false:
 * hangi kuleye gidecegini oyuncu seciyor.
 */
export function cardReachesTower(card: CardDefinition, tower: CardTowerProfile) {
  if (!ownedCardAppliesToTower(card, tower)) return false;
  const reach = getCardTowerReach(card);
  return reach === "structure" || (reach === "combat" && canTowerHoldTargetedCard(tower));
}

/**
 * Oyuncunun esyalarindan gelen kilitler: kuresel esyalarinki (oyuncunun
 * kendisine ait kilitler) ve her kulenin takili esyalari ile hedefli
 * kartlarininki. `shop` modulu doldurur (`getOwnedItemUnlocks`); burada
 * yalnizca sekli duruyor, cunku `shop` bu modulu iceri aliyor.
 */
export type CardDrawOwnedUnlocks = {
  global: ReadonlySet<Unlock>;
  towers: ReadonlyArray<{ tower: CardTowerProfile; unlocks: ReadonlySet<Unlock> }>;
};

/**
 * Kartin kilidi oyuncunun esyalarindan zaten geliyor mu: magazanin "zaten
 * acik" kuralinin karttaki karsiligi (`isShopItemAlreadyUnlocked`).
 *
 * Kuresel esyanin actigi kilit (Sigorta Policesi) her yerde acik. Kuleye
 * bagli kilit ancak kartin isleyecegi **her** ates eden kulede aciksa kart
 * bir sey eklemiyor: Kelle Defteri tek kuledeyken Kelle Parasi otekilere
 * hala bir sey veriyor. Hedefli kart sayilmiyor; hangi kuleye gidecegini
 * oyuncu seciyor.
 */
export function isCardUnlockAlreadyOwned(card: CardDefinition, owned: CardDrawOwnedUnlocks) {
  const unlocks = card.unlocks ?? [];
  if (unlocks.length === 0 || card.scope.kind === "targeted") return false;
  const covered = (set: ReadonlySet<Unlock>) => unlocks.every((unlock) => set.has(unlock));
  if (covered(owned.global)) return true;
  const eligible = owned.towers.filter(({ tower }) => ownedCardAppliesToTower(card, tower) && canTowerHoldTargetedCard(tower));
  return eligible.length > 0 && eligible.every(({ unlocks: towerUnlocks }) => covered(towerUnlocks));
}

/**
 * Epik cevrim kartinin kaynagi kurulusta var mi: cekilis agirligi icin.
 *
 * `player` oyuncunun kendi listesindeki bonus (altin gibi oyuncu statlari),
 * `towers` her kulenin kart ve esya bonusu. Kosullu paylar bilerek yok:
 * cekilis aninda (dalga sonu) gecici bir pencereye bakmak zari oynatirdi.
 */
export type CardDrawSourceBonuses = {
  player: (stat: ModifierStat) => number;
  towers: ReadonlyArray<{ tower: CardTowerProfile; bonus: (stat: ModifierStat) => number }>;
};

/**
 * Esikli cevrim (Balistik Hesaplayici, %30 ustu) icin kurulusa yatirimin
 * basladigini soyleyen pay: esigin yarisi. Bugunku epikler kendi kaynak
 * bonusunu tasidigi icin hep hazir; kural bonus tasimayan bir cevrim karti
 * icin duruyor.
 */
export const CONVERSION_READY_THRESHOLD_FRACTION = 0.5;

function getCardEffectAdd(card: CardDefinition, stat: ModifierStat) {
  return card.effects.reduce((sum, modifier) => (modifier.stat === stat ? sum + modifier.add : sum), 0);
}

/**
 * Cevrim kartinin kaynagi en az bir yerde pozitif mi. Cevrimi olmayan kart
 * her zaman hazir. Genel kart oyuncunun kendi bonusuna da bakiyor (Savas
 * Hazinesi: oyuncunun herhangi bir altin bonusu).
 */
export function isConversionCardReady(card: CardDefinition, sources: CardDrawSourceBonuses) {
  const conversions = card.conversions ?? [];
  if (conversions.length === 0) return true;
  return conversions.some((conversion) => {
    const minimum = (conversion.threshold ?? 0) * CONVERSION_READY_THRESHOLD_FRACTION;
    // Epikler artik kendi kaynak statini da veriyor (Tork Aktarimi +%50 donus):
    // bos kurulusta da isliyorlar, yani kendi bonusu yeterliyse hazir.
    if (getCardEffectAdd(card, conversion.from) > minimum) return true;
    if (card.scope.kind === "global" && sources.player(conversion.from) > minimum) return true;
    return sources.towers.some(({ tower, bonus }) => ownedCardAppliesToTower(card, tower) && bonus(conversion.from) > minimum);
  });
}

/**
 * `marksAvailable`: takimda dusmani isaretleyebilecek bir kaynak var mi.
 * Isaret dusmanin uzerinde durdugu ve kimin kulesi vurursa vursun isledigi
 * icin bunu kule listesi degil sunucu bilir. Verilmezse bilinmiyor sayilir ve
 * cekilis eskisi gibi davranir.
 */
/*
 * `sourceBonuses` verilirse kaynagi kurulusta olmayan Epik kart olu agirlik
 * alir (`isConversionCardReady`); `ownedUnlocks` verilirse kilidi
 * esyalardan zaten gelen kart (`isCardUnlockAlreadyOwned`). Ikisi de
 * verilmezse kural uygulanmiyor (eski cagiranlar, simulator).
 */
/*
 * `excludeCardIds` (kart yenileme): az once gosterilen kartlar once disarida
 * kaliyor; havuz eli dolduramazsa eksik kalan yer onlardan, ayni kurallarla.
 */
export function drawCards(options: { count?: number; preferredAxes: TowerAxis[]; towers: CardTowerProfile[]; ownedCardIds: string[]; marksAvailable?: boolean; sourceBonuses?: CardDrawSourceBonuses; ownedUnlocks?: CardDrawOwnedUnlocks; random?: () => number; excludeCardIds?: readonly string[] }) {
  const count = options.count ?? 3;
  const random = options.random ?? Math.random;
  const ownedCounts = new Map<string, number>();
  for (const id of options.ownedCardIds) ownedCounts.set(id, (ownedCounts.get(id) ?? 0) + 1);
  const available = cardCatalog.filter((card) => hasAvailableDamageType(card.scope)
    && (card.stackable ? (ownedCounts.get(card.id) ?? 0) < (card.maxStacks ?? Infinity) : !ownedCounts.has(card.id)));
  const excluded = new Set(options.excludeCardIds ?? []);
  const pool = excluded.size > 0 ? available.filter((card) => !excluded.has(card.id)) : available;
  const reserve = excluded.size > 0 ? available.filter((card) => excluded.has(card.id)) : [];
  const result: CardDefinition[] = [];
  while (result.length < count && (pool.length > 0 || reserve.length > 0)) {
    if (pool.length === 0) pool.push(...reserve.splice(0));
    const weights = pool.map((card) => {
      const axisWeight = card.axes.some((axis) => options.preferredAxes.slice(0, 2).includes(axis)) ? 2 : 1;
      const deadWeight = (card.scope.kind === "tagged" && !options.towers.some((tower) => cardAppliesToTower(card, tower)))
        || (card.scope.kind === "targeted" && targetedCardNeedsHits(card) && !options.towers.some((tower) => canTargetedCardGoToTower(card, tower)))
        || (options.marksAvailable === false && isMarkOnlyChoice(card))
        || (options.sourceBonuses !== undefined && !isConversionCardReady(card, options.sourceBonuses))
        || (options.ownedUnlocks !== undefined && isCardUnlockAlreadyOwned(card, options.ownedUnlocks)) ? 0.15 : 1;
      return axisWeight * deadWeight * CARD_RARITY_WEIGHT[getCardRarity(card)];
    });
    let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
    let index = 0;
    for (; index < weights.length - 1; index += 1) {
      roll -= weights[index];
      if (roll < 0) break;
    }
    result.push(pool[index]);
    pool.splice(index, 1);
  }
  return result;
}

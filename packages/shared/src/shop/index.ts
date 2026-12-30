import type { CardDrawOwnedUnlocks, CardScope, CardTowerProfile, Unlock } from "../cards/index.js";
import { NEW_KIND_OFFER_WEIGHT, describeLegendaryEffect, getCardDefinition, hasAvailableDamageType, isWaveEndOnlyChoice, ownedCardAppliesToTower } from "../cards/index.js";
import { LEGENDARY_CHANCE_STATS, LEGENDARY_EFFECTS, LEGENDARY_ITEM_CHANCE, type LegendaryEffect } from "../legendary/index.js";
import { isMarkOnlyChoice } from "../marks/index.js";
import { getShopItemTowerMismatch, isShopItemUsefulOnTower, type ShopItemNeed } from "./compatibility.js";
import { FINAL_WAVE } from "../balance/index.js";
import type { TowerAxis } from "../characters/common/types.js";
import type { TowerGrant } from "../grants/index.js";
import type { Modifier, StatConversion } from "../modifiers/index.js";
import { CRIT_HASTE_MS, HIT_BLAST_RADIUS_CELLS, KILL_GROWTH_KILLS_PER_STEP, KILL_GROWTH_MAX_STEPS } from "../hit-mechanics/index.js";
import {
  ABSOLUTE_ZERO_FREEZE_MS, ENDLESS_BELT_COOLDOWN_MS, LAST_MAGAZINE_BURST_MS, LAST_MAGAZINE_SILENCE_MS, MISS_ACCURACY_MAX_STACKS,
  MISS_GRUDGE_MAX_STACKS, STICKY_CHARGE_FUSE_MS, VENGEANCE_HITS
} from "../item-mechanics/index.js";

export type ShopItemCategory = "power" | "class" | "utility" | "map";

/**
 * Esya nadirligi. Esyalarin cogu nadirliksiz ve vitrine esit agirlikla
 * giriyor; bu hic degismedi. Yalnizca efsanevi esyalar (vurus etkileri,
 * `legendary` modulu) isaretli: vitrinde `SHOP_LEGENDARY_OFFER_WEIGHT`
 * agirligiyla seyrek cikiyorlar ve pahalilar.
 */
export type ShopItemRarity = "legendary";

/** Efsanevi esyanin vitrin agirligi; nadirliksiz esyalarinki 1. */
export const SHOP_LEGENDARY_OFFER_WEIGHT = 0.12;

/** Esyanin vitrin agirligi carpani (eksen ve olu agirlik oncesi). */
export function getShopItemOfferWeight(item: Pick<ShopItem, "rarity" | "offerWeight">) {
  return (item.rarity === "legendary" ? SHOP_LEGENDARY_OFFER_WEIGHT : 1) * (item.offerWeight ?? 1);
}

/**
 * Bu katalogdaki her esya alinirken tek bir kuleye takilir (envanter yok,
 * 2026-12-22). Butun takima, isciye, nexusa ya da haritaya isleyenler
 * kart (`cards` modulu).
 *
 * Etki ve fiyatlar 2026-12-30'da 1,5 katina cikti (sahibin istegi). Yuzdeler
 * 5'in katina, hasar/zirh/can tam sayiya yuvarlandi; bedel olan kisimlar
 * (atis hizi -%10, onarim +%25...) buyumedi. Kartla ortak kilitlerde esyanin
 * payi `ITEM_UNLOCK_POWER` ile buyuyor, kart eski gucunde.
 */

/** Sokulemeyen esyalar icin tavan: her takma gercek bir taahhut olsun. */
export const MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER = 10;

/** Kilitler kartlarla ortak; tanim `cards` modulunde duruyor. */
export type ShopUnlock = Unlock;

export type ShopItem = {
  id: string;
  name: string;
  description: string;
  category: ShopItemCategory;
  price: number;
  axes: TowerAxis[];
  scope: CardScope;
  repeatable: boolean;
  maxStacks?: number;
  priceGrowth?: number;
  effects: Modifier[];
  unlocks?: ShopUnlock[];
  /** Kartlarla ayni motor dilbilgisi; takildigi kulenin motoruna eklenir. */
  grants?: TowerGrant;
  /** Yalnizca efsanevi esyalarda yazili; bkz. `ShopItemRarity`. */
  rarity?: ShopItemRarity;
  /** Vitrin agirligi katsayisi; yazilmazsa 1. Yeni esya turleri `NEW_KIND_OFFER_WEIGHT`. */
  offerWeight?: number;
  /**
   * Takildigi kulede bir statin bonusunu baska bir stata ceviren esyalar
   * (Epik kartlarin `conversions`i ile ayni kural: kaynak cevrimlerden once
   * okunuyor, zincir ve geri besleme yok). Sunucu ciktiyi `shop:<kimlik>`
   * kaynagiyla yaziyor.
   */
  conversions?: StatConversion[];
};

export type ShopState = {
  ownedItemIds: string[];
  offers: string[];
  rerolls: number;
};

/** Vitrinde ayni anda en fazla bu kadar esya (sahibin karari, 2026-12-22). */
export const SHOP_OFFER_COUNT = 3;
/**
 * Kan Bankasi: takili her kopya dalga basinda nexustan bu kadar can aliyor.
 * Odeme nexusu oldurecek ya da 1'in altina indirecekse kopya o dalga
 * odenmiyor ve bonusu da islemiyor -- esya kendi takimini oldurmuyor.
 */
export const BLOOD_BANK_NEXUS_COST = 10;
export const SHOP_REROLL_BASE_PRICE = 40;
export const SHOP_REROLL_PRICE_STEP = 20;
export const DEFAULT_SHOP_PRICE_GROWTH = 1.6;

/**
 * Esya bu kuleye takilabilir mi: kapsam ve esyanin istedigi kule yetenegi
 * (`isShopItemUsefulOnTower`). Fiyat, vitrin, takma ve onay sayaci hep
 * buradan geciyor, yani "takilabilir" her yerde ayni sey.
 */
export function shopItemAppliesToTower(item: ShopItem, tower: CardTowerProfile) {
  return isShopItemUsefulOnTower(item, tower);
}

/**
 * Esyanin bu kuleye yazdigi modifierlar.
 *
 * Ucaksavar Kiti'nin iki yuzu var: havayi vurmayan kuleye hava atisini
 * acar ve hava hasarini yariya indirir; havayi zaten vuran kulede atis
 * acmanin bir anlami yok, orada ceza yerine hava hasarina ayni buyuklukte
 * bir bonus veriyor. Takma, onizleme ve yaratici modun yeniden kurulumu
 * etkileri buradan okuyor.
 */
export function getShopItemTowerEffects(item: ShopItem, tower: CardTowerProfile): Modifier[] {
  if (item.unlocks?.includes("canHitAir") && tower.engine?.canHitAir) {
    return item.effects.map((modifier) => modifier.stat === "airDamage" ? { ...modifier, add: Math.abs(modifier.add) } : modifier);
  }
  return item.effects;
}

export function getShopItemCount(ownedItemIds: readonly string[], itemId: string) {
  return ownedItemIds.reduce((count, id) => count + Number(id === itemId), 0);
}

/**
 * Kule esyasi icin bakilan yuk: oyuncunun kuleleri, takili esyalariyla.
 * Envanter yok, alinan esya hemen bir kuleye takiliyor. Kule esyalarinin
 * sinirlari kule basina; ayni tipten ikinci kule ilkinin doldurdugu esyayi
 * yine alabilir.
 */
export type ShopItemLoadout = {
  towers: ReadonlyArray<{ definition: CardTowerProfile; equippedItemIds: readonly string[] }>;
};

/** Bir kulede ayni esyadan en fazla kac tane: tek seferlik 1, yiginli `maxStacks`. */
export function getShopItemTowerLimit(item: ShopItem) {
  return item.repeatable ? item.maxStacks ?? Infinity : 1;
}

/** Ayni kuleye birlikte takilamayan esya ciftleri. */
const EXCLUSIVE_SHOP_ITEMS: Readonly<Record<string, string>> = {
  // Ayni oldurme sayacinin iki tavani: biri kisa ve hizli, obur uzun ve yavas.
  "atis-haritasi": "av-kayit-defteri",
  "av-kayit-defteri": "atis-haritasi",
  // Menzil <-> mermi hizi cevrimleri: ayni kulede ikisi birbirini besler gibi
  // gorunurdu (kaynaklar cevrimden once okundugu icin beslemiyor, ama oyuncu
  // icin anlamsiz bir dongu); sahibin karari, birlikte takilmiyorlar.
  "erim-pompasi": "kinetik-uzatici",
  "kinetik-uzatici": "erim-pompasi"
};

export function getExclusiveShopItemId(itemId: string): string | undefined {
  return EXCLUSIVE_SHOP_ITEMS[itemId];
}

/** Bu kuleye bu esyadan daha kac tane takilabilir (uyumluluk haric). Birlesik esya parcalarinin yerine sayiliyor, yuvasi tek. */
function getTowerFreeCopies(item: ShopItem, equippedItemIds: readonly string[]) {
  const contained = expandFusedItems(equippedItemIds);
  const rival = getExclusiveShopItemId(item.id);
  if (rival && contained.includes(rival)) return 0;
  return Math.max(0, Math.min(
    getShopItemTowerLimit(item) - getShopItemCount(contained, item.id),
    MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER - equippedItemIds.length
  ));
}

/**
 * Kule esyasinin fiyatinda sayilan adet: esyayi daha alabilecek uyumlu
 * kuleler arasinda en az kopya tasiyaninki. Yeni bir kule ilk kopyayi taban
 * fiyattan aliyor.
 */
function getTowerItemPriceCount(item: ShopItem, loadout: ShopItemLoadout) {
  const open = loadout.towers
    .filter((tower) => shopItemAppliesToTower(item, tower.definition) && getTowerFreeCopies(item, tower.equippedItemIds) > 0)
    .map((tower) => getShopItemCount(expandFusedItems(tower.equippedItemIds), item.id));
  return open.length > 0 ? Math.min(...open) : 0;
}

/**
 * Esyanin fiyati. `loadout` ile kule basina sayilir (`getTowerItemPriceCount`);
 * `loadout` verilmezse `ownedItemIds` tek bir kulenin yuku gibi okunur.
 */
// Wave one uses catalogue prices. Round only after stacking and discounts,
// ignoring floating-point noise at whole-gold boundaries (100 * 1.1).
export function wavePrice(amount: number, wave: number) {
  const price = amount * 1.1 ** Math.max(0, wave - 1);
  return Math.ceil(price - price * Number.EPSILON * 4);
}

export function getShopItemPrice(item: ShopItem, ownedItemIds: readonly string[], loadout?: ShopItemLoadout, wave = 1) {
  const count = loadout
    ? getTowerItemPriceCount(item, loadout)
    : getShopItemCount(ownedItemIds, item.id);
  return wavePrice(item.price * (item.priceGrowth ?? DEFAULT_SHOP_PRICE_GROWTH) ** count, wave);
}

export function getShopRerollPrice(rerolls: number, wave = 1, costMultiplier = 1) {
  const base = SHOP_REROLL_BASE_PRICE + Math.max(0, rerolls) * SHOP_REROLL_PRICE_STEP;
  return wavePrice(base * costMultiplier, wave);
}

/**
 * Esya vitrine cikabilir mi.
 *
 * Sinirlar kule basina: `loadout` verilirse esya, uyumlu kulelerdeki bos
 * hak (tek seferlikse 1, yiginliysa `maxStacks`, 10'lu yuva tavani ve ayni
 * kuledeki karsit esya dahil) varsa sunulur. Uyumlu kule henuz yoksa
 * sunulmaya devam eder, ama satin alinamaz (`buyShopItem`). `loadout`
 * verilmezse `ownedItemIds` tek bir kulenin yuku gibi okunur.
 */
export function isShopItemAvailable(item: ShopItem, ownedItemIds: readonly string[], loadout?: ShopItemLoadout) {
  if (!hasAvailableDamageType(item.scope)) return false;
  if (loadout) {
    const compatible = loadout.towers.filter((tower) => shopItemAppliesToTower(item, tower.definition));
    if (compatible.length === 0) return true;
    return compatible.some((tower) => getTowerFreeCopies(item, tower.equippedItemIds) > 0);
  }
  const count = getShopItemCount(ownedItemIds, item.id);
  if (!item.repeatable && count > 0) return false;
  if (count >= (item.maxStacks ?? Infinity)) return false;
  const rival = getExclusiveShopItemId(item.id);
  if (rival && ownedItemIds.includes(rival)) return false;
  return true;
}

const trCells = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");
const effect = (id: string, stat: Modifier["stat"], add: number): Modifier => ({ source: `shop:${id}`, scope: "tower", stat, add });
const defineItem = (id: string, name: string, description: string, category: ShopItemCategory, price: number, options: Partial<Omit<ShopItem, "id" | "name" | "description" | "category" | "price">> = {}): ShopItem => ({
  id,
  name,
  description,
  category,
  price,
  axes: [],
  scope: { kind: "global" },
  repeatable: false,
  effects: [],
  ...options
});

/**
 * Tek Goz'un kilidi menzile bakmiyor; dalgasi menzilde biten (Kin Kulesi, onu
 * kopyalayan Taht) ve hedef secmeyen (archer-4) kulede bosa giderdi.
 */
const SINGLE_EYE_EXCLUDED_TOWER_IDS = ["zeynep-3", "zeynep-6", "archer-4"] as const;

/**
 * Gizli birlesenler (sahibin karari, 2026-12-26): ayni kulede bulusan iki
 * esya tek bir esyaya donusuyor. Eski etkiler duruyor, bir yuva bosaliyor ve
 * uzerine yeni bir etki geliyor. Oyun tarifi soylemiyor; oyuncu bulunca
 * goruyor. Sonuc `fusedItemCatalog`da: magazada cikmiyor, arsivde yok.
 */
export const SHOP_FUSIONS: ReadonlyArray<{ parts: readonly [string, string]; result: string; excludedTowerIds?: readonly string[] }> = [
  { parts: ["buz-ignesi", "kriyo-kovan"], result: "mutlak-sifir" },
  { parts: ["kilit-mercegi", "takinti"], result: "tek-goz", excludedTowerIds: SINGLE_EYE_EXCLUDED_TOWER_IDS },
  { parts: ["dikenli-zirh", "reaktif-zirh"], result: "intikam-kabugu" },
  { parts: ["yedek-sarjor", "soguk-hazne"], result: "sonsuz-serit" }
];

const fusionPartsByResult = new Map(SHOP_FUSIONS.map(({ parts, result }) => [result, parts]));

/** Birlesik esyanin iki parcasi; birlesik degilse yok. */
export function getFusionParts(itemId: string): readonly [string, string] | undefined {
  return fusionPartsByResult.get(itemId);
}

/** Takili esyalar, birlesikler parcalarina acilmis: parca ayni kuleye yeniden alinamiyor. */
export function expandFusedItems(itemIds: readonly string[]): readonly string[] {
  if (!itemIds.some((id) => fusionPartsByResult.has(id))) return itemIds;
  return itemIds.flatMap((id) => fusionPartsByResult.get(id) ?? [id]);
}

/** Bu kulede iki parcasi da takili olan ilk birlesim; yeni etkisinin calismadigi kulede parcalar ayri kaliyor. */
export function findShopFusion(itemIds: readonly string[], towerId: string) {
  return SHOP_FUSIONS.find(({ parts, excludedTowerIds }) => !excludedTowerIds?.includes(towerId) && parts.every((part) => itemIds.includes(part)));
}

/** Efsanevi esyalar: kimlik, ad ve fiyat, etki sirasiyla. */
export const LEGENDARY_ITEM_NAMES: Record<LegendaryEffect, [id: string, name: string, price: number]> = {
  chain: ["simsek-bobini", "Şimşek Bobini", 690],
  blast: ["patlayici-cekirdek", "Patlayıcı Çekirdek", 720],
  freeze: ["duragan-bobin", "Durağan Bobin", 570],
  execute: ["cellat-modulu", "Cellat Modülü", 660],
  shatter: ["kirilma-cekirdegi", "Kırılma Çekirdeği", 630],
  chrono: ["kronal-kapasitor", "Kronal Kapasitör", 690],
  link: ["bag-vericisi", "Bağ Vericisi", 660],
  gravity: ["graviton-cekirdegi", "Graviton Çekirdeği", 600]
};

function legendaryItems(): ShopItem[] {
  const chance = `%${Math.round(LEGENDARY_ITEM_CHANCE * 100)}`;
  return LEGENDARY_EFFECTS.map((kind) => {
    const [id, name, price] = LEGENDARY_ITEM_NAMES[kind];
    return defineItem(id, name, `Takıldığı kule bir düşmanla temasta geçen her saniye ${chance} ihtimalle ${describeLegendaryEffect(kind)}`, "power", price, {
      axes: ["dps"], scope: { kind: "tagged", combat: true }, rarity: "legendary",
      effects: [effect(id, LEGENDARY_CHANCE_STATS[kind], LEGENDARY_ITEM_CHANCE)]
    });
  });
}

const rawShopCatalog: ShopItem[] = [
  // Isci esyalari ekonomi binasina takilir: kazanci o binaya hizmet eden isci
  // alir. Bu yuzden "tagged economy" olmalari sart, aksi halde kaynak binalari
  // takilabilir hedef sayilmaz.
  defineItem("madenci-eldiveni", "Madenci Eldiveni", "Takıldığı binanın kaynak çıkarma hızı +%40; bir binaya en fazla 5 kez takılır.", "utility", 42, { repeatable: true, maxStacks: 5, priceGrowth: 1.2, axes: ["economy"], scope: { kind: "tagged", axes: ["economy"] }, effects: [effect("madenci-eldiveni", "workerGatherSpeed", 0.4)] }),
  defineItem("seri-cephane-hatti", "Seri Cephane Hattı", "Takıldığı binanın cephane üretim hızı +%40; bir binaya en fazla 5 kez takılır; yalnızca cephane fabrikalarına takılır.", "utility", 50, { repeatable: true, maxStacks: 5, priceGrowth: 1.2, axes: ["economy"], scope: { kind: "tagged", axes: ["economy"] }, effects: [effect("seri-cephane-hatti", "ammoProduction", 0.4)] }),
  defineItem("isci-botlari", "İşçi Botları", "Takıldığı binaya hizmet eden işçilerin hareket hızı +%15; bir binaya en fazla 5 kez takılır.", "utility", 42, { repeatable: true, maxStacks: 5, priceGrowth: 1.2, axes: ["economy"], scope: { kind: "tagged", axes: ["economy"] }, effects: [effect("isci-botlari", "workerSpeed", 0.15)] }),
  defineItem("nisangah", "Nişangâh", "Takıldığı kulenin öncül nişanı +%40: atışların %40'ı hedefin, mermi ona varana kadar gideceği noktaya ateşlenir; bir kuleye en fazla 2 kez takılır; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "power", 90, { repeatable: true, maxStacks: 2, scope: { kind: "tagged", alongFacing: true }, effects: [effect("nisangah", "leadTargeting", 0.4)] }),
  defineItem("hafif-muhimmat", "Hafif Mühimmat", "Takıldığı kulenin mermi hızı +%75; bir kuleye en fazla 2 kez takılır.", "power", 75, { repeatable: true, maxStacks: 2, effects: [effect("hafif-muhimmat", "projectileSpeed", 0.75)] }),
  defineItem("isi-emici", "Isı Emici", "Takıldığı kulenin atış başına ısısı -%40; bir kuleye en fazla 2 kez takılır.", "power", 158, { repeatable: true, maxStacks: 2, effects: [effect("isi-emici", "heat", -0.4)] }),
  // Hasar ya da kritik yuzdesi veren esya yok: tek haneli dengede can ve hasar
  // tam sayi, hepsi sahibin istegiyle kalkti (2026-12-24).

  defineItem("yanki-odasi", "Yankı Odası", "Takıldığı kulenin durum etkisi gücü +%40; yalnızca aura kulelerine takılır.", "class", 135, { scope: { kind: "tagged", hitTypes: ["aura"] }, effects: [effect("yanki-odasi", "statusMagnitude", 0.4)] }),

  // Sure uzatan esyalar. Oyunda dort tane vardi ve dordu de dar kapsamliydi:
  // yalnizca cc, yalnizca psisik, yalnizca aura, yalnizca lanet. Yani sureyi
  // uzatmak bir secim degil, dogru kuleye sahip olma sansiydi. Bu ucu her
  // kuleye takiliyor ve sureyi gercek bir eksen haline getiriyor -- kanama,
  // yanma, yavaslatma, korku, lanet, hepsi ayni statta bulusuyor.
  defineItem("uzun-fitil", "Uzun Fitil", "Takıldığı kulenin bütün durum etkilerinin süresi +%75.", "class", 143, { axes: ["cc"], effects: [effect("uzun-fitil", "statusDuration", 0.75)] }),
  defineItem("agir-metabolizma", "Ağır Metabolizma", "Takıldığı kulenin durum etkileri %115 daha uzun sürer ama %25 daha zayıftır.", "class", 165, { axes: ["cc"], effects: [effect("agir-metabolizma", "statusDuration", 1.15), effect("agir-metabolizma", "statusMagnitude", -0.25)] }),
  defineItem("kalici-iz", "Kalıcı İz", "Takıldığı kulenin durum etkilerinin süresi +%15; bir kuleye en fazla 4 kez takılır.", "class", 68, { repeatable: true, maxStacks: 4, priceGrowth: 1.25, axes: ["cc"], effects: [effect("kalici-iz", "statusDuration", 0.15)] }),

  defineItem("buz-cekirdegi", "Buz Çekirdeği", "Takıldığı kulenin durum etkisi gücü +%75; yalnızca CC kulelerine takılır.", "class", 150, { axes: ["cc"], scope: { kind: "tagged", axes: ["cc"] }, effects: [effect("buz-cekirdegi", "statusMagnitude", 0.75)] }),
  defineItem("zirh-plakasi", "Zırh Plakası", "Takıldığı kulenin canı +120; yalnızca barricade kulelerine takılır.", "class", 143, { axes: ["barricade"], scope: { kind: "tagged", axes: ["barricade"] }, effects: [effect("zirh-plakasi", "towerHealth", 120)] }),
  // Can esyalari her kuleye takilir; Zirh Plakasi barricade ile sinirli ve
  // oyle kalmali. Hat gerisindeki bir atis kulesi de nisancinin hedefi
  // oldugu icin can artik yalnizca duvarcinin isi degil.
  defineItem("celik-dokum", "Çelik Döküm", "Takıldığı kulenin canı +75; bir kuleye en fazla 3 kez takılır.", "utility", 75, { repeatable: true, maxStacks: 3, priceGrowth: 1.25, effects: [effect("celik-dokum", "towerHealth", 75)] }),
  // Can ve onarim bedeli ayni esyada: ikisi de "bu kule ayakta kalsin"
  // sorusunun cevabi ve Tamirci iscisiyle ayni yone bakiyorlar.
  defineItem("tampon-katman", "Tampon Katman", "Takıldığı kulenin canı +150 ve onarım bedeli -%40.", "utility", 165, { effects: [effect("tampon-katman", "towerHealth", 150), effect("tampon-katman", "repairCost", -0.4)] }),
  defineItem("verim-hatti", "Verim Hattı", "Takıldığı binanın üretim hızı +%75; yalnızca cephane fabrikalarına takılır.", "class", 150, { axes: ["economy"], scope: { kind: "tagged", axes: ["economy"] }, effects: [effect("verim-hatti", "resourceProduction", 0.75)] }),

  defineItem("hedef-kilidi", "Hedef Kilidi", "Takıldığı kule hedefini 3 saniye daha uzun korur. Aynı hedefe art arda her atışta atış başına ısı -%7,5 kazanır; en fazla 5 kez. Yalnızca nişan alan kulelere takılır.", "utility", 135, { effects: [effect("hedef-kilidi", "targetLockMs", 3000), effect("hedef-kilidi", "trackRhythm", 0.075)] }),
  defineItem("avci-protokolu", "Avcı Protokolü", "Takıldığı kuleye 3 hedefleme modu açar: en zayıf, rastgele ve en yakın.", "utility", 90, { unlocks: ["targeting:weakest", "targeting:random", "targeting:closest"] }),
  defineItem("nobetci-protokolu", "Nöbetçi Protokolü", "Takıldığı kuleye 3 hedefleme modu açar: en yakın, son ve en zayıf.", "utility", 90, { unlocks: ["targeting:closest", "targeting:last", "targeting:weakest"] }),

  defineItem("enkaz-alani", "Enkaz Alanı", "Takıldığı kule yıkılırsa 18 saniyelik yavaşlatıcı enkaz bırakır.", "map", 120, { unlocks: ["trigger:debrisOnDeath"] }),

  defineItem("kristal-rafinerisi", "Kristal Rafinerisi", "Takıldığı kulenin yakıt tüketimi -%75; yalnızca güç çekirdeği kullanan kulelere takılır.", "class", 128, { scope: { kind: "tagged", ammoTypes: ["powerCrystal"] }, effects: [effect("kristal-rafinerisi", "shotFuelCost", -0.75)] }),
  defineItem("dusuk-guc-modu", "Düşük Güç Modülü", "Takıldığı kulenin çalışma enerjisi tüketimi -%40.", "utility", 165, { effects: [effect("dusuk-guc-modu", "operatingEnergyCost", -0.4)] }),

  defineItem("ganimet-avcisi", "Ganimet Avcısı", "Takıldığı kulenin öldürdüğü düşmanlar %20 ihtimalle 6 mühimmat düşürür.", "utility", 135, { scope: { kind: "tagged", combat: true }, unlocks: ["ammoDrop"] }),

  // Saldiri sekline gore ayrisan esyalar. Sekil filtresi her kulede dolu oldugu
  // icin hicbiri olu icerik degil.
  defineItem("koni-yayici", "Koni Yayıcı", "Takıldığı kulenin durum etkisi gücü +%75; yalnızca koni saldıran kulelere takılır.", "class", 143, { axes: ["cc"], scope: { kind: "tagged", shapes: ["cone"] }, effects: [effect("koni-yayici", "statusMagnitude", 0.75)] }),
  defineItem("yorunge-rulmani", "Yörünge Rulmanı", "Takıldığı kulenin dönüş hızı +%75, atış başına ısısı -%15; yalnızca nişan alan kulelere takılır.", "class", 143, { scope: { kind: "tagged", aims: true }, effects: [effect("yorunge-rulmani", "turnRate", 0.75), effect("yorunge-rulmani", "heat", -0.15)] }),

  defineItem("ikmal-hatti", "İkmal Hattı", "Takıldığı kulenin atış yakıtı tüketimi -%40.", "utility", 143, { effects: [effect("ikmal-hatti", "shotFuelCost", -0.4)] }),

  // Motor esyalari. Esya tek bir kuleye kalici olarak takildigi icin grant
  // dilbilgisi burada kartlardan daha da yerinde: verilen davranis o kulenin
  // kimligi olur, butun kurulusa yayilmaz.
  defineItem("delici-uc", "Delici Uç", "Takıldığı kule 2 düşman daha deler; yalnızca mermisi düşman delebilen tek hedef ve hat kulelerine takılır.", "class", 180, {
    scope: { kind: "tagged", shapes: ["single", "line"] },
    grants: { attack: { pierceCount: 2 } }
  }),
  defineItem("buz-serpintisi", "Buz Serpintisi", "Takıldığı kulenin vuruşları 1,5 saniye %40 yavaşlatır.", "class", 188, {
    axes: ["cc"],
    grants: { statusEffects: [{ type: "chill", magnitude: 0.4, durationMs: 1500, stacking: "strongest", effectKey: "item:buz-serpintisi" }] }
  }),

  // Isi ekseni esyalari kart karsiliklarindan daha keskin: tek kuleyi
  // baglandiklari icin butun kurulusu riske atmazlar.
  defineItem("tahliye-valfi", "Tahliye Valfi", "Takıldığı kulenin enerjisi biterse 6 saniye mühimmatla ateş etmeyi sürdürür.", "utility", 180, { unlocks: ["energy:backupLine"] }),

  // Sogutma esyalari. Kart karsiliklarindan farklari tek kuleye baglanmalari:
  // kartla butun kurulusun isi davranisi degisir, esyayla yalnizca en cok
  // isinan kule.
  defineItem("sogutma-sivisi", "Soğutma Sıvısı", "Takıldığı kulenin soğuması +%75; bir kuleye en fazla 3 kez takılır.", "utility", 68, { repeatable: true, maxStacks: 3, priceGrowth: 1.25, effects: [effect("sogutma-sivisi", "cooling", 0.75)] }),
  defineItem("dokme-radyator", "Dökme Radyatör", "Takıldığı kule ne kadar sıcaksa o kadar hızlı soğur: 50 derecede soğuması %75, 100 derecede %150 artar.", "power", 195, { unlocks: ["heat:radiator"] }),
  defineItem("buhar-tahliyesi", "Buhar Tahliyesi", "Takıldığı kule öldürdüğü her düşman için 6 derece soğur.", "power", 180, { scope: { kind: "tagged", combat: true }, unlocks: ["heat:killVent"] }),

  // Isi ve atis hizi, ikinci tur (docs/esya-guc-siniflandirmasi.md, "Yeniden
  // tasarim"). Olcum kulelerin isiyla sinirli oldugunu gosterdi: surekli atis
  // `soguma / atis isisi`, atis hizi bonusu yalnizca isiyi daha cabuk
  // dolduruyor. Asagidaki esyalar o dengeye sogumayi buyuterek ya da atis
  // isisini indirerek dokunuyor, yani surekli ateste de is goruyorlar.
  // Sabitler `heat-mechanics`te. Hepsi "heat" (atesle isinan kule) istiyor
  // (bkz. `shop/compatibility.ts` STAT_NEEDS).
  // Sogutma: dort ayri sekil -- duz, fren, vent ve oldurme.
  defineItem("peltier-plakasi", "Peltier Plakası", "Takıldığı kule, soğuma çarpanlarından sonra saniyede 2,25 derece daha soğur.", "utility", 150, { axes: ["dps"], effects: [effect("peltier-plakasi", "coolingFlat", 2.25)] }),
  defineItem("fren-sogutucusu", "Fren Soğutucusu", "Takıldığı kulenin sıcaklığı 50 derecenin üstündeyken soğuması +%75.", "utility", 150, { axes: ["dps"], effects: [effect("fren-sogutucusu", "brakeCooling", 0.75)] }),
  defineItem("emniyet-ventili", "Emniyet Ventili", "Takıldığı kulenin sıcaklığı 70 dereceyi geçince 30 derece bir anda atılır; 10 saniyede bir.", "utility", 158, { axes: ["dps"], effects: [effect("emniyet-ventili", "ventHeat", 30)] }),
  defineItem("kriyo-sok-kartusu", "Kriyo Şok Kartuşu", "Takıldığı kule bir düşman öldürünce 2 saniye boyunca 4 kat hızlı soğur.", "utility", 165, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("kriyo-sok-kartusu", "killCooling", 3)] }),
  // Atis hizi: her biri hizini isi butcesinden de aliyor, yani isi tavanina
  // carpip bosa gitmiyor.
  defineItem("takip-ritmi", "Takip Ritmi", "Takıldığı kule aynı hedefe art arda her atışta atış başına ısı -%15 kazanır; en fazla 5 kez (-%75). Hedef değişince birikimin yarısı düşer.", "power", 165, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("takip-ritmi", "trackRhythm", 0.15)] }),
  // Isi olaylari: isiyi baska bir seye ceviren mekanikler. Isi Koprusu
  // komsu istiyor; AttackLord'un yalnizlik pasifiyle bilerek ters dusuyor.
  defineItem("isi-koprusu", "Isı Köprüsü", "Takıldığı kule ısısını bitişikteki daha soğuk dost kulelere saniyede 9 dereceye kadar aktarır; komşusuz kulede bir şey yapmaz.", "utility", 135, { axes: ["dps"], effects: [effect("isi-koprusu", "heatBleed", 9)] }),
  defineItem("termal-sok-halkasi", "Termal Şok Halkası", "Takıldığı kulenin sıcaklığı 80 dereceyi geçince biriken ısı şok dalgasına dönüşür: kule 10 derece soğur, menzilinin %60'ı içindeki düşmanlar vuruş hasarının 3 katını alır; 12 saniyede bir, ısı kilidinde beklemeden.", "power", 173, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("termal-sok-halkasi", "heatShock", 3)] }),
  defineItem("yeniden-atesleme-bobini", "Yeniden Ateşleme Bobini", "Takıldığı kulenin sıcaklığı 50 derecenin altına inince sonraki 5 atışı ısı üretmez; 8 saniyede bir.", "power", 150, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("yeniden-atesleme-bobini", "restartShots", 5)] }),

  defineItem("kaynak-makinesi", "Kaynak Makinesi", "Takıldığı yapının onarım bedeli -%75.", "utility", 128, { axes: ["barricade"], effects: [effect("kaynak-makinesi", "repairCost", -0.75)] }),
  defineItem("rezonans-odasi", "Rezonans Odası", "Takıldığı yapının bitişiğindeki her dost kulenin soğuması +%40; ateş etmeyen yapılara da takılır (Saray Arşivi, Abartı, Sunucu, duvar).", "utility", 150, { axes: ["amplify"], effects: [effect("rezonans-odasi", "neighborCooling", 0.4)] }),
  defineItem("asiri-surucu", "Aşırı Sürücü", "Takıldığı kulenin performansını varsayılanın üstüne çıkarmanın ısı ve enerji bedeli -%75.", "power", 195, { axes: ["dps"], effects: [effect("asiri-surucu", "performanceCost", -0.75)] }),

  // Nisan, ikinci tur. Kart karsiliklarinin tek kuleye baglanan halleri;
  // kapsamla sinirli cunku vaatleri yalnizca nisan alan kulede bir sey
  // yapiyor. Nisan almayan kuleye takilabilseler oyuncu altinini bir
  // hicligin uzerine harcardi -- esya geri sokulemiyor.
  defineItem("jiroskop", "Jiroskop", "Takıldığı kule düşman öldürdükten sonra 2 saniye boyunca dönüş hızı +%225 kazanır; yalnızca nişan alan kulelere takılır.", "class", 128, { scope: { kind: "tagged", aims: true }, unlocks: ["aim:killSnap"] }),
  defineItem("nisan-durbunu", "Nişan Dürbünü", "Takıldığı kulenin öncül nişanı +%100: atışların hepsi hedefin, mermi ona varana kadar gideceği noktaya ateşlenir; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 180, { scope: { kind: "tagged", alongFacing: true }, effects: [effect("nisan-durbunu", "leadTargeting", 1)] }),

  // Donus hizi, isabet ve mermi hizi, ucuncu tur: ucuz merdivenler, buyuk
  // adimlar ve kosullu esyalar. Hepsi kapsamli, cunku esya geri sokulemiyor:
  // statin is gormedigi kuleye takilabilseler oyuncu altinini bosa harcardi.
  defineItem("hareket-ongorucu", "Hareket Öngörücü", "Takıldığı kule koşucu ve hava hedeflerine dönerken dönüş hızı +%150 kazanır; yalnızca nişan alan kulelere takılır.", "class", 113, { scope: { kind: "tagged", aims: true }, unlocks: ["aim:fastTargets"] }),

  defineItem("termal-kilif", "Termal Kılıf", "Takıldığı kulenin sıcaklığı 40 derecenin altındayken isabeti +%75; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 105, { scope: { kind: "tagged", alongFacing: true }, unlocks: ["aim:coldAccuracy"] }),

  defineItem("genlesme-odasi", "Genleşme Odası", "Takıldığı kulenin mermi hızı +%75, menzili +%15; yalnızca mermi atan kulelere takılır.", "class", 158, { scope: { kind: "tagged", projectiles: true }, effects: [effect("genlesme-odasi", "projectileSpeed", 0.75), effect("genlesme-odasi", "range", 0.15)] }),
  defineItem("hafif-cekirdek", "Hafif Çekirdek", "Takıldığı kulenin mermi hızı +%225; yalnızca mermi atan kulelere takılır.", "class", 225, { scope: { kind: "tagged", projectiles: true }, effects: [effect("hafif-cekirdek", "projectileSpeed", 2.25)] }),

  // Isabet ve mermi hizi, dorduncu tur: bedelsiz. Aralarindaki secim yuva
  // (kule basina 5), fiyat ve kosul. Isabetin hepsi kosullu; kosulsuz isabet
  // yalnizca kartlardan geliyor.
  defineItem("irtifa-olcer", "İrtifa Ölçer", "Takıldığı kulenin hava hedeflerine isabeti +%75; bir kuleye en fazla 2 kez takılır; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 98, { repeatable: true, maxStacks: 2, priceGrowth: 1.3, scope: { kind: "tagged", alongFacing: true }, effects: [effect("irtifa-olcer", "accuracyVsAir", 0.75)] }),
  defineItem("sessiz-mevzi", "Sessiz Mevzi", "Takıldığı kule komşusuzken mermi hızı +%150 kazanır; yalnızca mermi atan kulelere takılır.", "class", 105, { scope: { kind: "tagged", projectiles: true }, effects: [effect("sessiz-mevzi", "projectileSpeedIsolated", 1.5)] }),
  defineItem("gauss-bobini", "Gauss Bobini", "Takıldığı kulenin mermi hızı +%40, menzili +%7,5; bir kuleye en fazla 3 kez takılır; yalnızca mermi atan kulelere takılır.", "class", 83, { repeatable: true, maxStacks: 3, priceGrowth: 1.3, scope: { kind: "tagged", projectiles: true }, effects: [effect("gauss-bobini", "projectileSpeed", 0.4), effect("gauss-bobini", "range", 0.075)] }),

  // Altin: ekonomi binasinin dalga geliri. Dalga basina altin tavani yok
  // (sahibi kaldirdi); kule katmanindan okunuyor.
  defineItem("darphane-modulu", "Darphane Modülü", "Takıldığı bina dalga sonunda ayaktaysa +240 altın verir; bir binaya en fazla 3 kez takılır; yalnızca ekonomi binalarına takılır.", "utility", 120, { repeatable: true, maxStacks: 3, priceGrowth: 1.3, axes: ["economy"], scope: { kind: "tagged", axes: ["economy"] }, effects: [effect("darphane-modulu", "waveIncome", 240)] }),

  // Altin primleri: belirli bir olaya baglanan duz altin, hepsi bedelsiz ve
  // tavansiz. Dalga sonu gelirinden (Darphane) ayri kollar: ucan dusman,
  // kulenin hasari, toplu oldurme ve tasan hasar. Oldurenin ya da hasari
  // verenin kulesinden okunuyor -- hangi kuleye takilacagi bir karar.
  defineItem("dusurme-primi", "Düşürme Primi", "Takıldığı kulenin öldürdüğü her uçan düşman +48 altın verir.", "utility", 113, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("dusurme-primi", "airKillGold", 48)] }),
  // Tecrube esyalari: biri yuzeysel ve oyuncunun (duz carpan), ikisi derin ve
  // kulenin: verdigi hasarin dalga sonu karsiligi, agir hedefin tecrubesi.
  defineItem("ders-defteri", "Ders Defteri", "Takıldığı kule dalga sonunda o dalga verdiği her 40 hasar için +15 tecrübe kazandırır.", "utility", 150, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("ders-defteri", "damageExperience", 15)] }),
  defineItem("savas-tazminati", "Savaş Tazminatı", "Takıldığı kule dalga sonunda o dalga verdiği her 40 hasar için +30 altın kazandırır.", "utility", 135, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("savas-tazminati", "damageGold", 30)] }),
  defineItem("toplu-imha-primi", "Toplu İmha Primi", "Takıldığı kule 2 saniye içinde 3 düşman öldürdüğünde +90 altın verir.", "utility", 128, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("toplu-imha-primi", "multiKillGold", 90)] }),
  defineItem("artik-enerji-toplayici", "Artık Enerji Toplayıcı", "Takıldığı kulenin öldürücü vuruşlarında hedefin canını aşan her 1 hasar için +3 altın verir.", "utility", 105, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("artik-enerji-toplayici", "overkillGold", 3)] }),
  // Ikinci tur kule primleri: kulenin sicakligi, hedefin yavasligi, ikmal
  // ve mesafe. Hepsi takildigi kulenin listesinden okunuyor ve kulenin
  // sahibine oduyor; tavan yok.
  defineItem("ates-hatti-primi", "Ateş Hattı Primi", "Takıldığı kule sıcaklığı 50 derece ya da üstündeyken öldürdüğü her düşman için (yanma ve kanamasıyla ölenler dahil) +18 altın verir.", "utility", 105, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("ates-hatti-primi", "hotKillGold", 18)] }),
  defineItem("soguk-av-kaydi", "Soğuk Av Kaydı", "Takıldığı kulenin öldürdüğü her yavaşlamış düşman (yanma ve kanamasıyla ölenler dahil) +18 altın verir.", "utility", 105, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("soguk-av-kaydi", "slowedKillGold", 18)] }),
  defineItem("ikmal-senedi", "İkmal Senedi", "Takıldığı kuleye teslim edilen her 5 mühimmat ya da 15 enerji için +3 altın verir.", "utility", 113, { axes: ["economy"], scope: { kind: "tagged", combat: true }, effects: [effect("ikmal-senedi", "deliveryGold", 3)] }),
  defineItem("uzak-menzil-primi", "Uzak Menzil Primi", "Takıldığı kulenin menzilinin dış dörtte birinde vurarak öldürdüğü her düşman +24 altın verir; menzili haritayı kaplayan kulelere takılmaz.", "utility", 113, { axes: ["economy"], scope: { kind: "tagged", combat: true, boundedRange: true }, effects: [effect("uzak-menzil-primi", "longRangeKillGold", 24)] }),

  // Atis hizi, soguma ve isi, ucuncu tur: kalabaliga, isi kilidine ve
  // hedefin yavasligina baglanan uc esya (sabitler `heat-mechanics`te).
  defineItem("acil-sogutma-pompasi", "Acil Soğutma Pompası", "Takıldığı kule ısı kilidindeyken 4 kat hızlı soğur (soğuma +%300): kilit çok daha kısa sürer.", "utility", 135, { axes: ["dps"], effects: [effect("acil-sogutma-pompasi", "lockCooling", 3)] }),
  defineItem("kriyo-kovan", "Kriyo Kovan", "Takıldığı kulenin yavaşlamış ya da donmuş hedefe attığı atışlar %75 daha az ısı üretir.", "power", 143, { axes: ["dps", "cc"], scope: { kind: "tagged", combat: true }, effects: [effect("kriyo-kovan", "chilledHeatRelief", 0.75)] }),

  // Menzil turu: kulenin taban menziline, dalgadaki oldurmelerine ve
  // bitisikteki destek yapisina baglanan uc esya (sabitler `range-mechanics`te).
  // Teleskopik Namlu duz kare ekliyor: kisa menzilli kulede orani buyuk.
  defineItem("teleskopik-namlu", "Teleskopik Namlu", "Takıldığı kulenin taban menziline +0,75 kare ekler: 1 karelik menzilde +%75, 2,5 karelik menzilde +%30; menzili haritayı kaplayan kulelere takılmaz.", "class", 143, { axes: ["dps"], scope: { kind: "tagged", boundedRange: true }, effects: [effect("teleskopik-namlu", "rangeFlat", 0.75)] }),
  defineItem("atis-haritasi", "Atış Haritası", "Takıldığı kulenin bu dalgada öldürdüğü her düşman menziline +%7,5 ekler; en fazla 5 öldürme (+%37,5). Yeni dalgada sıfırlanır; Av Kayıt Defteri ile aynı kuleye takılmaz.", "power", 128, { axes: ["dps"], scope: { kind: "tagged", combat: true, boundedRange: true }, effects: [effect("atis-haritasi", "killRange", 0.075)] }),
  defineItem("gozcu-diregi", "Gözcü Direği", "Takıldığı yapının bitişiğindeki her dost kulenin menzili +%40; bir kule en fazla iki direkten yararlanır (+%80). Ateş etmeyen yapılara da takılır.", "utility", 165, { axes: ["amplify"], effects: [effect("gozcu-diregi", "neighborRange", 0.4)] }),

  // Menzil turu, ikinci kisim. Av Kayit Defteri Atis Haritasi'nin uzun
  // soluklu esi (ayni sayac, birlikte takilmiyorlar). Erim Pompasi ve
  // Kinetik Uzatici menzil ile mermi hizi arasinda iki yonlu cevrim; ayni
  // kulede birlikte takilmiyorlar ve kaynaklari cevrimlerden once okunuyor.
  // Tork Radyatoru donus hizini sogumaya ceviriyor.
  // Uzatma Halkasi ve Uzun Erim Optigi sade menzil: ucuz yiginli ve pahali bedelli.
  defineItem("av-kayit-defteri", "Av Kayıt Defteri", "Takıldığı kulenin menzili -%5; bu dalgada öldürdüğü her düşman menziline +%7,5 ekler, en fazla 10 öldürme (+%75). Yeni dalgada sıfırlanır; Atış Haritası ile aynı kuleye takılmaz.", "power", 195, { axes: ["dps"], scope: { kind: "tagged", combat: true, boundedRange: true }, effects: [effect("av-kayit-defteri", "range", -0.05), effect("av-kayit-defteri", "killRangeLong", 0.075)] }),
  defineItem("erim-pompasi", "Erim Pompası", "Takıldığı kulenin menzili +%15. Menzil bonusunun her %10'u mermi hızına +%15 ekler. Yalnızca mermi atan kulelere takılır; Kinetik Uzatıcı ile aynı kuleye takılmaz.", "class", 150, { axes: ["dps"], scope: { kind: "tagged", projectiles: true, boundedRange: true }, effects: [effect("erim-pompasi", "range", 0.15)], conversions: [{ from: "range", to: "projectileSpeed", ratio: 1.5 }] }),
  defineItem("kinetik-uzatici", "Kinetik Uzatıcı", "Takıldığı kulenin mermi hızı +%40. Mermi hızı bonusunun her %10'u menzile +%5 ekler. Yalnızca mermi atan kulelere takılır; Erim Pompası ile aynı kuleye takılmaz.", "class", 165, { axes: ["dps"], scope: { kind: "tagged", projectiles: true, boundedRange: true }, effects: [effect("kinetik-uzatici", "projectileSpeed", 0.4)], conversions: [{ from: "projectileSpeed", to: "range", ratio: 0.5 }] }),
  defineItem("tork-radyatoru", "Tork Radyatörü", "Takıldığı kulenin dönüş hızı +%40. Dönüş hızı bonusunun her %10'u soğumaya +%5 ekler. Yalnızca nişan alan ve ısınan kulelere takılır.", "utility", 135, { axes: ["dps"], scope: { kind: "tagged", aims: true }, effects: [effect("tork-radyatoru", "turnRate", 0.4)], conversions: [{ from: "turnRate", to: "cooling", ratio: 0.5 }] }),
  defineItem("uzatma-halkasi", "Uzatma Halkası", "Takıldığı kulenin menzili +%15; bir kuleye en fazla 3 kez takılır; menzili haritayı kaplayan kulelere takılmaz.", "class", 68, { axes: ["dps"], repeatable: true, maxStacks: 3, priceGrowth: 1.3, scope: { kind: "tagged", boundedRange: true }, effects: [effect("uzatma-halkasi", "range", 0.15)] }),
  defineItem("uzun-erim-optigi", "Uzun Erim Optiği", "Takıldığı kulenin menzili +%75, atış hızı -%10; menzili haritayı kaplayan kulelere takılmaz.", "class", 180, { axes: ["dps"], scope: { kind: "tagged", boundedRange: true }, effects: [effect("uzun-erim-optigi", "range", 0.75), effect("uzun-erim-optigi", "fireRate", -0.1)] }),

  // Dayaniklilik turu (`durability-mechanics`). Ucu de can esyalari gibi
  // kapsamsiz: her kuleye ve duvara takiliyor, kaynak binasina degil (kaynak
  // binasi yalnizca ekonomi esyasi aliyor). Kiris bitisikteki yapilarin
  // hasarini paylasiyor (duvar hattinda duvardan duvara da), cekirdek hasar
  // almayan yapiyi dalgada yeniliyor, kaplama her vurustan duz puan dusuyor:
  // kalabalik ve kucuk vuruslara karsi guclu, kusatmaya karsi zayif.
  defineItem("yuk-dagitici-kiris", "Yük Dağıtıcı Kiriş", "Takıldığı yapı, bitişiğindeki dost yapıların (kule, duvar, kaynak binası) aldığı hasarın %75'ini kendi üstüne alır; bir vuruşu en fazla bir kiriş paylaşır.", "utility", 165, { axes: ["barricade"], effects: [effect("yuk-dagitici-kiris", "damageShare", 0.75)] }),
  defineItem("oz-onarim-cekirdegi", "Öz Onarım Çekirdeği", "Takıldığı yapı 4 saniye hasar almazsa saniyede 5 can yeniler; yalnızca dalga sırasında.", "utility", 180, { axes: ["barricade"], effects: [effect("oz-onarim-cekirdegi", "idleRegen", 5)] }),
  defineItem("percinli-kaplama", "Perçinli Kaplama", "Takıldığı yapının zırhı +6: her vuruştan 6 hasar daha düşülür (vuruş en az 1). Küçük ve sık vuruşlara karşı güçlü, kuşatmaya karşı zayıf.", "class", 113, { axes: ["barricade"], effects: [effect("percinli-kaplama", "armorFlat", 6)] }),

  // Zirh turu (`durability-mechanics`). Ucu de kapsamsiz (her kule ve duvar,
  // kaynak binasi degil). Agir Plaka'nin bedeli onarimda: altinla onarim
  // yalniz kurulumda ve pahalilasiyor. Kutle Telemetresi azami cani menzile
  // ceviriyor; kendi cani da sayiliyor, can esyalariyla buyuyor.
  defineItem("agir-plaka", "Ağır Plaka", "Takıldığı yapının zırhı +9, onarım bedeli +%25: her vuruştan 9 hasar daha düşülür (vuruş en az 1).", "class", 150, { axes: ["barricade"], effects: [effect("agir-plaka", "armorFlat", 9), effect("agir-plaka", "repairCost", 0.25)] }),
  defineItem("kompozit-govde", "Kompozit Gövde", "Takıldığı yapının canı +75 ve zırhı +3.", "utility", 158, { axes: ["barricade"], effects: [effect("kompozit-govde", "towerHealth", 75), effect("kompozit-govde", "armorFlat", 3)] }),
  defineItem("reaktif-zirh", "Reaktif Zırh", "Takıldığı yapının canı %50'nin altındayken zırhı %150 artar (2,5 katı).", "utility", 135, { axes: ["barricade"], effects: [effect("reaktif-zirh", "woundedArmor", 1.5)] }),
  defineItem("kutle-telemetresi", "Kütle Telemetresi", "Takıldığı kulenin canı +60; azami canına eklenen her 100 can menzilini +%15 artırır (+200 can ise menzil +%30). Menzili haritayı kaplayan kulelere takılmaz.", "power", 173, { axes: ["barricade", "dps"], scope: { kind: "tagged", boundedRange: true }, effects: [effect("kutle-telemetresi", "towerHealth", 60), effect("kutle-telemetresi", "healthRange", 0.15)] }),

  // Vurus turu (`hit-mechanics`): kosullu duz hasar puani, cephane ve savunma;
  // sonraki altisi once yalnizca kartta olan statlarin tek kulelik esyasi.
  defineItem("bitirici-uc", "Bitirici Uç", "Takıldığı kulenin, canı %50 ve altına inmiş düşmana vuruşları +3 hasar verir.", "power", 180, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("bitirici-uc", "lowHealthHit", 3)] }),
  defineItem("av-hatirasi", "Av Hatırası", `Takıldığı kule her ${KILL_GROWTH_KILLS_PER_STEP} öldürmede kalıcı +1 hasar kazanır; en fazla +${KILL_GROWTH_MAX_STEPS}. Kulenin önceki öldürmeleri de sayılır.`, "power", 210, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("av-hatirasi", "killGrowthHit", 1)] }),
  defineItem("yalniz-yuva", "Yalnız Yuva", "Takıldığı kulenin tek eşyası buysa vuruşları +5 hasar verir; ikinci eşya takılınca etkisi durur.", "power", 165, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("yalniz-yuva", "soloHit", 5)] }),
  defineItem("buz-ignesi", "Buz İğnesi", "Takıldığı kulenin sıcaklığı 30 derecenin altındayken vuruşları +3 hasar verir.", "power", 135, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("buz-ignesi", "coldHit", 3)] }),
  defineItem("tasan-guc", "Taşan Güç", "Takıldığı kulenin öldürücü vuruşunda artan hasarın 1,5 katı 2 kare içindeki en yakın düşmana geçer.", "power", 195, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("tasan-guc", "overkillCarry", 1.5)] }),
  defineItem("koc-basi", "Koç Başı", "Takıldığı kulenin mermileri her vuruşta düşmanın zırhını 2 azaltır.", "class", 165, { axes: ["amplify"], scope: { kind: "tagged", projectiles: true }, effects: [effect("koc-basi", "armorBreak", 2)] }),
  defineItem("yedek-sarjor", "Yedek Şarjör", "Takıldığı kulenin mühimmatı bitince dalga başına 2 kez şarjörü anında dolar.", "utility", 143, { effects: [effect("yedek-sarjor", "reserveMagazine", 2)] }),
  defineItem("soguk-hazne", "Soğuk Hazne", "Takıldığı kule 0 dereceye kadar soğuyunca sonraki 8 atışı ısı üretmez.", "utility", 128, { effects: [effect("soguk-hazne", "coldSalvo", 8)] }),
  defineItem("rolanti-fani", "Rölanti Fanı", "Takıldığı kule 1 saniyedir vuruş yapmıyorsa soğuması +%150 olur.", "utility", 90, { effects: [effect("rolanti-fani", "idleCooling", 1.5)] }),
  defineItem("kilit-mercegi", "Kilit Merceği", "Takıldığı kule aynı hedefe ateş ettiği her saniye +%15 menzil kazanır; en fazla +%75. Hedef değişince sıfırlanır.", "class", 128, { axes: ["dps"], scope: { kind: "tagged", combat: true, boundedRange: true }, effects: [effect("kilit-mercegi", "focusRange", 0.15)] }),
  defineItem("dikenli-zirh", "Dikenli Zırh", "Takıldığı yapının zırhı +3; ona vuran düşman her vuruşunda 6 hasar alır.", "utility", 135, { axes: ["barricade"], effects: [effect("dikenli-zirh", "armorFlat", 3), effect("dikenli-zirh", "thorns", 6)] }),
  defineItem("son-kale", "Son Kale", "Takıldığı yapıyı yıkacak vuruş, dalga başına 1 kez, onu 1 canla bırakır; yapı ardından 4,5 saniye hasar almaz.", "utility", 180, { axes: ["barricade"], effects: [effect("son-kale", "lastStand", 4.5)] }),

  // Eskiden tek kuleye baglanan kartlar (2026-12-25): kural geregi esya oldular.
  defineItem("zirhli-govde", "Zırhlı Gövde", "Takıldığı kulenin canı +300, atış hızı -%10; bir kuleye en fazla 2 kez takılır.", "utility", 195, { repeatable: true, maxStacks: 2, priceGrowth: 1.3, axes: ["barricade"], effects: [effect("zirhli-govde", "towerHealth", 300), effect("zirhli-govde", "fireRate", -0.1)] }),
  defineItem("takinti", "Takıntı", "Takıldığı kule hedefini 4,5 saniye daha uzun korur. Aynı hedefe art arda her atışta atış başına ısı -%15 kazanır; en fazla 5 kez.", "power", 188, { axes: ["dps"], effects: [effect("takinti", "targetLockMs", 4500), effect("takinti", "trackRhythm", 0.15)] }),
  defineItem("atis-kontrol-birimi", "Atış Kontrol Birimi", "Takıldığı kulenin isabeti +%75, atış hızı -%10; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 135, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, effects: [effect("atis-kontrol-birimi", "accuracy", 0.75), effect("atis-kontrol-birimi", "fireRate", -0.1)] }),
  defineItem("derin-dondurma", "Derin Dondurma", "Takıldığı kulenin menzilinde %60 ya da daha fazla yavaşlayan düşmanlar 4,5 saniye donar. Kimin yavaşlattığı fark etmez.", "utility", 210, { axes: ["cc"], unlocks: ["control:deepFreeze"] }),
  defineItem("sogutma-kanali", "Soğutma Kanalı", "Takıldığı kulenin vuruşları, saniyedeki soğumasının %4,5'i kadar yavaşlatır. Aura kuleleri her etki aralığında uygular.", "utility", 143, { axes: ["cc"], unlocks: ["status:coolantSlow"] }),
  defineItem("cifte-namlu", "Üçlü Namlu", "Takıldığı kule her atışta 3 mermi çıkarır. Mühimmat ve enerji bedeli 3 katına çıkar, ısısı +%50 olur.", "power", 330, { axes: ["dps"], unlocks: ["attack:doubleShot"] }),
  defineItem("dehset-zirhi", "Dehşet Zırhı", "Takıldığı kulenin zırhı +5. Kule her saniye zar atar; 6 gelirse sonraki vuruşu değdiği düşmanları zırh puanı başına 0,25 saniye korkutur (yürümez), en fazla 9 saniye.", "utility", 195, { axes: ["barricade", "cc"], effects: [effect("dehset-zirhi", "armorFlat", 5), effect("dehset-zirhi", "armorFear", 0.25)] }),

  // Kritik ve patlama turu (2026-12-25; sabitler `hit-mechanics`te). Kritik
  // ihtimali yuzde puani, kritik ve patlama hasari duz tam sayi. Yalin iki
  // merdiven disinda hepsi baska bir karara bagli.
  defineItem("hassas-tetik", "Hassas Tetik", "Takıldığı kulenin kritik ihtimali +%15; bir kuleye en fazla 3 kez takılır.", "power", 75, { axes: ["dps"], scope: { kind: "tagged", combat: true }, repeatable: true, maxStacks: 3, priceGrowth: 1.25, effects: [effect("hassas-tetik", "critChance", 0.15)] }),
  defineItem("sans-mercegi", "Şans Merceği", "Takıldığı kulenin kritik ihtimali +%40.", "power", 188, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("sans-mercegi", "critChance", 0.4)] }),
  defineItem("agir-cekirdek", "Ağır Çekirdek", "Takıldığı kulenin kritik vuruşları +3 hasar verir; bir kuleye en fazla 2 kez takılır.", "power", 120, { axes: ["dps"], scope: { kind: "tagged", combat: true }, repeatable: true, maxStacks: 2, priceGrowth: 1.3, effects: [effect("agir-cekirdek", "critHit", 3)] }),
  defineItem("infilak-basligi", "İnfilak Başlığı", `Takıldığı kulenin kritik ihtimali +%15. Kritik vuruşları patlar: ${trCells(HIT_BLAST_RADIUS_CELLS)} kare içindeki bütün düşmanlara 5 hasar.`, "power", 225, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("infilak-basligi", "critChance", 0.15), effect("infilak-basligi", "critBlast", 5)] }),
  defineItem("lazer-telemetre", "Lazer Telemetre", "Takıldığı kulenin menzili +%15; menzilinin dış yarısındaki düşmanlara kritik ihtimali +%40. Menzili haritayı kaplayan kulelere takılmaz.", "class", 165, { axes: ["dps"], scope: { kind: "tagged", combat: true, boundedRange: true }, effects: [effect("lazer-telemetre", "range", 0.15), effect("lazer-telemetre", "farCritChance", 0.4)] }),
  defineItem("sabir-yayi", "Sabır Yayı", "Takıldığı kulenin kritik olmayan her vuruşu kritik ihtimaline +%7,5 ekler; kritik vurunca birikim sıfırlanır.", "power", 158, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("sabir-yayi", "critPatience", 0.075)] }),
  defineItem("savurma-mili", "Savurma Mili", "Takıldığı kulenin dönüş hızı +%75. Dönüş hızı bonusunun her %10'u kritik ihtimaline +%2 ekler; yalnızca nişan alan kulelere takılır.", "class", 165, { axes: ["dps"], scope: { kind: "tagged", aims: true }, effects: [effect("savurma-mili", "turnRate", 0.75)], conversions: [{ from: "turnRate", to: "critChance", ratio: 0.2 }] }),
  defineItem("avci-dislisi", "Avcı Dişlisi", "Takıldığı kulenin dönüş hızı +%75. Az önce vurduğundan başka bir düşmana vurunca kritik ihtimali +%40; yalnızca nişan alan kulelere takılır.", "class", 158, { axes: ["dps"], scope: { kind: "tagged", aims: true }, effects: [effect("avci-dislisi", "turnRate", 0.75), effect("avci-dislisi", "switchCrit", 0.4)] }),
  defineItem("tungsten-cekirdek", "Tungsten Çekirdek", "Takıldığı kulenin mermi hızı +%75, kritik vuruşları +2 hasar verir; yalnızca mermi atan kulelere takılır.", "class", 143, { axes: ["dps"], scope: { kind: "tagged", projectiles: true }, effects: [effect("tungsten-cekirdek", "projectileSpeed", 0.75), effect("tungsten-cekirdek", "critHit", 2)] }),
  defineItem("patlayici-uc", "Patlayıcı Uç", `Takıldığı kulenin her 5. vuruşu patlar: ${trCells(HIT_BLAST_RADIUS_CELLS)} kare içindeki bütün düşmanlara 5 hasar.`, "power", 195, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("patlayici-uc", "fifthHitBlast", 5)] }),
  defineItem("sarapnel-kilifi", "Şarapnel Kılıfı", `Takıldığı kulenin öldürdüğü düşman patlar: ${trCells(HIT_BLAST_RADIUS_CELLS)} kare içindeki düşmanlara 3 hasar. Kulenin bütün patlamaları +2 hasar verir.`, "power", 188, { axes: ["dps"], scope: { kind: "tagged", combat: true }, effects: [effect("sarapnel-kilifi", "killBlast", 3), effect("sarapnel-kilifi", "blastHit", 2)] }),

  // Yeni turler (2026-12-26, `item-mechanics`). Elle tetiklenenler dalga
  // basina bir kez, kule panelindeki dugmeden.
  defineItem("geri-tepme", "Geri Tepme", "Takıldığı kulenin menzilindeki düşmanları 3 kare geri iter; elle tetiklenir, dalga başına 1 kez.", "utility", 210, { axes: ["cc"], offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("geri-tepme", "pushback", 3)] }),
  defineItem("son-sarjor", "Son Şarjör", `Takıldığı kule bütün mühimmatını ${trCells(LAST_MAGAZINE_BURST_MS / 1000)} saniyede ısınmadan atar, sonra ${trCells(LAST_MAGAZINE_SILENCE_MS / 1000)} saniye susar; elle tetiklenir, dalga başına 1 kez.`, "power", 180, { axes: ["dps"], scope: { kind: "tagged", combat: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("son-sarjor", "lastMagazine", 1)] }),
  // Atis bicimini degistirenler: namlu yonunde duz mermi atan kulelere.
  defineItem("bumerang-namlu", "Bumerang Namlu", "Takıldığı kulenin ıskalayan ya da delip geçen mermisi menzilin sonundan geri döner, kuleye varınca 1 kez daha ileri atılır; delen mermi her geçişte yeniden vurur; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 240, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("bumerang-namlu", "boomerang", 1)] }),
  defineItem("catal-mermi", "Çatal Mermi", "Takıldığı kulenin mermisi ilk vurduğu düşmanda ikiye ayrılır, her parça 3 hasar verir; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 225, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("catal-mermi", "splitShot", 3)] }),
  defineItem("yapiskan-funye", "Yapışkan Fünye", `Takıldığı kulenin mermileri düşmana yapışır; ${trCells(STICKY_CHARGE_FUSE_MS / 1000)} saniye sonra mermi başına 3 hasarla birlikte patlar (${trCells(HIT_BLAST_RADIUS_CELLS)} kare); yalnızca nişan alan mermi ve çarpma kulelerine takılır.`, "class", 255, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("yapiskan-funye", "stickyCharge", 3)] }),
  defineItem("seken-mermi", "Seken Mermi", "Takıldığı kulenin harita kenarına ulaşan mermisi 2 kez en yakın düşmana seker; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 165, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("seken-mermi", "edgeBounce", 2)] }),
  // Isabet: iskadan guc alanlar ve iskayi azaltanlar.
  defineItem("duzeltme-vidasi", "Düzeltme Vidası", `Takıldığı kulenin her ıskası isabetini +%40 artırır, en çok +%${40 * MISS_ACCURACY_MAX_STACKS}; vurunca sıfırlanır; yalnızca nişan alan mermi ve çarpma kulelerine takılır.`, "class", 105, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("duzeltme-vidasi", "missAccuracy", 0.4)] }),
  defineItem("iz-mermisi", "İz Mermisi", "Takıldığı kule bir düşmanı vurunca bitişik kuleler 3 saniye boyunca o düşmanın yerini tam bilir; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 165, { axes: ["amplify"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("iz-mermisi", "tracer", 3)] }),
  defineItem("kivrilan-mermi", "Kıvrılan Mermi", "Takıldığı kulenin mermisi, 1,5 kare yakınından geçtiği düşmana doğru bir kez kıvrılır; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "class", 225, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("kivrilan-mermi", "curveShot", 1.5)] }),
  defineItem("bos-kovan", "Boş Kovan", "Takıldığı kulenin ıskalayan atışının mühimmatının tamamı geri gelir, ısısının da %50'si silinir; yalnızca nişan alan mermi ve çarpma kulelerine takılır.", "utility", 90, { axes: ["economy"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("bos-kovan", "missRefund", 1.5)] }),
  defineItem("biriken-hinc", "Biriken Hınç", `Takıldığı kulenin her ıskası sonraki isabetine +1 hasar ekler, en çok +${MISS_GRUDGE_MAX_STACKS}; yalnızca nişan alan mermi ve çarpma kulelerine takılır.`, "power", 180, { axes: ["dps"], scope: { kind: "tagged", alongFacing: true }, offerWeight: NEW_KIND_OFFER_WEIGHT, effects: [effect("biriken-hinc", "missGrudge", 1)] }),

  // Efsanevi: vurus etkileri (`legendary` modulu). Ayni etkinin kartindan
  // iki kat ihtimal, ama yalnizca takildigi kulede; kartla ayni kulede
  // toplaniyor (tavan `LEGENDARY_CHANCE_CAP`). Vitrinde seyrek ve pahali.
  ...legendaryItems()
];

export const shopCatalog: ShopItem[] = rawShopCatalog;

/**
 * Birlesik esya: iki parcanin butun etkileri (kaynagi artik birlesigin
 * kendisi) ve `extra`. Fiyati parcalarin toplami; yalnizca kayit icin,
 * satilmiyor.
 */
function defineFusedItem(id: string, name: string, description: string, extra: [stat: Modifier["stat"], add: number]): ShopItem {
  const { parts } = SHOP_FUSIONS.find(({ result }) => result === id)!;
  const items = parts.map((part) => rawShopCatalog.find((item) => item.id === part)!);
  const unlocks = items.flatMap((item) => item.unlocks ?? []);
  const conversions = items.flatMap((item) => item.conversions ?? []);
  return defineItem(id, name, description, items[0].category, items.reduce((sum, item) => sum + item.price, 0), {
    axes: [...new Set(items.flatMap((item) => item.axes))],
    effects: [...items.flatMap((item) => item.effects.map((modifier) => effect(id, modifier.stat, modifier.add))), effect(id, ...extra)],
    ...(unlocks.length > 0 ? { unlocks } : {}),
    ...(conversions.length > 0 ? { conversions } : {})
  });
}

/** Gizli birlesenlerin sonuclari; magazada cikmiyor (`SHOP_FUSIONS`). */
export const fusedItemCatalog: readonly ShopItem[] = [
  defineFusedItem("mutlak-sifir", "Mutlak Sıfır", `Takıldığı kulenin sıcaklığı 30 derecenin altındayken vuruşları +3 hasar verir; yavaşlamış ya da donmuş hedefe attığı atışlar %75 daha az ısı üretir. Kulenin öldürdüğü yavaşlamış düşmanın 2,25 kare çevresi ${trCells(ABSOLUTE_ZERO_FREEZE_MS / 1000)} saniye donar.`, ["absoluteZero", 2.25]),
  defineFusedItem("tek-goz", "Tek Göz", "Takıldığı kule kilitlendiği hedefi menzilden çıksa da bırakmaz. Aynı hedefe ateş ettiği her saniye +%15 menzil (en fazla +%75), art arda her atışta -%15 ısı kazanır (en fazla 5 kez).", ["singleEye", 1]),
  defineFusedItem("intikam-kabugu", "İntikam Kabuğu", `Takıldığı yapının zırhı +3, canı %50'nin altındayken 2,5 katı; ona vuran düşman her vuruşunda 6 hasar alır. Aldığı her ${VENGEANCE_HITS} darbede çevresine 8 hasarlık dalga yayar.`, ["vengeance", 8]),
  defineFusedItem("sonsuz-serit", "Sonsuz Şerit", `Takıldığı kulenin mühimmatı bitince dalga başına 2 kez şarjörü anında dolar; 0 dereceye soğuyunca sonraki 8 atışı ısı üretmez. Mühimmatı bitince 4,5 saniye bedava ve ısısız ateş eder; ${trCells(ENDLESS_BELT_COOLDOWN_MS / 1000)} saniyede bir.`, ["endlessBelt", 4.5])
];

const shopItemsById = new Map([...shopCatalog, ...fusedItemCatalog].map((item) => [item.id, item]));

/** Kule esyasi: katalogdaki ya da gizli birlesik. */
export function getShopItem(itemId: string) {
  return shopItemsById.get(itemId);
}

export type EquipShopItemFailure =
  | "notOwned"
  | "towerFull"
  | "incompatibleTower"
  /** Bu kulede bu esyanin kule basina siniri dolu. */
  | "itemLimit"
  /** Kulede bu esyayla birlikte takilamayan karsit esya var. */
  | "itemConflict";

/**
 * Bir esyanin belirli bir kuleye takilip takilamayacagini soyler.
 *
 * Sunucu ile arayuz ayni yaniti vermek zorunda: arayuz takilamayan kuleyi
 * secenek olarak gostermemeli, sunucu da gelen istegi ayni kurala gore
 * reddetmeli.
 */
export function canEquipShopItem(
  item: ShopItem,
  tower: CardTowerProfile,
  equippedItemIds: readonly string[]
): { ok: true } | { ok: false; reason: EquipShopItemFailure; need?: ShopItemNeed } {
  // Uyumsuzluk tavandan once: dolu bir kulede de asil sebep "bu esya buraya
  // hic uymaz" ise oyuncu onu duymali.
  const need = getShopItemTowerMismatch(item, tower);
  if (need) return { ok: false, reason: "incompatibleTower", need };
  if (equippedItemIds.length >= MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER) return { ok: false, reason: "towerFull" };
  const contained = expandFusedItems(equippedItemIds);
  if (getShopItemCount(contained, item.id) >= getShopItemTowerLimit(item)) return { ok: false, reason: "itemLimit" };
  const rival = getExclusiveShopItemId(item.id);
  if (rival && contained.includes(rival)) return { ok: false, reason: "itemConflict" };
  return { ok: true };
}

/**
 * Bir kulede kartlarin ve takili esyalarin actigi kilitler.
 *
 * Sunucunun `collectTowerGrants` kuraliyla ayni: genel kart her yapiya,
 * etiketli kart uyan kuleye, esya yalnizca takildigi kuleye. Kilitler bir kume oldugu icin ayni kilidi ikinci
 * kez vermek hicbir sey eklemiyor; arayuz ve vitrin bunu buradan okuyor.
 */
export function getTowerGrantedUnlocks(options: {
  tower: CardTowerProfile;
  ownedCardIds: readonly string[];
  equippedItemIds?: readonly string[];
}) {
  const unlocks = new Set<Unlock>();
  for (const cardId of options.ownedCardIds) {
    const card = getCardDefinition(cardId);
    if (card && ownedCardAppliesToTower(card, options.tower)) for (const unlock of card.unlocks ?? []) unlocks.add(unlock);
  }
  for (const itemId of options.equippedItemIds ?? []) {
    for (const unlock of getShopItem(itemId)?.unlocks ?? []) unlocks.add(unlock);
  }
  return unlocks;
}

/**
 * Kart cekilisinin "kilidi esyadan zaten geliyor" girdisi
 * (`isCardUnlockAlreadyOwned`): her kulenin takili esyalarinin kilitleri.
 * Desteden gelen kartlar burada yok -- sahip olunan kart zaten cekilise girmiyor.
 */
export function getOwnedItemUnlocks(
  towers: ReadonlyArray<{ definition: CardTowerProfile; equippedShopItemIds?: readonly string[] }>
): CardDrawOwnedUnlocks {
  return {
    towers: towers.map((tower) => ({
      tower: tower.definition,
      unlocks: getTowerGrantedUnlocks({ tower: tower.definition, ownedCardIds: [], equippedItemIds: tower.equippedShopItemIds ?? [] })
    }))
  };
}

/** Esyanin vaat ettigi her kilit zaten acik mi. Kilit vermeyen esya hicbir zaman. */
export function isShopItemUnlockRedundant(item: ShopItem, unlocks: ReadonlySet<Unlock>) {
  return (item.unlocks?.length ?? 0) > 0 && item.unlocks!.every((unlock) => unlocks.has(unlock));
}

/**
 * Esyanin kilidi oyuncunun kartlarindan zaten geliyor mu.
 *
 * Vitrin sorusu: esya takilabilecegi **her** kulede kartlarin zaten actigi
 * kilidi veriyorsa satin almak altini bosa harcamak. Av Refleksi alinmisken
 * Jiroskop, Zafer Sarhoslugu alinmisken Zafer Serisi boyle.
 * Takilabilecegi kule yoksa genel kartlara bakiliyor -- sonra kurulacak
 * her kulede de acik olacak olan yalnizca onlar.
 */
export function isShopItemAlreadyUnlocked(item: ShopItem, ownedCardIds: readonly string[], towers: readonly CardTowerProfile[]) {
  if (!item.unlocks?.length || ownedCardIds.length === 0) return false;
  const eligible = towers.filter((tower) => shopItemAppliesToTower(item, tower));
  if (eligible.length === 0) {
    const globalUnlocks = new Set<Unlock>();
    for (const cardId of ownedCardIds) {
      const card = getCardDefinition(cardId);
      if (card?.scope.kind === "global") for (const unlock of card.unlocks ?? []) globalUnlocks.add(unlock);
    }
    return isShopItemUnlockRedundant(item, globalUnlocks);
  }
  return eligible.every((tower) => isShopItemUnlockRedundant(item, getTowerGrantedUnlocks({ tower, ownedCardIds })));
}

/**
 * `marksAvailable` kart cekilisindekiyle ayni anlamda; bkz. `drawCards`.
 * `ownedCardIds` verilirse kilidi kartlardan zaten gelen esya olu agirlik alir
 * (`isShopItemAlreadyUnlocked`).
 */
/*
 * `excludeItemIds`: bu cekiliste hic sunulmayacak esyalar (ogretici).
 * `loadout`: kule esyalarinin kule basina sinirlari icin; bkz. `isShopItemAvailable`.
 */
/*
 * `buildableTowers`: oyuncunun kurabilecegi yapilar (operatorun kadrosu ve
 * ortak yapilar). Verilirse kule esyasi ancak bunlardan en az birinde is
 * goruyorsa vitrine girer (`isShopItemUsefulOnTower`); oynanabilir
 * operatorlerde hicbir kulede is gormeyen esya hic cikmiyor. Suzgec cekilisten
 * once ve katalog sirasini koruyarak isliyor: ayni zar ayni teklifi verir.
 */
export function drawShopOffers(options: { preferredAxes: TowerAxis[]; towers: CardTowerProfile[]; buildableTowers?: readonly CardTowerProfile[]; ownedItemIds: string[]; ownedCardIds?: readonly string[]; marksAvailable?: boolean; excludeItemIds?: readonly string[]; loadout?: ShopItemLoadout; count?: number; wave?: number; random?: () => number }) {
  const random = options.random ?? Math.random;
  const excluded = new Set(options.excludeItemIds ?? []);
  const buildable = options.buildableTowers;
  const finalWave = options.wave !== undefined && options.wave >= FINAL_WAVE;
  const pool = shopCatalog.filter((item) => !excluded.has(item.id)
    && !(finalWave && isWaveEndOnlyChoice(item))
    && isShopItemAvailable(item, options.ownedItemIds, options.loadout)
    && (!buildable || buildable.some((tower) => isShopItemUsefulOnTower(item, tower))));
  const result: ShopItem[] = [];
  while (result.length < (options.count ?? SHOP_OFFER_COUNT) && pool.length > 0) {
    const weights = pool.map((item) => {
      const axisWeight = item.axes.some((axis) => options.preferredAxes.slice(0, 2).includes(axis)) ? 2 : 1;
      const deadWeight = (item.scope.kind === "tagged" && !options.towers.some((tower) => shopItemAppliesToTower(item, tower)))
        || (options.marksAvailable === false && isMarkOnlyChoice(item))
        || (options.ownedCardIds !== undefined && isShopItemAlreadyUnlocked(item, options.ownedCardIds, options.towers)) ? 0.15 : 1;
      return axisWeight * deadWeight * getShopItemOfferWeight(item);
    });
    let roll = random() * weights.reduce((sum, value) => sum + value, 0);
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

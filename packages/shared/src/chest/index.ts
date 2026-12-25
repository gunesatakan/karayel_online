/**
 * Esya sandigi (sahibin karari, 2026-12-25).
 *
 * Oyun durmuyor; oyuncu istedigi an altin verip sandik aciyor. Icinden
 * `SHOP_OFFER_COUNT` farkli esya cikiyor, her birinin kendi fiyati var ve
 * istenen kadari aliniyor. Satilmayan esyalar altinla degistirilebiliyor
 * (`getShopRerollPrice`, her degisimde pahalaniyor); hepsi alininca yeni
 * sandik gerekiyor.
 *
 * Iki tur esya ayni sandiktan cikiyor:
 * - Kule esyasi (`shopCatalog`): alinirken tek bir kuleye takiliyor, ucuz.
 * - Genel esya (`globalItemCatalog`): eskiden dalga sonunda bedava secilen
 *   kartlar. Butun takima, isciye, nexusa ya da haritaya isledigi icin
 *   pahali. Kimligi, etkisi ve sinirlari kart katalogundan geliyor; burada
 *   yalnizca fiyat ekleniyor.
 */
import { cardCatalog, drawCards, getCardRarity, type CardDefinition, type CardRarity } from "../cards/index.js";
import { SHOP_OFFER_COUNT, drawShopOffers, getShopItem, wavePrice, type ShopItem } from "../shop/index.js";

/** Sandigi acmanin 1. dalgadaki bedeli; esya fiyatlari gibi dalgayla artiyor. */
export const CHEST_PRICE = 80;
/** Genis Arama varken sandiktan cikan esya sayisi. */
export const WIDE_CHEST_OFFER_COUNT = SHOP_OFFER_COUNT + 1;
/** Sandiktaki her yerin genel esya olma ihtimali. */
export const CHEST_GLOBAL_CHANCE = 1 / 3;

/** Genel esyanin nadirlige gore 1. dalga fiyati. Kule esyalarinin ortancasi 100. */
export const GLOBAL_ITEM_PRICE: Record<CardRarity, number> = {
  common: 300,
  uncommon: 450,
  rare: 650,
  epic: 900,
  legendary: 1400
};
/** Yiginli genel esyanin her yeni kopyasi bu katla pahalaniyor. */
export const GLOBAL_ITEM_PRICE_GROWTH = 1.35;
/** Nadirligi degerini anlatmayan genel esyalar: her dalga altin getirenler ve kirilmaz kare. */
const GLOBAL_ITEM_PRICE_OVERRIDES: Readonly<Record<string, number>> = {
  "muharebe-odenegi": 600,
  "garnizon-maasi": 450,
  "temiz-sicil": 800,
  "vadeli-mevduat": 800,
  "riskli-yatirim": 250,
  bariyer: 700
};

export function getChestPrice(wave: number) {
  return wavePrice(CHEST_PRICE, wave);
}

function toGlobalItem(card: CardDefinition): ShopItem {
  return {
    id: card.id,
    // Ad ve aciklama kart katalogundan okunuyor: istemci orayi dile ceviriyor.
    get name() { return card.name; },
    get description() { return card.description; },
    category: "global",
    price: GLOBAL_ITEM_PRICE_OVERRIDES[card.id] ?? GLOBAL_ITEM_PRICE[getCardRarity(card)],
    axes: card.axes,
    scope: card.scope,
    repeatable: card.stackable,
    maxStacks: card.maxStacks,
    priceGrowth: GLOBAL_ITEM_PRICE_GROWTH,
    effects: card.effects,
    unlocks: card.unlocks,
    ...(getCardRarity(card) === "legendary" ? { rarity: "legendary" as const } : {})
  };
}

export const globalItemCatalog: readonly ShopItem[] = cardCatalog.map(toGlobalItem);
const globalItemsById = new Map(globalItemCatalog.map((item) => [item.id, item]));

/** Sandiktan cikabilen esya: kule esyasi ya da genel esya. */
export function getChestItem(itemId: string): ShopItem | undefined {
  return getShopItem(itemId) ?? globalItemsById.get(itemId);
}

/**
 * Genel esyanin fiyati. Hemen ya da vadeli altin veren esya dalgayla
 * pahalanmiyor: verdigi altin da sabit, yoksa gec oyunda zarar ettirirdi.
 */
export function getGlobalItemPrice(item: ShopItem, ownedCardIds: readonly string[], wave = 1) {
  const pick = cardCatalog.find((card) => card.id === item.id)?.onPick;
  const count = ownedCardIds.reduce((total, id) => total + Number(id === item.id), 0);
  return wavePrice(item.price * (item.priceGrowth ?? 1) ** count, pick?.gold || pick?.deposit ? 1 : wave);
}

/**
 * Sandigin icindekiler. Her yer ayri zarla kule ya da genel esya oluyor;
 * bir katalog yetmezse eksik kalan yer oburunden doluyor. Ayni esya iki kez
 * cikmiyor. Kule esyalari once, genel esyalar sonda.
 */
export function drawChestOffers(options: {
  count?: number;
  random?: () => number;
  shop: Omit<Parameters<typeof drawShopOffers>[0], "count" | "random">;
  cards: Omit<Parameters<typeof drawCards>[0], "count" | "random">;
}): ShopItem[] {
  const random = options.random ?? Math.random;
  const count = Math.max(0, options.count ?? SHOP_OFFER_COUNT);
  let globals = 0;
  for (let slot = 0; slot < count; slot += 1) if (random() < CHEST_GLOBAL_CHANCE) globals += 1;
  const cards = drawCards({ ...options.cards, count: globals, random });
  const items = drawShopOffers({ ...options.shop, count: count - cards.length, random });
  const missing = count - cards.length - items.length;
  if (missing > 0) {
    const taken = cards.map((card) => card.id);
    cards.push(...drawCards({ ...options.cards, count: missing, random, excludeCardIds: [...(options.cards.excludeCardIds ?? []), ...taken] })
      .filter((card) => !taken.includes(card.id)));
  }
  return [...items, ...cards.flatMap((card) => globalItemsById.get(card.id) ?? [])];
}

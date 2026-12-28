import { ULTIMATE_POWER_MAX_LEVEL, getAtakanAutomationMs, getUltimatePowerMultiplier } from "../balance/index.js";
import type { CardTowerProfile } from "../cards/index.js";
import { enPlural, lt } from "../i18n/index.js";
import { HIRABLE_WORKER_ROLES, WORKER_ROLE_LABELS, type HirableWorkerRole } from "../logistics/index.js";
import { MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER, canEquipShopItem, getExclusiveShopItemId, getShopItem, getShopItemTowerLimit, type EquipShopItemFailure, type ShopItem } from "../shop/index.js";
import { SHOP_ITEM_NEEDS, describeShopItemNeed, type ShopItemNeed } from "../shop/compatibility.js";
import { WORKER_DEVELOPMENT_CELLS } from "../worker-skills.js";
import type { FeedbackKind } from "./index.js";

/**
 * Sunucu onaylarinin karsiligi.
 *
 * Sunucu magaza alimini, esya takmayi, onarimi, ulti gucunu ve isci agaci
 * hucresini yapan oyuncuya zaten onayliyordu; istemcide bunlari dinleyen tek
 * satir yoktu. Altin gidiyor, cekmece yeniden kuruluyor, baska hicbir sey
 * olmuyordu -- harcanan altin bir seye donusmuyormus gibi. Kart secimi ayni
 * sorunu `card:applied` ile cozmustu (toast + kule atimi); bu modul ayni dili
 * bes onaya tasiyor.
 *
 * Saf: mesaj ve istemcinin bildigi baglam (kule adi, takilabilecek kule
 * sayisi) giriyor, toast metni, ses ve atim tarifi cikiyor. Testler metnin
 * sunucunun gercek yuklerinden kuruldugunu dogrudan olcebilsin diye burada.
 *
 * Yalnizca dogruyu soyluyor: sayi sisirilmiyor, ulti carpani sunucunun
 * kullandigi fonksiyondan, "N kulene takilabilir" sunucunun takma kuralindan.
 */

/** Sunucunun `shop:purchased` yuku (MatchRoom `buyShopItem`). */
export type ShopPurchasedMessage = {
  itemId?: string;
  price?: number;
  /** Alinirken takildigi kule. */
  towerId?: string;
  /** Bu alimla gizli bir birlesim oldu (`SHOP_FUSIONS`): kuledeki yeni esya. */
  fusedItemId?: string;
};
/** `shop:equip-rejected` (MatchRoom `buyShopItem`, `creativeToggleItem`). */
export type EquipRejectedMessage = {
  itemId?: string;
  towerId?: string;
  reason?: EquipShopItemFailure;
  /** `incompatibleTower` icin esyanin istedigi kule yetenegi; kisa sebep buradan. */
  need?: ShopItemNeed;
  /** Sunucu metninin anahtari (`equip.incompatible.<ihtiyac>`) ve Turkcesi. */
  key?: string;
  message?: string;
};
/** `structure:repaired` (MatchRoom `repairStructure`). */
export type StructureRepairedMessage = { towerId?: string; cost?: number };
/** `structure:repairedAll` (MatchRoom "Tumunu Onar"): tek ozet, N toast degil. */
export type StructureRepairedAllMessage = { count?: number; cost?: number; towerIds?: string[] };
/** `ultimate:upgraded` (MatchRoom `upgradeUltimatePower`). */
export type UltimateUpgradedMessage = { level?: number; cost?: number };
/** `worker:development-unlocked` (MatchRoom `unlockWorkerDevelopment`). */
export type WorkerDevelopmentUnlockedMessage = { role?: string; skillId?: string; cost?: number };

/**
 * Kule atiminin dili.
 *
 * "equip" guclu atim: esya kuleye kalici baglaniyor.
 * "repair" hafif atim ve kulenin can cubuguyla birlikte oynuyor.
 */
export type ConfirmationPulseStyle = "equip" | "repair";

export type ConfirmationSfxKind = Extract<FeedbackKind, "purchase" | "equip" | "repair" | "upgrade">;

export type ServerConfirmationCue = {
  text: string;
  /** Toast suresi (ms). */
  durationMs: number;
  /** Yonetmenin sesi; yoksa sessiz (ret gibi). */
  sfx?: ConfirmationSfxKind;
  /** Perde basamagi: kademe buyudukce ses yukseliyor. */
  step: number;
  pulse?: { towerId: string; style: ConfirmationPulseStyle };
};

/** Toast'un varsayilan suresi; `showNotice` ile ayni. */
export const CONFIRMATION_NOTICE_MS = 3200;
/**
 * Talimat tasiyan toast daha uzun kaliyor: "bir yol karesi sec" okunup
 * uygulanacak bir sey, yalnizca bir haber degil.
 */
export const CONFIRMATION_INSTRUCTION_MS = 4200;
/** Isci agacinda bir kademe ses perdesinde iki basamak: 3 / 6 / 9 hucreleri buyudukce yukseliyor. */
const WORKER_TIER_PITCH_STEPS = 2;

/**
 * Esyanin su an takilabilecegi kule sayisi.
 *
 * Sunucunun satin alma kurali (`canEquipShopItem`): uyumlu kule, bos yuva ve
 * esyanin kule basina siniri. Sifirsa esya satin alinamiyor; vitrin dugmeyi
 * bu sayiyla kapatiyor.
 */
export function countEquippableTowers(
  item: ShopItem,
  towers: ReadonlyArray<{ definition: CardTowerProfile; equippedItemIds?: readonly string[] }>
) {
  let count = 0;
  for (const tower of towers) {
    if (canEquipShopItem(item, tower.definition, tower.equippedItemIds ?? []).ok) count += 1;
  }
  return count;
}

/** Magaza alimi: esya alinirken takiliyor; tek onay, guclu atim ve takma sesi. */
export function getShopPurchaseCue(
  message: ShopPurchasedMessage,
  context: { towerName?: string } = {}
): ServerConfirmationCue | undefined {
  const item = message?.itemId ? getShopItem(message.itemId) : undefined;
  if (!item || !message.towerId) return undefined;
  const name = context.towerName?.trim();
  const fused = message.fusedItemId ? getShopItem(message.fusedItemId) : undefined;
  if (fused) {
    return {
      text: lt(`İki eşya birleşti: ${fused.name}`, `Two items merged: ${fused.name}`),
      durationMs: CONFIRMATION_INSTRUCTION_MS,
      sfx: "upgrade",
      step: 0,
      pulse: { towerId: message.towerId, style: "equip" }
    };
  }
  return {
    text: name ? lt(`${item.name} takıldı · ${name}`, `${item.name} equipped · ${name}`) : lt(`${item.name} kuleye takıldı`, `${item.name} equipped on a tower`),
    durationMs: CONFIRMATION_NOTICE_MS,
    sfx: "equip",
    step: 0,
    pulse: { towerId: message.towerId, style: "equip" }
  };
}

/**
 * Takma reddedildi: esya alinmadi, altin kesilmedi. Kisa sebep; ses yok:
 * hata icin ayri bir ses dili yok ve bu an odul degil.
 */
export function getEquipRejectedCue(message: EquipRejectedMessage): ServerConfirmationCue | undefined {
  const item = message?.itemId ? getShopItem(message.itemId) : undefined;
  if (!item) return undefined;
  const text = message.reason === "towerFull"
    ? lt(`Bu kulede boş yuva yok · en fazla ${MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER} eşya`, `No free slot on this tower · max ${MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER} items`)
    : message.reason === "incompatibleTower"
      ? message.need && (SHOP_ITEM_NEEDS as readonly string[]).includes(message.need)
        ? lt(`${item.name} bu kuleye takılamaz · ${describeShopItemNeed(message.need)}`, `${item.name} cannot go on this tower · ${describeShopItemNeed(message.need)}`)
        : lt(`${item.name} bu kuleye takılamaz`, `${item.name} cannot go on this tower`)
      : message.reason === "itemLimit"
        ? lt(`${item.name} bir kuleye en fazla ${getShopItemTowerLimit(item)} kez takılır`, `${item.name}: max ${getShopItemTowerLimit(item)} per tower`)
        : message.reason === "itemConflict"
          ? lt(
            `${item.name}, ${getShopItem(getExclusiveShopItemId(item.id) ?? "")?.name ?? "karşıt eşya"} ile aynı kuleye takılamaz`,
            `${item.name} cannot share a tower with ${getShopItem(getExclusiveShopItemId(item.id) ?? "")?.name ?? "its opposing item"}`
          )
          : lt(`${item.name} takılamadı`, `${item.name} could not be equipped`);
  return { text, durationMs: CONFIRMATION_NOTICE_MS, step: 0 };
}

/** Onarim: kule tam cana dondu. Bedel toast'ta, cunku altin cipi yalnizca dususu gosteriyor. */
export function getStructureRepairCue(message: StructureRepairedMessage, towerName?: string): ServerConfirmationCue | undefined {
  if (!message?.towerId) return undefined;
  const name = towerName?.trim() || lt("Yapı", "Structure");
  const cost = Math.round(Number(message.cost));
  return {
    text: Number.isFinite(cost) && cost > 0 ? lt(`${name} onarıldı (${cost}g)`, `${name} repaired (${cost}g)`) : lt(`${name} onarıldı`, `${name} repaired`),
    durationMs: CONFIRMATION_NOTICE_MS,
    sfx: "repair",
    step: 0,
    pulse: { towerId: message.towerId, style: "repair" }
  };
}

/**
 * "Tumunu Onar" ozeti: "N yapı onarıldı · Xg". Atim her onarilan kuleye
 * istemcide ayrica (`towerIds`); tek ses, tek toast.
 */
export function getStructureRepairAllCue(message: StructureRepairedAllMessage): ServerConfirmationCue | undefined {
  const count = Math.round(Number(message?.count));
  if (!Number.isFinite(count) || count <= 0) return undefined;
  const cost = Math.round(Number(message.cost));
  const costText = Number.isFinite(cost) && cost > 0 ? ` · ${cost}g` : "";
  return {
    text: lt(`${count} yapı onarıldı${costText}`, `${count} ${enPlural(count, "structure", "structures")} repaired${costText}`),
    durationMs: CONFIRMATION_NOTICE_MS,
    sfx: "repair",
    step: 0
  };
}

/**
 * Ulti gucu kademesi.
 *
 * Carpan sunucunun ulti hasarinda kullandigi fonksiyondan, dugmedeki
 * "Ulti Gücü ×N" yazisiyla ayni dilde. Kademe buyudukce ses yukseliyor:
 * yatirimin buyudugu kulakla da duyulsun.
 */
export function getUltimateUpgradeCue(message: UltimateUpgradedMessage, characterId?: string): ServerConfirmationCue | undefined {
  const level = Math.floor(Number(message?.level));
  if (!Number.isFinite(level) || level < 1) return undefined;
  const clamped = Math.min(ULTIMATE_POWER_MAX_LEVEL, level);
  return {
    text: characterId === "warrior" ? lt(
      `Tam Otomasyon ${(getAtakanAutomationMs(clamped) / 1000).toLocaleString("tr-TR")} sn! · kademe ${clamped}/${ULTIMATE_POWER_MAX_LEVEL}`,
      `Full Automation ${getAtakanAutomationMs(clamped) / 1000} s! · tier ${clamped}/${ULTIMATE_POWER_MAX_LEVEL}`
    ) : lt(
      `Ulti Gücü ×${getUltimatePowerMultiplier(clamped)}! · kademe ${clamped}/${ULTIMATE_POWER_MAX_LEVEL}`,
      `Ultimate Power ×${getUltimatePowerMultiplier(clamped)}! · tier ${clamped}/${ULTIMATE_POWER_MAX_LEVEL}`
    ),
    durationMs: CONFIRMATION_NOTICE_MS,
    sfx: "upgrade",
    step: clamped - 1
  };
}

/**
 * Isci agaci hucresi.
 *
 * Hucrenin adi ve kademesi agacin kendi tablosundan, sunucunun kademe
 * hesabiyla ayni (`floor(hucre / 3)`). Bedel XP; altin degil.
 */
export function getWorkerDevelopmentCue(message: WorkerDevelopmentUnlockedMessage): ServerConfirmationCue | undefined {
  const role = message?.role;
  if (!role || !(HIRABLE_WORKER_ROLES as readonly string[]).includes(role)) return undefined;
  const cells = WORKER_DEVELOPMENT_CELLS[role as HirableWorkerRole];
  const cellIndex = cells.findIndex((cell) => cell.options?.some((option) => option.id === message.skillId));
  const skill = cellIndex < 0 ? undefined : cells[cellIndex].options?.find((option) => option.id === message.skillId);
  if (!skill) return undefined;
  const tier = Math.floor(cellIndex / 3);
  const cost = Math.round(Number(message.cost));
  const label = WORKER_ROLE_LABELS[role as HirableWorkerRole];
  return {
    text: Number.isFinite(cost) && cost > 0
      ? lt(`${label} · ${skill.name} açıldı (${cost} XP)`, `${label} · ${skill.name} unlocked (${cost} XP)`)
      : lt(`${label} · ${skill.name} açıldı`, `${label} · ${skill.name} unlocked`),
    durationMs: CONFIRMATION_NOTICE_MS,
    sfx: "upgrade",
    step: tier * WORKER_TIER_PITCH_STEPS
  };
}

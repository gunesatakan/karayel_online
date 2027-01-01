import type { TowerDefinition } from "../characters/common/types.js";
import { towerNeverAttacks } from "../ballistics/index.js";
import { isOperationalTower } from "../tower-rules.js";

/**
 * Sunucu (warrior-2): Yuk Dengeleme (sahibin karari, 8 Aralik 2026).
 *
 * Sunucu ates etmiyor; en fazla iki kuleye bagli (haritanin her yerinden,
 * ucuncu bag en eskisini dusuruyor, ayni kuleye dokunmak bagi kaldiriyor).
 * Bagli kule (A) kendi menzilinde hedef bulamazsa ortaginin (B) o an nisan
 * aldigi dusmana atiyor (A onu hedefleyebiliyorsa). A hedefe donuyor; atis
 * B'nin namlusundan, baktigi yone cikiyor (sahibin istegi, 2027-01-01: hicbir
 * atis namludan yamuk cikmaz). B'nin namlusu yoksa (aura) B'nin konumundan ve
 * menzilinde, A'nin hedefleme kipiyle secilen dusmana. A kendi atis araligi ve kendi
 * mermi/enerji/isisiyla atiyor; B hicbir sey harcamiyor.
 *
 * - Hasar A'nin hasarindan Sunucu'nun kaybi kadar eksik (seviyesinden, en az 1;
 *   kart, esya ve yalnizlik A'nin). Ayni cifti birden cok Sunucu bagliyorsa en
 *   yuksek seviyelisi.
 * - Oldurme, altin, deneyim ve yiginlar A'nin.
 * - Sunucu aktarim yaparken saniyede 12 enerji cekiyor: atis basina
 *   12 x A'nin atis araligi (sn). Yetmezse aktarim yok; bosta enerji yakmiyor.
 * - Aktaran yalnizca standart tek hedef atis (varsayilan balistik yurutucu) ve
 *   Debug Lazer'in normal isini (`canTowerRelayThroughServer`).
 */

/** Sunucu ayni anda en fazla bu kadar kuleye bagli. */
export const SERVER_LINK_LIMIT = 2;

/** Sunucu'nun en yuksek seviyesi: aktarilan atis tam hasarla iniyor. */
export const SERVER_RELAY_FULL_LEVEL = 10;

/** Sunucu'nun aktarim yaparken cektigi enerji (oyun saniyesi basina). */
export const SERVER_RELAY_ENERGY_PER_SECOND = 12;

/**
 * Aktarim kaybi (hasar puani): 1. seviyede 9, her seviyede 1 eksik, 10.
 * seviyede 0. Yuzde yerine duz sayi (sahibin karari, 2026-12-25).
 */
export function getServerRelayDamageLoss(level: number) {
  return SERVER_RELAY_FULL_LEVEL - Math.min(Math.max(Math.round(Number.isFinite(level) ? level : 1), 1), SERVER_RELAY_FULL_LEVEL);
}

/** Aktarilan atisin hasari: ates edenin hasari eksi kayip, en az 1. */
export function getServerRelayDamage(damage: number, loss: number) {
  return damage > 0 ? Math.max(1, damage - Math.max(0, loss)) : 0;
}

/** Bir aktarilan atisin Sunucu'dan cektigi enerji: 12 x atanin atis araligi (sn). */
export function getServerRelayShotEnergy(fireIntervalMs: number) {
  return SERVER_RELAY_ENERGY_PER_SECOND * Math.max(0, Number.isFinite(fireIntervalMs) ? fireIntervalMs : 0) / 1000;
}

/**
 * Sunucu'nun seviye atlamasindaki deneyim carpani (hedef seviyeye gore):
 * 2-5. seviye x1, 6-9. seviye x2, 10. seviye x4. Normal bedelle toplam 6.660
 * yerine 14.504: 10. seviyenin %100'u "cok zor" olsun (sahibin karari).
 * Altin bedeli normal tablo.
 */
export function getServerLevelExpMultiplier(targetLevel: number) {
  if (targetLevel >= 10) return 4;
  if (targetLevel >= 6) return 2;
  return 1;
}

/**
 * Kendi dongusu olan, aktarmayan kuleler: Melis'in Oluler Bagi (yeralti) ve
 * Kirik Ayna (ayna patlamasi). Yurutucusu ozel olanlar, auralar ve hedefe
 * kilitlenenler ayrica eleniyor.
 */
const SERVER_RELAY_OWN_CYCLE_IDS: ReadonlySet<string> = new Set(["archer-4", "archer-5"]);

type RelayDefinition = Pick<TowerDefinition, "id" | "fireIntervalMs" | "resourceProvider" | "engine">;

/**
 * Kule Sunucu uzerinden aktarabilir mi (A olarak): yalnizca standart tek hedef
 * atis (varsayilan balistik yurutucu) ve Debug Lazer'in normal isini.
 *
 * Aktarmayanlar: aura kuleleri (Izolasyon, Saray Arsivi, Abarti), kaynak
 * binalari, duvar ve ates etmeyen yapilar, Sunucu'nun kendisi, ozel
 * yurutuculu kuleler (yorunge, Sentez, Gosteri, Kin, lanet, fisilti) ve kendi
 * hedef kilidi ya da dongusu olanlar (Hedefci, Parlama, Oluler Bagi, Kirik
 * Ayna). Takim arkadasinin kulesinde de ayni kural.
 */
export function canTowerRelayThroughServer(definition: RelayDefinition) {
  if (definition.resourceProvider || !isOperationalTower(definition) || towerNeverAttacks(definition)) return false;
  const engine = definition.engine;
  if (engine?.auras?.length || engine?.locksTarget || engine?.resourceProvider) return false;
  if (SERVER_RELAY_OWN_CYCLE_IDS.has(definition.id)) return false;
  const executor = engine?.attack.executor ?? "ballistic";
  return executor === "ballistic" || executor === "debug-laser";
}

/**
 * Kulenin menzili aktarim alani olabilir mi (B olarak): ates eden ya da aura
 * yuruten her kule. Kaynak binasi, duvar, Tamir Merkezi ve depo bir menzil
 * tasimiyor; Sunucu'ya Sunucu baglanamiyor.
 */
export function canTowerHostServerRelay(definition: RelayDefinition) {
  return !definition.resourceProvider && !definition.engine?.resourceProvider && isOperationalTower(definition) && !towerNeverAttacks(definition);
}

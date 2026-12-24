import type { TowerDefinition } from "../../common/types.js";
import { attachTowerEngine } from "../../common/engine.js";
import { ISOLATION_SLOW_FRACTION_LEVEL_1, ISOLATION_SLOW_FRACTION_LEVEL_10, NON_FIRING_INTERVAL_MS, TRACKING_MARK_DAMAGE_PER_STACK } from "../../../tower-rules.js";
import { SERVER_RELAY_DAMAGE_BY_LEVEL } from "../../../server-relay/index.js";

/** Takip isaretinin yuzdesi: yigin sayisi kadar kat (1, 2, 3). */
const trackingPercent = (stacks: number) => Math.round(TRACKING_MARK_DAMAGE_PER_STACK * stacks * 100);

/** Sunucu'nun aktarim gucu (yuzde), seviyeye gore. */
const relayPercent = (level: number) => Math.round(SERVER_RELAY_DAMAGE_BY_LEVEL[level - 1] * 100);

const color = 0x22c55e;

/**
 * AttackLord kulelerinin seviye basina menzil artisi: ortak artisin (11) yarisi.
 * Taban menzil yariya indirildi; artis da yarilaninca her seviyede menzil
 * eski degerin tam yarisi oluyor (sahibin istegi).
 */
const ATAKAN_RANGE_PER_LEVEL = 5.5;

export const atakanTowers: TowerDefinition[] = ([
  {
    id: "warrior-1",
    characterId: "warrior",
    name: "Takipçi",
    role: "Hasar ve işaretleme",
    description: `AttackLord'un takım hasarını açan temel kulesi. Dengeli tek hedef hasarı verir ve vurduğu düşmana Takipte işareti koyar. İşaretli düşman yalnızca AttackLord'dan değil, takımdaki tüm kulelerden %${trackingPercent(1)} fazla hasar alır (5. seviyede %${trackingPercent(2)}, 10. seviyede %${trackingPercent(3)}); bu yüzden erken kurulup dalganın önünü işaretlemesi beklenir. Hava hedeflerini de vurabilir.`,
    classType: "damage",
    damageType: "physical",
    hitType: "projectile",
    cost: 42,
    upgradeCost: 32,
    range: 56,
    damage: 2,
    damageByLevel: [2, 3, 3, 3, 3, 4, 4, 4, 5, 5],
    fireIntervalMs: 720,
    projectileSpeed: 340,
    aoeRadius: 0,
    slowMs: 0,
    color
  },
  {
    id: "warrior-2",
    characterId: "warrior",
    name: "Sunucu",
    role: "Yük dengeleme",
    description: `Kendisi saldırmaz; haritanın her yerinden iki kuleye bağlanır. Bağlı kule kendi menzilinde hedef bulamazsa ortağının menzilindeki düşmana ateş eder: hedefe döner, atış ortağın üstünden çıkar. Aktarılan atış ateş eden kulenin hasarının %${relayPercent(1)}'ü kadardır (her seviyede +5 puan, 10. seviyede %${relayPercent(10)}); kartlar, eşyalar ve yalnızlık geçerli, öldürme ve altın ateş edene yazılır. Ateş eden kule kendi atış hızıyla atar, kendi mermisini ve ısısını harcar; ortak hiçbir şey harcamaz. Aktarım Sunucu'nun enerjisini hızla tüketir (her aktarılan atışta, ateş edenin atış aralığı boyunca); Sunucu boştayken enerji yakmaz, enerjisi yetmezse aktarım olmaz. Aktaranlar tek hedefe mermi atan kuleler ve Debug Lazer'in normal ışınıdır; aura kuleleri ve kendi döngüsü olan kuleler aktarmaz. 6–9. seviyelerin deneyim bedeli iki, 10. seviyeninki dört kat. AttackLord'un yalnızlık pasifinden etkilenmez.`,
    classType: "hybrid",
    damageType: "electric",
    hitType: "impact",
    cost: 74,
    upgradeCost: 54,
    range: 844,
    damage: 0,
    fireIntervalMs: 980,
    projectileSpeed: 310,
    aoeRadius: 0,
    slowMs: 0,
    color
  },
  {
    id: "warrior-3",
    characterId: "warrior",
    name: "İzolasyon Kulesi",
    role: "Alan kontrolü",
    description: `Hiç hasar vermez, sadece yavaşlatır: 1. seviyede %${Math.round(ISOLATION_SLOW_FRACTION_LEVEL_1 * 100)}, her seviyede eşit artarak 10. seviyede %${Math.round(ISOLATION_SLOW_FRACTION_LEVEL_10 * 100)}. Çevresinde başka kule varken hedefleri tek tek yavaşlatır; tamamen yalnız bırakılırsa atışı bırakıp aynı güçte, sürekli açık bir yavaşlatma aurasına geçer. Hattın darboğazına tek başına kurulmak için tasarlanmıştır.`,
    classType: "control",
    damageType: "none",
    hitType: "aura",
    cost: 58,
    upgradeCost: 42,
    range: 52,
    damage: 0,
    fireIntervalMs: 620,
    projectileSpeed: 260,
    aoeRadius: 0,
    slowMs: 850,
    color
  },
  {
    id: "warrior-4",
    characterId: "warrior",
    name: "Obsesyon Kulesi",
    role: "Tek hedef hasarı",
    description: "Aynı düşmana üst üste vurdukça her vuruşta hasarını %20 artırır; hedef değiştiğinde birikim sıfırlanır. Bu yüzden hedefini rastgele seçmez, en kalın düşmanı önceliklendirir. Çarpma vuruşlu olduğu için seviye aldıkça atış hızı değil hasarı büyür.",
    classType: "damage",
    damageType: "psychic",
    hitType: "impact",
    cost: 108,
    upgradeCost: 60,
    range: 59,
    damage: 5,
    damageByLevel: [5, 6, 8, 9, 11, 13, 14, 16, 18, 20],
    fireIntervalMs: 760,
    projectileSpeed: 330,
    aoeRadius: 0,
    slowMs: 0,
    color
  },
  {
    id: "warrior-5",
    characterId: "warrior",
    name: "Debug Lazer",
    role: "Sürekli hasar",
    description: "Sık aralıklarla düşük miktarda ışık hasarı verir. Takipçi ile aynı hedefe vurduğunda Parçalanma tetikleyebilir. Takipte işaretli düşmanları önceliklendirir. Overdrive 5. seviyede açılır; 10. seviyede iki ışına ayrılır. İşaretli bir düşmanı öldürdüğünde 3 saniyeliğine overdrive'a geçip haritanın kenarına uzanan bir kirişe dönüşür: öldürdüğü düşmanın yönünden başlayıp saat yönünde tam tur atar; yavaş başlar, hızlanır, sonda yavaşlayıp başladığı yere döner ve geçtiği herkesi normal atış hızının iki katı sıklıkla vurur. 10. seviyede overdrive 4 saniye sürer ve kirişin yerine iki ışın çıkar: ikisi de aynı yönden başlar, biri saat yönünde diğeri tersine tam tur atıp başladıkları yerde buluşur. Birden fazla ışının altında kalan düşman her vuruşta bir kez hasar alır. Kesintisiz ateş ettikçe ısınır: 20 saniyelik pencerede 10 saniyeyi doldurursa 5 saniye aşırı ısınıp susar. Hava hedeflerini vuramaz.",
    classType: "damage",
    damageType: "light",
    hitType: "focus",
    cost: 75,
    upgradeCost: 78,
    range: 67,
    damage: 2,
    damageByLevel: [2, 2, 3, 3, 3, 4, 4, 5, 5, 6],
    fireIntervalMs: 272,
    projectileSpeed: 620,
    aoeRadius: 10,
    slowMs: 0,
    color
  },
  {
    id: "warrior-6",
    characterId: "warrior",
    name: "Ucube",
    role: "Geç oyun hasarı",
    description: "Geç oyun yatırımı. Çok pahalıdır ve kurulduğu anda maliyetini karşılamaz. Sahada durduğu sürece tamamlanan her 2 dalgada bir kalıcı olarak gelişir, son bonusunu 16. dalgada açar. Ayrıca aralıksız ateş ettikçe atış hızı stack'i toplar, hedefsiz kalırsa stack sıfırlanır. Erken kurup beslemek gerekir; geç kurmak boşa yatırımdır. Hava hedeflerini vurabilir.",
    classType: "damage",
    damageType: "electric",
    hitType: "impact",
    cost: 240,
    upgradeCost: 115,
    range: 59,
    damage: 1,
    damageByLevel: [1, 2, 2, 3, 3, 4, 4, 5, 6, 7],
    fireIntervalMs: 940,
    projectileSpeed: 370,
    aoeRadius: 0,
    slowMs: 0,
    color
  },
  {
    id: "warrior-7", characterId: "warrior", name: "Cephane Merkezi", role: "Mühimmat ikmali",
    description: "Taşınan enerji ve cephane hammaddesini tüketerek mühimmat üretir; lojistik işçisi ürünü sevkiyatı açık kulelere taşır.", classType: "support", damageType: "none", hitType: "none",
    cost: 48, upgradeCost: 30, range: 0, damage: 0, fireIntervalMs: NON_FIRING_INTERVAL_MS,
    projectileSpeed: 0, aoeRadius: 0, slowMs: 0, color: 0xf59e0b, resourceProvider: "ammunition"
  },
  {
    id: "warrior-8", characterId: "warrior", name: "Enerji Reaktörü", role: "Enerji ikmali",
    description: "Kristal işçilerinin getirdiği kristalleri enerji olarak depolar; enerji işçisi bu enerjiyi kulelere taşır.", classType: "support", damageType: "none", hitType: "none",
    cost: 53, upgradeCost: 33, range: 0, damage: 0, fireIntervalMs: NON_FIRING_INTERVAL_MS,
    projectileSpeed: 0, aoeRadius: 0, slowMs: 0, color: 0x22d3ee, resourceProvider: "energy"
  }
] satisfies Array<Omit<TowerDefinition, "engine">>).map((tower) => attachTowerEngine({ ...tower, rangePerLevel: ATAKAN_RANGE_PER_LEVEL }));

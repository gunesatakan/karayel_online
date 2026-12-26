/**
 * Bir yuk cikarmanin suresi.
 *
 * Once yarilandi (8 sn -> 16 sn), sonra fazla dusuk bulunup 1,5 kat geri
 * cekildi: 16 / 1,5 = 10,67 sn. Net sonuc ilk tabanin %75'i -- ayni ates
 * gucunu beslemek eskisinden bir tik fazla emek istiyor ama hat artik
 * nefessiz degil. Kapasiteler ayni yolu izledi (12 -> 6 -> 9).
 *
 * Sonra isci ekonomisi bir kez daha 1,5 kat hizlandi: cikarma 10,67 sn ->
 * 7,11 sn, kapasiteler 9 -> 13,5, 3 -> 4,5, 1,5 -> 2,25.
 *
 * Isci alimi, gelismis isci ve isci kartlari bu tabanin uzerine biniyor;
 * hepsi carpan oldugu icin oranlar korunuyor.
 */
export const RESOURCE_EXTRACTION_DURATION_MS = 7_111;
/** Kapasiteler de ayni yolu izledi; bkz. `RESOURCE_EXTRACTION_DURATION_MS`. */
export const LOGISTICS_WORKER_CAPACITY = 13.5;
export const ENERGY_LOGISTICS_WORKER_CAPACITY = 13.5;
export const AMMO_LOGISTICS_WORKER_CAPACITY = 4.5;
/**
 * Kesirli: 1'in 2,25 kati. Kesirli kapasite oyunda zaten olagan -- kart ve
 * esya carpanlari (orn. Seyyar Depo x1,4) her kapasiteyi kesirli yapiyor;
 * gosterim tabana yuvarliyor.
 */
export const AMMO_COLLECTOR_WORKER_CAPACITY = 2.25;
export const RESOURCE_PROVIDER_INITIAL_STOCK = 0;

/**
 * Iscinin cani.
 *
 * Isci dusmanla temas ettigi her saniye onun saldiri gucu kadar hasar alir;
 * yani bu sayi "kac saniye dayanir" demek. 60, en yaygin dusman olan grunt'in
 * (12) karsisinda bes saniye: kacirilan bir sizmayi fark edip yol degistirmeye
 * yetecek kadar, yol uzerinde durmayi bedava kilmayacak kadar.
 */
export const WORKER_MAX_HP = 60;

/**
 * Tamircinin saniyede onardigi can; onceki 6.75 degerinin bes kati.
 * Iscinin kati (`ADVANCED_WORKER_REPAIR_MULTIPLIER`) ve onarim hizi kartlari
 * bu tabanin uzerine biniyor.
 */
export const WORKER_REPAIR_PER_SECOND = 33.75;

/** Nexus Nobeti: tamircinin nexus onarim hizi; onceki 3 degerinin bes kati. */
export const WORKER_NEXUS_REPAIR_PER_SECOND = 15;

/**
 * Olen iscinin geri gelme suresi.
 *
 * Olum kalici degil ve bu bilincli: isciler oyuncunun tikladigi birimler
 * degil, kendi kendine yuruyen bir hat. Kalici kayip, oyuncunun
 * engelleyemedigi bir sebeple ekonomisinin durmasi olurdu -- olum bir donem
 * tam bu yuzden kaldirilmisti. Ceza sure: yirmi saniye eksik lojistik.
 *
 * Kurulum asamasinda sayaclar temizlenir, yani her dalga tam kadro baslar.
 */
export const WORKER_RESPAWN_MS = 20_000;
export const AMMO_FACTORY_INITIAL_ENERGY = 20;
/**
 * Isci alimi.
 *
 * Her oyuncu sekiz isciyle basliyor (sunucuda `STARTING_WORKERS`): dort
 * toplayici, dort baslangic binasina birer gorevli. Bedel her alimda buyur,
 * cunku ayni ise ust uste isci almak lojistigi tek eksende katlar.
 */
export const HIRABLE_WORKER_ROLES = ["crystalCollector", "energyTransport", "ammoCollector", "ammoTransport", "repairer"] as const;

export type HirableWorkerRole = (typeof HIRABLE_WORKER_ROLES)[number];

export const WORKER_ROLE_LABELS: Record<HirableWorkerRole, string> = {
  crystalCollector: "Toplama",
  energyTransport: "Taşıma",
  ammoCollector: "Mühimmat Toplayıcı",
  ammoTransport: "Mühimmat Taşıyıcı",
  repairer: "Tamirci"
};

export const WORKER_ROLE_DESCRIPTIONS: Record<HirableWorkerRole, string> = {
  crystalCollector: "Seçtiğin kaynaktan enerji, barut, mistik öz, güç kristali veya demir toplar.",
  energyTransport: "Seçtiğin binadan enerji veya seçtiğin mühimmat türünü kulelere taşır.",
  ammoCollector: "Mühimmat düğümlerinden ham madde toplar.",
  ammoTransport: "Üretilen mühimmatı kulelere taşır.",
  repairer: `Hasarlı yapıları altın harcamadan onarır: saniyede ${String(WORKER_REPAIR_PER_SECOND).replace(".", ",")} can. Yıkılan yapıyı diriltemez.`
};

/** Ilk iscinin bedeli. Tek tip isci var: eski gelismis isci, eski gelismis bedelle. */
export const WORKER_HIRE_BASE_COST = 400;

/**
 * Her alimin bir sonrakine ekledigi zam.
 *
 * Artis bir donem %5'ti ve pratikte hicbir sey ifade etmiyordu: sekizinci isci
 * 141 altina geliyordu, yani kadroyu buyutmenin bir bedeli yoktu ve dogru
 * oynanis her zaman "daha fazla isci" oluyordu.
 *
 * %10 cok yumusak bir egri: altinci isci 161, onuncu 236. Zam kadroyu
 * sinirlamiyor, yalnizca sonsuz bir kadroyu bedelsiz kilmiyor.
 *
 * Sahibin istegi (2026-11-24): zam yariya, %5. Kule kotasini doldurmak
 * yerine iki kuleyi en uste cikarmak daha verimliydi; sebeplerinden biri,
 * cok kuleye kaynak yetistirecek kadronun zamla pahalilasmasi. Yine sahibin
 * istegiyle (2026-12-26) bir kez daha yariya, %2,5: altinci isci 453, onuncu 500.
 */
export const WORKER_HIRE_COST_GROWTH = 1.025;

/**
 * Iscinin taban lojistik sayilarina gore katlari; her eksen kendi sabitinde.
 *
 * Bir donem iki kademe vardi: normal isci (taban sayilar) ve dort kat pahali
 * gelismis isci (bu katlar). Sahibin istegiyle (2026-12-26) normal isci kalkti;
 * her isci gelismis: alinanlar, baslangictakiler ve eski kayitlardakiler.
 *
 * Hepsi **hiz/kat** carpani: toplama carpani cikarma suresini boluyor
 * (7,11 sn -> 3,56 sn), onarim carpani saniyelik onarimi carpiyor.
 */
export const ADVANCED_WORKER_CAPACITY_MULTIPLIER = 3;
export const ADVANCED_WORKER_HEALTH_MULTIPLIER = 3;
export const ADVANCED_WORKER_MOVE_SPEED_MULTIPLIER = 1.5;
export const ADVANCED_WORKER_GATHER_SPEED_MULTIPLIER = 2;
export const ADVANCED_WORKER_REPAIR_MULTIPLIER = 2;

/** Alinmis bir isci: uzmanligi ilk agac seciminden sonra kesinlesir. */
export type HiredWorker = { role?: HirableWorkerRole; id?: string; skillIds?: import("../worker-skills.js").WorkerSkillId[] };

/** Siradaki iscinin bedeli; baslangic iscileri sayaca girmiyor. */
export function getWorkerHireCost(hiredCount: number) {
  return Math.round(WORKER_HIRE_BASE_COST * WORKER_HIRE_COST_GROWTH ** Math.max(0, hiredCount));
}

/**
 * Kartlar ve esyalar isledikten sonra siradaki iscinin bedeli.
 *
 * Iki taraf da bu fonksiyonu cagiriyor. Once sunucu kendi hesabini yapiyor,
 * arayuz de kendi formulunu yaziyordu; "Isci Pazarligi" alindiginda sunucu
 * indirimli tahsil ediyor ama cekmecede eski sayi duruyordu. Indirimi
 * gormek, indirimin kendisi kadar onemli -- gorulmeyen bir kartin alinmasi
 * icin bir sebep yok.
 */
export function getWorkerHireCostWithModifiers(hiredCount: number, costMultiplier = 1) {
  return Math.ceil(getWorkerHireCost(hiredCount) * Math.max(0, costMultiplier));
}

export function isHirableWorkerRole(value: unknown): value is HirableWorkerRole {
  return typeof value === "string" && (HIRABLE_WORKER_ROLES as readonly string[]).includes(value);
}

export function canHireWorker(hiredCount: number, gold: number) {
  return gold >= getWorkerHireCost(hiredCount);
}

export function advanceResourceExtraction(
  remainingMs: number | undefined,
  deltaMs: number,
  durationMs = RESOURCE_EXTRACTION_DURATION_MS
) {
  const nextRemainingMs = Math.max(0, (remainingMs ?? durationMs) - Math.max(0, deltaMs));
  return {
    remainingMs: nextRemainingMs,
    completed: nextRemainingMs === 0
  };
}

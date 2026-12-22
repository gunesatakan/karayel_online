import { lt, ltFixed } from "../i18n/index.js";
import { getArenaSize } from "../map.js";
import type { EnemyType } from "../index.js";

export const FINAL_WAVE = 20;
export const BASE_WAVE_ENEMY_COUNT = 11;

/**
 * Bir oyuncunun ayni anda ayakta tutabilecegi savas kulesi sayisi.
 *
 * Duvarlar buraya sayilmaz (`occupiesTowerSlot`); kontenjan hangi yirmi kuleyi
 * kuracagina dair karar icin var, zemin araclarini kisitlamak icin degil.
 *
 * Deger burada duruyor cunku iki yer birden okuyor: sunucu sinirlamayi
 * uyguluyor, `tools/simulate.mjs` ise bot ayni kontenjanla oynamazsa olctugu
 * zafer orani gercek oyunun orani olmuyor. Ikisi ayri sabit tasidigi surece
 * denge olcumu sessizce yanlis dayanaga oturuyordu.
 */
export const PLAYER_TOWER_LIMIT = 20;
/**
 * Dalga zorlugu artik kalinliktan kalabaliga kaydi.
 *
 * Onceki egride dusman sayisi dalga basina %11, cani %22 buyuyordu; 20. dalgada
 * 73 dusman vardi ama her biri 2951 canliydi. Bu, alan etkili ve kontrol
 * kulelerini anlamsizlastirip her seyi tek hedef DPS yarisina ceviriyordu.
 * Taban 11, sayi artisi %15 ve can artisi %17 ile ayni dalgada 157 dusman ve daha ince
 * govdeler oluyor: koni, halka ve yavaslatma kuleleri isini goruyor.
 */
export const ENEMY_COUNT_WAVE_MULTIPLIER = 1.15;
export const ENEMY_HP_WAVE_MULTIPLIER = 1.17;
/**
 * Oyuncu gucundeki degisimlerin dusman canina yansimasi.
 *
 * Taban egri (1.1 * 4 / 3) oyunun ilk dengesinden kalma; uzerine binen bu carpan
 * o zamandan beri oyuncu tarafinda olan her seyi karsilar:
 *
 * - Kartlarin yarisi duz stat olmaktan cikip davranis vermeye basladi (motora
 *   stack, aura, trigger, durum etkisi; isi ve enerji egrisi kartlari).
 * - Kule seviye egrisi x48'den x12'ye indirildi, ama ayni anda seviyenin katkisi
 *   atis hizindan hasara kaydi ve elle ayarlanmis kule egrileri de yeniden
 *   hizalandi; net etki kule basina duz bir dusus degil.
 * - Dalga zorlugu kalinliktan kalabaliga kaydi.
 * - Simulator seviyenin atis hizina etkisini hic gormuyordu; duzeltilince bot
 *   gucunun gercek olcumu ortaya cikti.
 * - Duvarlar simulatore eklendi: bot artik duvar kurup onariyor ve kazandigi
 *   ates suresi olcume giriyor.
 * - Kule kontenjani 10'dan (Zeynep 12) herkes icin 15'e cikti. Tek basina en
 *   sert sicrama bu oldu: 1.87'de zafer orani %6'dan %27'ye firladi.
 * - Kontenjan 15'ten 20'ye cikti ve zafer orani %9'dan %29'a firladi. Bu sefer
 *   egri **duzeltilmedi**: oyunun kasitli olarak kolaylasmasi istendi, o yuzden
 *   asagidaki deger yerinde kaldi ve hedef band tasindi.
 * - Obsesyon hasari 1.5 katina cikti, Debug Lazer fiyati 150g'ye indi ve olcum
 *   %100'e oturdu. Ikisi de tek baslarina yeterliydi; fiyat dususu, o gunku 480
 *   altinlik baslangicta ucuncu bir lazerin sigmasi demek oldugu icin esik
 *   atladi (kese sonra 550 oldu).
 *   Zafer oraninin bir hedef olmamasina karar verildi ve band emekliye ayrildi.
 *
 * Asagidaki deger hala `tools/simulate.mjs` ile olculebilir ama artik ona
 * bakilarak secilmiyor: tutturulacak bir zafer orani yok. Zorluk hedefi geri
 * konursa olcum yeniden bu degerin dayanagi olur.
 *
 * Egri bu civarda cok dik: 2.11 -> %9, 2.15 -> %5, 2.2 -> %4. Tek bir 100
 * kosumluk olcum bu diklikte gurultulu kaldigi icin deger dort ayri ornekle
 * secildi (100/seed1000, 300/seed1000, 200/seed7, 200/seed42):
 *
 *   2.12 -> %8.0 %10.3 %8.5 %10.0   (iki ornek bandin ustunde)
 *   2.13 -> %8.0  %9.7 %8.0  %9.5   (hepsi bantta)
 *   2.14 -> %6.0  %9.0 %7.5  %9.0   (hepsi bantta)
 *
 * 2.13 seciliyor: testin olctugu yapilandirmayi bandin ortasina koyuyor.
 */
export const PLAYER_POWER_COMPENSATION = 2.13;
export const ENEMY_HP_BALANCE_MULTIPLIER = 1.1 * 4 / 3 * PLAYER_POWER_COMPENSATION;
/**
 * Taban altin gelirinin carpani: oldurme ve dalga sonu altini. Sahibin
 * onceki 1.2 gelir carpani %50 artirildi (1,8); sonra sahibin istegiyle
 * (2026-10-21: "altin ve tecrube kazanimini %30 artir") bir %30 daha:
 * 1,8 x 1,3 = 2,34. Kart ve esya primleri kendi tutarlarinda.
 */
export const GOLD_INCOME_MULTIPLIER = 1.8 * 1.3;
/**
 * Dusman oldurmenin altininin ek carpani. Sahibin istegi (2026-10): "Para
 * asla yetmiyor. Dusmanlardan kazanilan parayi 1.2 kat yap." Sampiyon ve ozel
 * dusman paylari da buradan turuyor; dalga sonu altini degismiyor.
 */
export const ENEMY_KILL_GOLD_BOOST = 1.2;
/** Dusman oldurmenin altin odulu. Dalga sonu altini bundan bagimsizdir. */
export const ENEMY_REWARD_MULTIPLIER = 1.5 * GOLD_INCOME_MULTIPLIER * ENEMY_KILL_GOLD_BOOST;

/**
 * Logarithmic kill-gold growth: wave 1 = 1x, 13 = 1.5x, 20 = 2x.
 * At wave 13 the log argument is 7/12; at 20 it is (7/12)^2.
 * The reflected log rises slowly first, then faster. Clamp outside 1..20.
 * Applied once to the base payout, including champion/special budgets.
 */
export function getEnemyGoldWaveMultiplier(wave: number): number {
  const level = Number.isNaN(wave) ? 1 : Math.max(1, Math.min(FINAL_WAVE, wave));
  return 1 + Math.log1p(-5 * (level - 1) / 144) / Math.log(49 / 144);
}

/**
 * Dusman oldurmenin deneyim odulu.
 *
 * Altin carpaninin deneyim tarafindaki karsiligi: egrinin sekli dusman tipinde
 * ve dalgada duruyor, bu sayi ise butun kazancin seviyesini tek yerden ceviriyor.
 * Sahibin istegiyle %25 artirildi (1,5 -> 1,875), sonra bir %30 daha
 * (2026-10-21): 1,875 x 1,3 = 2,4375.
 */
export const ENEMY_EXP_MULTIPLIER = 1.875 * 1.3;

export function getWaveEnemyCount(wave: number) {
  return Math.max(1, Math.round(BASE_WAVE_ENEMY_COUNT * ENEMY_COUNT_WAVE_MULTIPLIER ** Math.max(0, wave - 1)));
}

/**
 * Arenadaki dalga dusman sayisi: taban egri x arena buyuklugu (`getArenaSize`:
 * 1x'te 2, 2x'te 4; haritalar 2026-12-05'te iki katina cikti, yeni 1x eski
 * 2x'in sayisini aliyor) x co-op carpani.
 */
export function getArenaWaveEnemyCount(wave: number, mapScale: number, playerCount: number) {
  const multiplayerMultiplier = 1 + Math.max(0, Math.round(playerCount) - 1) * 0.35;
  return Math.max(1, Math.round(getWaveEnemyCount(wave) * getArenaSize(mapScale) * multiplayerMultiplier));
}

/**
 * Erken dalgalarin yumusatilmasi.
 *
 * Egri her dalgada ayni oranda buyudugu icin 1. dalga dusmani bile taban
 * caninin `ENEMY_HP_BALANCE_MULTIPLIER` kati kadar canla geliyordu; seviye 1
 * bir Hiza Emri en zayif dusmani bile tek vurusta oldremiyordu. Ilk dalgalar
 * oyuncunun kurulusunu tanidigi yer olmali, direnc gosterdigi yer degil.
 *
 * Rampa 1. dalgada mevcut egrinin `EARLY_WAVE_HP_RATIO` katindan basliyor ve
 * hizlanarak `EARLY_WAVE_CONVERGENCE_WAVE` dalgasinda mevcut egriye tam olarak
 * oturuyor. O dalgadan sonrasi hic degismiyor.
 *
 * Tek bir geometrik egri 10. dalgaya yetisirken ilk dalgalari yumusak
 * tutamiyordu, bu yuzden rampa ussel bir hizlanma tasiyor. Rampanin ilk alti
 * dalgasini artik erken dalga tabani (`EARLY_WAVE_HP_FLOOR`) belirliyor; rampa
 * 7-9. dalgalari sekillendiriyor.
 */
/*
 * Deger telafi carpaniyla birlikte hareket etmek zorunda. Erken dalga cani
 * `EARLY_WAVE_HP_RATIO * ENEMY_HP_BALANCE_MULTIPLIER` carpimindan cikiyor;
 * kontenjan 15'e cikip telafi 1.87'den 2.13'e alininca bu carpim %14 buyudu ve
 * zirhli dusman ilk dalgalarda iki yerine uc vurus istemeye basladi. Oran ayni
 * anda 1.87/2.13 ile kisildi, boylece ilk dalgalarin mutlak cani yerinde kaldi;
 * 10. dalgadaki yakinsama noktasi degismedigi icin gec oyunun zorlugu -- yani
 * zafer oraninin olculdugu yer -- etkilenmiyor.
 */
export const EARLY_WAVE_HP_RATIO = 0.3775;
export const EARLY_WAVE_RAMP_EXPONENT = 2.3;
export const EARLY_WAVE_CONVERGENCE_WAVE = 10;

/**
 * Erken dalgalarin can tabani.
 *
 * Sahibin istegi (2026-12-08): "Dusmanlar oyun basi ilk 5-6 dalga hep tek
 * vurusta oluyor; erken oyunda can degerlerini biraz artiralim." Rampa 1-4.
 * dalgalarda neredeyse duz kaliyordu (carpan 0,38-0,46) ve can ancak 7.
 * dalgada siciyordu (6 -> 7 x1,38): 1. asamada seviye 1 Hiza Emri ve Gosteri
 * Kulesi grunt ile runner'i 5. dalgaya kadar tek vurusta indiriyordu.
 *
 * Taban 1. dalgada tam egrinin `EARLY_WAVE_HP_FLOOR` katindan basliyor ve
 * dalga basina `EARLY_WAVE_HP_FLOOR_GROWTH` kat buyuyor; rampa tabani astigi
 * dalgadan (7) itibaren rampa geciyor. 7. dalga ve sonrasi bu yuzden hic
 * degismedi. 6 -> 7 adimi x1,10'a indi: can artik 7. dalgada sicramiyor.
 *
 * Referans his (`wave-balance` testi sabitliyor, irk direnci olmadan):
 * seviye 1 Hiza Emri 1-6. dalgalarda grunt'u iki, brute'u en az uc vurusta
 * oldurur. 1. asamanin golemleri fiziksel hasara zayif (x1,4); orada 1-2.
 * dalganin grunt'u Hiza Emri'nden yine tek gidiyor. Seviye atlamis kule (3+)
 * ilk dalgalarda yine tek atar; yukseltmenin karsiligi bu.
 *
 * Telafi carpani (`PLAYER_POWER_COMPENSATION`) degisirse 1-6. dalganin
 * mutlak cani tabanla birlikte kayar: yukaridaki rampa orani duzeltmesi artik
 * yalnizca 7-9. dalgayi tutuyor.
 *
 * Bot olcumu (1. asama, 60 tohum, `standard`): Zeynep 7,2 -> 6,8 dalga
 * (gurultu icinde), Atakan 6,3 -> 5,1; Atakan'in kaybi 3. dalgada (sizinti
 * 1,2 -> 4,0). Daha yumusak taban (0,5 / x1,10) Atakan'i yine 5,4'e indirdi
 * ama 1. asamada Hiza Emri'nin tek vurusunu 4. dalgaya kadar birakiyordu.
 */
export const EARLY_WAVE_HP_FLOOR = 0.6;
export const EARLY_WAVE_HP_FLOOR_GROWTH = 1.08;

/** Erken dalga tabaninin o dalgadaki degeri (tam egrinin 1. dalgasina gore). */
export function getEarlyWaveHpFloor(wave: number) {
  const safeWave = Math.max(1, wave);
  return EARLY_WAVE_HP_FLOOR * EARLY_WAVE_HP_FLOOR_GROWTH ** (safeWave - 1);
}

export function getWaveHpMultiplier(wave: number) {
  const safeWave = Math.max(1, wave);
  const fullCurve = ENEMY_HP_WAVE_MULTIPLIER ** (safeWave - 1);
  if (safeWave >= EARLY_WAVE_CONVERGENCE_WAVE) {
    return fullCurve;
  }

  const convergence = ENEMY_HP_WAVE_MULTIPLIER ** (EARLY_WAVE_CONVERGENCE_WAVE - 1);
  const progress = (safeWave - 1) / (EARLY_WAVE_CONVERGENCE_WAVE - 1);
  const ramp = EARLY_WAVE_HP_RATIO * (convergence / EARLY_WAVE_HP_RATIO) ** (progress ** EARLY_WAVE_RAMP_EXPONENT);
  return Math.max(ramp, getEarlyWaveHpFloor(safeWave));
}

export function getWaveEnemyMaxHp(baseHp: number, wave: number, healthMultiplier = 1) {
  return Math.max(1, Math.round(baseHp * getWaveHpMultiplier(wave) * healthMultiplier * ENEMY_HP_BALANCE_MULTIPLIER));
}

/**
 * Agir dalga uyarisinin esigi: dusman basina can bir onceki kara dalgasina
 * gore bu oranin ustunde buyuyorsa kurulum ongorusu "Can ×1,49" yaziyor.
 *
 * Erken rampa 10. dalgada tam egriye yetismek icin 8-9. dalgalarda dusman
 * basina cani x1,49-1,62 buyutuyor (11. dalga 9'a gore daha da sert). Oyuncu
 * bunu dalga numarasindan okuyamiyordu: kurulum hep "N dusman" yaziyordu,
 * canin bir anda bir bucuk katina ciktigini degil. Tam egride adim 1.17,
 * erken dalga tabaninda 1.08 (6. dalga 4'e gore 1.17, 7. dalga 6'ya gore
 * 1.10); esik onlari disarida birakip yalnizca gercek sicramalari
 * isaretliyor. 6. ve 7. dalga erken dalga tabanindan once agirdi.
 */
export const HEAVY_WAVE_HP_STEP = 1.35;

/**
 * Dalganin dusman basina can adimi, bir onceki **kara** dalgasina gore.
 *
 * Tam hava dalgasi (5, 10) olcu disi: ucanlar ceyrek canla geliyor, onlarla
 * kiyaslamak hem o dalgayi hem ardindakini yalanci gosterirdi. Tam hava
 * dalgasinin kendisi icin de adim yok: ongoru orada zaten "HAVA" diyor.
 */
export function getWaveHpStep(wave: number): number | undefined {
  const safeWave = Math.floor(wave);
  if (!Number.isFinite(safeWave) || safeWave <= 1 || getWaveAirMode(safeWave) === "all") return undefined;
  let previous = safeWave - 1;
  while (previous >= 1 && getWaveAirMode(previous) === "all") previous -= 1;
  if (previous < 1) return undefined;
  return getWaveHpMultiplier(safeWave) / getWaveHpMultiplier(previous);
}

/** Esigi asan adim; asmiyorsa `undefined` (ongoruye hicbir sey yazilmiyor). */
export function getHeavyWaveHpStep(wave: number): number | undefined {
  const step = getWaveHpStep(wave);
  return step !== undefined && step > HEAVY_WAVE_HP_STEP ? step : undefined;
}

/** "Can ×1,49" / "HP ×1.49": iki basamak, ayirac dile gore. */
export function formatWaveHpStep(step: number) {
  return `${lt("Can", "HP")} ×${ltFixed(step, 2)}`;
}

export function getWaveCompletionGold(completedWave: number) {
  return Math.round((20 + (completedWave + 1) * 3) * GOLD_INCOME_MULTIPLIER);
}

/**
 * Dalga icinde iki dusman dogumu arasi (oyun zamani, ms).
 *
 * Formul eskiden yalnizca sunucunun dogurma dongusundeydi. Istemcinin kozmetik
 * kombo sayaci "iki dogum araliginin iki kati icinde gelen oldurme" diye
 * sayiyor; iki ayri kopya olsaydi biri dengelenince oburu sessizce kayardi ve
 * kombo artik oyunun temposunu olcmezdi. Deger aynen tasindi, degismedi.
 *
 * Oyun zamani: sunucu bunu `GAME_SPEED_MULTIPLIER` ile yavaslatilmis adimdan
 * dusuyor, yani gercek saatte `/ GAME_SPEED_MULTIPLIER` kadar uzun.
 */
export const WAVE_SPAWN_INTERVAL_BASE_MS = 980;
export const WAVE_SPAWN_INTERVAL_STEP_MS = 34;
export const WAVE_SPAWN_INTERVAL_MIN_MS = 310;

export function getWaveSpawnIntervalMs(wave: number) {
  return Math.max(WAVE_SPAWN_INTERVAL_MIN_MS, WAVE_SPAWN_INTERVAL_BASE_MS - wave * WAVE_SPAWN_INTERVAL_STEP_MS);
}

/**
 * Oldurme serisi kademeleri ve verdikleri guc.
 *
 * Esikler ve carpanlar sunucudan aynen tasindi: istemci serinin afisinde
 * odulu ("+%20 hasar · 3 sn") ve kulelerin parlamasini buradan okuyor.
 * Sunucu tek basina tutsaydi afis bir gun dengelenmis bir buff'i eski
 * sayiyla anlatirdi. Sira onemli: sunucu en yuksek kademeden asagi dogru
 * ilk tutani seciyor.
 *
 * Esikleri dusurmek afisi sik yapmaz, gercek bir hasar ve hiz buff'ini sik
 * yapar -- degistirilecekse denge testiyle.
 *
 * Dokuz kademe (sahibin karari, 2026-10): en altta yalnizca anons olan
 * NOT BAD (3 / 1,5 sn, guc yok), sonra eski dort kademenin sayilari bir
 * basamak yukari kaydi (GOOD eski GRANTED, GRANTED eski UNSTOPPABLE, ...)
 * ve ustune SLAUGHTER, LEGENDARY, I MADE YOU FOR THIS ve WHAT ARE YOU geldi.
 * Pencere basamaklari (sahibin son karari) 3-5 sn: GRANTED 5, UNSTOPPABLE 8,
 * RAMPAGE 13, SLAUGHTER 18, LEGENDARY 22, I MADE YOU FOR THIS 25, WHAT ARE YOU 29.
 * Anons klipleri 1,5-5 sn suruyor; kendi klibin kesilmiyor, siradaki afis bekliyor (StreakBannerQueue).
 * Esikler kesin artiyor, pencereler azalmiyor; en uzun pencere (29 sn)
 * sunucunun tuttugu oldurme zamanlarinin ufku (`KILL_STREAK_MAX_WINDOW_MS`).
 */
export type KillStreakTier =
  | "notBad"
  | "good"
  | "granted"
  | "unstoppable"
  | "rampage"
  | "slaughter"
  | "legendary"
  | "madeForThis"
  | "whatAreYou";

export type KillStreakRule = {
  tier: KillStreakTier;
  windowMs: number;
  kills: number;
  damageMultiplier: number;
  hasteMultiplier: number;
  fearAllMs: number;
};

export const KILL_STREAK_RULES: readonly KillStreakRule[] = [
  { tier: "whatAreYou", windowMs: 29000, kills: 50, damageMultiplier: 1.35, hasteMultiplier: 1.35, fearAllMs: 3000 },
  { tier: "madeForThis", windowMs: 25000, kills: 44, damageMultiplier: 1.3, hasteMultiplier: 1.3, fearAllMs: 3000 },
  { tier: "legendary", windowMs: 22000, kills: 39, damageMultiplier: 1.25, hasteMultiplier: 1.25, fearAllMs: 3000 },
  { tier: "slaughter", windowMs: 18000, kills: 32, damageMultiplier: 1.25, hasteMultiplier: 1.25, fearAllMs: 3000 },
  { tier: "rampage", windowMs: 13000, kills: 24, damageMultiplier: 1.2, hasteMultiplier: 1.2, fearAllMs: 3000 },
  { tier: "unstoppable", windowMs: 8000, kills: 15, damageMultiplier: 1.2, hasteMultiplier: 1.2, fearAllMs: 0 },
  { tier: "granted", windowMs: 5000, kills: 10, damageMultiplier: 1.2, hasteMultiplier: 1, fearAllMs: 0 },
  { tier: "good", windowMs: 2000, kills: 5, damageMultiplier: 1.1, hasteMultiplier: 1, fearAllMs: 0 },
  { tier: "notBad", windowMs: 1500, kills: 3, damageMultiplier: 1, hasteMultiplier: 1, fearAllMs: 0 }
];

/** Sunucunun oyuncu basina tuttugu oldurme zamanlarinin ufku: en uzun kademe penceresi. */
export const KILL_STREAK_MAX_WINDOW_MS = Math.max(...KILL_STREAK_RULES.map((rule) => rule.windowMs));
/** En dusuk esik; bundan az oldurmeyle hicbir kademe aranmiyor. */
export const KILL_STREAK_MIN_KILLS = Math.min(...KILL_STREAK_RULES.map((rule) => rule.kills));

/**
 * Kademe gercek bir guc veriyor mu. NOT BAD yalnizca anons: kuleye buff
 * yazilmiyor (daha yuksek bir buff'in suresini de uzatmiyor), kuleler
 * parlamiyor, afiste guc satiri yok.
 */
export function killStreakRuleGrantsBuff(rule: Pick<KillStreakRule, "damageMultiplier" | "hasteMultiplier" | "fearAllMs">) {
  return rule.damageMultiplier > 1 || rule.hasteMultiplier > 1 || rule.fearAllMs > 0;
}

/** Seri buff'inin suresi (oyun zamani, ms); gercek saatte `/ GAME_SPEED_MULTIPLIER`. */
export const KILL_STREAK_BUFF_DURATION_MS = 3000;
/** Tetiklenen kademe ve altindakiler ayni dalgada bu kadar kilitli kaliyor. */
export const KILL_STREAK_RETRIGGER_LOCK_MS = 60000;

export function getKillStreakRule(tier: KillStreakTier) {
  return KILL_STREAK_RULES.find((rule) => rule.tier === tier);
}

/**
 * Melis'in seriden aldigi onay (ya da sectigi tarafa gore stres).
 *
 * Sayilar oldurme esigine bagli kaldi, kademe adina degil: eski tabloda
 * 5/2 sn +1, 10/5 sn +2, 16/8 sn +3, 22/11 sn +4 idi; bu basamaklar artik
 * GOOD, GRANTED, UNSTOPPABLE (15/8) ve RAMPAGE (24/13), yani asagi yukari ayni
 * kazanci veriyorlar. Ustteki kademeler birer artiyor (+5..+8). NOT BAD guc vermiyor, onay da vermiyor:
 * 3 oldurme cok sik geliyor, onay ekonomisini sessizce sisirirdi; "sessiz
 * dalga" stresi de yalnizca NOT BAD ile atlatilamiyor.
 */
export const KILL_STREAK_MELIS_APPROVAL: Readonly<Record<KillStreakTier, number>> = {
  notBad: 0,
  good: 1,
  granted: 2,
  unstoppable: 3,
  rampage: 4,
  slaughter: 5,
  legendary: 6,
  madeForThis: 7,
  whatAreYou: 8
};

export function getKillStreakMelisApproval(tier: KillStreakTier) {
  return KILL_STREAK_MELIS_APPROVAL[tier] ?? 0;
}

/**
 * Dalgadaki ucanlar: 5. ve 10. dalga tamamen havadan, 15. ve 20. dalga yari
 * yariya geliyor.
 *
 * Kural bir donem yalnizca sunucunun icindeydi ve ekran dalganin sadece
 * numarasini gosteriyordu: havayi vuramayan bir kurulum 5. dalgada tam canla,
 * hicbir uyari gormeden siliniyordu. Sunucunun dogurdugu dusman, istemcinin
 * gosterdigi ongoru ve denge simulatoru ayni kurali okusun diye burada.
 */
export type WaveAirMode = "none" | "all" | "mixed";

export function getWaveAirMode(wave: number): WaveAirMode {
  if (wave === 5 || wave === 10) return "all";
  if (wave === 15 || wave === 20) return "mixed";
  return "none";
}

/**
 * Dalganin sifirdan sayilan `spawnIndex`. dusmani ucuyor mu.
 *
 * Karisik dalgada ciftler ucuyor, yani ilk dusman havadan geliyor ve sayi
 * tek oldugunda ucanlar bir fazla.
 */
export function isFlyingWaveSpawn(wave: number, spawnIndex: number) {
  const mode = getWaveAirMode(wave);
  return mode === "all" || (mode === "mixed" && spawnIndex % 2 === 0);
}

/**
 * Dusmanin yapilara (kule, kaynak binasi, duvar) verdigi hasarin dalga carpani.
 *
 * Sahibinin istegi: ates eden ve yapi kiran butun dusmanlar yapilara daha
 * sert vursun ve bu dalgayla buyusun. Tek carpan, tek yer: sunucudaki
 * `strikeStructure` her vurusu (bitisik, menzilli, kusatma, kule avcisi,
 * sampiyon) zirhtan once bununla carpiyor. 1. dalgada x1 (sahibin istegiyle; once 1,25), son dalgada
 * (`FINAL_WAVE`) x2 (sahibin istegiyle; once x2,5); arasi dogrusal.
 *
 * Kapsam disi: nexusa sizinti hasari, isciye temas hasari (o `attack`i kendi
 * yolundan okuyor), karsi atak (kendi orani var) ve enerji yiyicinin yikimi.
 * Butun asamalarda gecerli, 1. asama dahil. Sonsuz dalga yok: `FINAL_WAVE`in
 * ustu son dalganin carpaninda kaliyor.
 */
export const ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE = 1;
export const ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE_MULTIPLIER = 1;
export const ENEMY_STRUCTURE_DAMAGE_FINAL_WAVE_MULTIPLIER = 2;

export function getEnemyStructureDamageMultiplier(wave: number) {
  const safeWave = Number.isFinite(wave)
    ? Math.max(ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE, Math.min(FINAL_WAVE, wave))
    : ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE;
  const progress = (safeWave - ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE) / (FINAL_WAVE - ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE);
  return ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE_MULTIPLIER
    + (ENEMY_STRUCTURE_DAMAGE_FINAL_WAVE_MULTIPLIER - ENEMY_STRUCTURE_DAMAGE_FIRST_WAVE_MULTIPLIER) * progress;
}

/**
 * Yapi kirmada referans hasar hizi (saniyede), dalga carpanindan **once**.
 *
 * Taban vurus dalgayla degismiyor (referans tip 12 hasar, 850ms arayla);
 * dalgaya gore buyuyen kisim `getEnemyStructureDamageMultiplier`. Bir yapinin
 * ne kadar dayandigi bu yuzden `getReferenceStructureBreakDps(wave)` ile
 * hesaplaniyor. Denge simulatoru duvarin kazandirdigi sureyi bununla olcer.
 */
export const REFERENCE_STRUCTURE_BREAK_DPS = 12 / 0.85;

/** Referans saldirganin o dalgadaki yapi kirma hizi (saniyede). */
export function getReferenceStructureBreakDps(wave: number) {
  return REFERENCE_STRUCTURE_BREAK_DPS * getEnemyStructureDamageMultiplier(wave);
}

/**
 * Onarim, yeniden insadan ucuz olmali.
 *
 * Yikilan duvar kendiliginden geri gelmez; oyuncu ya yeniden insa eder ya da
 * yikilmadan once onarir. Onarimin ucuz olmasi dalga arasi bakimi anlamli bir
 * karar yapar: duvari ayakta tutmak, dusmesini bekleyip yeniden dikmekten
 * kazancli olsun.
 */
export const STRUCTURE_REPAIR_COST_RATIO = 0.6;

/** Eksik cani kapatmanin altin bedeli. Yikilmis yapi onarilamaz. */
export function getStructureRepairCost(buildCost: number, missingHealthRatio: number) {
  const ratio = Math.max(0, Math.min(1, missingHealthRatio));
  return Math.ceil(buildCost * STRUCTURE_REPAIR_COST_RATIO * ratio);
}

/**
 * Gedik esigi: yapinin cani bu oranin altina dustugunde sunucu olay yayar.
 *
 * Sistemin asil degeri oyuncuyu dalga sirasinda mudahaleye zorlamasi. Gedigin
 * nerede acildigini oyuncunun kendi gozuyle yakalamasini beklemek, haritanin
 * obur ucuna bakan oyuncu icin gecikmis bir uyari demek.
 */
export const STRUCTURE_BREACH_HEALTH_RATIO = 0.3;

/**
 * Kusatma dusmaninin yapilara verdigi hasar carpani.
 *
 * Duvar ormeyi her derde deva olmaktan cikaran sey bu. Yeterince yuksek olmali
 * ki kalin bir hat kusatma karsisinda erisin, ama kusatmanin cani dusuk oldugu
 * icin arkasina ates gucu koyan oyuncu yine kazansin.
 */
export const SIEGE_STRUCTURE_DAMAGE_MULTIPLIER = 4;

/**
 * Atakan'in yalnizlik pasifinin carpani: menzil ve hasar.
 *
 * Tek sayi, iki eksen: menzil ve hasar bununla carpiliyor. Atis hizi artik
 * pasifin parcasi degil (`ATAKAN_ISOLATION_FIRE_RATE_MULTIPLIER`); eskiden
 * aralik da bu sayiya boluniyordu ve yalniz kule x2,25 DPS aliyordu. Simdi
 * DPS kazanci hasarin kendisi kadar: x1,5.
 *
 * Once hasar ve aralik icin iki ayri sayi vardi (1,12 ve 0,9) ve birbirini
 * tutmuyorlardi. Bugun ikinci eksen bilerek kapali ve kendi adiyla duruyor:
 * DPS hesaplari (`getAtakanIsolationDpsMultiplier`) ikisini birden okuyor.
 *
 * Yalnizlik **kuleyle** olculur: duvar bozmaz (bkz. `countsAsTower`).
 * Duvarla cevrelemek pasifi kapatmaz, cunku duvar kule degil.
 */
export const ATAKAN_ISOLATION_MULTIPLIER = 1.5;

/**
 * Yalnizligin atis hizi carpani: 1, yani atis hizi bonusu yok.
 *
 * Sunucu atis araligini bu sayiya boluyor; 1 oldugu surece aralik
 * degismiyor. Sifirdan buyuk olmali.
 */
export const ATAKAN_ISOLATION_FIRE_RATE_MULTIPLIER = 1;

/** Kusatma dusmaninin dalgalarda gorunmeye basladigi nokta ve orani. */
export const SIEGE_FIRST_WAVE = 4;
export const SIEGE_SPAWN_RATIO = 0.18;

/**
 * Dalganin dusman karisimi: tek zar, esikler.
 *
 * Esikler sunucunun dogurma kodundan aynen tasindi. Sampiyon butcesi ayni
 * karisimin beklenen degerinden hesaplaniyor (`getWaveEnemyTypeWeights`);
 * zar sunucuda, agirliklar ayri bir kopyada kalsaydi butce bir gun sessizce
 * karisimdan ayrisirdi. Zar `[0, 1)` araliginda; kusatma kendi payini
 * grunt'un diliminden aliyor.
 */
export const ENEMY_MIX_SHOOTER_FROM = 0.48;
export const ENEMY_MIX_RUNNER_FROM = 0.66;
export const ENEMY_MIX_BRUTE_FROM = 0.88;

export function pickWaveEnemyType(wave: number, roll: number): EnemyType {
  if (wave >= SIEGE_FIRST_WAVE && roll < SIEGE_SPAWN_RATIO) return "siege";
  return roll > ENEMY_MIX_BRUTE_FROM ? "brute"
    : roll > ENEMY_MIX_RUNNER_FROM ? "runner"
      : roll > ENEMY_MIX_SHOOTER_FROM ? "shooter"
        : "grunt";
}

/** `pickWaveEnemyType`in olasiliklari; toplam 1. Sira sabit (deterministik toplamlar icin). */
export function getWaveEnemyTypeWeights(wave: number): ReadonlyArray<{ type: EnemyType; weight: number }> {
  const siege = wave >= SIEGE_FIRST_WAVE ? SIEGE_SPAWN_RATIO : 0;
  const weights: Array<{ type: EnemyType; weight: number }> = [
    { type: "grunt", weight: ENEMY_MIX_SHOOTER_FROM - siege },
    { type: "shooter", weight: ENEMY_MIX_RUNNER_FROM - ENEMY_MIX_SHOOTER_FROM },
    { type: "runner", weight: ENEMY_MIX_BRUTE_FROM - ENEMY_MIX_RUNNER_FROM },
    { type: "brute", weight: 1 - ENEMY_MIX_BRUTE_FROM }
  ];
  if (siege > 0) weights.push({ type: "siege", weight: siege });
  return weights;
}

/** Ucan dusmanin can ve kalkan carpani; sunucu, ongoru ve simulator ayni sayiyi okusun. */
export const AIR_ENEMY_HEALTH_MULTIPLIER = 0.25;

/**
 * Nexus'a ulasan dusmanin verdigi hasar. Agir govde (brute) daha cok
 * vuruyor. Sunucudan tasindi: sampiyonun sizinti hasari yerine gectigi
 * dogumlarin beklenen toplami ve o toplam bu sayilardan geliyor.
 */
export const ENEMY_LEAK_DAMAGE = 8;
export const HEAVY_ENEMY_LEAK_DAMAGE = 14;

export function getEnemyLeakDamage(type: EnemyType) {
  return type === "brute" ? HEAVY_ENEMY_LEAK_DAMAGE : ENEMY_LEAK_DAMAGE;
}

/**
 * Ulti gucu.
 *
 * Ulti hasari dalgayla birlikte kendiliginden buyuyordu. Oyuncunun ustunde
 * hicbir sozu yoktu: ulti 1. dalgada gulunc kadar zayif, 20. dalgada bedava
 * temizlikciydi ve ikisi de bir karar sonucu degildi. Artik hasar sabit ve
 * buyumesi altina bagli -- ulti, altinin gidebilecegi yerlerden biri.
 *
 * Guc bedelden hizli buyuyor (kademe basina x2 hasara karsi %50 zam), ama bu
 * kademeleri almayi otomatik dogru yapmiyor: ayni altin kule, yukseltme ve
 * isci demek. Ulti tek seferlik bir patlama, kule ise her dalga calisan bir
 * gelir kalemi; secim burada.
 */
export const ULTIMATE_POWER_MAX_LEVEL = 5;
export const ULTIMATE_POWER_BASE_COST = 100;
export const ULTIMATE_POWER_COST_GROWTH = 1.5;
export const ULTIMATE_POWER_DAMAGE_STEP = 2;

/** Alinan kademelerin hasara carpani. */
export function getUltimatePowerMultiplier(level: number) {
  const safeLevel = Math.max(0, Math.min(ULTIMATE_POWER_MAX_LEVEL, Math.floor(level || 0)));
  return ULTIMATE_POWER_DAMAGE_STEP ** safeLevel;
}

/**
 * Ultinin gorsel kademesi: kulelerin 1-4 / 5-9 / 10 sinirlarinin ulti
 * gucundeki karsiligi. Guc 0-2 kademe 1, 3-4 kademe 2, 5 (tam) kademe 3.
 * Isinlara `tier` olarak yaziliyor; kademe 1 telde hic yazilmiyor.
 */
export function getUltimateVisualTier(level: number): 1 | 2 | 3 {
  const safeLevel = Math.max(0, Math.min(ULTIMATE_POWER_MAX_LEVEL, Math.floor(level || 0)));
  if (safeLevel >= ULTIMATE_POWER_MAX_LEVEL) return 3;
  return safeLevel >= 3 ? 2 : 1;
}

/** Siradaki kademenin bedeli; hepsi alinmissa `undefined`. */
export function getUltimatePowerUpgradeCost(level: number) {
  const safeLevel = Math.max(0, Math.floor(level || 0));
  if (safeLevel >= ULTIMATE_POWER_MAX_LEVEL) {
    return undefined;
  }
  return Math.round(ULTIMATE_POWER_BASE_COST * ULTIMATE_POWER_COST_GROWTH ** safeLevel);
}

export function canUpgradeUltimatePower(level: number, gold: number) {
  const cost = getUltimatePowerUpgradeCost(level);
  return cost !== undefined && gold >= cost;
}

/**
 * Atakan ultisinin drone basina hasari.
 *
 * Olcu ultinin kendi sozu: "her drone hedefini tek atar".
 *
 * Ilk dalganin en dayanikli dusmani brute (Zirhli Ezici): 214 can + 16 kalkan
 * (2026-12-09, Ezici'nin cani ve kalkani 1.5 kat oldu; once 142 + 11 ve hasar
 * 170, daha once 90 + 7 ve hasar 110). Ama kalkan yarim oranda soguruyor --
 * bir kalkan puani iki hasara mal oluyor -- yani onu dusurmek 246 hasar
 * istiyor, 230 degil. Can ile kalkani toplayip gecmek bu yuzden yanlis hesap:
 * drone gider, brute ayakta kalir.
 */
export const ATAKAN_ULTIMATE_DRONE_DAMAGE = 250;

/**
 * Zeynep sutun ultisinin dusman basina hasari.
 *
 * Once "uc grunt canlik" diye yaziliyordu ve dalgayla buyuyordu; sabit deger
 * o formulun 1. dalgadaki karsiligi, yani ulti ilk turda oldugu gibi kaliyor.
 * Sonraki dalgalarda agirligini korumak artik ulti gucu yatirimina bagli.
 * Erken dalga tabaniyla (2026-12-08) 1. dalga grunt'u 54 yerine 86 can; deger
 * yerinde kaldi (bu ultinin tek atma sozu yok).
 */
export const ZEYNEP_COLUMN_ULTIMATE_DAMAGE = 160;

/** Isik patlamasinin sutundaki dusmanlari yavaslattigi sure. */
export const ZEYNEP_COLUMN_ULTIMATE_SLOW_MS = 700;

/** Patlamanin ekranda kaldigi sure. */
export const ZEYNEP_COLUMN_ULTIMATE_BEAM_MS = 620;

/**
 * Taht Muhru sentez carpanlari.
 *
 * Muhrun kendi hasari yok; ne kadar vurdugu tamamen yanindaki iki kuleden
 * geliyor. Uc kombinasyon da ayni taban hasari okudugu icin taban degeri
 * yukseltmek hepsini birden buyutur, bu carpanlar ise kombinasyonlari
 * birbirinden ayirir.
 */

/** Gosteri + Gosteri: yanan hat kulenin menzilinden daha uzaga uzanir. */
export const ZEYNEP_BURN_SYNTHESIS_RANGE_MULTIPLIER = 1.5;

/** Gosteri + Hiza: seken isin her dusmani bir kez vurdugu icin agir vurur. */
export const ZEYNEP_RAY_SYNTHESIS_DAMAGE_MULTIPLIER = 2;

/**
 * Seken isinin govde uzunlugu.
 *
 * Kare olcusune bagli, cunku orantiyi belirleyen sey haritanin kendisi: sabit
 * 92 piksel kulenin menzilinden bile uzun bir cubuk cizip ekrani doldurmustu.
 * 1,4 kare de uzun bulundu: 2/3'u (~0,93 kare). Gorunen govde ile vurus
 * parcasi ayni boy -- ikisi de bu sabitten.
 */
export const ZEYNEP_RAY_SYNTHESIS_LENGTH_CELLS = (1.4 * 2) / 3;

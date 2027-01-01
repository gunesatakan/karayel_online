import type { HitType } from "../combat.js";

/**
 * Namlunun saniyede kac radyan dondugu: 1.2 rad/sn, yani ~69 derece. Tam ters
 * yone donmek 2,6 saniye suruyor.
 *
 * Nisan alan her kule ayni degerle basliyor -- kule tanimlarinda bunu ezen bir
 * alan yok, seviye de degistirmiyor. Deger kasten dar: hedefi takip etmek bir
 * bedel olmazsa kuleyi nereye baktigina gore degil yalnizca menzile gore
 * koyarsin ve yerlesim bir karar olmaktan cikar.
 */
export const TOWER_TURN_RATE_RADIANS_PER_SECOND = 1.2;

/**
 * Ates konisi: hedef namlunun bu kadar yakinindayken tetik dusuyor, 20 derece.
 * Gecmis: 15 -> 20 -> 30 (2026-12-09, sahibin istegi) -> 20 (2026-12-10, kaba
 * nisanla birlikte, sahibin secimi). Kaba nisanda koni dogrudan isabet: genis
 * koni namlunun hedeften uzakta durmasi demek. Olcu (1. asama, 60 tohum,
 * Zeynep'in son DPS'i): eski, tam izleyen nisanda 30 derecede 142; kaba nisanda
 * 30/20/15/10 derecede 66/78/88/127.
 *
 * Kaba nisan (sahibin istegi, 2026-12-10/11): namlu yonunde ates eden kule
 * (`towerFiresAlongFacing`) hedefin tam yerini bilmiyor, yalnizca alaninda
 * oldugunu biliyor. Hedef koniye girene kadar donuyor; o andaki yon alanin
 * merkezi, ilk atis oraya. Iskalayinca dusmanin orada olmadigini varsayip
 * alanin icinde siradaki yonu deniyor (`AIM_SEARCH_OFFSETS`), dusmana
 * donmuyor; isabet edince o yonde kaliyor. Hedef alandan cikinca yeniden
 * donuyor. Mermi yolundaki ilk dusmani vuruyor. Boylece koni her atisin
 * belirsizligi (eskiden namlu hedefe tam oturuyordu, koni yalnizca ilk
 * atislari iskaliyordu); isabet (koniyi daraltan) aramayi da sikilastiriyor.
 * Oncul nisanli atista namlu bulusma noktasina tam donuyor, mermi de oraya
 * gidiyor ve o yon aramanin merkezi oluyor.
 *
 * Bu bir isabet **sansi** degil, geometri. Koni yalnizca kaba nisanda: isinlar,
 * dalgalar ve oncul nisanli atislar namlu hedefe tam donmeden cikmiyor
 * (`isBarrelOnTarget`).
 */
export const TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS = Math.PI / 9;

/**
 * Koninin inebilecegi en dar aci.
 *
 * Isabet bonusu 1.0`a ulastiginda tolerans sifirlanirdi ve sifir tolerans
 * "hicbir zaman ates etmeyen kule" demek: rotateTowerTowards hedefe oturdugunda
 * bile normalizeAngle bir kayan nokta artigi birakiyor, |fark| <= 0 kosulu o
 * artikta takiliyor. Yigilabilir isabet kartlari toplami 1.0`in ustune
 * cikarabildigi icin bu artik ulasilabilir bir durum, taban olmadan kule
 * sessizce susardi.
 */
export const TOWER_FIRE_ALIGNMENT_MIN_RADIANS = 0.5 * Math.PI / 180;

/** Isabet bonusu koniyi daraltir: +%20 bonus 20 dereceyi 16 dereceye indirir. */
export function getTowerFireAlignmentTolerance(accuracyBonus = 0) {
  // Negatif bonus yok sayilir; koniyi genisletmek icin bir yol yok, o yuzden
  // hicbir karta "isabet -%X" yazilmamali -- yazilsa sessizce hicbir sey yapar.
  const bonus = Math.max(0, Math.min(1, accuracyBonus));
  return Math.max(TOWER_FIRE_ALIGNMENT_MIN_RADIANS, TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS * (1 - bonus));
}

export function shouldRetainAimTargetLock(options: {
  now: number;
  lockUntil: number;
  hasFired: boolean;
  targetIsValid: boolean;
}) {
  return options.targetIsValid && (!options.hasFired || options.now < options.lockUntil);
}

export function shortestAngleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export function rotateTowerTowards(current: number, target: number, deltaSeconds: number, turnRate = TOWER_TURN_RATE_RADIANS_PER_SECOND) {
  const delta = shortestAngleDelta(current, target);
  const step = Math.min(Math.abs(delta), Math.max(0, turnRate * deltaSeconds));
  return normalizeAngle(current + Math.sign(delta) * step);
}

/**
 * Kaba nisanin arama sirasi (sahibin istegi, 2026-12-11): kule iskaladiginda
 * dusmanin orada olmadigini varsayip alaninin icinde baska bir yonu deniyor
 * -- "damar bulmak icin igneyi sokup cikarmak gibi" -- ama dusmana donmuyor.
 * Sira alanin merkezinden (0) basliyor, once namlunun son donus yonunde yarim
 * ve tam koni, sonra obur yanda; bitince bastan. Sayilar koninin yarim acisinin
 * kati: isabet koniyi daraltinca arama da sikilasiyor.
 */
export const AIM_SEARCH_OFFSETS: readonly number[] = [0, 0.5, 1, -0.5, -1];

/** Aramanin `step`. denemesinin yonu: merkez + donus yonu * sira * koni. */
export function getAimSearchAngle(center: number, step: number, sweep: number, tolerance: number) {
  const count = AIM_SEARCH_OFFSETS.length;
  const offset = AIM_SEARCH_OFFSETS[((Math.floor(step) % count) + count) % count];
  return normalizeAngle(center + (sweep < 0 ? -1 : 1) * offset * tolerance);
}

/**
 * Namlu hedefin tam ustunde mi (kayan nokta artigi kadar pay).
 *
 * Kalici kural (sahibin istegi, 2027-01-01): "Oyundaki hicbir kulenin namlu
 * ucundan yamuk/acili cikis yapan vuruslari olamaz." Her atis namlunun baktigi
 * yone cikiyor; hedefe giden isin ve dalga icin namlunun once tam donmesi
 * gerekiyor. Eskiden bunlar da 20 derecelik koniyle ates ediyordu: Debug
 * Lazer'in isini namludan yana dogru cikiyordu.
 */
export function isBarrelOnTarget(facing: number, targetAngle: number) {
  return Math.abs(shortestAngleDelta(facing, targetAngle)) <= BARREL_ON_TARGET_RADIANS;
}

const BARREL_ON_TARGET_RADIANS = 1e-6;

export function isTowerAligned(facing: number, targetAngle: number, tolerance = TOWER_FIRE_ALIGNMENT_TOLERANCE_RADIANS) {
  return Math.abs(shortestAngleDelta(facing, targetAngle)) <= tolerance;
}

function normalizeAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

// Liste bir donem paylasilan paketin kok dosyasindaydi. Kart kapsami da
// (`aims`) ayni soruyu sordugu icin buraya tasindi: `cards` modulu kok
// dosyayi iceri alamaz, kok dosya zaten `cards`'i iceri aliyor.

/**
 * Towers whose muzzle should turn toward what they are shooting.
 *
 * Kept as an explicit list rather than inferred from hitType: Kin Kulesi is an
 * aura tower but fires a directional cone, while Sunucu is an impact-typed
 * global rack that never attacks and has no muzzle. Auras, passives and area curses never aim.
 *
 * Taht Muhru was excluded while it was a socketed seal, but its art now carries
 * an explicit barrel on the right, and a muzzle that never turns reads worse
 * than one that does.
 */
const AIMING_TOWER_IDS = new Set<string>([
  "zeynep-1",
  "zeynep-2",
  "zeynep-3",
  "zeynep-6",
  "warrior-1",
  "warrior-4",
  "warrior-5",
  "warrior-6",
  "archer-1",
  "archer-2",
  "archer-4",
  "archer-5"
]);

export function towerAims(definitionId: string) {
  return AIMING_TOWER_IDS.has(definitionId);
}

/**
 * Atisi namlunun baktigi yone giden kuleler: isabetin iska azalttigi yer.
 * Kaba nisan da yalnizca bunlarda: namlu hedefi konisine alinca duruyor.
 *
 * Nisan alan kulelerin hepsinde isabet ates konisini daraltiyor, ama koni
 * yalnizca kaba nisanla atilan mermide bir sapmayi kapatiyor. Obur nisan alan
 * kulelerde (Debug Lazer, Gosteri Kulesi) namlu hedefe tam donmeden atis yok,
 * isabetin daraltacagi bir sey de yok. Taht Muhru karma: mermi kipleri kaba
 * nisanli, isin kipleri tam donuyor; kapsamda kaliyor.
 */
export function towerFiresAlongFacing(tower: { id?: string; hitType?: HitType; engine?: { attack: { executor?: string } } }) {
  if (!tower.id || !towerAims(tower.id)) return false;
  if (tower.engine?.attack.executor === "showcase-beam") return false;
  return tower.hitType === "impact" || tower.hitType === "projectile" || tower.hitType === "wave";
}

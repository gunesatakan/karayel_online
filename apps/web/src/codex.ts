import type { AmmoType, CardRarity, DamageType, HitType, TowerAttackShape, TowerAxis } from "@karayel/shared";

/** Typed player-facing combat terminology. */
export type CodexEntry = {
  name: string;
  text: string;
};

export const classTypeCodex: Record<string, CodexEntry> = {
  damage: { name: "Hasar", text: "Ana işi düşman öldürmek." },
  control: { name: "Kontrol", text: "Hasardan çok yavaşlatma, korkutma ve durdurma yapar." },
  support: { name: "Destek", text: "Kendi ateş etmez; diğer kuleleri güçlendirir." },
  hybrid: { name: "Karma", text: "Duruma göre hem hasar hem destek görevi görür." }
};

export const damageTypeCodex: Record<DamageType, CodexEntry> = {
  physical: { name: "Fiziksel", text: "Golemler zayıf, 4. boyut yerlileri dirençlidir." },
  electric: { name: "Elektrik", text: "Mekalar zayıf, düşmüşler dirençlidir." },
  psychic: { name: "Psişik", text: "4. boyut yerlileri zayıf, mekalar dirençlidir. Aura Kristali yakan kule düşmanı psişik vuruşla öldürürse 1 kristal geri kazanır." },
  fire: { name: "Ateş", text: "Kutsal koruyucular zayıf, uzay böcekleri dirençlidir." },
  light: { name: "Işık", text: "Düşmüşler zayıf, kutsal koruyucular dirençlidir." },
  cellular: { name: "Hücresel", text: "Uzay böcekleri zayıf, golemler dirençlidir." },
  true: { name: "Gerçek", text: "Zırhı ve dirençleri tamamen yok sayar." },
  none: { name: "Yok", text: "Hasar vermez; sadece etki uygular." }
};

export const hitTypeCodex: Record<HitType, CodexEntry> = {
  none: { name: "Yok", text: "Saldırı veya vuruş üretmez." },
  projectile: { name: "Mermi", text: "Hedefe doğru ilerleyen atış; yolda vakit kaybeder." },
  impact: { name: "Çarpma", text: "Patlama tipi vuruş. Seviye ile atış hızı değil hasarı büyür." },
  focus: { name: "Odak", text: "Kanal veya lazer; sık ve küçük vuruşlar." },
  aura: { name: "Aura", text: "Alan etkisi; genellikle hedef seçmez." },
  contamination: { name: "Bulaşma", text: "Düşmandan düşmana yayılan etki." },
  curse: { name: "Lanet", text: "Anında hasar vermez, hedefte birikir." },
  wave: { name: "Dalga", text: "Yayılarak ilerleyen etki; yol boyunca temas eder." },
  slash: { name: "Kesme", text: "Dönen veya savrulan bir bıçağın temas vuruşu." }
};

/**
 * Kart kapsam etiketinin kalan adlari. Hasar ve vurus adlari yukaridaki
 * kodeksten okunuyor; bu uc alanin oyuncuya donuk bir adi yoktu. Adlar kart
 * metinlerindekiyle ayni ("Kursun kullanan", "Isin kuleleri"), ki etiket
 * hemen ustundeki aciklamayla baska bir dil konusmasin.
 */
export const towerAxisLabels: Record<TowerAxis, string> = {
  dps: "Hasar",
  cc: "Kontrol",
  amplify: "Büyütme",
  economy: "Ekonomi",
  barricade: "Barikat"
};

/**
 * Kart nadirliginin oyuncuya donuk adi. Kimlik ("uncommon") Kartlar'da
 * ham haliyle Turkce arayuzun ortasinda Ingilizce kaliyordu.
 */
export const cardRarityLabels: Record<CardRarity, string> = {
  common: "yaygın",
  uncommon: "seyrek",
  rare: "nadir",
  epic: "epik",
  legendary: "efsanevi"
};

export const attackShapeLabels: Record<TowerAttackShape, string> = {
  single: "Tek hedef",
  line: "Hat",
  cone: "Koni",
  circle: "Daire",
  beam: "Işın",
  orbit: "Yörünge"
};

/**
 * Muhimmat turlerinin adi icin TEK kaynak. Cephaneligin uretim secicisi,
 * tasiyicinin urun dugmeleri, isci listesi, kule cekmecesi/paneli, dosya,
 * ust cubugun muhimmat cipi ve ogretici bu sozlugu okuyor; baska yerde ad
 * yazilmiyor (bir donem secici "Projektil", dugme "Kurşun" diyordu).
 * Ingilizcesi `enAmmoTypeLabels`; dil degisince yerinde yaziliyor.
 */
export const AMMO_TYPE_ORDER: readonly AmmoType[] = ["bullet", "auraCrystal", "powerCrystal"];

export const ammoTypeLabels: Record<AmmoType, string> = {
  bullet: "Kurşun",
  auraCrystal: "Aura kristali",
  powerCrystal: "Güç çekirdeği"
};

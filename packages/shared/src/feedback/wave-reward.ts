import { FINAL_WAVE, getWaveCompletionGold } from "../balance/index.js";
import { enPlural, lt } from "../i18n/index.js";
import { FEEDBACK_KIND_RULES } from "./index.js";

/**
 * Dalga temizleme damgasi: saha bosalinca biten dalganin hasilatini soyluyor;
 * sunucunun kisa beklemesinden sonra kart secimi aciliyor.
 *
 * Buradaki kurallar saf: snapshot disaridan geliyor, cizim istemcide
 * (apps/web/src/game-control-ui.ts).
 */

/** Damganin ekranda kaldigi sure; yonetmenin etiket butcesindekiyle ayni. */
export const WAVE_CLEAR_STAMP_MS = FEEDBACK_KIND_RULES.waveClear.visualMs;
/** Damga satirlarinin (dusman, altin, bonus) arka arkaya belirme araligi. */
export const WAVE_CLEAR_LINE_STAGGER_MS = 150;

export type WaveClearObservation = {
  /** Snapshot'taki dalga; kurulumda siradaki dalga. */
  wave: number;
  enemiesLeft: number;
  setupPhase: boolean;
  /** Mac bitti (sonuc var): damga yok, sonuc ekrani konusuyor. */
  over: boolean;
  /** Takimin toplam oldurmesi (`team.kills`). */
  kills: number;
  /**
   * Yerel oyuncunun simdiye kadar kazandigi toplam altin: `gold + goldSpent`.
   *
   * Harcama ve satis bunu degistirmiyor (sunucu her harcamada `goldSpent`i
   * artiriyor, satista iade kadar geri aliyor); yalnizca gercek kazanc
   * artiriyor. Oyuncu kaydi yoksa alan yok.
   */
  earned?: number;
};

export type WaveClearSummary = {
  wave: number;
  finalWave: number;
  /** Bu dalgada takimin oldurdugu dusman; dalganin basi gorulmediyse yok. */
  kills?: number;
  /** Bu dalgada yerel oyuncunun kazandigi altin; bilinmiyorsa yok. */
  gold?: number;
  /** Sunucunun molanin sonunda herkese yazacagi dalga bonusu. */
  bonus: number;
};

/**
 * Dalganin temizlendigi an.
 *
 * Kural: ayni dalgada once savas icinde kalan dusman gorulmus, sonra kurulum
 * disinda sifira inmis. Ikisi birlikte sart -- oyuna molada katilan ya da
 * yeniden baglanan oyuncu ilk snapshot'ta "0 kaldi" goruyor ama o an onun
 * icin bir temizlenme degil.
 *
 * Sayilar dalganin basinda alinan tabandan: kurulumdaki son snapshot. Taban
 * yoksa (oyuna dalga ortasinda girildi, yaratici modda dalga degisti) satir
 * gosterilmiyor; yanlis bir sayi gostermektense hic gostermemek.
 *
 * Son dalgada damga yok: sunucu ayni molanin sonunda zaferi yaziyor ve sonuc
 * ekrani o ani anlatiyor.
 */
export class WaveClearWatch {
  private armedWave?: number;
  private stampedWave?: number;
  private baseline?: { wave: number; kills: number; earned?: number };

  observe(observation: WaveClearObservation): WaveClearSummary | undefined {
    const { wave } = observation;
    if (observation.over || !Number.isFinite(wave)) {
      this.armedWave = undefined;
      return undefined;
    }
    if (observation.setupPhase) {
      // Kurulum boyunca taban guncelleniyor: kurulumdaki beceri altini ya da
      // satin alim dalganin kazanci sayilmasin.
      this.baseline = { wave, kills: observation.kills, earned: observation.earned };
      this.armedWave = undefined;
      this.stampedWave = undefined;
      return undefined;
    }
    if (observation.enemiesLeft > 0) {
      this.armedWave = wave;
      return undefined;
    }
    // Molada bir dusman geri gelip yeniden olurse (Melis'in dondurdugu) ikinci
    // damga yok: dalga bir kez temizleniyor.
    if (this.armedWave !== wave || this.stampedWave === wave) {
      return undefined;
    }
    this.armedWave = undefined;
    this.stampedWave = wave;
    if (wave >= FINAL_WAVE) {
      return undefined;
    }

    const base = this.baseline?.wave === wave ? this.baseline : undefined;
    const earnedNow = observation.earned;
    const earnedBase = base?.earned;
    return {
      wave,
      finalWave: FINAL_WAVE,
      kills: base ? Math.max(0, observation.kills - base.kills) : undefined,
      gold: earnedNow !== undefined && earnedBase !== undefined
        ? Math.max(0, Math.floor(earnedNow) - Math.floor(earnedBase))
        : undefined,
      bonus: getWaveCompletionGold(wave)
    };
  }

  /** Yeni mac ya da oda: eski dalganin tabani yeni oyuna sizmasin. */
  reset() {
    this.armedWave = undefined;
    this.stampedWave = undefined;
    this.baseline = undefined;
  }
}

/** `badge`: bekleyen nisan bildirimi (`BadgeNoticeQueue`). */
export type WaveClearStampLine = { kind: "kills" | "gold" | "bonus" | "badge"; text: string };

export type WaveClearStampText = { title: string; lines: WaveClearStampLine[] };

/**
 * Damganin metni.
 *
 * Sifir altin satiri yazilmiyor (bilgi tasimiyor); sifir oldurme yaziliyor,
 * cunku tum dalganin sizdigi bir temizlenme de dogru bir haber. Bonus her
 * dalgada sifirdan buyuk. Satirin turu renk icin: altin HUD'daki altin
 * rengiyle ayni olmali ki "bu senin altinin" diye okunsun.
 */
export function getWaveClearStampText(summary: WaveClearSummary): WaveClearStampText {
  const lines: WaveClearStampLine[] = [];
  if (summary.kills !== undefined) {
    lines.push({ kind: "kills", text: lt(`${summary.kills} düşman`, `${summary.kills} ${enPlural(summary.kills, "enemy", "enemies")}`) });
  }
  if (summary.gold !== undefined && summary.gold > 0) {
    lines.push({ kind: "gold", text: `+${summary.gold} ◆` });
  }
  if (summary.bonus > 0) {
    lines.push({ kind: "bonus", text: lt(`+${summary.bonus} dalga bonusu`, `+${summary.bonus} wave bonus`) });
  }
  return { title: lt(`DALGA ${summary.wave}/${summary.finalWave} TEMİZLENDİ`, `WAVE ${summary.wave}/${summary.finalWave} CLEARED`), lines };
}

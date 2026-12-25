import { FINAL_WAVE } from "../balance/index.js";
import { enPlural, lt } from "../i18n/index.js";
import { FEEDBACK_KIND_RULES } from "./index.js";

/**
 * Dalga gecisi damgasi.
 *
 * Oyun dalga aralarinda durmuyor: bir dalganin dogumu biter bitmez siradaki
 * basliyor. Sayi ilerledigi an kisa bir damga yeni dalgayi ve biten dalganin
 * hasilatini soyluyor.
 *
 * Buradaki kurallar saf: snapshot disaridan geliyor, cizim istemcide
 * (apps/web/src/game-control-ui.ts).
 */

/** Damganin ekranda kaldigi sure; yonetmenin etiket butcesindekiyle ayni. */
export const WAVE_CLEAR_STAMP_MS = FEEDBACK_KIND_RULES.waveClear.visualMs;
/** Damga satirlarinin (dusman, altin, nisan) arka arkaya belirme araligi. */
export const WAVE_CLEAR_LINE_STAGGER_MS = 150;

export type WaveClearObservation = {
  /** Snapshot'taki dalga; kurulumda ilk dalga. */
  wave: number;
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
  /** Dogumu biten dalga. */
  wave: number;
  /** Baslayan dalga. */
  nextWave: number;
  finalWave: number;
  /** Biten dalga boyunca takimin oldurdugu dusman; dalganin basi gorulmediyse yok. */
  kills?: number;
  /** Biten dalga boyunca yerel oyuncunun kazandigi altin (dalga bonusu dahil); bilinmiyorsa yok. */
  gold?: number;
};

/**
 * Dalganin bir sonrakine gectigi an.
 *
 * Kural: savasta dalga sayisi tam bir artmis. Sayilar dalganin basinda alinan
 * tabandan; dalganin ortasinda katilan ya da yeniden baglanan oyuncuda taban
 * eksik oldugu icin sayilar yazilmiyor -- yanlis bir sayi gostermektense hic
 * gostermemek. Yaratici modda dalga atlanirsa (ya da geri sarilirsa) damga yok.
 */
export class WaveClearWatch {
  private baseline?: { wave: number; kills: number; earned?: number; whole: boolean };

  observe(observation: WaveClearObservation): WaveClearSummary | undefined {
    const { wave, kills, earned } = observation;
    if (observation.over || !Number.isFinite(wave)) {
      this.baseline = undefined;
      return undefined;
    }
    const base = this.baseline;
    if (observation.setupPhase) {
      // Kurulumdaki kazanc (beceri altini) ilk dalganin hasilati sayilmasin.
      this.baseline = { wave, kills, earned, whole: true };
      return undefined;
    }
    if (base?.wave === wave) return undefined;
    const passed = base !== undefined && wave === base.wave + 1;
    this.baseline = { wave, kills, earned, whole: passed };
    if (!passed) return undefined;
    return {
      wave: base.wave,
      nextWave: wave,
      finalWave: FINAL_WAVE,
      kills: base.whole ? Math.max(0, kills - base.kills) : undefined,
      gold: base.whole && earned !== undefined && base.earned !== undefined
        ? Math.max(0, Math.floor(earned) - Math.floor(base.earned))
        : undefined
    };
  }

  /** Yeni mac ya da oda: eski dalganin tabani yeni oyuna sizmasin. */
  reset() {
    this.baseline = undefined;
  }
}

/** `badge`: bekleyen nisan bildirimi (`BadgeNoticeQueue`). */
export type WaveClearStampLine = { kind: "kills" | "gold" | "badge"; text: string };

export type WaveClearStampText = { title: string; lines: WaveClearStampLine[] };

/**
 * Damganin metni. Sifir altin satiri yazilmiyor (bilgi tasimiyor); sifir
 * oldurme yaziliyor, cunku tum dalganin sizdigi bir gecis de dogru bir haber.
 */
export function getWaveClearStampText(summary: WaveClearSummary): WaveClearStampText {
  const lines: WaveClearStampLine[] = [];
  if (summary.kills !== undefined) {
    lines.push({ kind: "kills", text: lt(`${summary.kills} düşman`, `${summary.kills} ${enPlural(summary.kills, "enemy", "enemies")}`) });
  }
  if (summary.gold !== undefined && summary.gold > 0) {
    lines.push({ kind: "gold", text: `+${summary.gold} ◆` });
  }
  return { title: lt(`DALGA ${summary.nextWave}/${summary.finalWave}`, `WAVE ${summary.nextWave}/${summary.finalWave}`), lines };
}

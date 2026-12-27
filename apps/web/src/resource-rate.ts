import { RESOURCE_KINDS, type ResourceKind } from "@karayel/shared";

/**
 * Kaynak geliri gostergesi (sahibin istegi, 2026-12-27): haritanin kosesinde
 * yari saydam, "anlik" ve "son 60 saniye" sayilari.
 *
 * Sunucu yalnizca mac basindan beri depolara giren toplami yolluyor
 * (`PlayerSnapshot.gathered`); hiz burada, gercek saatle olculuyor. Isciler
 * yuku toplu biraktigi icin "anlik" tek karenin degil son 20 saniyenin hizi:
 * bir sefer 10-15 saniye suruyor, daha kisa pencere her yukte sifirla iki yuz
 * arasinda zipliyordu.
 * Iki sayi da **dakika basina**: 60 saniyelik ortalama, son dakikada depoya
 * giren miktarin kendisi. Donan oyunun suresi sayilmiyor.
 */
export const RATE_NOW_WINDOW_MS = 20_000;
export const RATE_AVERAGE_WINDOW_MS = 60_000;
const SAMPLE_MS = 1000;
/** Iki kare arasi bundan uzunsa (sekme arkada, baglanti koptu) pencere bastan. */
const GAP_MS = 5000;

export type ResourceRate = { kind: ResourceKind; now: number; average: number };

type Sample = { at: number; totals: readonly number[] };

export class ResourceRateMeter {
  /** Donmalar dusulmus sure. */
  private activeMs = 0;
  private lastAt?: number;
  private wasFrozen = false;
  private samples: Sample[] = [];
  private latest: readonly number[] = [];

  reset() {
    this.activeMs = 0;
    this.lastAt = undefined;
    this.wasFrozen = false;
    this.samples = [];
    this.latest = [];
  }

  /** `totals`: `RESOURCE_KINDS` sirasiyla, mac basindan beri. */
  push(now: number, totals: readonly number[] = [], frozen = false) {
    const current = RESOURCE_KINDS.map((_, index) => totals[index] ?? 0);
    const elapsed = this.lastAt === undefined ? 0 : Math.max(0, now - this.lastAt);
    this.lastAt = now;
    // Donan oyunda sunucu kare yollamiyor: uzun ara o zaman kopma degil.
    const paused = frozen || this.wasFrozen;
    this.wasFrozen = frozen;
    // Toplam geri gittiyse baska bir mac.
    if ((elapsed > GAP_MS && !paused) || current.some((value, index) => value < (this.latest[index] ?? 0))) {
      this.activeMs = 0;
      this.samples = [];
    } else if (!paused) this.activeMs += elapsed;
    this.latest = current;
    const last = this.samples.at(-1);
    if (last && this.activeMs - last.at < SAMPLE_MS) return;
    this.samples.push({ at: this.activeMs, totals: current });
    // Pencerenin basindan onceki tek ornek kaliyor: fark oradan aliniyor.
    while (this.samples.length > 1 && this.samples[1].at <= this.activeMs - RATE_AVERAGE_WINDOW_MS) this.samples.shift();
  }

  /** Son dakikada depoya hic girmeyen kaynak listede yok. */
  rates(): ResourceRate[] {
    const now = this.window(RATE_NOW_WINDOW_MS);
    const average = this.window(RATE_AVERAGE_WINDOW_MS);
    return RESOURCE_KINDS
      .map((kind, index) => ({ kind, now: now[index], average: average[index] }))
      .filter((rate) => rate.now > 0 || rate.average > 0);
  }

  private window(windowMs: number) {
    const from = this.activeMs - windowMs;
    let start = this.samples[0];
    for (const sample of this.samples) if (sample.at <= from) start = sample;
    // Mac yeni basladiysa gecen sureye bolunuyor, en az kisa pencereye: ilk yuk dev bir hiz gostermesin.
    const span = Math.max(RATE_NOW_WINDOW_MS, this.activeMs - (start?.at ?? 0));
    return RESOURCE_KINDS.map((_, index) => Math.round(((this.latest[index] ?? 0) - (start?.totals[index] ?? 0)) * 60_000 / span));
  }
}

/** Degisince yeniden cizilecek metin: "energy:120:96,iron:0:12". */
export function formatResourceRates(rates: readonly ResourceRate[]) {
  return rates.map((rate) => `${rate.kind}:${rate.now}:${rate.average}`).join(",");
}

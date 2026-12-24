import type Phaser from "phaser";

/**
 * Telefonda kare hizi en cok 60.
 *
 * Sahibin istegi (2026-12-24): 90/120 Hz telefonda oyun ekran ne kadar hizliysa
 * o kadar kare ciziyor, telefon isiniyordu. Phaser'in kendi siniri (`fps.limit`)
 * kullanilmiyor: her cizimde sayaci sifirladigi icin 120 Hz'de bir titremede
 * uc yenilemeyi bekleyip 40'a dusuyor.
 */
export const FRAME_CAP_MS = 1000 / 60;
const SAMPLE_WINDOW = 31;
/** Yenileme araliginin tam kati 16,7 ms'ye bu oranda yakinsa kare hep ayni sayida yenilemede bir. */
const EVEN_TOLERANCE = 0.1;

export class FrameCap {
  private last?: number;
  private due = 0;
  private lastTick?: number;
  private readonly samples: number[] = [];
  private cursor = 0;
  private refresh = FRAME_CAP_MS;

  /** `now` anindaki ekran yenilemesinde kare cizilecek mi. */
  shouldDraw(now: number) {
    if (this.lastTick !== undefined) this.noteRefresh(now - this.lastTick);
    this.lastTick = now;
    const slack = this.refresh / 2;
    if (this.last !== undefined && this.isFast()) {
      const every = Math.round(FRAME_CAP_MS / this.refresh);
      const even = Math.abs(every * this.refresh - FRAME_CAP_MS) <= FRAME_CAP_MS * EVEN_TOLERANCE;
      // 120 Hz: iki yenilemede bir. 90 Hz: uctte iki, ortalama 60.
      const target = even ? this.last + every * this.refresh : this.due;
      if (now < target - slack) return false;
    }
    this.last = now;
    this.due = Math.max(this.due + FRAME_CAP_MS, now);
    return true;
  }

  /** 60 Hz ekranda (ve olcum dolana kadar) her yenileme ciziliyor. */
  private isFast() {
    return this.samples.length === SAMPLE_WINDOW && this.refresh < FRAME_CAP_MS * 0.87;
  }

  private noteRefresh(interval: number) {
    // Arka plandan donus ya da takilma yenileme araligi degil.
    if (!(interval > 0) || interval > 100) return;
    this.samples[this.cursor] = interval;
    this.cursor = (this.cursor + 1) % SAMPLE_WINDOW;
    if (this.samples.length === SAMPLE_WINDOW && this.cursor === 0) {
      this.refresh = [...this.samples].sort((a, b) => a - b)[SAMPLE_WINDOW >> 1];
    }
  }
}

/** Atlanan yenilemede oyun adimi hic calismiyor; gecen sure sonraki kareye ekleniyor. */
export function capFrameStep(step: (time: number, delta: number) => void, cap = new FrameCap()) {
  let skipped = 0;
  return (time: number, delta: number) => {
    if (!cap.shouldDraw(time)) {
      skipped += delta;
      return;
    }
    const total = delta + skipped;
    skipped = 0;
    step(time, total);
  };
}

/** Dongu kurulduktan sonra (ilk adimda) takiliyor; fareli cihazlarda sinir yok. */
export function installFrameCap(game: Phaser.Game) {
  game.events.once("poststep", () => {
    game.loop.callback = capFrameStep(game.loop.callback as (time: number, delta: number) => void);
  });
}

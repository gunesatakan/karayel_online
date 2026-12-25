import { clamp01 } from "./kit";

/**
 * Kalabalikta okunurluk.
 *
 * Sahibin istegi (2026-12-22): "Ozellikle oyun sonunda ne yasandigini anlamak
 * mumkun degil. Vuruslar ile dusmanlar kaotik bir renk solenine donuyor. Ve
 * birbirinden ayirmak guc." `VfxLod` yalnizca cihaz zorlaninca kisiyor; bu,
 * ekran kalabaliklasinca kisiyor. Sakin dalgada (0) efektler oldugu gibi.
 *
 * Kural (sahibin istegi, 2026-12-25: "Dusmanlar ile mermiler arasinda
 * belirgin bir kontrast farki olmali"): parlaklik merminin, koyuluk dusmanin.
 * - Kalabalik arttikca dusmanin govdesi, konturu, kalkani ve can sayisi
 *   kararip geri cekiliyor; vurulunca konturu bir an tam parlakligina donuyor.
 * - Ucan mermi en ustte, neon ve kisilmadan (`neon-shots`, `phosphor`);
 *   yalnizca genis halesi soluyor.
 * - Carpma, patlama ve isinlar dusmanin altinda, soluk ve soguk tonda.
 */

/** Bu yuke kadar sahne sakin; `CROWD_FULL`da en okunur hal. */
export const CROWD_START = 12;
export const CROWD_FULL = 40;
/** Merminin agirligi: iki mermi bir dusman kadar yer kapliyor. */
export const CROWD_SHOT_WEIGHT = 0.5;
/** Yumusatma: seviye tek karede ziplamasin. */
const SMOOTH_MS = 600;
/** Katman sirasi ve yazilar bu esiklerde degisiyor (histerezis). */
const BUSY_ON = 0.55;
const BUSY_OFF = 0.35;

/** Kalabalikta tepkimelerin yaklastigi soguk ton ve en cok ne kadar yaklastigi. */
export const CROWD_SHOT_TONE = 0xa9c4dc;
export const CROWD_TONE_MIX = 0.7;

/**
 * Dusmanin derinligi: isinlar (10) ve kalabaliktaki carpmalarin (11.2) ustunde,
 * olum efektlerinin (11.7), ucan merminin ve kulelerin (12) altinda. Dusmana bagli
 * butun yuzeyler buna gore bagil (-0.08 .. +0.15); iki grup birbirine girmiyor.
 */
export const ENEMY_GROUND_DEPTH = 11.3;
export const ENEMY_AIR_DEPTH = 11.54;
export const getEnemyDepth = (air: boolean) => air ? ENEMY_AIR_DEPTH : ENEMY_GROUND_DEPTH;
/** Kalabalikta carpmalar ve parlamalar dusmanin altina iniyor: govde acikta. */
export const CROWD_IMPACT_DEPTH = 11.2;
/**
 * Ucan mermi dusmanlarin ve olum efektlerinin (11.7) ustunde, kulelerin (12)
 * altinda. Eskiden dusmanin altindaydi (10.85-11.2): kalabalikta parlak govde
 * neon mermiyi ortuyordu. Sirasiyla koyu cevre, isik, govde, dokulu mermi.
 */
export const SHOT_SHADE_DEPTH = 11.72;
export const SHOT_GLOW_DEPTH = 11.73;
export const SHOT_BODY_DEPTH = 11.75;
export const SHOT_SPRITE_DEPTH = 11.77;

export class CombatClarity {
  level = 0;
  busy = false;
  private at?: number;
  private forced?: number;

  /** Karenin yuku: ekrandaki dusman ve mermi sayisi. */
  note(enemies: number, shots: number, now: number) {
    const target = this.forced ?? clamp01((enemies + shots * CROWD_SHOT_WEIGHT - CROWD_START) / (CROWD_FULL - CROWD_START));
    const elapsed = this.at === undefined ? 0 : Math.max(0, now - this.at);
    this.at = now;
    this.level = this.forced ?? this.level + (target - this.level) * (1 - Math.exp(-elapsed / SMOOTH_MS));
    this.busy = this.busy ? this.level > BUSY_OFF : this.level >= BUSY_ON;
  }

  reset() {
    this.level = 0;
    this.busy = false;
    this.at = undefined;
  }

  /** Karsilastirma icin seviyeyi sabitle; `undefined` otomatige doner. */
  force(level: number | undefined) {
    this.forced = level === undefined ? undefined : clamp01(level);
  }

  /** Isin: atis yonu hep okunuyor. */
  get shot() { return 1 - 0.3 * this.level; }
  /** ADD isik (hale, parlama): kalabaligi beyaza yakan asil katman. */
  get glow() { return 1 - 0.75 * this.level; }
  /** Carpma ve olum. */
  get impact() { return 1 - 0.65 * this.level; }
  /** Dusmanin govdesi ve kalkani: kalabalikta koyu siluet. 1/32'lik basamak: ton her karede degismesin. */
  get enemy() { return 1 - 0.45 * Math.round(this.level * 32) / 32; }
  /** Dusmanin konturu ve can sayisi: govdeden az kararan, yeri okunan cizgi. */
  get enemyLine() { return 1 - 0.38 * Math.round(this.level * 32) / 32; }
  /** Tepkimeler: buyuk ve renkli, en cok onlar kisiliyor. */
  get reaction() { return 1 - 0.6 * this.level; }
  /** Rengin soguk tona karisma orani. */
  get tone() { return CROWD_TONE_MIX * this.level; }
}

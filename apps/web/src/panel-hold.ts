/**
 * Panel acikken oyunun durmasi (sahibin istegi, 2026-12-27).
 *
 * Durduran sunucu (`panel:hold`); burasi ekrandakiyle sunucunun soyledigini
 * (`GameSnapshot.panelHold`) karsilastirip yalnizca fark varken haber veriyor.
 * Kaybolan mesaj, yenilenen sayfa ya da sunucunun kendiliginden suren oyunu
 * (beceri kullanimi) ayni karsilastirmayla kendini toparliyor.
 */

/**
 * Oyunu durduran paneller: cekmeceler ve seritleri (isci yeri secimi dahil),
 * kule paneli, Detay, istatistik, ayarlar, savunma ozeti, kart secimi.
 * Performans penceresi yok: akan oyunu olcuyor.
 */
export const PAUSING_PANELS = [
  ".game-controls__drawer", ".tower-sheet", "[data-hud-details][open]",
  ".game-hud__popup--stats", ".game-hud__popup--audio", "dialog[open]", "#card-root.card-draft--visible"
].join(",");

/** Gonderilen istegin yaniti bu surede gorunmezse yeniden soyleniyor. */
export const PANEL_HOLD_RETRY_MS = 700;

export class PanelHoldSync {
  private sent?: boolean;
  private sentAt = 0;

  /**
   * Sunucuya yollanacak deger; soylenecek bir sey yoksa `undefined`.
   * `held` yoksa (takim, kurulum, ogretici, eski sunucu) durdurma yok.
   */
  next(wanted: boolean, held: boolean | undefined, now: number): boolean | undefined {
    if (held === undefined) {
      this.sent = undefined;
      return undefined;
    }
    const waiting = this.sent !== undefined && now - this.sentAt < PANEL_HOLD_RETRY_MS;
    if (wanted === (waiting ? this.sent : held)) return undefined;
    this.sent = wanted;
    this.sentAt = now;
    return wanted;
  }
}

import { getTowerTier } from "@karayel/shared";

/**
 * Kulenin enerji parlamasi: atista kristal yanar, isik gorselin renkli
 * parcalari uzerinde namluya yurur; surekli isinda renkli parcalar isin
 * boyunca yanik kalir.
 *
 * Isik cizilmiyor: `tools/build-tower-core-glow.py` kule gorsellerinin
 * yalnizca enerji piksellerini ayikliyor (satir kule gorseli, sutun kare;
 * duzen ve olculer orayla ayni). Kule basina tek goruntu ve hepsi ayni doku
 * ile derinlikte, yani tek cizim cagrisi; ates etmeyen kulede hic yok.
 */
export const CORE_GLOW_CELL = 96;
export const CORE_GLOW_WAVE_FRAMES = 8;
/** Hepsi yanik: surekli isin. */
export const CORE_GLOW_FULL_FRAME = 8;
const COLUMNS = CORE_GLOW_WAVE_FRAMES + 1;
/** AttackLord: kule basina uc kademe gorseli, uc satir. */
const TIERED_ROWS = ["warrior-1", "warrior-3", "warrior-4", "warrior-5", "warrior-6", "warrior-2"];
/** ZentaX: her seviyede ayni gorsel, tek satir. Saray Arsivi ve Abarti ates etmiyor. */
const SINGLE_ROWS = ["zeynep-1", "zeynep-2", "zeynep-3", "zeynep-6"];

export const CORE_GLOW_FRAME_MS = 26;
/** Dalganin kristalden namluya suresi: atistan bu kadar once basliyor. */
export const CORE_GLOW_LEAD_MS = CORE_GLOW_FRAME_MS * 6;
/** Yeni isin iki snapshot arasinda, kendi anindan bu kadar once cizilmeye basliyor (olculdu). */
export const CORE_GLOW_BEAM_EARLY_MS = 45;
export const CORE_GLOW_WAVE_MS = CORE_GLOW_FRAME_MS * CORE_GLOW_WAVE_FRAMES;
/** Kucuk ve ince: govdeyi yikamasin, yalnizca enerji belli olsun. */
export const CORE_GLOW_WAVE_ALPHA = 0.7;
const BEAM_ALPHA = 0.6;
const BEAM_RISE_MS = 70;
const BEAM_FALL_MS = 170;
/** Surekli isinda parlakligin hafif nefesi. */
const BEAM_BREATH = 0.12;
const BEAM_BREATH_MS = 420;
/** Oynatma gecikmesi icinde bir kulenin sirada bekleyen en cok atisi. */
const MAX_PENDING = 8;

/** Sayfadaki satirin ilk karesi; parlamasi olmayan kulede -1. */
export function getCoreGlowRow(definitionId: string, level: number) {
  const tiered = TIERED_ROWS.indexOf(definitionId);
  if (tiered >= 0) return (tiered * 3 + getTowerTier(level) - 1) * COLUMNS;
  const single = SINGLE_ROWS.indexOf(definitionId);
  return single < 0 ? -1 : (TIERED_ROWS.length * 3 + single) * COLUMNS;
}

export type CoreGlow = {
  /** Siradaki dalgalarin baslangic anlari (artan). */
  starts: number[];
  /** Surekli isinin son goruldugu an ve yumusatilmis parlakligi (0-1). */
  beamAt: number;
  beam: number;
  /** Son cizim ani: isinin gecisi sureyle. */
  at: number;
};

export function createCoreGlow(): CoreGlow {
  return { starts: [], beamAt: -Infinity, beam: 0, at: -Infinity };
}

/** Atis `shotAt`te namludan cikacak: dalga o ana namluya varacak sekilde. */
export function noteCoreShot(glow: CoreGlow, shotAt: number) {
  const start = shotAt - CORE_GLOW_LEAD_MS;
  let index = glow.starts.length;
  while (index > 0 && glow.starts[index - 1] > start) index -= 1;
  glow.starts.splice(index, 0, start);
  if (glow.starts.length > MAX_PENDING) glow.starts.shift();
}

export type CoreGlowView = { frame: number; alpha: number };
const VIEW: CoreGlowView = { frame: 0, alpha: 0 };

/**
 * Bu karede gosterilecek kare ve parlaklik; sonen kulede alpha 0. Donen nesne
 * yeniden kullaniliyor. Hareket azaltmada dalga yok, isinin parlakligi sabit.
 */
export function stepCoreGlow(glow: CoreGlow, now: number, still: boolean): CoreGlowView {
  const deltaMs = Math.max(0, Math.min(100, now - glow.at));
  glow.at = now;
  const lit = now - glow.beamAt < 60;
  glow.beam = lit ? Math.min(1, glow.beam + deltaMs / BEAM_RISE_MS) : Math.max(0, glow.beam - deltaMs / BEAM_FALL_MS);
  // Yeni dalga eskisinin yerine: hizli atista isik ust uste binip patlamasin.
  while (glow.starts.length > 0 && (now - glow.starts[0] >= CORE_GLOW_WAVE_MS || (glow.starts.length > 1 && now >= glow.starts[1]))) {
    glow.starts.shift();
  }
  VIEW.alpha = 0;
  if (glow.beam > 0) {
    VIEW.frame = CORE_GLOW_FULL_FRAME;
    VIEW.alpha = BEAM_ALPHA * glow.beam * (still ? 1 : 1 + BEAM_BREATH * Math.sin(now / BEAM_BREATH_MS * Math.PI * 2));
  } else if (!still && glow.starts.length > 0 && now >= glow.starts[0]) {
    VIEW.frame = Math.min(CORE_GLOW_WAVE_FRAMES - 1, Math.floor((now - glow.starts[0]) / CORE_GLOW_FRAME_MS));
    VIEW.alpha = CORE_GLOW_WAVE_ALPHA;
  }
  return VIEW;
}

/** Isinin kulesi: `beam-<kule>`, cift kiriste sonuna `-b`/`-c` ekli. */
export function getBeamTowerId(beamId: string, hasTower: (id: string) => boolean) {
  if (!beamId.startsWith("beam-")) return undefined;
  const id = beamId.slice(5);
  if (hasTower(id)) return id;
  const single = id.replace(/-[a-z]$/, "");
  return hasTower(single) ? single : undefined;
}

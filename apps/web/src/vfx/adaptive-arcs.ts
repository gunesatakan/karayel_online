import type Phaser from "phaser";

/**
 * Dolu daire ve yuvarlak kosesi boyuna gore noktayla cizmek.
 *
 * Phaser WebGL'de her yayi boyuna bakmadan 100 parcayla kuruyor ve dolu sekli
 * degismese de her karede yeniden ucgenliyor: 2 birimlik kosesi olan bir can
 * cubugu 400 nokta. Burada yay, ayni egriye `ARC_TOLERANCE` birimden fazla
 * sapmayan en az parcayla ve hazir `lineTo` noktalariyla yaziliyor. Buyuk
 * daireler yine 100 parca.
 *
 * Cizgiler (seviye halkalari, cerceveler) bilerek Phaser'da kaliyor: yari
 * saydam cizginin dokusu parca sayisina bagli, azaltmak halkayi degistiriyor.
 * 40 kule ve 60 dusmanlik ayni karede (2026-12-24): 1,27 milyon pikselin 31'i
 * farkli, cizim 10 ms -> 3,5 ms. Cizgiler de katilsa 1,7 ms ama 9239 piksel.
 */
export const ARC_TOLERANCE = 0.003;
/** Phaser'in sabit parca sayisi (`iterStep = 0.01`); ust sinir. */
export const PHASER_ARC_SEGMENTS = 100;

const FULL_TURN = Math.PI * 2;

/** Phaser'in cizicisindeki aciklik hesabinin aynisi. */
export function getArcSpan(startAngle: number, endAngle: number, anticlockwise: boolean) {
  const span = endAngle - startAngle;
  if (anticlockwise) {
    if (span < -FULL_TURN) return -FULL_TURN;
    return span > 0 ? -FULL_TURN + span % FULL_TURN : span;
  }
  if (span > FULL_TURN) return FULL_TURN;
  return span < 0 ? FULL_TURN + span % FULL_TURN : span;
}

/** Yayin parca sayisi: kirisin egriden sapmasi `ARC_TOLERANCE`'i gecmiyor. */
export function getArcSegments(radius: number, span: number) {
  const size = Math.abs(radius);
  const step = size > ARC_TOLERANCE ? 2 * Math.acos(1 - ARC_TOLERANCE / size) : Math.PI / 2;
  return Math.max(2, Math.min(PHASER_ARC_SEGMENTS, Math.ceil(Math.abs(span) / step)));
}

type ArcGraphics = Pick<Phaser.GameObjects.Graphics, "arc" | "lineTo" | "fillCircle" | "fillRoundedRect">;

const installed = new WeakSet<object>();

/**
 * `fillCircle` ve `fillRoundedRect` suresince `arc`i degistirir. Yukleme
 * sahnesi bittikten sonra cagriliyor: orada uretilen dokular tuvalin kendi
 * yayiyla cizilmeye devam ediyor.
 */
export function installAdaptiveArcs(prototype: ArcGraphics) {
  if (installed.has(prototype)) return;
  installed.add(prototype);
  const { arc, fillCircle, fillRoundedRect } = prototype;
  let filling = false;
  prototype.arc = function (this: Phaser.GameObjects.Graphics, x, y, radius, startAngle, endAngle, anticlockwise = false, overshoot = 0) {
    const span = getArcSpan(startAngle, endAngle, anticlockwise);
    if (!filling || overshoot || !Number.isFinite(span) || !Number.isFinite(radius)) {
      return arc.call(this, x, y, radius, startAngle, endAngle, anticlockwise, overshoot);
    }
    const segments = getArcSegments(radius, span);
    for (let index = 0; index <= segments; index += 1) {
      const angle = startAngle + span * index / segments;
      this.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    return this;
  };
  prototype.fillCircle = function (this: Phaser.GameObjects.Graphics, ...args) {
    filling = true;
    try { return fillCircle.apply(this, args); } finally { filling = false; }
  };
  prototype.fillRoundedRect = function (this: Phaser.GameObjects.Graphics, ...args) {
    filling = true;
    try { return fillRoundedRect.apply(this, args); } finally { filling = false; }
  };
}

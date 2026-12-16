import type Phaser from "phaser";
import type { ProjectileSnapshot, ProjectileTransferEvent, TransferId } from "@karayel/shared";

type Graphics = Phaser.GameObjects.Graphics;
export const transferColors: Record<TransferId, number> = {
  prism: 0x60eeff, surge: 0xffdc52, expose: 0xd39aff, focus: 0xfff1b2,
  notch: 0xff7958, arc: 0x66aaff, drag: 0x4cf6bf, halo: 0xff94d8
};
const white = 0xfffdf6;
// Phaser skips joins for strokes <= 2 local units, even when scaled up.
const pathScale = 16;

// Local +X follows the velocity. Only the wake stretches as the shot clears the beam.
export function drawTransfer(g: Graphics, kind: TransferId, x: number, y: number, r: number,
  phase: number, still: boolean, low: boolean, angle = 0, wake = 1, alpha = 1) {
  const t = still ? 0.4 : phase % 1;
  const pulse = Math.sin(t * Math.PI * 2);
  const c = transferColors[kind];
  const fill = (color = c, opacity = 1) => g.fillStyle(color, opacity * alpha);
  const line = (color: number, width: number, opacity = 1) => g.lineStyle(width, color, opacity * alpha);
  const streak = (end: number, v: number, width: number, color: number, opacity = 1) =>
    fill(color, opacity).fillTriangle(-end, v, -0.28, -width, -0.28, width);
  g.save().translateCanvas(x, y).rotateCanvas(angle).scaleCanvas(r, r);
  if (!low) {
    fill(c, 0.14).fillEllipse(-0.32, 0, 3.1, 1.72);
    fill(c, 0.24).fillEllipse(-0.15, 0, 2.2, 1.23);
  }
  g.save().scaleCanvas(wake, 1);
  switch (kind) {
    case "prism":
      streak(5.6, -1.02, 0.37, c);
      streak(5.6, 1.02, 0.37, 0xff72c4);
      streak(4.8 + 0.4 * pulse, 0, 0.21, white);
      break;
    case "surge":
      for (const s of [-1, 1]) {
        streak(4.9, s * 0.68, 0.22, 0x49baff);
        const k = 2.6 + 0.38 * pulse;
        fill(c).fillTriangle(-5.9, s * 0.18, -k + 0.4, s * 0.77, -k, s * 0.12);
        fill(c).fillTriangle(-k, s * 0.79, -k - 0.3, s * 0.33, 0, 0);
      }
      break;
    case "expose": {
      streak(5.9, 0, 0.32, 0x9353ff, 0.7);
      const steps = low ? 12 : 28;
      g.save().scaleCanvas(1 / pathScale, 1 / pathScale);
      for (const s of [-1, 1]) {
        line(s < 0 ? c : 0xff9cec, 0.18 * pathScale).beginPath().moveTo(0, 0);
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          g.lineTo(-5.7 * u * pathScale, s * 0.78 * pathScale * Math.sin((4 * u - 2 * t) * Math.PI) * Math.sin(u * Math.PI));
        }
        g.strokePath();
      }
      g.restore();
      break;
    }
    case "focus":
      streak(6.2, 0, 0.51, 0xff9b23, 0.78);
      streak(6, 0, 0.24, white);
      for (const s of [-1, 1]) {
        const offset = s * (0.52 + pulse * 0.08);
        fill(c).fillTriangle(-4.8, offset, -1.5, offset * 0.65, -2.2, offset * 1.08);
      }
      break;
    case "notch":
      streak(5.8, 0, 0.45, 0xff6133, 0.67);
      for (let i = 0; i < 3; i++) {
        const u = 1.04 + (i + t) * 1.22;
        const h = 1.2 - u * 0.12;
        for (const s of [-1, 1]) {
          fill(c, 1 - (i + t) / 4).fillTriangle(-u, 0, -u - 0.91, s * h, -u - 0.55, 0);
        }
      }
      break;
    case "arc": {
      const k = 0.78 + 0.17 * pulse;
      streak(5.6, 0, 0.52, 0x306aff, 0.65);
      const a = pathScale;
      g.save().scaleCanvas(1 / a, 1 / a);
      for (const s of [-1, 1]) {
        line(s < 0 ? c : 0xc3faff, (s < 0 ? 0.29 : 0.18) * a)
          .beginPath().moveTo(-5.9 * a, s * 0.52 * a).lineTo(-4.2 * a, -s * 0.14 * a)
          .lineTo(-3.66 * a, s * k * a).lineTo(-2.3 * a, -s * 0.53 * a)
          .lineTo(-1.84 * a, s * 0.29 * a).lineTo(0, 0).strokePath();
      }
      g.restore();
      if (!low) fill(white).fillCircle(-3.66, -k, 0.23);
      break;
    }
    case "drag":
      streak(5.8, 0, 0.54, c, 0.36);
      for (let i = 0; i < 5; i++) {
        const u = (i + t) / 5;
        const h = 0.74 - 0.49 * u;
        fill(c, 1 - u).fillRect(-1.5 - u * 4.5, -h, 0.68 - u * 0.4, h * 2);
      }
      break;
    case "halo":
      streak(5.8, 0, 0.48, 0xff4d9f);
      streak(5.2, 0, 0.18, white);
      for (let i = 0; i < 3; i++) {
        const u = (i + t) / 3;
        const h = 1.1 - 0.65 * u;
        const px = -1.2 - 4.1 * u;
        g.save().scaleCanvas(1 / pathScale, 1 / pathScale);
        line(c, 0.19 * pathScale, 1 - u * 0.78).strokeEllipse(px * pathScale, 0, h * 0.83 * pathScale, h * 2 * pathScale, low ? 12 : 24);
        g.restore();
        if (!low) fill(white, 1 - u).fillCircle(px, h * (i === 1 ? 1 : -1), 0.15);
      }
      break;
  }
  g.restore();

  // The bright spine sits on the original body, even on short or stationary frames.
  switch (kind) {
    case "prism":
      fill().fillTriangle(-1.33, -0.7, 1, 0, -0.39, 0);
      fill(0xff72c4).fillTriangle(-1.33, 0.7, 1, 0, -0.39, 0);
      fill(white).fillTriangle(-0.32, -0.28, 1, 0, -0.32, 0.28);
      break;
    case "surge":
      for (const s of [-1, 1]) {
        fill(0x49baff).fillTriangle(-1.48, s * 0.99, -1.05, 0, 0.51, s * 0.25);
        fill(c).fillTriangle(-1.08, s * 0.62, 0.98, s * 0.27, -0.62, 0);
        line(white, 0.13).lineBetween(-0.65, s * 0.28, 0.88, s * 0.27);
      }
      break;
    case "expose":
      fill().fillEllipse(-0.24, 0, 2.18, 1.24);
      fill(0x702ac2).fillEllipse(-0.18, 0, 1.52, 0.94);
      fill(white).fillEllipse(0, 0, 0.5, 0.87);
      break;
    case "focus":
      fill(c).fillTriangle(-1.84, -0.49, 1.12, 0, -1.84, 0.49);
      fill(white).fillTriangle(-2.1, -0.22, 1.12, 0, -2.1, 0.22);
      break;
    case "notch":
      for (const s of [-1, 1]) {
        fill(c).fillTriangle(-1.26, s * 0.96, 0.94, 0, -0.62, 0);
        fill(white).fillTriangle(-0.8, s * 0.51, 0.94, 0, -0.26, 0);
      }
      break;
    case "arc":
      fill(0x3877ff).fillCircle(0, 0, 0.85);
      fill(c).fillCircle(0, 0, 0.65);
      fill(white).fillCircle(0, 0, 0.44);
      break;
    case "drag":
      fill(c).fillRect(-0.94, -0.72, 1.28, 1.44);
      fill(white).fillRect(0.38, -0.55, 0.43, 1.1);
      fill(0x087366).fillRect(-0.65, -0.33, 0.72, 0.66);
      break;
    case "halo":
      fill(c).fillEllipse(-0.18, 0, 2.18, 1.27);
      fill(white).fillEllipse(0, 0, 1.46, 0.72);
      break;
  }
  g.restore();
}

type Charge = ProjectileTransferEvent & { start: number; seen?: number };
type Trace = Omit<ProjectileTransferEvent, "id"> & { start: number; distance: number };
const traceMs = 105;

export class TransferVfx {
  private readonly g: Graphics;
  private readonly charges = new Map<string, Charge>();
  private readonly traces: Trace[] = [];
  private now = 0;
  private scale = 1;
  private low = false;
  private still = false;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(11.1);
  }

  charge(event: ProjectileTransferEvent, now: number) {
    if (this.charges.size >= 256) this.charges.delete(this.charges.keys().next().value!);
    this.charges.set(event.id, { ...event, start: now });
  }

  contact(id: string, x: number, y: number, now: number) {
    const charge = this.charges.get(id);
    if (!charge) return;
    this.charges.delete(id);
    // A pickup and first hit can arrive in one tick. Keep just that last
    // segment visible briefly, never a second moving shot or an impact pulse.
    if (charge.seen !== undefined && now - charge.seen >= traceMs) return;
    const dx = x - charge.x, dy = y - charge.y;
    const distance = Math.hypot(dx, dy);
    const angle = distance > 1 ? Math.atan2(dy, dx) : charge.angle;
    if (this.traces.length >= 48) this.traces.shift();
    this.traces.push({ x, y, angle, kind: charge.kind, start: charge.seen ?? now, distance });
  }

  beginFrame(now: number, scale: number, still: boolean, low: boolean) {
    this.g.clear();
    this.now = now;
    this.scale = scale;
    this.still = still;
    this.low = low;
    for (const [id, charge] of this.charges) {
      if (now - charge.start < 10000) break;
      this.charges.delete(id);
    }
    for (let i = this.traces.length - 1; i >= 0; i--) {
      const e = this.traces[i];
      const fade = 1 - (now - e.start) / traceMs;
      if (fade <= 0) this.traces.splice(i, 1);
      else if (!low || this.traces.length - i <= 20) {
        const r = 5.5 * scale;
        drawTransfer(this.g, e.kind, e.x, e.y, r, 0, true, low, e.angle,
          Math.max(0.2, Math.min(1, e.distance / (6.2 * r))), fade);
      }
    }
  }

  drawShot(shot: ProjectileSnapshot, radius: number, sink: number, direction?: number) {
    const charge = this.charges.get(shot.id);
    if (!charge) return;
    const dx = shot.x - charge.x, dy = shot.y - charge.y;
    if (charge.seen === undefined) {
      if (dx * Math.cos(charge.angle) + dy * Math.sin(charge.angle) < -0.5) return;
      charge.seen = this.now;
    }
    const r = Math.max(4.8 * this.scale, Math.min(7 * this.scale, radius)) * sink;
    const wake = Math.max(0.2, Math.min(1, Math.hypot(dx, dy) / (6.2 * r)));
    drawTransfer(this.g, charge.kind, shot.x, shot.y, r, (this.now - charge.seen) / 410,
      this.still, this.low, direction ?? charge.angle, wake, sink);
    return transferColors[charge.kind];
  }
}

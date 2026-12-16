import type Phaser from "phaser";
import type { ProjectileSnapshot, ProjectileTransferEvent, TransferId } from "@karayel/shared";

type Graphics = Phaser.GameObjects.Graphics;
export const transferColors: Record<TransferId, number> = {
  prism: 0x60eeff, surge: 0xffdc52, expose: 0xd39aff, focus: 0xfff1b2,
  notch: 0xff7958, arc: 0x66aaff, drag: 0x4cf6bf, halo: 0xff94d8
};
const white = 0xfff9eb;

/** Each charge has a readable still silhouette, also used on the moving shot. */
export function drawTransfer(g: Graphics, kind: TransferId, x: number, y: number, r: number,
  phase: number, still: boolean, low: boolean, angle = 0) {
  const p = still ? 0.48 : Math.max(0, phase);
  const a = Math.min(1, (1 - phase) * 3.2);
  const c = transferColors[kind];
  const w = Math.max(1.45, r * 0.075);
  const expand = 1 - (1 - p) ** 3;
  const size = r * (0.62 + 0.38 * expand);
  const line = (color = c, width = 1, alpha = 1) => g.lineStyle(w * width, color, alpha * a);
  const fill = (color = c, alpha = 1) => g.fillStyle(color, alpha * a);
  const bead = (u: number, v: number, radius = 0.13, color = c) => {
    fill(color).fillCircle(x + u * size, y + v * size, size * radius);
    if (!low) fill(white).fillCircle(x + u * size, y + v * size, size * radius * 0.48);
  };
  if (!low) fill(c, 0.11).fillCircle(x, y, size * 0.76);
  switch (kind) {
    case "prism": {
      const length = 0.42 + expand * 0.64;
      g.save().translateCanvas(x, y).rotateCanvas(angle).scaleCanvas(size, size);
      g.lineStyle(w / size, white, a).lineBetween(-length, 0, -0.24, 0);
      for (const side of [-1, 1]) {
        const ax = length * 0.92, ay = side * (0.36 + p * 0.5);
        const color = side === 1 ? 0xff78b6 : c;
        g.lineStyle(1.35 * w / size, color, a).lineBetween(0.12, 0, ax, ay);
        fill(color).fillTriangle(ax - 0.22, ay, ax, ay - 0.21 * side, ax + 0.12, ay + 0.1 * side);
      }
      fill(c, 0.8).fillTriangle(-0.42, 0.4, 0, -0.45, 0.42, 0.4);
      g.lineStyle(w / size, white, a).strokeTriangle(-0.42, 0.4, 0, -0.45, 0.42, 0.4);
      g.restore();
      break;
    }
    case "surge": {
      for (const side of [-1, 1]) {
        const edge = x + side * size * (0.06 + 0.3 * p);
        line(0x64cfff, 1.35).beginPath().moveTo(edge, y - size * 0.82)
          .lineTo(edge + side * size * 0.6, y - size * 0.58)
          .lineTo(edge + side * size * 0.5, y + size * 0.24).lineTo(edge, y + size * 0.83).strokePath();
      }
      fill().fillTriangle(x + size * 0.26, y - size, x - size * 0.32, y + 0.08 * size, x + size * 0.09, y);
      fill().fillTriangle(x - size * 0.26, y + size, x + size * 0.32, y - 0.08 * size, x - size * 0.09, y);
      break;
    }
    case "expose": {
      const open = size * (0.24 + 0.32 * Math.sin(Math.PI * p));
      for (const side of [-1, 1]) {
        line(c, 1.3).beginPath().moveTo(x - size, y).lineTo(x - 0.4 * size, y + side * open)
          .lineTo(x + 0.4 * size, y + side * open).lineTo(x + size, y).strokePath();
        line(white).lineBetween(x, y + side * (open + w), x, y + side * size);
      }
      fill().fillEllipse(x, y, open * 0.77, open * 1.5);
      bead(0, 0, 0.085, white);
      break;
    }
    case "focus": {
      for (let i = 0; i < 8; i++) {
        const f = i * Math.PI / 4 + p * 0.54;
        const dx = Math.cos(f), dy = Math.sin(f);
        const len = size * (i % 2 ? 0.48 : 1.06);
        const d = (1 - expand) * size * 0.55;
        fill(i % 2 ? 0xffb336 : c).fillTriangle(x + dx * len, y + dy * len,
          x + dx * d - dy * w * 2.6, y + dy * d + dx * w * 2.6,
          x + dx * d + dy * w * 2.6, y + dy * d - dx * w * 2.6);
      }
      bead(0, 0, 0.21, white);
      break;
    }
    case "notch": {
      for (let i = -1; i <= 1; i++) {
        const bx = x + size * (i * 0.46 + 0.2 - p * 0.4);
        const h = size * (i === 0 ? 0.96 : 0.66);
        fill().fillTriangle(bx + h * 0.55, y - h, bx - h * 0.58, y + h, bx + w * 2.3, y);
        line(white, 0.7).lineBetween(bx + h * 0.55, y - h, bx - h * 0.58, y + h);
        if (!low) bead(i * 0.46 - 0.4, 0.6 + 0.36 * p, 0.07);
      }
      break;
    }
    case "arc": {
      const bend = 0.42 + Math.sin(p * 16) * 0.1;
      for (const side of [-1, 1]) {
        line(c, 1.4).beginPath().moveTo(x, y).lineTo(x + side * size * 0.44, y - side * bend * size)
          .lineTo(x + side * size * 0.51, y + side * 0.12 * size)
          .lineTo(x + side * size, y - side * 0.36 * size).strokePath();
        bead(side, -side * 0.36, 0.17);
      }
      bead(0, 0, 0.21);
      break;
    }
    case "drag": {
      const half = size * 0.58;
      for (const side of [-1, 1]) {
        const edge = y + side * size * 0.79;
        line(white, 1.2).lineBetween(x - half - w, edge, x + half + w, edge);
        line().beginPath().moveTo(x - half, edge).lineTo(x, y).lineTo(x + half, edge).strokePath();
        const sand = half * (side === 1 ? p : 1 - p);
        fill().fillTriangle(x - sand, edge - side * w, x + sand, edge - side * w, x, edge - side * (sand + w));
      }
      bead(0, p * 0.42, 0.08);
      break;
    }
    case "halo": {
      const f = p * Math.PI * 2;
      for (const side of [-1, 1]) {
        const shift = side * (0.19 + p * 0.42);
        line(c, 1.1).strokeEllipse(x, y + shift * size, size * 1.85, size * 0.66);
        bead(side * 0.93 * Math.cos(f), shift + side * 0.33 * Math.sin(f), 0.11, white);
      }
      bead(0, 0, 0.17);
      break;
    }
  }
}

type Flare = ProjectileTransferEvent & { start: number; impact: boolean };

export class TransferVfx {
  private readonly g: Graphics;
  private readonly charges = new Map<string, { kind: TransferId; until: number }>();
  private readonly flares: Flare[] = [];
  private projectiles: readonly ProjectileSnapshot[] = [];

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(13.6);
  }

  track(projectiles: readonly ProjectileSnapshot[]) { this.projectiles = projectiles; }

  emit(e: ProjectileTransferEvent, now: number, impact = false) {
    if (impact) this.charges.delete(e.id);
    else {
      if (this.charges.size >= 256) this.charges.delete(this.charges.keys().next().value!);
      this.charges.set(e.id, { kind: e.kind, until: now + 10000 });
    }
    if (this.flares.length >= 48) this.flares.shift();
    this.flares.push({ ...e, start: now, impact });
  }

  render(now: number, cell: number, still: boolean, low: boolean) {
    this.g.clear();
    for (const [id, charge] of this.charges) {
      if (charge.until > now) break;
      this.charges.delete(id);
    }
    if (this.charges.size) {
      let remaining = low ? 20 : 48;
      for (const shot of this.projectiles) {
        const charge = this.charges.get(shot.id);
        if (!charge) continue;
        const angle = Math.atan2(shot.vy ?? 0, shot.vx ?? 1);
        const dx = Math.cos(angle) * cell, dy = Math.sin(angle) * cell;
        this.g.lineStyle(Math.max(2, cell * 0.085), transferColors[charge.kind], 0.9)
          .lineBetween(shot.x, shot.y, shot.x - dx * 0.82, shot.y - dy * 0.82);
        drawTransfer(this.g, charge.kind, shot.x - dx * 0.46, shot.y - dy * 0.46, cell * 0.27, 0.5, true, true, angle);
        if (--remaining === 0) break;
      }
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const e = this.flares[i];
      const phase = Math.max(0, (now - e.start) / (e.impact ? 600 : 360));
      if (phase >= 1) this.flares.splice(i, 1);
      else if (!low || this.flares.length - i <= 20) {
        drawTransfer(this.g, e.kind, e.x, e.y, cell * (e.impact ? 0.94 : 0.57), phase, still, low, e.angle);
      }
    }
  }
}

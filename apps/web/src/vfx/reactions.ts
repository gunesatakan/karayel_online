import type Phaser from "phaser";
import { GAME_SPEED_MULTIPLIER, REACTIONS, SOLAR_MS, type ReactionElement, type ReactionId } from "@karayel/shared";
import { t } from "../i18n";

type Graphics = Phaser.GameObjects.Graphics;
type Burst = { kind: ReactionId; x: number; y: number; start: number; duration: number };
const TAU = 2 * Math.PI;
const WHITE = 0xfff7ea;

/** Small silhouettes beside the health bar, separate from AttackLord's targeting mark. */
export function drawTrace(g: Graphics, type: ReactionElement, x: number, y: number) {
  g.fillStyle(0x020817, 0.91).fillCircle(x, y, 5);
  switch (type) {
    case "physical": g.fillStyle(0xe4eaf4).fillRect(x - 3, y - 3, 6, 6); break;
    case "light":
      g.lineStyle(1.7, 0xffed8a).lineBetween(x - 4, y, x + 4, y).lineBetween(x, y - 4, x, y + 4);
      break;
    case "fire": g.fillStyle(0xff7845).fillTriangle(x, y - 4, x - 3, y + 3, x + 3, y + 3); break;
    case "electric":
      g.lineStyle(1.7, 0x6edfff).beginPath().moveTo(x + 2, y - 4).lineTo(x - 2, y).lineTo(x + 2, y).lineTo(x - 2, y + 4).strokePath();
      break;
    case "psychic": g.lineStyle(1.6, 0xd6a3ff).strokeCircle(x, y, 3); break;
    case "cellular": g.fillStyle(0xa8f35f).fillCircle(x - 1.7, y - 1.7, 2).fillCircle(x + 1.7, y + 1.7, 2); break;
  }
}

export const reactionColors: Record<ReactionId, number> = {
  plasma: 0xed72ff, overheat: 0xff8f37, melt: 0xffbb55, magnetic: 0x61adff,
  shatter: 0xffec9e, neural: 0x88ffe8, panic: 0xff5984, fracture: 0xc594ff,
  combustion: 0xff6444, mutation: 0x94f55b, hemorrhage: 0xff3458,
  overload: 0xffe536, solar: 0xff9f32
};

export const reactionName = (kind: ReactionId) => t(`scene.effect.rx.${kind}`);
export const reactionDuration = (kind: ReactionId) => kind === "solar" ? SOLAR_MS / GAME_SPEED_MULTIPLIER
  : kind === "combustion" || kind === "hemorrhage" ? 1050 : 760;

/** Shared by the match and gallery. All lengths use map cells, phase is 0..1. */
export function drawReaction(g: Graphics, kind: ReactionId, x: number, y: number, cell: number, phase: number, still: boolean, low: boolean) {
  const p = still ? 0.46 : phase;
  const ease = 1 - (1 - p) ** 3;
  const a = Math.min(1, (1 - phase) * (kind === "solar" ? 8 : 3));
  const c = reactionColors[kind];
  const u = cell / 34;
  const w = Math.max(1.4, 2.1 * u);
  const r = (REACTIONS[kind].radius || 0.96) * cell;
  const pulse = Math.sin(Math.PI * p);
  const spokes = low ? 5 : 8;
  const line = (color: number, width = 1, alpha = 1) => g.lineStyle(w * width, color, alpha * a);
  const fill = (color: number, alpha = 1) => g.fillStyle(color, alpha * a);
  const dot = (dx: number, dy: number, radius: number, color: number) => {
    if (!low) fill(color, 0.22).fillCircle(x + dx, y + dy, radius * 1.85);
    fill(color).fillCircle(x + dx, y + dy, radius);
    fill(WHITE).fillCircle(x + dx, y + dy, radius * 0.46);
  };
  // Tapered shard with a bright facet, pointing away from its base.
  const shard = (angle: number, base: number, length: number, width: number, color: number) => {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const bx = x + dx * base, by = y + dy * base;
    const tx = bx + dx * length, ty = by + dy * length;
    fill(color).fillTriangle(bx - dy * width, by + dx * width, bx + dy * width, by - dx * width, tx, ty);
    if (!low) fill(WHITE, 0.88).fillTriangle(bx - dy * width, by + dx * width, bx, by, tx, ty);
  };

  // Distinct motion trails stay behind the core silhouettes. Skip fine particles
  // when the frame budget drops, and keep the still variant completely static.
  if (!low && !still) {
    if (kind === "plasma" || kind === "shatter" || kind === "overload") {
      for (let i = 0; i < 12; i++) {
        const angle = TAU * (i / 12 + 0.035 * Math.sin(i * 19));
        const distance = r * (0.5 + 0.55 * Math.abs(Math.cos(i * 39))) * ease;
        const tx = Math.cos(angle) * distance, ty = Math.sin(angle) * distance;
        line(i % 2 ? c : WHITE, 0.6, 0.85 * (1 - p)).lineBetween(x + tx * 0.69, y + ty * 0.69, x + tx, y + ty);
      }
    } else if (kind === "solar" || kind === "combustion" || kind === "overheat") {
      for (let i = 0; i < 9; i++) {
        const life = (i * 0.618 + p * (kind === "solar" ? 3.8 : 1.2)) % 1;
        const dx = Math.cos(i * 61 + life * 0.6) * r * 0.7;
        const dy = r * (0.28 - life * 1.42);
        fill(i % 2 ? c : WHITE, 1 - life).fillCircle(x + dx, y + dy, 1.15 * w * (1 - life));
      }
    }
  }

  switch (kind) {
    case "plasma": {
      const radius = r * (0.18 + 0.82 * ease);
      fill(c, 0.14).fillCircle(x, y, radius);
      line(c, 3.4, 0.3).strokeCircle(x, y, radius);
      line(0xaffaff, 0.9).strokeCircle(x, y, radius);
      for (let i = 0; i < 3; i++) {
        const angle = TAU * (i / 3 + p * 0.5);
        line(c, 1.8).beginPath();
        for (let j = 0; j <= 10; j++) {
          const f = angle + j * 0.14;
          const d = radius * (0.79 + Math.sin(j * 4 + p * 16) * 0.13);
          const xx = x + Math.cos(f) * d, yy = y + Math.sin(f) * d;
          if (j === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
        }
        g.strokePath();
        dot(Math.cos(angle) * radius, Math.sin(angle) * radius, w * 1.8, 0x65ffff);
      }
      break;
    }
    case "overheat": {
      // Stacked vent chevrons rising out of a hot core.
      for (let i = 0; i < 3; i++) {
        const h = y + (0.64 - i * 0.42 - ease * 0.83) * r;
        const d = r * (0.3 + 0.12 * i);
        line(i === 2 ? WHITE : c, 2.4 - i * 0.35).beginPath().moveTo(x - d, h).lineTo(x, h - d * 0.62).lineTo(x + d, h).strokePath();
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) fill(i === 0 ? 0xff4336 : c, 0.85).fillRect(x + side * r * 0.76 - w, y - r * 0.42 + i * r * 0.27, w * 2, r * 0.17);
      }
      break;
    }
    case "melt": {
      const d = r * 0.58;
      line(c, 1.5).beginPath().moveTo(x - d, y + d * 0.15).lineTo(x - d, y - d).lineTo(x + d, y - d).lineTo(x + d, y + d * 0.15).strokePath();
      for (let i = -2; i <= 2; i++) {
        const dx = i * d * 0.46;
        const drop = d * ((0.6 + p * (2.3 - 0.36 * Math.abs(i))) % 2.65 - 0.68);
        line(0xe55427, 2.6).lineBetween(x + dx, y - d * 0.7, x + dx, y + drop);
        dot(dx, drop, w * 1.45, c);
      }
      break;
    }
    case "magnetic": {
      // Opposing poles snap inward.
      for (const side of [-1, 1]) {
        const dx = side * r * (1.15 - 0.76 * pulse);
        const h = r * 0.52;
        line(side < 0 ? c : 0xff5f7f, 2.6).beginPath().moveTo(x + dx * 0.62, y - h).lineTo(x + dx, y - h)
          .lineTo(x + dx, y + h).lineTo(x + dx * 0.62, y + h).strokePath();
      }
      for (let i = 0; i < 4; i++) shard(TAU * i / 4, w, r * (i % 2 ? 0.76 : 0.28), w * 1.6, WHITE);
      break;
    }
    case "shatter":
      for (let i = 0; i < spokes; i++) {
        const angle = i * TAU / spokes + 0.31 + 0.16 * Math.sin(i * 6.5);
        const d = r * (0.72 + 0.28 * Math.cos(i * 3)) * ease;
        shard(angle, d * 0.52, d * 0.55 + w, w * (2.5 - p), i % 2 ? c : 0xbbeaff);
      }
      break;
    case "neural": {
      const d = r * (0.65 + 0.28 * pulse);
      for (let i = 0; i < 5; i++) {
        const f = i * TAU / 5 + 0.7 * p;
        const dx = d * Math.cos(f), dy = d * Math.sin(f);
        line(i % 2 ? 0x56a9ff : c, 1.2).beginPath().moveTo(x, y).lineTo(x + dx * 0.55 - dy * 0.25, y + dy * 0.55 + dx * 0.25)
          .lineTo(x + dx * 0.5, y + dy * 0.5).lineTo(x + dx, y + dy).strokePath();
        dot(dx, dy, w * 1.75, c);
      }
      dot(0, 0, w * 2.8, 0x7c9cff);
      break;
    }
    case "panic":
      for (let i = -1; i <= 1; i++) {
        const f = -Math.PI / 2 + i * 0.57;
        const d = r * (0.24 + ease * 0.45 - 0.18 * Math.abs(i));
        shard(f, d, r * (0.69 - Math.abs(i) * 0.2), w * 2, c);
        dot(Math.cos(f) * (d - 3 * w), Math.sin(f) * (d - 3 * w), w * 1.25, WHITE);
      }
      break;
    case "fracture": {
      const d = r * (0.64 + 0.4 * pulse);
      for (const side of [-1, 1]) {
        line(c, 1.4).beginPath().moveTo(x + side * d * 0.2, y - d * 0.56).lineTo(x + side * d, y).lineTo(x + side * d * 0.2, y + d * 0.56).strokePath();
      }
      fill(c, 0.4).fillCircle(x, y, d * 0.38);
      line(WHITE, 1.3).beginPath().moveTo(x + w, y - d).lineTo(x - 2 * w, y).lineTo(x + 2 * w, y).lineTo(x - w, y + d).strokePath();
      break;
    }
    case "combustion":
      for (let i = 0; i < 3; i++) {
        const d = r * (0.84 - 0.2 * i + 0.08 * Math.sin(12 * p + i));
        fill(i ? 0xffbb30 : c, 0.3 + i * 0.14).fillCircle(x, y, d);
        shard(-Math.PI / 2 + 0.22 * Math.sin(12 * p + i), 0, d * 1.55, d * 0.8, i ? 0xffbf42 : c);
      }
      dot(0, 0, 3 * w, WHITE);
      break;
    case "mutation":
      for (let i = 0; i < 3; i++) {
        const f = i * TAU / 3 + p;
        const d = r * (0.14 + ease * 0.54);
        const dx = d * Math.cos(f), dy = d * Math.sin(f);
        line(c, 1, 0.6).lineBetween(x, y, x + dx, y + dy);
        fill(0x399f5d, 0.35).fillCircle(x + dx, y + dy, r * 0.27);
        line(c).strokeCircle(x + dx, y + dy, r * 0.27);
        dot(dx, dy, w * 1.65, c);
      }
      break;
    case "hemorrhage":
      for (let i = -1; i <= 1; i++) {
        const dx = r * i * 0.5, dy = r * (p * p * 1.3 - Math.abs(i) * 0.38);
        const d = r * (0.24 - 0.05 * Math.abs(i));
        fill(c).fillTriangle(x + dx, y + dy - 2.7 * d, x + dx - d, y + dy, x + dx + d, y + dy);
        fill(c).fillCircle(x + dx, y + dy, d);
        fill(0xffb0be).fillCircle(x + dx - d / 3, y + dy, d / 3);
      }
      break;
    case "overload": {
      const d = r * (0.46 + ease * 0.5);
      for (let i = 0; i < 6; i++) {
        const f = TAU * i / 6;
        const dx = d * Math.cos(f), dy = d * Math.sin(f);
        line(0x52cfff, 1.6).lineBetween(x + dx + dy * 0.37, y + dy - dx * 0.37, x + dx - dy * 0.37, y + dy + dx * 0.37);
      }
      line(c, 2.5).beginPath().moveTo(x + d * 0.18, y - d * 0.78).lineTo(x - d * 0.3, y).lineTo(x + d * 0.24, y).lineTo(x - d * 0.2, y + d * 0.78).strokePath();
      break;
    }
    case "solar":
      fill(0xfb5524, 0.22).fillCircle(x, y, r);
      line(c, 1.15).strokeCircle(x, y, r);
      for (let i = 0; i < spokes * 2; i++) {
        shard(i * Math.PI / spokes + p * 1.8, r * 0.86, r * (i % 2 ? 0.17 : 0.32), w * 1.4, c);
      }
      fill(c, 0.38).fillCircle(x, y, r * (0.48 + 0.1 * Math.sin(24 * p)));
      dot(0, 0, w * 3.2, 0xffde74);
      break;
  }
}

/** Two reusable drawing surfaces. Group simultaneous nearby hits of the same kind. */
export class ReactionVfx {
  private readonly active: Burst[] = [];
  private readonly foreground: Graphics;
  private readonly ground: Graphics;
  private readonly captions: Phaser.GameObjects.Text[] = [];
  private readonly captionUntil: number[] = [];
  private readonly seen = new Map<string, number>();

  constructor(private scene: Phaser.Scene) {
    this.foreground = scene.add.graphics().setDepth(12.85);
    this.ground = scene.add.graphics().setDepth(7.39);
  }

  emit(id: string, kind: ReactionId, x: number, y: number, now: number, cell: number) {
    if (this.seen.has(id)) return;
    this.seen.set(id, now + 4000);
    if (kind !== "solar" && this.active.some(b => b.kind === kind && now - b.start < 120
      && Math.abs(x - b.x) < cell && Math.abs(y - b.y) < cell)) return;
    if (this.active.length >= 36) {
      const index = this.active.findIndex(b => b.kind !== "solar");
      if (index < 0) return;
      this.active.splice(index, 1);
    }
    this.active.push({ kind, x, y, start: now, duration: reactionDuration(kind) });
    this.caption(reactionName(kind), reactionColors[kind], x, y, now, cell);
  }

  // Transfer and reaction labels share one collision check and a four-label budget.
  caption(title: string, color: number, x: number, y: number, now: number, cell: number) {
    if (!this.scene.cameras.main.worldView.contains(x, y)) return;
    let slot = this.captionUntil.findIndex(end => end <= now);
    if (slot < 0) {
      if (this.captions.length >= 4) return;
      slot = this.captions.length;
      this.captionUntil.push(0);
      this.captions.push(this.scene.add.text(0, 0, "", {
        fontFamily: "system-ui", fontStyle: "bold", fontSize: "15px", stroke: "#04091a", strokeThickness: 4
      }).setDepth(18).setResolution(2).setOrigin(0.5, 1));
    }
    const scale = this.scene.scale.gameSize.width / this.scene.scale.displaySize.width / this.scene.cameras.main.zoom;
    const view = this.scene.cameras.main.worldView;
    const label = this.captions[slot].setVisible(false).setText(title).setScale(scale);
    const inset = label.displayWidth / 2 + 3 * scale;
    const center = Math.max(view.left + inset, Math.min(view.right - inset, x));
    const top = Math.max(view.top + label.displayHeight + 3 * scale, y - cell * 0.8 - 6 * scale);
    if (this.captions.some((text, i) => this.captionUntil[i] > now && Math.abs(center - text.x) < (label.displayWidth + text.displayWidth) / 2 + 4 * scale && Math.abs(top - text.y) < 22 * scale)) return;
    label.setPosition(center, top)
      .setColor("#" + color.toString(16).padStart(6, "0")).setVisible(true).setAlpha(1);
    this.captionUntil[slot] = now + 800;
  }

  render(now: number, cell: number, still: boolean, low: boolean) {
    for (const [id, end] of this.seen) {
      if (end > now) break;
      this.seen.delete(id);
    }
    for (let i = 0; i < this.captions.length; i++) {
      const left = this.captionUntil[i] - now;
      if (left <= 0) this.captions[i].setVisible(false);
      else this.captions[i].setAlpha(Math.min(1, left / 200));
    }
    if (!this.active.length) return;
    this.foreground.clear();
    this.ground.clear();
    for (let i = this.active.length - 1; i >= 0; i--) {
      const b = this.active[i];
      const phase = Math.max(0, (now - b.start) / b.duration);
      if (phase >= 1) this.active.splice(i, 1);
      else drawReaction(b.kind === "solar" ? this.ground : this.foreground, b.kind, b.x, b.y, cell, phase, still, low);
    }
  }
}

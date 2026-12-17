import type Phaser from "phaser";
import { REACTION_IDS, REACTIONS, TRANSFER_IDS, TRANSFERS, type TransferId, type ReactionId } from "@karayel/shared";
import { damageTypeCodex } from "../codex";
import { drawTransfer, transferColors } from "./transfers";
import { getLocale, t } from "../i18n";
import { drawReaction, reactionColors, reactionName } from "./reactions";

/** The same shapes and palette used in matches, on the gallery's pause/slow clock. */
export class ReactionGallery {
  private readonly board: Phaser.GameObjects.Graphics;
  private readonly ink: Phaser.GameObjects.Graphics;
  private readonly cells: { kind: ReactionId | TransferId; x: number; y: number; size: number }[] = [];
  private readonly labels: Phaser.GameObjects.Text[] = [];
  page = 0;
  pageCount = 1;

  constructor(private scene: Phaser.Scene) {
    this.board = scene.add.graphics().setDepth(7);
    this.ink = scene.add.graphics().setDepth(12);
  }

  clear() {
    this.board.clear();
    this.ink.clear();
    for (const label of this.labels) label.destroy();
    this.labels.length = this.cells.length = 0;
  }

  build(bottom: number, transfer = false) {
    const entries = transfer ? TRANSFER_IDS : REACTION_IDS;
    this.clear();
    const cam = this.scene.cameras.main;
    const width = cam.width / cam.zoom;
    const pixel = width / this.scene.scale.displaySize.width;
    const height = cam.height / cam.zoom - (bottom + 48) * pixel;
    const columns = Math.min(transfer ? 4 : 5, Math.max(2, Math.floor(width / ((transfer ? 182 : 158) * pixel))));
    const rows = Math.max(1, Math.min(Math.ceil(entries.length / columns), Math.floor(height / ((transfer ? 158 : 125) * pixel))));
    const perPage = columns * rows;
    this.pageCount = Math.ceil(entries.length / perPage);
    this.page %= this.pageCount;
    const w = width / columns, h = height / rows;
    const label = (x: number, y: number, text: string, size: number, color: string, bold = false) => {
      const node = this.scene.add.text(x, y, text, {
        fontFamily: "system-ui, sans-serif", fontSize: size + "px", fontStyle: bold ? "bold" : "normal", color
      }).setOrigin(0.5).setDepth(20).setResolution(2);
      node.setScale(Math.min(pixel, (w - 14 * pixel) / node.width));
      this.labels.push(node);
    };
    const en = getLocale() === "en";
    label(width / 2, 20 * pixel, transfer ? t("profile.transfer") : en ? "Damage reactions" : "Hasar reaksiyonları", 16, "#ebf4ff", true);
    for (const [i, kind] of entries.slice(this.page * perPage, (this.page + 1) * perPage).entries()) {
      const row = Math.floor(i / columns);
      const count = Math.min(columns, entries.length - this.page * perPage - row * columns);
      const x = (i % columns + 0.5 + (columns - count) / 2) * w, top = row * h + 40 * pixel;
      const isTransfer = (key: typeof kind): key is TransferId => key in TRANSFERS;
      const color = isTransfer(kind) ? transferColors[kind] : reactionColors[kind];
      this.board.fillStyle(0x0c1729).fillRoundedRect(x - w / 2 + 4 * pixel, top, w - 8 * pixel, h - 8 * pixel, 10 * pixel);
      this.board.lineStyle(pixel, color, 0.45).strokeRoundedRect(x - w / 2 + 4 * pixel, top, w - 8 * pixel, h - 8 * pixel, 10 * pixel);
      if (isTransfer(kind)) {
        const pair = TRANSFERS[kind];
        const center = top + (h - 68 * pixel) / 2;
        const size = Math.min((h - 83 * pixel) / 3.8, w / 10.4, 40 * pixel);
        this.cells.push({ kind, x, y: center, size });
        label(x, top + h - 64 * pixel, t(`transfer.${kind}`), 16, "#" + color.toString(16), true);
        label(x, top + h - 43 * pixel, t(`transfer.${pair.field}`) + " + " + damageTypeCodex[pair.shot].name, 13, "#f2f6ff");
        label(x, top + h - 23 * pixel, t(`transfer.${kind}.effect`), 12, "#b4c9df");
        continue;
      }
      const pair = REACTIONS[kind];
      const recipe = damageTypeCodex[pair.first].name + ("ordered" in pair ? " → " : " + ") + damageTypeCodex[pair.second].name;
      label(x, top + h - 44 * pixel, reactionName(kind), 15, "#" + color.toString(16).padStart(6, "0"), true);
      label(x, top + h - 23 * pixel, recipe, 13, "#c7d8ee");
      const size = Math.min((h - 60 * pixel) / 2, w * 0.39, 88 * pixel) / Math.max(1.55, pair.radius * 1.19);
      this.cells.push({ kind, x, y: top + (h - 52 * pixel) / 2, size });
    }
  }

  render(now: number, still: boolean) {
    this.ink.clear();
    for (const { kind, x, y, size } of this.cells) {
      const phase = still ? 0.45 : 0.07 + 0.76 * ((now % 1700) / 1700);
      if (kind in TRANSFERS) {
        const flight = still ? 0.5 : (now % 1700) / 1700;
        const offset = size * (1.75 + (flight - 0.5) * 2.8);
        const opacity = Math.min(1, flight * 10, (1 - flight) * 10);
        drawTransfer(this.ink, kind as TransferId, x + offset, y - offset * 0.14,
          size, now / 820, still, false, -0.14, 1, opacity);
      } else drawReaction(this.ink, kind as ReactionId, x, y, size, phase, still, false);
    }
  }
}

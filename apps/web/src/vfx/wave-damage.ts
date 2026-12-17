import type Phaser from "phaser";
import type { TowerSnapshot } from "@karayel/shared";

type Result = Pick<TowerSnapshot, "id" | "lastWaveDamage">;
type Rank = "normal" | "high" | "leader";
const colors = { normal: "#f5f2e9", high: "#ffce55", leader: "#52fff0" };

// Resolve ties by id so snapshot ordering cannot move the crown.
export function waveLeader(towers: readonly Result[]) {
  let best: Result | undefined;
  let max = 0;
  for (const tower of towers) {
    const damage = tower.lastWaveDamage ?? 0;
    if (damage <= 0) continue;
    if (damage > max || (damage === max && best && tower.id < best.id)) {
      best = tower;
      max = damage;
    }
  }
  return best;
}

export function waveDamageRank(tower: Result, best?: Result): Rank | undefined {
  if ((tower.lastWaveDamage ?? 0) <= 0 || !best?.lastWaveDamage) return undefined;
  if (tower.id === best.id) return "leader";
  return (tower.lastWaveDamage ?? 0) >= 0.6 * best.lastWaveDamage ? "high" : "normal";
}

function makeCrown(scene: Phaser.Scene) {
  const g = scene.add.graphics();
  const points = [
    { x: -8, y: -3 }, { x: -3.5, y: 0 }, { x: 0, y: -5 },
    { x: 3.5, y: 0 }, { x: 8, y: -3 }, { x: 6, y: 3 }, { x: -6, y: 3 }
  ];
  g.lineStyle(2.5, 0x031523, 0.95).strokePoints(points, true);
  g.fillStyle(0x16cdbd).fillPoints(points, true);
  g.fillStyle(0xaafff8).fillTriangle(-3.5, 0, 0, -5, 3.5, 0);
  g.lineStyle(1.5, 0x80fff1).lineBetween(-5.5, 3, 5.5, 3);
  return g;
}

/** One reusable readout per scoring tower. Only the first reveal animates. */
export class WaveDamageLabel {
  private readonly root: Phaser.GameObjects.Container;
  private readonly text: Phaser.GameObjects.Text;
  private crown?: Phaser.GameObjects.Graphics;
  private rank?: Rank;
  private size = 0;
  private crowded = false;

  constructor(private readonly scene: Phaser.Scene) {
    this.text = scene.add.text(0, 0, "", {
      fontFamily: '"Share Tech Mono", Consolas, monospace', fontSize: "24px", fontStyle: "bold",
      stroke: "#071322", strokeThickness: 4,
      shadow: { offsetX: 0, offsetY: 2, color: "#020611", blur: 4, fill: true, stroke: true },
      padding: { x: 2, y: 2 }
    }).setOrigin(0.5).setResolution(2);
    this.root = scene.add.container(0, 0, [this.text]).setDepth(16.5).setVisible(false);
  }

  show(x: number, y: number, size: number, value: string, rank: Rank, still: boolean, crowded = false) {
    const entering = !this.root.visible;
    if (entering || this.rank !== rank || this.text.text !== value || this.size !== size || this.crowded !== crowded) {
      this.size = size;
      this.crowded = crowded;
      this.rank = rank;
      this.text.setText(value).setColor(colors[rank]);
      const scale = Math.min(size / 34, 1.3);
      const height = (rank === "leader" ? 0.69 : 0.62) * scale;
      // Condense longer values horizontally without losing digit height.
      this.text.setScale(Math.min(height * 0.91, size * 0.97 / this.text.width), height);
      if (rank === "leader") {
        if (!this.crown) {
          this.crown = makeCrown(this.scene);
          this.root.add(this.crown);
        }
        // In a packed column, tuck the crown onto the tower's upper rim.
        if (crowded) this.crown.setScale(0.79 * scale).setPosition(11 * scale, 8.5 * scale).setAngle(16);
        else this.crown.setScale(scale).setPosition(0, -12 * scale).setAngle(0);
      }
      this.crown?.setVisible(rank === "leader");
    }
    const top = y - size * 0.43;
    if (entering) {
      this.root.setVisible(true).setPosition(x, top).setAlpha(1);
      if (!still) {
        this.root.setY(top + size * 0.24).setAlpha(0);
        this.scene.tweens.add({ targets: this.root, y: top, alpha: 1, duration: 310, ease: "Cubic.Out" });
      }
    } else if (!this.scene.tweens.isTweening(this.root)) {
      this.root.setPosition(x, top);
    }
  }

  hide() {
    if (!this.root.visible) return;
    this.scene.tweens.killTweensOf(this.root);
    this.root.setVisible(false);
  }

  destroy() {
    this.hide();
    this.root.destroy();
  }
}

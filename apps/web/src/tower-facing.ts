import type { BeamSnapshot, TowerSnapshot } from "@karayel/shared";

/**
 * Namlunun cizilen yonu.
 *
 * Kalici kural (sahibin istegi, 2027-01-01): hicbir atis namludan yamuk
 * cikmaz. Sunucu atisi namlunun yonune cikariyor; istemci ise snapshot'lari
 * ~15 Hz aliyor ve isinlari, mermileri her karede ara degerliyor. Namlu
 * yalnizca snapshot geldiginde donerse donen bir isin (Debug Lazer'in asiri
 * yuklemesi) namludan bir snapshot kadar ayrisiyor. Burada namlu da ayni
 * payla ara degerleniyor; isini gorunen kule isinin cizilen acisinda.
 */
export function lerpAngle(from: number, to: number, alpha: number) {
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + turn * alpha;
}

/** Namludan cikan isinlarin kimligi: lazer, Gosteri, Kin gosterisi, Taht'in yanik isini (yerdeki izi degil). */
const BARREL_BEAM_ID = /^(?:beam|showcase|kin-showcase|zeynep-burn)-(t\d+)(?:-c|-\d+)?$/;

/**
 * Isinin ciktigi kulenin kimligi; isin namludan cikmiyorsa yok: 10. seviyenin
 * ters donen kirisi (`-b`) prizmadan. Sunucu'nun aktardigi isin ortagin
 * namlusundan (namlusu olmayan ortagin zaten yonu yok).
 */
export function getBarrelBeamTowerId(beam: BeamSnapshot) {
  if (beam.relay) return beam.relay.partnerId;
  return BARREL_BEAM_ID.exec(beam.id)?.[1];
}

/** Isinin yonu; neredeyse boyu olmayan isinda yon yok. */
function getBeamAngle(beam: BeamSnapshot) {
  const dx = beam.x2 - beam.x1;
  const dy = beam.y2 - beam.y1;
  return dx * dx + dy * dy < 4 ? undefined : Math.atan2(dy, dx);
}

export class TowerFacings {
  private readonly angles = new Map<string, number>();
  private readonly previous = new Map<string, number>();
  private previousTowers?: readonly TowerSnapshot[];
  /** Merminin namludan ciktigi an, o snapshot araligi boyunca: kule -> yon. */
  private readonly shots = new Map<string, { angle: number; serverTime?: number }>();

  /** Cizilen mermi namludan cikti: araligin sonuna kadar namlu merminin yonunde. */
  noteShot(towerId: string, angle: number) {
    this.shots.set(towerId, { angle });
  }

  get(towerId: string) {
    return this.angles.get(towerId);
  }

  clear() {
    this.angles.clear();
    this.previous.clear();
    this.shots.clear();
    this.previousTowers = undefined;
  }

  /** Karenin yonleri; `beams` karenin ara degerlenmis isinlari. */
  update(
    previousTowers: readonly TowerSnapshot[] | undefined,
    towers: readonly TowerSnapshot[],
    alpha: number,
    serverTime: number,
    beams: readonly BeamSnapshot[]
  ): ReadonlyMap<string, number> {
    if (previousTowers !== this.previousTowers) {
      this.previousTowers = previousTowers;
      this.previous.clear();
      for (const tower of previousTowers ?? []) if (typeof tower.facing === "number") this.previous.set(tower.id, tower.facing);
    }
    this.angles.clear();
    for (const tower of towers) {
      if (typeof tower.facing !== "number") continue;
      const from = this.previous.get(tower.id);
      this.angles.set(tower.id, from === undefined ? tower.facing : lerpAngle(from, tower.facing, alpha));
    }
    for (const [towerId, shot] of this.shots) {
      shot.serverTime ??= serverTime;
      if (shot.serverTime !== serverTime || !this.angles.has(towerId)) this.shots.delete(towerId);
      else this.angles.set(towerId, shot.angle);
    }
    for (const beam of beams) {
      const towerId = getBarrelBeamTowerId(beam);
      if (!towerId || !this.angles.has(towerId)) continue;
      const angle = getBeamAngle(beam);
      if (angle !== undefined) this.angles.set(towerId, angle);
    }
    return this.angles;
  }
}

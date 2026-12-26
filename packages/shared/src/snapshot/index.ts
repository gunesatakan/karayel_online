import type {
  DynamicEnemySnapshot,
  DynamicTowerSnapshot,
  EnemySnapshot,
  GameSnapshot,
  StaticEnemySnapshot,
  StaticTowerSnapshot,
  TowerSnapshot,
  WireGameSnapshot,
  ProjectileSpawnSnapshot,
  ProjectileTurnMessage
} from "../index.js";
import { GAME_SPEED_MULTIPLIER } from "../tower-stats/index.js";

export const CLIENT_PROJECTILE_MAX_LIFETIME_MS = 10_000;

/**
 * Dogrusal merminin `serverTime` anindaki konumu.
 *
 * `vx`/`vy` oyun saatinde (birim / oyun saniyesi): sunucu mermiyi
 * `GAME_SPEED_MULTIPLIER` ile yavaslatilmis adimla yurutuyor. `spawnedAt` ve
 * `serverTime` ise duvar saati, o yuzden gecen sure oyun saatine cevriliyor;
 * yoksa cizilen mermi sunucudakinin onune gecip hedefi/rayi erken asiyor.
 */
export function getLinearProjectilePosition(projectile: ProjectileSpawnSnapshot, serverTime: number) {
  const elapsedSeconds = Math.max(0, serverTime - projectile.spawnedAt) / 1000 * GAME_SPEED_MULTIPLIER;
  return {
    x: projectile.x + (projectile.vx ?? 0) * elapsedSeconds,
    y: projectile.y + (projectile.vy ?? 0) * elapsedSeconds
  };
}

/** Yon degistiren merminin yeni parcasi: konum ve sure o andan itibaren bu kayittan. */
export function turnLinearProjectile(projectile: ProjectileSpawnSnapshot, turn: ProjectileTurnMessage): ProjectileSpawnSnapshot {
  return { ...projectile, x: turn.x, y: turn.y, vx: turn.vx, vy: turn.vy, spawnedAt: turn.at };
}

export function isClientProjectileExpired(projectile: ProjectileSpawnSnapshot, serverTime: number) {
  return serverTime - projectile.spawnedAt >= CLIENT_PROJECTILE_MAX_LIFETIME_MS;
}

/**
 * Duran (carpan ya da menzilin sonuna varan) dogrusal merminin son kopyasi.
 *
 * Istemci mermiyi yetkili durus noktasinda oynatma gecikmesi boyunca tutuyor:
 * ara degerleme oraya varabilsin. Hiz korunuyor. Cizim yonu hizdan okunuyor ve
 * hizi sifirlanan mermi saga bakan yatay bir govdeye donup oyle kayboluyordu.
 * Konum hizla ilerletilmiyor (ara degerleme iki kare arasinda dogrusal), yani
 * mermi durdugu yerden ileri kaymiyor.
 */
export function getTerminalProjectileSnapshot<T extends { x: number; y: number }>(projectile: T, x: number, y: number): T {
  return { ...projectile, x, y };
}

/**
 * Kule kayitlarinin delta halini tam hale getirir.
 *
 * Sunucu artik kule basina yalnizca **degisen** alanlari yolluyor: kaydin
 * 375 baytinin 286'si kareler arasinda hic degismiyordu ve saniyede 20 kez
 * tekrarlaniyordu. Onbellek her kulenin en son bilinen tam halini tutuyor,
 * gelen delta onun uzerine yaziliyor.
 *
 * `null` gelen alan "bu alan artik yok" demek ve siliniyor: eski deger
 * asili kalirsa, orneginin biten bir durum etkisi ekranda kalir.
 *
 * Birlestirme **gelis sirasinda** yapilmali, oynatma sirasinda degil.
 * Snapshotlar tamponda gecikmeli oynatiliyor ve delta zinciri gelis
 * sirasina bagli; oynatma anina birakilsa zincir bozulurdu.
 */
function mergeDynamicRecords<T extends { id: string }>(
  cache: Map<string, T>,
  records: readonly T[]
): T[] {
  const merged: T[] = [];
  for (const incoming of records) {
    const previous = cache.get(incoming.id);
    const record: Record<string, unknown> = previous ? { ...previous } : {};
    for (const [key, value] of Object.entries(incoming)) {
      if (value === null) delete record[key];
      else record[key] = value;
    }
    const full = record as unknown as T;
    cache.set(incoming.id, full);
    merged.push(full);
  }
  return merged;
}

export function mergeDynamicTowerSnapshots(
  cache: Map<string, DynamicTowerSnapshot>,
  towers: readonly DynamicTowerSnapshot[]
): DynamicTowerSnapshot[] {
  return mergeDynamicRecords(cache, towers);
}

/**
 * Dusman kayitlari da delta olarak geliyor.
 *
 * Kule kadar buyuk bir kazanc degil -- 132 baytin yalnizca 50'si sabit,
 * cunku konum ve can her karede degisiyor. Ama 18. dalgada dusmanlar telin
 * %63'u oldugu icin o %38 yine de en buyuk tek kalemi kirpiyor.
 */
export function mergeDynamicEnemySnapshots(
  cache: Map<string, DynamicEnemySnapshot>,
  enemies: readonly DynamicEnemySnapshot[]
): DynamicEnemySnapshot[] {
  return mergeDynamicRecords(cache, enemies);
}

/**
 * Oyuncu ve isci kayitlari da delta geliyor (kule ve dusmanla ayni kural).
 *
 * Gec oyunda oyuncu bolumu karenin en buyuk kalemiydi ve neredeyse hic
 * degismiyordu (esya ve kart listeleri); isciler de konum disinda sabit.
 */
export function mergeDynamicRecordSnapshots<T extends { id: string }>(
  cache: Map<string, T>,
  records: readonly T[]
): T[] {
  return mergeDynamicRecords(cache, records);
}

export function hydrateWireSnapshot(
  snapshot: WireGameSnapshot,
  enemies: ReadonlyMap<string, StaticEnemySnapshot>,
  towers: ReadonlyMap<string, StaticTowerSnapshot>
): GameSnapshot | undefined {
  const hydratedEnemies: EnemySnapshot[] = [];
  for (const enemy of snapshot.enemies) {
    const staticData = enemies.get(enemy.id);
    if (!staticData) return undefined;
    hydratedEnemies.push({ ...staticData, ...enemy });
  }
  const hydratedTowers: TowerSnapshot[] = [];
  for (const tower of snapshot.towers) {
    const staticData = towers.get(tower.id);
    if (!staticData) return undefined;
    hydratedTowers.push({ ...staticData, ...tower });
  }
  return { ...snapshot, enemies: hydratedEnemies, towers: hydratedTowers };
}

export function pruneStaticSnapshotCache<T>(cache: Map<string, T>, activeIds: Iterable<string>) {
  const active = new Set(activeIds);
  for (const id of cache.keys()) {
    if (!active.has(id)) cache.delete(id);
  }
}

/** Buyuk sapmada saat yeniden kurulur: ilk snapshot, yeniden baglanma, uzun donma. */
export const SERVER_CLOCK_RESYNC_THRESHOLD_MS = 1000;
/** Paket basina duzeltme orani. ~30Hz'de zaman sabiti yaklasik 0.7 saniye. */
export const SERVER_CLOCK_SMOOTHING = 0.05;

/**
 * Sunucu snapshotlarini yerel zamana oturtan oynatma saati.
 *
 * Istemci bir donem "en son gelen snapshot"i demir olarak tutuyor ve oynatma
 * zamanini her pakette o paketin varis anina gore yeniden kuruyordu. Boylece her
 * paketin kendi ag jitteri dogrudan render saatine biniyordu: erken gelen paket
 * zamani ileri, gec gelen geri itiyordu. Bazi kareler zamanda geriye gittigi
 * icin dusmanlar yol uzerinde ileri geri mikro sicramalar yapiyordu.
 *
 * Fark artik tek tek paketlere gore ziplamak yerine yumusatiliyor. Gercek saat
 * kaymasi yavas oldugu icin bu yeterince hizli, jitter icinse fazlasiyla yavas.
 */
export class SnapshotPlaybackClock {
  private offset?: number;
  private lastTarget?: number;
  private held?: number;

  constructor(
    private readonly playbackDelayMs: number,
    private readonly smoothing = SERVER_CLOCK_SMOOTHING,
    private readonly resyncThresholdMs = SERVER_CLOCK_RESYNC_THRESHOLD_MS
  ) {}

  /** Gelen bir snapshotin sunucu zamanini ve yerel varis anini isler. */
  observe(serverTime: number, receivedAt: number) {
    const observed = serverTime - receivedAt;
    if (this.held !== undefined) {
      // Sunucunun saati duraklama kadar geri kaldi: fark bastan. `lastTarget`
      // duruyor, goruntu dondugu andan geriye sarmadan yuruyor.
      this.held = undefined;
      this.offset = observed;
      return;
    }
    if (this.offset === undefined || Math.abs(observed - this.offset) > this.resyncThresholdMs) {
      this.offset = observed;
      this.lastTarget = undefined;
      return;
    }
    this.offset += (observed - this.offset) * this.smoothing;
  }

  /**
   * Sunucu oyunu durdurdu: oynatma kendi hiziyla bu ana varip sonraki
   * `observe`e kadar bekliyor. Hemen o ana atlamak goruntuyu gecikme kadar
   * (yarim saniye) ileri sicratirdi.
   */
  hold(serverTime: number) {
    this.held = serverTime;
  }

  isReady() {
    return this.offset !== undefined || this.held !== undefined;
  }

  /**
   * Yerel bir anin sunucu saati (oynatma gecikmesi yok): ayni soketten
   * gelen bir mesajin sunucuda hangi tikte yazildigi. Saat kurulmadiysa
   * `undefined`. Kelepce yok, `getTargetServerTime`in durumunu degistirmiyor.
   */
  getServerTimeAt(localTime: number) {
    if (this.offset === undefined) return this.held;
    return Math.min(localTime + this.offset, this.held ?? Number.POSITIVE_INFINITY);
  }

  /**
   * Su an cizilmesi gereken sunucu zamani.
   *
   * Geriye gitmesi engelleniyor: yumusatma duzeltmeleri milisaniyenin altinda
   * kaldigi icin bu kelepce pratikte yalnizca saat yeniden kurulduktan sonra
   * devreye girer, ve zamani kisa sure sabit tutmak sicramaya gore cok daha az
   * fark edilir.
   */
  getTargetServerTime(now: number) {
    // Donmus oyuna yeni baglanan sayfanin farki yok: dogrudan donma ani.
    const live = this.offset === undefined ? this.held ?? 0 : now + this.offset - this.playbackDelayMs;
    const target = Math.min(live, this.held ?? Number.POSITIVE_INFINITY);
    const safeTarget = this.lastTarget !== undefined && target < this.lastTarget ? this.lastTarget : target;
    this.lastTarget = safeTarget;
    return safeTarget;
  }
}

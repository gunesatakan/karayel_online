/**
 * Dalga geçişi, odanın kendi yolundan: iki yarının doğumları bitmiş sayılır,
 * saha boşaltılır, bitiş beklemesi sahte saatle geçer.
 *
 * `clearWave`: dalgayı bitirir; oda sıradaki dalganın kurulum molasında (son
 * dalgada zaferde) kalır. `finishWave`: molayı da geçip dalgayı başlatır.
 */
import { FINAL_WAVE, isWaveLastStep } from "../../packages/shared/dist/index.js";

export function passClearPause(room) {
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    room.updateSpawning(0.001);
    now += 3000;
    room.updateSpawning(0.001);
  } finally {
    Date.now = realNow;
  }
}

/** İlk yarıdaysa ikinci yarıya geçirir (duraklama yok); ikinci yarının ilk düşmanı da doğar. */
export function reachLastHalf(room) {
  room.setupPhase = false;
  if (isWaveLastStep(room.waveStep)) return;
  room.waveSpawned = room.waveTarget;
  room.spawnCooldownMs = 0;
  room.updateSpawning(0.001);
}

export function clearWave(room) {
  const wave = room.wave;
  reachLastHalf(room);
  room.waveSpawned = room.waveTarget;
  room.facilityRaid = [];
  room.enemies.clear();
  room.counterSurges = [];
  passClearPause(room);
  if (wave < FINAL_WAVE && (room.wave !== wave + 1 || !room.setupPhase)) throw new Error(`dalga bitmedi: ${room.wave}`);
}

/** Molayı kart seçmeden geçip dalgayı başlatır. */
export function skipSetup(room) {
  for (const [id, player] of room.state.players) {
    player.cardPicksLeft = 0;
    player.cardOffers = [];
    player.connected = true;
    room.setupReadyPlayerIds.add(id);
  }
  room.tryFinishSetupPhase();
  if (room.setupPhase) throw new Error("dalga başlamadı");
}

export function finishWave(room, { keepFirst = false } = {}) {
  const wave = room.wave;
  clearWave(room);
  if (wave >= FINAL_WAVE) return;
  skipSetup(room);
  if (!keepFirst) return;
  room.spawnCooldownMs = 0;
  room.updateSpawning(0.001);
}

/** `wave` dalgasını, bir öncekinin gerçek geçiş yolundan başlatır. */
export function startWave(room, wave, options) {
  if (wave > 1) {
    room.wave = wave - 1;
    room.planWaveSpawns(room.waveStep);
    finishWave(room, options);
  } else {
    room.setupPhase = true;
    room.planWaveSpawns(room.waveStep);
    skipSetup(room);
  }
}

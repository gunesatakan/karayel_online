/**
 * Aralıksız akışta dalga geçişi: odanın kendi doğum yolu sürülüyor.
 *
 * `finishWave`: bu dalganın doğumları bitmiş gibi yapıp sıradakini başlatır;
 * son dalgada sahayı boşaltıp bitiş beklemesini sahte saatle geçirir (zafer).
 * Yeni dalganın ilk düşmanı da doğar; `keepFirst: false` onu sahadan alır.
 */
export function finishWave(room, { keepFirst = false } = {}) {
  const wave = room.wave;
  room.setupPhase = false;
  room.waveSpawned = room.waveTarget;
  room.spawnCooldownMs = 0;
  if (wave >= 20) {
    room.enemies.clear();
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
    return;
  }
  const before = new Set(room.enemies.keys());
  room.updateSpawning(0.001);
  if (room.wave !== wave + 1) throw new Error(`dalga ilerlemedi: ${room.wave}`);
  if (!keepFirst) for (const id of [...room.enemies.keys()]) if (!before.has(id)) room.enemies.delete(id);
}

/** `wave` dalgasını, bir öncekinin gerçek geçiş yolundan başlatır. */
export function startWave(room, wave, options) {
  room.wave = wave - 1;
  room.planWaveSpawns(room.wave);
  finishWave(room, options);
}

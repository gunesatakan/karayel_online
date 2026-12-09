#!/usr/bin/env node
/**
 * docs/atakan.md'deki sayi tablolarini koddan uretir.
 *
 *   npm run build --workspace @karayel/shared
 *   node tools/atakan-tables.mjs
 *
 * Cikti Markdown; tablolar belgeye elle yapistiriliyor. Sayilar paylasilan
 * paketin fonksiyonlarindan: kodeksin de okudugu `getTowerBaseLevelDamage`,
 * `getTowerRealDps`, `getTowerLevelGoldCost` vb. Belge elle yazildiginda
 * denge degistikce sessizce eskiyordu (menzil iki kat, pasif x1,12 kaldi);
 * bu betik o farki tek komutla gosteriyor.
 *
 * Paylasilan pakette olmayan birkac sabit sunucudan (`MatchRoom.ts`) adlariyla
 * asagida; onlar degisirse burada da degistir.
 */
import {
  ATAKAN_ISOLATION_FIRE_RATE_MULTIPLIER,
  ATAKAN_ISOLATION_MULTIPLIER,
  ATAKAN_ULTIMATE_DRONE_DAMAGE,
  DEBUG_LASER_OVERDRIVE_TICKS_PER_SHOT,
  GAME_SPEED_MULTIPLIER,
  TOWER_GRID_SIZE,
  TOWER_LEVEL_GOLD_COST_RATIOS,
  TOWER_MIN_FIRE_INTERVAL_MS,
  ULTIMATE_POWER_MAX_LEVEL,
  getCharacterTowers,
  getCriticalSlowFraction,
  getDebugLaserDamageMultiplier,
  getIsolationSlowFraction,
  getServerRelayDamageFraction,
  getTowerBaseLevelDamage,
  getTowerBaseLevelFireIntervalMs,
  getTowerBaseLevelRange,
  getTowerBuildCost,
  getTowerImpactDamageCompensation,
  getTowerLevelExpCost,
  getTowerLevelGoldCost,
  getTowerLevelIntervalMultiplier,
  getTowerRealDps,
  getTowerRealFireIntervalMs,
  getTowerSlowDurationMs,
  getUltimatePowerMultiplier,
  getUltimatePowerUpgradeCost,
  SERVER_RELAY_ENERGY_PER_SECOND
} from "../packages/shared/dist/index.js";

/** Sunucu: `spawnTowerProjectile` vurus yavaslatmasina seviye basina bunu ekliyor. */
const SLOW_MS_PER_LEVEL = 90;
/** Sunucu: `UCUBE_DEFAULT_STACK_LIMIT`; Genis Sarj 15, Derin Sarj 20. */
const UCUBE_STACK_LIMITS = { default: 10, wide: 15, deep: 20 };
/** Sunucu: `getUcubeLateDamageMultiplier` (Sogukkanlilik; secim 8. seviyede). */
const UCUBE_ENDURANCE = { 8: 1.5, 9: 1.4, 10: 1.3 };
/** Sunucu: `hasUcubePerk(..., "damage-step")` x1,2 ve `"damage-double"` x2. */
const UCUBE_DAMAGE_STEP = 1.2;
const UCUBE_DAMAGE_DOUBLE = 2;

const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const towers = Object.fromEntries(getCharacterTowers("warrior").map((tower) => [tower.id, tower]));
const tracker = towers["warrior-1"];
const server = towers["warrior-2"];
const isolation = towers["warrior-3"];
const obsession = towers["warrior-4"];
const laser = towers["warrior-5"];
const ucube = towers["warrior-6"];

const f1 = (value) => value.toFixed(1);
const pct = (fraction, digits = 1) => `%${(fraction * 100).toFixed(digits)}`;
const interval = (tower, level) => `${Math.round(getTowerBaseLevelFireIntervalMs(tower, level))} ms (${(getTowerRealFireIntervalMs(tower, level) / 1000).toFixed(2)} sn)`;
const range = (tower, level) => f1(getTowerBaseLevelRange(tower, level));
const nextLevel = (tower, level) => level >= 10 ? "-" : `${getTowerLevelExpCost(tower.cost, level, tower.id)} / ${getTowerLevelGoldCost(tower.cost, level, tower.id)}`;
const stack = (tower, id) => tower.engine.stacks.find((entry) => entry.id === id);
const laserOverdriveRatio = (level) => getDebugLaserDamageMultiplier(level, true) / getDebugLaserDamageMultiplier(level, false);
/** Kirisin altindaki hedefe overdrive DPS'i / normal DPS: tik hasari carpani x atis basina tik. */
const laserOverdriveDpsRatio = (level) => laserOverdriveRatio(level) * DEBUG_LASER_OVERDRIVE_TICKS_PER_SHOT;

/**
 * Ucube'nin yiginli DPS'i. Yigin araligi kisaltiyor; carpma telafisi
 * (seviyenin kazanamadigi atis hizi hasara) sunucudaki
 * `getImpactFireRateDamageCompensation` gibi yiginla birlikte hesaplaniyor,
 * cunku 80 ms tabani 20 yiginda telafiyi kirpiyor.
 */
function ucubeDps(level, stacks) {
  const perStack = stack(ucube, "ucube-fire-rate").perStack;
  const stackMultiplier = 1 - stacks * perStack;
  const current = Math.max(TOWER_MIN_FIRE_INTERVAL_MS, ucube.fireIntervalMs * stackMultiplier);
  const previous = Math.max(TOWER_MIN_FIRE_INTERVAL_MS, ucube.fireIntervalMs * getTowerLevelIntervalMultiplier(ucube.id, level) * stackMultiplier);
  // Yigisiz telafiyi cikarip yiginli telafiyi koy.
  const damage = getTowerBaseLevelDamage(ucube, level) / getTowerImpactDamageCompensation(ucube, level) * (current / previous);
  return { damage, intervalMs: current, dps: damage / (current / GAME_SPEED_MULTIPLIER / 1000) };
}

/** Markdown tablo; `textFirst` ilk sutunu sola yaslar (metin satir basliklari). */
function table(header, rows, { textFirst = false } = {}) {
  const align = header.map((_, index) => index === 0 && textFirst ? "---" : "---:");
  return [`| ${header.join(" | ")} |`, `|${align.join("|")}|`, ...rows.map((row) => `| ${row.join(" | ")} |`)].join("\n");
}

const out = [];
const section = (title, body) => out.push(`### ${title}\n\n${body}\n`);

section("Ozet (tanim ve oyun ici)", table(
  ["Kule", "Tanim maliyeti", "Insa bedeli", "Tanim menzili", "Menzil Lv1 -> Lv10 (birim)", "Tanim hasari", "Vurus hasari Lv1 -> Lv10"],
  [tracker, server, isolation, obsession, laser, ucube].map((tower) => [
    tower.name,
    tower.cost,
    getTowerBuildCost(tower.cost),
    tower.range,
    tower.id === server.id ? "global" : `${range(tower, 1)} -> ${range(tower, 10)}`,
    tower.damage,
    tower.damage > 0 ? `${f1(getTowerBaseLevelDamage(tower, 1))} -> ${f1(getTowerBaseLevelDamage(tower, 10))}` : "-"
  ]),
  { textFirst: true }
) + `\n\n1 kare = ${TOWER_GRID_SIZE} birim. Pasif: hasar ve menzil x${ATAKAN_ISOLATION_MULTIPLIER}, atis hizi x${ATAKAN_ISOLATION_FIRE_RATE_MULTIPLIER}.`);

section("Upgrade orani (hedef seviye -> insa bedelinin kati)", table(
  ["Hedef seviye", "Altin orani"],
  Object.entries(TOWER_LEVEL_GOLD_COST_RATIOS).map(([level, ratio]) => [level, ratio])
));

section("Takipci - Level Statlari", table(
  ["Lv", "Hasar", "Atis araligi", "Menzil", "DPS", "Sonraki seviye (deneyim / altin)"],
  LEVELS.map((level) => [level, f1(getTowerBaseLevelDamage(tracker, level)), interval(tracker, level), range(tracker, level), f1(getTowerRealDps(tracker, level)), nextLevel(tracker, level)])
));

section("Sunucu - Level Statlari", table(
  ["Lv", "Aktarim gucu", "Sonraki seviye (deneyim / altin)"],
  LEVELS.map((level) => [level, pct(getServerRelayDamageFraction(level), 0), nextLevel(server, level)])
) + `

Aktarimda enerji: oyun saniyesinde ${SERVER_RELAY_ENERGY_PER_SECOND} (gercek saniyede ${(SERVER_RELAY_ENERGY_PER_SECOND * GAME_SPEED_MULTIPLIER).toFixed(1)}). Toplam deneyim ${LEVELS.slice(0, 9).reduce((sum, level) => sum + getTowerLevelExpCost(server.cost, level, server.id), 0)}.`);

section("Izolasyon yavaslatma egrisi", table(
  ["Level", "Yavaslatma", "Hiz carpani", "Buz Kirigi kritigi"],
  LEVELS.map((level) => [level, pct(getIsolationSlowFraction(level)), `${(1 - getIsolationSlowFraction(level)).toFixed(3)}x`, pct(getCriticalSlowFraction(getIsolationSlowFraction(level)))])
));

section("Izolasyon Kulesi - Level Statlari", table(
  ["Lv", "Atis araligi", "Menzil", "Izole aura yaricapi (pasif dahil)", "Vurus yavaslatma suresi", "Sonraki seviye (deneyim / altin)"],
  LEVELS.map((level) => [
    level,
    interval(isolation, level),
    range(isolation, level),
    f1(getTowerBaseLevelRange(isolation, level) * ATAKAN_ISOLATION_MULTIPLIER),
    `${getTowerSlowDurationMs(isolation) + (level - 1) * SLOW_MS_PER_LEVEL} ms`,
    nextLevel(isolation, level)
  ])
));

const obsessionStack = stack(obsession, "obsession");
const obsessionFull = 1 + obsessionStack.perStack * obsessionStack.max;
section("Obsesyon Kulesi - Level Statlari", table(
  ["Lv", "Hasar", "Atis araligi", "Menzil", "DPS", `DPS (${obsessionStack.max} yigin, x${obsessionFull})`, "Sonraki seviye (deneyim / altin)"],
  LEVELS.map((level) => [level, f1(getTowerBaseLevelDamage(obsession, level)), interval(obsession, level), range(obsession, level), f1(getTowerRealDps(obsession, level)), f1(getTowerRealDps(obsession, level) * obsessionFull), nextLevel(obsession, level)])
));

section("Debug Lazer - Level Statlari", table(
  ["Lv", "Hasar", "Atis araligi", "Menzil", "DPS", "Overdrive tik hasari (Lv5+)", "Sonraki seviye (deneyim / altin)"],
  LEVELS.map((level) => [
    level,
    f1(getTowerBaseLevelDamage(laser, level)),
    interval(laser, level),
    range(laser, level),
    f1(getTowerRealDps(laser, level)),
    level >= 5 ? `${f1(getTowerBaseLevelDamage(laser, level) * laserOverdriveRatio(level))} (x${laserOverdriveRatio(level).toFixed(2)})` : "-",
    nextLevel(laser, level)
  ])
));

section("Ucube - Level Statlari", table(
  ["Lv", "Hasar", "Atis araligi", "Menzil", "DPS (0 yigin)", `DPS (${UCUBE_STACK_LIMITS.default} yigin)`, "Sonraki seviye (deneyim / altin)"],
  LEVELS.map((level) => [level, f1(getTowerBaseLevelDamage(ucube, level)), interval(ucube, level), range(ucube, level), f1(getTowerRealDps(ucube, level)), f1(ucubeDps(level, UCUBE_STACK_LIMITS.default).dps), nextLevel(ucube, level)])
));

section("Ucube yigin araligi", table(
  ["Yigin", "Atis araligi (oyun)", "Atis araligi (gercek)"],
  [0, UCUBE_STACK_LIMITS.default, UCUBE_STACK_LIMITS.wide, UCUBE_STACK_LIMITS.deep].map((stacks) => {
    const { intervalMs } = ucubeDps(10, stacks);
    return [stacks, `${Math.round(intervalMs)} ms`, `${Math.round(intervalMs / GAME_SPEED_MULTIPLIER)} ms`];
  })
));

const deep = ucubeDps(10, UCUBE_STACK_LIMITS.deep);
const wide = ucubeDps(10, UCUBE_STACK_LIMITS.wide);
section("Ucube Lv10 secim ornekleri (tek hedef, isi yok sayilir)", table(
  ["Secimler", "Vurus hasari", "DPS"],
  [
    ["Secimsiz, 10 yigin", f1(ucubeDps(10, 10).damage), f1(ucubeDps(10, 10).dps)],
    ["Genis Sarj (15 yigin)", f1(wide.damage), f1(wide.dps)],
    ["Genis Sarj + Sogukkanlilik + Asiri Yuk (15 yigin)", f1(wide.damage * UCUBE_ENDURANCE[10] * UCUBE_DAMAGE_DOUBLE), f1(wide.dps * UCUBE_ENDURANCE[10] * UCUBE_DAMAGE_DOUBLE)],
    ["Derin Sarj (20 yigin)", f1(deep.damage), f1(deep.dps)],
    ["Kalibrasyon + Sogukkanlilik + Derin Sarj (20 yigin)", f1(deep.damage * UCUBE_DAMAGE_STEP * UCUBE_ENDURANCE[10]), f1(deep.dps * UCUBE_DAMAGE_STEP * UCUBE_ENDURANCE[10])]
  ],
  { textFirst: true }
));

section("Guncel Denge Hedefleri", table(
  ["Lv", "Takipci DPS", "Obsesyon DPS (0 / 10 yigin)", "Debug Lazer DPS", "Debug Lazer overdrive DPS (tek hedef, Lv5+)", `Ucube DPS (${UCUBE_STACK_LIMITS.default} yigin)`, `Ucube DPS (${UCUBE_STACK_LIMITS.wide} yigin, Genis Sarj, Lv6+)`],
  LEVELS.map((level) => [
    level,
    f1(getTowerRealDps(tracker, level)),
    `${f1(getTowerRealDps(obsession, level))} / ${f1(getTowerRealDps(obsession, level) * obsessionFull)}`,
    f1(getTowerRealDps(laser, level)),
    level >= 5 ? f1(getTowerRealDps(laser, level) * laserOverdriveDpsRatio(level)) : "-",
    f1(ucubeDps(level, UCUBE_STACK_LIMITS.default).dps),
    level >= 6 ? f1(ucubeDps(level, UCUBE_STACK_LIMITS.wide).dps) : "-"
  ])
));

section("Ulti gucu", table(
  ["Ulti gucu kademesi", "Drone hasari", "Sonraki kademe bedeli"],
  Array.from({ length: ULTIMATE_POWER_MAX_LEVEL + 1 }, (_, level) => {
    const cost = getUltimatePowerUpgradeCost(level);
    return [level, Math.round(ATAKAN_ULTIMATE_DRONE_DAMAGE * getUltimatePowerMultiplier(level)), cost === undefined ? "-" : `${cost} altin`];
  })
));

console.log(out.join("\n"));

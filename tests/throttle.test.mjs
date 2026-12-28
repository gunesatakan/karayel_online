/**
 * Gaz pedali: butun kulelerin performansini gecici olarak iten deger.
 *
 * Sozler: basinca hizli cikis, birakinca suzulerek inis; kulenin kendi kolu
 * hic degismiyor; bedel (isi, enerji) gazli degerden; birakis asla kaybolmuyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyThrottle, performanceToPercent, percentToPerformance, respondsToThrottle, stepThrottle, towerCatalog
} from "../packages/shared/dist/index.js";
import { MESSAGE_RULES } from "../apps/server/dist/rooms/MatchRoom.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const client = { sessionId: "p1", send() {} };

function setup(definitionId = "warrior-5") {
  const room = createRoom("warrior");
  room.setupPhase = false;
  room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId });
  return { room, tower: [...room.towers.values()][0] };
}
const run = (room, ms, step = 50) => { for (let at = 0; at < ms; at += step) room.updateThrottles(step); };
const gas = (room) => room.throttles.get("p1")?.value ?? 0;

test("gaz hizli cikiyor, birakinca suzulerek iniyor", () => {
  let value = 0;
  for (let ms = 0; ms < 450; ms += 50) value = stepThrottle(value, 1, 50);
  assert.equal(value, 1);
  // Birakildiktan yarim saniye sonra hala yarisindan fazlasi duruyor: aniden kesilmiyor.
  value = stepThrottle(1, 0, 500);
  assert.ok(value > 0.5 && value < 0.75, `${value}`);
  let elapsed = 0;
  for (value = 1; value > 0; elapsed += 50) value = stepThrottle(value, 0, 50);
  assert.ok(elapsed > 2000 && elapsed < 3000, `${elapsed} ms`);
  // Yari yola gevsetince orada duruyor.
  value = 1;
  for (let ms = 0; ms < 5000; ms += 50) value = stepThrottle(value, 0.4, 50);
  assert.equal(value, 0.4);
});

test("suzulme tick suresinden bagimsiz ve bozuk degere dayanikli", () => {
  assert.ok(Math.abs(stepThrottle(stepThrottle(0.9, 0, 50), 0, 50) - stepThrottle(0.9, 0, 100)) < 1e-9);
  assert.equal(stepThrottle(0.5, Number.NaN, 0), 0.5);
  assert.equal(stepThrottle(Number.NaN, 0, 50), 0);
});

test("gaz kolun kalan payini dolduruyor; kapali kule kapali kaliyor", () => {
  assert.equal(applyThrottle(0.5, 1), 1);
  assert.equal(applyThrottle(0.5, 0.5), 0.75);
  assert.equal(applyThrottle(0.2, 1), 1);
  assert.equal(applyThrottle(0, 1), 0);
  assert.equal(applyThrottle(1, 1), 1);
});

test("ekranda varsayilan %0, tam acik %100, kapali -%100", async () => {
  assert.deepEqual([0, 0.25, 0.5, 0.75, 1].map(performanceToPercent), [-100, -50, 0, 50, 100]);
  for (let percent = -100; percent <= 100; percent += 2) assert.equal(performanceToPercent(percentToPerformance(percent)), percent);
  const { formatPerformancePercent } = await importWebModule("apps/web/src/throttle-ui.ts");
  assert.deepEqual([-50, 0, 100].map(formatPerformancePercent), ["−%50", "%0", "%100"]);
});

test("oda: gaz butun kulelerin hizini, isisini ve enerjisini yukseltiyor, kol yerinde kaliyor", () => {
  const { room, tower } = setup();
  const before = { heat: room.getTowerShotHeat(tower), energy: room.getTowerEnergyCost(tower), rate: room.getTowerPerformanceAttackMultiplier(tower, false) };
  room.setThrottle(client, { value: 1 });
  run(room, 500);
  assert.equal(gas(room), 1);
  assert.equal(tower.performance, 0.5, "kol degisti");
  assert.equal(room.getTowerPerformanceAttackMultiplier(tower, false), before.rate * 2);
  assert.ok(Math.abs(room.getTowerShotHeat(tower) / before.heat - 3) < 0.1);
  assert.ok(room.getTowerEnergyCost(tower) > before.energy * 2.9);
  room.setThrottle(client, { value: 0 });
  run(room, 500);
  assert.ok(gas(room) > 0.5, "gaz aniden kesildi");
  run(room, 3000);
  assert.equal(room.throttles.size, 0, "biten gaz kaydi duruyor");
  assert.equal(room.getTowerShotHeat(tower), before.heat);
});

test("bekleyen atis gazi hemen hissediyor ve donuste ayni yere geliyor", () => {
  const { room, tower } = setup();
  tower.cooldownMs = 2000;
  room.setThrottle(client, { value: 1 });
  run(room, 500);
  assert.ok(Math.abs(tower.cooldownMs - 1000) < 1e-6, `${tower.cooldownMs}`);
  room.setThrottle(client, { value: 0 });
  run(room, 3500);
  assert.ok(Math.abs(tower.cooldownMs - 2000) < 1e-6, `${tower.cooldownMs}`);
});

test("suzulurken aura ve ara tik sayaci atis sayaciyla birlikte uzuyor", () => {
  const { room, tower } = setup();
  tower.performance = 0.1;
  room.setThrottle(client, { value: 1 });
  run(room, 500);
  const now = room.runtime.now();
  room.runtime.now = () => now;
  Object.assign(tower, { cooldownMs: 100, auraExpiresAt: now + 200, debugOverdriveSubTickStepMs: 30 });
  room.setThrottle(client, { value: 0 });
  run(room, 3500);
  assert.ok(Math.abs(tower.cooldownMs - 1000) < 1e-3, `${tower.cooldownMs}`);
  assert.ok(Math.abs(tower.auraExpiresAt - now - 2000) < 1e-2, `${tower.auraExpiresAt - now}`);
  assert.ok(Math.abs(tower.debugOverdriveSubTickStepMs - 300) < 1e-3);
});

test("takim arkadasinin kuleleri etkilenmiyor", () => {
  const { room, tower } = setup();
  const heat = room.getTowerShotHeat(tower);
  room.state.players.set("p2", { ...room.state.players.get("p1"), id: "p2" });
  room.setThrottle({ sessionId: "p2", send() {} }, { value: 1 });
  run(room, 500);
  assert.equal(room.getTowerShotHeat(tower), heat);
});

test("kurulumda, kopan ve bozuk istekte gaz islemiyor", () => {
  const { room } = setup();
  for (const value of [Number.NaN, undefined, "1", -3, 0]) room.setThrottle(client, { value });
  assert.equal(room.throttles.size, 0);
  room.setThrottle({ sessionId: "yok", send() {} }, { value: 1 });
  assert.equal(room.throttles.size, 0);
  room.setThrottle(client, { value: 9 });
  run(room, 500);
  assert.equal(gas(room), 1, "hedef 0-1 arasina kirpiliyor");
  // Dalga biterken basili kalan gaz kurulumda iniyor, yeni dalgada geri geliyor.
  room.setupPhase = true;
  run(room, 3500);
  assert.equal(gas(room), 0);
  room.setupPhase = false;
  run(room, 500);
  assert.equal(gas(room), 1);
  room.state.players.get("p1").connected = false;
  run(room, 3500);
  assert.equal(gas(room), 0, "kopan oyuncunun gazi basili kaldi");
  // Birakis kopukken kaybolduysa geri donuste gaz kendiliginden acilmiyor.
  room.state.players.get("p1").connected = true;
  run(room, 1000);
  assert.equal(gas(room), 0, "yeniden baglaninca gaz kendi kendine acildi");
  room.forgetSession("p1");
  assert.equal(room.throttles.size, 0);
});

test("teldeki gaz yalnizca basiliyken var", () => {
  const { room } = setup();
  assert.equal(room.getThrottleWire("p1"), undefined);
  room.setThrottle(client, { value: 0.5 });
  run(room, 500);
  assert.equal(room.getThrottleWire("p1"), 0.5);
});

test("birakis mesaji hiz sinirina takilsa da dusmuyor", () => {
  const rule = MESSAGE_RULES["throttle:set"];
  assert.equal(rule.phase, "match");
  assert.deepEqual(rule.fields, { value: "number" });
  assert.ok(rule.latestWinsBy, "son deger korunmuyor");
  assert.ok(!(rule.latestWinsBy in rule.fields), "her deger ayri kayit olurdu");
});

test("araligi sabit, atesmeyen ve kaynak yapilari gaza cevap vermiyor", () => {
  const all = Object.values(towerCatalog).flat();
  for (const definition of all) {
    if (definition.resourceProvider || definition.damage === 0 && definition.fireIntervalMs === 999999) {
      assert.equal(respondsToThrottle(definition), false, definition.id);
    }
    if (definition.engine?.fixedFireInterval && !definition.engine.auras?.length) assert.equal(respondsToThrottle(definition), false, definition.id);
  }
  assert.equal(respondsToThrottle(towerCatalog.warrior[0]), true);
});

test("pedal: olu bolge, tam yol ve asagi cekis", async () => {
  const { throttleFromDrag } = await importWebModule("apps/web/src/throttle-ui.ts");
  assert.equal(throttleFromDrag(500, 497), 0);
  assert.equal(throttleFromDrag(500, 540), 0);
  assert.equal(throttleFromDrag(500, 300), 1);
  assert.equal(throttleFromDrag(500, 100), 1);
  assert.equal(throttleFromDrag(500, 380, 120), 1);
  assert.ok(Math.abs(throttleFromDrag(500, 397) - 0.5) < 1e-9);
});

test("pedal panelin yeniden kurulmasini bekletmiyor ve panelle silinmiyor", () => {
  const ui = readFileSync(new URL("../apps/web/src/game-control-ui.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(ui, /if \(child !== notice && child !== throttle\.element\) child\.remove\(\);/);
  const listener = ui.slice(ui.indexOf('root.addEventListener("pointerdown"'));
  assert.ok(listener.indexOf("throttle.element.contains") < listener.indexOf("pressedPointers.add"));
});

test("pedalin yolu: dik telefonda uzun, yatik ekranda ekrana sigan boyda", async () => {
  const { getThrottleTravel } = await importWebModule("apps/web/src/throttle-ui.ts");
  assert.equal(getThrottleTravel(860), 200);
  assert.equal(getThrottleTravel(640), 200, "kucuk dik telefonda yol kisaliyor");
  // Topuz ve kenar payi (58) ile birlikte yatik ekranin yarisini gecmiyor.
  assert.ok(getThrottleTravel(360) + 58 <= 180, "yatik ekranda yol cok uzun");
});

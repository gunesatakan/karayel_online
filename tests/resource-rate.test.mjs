/** Kaynak geliri gostergesi: sunucu depoya giren toplami sayiyor, istemci anlik (20 sn) ve 60 saniyelik hizi olcuyor. */
import test from "node:test";
import assert from "node:assert/strict";
import { RESOURCE_KINDS } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { startWave } from "./helpers/flow.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const { ResourceRateMeter, formatResourceRates } = await importWebModule("apps/web/src/resource-rate.ts");

/** `from`-`to` saniye arasi saniyede 10 kare; `total(sn)` enerji toplami. */
function sur(meter, from, to, total, frozen = false) {
  for (let k = Math.round(from * 10); k <= Math.round(to * 10); k += 1) meter.push(k * 100, [total(k / 10), 0, 0, 0, 0], frozen);
}

test("anlik son 20 saniyenin, ortalama son 60 saniyenin dakikalik hizi", () => {
  const meter = new ResourceRateMeter();
  sur(meter, 0, 120, (s) => s * 2);
  assert.deepEqual(meter.rates(), [{ kind: "energy", now: 120, average: 120 }]);
  // Uretim durunca anlik 20 saniyede sifira iniyor, ortalama bir dakikada.
  sur(meter, 120.1, 150, () => 240);
  const [rate] = meter.rates();
  assert.equal(rate.now, 0);
  assert.ok(Math.abs(rate.average - 60) <= 3, `yarim dakika sonra ortalama ${rate.average}`);
  assert.equal(formatResourceRates(meter.rates()), `energy:0:${rate.average}`);
  sur(meter, 150.1, 185, () => 240);
  assert.deepEqual(meter.rates(), [], "bir dakikadir gelmeyen kaynak listede");
});

test("mac basinda ilk yuk dev hiz gostermiyor; kayitli toplam gelir sayilmiyor", () => {
  const meter = new ResourceRateMeter();
  sur(meter, 0, 2, (s) => 5000 + (s >= 1 ? 20 : 0));
  assert.deepEqual(meter.rates(), [{ kind: "energy", now: 60, average: 60 }]);
});

test("donan oyunun suresi sayilmiyor (kare gelmese de); yeni macta bastan", () => {
  const meter = new ResourceRateMeter();
  sur(meter, 0, 60, (s) => s * 2);
  meter.push(60_100, [120, 0, 0, 0, 0], true);
  // Sandik 40 saniye acik, sunucu kare yollamadi.
  meter.push(100_000, [120, 0, 0, 0, 0], false);
  assert.deepEqual(meter.rates(), [{ kind: "energy", now: 120, average: 120 }]);
  meter.push(100_100, [0, 0, 0, 0, 0]);
  assert.deepEqual(meter.rates(), []);
});

test("sunucu iscinin depoya biraktigini oyuncuya yaziyor, telde tam sayi", () => {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  const client = { sessionId: "p1", send() {} };
  room.clients = [client];
  room.gameStarted = true;
  const player = room.state.players.get("p1");
  player.gold = 100_000;
  const tel = () => room.getSnapshot().players[0].gathered;
  assert.equal(tel(), undefined);
  const kur = (definitionId) => {
    const spot = findBuildableSpot(room, definitionId);
    room.placeTower(client, { x: spot.x, y: spot.y, definitionId });
    return [...room.towers.values()].at(-1);
  };
  const enerji = kur("warrior-8");
  const depo = kur("warehouse-1");
  startWave(room, 1);
  enerji.energy = 0;
  room.ensureLogisticsWorkers();
  const isciler = [...room.drones.values()].filter((drone) => drone.mode === "crystalCollector");
  assert.ok(isciler.length >= 2);
  const yukle = (worker, kind, cargo) => {
    const node = room.getEconomyNodes().find((entry) => entry.kind === kind);
    const target = kind === "energy" ? enerji : depo;
    Object.assign(worker, { assignment: { nodeId: node.id }, cargo, cargoResource: kind, x: target.x, y: target.y });
    for (let k = 0; k < 40 && worker.cargo > 0; k += 1) room.updateLogisticsWorker(worker, 0.05);
    assert.equal(worker.cargo, 0, `${kind} birakilmadi`);
  };
  yukle(isciler[0], "energy", 12.4);
  yukle(isciler[1], "iron", 7);
  const beklenen = RESOURCE_KINDS.map((kind) => kind === "energy" ? 12 : kind === "iron" ? 7 : 0);
  assert.deepEqual(tel(), beklenen);
});

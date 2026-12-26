/**
 * Isci alimi.
 *
 * Her oyuncu sekiz isciyle basliyor (sahibin istegi, 2026-12-26): dort
 * toplayici ve ilk dort binaya birer gorevli. Isci tek tip ve hep gelismis
 * (2026-11-24, 2026-12-26): rolu ve kademesi yok, alimda uzmanlik secilmiyor,
 * bosta doguyor; isi atandigi yerden geliyor. Testler bedelin her alimda
 * buyudugunu, sayida ust sinir olmadigini, iki alimin iki ayri isci
 * dogurdugunu ve yeni iscinin bir ise atanana kadar bekledigini sabitliyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  cardCatalog,
  getWorkerHireCostWithModifiers,
  ADVANCED_WORKER_CAPACITY_MULTIPLIER,
  ADVANCED_WORKER_GATHER_SPEED_MULTIPLIER,
  ADVANCED_WORKER_MOVE_SPEED_MULTIPLIER,
  HIRABLE_WORKER_ROLES,
  WORKER_HIRE_BASE_COST,
  WORKER_HIRE_COST_GROWTH,
  canHireWorker,
  getWorkerHireCost,
  isHirableWorkerRole
} from "../packages/shared/dist/index.js";
import { createRoom } from "./helpers/match-room-harness.mjs";
import { buyGlobal } from "./helpers/chest.mjs";

const client = { sessionId: "p1", send() {} };

/**
 * Altinla bir isci alir. Sunucunun `worker:hired` bildirimi ve bildirimdeki
 * kimlikle sahaya cikan isci de donuyor (alim basarisizsa ikisi de yok).
 */
function hire(room, { gold = 100000 } = {}) {
  const player = room.state.players.get("p1");
  player.gold = gold;
  let notice;
  const listener = { sessionId: "p1", send: (type, value) => { if (type === "worker:hired") notice = value; } };
  room.hireWorker(listener);
  return { player, notice, drone: notice ? room.drones.get(notice.workerId) : undefined };
}

function workersOf(room, ownerId = "p1") {
  return [...room.drones.values()].filter((drone) => drone.ownerId === ownerId);
}

test("ilk iscinin bedeli taban bedel, sonrakiler pahalilanir", () => {
  assert.equal(getWorkerHireCost(0), WORKER_HIRE_BASE_COST);
  for (let count = 1; count < 25; count += 1) {
    assert.ok(
      getWorkerHireCost(count) > getWorkerHireCost(count - 1),
      `${count}. isci oncekinden ucuz olmamali`
    );
  }
});

test("isci sayisinda ust sinir yok", () => {
  // Sinir yerine artan bedel var: kadro her zaman buyutulebilir ama her alim
  // bir sonrakini pahalilastirir.
  const room = createRoom("warrior");
  const player = room.state.players.get("p1");
  player.gold = 10_000_000;

  for (let index = 0; index < 12; index += 1) {
    room.hireWorker(client, {});
  }

  assert.equal(player.hiredWorkers.length, 12, "isci alimi bir yerde durdu");
  assert.equal(canHireWorker(12, 10_000_000), true, "kadro doluymus gibi davraniyor");
});

test("bedel her alimda ayni oranda artar", () => {
  // Sahibinin sayilari: 400 altindan, alim basina %2,5 (once %5).
  assert.equal(WORKER_HIRE_BASE_COST, 400);
  assert.equal(WORKER_HIRE_COST_GROWTH, 1.025);
  const ilk = getWorkerHireCost(0);
  const onuncu = getWorkerHireCost(9);
  assert.equal(Math.round(ilk * WORKER_HIRE_COST_GROWTH ** 9), onuncu);
});

test("rol dogrulamasi yalnizca bilinen rolleri gecirir", () => {
  for (const role of HIRABLE_WORKER_ROLES) {
    assert.ok(isHirableWorkerRole(role));
  }
  for (const role of ["attack", "repair", "", undefined, null, 7]) {
    assert.equal(isHirableWorkerRole(role), false, `${String(role)} rol sayilmamali`);
  }
});

test("alinan isci rolsuz ve bosta sahaya cikar", () => {
  // Uzmanlik secimi yok: isci bir ise atanana kadar (dugum ya da bina) bekliyor.
  const room = createRoom("warrior");
  room.ensureLogisticsWorkers();
  const oncekiSayi = workersOf(room).length;

  const { player, notice, drone } = hire(room);
  assert.deepEqual(player.hiredWorkers, [{}], "kayda rol yazilmis");
  assert.equal(notice.workerId, `logistics-p1-worker:${player.hiredWorkers[0].id}`);
  assert.equal(workersOf(room).length, oncekiSayi + 1, "isci sahaya cikmadi");
  assert.ok(drone, "alim bildirimindeki kimlikle sahada isci yok");
  assert.equal(drone.assignment, undefined, "yeni isci kendiliginden bir ise atanmis");
  // Teldeki kip isin aynasi; bosta isci tasiyici kipinde ama atamasi yok.
  assert.equal(drone.mode, "energyTransport");

  const { x, y } = drone;
  for (let tick = 0; tick < 30; tick += 1) room.updateDrones(100, 0.1);
  assert.deepEqual([drone.x, drone.y, drone.cargo], [x, y, 0], "bosta isci kendiliginden is yapti");
});

test("iki alim iki ayri isci olur", () => {
  const room = createRoom("warrior");
  room.ensureLogisticsWorkers();
  const oncekiSayi = workersOf(room).length;

  const birinci = hire(room).drone;
  const ikinci = hire(room).drone;

  assert.equal(workersOf(room).length, oncekiSayi + 2, "ikinci isci birincinin uzerine yazilmis");
  assert.notEqual(birinci.id, ikinci.id, "isci kimlikleri cakisiyor");
  assert.ok(room.drones.get(birinci.id) === birinci && room.drones.get(ikinci.id) === ikinci);
});

test("altin yetmezse isci alinmaz", () => {
  const room = createRoom("warrior");
  const oncekiSayi = workersOf(room).length;

  const { player, notice } = hire(room, { gold: getWorkerHireCost(0) - 1 });

  assert.deepEqual(player.hiredWorkers, [], "bedeli karsilanmayan isci alinmis");
  assert.equal(notice, undefined, "alinmayan isci icin alim bildirimi gitmis");
  assert.equal(workersOf(room).length, oncekiSayi, "bedeli karsilanmayan isci sahaya cikmis");
  assert.equal(canHireWorker(0, player.gold), false);
});

test("bedel altindan dusulur ve harcama sayacina yazilir", () => {
  const room = createRoom("warrior");
  const oncekiHarcama = room.state.players.get("p1").goldSpent;
  const bedel = getWorkerHireCost(0);

  const { player, notice } = hire(room, { gold: 1000 });

  assert.equal(player.gold, 1000 - bedel);
  assert.equal(player.goldSpent, oncekiHarcama + bedel);
  assert.equal(notice.cost, bedel, "bildirilen bedel tahsil edilenden farkli");
});

test("eski istemcinin yolladigi rol ve kademe yok sayilir", () => {
  // Eski paket alimda rol yolluyordu. Rol, gecerli olsun olmasin, ne kayda
  // ne iscinin isine yansiyor: alim her seferinde tek tip isci.
  const room = createRoom("warrior");
  const player = room.state.players.get("p1");
  player.gold = 2000;

  room.hireWorker(client, { role: "crystalCollector" });
  room.hireWorker(client, { role: "attack", advanced: true });
  room.hireWorker(client, {});

  assert.deepEqual(player.hiredWorkers, [{}, {}, {}]);
  assert.equal(player.gold, 2000 - getWorkerHireCost(0) - getWorkerHireCost(1) - getWorkerHireCost(2));
  const yeniler = workersOf(room).filter((worker) => worker.id.startsWith("logistics-p1-worker:"));
  assert.equal(yeniler.length, 3);
  assert.ok(yeniler.every((worker) => worker.assignment === undefined), "rol alani isciye is vermis");

  // Oyuncu olmayan oturumun istegi bir sey yapmiyor.
  const yabanci = { sessionId: "yabanci", send() { assert.fail("oyuncu olmayana bildirim gitti"); } };
  room.hireWorker(yabanci, {});
  assert.equal(player.hiredWorkers.length, 3);
});

test("alinan isciler anlik goruntuye yazilir", () => {
  const room = createRoom("warrior");
  const { drone } = hire(room);
  const snapshot = room.getSnapshot();
  const player = snapshot.players.find((entry) => entry.id === "p1");
  // Sunucu kaydi rolsuz; tel eski istemci icin bir rol gosteriyor (rolsuz
  // kaydi "uzmanlik bekliyor" sayip ikinci isci aldiriyordu).
  assert.deepEqual(player.hiredWorkers, [{ role: "energyTransport" }]);
  assert.equal(room.state.players.get("p1").hiredWorkers[0].role, undefined);

  // Bosta iscinin teldeki atamasi bos; temel isciler varsayilan isleriyle.
  const wire = snapshot.drones.find((entry) => entry.id === drone.id);
  assert.ok(wire, "alinan isci anlik goruntude yok");
  assert.equal(wire.assignment, undefined);
  assert.equal(wire.autoAssigned, undefined);
  const temel = snapshot.drones.find((entry) => entry.id === "logistics-p1-energyTransport");
  assert.deepEqual([temel.assignment, temel.autoAssigned], [{ postKind: "energy" }, true]);
});

test("temel isciler ve Besinci Isci kimliklerini ve varsayilan islerini koruyor", () => {
  // Eski rol kayitlari yalnizca kimlik ve varsayilan is veriyor; kip isin aynasi.
  const room = createRoom("warrior");
  room.state.players.get("p1").ownedCardIds.push("besinci-isci");
  room.ensureLogisticsWorkers();
  const nodeKind = (worker) => room.getEconomyNodes().find((node) => node.id === worker.assignment?.nodeId)?.kind;

  const kristal = room.drones.get("logistics-p1-crystalCollector");
  const enerji = room.drones.get("logistics-p1-energyTransport");
  const barut = room.drones.get("logistics-p1-ammoCollector");
  const cephane = room.drones.get("logistics-p1-ammoTransport");
  const besinci = room.drones.get("logistics-p1-ammoTransport:extra0");
  assert.ok(kristal && enerji && barut && cephane && besinci, "temel isci kimligi degismis");

  assert.equal(nodeKind(kristal), "energy", "kristal toplayici enerji dugumunde degil");
  assert.equal(nodeKind(barut), "gunpowder", "barut toplayici barut yataginda degil");
  assert.deepEqual(enerji.assignment, { postKind: "energy" });
  assert.deepEqual(cephane.assignment, { postKind: "factory" });
  assert.deepEqual(besinci.assignment, { postKind: "factory" });
  assert.deepEqual(
    [kristal, enerji, barut, cephane, besinci].map((worker) => worker.mode),
    ["crystalCollector", "energyTransport", "crystalCollector", "energyTransport", "energyTransport"]
  );
});

test("baslangic kadrosu sekiz isci: dort toplayici, dort binaya birer gorevli; ogreticide ilk dort", () => {
  const room = createRoom("warrior");
  room.ensureLogisticsWorkers();
  const kadro = workersOf(room);
  assert.equal(kadro.length, 8);
  assert.equal(new Set(kadro.map((worker) => worker.id)).size, 8);
  const nodeKind = (worker) => room.getEconomyNodes().find((node) => node.id === worker.assignment?.nodeId)?.kind;
  assert.deepEqual(kadro.map(nodeKind).filter(Boolean).sort(), ["energy", "energy", "gunpowder", "iron"]);
  assert.deepEqual(kadro.map((worker) => worker.assignment?.postKind).filter(Boolean).sort(), ["energy", "factory", "repair", "warehouse"]);

  const ders = createRoom("warrior");
  ders.tutorialMode = true;
  ders.ensureLogisticsWorkers();
  assert.deepEqual(workersOf(ders).map((worker) => worker.id), ["crystalCollector", "energyTransport", "ammoCollector", "ammoTransport"].map((key) => `logistics-p1-${key}`));
});

test("baslangic iscisi de alinan isci de ayni guctedir", () => {
  // Sahibinin sayilari: tabanin 3 kati yuk, 1,5 kati yurume, 2 kati toplama.
  assert.deepEqual([ADVANCED_WORKER_CAPACITY_MULTIPLIER, ADVANCED_WORKER_MOVE_SPEED_MULTIPLIER, ADVANCED_WORKER_GATHER_SPEED_MULTIPLIER], [3, 1.5, 2]);
  const room = createRoom("warrior");
  const player = room.state.players.get("p1");
  const { drone } = hire(room);
  for (const worker of workersOf(room)) {
    assert.deepEqual([worker.capacity, worker.speed, worker.maxHp], [drone.capacity, drone.speed, drone.maxHp], worker.id);
    assert.deepEqual([worker.capacity, worker.speed], [40.5, 61.5]);
    assert.equal(room.getWorkerGatherSpeedMultiplier(worker), 2);
  }
  // Kart carpani toplanmiyor, carpiliyor.
  player.runModifiers = [{ source: "card:test", scope: "player", stat: "workerGatherSpeed", add: 0.5 }];
  assert.equal(room.getWorkerGatherSpeedMultiplier(drone), 3);
});

test("eski kayittaki normal isci gelismis oluyor, yarasi oraniyla kaliyor", () => {
  const room = createRoom("warrior");
  room.ensureLogisticsWorkers();
  const worker = room.drones.get("logistics-p1-crystalCollector");
  room.state.players.get("p1").shopOffers = [];
  Object.assign(worker, { hp: 30, maxHp: 60, capacity: 13.5, speed: 41, advanced: undefined });
  room.migrateLegacyLoadout();
  assert.deepEqual([worker.hp, worker.maxHp, worker.capacity, worker.speed], [90, 180, 40.5, 61.5]);
  assert.equal("advanced" in worker, false);
  // Guncel kayitta degisen bir sey yok.
  room.migrateLegacyLoadout();
  assert.deepEqual([worker.hp, worker.maxHp], [90, 180]);
});

/**
 * "Isci Pazarligi" (-%30) ve arayuzun gordugu sayi.
 *
 * Hata sunucuda degildi: sunucu indirimi hep uyguluyordu, ama cekmece kendi
 * formulunu yazdigi icin eski sayiyi gosteriyordu. Oyuncu karti aliyor, fiyat
 * degismemis gorunuyor, kartin ise yaramadigini saniyordu.
 *
 * Testin tuttugu sey tam olarak bu: **gorulen sayi ile tahsil edilen sayinin
 * ayni olmasi**. Indirimin uygulanmasi tek basina yeterli degil -- gorunmeyen
 * bir indirim, oyuncu icin olmayan bir indirimdir.
 */
function pazarlikKartiniAl(room, client = { sessionId: "p1", send() {} }) {
  const kart = cardCatalog.find((card) => card.id === "isci-pazarligi");
  room.broadcast = () => {};
  buyGlobal(room, client, kart.id);
  return kart;
}

test("isci pazarligi bedeli hem dusuruyor hem cekmecede gorunuyor", () => {
  const room = createRoom("warrior");
  const player = room.state.players.get("p1");
  pazarlikKartiniAl(room);

  const carpan = room.getWorkerHireCostMultiplier(player);
  assert.equal(Math.round(carpan * 100) / 100, 0.75, "kart carpani islemedi");

  // Arayuzun yazacagi sayi.
  const gorunen = getWorkerHireCostWithModifiers(player.hiredWorkers.length, carpan);
  assert.equal(gorunen, Math.ceil(WORKER_HIRE_BASE_COST * 0.75));

  const oncekiAltin = player.gold;
  room.hireWorker({ sessionId: "p1", send() {} }, {});
  assert.equal(oncekiAltin - player.gold, gorunen, "tahsil edilen bedel gorunenden farkli");
});

test("carpan sayac ilerledikce de gorunenle tahsil edileni ayni tutuyor", () => {
  // Sayac her alimda degistigi icin tek bir bedel gondermek yetmezdi; telden
  // carpan geciyor ve iki taraf ayni fonksiyonu cagiriyor.
  const room = createRoom("warrior");
  const player = room.state.players.get("p1");
  pazarlikKartiniAl(room);
  const carpan = room.getWorkerHireCostMultiplier(player);

  for (let i = 0; i < 6; i += 1) {
    const gorunen = getWorkerHireCostWithModifiers(player.hiredWorkers.length, carpan);
    const oncekiAltin = player.gold;
    room.hireWorker({ sessionId: "p1", send() {} });
    assert.equal(oncekiAltin - player.gold, gorunen, `${i}. alimda gorunen ile tahsil edilen ayrildi`);
  }
});

test("carpan anlik goruntuye yaziliyor, indirim yokken yazilmiyor", () => {
  // 1 iken yazilmiyor: indirimsiz oyunda her karede bir sayi gondermenin
  // karsiligi yok, okuyan taraf eksik alani 1 sayiyor.
  const room = createRoom("warrior");
  const oyuncuKaydi = () => room.getSnapshot().players.find((entry) => entry.id === "p1");
  assert.equal(oyuncuKaydi().workerHireCostMultiplier, undefined, "indirim yokken carpan gonderilmis");

  pazarlikKartiniAl(room);
  assert.equal(Math.round(oyuncuKaydi().workerHireCostMultiplier * 100) / 100, 0.75);
});

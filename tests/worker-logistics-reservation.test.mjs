import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";
import { getResourceProviderCapacity, getRepairDepotCapacity } from "../packages/shared/dist/index.js";

// Isciler hep birlikte ayni yere gidiyordu (sahibin gozlemi, 2026-12-06):
// yukunu almaya yuruyen tasiyicinin sectigi kule rezerve sayilmiyordu ve
// bekleme onceligi (20 sn'den sonra 100+) hizmet alan kulede kaliyordu.

const client = { sessionId: "p1", send() {} };

function build(room, definitionId) {
  const spot = findBuildableSpot(room, definitionId);
  assert.ok(spot, definitionId);
  room.placeTower(client, { ...spot, definitionId });
  const tower = [...room.towers.values()].at(-1);
  assert.equal(tower.definition.id, definitionId);
  return tower;
}

function setup() {
  const room = createRoom("warrior");
  const towers = [build(room, "warrior-1"), build(room, "warrior-1")];
  room.ensureLogisticsWorkers();
  return { room, towers, carrier: room.drones.get("logistics-p1-energyTransport") };
}

test("yukunu almaya yuruyen tasiyicinin sectigi kule de ayrilmis sayilir", () => {
  const { room, towers: [first, second], carrier } = setup();
  first.energy = first.maxEnergy - 3;
  second.energy = second.maxEnergy - 3;
  first.logisticsPriority = "critical";
  assert.equal(room.selectDeliveryTarget(carrier, "energy").id, first.id);
  // Bir baska tasiyici gorev yerine yuruyor ve ilk kuleye 3 enerji goturecek.
  const walker = { ...carrier, id: "walker", cargo: 0, logisticsPhase: "pickup", targetTowerId: first.id, plannedCargo: { amount: 3, resource: "energy" } };
  room.drones.set(walker.id, walker);
  assert.equal(room.getReservedCargo(carrier, first, "energy"), 3);
  assert.equal(room.selectDeliveryTarget(carrier, "energy").id, second.id);
  // Baska sinifin plani (mermi) enerji yerini ayirmiyor.
  walker.plannedCargo = { amount: 3, resource: "ammo" };
  assert.equal(room.getReservedCargo(carrier, first, "energy"), 0);
  assert.equal(room.selectDeliveryTarget(carrier, "energy").id, first.id);
  // Yuku elindeyken plan degil yuk sayiliyor (cift sayim yok).
  Object.assign(walker, { cargo: 2, cargoResource: "energy", logisticsPhase: "deliver", plannedCargo: { amount: 3, resource: "energy" } });
  assert.equal(room.getReservedCargo(carrier, first, "energy"), 2);
});

test("hizmet alan kule bekleme onceligini kaybeder, siradaki bekleyene gecilir", () => {
  const { room, towers: [first, second], carrier } = setup();
  first.energy = 0;
  second.energy = 0;
  // Ikisi de 20 sn'den uzun bekliyor; ilki daha uzun.
  room.logisticsClock = 100;
  room.deliveryWaitingSince.energy.set(first.id, 50);
  room.deliveryWaitingSince.energy.set(second.id, 70);
  assert.equal(room.selectDeliveryTarget(carrier, "energy").id, first.id);
  // Ilk kuleye az bir yuk yolda: kule hala muhtac ama hizmet aliyor.
  const loaded = { ...carrier, id: "loaded", cargo: 2, cargoResource: "energy", logisticsPhase: "deliver", targetTowerId: first.id };
  room.drones.set(loaded.id, loaded);
  assert.equal(room.selectDeliveryTarget(carrier, "energy").id, second.id);
  // Yuk baska yere donerse bekleme onceligi geri geliyor (kayit silinmedi).
  loaded.targetTowerId = undefined;
  assert.equal(room.selectDeliveryTarget(carrier, "energy").id, first.id);
});

test("tasiyici seferini secince plani yazar, yukunu alinca siler", () => {
  const { room, towers: [first, second], carrier } = setup();
  const reactor = build(room, "warrior-8");
  reactor.energy = 10;
  carrier.assignment = { postKind: "energy", sourceTowerId: reactor.id };
  first.energy = first.maxEnergy - 5;
  second.energy = second.maxEnergy;
  room.moveLogisticsWorker = () => false;
  room.updateLogisticsWorker(carrier, 0.1);
  assert.equal(carrier.targetTowerId, first.id);
  assert.deepEqual(carrier.plannedCargo, { amount: 5, resource: "energy", postId: reactor.id });
  assert.equal(carrier.cargo ?? 0, 0);
  room.moveLogisticsWorker = () => true;
  room.updateLogisticsWorker(carrier, 0.1);
  assert.equal(carrier.cargo, 5);
  assert.equal(reactor.energy, 5);
  assert.equal(carrier.plannedCargo, undefined);
  // Is degisince plan kalmiyor.
  carrier.plannedCargo = { amount: 1, resource: "energy", postId: reactor.id };
  room.applyWorkerAssignment(carrier, { postKind: "energy", sourceTowerId: reactor.id });
  assert.equal(carrier.plannedCargo, undefined);
});

test("gorev yerine yolu kapali tasiyici plan yayinlamiyor (kuleyi sonsuza dek ayirmasin)", () => {
  const { room, towers: [first, second], carrier } = setup();
  const reactor = build(room, "warrior-8");
  reactor.energy = 10;
  carrier.assignment = { postKind: "energy", sourceTowerId: reactor.id };
  first.energy = first.maxEnergy - 5;
  second.energy = second.maxEnergy;
  // Yalnizca bu iscinin reaktore yolu kapali (duvarla cevrili bina gibi).
  const approach = room.getWorkerApproachPoint.bind(room);
  room.getWorkerApproachPoint = (worker, x, y) => (worker === carrier && x === reactor.x && y === reactor.y ? undefined : approach(worker, x, y));
  room.updateLogisticsWorker(carrier, 0.1);
  assert.equal(carrier.plannedCargo, undefined);
  const other = { ...carrier, id: "other-carrier", plannedCargo: undefined, x: reactor.x, y: reactor.y };
  room.drones.set(other.id, other);
  assert.equal(room.getReservedCargo(other, first, "energy"), 0);
  assert.equal(room.selectDeliveryTarget(other, "energy").id, first.id);
});

test("ayni binadan yuk alacaklar binadaki stoktan fazlasini vaat etmiyor", () => {
  const { room, towers: [first, second], carrier } = setup();
  const reactor = build(room, "warrior-8");
  reactor.energy = 10;
  carrier.assignment = { postKind: "energy", sourceTowerId: reactor.id };
  first.energy = 0;
  second.energy = 0;
  room.moveLogisticsWorker = () => false;
  room.updateLogisticsWorker(carrier, 0.1);
  assert.equal(carrier.plannedCargo.amount, 10);
  // Ikinci tasiyici ayni reaktore yuruyor: binadaki 10 enerjinin hepsi vaat edilmis.
  const second_ = { ...carrier, id: "second-carrier", plannedCargo: undefined, targetTowerId: undefined };
  room.drones.set(second_.id, second_);
  room.updateLogisticsWorker(second_, 0.1);
  assert.equal(second_.plannedCargo, undefined, "stok kalmadi: sefer yok");
  assert.equal(second_.targetTowerId, undefined);
  // Reaktore 6 enerji daha gelince ikinci tasiyici kalanina (6) plan yapiyor.
  reactor.energy = 16;
  room.updateLogisticsWorker(second_, 0.1);
  assert.equal(second_.plannedCargo.amount, 6);
});

test("elinde yuk olan tasiyici alici secerken yuruyenlerin planini saymiyor", () => {
  const { room, towers: [first, second], carrier } = setup();
  first.energy = first.maxEnergy - 3;
  second.energy = second.maxEnergy;
  const walker = { ...carrier, id: "walker", cargo: 0, logisticsPhase: "pickup", targetTowerId: first.id, plannedCargo: { amount: 3, resource: "energy", postId: "reactor" } };
  room.drones.set(walker.id, walker);
  // Eli bos tasiyici icin ilk kule ayrilmis: gidecek yer yok.
  assert.equal(room.selectDeliveryTarget(carrier, "energy"), undefined);
  // Elinde yuk olan icin plan sayilmiyor: yuk ilk kuleye.
  Object.assign(carrier, { cargo: 3, cargoResource: "energy", logisticsPhase: "deliver" });
  assert.equal(room.selectDeliveryTarget(carrier, "energy").id, first.id);
});

test("toplayici dolu ya da onundekilerle dolacak enerji binasini atlayip yeri olana gider", () => {
  const room = createRoom("warrior");
  const near = build(room, "warrior-8");
  const far = build(room, "warrior-8");
  room.moveLogisticsWorker = () => false;
  const node = room.getEconomyNodes().find((entry) => entry.kind === "energy" && entry.remaining > 0);
  // Toplayici yakindaki binanin biraz otesinde: yakindaki ona en yakin bina.
  const gatherer = { id: "gatherer", ownerId: "p1", mode: "crystalCollector", assignment: { nodeId: node.id }, x: near.x + 2, y: near.y, vx: 0, vy: 0, cargo: 5, cargoResource: "energy", logisticsPhase: "deliver", capacity: 13.5, hp: 60, maxHp: 60 };
  room.drones.set(gatherer.id, gatherer);
  near.energy = near.maxEnergy - 8;
  far.energy = 0;
  room.updateAssignedWorker(gatherer, 0.016);
  assert.equal(gatherer.targetTowerId, near.id, "yakindakinde yer var");
  // Onunde (binanin basinda) baska bir toplayici 5 enerji birakacak: kalan 3, yuk 5 sigmiyor.
  const other = { ...gatherer, id: "other-gatherer", x: near.x, y: near.y, targetTowerId: near.id, cargo: 5 };
  room.drones.set(other.id, other);
  room.updateAssignedWorker(gatherer, 0.016);
  assert.equal(gatherer.targetTowerId, far.id, "dolacak bina atlaniyor");
  // Arkadan gelen buyuk yuk, binanin basindakini yerinden etmiyor.
  Object.assign(other, { x: far.x, y: far.y, cargo: 30 });
  room.updateAssignedWorker(gatherer, 0.016);
  assert.equal(gatherer.targetTowerId, near.id, "arkadaki yuk sayilmiyor");
  // Yakindaki dolu: yine yeri olana.
  room.drones.delete(other.id);
  near.energy = near.maxEnergy;
  room.updateAssignedWorker(gatherer, 0.016);
  assert.equal(gatherer.targetTowerId, far.id, "dolu bina atlaniyor");
  // Yukun tamami hicbir yere sigmiyorsa yeri kalan en yakina (eski davranis).
  near.energy = near.maxEnergy - 3;
  far.energy = far.maxEnergy;
  room.updateAssignedWorker(gatherer, 0.016);
  assert.equal(gatherer.targetTowerId, near.id);
});

test("enerji binasi ve cephanelik deposu 5. seviyede iki kat; Tamir Merkezi degismedi", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(getResourceProviderCapacity), [20, 115, 210, 305, 400]);
  assert.deepEqual([1, 2, 3, 4, 5].map(getRepairDepotCapacity), [20, 65, 110, 155, 200]);
});

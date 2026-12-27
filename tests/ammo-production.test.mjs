/**
 * Cephaneliklerin otomatik iş bölümü (sahibin isteği, 2026-12-27): tek
 * cephanelik türleri sırayla üretir, ikincisine bir tür ayrılır, üçüncüyle her
 * birinde bir tür sabit olur; oyuncu yine elle seçebilir.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { planAmmoFactories } from "../packages/shared/dist/index.js";
import { createRoom, findBuildableSpot } from "./helpers/match-room-harness.mjs";

const client = { sessionId: "p1", send() {} };
const build = (room, definitionId) => {
  room.placeTower(client, { ...findBuildableSpot(room, definitionId), definitionId });
  const tower = [...room.towers.values()].at(-1);
  assert.equal(tower.definition.id, definitionId);
  return tower;
};
const types = (factories, demand = {}) => planAmmoFactories(factories, demand).map((plan) => plan.types);
/** Planı bir sonraki adıma taşır: ayrılan tür hatırlanıyor. */
const next = (factories, demand) => planAmmoFactories(factories, demand).map(({ reserved }, index) => ({ manual: factories[index].manual, reserved }));
const ALL = ["bullet", "auraCrystal", "powerCrystal"];

test("tek cephanelik istenen türleri sırayla, talep yoksa hepsini üretiyor", () => {
  assert.deepEqual(types([{}]), [ALL]);
  assert.deepEqual(types([{}], { bullet: 3 }), [["bullet"]]);
  assert.deepEqual(types([{}], { bullet: 1, powerCrystal: 2 }), [["bullet", "powerCrystal"]]);
});

test("ikinci cephaneliğe bir tür ayrılıyor ve o tür yalnızca orada", () => {
  for (const demand of [{}, { bullet: 2 }, { powerCrystal: 1 }, { bullet: 2, auraCrystal: 1, powerCrystal: 1 }]) {
    const [first, second] = types([{}, {}], demand);
    assert.equal(second.length, 1);
    assert.ok(!first.includes(second[0]), JSON.stringify(demand));
  }
  assert.deepEqual(types([{}, {}], { bullet: 1, auraCrystal: 1, powerCrystal: 1 }), [["bullet", "powerCrystal"], ["auraCrystal"]]);
});

test("üç cephanelikte birer sabit tür; talep değişse de yer değiştirmiyor", () => {
  let factories = [{}, {}, {}];
  const before = types(factories, { bullet: 2 });
  assert.deepEqual(before.map((entry) => entry.length), [1, 1, 1]);
  assert.deepEqual([...new Set(before.flat())].sort(), [...ALL].sort());
  factories = next(factories, { bullet: 2 });
  assert.deepEqual(types(factories, { bullet: 1, auraCrystal: 4, powerCrystal: 2 }), before);
});

test("ayrılan tür kule attıkça yerinde; dördüncü cephanelik en çok isteneni tekrarlıyor", () => {
  const two = next([{}, {}], { bullet: 1, auraCrystal: 1 });
  assert.equal(two[1].reserved, "auraCrystal");
  assert.deepEqual(types(two, { bullet: 1, auraCrystal: 1, powerCrystal: 5 })[1], ["auraCrystal"]);
  assert.deepEqual(types([{}, {}, {}, {}], { bullet: 1, powerCrystal: 3 })[3], ["powerCrystal"]);
});

test("elle seçilen tür kalıyor, otomatikler kalanları paylaşıyor", () => {
  assert.deepEqual(types([{ manual: "bullet" }, {}]), [["bullet"], ["auraCrystal", "powerCrystal"]]);
  assert.deepEqual(types([{}, { manual: "bullet" }, {}]).flat().sort(), [...ALL].sort());
  assert.deepEqual(types([{ manual: "bullet" }, { manual: "bullet" }]), [["bullet"], ["bullet"]]);
  assert.deepEqual(types([...ALL.map((manual) => ({ manual })), {}]).at(-1), ALL);
});

test("sıradaki tür partiyle değişiyor; hammaddesi olmayan tür sırayı kesmiyor", () => {
  const room = createRoom("warrior");
  const armory = build(room, "warrior-7");
  build(room, "warrior-1"); build(room, "warrior-4");
  room.planAmmoProduction();
  assert.deepEqual(armory.productionTypes, ["bullet", "auraCrystal"]);
  Object.assign(armory, { energy: 20, materials: { gunpowder: 20 } });
  for (let second = 0; second < 14; second += 1) room.updateResourceFactories(1);
  assert.equal(armory.ammoStock.bullet, 7);
  assert.equal(armory.ammoStock.auraCrystal ?? 0, 0);
  armory.materials.mystic = 20;
  for (let second = 0; second < 60; second += 1) room.updateResourceFactories(1);
  // Depo eşit paylı: iki tür de yarısını dolduruyor.
  assert.ok(Math.abs(armory.ammoStock.bullet - 10) < 1e-6 && Math.abs(armory.ammoStock.auraCrystal - 10) < 1e-6, JSON.stringify(armory.ammoStock));
});

test("depoyu dolduran eski tür yeni istenen türe yer açıyor", () => {
  const room = createRoom("warrior");
  const armory = build(room, "warrior-7");
  build(room, "warrior-1"); build(room, "warrior-4");
  room.planAmmoProduction();
  Object.assign(armory, { energy: 20, materials: { mystic: 20 }, ammoStock: { bullet: 20 } });
  for (let second = 0; second < 40; second += 1) room.updateResourceFactories(1);
  assert.ok(Math.abs(armory.ammoStock.auraCrystal - 10) < 1e-6);
  assert.ok(armory.ammo <= 20 + 1e-6);
});

test("oyuncu türü sabitleyip Otomatik'e dönebiliyor", () => {
  const room = createRoom("warrior");
  const first = build(room, "warrior-7"); const second = build(room, "warrior-7");
  room.planAmmoProduction();
  room.setFactoryProduction(client, { towerId: first.id, ammoType: "powerCrystal" });
  assert.deepEqual([first.productionManual, first.productionTypes], [true, ["powerCrystal"]]);
  assert.ok(!second.productionTypes.includes("powerCrystal"));
  room.setFactoryProduction(client, { towerId: first.id, ammoType: "auto" });
  assert.equal(first.productionManual, false);
  assert.ok(!first.productionTypes.includes(second.productionTypes[0]));
  first.hp = 0;
  room.planAmmoProduction();
  assert.deepEqual(second.productionTypes, ALL, "yıkılan cephaneliğin türleri sahipsiz kaldı");
});

test("binaya atanmamış taşıyıcı iki cephaneliğin de mermisini götürüyor", () => {
  const room = createRoom("warrior");
  const first = build(room, "warrior-7"); const second = build(room, "warrior-7");
  const aura = build(room, "warrior-4");
  room.moveLogisticsWorker = () => true;
  room.getWorkerApproachPoint = () => ({ x: 0, y: 0 });
  first.ammoStock = { bullet: 10 }; second.ammoStock = { auraCrystal: 10 };
  aura.ammo = 0;
  const unit = (assignment) => ({ id: "w", ownerId: "p1", mode: "energyTransport", assignment, x: first.x, y: first.y, vx: 0, vy: 0, cargo: 0, capacity: 5, hp: 60, maxHp: 60 });
  const free = unit({ postKind: "factory" });
  room.updateHaulWorker(free, 1);
  assert.deepEqual([free.cargoAmmoType, free.cargo], ["auraCrystal", 5]);
  assert.equal(second.ammoStock.auraCrystal, 5);
  // En yakın cephaneliğin işi bitmese de öteki türün boş kulesi sırasını alıyor.
  const gun = build(room, "warrior-1");
  Object.assign(gun, { ammo: gun.maxAmmo / 2 }); aura.ammo = 0;
  const near = unit({ postKind: "factory" });
  room.updateHaulWorker(near, 1);
  assert.equal(near.cargoAmmoType, "auraCrystal", "yakın cephanelik öteki türü aç bıraktı");
  const posted = unit({ postKind: "factory", sourceTowerId: first.id });
  // İkinci cephaneliğin kendi işçisi var: elle atanan işçi binasında kalıyor.
  room.drones.set("own", { ...unit({ postKind: "factory", sourceTowerId: second.id }), id: "own", ownerId: "p1" });
  room.updateHaulWorker(posted, 1);
  assert.equal(posted.cargoAmmoType, "bullet", "elle atanan işçi binasını bıraktı");
  // Yolda sıralama değişse de seçtiği sefer sürüyor (iki bina arasında gidip gelmesin).
  room.moveLogisticsWorker = () => false;
  second.ammoStock = { auraCrystal: 10 };
  aura.ammo = 0;
  const walking = unit({ postKind: "factory" });
  room.updateHaulWorker(walking, 1);
  assert.equal(walking.plannedCargo.postId, second.id);
  gun.ammo = 0; aura.ammo = aura.maxAmmo * 0.8;
  room.updateHaulWorker(walking, 1);
  assert.equal(walking.plannedCargo.postId, second.id, "işçi yoldan döndü");
  aura.ammo = aura.maxAmmo;
  room.updateHaulWorker(walking, 1);
  assert.equal(walking.plannedCargo.postId, first.id, "biten iş bırakılmadı");
});

test("eski kayıt: varsayılan kurşun otomatik, oyuncunun seçtiği tür sabit", () => {
  const room = createRoom("warrior");
  const first = build(room, "warrior-7"); const second = build(room, "warrior-7");
  for (const tower of [first, second]) delete tower.productionManual;
  second.productionAmmo = "powerCrystal";
  room.state.players.get("p1").shopOffers = [];
  room.migrateLegacyLoadout();
  assert.deepEqual([first.productionManual, second.productionManual], [false, true]);
});

test("elle atanan tek taşıyıcı, işçisi olmayan ikinci cephaneliğe de bakıyor; yolu kapalı cephanelik onu kilitlemiyor", () => {
  const room = createRoom("warrior");
  const first = build(room, "warrior-7"); const second = build(room, "warrior-7");
  const gun = build(room, "warrior-1"); const aura = build(room, "warrior-4");
  first.ammoStock = { bullet: 10 }; second.ammoStock = { auraCrystal: 10 };
  gun.ammo = gun.maxAmmo / 2; aura.ammo = 0;
  room.moveLogisticsWorker = () => true;
  room.getWorkerApproachPoint = () => ({ x: 0, y: 0 });
  const carrier = () => ({ id: "w", ownerId: "p1", mode: "energyTransport", assignment: { postKind: "factory", sourceTowerId: first.id }, x: first.x, y: first.y, vx: 0, vy: 0, cargo: 0, capacity: 5, hp: 60, maxHp: 60 });
  const open = carrier();
  room.updateHaulWorker(open, 1);
  assert.equal(open.cargoAmmoType, "auraCrystal");
  room.getWorkerApproachPoint = (_worker, x, y) => x === second.x && y === second.y ? undefined : { x: 0, y: 0 };
  const blocked = carrier();
  room.updateHaulWorker(blocked, 1);
  assert.equal(blocked.cargoAmmoType, "bullet");
});

test("plan değişince kulelerin attığı hazır mermi silinmiyor", () => {
  const room = createRoom("warrior");
  const first = build(room, "warrior-7"); build(room, "warrior-7");
  build(room, "warrior-1"); build(room, "warrior-4");
  Object.assign(first, { energy: 20, materials: { gunpowder: 20 }, ammoStock: { bullet: 10, auraCrystal: 10 } });
  room.planAmmoProduction();
  assert.deepEqual(first.productionTypes, ["bullet"]);
  for (let second = 0; second < 40; second += 1) room.updateResourceFactories(1);
  assert.deepEqual(first.ammoStock, { bullet: 10, auraCrystal: 10 });
});

test("Otomatik'e dönen cephanelik ötekilerin türünü almıyor", () => {
  const room = createRoom("warrior");
  const armories = [build(room, "warrior-7"), build(room, "warrior-7"), build(room, "warrior-7")];
  build(room, "warrior-1"); build(room, "warrior-4"); build(room, "warrior-4");
  room.setFactoryProduction(client, { towerId: armories[1].id, ammoType: "auraCrystal" });
  const before = armories.map((tower) => tower.productionTypes.join());
  room.setFactoryProduction(client, { towerId: armories[1].id, ammoType: "auto" });
  assert.deepEqual(armories.map((tower) => tower.productionTypes.join()), before);
});

test("kulenin mermi uyarısı kendi türünü tutan cephaneliğe bakıyor", () => {
  const room = createRoom("warrior");
  const first = build(room, "warrior-7"); const second = build(room, "warrior-7");
  const aura = build(room, "warrior-4");
  first.ammoStock = { bullet: 5 }; second.ammoStock = {};
  assert.match(room.getDeliveryReason(aura, "ammo"), /kaynak deposu boş/);
  second.ammoStock = { auraCrystal: 5 };
  assert.doesNotMatch(room.getDeliveryReason(aura, "ammo"), /kaynak deposu boş/);
});

/**
 * Sandık düğmesi (sahibin isteği, 2026-12-26): "sandık butonuna tıklandığında
 * direkt sandık açılsın ve oyun donsun". Tek kişilik maçta sandık paneli açıkken
 * saat ve simülasyon duruyor; kapanınca kaldığı yerden sürüyor.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getChestPrice, SnapshotPlaybackClock } from "../packages/shared/dist/index.js";
import { LiveRoomRuntime, SeededRoomRuntime } from "../apps/server/dist/debug/room-runtime.js";
import { createRoom } from "./helpers/match-room-harness.mjs";
import { startWave } from "./helpers/flow.mjs";

function setup({ solo = true } = {}) {
  const room = createRoom("warrior");
  room.broadcast = () => {};
  room.soloRoom = solo;
  room.gameStarted = true;
  startWave(room, 3);
  const sent = [];
  const client = { sessionId: "p1", send: (type, payload) => sent.push({ type, payload }) };
  const player = room.state.players.get("p1");
  Object.assign(player, { gold: 10_000, shopOffers: [], shopRerolls: 0 });
  return { room, client, player, sent };
}

const world = (room) => JSON.stringify({
  day: room.dayClockMs,
  enemies: [...room.enemies.values()].map(({ id, x, y, hp }) => [id, x, y, hp]),
  drones: [...room.drones.values()].map(({ id, x, y, cargo }) => [id, x, y, cargo]),
  queue: room.spawnQueue?.length
});

const run = (room, ticks) => { for (let index = 0; index < ticks; index += 1) room.runTick(16); };

test("sandık açıkken dünya ve oyun saati duruyor, kapanınca sürüyor", () => {
  const { room, client, player } = setup();
  run(room, 60);
  const moving = world(room);
  run(room, 60);
  assert.notEqual(world(room), moving, "düzenek: dünya zaten durgun");

  room.openChest(client, { hold: true });
  assert.equal(player.gold, 10_000 - getChestPrice(room.wave));
  assert.equal(player.shopOffers.length, 3, "sandık düğmeyle açılmadı");
  const before = world(room);
  const clock = room.runtime.now();
  run(room, 60);
  assert.equal(world(room), before, "donmuş oyunda dünya oynadı");
  assert.equal(room.runtime.now(), clock);
  assert.equal(room.getSnapshot().frozen, true);

  room.closeChest(client);
  assert.deepEqual(player.shopOffers, [], "kapanan sandığın eşyası kaldı");
  assert.equal(room.getSnapshot().frozen, undefined);
  run(room, 60);
  assert.notEqual(world(room), before, "sandık kapandı ama oyun yürümedi");
});

test("donmuş oyunda satın alma ve yeni sandık işliyor; beceri ve elle eşya harcanmıyor", () => {
  const { room, client, player, sent } = setup();
  room.openChest(client, { hold: true });
  const gold = player.gold;
  room.openChest(client, { hold: true });
  assert.equal(player.gold, gold - getChestPrice(room.wave), "panelden yeni sandık açılmadı");
  assert.equal(room.rejectWhilePaused(client, 0), true);
  assert.deepEqual(sent.at(-1), { type: "skill:rejected", payload: { slot: 0, reason: "paused" } });
  room.closeChest(client);
  assert.equal(room.rejectWhilePaused(client, 0), false);
});

test("parası yetmeyen oyun donmuyor; içinde eşya kalmış sandık bedelsiz sürüyor", () => {
  const { room, client, player } = setup();
  player.gold = getChestPrice(room.wave) - 1;
  room.openChest(client, { hold: true });
  assert.ok(!player.chestHold);
  assert.equal(room.chestFrozen, false);
  player.gold = 10_000;
  room.openChest(client);
  const { gold } = player;
  const offers = player.shopOffers;
  room.openChest(client, { hold: true });
  assert.equal(player.gold, gold);
  assert.equal(player.shopOffers, offers);
  assert.equal(room.chestFrozen, true);
});

test("eski istemci (`hold` yok) ve takım maçı oyunu durdurmuyor", () => {
  const legacy = setup();
  legacy.room.openChest(legacy.client);
  assert.equal(legacy.room.chestFrozen, false);
  const team = setup({ solo: false });
  team.room.openChest(team.client, { hold: true });
  assert.equal(team.player.shopOffers.length, 3);
  assert.equal(team.room.chestFrozen, false);
});

test("takımda sandığı açıkken kopan oyuncu dönünce bedelsiz sürdürüyor", async () => {
  const { room, client, player } = setup({ solo: false });
  room.allowReconnection = async () => { throw new Error("dönmedi"); };
  room.openChest(client, { hold: true });
  const { gold, shopOffers } = player;
  await room.onLeave(client, false);
  room.openChest(client, { hold: true });
  assert.equal(player.gold, gold, "ikinci kez para kesildi");
  assert.equal(player.shopOffers, shopOffers);
});

test("maç bitince donma kalkıyor", () => {
  const { room, client } = setup();
  room.openChest(client, { hold: true });
  room.matchResult = { outcome: "defeat" };
  room.syncChestFreeze();
  assert.equal(room.chestFrozen, false);
});

test("oyun saati duraklama kadar geride kalıyor, duvar saati durmuyor; odalar ayrı", (t) => {
  let wall = 1_000_000;
  t.mock.method(Date, "now", () => wall);
  const runtime = new LiveRoomRuntime();
  const other = new LiveRoomRuntime();
  assert.equal(runtime.now(), wall);
  runtime.setPaused(true);
  wall += 5_000;
  runtime.setPaused(true);
  assert.equal(runtime.now(), 1_000_000);
  assert.equal(runtime.wall(), wall);
  assert.equal(other.now(), wall, "bir odanın duraklaması ötekine geçti");
  runtime.setPaused(false);
  runtime.setPaused(false);
  assert.equal(runtime.now(), 1_000_000);
  wall += 300;
  assert.equal(runtime.now(), 1_000_300);
  runtime.setPaused(true);
  wall += 700;
  runtime.setPaused(false);
  assert.equal(runtime.now(), 1_000_300, "ikinci duraklama birikmedi");
});

test("tohumlu saat de duruyor ve kayda duvar saati gidiyor", () => {
  const runtime = new SeededRoomRuntime(1);
  runtime.beginScope("msg", "p1");
  runtime.setPaused(true);
  const at = runtime.now();
  const recorded = runtime.beginScope("msg", "p1");
  assert.equal(recorded, runtime.wall());
  assert.equal(runtime.now(), at);
});

test("oynatma saati donma anına atlamadan varıyor, bekliyor, sürünce geriye sarmıyor", () => {
  const clock = new SnapshotPlaybackClock(500);
  clock.observe(100_000, 0);
  clock.observe(100_400, 400);
  let previous = clock.getTargetServerTime(400);
  assert.equal(previous, 99_900);
  clock.hold(100_400);
  const walk = (from, to) => {
    for (let now = from; now < to; now += 16) {
      const target = clock.getTargetServerTime(now);
      assert.ok(target >= previous && target - previous <= 20, `sıçrama: ${target - previous}`);
      previous = target;
    }
  };
  walk(400, 3_000);
  assert.equal(previous, 100_400, "donma anında beklemiyor");
  assert.equal(clock.getServerTimeAt(3_000), 100_400);
  // 60 sn sonra sürüyor: sunucu saati yalnızca 33 ms ilerledi.
  clock.observe(100_433, 60_000);
  walk(60_000, 62_000);
  assert.ok(previous > 101_800, "oynatma yeniden yürümedi");
});

test("donmuş oyuna yeni bağlanan sayfa hemen çiziyor", () => {
  const clock = new SnapshotPlaybackClock(500);
  assert.equal(clock.isReady(), false);
  clock.hold(100_400);
  assert.equal(clock.isReady(), true);
  assert.equal(clock.getTargetServerTime(10), 100_400);
});

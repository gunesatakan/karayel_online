/**
 * Panel açıkken duran oyunun saatleri: sunucunun oyun saati ve istemcinin
 * oynatma saati kaldığı yerden sürüyor (panelin kendisi: panel-hold).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { SnapshotPlaybackClock } from "../packages/shared/dist/index.js";
import { LiveRoomRuntime, SeededRoomRuntime } from "../apps/server/dist/debug/room-runtime.js";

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

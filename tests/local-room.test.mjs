/**
 * Telefon paketi (APK): oyun mantigi cihazda (apps/web/src/local/).
 *
 * Sahibin istegi: oyun telefonda sunucusuz, tek kisilik calissin. `MatchRoom`
 * bir Web Worker'da kuruluyor; sunucunun `colyseus` ve Node modulleri
 * taklitlere yonleniyor (`apps/web/local-room-aliases.mjs`). Kilitlenen:
 * - oda tarayici kurallariyla paketleniyor: Node modulu, sunucu acilisi ya da
 *   telemetri sizmiyor;
 * - tek kisilik mac cihazda bastan sona oynaniyor (zaman elle suruluyor);
 * - istemci taklidi katilmadan once gelen mesajlari dinleyiciler kurulana
 *   kadar sirasiyla bekletiyor, cikista odayi kapatip worker'i sonlandiriyor;
 * - web derlemesi (Vercel, itch.io, Bounty Board) yerel koda dokunmuyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { localRoomDefine, localRoomEsbuildAliases } from "../apps/web/local-room-aliases.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = (path) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");

// Worker'in paketlendigi gibi: tarayici platformu, ayni takma adlar.
const bundle = await build({
  entryPoints: [join(root, "tests/fixtures/local-room-entry.ts")],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  write: false,
  logLevel: "silent",
  metafile: true,
  alias: localRoomEsbuildAliases,
  define: localRoomDefine
});
const bundleDir = mkdtempSync(join(tmpdir(), "karayel-local-room-"));
process.once("exit", () => rmSync(bundleDir, { recursive: true, force: true }));
const bundleFile = join(bundleDir, "local-room.mjs");
writeFileSync(bundleFile, bundle.outputFiles[0].text, "utf8");
const local = await import(pathToFileURL(bundleFile).href);

/** Elle surulen saat: oda `Date.now` ve simulasyon zamanlayicisini okuyor. */
function manualClock() {
  let now = 1_800_000_000_000;
  const callbacks = new Map();
  let nextHandle = 1;
  const start = now;
  const originalNow = Date.now;
  const originalPerformanceNow = performance.now;
  // Oda yayin araligini `performance.now` ile, oyun zamanini `Date.now` ile olcuyor.
  Date.now = () => now;
  performance.now = () => now - start;
  local.roomScheduler.now = () => now;
  local.roomScheduler.setInterval = (callback) => { const handle = nextHandle++; callbacks.set(handle, callback); return handle; };
  local.roomScheduler.clearInterval = (handle) => callbacks.delete(handle);
  return {
    advance(ms, step = 50) {
      for (let elapsed = 0; elapsed < ms; elapsed += step) {
        now += step;
        for (const callback of [...callbacks.values()]) callback();
      }
    },
    get running() { return callbacks.size; },
    restore() { Date.now = originalNow; performance.now = originalPerformanceNow; }
  };
}

function hostWithLog() {
  const posted = [];
  const host = local.createLocalRoomHost(() => new local.MatchRoom(), (message) => posted.push(message));
  const types = () => posted.filter((message) => message.kind === "message").map((message) => message.type);
  return { host, posted, types };
}

const SOLO = { playerName: "Test", characterId: "warrior", autoStart: true, stage: 1, ownerSecret: "sir", wireDelta: true };

test("oda tarayıcı kurallarıyla paketleniyor: Node modülü, sunucu açılışı ve telemetri sızmıyor", () => {
  const inputs = Object.keys(bundle.metafile.inputs);
  const packages = new Set(inputs.filter((path) => path.includes("node_modules/")).map((path) => {
    const rest = path.split("node_modules/").pop();
    return rest.startsWith("@") ? rest.split("/").slice(0, 2).join("/") : rest.split("/")[0];
  }));
  assert.deepEqual([...packages], ["@colyseus/schema"]);
  assert.ok(inputs.some((path) => path.endsWith("apps/server/src/rooms/MatchRoom.ts")), "oda paketlenmedi");
  for (const forbidden of ["apps/server/src/index.ts", "apps/server/src/telemetry.ts"]) {
    assert.ok(!inputs.some((path) => path.endsWith(forbidden)), `${forbidden} pakete girdi`);
  }
  assert.ok(inputs.some((path) => path.endsWith("apps/web/src/local/shims/colyseus.ts")), "colyseus taklidi kullanilmadi");
});

test("tek kişilik maç cihazda baştan oynanıyor: katılım, ilk durum, dalga ve kendi isteğiyle çıkış", async () => {
  const clock = manualClock();
  try {
    const { host, posted, types } = hostWithLog();
    await host.handle({ kind: "create", options: SOLO });
    const joinedAt = posted.findIndex((message) => message.kind === "joined");
    assert.ok(joinedAt > 0, "katilim bildirilmedi");
    assert.deepEqual(posted[joinedAt], { kind: "joined", roomId: local.LOCAL_ROOM_ID, sessionId: local.LOCAL_SESSION_ID });
    // Colyseus sirasi: `onJoin` sirasinda giden harita "katildin"dan once.
    assert.ok(posted.slice(0, joinedAt).some((message) => message.type === "match:map"));
    const room = host.room;
    assert.equal(room.soloRoom, true);
    assert.equal(clock.running, 1, "simulasyon baslamadi");

    await host.handle({ kind: "send", type: "snapshot:requestFull" });
    clock.advance(200);
    assert.ok(types().includes("snapshot:full"), "ilk tam durum gelmedi");

    const nexus = () => room.getSnapshot().team.health;
    const health = nexus();
    await host.handle({ kind: "send", type: "wave:continue" });
    let enemiesSeen = 0;
    for (let second = 0; second < 120 && nexus() >= health; second += 1) {
      clock.advance(1000);
      enemiesSeen = Math.max(enemiesSeen, room.enemies.size);
    }
    assert.ok(enemiesSeen > 0, "dusman dogmadi");
    assert.ok(nexus() < health, "kulesiz macta nexus hasar almadi");
    // Dalga saha temizlenmeden bitmiyor; ikinci yarisi ise beklemeden geliyor.
    assert.ok(room.waveStep > 1, "akis cihazda ilerlemedi");
    room.enemies.clear();
    room.waveSpawned = room.waveTarget;
    room.waveStep = 2;
    clock.advance(5000);
    assert.equal(room.wave, 2, "dalga cihazda kapanmadi");
    assert.equal(room.setupPhase, true);
    assert.equal(room.getSnapshot().players[0].cardDraft.offers.length, 3, "molada kart eli gelmedi");
    assert.ok(types().filter((type) => type === "snapshot").length > 50, "anlik goruntu akmadi");

    await host.handle({ kind: "leave", consented: true });
    assert.deepEqual(posted.at(-1), { kind: "closed", code: local.LOCAL_CONSENTED_CLOSE_CODE });
    assert.equal(clock.running, 0, "cikistan sonra simulasyon suruyor");
    const count = posted.length;
    clock.advance(1000);
    await host.handle({ kind: "send", type: "snapshot:requestFull" });
    assert.equal(posted.length, count, "kapanmis oda mesaj yolladi");
  } finally {
    clock.restore();
  }
});

test("oda kendini kapatınca istemciye 'oda kapandı' gidiyor", async () => {
  const clock = manualClock();
  try {
    const { host, posted } = hostWithLog();
    await host.handle({ kind: "create", options: SOLO });
    await host.room.disconnect();
    assert.deepEqual(posted.at(-1), { kind: "closed", code: 4002 });
    assert.equal(clock.running, 0);
  } finally {
    clock.restore();
  }
});

const { LocalClient } = await importWebModule("apps/web/src/local/local-client.ts");

function fakeWorker() {
  const sent = [];
  const worker = {
    sent,
    terminated: false,
    onmessage: null,
    onerror: null,
    postMessage(message) { sent.push(message); },
    terminate() { worker.terminated = true; },
    emit(data) { worker.onmessage?.({ data }); }
  };
  return worker;
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 5));

test("istemci taklidi: katılım öncesi mesajlar dinleyiciler kurulduktan sonra sırasıyla", async () => {
  const worker = fakeWorker();
  const client = new LocalClient(() => worker);
  const pending = client.create("match", { autoStart: true, stage: 2 });
  assert.deepEqual(worker.sent, [{ kind: "create", options: { autoStart: true, stage: 2 } }]);
  worker.emit({ kind: "message", type: "match:map", message: { id: 1 } });
  worker.emit({ kind: "joined", roomId: "local", sessionId: "local-player" });
  // Katilimdan hemen sonra, dinleyiciler kurulmadan gelen ilk durum da beklemeli.
  worker.emit({ kind: "message", type: "snapshot", message: { n: 1 } });
  const room = await pending;
  const seen = [];
  room.onMessage("match:map", (message) => seen.push(["map", message.id]));
  room.onMessage("snapshot", (message) => seen.push(["snapshot", message.n]));
  assert.deepEqual(seen, [], "dinleyici kurulmadan teslim edildi");
  await nextTask();
  worker.emit({ kind: "message", type: "snapshot", message: { n: 2 } });
  assert.deepEqual(seen, [["map", 1], ["snapshot", 1], ["snapshot", 2]]);
  assert.equal(room.roomId, "local");
  assert.equal(room.sessionId, "local-player");
  assert.equal(room.reconnectionToken, "", "yeniden baglanma kaydi yazilmamali");

  room.send("wave:continue", { a: 1 });
  assert.deepEqual(worker.sent.at(-1), { kind: "send", type: "wave:continue", message: { a: 1 } });

  const left = [];
  room.onLeave((code) => left.push(code));
  const leaving = room.leave(true);
  assert.deepEqual(worker.sent.at(-1), { kind: "leave", consented: true });
  worker.emit({ kind: "closed", code: 4000 });
  assert.equal(await leaving, 4000);
  assert.deepEqual(left, [4000]);
  assert.equal(worker.terminated, true);
  room.send("ping");
  assert.deepEqual(worker.sent.at(-1), { kind: "leave", consented: true }, "kapanmis odaya mesaj gitti");
});

test("istemci taklidi: kurulamayan oda reddediliyor; çevrimiçi yollar kapalı", async () => {
  const worker = fakeWorker();
  const pending = new LocalClient(() => worker).create("match", {});
  worker.emit({ kind: "error", message: "kurulamadi" });
  await assert.rejects(pending, /kurulamadi/);
  const client = new LocalClient(() => fakeWorker());
  await assert.rejects(client.joinById("x", {}), /local mode/);
  await assert.rejects(client.reconnect("token"), /local mode/);
  assert.deepEqual(await client.getAvailableRooms(), []);
});

test("web derlemesi yerel koda dokunmuyor; yerel giriş kipi oyundan önce açıyor", () => {
  // Web girisi yerel modulleri cekmiyor: worker ve oda yalnizca yerel derlemede.
  const boot = source("apps/web/src/boot.ts");
  assert.ok(!/local\//.test(boot), "web girisi yerel kodu ice aktariyor");
  const bootLocal = source("apps/web/src/local/boot-local.ts");
  assert.ok(bootLocal.indexOf("enableLocalMode(createLocalClient());") < bootLocal.indexOf('void import("../main");'), "kip oyundan sonra aciliyor");
  // Takma adlar ve giris donusumu yalnizca `--mode offline`da.
  const vite = source("apps/web/vite.config.ts");
  assert.match(vite, /const local = mode === "offline";/);
  assert.match(vite, /\.\.\.\(local \? localRoomAliases : \[\]\)/);
  assert.match(vite, /plugins: local \? \[localEntryHtml\(\)\] : \[\]/);
  // Oyun kodu yerel kipte sunucuya gitmiyor.
  assert.match(source("apps/web/src/online-session.ts"), /const local = getLocalClient\(\);\n  if \(local\) return local;/);
  const scene = source("apps/web/src/scenes/GameScene.ts");
  const health = scene.slice(scene.indexOf("  private async checkServerHealth() {"));
  assert.ok(health.indexOf("if (isLocalMode()) return;") < health.indexOf("fetch(healthUrl"), "saglik kontrolu yerelde de sunucuya gidiyor");
  assert.match(source("apps/web/src/main.ts"), /if \(!isLocalMode\(\)\) startTelemetry\(game\);/);
  assert.match(source("apps/web/src/menu-ui.ts"), /\$\{isLocalMode\(\) \? "" : `<button class="command command--ghost" data-view="online">\$\{t\("menu\.home\.online"\)\}<\/button>`\}/);
});

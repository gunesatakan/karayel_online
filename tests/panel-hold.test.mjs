/**
 * Panel açıkken oyun duruyor (sahibin isteği, 2026-12-27): herhangi bir panel,
 * kule izdüşümü ve işçi yeri seçimi; bitince kendiliğinden sürüyor.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createRoom } from "./helpers/match-room-harness.mjs";
import { startWave } from "./helpers/flow.mjs";
import { importWebModule } from "./helpers/web-module.mjs";

const { PanelHoldSync, PANEL_HOLD_RETRY_MS } = await importWebModule("apps/web/src/panel-hold.ts");

function setup({ solo = true, character = "warrior" } = {}) {
  const room = createRoom(character);
  room.broadcast = () => {};
  room.soloRoom = solo;
  room.gameStarted = true;
  startWave(room, 3);
  const sent = [];
  const client = { sessionId: "p1", send: (type, payload) => sent.push({ type, payload }) };
  const player = room.state.players.get("p1");
  Object.assign(player, { connected: true, gold: 10_000, shopOffers: [], shopRerolls: 0 });
  return { room, client, player, sent };
}

const world = (room) => JSON.stringify([room.dayClockMs, [...room.enemies.values()].map(({ id, x, y }) => [id, x, y])]);
const run = (room, ticks) => { for (let index = 0; index < ticks; index += 1) room.runTick(16); };

test("panel açılınca dünya ve saat duruyor, kapanınca kaldığı yerden sürüyor", () => {
  const { room, client } = setup();
  run(room, 60);
  assert.equal(room.getSnapshot().panelHold, false);
  room.holdForPanel(client, true);
  const before = world(room);
  const clock = room.runtime.now();
  run(room, 60);
  assert.equal(world(room), before);
  assert.equal(room.runtime.now(), clock);
  const snapshot = room.getSnapshot();
  assert.equal(snapshot.frozen, true);
  assert.equal(snapshot.panelHold, true);
  room.holdForPanel(client, false);
  assert.equal(room.getSnapshot().frozen, undefined);
  run(room, 60);
  assert.notEqual(world(room), before);
});

test("sandık ve panel birlikte: ikisi de kapanmadan oyun sürmüyor", () => {
  const { room, client } = setup();
  room.openChest(client, { hold: true });
  room.holdForPanel(client, true);
  room.closeChest(client);
  assert.equal(room.gameFrozen, true);
  room.openChest(client, { hold: true });
  room.holdForPanel(client, false);
  assert.equal(room.gameFrozen, true);
  room.closeChest(client);
  assert.equal(room.gameFrozen, false);
});

const released = (sent) => sent.filter(({ type }) => type === "panel:released").length;

for (const character of ["warrior", "zeynep"]) {
  test(`panelden kullanılan ulti ve beceri oyunu sürdürüyor, kuyrukta beklemiyor (${character})`, () => {
    const { room, client, player, sent } = setup({ character });
    run(room, 60);
    room.holdForPanel(client, true);
    player.ultimateCharge = 100;
    room.commandUltimate(client, character === "zeynep" ? { column: 3 } : { mode: "attack" });
    assert.equal(player.ultimateCharge, 0);
    assert.equal(room.gameFrozen, false);
    assert.equal(released(sent), 1, "istemciye panelleri kapat denmedi");
    run(room, 300);
    assert.equal(room.operatorBodies.get("p1").tasks.length, 0, "ulti kuyrukta kaldı");
    room.holdForPanel(client, true);
    player.reputation = 0;
    if (character === "zeynep") {
      room.commandSkill(client, { slot: 0, commandTier: "small" });
      assert.equal(room.gameFrozen, true, "itibarı yetmeyen komut paneli kapattı");
      player.reputation = 100;
    }
    room.commandSkill(client, { slot: 0, x: 200, y: 200, commandTier: "small" });
    assert.ok(room.getSkillCooldown(player, 0) > 0);
    assert.equal(room.gameFrozen, false);
    assert.equal(released(sent), 2);
  });
}

test("kabul edilmeyen beceri ve ulti paneli kapatmıyor, oyun duruyor kalıyor", () => {
  const { room, client, player, sent } = setup();
  room.holdForPanel(client, true);
  player.ultimateCharge = 40;
  room.commandUltimate(client, { mode: "attack" });
  room.commandSkill(client, { slot: 2, enemyId: "yok" });
  assert.equal(room.gameFrozen, true);
  assert.equal(released(sent), 0);
});

test("açık sandıkta beceri reddediliyor", () => {
  const { room, client } = setup();
  room.openChest(client, { hold: true });
  room.holdForPanel(client, true);
  assert.equal(room.rejectWhilePaused(client, 0), true);
  assert.equal(room.gameFrozen, true);
});

test("kurulumda açılan panel sonraki dalgaya sarkmıyor", () => {
  const { room, client, player } = setup();
  room.holdForPanel(client, true);
  room.beginSetupBreak();
  assert.equal(player.panelHold, false);
  room.holdForPanel(client, true);
  assert.equal(player.panelHold, false);
});

test("takımda, kurulumda, öğreticide ve maç bitince panel oyunu durdurmuyor", () => {
  const team = setup({ solo: false });
  team.room.holdForPanel(team.client, true);
  assert.equal(team.room.gameFrozen, false);
  assert.ok(!("panelHold" in team.room.getSnapshot()));
  for (const field of ["setupPhase", "tutorialMode", "matchResult"]) {
    const { room, client } = setup();
    room.holdForPanel(client, true);
    room[field] = field === "matchResult" ? { outcome: "defeat" } : true;
    room.syncFreeze();
    assert.equal(room.gameFrozen, false, field);
  }
});

test("istemci yalnız fark varken haber veriyor, kaybolan isteği yineliyor", () => {
  const sync = new PanelHoldSync();
  assert.equal(sync.next(false, false, 0), undefined);
  assert.equal(sync.next(true, false, 10), true);
  assert.equal(sync.next(true, false, 50), undefined, "yanıt yoldayken yinelendi");
  assert.equal(sync.next(false, true, 90), false, "kapanma beklemeden gitmedi");
  assert.equal(sync.next(false, false, 200), undefined);
  assert.equal(sync.next(false, true, 90 + PANEL_HOLD_RETRY_MS), false, "takılı kalan durma çözülmedi");
  assert.equal(sync.next(true, true, 5_000), undefined);
  assert.equal(sync.next(true, false, 6_000), true, "beceriyle süren oyun açık panelde yeniden durmadı");
  assert.equal(new PanelHoldSync().next(true, undefined, 0), undefined, "desteklemeyen sunucuya mesaj gitti");
});

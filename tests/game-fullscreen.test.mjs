import assert from "node:assert/strict";
import test from "node:test";
import { importWebModule } from "./helpers/web-module.mjs";

const { fullscreenState, toggleGameFullscreen } = await importWebModule("apps/web/src/game-fullscreen.ts");

test("Manual fullscreen can be entered again after external exit or a rejected request", async () => {
  let attempts = 0;
  const doc = {
    fullscreenElement: null,
    documentElement: {
      async requestFullscreen() {
        if (++attempts === 1) throw new Error("denied");
        doc.fullscreenElement = this;
      }
    },
    async exitFullscreen() { this.fullscreenElement = null; }
  };
  await assert.rejects(toggleGameFullscreen(doc), /denied/);
  assert.equal(fullscreenState(doc), "enter");
  await toggleGameFullscreen(doc);
  assert.equal(doc.fullscreenElement, doc.documentElement);
  assert.equal(fullscreenState(doc), "exit");
  doc.fullscreenElement = null; // Browser or OS exited outside the game.
  await toggleGameFullscreen(doc);
  assert.equal(doc.fullscreenElement, doc.documentElement);
  await toggleGameFullscreen(doc);
  assert.equal(fullscreenState(doc), "enter");
  assert.equal(attempts, 3);
});

test("Unsupported or restricted pages do not attempt fullscreen", async () => {
  const doc = { fullscreenEnabled: false, documentElement: { requestFullscreen: () => assert.fail() } };
  assert.equal(fullscreenState(doc), "unavailable");
  await toggleGameFullscreen(doc);
  assert.equal(fullscreenState({ documentElement: {} }), "unavailable");
});

test("WebKit fullscreen state follows the document even when requests return no promise", async () => {
  const doc = {
    documentElement: { webkitRequestFullscreen() { doc.webkitFullscreenElement = this; } },
    webkitExitFullscreen() { this.webkitFullscreenElement = null; }
  };
  await toggleGameFullscreen(doc);
  assert.equal(fullscreenState(doc), "exit");
  await toggleGameFullscreen(doc);
  assert.equal(fullscreenState(doc), "enter");
});

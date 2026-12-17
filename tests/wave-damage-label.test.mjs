import test from "node:test";
import assert from "node:assert/strict";
import { importWebModule } from "./helpers/web-module.mjs";

const { waveLeader, waveDamageRank, WaveDamageLabel } = await importWebModule("apps/web/src/vfx/wave-damage.ts");

test("Wave damage ranks use only positive damage and select a stable winner across owners", () => {
  const scores = [0, undefined, 59, 60, 100, 100].map((lastWaveDamage, i) =>
    ({ id: String(i), lastWaveDamage, ownerId: i % 2, damageDealt: 1000 - i }));
  assert.equal(waveLeader(scores.slice(0, 2)), undefined);
  const leader = waveLeader(scores);
  assert.equal(leader.id, "4");
  assert.equal(waveLeader([...scores].reverse()), leader);
  assert.deepEqual(scores.map(tower => waveDamageRank(tower, leader)),
    [undefined, undefined, "normal", "high", "leader", "high"]);
});

test("Labels rise once, reuse the same crown, and respect reduced motion", () => {
  function node() {
    const self = new Proxy({ width: 72 }, { get(o, name) {
      if (name in o) return o[name];
      return (v) => {
        if (name.startsWith("set")) o[name.slice(3).toLowerCase()] = v;
        return self;
      };
    } });
    return self;
  }
  const root = node(), text = node(), crowns = [], tweens = [];
  const scene = {
    add: {
      text: () => text, container: () => root,
      graphics: () => { const crown = node(); crowns.push(crown); return crown; }
    },
    tweens: {
      add: t => tweens.push(t), isTweening: () => tweens.length > 0,
      killTweensOf: target => { assert.equal(target, root); tweens.length = 0; }
    }
  };
  const label = new WaveDamageLabel(scene);
  label.show(50, 50, 34, "131", "normal", false);
  const normal = text.color;
  assert.ok(tweens[0].y < root.y);
  label.show(50, 50, 34, "131", "normal", false);
  assert.equal(tweens.length, 1);
  label.hide();
  assert.equal(root.visible, false);
  label.show(50, 50, 34, "255", "leader", true);
  const winner = text.color;
  assert.equal(root.alpha, 1);
  assert.equal(tweens.length, 0);
  assert.equal(crowns[0].visible, true);
  label.show(50, 50, 34, "255", "leader", true, true);
  assert.equal(crowns.length, 1);
  assert.ok(crowns[0].angle > 0);
  label.show(50, 50, 34, "220", "high", true);
  assert.equal(crowns[0].visible, false);
  assert.equal(new Set([normal, winner, text.color]).size, 3);
  label.destroy();
});

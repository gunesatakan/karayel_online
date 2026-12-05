/**
 * Kaynak dugumleri arenanin buyuklugu kadar takim (takim basina 7 dugum).
 *
 * Dusman sayisi arena buyukluguyle dogrusal (`getArenaWaveEnemyCount`);
 * dugumler eskiden her olcekte yediydi. Ilk takim eski kimlikleri tasiyor.
 * Haritalar 2026-12-05'te iki katina cikti (`ARENA_SCALES`): 1x 16x24 ve iki
 * takim (14 dugum), 2x 24x36 ve dort takim (28 dugum); eski 3x ve 4x 2x'e iniyor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { MAP_RESOURCE_NODES, createResourceLayoutRandom, getArenaDimensions, getArenaSize, getFixedResourceLayout, getMapResourceNodes, placeResourceNodes, validateResourceLayout } from "../packages/shared/dist/index.js";
import { createRoom } from "./helpers/match-room-harness.mjs";

/** Olcege gore arena olcusu ve dugum takimi sayisi; eski 3x ve 4x 2x'in aynisi. */
const ARENAS = {
  1: { cols: 16, rows: 24, sets: 2 },
  2: { cols: 24, rows: 36, sets: 4 },
  3: { cols: 24, rows: 36, sets: 4 },
  4: { cols: 24, rows: 36, sets: 4 }
};

const tag = (node) => `${node.id}:${node.kind}`;

test("her olcekte her turden arena buyuklugu kadar dugum; ilk takim eski kimlikler", () => {
  for (const scale of [1, 2, 3, 4]) {
    const { cols, rows, sets } = ARENAS[scale];
    assert.deepEqual(getArenaDimensions(scale), { cols, rows }, `${scale}. olcek arenasi`);
    assert.equal(getArenaSize(scale), sets, `${scale}. olcek buyuklugu`);
    const nodes = getMapResourceNodes(scale);
    assert.equal(nodes.length, MAP_RESOURCE_NODES.length * sets);
    assert.equal(new Set(nodes.map((node) => node.id)).size, nodes.length, "kimlik tekrari");
    assert.deepEqual(nodes.slice(0, MAP_RESOURCE_NODES.length), [...MAP_RESOURCE_NODES]);
    for (const kind of new Set(MAP_RESOURCE_NODES.map((node) => node.kind))) {
      const base = MAP_RESOURCE_NODES.filter((node) => node.kind === kind).length;
      assert.equal(nodes.filter((node) => node.kind === kind).length, base * sets, `${scale}. olcek ${kind}`);
    }
  }
  assert.equal(getMapResourceNodes(1).length, 14);
  assert.equal(getMapResourceNodes(2).length, 28);
  // Eski 3x ve 4x: 2x'in dugumleri.
  assert.deepEqual(getMapResourceNodes(3), getMapResourceNodes(2));
  assert.deepEqual(getMapResourceNodes(4), getMapResourceNodes(2));
  // Sonraki takimlar numarayi suruyor; 2x'in ilk iki takimi 1x'in aynisi.
  const second = ["crystal-4:energy", "crystal-5:energy", "crystal-6:energy", "ammo-source-4:gunpowder", "ammo-source-5:mystic", "ammo-source-6:plasma", "iron-2:iron"];
  assert.deepEqual(getMapResourceNodes(1).slice(7).map(tag), second);
  assert.deepEqual(getMapResourceNodes(2).slice(7).map(tag), [
    ...second,
    "crystal-7:energy", "crystal-8:energy", "crystal-9:energy", "ammo-source-7:gunpowder", "ammo-source-8:mystic", "ammo-source-9:plasma", "iron-3:iron",
    "crystal-10:energy", "crystal-11:energy", "crystal-12:energy", "ammo-source-10:gunpowder", "ammo-source-11:mystic", "ammo-source-12:plasma", "iron-4:iron"
  ]);
});

test("her olcekte dugumler kurallara uyarak yerlesiyor; sabit yerlesim de hepsini kapsiyor", () => {
  for (const scale of [1, 2]) {
    const { cols, rows } = ARENAS[scale];
    const nodes = getMapResourceNodes(scale);
    for (const seed of [1, 7, 99]) {
      const result = placeResourceNodes({ cols, rows, nodes, random: createResourceLayoutRandom(seed) });
      assert.equal(result.source, "random");
      assert.equal(Object.keys(result.cells).length, nodes.length);
      assert.deepEqual(validateResourceLayout({ cols, rows, nodes }, result.cells), []);
    }
    const fixed = getFixedResourceLayout(cols, rows, nodes);
    const keys = new Set(Object.values(fixed).map((cell) => `${cell.col}:${cell.row}`));
    assert.equal(keys.size, nodes.length, "sabit yerlesimde ust uste dugum");
  }
});

test("oda arena buyuklugu kadar kristal ve hammadde yatagi yayinliyor", () => {
  // [olcek, kristal, hammadde yatagi, muhimmat hammaddesi]; eski 3x 2x'in arenasini kuruyor.
  for (const [scale, crystals, materials, ammo] of [[1, 6, 8, 6], [2, 12, 16, 12], [3, 12, 16, 12]]) {
    const room = createRoom("warrior");
    room.mapScale = scale;
    room.configureArenaForScale();
    room.rollResourceLayout();
    assert.deepEqual([room.activeMap.cols, room.activeMap.rows], [ARENAS[scale].cols, ARENAS[scale].rows]);
    assert.equal(room.getCrystalNodes().length, crystals, `${scale}x kristal`);
    assert.equal(room.getMaterialNodes().length, materials, `${scale}x hammadde`);
    assert.equal(room.getAmmoNodes().length, ammo, `${scale}x muhimmat`);
    const points = new Set([...room.getCrystalNodes(), ...room.getMaterialNodes()].map((node) => `${node.x}:${node.y}`));
    assert.equal(points.size, crystals + materials, `${scale}x: iki dugum ayni yerde`);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { applyEnemyMark, getMarkDamageMultiplier } from "../packages/shared/dist/index.js";
import { createRoom } from "./helpers/match-room-harness.mjs";

test("yeni işaret eski işareti tamamen değiştirir", () => {
  const tracking = { id: "tracking", add: 0.4, expiresAt: 2000 };
  const underworld = applyEnemyMark(tracking, { id: "underworld", add: 0.2, expiresAt: 3000 });
  assert.deepEqual(underworld, { id: "underworld", add: 0.2, expiresAt: 3000 });
});

test("işaret ve kart bonusu toplamsaldır ve +%100 tavanına uyar", () => {
  const mods = [
    { source: "card:a", scope: "player", stat: "markAmplification", add: 0.6 },
    { source: "card:b", scope: "player", stat: "markAmplification", add: 0.6 }
  ];
  assert.equal(getMarkDamageMultiplier({ id: "tracking", add: 0.4, expiresAt: 2000 }, mods, 1000), 2);
  assert.equal(getMarkDamageMultiplier({ id: "tracking", add: 0.4, expiresAt: 500 }, [], 1000), 1);
});

/**
 * Isaret bonusu veren kart (Isaretleme Agi) kalkti; kural duruyor. Bir donem
 * isaret yokken de her vurusa x1.15 veriyordu, yalnizca etkin isarette islemeli.
 */
const ISARET_BONUSU = [{ source: "card:test", scope: "player", stat: "markAmplification", add: 0.15 }];

test("kart bonusu işaretsiz düşmana işlemez, işaretli düşmana işler", () => {
  const mods = ISARET_BONUSU;
  assert.equal(getMarkDamageMultiplier(undefined, mods, 1000), 1);
  assert.equal(getMarkDamageMultiplier({ id: "", add: 0, expiresAt: 0 }, mods, 1000), 1);
  assert.equal(getMarkDamageMultiplier({ id: "tracking", add: 0.2, expiresAt: 500 }, mods, 1000), 1, "suresi dolmus isaret");
  assert.ok(Math.abs(getMarkDamageMultiplier({ id: "guidance", add: 0, expiresAt: 2000 }, mods, 1000) - 1.15) < 1e-9);
  assert.ok(Math.abs(getMarkDamageMultiplier({ id: "tracking", add: 0.2, expiresAt: 2000 }, mods, 1000) - 1.35) < 1e-9);
});

/** Gercek hasar yolu: kulesiz vurus, kritik ve kule bonuslari devre disi. */
/** Tohumlu rastgele: cekilis sikligini olcen test her calismada ayni sonucu versin. */
test("takımın işaret kaynağı sunucuda bulunur", () => {
  assert.equal(createRoom("zeynep").canTeamMarkEnemies(), false);
  assert.equal(createRoom("warrior").canTeamMarkEnemies(), true, "Atakan'in Yonlendirme becerisi isaret koyar");
});

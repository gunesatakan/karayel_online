import assert from "node:assert/strict";
import test from "node:test";
import {
  amplifyWholeDamage,
  calculateDamageTaken,
  getHealthBars,
  takeWholeDamage
} from "../packages/shared/dist/index.js";

const physicalHit = (amount) => ({ amount, damageType: "physical", hitType: "projectile" });

test("kalkan bire bir: vurus once kalkandan, artani candan", () => {
  const kalkanda = calculateDamageTaken(physicalHit(4), { armor: 0, shield: 10 });
  assert.deepEqual([kalkanda.shieldDamage, kalkanda.hpDamage, kalkanda.remainingShield], [4, 0, 6]);
  const kiran = calculateDamageTaken(physicalHit(9), { armor: 0, shield: 2 });
  assert.deepEqual([kiran.shieldDamage, kiran.hpDamage, kiran.totalDamage, kiran.remainingShield], [2, 7, 9, 0]);
  const kalkansiz = calculateDamageTaken(physicalHit(4), { armor: 0, shield: 0 });
  assert.deepEqual([kalkansiz.shieldDamage, kalkansiz.hpDamage], [0, 4]);
});

test("zirh hasardan cikariliyor, en az 1 kaliyor; gercek hasar zirhi asiyor", () => {
  assert.equal(calculateDamageTaken(physicalHit(5), { armor: 2, shield: 0 }).hpDamage, 3);
  assert.equal(calculateDamageTaken(physicalHit(2), { armor: 9, shield: 0 }).hpDamage, 1);
  assert.equal(calculateDamageTaken(physicalHit(5), { armor: -1, shield: 0 }).hpDamage, 6, "kirilmis zirh fazla hasar veriyor");
  const gercek = calculateDamageTaken({ amount: 4, damageType: "true" }, { armor: 9, shield: 1 });
  assert.deepEqual([gercek.shieldDamage, gercek.hpDamage], [1, 3]);
});

test("hasar tipi: zayifa iki kat, direncliye yari; once tip, sonra zirh", () => {
  assert.equal(calculateDamageTaken(physicalHit(4), { armor: 1, shield: 0, damageResistances: { physical: -1 } }).hpDamage, 7);
  assert.equal(calculateDamageTaken(physicalHit(4), { armor: 1, shield: 0, damageResistances: { physical: 0.5 } }).hpDamage, 1);
  assert.equal(calculateDamageTaken(physicalHit(4), { armor: 0, shield: 0, damageResistances: { physical: 1 } }).hpDamage, 0, "bagisik dusman 1 hasar almamali");
});

test("yuzde paylarinin kusurati birikiyor: 2 hasar +%25, dort vurusta 10", () => {
  let carry;
  const vuruslar = [];
  for (let index = 0; index < 4; index += 1) {
    const hit = takeWholeDamage(2 * 1.25, carry);
    carry = hit.carry;
    vuruslar.push(hit.damage);
  }
  assert.deepEqual(vuruslar, [2, 3, 2, 3]);
  assert.ok(Math.abs(carry) < 1e-9);
  // Tam sayi hasar kusurat uretmiyor (kayan nokta dahil).
  assert.equal(takeWholeDamage(0.1 * 30, 0).damage, 3);
});

test("isaret en az +1 ekliyor; sifir hasar sifir kaliyor", () => {
  assert.equal(amplifyWholeDamage(1, 1.3), 2);
  assert.equal(amplifyWholeDamage(10, 1.3), 13);
  assert.equal(amplifyWholeDamage(5, 1), 5);
  assert.equal(amplifyWholeDamage(0, 1.9), 0);
});

test("99'u asan can cubuk cubuk okunuyor", () => {
  assert.deepEqual(getHealthBars(99), { value: 99, bars: 1 });
  assert.deepEqual(getHealthBars(100), { value: 1, bars: 2 });
  assert.deepEqual(getHealthBars(250), { value: 52, bars: 3 });
});

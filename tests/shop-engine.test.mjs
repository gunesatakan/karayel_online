import assert from "node:assert/strict";
import test from "node:test";
import { drawShopOffers, getShopItemPrice, getShopRerollPrice, isShopItemAvailable, shopCatalog, shopItemAppliesToTower } from "../packages/shared/dist/index.js";

const item = { id: "x", name: "X", description: "+1 test.", category: "power", price: 100, axes: [], scope: { kind: "tagged", hitTypes: ["projectile"] }, repeatable: true, maxStacks: 2, effects: [] };

test("Prices compound from wave two and round up once, including repeats and reroll discounts", () => {
  assert.equal(getShopItemPrice(item, [], undefined, 2), 110);
  assert.equal(getShopItemPrice(item, [], undefined, 3), 121);
  assert.equal(getShopItemPrice(item, ["x"], undefined, 3), 194);
  assert.equal(getShopRerollPrice(0, 2), 44);
  assert.equal(getShopRerollPrice(0, 3), 49);
  assert.equal(getShopRerollPrice(1, 3, 0.8), 59);
  assert.equal(getShopRerollPrice(0, 20), 245);
});

test("shop prices grow additively by purchase count", () => {
  assert.equal(getShopItemPrice(item, []), 100);
  assert.equal(getShopItemPrice(item, ["x"]), 160);
  assert.equal(getShopRerollPrice(0), 40);
  assert.equal(getShopRerollPrice(2), 80);
});

test("catalog contains 129 valid, unique and numeric single-line items", () => {
  assert.equal(shopCatalog.length, 129);
  assert.equal(new Set(shopCatalog.map(({ id }) => id)).size, 129);
  for (const entry of shopCatalog) {
    assert.match(entry.description, /\d/);
    assert.equal(entry.description.includes("\n"), false);
    for (const modifier of entry.effects) assert.equal(modifier.source, `shop:${entry.id}`);
  }
});

for (const expectedId of [
  "sogutucu-kanatlar", "madenci-eldiveni", "seri-cephane-hatti", "isci-botlari",
  "namlu-yatagi", "nisangah", "hafif-muhimmat", "isi-emici", "yanki-odasi",
  "buz-cekirdegi", "zirh-plakasi", "verim-hatti",
  "hedef-kilidi", "avci-protokolu", "nobetci-protokolu", "enkaz-alani", "kristal-rafinerisi",
  "ganimet-avcisi", "seri-atis", "zirhli-govde", "takinti", "atis-kontrol-birimi",
  "derin-dondurma", "sogutma-kanali", "cifte-namlu", "dehset-zirhi"
]) {
  test(`mağaza öğesi ${expectedId} çalıştırılabilir veri taşır`, () => {
    const entry = shopCatalog.find(({ id }) => id === expectedId);
    assert.ok(entry);
    assert.ok(entry.effects.length > 0 || entry.unlocks?.length > 0 || entry.grants !== undefined);
    assert.ok(entry.scope?.kind);
    assert.ok(entry.price >= 0);
  });
}

test("offers contain three unique weighted eligible items", () => {
  const offers = drawShopOffers({ preferredAxes: ["cc"], towers: [], ownedItemIds: [], random: () => 0.5 });
  assert.equal(offers.length, 3);
  assert.equal(new Set(offers.map(({ id }) => id)).size, 3);
});

test("shop availability enforces stack and exclusion rules", () => {
  assert.equal(isShopItemAvailable(item, ["x", "x"]), false);
  assert.equal(isShopItemAvailable({ ...item, id: "atis-haritasi" }, ["av-kayit-defteri"]), false);
});

test("tagged shop scope reuses card tower matching", () => {
  const tower = { axes: ["dps"], hitType: "projectile", damageType: "physical", resourceProvider: undefined, engine: { attack: { shape: "single" }, resources: { ammoType: "bullet" } } };
  assert.equal(shopItemAppliesToTower(item, tower), true);
  assert.equal(shopItemAppliesToTower({ ...item, scope: { kind: "tagged", hitTypes: ["focus"] } }, tower), false);
});

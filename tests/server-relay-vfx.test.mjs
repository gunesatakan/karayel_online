/**
 * Sunucu aktariminin gorseli (sahibin onayi, 8 Aralik 2026): aktarilan atista
 * Sunucu'dan ates eden kuleye (A) ve ortaga (B) giden ince bag cizgileri ile
 * kose ayraclari kisa bir an kalinlasip sertlesiyor. Kayan nokta, veri paketi
 * ya da kod kivilcimi yok: yalnizca ayni cizgilerin kalinligi ve alfasi.
 * Mermi B'nin merkezinden (A'nin kendi mermisi) ve A'nin namlusu teper:
 * sahnenin baglantisi kaynak metinden.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRecorder, importWebModule } from "./helpers/web-module.mjs";

const atakan = await importWebModule("apps/web/src/vfx/atakan-signatures.ts");
const { BeamInterpolator } = await importWebModule("apps/web/src/vfx/beam-renderer.ts");
const { VfxLod } = await importWebModule("apps/web/src/vfx/lod.ts");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const towers = [
  { id: "a", definitionId: "warrior-1", x: 0, y: 0, level: 1 },
  { id: "s", definitionId: "warrior-2", x: 100, y: 0, level: 1, linkedTowerIds: ["a", "b"] },
  { id: "b", definitionId: "warrior-4", x: 200, y: 60, level: 1 }
];

/** Bag yuzeyinin cagrilari; `lineStyle` [ad, kalinlik, renk, alfa]. */
function linkCalls(now, relayAt) {
  const links = createRecorder();
  const lod = new VfxLod();
  lod.force(0);
  const vfx = new atakan.AtakanSignatureVfx(createRecorder(), links, createRecorder(), createRecorder(), { lod });
  if (relayAt !== undefined) vfx.noteServerRelay("s", "a", "b", relayAt);
  vfx.render({ towers, enemies: [], now, scale: 1, cellSize: 28 });
  return links.calls;
}

const styles = (calls) => calls.filter(([name]) => name === "lineStyle");
const shape = (calls) => calls.map(([name, ...args]) => name === "lineStyle" ? name : JSON.stringify([name, ...args]));

test("aktarim gucu: atista 1, kisa surede (220 ms) 0'a iniyor", () => {
  assert.equal(atakan.SERVER_RELAY_FLARE_MS, 220);
  assert.equal(atakan.getServerRelayFlare(0), 1);
  assert.ok(Math.abs(atakan.getServerRelayFlare(110) - 0.25) < 1e-9);
  assert.equal(atakan.getServerRelayFlare(220), 0);
  assert.equal(atakan.getServerRelayFlare(-5), 0);
  assert.equal(atakan.getServerRelayFlare(Number.NaN), 0);
});

test("aktarimda iki bag da kalinlasip sertlesiyor; ayni cizgiler, yeni sekil yok; sure dolunca ince baga donuyor", () => {
  const idle = linkCalls(1000);
  const flaring = linkCalls(1005, 1000);
  const after = linkCalls(1000 + atakan.SERVER_RELAY_FLARE_MS + 5, 1000);
  assert.deepEqual(shape(flaring), shape(idle), "aktarim yeni bir sekil ciziyor (nokta, paket, kivilcim)");
  assert.deepEqual(after, idle, "sure dolunca bag eski haline donmedi");
  const idleStyles = styles(idle);
  const flareStyles = styles(flaring);
  assert.equal(flareStyles.length, idleStyles.length);
  assert.ok(flareStyles.length >= 4, "iki bag icin cizgi ve ayrac");
  for (let index = 0; index < idleStyles.length; index += 1) {
    const [, width, color, alpha] = flareStyles[index];
    const [, baseWidth, baseColor, baseAlpha] = idleStyles[index];
    assert.equal(color, baseColor, "renk degismiyor");
    assert.ok(width > baseWidth * 1.5, `cizgi ${index} kalinlasmadi (${baseWidth} -> ${width})`);
    assert.ok(alpha > baseAlpha && alpha >= 0.85 && alpha <= 1, `cizgi ${index} sertlesmedi (${baseAlpha} -> ${alpha})`);
  }
});

test("yalnizca aktaran Sunucu'nun baglari: baska Sunucu'nun ya da bagin kaydi digerini kalinlastirmiyor", () => {
  const idle = linkCalls(1000);
  const lod = new VfxLod();
  lod.force(0);
  const links = createRecorder();
  const vfx = new atakan.AtakanSignatureVfx(createRecorder(), links, createRecorder(), createRecorder(), { lod });
  vfx.noteServerRelay("baska", "a", "b", 1000);
  vfx.render({ towers, enemies: [], now: 1005, scale: 1, cellSize: 28 });
  assert.deepEqual(links.calls, idle);
  assert.equal(vfx.getServerRelayFlare("s", "a", 1005), 0);
  vfx.clear();
  assert.equal(vfx.getServerRelayFlare("baska", "a", 1005), 0, "temizlik kaydi silmedi");
});

test("sahne: aktarilan atis A'nin namlusunu tepiyor, bagi kalinlastiriyor; Zeynep'in Taht kimligine cevrilmiyor; isin de bagi kalinlastiriyor", () => {
  const scene = read("apps/web/src/scenes/GameScene.ts");
  assert.match(scene, /const relay = projectile\.relay;/);
  assert.match(scene, /this\.zeynepReceipt\.noteProjectileSpawn\(projectile, latestTowers, this\.updateCourtContext\(\), performance\.now\(\), relay\?\.towerId\)/, "aktarilan atis Taht'in atisi sayilmamali");
  assert.match(scene, /if \(firingTowerId\) angle = this\.towerSnapshots\.get\(firingTowerId\)\?\.facing \?\? angle;/, "A kendi namlusu dogrultusunda teper");
  assert.match(scene, /this\.fireFromTower\(definitionId, projectile\.tier, projectile\.x, projectile\.y, angle, own, projectile\.id, relay\?\.towerId\);/);
  assert.match(scene, /const towerId = firingTowerId \?\? this\.findFiringTowerId\(getProfileDefinitionId\(definitionId\), x, y\);/, "geri tepme ates eden kulede");
  assert.match(scene, /if \(relay\) this\.atakanSignatures\?\.noteServerRelay\(relay\.serverId, relay\.towerId, relay\.partnerId, performance\.now\(\)\);/);
  assert.match(scene, /if \(beam\.relay\) this\.atakanSignatures\?\.noteServerRelay\(beam\.relay\.serverId, beam\.relay\.towerId, beam\.relay\.partnerId, performance\.now\(\)\);/);
  assert.match(scene, /const own = projectile\.fragment \? [^\n]+\n\s*: relay \? this\.isOwnRelayShot\(relay\) : this\.isOwnShotFrom\(projectile\.x, projectile\.y\);/, "sahiplik A'nin");
  // Mermi deposu olmayan Sunucu: secili kulenin cubugu bos 0/0 degil, "kullanmiyor".
  assert.match(scene, /const usesAmmo = tower\.resourceProvider === "ammunition" \|\| \(tower\.shotFuel !== "energy" && \(tower\.maxAmmo \?\? 0\) > 0\);/);
});

test("aktarilan isin: kendi isini ile aktarim arasinda ya da ortak degisince ara deger yok, kesme (isin kaynagi kaymiyor)", () => {
  const own = { id: "beam-a", definitionId: "warrior-5", x1: 0, y1: 0, x2: 300, y2: 0, width: 3, color: 0xfb7185 };
  const relayed = { ...own, x1: 150, y1: 0, relay: { serverId: "s", towerId: "a", partnerId: "b" } };
  // Ayni hat, ayni uc: aci ve uc kurali kesmiyordu; kaynak 150 birim kayardi.
  assert.equal(BeamInterpolator.shouldSnap(own, relayed), true);
  assert.equal(BeamInterpolator.shouldSnap(relayed, own), true);
  assert.equal(BeamInterpolator.shouldSnap(relayed, { ...relayed, relay: { ...relayed.relay, partnerId: "c" } }), true);
  assert.equal(BeamInterpolator.shouldSnap(relayed, { ...relayed, x2: 305 }), false, "ayni aktarimda ara deger suruyor");
  assert.equal(BeamInterpolator.shouldSnap(own, { ...own, x2: 305 }), false);
});

test("isin havuzu aktarimi tasiyor ve birakiyor: havuzdaki nesne baska bir isinin aktarimini tasimiyor", () => {
  const relay = { serverId: "s", towerId: "a", partnerId: "b" };
  const own = { id: "beam-a", definitionId: "warrior-5", x1: 0, y1: 0, x2: 300, y2: 0, width: 3, color: 0xfb7185, ttlMs: 300 };
  const relayed = { ...own, x1: 150, y1: 0, relay };
  const first = new BeamInterpolator();
  first.interpolate([own], [own], 0.5, 50);
  assert.deepEqual(first.interpolate([relayed], [relayed], 0.5, 50)[0].relay, relay, "aktarilan isin aktarimsiz cikti");
  const second = new BeamInterpolator();
  second.interpolate([relayed], [relayed], 0.5, 50);
  const other = { id: "showcase-z", definitionId: "zeynep-2", x1: 500, y1: 500, x2: 700, y2: 500, width: 6, color: 0xffffff, ttlMs: 400 };
  assert.equal(second.interpolate([other], [other], 0.5, 50)[0].relay, undefined, "baska isin eski aktarimi tasiyor");
});

test("Zeynep: aktarilan Hiza mermisi Taht'in atisi sayilmiyor, kimligi degismiyor; atan kule A", async () => {
  const zeynep = await importWebModule("apps/web/src/vfx/zeynep-signatures.ts");
  const sink = [];
  const receipt = new zeynep.ZeynepReceiptTracker((event) => sink.push(event));
  const towers = [
    { id: "hiza", definitionId: "zeynep-1", x: 0, y: 0, level: 1, ownerId: "me" },
    { id: "taht", definitionId: "zeynep-3", x: 300, y: 0, level: 1, ownerId: "me" }
  ];
  const context = { gridSize: 34, worldScale: 1, isOwnOwner: (ownerId) => ownerId === undefined || ownerId === "me" };
  const projectile = { id: "p1", definitionId: "zeynep-1", x: 300, y: 0, vx: 50, vy: 0 };
  assert.equal(receipt.noteProjectileSpawn(projectile, towers, context, 0), zeynep.TAHT_COPY_ID, "Taht'tan cikan Hiza mermisi kopya");
  assert.equal(receipt.noteProjectileSpawn({ ...projectile, id: "p2" }, towers, context, 0, "hiza"), undefined, "aktarilan atis kopya sayildi");
});

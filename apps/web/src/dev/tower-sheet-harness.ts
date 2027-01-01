/**
 * Kule paneli icin gelistirme sahnesi (yalnizca `vite` dev sunucusunda:
 * `/dev/tower-sheet.html`). Uretim paketine girmiyor; `index.html` bunu
 * hic iceri almiyor.
 *
 * Gercek `setupGameControlUi` sahte bir oyuna baglaniyor ve panele gercekci
 * bir durum yollaniyor: sunucu bloklari test odasindan alinmis sayilar.
 * Phaser yok, yani tarayici bolmesi gizliyken de calisiyor.
 *
 * Adres parametreleri: `?tower=warrior-1|warrior-3|warrior-5` ya da bina
 * (`warehouse-1`, `warrior-7` cephanelik, `repair-depot-1`, `warrior-8` enerji),
 * `dock=top|bottom`, `ro=1` (takim arkadasinin kulesi), `pending=1`,
 * `mode=build` (kulesiz alt bar: butun cekmeceler), `shop=1` (magaza acik), `ult=1` (ulti hazir).
 */
import type Phaser from "phaser";
import { characters, getShopItem, towerCatalog, MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER, type TowerStatsWire } from "@karayel/shared";
import { setupGameControlUi } from "../game-control-ui";
import type { TowerSheetInput } from "../tower-sheet";

type Listener = (...args: unknown[]) => void;

function createFakeGame(canvas: HTMLElement) {
  const listeners = new Map<string, Listener[]>();
  return {
    canvas,
    events: {
      on(type: string, listener: Listener) {
        listeners.set(type, [...(listeners.get(type) ?? []), listener]);
      },
      off(type: string, listener: Listener) {
        listeners.set(type, (listeners.get(type) ?? []).filter((entry) => entry !== listener));
      },
      emit(type: string, ...args: unknown[]) {
        for (const listener of listeners.get(type) ?? []) listener(...args);
      }
    }
  };
}

const BLOCKS: Record<string, TowerStatsWire> = {
  "warrior-1": {"id":"t1","c":34,"k":37,"it":["peltier-plakasi","hafif-muhimmat","zirhli-govde"],"tm":"first","dt":"physical","ht":"projectile","r":{"v":145,"b":96.667,"m":[["character:atakan-passive",1.5]]},"d":{"v":81,"b":60,"s":[["character:atakan-passive",0.5],["test",-0.15]]},"f":{"v":3.934,"b":1.692,"s":[["shop:zirhli-govde",-0.1]],"m":[["character:atakan-passive",1.5]]},"su":0.25,"cc":{"v":0.13,"b":0.01,"s":[["shop:peltier-plakasi",0.12]]},"cm":{"v":3,"b":2,"s":[["shop:peltier-plakasi",1]]},"dps":401.5,"tr":{"v":199.4,"b":68.755,"s":[["card:nisan-takimi",0.2],["card:doner-kaide",0.5],["shop:savurma-mili",1.2]]},"ac":{"v":17,"b":20,"s":[["card:nisan-takimi",0.15]]},"ps":{"v":156.9,"b":95.111,"s":[["card:nisan-takimi",0.25],["shop:hafif-muhimmat",0.4]]},"dx":[["air",0.35],["shielded",0.3],["brute",0.3]],"fe":[["mark",0.2,6500]],"hs":12,"hc":3,"hl":100,"hr":30,"am":1.021,"oe":0.6},
  "warrior-3": {"id":"t1","attackMode":"isolated","c":34,"tm":"first","dt":"none","ht":"aura","r":{"v":159,"b":106,"m":[["character:atakan-passive",1.5]]},"f":{"v":4.545},"e":1,"fe":[["slow",0.322,850],["aslow",0.322]],"hs":1,"hc":3,"hl":100,"hr":30,"ec":3.743},
  "warehouse-1": { "id": "t1", "c": 34 },
  "warrior-7": { "id": "t1", "c": 34, "pp": 1.75 },
  "repair-depot-1": { "id": "t1", "c": 34, "pp": 1.75 },
  "warrior-8": { "id": "t1", "c": 34 },
  "warrior-5": {"id":"t1","c":34,"tm":"marked","dt":"light","ht":"focus","r":{"v":200,"b":133.3,"m":[["character:atakan-passive",1.5]]},"d":{"v":119.5,"b":40,"s":[["character:atakan-passive",0.5],["tower:warrior-5:debug",1.487]]},"f":{"v":12.5,"b":8.681,"m":[["character:atakan-passive",1.5],["etc",0.96]]},"e":1,"su":1.875,"cc":{"v":0.01},"cm":{"v":2},"dps":1508.2,"tr":{"v":116.9,"b":68.755,"s":[["card:nisan-takimi",0.2],["card:doner-kaide",0.5]]},"ac":{"v":17,"b":20,"s":[["card:nisan-takimi",0.15]]},"hs":1.6,"hc":3,"hl":100,"hr":30,"ec":1.355}
};

const NAMES: Record<string, { name: string; level: number }> = {
  "warrior-1": { name: "Takipçi", level: 4 },
  "warrior-3": { name: "İzolasyon Kulesi", level: 6 },
  "warrior-5": { name: "Debug Lazer", level: 7 },
  "warehouse-1": { name: "Hammadde Deposu", level: 2 },
  "warrior-7": { name: "Cephane Merkezi", level: 3 },
  "repair-depot-1": { name: "Tamir Merkezi", level: 3 },
  "warrior-8": { name: "Enerji Reaktörü", level: 3 }
};

/** Bina mi: stok blogu, savas sayisi yok. */
const BUILDINGS = new Set(["warehouse-1", "warrior-7", "repair-depot-1", "warrior-8"]);

const params = new URLSearchParams(location.search);
const towerId = BLOCKS[params.get("tower") ?? ""] ? params.get("tower")! : "warrior-1";
const dock = params.get("dock") === "top" ? "top" : "bottom";
const readOnly = params.get("ro") === "1";
const pending = params.get("pending") === "1";
const canvas = document.getElementById("fake-canvas")!;
// Kulenin haritadaki yeri: panelin kapatmamasi gereken nokta.
const marker = document.getElementById("tower-marker")!;
marker.style.top = dock === "top" ? "68%" : "30%";

const game = createFakeGame(canvas);
setupGameControlUi(game as unknown as Phaser.Game);

let temperature = 34;
let ammo = 14;
let energy = 72;
let damage = 18_420;
let tick = 0;

/** Kulesiz alt bar: butun cekmeceler gercekci icerikle. */
function buildModeState(): Record<string, unknown> {
  const characterId = params.get("character") === "zeynep" ? "zeynep" : "warrior";
  const character = characters.find((entry) => entry.id === characterId)!;
  const cooldowns = [0, 7, 0];
  const roles = ["gatherer", "gatherer", "gatherer", "carrier", "carrier", "carrier", "repairer", "idle"] as const;
  const offers = ["peltier-plakasi", "graviton-cekirdegi", "bumerang-namlu"].map((id, index) => {
    const item = getShopItem(id)!;
    return { id, name: item.name, description: item.description, price: 180 + index * 240, category: item.category, legendary: item.rarity === "legendary", affordable: index < 2, fresh: index === 1, noTower: false };
  });
  return {
    visible: true,
    characterId,
    characterName: character.displayName,
    setup: false,
    shopAvailable: true,
    towers: towerCatalog[characterId].map((tower, index) => ({
      id: tower.id, name: tower.name, cost: 120 + index * 25, color: typeof tower.color === "number" ? `#${tower.color.toString(16).padStart(6, "0")}` : tower.color, selected: index === 0
    })),
    skills: character.skills.map((skill, slot) => ({ slot, name: skill.name, label: skill.name, disabled: cooldowns[slot] > 0, description: skill.description, cooldown: cooldowns[slot], cooldownTotal: cooldowns[slot] ? 20 : 0 })),
    ultimate: { charge: params.get("ult") === "1" ? 100 : 62, ready: params.get("ult") === "1", hasModes: characterId === "warrior", power: 0, powerMultiplier: 1, upgradeCost: 900, canUpgrade: true },
    globalActiveItems: [],
    workerRoster: { rows: roles.map((role, index) => ({
      id: `w${index}`, order: index + 1, role, auto: true, depleted: index === 2, cargo: index * 3, remaining: role === "gatherer" ? 400 - tick : undefined,
      resource: role === "gatherer" ? (["energy", "gunpowder", "iron"] as const)[index] : undefined,
      postKind: role === "carrier" ? (["warehouse", "factory", "provider"] as const)[index - 3] : undefined
    })) },
    workerHire: { cost: 140, hired: 2, affordable: true },
    workerBan: { active: false, count: 2 },
    workerDevelopment: { experience: 130, selectedSkillIds: ["gather-energy-1"], open: false },
    ownedCardIds: ["nisan-takimi", "doner-kaide", "nisan-takimi"],
    goldShop: params.get("shop") === "1" ? { gold: 640, rerollPrice: 60, offers } : undefined
  };
}

function stateFor(): Record<string, unknown> {
  if (params.get("mode") === "build") {
    return buildModeState();
  }
  const block = BLOCKS[towerId];
  const meta = NAMES[towerId];
  const building = BUILDINGS.has(towerId);
  const operational = !building;
  const production = (params.get("production") ?? "bullet") as "bullet" | "auraCrystal" | "powerCrystal";
  const sheet: TowerSheetInput = {
    towerId: "t1",
    definitionId: towerId,
    characterId: "warrior",
    name: params.get("name") ?? meta.name,
    level: meta.level,
    color: "#22c55e",
    ownerName: readOnly ? "Melis" : undefined,
    readOnly,
    dock,
    stats: pending ? undefined : block,
    live: building ? {
      hp: 182,
      maxHp: 240,
      armor: 0,
      ammo: ammo + 9,
      maxAmmo: 110,
      energy: towerId === "repair-depot-1" ? energy / 40 : energy,
      maxEnergy: towerId === "warehouse-1" ? 0 : 110,
      resourceProvider: towerId === "warrior-7" ? "ammunition" : towerId === "warrior-8" ? "energy" : undefined,
      productionAmmo: towerId === "warrior-7" ? production : undefined,
      ammoStock: towerId === "warrior-7" ? { bullet: ammo, auraCrystal: 9, powerCrystal: 0 } : undefined,
      materials: towerId === "warehouse-1"
        ? { gunpowder: 120 + tick, mystic: 48, plasma: 0, iron: 400 }
        : towerId === "warrior-7" ? { gunpowder: 62 - (tick % 40), mystic: 0, plasma: 14 }
          : towerId === "repair-depot-1" ? { iron: 31 } : undefined,
      repairParts: towerId === "repair-depot-1" ? 18 + (tick % 7) : undefined,
      status: undefined
    } : {
      hp: 182,
      maxHp: 240,
      armor: 4,
      temperature,
      ammo,
      maxAmmo: 40,
      energy,
      maxEnergy: 100,
      shotFuel: towerId === "warrior-1" ? "ammo" : "energy",
      performance: 0.5,
      damageDealt: damage,
      currentDps: 96.4 + (tick % 5),
      status: temperature > 50 ? `Isı freni %${Math.round((100 - temperature) * 2)}` : undefined,
      insight: towerId === "warrior-1" && temperature > 60 ? "Soğuyor: ısı kilidine yaklaşıyor." : undefined
    },
    notes: [
      ...(building ? [] : [{ section: "resources" as const, text: "Isı freni: sıcaklık %50 üstünde atış hızı düşer (çubuktaki çizgi)" }]),
      ...(towerId === "warrior-5" ? [{ section: "effects" as const, text: "Overdrive: açık (tam tur atan ışın); 10. seviyede zıt yönlere dönen iki ışın" }] : [])
    ],
    progress: { maxed: false, upgradeXp: 46, upgradeGold: 30, poolXp: 52.5, poolGold: 210, refund: readOnly ? undefined : { amount: 84, undoable: false } }
  };
  return {
    visible: true,
    selectedPlacedTowerId: "t1",
    selectedTowerId: "t1",
    towerSheet: sheet,
    upgrade: { label: "Geliştir 46 XP + 30g", enabled: !readOnly, price: "30g" },
    sell: { label: readOnly ? "Sat" : "Sat 84g", enabled: !readOnly, price: "+84g" },
    repair: { label: "Onar 12g", enabled: !readOnly, price: "12g" },
    performance: operational ? { percent: 50, canEdit: !readOnly } : undefined,
    targeting: building ? undefined : { current: block.tm ?? "first", modes: towerId === "warrior-5" ? ["marked", "first", "strongest"] : ["first", "strongest", "weakest", "closest"] },
    ammoLogistics: building ? undefined : { enabled: true, canEdit: !readOnly },
    productionAmmo: towerId === "warrior-7" ? { value: production, auto: false, types: [production], canEdit: !readOnly } : undefined,
    logisticsPriority: { value: "normal", canEdit: !readOnly },
    standby: building ? undefined : { active: false, waking: false, canEdit: !readOnly },
    // Oyundaki gibi ad ve aciklama katalogdan (yazi boyu ve tasma gercek metinle sinansin).
    equippedItems: (block.it ?? []).map((id) => ({ id, name: getShopItem(id)?.name ?? id, description: getShopItem(id)?.description ?? "" })),
    equippedCapacity: MAX_EQUIPPED_SHOP_ITEMS_PER_TOWER,
    towerCards: { ownerCardIds: towerId === "warrior-1" ? ["nisan-takimi", "doner-kaide"] : ["nisan-takimi"] },
    skills: []
  };
}

function emit() {
  game.events.emit("game:controls-state", stateFor());
}

emit();
// Canli sayilar: sicaklik ve muhimmat oynuyor, panel yeniden kurulmadan yazmali.
window.setInterval(() => {
  tick += 1;
  temperature = 30 + Math.round(35 * (0.5 + 0.5 * Math.sin(tick / 4)));
  ammo = Math.max(0, 40 - (tick * 3) % 41);
  energy = 50 + Math.round(40 * Math.cos(tick / 6));
  damage += 48;
  emit();
}, 500);
(window as unknown as { __rebuilds: () => number }).__rebuilds = () => document.querySelectorAll(".tower-sheet").length;

import { fullscreenState, onFullscreenChange, toggleGameFullscreen } from "./game-fullscreen";
import { buildGroupFor, getRaceMatch, type BuildGroup, type getSupplyOverview } from "./match-overview";
import { type AmmoType, type ResourceKind, ACTIVE_WORKER_ROLES, RESOURCE_NAMES, RESOURCE_NAMES_EN, percentToPerformance } from "@karayel/shared";
import { assetUrl } from "./asset-url";
import type { WavePatternId } from "@karayel/shared";
import type Phaser from "phaser";
import { getTowerMaxLevel, towerCatalog, getStage, type EnemyRace, type TowerDefinition } from "@karayel/shared";
import { CountUpValue, FINAL_WAVE, GOLD_COUNT_UP_MS, GOLD_GAIN_LABEL_MS, HIRABLE_WORKER_ROLES, SHOP_CATEGORY_LABELS, ULTIMATE_READY_PULSE_MS, ULTIMATE_STAMP_MS, WAVE_CLEAR_LINE_STAGGER_MS, WAVE_CLEAR_STAMP_MS, WORKER_DEVELOPMENT_CELLS, WORKER_DEVELOPMENT_XP_COSTS, WORKER_ROLE_LABELS, getWorkerSkill, isWorkerSkillForRole, type HirableWorkerRole, type WorkerSkillChoice, type WorkerSkillId, cardCatalog, getCardDefinition, getCardRarity, getChestItem, expandFusedItems, shopCatalog, type CardDefinition, type ShopItemCategory, type ComboHudState, type UltimateStampText, type WaveClearStampText } from "@karayel/shared";
import { damageTypeCodex, AMMO_TYPE_ORDER, ammoTypeLabels, cardRarityLabels, towerAxisLabels } from "./codex";
import { describeTowerAmmo, makeAmmoMarker } from "./tower-ammo";
import { getLocale, numberLocale, onLocaleChange, t, tMaybe, upper, type MessageKey } from "./i18n";
import { createThrottlePedal, formatPerformancePercent } from "./throttle-ui";
import { readTelemetrySetting, setTelemetryEnabled } from "./telemetry";
import { clampTreePan, exceedsTreeDragThreshold, formatTreePanTransform, type TreePan, type TreePanBounds } from "./worker-tree-pan";
import { describeWorkerRow, formatWorkerCargo, formatWorkerReserve, formatWorkerRole, getWorkerPickHint, getWorkerRosterStructureKey, type WorkerRosterState } from "./worker-roster";
import { buildTowerSheetModel, createTowerSheetPanel, getTowerSheetStructureKey, isTowerSheetExpanded, patchTowerSheet, renderTowerSheet, type TowerSheetInput, type TowerSheetModel } from "./tower-sheet";

/**
 * Kule panelinin yeri ve gorunurlugu; sahne bunu okuyup paneli kuleyi
 * kapatmayacak tarafa yasliyor ve panel gizliyken sunucuyu yoklamiyor.
 * `heightRatio`: panelin tavan yuksekligi / tuval yuksekligi.
 */
export type TowerSheetReport = { visible: boolean; heightRatio: number; expanded: boolean };

/**
 * Kule panelinin (ya da onune gecen cekmecenin) ekrandaki gercek
 * dikdortgeni, tuvale gore oran (0..1). Sahne haritadaki kaynak panelini
 * bununla ortusmeyecek yere koyuyor (`selected-panel-placement.ts`).
 */
export type TowerSheetRect = { visible: boolean; left: number; top: number; right: number; bottom: number };

type ZeynepTier = "small" | "medium" | "big";

/**
 * Magaza satirinin kategori etiketi. Kimlik ("utility") Turkce
 * arayuzun ortasinda Ingilizce kaliyordu; ad Kart Arsivi'ndekiyle ayni.
 * Bilinmeyen kategori ham haliyle kaliyor, satir bos gorunmesin.
 */
function formatShopCategory(category: string) {
  return SHOP_CATEGORY_LABELS[category as ShopItemCategory] ?? category;
}

/** Ongoru kutusunun patern satiri: paternin adi ve kisa ipucu (TR/EN). */
const WAVE_PATTERN_LABEL_KEYS: Record<WavePatternId, { name: MessageKey; hint: MessageKey }> = {
  balanced: { name: "hud.forecast.pattern.balanced", hint: "hud.forecast.patternHint.balanced" },
  trickle: { name: "hud.forecast.pattern.trickle", hint: "hud.forecast.patternHint.trickle" },
  swarm: { name: "hud.forecast.pattern.swarm", hint: "hud.forecast.patternHint.swarm" },
  ranged: { name: "hud.forecast.pattern.ranged", hint: "hud.forecast.patternHint.ranged" },
  rush: { name: "hud.forecast.pattern.rush", hint: "hud.forecast.patternHint.rush" },
  armored: { name: "hud.forecast.pattern.armored", hint: "hud.forecast.patternHint.armored" },
  pincer: { name: "hud.forecast.pattern.pincer", hint: "hud.forecast.patternHint.pincer" },
  burst: { name: "hud.forecast.pattern.burst", hint: "hud.forecast.patternHint.burst" },
  airRaid: { name: "hud.forecast.pattern.airRaid", hint: "hud.forecast.patternHint.airRaid" },
  airMixed: { name: "hud.forecast.pattern.airMixed", hint: "hud.forecast.patternHint.airMixed" }
};

/** Kenarin kutudaki adi; sira teldeki kenar numarasi (0 ust, 1 sag, 2 alt, 3 sol). */
const FORECAST_EDGE_KEYS: readonly MessageKey[] = ["hud.forecast.edge.0", "hud.forecast.edge.1", "hud.forecast.edge.2", "hud.forecast.edge.3"];

/** "0,1" -> [0, 1]: yalnizca 0-3, tekrarsiz, sira korunuyor. */
export function parseForecastEdges(key: string | undefined): number[] {
  if (!key) return [];
  const edges: number[] = [];
  for (const part of key.split(",")) {
    if (part.trim() === "") continue;
    const edge = Number(part);
    if (Number.isInteger(edge) && edge >= 0 && edge <= 3 && !edges.includes(edge)) edges.push(edge);
  }
  return edges;
}

/**
 * Kilidi kartlardan zaten gelen esyanin etiketi (vitrin).
 * Satin almayi engellemiyor; yalnizca bir sey eklemeyecegini soyluyor.
 * Fonksiyon: metin cizim aninda secili dilden okunuyor.
 */
const ALREADY_UNLOCKED_TAG = () => `<i class="gold-shop__new gold-shop__unlocked">${t("controls.alreadyUnlocked")}</i>`;

/**
 * Efsanevi esya: kart secimindeki efsanevi kartla ayni soguk cift kenar ve
 * "EFSANEVİ" etiketi. Nadirligi olmayan esyalarda bos; cerceveleri eskisi gibi.
 */
const isLegendaryShopItem = (itemId: string) => getChestItem(itemId)?.rarity === "legendary";
const NO_TOWER_TAG = () => `<i class="gold-shop__new gold-shop__no-tower">${t("controls.shop.noTower")}</i>`;
const LEGENDARY_ITEM_TAG = () => `<i class="gold-shop__new gold-shop__legendary">${upper(cardRarityLabels.legendary)}</i>`;
const shopItemClass = (itemId: string, category: string) =>
  `gold-shop__item gold-shop__item--${category}${isLegendaryShopItem(itemId) ? " gold-shop__item--legendary" : ""}`;

/**
 * Hedefleme kipinin adi (`controls.targeting.<kip>`); Debug Lazer'in
 * "marked" kipi de dahil. Bilinmeyen kip ham haliyle kaliyor.
 */
function formatTargeting(mode: string) {
  return tMaybe(`controls.targeting.${mode}`) ?? mode;
}

/** Cekmecedeki kimlikten tanim: duvar ve depo her karakterin listesinde, ayni tanim. */
let towerDefinitionsById: Map<string, TowerDefinition> | undefined;
function getTowerDefinitionById(id: string) {
  towerDefinitionsById ??= new Map(Object.values(towerCatalog).flat().map((definition) => [definition.id, definition]));
  return towerDefinitionsById.get(id);
}

/** Basili gorunumun en az ne kadar surdugu; altinda goz secmiyor. */
const BUTTON_PRESS_FLASH_MS = 140;
/** Kule dugmesinde kaydirma ile surukleme ayrimi: bu kadar kipirti karar sayilmiyor. */
const TOWER_GESTURE_SLOP_PX = 8;
/** Kipirdamadan bu kadar basili tutan parmak kuleyi aliyor. */
const TOWER_HOLD_MS = 180;
/** Birakistan sonraki kaymanin kare basina korunan hizi (60 fps'e gore). */
const TOWER_SCROLL_FRICTION = 0.94;
/**
 * Dalga damgasinin dikey yeri: cubukla alt panel arasindaki seridin bu orani.
 * Seri afisi %17'de; damga ondan asagida, haritanin ust yarisinda.
 */
const WAVE_CLEAR_BAND_RATIO = 0.32;
/** Damga satirlari basligin inisi bittikten sonra belirmeye basliyor. */
const WAVE_CLEAR_LINE_DELAY_MS = 220;
/**
 * Takim arkadasinin seri toast'u: kisa, en fazla iki tane ust uste. Seri
 * dalgada 0-3 kez cikiyor; ucuncusu gelirse en eskisi yer aciyor.
 */
const TEAM_STREAK_TOAST_MS = 2600;
const TEAM_STREAK_TOAST_LIMIT = 2;

/** Takim arkadasinin serisi: kim, hangi kademe, kulelerine ne verdi, hangi renkte. */
export type TeamStreakToast = {
  name: string;
  label: string;
  buff: string;
  color: string;
};

/**
 * Ulti karnesinin dikey yeri: seridin bu orani. Seri afisi %17'de, dalga
 * damgasi %32'de; ulti cogu zaman bir seri de actigi (ve bazen dalgayi
 * bitirdigi) icin karne ikisinin de altinda, kendi yerinde.
 */
const ULTIMATE_STAMP_BAND_RATIO = 0.56;

/** Kendi ultinin karnesi: sunucunun sayilarindan metin, karakterin rengi. */
export type UltimateStampEvent = UltimateStampText & { color: string };

/** Takim arkadasinin ulti cipi: tek satir, onun renginde. */
export type TeamUltimateChip = { text: string; color: string };

/**
 * Takimi etkileyen bir karar: kulene baglanan Sunucu, Riskli Yatirim. Iki
 * satir, cunku yigin ekranin yarisi kadar dar ve tek satirlik uzun bildirim
 * 375 px'te kesiliyordu.
 */
export type TeamNoticeToast = { title: string; detail: string; color: string };

/** Co-op asisti: tek soluk satir, karsi tarafin renginde. */
export type TeamAssistToast = { text: string; color: string };


type ControlState = {
  visible: boolean;
  characterName?: string;
  stage?: number;
  setup?: boolean;
  waiting?: boolean;
  multiplayer?: boolean;
  tutorial?: boolean;
  choosingCard?: boolean;
  supply?: ReturnType<typeof getSupplyOverview>;
  /**
   * Gecici bildirim. Kimlik ayni kaldikca yeniden gosterilmez; ayni mesaj
   * ikinci kez gelirse yeni kimlikle gelir ve sayaci bastan baslatir.
   */
  notice?: { id: number; text: string; durationMs: number };
  selectedPlacedTowerId?: string;
  selectedTowerDefinitionId?: string;
  showOrientationToggle?: boolean;
  orientation?: "horizontal" | "vertical";
  towers?: Array<{ id: string; name: string; cost: number; color: string; selected: boolean }>;
  skills?: Array<{
    slot: number;
    name: string;
    label: string;
    disabled: boolean;
    /**
     * Beceri sekmeden atilmiyor, haritada bir jestle kullaniliyor (AttackLord
     * Metal Kalkan): satir bilgi -- nasil kullanildigi ve bekleme durumu.
     */
    gesture?: { hint: string; status: string; ready: boolean };
    /**
     * Haritadaki jestinin tek satirlik ipucu ("Haritada: basili tut +
     * surukle"); dugme yine sekmeden atiyor. Jest yuva sirasina sabit.
     */
    mapHint?: string;
  }>;
  zeynepTier?: { slot: number; reputation: number; chainReady?: boolean };
  /**
   * Haritada hedef bekleyen beceri ya da ulti: Yonlendirme (haritaya
   * dokunus), Infaz (dusmana dokunus), Zeynep'in sutun ultisi (sutun secimi).
   * Hedefleme basladigi an cekmece kapaniyor: harita cekmecenin altinda
   * kalmasin (sahibin istegi, 2026-12-09).
   */
  mapTargeting?: "guidance" | "execute" | "ultimateColumn";
  /** Degisince acik cekmece kapaniyor: cekmece oyunu durduruyor, sahne surdurmek istiyor. */
  drawerCloseSerial?: number;
  zeynepChain?: { value: number; ready: boolean };
  melisSpectrum?: { approval: number; stress: number; ratio: number; zone: "approval" | "balanced" | "stress"; intensity: number };
  /** Serilerin hangi tarafa yazilacagi ve siradaki evrimin bedeli. */
  melisStance?: { current: "approval" | "stress"; evolutionCost?: number; stress: number };
  ultimate?: {
    charge: number;
    ready: boolean;
    choiceOpen: boolean;
    needsChoice: boolean;
    /** Alinmis guc kademesi ve hasar carpani. */
    power: number;
    powerMultiplier: number;
    /** AttackLord: kademe sureyi uzatiyor (sn); varsa carpanin yerine bu yaziliyor. */
    powerSeconds?: { now: number; next: number };
    /** Siradaki kademenin bedeli; hepsi alinmissa yok. */
    upgradeCost?: number;
    canUpgrade: boolean;
    /** Sarjin 100'e gectigi an (performance.now); dugme o andan bir kez atiyor. */
    readyPulseAt?: number;
  };
  underworldMode?: { current: "approval" | "stress"; pullCount: number; canEdit: boolean };
  ammoLogistics?: { enabled: boolean; canEdit: boolean };
  /** `types`: (sirayla) uretilenler; `value`: elle secilen, otomatikte ilki (her tur degisiminde panel yeniden kurulmasin). */
  productionAmmo?: { value: AmmoType; auto: boolean; types: AmmoType[]; canEdit: boolean };
  logisticsPriority?: { value: "critical" | "normal" | "low"; canEdit: boolean };
  defenseSummaryAvailable?: boolean;
  standby?: { active: boolean; waking: boolean; canEdit: boolean };
  /**
   * Isci cekmecesinin "Yonetim" bolumu: oyuncunun iscileri ve haritada hedefi
   * beklenen isci (`worker-roster.ts`). Yuk ve kalan miktar yapi anahtarina
   * girmiyor, yerinde yaziliyor.
   */
  workerRoster?: WorkerRosterState;
  /** Isci alimi ("Ise Al" bolumu): tek tip isci, isi atandigi yerden. */
  workerHire?: { hired: number; cost: number; affordable: boolean };
  /** Sandik dugmesi: bedeli ve basilabilirligi. Dokununca sandik hemen aciliyor. */
  chest?: { price: number; enabled: boolean };
  /** Mac basinda sirayla kurdurulan bina (`starter-build.ts`); bitene kadar baslat dugmesi yok. */
  starterBuild?: { name: string; step: number; total: number; cost: number };
  workerDevelopment?: {
    experience: number;
    selectedSkillIds: string[];
    open: boolean;
  };
  upgrade?: { label: string; enabled: boolean };
  sell?: { label: string; enabled: boolean };
  /** Hasarli yapiyi onarma; yikilan yapi onarilamaz, yeniden insa edilir. */
  repair?: { label: string; enabled: boolean };
  /** "Duvarla çevrele": kulenin cevresi tek cerceve (bir parcasi kapi); kendi, kare kaplayan yapida. */
  surround?: { label: string; enabled: boolean };
  /** Performans kolu; kaynak binalarinda yok. Yuzde: varsayilan 0, tam acik 100, kapali -100. */
  performance?: { percent: number; canEdit: boolean };
  /** Kapi yalnizca duvarda cikar: gecisi olmayan yapida kapi da yok. */
  gate?: { open: boolean; canEdit: boolean };
  /** Isci yol yasagi kipi; acikken haritaya basmak kareyi kapatir/acar. */
  workerBan?: { active: boolean; count: number };
  /**
   * Secili kulenin paneli (`tower-sheet`). Varligi "kule secili" demek;
   * canli sayilari yapi anahtarina girmiyor, yerinde yaziliyor.
   */
  towerSheet?: TowerSheetInput;
  /** Secili kulenin kimligi; cekmece onceligi bunun degismesine bakiyor. */
  selectedTowerId?: string;
  /** Secili kuleye takili esyalar; "Bu kuleye etki edenler" bolumunde listelenir. */
  equippedItems?: Array<{ id: string; name: string; description: string }>;
  /** Elle tetiklenen esyalar: secili kulede takili olanlar ve oyuncunun genel esyalari. */
  towerActiveItems?: ActiveItemButton[];
  globalActiveItems?: ActiveItemButton[];
  equippedCapacity?: number;
  /**
   * Oyuncunun sectigi kartlar; yigilan kart her alimda bir kez. Ad ve
   * aciklama yaratici paneldeki gibi modulun kendi katalogundan okunuyor.
   */
  ownedCardIds?: string[];
  /**
   * Secili kuleye etki eden kartlar, yalnizca kule sahibinin. `ownerCardIds`
   * sahibinin destesinden kart secim ekraninin "N kulene etki eder" satiriyla
   * ayni kuralla (`cardReachesTower`) suzulmus olanlar: bu kulede bir sey
   * degistirmeyen oyuncu karti (altin, isci, beceri) Kartlar'da kalir.
   */
  towerCards?: { ownerCardIds: string[] };
  /** Vitrinden secilen kule esyasi haritada kule bekliyor; henuz satin alinmadi. */
  equipPick?: {
    itemId: string;
    /** Seridin basligi. */
    itemName: string;
    /** Takilabilecegi kule sayisi (haritada halkali). */
    targets: number;
    /** Onaylaninca kesilecek altin. */
    price: number;
  };
  /** Sandik paneli acik: sandigin bedeli, icindeki esyalar ve yenileme bedeli. */
  goldShop?: {
    gold: number;
    chestPrice: number;
    /** Yeni sandik istendi, esyalari yolda. */
    opening?: boolean;
    rerollPrice: number;
    offers: Array<{
      id: string; name: string; description: string; price: number; category: string; affordable: boolean;
      legendary?: boolean; fresh?: boolean; alreadyUnlocked?: boolean;
      /** Kule esyasi, takilabilecegi kule yok: satin alinamaz. */
      noTower?: boolean;
      /** Genel esya: kac kuleye etki edecegi. */
      reach?: string;
    }>;
  };
  targeting?: { current: string; modes: string[] };
  /**
   * Yaratici mod paneli.
   *
   * Katalogun kendisi burada, modulun icinde duruyor; durumdan yalnizca
   * hangilerinin acik oldugu geliyor. 74 kart ile 40 esyayi her cizimde
   * durumun icinde tasimanin bir anlami yok.
   */
  creative?: {
    wave: number;
    cardIds: string[];
    itemIds: string[];
    selectedTowerId?: string;
    selectedTowerLevel?: number;
    selectedTowerItemIds: string[];
  };
};

/** Elle tetiklenen esyanin dugmesi; `used` bu dalga kullanildi, `pending` haritada hedef bekliyor. */
type ActiveItemButton = { id: string; name: string; description: string; used: boolean; pending: boolean };

type ControlAction = {
  ammoType?: AmmoType | "auto";
  priority?: "critical" | "normal" | "low";
  action: string;
  role?: string;
  stance?: string;
  towerId?: string;
  slot?: number;
  tier?: ZeynepTier;
  mode?: "attack" | "repair";
  underworldMode?: "approval" | "stress";
  performance?: number;
  /** `setThrottle`: gaz pedalinin yeri (0-1). */
  value?: number;
  itemId?: string;
  targetingMode?: string;
  clientX?: number;
  clientY?: number;
  level?: number;
  cardId?: string;
  wave?: number;
  count?: number;
  on?: boolean;
  skillId?: string;
  workerId?: string;
  product?: string;
};

/** Ayni kimlik birden fazlaysa tek kalemde sayilir; ilk gorulen sira korunur. */
function countIds(ids: readonly string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/**
 * Kartin eksen ve nadirlik etiketi. Eksenler kart secim ekranindaki gibi,
 * rozet nadirligi. Ikisi de secili dildeki adlarla (`towerAxisLabels`,
 * `cardRarityLabels`); ham kimlikler ("ECONOMY", "uncommon") Turkce arayuzde
 * yabanci kaliyordu.
 */
function formatCardTags(card: CardDefinition) {
  const axes = card.axes.map((axis) => upper(towerAxisLabels[axis])).join(" • ");
  const badge = cardRarityLabels[getCardRarity(card)];
  return axes ? `${axes} · ${badge}` : badge;
}

export function setupGameControlUi(game: Phaser.Game) {
  const root = document.createElement("div");
  root.id = "game-controls-root";
  root.className = "game-controls game-controls--hidden";
  document.body.append(root);

  let latestState: ControlState = { visible: false };
  let latestKey = "";
  let activeTowerId = "";
  let activePointerId = -1;
  /**
   * Kule dugmesindeki parmak henuz karar vermedi ya da cekmeceyi kaydiriyor.
   *
   * Dugme eskiden basildigi anda yerlestirmeye basliyordu; kule cekmecesi
   * tasinca mobilde asagi kaydirmanin yolu kalmiyordu, cunku cekmecedeki her
   * nokta bir kule dugmesi. Simdi cekmece kayabiliyorsa parmak once karar
   * veriyor: dikey kayma listeyi kaydirir, yana cekme ya da kisa bir basili
   * tutus kuleyi alir, dokunup birakmak yalnizca secer. Cekmece kaymiyorsa
   * ilk kipirti hangi yone olursa olsun kuleyi alir.
   *
   * Kule alininca ya da secilince cekmece kapaniyor: acik kalsa haritanin
   * alt kismi altinda kaliyor ve oraya hicbir sey yerlestirilemiyordu.
   */
  let towerGesture: {
    towerId: string;
    pointerId: number;
    mode: "pending" | "scroll";
    scrollable: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    lastAt: number;
    velocity: number;
    startScroll: number;
    holdTimer: number;
  } | undefined;
  let towerScrollMomentum = 0;

  const dispatch = (detail: ControlAction) => {
    window.dispatchEvent(new CustomEvent("karayel:control-action", { detail }));
  };

  const syncCanvasBounds = () => {
    const canvas = game.canvas;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    root.style.left = `${rect.left}px`;
    root.style.top = `${rect.top}px`;
    root.style.width = `${rect.width}px`;
    root.style.height = `${rect.height}px`;
    // Uste yaslanan kule paneli ust cubugun hemen altindan baslar.
    const hud = document.getElementById("game-hud-root");
    const hudBottom = hud && !hud.classList.contains("game-hud--hidden") ? hud.getBoundingClientRect().bottom - rect.top : 0;
    root.style.setProperty("--tower-sheet-top", `${Math.max(0, Math.round(hudBottom))}px`);
    // Panelin sigabilecegi en fazla boy: ust cubuk ile alt bar arasi.
    const panelHeight = root.querySelector<HTMLElement>(".game-controls__panel")?.getBoundingClientRect().height ?? 48;
    root.style.setProperty("--tower-sheet-room", `${Math.max(160, Math.round(rect.height - Math.max(0, hudBottom) - panelHeight - 16))}px`);
    reportChrome(game, rect.height);
    // Tuval boyu degisti: panelin orani da degisti.
    reportTowerSheetRect();
  };

  /**
   * Panelin yapisini belirleyen anahtar.
   *
   * Once butun durum oldugu gibi metne cevriliyordu ve o metin degisince panel
   * bastan kuruluyordu. Sorun, durumdaki sayilarin ekranda gorunenden cok daha
   * ince olmasi: secili kulenin cani, isisi, muhimmati her anlik goruntude
   * kimildiyor, ama ekranda ayni satir yaziyor. Panel gorunmeyen degisiklikler
   * icin surekli yikiliyordu.
   *
   * Anahtar artik yalnizca **yapiyi** tarif ediyor: hangi dugmeler var, ne
   * yaziyorlar, acik mi kapali mi. Canli sayilar anahtarin disinda kaliyor ve
   * yerinde guncelleniyor.
   */
  const buildStructureKey = (state: ControlState) => {
    return JSON.stringify(state, (fieldName, value) => {
      // Bildirim panelin parcasi degil, kendi elemaninda yerinde yaziliyor.
      if (fieldName === "notice") return undefined;
      // Kule panelinin yalnizca yapisi: hangi satir, cubuk ve dokum kalemi
      // var. Sayilar `syncLiveStats` ile yerinde yaziliyor.
      if (fieldName === "towerSheet") return latestSheetModel ? getTowerSheetStructureKey(latestSheetModel) : undefined;
      // Isci kadrosunun da yalnizca yapisi: hangi satirlar, ne yaziyorlar.
      // Yuk ve kalan miktar `syncWorkerRosterLive` ile yerinde yaziliyor.
      if (fieldName === "workerRoster") return getWorkerRosterStructureKey(value as WorkerRosterState | undefined);
      // Kesirli sayilar ekranda yuvarlanarak gosteriliyor; anahtarda tam
      // hallerini tutmak, gozle gorulmeyen bir oynamayi yeniden kurma
      // sebebine cevirirdi.
      return typeof value === "number" ? Math.round(value) : value;
    });
  };

  /** Secili kulenin modeli ve kurulu paneli; canli sayilar bunlara yaziliyor. */
  let latestSheetModel: TowerSheetModel | undefined;
  let sheetElement: HTMLElement | undefined;
  let lastSheetReport = "";

  /**
   * Panelin tavan boyunu ve gorunurlugunu sahneye bildirir. Icerik degil
   * tavan olculuyor (`max-height`): bolum katlamak yeri oynatmasin.
   */
  const reportTowerSheet = () => {
    const visible = Boolean(sheetElement?.isConnected);
    const rootHeight = root.getBoundingClientRect().height;
    const cap = visible && sheetElement ? Number.parseFloat(getComputedStyle(sheetElement).maxHeight) : 0;
    const heightRatio = rootHeight > 0 && Number.isFinite(cap) ? cap / rootHeight : 0;
    const report: TowerSheetReport = { visible, heightRatio: Math.round(heightRatio * 100) / 100, expanded: isTowerSheetExpanded() };
    const key = `${report.visible}|${report.heightRatio}|${report.expanded}`;
    reportTowerSheetRect();
    if (key === lastSheetReport) return;
    lastSheetReport = key;
    game.events.emit("game:tower-sheet", report);
  };

  let lastSheetRect = "";
  let observedSheetTarget: HTMLElement | undefined;
  const sheetRectObserver = typeof ResizeObserver === "function" ? new ResizeObserver(() => reportTowerSheetRect()) : undefined;

  /**
   * Kule panelinin ekrandaki gercek dikdortgenini sahneye bildirir: tavan
   * degil olculen kutu (genis panel, katlanan bolum, uzayan baslik). Panel
   * yoksa onune gecen cekmece; ikisi de yoksa gorunmez. Boy degisimini
   * `ResizeObserver` yakaliyor, kenar degisimini yeniden kurulus.
   */
  const reportTowerSheetRect = () => {
    const target = sheetElement?.isConnected ? sheetElement : getOpenDrawer() ?? undefined;
    if (target !== observedSheetTarget) {
      if (observedSheetTarget) sheetRectObserver?.unobserve(observedSheetTarget);
      if (target) sheetRectObserver?.observe(target);
      observedSheetTarget = target;
    }
    const bounds = root.getBoundingClientRect();
    let rect: TowerSheetRect = { visible: false, left: 0, top: 0, right: 0, bottom: 0 };
    if (target && bounds.width > 0 && bounds.height > 0) {
      const box = target.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        rect = {
          visible: true,
          left: (box.left - bounds.left) / bounds.width,
          top: (box.top - bounds.top) / bounds.height,
          right: (box.right - bounds.left) / bounds.width,
          bottom: (box.bottom - bounds.top) / bounds.height
        };
      }
    }
    const key = rect.visible ? [rect.left, rect.top, rect.right, rect.bottom].map((value) => value.toFixed(4)).join("|") : "hidden";
    if (key === lastSheetRect) return;
    lastSheetRect = key;
    game.events.emit("game:tower-sheet-rect", rect);
  };

  /** Yalnizca kule panelinin degisen sayilarini yazar; panelin geri kalanina dokunmaz. */
  const syncLiveStats = () => {
    if (sheetElement && latestSheetModel && sheetElement.isConnected) {
      patchTowerSheet(sheetElement, latestSheetModel);
    }
  };

  /**
   * Kurulu isci satirlarinin canli hucreleri (yuk, kalan), isci kimligine
   * gore. Liste her kuruldugunda bastan doluyor (`buildWorkerManageSection`).
   */
  const workerLiveCells = new Map<string, { cargo: HTMLElement; reserve: HTMLElement }>();

  /**
   * Iscilerin yukunu ve kaynakta kalani yerinde yazar; satirlari yeniden
   * yaratmaz. Bu sayilar her anlik goruntude oynuyor: liste onlar icin
   * kurulsaydi parmagin altindaki satir surekli degisirdi.
   */
  const syncWorkerRosterLive = (state: ControlState) => {
    if (workerLiveCells.size === 0) return;
    for (const row of state.workerRoster?.rows ?? []) {
      const cells = workerLiveCells.get(row.id);
      if (!cells || !cells.cargo.isConnected) continue;
      const cargo = formatWorkerCargo(row);
      if (cells.cargo.textContent !== cargo) cells.cargo.textContent = cargo;
      const reserve = formatWorkerReserve(row);
      if (cells.reserve.textContent !== reserve) cells.reserve.textContent = reserve;
    }
  };

  /**
   * Gecici bildirim (toast).
   *
   * Eleman bir kez kuruluyor ve panel yeniden kurulurken yerinde kaliyor:
   * yeniden kurma beceri sayaclari yuzunden saniyede bir olabiliyor ve her
   * seferinde sokup takmak ekran okuyucunun canli bolgeyi kaybetmesi demekti.
   * Kendi zamanlayicisi var; dalga aralarinda sahne yeni durum yollamayabiliyor
   * ve suresi dolan bildirimi kapatacak baska kimse yok.
   */
  const notice = document.createElement("p");
  notice.className = "game-controls__notice";
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  root.append(notice);

  // Gaz pedali: panel gibi yeniden kurulmuyor (gerekcesi throttle-ui.ts).
  const throttle = createThrottlePedal((value) => dispatch({ action: "setThrottle", value }));
  root.append(throttle.element);
  game.events.on("game:throttle", throttle.setActual);
  let shownNoticeId: number | undefined;
  let noticeTimer: number | undefined;

  const hideNotice = () => {
    window.clearTimeout(noticeTimer);
    noticeTimer = undefined;
    notice.classList.remove("game-controls__notice--visible");
    root.style.removeProperty("--shop-notice-height");
    // Bos birakiliyor ki ekran okuyucu gorunmeyen eski mesaji okumasin.
    notice.textContent = "";
  };

  /**
   * Bildirimi acik cekmecenin, yoksa alt barin hemen ustune oturtur.
   *
   * Cekmece akisin disinda ve boyu icerigine gore degisiyor. Sabit bir
   * `bottom` bildirimi ya cekmecenin arkasina saklar ya da oyuncunun basmak
   * uzere oldugu dugmelerin ustune bindirirdi. Yalnizca gorunurken olculuyor.
   */
  const placeNotice = () => {
    if (!notice.classList.contains("game-controls__notice--visible")) {
      return;
    }
    const shopActions = root.querySelector<HTMLElement>(".gold-shop__actions");
    if (shopActions) root.style.setProperty("--shop-notice-height", notice.offsetHeight + "px");
    const anchor = shopActions ?? root.querySelector<HTMLElement>(".game-controls__drawer, .tower-sheet--bottom")
      ?? root.querySelector<HTMLElement>(".game-controls__panel");
    if (!anchor) {
      notice.style.removeProperty("bottom");
      return;
    }
    const offset = root.getBoundingClientRect().bottom - anchor.getBoundingClientRect().top;
    notice.style.bottom = `${Math.max(0, Math.round(offset)) + 6}px`;
  };

  const syncNotice = (state: ControlState) => {
    if (!state.visible) {
      hideNotice();
      return;
    }
    const next = state.notice;
    if (!next || next.id === shownNoticeId) {
      return;
    }
    shownNoticeId = next.id;
    notice.textContent = next.text;
    notice.classList.add("game-controls__notice--visible");
    placeNotice();
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(hideNotice, next.durationMs);
  };

  /** Paneli bosaltir; bildirim ve gaz pedali yerinde kalir. */
  const clearPanel = () => {
    for (const child of Array.from(root.children)) {
      if (child !== notice && child !== throttle.element) child.remove();
    }
  };

  // Panel uzerinde basili duran parmaklar. Bos oldugu anda bekleyen yeniden
  // kurma varsa hemen yapilir.
  const pressedPointers = new Set<number>();
  let rebuildDeferred = false;

  const releasePointer = (event: PointerEvent) => {
    if (!pressedPointers.delete(event.pointerId) || pressedPointers.size > 0) {
      return;
    }
    if (rebuildDeferred && latestState) {
      // Dokunusun kendisi once bitsin: `pointerup` dinleyicileri bu olayin
      // ardindan calisiyor, paneli simdi kurarsak yine ayni tuzaga duseriz.
      queueMicrotask(() => {
        if (rebuildDeferred && latestState && pressedPointers.size === 0) {
          latestKey = "";
          render(latestState);
        }
      });
    }
  };

  /**
   * Basilan dugmeyi kisa bir sure isaretler.
   *
   * `:active` tek basina yetmiyor: dugmeler islerini `pointerup` ile yapiyor ve
   * hizli bir dokunusta basili durum bir kareden az surup gozden kaciyor.
   * Oyuncunun bastigini anlamasinin baska bir yolu yok -- sonuc gecikirse ya da
   * dugme bir sey yapmiyorsa geri bildirim hic gelmiyor.
   */
  const markButtonPressed = (target: EventTarget | null) => {
    const button = target instanceof Element ? target.closest("button") : undefined;
    if (!button || button.disabled) {
      return;
    }
    button.classList.add("is-pressed");
    window.setTimeout(() => button.classList.remove("is-pressed"), BUTTON_PRESS_FLASH_MS);
  };

  // Yakalama evresinde: parmak, dugmenin kendi dinleyicisinden ONCE kaydedilmeli.
  //
  // Kule dugmesi isini `pointerdown`da yapiyor (secim + surukleme baslangici) ve
  // sahne ayni anda yeni durumu yayinliyor. Kayit kabarcik evresinde kaldiginda
  // o an liste bos goruluyor, panel hemen yeniden kuruluyor ve parmagin altindaki
  // dugme DOM'dan cikiyordu. Dokunmatikte jestin geri kalani o kopuk dugmeye
  // gidiyor ve pencereye hic ulasmiyor: `pointerup` gelmiyor, parmak listede
  // sonsuza dek kaliyor, butun yeniden kurmalar ertelenip cekmece donuyordu --
  // ne Kuleler dugmesi ne × kapatabiliyordu, surukleme de acik kaliyordu.
  root.addEventListener("pointerdown", (event: PointerEvent) => {
    // Gazdaki parmak paneli bekletmiyor: pedal panelle birlikte kurulmuyor.
    if (throttle.element.contains(event.target as Node | null)) return;
    // Birincil isaretci ekranda baska parmak olmadigini soyluyor; kaybolmus bir
    // birakmadan kalan kayitlar paneli bir daha kilitlemesin.
    if (event.isPrimary) pressedPointers.clear();
    pressedPointers.add(event.pointerId);
    markButtonPressed(event.target);
  }, { capture: true });
  root.addEventListener("pointerup", releasePointer);
  root.addEventListener("pointercancel", releasePointer);
  window.addEventListener("pointerup", releasePointer);
  window.addEventListener("pointercancel", releasePointer);

  /** Bir onceki karede secili olan kule; secim degisimini yakalamak icin. */
  let lastSelectedTowerId: string | undefined;
  let lastChromeMeasureAt = 0;
  const scheduleChromeMeasure = () => {
    const now = performance.now();
    if (now - lastChromeMeasureAt < 400) {
      return;
    }
    lastChromeMeasureAt = now;
    queueMicrotask(syncCanvasBounds);
  };

  const getOpenDrawer = () => root.querySelector<HTMLElement>(".game-controls__drawer");

  const stopTowerScrollMomentum = () => {
    if (towerScrollMomentum) cancelAnimationFrame(towerScrollMomentum);
    towerScrollMomentum = 0;
  };

  /**
   * Birakistan sonra kayma hizla sonumlenerek suruyor. Cekmece bu sirada
   * yeniden kurulabildigi icin her karede guncel cekmece okunuyor.
   */
  const startTowerScrollMomentum = (velocity: number) => {
    stopTowerScrollMomentum();
    let speed = velocity;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(now - last, 48);
      last = now;
      speed *= Math.pow(TOWER_SCROLL_FRICTION, dt / 16.67);
      const drawer = getOpenDrawer();
      if (!drawer || Math.abs(speed) < 0.02) {
        towerScrollMomentum = 0;
        return;
      }
      const before = drawer.scrollTop;
      drawer.scrollTop = before - speed * dt;
      if (drawer.scrollTop === before) {
        towerScrollMomentum = 0;
        return;
      }
      towerScrollMomentum = requestAnimationFrame(step);
    };
    if (Math.abs(speed) >= 0.05) towerScrollMomentum = requestAnimationFrame(step);
  };

  const clearTowerGesture = () => {
    if (towerGesture) window.clearTimeout(towerGesture.holdTimer);
    towerGesture = undefined;
  };

  /**
   * Kule cekmecesini kapatir. Yeniden kurma parmak kalkana kadar erteleniyor
   * (`pressedPointers`); olay bitmeden kurulmasin diye mikro gorevde.
   */
  const closeTowersDrawer = () => {
    if (openDrawer !== "towers") return;
    openDrawer = undefined;
    queueMicrotask(() => {
      if (!latestState) return;
      latestKey = "";
      render(latestState);
    });
  };

  /** Karar verildi: parmak kuleyi aldi, yerlestirme surukleme olarak suruyor. */
  const beginTowerDrag = (towerId: string, clientX: number, clientY: number) => {
    clearTowerGesture();
    // Cekmece surukleme boyunca gorunmuyor: parmagi yakalayan dugme icinde,
    // DOM'dan cikarsa parmak kaybedilir. Birakista gercekten kapaniyor.
    getOpenDrawer()?.classList.add("game-controls__drawer--hidden");
    closeTowersDrawer();
    dispatch({ action: "selectTower", towerId });
    dispatch({ action: "towerDragStart", towerId, clientX, clientY });
  };

  const clearActiveTowerDrag = () => {
    clearTowerGesture();
    activeTowerId = "";
    activePointerId = -1;
    window.removeEventListener("pointermove", handleTowerDragMove);
    window.removeEventListener("pointerup", handleTowerDragEnd);
    window.removeEventListener("pointercancel", handleTowerDragEnd);
    window.removeEventListener("lostpointercapture", handleTowerDragLost);
  };

  /**
   * Surukleme parmagini kaybettiysek yerlestirmeyi iptal ettir.
   *
   * Sahne tarafinda surukleme yalnizca `towerDragEnd` ile kapaniyor ve o da
   * parmagin birakma olayina bagli. iOS uygulamayi arka plana aldiginda ya da
   * dokunusu kendi jestine devraldiginda o olay hic gelmiyor. Acik kalan
   * surukleme haritayi tumden kapatiyor: kule secilemiyor, ulti sutunu
   * secilemiyor, haritaya yapilan her dokunus dusuyor.
   *
   * `lostpointercapture` tarayicinin garantisi: parmak hangi sebeple elimizden
   * cikarsa ciksin geliyor. Normal birakmadan sonra da geliyor, ama o sirada
   * surukleme zaten kapanmis oluyor ve bu dal bos geciyor.
   */
  const handleTowerDragLost = () => {
    if (!activeTowerId) {
      return;
    }
    if (towerGesture) {
      // Karar verilmeden kaybedilen parmak: sahnede acik surukleme yok.
      clearActiveTowerDrag();
      return;
    }
    dispatch({ action: "towerDragCancel", towerId: activeTowerId });
    clearActiveTowerDrag();
  };

  window.addEventListener("blur", handleTowerDragLost);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      handleTowerDragLost();
    }
  });

  const handleTowerDragMove = (event: PointerEvent) => {
    if (!activeTowerId || event.pointerId !== activePointerId) {
      return;
    }
    event.preventDefault();
    const gesture = towerGesture;
    if (gesture) {
      const now = performance.now();
      if (gesture.mode === "pending") {
        const dx = event.clientX - gesture.startX;
        const dy = event.clientY - gesture.startY;
        gesture.lastX = event.clientX;
        gesture.lastY = event.clientY;
        if (Math.hypot(dx, dy) < TOWER_GESTURE_SLOP_PX) {
          return;
        }
        if (!gesture.scrollable || Math.abs(dx) > Math.abs(dy)) {
          // Yana cekme (ya da kaymayan cekmece): kule alindi.
          beginTowerDrag(activeTowerId, gesture.startX, gesture.startY);
          dispatch({ action: "towerDragMove", towerId: activeTowerId, clientX: event.clientX, clientY: event.clientY });
          return;
        }
        window.clearTimeout(gesture.holdTimer);
        gesture.mode = "scroll";
        gesture.lastAt = now;
      }
      const drawer = getOpenDrawer();
      if (drawer) drawer.scrollTop = gesture.startScroll - (event.clientY - gesture.startY);
      const dt = now - gesture.lastAt;
      if (dt > 0) {
        const instant = (event.clientY - gesture.lastY) / dt;
        gesture.velocity = gesture.velocity * 0.6 + instant * 0.4;
      }
      gesture.lastY = event.clientY;
      gesture.lastAt = now;
      return;
    }
    dispatch({ action: "towerDragMove", towerId: activeTowerId, clientX: event.clientX, clientY: event.clientY });
  };

  const handleTowerDragEnd = (event: PointerEvent) => {
    if (!activeTowerId || event.pointerId !== activePointerId) {
      return;
    }
    event.preventDefault();
    const gesture = towerGesture;
    if (gesture) {
      if (gesture.mode === "pending" && event.type === "pointerup") {
        // Dokunup birakmak: yalnizca secim; harita acilsin diye cekmece kapaniyor.
        dispatch({ action: "selectTower", towerId: activeTowerId });
        closeTowersDrawer();
      } else if (gesture.mode === "scroll" && performance.now() - gesture.lastAt < 80) {
        startTowerScrollMomentum(gesture.velocity);
      }
      clearActiveTowerDrag();
      return;
    }
    dispatch({ action: "towerDragEnd", towerId: activeTowerId, clientX: event.clientX, clientY: event.clientY });
    clearActiveTowerDrag();
  };

  /**
   * Alt bar: tek satir uc dugme, uzerinde acilan bir cekmece.
   *
   * Panel bir donem her seyi ayni anda gosteriyordu -- beceriler, ulti, kule
   * izgarasi, kart listesi, isci alimi, ulti gucu ve secili kulenin butun ayarlari.
   * Dort satir ediyordu, yaklasik 136 piksel. Haritanin boyunu belirleyen tek
   * sey ust cubuk ile panelin geriye biraktigi piksel oldugu icin harita bunun
   * bedelini oduyordu: 393 piksellik bir ekranda 325 piksel kaliyordu.
   *
   * Icerik uc cekmeceye ayrildi ve yalnizca acilan gorunuyor. Kule secilince
   * kendi cekmecesi kendiliginden aciliyor, cunku oyuncu o an onunla ilgileniyor.
   * Satis dugmesi burada degil: haritada kulenin altinda zaten acilan panelin
   * icinde, yani kulenin oldugu yerde.
   */
  type DrawerId = "towers" | "skills" | "cards" | "creative" | "worker";
  let openDrawer: DrawerId | undefined;
  /** Vitrinden kule esyasi secili mi (onceki durum): secim baslayinca cekmeceler kapaniyor. */
  let equipPickActive = false;
  /** Son cizimde haritada hedef bekleyen beceri (`ControlState.mapTargeting`). */
  let mapTargetingActive: ControlState["mapTargeting"];
  let drawerCloseSeen: number | undefined;
  let buildGroup: BuildGroup = "towers";
  let skillChoiceVisible = false;
  /**
   * Isci cekmecesinin bolumu: Yonetim (atama), Ise Al, Agac. Oyuncu secene
   * kadar bos; o zaman iscisi olan Yonetim'i, olmayan Ise Al'i gorur
   * (`getWorkerTab`). Mac boyunca hatirlaniyor, mac bitince sifirlaniyor.
   */
  type WorkerTab = "manage" | "hire" | "tree";
  let workerTab: WorkerTab | undefined;
  /**
   * Hedef secimi bitince hangi cekmece (sahibin istegi 2026-11-24: atamadan
   * sonra isci paneli acilmasin). Atama yapilinca (ya da isci kaybolunca)
   * cekmece kapanir, harita acik kalir. Vazgec secimin basladigi yere doner:
   * listeden baslayan listeye, haritadan baslayan haritaya; secim surerken
   * basilan cekmece dugmesi kendi cekmecesini acar. `pickEndDrawer` yalnizca
   * secimi arayuz bitirdiyse dolu.
   */
  let workerPickActive = false;
  let drawerBeforePick: DrawerId | undefined;
  let pickEndDrawer: { drawer: DrawerId | undefined } | undefined;
  /**
   * Isci agacinin kaydirmasi. Cekmecenin icinde dursaydi her yeniden kurulumda
   * (parmak kalkinca bekleyen kurulum dahil) agac baslangica donerdi.
   * Cekmece kapaninca sifirlaniyor (`render`).
   */
  let workerTreePan: TreePan = { x: 0, y: 0 };
  /**
   * Agacta incelenen secenek. Dokunus secimi hemen acmiyor (geri alinamaz ve
   * telefonda aciklamayi gormenin baska yolu yok): once aciklama, sonra "Ac".
   */
  let workerTreeFocus: WorkerSkillId | undefined;
  /** Yaratici cekmecenin acik sekmesi; cekmece kapansa da hatirlaniyor. */
  let creativeTab: "cards" | "items" | "wave" = "cards";
  /**
   * Kule panelindeki "Kartlar ve eşyalar" bolumunde aciklamasi acik olan
   * kalem. Panel beceri sayaclari yuzunden saniyede bir yeniden kurulabiliyor;
   * bu durum elemanin kendisinde dursaydi oyuncu okurken aciklama kapanirdi.
   * Baska bir kule secilince sifirlanir (`render`). Bolumun kendisinin acik
   * olup olmadigi panelin oteki bolumleri gibi yerel depoda.
   */
  let towerEffectFocus: string | undefined;

  const toggleDrawer = (next: DrawerId) => {
    openDrawer = openDrawer === next ? undefined : next;
    // Esya seciliyken bir cekmece acmak secimi birakiyor: serit cekmecenin
    // yerinde, ikisi birlikte duramaz. Magaza geri geliyor.
    if (latestState?.equipPick) dispatch({ action: "cancelEquip" });
    // Hedef bekleyen isci cekmecesiyle birlikte kapanir: serit gorunmezken
    // haritaya her dokunus atamaya gitmesin. Sahne durumu hemen yeniden
    // yayinliyor, asagidaki cizim onu goruyor; acilan cekmece basilan dugmenin.
    if (latestState?.workerRoster?.picking) {
      pickEndDrawer = { drawer: openDrawer };
      dispatch({ action: "cancelWorkerAssign" });
    }
    if (latestState) {
      latestKey = "";
      render(latestState);
    }
  };

  /** Cekmece kabugu: baslik satiri ve icerik. Baslik metin ya da hazir bir eleman (Isci cekmecesinin sekmeleri). */
  const makeDrawer = (title: string | HTMLElement, body: HTMLElement[], onClose: () => void) => {
    const drawer = document.createElement("div");
    drawer.className = "game-controls__drawer";
    const header = document.createElement("div");
    header.className = "game-controls__drawer-header";
    const label = typeof title === "string" ? document.createElement("span") : title;
    if (typeof title === "string") label.textContent = title;
    const close = document.createElement("button");
    close.type = "button";
    close.className = "game-controls__drawer-close";
    close.setAttribute("aria-label", t("controls.drawer.close"));
    close.textContent = "×";
    close.addEventListener("pointerup", onClose);
    header.append(label, close);
    drawer.append(header, ...body);
    return drawer;
  };

  /**
   * Ulti hazir atimi: sarj 100'e gectigi an bir kez.
   *
   * Panel sarj sayisi yuzunden saniyede birkac kez yeniden kuruluyor. Yeni
   * dugme atima bastan baslasa ayni an birkac kez atardi, hic baslamasa atim
   * yarida kesilirdi. Negatif gecikme animasyonu kaldigi yerden surduruyor;
   * sure dolunca yeni dugme hic atmiyor.
   */
  const applyUltimateReadyPulse = (button: HTMLElement, pulseAt?: number) => {
    if (pulseAt === undefined) return;
    const elapsed = performance.now() - pulseAt;
    if (!(elapsed >= 0) || elapsed >= ULTIMATE_READY_PULSE_MS) return;
    button.classList.add("is-ult-pulse");
    button.style.animationDelay = `${-Math.round(elapsed)}ms`;
  };

  /** Bir satirlik dugme grubu. */
  const makeRow = (children: HTMLElement[], className = "game-controls__row") => {
    const row = document.createElement("div");
    row.className = className;
    row.append(...children);
    return row;
  };

  const buildTowersDrawer = (state: ControlState) => {
    const grid = document.createElement("div");
    grid.className = "game-controls__tower-grid";
    const groups = [
      ["towers", t("controls.drawer.towers")], ["wall", t("controls.build.wall")], ["supply", t("controls.build.supply")]
    ] as const;
    const tabs = groups.map(([id, label]) => {
      const button = makeActionButton(label, "build-group", true, () => {
        buildGroup = id;
        render(latestState);
      });
      button.setAttribute("aria-pressed", String(buildGroup === id));
      button.dataset.buildGroup = id;
      return button;
    });
    const hint = document.createElement("p");
    hint.className = "build-guide";
    hint.textContent = t("controls.build.drag");
    const stage = getStage(state.stage);
    if (buildGroup === "towers") {
      const race = document.createElement("b");
      race.textContent = t("controls.build.race", { race: stage.raceName });
      hint.append(race);
    }
    for (const tower of state.towers ?? []) {
      const definition = getTowerDefinitionById(tower.id);
      if (definition && buildGroupFor(definition) === buildGroup) grid.append(makeTowerButton(tower, stage.race));
    }
    return { tabs: makeRow(tabs, "build-groups"), body: [hint, grid] };
  };

  /** Elle tetiklenen esyanin dugmesi: ad, ne yaptigi ve bu dalganin hakki. */
  const makeActiveItemButton = (item: ActiveItemButton, towerId?: string) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "game-controls__skill game-controls__skill--item";
    button.disabled = item.used;
    const name = document.createElement("span");
    name.className = "game-controls__skill-name";
    name.textContent = item.name;
    const hint = document.createElement("span");
    hint.className = "game-controls__skill-hint";
    hint.textContent = item.description;
    const status = document.createElement("span");
    status.className = "game-controls__skill-status";
    status.textContent = item.used ? t("controls.item.used") : item.pending ? t("controls.item.cancel") : t("controls.item.use");
    button.append(name, hint, status);
    button.addEventListener("pointerup", () => dispatch({ action: "activateItem", itemId: item.id, ...(towerId ? { towerId } : {}) }));
    return button;
  };

  const buildSkillsDrawer = (state: ControlState) => {
    const body: HTMLElement[] = [];

    const skills = (state.skills ?? []).map((skill) => {
      const button = document.createElement("button");
      button.type = "button";
      if (skill.gesture) {
        // Jestle kullanilan beceri: silahlandirma dugmesi degil, bilgi satiri.
        // Dokunus yalnizca ipucunu gosterir; beklemede de okunur kalir.
        button.className = `game-controls__skill game-controls__skill--gesture${skill.gesture.ready ? "" : " game-controls__skill--gesture-cooldown"}`;
        const name = document.createElement("span");
        name.className = "game-controls__skill-name";
        name.textContent = skill.name;
        const hint = document.createElement("span");
        hint.className = "game-controls__skill-hint";
        hint.textContent = skill.gesture.hint;
        const status = document.createElement("span");
        status.className = "game-controls__skill-status";
        status.textContent = skill.gesture.status;
        button.append(name, hint, status);
        button.addEventListener("pointerup", () => {
          // Hazir jest becerisi haritada cekiliyor (Metal Kalkan): cekmece
          // kapaniyor ki harita acik kalsin. Beklemedeyken yalnizca bilgi.
          if (skill.gesture?.ready && openDrawer === "skills") toggleDrawer("skills");
          dispatch({ action: "useSkill", slot: skill.slot });
        });
        return button;
      }
      button.className = `game-controls__skill${state.zeynepChain?.ready && !skill.disabled ? " game-controls__skill--chain-ready" : ""}${skill.mapHint ? " game-controls__skill--map-hint" : ""}`;
      button.disabled = skill.disabled;
      const skillLabel = skill.disabled ? skill.name + "\n" + skill.label : skill.label;
      if (skill.mapHint) {
        // Dugme etiketi ustte, haritadaki jest altta soluk tek satir.
        const label = document.createElement("span");
        label.className = "game-controls__skill-label";
        label.textContent = skillLabel;
        const hint = document.createElement("span");
        hint.className = "game-controls__skill-hint";
        hint.textContent = skill.mapHint;
        button.append(label, hint);
      } else {
        button.textContent = skillLabel;
      }
      button.addEventListener("pointerup", () => dispatch({ action: "useSkill", slot: skill.slot }));
      return button;
    });
    if (skills.length > 0) {
      body.push(makeRow(skills, "game-controls__skills"));
    }

    if (state.globalActiveItems) {
      body.push(makeRow(state.globalActiveItems.map((item) => makeActiveItemButton(item)), "game-controls__skills"));
    }

    // Ulti: kip secimi ya da Zeynep kademesi acikken onun yerini aliyor.
    if (state.ultimate?.choiceOpen && state.ultimate.needsChoice) {
      body.push(makeRow([
        makeActionButton(t("controls.ultimate.attack"), "game-controls__action--attack", true, () => dispatch({ action: "useUltimateMode", mode: "attack" })),
        makeActionButton(t("controls.ultimate.repair"), "game-controls__action--repair", true, () => dispatch({ action: "useUltimateMode", mode: "repair" }))
      ]));
    } else if (state.zeynepTier) {
      body.push(makeRow([
        makeTierButton(t("controls.zeynep.low"), "small", 10, state.zeynepTier.reputation, state.zeynepTier.chainReady),
        makeTierButton(t("controls.zeynep.medium"), "medium", 40, state.zeynepTier.reputation, state.zeynepTier.chainReady),
        makeTierButton(t("controls.zeynep.high"), "big", 80, state.zeynepTier.reputation, state.zeynepTier.chainReady)
      ]));
    } else if (state.ultimate) {
      const ultimateButton = makeActionButton(t("controls.ultimate.charge", { charge: state.ultimate.charge }), "game-controls__action--ultimate", state.ultimate.ready, () => dispatch({ action: "useUltimate" }));
      applyUltimateReadyPulse(ultimateButton, state.ultimate.readyPulseAt);
      body.push(makeRow([ultimateButton]));
    }
    if (state.ultimate) body.push(buildUltimatePowerRow(state.ultimate));

    // Surekli gorunen gostergeler de burada: alt barin tek satir kalmasi icin
    // her biri bir cekmecede durmali.
    const indicators: HTMLElement[] = [];
    if (state.zeynepChain) {
      const chain = document.createElement("span");
      chain.className = `game-controls__chain${state.zeynepChain.ready ? " game-controls__chain--ready" : ""}`;
      chain.textContent = t("controls.zeynep.chain", { value: state.zeynepChain.value });
      indicators.push(chain);
    }
    if (state.showOrientationToggle) {
      indicators.push(makeActionButton(
        state.orientation === "vertical" ? t("controls.orientation.vertical") : t("controls.orientation.horizontal"),
        "game-controls__orientation",
        true,
        () => dispatch({ action: "toggleAbartiOrientation" })
      ));
    }
    if (state.melisStance) {
      const stance = state.melisStance;
      const toStress = stance.current === "approval";
      const side = stance.current === "stress" ? t("controls.mode.stress") : t("controls.mode.approval");
      indicators.push(makeActionButton(
        stance.evolutionCost !== undefined
          ? t("controls.melis.stance", { side, stress: Math.floor(stance.stress), cost: stance.evolutionCost })
          : t("controls.melis.stanceDone", { side }),
        "game-controls__melis-stance",
        true,
        () => dispatch({ action: "setMelisStance", stance: toStress ? "stress" : "approval" })
      ));
    }
    if (indicators.length > 0) {
      body.push(makeRow(indicators));
    }
    if (state.melisSpectrum) {
      body.push(makeMelisSpectrum(state.melisSpectrum));
    }

    return body;
  };

  /** Acik bolum: oyuncunun sectigi, yoksa iscisi olana Yonetim, olmayana Ise Al. */
  const getWorkerTab = (state: ControlState): WorkerTab => workerTab ?? ((state.workerRoster?.rows.length ?? 0) > 0 ? "manage" : "hire");

  /**
   * Isci cekmecesi: Yonetim (atama), Ise Al, Agac. Bolum dugmeleri baslik
   * satirinda, kapatma dugmesinin yaninda: cekmece 300 px'te kesiliyor ve
   * ayri bir sekme satiri agaca kalan yeri yerdi.
   *
   * Haritada hedef beklenirken cekmece tek satirlik bir seride iniyor
   * (`buildWorkerPickStrip`); atama ya da iptalden sonra Yonetim'e doner.
   */
  const buildWorkerDrawer = (state: ControlState): { id: string; drawer: HTMLElement } => {
    const picking = state.workerRoster?.picking;
    if (picking) return { id: "worker:pick", drawer: buildWorkerPickStrip(picking) };
    const tab = getWorkerTab(state);
    const tabs = document.createElement("div");
    tabs.className = "worker-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", t("controls.workerTab.label"));
    const makeTab = (id: WorkerTab, label: string) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `worker-tab${tab === id ? " is-active" : ""}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(tab === id));
      button.textContent = label;
      // Brifing (tutorial.ts) bolum dugmesini etiketinden bagimsiz bulsun.
      button.dataset.workerTab = id;
      button.addEventListener("pointerup", () => {
        if (tab === id) return;
        workerTab = id;
        latestKey = "";
        render(latestState);
      });
      return button;
    };
    tabs.append(
      makeTab("manage", t("controls.workerTab.manage")),
      makeTab("hire", t("controls.workerTab.hire")),
      makeTab("tree", t("controls.workerTab.tree"))
    );
    const body = tab === "manage" ? buildWorkerManageSection(state) : tab === "hire" ? buildWorkerHireSection(state) : buildWorkerDevelopmentDrawer(state);
    const drawer = makeDrawer(tabs, body, () => toggleDrawer("worker"));
    drawer.classList.add("game-controls__drawer--worker", `game-controls__drawer--worker-${tab}`);
    drawer.setAttribute("aria-label", t("controls.drawer.worker"));
    return { id: `worker:${tab}`, drawer };
  };

  /**
   * Yonetim: oyuncunun iscileri. Satira dokunmak isciyi secer; hedef haritada
   * gosterilir. Satirlar yalnizca yapi degisince (isci, is, hedef) yeniden
   * kurulur -- o da parmak basili degilken (`render`). Yuk ve kalan miktar
   * `syncWorkerRosterLive` ile yerinde yazilir.
   */
  const buildWorkerManageSection = (state: ControlState) => {
    const rows = state.workerRoster?.rows ?? [];
    const intro = document.createElement("p");
    intro.className = "worker-list__intro";
    intro.textContent = t(rows.length > 0 ? "controls.roster.intro" : "controls.roster.empty");
    const list = document.createElement("div");
    list.className = "worker-list";
    for (const row of rows) {
      const text = describeWorkerRow(row);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `worker-row worker-row--${row.role}${row.depleted ? " is-depleted" : ""}`;
      button.dataset.workerId = row.id;
      const main = document.createElement("span");
      main.className = "worker-row__main";
      const title = document.createElement("strong");
      title.textContent = text.title;
      const detail = document.createElement("small");
      detail.textContent = text.detail;
      main.append(title, detail);
      const live = document.createElement("span");
      live.className = "worker-row__live";
      const cargo = document.createElement("span");
      cargo.textContent = formatWorkerCargo(row);
      const reserve = document.createElement("span");
      reserve.className = "worker-row__reserve";
      reserve.textContent = formatWorkerReserve(row);
      live.append(cargo, reserve);
      button.append(main, live);
      button.addEventListener("pointerup", () => dispatch({ action: "selectWorker", workerId: row.id }));
      workerLiveCells.set(row.id, { cargo, reserve });
      list.append(button);
    }
    const ban = state.workerBan ? [buildWorkerBanRow(state.workerBan)] : [];
    return rows.length > 0 ? [intro, list, ...ban] : [intro, ...ban];
  };

  /**
   * Hedef seridi: cekmecenin yerinde tek satir. Harita gorunur ve dokunulur
   * kaliyor; serit yalnizca ne beklendigini soyluyor ve vazgecmeyi sunuyor.
   * Tek tip isci: urun secimi yok, her isci her yere atanabiliyor; uygun
   * yerler haritada isin renginde halkali (`renderWorkerPickMarks`).
   */
  const buildWorkerPickStrip = (picking: NonNullable<WorkerRosterState["picking"]>) => {
    const strip = document.createElement("div");
    strip.className = "game-controls__drawer worker-pick";
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", t("controls.roster.pickLabel"));
    const line = document.createElement("div");
    line.className = "worker-pick__line";
    const hint = document.createElement("p");
    hint.className = "worker-pick__hint";
    const who = document.createElement("strong");
    who.textContent = t("controls.roster.title", { n: picking.order, role: formatWorkerRole(picking.role, picking.postKind) });
    const what = document.createElement("span");
    what.textContent = getWorkerPickHint();
    hint.append(who, what);
    // Vazgec secimin basladigi yere donduruyor (liste ya da harita).
    line.append(hint, makeActionButton(t("controls.roster.cancel"), "worker-pick__cancel", true, () => {
      pickEndDrawer = { drawer: drawerBeforePick };
      dispatch({ action: "cancelWorkerAssign" });
    }));
    strip.append(line);
    return strip;
  };

  /**
   * Esya takma seridi: vitrinden kule esyasi secilince magaza ve cekmeceler
   * kapaniyor, bu tek satir cekmecenin yerinde duruyor (isci hedef seridiyle ayni
   * dil). Harita gorunur ve dokunulur; takilabilecek kuleler haritada halkali
   * (`renderEquipPickMarks`), takilamayanlar soluk. Serit esyanin adini,
   * bedelini, kac kuleye takilabildigini ve vazgecmeyi sunuyor; vazgecince
   * magaza geri geliyor, altin kesilmiyor.
   */
  const buildEquipPickStrip = (pick: NonNullable<ControlState["equipPick"]>) => {
    const strip = document.createElement("div");
    strip.className = "game-controls__drawer worker-pick equip-pick";
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", t("controls.equip.pickLabel"));
    const line = document.createElement("div");
    line.className = "worker-pick__line";
    const hint = document.createElement("p");
    hint.className = "worker-pick__hint";
    const what = document.createElement("strong");
    what.textContent = `${pick.itemName} · ${pick.price}g`;
    const how = document.createElement("span");
    how.textContent = pick.targets > 0 ? t("controls.equip.pickHint", { n: pick.targets }) : t("controls.equip.noTarget");
    hint.append(what, how);
    line.append(hint, makeActionButton(t("controls.equip.cancel"), "worker-pick__cancel", true, () => dispatch({ action: "cancelEquip" })));
    strip.append(line);
    return strip;
  };

  /** Baslangic binasi seridi: siradaki bina, bedeli ve ne yapilacagi. Vazgec yok; dokunulan kareye kuruluyor. */
  const buildStarterStrip = (starter: NonNullable<ControlState["starterBuild"]>) => {
    const strip = document.createElement("div");
    strip.className = "game-controls__drawer worker-pick starter-build";
    strip.setAttribute("role", "status");
    const hint = document.createElement("p");
    hint.className = "worker-pick__hint";
    const what = document.createElement("strong");
    what.textContent = t("controls.starter.title", { step: starter.step, total: starter.total, name: starter.name, cost: starter.cost });
    const how = document.createElement("span");
    how.textContent = t("controls.starter.hint");
    hint.append(what, how);
    strip.append(hint);
    return strip;
  };

  /**
   * Ise Al: alim dugmesi. Eskiden ayri bir dugmenin
   * actigi tam ekran perdeydi; artik cekmecenin bir bolumu. Tek tip isci
   * (sahibin istegi 2026-11-24): uzmanlik secimi yok; alinan isci secili
   * geliyor ve haritada bir kaynaga ya da binaya dokunmak isini veriyor.
   */
  const buildWorkerHireSection = (state: ControlState) => {
    const hire = state.workerHire;
    if (!hire) return [];
    const body: HTMLElement[] = [];
    const intro = document.createElement("p");
    intro.className = "worker-hire__intro";
    intro.textContent = t("controls.workerHire.intro", { hired: hire.hired });
    body.push(intro);
    body.push(makeActionButton(
      t("controls.workerHire.button", { cost: hire.cost }),
      "game-controls__worker-hire",
      hire.affordable,
      () => dispatch({ action: "hireWorker" })
    ));
    const note = document.createElement("p");
    note.className = "worker-hire__note";
    note.textContent = t("controls.workerHire.description");
    body.push(note);
    return body;
  };

  /** Agactaki secenegin rolu ve hucresi. */
  const findWorkerDevelopmentOption = (skillId: WorkerSkillId) => {
    for (const role of ACTIVE_WORKER_ROLES) {
      const index = WORKER_DEVELOPMENT_CELLS[role].findIndex((cell) => cell.options?.some((option) => option.id === skillId));
      const option = index < 0 ? undefined : WORKER_DEVELOPMENT_CELLS[role][index].options?.find((entry) => entry.id === skillId);
      if (option) return { role, index, option };
    }
    return undefined;
  };

  /**
   * Secenegin durumu, sunucunun `unlockWorkerDevelopment` kuraliyla ayni:
   * hucreler sirayla, her hucreden tek secim, derinlestirme yonunu istiyor.
   */
  const getWorkerDevelopmentStatus = (
    development: NonNullable<ControlState["workerDevelopment"]>,
    role: HirableWorkerRole,
    index: number,
    option: WorkerSkillChoice
  ): { kind: "selected" | "available" | "locked"; text: string } => {
    const owned = development.selectedSkillIds.filter((skill) => isWorkerSkillForRole(role, skill));
    const cost = WORKER_DEVELOPMENT_XP_COSTS[index];
    if (owned.includes(option.id)) return { kind: "selected", text: t("controls.workerTree.selected") };
    if (owned.length > index) return { kind: "locked", text: t("controls.workerTree.otherTaken") };
    if (option.requires && !owned.includes(option.requires) && owned.length === index) {
      return { kind: "locked", text: t("controls.workerTree.requires", { name: getWorkerSkill(option.requires)?.name ?? t("controls.workerTree.previousPath") }) };
    }
    if (owned.length < index) return { kind: "locked", text: t("controls.workerTree.unlockEarlier", { index, cost }) };
    if (development.experience < cost) return { kind: "locked", text: t("controls.workerTree.notEnoughXp", { xp: Math.floor(development.experience), cost }) };
    return { kind: "available", text: t("controls.workerTree.available", { cost }) };
  };

  const buildWorkerDevelopmentDrawer = (state: ControlState) => {
    const development = state.workerDevelopment;
    if (!development) return [];
    const intro = document.createElement("p");
    intro.className = "worker-development__intro";
    intro.textContent = t("controls.workerTree.intro", { xp: Math.floor(development.experience) });
    const viewport = document.createElement("div");
    viewport.className = "worker-development__viewport";
    viewport.title = t("controls.workerTree.pan");
    const canvas = document.createElement("div");
    canvas.className = "worker-development__tree";
    const origin = document.createElement("div");
    origin.className = "worker-development__origin";
    const originLabel = document.createElement("span");
    originLabel.append(t("controls.workerTree.originTop"), document.createElement("br"), t("controls.workerTree.originBottom"));
    origin.append(originLabel);
    canvas.append(origin);
    for (const role of ACTIVE_WORKER_ROLES) {
      const section = document.createElement("section");
      section.className = `worker-development__role worker-development__role--${role}`;
      const heading = document.createElement("strong");
      heading.textContent = WORKER_ROLE_LABELS[role];
      section.append(heading);
      const path = document.createElement("div");
      path.className = "worker-development__path";
      WORKER_DEVELOPMENT_CELLS[role].forEach((cell, index) => {
        const row = document.createElement("div");
        const gamechanger = index % 3 === 2;
        row.className = `worker-development__cell worker-development__cell--choice${gamechanger ? " worker-development__cell--gamechanger" : ""}`;
        const marker = document.createElement("span");
        marker.className = "worker-development__marker";
        marker.textContent = String(index + 1);
        row.append(marker);
        const fork = document.createElement("div");
        fork.className = "worker-development__fork";
        for (const option of cell.options ?? []) {
          const status = getWorkerDevelopmentStatus(development, role, index, option);
          const button = makeActionButton(`${option.name}${status.kind === "selected" ? " ✓" : ""}`, `game-controls__worker-development is-${status.kind}`, true, () => {
            workerTreeFocus = option.id;
            for (const focused of canvas.querySelectorAll(".is-focused")) focused.classList.remove("is-focused");
            button.classList.add("is-focused");
            renderWorkerTreeDetail();
          });
          button.dataset.skillId = option.id;
          button.title = `${option.description} · ${WORKER_DEVELOPMENT_XP_COSTS[index]} XP`;
          if (option.id === workerTreeFocus) button.classList.add("is-focused");
          fork.append(button);
        }
        row.append(fork);
        path.append(row);
      });
      section.append(path);
      canvas.append(section);
    }
    viewport.append(canvas);
    // Incelenen secenegin ayrintisi: aciklama, bedel, durum ve "Ac". Agacin
    // penceresinin icinde: cekmece 300 px'te kesiliyor ve agacin altina konan
    // bir kutu telefonda ancak kaydirinca gorunuyordu.
    const detail = document.createElement("div");
    detail.className = "worker-development__detail";
    const renderWorkerTreeDetail = () => {
      detail.replaceChildren();
      const focus = workerTreeFocus ? findWorkerDevelopmentOption(workerTreeFocus) : undefined;
      detail.hidden = !focus;
      if (!focus) return;
      const status = getWorkerDevelopmentStatus(development, focus.role, focus.index, focus.option);
      const title = document.createElement("strong");
      title.textContent = t("controls.workerTree.detailTitle", { role: WORKER_ROLE_LABELS[focus.role], n: focus.index + 1, name: focus.option.name });
      const close = makeActionButton("×", "worker-development__detail-close", true, () => {
        workerTreeFocus = undefined;
        for (const focused of canvas.querySelectorAll(".is-focused")) focused.classList.remove("is-focused");
        renderWorkerTreeDetail();
      });
      close.setAttribute("aria-label", t("controls.workerTree.closeDetail"));
      const body = document.createElement("p");
      body.textContent = focus.option.description;
      const state = document.createElement("small");
      state.className = `worker-development__detail-state is-${status.kind}`;
      state.textContent = status.text;
      detail.append(close, title, body, state);
      if (status.kind === "available") {
        detail.append(makeActionButton(t("controls.workerTree.unlock", { cost: WORKER_DEVELOPMENT_XP_COSTS[focus.index] }), "worker-development__unlock", true, () => {
          dispatch({ action: "unlockWorkerDevelopment", role: focus.role, skillId: focus.option.id });
        }));
      }
    };
    renderWorkerTreeDetail();
    viewport.append(detail);
    // Kaydirma `workerTreePan`ta: cekmece yeniden kurulunca agac yerinde kaliyor.
    const applyTransform = () => { canvas.style.transform = formatTreePanTransform(workerTreePan); };
    applyTransform();
    // Surukleme her yerden basliyor, dugmenin ustunden de: esigi asinca
    // isaretci pencereye yakalaniyor ve dugmenin `pointerup`u hic gelmiyor.
    let activePointer: number | undefined;
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originPan: TreePan = { x: 0, y: 0 };
    let bounds: TreePanBounds | undefined;
    viewport.addEventListener("pointerdown", (event) => {
      // Ayrinti kutusu agacin ustunde duruyor ama agacin parcasi degil.
      if (event.target instanceof Element && event.target.closest(".worker-development__detail")) return;
      if (activePointer !== undefined) return;
      activePointer = event.pointerId;
      dragging = false;
      startX = event.clientX;
      startY = event.clientY;
      originPan = { ...workerTreePan };
      bounds = undefined;
    });
    viewport.addEventListener("pointermove", (event) => {
      if (event.pointerId !== activePointer) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (!dragging) {
        if (!exceedsTreeDragThreshold(dx, dy)) return;
        dragging = true;
        viewport.setPointerCapture(event.pointerId);
        viewport.classList.add("is-dragging");
      }
      // Olculer surukleme basina bir kez: her harekette okumak yerlesimi zorlar.
      bounds ??= {
        treeWidth: canvas.offsetWidth,
        treeHeight: canvas.offsetHeight,
        viewportWidth: viewport.clientWidth,
        viewportHeight: viewport.clientHeight
      };
      workerTreePan = clampTreePan({ x: originPan.x + dx, y: originPan.y + dy }, bounds);
      applyTransform();
    });
    const release = (event: PointerEvent) => {
      if (event.pointerId !== activePointer) return;
      activePointer = undefined;
      if (!dragging) return;
      dragging = false;
      if (viewport.hasPointerCapture?.(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
      viewport.classList.remove("is-dragging");
    };
    viewport.addEventListener("pointerup", release);
    viewport.addEventListener("pointercancel", release);
    const hint = document.createElement("small");
    hint.className = "worker-development__hint";
    hint.textContent = t("controls.workerTree.hint");
    return [intro, viewport, hint];
  };

  /** Isci yol yasagi kipi: Isci cekmecesinin Yonetim bolumunun sonunda. */
  const buildWorkerBanRow = (ban: NonNullable<ControlState["workerBan"]>) => makeRow([makeActionButton(
    ban.active ? t("controls.workerBan.active") : ban.count > 0 ? t("controls.workerBan.idleCount", { count: ban.count }) : t("controls.workerBan.idle"),
    "game-controls__worker-ban",
    true,
    () => dispatch({ action: "toggleWorkerBanMode" })
  )]);

  /**
   * Ulti gucu: mevcut carpan ve siradaki bedel ayni dugmede. Oyuncunun
   * karsilastirdigi sey bu ikisi. Beceriler cekmecesinde ultinin altinda.
   */
  const buildUltimatePowerRow = (ulti: NonNullable<ControlState["ultimate"]>) => makeRow([makeActionButton(
    ulti.powerSeconds
      ? ulti.upgradeCost === undefined
        ? t("controls.ultimate.secondsMax", { seconds: formatSeconds(ulti.powerSeconds.now) })
        : t("controls.ultimate.seconds", { seconds: formatSeconds(ulti.powerSeconds.now), next: formatSeconds(ulti.powerSeconds.next), cost: ulti.upgradeCost })
      : ulti.upgradeCost === undefined
      ? t("controls.ultimate.powerMax", { multiplier: ulti.powerMultiplier })
      : t("controls.ultimate.power", { multiplier: ulti.powerMultiplier, next: ulti.powerMultiplier * 2, cost: ulti.upgradeCost }),
    "game-controls__ultimate-power",
    ulti.canUpgrade,
    () => dispatch({ action: "upgradeUltimatePower" })
  )]);

  /**
   * Oyuncunun sectigi kartlar (Kartlar cekmecesi).
   *
   * Kart secildikten sonra ne yaptigini gormenin bir yolu yoktu; oyuncu kendi
   * kurulusunu hatirlamak zorundaydi. Aciklama hep acik: satirlar dugme
   * degil, uzerinden surukleyince cekmece kayiyor, uzerine gelmek de
   * dokunmatikte yok.
   */
  const buildOwnedCards = (state: ControlState) => {
    const ids = state.ownedCardIds ?? [];
    const section = document.createElement("div");
    section.className = "owned-cards";
    if (ids.length === 0) {
      const empty = document.createElement("p");
      empty.className = "owned-cards__empty";
      empty.textContent = t("controls.ownedCards.empty");
      section.append(empty);
      return section;
    }
    for (const [cardId, count] of countIds(ids)) {
      const card = getCardDefinition(cardId);
      const name = card?.name ?? cardId;
      const row = document.createElement("div");
      // Epik kartin satiri kendi cercevesiyle: destede cevrim kartini
      // digerlerinden ayirmanin tek isareti etiket olmasin.
      const rarity = card ? getCardRarity(card) : undefined;
      row.className = rarity === "epic" ? "owned-cards__card owned-cards__card--epic"
        : rarity === "legendary" ? "owned-cards__card owned-cards__card--legendary"
          : "owned-cards__card";
      const title = document.createElement("strong");
      title.textContent = count > 1 ? `${name} ×${count}` : name;
      row.append(title);
      if (card) {
        const tags = document.createElement("span");
        tags.className = "owned-cards__tags";
        tags.textContent = formatCardTags(card);
        const description = document.createElement("small");
        description.textContent = card.description;
        row.append(tags, description);
      }
      section.append(row);
    }
    return section;
  };

  /**
   * "Bu kuleye etki edenler": sahibinin destesinden bu kuleye isleyen
   * kartlar ve takili esyalar.
   *
   * Aciklama dokununca aciliyor. Esyalar bir donem yalnizca `title` ile
   * aciklaniyordu ve telefonda o metne ulasmanin yolu yoktu. Kule panelinin
   * bir bolumu: baslik satiri kapaliyken de sayilari ve esya yuvasini
   * gosteriyor; kalemler kompakt cipler.
   */
  const buildTowerEffects = (state: ControlState) => {
    const ownerIds = state.towerCards?.ownerCardIds ?? [];
    const items = state.equippedItems ?? [];
    const capacity = state.equippedCapacity ?? 0;

    const panel = createTowerSheetPanel(
      state.selectedTowerId ?? "",
      "cards",
      t("controls.towerEffects.title"),
      t("controls.towerEffects.summary", { cards: ownerIds.length, items: capacity > 0 ? `${items.length}/${capacity}` : items.length })
    );
    const section = panel.content;
    section.classList.add("tower-effects");

    type Entry = { key: string; name: string; count: number; description: string; legendary?: boolean };
    const cardEntries = (prefix: string, ids: readonly string[]): Entry[] => Array.from(countIds(ids), ([cardId, count]) => {
      const card = getCardDefinition(cardId);
      return { key: `${prefix}:${cardId}`, name: card?.name ?? cardId, count, description: card?.description ?? "", legendary: card ? getCardRarity(card) === "legendary" : false };
    });
    const itemCounts = countIds(items.map((item) => item.id));
    const itemEntries: Entry[] = Array.from(itemCounts, ([itemId, count]) => {
      const item = items.find((candidate) => candidate.id === itemId);
      return { key: `item:${itemId}`, name: item?.name ?? itemId, count, description: item?.description ?? "", legendary: isLegendaryShopItem(itemId) };
    });

    const shown: Entry[] = [];
    const addGroup = (label: string, entries: Entry[], emptyText?: string, items = false) => {
      if (entries.length === 0 && !emptyText) return;
      const group = document.createElement("div");
      // Esya grubu iki kat yaziyla (bkz. style.css `tower-effects__group--items`).
      group.className = items ? "tower-effects__group tower-effects__group--items" : "tower-effects__group";
      const header = document.createElement("span");
      header.className = "tower-items__header";
      header.textContent = label;
      group.append(header);
      if (entries.length === 0) {
        const empty = document.createElement("span");
        empty.className = "tower-items__empty";
        empty.textContent = emptyText ?? "";
        group.append(empty);
      }
      for (const entry of entries) {
        shown.push(entry);
        const active = towerEffectFocus === entry.key;
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `tower-effects__chip${entry.legendary ? " tower-effects__chip--legendary" : ""}${active ? " is-active" : ""}`;
        chip.setAttribute("aria-pressed", String(active));
        chip.textContent = entry.count > 1 ? `${entry.name} ×${entry.count}` : entry.name;
        chip.addEventListener("pointerup", () => {
          towerEffectFocus = active ? undefined : entry.key;
          latestKey = "";
          render(latestState);
        });
        group.append(chip);
      }
      section.append(group);
    };

    addGroup(t("controls.towerEffects.cards"), cardEntries("card", ownerIds), t("controls.towerEffects.noCards"));
    addGroup(
      capacity > 0 ? t("controls.towerEffects.itemsCapacity", { count: items.length, capacity }) : t("controls.towerEffects.items"),
      itemEntries,
      t("controls.towerEffects.noItems"),
      true
    );

    const focused = shown.find((entry) => entry.key === towerEffectFocus);
    if (focused) {
      const detail = document.createElement("p");
      detail.className = focused.key.startsWith("item:") ? "tower-effects__detail tower-effects__detail--item" : "tower-effects__detail";
      detail.textContent = `${focused.name}: ${focused.description}`;
      section.append(detail);
    }
    return panel.wrapper;
  };

  /** Etiketli bir ayar satiri: solda ad, sagda denetim. */
  const makeControlRow = (label: string, control: HTMLElement, id?: string) => {
    const row = document.createElement("div");
    row.className = "ts-control";
    const name = document.createElement(id ? "label" : "span");
    name.className = "ts-control__label";
    name.textContent = label;
    if (id && name instanceof HTMLLabelElement) name.htmlFor = id;
    row.append(name, control);
    return row;
  };

  /**
   * Kulenin ayarlari: performans kolu, hedefleme, lojistik, bekleme, kapi,
   * Yeralti kipi. Hepsi eskiden cekmecede alt alta duruyordu; simdi panelin
   * katlanir bir bolumu, etiketli satirlar. Sahibi olmayan oyuncuda
   * denetimler kapali ama gorunur: takim arkadasi ne secildigini okuyabiliyor.
   */
  const buildTowerControls = (state: ControlState) => {
    const rows: HTMLElement[] = [];
    if (state.targeting) {
      const id = "tower-sheet-targeting";
      const select = document.createElement("select");
      select.id = id;
      select.className = "game-controls__targeting";
      for (const mode of state.targeting.modes) {
        const option = document.createElement("option");
        option.value = mode;
        option.textContent = formatTargeting(mode);
        option.selected = mode === state.targeting.current;
        select.append(option);
      }
      select.disabled = Boolean(state.towerSheet?.readOnly);
      select.addEventListener("change", () => dispatch({ action: "setTargeting", targetingMode: select.value }));
      rows.push(makeControlRow(t("controls.targeting.label"), select, id));
    }
    if (state.performance) {
      rows.push(makePerformanceSlider(state.performance));
    }
    if (state.underworldMode) {
      rows.push(makeControlRow(t("controls.tower.underworldMode"), makeRow([
        makeUnderworldModeButton(t("controls.mode.approval"), "approval", state.underworldMode),
        makeUnderworldModeButton(t("controls.mode.stress"), "stress", state.underworldMode)
      ], "game-controls__underworld-mode")));
    }
    if (state.gate) {
      const gate = state.gate;
      rows.push(makeControlRow(gate.open ? t("controls.tower.gateOpen") : t("controls.tower.gateClosed"), makeActionButton(
        gate.open ? t("controls.tower.gateSeal") : t("controls.tower.gateBuild"),
        "game-controls__underworld-mode-button",
        gate.canEdit,
        () => dispatch({ action: "toggleWallGate" })
      )));
    }
    if (state.ammoLogistics) {
      const onOff = state.ammoLogistics.enabled ? t("controls.tower.on") : t("controls.tower.off");
      const logistics = makeActionButton(
        onOff,
        `game-controls__underworld-mode-button ts-toggle${state.ammoLogistics.enabled ? " is-active" : ""}`,
        state.ammoLogistics.canEdit,
        () => dispatch({ action: "toggleAmmoLogistics" })
      );
      logistics.setAttribute("aria-pressed", String(state.ammoLogistics.enabled));
      logistics.setAttribute("aria-label", t("controls.tower.ammoFlowState", { state: onOff }));
      rows.push(makeControlRow(t("controls.tower.ammoFlow"), logistics));
    }
    if (state.logisticsPriority) {
      const priority = state.logisticsPriority;
      const group = makeRow((["critical", "normal", "low"] as const).map((value) => {
        const button = makeActionButton(
          { critical: t("controls.tower.priorityCritical"), normal: t("controls.tower.priorityNormal"), low: t("controls.tower.priorityLow") }[value],
          `game-controls__underworld-mode-button ts-toggle${priority.value === value ? " is-active" : ""}`,
          priority.canEdit,
          () => dispatch({ action: "setLogisticsPriority", priority: value })
        );
        button.setAttribute("aria-pressed", String(priority.value === value));
        return button;
      }), "game-controls__underworld-mode ts-segmented");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", t("controls.tower.priority"));
      rows.push(makeControlRow(t("controls.tower.priority"), group));
    }
    if (state.standby) {
      const standby = state.standby;
      rows.push(makeControlRow(standby.active ? t("controls.tower.standby") : standby.waking ? t("controls.tower.warming") : t("controls.tower.running"), makeActionButton(
        standby.active ? t("controls.tower.wake") : standby.waking ? t("controls.tower.warmingButton") : t("controls.tower.sleep"),
        "game-controls__underworld-mode-button",
        standby.canEdit && !standby.waking,
        () => dispatch({ action: "toggleTowerStandby" })
      )));
    }
    if (rows.length === 0) return undefined;
    const summary = [
      state.targeting ? formatTargeting(state.targeting.current) : undefined,
      state.performance ? t("controls.tower.summaryPerformance", { v: formatPerformancePercent(state.performance.percent) }) : undefined,
      state.standby?.active ? t("controls.tower.summaryStandby") : undefined
    ].filter(Boolean).join(" · ");
    const panel = createTowerSheetPanel(state.selectedTowerId ?? "", "controls", t("controls.tower.settings"), summary);
    panel.content.append(...rows);
    return panel.wrapper;
  };

  /**
   * Cephaneligin uretim secicisi. Ayarlar bolumunun en altindaydi: oyuncu
   * binaya ilk dokundugunda en cok degistirdigi sey bu, ve kaydirmadan
   * gorunmuyordu. Simdi basligin hemen altinda, katlanmayan tek satir.
   * Secenekler kule cekmecesi ve panelinin okudugu isaretle eslesiyor.
   */
  const buildProductionPicker = (state: ControlState) => {
    if (!state.productionAmmo) return undefined;
    const production = state.productionAmmo;
    const block = document.createElement("div");
    block.className = "ts-production";
    const label = document.createElement("span");
    label.className = "ts-production__label";
    label.id = `ts-production-${state.selectedTowerId ?? ""}`.replace(/[^a-zA-Z0-9_-]/g, "_");
    label.textContent = t("controls.tower.production");
    const selected = (ammoType: AmmoType) => !production.auto && production.value === ammoType;
    const auto = makeActionButton(t("controls.tower.productionAuto"),
      `game-controls__underworld-mode-button ts-toggle ts-production__auto${production.auto ? " is-active" : ""}`,
      production.canEdit, () => dispatch({ action: "setFactoryProduction", ammoType: "auto" }));
    auto.setAttribute("aria-pressed", String(production.auto));
    const group = makeRow([auto, ...AMMO_TYPE_ORDER.map(ammoType => {
      // Ad tek kaynaktan: tasiyicinin urun dugmesi, kule cekmecesi, panel ve
      // ogretici ayni `ammoTypeLabels` adini yaziyor.
      const button = makeActionButton(ammoTypeLabels[ammoType],
        `game-controls__underworld-mode-button ts-toggle${selected(ammoType) ? " is-active" : ""}`,
        production.canEdit, () => dispatch({ action: "setFactoryProduction", ammoType }));
      // Kule cekmecesi ve paneli turu katalog adiyla ve bu isaretle yaziyor;
      // oyuncu kuleyle cephaneligi isaretten eslestiriyor.
      button.prepend(makeAmmoMarker(ammoType));
      button.setAttribute("aria-pressed", String(selected(ammoType)));
      return button;
    })], "game-controls__underworld-mode ts-segmented ts-production__options");
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", label.id);
    const plan = document.createElement("p");
    plan.className = "ts-production__plan";
    plan.textContent = t(production.types.length > 1 ? "controls.tower.productionTurns" : "controls.tower.productionOnly",
      { ammo: production.types.map((type) => ammoTypeLabels[type]).join(" → ") });
    block.append(label, group, plan);
    return block;
  };

  /**
   * Secili kulenin paneli.
   *
   * Eskiden tek satira " | " ile dizilmis bir metin ("Toplam hasar: 412 |
   * Anlik DPS: 3.1 | Muhimmat: 12/40 | ...") ve altinda alt alta dugmelerdi.
   * Simdi ust satirda dort ana sayi, altinda katlanir bolumler (Saldiri,
   * Nisan, Etkiler, Kaynak, Gelisim, Kartlar ve esyalar, Ayarlar), en altta
   * sabit Gelistir/Onar/Sat seridi: kaydirma ne kadar asagida olursa olsun
   * ana dugmeler gorunur. Sayilar sunucunun blogundan (`tower:stats`).
   */
  const buildTowerSheet = (state: ControlState, model: TowerSheetModel) => {
    const lead: HTMLElement[] = [];
    // Yaratici modda seviye bir dugme dizisi: yukseltme yolu tek tek ilerliyor
    // ve bedel istiyor, burasi dogrudan yaziyor.
    if (state.creative && state.selectedPlacedTowerId) {
      const levels = document.createElement("div");
      levels.className = "creative__levels";
      const definition = Object.values(towerCatalog).flat().find((tower) => tower.id === state.towerSheet?.definitionId);
      const maxLevel = definition ? getTowerMaxLevel(definition) : 10;
      for (let level = 1; level <= maxLevel; level += 1) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `creative__level${state.creative.selectedTowerLevel === level ? " creative__level--active" : ""}`;
        button.textContent = String(level);
        button.addEventListener("pointerup", () => dispatch({ action: "creativeLevel", level }));
        levels.append(button);
      }
      lead.push(levels);
    }
    // Cephaneligin uretim secimi en ustte: basligin hemen altinda, stoktan once.
    const production = buildProductionPicker(state);
    if (production) lead.unshift(production);
    // Elle tetiklenen takili esyalar: savasta aranmasin diye sekmelerin ustunde.
    if (state.towerActiveItems) {
      lead.push(makeRow(state.towerActiveItems.map((item) => makeActiveItemButton(item, state.selectedTowerId)), "game-controls__skills"));
    }

    // Takili esyalar da burada: takilan esya sokulemedigi icin liste salt
    // okunur, yalnizca aciklamasi acilir.
    // Kartlar ve esyalar Etkiler sekmesinde, ayarlar Ayarlar sekmesinde (`tower-sheet`).
    const effects = buildTowerEffects(state);
    effects.dataset.sheetTab = "effects";
    const tail: HTMLElement[] = [effects];
    const controls = buildTowerControls(state);
    if (controls) {
      controls.dataset.sheetTab = "settings";
      tail.push(controls);
    }

    // Satis haritadaki kule panelinde de duruyor ama tek yeri orasi olamaz:
    // haritanin alt sirasindaki bir kulenin paneli tam bu panelin altina
    // dusuyor. Serit sabit: bolumler ne kadar uzarsa uzasin gorunur.
    const actions: HTMLElement[] = [
      makeActionButton(state.upgrade?.label ?? t("controls.tower.upgrade"), "game-controls__action--upgrade", Boolean(state.upgrade?.enabled), () => dispatch({ action: "upgradeTower" }))
    ];
    if (state.repair) {
      actions.push(makeActionButton(state.repair.label, "game-controls__action--repair", state.repair.enabled, () => dispatch({ action: "repairStructure" })));
    }
    if (state.surround) {
      actions.push(makeActionButton(state.surround.label, "game-controls__action--surround", state.surround.enabled, () => dispatch({ action: "surroundTower" })));
    }
    if (state.sell) {
      actions.push(makeActionButton(state.sell.label, "game-controls__action--sell", state.sell.enabled, () => dispatch({ action: "sellTower" })));
    }
    const footer = makeRow(actions, "tower-sheet__actions");

    const sheet = document.createElement("section");
    const body = renderTowerSheet(sheet, model, {
      close: () => dispatch({ action: "clearTowerSelection" }),
      resize: () => window.requestAnimationFrame(reportTowerSheet)
    }, { lead, tail, footer });
    return { sheet, body };
  };

  /**
   * Yaratici mod cekmecesi.
   *
   * Kule koymak ve seviye vermek buraya girmiyor: ikisi de zaten var olan
   * akislarin icinde -- kule listesi normal yerinde duruyor ve bedelsiz
   * kanaldan gidiyor, seviye satiri da secili kulenin kendi cekmecesinde.
   * Burada yalnizca sahada karsiligi olmayan seyler var: kart, esya, dalga.
   */
  const buildCreativeDrawer = (state: ControlState) => {
    const creative = state.creative;
    if (!creative) return [];
    const body: HTMLElement[] = [];

    const makeTab = (label: string, id: typeof creativeTab) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `creative__tab${creativeTab === id ? " creative__tab--active" : ""}`;
      button.textContent = label;
      button.setAttribute("aria-pressed", String(creativeTab === id));
      button.addEventListener("pointerup", () => {
        creativeTab = id;
        latestKey = "";
        render(latestState);
      });
      return button;
    };
    const hedef = document.createElement("div");
    hedef.className = "creative__target";
    hedef.textContent = creative.selectedTowerId
      ? t("controls.creative.selected", { id: creative.selectedTowerId, level: creative.selectedTowerLevel ?? 1 })
      : t("controls.creative.noTower");
    body.push(hedef);
    body.push(makeRow([
      makeTab(t("controls.creative.tabCards"), "cards"),
      makeTab(t("controls.creative.tabItems"), "items"),
      makeTab(t("controls.creative.tabWave"), "wave")
    ], "creative__tabs"));

    const list = document.createElement("div");
    list.className = "creative__list";

    if (creativeTab === "cards") {
      const owned = new Map<string, number>();
      for (const id of creative.cardIds) owned.set(id, (owned.get(id) ?? 0) + 1);
      for (const card of cardCatalog) {
        list.append(makeCreativeRow({
          name: card.name,
          detail: card.description,
          badge: cardRarityLabels[getCardRarity(card)],
          count: owned.get(card.id) ?? 0,
          disabled: false,
          disabledHint: "",
          onToggle: (on) => dispatch({ action: "creativeCard", cardId: card.id, on })
        }));
      }
    } else if (creativeTab === "items") {
      // Birlesen parcalar da takili gorunuyor; sokmek birlesimi bozuyor.
      const equippedIds = expandFusedItems(creative.selectedTowerItemIds);
      for (const item of shopCatalog) {
        const count = equippedIds.filter((id) => id === item.id).length;
        list.append(makeCreativeRow({
          name: item.name,
          detail: item.description,
          badge: item.rarity === "legendary" ? cardRarityLabels.legendary : t("controls.card.towerBadge"),
          count,
          disabled: !creative.selectedTowerId,
          disabledHint: t("controls.creative.needsTower"),
          onToggle: (on) => dispatch({ action: "creativeItem", itemId: item.id, on })
        }));
      }
    } else {
      const waves = document.createElement("div");
      waves.className = "creative__waves";
      for (let wave = 1; wave <= FINAL_WAVE; wave += 1) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `creative__wave${creative.wave === wave ? " creative__wave--active" : ""}`;
        button.textContent = String(wave);
        button.addEventListener("pointerup", () => dispatch({ action: "creativeWave", wave }));
        waves.append(button);
      }
      list.append(waves);

      const spawn = document.createElement("div");
      spawn.className = "creative__spawn";
      for (const count of [1, 5, 10, 25]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "creative__spawn-button";
        button.textContent = t("controls.creative.spawn", { count });
        button.addEventListener("pointerup", () => dispatch({ action: "creativeSpawn", count }));
        spawn.append(button);
      }
      list.append(spawn);
    }

    body.push(list);
    return body;
  };

  /** Kart ve esya listelerinin ortak satiri: ad, aciklama ve iki dugme. */
  const makeCreativeRow = (options: {
    name: string;
    detail: string;
    badge: string;
    count: number;
    disabled: boolean;
    disabledHint: string;
    onToggle: (on: boolean) => void;
  }) => {
    const row = document.createElement("div");
    row.className = `creative__row${options.count > 0 ? " creative__row--owned" : ""}`;
    row.title = options.disabled ? options.disabledHint : options.detail;

    const text = document.createElement("details");
    text.className = "creative__row-text";
    const summary = document.createElement("summary");
    const name = document.createElement("strong");
    name.textContent = options.count > 1 ? `${options.name} ×${options.count}` : options.name;
    const badge = document.createElement("small");
    badge.textContent = options.badge;
    summary.append(name, badge);
    const description = document.createElement("span");
    description.textContent = options.detail;
    text.append(summary, description);

    const makeStep = (label: string, on: boolean, enabled: boolean) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "creative__step";
      button.setAttribute("aria-label", `${label} ${options.name}`);
      button.disabled = !enabled;
      button.textContent = label;
      button.addEventListener("pointerup", () => options.onToggle(on));
      return button;
    };

    const actions = document.createElement("div");
    actions.className = "creative__row-actions";
    actions.append(makeStep("−", false, !options.disabled && options.count > 0), makeStep("+", true, !options.disabled));

    row.append(text, actions);
    return row;
  };

  // The same commands as the full skills drawer. Gesture-only skills still show their hint.
  const buildCombatBar = (state: ControlState) => {
    const actions = (state.skills ?? []).map((skill) => {
      const label = skill.gesture
        ? skill.name + "\n" + (skill.gesture.ready ? t("controls.quick.drag") : skill.gesture.status)
        : skill.disabled ? skill.name + "\n" + skill.label : skill.label;
      const button = makeActionButton(label, "combat-key", Boolean(skill.gesture) || !skill.disabled, () =>
        dispatch({ action: "useSkill", slot: skill.slot }));
      const hint = skill.mapHint ?? skill.gesture?.hint;
      if (hint) button.title = hint;
      return button;
    });
    if (state.ultimate) {
      const ult = state.ultimate;
      const button = makeActionButton(t("controls.quick.ult") + " " + ult.charge + "%", "combat-key combat-ult", ult.ready,
        () => dispatch({ action: "useUltimate" }));
      applyUltimateReadyPulse(button, ult.readyPulseAt);
      actions.push(button);
    }
    return makeRow(actions, "combat-bar");
  };

  /** Gaz yalnizca dalgada: kurulumda atesleyen kule yok. Boyu yanindaki dugme satirlarinin boyu. */
  const syncThrottle = (state: ControlState) => {
    const visible = state.visible && state.setup === false && !state.goldShop && !state.choosingCard;
    root.classList.toggle("game-controls--throttle", visible);
    const launcher = visible ? root.querySelector<HTMLElement>(".game-controls__launcher") : null;
    const last = root.querySelector<HTMLElement>(".combat-bar") ?? launcher;
    throttle.sync(visible, launcher && last ? last.getBoundingClientRect().bottom - launcher.getBoundingClientRect().top : undefined);
  };

  const buildSupply = (state: ControlState) => {
    const items: HTMLElement[] = [];
    for (const resource of ["energy", "ammo"] as const) {
      const level = state.supply?.[resource];
      if (!level) continue;
      const item = document.createElement("span");
      item.dataset.level = level;
      item.textContent = t(`controls.supply.${resource}`) + " · " + t(`controls.supply.${level}`);
      items.push(item);
    }
    return makeRow(items, "supply-line");
  };

  const buildLauncher = (state: ControlState) => {
    const makeLaunchButton = (label: string, id: DrawerId) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `game-controls__launch${openDrawer === id ? " game-controls__launch--open" : ""}`;
      button.textContent = label;
      // Brifing (tutorial.ts) dugmeyi etiketinden bagimsiz bulsun.
      button.dataset.launch = id;
      button.addEventListener("pointerup", () => toggleDrawer(id));
      button.setAttribute("aria-expanded", String(openDrawer === id));
      button.prepend(makeLaunchIcon(id));
      return button;
    };
    const makeLaunchIcon = (id: DrawerId | "chest") => {
      const paths: Record<DrawerId | "chest", string> = {
        chest: "M4 10V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M3 10h18v10H3zM10 10v4h4v-4",
        towers: "M4 3v7l3 3-2 8h14l-2-8 3-3V3h-4v4h-2V3h-4v4H8V3H4ZM7 13h10M12 17v4",
        skills: "M14 2 4 14h7l-1 8 10-13h-7Z",
        worker: "M3 13v-2a9 9 0 0 1 18 0v2M2 13h20v3H2zM9 3v5m6-5v5M6 16a6 6 0 0 0 12 0",
        cards: "M8 3h12v15H8zM8 6H4v15h12v-3M11 7h6M11 11h6",
        creative: "M3 21l4-1 13-13-3-3L4 17zM14 7l3 3M5 3v6M2 6h6"
      };
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(icon.namespaceURI!, "path");
      path.setAttribute("d", paths[id]);
      icon.append(path);
      return icon;
    };

    // Ulti dugmesi Beceriler cekmecesinin icinde; cekmece kapaliyken "hazir"
    // bilgisi ancak buradan gorunuyor. Kenar rengi kalici, atim bir kez.
    const skillsButton = makeLaunchButton(t("controls.launch.skills"), "skills");
    if (state.ultimate?.ready) {
      skillsButton.classList.add("game-controls__launch--ult-ready");
      applyUltimateReadyPulse(skillsButton, state.ultimate.readyPulseAt);
    }
    // Sandik: dokununca bedeli odenip aciliyor (sahibin istegi, 2026-12-26).
    const chestButton = makeActionButton(t("controls.launch.chest", { price: state.chest?.price ?? 0 }), "game-controls__launch", state.chest?.enabled === true, () => {
      openDrawer = undefined;
      // Esya kule beklerken: sandik zaten acik, secimi birakip ona donuyor.
      if (latestState?.equipPick) dispatch({ action: "cancelEquip" });
      else dispatch({ action: "openShop" });
    });
    chestButton.dataset.launch = "chest";
    chestButton.prepend(makeLaunchIcon("chest"));
    const buttons = [
      makeLaunchButton(t("controls.launch.towers"), "towers"),
      skillsButton,
      makeLaunchButton(t("controls.launch.worker"), "worker"),
      chestButton,
      makeLaunchButton(t("controls.launch.cards"), "cards")
    ];
    if (state.creative) buttons.push(makeLaunchButton(t("controls.launch.creative"), "creative"));
    if (state.defenseSummaryAvailable) buttons.push(makeActionButton(t("controls.launch.defenseSummary"), "game-controls__launch", true, () => dispatch({ action: "showDefenseSummary" })));
    return makeRow(buttons, "game-controls__launcher");
  };

  const render = (state: ControlState) => {
    // Yalnizca acilista bildirmek yetmiyordu: sahne o an daha dinlemeye
    // baslamamis oluyor, telefonda da resize hic gelmedigi icin kamera
    // varsayilan seritte cakili kaliyordu. Cizim sik oldugu icin olcum
    // kisitlanir -- getBoundingClientRect yerlesimi zorluyor.
    scheduleChromeMeasure();
    latestState = state;

    // Son yapilan kazanir.
    //
    // Yeni bir kule secmek acik cekmeceyi kapatiyor, boylece kuleye
    // dokunan oyuncu kule panelini goruyor. Bunun karsiliginda asagida
    // acik cekmece kule panelinin onune geciyor: kule secili while bir
    // cekmece acmak da isliyor. Ikisi olmadan Atakan'in Refaktor'u
    // yapilamiyordu -- beceri once kule secilmesini istiyor ama kule
    // secili oldugunda beceri cekmecesi hic acilamiyordu.
    if (state.selectedTowerId !== lastSelectedTowerId) {
      lastSelectedTowerId = state.selectedTowerId;
      if (state.selectedTowerId) openDrawer = undefined;
      towerEffectFocus = undefined;
    }
    // Secim basliyor: Vazgec'in donecegi yer. Secim bitiyor: atama haritaya
    // doner (cekmece kapanir); arayuz bitirdiyse (Vazgec, cekmece dugmesi)
    // onun sectigi cekmece.
    const pickingNow = Boolean(state.workerRoster?.picking);
    if (pickingNow && !workerPickActive) {
      drawerBeforePick = openDrawer;
      pickEndDrawer = undefined;
    } else if (!pickingNow && workerPickActive) {
      openDrawer = pickEndDrawer ? pickEndDrawer.drawer : undefined;
      pickEndDrawer = undefined;
    }
    workerPickActive = pickingNow;
    if (state.drawerCloseSerial !== drawerCloseSeen) openDrawer = undefined;
    drawerCloseSeen = state.drawerCloseSerial;
    // Hedef bekleyen iscinin seridi Isci cekmecesinin yerinde duruyor; serit
    // gorunmeden secim acik kalirsa haritaya dokunuslar sessizce yutulurdu.
    if (state.workerRoster?.picking) openDrawer = "worker";
    // Esya secimi basladi: butun cekmeceler kapaniyor, harita acik kalsin
    // (sahibin istegi, 2026-12-08). Serit cekmecenin yerinde.
    const equipping = Boolean(state.equipPick);
    if (equipping && !equipPickActive) openDrawer = undefined;
    equipPickActive = equipping;
    // Beceri haritada hedef beklemeye basladi (Yonlendirme, Infaz, sutun
    // ultisi): cekmece kapaniyor, oyuncu onu kapatip sonra hedef secmek
    // zorunda kalmasin (sahibin istegi, 2026-12-09). Hedefleme surerken
    // cekmeceyi yeniden acmak serbest; yalnizca baslangic kapatiyor.
    if (state.mapTargeting && state.mapTargeting !== mapTargetingActive) openDrawer = undefined;
    mapTargetingActive = state.mapTargeting;
    // Bolum secimi maca ait: yeni mac varsayilandan baslar.
    if (!state.visible) workerTab = undefined;
    const choosingSkill = Boolean(state.zeynepTier || state.ultimate?.choiceOpen);
    if (choosingSkill && !skillChoiceVisible && !workerPickActive) openDrawer = "skills";
    skillChoiceVisible = choosingSkill;

    // Model her durumda bir kez kuruluyor: hem yapi anahtari hem canli
    // sayilar ondan okunuyor.
    latestSheetModel = state.towerSheet ? buildTowerSheetModel(state.towerSheet) : undefined;
    // Canli sayilar paneli yeniden kurmaz, yerinde yazilir.
    syncLiveStats();
    syncWorkerRosterLive(state);
    // Bildirim de: parmak bir cekmece dugmesinin ustundeyken yeniden kurma
    // asagida erteleniyor, bildirim o dokunusun sonucunu soyluyor olabilir.
    syncNotice(state);

    const key = `${buildStructureKey(state)}|${openDrawer ?? ""}|${buildGroup}`;
    if (key === latestKey) {
      return;
    }

    // Parmak panelin uzerindeyken yeniden kurmak dokunusu yutuyor.
    //
    // Dugmeler islerini `pointerup` ile yapiyor ve her yeniden kurma o
    // dugmeleri yok edip yenilerini yaratiyor. Basma ile birakma arasinda
    // panel bir kez bile yenilenirse `pointerup` artik var olmayan bir
    // elemana gidiyor ve dokunus hic olmamis sayiliyor. Insan basisi
    // 80-150 ms surerken panel saniyede onlarca kez yenilendigi icin bu
    // "ara sira" degil, cogu zaman oluyordu. Bekletmek guvenli: parmak
    // kalkar kalkmaz en guncel durumla kuruluyor.
    if (pressedPointers.size > 0) {
      rebuildDeferred = true;
      return;
    }

    rebuildDeferred = false;
    latestKey = key;
    root.classList.toggle("game-controls--hidden", !state.visible);
    root.classList.toggle("game-controls--tower-selected", Boolean(state.towerSheet));
    if (!state.visible) {
      buildGroup = "towers";
      openDrawer = undefined;
      clearPanel();
      syncThrottle(state);
      return;
    }

    // Keep the reading position on live updates, start a fresh roll at the top.
    const previousOffers = state.goldShop ? root.querySelector<HTMLElement>(".gold-shop__offers") : null;
    const offerIds = state.goldShop?.offers.map((item) => item.id).join(",") ?? "";
    const shopScroll = previousOffers && previousOffers.dataset.offers === offerIds ? previousOffers.scrollTop : 0;
    clearPanel();

    // Tam ekran cekmeceler kendi kapatma dugmeleriyle geliyor; alt barla
    // iliskileri yok.
    // Kule secilirken magaza perdesi kalkiyor: harita gorunur ve dokunulur.
    const shop = state.goldShop;
    if (shop && !state.equipPick) {
      const drawer = document.createElement("section");
      drawer.className = "gold-shop";
      drawer.innerHTML = `<header><span>${t("controls.shop.title")}</span><strong>${shop.gold}g</strong></header><p>${t(shop.offers.length > 0 ? "controls.shop.intro" : "controls.shop.empty")}</p><div class="gold-shop__offers"></div>`;
      const offers = drawer.querySelector<HTMLElement>(".gold-shop__offers");
      for (const item of shop.offers) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = shopItemClass(item.id, item.category);
        // Takilacak kulesi olmayan esya satin alinamaz (envanter yok).
        button.disabled = !item.affordable || item.noTower === true;
        // "YENİ": bu tarayicida ilk kez gorulen esya (Kart Arsivi). Fiyat ve
        // cerceve ayni kaliyor; etiket sessiz, secimi one cekmesin.
        button.innerHTML = `<span>${formatShopCategory(item.category)}${item.legendary ? LEGENDARY_ITEM_TAG() : ""}${item.fresh ? `<i class="gold-shop__new">${t("controls.shop.new")}</i>` : ""}${item.alreadyUnlocked ? ALREADY_UNLOCKED_TAG() : ""}${item.noTower ? NO_TOWER_TAG() : ""}</span><strong>${item.name}</strong><small>${item.description}${item.reach ? `<em class="gold-shop__reach">${item.reach}</em>` : ""}</small><b>${item.price}g</b>`;
        button.addEventListener("pointerup", () => dispatch({ action: "buyShopItem", itemId: item.id }));
        offers?.append(button);
      }
      const open = makeActionButton(t("controls.shop.openChest", { price: shop.chestPrice }), "gold-shop__open", !shop.opening && shop.gold >= shop.chestPrice, () => dispatch({ action: "openChest" }));
      const reroll = makeActionButton(t("controls.shop.reroll", { price: shop.rerollPrice }), "gold-shop__reroll", shop.offers.length > 0 && shop.gold >= shop.rerollPrice, () => dispatch({ action: "rerollShop" }));
      const close = makeActionButton(t("controls.shop.close"), "gold-shop__close", true, () => dispatch({ action: "closeShop" }));
      const actions = document.createElement("div");
      actions.className = "gold-shop__actions";
      actions.append(open, reroll, close);
      drawer.append(actions);
      root.append(drawer);
      if (offers) {
        offers.dataset.offers = offerIds;
        offers.scrollTop = shopScroll;
      }
    }

    const panel = document.createElement("section");
    panel.className = `game-controls__panel${state.towerSheet ? " game-controls__panel--tower-selected" : ""}`;

    // Elle acilan cekmece, secimle kendiliginden gelen kule panelinin onune
    // geciyor. Yukaridaki "yeni secim cekmeceyi kapatir" kuralinin obur
    // yarisi: ikisi birlikte "son yapilan kazanir" demek. Tek yonlu
    // olsaydi kule secili hicbir cekmece acilamaz, ters yonlu olsaydi
    // kuleye dokunmak panelini getirmezdi.
    let drawer: HTMLElement | undefined;
    /** Kaydirmasi korunan eleman: cekmecenin kendisi ya da kule panelinin govdesi. */
    let scroller: HTMLElement | undefined;
    let drawerId = "";
    sheetElement = undefined;
    workerLiveCells.clear();
    if (state.equipPick && !openDrawer) {
      drawerId = "equip:pick";
      drawer = buildEquipPickStrip(state.equipPick);
    } else if (state.starterBuild && !openDrawer && !state.towerSheet) {
      drawerId = "starter:build";
      drawer = buildStarterStrip(state.starterBuild);
    } else if (openDrawer === "creative" && state.creative) {
      drawerId = "creative:" + creativeTab;
      drawer = makeDrawer(t("controls.drawer.creative"), buildCreativeDrawer(state), () => toggleDrawer("creative"));
    } else if (openDrawer === "towers") {
      drawerId = "towers:" + buildGroup;
      const build = buildTowersDrawer(state);
      drawer = makeDrawer(build.tabs, build.body, () => toggleDrawer("towers"));
      drawer.classList.add("build-drawer");
    } else if (openDrawer === "skills") {
      drawerId = "skills";
      drawer = makeDrawer(t("controls.drawer.skills"), buildSkillsDrawer(state), () => toggleDrawer("skills"));
    } else if (openDrawer === "cards") {
      drawerId = "cards";
      drawer = makeDrawer(t("controls.ownedCards.header", { count: state.ownedCardIds?.length ?? 0 }), [buildOwnedCards(state)], () => toggleDrawer("cards"));
    } else if (openDrawer === "worker") {
      const built = buildWorkerDrawer(state);
      drawerId = built.id;
      drawer = built.drawer;
    } else if (state.towerSheet && latestSheetModel) {
      drawerId = `tower:${state.selectedTowerId ?? ""}`;
      const built = buildTowerSheet(state, latestSheetModel);
      sheetElement = built.sheet;
      scroller = built.body;
    }
    if (drawer) {
      panel.append(drawer);
      scroller = drawer;
    }
    if (drawerId !== "worker:tree") {
      workerTreePan = { x: 0, y: 0 };
      workerTreeFocus = undefined;
    }

    const waveActions = state.setup === true && !state.goldShop && !state.choosingCard && !state.starterBuild;
    panel.append(buildSupply(state));
    panel.append(buildLauncher(state));
    if (waveActions) {
      const label = state.waiting ? t("hud.waiting") : state.tutorial ? t("hud.continue")
        : state.multiplayer ? t("controls.wave.ready") : t("controls.wave.start");
      const start = makeActionButton(label, "wave-start", !state.waiting, () => dispatch({ action: "continueWave" }));
      start.dataset.hud = "continue";
      panel.append(start);
    } else if (state.setup === false && !state.choosingCard && !state.goldShop && state.skills?.length) {
      if (!drawer && !sheetElement) panel.append(buildCombatBar(state));
    }
    root.append(panel);
    syncThrottle(state);
    // Kule paneli alta yaslaninca cekmecenin yerinde (barin hemen ustu);
    // kule ekranin alt yarisindaysa ust cubugun altina geciyor ki kule ve
    // savundugu hat panelin arkasinda kalmasin.
    if (sheetElement && latestSheetModel) {
      if (latestSheetModel.dock === "top") root.append(sheetElement);
      else panel.prepend(sheetElement);
    }
    reportTowerSheet();
    if (scroller) {
      keepDrawerScroll(scroller, drawerId);
    } else {
      // Kapanan cekmece yeniden acildiginda basindan baslar.
      drawerScroll = { id: "", top: 0 };
    }
    // Cekmece acilip kapaninca bildirimin oturacagi yer degisti.
    placeNotice();
  };

  /**
   * Ayni cekmece yeniden kurulunca kaydirma yeri korunur.
   *
   * Panel beceri sayaclari yuzunden saniyede bir yeniden kurulabiliyor ve
   * her kurulus cekmeceyi en basa atiyordu. Kisa cekmecelerde fark
   * edilmiyordu; kart listesini asagi kaydirip okuyan oyuncu ise her saniye
   * basa donuyordu. Yer kaydirma olayinda okunuyor, yeniden kurmada degil:
   * kurma aninda `scrollTop` okumak yerlesimi zorlardi.
   */
  let drawerScroll = { id: "", top: 0 };
  const keepDrawerScroll = (drawer: HTMLElement, id: string) => {
    if (drawerScroll.id !== id) {
      drawerScroll = { id, top: 0 };
    } else if (drawerScroll.top > 0) {
      drawer.scrollTop = drawerScroll.top;
    }
    drawer.addEventListener("scroll", () => {
      drawerScroll = { id, top: drawer.scrollTop };
    }, { passive: true });
  };

  const makeActionButton = (label: string, className: string, enabled: boolean, onClick: () => void) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `game-controls__action ${className}`;
    button.disabled = !enabled;
    button.textContent = label;
    button.addEventListener("pointerup", onClick);
    return button;
  };

  const makeTierButton = (label: string, tier: ZeynepTier, cost: number, reputation: number, chainReady = false) => {
    const button = makeActionButton(t("controls.zeynep.tierCost", { label, cost }), `game-controls__tier game-controls__tier--${tier}${chainReady && reputation >= cost ? " game-controls__tier--chain-ready" : ""}`, reputation >= cost, () => {
      dispatch({ action: "useZeynepTier", tier });
    });
    return button;
  };

  /**
   * Performans kolu.
   *
   * `input` olayinda yolluyor, `change` degil: haritadaki kol da
   * suruklenirken yolluyor ve isinin gercek zamanli tepki vermesi kolun
   * anlami. Panel surukleme boyunca yeniden kurulmuyor -- parmak
   * basiliyken yeniden kurma zaten erteleniyor.
   */
  const makePerformanceSlider = (performance: NonNullable<ControlState["performance"]>) => {
    const row = document.createElement("div");
    row.className = "game-controls__performance";
    const label = document.createElement("span");
    label.className = "game-controls__performance-label";
    label.textContent = t("controls.performance.label", { v: formatPerformancePercent(performance.percent) });
    const slider = document.createElement("input");
    slider.type = "range";
    // Adim 2: telde kol iki haneli (0,01), ekranda iki puan.
    slider.min = "-100";
    slider.max = "100";
    slider.step = "2";
    slider.value = String(performance.percent);
    slider.disabled = !performance.canEdit;
    slider.className = "game-controls__performance-slider";
    slider.setAttribute("aria-label", t("controls.performance.aria"));
    let dragging = false;
    slider.addEventListener("pointerdown", () => { dragging = true; });
    for (const type of ["pointerup", "pointercancel"]) slider.addEventListener(type, () => { dragging = false; });
    slider.addEventListener("input", () => {
      // Varsayilana donmek kolay olsun: parmakla suruklerken sifirin iki yani
      // yutuluyor. Klavyede degil: ok tusu sifirdan hic cikamazdi.
      if (dragging && Math.abs(Number(slider.value)) <= 4) slider.value = "0";
      const percent = Number(slider.value);
      label.textContent = t("controls.performance.label", { v: formatPerformancePercent(percent) });
      dispatch({ action: "setTowerPerformance", performance: percentToPerformance(percent) });
    });
    row.append(label, slider);
    return row;
  };

  const makeUnderworldModeButton = (label: string, mode: "approval" | "stress", state: NonNullable<ControlState["underworldMode"]>) => {
    const button = makeActionButton(
      `${label}${state.current === mode ? " ✓" : ""}`,
      `game-controls__underworld-mode-button game-controls__underworld-mode-button--${mode}`,
      state.canEdit,
      () => dispatch({ action: "setUnderworldMode", underworldMode: mode })
    );
    button.classList.toggle("is-active", state.current === mode);
    return button;
  };

  const makeTowerButton = (tower: NonNullable<ControlState["towers"]>[number], race: EnemyRace) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `game-controls__tower${tower.selected ? " game-controls__tower--selected" : ""}`;
    button.style.setProperty("--tower-color", tower.color);
    button.setAttribute("aria-pressed", String(Boolean(tower.selected)));
    const name = document.createElement("span");
    name.textContent = tower.name;
    const price = document.createElement("strong");
    price.textContent = `${tower.cost}g`;
    // Hangi mühimmati yaktigi: kurmadan once cephaneligin neyi uretmesi gerektigi.
    const definition = getTowerDefinitionById(tower.id);
    const ammo = definition ? describeTowerAmmo(definition) : undefined;
    button.title = ammo ? `${tower.name} · ${ammo.label}` : tower.name;
    const foot = document.createElement("div");
    foot.className = "game-controls__tower-foot";
    if (ammo && ammo.key !== "none") {
      const tag = document.createElement("small");
      tag.className = `game-controls__tower-ammo game-controls__tower-ammo--${ammo.key}`;
      tag.append(makeAmmoMarker(ammo.key), ammo.label);
      foot.append(tag);
    }
    foot.append(price);
    button.append(name);
    const match = definition && getRaceMatch(definition, race);
    if (match) {
      const { burst, type, bonus } = match;
      const line = document.createElement("small");
      line.className = "build-match";
      const name = damageTypeCodex[type].name;
      line.textContent = (burst ? t("controls.build.curse") + " · " : "") + name + " · " +
        (bonus > 0 ? `×${1 + bonus / 100}` : bonus < 0 ? `÷${1 / (1 + bonus / 100)}` : t("controls.build.neutral"));
      if (bonus > 0) {
        button.dataset.match = "strong";
        const badge = document.createElement("b");
        badge.textContent = t("controls.build.strong");
        line.append(badge);
      } else if (bonus < 0) button.dataset.match = "weak";
      button.append(line);
    }
    if (definition && buildGroupFor(definition) !== "towers") {
      const role = document.createElement("small");
      role.className = "build-match";
      role.textContent = definition.role;
      button.append(role);
    }
    button.append(foot);
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      clearActiveTowerDrag();
      activeTowerId = tower.id;
      activePointerId = event.pointerId;
      // Parmagi yakalamak, kaybedildiginde haber almanin tek guvenilir yolu:
      // panel yeniden kurulup dugme DOM'dan cikarsa ya da isletim sistemi
      // dokunusu devralirsa `lostpointercapture` yine de geliyor.
      try {
        button.setPointerCapture(event.pointerId);
      } catch {
        // Yakalama desteklenmiyorsa asagidaki pencere dinleyicileri yeterli.
      }
      window.addEventListener("pointermove", handleTowerDragMove, { passive: false });
      window.addEventListener("pointerup", handleTowerDragEnd, { passive: false });
      window.addEventListener("pointercancel", handleTowerDragEnd, { passive: false });
      window.addEventListener("lostpointercapture", handleTowerDragLost, { passive: false });
      stopTowerScrollMomentum();
      const drawer = button.closest<HTMLElement>(".game-controls__drawer");
      const scrollable = Boolean(drawer && drawer.scrollHeight - drawer.clientHeight > 1);
      const towerId = tower.id;
      const pointerId = event.pointerId;
      towerGesture = {
        towerId,
        pointerId,
        mode: "pending",
        scrollable,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        lastAt: performance.now(),
        velocity: 0,
        startScroll: drawer?.scrollTop ?? 0,
        holdTimer: window.setTimeout(() => {
          const gesture = towerGesture;
          if (!gesture || gesture.mode !== "pending" || gesture.pointerId !== pointerId) return;
          // Kisa basili tutus: kule parmakta, oyuncu yukari surukleyip yerlestirir.
          beginTowerDrag(towerId, gesture.lastX, gesture.lastY);
        }, TOWER_HOLD_MS)
      };
    });
    return button;
  };

  const makeMelisSpectrum = (spectrum: NonNullable<ControlState["melisSpectrum"]>) => {
    const shell = document.createElement("section");
    shell.className = `game-controls__melis-spectrum game-controls__melis-spectrum--${spectrum.zone}`;
    shell.style.setProperty("--stress-ratio", String(spectrum.ratio));
    const meter = document.createElement("div");
    meter.className = "melis-spectrum__meter";

    const marker = document.createElement("div");
    marker.className = "melis-spectrum__marker";
    meter.append(marker);

    shell.append(meter);
    return shell;
  };

  game.events.on("game:controls-state", render);
  // Dil degisince panel son durumla bastan kuruluyor: yapi anahtari metin
  // tasimiyor, anahtar sifirlanmazsa eski dildeki dugmeler kalirdi. Acik
  // cekmece, sekme ve agac kaydirmasi modul degiskenlerinde, kurulustan
  // sagkaliyor. Parmak basiliyken kurma her zamanki gibi erteleniyor.
  onLocaleChange(() => {
    throttle.applyLabels();
    latestKey = "";
    render(latestState);
  });
  window.addEventListener("resize", syncCanvasBounds);
  window.addEventListener("orientationchange", syncCanvasBounds);
  new ResizeObserver(syncCanvasBounds).observe(document.body);
  syncCanvasBounds();
}

/**
 * Ust bardaki sayilar.
 *
 * Eskiden tek bir hazir metindi ("Gold 0  Can 100  Wave 1  E 0/0  M 0 ..."):
 * on ikiye kadar deger ayni satira diziliyordu ve tuval 390 piksel genis oldugu
 * icin satir tasip marka yazisiyla ve ping ile ust uste biniyordu. Metin olarak
 * gelen bir seyi duzgun yerlestirmek mumkun degil -- neyin onemli oldugunu,
 * nerede kirilabilecegini, hangisinin gizlenebilecegini yerlesim bilemez. Bu
 * yuzden bar artik yapisal veri aliyor ve onceligi kendisi kuruyor.
 */
export type HudAmmoCounts = { bullet: number; auraCrystal: number; powerCrystal: number };

export type HudStats = {
  gold: number;
  experience: number;
  health: number;
  maxHealth: number;
  wave: number;
  enemiesLeft: number;
  energy: number;
  maxEnergy: number;
  ammo: HudAmmoCounts;
  /**
   * Karaktere ozel sayaclar. Bos gelirse hic cizilmez.
   *
   * Simge zorunlu: serit tek satir ve yazili etiketler ("İTİBAR", "KALİTE")
   * genisligin yarisini yiyordu. Ad yalnizca ipucunda duruyor.
   */
  extras: Array<{ label: string; icon: string; value: string }>;
};

/** Kesirli sure: Turkcede virgul, Ingilizcede nokta. */
function formatSeconds(value: number) {
  return value.toLocaleString(numberLocale(), { maximumFractionDigits: 1 });
}

/**
 * Ust satirin sayi bicimi (altin ve deneyim).
 *
 * Tam sayi olarak okunur, cunku oyuncu "su kuleyi alabilir miyim" sorusunu
 * tam sayiyla cevaplar. Ancak on binden sonra basamak sayisi bari tasiracagi
 * icin orada kisaltmaya geciyoruz ("12.4B" / "12.4K").
 */
export function formatHudCompactNumber(value: number): string {
  const amount = Math.floor(Math.max(0, value));
  if (amount < 10_000) return String(amount);
  if (amount < 1_000_000) return t("hud.number.thousand", { v: (amount / 1000).toFixed(amount < 100_000 ? 1 : 0) });
  return t("hud.number.million", { v: (amount / 1_000_000).toFixed(1) });
}

export const EMPTY_HUD_STATS: HudStats = {
  gold: 0,
  experience: 0,
  health: 0,
  maxHealth: 0,
  wave: 1,
  enemiesLeft: 0,
  energy: 0,
  maxEnergy: 0,
  ammo: { bullet: 0, auraCrystal: 0, powerCrystal: 0 },
  extras: []
};

/**
 * HTML kaplamalarin tuvalin ne kadarini ortugunu sahneye bildirir.
 *
 * Kamera haritayi bu iki serit arasina sigdiriyor. Yukseklikler sabit degil:
 * stat seridi sarilinca ust cubuk uzuyor, iOS'ta tam ekran olmadigi icin tuval
 * kisaliyor ve ayni HTML tuvalin daha buyuk bir kismini ortuyor. Olculmedigi
 * surece harita cubugun altinda kaliyor.
 */
function reportChrome(game: Phaser.Game, canvasHeight: number) {
  if (canvasHeight <= 0) {
    return;
  }

  const hud = document.getElementById("game-hud-root");
  const panel = document.querySelector<HTMLElement>(".game-controls__panel");
  const hudHeight = hud && !hud.classList.contains("game-hud--hidden") ? hud.getBoundingClientRect().height : 0;
  // Yalnizca kapali barin yuksekligi olculur. Acilan cekmece kasten akisin
  // disinda duruyor: akista olsaydi buradan gecip kamerayi tetikler ve harita
  // her cekmece acilisinda kuculurdu.
  const panelHeight = panel ? panel.getBoundingClientRect().height : 0;

  game.events.emit("game:chrome", {
    topRatio: hudHeight / canvasHeight,
    bottomRatio: panelHeight / canvasHeight
  });
}

export type HudState = {
  status: string;
  stats: HudStats;
  ping: string;
  pingTone: "good" | "warn" | "bad";
  /** Rozete sigmayan tani ayrintisi; ipucunda durur. */
  pingDetail: string;
  continueVisible: boolean;
  continueWaiting: boolean;
  perfOpen: boolean;
  perfText: string;
  /** Istatistik paneli ve acik sekmesi. */
  statsOpen: boolean;
  statsTab: "damage" | "dps" | "effects";
  /** Kule satirlari; panelin ilk iki sekmesi ayni listeyi farkli siralar. */
  statsTowers: Array<{ id: string; name: string; level: number; damage: number; dps: number }>;
  /** Etki kalemleri: ad, deger ve degerin birimi. */
  statsEffects: Array<{ label: string; value: number; unit: "damage" | "seconds" }>;
  audioOpen: boolean;
  musicVolume: number;
  voiceVolume: number;
  /** Sentez efekt seslerinin seviyesi (oldurme, altin, kritik, kart...). */
  sfxVolume: number;
  /** Kule vurus seslerinin seviyesi; Efektler'in ustune carpan. */
  hitVolume: number;
  /** Titresim acik mi; kutu yalnizca destekleyen cihazda gorunuyor. */
  vibration: boolean;
  /** ATLAS telsiz anonslari acik mi (seviyesi seslendirme kaydiricisindan). */
  atlasVoice: boolean;
  /**
   * `stats.wave` dalgasindaki ucanlar; yoksa alan yok. Kurulumda o numara
   * siradaki dalga, yani etiket de onu anlatiyor.
   */
  waveAirMode?: "all" | "mixed";
  /**
   * Ogretici asamasi: dalga sayaci ilerlemiyor, "1/20" yaniltirdi. Sayacin
   * yerinde "Eğitim" yaziyor (ayni kutu, ayni satir).
   */
  tutorial?: boolean;
  /**
   * Kurulumdaki ongoru kutusunun dusman sayisi. 0 ise kutu cizilmiyor: dalga
   * suruyor ya da kart secimi acik.
   */
  forecastEnemyCount: number;
  /**
   * Siradaki dalganin dusman basina can adimi, esigi asiyorsa
   * (`getHeavyWaveHpStep`); yoksa alan yok. Kutu "Can ×1,49" yaziyor:
   * 6-9. ve 11. dalgada can bir bucuk katina sicriyor ve sayi bunu soylemiyordu.
   */
  forecastHpStep?: number;
  /**
   * Siradaki dalganin paterni (`WavePatternId`); kutunun ikinci satiri adini
   * ve kisa ipucunu yaziyor. Yoksa satir gizli.
   */
  forecastPattern?: WavePatternId;
  /**
   * Us duzeni: siradaki dalganin acik kenarlari, acilis sirasiyla ("0,1";
   * 0 ust, 1 sag, 2 alt, 3 sol). Kutu "Geliş: üstten, sağdan" yaziyor; yoksa
   * satir gizli. Dizgi: ayni deger her snapshot'ta yeniden yayinlanmasin.
   */
  forecastEdges?: string;
  /** "Üssü çevrele" (ilk dalgadan once): etiket bedelle; yoksa dugme gizli. */
  baseSurroundLabel?: string;
  baseSurroundEnabled?: boolean;
  /** Siradaki dalgada ucan var ve oyuncunun hicbir kulesi havayi vuramiyor. */
  airWarning: boolean;
  /** Kaynak geliri, dakika basina: "energy:120:96,iron:0:12" (anlik, 60 sn); bos ise kutu yok. */
  resourceRates?: string;
  /**
   * XP ve altin en az bir yerel kulenin sonraki seviyesine yetiyor. ★ cipi
   * bu surece sabit bir yesil tasiyor; haritadaki ▲ isaretleriyle ayni haber,
   * hareket azaltmada da okunuyor.
   */
  upgradeReady: boolean;
};

export function setupGameHudUi(game: Phaser.Game) {
  const root = document.createElement("header");
  root.id = "game-hud-root";
  root.className = "game-hud game-hud--hidden";
  document.body.append(root);

  let state: HudState = {
    status: t("hud.status.checking"), stats: EMPTY_HUD_STATS, ping: "-- ms", pingTone: "warn", pingDetail: "",
    continueVisible: false, continueWaiting: false, perfOpen: false, perfText: "", audioOpen: false, musicVolume: 0.5, voiceVolume: 0.5,
    sfxVolume: 0.5, hitVolume: 0.5, vibration: true, atlasVoice: true,
    statsOpen: false, statsTab: "damage", statsTowers: [], statsEffects: [], forecastEnemyCount: 0, airWarning: false,
    upgradeReady: false
  };

  const dispatch = (action: string, value?: number) => window.dispatchEvent(new CustomEvent("karayel:control-action", { detail: { action, value } }));
  const syncCanvasBounds = () => {
    const rect = game.canvas?.getBoundingClientRect();
    if (!rect) return;
    root.style.left = `${rect.left}px`;
    root.style.top = `${rect.top}px`;
    root.style.width = `${rect.width}px`;
    reportChrome(game, rect.height);
  };

  const compactNumber = formatHudCompactNumber;

  const formatXp = (value: number) => {
    const rounded = Math.round(Math.max(0, value) * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };

  // Yapi bir kez kuruluyor. Eskiden her altin degisiminde butun bar yeniden
  // yazilip dinleyiciler bastan baglaniyordu; altin dalga boyunca surekli
  // degistigi icin bu, saniyede onlarca kez DOM yikip yeniden kurmak demekti.
  // Sabit metinler sablonda bos; `applyStaticLabels` secili dilde yaziyor ve
  // dil degisince ayni dugumlere yeniden yaziyor (dinleyiciler yerinde).
  root.innerHTML = `
    <div class="game-hud__row">
      <div class="game-hud__vitals">
        <span class="game-hud__vital game-hud__vital--gold" data-hud-gold-vital><i aria-hidden="true">◆</i><b data-hud-gold>0</b></span>
        <span class="game-hud__vital game-hud__vital--xp" data-hud-xp-vital role="group"><i aria-hidden="true">★</i><b data-hud-xp-top>0</b></span>
        <span class="game-hud__vital game-hud__vital--health"><i aria-hidden="true">♥</i><b data-hud-health>0</b></span>
        <span class="game-hud__vital game-hud__vital--wave" data-hud-wave-vital><i aria-hidden="true">⚑</i><span class="game-hud__wave-word" aria-hidden="true"></span><b data-hud-wave>1</b><small class="game-hud__wave-total">/${FINAL_WAVE}</small><em class="game-hud__air" data-hud-air hidden></em></span>
      </div>
      <p class="game-hud__status" data-hud-status hidden></p>
      <div class="game-hud__actions">
        <details class="game-hud__details" data-hud-details>
          <summary><span data-hud-details-label></span><span class="game-hud__details-ready" data-hud-details-ready hidden>★</span></summary>
          <div class="game-hud__details-panel">
            <span class="hud-room" data-hud-room></span>
    <div class="game-hud__strip" data-hud-strip>
      <span class="game-hud__strip-group" data-hud-strip-dynamic></span>
      <span class="game-hud__chip game-hud__chip--xp" data-hud-xp><i aria-hidden="true">★</i><span class="game-hud__detail-label" data-hud-xp-label></span><b data-hud-xp-value>0</b></span>
      <span class="game-hud__chip game-hud__chip--ping game-hud__chip--warn" data-hud-ping><i aria-hidden="true">●</i><span class="game-hud__detail-label" data-hud-ping-label></span><b data-hud-ping-value>--</b><small class="game-hud__ping-unit" data-hud-ping-unit>ms</small><small class="game-hud__ping-jitter" data-hud-ping-jitter hidden></small></span>
    </div>
            <div class="game-hud__details-tools">
              <button data-hud="perf"></button>
              <button data-hud="stats"></button>
            </div>
          </div>
        </details>
        <button class="game-hud__menu-button" data-hud="menu"><svg class="game-hud__menu-glyph" viewBox="0 0 12 10" aria-hidden="true" focusable="false"><path d="M0 1h12M0 5h12M0 9h12"/></svg></button>
      </div>
    </div>
    <div class="game-hud__forecast" data-hud-forecast hidden>
      <p class="game-hud__forecast-line"><b data-hud-forecast-count>0</b><em class="game-hud__heavy" data-hud-forecast-heavy hidden></em><em class="game-hud__air" data-hud-forecast-air hidden></em></p>
      <p class="game-hud__forecast-pattern" data-hud-forecast-pattern hidden><b data-hud-forecast-pattern-name></b><span data-hud-forecast-pattern-hint></span></p>
      <p class="game-hud__forecast-edges" data-hud-forecast-edges hidden></p>
      <p class="game-hud__forecast-warning" data-hud-forecast-warning hidden></p>
      <p class="game-hud__forecast-base" data-hud-forecast-base hidden><button type="button" data-hud="surround-base" hidden></button></p>
    </div>
    <div class="game-hud__atlas" data-hud-atlas role="img" hidden><span class="game-hud__atlas-level" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>ATLAS</b></div>
    <div class="game-hud__rates" data-hud-rates hidden></div>
    <div data-hud-popups></div>
    <span class="game-hud__gain" data-hud-gold-gain aria-hidden="true" hidden></span>
    <div class="game-hud__wave-clear" data-hud-wave-clear role="status" aria-live="polite" hidden></div>
    <div class="game-hud__ultimate" data-hud-ultimate role="status" aria-live="polite" hidden></div>
    <div class="game-hud__combo" data-hud-combo data-heat="0" aria-hidden="true" hidden><b data-hud-combo-count></b><em data-hud-combo-multi hidden></em></div>
    <div class="game-hud__team-streaks" data-hud-team-streaks role="status" aria-live="polite"></div>
  `;

  const goldNode = root.querySelector<HTMLElement>("[data-hud-gold]")!;
  const goldVitalNode = root.querySelector<HTMLElement>("[data-hud-gold-vital]")!;
  const goldGainNode = root.querySelector<HTMLElement>("[data-hud-gold-gain]")!;
  const healthNode = root.querySelector<HTMLElement>("[data-hud-health]")!;
  const waveNode = root.querySelector<HTMLElement>("[data-hud-wave]")!;
  const waveVitalNode = root.querySelector<HTMLElement>("[data-hud-wave-vital]")!;
  const waveClearNode = root.querySelector<HTMLElement>("[data-hud-wave-clear]")!;
  const ultimateNode = root.querySelector<HTMLElement>("[data-hud-ultimate]")!;
  const comboNode = root.querySelector<HTMLElement>("[data-hud-combo]")!;
  const comboCountNode = root.querySelector<HTMLElement>("[data-hud-combo-count]")!;
  const comboMultiNode = root.querySelector<HTMLElement>("[data-hud-combo-multi]")!;
  const teamStreaksNode = root.querySelector<HTMLElement>("[data-hud-team-streaks]")!;
  const atlasNode = root.querySelector<HTMLElement>("[data-hud-atlas]")!;
  const waveAirNode = root.querySelector<HTMLElement>("[data-hud-air]")!;
  const forecastNode = root.querySelector<HTMLElement>("[data-hud-forecast]")!;
  const forecastCountNode = root.querySelector<HTMLElement>("[data-hud-forecast-count]")!;
  const forecastAirNode = root.querySelector<HTMLElement>("[data-hud-forecast-air]")!;
  const forecastHeavyNode = root.querySelector<HTMLElement>("[data-hud-forecast-heavy]")!;
  const forecastWarningNode = root.querySelector<HTMLElement>("[data-hud-forecast-warning]")!;
  const forecastPatternNode = root.querySelector<HTMLElement>("[data-hud-forecast-pattern]")!;
  const forecastPatternNameNode = root.querySelector<HTMLElement>("[data-hud-forecast-pattern-name]")!;
  const forecastPatternHintNode = root.querySelector<HTMLElement>("[data-hud-forecast-pattern-hint]")!;
  const forecastEdgesNode = root.querySelector<HTMLElement>("[data-hud-forecast-edges]")!;
  const forecastBaseNode = root.querySelector<HTMLElement>("[data-hud-forecast-base]")!;
  const surroundBaseButton = forecastBaseNode.querySelector<HTMLButtonElement>('[data-hud="surround-base"]')!;
  const stripDynamicNode = root.querySelector<HTMLElement>("[data-hud-strip-dynamic]")!;
  const xpChipNode = root.querySelector<HTMLElement>("[data-hud-xp]")!;
  const xpValueNode = root.querySelector<HTMLElement>("[data-hud-xp-value]")!;
  // Ust satirda altinin yanindaki deneyim; Detay panelindeki ★ cipi de yerinde.
  const xpVitalNode = root.querySelector<HTMLElement>("[data-hud-xp-vital]")!;
  const xpTopNode = root.querySelector<HTMLElement>("[data-hud-xp-top]")!;
  const pingChipNode = root.querySelector<HTMLElement>("[data-hud-ping]")!;
  const pingValueNode = root.querySelector<HTMLElement>("[data-hud-ping-value]")!;
  const pingUnitNode = root.querySelector<HTMLElement>("[data-hud-ping-unit]")!;
  const pingJitterNode = root.querySelector<HTMLElement>("[data-hud-ping-jitter]")!;
  const statusNode = root.querySelector<HTMLElement>("[data-hud-status]")!;
  const ratesNode = root.querySelector<HTMLElement>("[data-hud-rates]")!;
  const popupsNode = root.querySelector<HTMLElement>("[data-hud-popups]")!;

  const setText = (node: HTMLElement, text: string) => {
    if (node.textContent !== text) node.textContent = text;
  };
  const setClass = (node: HTMLElement, className: string) => {
    if (node.className !== className) node.className = className;
  };
  const setHidden = (node: HTMLElement, hidden: boolean) => {
    if (node.hidden !== hidden) node.hidden = hidden;
  };

  /**
   * Ongoru satirinin sayi disindaki parcalari: `<b>`nin iki yanindaki metin
   * dugumleri. Tek anahtar (`hud.forecast.line`) `{count}` yerinden
   * bolunuyor; cevirmen cumleyi butun goruyor, kelime sirasi serbest.
   */
  const forecastPreNode = document.createTextNode("");
  const forecastPostNode = document.createTextNode("");
  forecastCountNode.before(forecastPreNode);
  forecastCountNode.after(forecastPostNode);
  const actionsNode = root.querySelector<HTMLElement>(".game-hud__actions")!;

  /**
   * Bir kez kurulan sablonun sabit metinleri ve ipuclari. Kurulumda ve dil
   * degisince cagriliyor; durumdan gelen metinler (`render`) ayrica yaziliyor.
   */
  const detailsRoom = root.querySelector<HTMLElement>("[data-hud-room]")!;
  const detailsNode = root.querySelector<HTMLDetailsElement>("[data-hud-details]")!;
  root.addEventListener("keydown", event => {
    if (event.key === "Escape" && detailsNode.open) {
      detailsNode.open = false;
      detailsNode.querySelector("summary")?.focus();
      event.stopPropagation();
    }
  });
  const applyStaticLabels = () => {
    const detailsLabel = getLocale() === "tr" ? "Detay" : "Details";
    setText(root.querySelector<HTMLElement>("[data-hud-details-label]")!, detailsLabel);
    // Yazi dar cubukta gizlenebiliyor; dugmenin adi yine okunsun.
    detailsNode.querySelector("summary")!.setAttribute("aria-label", detailsLabel);
    setText(actionsNode.querySelector<HTMLElement>('[data-hud="perf"]')!, t("hud.perfButton"));
    setText(actionsNode.querySelector<HTMLElement>('[data-hud="stats"]')!, t("hud.statsButton"));
    setText(root.querySelector<HTMLElement>("[data-hud-xp-label]")!, t("hud.experience"));
    setText(root.querySelector<HTMLElement>("[data-hud-ping-label]")!, t("hud.latency"));
    goldVitalNode.title = t("hud.gold");
    root.querySelector<HTMLElement>(".game-hud__vital--health")!.title = t("hud.health");
    setText(root.querySelector<HTMLElement>(".game-hud__wave-word")!, t("hud.wave"));
    setText(waveAirNode, t("hud.air"));
    actionsNode.querySelector<HTMLElement>("[data-hud=\"perf\"]")!.setAttribute("aria-label", t("hud.perfButton"));
    actionsNode.querySelector<HTMLElement>("[data-hud=\"stats\"]")!.setAttribute("aria-label", t("hud.statsButton"));
    // Ayarlar ve menu: ses, titresim, veri ve menuye donus ayni panelde.
    const menuButton = actionsNode.querySelector<HTMLElement>("[data-hud=\"menu\"]")!;
    menuButton.setAttribute("aria-label", t("hud.menuButton"));
    menuButton.title = t("hud.menuButton");
    const [pre, post = ""] = t("hud.forecast.line", { count: "\u0000" }).split("\u0000");
    forecastPreNode.data = pre;
    forecastPostNode.data = post;
    setText(forecastWarningNode, t("hud.forecast.airWarning"));
    atlasNode.setAttribute("aria-label", t(atlasSpeaker === "vesayet" ? "hud.vesayet.speaking" : "hud.atlas.speaking"));
  };
  let atlasSpeaker: "atlas" | "vesayet" = "atlas";
  applyStaticLabels();

  /**
   * Telsiz gostergesi: konusan surece gorunur (sahne `game:hud-atlas`).
   * `true`/"atlas": ATLAS; "vesayet": dusman yapay zeka VESAYET (ATLAS-VESAYET
   * konusmasi) -- ayni kutu, ayni yer (dar ekranda yerlesim oynamiyor),
   * kirmizi/koyu dusman tonu ve etiket "VESAYET".
   */
  const showAtlas = (speaking: boolean | "atlas" | "vesayet") => {
    atlasNode.hidden = !speaking;
    if (!speaking) return;
    const speaker = speaking === "vesayet" ? "vesayet" : "atlas";
    if (speaker === atlasSpeaker) return;
    atlasSpeaker = speaker;
    atlasNode.classList.toggle("game-hud__atlas--vesayet", speaker === "vesayet");
    setText(atlasNode.querySelector<HTMLElement>("b")!, speaker === "vesayet" ? "VESAYET" : "ATLAS");
    atlasNode.setAttribute("aria-label", t(speaker === "vesayet" ? "hud.vesayet.speaking" : "hud.atlas.speaking"));
  };

  /**
   * Dalganin hava etiketi ve kurulumdaki ongoru kutusu.
   *
   * Ucanlar bir donem hic duyurulmuyordu: bar yalnizca dalga numarasini
   * yaziyordu ve havayi vuramayan kurulum 5. dalgada tam canla siliniyordu.
   *
   * Kutu cubugun altina asili, akisin disinda: belirip kaybolmasi cubugun
   * olculen boyunu degistirmiyor, yani kamera haritayi yeniden sigdirmiyor.
   * Kutu gorunurken dalga numarasinin yanindaki etiket saklaniyor -- ayni
   * bilgi kutuda zaten yaziyor ve etiket dar ekranda "Kurulum 0/1" yazisini
   * kirpardi. Kart secimi acikken kutu yok, etiket orada kaliyor: secim
   * perdesinin ustunde gorunen tek yer bu cubuk.
   */
  const renderWaveAir = (next: HudState) => {
    const air = next.waveAirMode;
    const forecastVisible = next.forecastEnemyCount > 0;
    const airClass = air
      ? `game-hud__air game-hud__air--${air}${next.airWarning ? " game-hud__air--danger" : ""}`
      : "game-hud__air";
    setHidden(waveAirNode, !air || forecastVisible);
    setClass(waveAirNode, airClass);
    // Kurulumda "Devam" dugmesi ve hava etiketi birlikteyken dar cubukta yer
    // kalmiyor; o zaman "/20" cekiliyor (CSS), hava haberi kirpilmasin.
    const crowded = Boolean(air) && !forecastVisible && next.continueVisible;
    if (waveVitalNode.classList.contains("is-crowded") !== crowded) waveVitalNode.classList.toggle("is-crowded", crowded);
    // Ayni sikisiklikta dar cubukta ust satirdaki deneyim de yer aciyor (CSS);
    // deger Detay panelindeki ★ cipinde kaliyor, hava haberi kirpilmiyor.
    if (root.classList.contains("is-wave-crowded") !== crowded) root.classList.toggle("is-wave-crowded", crowded);

    setHidden(forecastNode, !forecastVisible);
    if (!forecastVisible) return;
    const pattern = next.forecastPattern;
    setClass(forecastNode, `game-hud__forecast${next.airWarning ? " game-hud__forecast--danger" : ""}${pattern ? " game-hud__forecast--pattern" : ""}`);
    setText(forecastCountNode, String(next.forecastEnemyCount));
    // Dalga paterni: ikinci satirda adi ve kisa ipucu ("Sürü · çok sayıda hızlı koşucu").
    setHidden(forecastPatternNode, !pattern);
    if (pattern) {
      const keys = WAVE_PATTERN_LABEL_KEYS[pattern];
      setText(forecastPatternNameNode, t(keys.name));
      setText(forecastPatternHintNode, t(keys.hint));
    }
    // Agir dalga: sayinin hemen yaninda, hava etiketinden once. Ayni kisa
    // satirda kaliyor; kutu yuksekligi ve cubugun olcusu degismiyor.
    const heavy = next.forecastHpStep;
    setHidden(forecastHeavyNode, heavy === undefined);
    // Sayi kutunun kendi anahtariyla (`hud.forecast.hpStep`): iki basamak,
    // Turkcede ondalik virgul. Intl degil `toFixed`: Intl esitlikte (1.005)
    // farkli yuvarliyor, Turkce metin eskisinden sapardi.
    if (heavy !== undefined) {
      const fixed = heavy.toFixed(2);
      const step = numberLocale() === "tr-TR" ? fixed.replace(".", ",") : fixed;
      setText(forecastHeavyNode, t("hud.forecast.hpStep", { v: step }));
    }
    setHidden(forecastAirNode, !air);
    setClass(forecastAirNode, airClass);
    setText(forecastAirNode, air === "mixed" ? t("hud.airMixed") : t("hud.air"));
    setHidden(forecastWarningNode, !next.airWarning);
    // Us duzeni: siradaki dalganin acik kenarlari, acilis sirasiyla; ilk kez
    // acilan "(yeni)". Eski sunucuda alan yok, satir gizli.
    const edges = parseForecastEdges(next.forecastEdges);
    setHidden(forecastEdgesNode, edges.length === 0);
    if (edges.length > 0) {
      const list = edges.map((edge) => t(FORECAST_EDGE_KEYS[edge])).join(", ");
      setText(forecastEdgesNode, t("hud.forecast.edges", { list }));
    }
    // "Nexusu çevrele": kutunun dokunulabilir satiri.
    const baseRow = Boolean(next.baseSurroundLabel);
    setHidden(forecastBaseNode, !baseRow);
    setHidden(surroundBaseButton, !next.baseSurroundLabel);
    if (next.baseSurroundLabel) {
      setText(surroundBaseButton, next.baseSurroundLabel);
      surroundBaseButton.disabled = !next.baseSurroundEnabled;
    }
    // Kutunun altina inen toast'lar ve ATLAS gostergesi kutunun boyu kadar
    // asagida (CSS `--hud-forecast-drop`): tek satir ~26 px, her ek satir ~16,
    // dugme satiri ~28; ustune 12 px pay.
    const lines = (pattern ? 1 : 0) + (next.airWarning ? 1 : 0) + (edges.length > 0 ? 1 : 0);
    const drop = `${38 + lines * 16 + (baseRow ? 28 : 0)}px`;
    if (root.style.getPropertyValue("--hud-forecast-drop") !== drop) root.style.setProperty("--hud-forecast-drop", drop);
  };

  root.querySelectorAll<HTMLElement>("[data-hud]").forEach((element) => element.addEventListener("pointerup", (event) => {
    event.stopPropagation();
    const action = element.dataset.hud;
    if (action === "surround-base") dispatch("surroundBase");
    if (action === "perf") dispatch("togglePerfHud");
    if (action === "menu") dispatch("toggleAudioHud");
    if (action === "stats") dispatch("toggleStatsHud");
    if (action === "stats-damage") dispatch("setStatsTab", 0);
    if (action === "stats-dps") dispatch("setStatsTab", 1);
    if (action === "stats-effects") dispatch("setStatsTab", 2);
  }));

  /**
   * Ikincil serit: tek satir, yalnizca simge ve sayi.
   *
   * Serit bir donem sariyordu. Sarma bir gorunum tercihi degil, oyunun ortasinda
   * haritanin boyunu degistiren bir seydi: bir rozet birkac piksel buyudugunde
   * sarma noktasi kayiyor, cubuk bir satir uzuyor ve kamera haritayi yeniden
   * olcekliyordu. Ping saniyede bir degistigi icin bu surekli oluyordu.
   *
   * Cozum genisligi geri kazanmak. Yazili etiketler ("KALAN", "İTİBAR",
   * "KALİTE") seridin yarisini yiyordu; hepsi simgeye indi ve adlari ipucunda
   * duruyor. Kalan sekiz rozet tek satira siginca sarma ihtimali kalmiyor --
   * ve satir yine de dolarsa rozetler kirpiliyor, alt satir acilmiyor.
   *
   * ★ ve ping rozetleri sabit dugum: seridin geri kalani degistikce
   * `innerHTML` ile yeniden kuruluyor ve kurulan dugumdeki animasyon (★'in
   * "yukseltme hazir" parlamasi) yarida siliniyordu. Ping saniyede bir
   * degistigi icin bu, parlamanin hic gorunmemesi demekti; sabit dugumde
   * ping de artik seridi yeniden kurdurmuyor. Degisken rozetler
   * `display: contents` bir kabin icinde, yani esnek dizilim ayni.
   *
   * 375 px'te ZentaX'in sekiz rozeti sigmiyordu. Genislik uc yerden geldi:
   * dar cubukta daha siki ic bosluklar (CSS); "463/500"un tavani ("/500")
   * dalga "/20"si gibi kucuk ve soluk; ping rozetinde sayi, birim ve sapma
   * ("±3") ayri parca. Yer daralinca once sapma, sonra birim, sonra sayi
   * rozetten dusuyor ve renkli nokta kaliyor (CSS); ayrintisi ipucunda. Oyun
   * sayilari ancak ondan sonra kisiliyor.
   */
  let lastStripKey = "";
  const setTitle = (node: HTMLElement, title: string) => {
    if (node.title !== title) node.title = title;
  };
  /** "463/500" -> sayi ve kucuk tavan; egik cizgi yoksa deger oldugu gibi. */
  const chipValue = (value: string) => {
    const slash = value.indexOf("/");
    return slash > 0
      ? `${escapeHudText(value.slice(0, slash))}<small>${escapeHudText(value.slice(slash))}</small>`
      : escapeHudText(value);
  };
  /** Sahnenin ping metni ("45 ms ±3", "999+ ms ±99+"); bicim tanimazsa metnin tamami sayi yerinde. */
  const PING_TEXT = /^(\S+) ms(?: (\S+))?$/;
  const renderPing = (ping: string) => {
    const match = PING_TEXT.exec(ping);
    setText(pingValueNode, match ? match[1] : ping);
    setHidden(pingUnitNode, !match);
    setText(pingJitterNode, match?.[2] ?? "");
    setHidden(pingJitterNode, !match?.[2]);
  };
  const renderStrip = (stats: HudStats, ping: string, pingTone: HudState["pingTone"], pingDetail: string, upgradeReady: boolean) => {
    // Muhimmat cipinin etiketi katalog adlarindan: "Kurşun · Aura kristali · Güç çekirdeği".
    const ammoLabel = AMMO_TYPE_ORDER.map((type) => ammoTypeLabels[type]).join(" · ");
    const chip = (icon: string, value: string, title: string, extraClass = "") =>
      `<span class="game-hud__chip ${extraClass}" title="${escapeHudText(title)}">`
        + `<i aria-hidden="true">${escapeHudText(icon)}</i><span class="game-hud__detail-label">${escapeHudText(title)}</span><b>${chipValue(value)}</b></span>`;

    const chips: string[] = [
      chip("☠", String(stats.enemiesLeft), t("hud.enemiesLeft")),
      ...stats.extras.map((extra) => chip(extra.icon, extra.value, extra.label)),
      chip("⚡", `${Math.floor(stats.energy)}/${Math.floor(stats.maxEnergy)}`, t("hud.energy")),
      `<span class="game-hud__chip game-hud__chip--ammo" title="${escapeHudText(ammoLabel)}">`
        + `<span class="game-hud__detail-label">${escapeHudText(ammoLabel)}</span><em class="is-bullet" aria-hidden="true">▪</em><b>${Math.floor(stats.ammo.bullet)}</b>`
        + `<em class="is-aura" aria-hidden="true">◈</em><b>${Math.floor(stats.ammo.auraCrystal)}</b>`
        + `<em class="is-power" aria-hidden="true">✦</em><b>${Math.floor(stats.ammo.powerCrystal)}</b>`
        + `</span>`
    ];
    const key = chips.join("");
    if (key !== lastStripKey) {
      lastStripKey = key;
      stripDynamicNode.innerHTML = key;
    }

    setHidden(root.querySelector<HTMLElement>("[data-hud-details-ready]")!, !upgradeReady);
    setText(xpValueNode, formatXp(stats.experience));
    if (xpChipNode.classList.contains("is-ready") !== upgradeReady) xpChipNode.classList.toggle("is-ready", upgradeReady);
    setTitle(xpChipNode, upgradeReady ? t("hud.experienceReady") : t("hud.experience"));
    setText(xpTopNode, compactNumber(stats.experience));
    if (xpVitalNode.classList.contains("is-ready") !== upgradeReady) xpVitalNode.classList.toggle("is-ready", upgradeReady);
    const xpTitle = upgradeReady ? t("hud.experienceReady") : t("hud.experience");
    setTitle(xpVitalNode, xpTitle);
    if (xpVitalNode.getAttribute("aria-label") !== xpTitle) xpVitalNode.setAttribute("aria-label", xpTitle);

    renderPing(ping);
    setClass(pingChipNode, `game-hud__chip game-hud__chip--ping game-hud__chip--${pingTone}`);
    setTitle(pingChipNode, pingDetail || t("hud.latency"));
  };

  /**
   * CSS animasyonunu yerlesim zorlamadan bastan baslatir.
   *
   * Ayni kareler iki adla tanimli (`-a`/`-b`) ve sinif aralarinda gidip
   * geliyor; animasyon adi degisince tarayici animasyonu yeniden baslatiyor.
   * Sinifi silip ekleyerek yeniden baslatmak araya bir `offsetWidth`
   * okumasi, yani her seferinde yerlesim hesabi isterdi -- altin saniyede
   * birkac kez artiyor.
   */
  const replayAnimation = (node: HTMLElement, base: string) => {
    const useB = node.classList.contains(`${base}-a`);
    node.classList.remove(`${base}-${useB ? "a" : "b"}`);
    node.classList.add(`${base}-${useB ? "b" : "a"}`);
  };
  const clearAnimation = (node: HTMLElement, base: string) => {
    node.classList.remove(`${base}-a`, `${base}-b`);
  };

  /**
   * Altin cipi: artista 300 ms icinde sayarak yetisiyor ve bir kez atiyor
   * (1 -> 1.18 -> 1). Harcamada beklemeden iniyor. Gosterilen deger hicbir
   * zaman gercek altini asmiyor (`CountUpValue`): oyuncu harcayamayacagi bir
   * sayi gormuyor. Oldurme altini saniyede birkac kez gelebildigi icin
   * surmekte olan atim yeniden baslatilmiyor, bitmesi bekleniyor; sayim ise
   * her artista o anki degerden devam ediyor.
   *
   * Kare dongusu yalnizca sayim surerken calisiyor.
   */
  const goldCounter = new CountUpValue(GOLD_COUNT_UP_MS);
  let goldFrame = 0;
  let lastGoldPulseAt = Number.NEGATIVE_INFINITY;
  const drawGold = (now: number) => setText(goldNode, compactNumber(goldCounter.valueAt(now)));
  const tickGold = () => {
    goldFrame = 0;
    const now = performance.now();
    drawGold(now);
    if (!goldCounter.isSettled(now)) goldFrame = requestAnimationFrame(tickGold);
  };
  const syncGold = (gold: number) => {
    const now = performance.now();
    if (goldCounter.set(gold, now) && now - lastGoldPulseAt >= GOLD_COUNT_UP_MS) {
      lastGoldPulseAt = now;
      replayAnimation(goldVitalNode, "is-pulse");
    }
    drawGold(now);
    if (!goldCounter.isSettled(now) && goldFrame === 0) goldFrame = requestAnimationFrame(tickGold);
  };
  const settleGold = () => {
    goldCounter.settle();
    drawGold(performance.now());
  };

  /**
   * Topluca gelen altin (dalga bonusu, satis, beceri): cipin hemen altinda
   * 800 ms "+N". Akisin disinda, bardaki hicbir seyi itmiyor ve cubugun
   * boyunu degistirmiyor (kamera haritayi yeniden sigdirmasin). Gorunurken
   * ikinci bir toplu artis gelirse etiket ikisinin toplamini yaziyor.
   *
   * Hareket azaltmada etiket kipirdamadan duruyor ve sure dolunca kalkiyor;
   * bilgi tasidigi icin hic gostermemek yanlis olurdu.
   */
  let goldGainTimer = 0;
  let goldGainShown = 0;
  const hideGoldGain = () => {
    window.clearTimeout(goldGainTimer);
    goldGainTimer = 0;
    goldGainShown = 0;
    goldGainNode.hidden = true;
    clearAnimation(goldGainNode, "is-show");
  };
  const showGoldGain = (amount: number) => {
    if (!(amount > 0) || root.classList.contains("game-hud--hidden")) return;
    const rootRect = root.getBoundingClientRect();
    const vitalRect = goldVitalNode.getBoundingClientRect();
    goldGainNode.style.left = `${Math.round(vitalRect.left - rootRect.left)}px`;
    goldGainNode.style.top = `${Math.round(vitalRect.bottom - rootRect.top + 2)}px`;
    goldGainShown = (goldGainNode.hidden ? 0 : goldGainShown) + amount;
    goldGainNode.textContent = `+${compactNumber(goldGainShown)}`;
    goldGainNode.hidden = false;
    replayAnimation(goldGainNode, "is-show");
    window.clearTimeout(goldGainTimer);
    goldGainTimer = window.setTimeout(hideGoldGain, GOLD_GAIN_LABEL_MS);
  };

  /** ★ bir kez parliyor: "hic yoktu -> artik bir kuleyi yukseltebilirsin". */
  const flashUpgradeReady = () => {
    if (root.classList.contains("game-hud--hidden")) return;
    replayAnimation(xpChipNode, "is-flash");
  };

  /**
   * Dalga temizleme damgasi: "DALGA 7/20 TEMİZLENDİ", altinda 150 ms arayla
   * dusman, altin ve dalga bonusu satirlari.
   *
   * Sunucunun zaten bekledigi 2 sn'lik molada, haritanin ust yarisinda;
   * dokunusu tutmuyor ve akisin disinda, yani cubugun boyu (ve kamera)
   * degismiyor. Seri afisi seridin ust dilimine (%17) iniyor; damga ondan
   * asagida ki son oldurmenin serisiyle ust uste binmesin. HUD kart
   * perdesinin ustunde durdugu icin kart ekrani acilinca sahne damgayi hemen
   * kaldiriyor.
   *
   * Ic kisim her damgada yeniden kuruluyor: yeni dugumun animasyonlari
   * bastan basliyor, yerlesim zorlamaya gerek yok (dalga basina bir kez).
   * Metin `textContent` ile yaziliyor. Hareket azaltmada damga kipirdamadan
   * duruyor ve suresi dolunca kalkiyor.
   */
  let waveClearTimer = 0;
  const hideWaveClear = () => {
    window.clearTimeout(waveClearTimer);
    waveClearTimer = 0;
    if (!waveClearNode.hidden) waveClearNode.hidden = true;
    if (waveClearNode.firstChild) waveClearNode.replaceChildren();
  };
  /**
   * Damgayi cubukla alt panel arasindaki seridin `ratio`suna koyar. Olcu
   * yalnizca damga acilirken okunuyor (dalga ya da ulti basina bir kez).
   */
  const placeInArenaBand = (node: HTMLElement, ratio: number) => {
    const rootRect = root.getBoundingClientRect();
    const canvasHeight = game.canvas?.getBoundingClientRect().height ?? 0;
    const panel = document.querySelector<HTMLElement>(".game-controls__panel");
    const band = Math.max(0, canvasHeight - rootRect.height - (panel ? panel.getBoundingClientRect().height : 0));
    node.style.top = `${Math.round(rootRect.height + band * ratio)}px`;
  };
  const showWaveClear = (stamp: WaveClearStampText) => {
    if (root.classList.contains("game-hud--hidden")) return;
    placeInArenaBand(waveClearNode, WAVE_CLEAR_BAND_RATIO);

    const card = document.createElement("div");
    card.className = "game-hud__wave-clear-card";
    const title = document.createElement("strong");
    title.className = "game-hud__wave-clear-title";
    title.textContent = stamp.title;
    card.append(title);
    if (stamp.lines.length > 0) {
      const lines = document.createElement("p");
      lines.className = "game-hud__wave-clear-lines";
      stamp.lines.forEach(({ kind, text }, index) => {
        const line = document.createElement("span");
        line.className = `is-${kind}`;
        line.textContent = text;
        line.style.animationDelay = `${WAVE_CLEAR_LINE_DELAY_MS + index * WAVE_CLEAR_LINE_STAGGER_MS}ms`;
        lines.append(line);
      });
      card.append(lines);
    }
    waveClearNode.replaceChildren(card);
    waveClearNode.hidden = false;
    window.clearTimeout(waveClearTimer);
    waveClearTimer = window.setTimeout(hideWaveClear, WAVE_CLEAR_STAMP_MS);
  };

  /**
   * Ulti karnesi: "SÜTUN · 6 isabet · 4 öldü", sutunda altinda nisanin
   * derecesi ("MÜKEMMEL NİŞAN" / "İyi nişan · 5/6" / en kalabalik sutun).
   *
   * Dalga damgasiyla ayni kurallar: dokunusu tutmuyor, akisin disinda (cubuk
   * ve kamera oynamiyor), metin `textContent` ile, ic kisim her karnede
   * yeniden kuruluyor ki animasyon bastan baslasin. Kenar karakterin renginde.
   * Derece yalnizca renkle soylenmiyor: metni zaten farkli.
   */
  let ultimateTimer = 0;
  const hideUltimateStamp = () => {
    window.clearTimeout(ultimateTimer);
    ultimateTimer = 0;
    if (!ultimateNode.hidden) ultimateNode.hidden = true;
    if (ultimateNode.firstChild) ultimateNode.replaceChildren();
  };
  const showUltimateStamp = (stamp: UltimateStampEvent) => {
    if (root.classList.contains("game-hud--hidden")) return;
    placeInArenaBand(ultimateNode, ULTIMATE_STAMP_BAND_RATIO);
    ultimateNode.style.setProperty("--ult-color", stamp.color);

    const card = document.createElement("div");
    card.className = "game-hud__ultimate-card";
    const title = document.createElement("strong");
    title.className = "game-hud__ultimate-title";
    title.textContent = stamp.title;
    card.append(title);
    if (stamp.grade) {
      const grade = document.createElement("span");
      grade.className = `game-hud__ultimate-grade is-${stamp.grade.tier}`;
      grade.textContent = stamp.grade.text;
      card.append(grade);
    }
    ultimateNode.replaceChildren(card);
    ultimateNode.hidden = false;
    // Ulti Beceriler cekmecesinden ataniyor ve cekmece acik kaliyor (oyuncu
    // hemen bir beceri kullanabilir, Zeynep sutunu onunla nisanliyor). Damga
    // seridin %56'sinda cekmecenin ustune biniyor ve dugmelerini ortuyordu;
    // acik cekmece varsa damga onun ustunde duruyor. Olcu yine damga
    // acilirken bir kez.
    const drawer = document.querySelector<HTMLElement>(".game-controls__drawer");
    if (drawer) {
      const rootRect = root.getBoundingClientRect();
      const drawerTop = drawer.getBoundingClientRect().top - rootRect.top;
      const height = ultimateNode.offsetHeight;
      const currentTop = parseFloat(ultimateNode.style.top) || 0;
      if (currentTop + height > drawerTop - 6) {
        ultimateNode.style.top = `${Math.round(Math.max(rootRect.height + 4, drawerTop - 6 - height))}px`;
      }
    }
    window.clearTimeout(ultimateTimer);
    ultimateTimer = window.setTimeout(hideUltimateStamp, ULTIMATE_STAMP_MS);
  };

  /**
   * Kozmetik kombo hapi: arenanin sag ustunde, cubugun hemen altinda.
   *
   * Yalnizca gosterge -- sayi senin gercek oldurme zincirin, oyuna hicbir
   * etkisi yok. ×3'te belirip ×8'e kadar isiniyor ve buyuyor (renk ve boy
   * orada doyuyor, sayi dogru kalmaya devam ediyor). "ÇİFT!" / "ÜÇLÜ!" kendi
   * kisa suresiyle yaninda. Takimin soluk varyanti ("EKİP ×N") yalnizca
   * senin kombon yokken ve atmadan.
   *
   * Konum CSS'te (`top: calc(100% + ...)`): kombo saniyede birkac kez
   * guncellenebiliyor, her seferinde olcu okumak yerlesim zorlardi. Sicaklik
   * `data-heat`te ve takim bayragi `classList`te: sinif adini toptan yazmak
   * atim animasyonunun (-a/-b) yeniden baslamasini bozardi. Hareket
   * azaltmada atim yok, renk ve sayi ayni.
   */
  let comboTimer = 0;
  let comboMultiTimer = 0;
  const hideComboMulti = () => {
    window.clearTimeout(comboMultiTimer);
    comboMultiTimer = 0;
    if (!comboMultiNode.hidden) comboMultiNode.hidden = true;
    clearAnimation(comboMultiNode, "is-show");
  };
  const hideCombo = () => {
    window.clearTimeout(comboTimer);
    comboTimer = 0;
    if (!comboNode.hidden) comboNode.hidden = true;
    clearAnimation(comboNode, "is-bump");
    hideComboMulti();
  };
  const showCombo = (combo: ComboHudState) => {
    if (root.classList.contains("game-hud--hidden") || !(combo.durationMs > 0)) return;
    setText(comboCountNode, combo.team ? t("hud.combo.team", { count: combo.count }) : `×${combo.count}`);
    const heat = String(combo.heat);
    if (comboNode.dataset.heat !== heat) comboNode.dataset.heat = heat;
    if (comboNode.classList.contains("is-team") !== combo.team) comboNode.classList.toggle("is-team", combo.team);
    const appearing = comboNode.hidden;
    comboNode.hidden = false;
    if (combo.pop || (appearing && !combo.team)) replayAnimation(comboNode, "is-bump");
    if (combo.team) {
      hideComboMulti();
    } else if (combo.multi) {
      setText(comboMultiNode, combo.multi);
      comboMultiNode.hidden = false;
      replayAnimation(comboMultiNode, "is-show");
      window.clearTimeout(comboMultiTimer);
      comboMultiTimer = window.setTimeout(hideComboMulti, Math.max(0, combo.multiMs ?? 0));
    }
    window.clearTimeout(comboTimer);
    comboTimer = window.setTimeout(hideCombo, combo.durationMs);
  };

  /**
   * Takim arkadasinin serisi: arenanin sol ustunde, onun renginde kucuk bir
   * toast. Afis ekranin ortasini kaplayan senin anin; arkadasinki kenardan
   * haber veriyor, senin afisini silmiyor ve kamerani oynatmiyor. En fazla
   * iki tane ust uste, en eskisi yer aciyor.
   */
  const teamStreakTimers = new Map<HTMLElement, number>();
  const removeTeamStreak = (item: HTMLElement) => {
    window.clearTimeout(teamStreakTimers.get(item));
    teamStreakTimers.delete(item);
    item.remove();
  };
  const hideTeamStreaks = () => {
    for (const item of [...teamStreakTimers.keys()]) removeTeamStreak(item);
    if (teamStreaksNode.firstChild) teamStreaksNode.replaceChildren();
  };
  /** Yigina bir toast ekler; en fazla iki tane, en eskisi yer aciyor. */
  const pushTeamToast = (item: HTMLElement) => {
    teamStreaksNode.append(item);
    while (teamStreaksNode.childElementCount > TEAM_STREAK_TOAST_LIMIT) {
      const oldest = teamStreaksNode.firstElementChild;
      if (!(oldest instanceof HTMLElement)) break;
      removeTeamStreak(oldest);
    }
    teamStreakTimers.set(item, window.setTimeout(() => removeTeamStreak(item), TEAM_STREAK_TOAST_MS));
  };
  const showTeamStreak = (toast: TeamStreakToast) => {
    if (root.classList.contains("game-hud--hidden")) return;
    const item = document.createElement("p");
    item.className = "game-hud__team-streak";
    item.style.setProperty("--team-color", toast.color);
    const title = document.createElement("b");
    title.textContent = `${toast.name}: ${toast.label}!`;
    item.append(title);
    if (toast.buff) {
      const buff = document.createElement("span");
      buff.textContent = toast.buff;
      item.append(buff);
    }
    pushTeamToast(item);
  };
  /**
   * Takim arkadasinin ultisi: ayni yigin, tek satir ("Zeynep ULTİ · 4 öldü").
   * Arkadasin ultisi eskiden hic duyulmuyordu; simdi kenardan, sessiz.
   */
  const showTeamUltimate = (chip: TeamUltimateChip) => {
    if (root.classList.contains("game-hud--hidden")) return;
    const item = document.createElement("p");
    item.className = "game-hud__team-streak game-hud__team-streak--ultimate";
    item.style.setProperty("--team-color", chip.color);
    const title = document.createElement("b");
    title.textContent = chip.text;
    item.append(title);
    pushTeamToast(item);
  };

  /**
   * Takim bildirimi (kulene baglanan Sunucu, Riskli Yatirim): ayni yigin, iki
   * satir. Ust satir kim ve ne, alt satir sonucu.
   */
  const showTeamNotice = (toast: TeamNoticeToast) => {
    if (root.classList.contains("game-hud--hidden")) return;
    const item = document.createElement("p");
    item.className = "game-hud__team-streak game-hud__team-streak--notice";
    item.style.setProperty("--team-color", toast.color);
    const title = document.createElement("b");
    title.textContent = toast.title;
    const detail = document.createElement("span");
    detail.textContent = toast.detail;
    item.append(title, detail);
    pushTeamToast(item);
  };

  /**
   * Co-op asisti ("Atakan işaretledi → Zeynep bitirdi"): ayni yigin, tek
   * satir, soluk. Bir dipnot; serinin ve ultinin toast'larindan geride durmali.
   */
  const showTeamAssist = (toast: TeamAssistToast) => {
    if (root.classList.contains("game-hud--hidden") || typeof toast?.text !== "string") return;
    const item = document.createElement("p");
    item.className = "game-hud__team-streak game-hud__team-streak--assist";
    item.style.setProperty("--team-color", toast.color);
    const text = document.createElement("span");
    text.textContent = toast.text;
    item.append(text);
    pushTeamToast(item);
  };

  /** Mac kapaninca: sayim ve animasyonlar bir sonraki maca tasinmasin. */
  const resetRewardFeel = () => {
    goldCounter.reset();
    if (goldFrame !== 0) cancelAnimationFrame(goldFrame);
    goldFrame = 0;
    lastGoldPulseAt = Number.NEGATIVE_INFINITY;
    clearAnimation(goldVitalNode, "is-pulse");
    clearAnimation(xpChipNode, "is-flash");
    hideGoldGain();
    hideWaveClear();
    hideUltimateStamp();
    hideCombo();
    hideTeamStreaks();
  };

  const formatStatValue = (value: number) => (value >= 10000 ? `${(value / 1000).toFixed(1)}k` : String(Math.round(value)));

  /**
   * Istatistik panelinin govdesi.
   *
   * Ilk iki sekme ayni kule listesini iki ayri olcute gore siraliyor: toplam
   * hasar kosun tamamini, anlik DPS su ani anlatiyor. Ayri sorular -- dalga
   * boyunca hicbir sey yapmayan ama toplamda onde gorunen bir kule ancak
   * ikisini yan yana koyunca yakalaniyor.
   *
   * Ucuncu sekme etkileri gosteriyor, cunku sikayet tam oradaydi: kulenin
   * hasari zaten goruluyordu, kanamanin ya da yavaslatmanin ne is yaptigi
   * hicbir yerde yazmiyordu.
   */
  const renderStatsRows = (next: HudState) => {
    if (next.statsTab === "effects") {
      if (next.statsEffects.length === 0) {
        return `<p class="game-hud__stats-empty">${escapeHudText(t("hud.stats.noEffects"))}</p>`;
      }
      return next.statsEffects
        .map((entry) => {
          const value = entry.unit === "seconds" ? t("hud.stats.seconds", { v: entry.value.toFixed(1) }) : formatStatValue(entry.value);
          return `<li><span class="game-hud__stats-name">${escapeHudText(entry.label)}</span><b>${escapeHudText(value)}</b></li>`;
        })
        .join("");
    }

    if (next.statsTowers.length === 0) {
      return `<p class="game-hud__stats-empty">${escapeHudText(t("hud.stats.noTowers"))}</p>`;
    }

    const byDps = next.statsTab === "dps";
    const rows = [...next.statsTowers].sort((a, b) => (byDps ? b.dps - a.dps : b.damage - a.damage));
    // Cubugun boyu en buyuge gore: sayilari tek tek okumadan siralamayi
    // gormek icin.
    const peak = Math.max(1, ...rows.map((tower) => (byDps ? tower.dps : tower.damage)));
    return rows
      .map((tower, index) => {
        const value = byDps ? tower.dps : tower.damage;
        const ratio = Math.max(0, Math.min(1, value / peak)) * 100;
        const shown = byDps ? value.toFixed(1) : formatStatValue(value);
        return `<li><span class="game-hud__stats-rank">${index + 1}</span>`
          + `<span class="game-hud__stats-name">${escapeHudText(tower.name)} <em>${escapeHudText(t("hud.stats.level", { level: tower.level }))}</em></span>`
          + `<span class="game-hud__stats-bar"><i style="width:${ratio.toFixed(1)}%"></i></span>`
          + `<b>${escapeHudText(shown)}</b></li>`;
      })
      .join("");
  };

  const renderStatsPopup = (next: HudState) => {
    if (!next.statsOpen) return "";
    const tab = (id: string, label: string, active: boolean) =>
      `<button data-hud="stats-${id}" aria-pressed="${active}" class="${active ? "is-active" : ""}">${escapeHudText(label)}</button>`;
    return `<section class="game-hud__popup game-hud__popup--stats"><button data-hud="stats">×</button>`
      + `<strong>${escapeHudText(t("hud.stats.title"))}</strong>`
      + `<nav class="game-hud__stats-tabs">`
      + tab("damage", t("hud.stats.totalDamage"), next.statsTab === "damage")
      + tab("dps", t("hud.stats.liveDps"), next.statsTab === "dps")
      + tab("effects", t("hud.stats.effects"), next.statsTab === "effects")
      + `</nav><ul class="game-hud__stats-list">${renderStatsRows(next)}</ul></section>`;
  };

  /**
   * Ayarlar ve menu paneli (cubuktaki ☰ dugmesi).
   *
   * En ustte tam genislikte "Menüye dön": oyuncu mactan cikis yolunu
   * bulamiyordu -- dugme eskiden ♪ simgeli ses panelinin dibindeydi. Altinda
   * ses bolumu.
   *
   * Dort kaydirici: muzik, seslendirme (seri anonslari ve uyarilar), efektler
   * (sentez odul sesleri) ve vurus sesleri (kulelerin carpma sesi; Efektler'in
   * altinda carpan, oyunun en sik sesi oldugu icin ayri kisilabiliyor).
   * Efektler 0 iken vurus sesleri de duyulmuyor; kaydiricinin altindaki not
   * bunu soyluyor (Efektler surulurken canli aciliyor ve kapaniyor).
   *
   * Titresim kutusu yalnizca destekleyen cihazda: iOS Safari titresimi hic
   * desteklemiyor ve orada ise yaramayan bir kutu oyuncuyu yaniltirdi.
   */
  const canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  const volumeSlider = (label: string, channel: string, value: number, extra = "") =>
    `<label>${escapeHudText(label)} <input data-volume="${channel}" type="range" min="0" max="1" step="0.01" value="${value}"${extra}><output>${Math.round(value * 100)}%</output></label>`;
  const renderAudioPopup = (next: HudState) => {
    if (!next.audioOpen) return "";
    return `<section class="game-hud__popup game-hud__popup--audio"><button data-hud="menu">×</button><strong>${escapeHudText(t("hud.menu.title"))}</strong>`
      + `<button type="button" class="game-hud__popup-resume" data-hud="suspend">${escapeHudText(t("hud.menu.return"))}</button>`
      + `<button type="button" class="game-hud__popup-quit" data-hud="quit">${escapeHudText(t("hud.quit.button"))}</button>`
      + `<button type="button" class="game-hud__fullscreen" data-hud="fullscreen">`
      + `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/></svg><span></span></button>`
      + `<p class="game-hud__popup-note" data-fullscreen-error role="status" hidden>${escapeHudText(t("hud.fullscreen.error"))}</p>`
      + `<p class="game-hud__popup-section">${escapeHudText(t("hud.audio.title"))}</p>`
      + volumeSlider(t("hud.audio.music"), "music", next.musicVolume)
      + volumeSlider(t("hud.audio.voice"), "voice", next.voiceVolume)
      + volumeSlider(t("hud.audio.sfx"), "sfx", next.sfxVolume)
      + volumeSlider(t("hud.audio.hit"), "hit", next.hitVolume, ` aria-describedby="game-hud-hit-note"`)
      + `<p id="game-hud-hit-note" class="game-hud__popup-note" data-hit-note${next.sfxVolume > 0 ? " hidden" : ""}>`
      + `${escapeHudText(t("hud.audio.hitNote"))}</p>`
      + (canVibrate
        ? `<label>${escapeHudText(t("hud.audio.vibration"))} <input data-toggle="vibration" type="checkbox"${next.vibration ? " checked" : ""}></label>`
        : "")
      // ATLAS anonslari: seviye "Seslendirme" kaydiricisinda, burada yalnizca ac/kapat.
      + `<label>${escapeHudText(t("hud.audio.atlas"))} <input data-toggle="atlas" type="checkbox"${next.atlasVoice ? " checked" : ""}></label>`
      // Gizlilik: oyuncu tercihi dogrudan depoya; sahneye gitmiyor.
      + `<label>${escapeHudText(t("menu.telemetry.label"))} <input data-toggle="telemetry" type="checkbox" aria-describedby="game-hud-telemetry-note"${readTelemetrySetting() ? " checked" : ""}></label>`
      + `<p id="game-hud-telemetry-note" class="game-hud__popup-note game-hud__popup-note--muted">${escapeHudText(t("menu.telemetry.note"))}</p>`
      + `</section>`;
  };
  const volumeActions: Record<string, string> = { music: "setMusicVolume", voice: "setVoiceVolume", sfx: "setSfxVolume", hit: "setHitVolume" };

  const syncFullscreenButton = () => {
    const button = popupsNode.querySelector<HTMLButtonElement>('[data-hud="fullscreen"]');
    if (!button) return;
    const mode = fullscreenState();
    button.disabled = mode === "unavailable";
    button.dataset.mode = mode;
    button.querySelector("span")!.textContent = t(`hud.fullscreen.${mode}`);
    popupsNode.querySelector<HTMLElement>("[data-fullscreen-error]")!.hidden = true;
  };
  onFullscreenChange(syncFullscreenButton);

  let lastPopupKey = "";
  const renderPopups = (next: HudState) => {
    if (next.perfOpen || next.statsOpen || next.audioOpen) detailsNode.open = false;
    const statsKey = next.statsOpen
      ? `stats:${next.statsTab}:${next.statsTowers.map((t) => `${t.id}:${Math.round(t.damage)}:${t.dps.toFixed(1)}`).join(",")}`
        + `:${next.statsEffects.map((e) => `${e.label}:${e.value.toFixed(1)}`).join(",")}`
      : "";
    const audioKey = next.audioOpen ? `audio:${next.musicVolume}:${next.voiceVolume}:${next.sfxVolume}:${next.hitVolume}:${next.vibration}:${next.atlasVoice}` : "";
    const key = `${next.perfOpen ? `perf:${next.perfText}` : ""}|${audioKey}|${statsKey}`;
    if (key === lastPopupKey) return;
    lastPopupKey = key;
    const audioTop = popupsNode.querySelector(".game-hud__popup--audio")?.scrollTop ?? 0;
    const statsTop = popupsNode.querySelector(`[data-hud="stats-${next.statsTab}"].is-active`)
      ? popupsNode.querySelector(".game-hud__stats-list")?.scrollTop : 0;
    popupsNode.innerHTML = `
      ${next.perfOpen ? `<section class="game-hud__popup game-hud__popup--perf"><button data-hud="perf">×</button><strong>${escapeHudText(t("hud.perf.title"))}</strong><pre>${escapeHudText(next.perfText)}</pre></section>` : ""}
      ${renderAudioPopup(next)}
      ${renderStatsPopup(next)}
    `;
    if (audioTop) popupsNode.querySelector(".game-hud__popup--audio")?.scrollTo(0, audioTop);
    if (statsTop) popupsNode.querySelector(".game-hud__stats-list")?.scrollTo(0, statsTop);
    popupsNode.querySelectorAll(".game-hud__popup > button:first-child").forEach((button) => {
      button.setAttribute("aria-label", t("controls.drawer.close"));
    });
    popupsNode.querySelectorAll<HTMLElement>("[data-hud]").forEach((element) => element.addEventListener("pointerup", (event) => {
      event.stopPropagation();
      const action = element.dataset.hud;
      if (action === "perf") dispatch("togglePerfHud");
      if (action === "menu") dispatch("toggleAudioHud");
      if (action === "suspend") dispatch("returnToMenu");
      if (action === "quit") dispatch("quitMatch");
      if (action === "stats") dispatch("toggleStatsHud");
      if (action === "stats-damage") dispatch("setStatsTab", 0);
      if (action === "stats-dps") dispatch("setStatsTab", 1);
      if (action === "stats-effects") dispatch("setStatsTab", 2);
    }));
    syncFullscreenButton();
    popupsNode.querySelector<HTMLButtonElement>('[data-hud="fullscreen"]')?.addEventListener("click", async () => {
      const note = popupsNode.querySelector<HTMLElement>("[data-fullscreen-error]")!;
      note.hidden = true;
      try {
        await toggleGameFullscreen();
      } catch {
        note.hidden = false;
      }
    });
    const hitNote = popupsNode.querySelector<HTMLElement>("[data-hit-note]");
    popupsNode.querySelectorAll<HTMLInputElement>("[data-volume]").forEach((input) => input.addEventListener("input", () => {
      const output = input.parentElement?.querySelector("output");
      if (output) output.value = `${Math.round(input.valueAsNumber * 100)}%`;
      const action = volumeActions[input.dataset.volume ?? ""];
      if (action) dispatch(action, Number(input.value));
      // Surukleme sirasinda panel yeniden cizilmiyor; not burada canli.
      if (hitNote && input.dataset.volume === "sfx") hitNote.hidden = Number(input.value) > 0;
    }));
    popupsNode.querySelectorAll<HTMLInputElement>("[data-toggle=\"vibration\"]").forEach((input) => input.addEventListener("change", () => {
      dispatch("setVibration", input.checked ? 1 : 0);
    }));
    popupsNode.querySelectorAll<HTMLInputElement>("[data-toggle=\"atlas\"]").forEach((input) => input.addEventListener("change", () => {
      dispatch("setAtlasVoice", input.checked ? 1 : 0);
    }));
    popupsNode.querySelectorAll<HTMLInputElement>("[data-toggle=\"telemetry\"]").forEach((input) => input.addEventListener("change", () => {
      setTelemetryEnabled(input.checked);
    }));
  };

  /** Kaynak geliri: kaynak basina simge, anlik ve 60 saniyelik sayi. Saniyede birkac kez degisiyor; dugumler yalniz liste degisince kuruluyor. */
  let ratesDrawn = "";
  const renderResourceRates = (value: string) => {
    const key = `${getLocale()}|${value}`;
    if (key === ratesDrawn) return;
    ratesDrawn = key;
    setHidden(ratesNode, !value);
    if (!value) return;
    const rows = value.split(",").map((row) => row.split(":") as [ResourceKind, string, string]);
    const kinds = `${getLocale()}|${rows.map(([kind]) => kind).join()}`;
    if (ratesNode.dataset.kinds !== kinds) {
      ratesNode.dataset.kinds = kinds;
      const names = getLocale() === "tr" ? RESOURCE_NAMES : RESOURCE_NAMES_EN;
      ratesNode.innerHTML = `<small>${t("hud.rates.unit")}</small><small>${t("hud.rates.now")}</small><small>${t("hud.rates.average")}</small>`
        + rows.map(([kind]) => `<img src="${assetUrl(`images/resources/resource-${kind}.png`)}" alt="${names[kind]}" /><b></b><span></span>`).join("");
    }
    const numbers = ratesNode.querySelectorAll<HTMLElement>("b, span");
    rows.forEach(([, now, average], index) => {
      setText(numbers[index * 2], now);
      setText(numbers[index * 2 + 1], average);
    });
  };

  const render = (next: HudState) => {
    state = next;
    // Sahnenin ilk durumu bos istatistik nesnesinin kendisi (henuz snapshot
    // yok). Onu gercek deger sanmak baslangic altinini sifirdan saydirir ve
    // "kazanilmis" gibi gosterirdi; ilk gercek deger sayimsiz yaziliyor.
    if (state.stats === EMPTY_HUD_STATS) {
      goldCounter.reset();
      setText(goldNode, compactNumber(state.stats.gold));
    } else {
      syncGold(state.stats.gold);
    }
    setText(healthNode, `${Math.max(0, Math.round(state.stats.health))}`);
    // Ogreticide sayac yerine "Eğitim"; toplam ("/20") ve kelime gizli.
    setText(waveNode, state.tutorial ? t("hud.tutorial") : `${state.stats.wave}`);
    waveVitalNode.classList.toggle("is-tutorial", Boolean(state.tutorial));
    setTitle(waveVitalNode, state.tutorial ? t("hud.tutorial") : t("hud.waveTitle", { wave: state.stats.wave, total: FINAL_WAVE }));
    renderWaveAir(state);
    // Can azaldikca renk isinir; sayiya bakmadan da fark edilmeli.
    const healthRatio = state.stats.maxHealth > 0 ? state.stats.health / state.stats.maxHealth : 1;
    root.dataset.health = healthRatio <= 0.25 ? "critical" : healthRatio <= 0.6 ? "low" : "ok";

    renderStrip(state.stats, state.ping, state.pingTone, state.pingDetail, state.upgradeReady);

    // Durum satiri yalnizca soyleyecek bir sey varken yer kaplar.
    const status = state.status.trim();
    statusNode.hidden = status.length === 0 || status.startsWith("#") || (state.continueVisible && !state.continueWaiting);
    setText(statusNode, status);
    setText(detailsRoom, statusNode.hidden ? status : "");

    // Keep the extra XP counter only while the tutorial points it out.
    xpVitalNode.hidden = !state.tutorial;
    renderResourceRates(state.resourceRates ?? "");
    renderPopups(state);
  };

  // Gorunurluk yalnizca sahneden gelen olaya bagli: kurulumda cizmek barin
  // menu ekraninin uzerinde belirmesine yol acardi.
  game.events.on("game:hud-state", (next: HudState) => {
    root.classList.remove("game-hud--hidden");
    render(next);
  });
  game.events.on("game:hud-hide", () => {
    root.classList.add("game-hud--hidden");
    detailsNode.open = false;
    resetRewardFeel();
  });
  game.events.on("game:hud-gold-gain", (amount: number) => showGoldGain(amount));
  game.events.on("game:hud-gold-settle", settleGold);
  game.events.on("game:hud-upgrade-ready", flashUpgradeReady);
  game.events.on("game:hud-wave-clear", showWaveClear);
  game.events.on("game:hud-wave-clear-hide", hideWaveClear);
  game.events.on("game:hud-combo", showCombo);
  game.events.on("game:hud-combo-hide", hideCombo);
  game.events.on("game:hud-team-streak", showTeamStreak);
  game.events.on("game:hud-team-streak-hide", hideTeamStreaks);
  game.events.on("game:hud-ultimate", showUltimateStamp);
  game.events.on("game:hud-ultimate-hide", hideUltimateStamp);
  game.events.on("game:hud-team-ultimate", showTeamUltimate);
  game.events.on("game:hud-team-notice", showTeamNotice);
  game.events.on("game:hud-assist", showTeamAssist);
  game.events.on("game:hud-atlas", showAtlas);
  // Dil degisince: sablonun sabit metinleri yerinde yeniden yaziliyor (dugum
  // ve dinleyiciler ayni), serit ve acik paneller anahtari bosaltilip son
  // durumla yeniden ciziliyor. Gecici damgalar (dalga, ulti, toast) kendi
  // suresiyle kalkiyor; metinleri sahneden hazir geliyor.
  onLocaleChange(() => {
    applyStaticLabels();
    lastStripKey = "";
    lastPopupKey = "";
    render(state);
  });
  window.addEventListener("resize", syncCanvasBounds);
  window.addEventListener("orientationchange", syncCanvasBounds);
  new ResizeObserver(syncCanvasBounds).observe(document.body);
  syncCanvasBounds();
  // Baslangic degerlerini gizliyken yaz: ilk olay geldiginde bar dolu acilsin.
  render(state);
}

/** Karakter sayaclari ve durum metni sunucudan geliyor; isaretleme olarak yorumlanmamali. */
function escapeHudText(value: string) {
  return value.replace(/[&<>"']/g, (character) => (
    character === "&" ? "&amp;"
      : character === "<" ? "&lt;"
      : character === ">" ? "&gt;"
      : character === "\"" ? "&quot;"
      : "&#39;"
  ));
}

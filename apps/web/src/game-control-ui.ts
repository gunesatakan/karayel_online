import { readHighClarity, setHighClarity } from "./high-clarity";
import { canUseHighClarity } from "./rendering";
import { fullscreenState, onFullscreenChange, toggleGameFullscreen } from "./game-fullscreen";
import { buildGroupFor, getRaceMatch, type BuildGroup, type getSupplyOverview } from "./match-overview";
import { characters, type AmmoType, type ResourceKind, ACTIVE_WORKER_ROLES, RESOURCE_NAMES, RESOURCE_NAMES_EN, percentToPerformance } from "@karayel/shared";
import { assetUrl } from "./asset-url";
import type { WavePatternId } from "@karayel/shared";
import type Phaser from "phaser";
import { getTowerMaxLevel, towerCatalog, getStage, type EnemyRace, type TowerDefinition } from "@karayel/shared";
import { CountUpValue, FINAL_WAVE, GOLD_COUNT_UP_MS, GOLD_GAIN_LABEL_MS, HIRABLE_WORKER_ROLES, SHOP_CATEGORY_LABELS, ULTIMATE_READY_PULSE_MS, ULTIMATE_STAMP_MS, WAVE_CLEAR_LINE_STAGGER_MS, WAVE_CLEAR_STAMP_MS, WORKER_DEVELOPMENT_CELLS, WORKER_DEVELOPMENT_XP_COSTS, WORKER_ROLE_LABELS, getWorkerSkill, isWorkerSkillForRole, type HirableWorkerRole, type WorkerSkillChoice, type WorkerSkillId, cardCatalog, getCardDefinition, getCardRarity, getShopItem, expandFusedItems, shopCatalog, type CardDefinition, type ShopItemCategory, type ComboHudState, type UltimateStampText, type WaveClearStampText } from "@karayel/shared";
import { damageTypeCodex, AMMO_TYPE_ORDER, ammoTypeLabels, cardRarityLabels, towerAxisLabels } from "./codex";
import { describeTowerAmmo, makeAmmoMarker } from "./tower-ammo";
import { getLocale, numberLocale, onLocaleChange, t, tMaybe, upper, type MessageKey } from "./i18n";
import { createThrottlePedal, formatPerformancePercent } from "./throttle-ui";
import { readTelemetrySetting, setTelemetryEnabled } from "./telemetry";
import { describeWorkerRow, formatWorkerCargo, formatWorkerReserve, formatWorkerRole, getWorkerIcons, getWorkerPickHint, getWorkerRosterStructureKey, type WorkerRosterState } from "./worker-roster";
import { buildTowerSheetModel, getTowerPortrait, getTowerSheetIntro, getTowerSheetStructureKey, patchTowerSheet, renderTowerSheet, type TowerSheetInput, type TowerSheetModel } from "./tower-sheet";
import { createPanelInfo, makeGrid, makeIconTab, makeImage, makeTileButton, onPress, setRing, type PanelInfo, type TileSpec, INFO_HOLD_MS } from "./panel-kit";
import { iconMarkup, makeIcon } from "./icons";
import { AMMO_ICONS, DAMAGE_ICONS, LAUNCH_ICONS, SKILL_ICONS, TARGETING_ICONS, ULTIMATE_ICONS, WORKER_ROLE_ICONS, getWorkerSkillIcon } from "./icon-map";

/**
 * Kule panelinin yeri ve gorunurlugu; sahne bunu okuyup paneli kuleyi
 * kapatmayacak tarafa yasliyor ve panel gizliyken sunucuyu yoklamiyor.
 * `heightRatio`: panelin tavan yuksekligi / tuval yuksekligi.
 */
export type TowerSheetReport = { visible: boolean; heightRatio: number };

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

/** Efsanevi esya: karosunun kenari altin rengi. */
const isLegendaryShopItem = (itemId: string) => getShopItem(itemId)?.rarity === "legendary";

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

/** Kur cekmecesinin sirasi. */
const BUILD_GROUP_ORDER: Record<BuildGroup, number> = { towers: 0, wall: 1, supply: 2 };
/** Isci agacinda rol degistiren yana kaydirma. */
const TREE_SWIPE_PX = 40;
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
  characterId?: string;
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
    description?: string;
    /** Kalan bekleme ve tamami (sn): dugmenin halkasi. */
    cooldown?: number;
    cooldownTotal?: number;
    /** Haritada hedefi bekleniyor; yeniden basmak iptal ediyor. */
    armed?: boolean;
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
  /** Degisince acik cekmece kapaniyor: dalga basladi, saha gorunsun. */
  drawerCloseSerial?: number;
  zeynepChain?: { value: number; ready: boolean };
  melisSpectrum?: { approval: number; stress: number; ratio: number; zone: "approval" | "balanced" | "stress"; intensity: number };
  /** Serilerin hangi tarafa yazilacagi ve siradaki evrimin bedeli. */
  melisStance?: { current: "approval" | "stress"; evolutionCost?: number; stress: number };
  ultimate?: {
    charge: number;
    ready: boolean;
    /** AttackLord: ultinin iki kipi var; hazirken ikisi de dogrudan dugme. */
    hasModes: boolean;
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
  /** Kurulumda dolu vitrin var: alt bardaki "Mağaza" kapatilan magazayi yeniden aciyor. */
  shopAvailable?: boolean;
  /** Mac basinda sirayla kurdurulan bina (`starter-build.ts`); bitene kadar baslat dugmesi yok. */
  starterBuild?: { name: string; step: number; total: number; cost: number };
  workerDevelopment?: {
    experience: number;
    selectedSkillIds: string[];
    open: boolean;
  };
  /** `price`: karonun altindaki kisa bedel. */
  upgrade?: { label: string; enabled: boolean; price?: string };
  sell?: { label: string; enabled: boolean; price?: string };
  /** Hasarli yapiyi onarma; yikilan yapi onarilamaz, yeniden insa edilir. */
  repair?: { label: string; enabled: boolean; price?: string };
  /** "Duvarla çevrele": kulenin cevresi tek cerceve (bir parcasi kapi); kendi, kare kaplayan yapida. */
  surround?: { label: string; enabled: boolean; price?: string };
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
  /** Elle tetiklenenler: secili kuledeki esyalar ve oyuncunun kartlari. */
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
    description: string;
  };
  /** Kule cekmecesinden alinan kule haritada yer bekliyor. */
  placing?: { towerId: string; name: string; cost: number; role?: string; repeat: boolean };
  /** Magaza acik: vitrindeki esyalar ve yenileme bedeli. */
  goldShop?: {
    gold: number;
    rerollPrice: number;
    offers: Array<{
      id: string; name: string; description: string; price: number; category: string; affordable: boolean;
      legendary?: boolean; fresh?: boolean; alreadyUnlocked?: boolean;
      /** Takilabilecegi kule yok: satin alinamaz. */
      noTower?: boolean;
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
    startAt: number;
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
    const report: TowerSheetReport = { visible, heightRatio: Math.round(heightRatio * 100) / 100 };
    const key = `${report.visible}|${report.heightRatio}`;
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
      const cargo = row.cargo > 0 ? String(row.cargo) : "";
      if (cells.cargo.textContent !== cargo) cells.cargo.textContent = cargo;
      const reserve = row.depleted ? "0" : row.remaining === undefined ? "" : String(row.remaining);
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
    const anchor = root.querySelector<HTMLElement>(".game-controls__drawer, .tower-sheet--bottom")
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

  /** Kule cekmecesinin bilgi satiri; dokunusu suruklemeyi yoneten kod birakista soruyor. */
  let towerInfo: PanelInfo | undefined;

  /** Kipirdamadan basili tutulup alinan kule: birakilirsa surukleme degil, dokunus ya da bilgi. */
  let heldTower: { at: number; x: number; y: number } | undefined;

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
    heldTower = undefined;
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
    if (heldTower && Math.hypot(event.clientX - heldTower.x, event.clientY - heldTower.y) >= TOWER_GESTURE_SLOP_PX) heldTower = undefined;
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
    if (event.type === "pointercancel") {
      // Tarayici dokunusu devraldi: konumu (0,0) geliyor, oraya kule kurulmaz.
      handleTowerDragLost();
      return;
    }
    const gesture = towerGesture;
    if (gesture) {
      if (gesture.mode === "pending") {
        // Dokunup birakmak kuleyi alir; haritaya dokunmak kurar.
        towerInfo?.press(activeTowerId, event);
      } else if (gesture.mode === "scroll" && performance.now() - gesture.lastAt < 80) {
        startTowerScrollMomentum(gesture.velocity);
      }
      clearActiveTowerDrag();
      return;
    }
    if (heldTower) {
      // Parmak yerinden oynamadi: karonun ardindaki kareye kule kurulmuyor.
      // Kisa basista kule alinir, uzun basista oteki karolar gibi bilgi yazar.
      const towerId = activeTowerId;
      const quick = performance.now() - heldTower.at < INFO_HOLD_MS;
      dispatch({ action: "towerDragCancel", towerId });
      clearActiveTowerDrag();
      if (quick) {
        towerInfo?.press(towerId, event);
        return;
      }
      tileFocus = { panel: "towers", key: towerId };
      openDrawer = "towers";
      queueMicrotask(() => {
        latestKey = "";
        render(latestState);
      });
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
  let placingActive = false;
  let skillChoiceVisible = false;
  /**
   * Isci cekmecesinin bolumu: Yonetim (alim ve atama) ya da Agac. Mac boyunca
   * hatirlaniyor, mac bitince sifirlaniyor.
   */
  type WorkerTab = "manage" | "tree";
  let workerTab: WorkerTab = "manage";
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
  /** Agacin gorunen rolu; cekmece kapansa da hatirlaniyor. */
  let workerTreeRole: (typeof ACTIVE_WORKER_ROLES)[number] = ACTIVE_WORKER_ROLES[0];
  /** Yaratici cekmecenin acik sekmesi; cekmece kapansa da hatirlaniyor. */
  let creativeTab: "cards" | "items" | "wave" = "cards";
  let creativeRemove = false;
  /**
   * Bilgisi yazan karo. Panel beceri sayaclari yuzunden saniyede bir yeniden
   * kurulabiliyor; secim elemanin kendisinde dursaydi oyuncu okurken aciklama
   * kapanir, isci agacinin ikinci dokunusu yine "ilk" sayilirdi. Baska panel
   * acilinca siliniyor.
   */
  let tileFocus: { panel: string; key: string } | undefined;

  const openInfo = (panel: string, intro: string, introTitle?: string, introDetail?: string) => {
    if (tileFocus && tileFocus.panel !== panel) tileFocus = undefined;
    return createPanelInfo({
      focusKey: tileFocus?.key,
      onFocus: (key) => { tileFocus = key === undefined ? undefined : { panel, key }; },
      intro, introTitle, introDetail
    });
  };

  const toggleDrawer = (next: DrawerId) => {
    // Ekrandaki cekmecenin dugmesi kapatir. Magaza oburlerinin onunde durdugu
    // icin o acikken basilan dugme her zaman kendi cekmecesini aciyor.
    const shop = Boolean(latestState?.goldShop);
    openDrawer = openDrawer === next && !shop ? undefined : next;
    // Esya ya da kule haritada yer beklerken cekmece acmak secimi birakiyor:
    // serit cekmecenin yerinde, ikisi birlikte duramaz.
    if (latestState?.equipPick) dispatch({ action: "cancelEquip" });
    if (latestState?.placing) dispatch({ action: "cancelPlacing" });
    if (shop) dispatch({ action: "closeShop" });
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

  /** Cekmece kabugu: baslik satiri ve icerik (yaratici mod). */
  const makeCloseButton = (onClose: () => void) => {
    const close = makeIconTab("kapat", t("controls.drawer.close"), "pk-close");
    onPress(close, onClose);
    return close;
  };

  /** Kucuk cekmece: ustte sekmeler, bilgi satiri ve kapatma; altta karolar. */
  const makeTileDrawer = (label: string, tabs: HTMLElement | undefined, info: PanelInfo, body: HTMLElement[], onClose: () => void) => {
    const drawer = document.createElement("div");
    drawer.className = "game-controls__drawer pk-drawer";
    drawer.setAttribute("role", "group");
    drawer.setAttribute("aria-label", label);
    const head = document.createElement("div");
    head.className = "pk-head";
    const row = document.createElement("div");
    row.className = "pk-head__row";
    if (tabs) row.append(tabs);
    row.append(info.line, info.go, makeCloseButton(onClose));
    head.append(row, info.detail);
    drawer.append(head, ...body);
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
    grid.className = "pk-grid game-controls__tower-grid";
    const stage = getStage(state.stage);
    const info = openInfo("towers", "", t("controls.drawer.towers"), `${stage.raceName} · ${t("controls.build.drag")}`);
    towerInfo = info;
    // Kuleler, duvar ve uretim binalari tek izgarada: sekme degistirmek fazladan dokunustu.
    const towers = (state.towers ?? []).flatMap((tower) => {
      const definition = getTowerDefinitionById(tower.id);
      return definition ? [{ tower, order: BUILD_GROUP_ORDER[buildGroupFor(definition)] }] : [];
    }).sort((a, b) => a.order - b.order);
    grid.append(...towers.map(({ tower }) => makeTowerButton(tower, stage.race, info)));
    return makeTileDrawer(t("controls.drawer.towers"), undefined, info, [grid], () => toggleDrawer("towers"));
  };

  /** Elle tetiklenen esyanin karosu: ad, ne yaptigi ve bu dalganin hakki. */
  const activeItemTile = (item: ActiveItemButton, towerId?: string): TileSpec => ({
    key: "use:" + item.id,
    title: item.name,
    text: item.description,
    note: item.used ? t("controls.item.used") : item.pending ? t("controls.item.cancel") : undefined,
    icon: item.id,
    className: "pk-tile--use",
    enabled: !item.used,
    selected: item.pending,
    use: () => dispatch({ action: "activateItem", itemId: item.id, ...(towerId ? { towerId } : {}) })
  });

  type SkillState = NonNullable<ControlState["skills"]>[number];

  /** Becerinin halkasi ve altindaki saniye; cekmece ve savas cubugu ayni hali yaziyor. */
  const skillFace = (skill: SkillState) => {
    const cooldown = skill.cooldown ?? 0;
    const waiting = cooldown > 0;
    const total = Math.max(cooldown, skill.cooldownTotal ?? 0);
    return {
      icon: SKILL_ICONS[latestState.characterId ?? ""]?.[skill.slot] ?? "beceri",
      waiting,
      ratio: waiting && total > 0 ? 1 - cooldown / total : 1,
      // Hedefi beklenen beceri: ikinci basis iptal ediyor.
      below: waiting ? String(cooldown) : skill.armed ? t("scene.skill.cancel") : ""
    };
  };

  const buildSkillsDrawer = (state: ControlState) => {
    const body: HTMLElement[] = [];
    const chain = state.zeynepChain ? t("controls.zeynep.chain", { value: state.zeynepChain.value }) : undefined;
    const info = openInfo("skills", chain ?? "", t("controls.drawer.skills"), t("controls.skills.intro"));

    const tiles = (state.skills ?? []).map((skill) => {
      const face = skillFace(skill);
      const button = info.tile({
        key: "skill:" + skill.slot,
        title: skill.name,
        text: [skill.mapHint ?? skill.gesture?.hint, skill.description].filter(Boolean).join(". "),
        note: face.waiting ? t("scene.skill.gestureCooldown", { seconds: skill.cooldown ?? 0 }) : undefined,
        icon: face.icon,
        below: face.below,
        className: state.zeynepChain?.ready && !skill.disabled ? "pk-round--chain" : undefined,
        enabled: Boolean(skill.gesture) || !skill.disabled,
        use: () => {
          // Hazir jest becerisi haritada cekiliyor (Metal Kalkan): cekmece
          // kapaniyor ki harita acik kalsin. Beklemedeyken yalnizca bilgi.
          if (skill.gesture?.ready && openDrawer === "skills") toggleDrawer("skills");
          dispatch({ action: "useSkill", slot: skill.slot });
        }
      });
      setRing(button, face.ratio, face.waiting ? "wait" : "ready");
      return button;
    });

    const ulti = state.ultimate;
    for (const item of state.globalActiveItems ?? []) tiles.push(info.tile(activeItemTile(item)));
    if (ulti) {
      // Ulti dugmeleri en sonda: hazir olunca ikiye cikiyorlar, oteki karolar parmagin altindan kaymasin.
      tiles.push(info.tile(ultimatePowerTile(ulti)));
      for (const face of ultimateFaces(state.characterId, ulti)) {
        const button = info.tile({
          key: face.key,
          title: face.title,
          text: ultimateText(state.characterId),
          note: t("controls.ultimate.charge", { charge: ulti.charge }),
          icon: face.icon,
          below: ulti.ready ? "" : String(ulti.charge),
          className: "game-controls__action--ultimate",
          enabled: ulti.ready,
          use: () => dispatch(face.action)
        });
        setRing(button, ulti.charge / 100, "ult");
        applyUltimateReadyPulse(button, ulti.readyPulseAt);
        tiles.push(button);
      }
    }
    body.push(makeGrid(tiles, "game-controls__skills pk-grid--round"));

    // Zeynep'in kademesi: itibar harcadigi icin oyuncunun secimi.
    const choices: HTMLElement[] = [];
    if (state.zeynepTier) {
      const { reputation, chainReady } = state.zeynepTier;
      for (const [tier, icon, label, cost] of [
        ["small", "kademe1", t("controls.zeynep.low"), 10],
        ["medium", "kademe2", t("controls.zeynep.medium"), 40],
        ["big", "kademe3", t("controls.zeynep.high"), 80]
      ] as const) {
        choices.push(info.tile({
          key: "tier:" + tier, title: label, note: t("controls.zeynep.cost", { cost }), icon, below: String(cost),
          className: `game-controls__tier--${tier}${chainReady && reputation >= cost ? " pk-tile--good" : ""}`,
          enabled: reputation >= cost, use: () => dispatch({ action: "useZeynepTier", tier })
        }));
      }
    }
    if (state.showOrientationToggle) {
      const vertical = state.orientation === "vertical";
      choices.push(info.tile({
        key: "orientation", title: vertical ? t("controls.orientation.vertical") : t("controls.orientation.horizontal"),
        icon: vertical ? "dikey" : "yatay", use: () => dispatch({ action: "toggleAbartiOrientation" })
      }));
    }
    // Secenekler becerilerin ustunde: beceri karolari yerinden oynamiyor, fazladan
    // bir dokunus kademe atip itibar harcamiyor.
    if (choices.length > 0) body.unshift(makeGrid(choices));

    if (state.melisStance) {
      const stance = state.melisStance;
      const toStress = stance.current === "approval";
      const side = stance.current === "stress" ? t("controls.mode.stress") : t("controls.mode.approval");
      body.push(makeRow([makeActionButton(
        stance.evolutionCost !== undefined
          ? t("controls.melis.stance", { side, stress: Math.floor(stance.stress), cost: stance.evolutionCost })
          : t("controls.melis.stanceDone", { side }),
        "game-controls__melis-stance",
        true,
        () => dispatch({ action: "setMelisStance", stance: toStress ? "stress" : "approval" })
      )]));
    }
    if (state.melisSpectrum) {
      body.push(makeMelisSpectrum(state.melisSpectrum));
    }

    return makeTileDrawer(t("controls.drawer.skills"), undefined, info, body, () => toggleDrawer("skills"));
  };

  /** Ultinin dugmeleri: tek, ya da kipi olan ulti hazirken kip basina bir; ayri bir secim adimi yok. */
  const ultimateFaces = (characterId: string | undefined, ulti: NonNullable<ControlState["ultimate"]>): Array<{ key: string; title: string; icon: string; action: ControlAction }> =>
    ulti.hasModes && ulti.ready
      ? [
        { key: "mode:attack", title: t("controls.ultimate.attack"), icon: "saldiriKipi", action: { action: "useUltimateMode", mode: "attack" } },
        { key: "mode:repair", title: t("controls.ultimate.repair"), icon: "tamirKipi", action: { action: "useUltimateMode", mode: "repair" } }
      ]
      : [{ key: "ultimate", title: t("controls.quick.ult"), icon: ULTIMATE_ICONS[characterId ?? ""] ?? "etki", action: { action: "useUltimate" } }];

  /** Ultinin aciklamasi: karakterin kendi metni. */
  const ultimateText = (characterId: string | undefined) => characters.find((character) => character.id === characterId)?.ultimate;

  /**
   * Isci cekmecesi: Yonetim (alim ve atama) ve Agac. Bolum dugmeleri baslik
   * satirinda, kapatma dugmesinin yaninda: cekmece 300 px'te kesiliyor ve
   * ayri bir sekme satiri agaca kalan yeri yerdi.
   *
   * Haritada hedef beklenirken cekmece tek satirlik bir seride iniyor
   * (`buildWorkerPickStrip`); atama ya da iptalden sonra Yonetim'e doner.
   */
  const buildWorkerDrawer = (state: ControlState): { id: string; drawer: HTMLElement } => {
    const picking = state.workerRoster?.picking;
    if (picking) return { id: "worker:pick", drawer: buildWorkerPickStrip(state.workerRoster!, picking) };
    const tab = workerTab;
    const tabs = document.createElement("div");
    tabs.className = "pk-tabs worker-tabs";
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", t("controls.workerTab.label"));
    const makeTab = (id: WorkerTab, label: string) => {
      const button = makeIconTab({ manage: "liste", tree: "agac" }[id], label);
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(tab === id));
      // Brifing (tutorial.ts) bolum dugmesini etiketinden bagimsiz bulsun.
      button.dataset.workerTab = id;
      onPress(button, () => {
        if (tab === id) return;
        workerTab = id;
        latestKey = "";
        render(latestState);
      });
      return button;
    };
    tabs.append(
      makeTab("manage", t("controls.workerTab.manage")),
      makeTab("tree", t("controls.workerTab.tree"))
    );
    const info = openInfo("worker:" + tab, "", t(`controls.workerTab.${tab}`), workerIntro(state, tab));
    const body = tab === "manage" ? buildWorkerManageSection(state, info) : buildWorkerDevelopmentDrawer(state, info);
    const drawer = makeTileDrawer(t("controls.drawer.worker"), tabs, info, body, () => toggleDrawer("worker"));
    return { id: `worker:${tab}`, drawer };
  };

  const workerIntro = (state: ControlState, tab: WorkerTab) => {
    if (tab === "tree") return t("controls.workerTree.intro", { xp: Math.floor(state.workerDevelopment?.experience ?? 0) });
    return t((state.workerRoster?.rows.length ?? 0) > 0 ? "controls.roster.intro" : "controls.roster.empty");
  };

  /**
   * Yonetim: oyuncunun iscileri. Karoya dokunmak isciyi hemen secer (atama
   * geri alinabilir; adi secim seridinde yaziyor); hedef haritada gosterilir.
   * Karolar yalnizca yapi degisince (isci, is, hedef) yeniden kurulur -- o da
   * parmak basili degilken (`render`). Yuk ve kalan miktar
   * `syncWorkerRosterLive` ile yerinde yazilir.
   */
  const buildWorkerManageSection = (state: ControlState, info: PanelInfo) => {
    const list = document.createElement("div");
    list.className = "pk-grid pk-grid--dense worker-list";
    // Alim listenin basinda: ayri bir bolum fazladan dokunustu.
    if (state.workerHire) list.append(info.tile(workerHireTile(state.workerHire)));
    for (const row of state.workerRoster?.rows ?? []) {
      const text = describeWorkerRow(row);
      const icons = getWorkerIcons(row);
      const button = makeTileButton({
        key: "worker:" + row.id,
        title: `${text.title}, ${text.detail}`,
        note: [formatWorkerCargo(row), formatWorkerReserve(row)].filter(Boolean).join(", "),
        icon: icons.resource ? makeImage(assetUrl(`images/resources/resource-${icons.resource}.png`)) : icons.icon,
        badge: icons.badge,
        className: `worker-row worker-row--${row.role}${row.depleted ? " is-depleted" : ""}`
      });
      button.dataset.workerId = row.id;
      button.title = `${text.title} · ${text.detail}`;
      const cargo = document.createElement("span");
      cargo.className = "pk-tile__corner";
      cargo.textContent = row.cargo > 0 ? String(row.cargo) : "";
      const reserve = document.createElement("span");
      reserve.className = "pk-tile__below worker-row__reserve";
      reserve.textContent = row.depleted ? "0" : row.remaining === undefined ? "" : String(row.remaining);
      button.append(cargo, reserve);
      button.addEventListener("pointerup", () => dispatch({ action: "selectWorker", workerId: row.id }));
      workerLiveCells.set(row.id, { cargo, reserve });
      list.append(button);
    }
    if (state.workerBan) list.append(info.tile(workerBanTile(state.workerBan)));
    return [list];
  };

  /**
   * Hedef seridi: cekmecenin yerinde tek satir. Harita gorunur ve dokunulur
   * kaliyor; serit yalnizca ne beklendigini soyluyor ve vazgecmeyi sunuyor.
   * Tek tip isci: urun secimi yok, her isci her yere atanabiliyor; uygun
   * yerler haritada isin renginde halkali (`renderWorkerPickMarks`).
   */
  const buildWorkerPickStrip = (roster: WorkerRosterState, picking: NonNullable<WorkerRosterState["picking"]>) => {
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
    // Ayni isi yapan isciler ayni simgede: simdiki hedefi burada yaziyor.
    const row = roster.rows.find((entry) => entry.id === picking.workerId);
    what.textContent = [row && row.role !== "idle" ? describeWorkerRow(row).detail : "", getWorkerPickHint()].filter(Boolean).join(" · ");
    hint.append(who, what);
    const icons = getWorkerIcons(picking);
    // Vazgec secimin basladigi yere donduruyor (liste ya da harita).
    line.append(makeIcon(icons.badge ?? icons.icon), hint, makeActionButton(t("controls.roster.cancel"), "worker-pick__cancel", true, () => {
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
   * bedelini, ne yaptigini ve vazgecmeyi sunuyor; kuleye dokunmak alip takiyor,
   * vazgecince magaza geri geliyor, altin kesilmiyor.
   */
  const buildEquipPickStrip = (pick: NonNullable<ControlState["equipPick"]>) => buildMapPickStrip({
    className: "equip-pick", label: t("controls.equip.pickLabel"), icon: makeIcon(pick.itemId),
    title: `${pick.itemName} · ${pick.price}g`, text: pick.description,
    hint: pick.targets > 0 ? t("controls.equip.pickHint", { n: pick.targets }) : t("controls.equip.noTarget"),
    cancel: t("controls.equip.cancel"), onCancel: () => dispatch({ action: "cancelEquip" })
  });

  /** Kule haritada yer bekliyor: adi, bedeli, ne ise yaradigi. Duvar art arda kurulabildigi icin secili kaliyor. */
  const buildPlacingStrip = (placing: NonNullable<ControlState["placing"]>) => {
    const portrait = getTowerPortrait(placing.towerId, 1, latestState.characterId ?? "");
    return buildMapPickStrip({
      className: "tower-placing", label: placing.name, icon: portrait ? makeImage(portrait) : makeIcon(placing.repeat ? "duvar" : "kulem"),
      title: `${placing.name} · ${placing.cost}g`, text: placing.role, hint: t("controls.starter.hint"),
      cancel: t(placing.repeat ? "controls.build.done" : "controls.equip.cancel"), onCancel: () => dispatch({ action: "cancelPlacing" })
    });
  };

  /** Haritada dokunus bekleyen secimin seridi: cekmecenin yerinde, harita acik. */
  const buildMapPickStrip = (view: { className: string; label: string; icon: Element; title: string; text?: string; hint: string; cancel: string; onCancel: () => void }) => {
    const strip = document.createElement("div");
    strip.className = `game-controls__drawer worker-pick ${view.className}`;
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", view.label);
    const line = document.createElement("div");
    line.className = "worker-pick__line";
    const hint = document.createElement("p");
    hint.className = "worker-pick__hint";
    const what = document.createElement("strong");
    what.textContent = view.title;
    hint.append(what);
    for (const [className, text] of [["worker-pick__text", view.text], ["worker-pick__how", view.hint]]) {
      if (!text) continue;
      const part = document.createElement("span");
      part.className = className!;
      part.textContent = text;
      hint.append(part);
    }
    line.append(view.icon, hint, makeActionButton(view.cancel, "worker-pick__cancel", true, view.onCancel));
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

  /** Alinan isci secili geliyor; haritada bir kaynaga ya da binaya dokunmak isini veriyor. */
  const workerHireTile = (hire: NonNullable<ControlState["workerHire"]>): TileSpec => ({
    key: "hire",
    title: t("controls.workerHire.button"),
    text: `${t("controls.workerHire.description")} ${t("controls.workerHire.intro", { hired: hire.hired })}`,
    note: `${hire.cost}g`,
    icon: "isciEkle",
    below: `${hire.cost}g`,
    className: "game-controls__worker-hire",
    enabled: hire.affordable,
    use: () => dispatch({ action: "hireWorker" })
  });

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

  /**
   * Agac: ayni anda tek rol. Solda rol simgeleri, yaninda dokuz sutun; her
   * sutundan bir secenek alinir. Yana kaydirmak rolu degistirir. Ilk dokunus
   * aciklama, ikincisi secenegi acar (geri alinamaz).
   */
  const buildWorkerDevelopmentDrawer = (state: ControlState, info: PanelInfo) => {
    const development = state.workerDevelopment;
    if (!development) return [];
    const viewport = document.createElement("div");
    viewport.className = "worker-development__viewport";
    const roles = document.createElement("div");
    roles.className = "worker-development__roles";
    const showRole = (role: typeof workerTreeRole) => {
      workerTreeRole = role;
      latestKey = "";
      render(latestState);
    };
    for (const role of ACTIVE_WORKER_ROLES) {
      const button = makeIconTab(WORKER_ROLE_ICONS[role], WORKER_ROLE_LABELS[role]);
      button.setAttribute("aria-pressed", String(role === workerTreeRole));
      onPress(button, () => showRole(role));
      roles.append(button);
    }
    const tree = document.createElement("div");
    tree.className = "worker-development__tree";
    WORKER_DEVELOPMENT_CELLS[workerTreeRole].forEach((cell, index) => {
      const column = document.createElement("div");
      // 3, 6 ve 9. sutunlar ozel.
      column.className = `worker-development__cell${index % 3 === 2 ? " worker-development__cell--gamechanger" : ""}`;
      for (const option of cell.options ?? []) {
        const role = workerTreeRole;
        const status = getWorkerDevelopmentStatus(development, role, index, option);
        const cost = WORKER_DEVELOPMENT_XP_COSTS[index];
        const icon = getWorkerSkillIcon(option.id);
        const button = info.tile({
          key: option.id,
          title: option.name,
          text: option.description,
          note: status.text,
          icon: icon.resource ? makeImage(assetUrl(`images/resources/resource-${icon.resource}.png`)) : icon.icon,
          badge: icon.badge,
          corner: icon.corner,
          className: `game-controls__worker-development is-${status.kind}`,
          enabled: status.kind === "available",
          confirm: true,
          use: () => dispatch({ action: "unlockWorkerDevelopment", role, skillId: option.id }),
          useLabel: t("controls.workerTree.unlock", { cost })
        });
        button.dataset.skillId = option.id;
        column.append(button);
      }
      tree.append(column);
    });
    viewport.append(roles, tree);
    // Yana kaydirma: karonun kendi birakisindan once (yakalama), yoksa
    // kaydirmanin bittigi karo dokunulmus sayilirdi.
    let swipe: { pointerId: number; x: number } | undefined;
    viewport.addEventListener("pointerdown", (event) => { swipe = { pointerId: event.pointerId, x: event.clientX }; });
    viewport.addEventListener("pointercancel", () => { swipe = undefined; });
    viewport.addEventListener("pointerup", (event) => {
      const moved = swipe && swipe.pointerId === event.pointerId ? event.clientX - swipe.x : 0;
      swipe = undefined;
      if (Math.abs(moved) < TREE_SWIPE_PX) return;
      // Olay kokteki `releasePointer`a ulasmayacak; parmak basili sanilirsa
      // yeniden kurulus ertelenir ve dal degismezdi.
      event.stopPropagation();
      releasePointer(event);
      const next = ACTIVE_WORKER_ROLES[ACTIVE_WORKER_ROLES.indexOf(workerTreeRole) + (moved < 0 ? 1 : -1)];
      if (next) showRole(next);
    }, { capture: true });
    return [viewport];
  };

  /** Isci yol yasagi kipi: Isci cekmecesinin Yonetim bolumunun sonunda. */
  const workerBanTile = (ban: NonNullable<ControlState["workerBan"]>): TileSpec => ({
    key: "ban",
    title: t("controls.workerBan.idle"),
    note: ban.active ? t("controls.workerBan.active") : undefined,
    icon: "yasak",
    corner: ban.count > 0 ? String(ban.count) : undefined,
    className: "game-controls__worker-ban",
    selected: ban.active,
    use: () => dispatch({ action: "toggleWorkerBanMode" })
  });

  /** Ulti gucu: simdiki ve siradaki deger, bedel. Beceriler cekmecesinde ultinin yaninda. */
  const ultimatePowerTile = (ulti: NonNullable<ControlState["ultimate"]>): TileSpec => ({
    key: "ultimate-power",
    title: ulti.powerSeconds
      ? ulti.upgradeCost === undefined
        ? t("controls.ultimate.secondsMax", { seconds: formatSeconds(ulti.powerSeconds.now) })
        : t("controls.ultimate.seconds", { seconds: formatSeconds(ulti.powerSeconds.now), next: formatSeconds(ulti.powerSeconds.next) })
      : ulti.upgradeCost === undefined
        ? t("controls.ultimate.powerMax", { multiplier: ulti.powerMultiplier })
        : t("controls.ultimate.power", { multiplier: ulti.powerMultiplier, next: ulti.powerMultiplier * 2 }),
    icon: "yukselt",
    badge: ULTIMATE_ICONS[latestState.characterId ?? ""] ?? "etki",
    below: ulti.upgradeCost === undefined ? "" : `${ulti.upgradeCost}g`,
    className: "game-controls__ultimate-power",
    enabled: ulti.canUpgrade,
    repeat: true,
    use: () => dispatch({ action: "upgradeUltimatePower" })
  });

  /** Kartin karosu: adet kosede, epik ve efsanevi kendi kenar rengiyle. */
  const cardTile = (cardId: string, count: number): TileSpec => {
    const card = getCardDefinition(cardId);
    const rarity = card ? getCardRarity(card) : undefined;
    return {
      key: "card:" + cardId,
      title: card?.name ?? cardId,
      text: card?.description,
      note: card ? formatCardTags(card) : undefined,
      icon: cardId,
      corner: count > 1 ? `×${count}` : undefined,
      className: rarity === "epic" || rarity === "legendary" ? `pk-tile--${rarity}` : undefined
    };
  };

  /** Oyuncunun kartlari; dokununca ne yaptigi. */
  const buildOwnedCards = (state: ControlState) => {
    const ids = state.ownedCardIds ?? [];
    const info = openInfo("cards", "", t("controls.ownedCards.header", { count: ids.length }), t(ids.length === 0 ? "controls.ownedCards.empty" : "controls.ownedCards.intro"));
    const grid = makeGrid(Array.from(countIds(ids), ([cardId, count]) => info.tile(cardTile(cardId, count))), "owned-cards");
    return makeTileDrawer(t("controls.launch.cards"), undefined, info, ids.length > 0 ? [grid] : [], () => toggleDrawer("cards"));
  };

  /**
   * Magaza: kurulumda, kart seciminden sonra kendiliginden acik. Esyaya
   * dokununca haritada kule bekler; altin ancak kuleye dokununca kesilir. Alt
   * bar ve "Dalgayı başlat" magaza acikken de yerinde: once kapatmak gerekmiyor.
   */
  const buildShopDrawer = (shop: NonNullable<ControlState["goldShop"]>) => {
    const info = openInfo("shop", `${shop.gold}g`, t("controls.shop.title"), t("controls.shop.intro"));
    const offers = shop.offers.map((item) => {
      // Takilacak kulesi olmayan esya satin alinamaz (envanter yok).
      const enabled = item.affordable && item.noTower !== true;
      return info.tile({
        key: item.id,
        title: item.name,
        text: item.description,
        note: [
          item.legendary ? cardRarityLabels.legendary : "", formatShopCategory(item.category),
          item.noTower ? t("controls.shop.noTower") : item.alreadyUnlocked ? t("controls.alreadyUnlocked") : ""
        ].filter(Boolean).join(" · "),
        icon: item.id,
        // "YENİ": bu tarayicida ilk kez gorulen esya (Kart Arsivi).
        corner: item.fresh ? t("controls.shop.new") : undefined,
        below: `${item.price}g`,
        className: `gold-shop__item${item.legendary ? " pk-tile--legendary" : ""}`,
        enabled,
        use: () => dispatch({ action: "buyShopItem", itemId: item.id })
      });
    });
    const actions = [
      info.tile({
        key: "reroll", title: t("controls.shop.reroll"), text: t("controls.shop.rerollText"), icon: "yenile", below: `${shop.rerollPrice}g`,
        className: "gold-shop__reroll", enabled: shop.gold >= shop.rerollPrice, use: () => dispatch({ action: "rerollShop" })
      }),
      info.tile({
        key: "close", title: t("controls.shop.close"), icon: "kapat", below: t("controls.shop.closeShort"),
        className: "gold-shop__close", use: () => dispatch({ action: "closeShop" })
      })
    ];
    const drawer = makeTileDrawer(t("controls.shop.title"), undefined, info,
      [makeGrid([...offers, ...actions], "gold-shop__actions")], () => dispatch({ action: "closeShop" }));
    drawer.classList.add("gold-shop");
    return drawer;
  };

  /** Bu kuleye isleyen kartlar ve takili esyalar (Etkiler sekmesi). */
  const buildTowerEffects = (state: ControlState, info: PanelInfo) => {
    const ownerIds = state.towerCards?.ownerCardIds ?? [];
    const items = state.equippedItems ?? [];
    const itemTiles = Array.from(countIds(items.map((item) => item.id)), ([itemId, count]) => {
      const item = items.find((candidate) => candidate.id === itemId);
      return info.tile({
        key: "item:" + itemId, title: item?.name ?? itemId, text: item?.description, icon: itemId,
        corner: count > 1 ? `×${count}` : undefined, className: isLegendaryShopItem(itemId) ? "pk-tile--legendary" : undefined
      });
    });
    // Bos yuvalar: kulenin daha kac esya alabilecegi sayiyla degil yerle okunuyor.
    const free = Math.max(0, (state.equippedCapacity ?? 0) - items.length);
    for (let index = 0; index < free; index += 1) {
      itemTiles.push(info.tile({
        key: "slot:" + index, title: t("controls.towerEffects.slot"), text: t("controls.towerEffects.slotText"), icon: "esyaYuvasi", className: "pk-tile--empty"
      }));
    }
    const cardTiles = Array.from(countIds(ownerIds), ([cardId, count]) => info.tile(cardTile(cardId, count)));
    return { items: makeGrid(itemTiles, "pk-grid--items"), cards: cardTiles.length > 0 ? makeGrid(cardTiles, "pk-grid--items") : undefined };
  };

  /**
   * Kulenin ayarlari: hedefleme, kapi, akis, bekleme, oncelik, kol. Secimler
   * geri alinabilir: tek dokunus. Sahibi olmayan oyuncuda kapali ama gorunur:
   * takim arkadasi ne secildigini okuyabiliyor.
   */
  const buildTowerControls = (state: ControlState, info: PanelInfo) => {
    const rows: HTMLElement[] = [];
    if (state.targeting) {
      const targeting = state.targeting;
      const group = makeGrid(targeting.modes.map((mode) => info.tile({
        key: "targeting:" + mode, title: formatTargeting(mode), note: t("controls.targeting.label"), icon: TARGETING_ICONS[mode] ?? "hedef",
        className: "game-controls__targeting", selected: mode === targeting.current, enabled: !state.towerSheet?.readOnly,
        use: () => dispatch({ action: "setTargeting", targetingMode: mode })
      })), "pk-grid--dense");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", t("controls.targeting.label"));
      rows.push(group);
    }
    const toggles: HTMLElement[] = [];
    if (state.gate) {
      const gate = state.gate;
      toggles.push(info.tile({
        key: "gate", title: gate.open ? t("controls.tower.gateOpen") : t("controls.tower.gateClosed"), icon: gate.open ? "kapiAcik" : "kapiKapali",
        selected: gate.open, enabled: gate.canEdit, use: () => dispatch({ action: "toggleWallGate" })
      }));
    }
    if (state.ammoLogistics) {
      const flow = state.ammoLogistics;
      toggles.push(info.tile({
        key: "ammoFlow", title: t("controls.tower.ammoFlowState", { state: flow.enabled ? t("controls.tower.on") : t("controls.tower.off") }),
        icon: flow.enabled ? "akis" : "akisKapali", selected: flow.enabled, enabled: flow.canEdit, use: () => dispatch({ action: "toggleAmmoLogistics" })
      }));
    }
    if (state.standby) {
      const standby = state.standby;
      toggles.push(info.tile({
        key: "standby", title: standby.active ? t("controls.tower.standby") : standby.waking ? t("controls.tower.warming") : t("controls.tower.running"),
        icon: standby.active ? "uyku" : standby.waking ? "isiniyor" : "uyan", selected: !standby.active, enabled: standby.canEdit && !standby.waking,
        use: () => dispatch({ action: "toggleTowerStandby" })
      }));
    }
    if (state.logisticsPriority) {
      const priority = state.logisticsPriority;
      for (const [value, icon, label] of [
        ["critical", "oncelikKritik", t("controls.tower.priorityCritical")],
        ["normal", "oncelikNormal", t("controls.tower.priorityNormal")],
        ["low", "oncelikDusuk", t("controls.tower.priorityLow")]
      ] as const) {
        toggles.push(info.tile({
          key: "priority:" + value, title: label, note: t("controls.tower.priority"), icon, selected: priority.value === value,
          enabled: priority.canEdit, use: () => dispatch({ action: "setLogisticsPriority", priority: value })
        }));
      }
    }
    if (toggles.length > 0) rows.push(makeGrid(toggles, "pk-grid--dense"));
    if (state.underworldMode) {
      rows.push(makeRow([
        makeUnderworldModeButton(t("controls.mode.approval"), "approval", state.underworldMode),
        makeUnderworldModeButton(t("controls.mode.stress"), "stress", state.underworldMode)
      ], "game-controls__underworld-mode"));
    }
    if (state.performance) rows.push(makePerformanceSlider(state.performance));
    if (rows.length === 0) return undefined;
    const section = document.createElement("section");
    section.className = "ts-section ts-section--controls";
    section.append(...rows);
    return section;
  };

  /** Cephaneligin uretim secicisi: otomatik ya da tek tur; simgeler kule karolarindakiyle ayni. */
  const buildProductionPicker = (state: ControlState, info: PanelInfo) => {
    if (!state.productionAmmo) return undefined;
    const production = state.productionAmmo;
    const plan = t(production.types.length > 1 ? "controls.tower.productionTurns" : "controls.tower.productionOnly",
      { ammo: production.types.map((type) => ammoTypeLabels[type]).join(" → ") });
    const group = makeGrid([
      info.tile({
        key: "production:auto", title: t("controls.tower.productionAuto"), text: plan, icon: "otomatik", selected: production.auto,
        enabled: production.canEdit, use: () => dispatch({ action: "setFactoryProduction", ammoType: "auto" })
      }),
      ...AMMO_TYPE_ORDER.map((ammoType) => info.tile({
        key: "production:" + ammoType, title: ammoTypeLabels[ammoType], text: plan, icon: AMMO_ICONS[ammoType],
        selected: !production.auto && production.value === ammoType,
        enabled: production.canEdit, use: () => dispatch({ action: "setFactoryProduction", ammoType })
      }))
    ], "pk-grid--dense ts-production");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", t("controls.tower.production"));
    return group;
  };

  /**
   * Secili kulenin paneli: sayilar cip, esyalar ve eylemler karo. Hepsinin
   * aciklamasi ustteki bilgi satirinda; sayilar sunucunun blogundan (`tower:stats`).
   */
  const buildTowerSheet = (state: ControlState, model: TowerSheetModel) => {
    const intro = getTowerSheetIntro(model);
    const info = openInfo("tower:" + model.towerId, intro.intro, intro.introTitle, intro.introDetail);
    const lead: HTMLElement[] = [];
    // Yaratici modda seviye bir dugme dizisi: yukseltme yolu tek tek ilerliyor
    // ve bedel istiyor, burasi dogrudan yaziyor.
    if (state.creative && state.selectedPlacedTowerId) {
      const levels = document.createElement("div");
      levels.className = "creative__levels";
      const definition = getTowerDefinitionById(state.towerSheet?.definitionId ?? "");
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
    const production = buildProductionPicker(state, info);
    if (production) lead.unshift(production);

    const effects = buildTowerEffects(state, info);
    // Elle tetiklenen takili esyalar savasta aranmasin: Genel'de, sayilarin altinda.
    const active = (state.towerActiveItems ?? []).map((item) => info.tile(activeItemTile(item, state.selectedTowerId)));
    const basic: HTMLElement[] = active.length > 0 ? [makeGrid(active, "pk-grid--items")] : [];
    const tail: HTMLElement[] = [effects.items, ...(effects.cards ? [effects.cards] : [])];
    for (const element of tail) element.dataset.sheetTab = "effects";
    const controls = buildTowerControls(state, info);
    if (controls) {
      controls.dataset.sheetTab = "settings";
      tail.push(controls);
    }

    // Eylemler sabit seritte: bolumler ne kadar uzarsa uzasin gorunur.
    const actions = [info.tile({
      key: "upgrade", title: state.upgrade?.label ?? t("controls.tower.upgrade"), note: latestSheetModel?.title, text: latestSheetModel?.subtitle, icon: "yukselt", below: state.upgrade?.price ?? "",
      className: "game-controls__action--upgrade", enabled: Boolean(state.upgrade?.enabled), repeat: true,
      use: () => dispatch({ action: "upgradeTower" })
    })];
    if (state.repair) {
      actions.push(info.tile({
        key: "repair", title: state.repair.label, icon: "onar", below: state.repair.price ?? "", className: "game-controls__action--repair",
        enabled: state.repair.enabled, use: () => dispatch({ action: "repairStructure" })
      }));
    }
    if (state.surround) {
      actions.push(info.tile({
        key: "surround", title: state.surround.label, text: t("controls.tower.surroundText"), icon: "cevrele", below: state.surround.price ?? "",
        className: "game-controls__action--surround", enabled: state.surround.enabled, use: () => dispatch({ action: "surroundTower" })
      }));
    }
    if (state.sell) {
      actions.push(info.tile({
        key: "sell", title: state.sell.label, icon: "sat", below: state.sell.price ?? "", className: "game-controls__action--sell",
        enabled: state.sell.enabled, use: () => dispatch({ action: "sellTower" })
      }));
    }
    const footer = makeGrid(actions, "tower-sheet__actions");

    const sheet = document.createElement("section");
    const body = renderTowerSheet(sheet, model, info, {
      close: () => dispatch({ action: "clearTowerSelection" }),
      resize: () => window.requestAnimationFrame(reportTowerSheet)
    }, { lead: [...lead, ...basic], tail, footer });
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
    const tabs = [
      ["cards", "genel", t("controls.creative.tabCards")], ["items", "esyalar", t("controls.creative.tabItems")], ["wave", "dalga", t("controls.creative.tabWave")]
    ] as const;
    const tabRow = makeRow(tabs.map(([id, icon, label]) => {
      const button = makeIconTab(icon, label);
      button.setAttribute("aria-pressed", String(creativeTab === id));
      onPress(button, () => {
        creativeTab = id;
        latestKey = "";
        render(latestState);
      });
      return button;
    }), "pk-tabs");
    const target = creative?.selectedTowerId
      ? t("controls.creative.selected", { id: creative.selectedTowerId, level: creative.selectedTowerLevel ?? 1 })
      : t("controls.creative.noTower");
    const info = openInfo("creative:" + creativeTab, "", tabs.find(([id]) => id === creativeTab)?.[2], target);
    const body: HTMLElement[] = [];
    if (creative && creativeTab !== "wave") {
      // Ayni karolar iki kipte: ekleme ve cikarma.
      const remove = makeIconTab("iade", t("controls.creative.remove"));
      remove.setAttribute("aria-pressed", String(creativeRemove));
      onPress(remove, () => {
        creativeRemove = !creativeRemove;
        latestKey = "";
        render(latestState);
      });
      tabRow.append(remove);
      const tile = (id: string, name: string, text: string, tag: string, count: number, rarity: string, toggle: () => void, blocked?: string) => info.tile({
        key: id, title: name, text, note: blocked ?? tag, icon: id, corner: count > 0 ? `×${count}` : undefined,
        className: rarity === "epic" || rarity === "legendary" ? `pk-tile--${rarity}` : undefined,
        selected: count > 0, enabled: !blocked && (!creativeRemove || count > 0), repeat: true,
        use: toggle
      });
      const on = !creativeRemove;
      if (creativeTab === "cards") {
        const owned = new Map<string, number>();
        for (const id of creative.cardIds) owned.set(id, (owned.get(id) ?? 0) + 1);
        body.push(makeGrid(cardCatalog.map((card) => tile(card.id, card.name, card.description, cardRarityLabels[getCardRarity(card)], owned.get(card.id) ?? 0,
          getCardRarity(card), () => dispatch({ action: "creativeCard", cardId: card.id, on }))), "pk-grid--items"));
      } else {
        // Birlesen parcalar da takili gorunuyor; sokmek birlesimi bozuyor.
        const equippedIds = expandFusedItems(creative.selectedTowerItemIds);
        body.push(makeGrid(shopCatalog.map((item) => tile(item.id, item.name, item.description,
          item.rarity === "legendary" ? cardRarityLabels.legendary : t("controls.card.towerBadge"), equippedIds.filter((id) => id === item.id).length, item.rarity ?? "",
          () => dispatch({ action: "creativeItem", itemId: item.id, on }), creative.selectedTowerId ? undefined : t("controls.creative.needsTower"))), "pk-grid--items"));
      }
    } else if (creative) {
      const waves = document.createElement("div");
      waves.className = "pk-grid pk-grid--dense";
      for (let wave = 1; wave <= FINAL_WAVE; wave += 1) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `pk-tile creative__wave${creative.wave === wave ? " is-on" : ""}`;
        button.textContent = String(wave);
        onPress(button, () => dispatch({ action: "creativeWave", wave }));
        waves.append(button);
      }
      body.push(waves, makeGrid([1, 5, 10, 25].map((count) => info.tile({
        key: "spawn:" + count, title: t("controls.creative.spawn", { count }), icon: "kafa", below: `×${count}`,
        use: () => dispatch({ action: "creativeSpawn", count })
      }))));
    }
    return makeTileDrawer(t("controls.drawer.creative"), tabRow, info, body, () => toggleDrawer("creative"));
  };

  /** Savas cubugu: cekmecedeki becerilerin aynisi, tek dokunusla. Adi ve ne yaptigi cekmecede. */
  const buildCombatBar = (state: ControlState) => {
    const actions = (state.skills ?? []).map((skill) => {
      const face = skillFace(skill);
      const button = makeTileButton({
        key: "combat:" + skill.slot, title: skill.name, note: skill.gesture ? skill.gesture.status : skill.disabled ? skill.label : undefined,
        icon: face.icon, below: face.below, className: "combat-key", ...(skill.armed ? { selected: true } : {})
      });
      button.disabled = !skill.gesture && skill.disabled;
      button.title = [skill.name, skill.mapHint ?? skill.gesture?.hint].filter(Boolean).join(" · ");
      setRing(button, face.ratio, face.waiting ? "wait" : "ready");
      onPress(button, () => dispatch({ action: "useSkill", slot: skill.slot }));
      return button;
    });
    if (state.ultimate) {
      const ult = state.ultimate;
      for (const face of ultimateFaces(state.characterId, ult)) {
        const button = makeTileButton({
          key: "combat:" + face.key, title: face.title, note: t("controls.ultimate.charge", { charge: ult.charge }), icon: face.icon,
          below: ult.ready ? "" : String(ult.charge), className: "combat-key combat-ult"
        });
        button.disabled = !ult.ready;
        button.title = face.title;
        setRing(button, ult.charge / 100, "ult");
        applyUltimateReadyPulse(button, ult.readyPulseAt);
        onPress(button, () => dispatch(face.action));
        actions.push(button);
      }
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
      // Yeterliyse satir yok: yalnizca eksik olan yer kaplasin.
      if (!level || level === "ok") continue;
      const item = document.createElement("span");
      item.dataset.level = level;
      item.append(makeIcon(resource === "energy" ? "enerji" : "kursun"), t(`controls.supply.${resource}`) + " · " + t(`controls.supply.${level}`));
      items.push(item);
    }
    return makeRow(items, "supply-line");
  };

  const buildLauncher = (state: ControlState) => {
    const makeLaunchButton = (label: string, id: DrawerId) => {
      const button = document.createElement("button");
      button.type = "button";
      const open = openDrawer === id && !(state.goldShop && !state.equipPick);
      button.className = `game-controls__launch${open ? " game-controls__launch--open" : ""}`;
      // Brifing (tutorial.ts) dugmeyi etiketinden bagimsiz bulsun.
      button.dataset.launch = id;
      button.addEventListener("pointerup", () => toggleDrawer(id));
      button.setAttribute("aria-expanded", String(open));
      button.append(makeIcon(LAUNCH_ICONS[id]), launchLabel(label));
      return button;
    };
    const launchLabel = (text: string) => {
      const label = document.createElement("span");
      label.textContent = text;
      return label;
    };

    // Ulti dugmesi Beceriler cekmecesinin icinde; cekmece kapaliyken "hazir"
    // bilgisi ancak buradan gorunuyor. Kenar rengi kalici, atim bir kez.
    const skillsButton = makeLaunchButton(t("controls.launch.skills"), "skills");
    if (state.ultimate?.ready) {
      skillsButton.classList.add("game-controls__launch--ult-ready");
      applyUltimateReadyPulse(skillsButton, state.ultimate.readyPulseAt);
    }
    const buttons = [
      makeLaunchButton(t("controls.launch.towers"), "towers"),
      skillsButton,
      makeLaunchButton(t("controls.launch.worker"), "worker"),
      makeLaunchButton(t("controls.launch.cards"), "cards")
    ];
    // Magaza yalnizca kurulumda: savasta yeri obur dugmelere kaliyor.
    if (state.shopAvailable) {
      const shopOpen = Boolean(state.goldShop && !state.equipPick);
      const shopButton = makeActionButton("", `game-controls__launch${shopOpen ? " game-controls__launch--open" : ""}`, true, () => {
        openDrawer = undefined;
        if (shopOpen) {
          dispatch({ action: "closeShop" });
          return;
        }
        // Esya kule beklerken: magaza zaten acik, secimi birakip ona donuyor.
        if (latestState?.equipPick) dispatch({ action: "cancelEquip" });
        else dispatch({ action: "openShop" });
      });
      shopButton.dataset.launch = "shop";
      shopButton.setAttribute("aria-expanded", String(shopOpen));
      shopButton.replaceChildren(makeIcon(LAUNCH_ICONS.shop), launchLabel(t("controls.launch.shop")));
      buttons.splice(3, 0, shopButton);
    }
    if (state.creative) buttons.push(makeLaunchButton(t("controls.launch.creative"), "creative"));
    if (state.defenseSummaryAvailable) {
      const summary = makeActionButton("", "game-controls__launch", true, () => dispatch({ action: "showDefenseSummary" }));
      summary.replaceChildren(makeIcon("ozet"), launchLabel(t("controls.launch.defenseSummary")));
      buttons.push(summary);
    }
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
    const placing = Boolean(state.placing);
    if (placing && !placingActive) openDrawer = undefined;
    placingActive = placing;
    // Beceri haritada hedef beklemeye basladi (Yonlendirme, Infaz, sutun
    // ultisi): cekmece kapaniyor, oyuncu onu kapatip sonra hedef secmek
    // zorunda kalmasin (sahibin istegi, 2026-12-09). Hedefleme surerken
    // cekmeceyi yeniden acmak serbest; yalnizca baslangic kapatiyor.
    if (state.mapTargeting && state.mapTargeting !== mapTargetingActive) openDrawer = undefined;
    mapTargetingActive = state.mapTargeting;
    // Bolum secimi maca ait: yeni mac varsayilandan baslar.
    if (!state.visible) workerTab = "manage";
    const choosingSkill = Boolean(state.zeynepTier);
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

    const key = `${buildStructureKey(state)}|${openDrawer ?? ""}`;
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
      openDrawer = undefined;
      clearPanel();
      syncThrottle(state);
      return;
    }

    clearPanel();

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
    towerInfo = undefined;
    workerLiveCells.clear();
    // Kule secilirken magaza kalkiyor: harita gorunur ve dokunulur.
    const shop = state.goldShop && !state.equipPick ? state.goldShop : undefined;
    if (shop) {
      drawerId = "shop";
      drawer = buildShopDrawer(shop);
    } else if (state.equipPick && !openDrawer) {
      drawerId = "equip:pick";
      drawer = buildEquipPickStrip(state.equipPick);
    } else if (state.placing && !openDrawer) {
      drawerId = "tower:placing";
      drawer = buildPlacingStrip(state.placing);
    } else if (state.starterBuild && !openDrawer && !state.towerSheet) {
      drawerId = "starter:build";
      drawer = buildStarterStrip(state.starterBuild);
    } else if (openDrawer === "creative" && state.creative) {
      drawerId = "creative:" + creativeTab;
      drawer = buildCreativeDrawer(state);
    } else if (openDrawer === "towers") {
      drawerId = "towers";
      drawer = buildTowersDrawer(state);
    } else if (openDrawer === "skills") {
      drawerId = "skills";
      drawer = buildSkillsDrawer(state);
    } else if (openDrawer === "cards") {
      drawerId = "cards";
      drawer = buildOwnedCards(state);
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
    if (!drawer && !sheetElement) tileFocus = undefined;

    // Ogreticide magaza adimi bitmeden dalga baslamasin.
    const waveActions = state.setup === true && !(shop && state.tutorial) && !state.choosingCard && !state.starterBuild;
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
    label.textContent = formatPerformancePercent(performance.percent);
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
      label.textContent = formatPerformancePercent(percent);
      dispatch({ action: "setTowerPerformance", performance: percentToPerformance(percent) });
    });
    row.append(makeIcon("performans"), slider, label);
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

  const makeTowerButton = (tower: NonNullable<ControlState["towers"]>[number], race: EnemyRace, info: PanelInfo) => {
    const definition = getTowerDefinitionById(tower.id);
    // Hangi mühimmati yaktigi: kurmadan once cephaneligin neyi uretmesi gerektigi.
    const ammo = definition ? describeTowerAmmo(definition) : undefined;
    const match = definition && getRaceMatch(definition, race);
    const power = !match || match.bonus === 0 ? undefined : match.bonus > 0 ? `×${1 + match.bonus / 100}` : `÷${1 / (1 + match.bonus / 100)}`;
    const portrait = getTowerPortrait(tower.id, 1, latestState.characterId ?? "");
    const spec: TileSpec = {
      key: tower.id,
      title: tower.name,
      note: [
        `${tower.cost}g`,
        ammo && ammo.key !== "none" ? ammo.label : undefined,
        match ? [match.burst ? t("controls.build.curse") : undefined, damageTypeCodex[match.type].name, power].filter(Boolean).join(" ") : undefined
      ].filter(Boolean).join(" · "),
      text: definition?.role,
      icon: portrait ? makeImage(portrait) : definition && buildGroupFor(definition) === "wall" ? "duvar" : "kulem",
      badge: ammo && ammo.key !== "none" ? AMMO_ICONS[ammo.key] : match ? DAMAGE_ICONS[match.type] : undefined,
      corner: power,
      below: `${tower.cost}g`,
      className: `game-controls__tower${match && match.bonus > 0 ? " pk-tile--good" : match && match.bonus < 0 ? " pk-tile--bad" : ""}`,
      selected: Boolean(tower.selected),
      // Cekmece kapaniyor, kule haritada yer bekliyor (`placing`).
      use: () => dispatch({ action: "armTower", towerId: tower.id })
    };
    const button = makeTileButton(spec);
    button.style.setProperty("--tower-color", tower.color);
    info.register(button, spec);
    button.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.repeat) info.press(tower.id);
    });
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
        startAt: performance.now(),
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
          heldTower = { at: gesture.startAt, x: gesture.startX, y: gesture.startY };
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
   * Ogretici asamasi: dalga sayaci ilerlemiyor, "1/10" yaniltirdi. Sayacin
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
   * (`getHeavyWaveHpStep`); yoksa alan yok. Kutu "Can ×1,80" yaziyor.
   */
  forecastHpStep?: number;
  /**
   * Siradaki dalganin paterni (`WavePatternId`); kutunun ikinci satiri adini
   * ve kisa ipucunu yaziyor. Yoksa satir gizli.
   */
  forecastPattern?: WavePatternId;
  /** Dalganin ikinci yarisinin paterni; ilkinden farkliysa kutu ikisini de yaziyor. */
  forecastLaterPattern?: WavePatternId;
  /**
   * Us duzeni: siradaki dalganin acik kenarlari, acilis sirasiyla ("0,1";
   * 0 ust, 1 sag, 2 alt, 3 sol). Kutu "Geliş: üstten, sağdan" yaziyor; yoksa
   * satir gizli. Dizgi: ayni deger her snapshot'ta yeniden yayinlanmasin.
   */
  forecastEdges?: string;
  /** "Üssü çevrele" (ilk dalgadan once): etiket bedelle; yoksa dugme gizli. */
  baseSurroundLabel?: string;
  baseSurroundEnabled?: boolean;
  baseSurroundPrice?: string;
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
        <span class="game-hud__vital game-hud__vital--gold" data-hud-gold-vital>${iconMarkup("altin")}<b data-hud-gold>0</b></span>
        <span class="game-hud__vital game-hud__vital--xp" data-hud-xp-vital role="group">${iconMarkup("xp")}<b data-hud-xp-top>0</b></span>
        <span class="game-hud__vital game-hud__vital--health">${iconMarkup("can")}<b data-hud-health>0</b></span>
        <span class="game-hud__vital game-hud__vital--wave" data-hud-wave-vital>${iconMarkup("dalga")}<b data-hud-wave>1</b><small class="game-hud__wave-total">/${FINAL_WAVE}</small><em class="game-hud__air" data-hud-air hidden></em></span>
      </div>
      <p class="game-hud__status" data-hud-status hidden></p>
      <div class="game-hud__actions">
        <details class="game-hud__details" data-hud-details>
          <summary>${iconMarkup("detay")}<span class="game-hud__details-ready" data-hud-details-ready hidden>${iconMarkup("yukselt")}</span></summary>
          <div class="game-hud__details-panel">
            <div class="game-hud__details-head">
              <p class="pk-info" aria-live="polite"><strong data-hud-details-info></strong><span class="hud-room" data-hud-room></span></p>
              <button data-hud="stats" class="pk-tab">${iconMarkup("istatistik")}</button>
              <button data-hud="perf" class="pk-tab">${iconMarkup("performansOlc")}</button>
            </div>
    <div class="game-hud__strip" data-hud-strip>
      <span class="game-hud__strip-group" data-hud-strip-dynamic></span>
      <span class="game-hud__chip game-hud__chip--xp" data-hud-xp>${iconMarkup("xp")}<b data-hud-xp-value>0</b></span>
      <span class="game-hud__chip game-hud__chip--ping game-hud__chip--warn" data-hud-ping>${iconMarkup("ping")}<b data-hud-ping-value>--</b><small class="game-hud__ping-unit" data-hud-ping-unit>ms</small><small class="game-hud__ping-jitter" data-hud-ping-jitter hidden></small></span>
    </div>
          </div>
        </details>
        <button class="game-hud__menu-button" data-hud="menu"><svg class="game-hud__menu-glyph" viewBox="0 0 12 10" aria-hidden="true" focusable="false"><path d="M0 1h12M0 5h12M0 9h12"/></svg></button>
      </div>
    </div>
    <div class="game-hud__forecast" data-hud-forecast hidden>
      <div class="game-hud__forecast-line">
        <button type="button" class="game-hud__forecast-pattern" data-hud="forecast-info" data-hud-forecast-pattern><span data-hud-forecast-pattern-icon></span><b data-hud-forecast-pattern-name></b></button>
        <span class="game-hud__forecast-cell">${iconMarkup("kafa")}<b data-hud-forecast-count>0</b></span>
        <span class="game-hud__forecast-cell game-hud__heavy" data-hud-forecast-heavy hidden>${iconMarkup("agir")}<b></b></span>
        <em class="game-hud__air" data-hud-forecast-air hidden></em>
        <span class="game-hud__forecast-edges" data-hud-forecast-edges hidden></span>
        <button type="button" class="game-hud__forecast-base" data-hud="surround-base" hidden>${iconMarkup("cevrele")}<b></b></button>
      </div>
      <p class="game-hud__forecast-info" data-hud-forecast-info role="status" hidden></p>
      <p class="game-hud__forecast-warning" data-hud-forecast-warning hidden></p>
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
  const forecastPatternNode = root.querySelector<HTMLButtonElement>("[data-hud-forecast-pattern]")!;
  const forecastPatternIconNode = root.querySelector<HTMLElement>("[data-hud-forecast-pattern-icon]")!;
  const forecastPatternNameNode = root.querySelector<HTMLElement>("[data-hud-forecast-pattern-name]")!;
  const forecastInfoNode = root.querySelector<HTMLElement>("[data-hud-forecast-info]")!;
  const forecastEdgesNode = root.querySelector<HTMLElement>("[data-hud-forecast-edges]")!;
  const surroundBaseButton = root.querySelector<HTMLButtonElement>('[data-hud="surround-base"]')!;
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
  const setTitle = (node: HTMLElement, title: string) => {
    if (node.title !== title) node.title = title;
  };
  const setHidden = (node: HTMLElement, hidden: boolean) => {
    if (node.hidden !== hidden) node.hidden = hidden;
  };

  /** Simge yalnizca adi degisince ciziliyor; cubuk saniyede birkac kez yaziliyor. */
  const setIcon = (node: HTMLElement, icon: string) => {
    if (node.dataset.icon === icon) return;
    node.dataset.icon = icon;
    node.innerHTML = iconMarkup(icon);
  };
  const actionsNode = root.querySelector<HTMLElement>(".game-hud__actions")!;

  /**
   * Bir kez kurulan sablonun sabit metinleri ve ipuclari. Kurulumda ve dil
   * degisince cagriliyor; durumdan gelen metinler (`render`) ayrica yaziliyor.
   */
  const detailsRoom = root.querySelector<HTMLElement>("[data-hud-room]")!;
  const detailsInfo = root.querySelector<HTMLElement>("[data-hud-details-info]")!;
  const detailsNode = root.querySelector<HTMLDetailsElement>("[data-hud-details]")!;
  root.addEventListener("keydown", event => {
    if (event.key === "Escape" && detailsNode.open) {
      detailsNode.open = false;
      detailsNode.querySelector("summary")?.focus();
      event.stopPropagation();
    }
  });
  // Sayinin adi dokununca bilgi satirinda.
  root.querySelector("[data-hud-strip]")!.addEventListener("pointerup", (event) => {
    const chip = (event.target as Element).closest<HTMLElement>(".game-hud__chip");
    if (chip) setText(detailsInfo, chip.title);
  });
  const applyStaticLabels = () => {
    const detailsLabel = getLocale() === "tr" ? "Detay" : "Details";
    detailsNode.querySelector("summary")!.setAttribute("aria-label", detailsLabel);
    setText(detailsInfo, detailsLabel);
    goldVitalNode.title = t("hud.gold");
    root.querySelector<HTMLElement>(".game-hud__vital--health")!.title = t("hud.health");
    actionsNode.querySelector<HTMLElement>("[data-hud=\"perf\"]")!.setAttribute("aria-label", t("hud.perfButton"));
    actionsNode.querySelector<HTMLElement>("[data-hud=\"stats\"]")!.setAttribute("aria-label", t("hud.statsButton"));
    // Ayarlar ve menu: ses, titresim, veri ve menuye donus ayni panelde.
    const menuButton = actionsNode.querySelector<HTMLElement>("[data-hud=\"menu\"]")!;
    menuButton.setAttribute("aria-label", t("hud.menuButton"));
    menuButton.title = t("hud.menuButton");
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
  let forecastFocus: "info" | undefined;
  const renderWaveAir = (next: HudState) => {
    const air = next.waveAirMode;
    const forecastVisible = next.forecastEnemyCount > 0;
    const airClass = air
      ? `game-hud__air game-hud__air--${air}${next.airWarning ? " game-hud__air--danger" : ""}`
      : "game-hud__air";
    const paintAir = (node: HTMLElement, visible: boolean) => {
      setHidden(node, !visible);
      if (!air || !visible) return;
      setClass(node, airClass);
      setIcon(node, air === "mixed" ? "airMixed" : "hava");
      setTitle(node, air === "mixed" ? t("hud.airMixed") : t("hud.air"));
    };
    paintAir(waveAirNode, Boolean(air) && !forecastVisible);
    // Kurulumda "Devam" dugmesi ve hava etiketi birlikteyken dar cubukta yer
    // kalmiyor; o zaman "/10" cekiliyor (CSS), hava haberi kirpilmasin.
    const crowded = Boolean(air) && !forecastVisible && next.continueVisible;
    if (waveVitalNode.classList.contains("is-crowded") !== crowded) waveVitalNode.classList.toggle("is-crowded", crowded);
    // Ayni sikisiklikta dar cubukta ust satirdaki deneyim de yer aciyor (CSS);
    // deger Detay panelindeki ★ cipinde kaliyor, hava haberi kirpilmiyor.
    if (root.classList.contains("is-wave-crowded") !== crowded) root.classList.toggle("is-wave-crowded", crowded);

    setHidden(forecastNode, !forecastVisible);
    if (!forecastVisible) {
      forecastFocus = undefined;
      return;
    }
    const pattern = next.forecastPattern;
    const keys = [pattern, next.forecastLaterPattern].filter((id, index, all): id is WavePatternId => id !== undefined && all.indexOf(id) === index)
      .map((id) => WAVE_PATTERN_LABEL_KEYS[id]);
    setClass(forecastNode, `game-hud__forecast pk-root${next.airWarning ? " game-hud__forecast--danger" : ""}`);
    setText(forecastCountNode, String(next.forecastEnemyCount));
    setIcon(forecastPatternIconNode, pattern ?? "dalga");
    setText(forecastPatternNameNode, keys.map((key) => t(key.name)).join(" + "));
    // Sayi kutunun kendi anahtariyla (`hud.forecast.hpStep`): iki basamak,
    // Turkcede ondalik virgul. Intl degil `toFixed`: Intl esitlikte (1.005)
    // farkli yuvarliyor, Turkce metin eskisinden sapardi.
    const heavy = next.forecastHpStep;
    const fixed = heavy?.toFixed(2);
    const step = fixed && numberLocale() === "tr-TR" ? fixed.replace(".", ",") : fixed;
    const heavyText = step ? t("hud.forecast.hpStep", { v: step }) : "";
    setHidden(forecastHeavyNode, !step);
    setText(forecastHeavyNode.querySelector("b")!, step ? `×${step}` : "");
    setTitle(forecastHeavyNode, heavyText);
    paintAir(forecastAirNode, Boolean(air));
    setHidden(forecastWarningNode, !next.airWarning);
    // Us duzeni: siradaki dalganin acik kenarlari, acilis sirasiyla; ok
    // dusmanin ilerledigi yonu gosteriyor. Eski sunucuda alan yok, bos.
    const edges = parseForecastEdges(next.forecastEdges);
    const edgesText = edges.length > 0 ? t("hud.forecast.edges", { list: edges.map((edge) => t(FORECAST_EDGE_KEYS[edge])).join(", ") }) : "";
    setHidden(forecastEdgesNode, edges.length === 0);
    setTitle(forecastEdgesNode, edgesText);
    if (forecastEdgesNode.dataset.edges !== edges.join()) {
      forecastEdgesNode.dataset.edges = edges.join();
      forecastEdgesNode.innerHTML = edges.map((edge) => `<span data-edge="${edge}">${iconMarkup("gelis")}</span>`).join("");
    }
    // Kutunun tamami tek cumlede: simgelerin anlami buradan okunuyor.
    const summary = [
      t("hud.forecast.line", { count: next.forecastEnemyCount }), ...keys.map((key) => `${t(key.name)}: ${t(key.hint)}`),
      heavyText, air ? (air === "mixed" ? t("hud.airMixed") : t("hud.air")) : "", edgesText
    ].filter(Boolean).join(". ");
    if (forecastPatternNode.getAttribute("aria-label") !== summary) forecastPatternNode.setAttribute("aria-label", summary);
    // "Nexusu çevrele": tek dokunus kuruyor; kurulumda parcalar tam iadeyle geri alinabiliyor.
    const surround = next.baseSurroundLabel;
    setHidden(surroundBaseButton, !surround);
    if (surround) {
      setTitle(surroundBaseButton, surround);
      surroundBaseButton.setAttribute("aria-label", surround);
      surroundBaseButton.disabled = !next.baseSurroundEnabled;
      setText(surroundBaseButton.querySelector("b")!, next.baseSurroundPrice ?? "");
    }
    forecastPatternNode.classList.toggle("is-focused", forecastFocus === "info");
    const info = forecastFocus === "info" ? summary : "";
    setHidden(forecastInfoNode, !info);
    setText(forecastInfoNode, info);
    // Kutunun altina inen toast'lar ve ATLAS gostergesi kutunun boyu kadar
    // asagida (CSS `--hud-forecast-drop`): simge satiri ~40 px, her yazi
    // satiri ~17; aciklama 46 harfte bir sariyor.
    const lines = Math.ceil(info.length / 46) + (next.airWarning ? 1 : 0);
    const drop = `${46 + lines * 17}px`;
    if (root.style.getPropertyValue("--hud-forecast-drop") !== drop) root.style.setProperty("--hud-forecast-drop", drop);
  };

  root.querySelectorAll<HTMLElement>("[data-hud]").forEach((element) => element.addEventListener("pointerup", (event) => {
    event.stopPropagation();
    const action = element.dataset.hud;
    if (action === "surround-base") dispatch("surroundBase");
    if (action === "forecast-info") {
      forecastFocus = forecastFocus ? undefined : "info";
      renderWaveAir(state);
    }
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
   * dalga "/10"u gibi kucuk ve soluk; ping rozetinde sayi, birim ve sapma
   * ("±3") ayri parca. Yer daralinca once sapma, sonra birim, sonra sayi
   * rozetten dusuyor ve renkli nokta kaliyor (CSS); ayrintisi ipucunda. Oyun
   * sayilari ancak ondan sonra kisiliyor.
   */
  let lastStripKey = "";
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
    const chip = (icon: string, value: string, title: string) =>
      `<span class="game-hud__chip" title="${escapeHudText(title)}">`
        + `${iconMarkup(icon)}<b>${chipValue(value)}</b></span>`;

    const chips: string[] = [
      chip("kafa", String(stats.enemiesLeft), t("hud.enemiesLeft")),
      ...stats.extras.map((extra) => chip(extra.icon, extra.value, extra.label)),
      chip("enerji", `${Math.floor(stats.energy)}/${Math.floor(stats.maxEnergy)}`, t("hud.energy")),
      ...AMMO_TYPE_ORDER.map((type) => chip(AMMO_ICONS[type], String(Math.floor(stats.ammo[type])), ammoTypeLabels[type]))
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
   * Dalga temizleme damgasi: "DALGA 7/10 TEMİZLENDİ", altinda 150 ms arayla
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
    const tabs = [
      ["damage", "toplamHasar", t("hud.stats.totalDamage")], ["dps", "dps", t("hud.stats.liveDps")], ["effects", "etkiler", t("hud.stats.effects")]
    ] as const;
    return `<section class="game-hud__popup game-hud__popup--stats pk-root"><button data-hud="stats">×</button>`
      + `<nav class="game-hud__stats-tabs" aria-label="${escapeHudText(t("hud.stats.title"))}">`
      + tabs.map(([id, icon, label]) => `<button data-hud="stats-${id}" aria-pressed="${next.statsTab === id}" aria-label="${escapeHudText(label)}" class="pk-tab${next.statsTab === id ? " is-active" : ""}">${iconMarkup(icon)}</button>`).join("")
      + `<strong>${escapeHudText(tabs.find(([id]) => id === next.statsTab)?.[2] ?? "")}</strong></nav><ul class="game-hud__stats-list">${renderStatsRows(next)}</ul></section>`;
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
  const volumeSlider = (label: string, channel: string, value: number, icon: string, extra = "") =>
    `<label title="${escapeHudText(label)}">${iconMarkup(icon)}<span class="sr-only">${escapeHudText(label)}</span><input data-volume="${channel}" type="range" min="0" max="1" step="0.01" value="${value}"${extra}><output>${Math.round(value * 100)}%</output></label>`;
  /** Ac/kapat karosu: simge ve isik; adi ve durumu dokununca bilgi satirinda. */
  const toggleTile = (label: string, kind: string, on: boolean, icon: string, extra = "") =>
    `<label class="hud-toggle" title="${escapeHudText(label)}"><input data-toggle="${kind}" type="checkbox" aria-label="${escapeHudText(label)}"${extra}${on ? " checked" : ""}>${iconMarkup(icon)}</label>`;
  const renderAudioPopup = (next: HudState) => {
    if (!next.audioOpen) return "";
    return `<section class="game-hud__popup game-hud__popup--audio pk-root"><button data-hud="menu">×</button><strong>${escapeHudText(t("hud.menu.title"))}</strong>`
      + `<div class="game-hud__popup-exits"><button type="button" class="game-hud__popup-resume" data-hud="suspend">${iconMarkup("geri")}<span>${escapeHudText(t("hud.menu.return"))}</span></button>`
      + `<button type="button" class="game-hud__popup-quit" data-hud="quit">${iconMarkup("cik")}<span>${escapeHudText(t("hud.quit.button"))}</span></button></div>`
      + `<p class="game-hud__popup-note" data-fullscreen-error role="status" hidden>${escapeHudText(t("hud.fullscreen.error"))}</p>`
      + `<p class="game-hud__popup-section" data-menu-info aria-live="polite">${escapeHudText(t("hud.audio.title"))}</p>`
      + volumeSlider(t("hud.audio.music"), "music", next.musicVolume, "muzik")
      + volumeSlider(t("hud.audio.voice"), "voice", next.voiceVolume, "seslendirme")
      + volumeSlider(t("hud.audio.sfx"), "sfx", next.sfxVolume, "efektSes")
      + volumeSlider(t("hud.audio.hit"), "hit", next.hitVolume, "vurusSes", ` aria-describedby="game-hud-hit-note"`)
      + `<p id="game-hud-hit-note" class="game-hud__popup-note" data-hit-note${next.sfxVolume > 0 ? " hidden" : ""}>`
      + `${escapeHudText(t("hud.audio.hitNote"))}</p>`
      + `<div class="hud-toggles">`
      + (canVibrate ? toggleTile(t("hud.audio.vibration"), "vibration", next.vibration, "titresim") : "")
      // ATLAS anonslari: seviye "Seslendirme" kaydiricisinda, burada yalnizca ac/kapat.
      + toggleTile(t("hud.audio.atlas"), "atlas", next.atlasVoice, "atlas")
      // Gizlilik: oyuncu tercihi dogrudan depoya; sahneye gitmiyor. Ne gonderildigi dokununca yaziyor.
      + toggleTile(t("menu.telemetry.label"), "telemetry", readTelemetrySetting(), "veri", ` aria-describedby="game-hud-telemetry-note"`)
      + (canUseHighClarity() ? toggleTile(t("hud.clarity.label"), "clarity", readHighClarity(), "netlik", ` aria-describedby="game-hud-clarity-note"`) : "")
      + `<button type="button" class="hud-toggle game-hud__fullscreen" data-hud="fullscreen">${iconMarkup("tamEkran")}<span class="sr-only"></span></button></div>`
      + `<p id="game-hud-clarity-note" class="game-hud__popup-note game-hud__popup-note--muted" hidden>${escapeHudText(t("hud.clarity.note"))}</p>`
      + `<p id="game-hud-telemetry-note" class="game-hud__popup-note game-hud__popup-note--muted" hidden>${escapeHudText(t("menu.telemetry.note"))}</p>`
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
  let lastMenuInfo = "";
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
    // Simgenin adi: kaydirici surulurken ve karo degisince bolum basliginda.
    const menuInfo = popupsNode.querySelector<HTMLElement>("[data-menu-info]");
    if (menuInfo && lastMenuInfo) menuInfo.textContent = lastMenuInfo;
    if (!next.audioOpen) lastMenuInfo = "";
    const tell = (text: string) => {
      lastMenuInfo = text;
      if (menuInfo) menuInfo.textContent = text;
    };
    const tellToggle = (input: HTMLInputElement) => tell(`${input.getAttribute("aria-label")} · ${t(input.checked ? "hud.toggle.on" : "hud.toggle.off")}`);
    popupsNode.querySelectorAll<HTMLInputElement>("[data-volume]").forEach((input) => input.addEventListener("input", () => {
      tell(input.closest("label")?.title ?? "");
      const output = input.parentElement?.querySelector("output");
      if (output) output.value = `${Math.round(input.valueAsNumber * 100)}%`;
      const action = volumeActions[input.dataset.volume ?? ""];
      if (action) dispatch(action, Number(input.value));
      // Surukleme sirasinda panel yeniden cizilmiyor; not burada canli.
      if (hitNote && input.dataset.volume === "sfx") hitNote.hidden = Number(input.value) > 0;
    }));
    popupsNode.querySelectorAll<HTMLInputElement>("[data-toggle=\"vibration\"]").forEach((input) => input.addEventListener("change", () => {
      tellToggle(input);
      dispatch("setVibration", input.checked ? 1 : 0);
    }));
    popupsNode.querySelectorAll<HTMLInputElement>("[data-toggle=\"atlas\"]").forEach((input) => input.addEventListener("change", () => {
      tellToggle(input);
      dispatch("setAtlasVoice", input.checked ? 1 : 0);
    }));
    popupsNode.querySelectorAll<HTMLInputElement>("[data-toggle=\"clarity\"]").forEach((input) => input.addEventListener("change", () => {
      tellToggle(input);
      popupsNode.querySelector<HTMLElement>("#game-hud-clarity-note")!.hidden = !input.checked;
      setHighClarity(input.checked);
    }));
    popupsNode.querySelectorAll<HTMLInputElement>("[data-toggle=\"telemetry\"]").forEach((input) => input.addEventListener("change", () => {
      tellToggle(input);
      popupsNode.querySelector<HTMLElement>("#game-hud-telemetry-note")!.hidden = false;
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
    // Ogreticide sayac yerine "Eğitim"; toplam ("/10") ve kelime gizli.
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

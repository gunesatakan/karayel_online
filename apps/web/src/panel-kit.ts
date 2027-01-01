import { makeIcon } from "./icons";

/**
 * Kucuk panellerin ortak parcalari (sahibin istegi, 2026-12-28): "tum
 * paneller kucultulecek, her sey icin benzersiz simgeler".
 *
 * Panel iki parca: ustte bilgi satiri, altta simge karolari. Kural her yerde
 * ayni (sahibin istegi, 2027-01-01: "gereken tiklama sayisini her yerde
 * minimalize et"): tek dokunus yapar; basili tutmak ya da fareyle ustune gelmek
 * yalnizca anlatir. Geri alinamayan ve ne oldugu karoda yazmayan secim
 * (`confirm`: isci agaci) ilk dokunusta anlatir, ikincisinde yapar.
 *
 * Panel ekranin altina yasli: aciklama uzayinca bilgi satiri yukari buyuyor,
 * parmagin altindaki karo yerinden oynamiyor.
 */

export type TileSpec = {
  /** Panel icinde benzersiz; yeniden kurulusta secim bununla bulunuyor. */
  key: string;
  title: string;
  text?: string;
  /** Adin yanindaki kisa durum: fiyat, bekleme, neden kapali. */
  note?: string;
  /** Simge adi ya da hazir eleman (kule resmi, hammadde resmi). */
  icon: string | Element;
  /** Sag ust kose: ikinci simge. */
  badge?: string;
  /** Sol ust kose: adet, carpan, sira. */
  corner?: string;
  /** Simgenin altindaki kisa yazi (fiyat, saniye). */
  below?: string;
  className?: string;
  /** Yapilabilir mi; kapali karo da dokununca bilgisini yaziyor. */
  enabled?: boolean;
  selected?: boolean;
  /** Art arda hizli dokunulabilir (yukseltme, ulti gucu). Digerlerinde ayni yere aninda gelen ikinci dokunus sayilmiyor. */
  repeat?: boolean;
  /** Geri alinamaz: ilk dokunus anlatir, ikincisi (ya da satirdaki dugme) yapar. */
  confirm?: boolean;
  use?: () => void;
  /** `confirm` karosunun bilgi satirindaki dugmesi. */
  useLabel?: string;
};

export type PanelInfoOptions = {
  /** Onceki kurulustan kalan secim. */
  focusKey?: string;
  onFocus: (key: string | undefined) => void;
  /** Secim yokken satirda yazan. */
  intro: string;
  introTitle?: string;
  /** Secim yokken ikinci satir (kulenin durumu). */
  introDetail?: string;
};

export type PanelInfo = {
  /** Baslik satirina giren parcalar. */
  line: HTMLElement;
  go: HTMLButtonElement;
  detail: HTMLElement;
  tile: (spec: TileSpec) => HTMLButtonElement;
  /** Kendi dokunusunu yoneten karo (kule: surukleme); isini `press` yapiyor. */
  register: (element: HTMLElement, spec: TileSpec) => void;
  /** Dokunus: isi yapar (`confirm` karosunda ikincisinde). Is yapildiysa dogru. */
  press: (key: string, at?: PressPoint) => boolean;
  /** Secimi kaldirir (sekme degisti, is yapildi). */
  clear: () => void;
  /** Canli sayilar: karonun bilgisi yerinde yaziliyor. */
  refresh: (key: string, patch: Pick<TileSpec, "title" | "text" | "note">) => void;
  setIntro: (patch: Pick<PanelInfoOptions, "intro" | "introTitle" | "introDetail">) => void;
};

export type PressPoint = { clientX: number; clientY: number };

/** Bu kadar basili tutmak isi yapmadan bilgiyi yazar. */
export const INFO_HOLD_MS = 350;
/** Parmak bu kadar kayarsa dokunus degil: kaydirma ya da vazgecme. */
const PRESS_SLOP_PX = 14;
/** Is yapildiktan sonra ayni yere bu sure icinde gelen dokunus cift dokunmadir. */
const REPEAT_GUARD_MS = 350;
const REPEAT_GUARD_PX = 24;

/** Panel is yapilinca yeniden kuruluyor; kayit karoda dursaydi ikinci dokunus yeni karoya yeni sayilirdi. */
let lastAct: { at: number; key?: string; clientX: number; clientY: number } | undefined;

/** Haritada is yapan dokunus: yerine gelen panel, cift dokunmanin ikincisini karo basimi saymasin. */
export const noteMapAct = (at: PressPoint) => {
  lastAct = { at: performance.now(), clientX: at.clientX, clientY: at.clientY };
};

const isDoubleTap = (at: PressPoint) => lastAct !== undefined && performance.now() - lastAct.at < REPEAT_GUARD_MS
  && Math.hypot(at.clientX - lastAct.clientX, at.clientY - lastAct.clientY) <= REPEAT_GUARD_PX;

/**
 * Karonun dokunusu: birakista `press`, basili tutunca `hold`. Basma bu karoda
 * baslamadiysa (panel parmagin altinda degisti) birakis sayilmiyor: tek
 * dokunus is yaptigi icin yanlis karoya inen birakis para harcardi.
 */
export function onTilePress(element: HTMLElement, press: (at?: PressPoint) => void, hold?: () => void) {
  let down: { id: number; x: number; y: number; timer?: ReturnType<typeof setTimeout>; held: boolean } | undefined;
  const drop = () => {
    if (down) clearTimeout(down.timer);
    down = undefined;
  };
  element.addEventListener("pointerdown", (event) => {
    drop();
    if (event.button > 0) return;
    const start = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false, timer: hold && setTimeout(() => {
      start.held = true;
      hold();
    }, INFO_HOLD_MS) };
    down = start;
  });
  element.addEventListener("pointermove", (event) => {
    if (down?.id === event.pointerId && Math.hypot(event.clientX - down.x, event.clientY - down.y) > PRESS_SLOP_PX) drop();
  });
  element.addEventListener("pointercancel", drop);
  element.addEventListener("pointerup", (event) => {
    const start = down;
    drop();
    if (!start || start.held || start.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) <= PRESS_SLOP_PX) press({ clientX: event.clientX, clientY: event.clientY });
  });
  element.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    // Basili tutulan tus iki dokunus sayilmasin.
    if (!event.repeat) press();
  });
  // Basili tutmak tarayicinin menusunu acmasin.
  element.addEventListener("contextmenu", (event) => event.preventDefault());
}

/** Isaretci ve klavye: panelin dugmeleri `pointerup` ile calisiyor. */
export function onPress(element: HTMLElement, action: () => void) {
  element.addEventListener("pointerup", action);
  element.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    // Basili tutulan tus iki dokunus sayilmasin.
    if (!event.repeat) action();
  });
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

function span(className: string, text = "") {
  const node = document.createElement("span");
  node.className = className;
  node.textContent = text;
  return node;
}

export function createPanelInfo(options: PanelInfoOptions): PanelInfo {
  const line = document.createElement("p");
  line.className = "pk-info";
  line.setAttribute("aria-live", "polite");
  const title = document.createElement("strong");
  const note = span("pk-info__note");
  line.append(title, note);
  const detail = document.createElement("p");
  detail.className = "pk-detail";
  const go = document.createElement("button");
  go.type = "button";
  go.className = "pk-go";

  const tiles = new Map<string, { element: HTMLElement; spec: TileSpec }>();
  let current = options.focusKey;
  /** Farenin ustunde durdugu karo: yalnizca satiri degistirir, `confirm` icin dokunus sayilmaz. */
  let hovered: string | undefined;
  const intro = { intro: options.intro, introTitle: options.introTitle, introDetail: options.introDetail };

  const paint = () => {
    const shown = hovered !== undefined && tiles.has(hovered) ? hovered : current;
    const focused = shown === undefined ? undefined : tiles.get(shown)?.spec;
    setText(title, focused ? focused.title : intro.introTitle ?? "");
    title.hidden = !title.textContent;
    setText(note, focused ? focused.note ?? "" : intro.intro);
    setText(detail, focused ? focused.text ?? "" : intro.introDetail ?? "");
    detail.hidden = !detail.textContent;
    const usable = Boolean(focused?.confirm && focused.use && shown === current && focused.enabled !== false);
    go.hidden = !usable;
    setText(go, usable ? focused?.useLabel ?? "" : "");
    for (const [key, entry] of tiles) entry.element.classList.toggle("is-focused", key === current);
  };

  const clear = () => {
    current = undefined;
    options.onFocus(undefined);
    paint();
  };

  const focus = (key: string) => {
    current = key;
    options.onFocus(key);
    paint();
  };

  const press = (key: string, at?: PressPoint) => {
    const spec = tiles.get(key)?.spec;
    if (!spec) return false;
    const again = current === key;
    if (again && !spec.use) {
      // Yalniz bilgi veren karo: ikinci dokunus panelin kendi satirini geri getirir.
      clear();
      return false;
    }
    const usable = Boolean(spec.use) && spec.enabled !== false;
    // `repeat` yalnizca kendi ardindan hizli: baska karonun yerine kayan karo cift dokunmayla alinmasin.
    if (usable && at && isDoubleTap(at) && !(spec.repeat && lastAct?.key === key)) return false;
    focus(key);
    if (!usable || (spec.confirm && !again)) return false;
    if (spec.confirm) clear();
    if (at) lastAct = { at: performance.now(), key, clientX: at.clientX, clientY: at.clientY };
    spec.use!();
    return true;
  };

  const register = (element: HTMLElement, spec: TileSpec) => {
    tiles.set(spec.key, { element, spec });
    element.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      hovered = spec.key;
      paint();
    });
    element.addEventListener("pointerleave", () => {
      if (hovered !== spec.key) return;
      hovered = undefined;
      paint();
    });
    if (spec.key === current) paint();
  };

  onPress(go, () => {
    if (current !== undefined) press(current);
  });
  paint();

  return {
    line,
    go,
    detail,
    register,
    press,
    clear,
    tile: (spec) => {
      const button = makeTileButton(spec);
      onTilePress(button, (at) => press(spec.key, at), () => focus(spec.key));
      register(button, spec);
      return button;
    },
    refresh: (key, patch) => {
      const entry = tiles.get(key);
      if (!entry || (entry.spec.title === patch.title && entry.spec.note === patch.note && entry.spec.text === patch.text)) return;
      entry.spec = { ...entry.spec, ...patch };
      if (key === current || key === hovered) paint();
    },
    setIntro: (patch) => {
      if (intro.intro === patch.intro && intro.introTitle === patch.introTitle && intro.introDetail === patch.introDetail) return;
      Object.assign(intro, patch);
      if (current === undefined || !tiles.has(current)) paint();
    }
  };
}

/** Karonun gorunen hali; dokunusu kuran `createPanelInfo`. */
export function makeTileButton(spec: Omit<TileSpec, "use" | "useLabel" | "text">): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `pk-tile${spec.className ? ` ${spec.className}` : ""}`;
  button.dataset.tile = spec.key;
  if (spec.enabled === false) {
    // `disabled` degil: kapali karo da ne oldugunu soyleyebilmeli.
    button.classList.add("is-off");
    button.setAttribute("aria-disabled", "true");
  }
  if (spec.selected !== undefined) {
    button.classList.toggle("is-on", spec.selected);
    button.setAttribute("aria-pressed", String(spec.selected));
  }
  button.setAttribute("aria-label", spec.note ? `${spec.title}, ${spec.note}` : spec.title);
  button.append(typeof spec.icon === "string" ? makeIcon(spec.icon) : spec.icon);
  if (spec.badge) {
    const badge = span("pk-tile__badge");
    badge.append(makeIcon(spec.badge));
    button.append(badge);
  }
  if (spec.corner) button.append(span("pk-tile__corner", spec.corner));
  if (spec.below !== undefined) button.append(span("pk-tile__below", spec.below));
  return button;
}

/** Yuvarlak dugmenin halkasi: dolu pay ve rengi (hazir, bekleme, ulti). */
export function setRing(button: HTMLElement, ratio: number, tone: "ready" | "wait" | "ult") {
  button.classList.add("pk-round", `pk-round--${tone}`);
  button.style.setProperty("--ring", `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`);
}

/** Simge sekmesi. */
export function makeIconTab(icon: string, label: string, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `pk-tab${className ? ` ${className}` : ""}`;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.append(makeIcon(icon));
  return button;
}

export function makeImage(src: string, className = "pk-img") {
  const image = document.createElement("img");
  image.className = className;
  image.src = src;
  image.alt = "";
  image.decoding = "async";
  image.draggable = false;
  return image;
}

export function makeGrid(children: readonly HTMLElement[], className = "") {
  const grid = document.createElement("div");
  grid.className = `pk-grid${className ? ` ${className}` : ""}`;
  grid.append(...children);
  return grid;
}

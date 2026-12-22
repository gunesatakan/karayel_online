/**
 * Gaz pedali: basip yukari cekilen, birakinca yerine sicrayan dugme.
 *
 * Iki ayri sey ciziliyor. Topuz parmagin yeri ve birakildigi anda basa
 * sicriyor; dolgu ise sunucunun gercek gazi (`PlayerSnapshot.throttle`),
 * birakinca suzulerek iniyor. Oyuncu ayagini cektigini ve kulelerin henuz
 * yavaslamadigini ayni anda goruyor.
 *
 * Dugme alt barin disinda yasiyor: bar basili parmak varken yeniden
 * kurulmuyor ve gaz saniyelerce basili kalabiliyor, yani barin icinde olsaydi
 * beceri sayaclari o sure donardi.
 */
import { performanceToPercent, applyThrottle, TOWER_PERFORMANCE_DEFAULT } from "@karayel/shared";
import { t } from "./i18n";

/** Tam gaz icin cekilen mesafe (CSS px); kisa (yatik) ekranda yuksekligin payi. */
const TRAVEL_PX = 200;
const TRAVEL_SCREEN_SHARE = 0.32;
/** Cekisin basta sayilmayan payi. */
const DEAD_ZONE_PX = 6;
const SEND_INTERVAL_MS = 50;
const SEND_STEP = 0.02;

/** Parmagin dikey yolundan gaz: asagi cekmek ve ilk birkac piksel sifir. */
export function throttleFromDrag(startY: number, y: number, travel = TRAVEL_PX) {
  const pulled = startY - y - DEAD_ZONE_PX;
  return Math.max(0, Math.min(1, pulled / (travel - DEAD_ZONE_PX)));
}

/** Kolun ekrandaki yazisi: varsayilan "%0", altinda eksi. */
export function formatPerformancePercent(percent: number) {
  return percent < 0 ? `−${t("format.percent", { v: -percent })}` : t("format.percent", { v: percent });
}

/** Bu ekranda tam gazin yolu; cizilen yol da (`--travel`) ayni sayi. */
export function getThrottleTravel(viewportHeight: number) {
  return Math.round(Math.min(TRAVEL_PX, viewportHeight * TRAVEL_SCREEN_SHARE));
}

export type ThrottlePedal = {
  element: HTMLElement;
  /** Gorunurluk; gizlenen pedal gazi birakir. `height`: yaninda durdugu dugme satirlarinin boyu. */
  sync: (visible: boolean, height?: number) => void;
  /** Sunucunun isledigi gaz (0-1). */
  setActual: (value: number) => void;
  applyLabels: () => void;
};

export function createThrottlePedal(send: (value: number) => void): ThrottlePedal {
  const element = document.createElement("div");
  element.className = "throttle";
  element.hidden = true;
  element.tabIndex = 0;
  element.setAttribute("role", "slider");
  element.setAttribute("aria-orientation", "vertical");
  element.setAttribute("aria-valuemin", "0");
  element.setAttribute("aria-valuemax", "100");
  element.innerHTML = `<div class="throttle__track"><i class="throttle__fill"></i></div>`
    + `<div class="throttle__knob"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l7-7 7 7M5 19l7-7 7 7"/></svg><b></b></div>`;
  const label = element.querySelector("b")!;

  let pointerId: number | undefined;
  let startY = 0;
  let travel = TRAVEL_PX;
  let target = 0;
  let sent = 0;
  let sentAt = 0;
  let actual = 0;
  let shown = 0;
  let frame = 0;
  let lastFrameAt = 0;
  let shownText = "";

  const flush = (now: number, force = false) => {
    if (target === sent) return;
    // Uclar (birakis, tam gaz) beklemiyor: ikisi de son deger olabilir.
    const edge = target === 0 || target === 1;
    if (!force && !edge && (now - sentAt < SEND_INTERVAL_MS || Math.abs(target - sent) < SEND_STEP)) return;
    sent = target;
    sentAt = now;
    send(target);
  };

  const paint = () => {
    element.style.setProperty("--pull", target.toFixed(3));
    element.style.setProperty("--boost", shown.toFixed(3));
    const percent = performanceToPercent(applyThrottle(TOWER_PERFORMANCE_DEFAULT, shown));
    const text = percent > 0 ? formatPerformancePercent(percent) : t("controls.throttle.label");
    if (text === shownText) return;
    shownText = text;
    label.textContent = text;
    element.setAttribute("aria-valuenow", String(percent));
  };

  const tick = (now: number) => {
    frame = 0;
    const elapsed = Math.min(100, now - lastFrameAt);
    lastFrameAt = now;
    // Snapshot saniyede ~15-20: dolgu arada kayarak gidiyor.
    shown += (actual - shown) * (1 - Math.exp(-elapsed / 60));
    if (Math.abs(actual - shown) < 0.004) shown = actual;
    flush(now);
    paint();
    const live = !element.hidden && (pointerId !== undefined || target > 0 || shown > 0 || sent !== target);
    element.classList.toggle("throttle--live", live);
    if (live) frame = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (frame) return;
    lastFrameAt = performance.now();
    frame = requestAnimationFrame(tick);
  };

  /** Basista bir kez: ekran cekis ortasinda boy degistirirse gaz ziplamiyor. */
  const measureTravel = () => {
    travel = getThrottleTravel(window.innerHeight);
    element.style.setProperty("--travel", `${travel}px`);
  };

  const release = () => {
    pointerId = undefined;
    target = 0;
    element.classList.remove("throttle--held");
    // Kare beklenmiyor: arka plana atilan sekmede kare hic gelmeyebilir.
    flush(performance.now(), true);
    paint();
    wake();
  };

  element.addEventListener("pointerdown", (event) => {
    if (pointerId !== undefined || event.button > 0) return;
    event.preventDefault();
    pointerId = event.pointerId;
    startY = event.clientY;
    measureTravel();
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // Isaretci coktan kalkmis: birakis yine pencereden geliyor.
    }
    element.classList.add("throttle--held");
    wake();
  });
  element.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;
    target = throttleFromDrag(startY, event.clientY, travel);
    flush(performance.now());
    wake();
  });
  const end = (event: PointerEvent) => {
    if (event.pointerId === pointerId) release();
  };
  for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, end);
  element.addEventListener("lostpointercapture", end);
  element.addEventListener("contextmenu", (event) => event.preventDefault());
  // Klavye: pedal odaktayken yukari ok ya da bosluk basili tutuldukca tam gaz.
  const isGasKey = (event: KeyboardEvent) => event.key === "ArrowUp" || event.key === " ";
  element.addEventListener("keydown", (event) => {
    if (!isGasKey(event)) return;
    event.preventDefault();
    if (event.repeat || pointerId !== undefined) return;
    measureTravel();
    target = 1;
    wake();
  });
  element.addEventListener("keyup", (event) => {
    if (isGasKey(event) && pointerId === undefined) release();
  });
  element.addEventListener("blur", () => {
    if (pointerId === undefined && target > 0) release();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && target > 0) release();
  });

  const applyLabels = () => {
    element.setAttribute("aria-label", t("controls.throttle.aria"));
    element.title = t("controls.throttle.aria");
    shownText = "";
    paint();
  };
  applyLabels();

  return {
    element,
    sync: (visible, height) => {
      if (!visible && (pointerId !== undefined || target > 0)) release();
      if (visible === element.hidden) wake();
      element.hidden = !visible;
      if (visible && height) element.style.setProperty("--throttle-height", `${Math.round(height)}px`);
    },
    setActual: (value) => {
      if (value === actual) return;
      actual = value;
      wake();
    },
    applyLabels
  };
}

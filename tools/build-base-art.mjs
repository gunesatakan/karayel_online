/**
 * Oyuncu ussunun dokulari: tepeden bakis, sekizgen zirhli inis platformu.
 *
 * Lore: gezegene iniyoruz ve ussu kuruyoruz. Us haritada 2x2 kare kapliyor;
 * doku kare tuvalde ortali. Kulelerin dili: koyu metal plakalar, percinler,
 * pirinc susler, kehribar/siyah uyari seridi, camgobegi isiklar. Kosede dort
 * inis ayagi (indigini soyleyen sey), ortada reaktor cekirdegi, dort yanda
 * moduller (anten, radar canagi, kargo kapagi, sogutucu kanatlar).
 *
 * Iki doku:
 * - `player-base.png`: govde, notr renklerde (isiklar sonuk).
 * - `player-base-lights.png`: yalnizca isiklar, beyaz. Oyun onu sahibin
 *   rengine boyayip toplamali karistirma ile govdenin ustune koyuyor.
 *
 * Kaynak SVG'ler `assets-src/base/` altina yaziliyor (elle duzenlemek yerine
 * bu araci degistirin). Cizim basliksiz Chrome/Edge ile saydam zeminde
 * (itch kapagiyla ayni yol, `tools/itch-cover/render.mjs`).
 *
 * Calistirma: node tools/build-base-art.mjs  (CHROME_PATH ile tarayici secilebilir)
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SIZE = 512;
const C = SIZE / 2;

const fmt = (value) => (Math.round(value * 10) / 10).toString();
const polar = (radius, angle) => [C + radius * Math.cos(angle), C + radius * Math.sin(angle)];
/** Duz kenarlari ust/sag/alt/sola bakan sekizgen (kose acilari 22,5 + k*45). */
const octagon = (radius) => Array.from({ length: 8 }, (_, index) => polar(radius, Math.PI / 8 + (index * Math.PI) / 4));
const points = (list) => list.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(" ");
const DIAGONALS = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
const CARDINALS = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

/** Inis ayagi: govdenin capraz yuzunden cikan kol, piston ve taban. */
function strut(angle, shadow) {
  const [x1, y1] = polar(150, angle);
  const [x2, y2] = polar(214, angle);
  const [fx, fy] = polar(222, angle);
  const deg = (angle * 180) / Math.PI;
  if (shadow) {
    return `<line x1="${fmt(x1 + 7)}" y1="${fmt(y1 + 9)}" x2="${fmt(x2 + 7)}" y2="${fmt(y2 + 9)}" stroke="#000" stroke-width="30" stroke-linecap="round"/>
      <rect x="${fmt(fx - 26 + 7)}" y="${fmt(fy - 26 + 9)}" width="52" height="52" rx="10" transform="rotate(${fmt(deg)} ${fmt(fx + 7)} ${fmt(fy + 9)})" fill="#000"/>`;
  }
  const [px, py] = polar(196, angle);
  return `<g>
      <line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="#1a1d21" stroke-width="30" stroke-linecap="round"/>
      <line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="url(#strutMetal)" stroke-width="24" stroke-linecap="round"/>
      <line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(px)}" y2="${fmt(py)}" stroke="#c9d0d7" stroke-width="7" stroke-linecap="round" opacity="0.85"/>
      <circle cx="${fmt(px)}" cy="${fmt(py)}" r="9" fill="#b9873e" stroke="#4a3316" stroke-width="2.5"/>
      <g transform="rotate(${fmt(deg)} ${fmt(fx)} ${fmt(fy)})">
        <rect x="${fmt(fx - 26)}" y="${fmt(fy - 26)}" width="52" height="52" rx="10" fill="#22262b" stroke="#121417" stroke-width="3"/>
        <rect x="${fmt(fx - 19)}" y="${fmt(fy - 19)}" width="38" height="38" rx="6" fill="url(#padStripes)" stroke="#121417" stroke-width="2"/>
        ${[[-17, -17], [17, -17], [-17, 17], [17, 17]].map(([dx, dy]) => `<circle cx="${fmt(fx + dx)}" cy="${fmt(fy + dy)}" r="3.2" fill="#8d959e" stroke="#202327" stroke-width="1.2"/>`).join("")}
      </g>
    </g>`;
}

/** Kenar boyunca percinler. */
function rivets(radius, perSide) {
  const corners = octagon(radius);
  const out = [];
  for (let side = 0; side < 8; side += 1) {
    const [ax, ay] = corners[side];
    const [bx, by] = corners[(side + 1) % 8];
    for (let index = 1; index < perSide; index += 1) {
      const t = index / perSide;
      out.push(`<circle cx="${fmt(ax + (bx - ax) * t)}" cy="${fmt(ay + (by - ay) * t)}" r="3" fill="url(#rivet)" stroke="#111316" stroke-width="1"/>`);
    }
  }
  return out.join("");
}

/** Dort yandaki moduller (ust anten, sag radar, alt kargo, sol sogutucu). */
function modules() {
  const north = `<g>
      <rect x="${C - 44}" y="${C - 168}" width="88" height="44" rx="6" fill="url(#moduleMetal)" stroke="#121417" stroke-width="3"/>
      ${Array.from({ length: 6 }, (_, i) => `<rect x="${C - 36}" y="${C - 161 + i * 6}" width="44" height="3" rx="1" fill="#14171a" opacity="0.85"/>`).join("")}
      <circle cx="${C + 22}" cy="${C - 151}" r="12" fill="#2b3036" stroke="#121417" stroke-width="2.5"/>
      <circle cx="${C + 22}" cy="${C - 151}" r="6" fill="#8f98a1"/>
      <line x1="${C + 22}" y1="${C - 151}" x2="${C + 34}" y2="${C - 163}" stroke="#c9d0d7" stroke-width="2.5" stroke-linecap="round"/>
      <rect x="${C - 40}" y="${C - 131}" width="80" height="4" rx="2" fill="#b9873e" opacity="0.9"/>
    </g>`;
  const east = `<g>
      <circle cx="${C + 146}" cy="${C}" r="34" fill="#1b1e22" stroke="#101214" stroke-width="3"/>
      <circle cx="${C + 146}" cy="${C}" r="29" fill="url(#dish)"/>
      ${[22, 15, 8].map((r) => `<circle cx="${C + 146}" cy="${C}" r="${r}" fill="none" stroke="#3a4148" stroke-width="1.6" opacity="0.8"/>`).join("")}
      <line x1="${C + 146 - 26}" y1="${C}" x2="${C + 146 + 26}" y2="${C}" stroke="#2a2f35" stroke-width="2.5"/>
      <line x1="${C + 146}" y1="${C - 26}" x2="${C + 146}" y2="${C + 26}" stroke="#2a2f35" stroke-width="2.5"/>
      <circle cx="${C + 146}" cy="${C}" r="5" fill="#b9873e" stroke="#4a3316" stroke-width="1.5"/>
    </g>`;
  const south = `<g>
      <rect x="${C - 46}" y="${C + 122}" width="92" height="48" rx="6" fill="#1d2024" stroke="#101214" stroke-width="3"/>
      <rect x="${C - 40}" y="${C + 128}" width="80" height="36" rx="4" fill="url(#hatchStripes)"/>
      <rect x="${C - 40}" y="${C + 128}" width="80" height="36" rx="4" fill="none" stroke="#101214" stroke-width="2"/>
      <line x1="${C}" y1="${C + 128}" x2="${C}" y2="${C + 164}" stroke="#101214" stroke-width="3"/>
      <rect x="${C - 50}" y="${C + 140}" width="6" height="12" rx="2" fill="#b9873e"/>
      <rect x="${C + 44}" y="${C + 140}" width="6" height="12" rx="2" fill="#b9873e"/>
    </g>`;
  const west = `<g>
      <rect x="${C - 170}" y="${C - 46}" width="46" height="92" rx="6" fill="url(#moduleMetal)" stroke="#121417" stroke-width="3"/>
      ${Array.from({ length: 8 }, (_, i) => `<rect x="${C - 165}" y="${C - 40 + i * 10.5}" width="36" height="6" rx="2" fill="${i % 2 ? "#5b636c" : "#3b4148"}" stroke="#15181b" stroke-width="1"/>`).join("")}
      <rect x="${C - 126}" y="${C - 42}" width="4" height="84" rx="2" fill="#b9873e" opacity="0.9"/>
    </g>`;
  return north + east + south + west;
}

/** Plaka aralarinda kucuk havalandirma izgaralari (dort duz yuzun yanlarinda). */
function vents() {
  const out = [];
  for (let index = 0; index < 8; index += 1) {
    const angle = Math.PI / 8 + (index * Math.PI) / 4 + Math.PI / 8 + (index % 2 ? 0.2 : -0.2);
    const [x, y] = polar(128, angle);
    const deg = (angle * 180) / Math.PI + 90;
    const slats = Array.from({ length: 4 }, (_, slat) => `<rect x="${fmt(x - 9)}" y="${fmt(y - 7 + slat * 4)}" width="18" height="2" rx="1" fill="#101214" opacity="0.9"/>`).join("");
    out.push(`<g transform="rotate(${fmt(deg)} ${fmt(x)} ${fmt(y)})">
        <rect x="${fmt(x - 12)}" y="${fmt(y - 10)}" width="24" height="20" rx="3" fill="#2a2f35" stroke="#121417" stroke-width="1.5"/>
        ${slats}
      </g>`);
  }
  return out.join("");
}

/** Yipranma: ince, sonuk cizikler (tohumlu, her calistirmada ayni). */
function scratches() {
  let seed = 41;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const out = [];
  for (let index = 0; index < 26; index += 1) {
    const radius = 120 + random() * 55;
    const angle = random() * Math.PI * 2;
    const [x, y] = polar(radius, angle);
    const length = 6 + random() * 14;
    const tilt = angle + (random() - 0.5) * 1.6;
    out.push(`<line x1="${fmt(x)}" y1="${fmt(y)}" x2="${fmt(x + Math.cos(tilt) * length)}" y2="${fmt(y + Math.sin(tilt) * length)}" stroke="#aeb6bd" stroke-width="${fmt(0.6 + random() * 0.8)}" stroke-linecap="round" opacity="${fmt(0.12 + random() * 0.18)}"/>`);
  }
  return out.join("");
}

/** Capraz yuzlerdeki hidrolik yuvalar (ayagin govdeye girdigi yer). */
function housings() {
  return DIAGONALS.map((angle) => {
    const [x, y] = polar(146, angle);
    const deg = (angle * 180) / Math.PI;
    return `<g transform="rotate(${fmt(deg)} ${fmt(x)} ${fmt(y)})">
        <rect x="${fmt(x - 20)}" y="${fmt(y - 16)}" width="40" height="32" rx="7" fill="url(#moduleMetal)" stroke="#121417" stroke-width="2.5"/>
        <circle cx="${fmt(x)}" cy="${fmt(y)}" r="8" fill="#b9873e" stroke="#4a3316" stroke-width="2"/>
        <circle cx="${fmt(x)}" cy="${fmt(y)}" r="3" fill="#3a2a12"/>
      </g>`;
  }).join("");
}

/** Isik yerleri: kose isiklari, modul isiklari, reaktor. Govdede sonuk, isik dokusunda beyaz. */
function lightSpots() {
  const vertex = octagon(180).map(([x, y]) => ({ x, y, r: 6 }));
  return [
    ...vertex,
    { x: C - 22, y: C - 151, r: 4 },
    { x: C - 10, y: C - 151, r: 4 },
    { x: C + 146, y: C, r: 4 },
    { x: C - 47, y: C + 146, r: 3.5 },
    { x: C + 47, y: C + 146, r: 3.5 },
    { x: C - 147, y: C - 52, r: 3.5 },
    { x: C - 147, y: C + 52, r: 3.5 }
  ];
}

function defs() {
  return `<defs>
    <linearGradient id="hull" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#5d656e"/>
      <stop offset="0.5" stop-color="#3a4047"/>
      <stop offset="1" stop-color="#1e2226"/>
    </linearGradient>
    <linearGradient id="deck" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4d555d"/>
      <stop offset="0.55" stop-color="#353b41"/>
      <stop offset="1" stop-color="#23272c"/>
    </linearGradient>
    <linearGradient id="moduleMetal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4b525a"/>
      <stop offset="1" stop-color="#262a2f"/>
    </linearGradient>
    <linearGradient id="strutMetal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#5a626a"/>
      <stop offset="1" stop-color="#2a2e33"/>
    </linearGradient>
    <radialGradient id="dish" cx="0.4" cy="0.38" r="0.7">
      <stop offset="0" stop-color="#c4ccd4"/>
      <stop offset="0.6" stop-color="#7d868f"/>
      <stop offset="1" stop-color="#3f464d"/>
    </radialGradient>
    <radialGradient id="core" cx="0.42" cy="0.4" r="0.7">
      <stop offset="0" stop-color="#454c54"/>
      <stop offset="1" stop-color="#181b1f"/>
    </radialGradient>
    <radialGradient id="lens" cx="0.4" cy="0.38" r="0.75">
      <stop offset="0" stop-color="#2f6f78"/>
      <stop offset="0.55" stop-color="#123a40"/>
      <stop offset="1" stop-color="#071518"/>
    </radialGradient>
    <radialGradient id="rivet" cx="0.35" cy="0.35" r="0.8">
      <stop offset="0" stop-color="#c3cad1"/>
      <stop offset="1" stop-color="#555c63"/>
    </radialGradient>
    <pattern id="stripes" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="16" height="16" fill="#191b1e"/>
      <rect width="7" height="16" fill="#b8862d"/>
    </pattern>
    <pattern id="padStripes" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="12" height="12" fill="#1c1e21"/>
      <rect width="5" height="12" fill="#9a7230"/>
    </pattern>
    <pattern id="hatchStripes" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <rect width="16" height="16" fill="#1a1c1f"/>
      <rect width="8" height="16" fill="#c4902f"/>
    </pattern>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="9"/>
    </filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="noise"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="table" tableValues="0 0.16"/></feComponentTransfer>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id="drop" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="2.5" dy="3.5" stdDeviation="2.5" flood-color="#000" flood-opacity="0.6"/>
    </filter>
    <linearGradient id="rimLight" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d8dee4" stop-opacity="0.55"/>
      <stop offset="0.45" stop-color="#d8dee4" stop-opacity="0"/>
      <stop offset="0.6" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.55"/>
    </linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="4"/>
    </filter>
    <filter id="bigGlow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <clipPath id="hullClip"><polygon points="${points(octagon(188))}"/></clipPath>
  </defs>`;
}

function hullSvg() {
  const seams = octagon(170).map(([x, y], index) => {
    const [ix, iy] = polar(112, Math.PI / 8 + (index * Math.PI) / 4);
    return `<line x1="${fmt(ix)}" y1="${fmt(iy)}" x2="${fmt(x)}" y2="${fmt(y)}" stroke="#16191c" stroke-width="3"/>
      <line x1="${fmt(ix + 1.5)}" y1="${fmt(iy + 1.5)}" x2="${fmt(x + 1.5)}" y2="${fmt(y + 1.5)}" stroke="#7a838c" stroke-width="1" opacity="0.35"/>`;
  }).join("");
  const trims = octagon(162).map(([x, y], index, list) => {
    if (index % 2 === 0) return "";
    const [nx, ny] = list[(index + 1) % 8];
    const mx = (x + nx) / 2;
    const my = (y + ny) / 2;
    const dx = (nx - x) * 0.22;
    const dy = (ny - y) * 0.22;
    return `<line x1="${fmt(mx - dx)}" y1="${fmt(my - dy)}" x2="${fmt(mx + dx)}" y2="${fmt(my + dy)}" stroke="#b9873e" stroke-width="3" stroke-linecap="round" opacity="0.85"/>`;
  }).join("");
  const clamps = CARDINALS.map((angle) => {
    const [x, y] = polar(80, angle);
    const deg = (angle * 180) / Math.PI + 90;
    return `<rect x="${fmt(x - 10)}" y="${fmt(y - 14)}" width="20" height="28" rx="3" transform="rotate(${fmt(deg)} ${fmt(x)} ${fmt(y)})" fill="#b9873e" stroke="#4a3316" stroke-width="2"/>`;
  }).join("");
  const ringPlates = Array.from({ length: 12 }, (_, index) => {
    const a0 = (index * Math.PI) / 6 + 0.04;
    const a1 = ((index + 1) * Math.PI) / 6 - 0.04;
    const [ox0, oy0] = polar(90, a0);
    const [ox1, oy1] = polar(90, a1);
    const [ix1, iy1] = polar(62, a1);
    const [ix0, iy0] = polar(62, a0);
    return `<path d="M${fmt(ox0)},${fmt(oy0)} A90,90 0 0 1 ${fmt(ox1)},${fmt(oy1)} L${fmt(ix1)},${fmt(iy1)} A62,62 0 0 0 ${fmt(ix0)},${fmt(iy0)} Z" fill="${index % 2 ? "#2f353b" : "#3a4148"}" stroke="#14171a" stroke-width="1.5"/>`;
  }).join("");
  const dimLights = lightSpots().map(({ x, y, r }) => `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${r}" fill="#2c6f78" stroke="#0e1c1f" stroke-width="1.5"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  ${defs()}
  <g filter="url(#soft)" opacity="0.5">
    <polygon points="${points(octagon(190).map(([x, y]) => [x + 8, y + 11]))}" fill="#000"/>
    ${DIAGONALS.map((angle) => strut(angle, true)).join("")}
  </g>
  ${DIAGONALS.map((angle) => strut(angle, false)).join("")}
  <polygon points="${points(octagon(188))}" fill="url(#hull)" stroke="#101214" stroke-width="6" stroke-linejoin="round"/>
  <polygon points="${points(octagon(184))}" fill="none" stroke="url(#rimLight)" stroke-width="3" stroke-linejoin="round"/>
  ${rivets(181, 6)}
  <polygon points="${points(octagon(170))}" fill="url(#deck)" stroke="#16191c" stroke-width="3" stroke-linejoin="round"/>
  <polygon points="${points(octagon(166))}" fill="none" stroke="#6e777f" stroke-width="1.2" opacity="0.4"/>
  ${seams}
  <polygon points="${points(octagon(140))}" fill="none" stroke="#16191c" stroke-width="2.5" stroke-linejoin="round"/>
  ${trims}
  ${vents()}
  ${scratches()}
  <g filter="url(#drop)">${housings()}${modules()}</g>
  <circle cx="${C}" cy="${C}" r="117" fill="#15171a" filter="url(#drop)"/>
  <circle cx="${C}" cy="${C}" r="113" fill="url(#stripes)"/>
  <circle cx="${C}" cy="${C}" r="113" fill="none" stroke="#101214" stroke-width="3"/>
  <circle cx="${C}" cy="${C}" r="111" fill="none" stroke="#e0c48a" stroke-width="1" opacity="0.25"/>
  <circle cx="${C}" cy="${C}" r="103" fill="#14171a"/>
  <circle cx="${C}" cy="${C}" r="97" fill="url(#core)" stroke="#0d0f11" stroke-width="2"/>
  ${ringPlates}
  ${clamps}
  <circle cx="${C}" cy="${C}" r="60" fill="#121417" stroke="#0a0b0d" stroke-width="2"/>
  <circle cx="${C}" cy="${C}" r="52" fill="#262b30" stroke="#b9873e" stroke-width="3"/>
  <circle cx="${C}" cy="${C}" r="40" fill="url(#lens)" stroke="#c9d0d7" stroke-width="2" opacity="0.98"/>
  <circle cx="${C}" cy="${C}" r="34" fill="none" stroke="#0a1f23" stroke-width="3" opacity="0.8"/>
  <path d="M${C - 22},${C - 24} A30,30 0 0 1 ${C + 12},${C - 30}" fill="none" stroke="#e6f6f8" stroke-width="4" stroke-linecap="round" opacity="0.35"/>
  <circle cx="${C - 14}" cy="${C - 16}" r="3.5" fill="#f2fbfc" opacity="0.55"/>
  <circle cx="${C + 18}" cy="${C + 20}" r="2" fill="#bfe9ee" opacity="0.3"/>
  ${dimLights}
  <g clip-path="url(#hullClip)"><rect width="${SIZE}" height="${SIZE}" fill="#808080" filter="url(#grain)"/></g>
</svg>`;
}

function lightsSvg() {
  const spots = lightSpots().map(({ x, y, r }) => `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r * 1.9)}" fill="#fff" filter="url(#glow)" opacity="0.85"/>
      <circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(r * 0.8)}" fill="#fff"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  ${defs()}
  <radialGradient id="reactor" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#fff" stop-opacity="1"/>
    <stop offset="0.45" stop-color="#fff" stop-opacity="0.75"/>
    <stop offset="1" stop-color="#fff" stop-opacity="0"/>
  </radialGradient>
  <circle cx="${C}" cy="${C}" r="74" fill="url(#reactor)" opacity="0.55" filter="url(#bigGlow)"/>
  <circle cx="${C}" cy="${C}" r="36" fill="url(#reactor)"/>
  <circle cx="${C}" cy="${C}" r="57" fill="none" stroke="#fff" stroke-width="3" opacity="0.6" filter="url(#glow)"/>
  ${spots}
</svg>`;
}

function findBrowser() {
  return [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium"
  ].filter(Boolean).find((path) => existsSync(path));
}

function render(browser, svg, out) {
  const work = mkdtempSync(join(tmpdir(), "base-art-"));
  try {
    const page = join(work, "page.html");
    writeFileSync(page, `<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`);
    const result = spawnSync(browser, [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--default-background-color=00000000",
      `--user-data-dir=${join(work, "profile")}`,
      `--window-size=${SIZE},${SIZE}`,
      `--screenshot=${out}`,
      pathToFileURL(page).href
    ], { stdio: "inherit" });
    if (result.status !== 0 || !existsSync(out)) throw new Error(`cizim basarisiz: ${out}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const sourceDir = join(root, "assets-src/base");
const outDir = join(root, "apps/web/public/images/base");
mkdirSync(sourceDir, { recursive: true });
mkdirSync(outDir, { recursive: true });
const hull = hullSvg();
const lights = lightsSvg();
writeFileSync(join(sourceDir, "player-base.svg"), hull);
writeFileSync(join(sourceDir, "player-base-lights.svg"), lights);
const browser = findBrowser();
if (!browser) {
  console.error("Chrome/Edge bulunamadi; CHROME_PATH verin. SVG'ler yazildi:", sourceDir);
  process.exit(1);
}
render(browser, hull, join(outDir, "player-base.png"));
render(browser, lights, join(outDir, "player-base-lights.png"));
console.log(`yazildi: ${outDir}`);

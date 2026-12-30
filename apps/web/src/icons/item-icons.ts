/**
 * Esya ve kart simgeleri (sahibin istegi, 2026-12-28: "her sey icin o kadar
 * benzersiz simgeler koyacagiz ki, bu kucuk panel ile her seyi anlatacagiz").
 *
 * Dil: buyuk sekil neyin etkilendigini, sag ustteki kucuk isaret ne zaman ya
 * da nasil calistigini soyluyor (kurukafa: oldurunce, kar: sogukken, alev:
 * sicakken, para: altin). Renk ailesi `IconFamily`. Her katalog kaleminin
 * kendi cizimi var; esitlik `tests/icons.test.mjs` ile yasak.
 *
 * Cizim 48x48. Siniflar: f govde dolgusu, s govde cizgisi, A vurgu dolgusu,
 * a vurgu cizgisi, k koyu kesik, h koyu dolgu (style: `icons.css`).
 */
import { at, c, p, type IconDrawing, type IconFamily } from "./draw";


// ------------------------------------------------------------------ kucuk isaretler
const KAR = p("a", "M9 1v16M2 5l14 8M16 5L2 13");
const KAFA = `${p("A", "M9 1c5 0 8 3 8 7 0 3-1 4-3 5v4H4v-4C2 12 1 11 1 8c0-4 3-7 8-7z")}${c("h", 6, 8, 1.8)}${c("h", 12, 8, 1.8)}`;
const PARA = `${c("A", 9, 9, 8)}${p("k", "M9 4.500v9")}`;
const YUKARI = p("a", "M9 17V2M2.500 8.500L9 2l6.500 6.500");
const ASAGI = p("a", "M9 1v15M2.500 9.500L9 16l6.500-6.500");
const ARTI = p("a", "M9 1.500v15M1.500 9h15");
const ALEV = p("A", "M9 0c5 5 7 8 7 11a7 7 0 0 1-14 0c0-3 2-5 3-7l2 3c0-3 1-5 2-7z");
const SIMSEK = p("A", "M12 0L2 10h6l-2 8L16 7h-6z");
const SAAT = `${c("a", 9, 9, 7.5)}${p("a", "M9 5v4.500l3 2")}`;
const HEDEF = `${c("a", 9, 9, 5)}${p("a", "M9 0v4M9 14v4M0 9h4M14 9h4")}`;
const KALKAN = p("A", "M9 0l8 3v6c0 5-3 7-8 9-5-2-8-4-8-9V3z");
const HIZ = p("a", "M1 2l7 7-7 7M9 2l7 7-7 7");
const DONGU = p("a", "M15 6A7 7 0 1 0 16 11M16 1v5.500h-5.500");
const GOZ = `${p("a", "M0 9c3-5 6-6 9-6s6 1 9 6c-3 5-6 6-9 6s-6-1-9-6z")}${c("A", 9, 9, 2.6)}`;
const KANAT = p("A", "M0 5c6-4 12-4 18-3-1 7-6 12-13 12l3-4-6 1 3-4z");
const DAMLA = p("A", "M9 0c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z");
const YILDIZ = p("A", "M9 0l2.600 6 6.400.600-4.800 4.300 1.400 6.300L9 14l-5.600 3.200 1.400-6.300L0 6.600 6.400 6z");

const PATLA = p("A", "M9 0l2 5 5-2-2 5 4 3-5 1v6l-4-4-4 4v-6l-5-1 4-3-2-5 5 2z");

const BES = p("a", "M14 2H5v6c6-2 9 0 9 4 0 5-6 6-10 3");

const GEZEGEN = `${c("A", 9, 9, 5)}<ellipse class="a" cx="9" cy="9" rx="9" ry="3" transform="rotate(-20 9 9)"/>`;
const ANAHTAR = p("A", "M13 0a6 6 0 0 0-6 7l-7 7 4 4 7-7a6 6 0 0 0 7-7l-4 3-3-3 3-4z");

const KULE_KUCUK = p("A", "M2 1h4v3h2V1h3v3h2V1h4v7l-2 2 1 8H3l1-8-2-2z");

// ------------------------------------------------------------------ buyuk govdeler
const KULE = p("f", "M4 13h6v5h5v-5h6v5h5v-5h6v11l-4 4 2 17H6l2-17-4-4z");
const NAMLU = p("f", "M3 21h9v20H3zM12 26h18v10H12zM31 23h6v16h-6z");
const MERMI = `${p("f", "M9 24c0-6 4-10 8-13 4 3 8 7 8 13v20H9z")}${p("k", "M9 36h16")}`;
const UCAN = `${p("f", "M8 26h13c7 0 12 3 15 7-3 4-8 7-15 7H8z")}${p("k", "M15 26v14")}`;
const SARJOR = `${p("f", "M6 13h15l4 27-14 4z")}${p("k", "M10 20h11M11 27h11M13 34h10")}`;
const SIPER = p("f", "M18 12l14 5v10c0 9-6 14-14 18C10 41 4 36 4 27V17z");
const TERMO = `${p("s", "M13 28V16a5 5 0 0 1 10 0v12a8 8 0 1 1-10 0z")}${c("A", 18, 35, 4)}`;
const RADYATOR = `${p("f", "M4 18h5v25H4zM12 18h5v25h-5zM20 18h5v25h-5zM28 18h5v25h-5z")}${p("s", "M2 23h33M2 38h33")}`;
const FAN = `${c("s", 19, 29, 15)}${p("f", "M19 27c-6-2-7-8-3-11 6 0 7 6 3 11zM21 30c5-4 12-1 11 4-4 4-9 1-11-4zM17 31c1 6-4 10-9 7-2-5 4-8 9-7z")}`;
const ISCI = `${p("f", "M5 33c0-10 5-17 13-17s13 7 13 17z")}${p("s", "M2 38h32")}${p("k", "M18 16v10")}`;
const SANDIK = `${p("f", "M4 26c0-7 4-11 9-11h11c5 0 9 4 9 11zM4 29h29v14H4z")}${p("A", "M15 26h7v9h-7z")}`;
const DUVAR = p("f", "M3 16h13v8H3zM19 16h13v8H19zM3 27h6v8H3zM12 27h12v8H12zM27 27h5v8h-5zM3 38h13v7H3zM19 38h13v7H19z");
const NEXUS = `${p("f", "M18 11l12 11-12 23L6 22z")}${p("k", "M6 22h24M14 22l4 21 4-21")}`;
const DUSMAN = `${p("f", "M18 14c8 0 13 5 13 12 0 4-2 7-5 9v9H10v-9c-3-2-5-5-5-9 0-7 5-12 13-12z")}${c("h", 13, 27, 3)}${c("h", 23, 27, 3)}`;
const DURBUN = `${c("s", 17, 30, 13)}${p("s", "M17 12v9M17 39v7M1 30h7M26 30h8")}${c("f", 17, 30, 4)}`;
const INFILAK = p("f", "M18 11l4 10 10-4-5 10 8 6-10 1 1 11-8-7-8 7 1-11-10-1 8-6-5-10 10 4z");
const BUZ = p("s", "M18 13v32M4 21l28 16M32 21L4 37M13 15l5 5 5-5M13 43l5-5 5 5");
const PIL = `${p("f", "M3 18h26v23H3zM29 24h5v11h-5z")}${p("k", "M10 24v11M16 24v11M22 24v11")}`;
const FABRIKA = `${p("f", "M3 44V25l10 6v-6l10 6V14h7l4 30z")}${p("k", "M9 37h5M18 37h5")}`;
const DEFTER = `${p("f", "M4 14h26v30H4z")}${p("k", "M11 14v30M16 22h10M16 29h10M16 36h7")}`;
const TAMIR = p("f", "M26 12a10 10 0 0 0-9 13L4 38l6 6 13-13a10 10 0 0 0 12-11l-6 4-5-5 5-6z");

const KASA = `${p("f", "M4 14h29v30H4z")}${c("h", 18, 29, 8)}${p("a", "M18 23v12M12 29h12")}`;

const make = (family: IconFamily, body: string): IconDrawing => ({ family, body });

export const itemIcons: Readonly<Record<string, IconDrawing>> = {
  // ---------------------------------------------------------------- esyalar
  "madenci-eldiveni": make("ganimet", p("f", "M8 44V28l-5-7 4-4 6 6V10h5v10h2V8h5v12h2v-9h5v11h2v-6h4v17l-6 11z") + p("k", "M10 37h20")),
  "seri-cephane-hatti": make("mermi", p("f", "M5 25c0-5 2-8 5-11 3 3 5 6 5 11v5H5zM19 25c0-5 2-8 5-11 3 3 5 6 5 11v5H19z") + p("s", "M2 36h34") + c("s", 8, 42, 3) + c("s", 19, 42, 3) + c("s", 30, 42, 3) + at(HIZ, 30, 3)),
  "isci-botlari": make("ganimet", p("f", "M8 10h13v18l14 6v9H8z") + p("k", "M8 37h27M13 17h8") + p("a", "M27 13h14M30 21h13M34 5h9")),
  "nisangah": make("nisan", p("f", "M6 35h36v7H6z") + p("s", "M12 35V20M36 35V20") + p("f", "M20 35l4-16 4 16z") + c("a", 24, 10, 5)),
  "hafif-muhimmat": make("mermi", UCAN + p("A", "M2 17C10 6 22 5 32 9c-3 8-12 12-22 11z") + p("k", "M10 16c6-3 11-4 17-4")),
  "isi-emici": make("buz", p("f", "M4 27h40v16H4z") + p("k", "M11 33h26M11 38h26") + p("a", "M12 4v15M7 14l5 5 5-5M36 4v15M31 14l5 5 5-5M24 8v11M20 15l4 4 4-4")),
  "yanki-odasi": make("bosluk", c("f", 24, 24, 5) + p("s", "M14 14a14 14 0 0 0 0 20M34 14a14 14 0 0 1 0 20") + p("a", "M7 7a24 24 0 0 0 0 34M41 7a24 24 0 0 1 0 34")),
  "uzun-fitil": make("ates", c("f", 16, 32, 12) + p("s", "M24 23l4-5c4-5 8 2 11-3") + at(PATLA, 30, 1)),
  "agir-metabolizma": make("bosluk", p("f", "M9 4h30v6L28 24l11 14v6H9v-6l11-14L9 10z") + p("k", "M15 10h18M24 24v8") + p("A", "M17 40c2-5 12-5 14 0z")),
  "kalici-iz": make("bosluk", p("f", "M14 4c5 0 7 5 6 11l-2 8H9L7 14C6 8 9 4 14 4zM10 27h8c1 5-1 8-4 8s-5-3-4-8zM34 14c5 0 7 5 6 11l-2 8h-9l-2-9c-1-6 2-10 7-10zM30 37h8c1 5-1 8-4 8s-5-3-4-8z")),
  "buz-cekirdegi": make("buz", p("f", "M24 3l18 10v22L24 45 6 35V13z") + p("k", "M24 13v22M14.500 18.500l19 11M33.500 18.500l-19 11")),
  "zirh-plakasi": make("zirh", p("f", "M6 8h36v32H6z") + c("h", 13, 15, 2.5) + c("h", 35, 15, 2.5) + c("h", 13, 33, 2.5) + c("h", 35, 33, 2.5) + p("a", "M24 15v18M15 24h18")),
  "celik-dokum": make("zirh", p("f", "M4 6h24l-4 14H8z") + p("A", "M26 12h12v13h-5V17h-8z") + p("f", "M22 31h22v12H18z") + p("k", "M24 37h14")),
  "tampon-katman": make("zirh", p("f", "M4 5h9v38H4zM35 5h9v38h-9z") + p("a", "M13 12l11 5 11-5M13 23l11 5 11-5M13 34l11 5 11-5")),
  "verim-hatti": make("mermi", FABRIKA + at(YUKARI, 29, 1) + at(YUKARI, 13, 0)),
  "hedef-kilidi": make("nisan", c("s", 24, 24, 19) + p("f", "M14 22h20v14H14z") + p("a", "M18 22v-4a6 6 0 0 1 12 0v4") + p("k", "M24 27v5")),
  "avci-protokolu": make("nisan", p("f", "M24 6c-3 5-8 6-14 5l3 12c1 9 5 15 11 20 6-5 10-11 11-20l3-12c-6 1-11 0-14-5z") + p("h", "M14 21l7 3-5 3zM34 21l-7 3 5 3z") + p("a", "M20 34l4 3 4-3")),
  "nobetci-protokolu": make("nisan", p("f", "M16 6h16l4 14H12zM18 23h12l4 21H14z") + p("A", "M19 11h10v5H19z") + p("a", "M2 13h7M39 13h7M4 5l5 3M44 5l-5 3")),
  "enkaz-alani": make("zirh", p("f", "M4 43l6-14 8 4 4-13 9 8 4-5 9 20z") + p("k", "M10 43l5-6M25 43l3-9") + p("a", "M9 20v-9M24 13V5M38 16v-8")),
  "kristal-rafinerisi": make("sok", p("f", "M10 20h22v23H10z") + p("s", "M32 27h9v16M5 43h40") + p("A", "M21 3l7 8-7 8-7-8z") + p("k", "M16 28h10M16 35h10")),
  "dusuk-guc-modu": make("sok", PIL + p("A", "M46 9a9 9 0 1 1-10-8 7.500 7.500 0 0 0 10 8z")),
  "ganimet-avcisi": make("ganimet", DUSMAN + at(p("A", "M2 18V8c0-4 2-6 4-8 2 2 4 4 4 8v10zM12 18V8c0-3 1-5 3-7 2 2 3 4 3 7v10z"), 29, 2)),
  "koni-yayici": make("bosluk", p("f", "M3 18h10v12H3z") + p("s", "M13 20L43 6v36L13 28z") + p("a", "M24 17c3 5 3 9 0 14M33 12c5 8 5 16 0 24")),
  "yorunge-rulmani": make("nisan", c("s", 24, 24, 19) + c("s", 24, 24, 8) + c("f", 24, 10.5, 4) + c("f", 37.5, 24, 4) + c("f", 24, 37.5, 4) + c("f", 10.5, 24, 4) + c("A", 24, 24, 3)),
  "ikmal-hatti": make("mermi", p("f", "M3 16h22v18H3zM27 22h10l7 7v5H27z") + c("s", 12, 38, 4) + c("s", 36, 38, 4) + p("k", "M8 25h12") + p("a", "M4 8h14M8 3h8")),
  "delici-uc": make("ates", p("f", "M14 4h20l-3 10H17zM17 17h14l-3 10h-8zM20 30h8l-4 15z") + p("k", "M16 11l14-4M19 24l9-4")),
  "buz-serpintisi": make("buz", p("f", "M4 6h16v9l-4 5H8l-4-5z") + p("a", "M20 25v9M15.500 27l9 5M24.500 27l-9 5M34 10v9M29.500 12l9 5M38.500 12l-9 5M36 32v10M31 34.500l10 5M41 34.500l-10 5")),
  "tahliye-valfi": make("sok", c("s", 24, 14, 9) + p("a", "M24 5v18M15 14h18") + p("f", "M20 24h8v6h15v12H5V30h15z") + p("k", "M12 36h24")),
  "sogutma-sivisi": make("buz", p("f", "M24 3c9 12 15 19 15 27a15 15 0 0 1-30 0c0-8 6-15 15-27z") + p("k", "M24 20v18M16.500 24.500l15 9M31.500 24.500l-15 9")),
  "dokme-radyator": make("buz", RADYATOR + at(ALEV, 9, -2) + p("a", "M41 12v28M37 36l4 5 4-5")),
  "buhar-tahliyesi": make("buz", p("f", "M8 28h24v16H8zM14 20h12v8H14z") + p("k", "M14 36h12") + p("a", "M14 14c-4-4 3-6 0-11M23 14c-4-4 3-6 0-11") + at(KAFA, 30, 6)),
  "peltier-plakasi": make("buz", p("f", "M7 33h34v7H7z") + p("s", "M11 33V23M17.500 33V23M24 33V23M30.500 33V23M37 33V23") + p("a", "M24 4v13M18.400 7.200l11.200 6.600M29.600 7.200l-11.200 6.600")),
  "fren-sogutucusu": make("buz", c("f", 21, 27, 17) + c("h", 21, 27, 6) + p("k", "M21 14v3M21 37v3M8 27h3M31 27h3M12 18l2 2M30 36l-2-2M12 36l2-2") + p("A", "M32 6h13v16l-7 4-6-6z")),
  "emniyet-ventili": make("buz", p("f", "M14 25h16v19H14zM10 18h24v7H10z") + p("s", "M22 18V9") + p("f", "M16 4h12v6H16z") + p("a", "M37 14l8-5M38 22h8M37 30l8 5")),
  "kriyo-sok-kartusu": make("buz", p("f", "M13 18h18v25H13zM16 8h12l3 10H13z") + p("k", "M22 22v14M16 25.500l12 7M28 25.500l-12 7") + at(KAFA, 30, 1)),
  "takip-ritmi": make("buz", p("s", "M2 30h8l4-14 7 25 6-19 4 8h14") + c("A", 21, 41, 3) + at(HEDEF, 28, 1)),
  "isi-koprusu": make("isi", p("f", "M3 22h12v20H3zM33 22h12v20H33z") + p("s", "M9 22C9 8 39 8 39 22") + p("a", "M18 32h12M26 28l4 4-4 4")),
  "termal-sok-halkasi": make("isi", c("s", 24, 24, 19) + p("f", "M24 9c6 7 10 11 10 17a10 10 0 0 1-20 0c0-5 3-7 5-10l3 5c0-5 1-8 2-12z") + p("a", "M24 1v3M24 44v3M1 24h3M44 24h3")),
  "yeniden-atesleme-bobini": make("sok", p("s", "M8 40V12M32 40V12M8 15c8 4 16-4 24 0M8 23c8 4 16-4 24 0M8 31c8 4 16-4 24 0") + p("f", "M4 40h32v5H4z") + at(DONGU, 30, 0)),
  "kaynak-makinesi": make("can", p("f", "M3 22h24v20H3z") + p("k", "M9 29h12M9 35h7") + p("s", "M27 30c8 0 3-12 11-12") + p("A", "M39 3l2 6 6-1-4 5 4 5-6-1-2 6-2-6-6 1 4-5-4-5 6 1z")),
  "rezonans-odasi": make("buz", p("f", "M17 17h14v14H17z") + p("a", "M24 13V3M24 35v10M13 24H3M35 24h10") + p("s", "M9 15V9h6M33 9h6v6M39 33v6h-6M15 39H9v-6")),
  "asiri-surucu": make("isi", p("s", "M5 36a19 19 0 1 1 38 0") + p("a", "M24 34L38 17") + c("f", 24, 35, 5) + p("A", "M37 21l6-2v10z") + p("s", "M10 25l4 2M24 17v4")),
  "jiroskop": make("nisan", c("s", 24, 24, 19) + '<ellipse class="a" cx="24" cy="24" rx="7" ry="19"/><ellipse class="s" cx="24" cy="24" rx="19" ry="7"/>' + c("f", 24, 24, 6)),
  "nisan-durbunu": make("nisan", p("f", "M4 17h9v14H4zM15 19h18v10H15zM35 14h9v20h-9z") + p("s", "M20 19v-7h8v7M18 29v10M30 29v10M12 41h24")),
  "hareket-ongorucu": make("nisan", c("f", 11, 35, 7) + p("s", "M18 28l5-5M27 19l4-4") + c("a", 38, 9, 7) + p("a", "M28 34h15M37 28l6 6-6 6")),
  "termal-kilif": make("nisan", NAMLU + p("a", "M15 20v22M21 20v22M27 20v22") + at(KAR, 14, -1)),
  "genlesme-odasi": make("mermi", p("f", "M3 18h9v12H3zM12 11h18v26H12zM30 18h7v12h-7z") + p("k", "M18 18v12M24 18v12") + p("a", "M40 16l6-4M41 24h6M40 32l6 4")),
  "hafif-cekirdek": make("mermi", '<ellipse class="s" cx="24" cy="24" rx="20" ry="8" transform="rotate(45 24 24)"/><ellipse class="s" cx="24" cy="24" rx="20" ry="8" transform="rotate(-45 24 24)"/>' + c("A", 24, 24, 5)),
  "irtifa-olcer": make("nisan", c("s", 17, 29, 15) + p("a", "M17 29l7-8") + c("f", 17, 29, 3.5) + p("s", "M17 17v3M5 29h3M29 29h-3") + at(KANAT, 28, 1)),
  "sessiz-mevzi": make("mermi", p("f", "M14 14h16v26H14z") + p("k", "M14 22h16M14 31h16") + p("s", "M22 14V4") + p("a", "M4 10l6 6M10 10l-6 6M37 10l6 6M43 10l-6 6")),
  "gauss-bobini": make("mermi", p("s", "M3 24h42") + p("f", "M7 12h6v24H7zM18 12h6v24h-6zM29 12h6v24h-6z") + p("A", "M37 18l9 6-9 6z")),
  "darphane-modulu": make("ganimet", p("f", "M12 4h24v9H12zM18 13h12v9H18z") + '<ellipse class="A" cx="24" cy="31" rx="14" ry="6"/>' + p("s", "M10 32v5c0 4 6 7 14 7s14-3 14-7v-5")),
  "dusurme-primi": make("ganimet", p("f", "M3 9l16 6 6-9 6 9 14-6-9 15-11-3-11 3z") + p("a", "M14 29l5 6M31 29l-4 6") + c("A", 23, 40, 6)),
  "ders-defteri": make("ganimet", DEFTER + at(YILDIZ, 29, 1)),
  "savas-tazminati": make("ganimet", p("s", "M6 6l24 24M30 6L6 30") + p("f", "M2 28l6 6-4 5-6-6zM34 28l-6 6 4 5 6-6z") + c("A", 36, 38, 8) + p("k", "M36 34v8")),
  "toplu-imha-primi": make("ganimet", c("f", 10, 13, 7) + c("f", 24, 10, 7) + c("f", 38, 13, 7) + p("k", "M7 13h6M21 10h6M35 13h6") + p("a", "M10 24l9 7M24 21v8M38 24l-9 7") + c("A", 24, 39, 7)),
  "artik-enerji-toplayici": make("ganimet", p("f", "M8 22h26l-4 21H12z") + p("k", "M13 30h16") + p("a", "M4 17c6-6 10 4 17-2s11 3 17-2") + at(SIMSEK, 13, -2) + c("A", 40, 38, 5)),
  "ates-hatti-primi": make("ganimet", p("f", "M18 8c9 10 13 15 13 23a13 13 0 0 1-26 0c0-6 3-9 6-12l4 6c0-7 1-12 3-17z") + c("A", 37, 36, 8) + p("k", "M37 32v8")),
  "soguk-av-kaydi": make("ganimet", DEFTER + at(KAR, 29, 2) + c("A", 37, 37, 6)),
  "ikmal-senedi": make("ganimet", p("f", "M6 4h24l8 8v32H6z") + p("k", "M13 14h12M13 22h18M13 30h11") + c("A", 34, 36, 8) + p("k", "M30 36l3 3 5-6")),
  "uzak-menzil-primi": make("ganimet", p("s", "M4 42a34 34 0 0 1 34-34") + p("a", "M14 42a24 24 0 0 1 24-24") + c("f", 38, 42, 5) + c("A", 11, 12, 8) + p("k", "M11 8v8")),
  "acil-sogutma-pompasi": make("buz", p("f", "M10 22h22v21H10z") + p("s", "M21 22V9M12 9h18M32 32h9V22") + p("k", "M21 27v11M15 32.500h12") + c("A", 41, 15, 4)),
  "kriyo-kovan": make("buz", p("f", "M8 16h15v28H8z") + p("s", "M5 44h21") + p("a", "M8 10c0-9 15-9 15 0") + p("k", "M15.500 22v14M10 25.500l11 7M21 25.500l-11 7") + at(ASAGI, 29, 8)),
  "teleskopik-namlu": make("nisan", p("f", "M3 14h14v20H3zM18 17h12v14H18zM31 20h9v8h-9z") + p("a", "M8 42h34M37 37l5 5-5 5")),
  "atis-haritasi": make("nisan", p("f", "M3 10l13-5 15 5 14-5v33l-14 5-15-5-13 5z") + p("k", "M16 6v31M31 11v31") + p("a", "M21 19l6 6M27 19l-6 6")),
  "gozcu-diregi": make("nisan", p("s", "M24 24v21M15 45h18M24 34l-7 11M24 34l7 11") + p("f", "M14 12h20v12H14z") + p("k", "M19 18h10") + p("a", "M9 10a16 16 0 0 0 0 16M39 10a16 16 0 0 1 0 16")),
  "av-kayit-defteri": make("nisan", DEFTER + at(KAFA, 29, 1)),
  "erim-pompasi": make("nisan", p("f", "M8 20h16v24H8z") + p("s", "M16 20V8M8 8h16") + p("a", "M30 38h14M38 32l6 6-6 6M30 22h14M38 16l6 6-6 6") + p("k", "M8 32h16")),
  "kinetik-uzatici": make("nisan", p("f", "M3 18h11c5 0 9 3 11 6-2 3-6 6-11 6H3z") + p("s", "M29 13v22M35 13v22") + p("a", "M40 24h7M3 10h12M3 38h12")),
  "tork-radyatoru": make("buz", p("f", "M12 22h4v20h-4zM19 22h4v20h-4zM26 22h4v20h-4z") + p("s", "M9 27h24M9 37h24") + p("a", "M6 18A18 18 0 0 1 37 14M38 5v10H28")),
  "uzatma-halkasi": make("nisan", '<ellipse class="s" cx="12" cy="24" rx="7" ry="17"/><ellipse class="s" cx="24" cy="24" rx="7" ry="17"/>' + p("a", "M33 24h12M39 17l7 7-7 7")),
  "uzun-erim-optigi": make("nisan", '<ellipse class="f" cx="10" cy="24" rx="6" ry="17"/><ellipse class="f" cx="31" cy="24" rx="4" ry="11"/>' + p("a", "M10 7l21 6h14M10 41l21-6h14")),
  "yuk-dagitici-kiris": make("zirh", p("f", "M2 15h44v8H2z") + p("s", "M9 23v20M39 23v20M9 41l15-18 15 18") + p("a", "M24 2v9M19 7l5 5 5-5")),
  "oz-onarim-cekirdegi": make("can", p("f", "M24 6l15 9v18l-15 9-15-9V15z") + p("k", "M24 16v16M16 24h16") + p("a", "M4 14c1-4 3-7 6-9M44 34c-1 4-3 7-6 9")),
  "percinli-kaplama": make("zirh", p("f", "M5 6h38v16H5zM5 26h38v16H5z") + c("h", 11, 14, 2.5) + c("h", 24, 14, 2.5) + c("h", 37, 14, 2.5) + c("h", 11, 34, 2.5) + c("h", 24, 34, 2.5) + c("h", 37, 34, 2.5)),
  "agir-plaka": make("zirh", p("f", "M12 13h24l8 30H4z") + p("s", "M17 13a7 7 0 1 1 14 0") + p("a", "M17 25h14M15 34h18")),
  "kompozit-govde": make("zirh", p("f", "M24 3l21 10-21 10L3 13z") + p("s", "M3 23l21 10 21-10") + p("a", "M3 33l21 10 21-10")),
  "reaktif-zirh": make("zirh", p("f", "M24 4l16 5v13c0 11-7 18-16 22C15 40 8 33 8 22V9z") + p("k", "M26 9l-5 9 6 4-6 9 3 5") + p("a", "M33 27v-9M29.500 21.500L33 18l3.500 3.500")),
  "kutle-telemetresi": make("nisan", p("f", "M8 20h20l6 24H2z") + p("s", "M12 20a6 6 0 1 1 12 0") + p("k", "M12 33h12") + p("a", "M32 14a10 10 0 0 1 10 10M32 5a19 19 0 0 1 14 14")),
  "bitirici-uc": make("ates", p("f", "M35 4l8 1 1 8-22 22-9-9z") + p("s", "M8 26l14 14M15 33L6 42") + p("k", "M38 10L20 28") + p("a", "M4 6h12M4 13h7")),
  "av-hatirasi": make("ganimet", p("f", "M24 5c10 0 16 7 16 15 0 5-2 9-6 11v7H14v-7c-4-2-6-6-6-11C8 12 14 5 24 5z") + c("h", 17.5, 21, 4) + c("h", 30.5, 21, 4) + p("a", "M15 43v-5M21 43v-5M27 43v-5M33 43v-5")),
  "yalniz-yuva": make("ates", p("s", "M5 5h38v38H5z") + p("f", "M16 16h16v16H16z") + p("a", "M12 12l-3-3M36 12l3-3M12 36l-3 3M36 36l3 3")),
  "buz-ignesi": make("buz", p("f", "M41 5L23 29l-5-5z") + p("s", "M18 30L7 41") + p("a", "M8 12h12M14 6v12M9.800 7.800l8.400 8.400M18.200 7.800l-8.400 8.400")),
  "tasan-guc": make("ates", p("f", "M4 16h22v20c0 5-4 8-11 8S4 41 4 36z") + p("k", "M10 25v11M15 25v11") + p("a", "M3 10c6-6 10 3 16-2s14-1 18 6v14M31 23l6 6 6-6") + c("A", 37, 39, 5)),
  "koc-basi": make("ates", p("f", "M22 14h20v20H22z") + p("s", "M22 17C5 9 1 24 9 28s12-6 6-9M22 31c-9 9-2 15 4 12") + p("a", "M46 12v24") + c("h", 34, 21, 2.5)),
  "yedek-sarjor": make("mermi", p("f", "M9 6h16l4 30-15 4z") + p("k", "M14 14h10M15 21h10M16 28h10") + p("a", "M33 10c6 3 9 8 9 14s-2 10-6 13M33 17V9h8")),
  "soguk-hazne": make("buz", p("f", "M5 10h28v28H5z") + p("k", "M12 17h14v14H12z") + p("a", "M19 19v10M14.500 21.500l9 5M23.500 21.500l-9 5") + p("s", "M39 14v20M45 18v12")),
  "rolanti-fani": make("buz", FAN + p("a", "M35 4h9l-9 10h9")),
  "kilit-mercegi": make("nisan", c("s", 19, 19, 15) + p("f", "M29 33l4-4 12 12-4 4z") + p("A", "M12 19h14v9H12z") + p("a", "M15 19v-3a4 4 0 0 1 8 0v3")),
  "dikenli-zirh": make("zirh", p("f", "M24 11l11 4v9c0 8-5 12-11 15-6-3-11-7-11-15v-9z") + p("A", "M24 1l3.500 7h-7zM3 14l8 1-4 6zM45 14l-8 1 4 6zM5 36l8-3 1 6zM43 36l-8-3-1 6z")),
  "son-kale": make("zirh", p("f", "M5 44V18h7v6h7V8h10v16h7v-6h7v26z") + p("h", "M19 44v-9a5 5 0 0 1 10 0v9z") + p("a", "M24 8V1M24 2h8")),
  "zirhli-govde": make("zirh", p("f", "M14 5l10 5 10-5 9 9-5 8v21H10V22l-5-8z") + p("k", "M24 10v33M10 30h28") + p("a", "M15 19l4 4M33 19l-4 4")),
  "takinti": make("nisan", p("s", "M24 24m-3 0a3 3 0 1 1 6 0 7 7 0 1 1-14 0 11 11 0 1 1 22 0 15 15 0 1 1-30 0") + c("A", 24, 24, 4) + p("a", "M41 5l-5 6M44 13l-7 2")),
  "atis-kontrol-birimi": make("nisan", p("f", "M9 9h30v30H9z") + c("h", 24, 24, 9) + p("a", "M24 17v14M17 24h14") + p("s", "M16 9V3M24 9V3M32 9V3M16 45v-6M24 45v-6M32 45v-6")),
  "derin-dondurma": make("buz", p("f", "M4 10h40v34H4z") + p("h", "M14 20h20v24H14z") + p("a", "M24 24v14M18 27.500l12 7M30 27.500l-12 7") + p("s", "M10 10V4M24 10V3M38 10V4")),
  "sogutma-kanali": make("buz", p("s", "M4 10h24v12H14v12h30") + p("a", "M37 27l7 7-7 7") + c("f", 5, 10, 4) + p("a", "M39 3v14M33 6.500l12 7M45 6.500l-12 7")),
  "cifte-namlu": make("ates", p("f", "M4 7h7v34H4zM11 9h17v7H11zM11 20.500h17v7H11zM11 32h17v7H11z") + p("A", "M32 9.500h6l6 3-6 3h-6zM32 21h6l6 3-6 3h-6zM32 32.500h6l6 3-6 3h-6z")),
  "dehset-zirhi": make("zirh", p("f", "M24 4l17 6v13c0 11-7 17-17 21C14 40 7 34 7 23V10z") + p("h", "M13 17l9 4-6 5zM35 17l-9 4 6 5z") + p("a", "M15 33l4-3 5 3 5-3 4 3")),
  "hassas-tetik": make("ates", p("f", "M4 8h38v11H25l-4 6H11L8 42H3z") + p("a", "M26 24c5 3 6 8 2 13") + p("k", "M12 13h20") + at(YILDIZ, 28, 27)),
  "sans-mercegi": make("ates", c("s", 20, 20, 14) + p("f", "M30 32l4-4 10 10-5 5z") + p("A", "M20 10l2.900 6.300 6.800.8-5 4.700 1.300 6.800-6-3.400-6 3.400 1.300-6.800-5-4.700 6.800-.8z")),
  "agir-cekirdek": make("ates", c("f", 24, 25, 17) + p("k", "M12 25h24") + p("A", "M24 12l3 7 8 .500-6 5 2 8-7-4-7 4 2-8-6-5 8-.500z")),
  "infilak-basligi": make("ates", p("f", "M14 24c0-9 5-15 10-20 5 5 10 11 10 20v6H14z") + p("k", "M14 24h20") + p("a", "M10 35L3 42M24 34v12M38 35l7 7M7 28H1M41 28h6")),
  "lazer-telemetre": make("nisan", p("f", "M3 17h16v14H3z") + p("a", "M19 24h16") + p("s", "M23 14v4M29 14v4M35 14v4") + p("A", "M41 14l2 7 5 3-5 3-2 7-2-7-5-3 5-3z")),
  "sabir-yayi": make("ates", p("s", "M24 44l-9-4 18-6-18-6 18-6-18-6 9-3") + p("f", "M10 42h28v4H10z") + p("A", "M24 0l3 5 5 1-4 4 1 5-5-3-5 3 1-5-4-4 5-1z")),
  "savurma-mili": make("ates", c("f", 24, 24, 7) + p("s", "M24 17V4M30 28l11 7M18 28L7 35") + p("a", "M31 6a19 19 0 0 1 12 15M38 42a19 19 0 0 1-28 0M5 21A19 19 0 0 1 17 6")),
  "avci-dislisi": make("ates", p("f", "M20 6h8l1 6 5 2 5-4 5 6-4 5 1 5 6 2-2 7-6 0-4 4 1 6-7 3-4-5h-5l-4 5-7-3 1-6-3-4-6-1-1-7 5-2 1-5-3-5 5-6 5 4 5-2z") + p("h", "M24 17l8 7-8 9-8-9z")),
  "tungsten-cekirdek": make("ates", p("f", "M3 17h22c9 0 16 3 20 7-4 4-11 7-20 7H3z") + p("h", "M9 21h18c5 0 8 1 11 3-3 2-6 3-11 3H9z") + p("a", "M3 9h20M3 39h20")),
  "patlayici-uc": make("ates", MERMI + at(PATLA, 28, 0) + at(BES, 29, 24)),
  "sarapnel-kilifi": make("ates", p("f", "M18 18h12v14H18z") + p("A", "M24 1l4 9h-8zM24 47l4-9h-8zM1 24l10-4v8zM47 24l-10-4v8zM7 6l9 5-5 5zM41 6l-9 5 5 5zM7 42l9-5-5-5zM41 42l-9-5 5-5z")),
  "geri-tepme": make("sok", p("f", "M3 8h11v32H3z") + p("a", "M20 12c5 8 5 16 0 24M28 8c7 11 7 21 0 32") + p("s", "M37 24h9M41 18l6 6-6 6")),
  "son-sarjor": make("ates", p("f", "M5 14h14l4 26-14 4z") + p("k", "M9 22h10M11 30h10") + p("A", "M26 5h11l5 3-5 3H26zM28 16h11l5 3-5 3H28zM30 27h11l5 3-5 3H30z")),
  "bumerang-namlu": make("ates", p("f", "M7 8c15 0 27 8 32 21l-8 3C27 22 18 16 7 17z") + p("a", "M31 41c-10 3-19-1-23-10M5 37l3-7 7 2.500")),
  "catal-mermi": make("ates", p("f", "M2 19h13l6 5-6 5H2z") + p("s", "M22 24h4l7-11M26 24l7 11") + p("A", "M31 5l13 1-7 11zM31 43l13-1-7-11z")),
  "yapiskan-funye": make("ates", c("f", 19, 27, 13) + p("s", "M19 14V8h8") + p("a", "M7 38l-4 6M31 38l4 6M19 41v6") + at(SAAT, 29, 2)),
  "seken-mermi": make("ates", p("s", "M4 44h40") + p("a", "M4 10l15 30 14-22") + p("A", "M40 6l1 14-11-6z") + p("f", "M1 2l9 3-6 7z")),
  "duzeltme-vidasi": make("nisan", p("f", "M12 4h24v8H12z") + p("k", "M20 8h8") + p("f", "M19 12h10v24l-5 9-5-9z") + p("k", "M17 20l14-4M17 28l14-4M18 36l12-4") + p("a", "M39 20c6 4 6 12 0 16M39 42v-7h7")),
  "iz-mermisi": make("nisan", p("f", "M26 18h10c5 0 8 3 10 6-2 3-5 6-10 6H26z") + p("a", "M2 24h6M12 24h9M4 15h12M4 33h12") + c("s", 34, 24, 1)),
  "kivrilan-mermi": make("nisan", p("s", "M4 42C4 22 14 14 28 14") + p("A", "M26 5l13 9-13 9z") + c("a", 41, 34, 5) + p("a", "M41 25v2M41 41v3")),
  "bos-kovan": make("mermi", p("s", "M10 14h16v28H10z") + p("f", "M7 40h22v5H7z") + '<ellipse class="a" cx="18" cy="13" rx="8" ry="4"/>' + at(DONGU, 30, 8)),
  "biriken-hinc": make("ates", c("s", 15, 33, 11) + p("k", "M8 26l14 14") + p("a", "M6 24l18 18") + p("A", "M28 44V34h4v10zM35 44V26h4v18zM42 44V16h4v28z") + p("f", "M14 3l9 6-9 6z")),
  "simsek-bobini": make("sok", p("s", "M10 40h28M14 40V30h20v10M12 30h24M14 25h20M16 20h16") + c("f", 24, 13, 5) + p("a", "M29 11l5 3-2 4 9 4M19 11l-5 3 2 4-9 4")),
  "patlayici-cekirdek": make("ates", p("f", "M24 3l5 9 9-4-3 10 10 3-8 7 6 9-11-1-1 10-7-7-7 7-1-10-11 1 6-9-8-7 10-3-3-10 9 4z") + c("h", 24, 25, 8) + c("A", 24, 25, 4)),
  "duragan-bobin": make("buz", p("s", "M8 8h32M8 40h32M24 8v32M12 15h24M12 22h24M12 29h24M12 34h24") + p("f", "M4 4h40v6H4zM4 38h40v6H4z") + p("A", "M18 18h5v12h-5zM26 18h5v12h-5z")),
  "cellat-modulu": make("nisan", p("f", "M20 8C32 4 42 10 44 22c-7-2-12 0-16 4z") + p("s", "M24 14L6 44") + p("k", "M28 11c6 1 9 4 12 8") + p("a", "M5 8l9 9M14 8l-9 9")),
  "kirilma-cekirdegi": make("bosluk", p("f", "M22 4L8 14l3 12-6 8 14 10 4-14-5-8zM28 4l12 9-2 12 6 9-13 10-5-14 5-9z") + p("a", "M25 5l-4 14 6 10-3 15")),
  "kronal-kapasitor": make("bosluk", c("s", 24, 24, 19) + p("f", "M14 13h6v22h-6zM28 13h6v22h-6z") + p("a", "M20 24h-3M28 24h3M24 5v4M24 39v4") + p("a", "M5 24h5M38 24h5")),
  "bag-vericisi": make("bosluk", c("f", 10, 36, 7) + c("f", 38, 12, 7) + p("a", "M15 31c2-8 4 2 8-6s5 1 9-8") + p("s", "M4 22a17 17 0 0 1 12-15M44 26a17 17 0 0 1-12 15")),
  "graviton-cekirdegi": make("bosluk", c("f", 24, 24, 7) + '<ellipse class="s" cx="24" cy="24" rx="19" ry="7" transform="rotate(-25 24 24)"/>' + p("a", "M8 5l6 8M14 7v6H8M40 43l-6-8M34 41v-6h6M42 7l-7 5M35 6v6h7M6 41l7-5M13 42v-6H6")),

  // ---------------------------------------------------------------- kartlar (artik global esya)
  "sogutma-sistemi": make("buz", KULE + at(KAR, 29, 1) + p("k", "M12 34h12")),
  "kalin-zirh": make("zirh", p("s", "M24 3l19 7v14c0 11-8 17-19 21C13 41 5 35 5 24V10z") + p("f", "M24 12l10 4v9c0 6-4 9-10 12-6-3-10-6-10-12v-9z")),
  "takviyeli-temel": make("zirh", p("f", "M12 4h24v14H12zM8 21h32v9H8zM3 33h42v11H3z") + p("a", "M10 38v6M19 38v6M29 38v6M38 38v6")),
  "agir-vardiya": make("can", ISCI + at(KALKAN, 29, 1)),
  "nisan-takimi": make("nisan", DURBUN + at(HIZ, 30, 1)),
  "verimli-namlu": make("mermi", NAMLU + at(DAMLA, 14, 0) + p("a", "M41 9v9M37 15l4 4 4-4")),
  "uyku-modu": make("sok", KULE + at(p("a", "M1 1h8L1 11h8M11 9h6l-6 8h6"), 30, 1)),
  "vardiya-duzeni": make("ganimet", ISCI + at(SAAT, 29, 1)),
  "celik-burun": make("ganimet", p("f", "M6 12h14v14c8 0 18 3 20 12v5H6z") + p("A", "M28 27c7 2 12 5 12 11H28z") + p("k", "M6 38h22M11 18h9") + p("a", "M28 8h14M30 15h10")),
  "lojistik-doktrini": make("ganimet", p("f", "M4 6h40v28H4z") + p("k", "M11 27l8-10 8 7 10-11") + p("s", "M24 34v10M14 44h20") + p("a", "M31 12h7v7")),
  "sirt-kayisi": make("ganimet", p("f", "M11 16h26v28H11z") + p("s", "M16 16V9a8 8 0 0 1 16 0v7") + p("k", "M17 16v28M31 16v28M17 30h14") + p("a", "M5 24v12M43 24v12")),
  "yanki": make("bosluk", p("a", "M6 24h4") + p("s", "M14 14v20M21 9v30") + p("f", "M27 5h5v38h-5z") + p("s", "M38 13v22M44 19v10")),
  "zirh-kirma": make("ates", p("f", "M20 5l-14 5v12c0 11 6 17 13 21l3-13-6-6 8-8z") + p("f", "M27 5l14 5v12c0 11-6 17-14 21l2-14-6-5 7-9z") + p("a", "M44 3l-9 8M46 12l-8 3")),
  "son-atis": make("ates", p("f", "M6 40h36v5H6z") + p("s", "M10 40V26M18 40V26M30 40V26") + p("A", "M24 2c4 4 6 8 6 13v8H18v-8c0-5 2-9 6-13z") + p("a", "M36 8l7-3M37 16h8")),
  "ek-yuva-plani": make("ganimet", p("s", "M4 4h15v15H4zM4 29h15v15H4zM29 29h15v15H29z") + p("f", "M7 7h9v9H7zM7 32h9v9H7zM32 32h9v9h-9z") + at(ARTI, 28, 2)),
  "zihin-baskisi": make("bosluk", p("f", "M19 6c11 0 18 7 18 16 0 6-3 9-6 12v10H16v-6H9v-8l-5-2 5-9C9 12 12 6 19 6z") + p("k", "M16 20c2-6 12-6 12 1s-9 6-8 1") + p("a", "M42 8l4-3M43 16h5")),
  "kristal-ekonomisi": make("sok", p("f", "M17 12l10 12-10 21L7 24z") + p("k", "M7 24h20") + p("a", "M34 4L46 16M34 16L46 4") + p("A", "M36 27l6 7-6 10-6-10z")),
  "kursun-fabrikasi": make("mermi", FABRIKA + at(p("A", "M4 18V8c0-4 3-6 5-8 2 2 5 4 5 8v10z"), 30, 1)),
  "denge-agirligi": make("nisan", p("s", "M24 6v36M14 44h20M6 12h36") + p("f", "M1 27l6-15 6 15c0 7-12 7-12 0zM35 27l6-15 6 15c0 7-12 7-12 0z") + c("A", 24, 7, 4)),
  "uzun-namlu": make("nisan", p("f", "M2 17h10v16H2zM12 21h33v8H12z") + p("k", "M20 21v8M28 21v8M36 21v8") + p("a", "M12 10h31M38 5l5 5-5 5M12 40h31")),
  "nexus-tamiri": make("can", NEXUS + at(ANAHTAR, 29, 1)),
  "genis-arama": make("ganimet", SANDIK + p("a", "M8 10V3M18 10V1M28 10V3") + at(ARTI, 30, 5)),
  "tezgah-iliskisi": make("ganimet", SANDIK + at(DONGU, 29, 0)),
  "tamir-takimi": make("can", TAMIR + at(PARA, 2, 8) + p("a", "M41 26v14M36 35l5 5 5-5")),
  "hurda-pazari": make("ganimet", p("f", "M4 30l7-10 11 3 7-6 11 8 5 19H3z") + p("k", "M12 44l5-11M29 44l4-12") + at(PARA, 15, 0)),
  "isci-pazarligi": make("ganimet", ISCI + at(PARA, 29, 1)),
  "regulator": make("isi", c("s", 24, 26, 18) + p("f", "M21 2h6v12h-6z") + c("f", 24, 26, 6) + p("a", "M12 26h5M31 26h5M24 33v5")),
  "usta-cirak": make("can", p("f", "M3 30c0-8 4-13 10-13s10 5 10 13zM27 38c0-6 3-10 8-10s8 4 8 10z") + p("s", "M1 35h24M25 43h20") + at(ANAHTAR, 26, 2)),
  "seri-kaynak": make("can", p("s", "M4 34h40") + p("f", "M4 37h40v7H4z") + p("A", "M12 12l2 6 6-1-4 5 4 5-6-1-2 6-2-6-6 1 4-5-4-5 6 1z") + p("a", "M27 10h17M30 18h13M27 26h14")),
  "sogutmali-kaynak": make("can", TAMIR + at(KAR, 2, 5)),
  "kalibrasyon-turu": make("can", p("s", "M10 5v38M24 5v38M38 5v38") + p("f", "M4 11h12v9H4zM18 28h12v9H18zM32 14h12v9H32z") + p("k", "M7 15.500h6M21 32.500h6M35 18.500h6")),
  "yuvarlak-temel": make("zirh", '<ellipse class="f" cx="24" cy="34" rx="20" ry="9"/><ellipse class="h" cx="24" cy="32" rx="11" ry="4"/>' + p("a", "M24 22V4M16 12l8-8 8 8")),
  "aura-damitimi": make("bosluk", p("f", "M18 4h12v11l12 23c2 4-1 7-5 7H11c-4 0-7-3-5-7l12-23z") + p("k", "M14 30h20") + c("A", 20, 37, 2.5) + c("A", 28, 35, 2) + p("a", "M15 4h18")),
  "termal-kutle": make("isi", p("f", "M8 16h32v28H8z") + p("k", "M8 25h32M8 34h32") + p("a", "M15 11c-4-4 3-5 0-9M25 11c-4-4 3-5 0-9M35 11c-4-4 3-5 0-9")),
  "asiri-isinma-patlamasi": make("isi", TERMO + at(PATLA, 28, 1) + p("a", "M31 26l9 3M30 36l8 5")),
  "yedek-hat": make("sok", p("s", "M4 10h12l14 18h14") + p("a", "M4 38h12l5-7M29 17l3-7h12") + c("f", 24, 24, 6) + c("A", 44, 28, 3)),
  "bosalan-sarjor": make("ates", p("s", "M6 10h16l4 30-15 4z") + p("k", "M10 20h12") + p("A", "M34 10c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12zM40 32c2 4 4 6 4 8a4 4 0 0 1-8 0c0-2 2-4 4-8z")),
  "radyator": make("buz", RADYATOR + at(GEZEGEN, 28, -1)),
  "soguk-dus": make("buz", p("f", "M8 18c0-9 7-14 16-14s16 5 16 14z") + p("a", "M13 24v7M24 24v7M35 24v7M18 34v7M30 34v7") + p("s", "M24 4V0")),
  "soguk-zincir": make("buz", p("s", "M8 14h11a7 7 0 0 1 0 14H8a7 7 0 0 1 0-14zM22 21h11a7 7 0 0 1 0 14H22a7 7 0 0 1 0-14z") + at(KAR, 29, -1)),
  "isi-degisimi": make("isi", p("f", "M4 5h14v38H4zM30 5h14v38H30z") + p("a", "M20 16h9M25 12l4 4-4 4M28 32h-9M23 28l-4 4 4 4") + p("k", "M11 12v24M37 12v24")),
  "buz-akusu": make("buz", PIL + at(KAR, 29, 1)),
  "namlu-molasi": make("buz", NAMLU + p("A", "M14 3h6v15h-6zM24 3h6v15h-6z") + at(DAMLA, 32, 4)),
  "soguk-salvo": make("buz", p("A", "M4 7h13l6 4-6 4H4zM12 20h13l6 4-6 4H12zM4 33h13l6 4-6 4H4z") + p("s", "M39 6v14M33 9.500l12 7M45 9.500l-12 7M39 28v14M33 31.500l12 7M45 31.500l-12 7")),
  "rolanti-sogutmasi": make("buz", FAN + at(KULE_KUCUK, 30, 0)),
  "kenetlenme": make("nisan", c("s", 15, 24, 11) + c("s", 33, 24, 11) + p("A", "M24 17c3 4 3 10 0 14-3-4-3-10 0-14z") + p("a", "M24 3v7M24 38v7")),
  "termal-mercek": make("nisan", '<ellipse class="f" cx="18" cy="28" rx="8" ry="17"/>' + p("a", "M28 20l16-7M28 28h17M28 36l16 7") + at(ALEV, 26, -3)),
  "siper-gozcusu": make("nisan", DUVAR + at(GOZ, 28, -1)),
  "genis-ufuk": make("nisan", p("s", "M2 34h44") + p("f", "M12 34a12 12 0 0 1 24 0z") + p("a", "M24 6v9M7 14l6 6M41 14l-6 6M8 42h32")),
  "pusu-nobeti": make("nisan", p("f", "M2 44c2-9 6-9 9-16 4 5 5 2 9-5 3 7 7 5 9 0 5 7 7 7 9 9s6 5 8 12z") + p("A", "M14 14c4-5 7-6 10-6s6 1 10 6c-4 5-7 6-10 6s-6-1-10-6z") + c("h", 24, 14, 3)),
  "sertlesen-govde": make("zirh", p("f", "M4 34h12v10H4zM18 24h12v20H18zM32 14h12v30H32z") + p("a", "M5 25L24 8M16 6h9v9")),
  "inatci-siper": make("zirh", p("f", "M3 22h18v22H3zM24 27h21v17H24z") + p("k", "M3 32h11M30 34h15M12 22l4 10-5 12") + p("a", "M33 20V5M26 12l7-7 7 7")),
  "son-nefes": make("zirh", p("f", "M24 14C18 4 5 7 5 19c0 11 10 17 19 25 9-8 19-14 19-25C43 7 30 4 24 14z") + p("k", "M5 23h11l4-8 6 16 4-8h13")),
  "takviye-levhasi": make("zirh", p("f", "M4 14h27v30H4z") + p("s", "M12 14V6h32v28h-13") + p("a", "M17.500 21v16M9.500 29h16")),
  "tam-govde": make("zirh", SIPER + p("k", "M11 28l6 6 10-12") + at(ARTI, 30, 2)),
  "katmanli-zirh": make("zirh", p("f", "M18 20l14 5v7c0 7-6 10-14 13C10 42 4 39 4 32v-7z") + p("s", "M8 17l10-4 18 6v9") + p("a", "M14 9l9-4 19 6v11")),
  "ilk-temas": make("ates", p("f", "M2 17h15c6 0 10 3 13 7-3 4-7 7-13 7H2z") + p("a", "M36 8v32M41 13l5-5M42 24h5M41 35l5 5") + p("k", "M9 17v14")),
  "omuz-omuza": make("ates", p("f", "M3 18h5v4h4v-4h5v9l-2 3 1 14H4l1-14-2-3zM31 18h5v4h4v-4h5v9l-2 3 1 14H32l1-14-2-3z") + p("A", "M20 26h8v8h-8z") + p("a", "M24 4v12M18 9l6-5 6 5")),
  "kor-namlu": make("ates", NAMLU + at(ALEV, 30, 1) + at(ALEV, 13, 5)),
  "besinci-mermi": make("ates", p("s", "M5 26v16M12 26v16M19 26v16M26 26v16") + p("A", "M38 4c5 5 7 9 7 15v23H31V19c0-6 2-10 7-15z") + p("k", "M31 33h14") + p("f", "M3 20h4v6H3zM10 20h4v6h-4zM17 20h4v6h-4zM24 20h4v6h-4z")),
  "uzak-atis": make("ates", p("s", "M4 42C10 18 24 8 40 8") + p("A", "M34 1l13 6-10 10z") + p("f", "M1 36h12v9H1z") + c("a", 39, 36, 6)),
  "dolu-sarjor": make("mermi", SARJOR + p("A", "M32 44V24c0-4 2-7 5-10 3 3 5 6 5 10v20z") + p("k", "M32 35h10")),
  "zincirleme-tahliye": make("buz", p("s", "M4 24h10M34 24h10M24 34v10") + c("f", 24, 24, 9) + at(KAFA, 15, -3) + p("a", "M9 19l-5 5 5 5M39 19l5 5-5 5")),
  "savas-cagrisi": make("buz", p("f", "M3 18h9L33 6v36L12 30H3z") + p("k", "M12 18v12") + p("a", "M39 16c4 5 4 11 0 16M9 32l3 12h6l-2-10")),
  "dikenli-siper": make("zirh", p("f", "M4 26h40v18H4z") + p("k", "M4 35h40M18 26v9M30 26v9M24 35v9") + p("A", "M7 24l4-14 4 14zM20 24l4-14 4 14zM33 24l4-14 4 14z")),
  "kendini-onaran-govde": make("can", KULE + at(DONGU, 29, 0) + p("k", "M18 27v12M12 33h12")),
  "ayaz-namlu": make("buz", NAMLU + at(KAR, 30, 2) + p("a", "M15 40v5M21 40v3M27 40v5")),
  "ikinci-ruzgar": make("buz", p("s", "M3 17h24a7 7 0 1 0-7-7M3 26h34a6 6 0 1 1-6 6") + p("a", "M3 35h17a5 5 0 1 1-5 5")),
  "yuksek-kaide": make("nisan", p("f", "M14 5h20v10H14zM18 17h12v8H18zM12 27h24v7H12zM5 36h38v8H5z") + p("a", "M41 24V8M36 13l5-5 5 5")),
  "zincirleme-buz": make("buz", p("s", "M12 5v14M6 8.500l12 7M18 8.500l-12 7M36 29v14M30 32.500l12 7M42 32.500l-12 7") + p("a", "M20 17l8 13M28 21v9h-9")),
  "delici-cekirdek-plani": make("ates", p("s", "M13 8v32M27 8v32") + p("f", "M2 20h34v8H2z") + p("A", "M35 14l12 10-12 10z") + p("k", "M8 24h22")),
  "ikinci-bicak": make("ates", c("f", 24, 24, 5) + p("f", "M20 20C10 18 5 11 5 3c8 3 15 8 18 16z") + p("A", "M28 28c10 2 15 9 15 17-8-3-15-8-18-16z") + p("s", "M36 10a19 19 0 0 1 6 12M12 38a19 19 0 0 1-6-12")),
  "sarj-devresi": make("ulti", c("s", 24, 24, 19) + p("f", "M27 8L13 27h9l-2 13 15-19h-9z")),
  "kisa-devre": make("sok", p("s", "M2 34h12l4-8M46 34H34l-4-8") + p("f", "M24 3l4 10 10-3-6 9 8 7H8l8-7-6-9 10 3z") + p("a", "M20 34h8M18 42h12")),
  "yagmaci": make("ganimet", p("f", "M16 12h16l10 22c2 7-3 11-10 11H16C9 45 4 41 6 34z") + p("s", "M17 12l-4-8 6 3 5-4 5 4 6-3-4 8") + p("A", "M19 38v-9c0-3 2-5 5-8 3 3 5 5 5 8v9z")),
  "enkaz-tuzagi": make("zirh", p("s", "M4 32a20 12 0 0 0 40 0") + p("f", "M4 30l4-9 5 9zM14 30l5-9 5 9zM25 30l5-9 5 9zM35 30l5-9 5 9z") + p("a", "M24 3v11M18 9l6 6 6-6")),
  "avci-egitimi": make("nisan", p("f", "M4 10h40v26H4z") + p("s", "M14 44l4-8M34 44l-4-8") + c("h", 17, 23, 8) + p("a", "M17 19v8M13 23h8M30 18h9M30 27h6")),
  "nobet-egitimi": make("nisan", p("f", "M24 4l18 9v9H6v-9zM10 25h28v19H10z") + p("h", "M20 31h8v13h-8z") + p("a", "M13 17h5M30 17h5")),
  "doner-kaide": make("nisan", '<ellipse class="f" cx="24" cy="31" rx="19" ry="9"/>' + p("f", "M20 8h8v20h-8z") + p("a", "M5 18C8 8 14 5 17 5M43 18C40 8 34 5 31 5M4 11l1 8 7-3M44 11l-1 8-7-3") + p("k", "M12 32h24")),
  "av-refleksi": make("nisan", p("f", "M6 30c0-14 8-24 18-26-3 8 2 9 8 12s10 9 10 18H28l-4-6-3 6z") + p("h", "M23 18l7 2-4 4z") + p("a", "M8 40h16M14 46h18M36 40h8")),
  "ongorulu-takip": make("nisan", p("s", "M4 40L16 28l8 6L42 14") + c("f", 4.5, 40, 4) + c("f", 16, 28, 4) + c("f", 24, 34, 4) + p("a", "M33 12h10v10") + at(KANAT, 6, 3)),
  "titresim-sonumleyici": make("nisan", p("a", "M3 12c4-8 6 8 10 0s4 4 8 0 4 1 7 0h17") + p("f", "M8 22h32v8H8zM14 38h20v7H14z") + p("s", "M17 30v8M24 30v8M31 30v8")),
  "isil-kalibrasyon": make("nisan", TERMO + at(HEDEF, 28, 2) + p("a", "M30 26h9M30 34h6M30 42h9")),
  "basincli-hazne": make("mermi", p("f", "M8 16c0-9 22-9 22 0v22c0 8-22 8-22 0z") + p("k", "M8 22h22M8 34h22") + c("s", 39, 12, 6) + p("a", "M39 12l3-3M30 24h9v-6")),
  "hizlandirici-bobin": make("mermi", p("f", "M2 19h13l6 5-6 5H2z") + p("s", "M26 10v28M34 13v22M42 16v16") + p("a", "M21 24h24") + at(SIMSEK, 5, -1)),
  "muharebe-odenegi": make("ganimet", p("f", "M6 18h36v24H6z") + p("k", "M6 28h36") + p("s", "M16 18v-8h16v8") + c("A", 24, 29, 6)),
  "temiz-sicil": make("ganimet", p("f", "M9 4h24v36H9z") + p("k", "M15 12h12M15 19h12") + c("A", 32, 33, 10) + p("k", "M27 33l4 4 7-8")),
  "garnizon-maasi": make("ganimet", KULE + at(PARA, 29, 0)),
  "terfi-ikramiyesi": make("ganimet", p("f", "M6 25l12-11 12 11v9L18 23 6 34zM6 36l12-11 12 11v8L18 34 6 45z") + at(PARA, 29, 2)),
  "agir-hedef-odulu": make("ganimet", p("f", "M6 24c0-10 6-15 15-15s15 5 15 15v6l4 5v9H2v-9l4-5z") + p("h", "M11 23l8 4-7 3zM31 23l-8 4 7 3z") + at(PARA, 30, -1)),
  "yavas-olum-primi": make("ganimet", p("f", "M18 14c8 11 12 16 12 21a12 11 0 0 1-24 0c0-5 4-10 12-21z") + p("k", "M12 35c0 4 2 6 5 6") + at(ALEV, 1, 0) + at(PARA, 29, 3)),
  "harp-akademisi": make("ganimet", p("f", "M24 6l22 10-22 10L2 16z") + p("s", "M11 22v13c7 7 19 7 26 0V22") + p("a", "M43 18v17") + c("A", 43, 38, 3)),
  "temiz-ders": make("ganimet", p("f", "M3 10c8-3 15-2 21 3 6-5 13-6 21-3v29c-8-3-15-2-21 3-6-5-13-6-21-3z") + p("k", "M24 13v29") + p("a", "M9 22l4 4 6-8")),
  "kinetik-erim": make("nisan", UCAN + p("a", "M4 15h34M31 8l8 7-8 7") + p("s", "M4 20v-10")),
  "keskin-goz": make("ates", p("s", "M3 26c7-10 14-14 21-14s14 4 21 14c-7 10-14 14-21 14S10 36 3 26z") + p("f", "M24 15l3.500 7.500 8 .800-6 5.500 1.800 8L24 32.600l-7.300 4.200 1.800-8-6-5.500 8-.800z") + p("a", "M8 8l6 5M24 2v6M40 8l-6 5")),
  "agir-darbe": make("ates", p("f", "M6 6h26v16H6z") + p("s", "M19 22v14") + p("k", "M12 14h14") + p("a", "M4 44h34") + at(YILDIZ, 30, 23)),
  "kritik-tahliye": make("ates", TERMO + at(YILDIZ, 28, 0) + p("a", "M37 24v18M31 36l6 6 6-6")),
  "soguk-celik": make("ates", p("f", "M38 3l7 7-24 24-7-7z") + p("s", "M9 25l14 14M14 34l-9 9") + p("a", "M10 4v14M4 7.500l12 7M16 7.500l-12 7")),
  "kirilgan-buz": make("ates", p("f", "M24 3l17 10v22L24 45 7 35V13z") + p("k", "M26 5l-6 14 9 5-8 9 4 11M20 19L8 16M29 24l11 6") + p("A", "M34 2l4 6 7 0-5 5z")),
  "av-izi": make("ates", DUSMAN + at(HEDEF, 29, 0)),
  "goz-karari": make("ates", p("s", "M2 30c5-8 10-11 16-11s11 3 16 11c-5 8-10 11-16 11S7 38 2 30z") + c("f", 18, 30, 6) + at(YILDIZ, 29, 1)),
  "merkezkac": make("ates", c("f", 24, 24, 8) + p("s", "M24 5a19 19 0 0 1 17 27M36 39A19 19 0 0 1 6 30M7 16a19 19 0 0 1 9-9") + p("A", "M46 29l-3 10-7-7zM2 34l1-10 8 6zM12 3l10 0-5 8z")),
  "ses-duvari": make("ates", p("f", "M24 18h9c5 0 9 3 12 6-3 3-7 6-12 6h-9z") + p("s", "M20 6c-6 11-6 25 0 36") + p("a", "M12 10c-4 9-4 19 0 28M5 14c-3 7-3 13 0 20")),
  "patlayici-dolgu": make("ates", p("f", "M6 16h7v28H6zM16 16h7v28h-7zM26 16h7v28h-7z") + p("k", "M6 26h27M6 35h27") + p("s", "M19 16c0-7 6-9 13-9") + at(PATLA, 30, -2)),
  "yuksek-infilak": make("ates", p("f", "M24 4c10 0 17 6 17 13 0 6-5 9-11 9h-3l2 13h8v5H11v-5h8l2-13h-3C12 26 7 23 7 17 7 10 14 4 24 4z") + p("k", "M15 17c3 3 6 3 9 0 3 3 6 3 9 0")),
  "ortak-hedef": make("nisan", c("s", 24, 22, 10) + c("A", 24, 22, 4) + p("a", "M3 5l9 8M45 5l-9 8M24 45V35") + p("f", "M0 0h7v7H0zM41 0h7v7h-7zM20 41h8v7h-8z")),
  "zaman-kilidi": make("buz", c("f", 24, 25, 18) + p("k", "M24 14v11l8 6") + p("a", "M24 0v6M4 6l6 6M44 6l-6 6M15 1h18")),
  "seyyar-depo": make("ganimet", p("f", "M8 10h26v22H8z") + p("k", "M21 10v22M8 20h26") + p("s", "M2 6v32h34") + c("A", 11, 42, 4) + c("A", 30, 42, 4) + p("a", "M41 26V9M37 13l4-4 4 4")),
  "celik-yelek": make("can", p("f", "M12 4l5 7h14l5-7 7 8-5 9v22H10V21l-5-9z") + p("k", "M24 11v32M10 27h28") + p("a", "M15 34h5M28 34h5")),
  "yedek-parca-sandigi": make("can", p("f", "M4 22h40v21H4z") + p("k", "M4 30h40") + p("A", "M20 27h8v7h-8z") + at(ANAHTAR, 6, 1) + c("a", 36, 11, 6) + c("h", 36, 11, 2)),
  "besinci-isci": make("ganimet", ISCI + at(ARTI, 29, 1)),
  "odul-fermani": make("ganimet", p("f", "M9 5h30v38H9z") + p("s", "M4 5h40M4 43h40") + p("h", "M24 11c6 0 9 3 9 8 0 3-1 5-3 6v4H18v-4c-2-1-3-3-3-6 0-5 3-8 9-8z") + p("k", "M16 36h16") + p("A", "M18 17h4v4h-4zM26 17h4v4h-4z")),
  "nexus-kalkani": make("can", p("s", "M4 38C4 18 12 6 24 6s20 12 20 32") + p("f", "M24 15l9 9-9 20-9-20z") + p("k", "M15 24h18") + p("a", "M2 44h9M37 44h9")),
  "bariyer": make("zirh", p("f", "M4 14h40v11H4z") + p("k", "M12 25l7-11M24 25l7-11M36 25l6-10") + p("s", "M11 25v19M37 25v19M5 44h12M31 44h12") + c("A", 11, 8, 4) + c("A", 37, 8, 4)),
  "ziftli-zemin": make("bosluk", p("f", "M3 30c0-6 9-5 12-9s10-4 14 0 16 2 16 10-9 13-21 13S3 38 3 30z") + c("h", 16, 32, 3) + c("h", 30, 35, 4) + p("a", "M14 14V5M24 12V2M34 14V5")),
  "riskli-yatirim": make("ganimet", NEXUS + at(PARA, 29, 0) + p("a", "M38 26v16M32 36l6 6 6-6")),
  "vadeli-mevduat": make("ganimet", KASA + at(SAAT, 29, 0)),
  "zincirleme-simsek": make("sok", c("f", 8, 24, 5) + c("f", 40, 8, 5) + c("f", 40, 24, 5) + c("f", 40, 40, 5) + p("a", "M13 22l8-2-2-6 15-5M13 24h9l3-3 2 5 8-2M13 26l8 3-2 5 15 5")),
  "vurusta-patlama": make("ates", INFILAK + at(HEDEF, 29, 0) + c("h", 18, 28, 4)),
  "dondurucu-darbe": make("buz", BUZ + at(SIMSEK, 30, 0)),
  "infaz-protokolu": make("nisan", p("s", "M8 4v40M40 4v40M4 44h40M8 4h32") + p("f", "M12 8h24v10L12 26z") + p("a", "M17 36h14M24 32v8")),
  "olum-parcalanmasi": make("bosluk", DUSMAN + p("k", "M18 14l-3 9 5 5-4 9 2 7") + p("A", "M36 5l8 3-6 6zM38 20l8 1-6 7zM37 34l7 5-8 4z")),
  "kronal-iz": make("bosluk", c("s", 30, 26, 15) + p("a", "M30 17v9l6 4") + p("f", "M2 18h9v5H2zM5 27h7v5H5zM2 36h11v5H2z")),
  "hasar-bagi": make("bosluk", p("f", "M12 12c5 0 8 3 8 8 0 3-1 4-3 6v4H7v-4c-2-2-3-3-3-6 0-5 3-8 8-8zM36 18c5 0 8 3 8 8 0 3-1 4-3 6v4H31v-4c-2-2-3-3-3-6 0-5 3-8 8-8z") + p("a", "M12 36v8h24v-3M20 8c6-5 12-3 15 5")),
  "kutle-cekim-capasi": make("bosluk", c("s", 24, 9, 5) + p("s", "M24 14v29M14 21h20") + p("f", "M3 27l10 2-3 4c3 5 8 8 14 8s11-3 14-8l-3-4 10-2-1 11-4-2c-4 6-9 9-16 9S12 42 8 36l-4 2z"))
};

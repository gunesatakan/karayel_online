/**
 * Emegi gecenler (apps/web/src/credits.ts) ve CREDITS.md ayni listeyi
 * tasiyor: moduldeki her kaynagin adi, yazari, lisansi ve baglantisi
 * CREDITS.md'de geciyor. Ses grubu sfx manifestiyle (tools/build-sfx.mjs)
 * ayni paketleri listeliyor. Ekran menude bir girisle aciliyor ve metinleri
 * iki dilde de var.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { importWebModule } from "./helpers/web-module.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const { CREDIT_GROUPS, CREDIT_SOURCES, CREDITS_DEVELOPER, DEVELOPER_OPERATOR_ART, creditLinkLabel } = await importWebModule("apps/web/src/credits.ts");
const i18n = await importWebModule("tests/fixtures/i18n-entry.ts");
const credits = read("CREDITS.md");

test("moduldeki her kaynak CREDITS.md'de: ad, yazar, lisans, baglanti", () => {
  assert.ok(CREDIT_SOURCES.length > 0);
  for (const source of CREDIT_SOURCES) {
    for (const field of ["title", "author", "license", "url"]) {
      assert.ok(source[field].trim().length > 0, `${source.id}.${field} bos`);
      assert.ok(credits.includes(source[field]), `CREDITS.md'de yok: ${source.id}.${field} = ${source[field]}`);
    }
  }
  assert.ok(credits.includes(CREDITS_DEVELOPER), "gelistirici adi CREDITS.md'de yok");
});

test("kaynak kimlikleri tekil, baglantilar https", () => {
  const ids = CREDIT_SOURCES.map((source) => source.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const source of CREDIT_SOURCES) assert.match(source.url, /^https:\/\//, source.id);
  assert.equal(creditLinkLabel("https://www.kenney.nl/assets/impact-sounds/"), "kenney.nl/assets/impact-sounds");
});

test("ses grubu sfx manifesti ve LICENSE.txt ile ayni paketler", () => {
  const manifest = JSON.parse(read("apps/web/public/audio/sfx/manifest.json"));
  const license = read("apps/web/public/audio/sfx/LICENSE.txt");
  const audio = CREDIT_GROUPS.find((group) => group.id === "audio").sources;
  const fromManifest = Object.values(manifest.sources).map((source) => `${source.title}|${source.author}|${source.url}`).sort();
  const fromModule = audio.map((source) => `${source.title}|${source.author}|${source.url}`).sort();
  assert.deepEqual(fromModule, fromManifest);
  for (const source of Object.values(manifest.sources)) {
    assert.equal(source.license, "CC0-1.0");
    assert.ok(license.includes(source.url), `LICENSE.txt'de yok: ${source.url}`);
    assert.ok(credits.includes(source.url), `CREDITS.md'de yok: ${source.url}`);
  }
  for (const source of audio) assert.equal(source.license, "CC0 1.0");
});

test("grup basliklari ve notlari iki dilde, kaynak adlari cevrilmiyor", () => {
  for (const group of CREDIT_GROUPS) {
    for (const key of [group.titleKey, group.noteKey]) {
      assert.ok(key in i18n.tr, `${key} Turkcede yok`);
      assert.ok(key in i18n.en, `${key} Ingilizcede yok`);
      assert.notEqual(i18n.tr[key], i18n.en[key], `${key} cevrilmemis`);
    }
  }
  for (const key of ["credits.menuButton", "credits.title", "credits.license", "credits.linkAria", "credits.game.body"]) {
    assert.ok(key in i18n.tr && key in i18n.en, key);
  }
});

test("menude Emegi gecenler girisi ve ekrani var; ekran modulden ciziliyor", () => {
  const menu = read("apps/web/src/menu-ui.ts");
  assert.match(menu, /data-view="credits"/);
  assert.match(menu, /view === "credits" \? renderCredits\(\)/);
  assert.match(menu, /function renderCredits\(\)[\s\S]*CREDIT_GROUPS\.map/);
  assert.match(menu, /rel="noopener noreferrer"/);
});

test("lisanssiz ticari muzik pakette yok ve oyun muzik yuklemiyor", () => {
  for (const path of ["apps/web/public/audio/background-theme.mp3", "apps/web/public/audio/zeynep-theme.mp3"]) {
    assert.ok(!existsSync(new URL(`../${path}`, import.meta.url)), `hala pakette: ${path}`);
  }
  const scene = read("apps/web/src/scenes/GameScene.ts");
  assert.doesNotMatch(scene, /background-theme|zeynep-theme/);
});

test("geliştirici yapımı varliklar CREDITS.md'de yollariyla listeli", () => {
  const start = credits.indexOf("## Geliştirici yapımı varlıklar");
  assert.ok(start >= 0, "bolum yok");
  assert.ok(!credits.includes("## Kaynağı doğrulanamayanlar"), "eski bolum hala duruyor");
  const section = credits.slice(start, credits.indexOf("## Notlar"));
  assert.ok(section.includes(CREDITS_DEVELOPER), "bolum gelistirici adini anmiyor");
  for (const path of [
    "apps/web/public/audio/streak-granted.mp3",
    "apps/web/public/images/enemies/enemy-grunt.png",
    "apps/web/public/images/towers/tower-zeynep-1.webp",
    "apps/web/public/images/towers/tower-warrior-1-level-10.webp",
    "apps/web/public/images/splash-siege.webp",
    "apps/web/public/images/zeynep-puppet-hands.png",
    "apps/web/public/images/melis-creepy.png",
    "apps/web/public/images/attacklord-icon-256.webp",
    "apps/web/public/images/attacklord-icon-128.webp"
  ]) {
    assert.ok(section.includes(path), `listede yok: ${path}`);
  }
});

test("yapay zeka beyani CREDITS.md'de Turkce ve Ingilizce, ekran metinlerinde iki dilde", () => {
  const english = credits.slice(credits.indexOf("## English summary"));
  assert.match(credits, /### Yapay zekâ beyanı/);
  assert.match(credits.slice(0, credits.indexOf("## English summary")), /üretken yapay zekâ araçlarıyla/);
  assert.match(english, /\*\*AI disclosure:\*\*[\s\S]*generative AI/);
  assert.match(english, /two of the developer's own tracks loop during the fights of waves 4, 6, 9, 10, 14, 16 and 18/);
  assert.match(english, /\*\*AI disclosure:\*\*[\s\S]*Suno AI[\s\S]*ElevenLabs[\s\S]*graphics, music and voice/);
  assert.match(credits.slice(0, credits.indexOf("## English summary")), /### Yapay zekâ beyanı[\s\S]*Suno[\s\S]*ElevenLabs[\s\S]*"evet,\s+grafik, müzik ve ses"/);
  assert.match(i18n.tr["credits.game.body"], /yapay zekâ/);
  assert.match(i18n.en["credits.game.body"], /generative AI/);
  assert.match(i18n.tr["credits.game.body"], /lobi müziği/);
  assert.match(i18n.en["credits.game.body"], /lobby music/);
});

test("lobi muzigi Last Stand: gelistiricinin Suno ile urettigi parca, modulde ve CREDITS.md'de", () => {
  const music = CREDIT_GROUPS.find((group) => group.id === "music");
  assert.ok(music, "muzik grubu yok");
  const track = music.sources.find((source) => source.title === "Last Stand");
  assert.ok(track, "Last Stand yok");
  assert.ok(track.author.includes(CREDITS_DEVELOPER), "yazar gelistirici degil");
  assert.ok(track.author.includes("aliatakangunes"), "Suno hesabinin adi yok");
  assert.match(track.license, /Suno/);
  const ai = CREDIT_GROUPS.find((group) => group.id === "ai").sources;
  assert.ok(ai.some((source) => source.title === "Suno"), "yapay zeka grubunda Suno yok");

  const section = credits.slice(credits.indexOf("### Müzik: Last Stand"), credits.indexOf("### Müzik: ticari kayıtlar"));
  assert.ok(section.includes("apps/web/public/audio/music/last-stand.mp3"), "dosya yolu yok");
  assert.match(section, /Suno/);
  assert.match(credits.slice(credits.indexOf("## English summary")), /"Last Stand" by gunesatakan \(aliatakangunes\), generated with Suno AI/);
  assert.ok(existsSync(new URL("../apps/web/public/audio/music/last-stand.mp3", import.meta.url)), "dosya pakette yok");
});

test("itch sayfasi beyani ve mobil test listesi lobi muzigini anlatiyor", () => {
  const page = read("docs/itch-page/README.md");
  const declarations = page.slice(page.indexOf("## Beyanlar"), page.indexOf("## Sayfa düzeni"));
  assert.match(declarations, /AI disclosure: yes \(graphics, music and voice\)/);
  assert.match(declarations, /lobi müziği ana menüde/);
  assert.match(declarations, /TRACK_01: 6, 10, 14, 18; TRACK_02: 4, 9, 16/);
  assert.doesNotMatch(declarations, /oyun şu an müziksiz/);
  const checklist = read("docs/mobile-test-checklist.md");
  assert.doesNotMatch(checklist, /Oyunda şu an müzik yok/);
  assert.match(checklist, /ilk dokunuştan sonra lobi müziği/);
  assert.match(checklist, /dalga müziği yavaşça açılıp boşluksuz döngüde çalıyor/);
});

test("AttackLord ikonu: gelistirici yapimi, uretken yapay zekayla; modulde, CREDITS.md'de ve pakette", () => {
  const section = credits.slice(credits.indexOf("## Geliştirici yapımı varlıklar"), credits.indexOf("## Notlar"));
  const english = credits.slice(credits.indexOf("## English summary"));
  const paths = DEVELOPER_OPERATOR_ART.map((art) => art.path);
  assert.ok(paths.includes("apps/web/public/images/attacklord-icon-256.webp"), "256 px modulde yok");
  assert.ok(paths.includes("apps/web/public/images/attacklord-icon-128.webp"), "128 px modulde yok");
  assert.equal(new Set(paths).size, paths.length, "yinelenen yol");
  for (const art of DEVELOPER_OPERATOR_ART) {
    assert.equal(art.author, CREDITS_DEVELOPER, `${art.path} gelistiricinin degil`);
    assert.equal(art.generativeAi, true, `${art.path} yapay zeka beyani yok`);
    assert.ok(existsSync(new URL(`../${art.path}`, import.meta.url)), `pakette yok: ${art.path}`);
    assert.ok(section.includes(art.path), `CREDITS.md gelistirici bolumunde yok: ${art.path}`);
  }
  const line = section.split("\n").find((entry) => entry.includes("attacklord-icon-256.webp"));
  assert.match(line, /AttackLord/);
  assert.match(line, /üretken yapay zekâ/);
  assert.match(english, /AttackLord operator icon/);
  // Menu ikonu varlik yolundan (assetUrl) yukluyor; kayitli dosyalar menude kullaniliyor.
  const menu = read("apps/web/src/menu-ui.ts");
  assert.match(menu, /assetUrl\("images\/attacklord-icon-256\.webp"\)/);
  assert.match(menu, /assetUrl\("images\/attacklord-icon-128\.webp"\)/);
});

test("ATLAS seslendirmesi: gelistiricinin ElevenLabs ile urettigi satirlar, ucretli plan; modulde ve CREDITS.md'de", () => {
  const voice = CREDIT_GROUPS.find((group) => group.id === "voice");
  assert.ok(voice, "seslendirme grubu yok");
  const atlas = voice.sources.find((source) => source.id === "atlas-voice");
  assert.ok(atlas, "ATLAS satiri yok");
  assert.match(atlas.title, /ATLAS/);
  assert.ok(atlas.author.includes(CREDITS_DEVELOPER), "yazar gelistirici degil");
  assert.match(atlas.author, /ElevenLabs Instant Voice Clone "MorbidAI"/);
  assert.equal(atlas.license, "ElevenLabs paid plan: commercial use allowed");
  const ai = CREDIT_GROUPS.find((group) => group.id === "ai").sources;
  assert.ok(ai.some((source) => source.title === "ElevenLabs"), "yapay zeka grubunda ElevenLabs yok");

  const section = credits.slice(credits.indexOf("### Ses: ATLAS telsiz anonsları"), credits.indexOf("### Seri anonsları"));
  assert.ok(section.startsWith("### Ses: ATLAS"), "CREDITS.md'de ATLAS bolumu yok");
  assert.ok(section.includes("apps/web/public/audio/atlas/"), "dosya yolu yok");
  assert.match(section, /MorbidAI/);
  assert.match(section, /ücretli[\s\S]*ticari\s+kullanıma izin var/);
  // Satirlar ucretli planla uretildi: "plana bagli" uyarisi yok.
  assert.doesNotMatch(credits, /plana bağlı|depends? on the (subscription )?plan/i);
  const english = credits.slice(credits.indexOf("## English summary"));
  assert.match(english, /\*\*Voice:\*\*[\s\S]*ATLAS[\s\S]*ElevenLabs[\s\S]*MorbidAI[\s\S]*paid ElevenLabs plan: commercial use is allowed/);
  assert.match(i18n.tr["credits.game.body"], /ATLAS seslendirmesi/);
  assert.match(i18n.en["credits.game.body"], /ATLAS voice/);
  assert.match(i18n.tr["credits.group.ai.note"], /ATLAS/);
  assert.match(i18n.en["credits.group.ai.note"], /ATLAS/);
});

test("seri anonslari: GRANTED gelistirici kaydi, oteki sekizi ATLAS'in sesi; CREDITS.md ve ekran notu bunu soyluyor", async () => {
  const { KILL_STREAK_VOICE_URLS } = await import("../packages/shared/dist/index.js");
  const atlasSection = credits.slice(credits.indexOf("### Ses: ATLAS telsiz anonsları"), credits.indexOf("### Seri anonsları"));
  const developerSection = credits.slice(credits.indexOf("### Seri anonsları"), credits.indexOf("### Düşman sprite"));
  for (const [tier, url] of Object.entries(KILL_STREAK_VOICE_URLS)) {
    const file = url.slice(url.lastIndexOf("/") + 1);
    assert.ok(existsSync(new URL(`../apps/web/public/${url}`, import.meta.url)), `${tier}: ${url} pakette yok`);
    if (tier === "granted") {
      assert.ok(developerSection.includes(`apps/web/public/${url}`), "GRANTED gelistirici bolumunde");
    } else {
      assert.ok(atlasSection.includes(file), `${file} ATLAS bolumunde yok`);
    }
  }
  assert.ok(!credits.includes("kill-streak-deep.mp3") && !credits.includes("streak-unstopable.mp3"), "kaldirilan klipler listede kalmadi");
  const english = credits.slice(credits.indexOf("## English summary"));
  assert.match(english, /kill-streak announcer lines[\s\S]*ATLAS's voice/);
  assert.match(i18n.tr["credits.group.voice.note"], /seri/);
  assert.match(i18n.en["credits.group.voice.note"], /kill-streak/);
});

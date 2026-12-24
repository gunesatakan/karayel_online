# Emeği geçenler ve varlık lisansları

Nexhold'un oyunla birlikte dağıtılan (ya da oyunun yüklediği) sanat, ses,
müzik, yazı tipi ve yazılım kaynakları. Bu dosya ile `apps/web/src/credits.ts` aynı
kaynak listesini taşır; oyundaki **Emeği geçenler** ekranı o modülden çizilir.
`tests/credits.test.mjs` modüldeki her kaynağın adını, yazarını, lisansını ve
bağlantısını burada arar. Yeni bir varlık eklerken ikisine de yazın.

Son denetim: 2026-10-07 (git geçmişi, dosya meta verisi, `docs/` ve `tools/`).

## Yapım

Tasarım ve geliştirme: gunesatakan.

Oyunun kendi kodunda üretilenler (üçüncü taraf kaynak yok):

- Prosedürel kule dokuları, oyuncu/mermi/drone dokuları, ışık ve parçacık
  efektleri (`apps/web/src/scenes/PreloaderScene.ts`, `apps/web/src/vfx/`).
- Operatör mühürleri (altıgen SVG çerçeve ve baş harfler, `apps/web/src/menu-ui.ts` `renderSigil`).
- Arayüz, ödül ve uyarı sesleri (Web Audio sentezi, `apps/web/src/feedback-director.ts`).
- Uygulama simgesi `apps/web/public/icon.svg` ve `apps/web/public/manifest.webmanifest`
  (elle yazılmış basit SVG şekilleri, 2026-06-11).

## Üçüncü taraf kaynaklar

### Ses efektleri

Vuruş, kule atışı, kritik, infaz ve öldürme sesleri (`apps/web/public/audio/sfx/*.mp3`).
Öldürme sesi bir "portal": yarık açılıp düşmanı yutuyor; Sci-Fi gürültü ve
uğultu kayıtları ile Impact darbelerinin katmanlı karışımı
(`tools/sfx-portal.mjs`). `tools/build-sfx.mjs` bu paketlerden kesiyor; dosya
dosya kaynak `apps/web/public/audio/sfx/manifest.json`, lisans notu
`apps/web/public/audio/sfx/LICENSE.txt`.

| Eser | Yazar | Lisans | Bağlantı |
|---|---|---|---|
| Impact Sounds | Kenney | CC0 1.0 | https://kenney.nl/assets/impact-sounds |
| Sci-Fi Sounds | Kenney | CC0 1.0 | https://kenney.nl/assets/sci-fi-sounds |
| 25 CC0 bang / firework SFX | rubberduck | CC0 1.0 | https://opengameart.org/content/25-cc0-bang-firework-sfx |
| 50 CC0 Sci-Fi SFX | rubberduck | CC0 1.0 | https://opengameart.org/content/50-cc0-sci-fi-sfx |
| 60 CC0 Sci-Fi SFX | rubberduck | CC0 1.0 | https://opengameart.org/content/60-cc0-sci-fi-sfx |

Vuruş, atış ve kritik sesleri sinematik: rubberduck'ın patlama ve top atışı
kayıtlarından tok darbe, Kenney metal gövdesi ve kısa metalik yankı.

CC0 1.0: http://creativecommons.org/publicdomain/zero/1.0/ . Atıf istemiyor;
yine de teşekkürler: Kenney ve rubberduck.

### Yazı tipleri

Google Fonts'tan yükleniyor (`apps/web/index.html`); pakette font dosyası yok.
CSS'teki `Inter`, `Exo 2`, `Segoe UI` vb. yalnızca yedek sistem yazı tipleri,
yüklenmiyor.

| Eser | Yazar | Lisans | Bağlantı |
|---|---|---|---|
| Cinzel | Natanael Gama | SIL OFL 1.1 | https://fonts.google.com/specimen/Cinzel |
| Rajdhani | Indian Type Foundry | SIL OFL 1.1 | https://fonts.google.com/specimen/Rajdhani |
| Share Tech Mono | Carrois Apostrophe | SIL OFL 1.1 | https://fonts.google.com/specimen/Share+Tech+Mono |

SIL Open Font License 1.1: https://openfontlicense.org

### Üretken yapay zekâ

| Eser | Yazar | Lisans | Bağlantı |
|---|---|---|---|
| gpt-image | OpenAI | OpenAI Terms of Use | https://openai.com/policies/terms-of-use |
| Suno | Suno, Inc. | Suno Terms of Service | https://suno.com |
| ElevenLabs | ElevenLabs | ElevenLabs Terms of Service | https://elevenlabs.io |

Kanıt: `apps/web/public/images/melis-creepy-unstoppable.png` içinde imzalı bir
C2PA bildirimi var (üretici "OpenAI Media Service API", araç `gpt-image`,
`digitalSourceType: trainedAlgorithmicMedia`, 2026-06-23). itch.io sayfasında
"Generative AI disclosure" alanı, Steam'de içerik anketindeki yapay zekâ
beyanı bu yüzden "evet, grafik" olarak doldurulmalı. Lobi müziği Suno ile
üretildi (aşağıda "Müzik: Last Stand"), ATLAS telsiz anonsları ElevenLabs ile
seslendirildi (aşağıda "Ses: ATLAS telsiz anonsları"); beyan "evet, grafik, müzik ve ses" olur.

### Yazılım

| Eser | Yazar | Lisans | Bağlantı |
|---|---|---|---|
| Phaser | Richard Davey, Phaser Studio Inc. | MIT | https://phaser.io |
| Colyseus | Endel Dreyer | MIT | https://colyseus.io |
| Bounty Board Arcade SDK | Bounty Board | MIT | https://www.bountyboard.gg/arcade/sdk |

## Geliştirici yapımı varlıklar

Aşağıdaki görsel, ses ve müzik varlıklarını geliştirici (gunesatakan) kendisi
üretti. Bazı görseller, lobi müziği ve ATLAS seslendirmesi üretken yapay zekâ araçlarıyla yapıldı. Üçüncü taraf lisans
gerektiren kaynaklar yukarıdaki bölümlerde ayrıca listelendi. Aşağıdaki liste
kaydın eksiksiz olması için dosya yollarını gruplar hâlinde tutuyor.

### Yapay zekâ beyanı

Oyunun bazı görselleri (düşman ve kule sprite'ları, menü ve operatör görselleri)
üretken yapay zekâ araçlarıyla oluşturuldu; bunlardan biri yukarıda belirtilen
OpenAI gpt-image, AttackLord'un kuleleri ise Higgsfield üzerinden Nano Banana. Lobi müziği "Last Stand" geliştirici tarafından Suno ile
üretildi. Oyun içi yapay zekâ komutan ATLAS'ın telsiz anonsları geliştirici
tarafından ElevenLabs ile seslendirildi (anlık ses klonu "MorbidAI"). Yapay zekâ
artık grafikte, müzikte **ve** seste kullanılıyor: mağaza sayfalarındaki yapay
zekâ beyanı (itch.io "Generative AI disclosure", Steam içerik anketi) "evet,
grafik, müzik ve ses" olarak doldurulur.

### Müzik: Last Stand (lobi)

Ana menüde (alt ekranlar dahil) ve co-op bekleme odasında, ilk dokunuştan sonra
döngüde çalan tek parça. Maç başlarken ~600 ms'de susuyor; maçta yalnızca
aşağıdaki dalga müziği var. Çalma mantığı `apps/web/src/menu-music.ts`.

| Eser | Yazar | Lisans | Bağlantı |
|---|---|---|---|
| Last Stand | gunesatakan (aliatakangunes) | Suno free plan: non-commercial use only | https://suno.com |

- Dosya: `apps/web/public/audio/music/last-stand.mp3` (3:45, 44,1 kHz stereo,
  128 kb/s, ~-18 LUFS; gömülü kapak ve etiketler çıkarıldı, sondaki ~0,6 sn
  sessizlik döngü için kırpıldı).
- Kaynak: geliştiricinin Suno ile ürettiği kayıt (ID3: sanatçı "aliatakangunes",
  yorum "made with suno", 2026-10-07).
- **Lisans sınırı:** parça Suno'nun ücretsiz planıyla üretildi. Suno şartlarına
  göre ücretsiz planda üretilen parçalar yalnız ticari olmayan amaçlarla
  kullanılabilir; sonradan ücretli plana geçmek geriye dönük hak vermez. Bu
  yüzden yalnız ödemesi ve bağışı kapalı ücretsiz yayında (itch.io kapalı test)
  kullanılır. Reklamlı ya da ücretli yayından (CrazyGames, Steam, Google Play)
  önce ücretli planla yeniden üretilmeli ya da CC0 bir parçayla değiştirilmeli.

### Müzik: dalga parçaları (maç)

Geliştiricinin kendi yaptığı iki parça (lisanslı, kullanım sınırı yok). Yalnızca
belirli dalgaların savaşında, müzik kaydırıcısı varsayılandayken %30 seste
boşluksuz döngüde çalıyor; dalga temizlenince ve maç bitince sönüyor. Diğer
dalgalar müziksiz. Çalma mantığı `apps/web/src/wave-music.ts` (WebAudio döngüsü).

| Parça | Dalgalar | Dosya |
|---|---|---|
| TRACK_01 | 6, 10, 14, 18 | `apps/web/public/audio/music/track-01.mp3` (25,7 sn; döngü 1,712–25,713 sn) |
| TRACK_02 | 4, 9, 16 | `apps/web/public/audio/music/track-02.mp3` (26,7 sn; döngü 4,678–26,734 sn) |

- Döngü noktaları müziğin kendi tekrarından ölçüldü (tizgesel benzerlik ve vuruş
  hizası); dosya döngü sonunda bitiyor, son 0,18 sn döngü başından önceki
  0,18 sn ile eşit güçte harmanlandı. Döngü başından öncesi giriş, bir kez çalar.
  44,1 kHz stereo, 160 kb/s.

### Müzik: ticari kayıtlar (kaldırıldı)

İki arka plan parçası lisanssız ticari kayıttı ve oyundan kaldırıldı. Yerlerine
yukarıdaki dalga parçaları geldi.

| Dosya | Not | Durum |
|---|---|---|
| `apps/web/public/audio/background-theme.mp3` | Ticari oyun müziği (ID3: Chipzel, "Courtesy"). | Kaldırıldı |
| `apps/web/public/audio/zeynep-theme.mp3` | Ticari şarkı (ID3: Dynoro, "Zver"). | Kaldırıldı |

### Ses: ATLAS telsiz anonsları

Oyun içi yapay zekâ komutan ATLAS'ın Türkçe telsiz anonsları (karşılama, dalga
başı ve sonu, nexus uyarıları, kule kaybı, övgü, yenilgi ve zafer; 10 kategori,
61 satır). Geliştirici ElevenLabs ile üretti: anlık ses klonu (Instant Voice
Clone) "MorbidAI", ücretli ElevenLabs planı. Telsiz efekt zinciri
`tools/build-atlas-voices.py` ve `tools/atlas-voice-preset.json`'da. Çalma
mantığı `apps/web/src/atlas-voice.ts`.

| Eser | Yazar | Lisans | Bağlantı |
|---|---|---|---|
| ATLAS voice lines | gunesatakan (ElevenLabs Instant Voice Clone "MorbidAI") | ElevenLabs paid plan: commercial use allowed | https://elevenlabs.io |

- Dosyalar: `apps/web/public/audio/atlas/<kategori>/<kategori>-NN.mp3` ve
  `apps/web/public/audio/atlas/manifest.json` (mono, 64 kb/s MP3, ~-18 LUFS,
  gerçek tepe ≤ -1,5 dBTP; `tools/build-atlas-voice.mjs` üretiyor).
- Kaynak (pakete girmiyor): `assets-src/atlas/` (efekt zinciri uygulanmış
  192 kb/s ustalar).
- **Lisans:** satırlar ücretli bir ElevenLabs planıyla üretildi; ticari
  kullanıma izin var.
- **Seri anonsları (ATLAS):** öldürme serisi kademelerinin sekiz İngilizce
  anonsu da ATLAS'ın sesi; aynı ses klonu, aynı ücretli plan, aynı yapay zekâ
  beyanı. Dosyalar `apps/web/public/audio/streak-notbad.mp3`,
  `streak-good.mp3`, `streak-unstoppable.mp3`, `streak-rampage.mp3`,
  `streak-slaughter.mp3`, `streak-legendary.mp3`, `streak-made-for-this.mp3`,
  `streak-what-are-you.mp3` (mono, 64 kb/s MP3, ~-18 LUFS;
  `tools/build-streak-voice.mjs` üretiyor). Kaynak (pakete girmiyor):
  `assets-src/streak/`.
- **ATLAS'ın ara sözleri:** aşama başına üç satır (1. aşama: "every little
  part of you", "I gave you mind", "let them fear you"; 2. aşama: "my finest
  work", "yours is listening", "I designed you"); aynı ses klonu, aynı ücretli
  plan. Dosyalar `apps/web/public/audio/atlas-ambient/*.mp3` ve
  `manifest.json` (mono, 64 kb/s MP3, ~-18 LUFS; `tools/build-dialogue-voice.mjs`
  üretiyor). Kaynak (pakete girmiyor): `assets-src/atlas-ambient/`. Çalma
  mantığı `apps/web/src/atlas-ambient.ts`.
- **ATLAS–VESAYET konuşmaları:** ATLAS ile düşman yapay zekâ VESAYET'in altı
  senaryolu konuşması (20 satır). ATLAS satırları aynı ses klonu; VESAYET'in
  sesi de geliştiricinin ElevenLabs ile, aynı ücretli planla ürettiği ses
  (ticari kullanıma izin var). Efekt zinciri (faz, yankı, kısa oda)
  `assets-src/dialogue/apply_effects.py`'de, ustalarda pişmiş. Dosyalar
  `apps/web/public/audio/dialogue/conv-N/NN-<konuşmacı>.mp3` ve
  `apps/web/public/audio/dialogue/manifest.json` (mono, 64 kb/s MP3,
  ~-18 LUFS; `tools/build-dialogue-voice.mjs` üretiyor). Kaynak (pakete
  girmiyor): `assets-src/dialogue/`. Çalma mantığı `apps/web/src/atlas-dialogue.ts`.

| Eser | Yazar | Lisans | Bağlantı |
|---|---|---|---|
| VESAYET voice lines (ATLAS–VESAYET dialogues) | gunesatakan (ElevenLabs) | ElevenLabs paid plan: commercial use allowed | https://elevenlabs.io |

### Seri anonsları

Geliştirici yapımı ses kaydı (GRANTED kademesi; ATLAS satırlarıyla aynı
yükseklikte yeniden kodlandı, ustası `assets-src/streak/streak-granted_developer.mp3`):

- `apps/web/public/audio/streak-granted.mp3`

Öteki seri kademelerinin anonsları ATLAS'ın sesi (yukarıda "Ses: ATLAS telsiz anonsları").

### Düşman sprite'ları

Altı ırkın 24 görseli, 512×512 PNG; geliştirici yapımı.

| Irk | Dosyalar |
|---|---|
| Meka (`meka`) | `apps/web/public/images/enemies/enemy-grunt.png`, `enemy-brute.png`, `enemy-runner.png`, `enemy-shooter.png` |
| Golem (`golem`) | `apps/web/public/images/enemies/enemy-golem-{grunt,brute,runner,shooter}.png` |
| Uzay böceği (`spaceBug`) | `apps/web/public/images/enemies/enemy-spaceBug-{grunt,brute,runner,shooter}.png` |
| Düşmüş (`fallen`) | `apps/web/public/images/enemies/enemy-fallen-{grunt,brute,runner,shooter}.png` |
| Dördüncü boyut (`fourthDimensional`) | `apps/web/public/images/enemies/enemy-fourthDimensional-{grunt,brute,runner,shooter}.png` |
| Kutsal koruyucu (`holyGuardian`) | `apps/web/public/images/enemies/enemy-holyGuardian-{grunt,brute,runner,shooter}.png` |

### Kule görselleri

- `apps/web/public/images/towers/tower-zeynep-1.webp`, `tower-zeynep-2.webp`, `tower-zeynep-3.webp`, `tower-zeynep-6.webp`, `tower-zeynep-7.webp`
- `apps/web/public/images/towers/tower-warrior-1-levels-1-4.webp`, `apps/web/public/images/towers/tower-warrior-1-levels-5-9.webp`, `apps/web/public/images/towers/tower-warrior-1-level-10.webp` (Takipçi; geliştirici yapımı, Higgsfield üzerinden Nano Banana ile; diske ortalanıp 128×128'e küçültüldü)
- `apps/web/public/images/towers/tower-warrior-2-levels-1-4.webp`, `apps/web/public/images/towers/tower-warrior-2-levels-5-9.webp`, `apps/web/public/images/towers/tower-warrior-2-level-10.webp` (Sunucu; geliştirici yapımı, Higgsfield üzerinden Nano Banana ile; diske ortalanıp 128×128'e küçültüldü (reaktörün arklarını oyun canlı çiziyor))
- `apps/web/public/images/towers/tower-warrior-4-levels-1-4.webp`, `apps/web/public/images/towers/tower-warrior-4-levels-5-9.webp`, `apps/web/public/images/towers/tower-warrior-4-level-10.webp` (Obsesyon; geliştirici yapımı, Higgsfield üzerinden Nano Banana ile; diske ortalanıp 128×128'e küçültüldü)
- `apps/web/public/images/towers/tower-warrior-5-levels-1-4.webp`, `apps/web/public/images/towers/tower-warrior-5-levels-5-9.webp`, `apps/web/public/images/towers/tower-warrior-5-level-10.webp` (Debug Lazer; geliştirici yapımı, Higgsfield üzerinden Nano Banana ile; diske ortalanıp 128×128'e küçültüldü)
- `apps/web/public/images/towers/tower-warrior-6-levels-1-4.webp`, `apps/web/public/images/towers/tower-warrior-6-levels-5-9.webp`, `apps/web/public/images/towers/tower-warrior-6-level-10.webp` (Ucube; geliştirici yapımı, Higgsfield üzerinden Nano Banana ile; diske ortalanıp 256×256'e küçültüldü)

### Menü ve operatör görselleri

- `apps/web/public/images/splash-siege.webp`, `splash-siege-sm.webp` (ana menü arka planı)
- `apps/web/public/images/zeynep-puppet-hands.png` (Zeynep'in operatör mührü ve kukla elleri)
- `apps/web/public/images/melis-creepy.png`, `melis-creepy-legend.png` (Melis'in operatör mührü ve seri görseli)
- `apps/web/public/images/melis-creepy-unstoppable.png` (OpenAI gpt-image; yukarıdaki "Görsel üretim" bölümüne bakın)
- `apps/web/public/images/attacklord-icon-256.webp`, `apps/web/public/images/attacklord-icon-128.webp` (AttackLord'un operatör mührü: üç mor enerji bıçağı; geliştirici yapımı, üretken yapay zekâ ile; kaynak görselin saydam arka planı korunup web boyutlarına küçültüldü)

## Notlar

- Yazı tipleri `fonts.googleapis.com` üzerinden yükleniyor; bu, oyuncunun IP
  adresini Google'a gönderir. AB'de bu konu dava konusu oldu; `PRIVACY.md`'de
  belirtmek ya da yazı tiplerini pakete koymak (OFL izin veriyor) düşünülebilir.
- `apps/web/dev/tower-sheet.html` yalnızca geliştirme sayfası; üretim paketine girmiyor.

---

## English summary

This file and `apps/web/src/credits.ts` carry the same source list; the in-game
**Credits** screen renders from that module, and `tests/credits.test.mjs`
checks that every source in the module appears here.

**Original / generated in-repo:** procedural tower, unit and VFX textures;
operator sigil frames; synthesized interface sounds; `icon.svg` and the web
manifest.

**Third-party, known licence:**

- Sound effects: Kenney "Impact Sounds" and "Sci-Fi Sounds" (hits, tower shots, crits,
  the execute cue and the "portal" enemy death sound, layered from Sci-Fi noise
  and hum recordings and Impact thumps), and rubberduck's "25 CC0 bang / firework SFX",
  "50 CC0 Sci-Fi SFX" and "60 CC0 Sci-Fi SFX" (OpenGameArt; the bangs and cannon shots
  under the cinematic hits and tower shots). All CC0 1.0 (see `apps/web/public/audio/sfx/LICENSE.txt`).
- Typefaces (loaded from Google Fonts): Cinzel (Natanael Gama), Rajdhani
  (Indian Type Foundry), Share Tech Mono (Carrois Apostrophe). All SIL OFL 1.1.
- Generative AI: OpenAI gpt-image, under the OpenAI Terms of Use
  (`melis-creepy-unstoppable.png` carries a C2PA manifest), Suno, under
  the Suno Terms of Service (the lobby music), and ElevenLabs, under the
  ElevenLabs Terms of Service (the ATLAS voice lines). Declare generative AI on
  itch.io and Steam.
- Software: Phaser (MIT), Colyseus (MIT), Bounty Board Arcade SDK (MIT).

**Created by the developer (gunesatakan):** the GRANTED streak clip, all 24
enemy sprites, the tower sprites, the splash art, the Zeynep hands, the
Melis portraits, the AttackLord operator icon (`attacklord-icon-*.webp`) and
the lobby music were made by the developer. Some of the
visuals, the lobby music and the ATLAS voice were made with generative AI tools.

**Voice:** the in-game AI commander ATLAS (Turkish radio lines: welcome, wave
start and clear, nexus warnings, tower lost, praise, defeat and victory) was
voiced by the developer (gunesatakan) with ElevenLabs, using an Instant Voice
Clone ("MorbidAI"), on a paid ElevenLabs plan: commercial use is allowed.
Shipped files: `apps/web/public/audio/atlas/` (built by
`tools/build-atlas-voice.mjs` from `assets-src/atlas/`, which is not shipped).
The kill-streak announcer lines (NOT BAD, GOOD, UNSTOPPABLE, RAMPAGE,
SLAUGHTER, LEGENDARY, I MADE YOU FOR THIS, WHAT ARE YOU) are ATLAS's voice too,
made the same way under the same paid plan: `apps/web/public/audio/streak-*.mp3` except `streak-granted.mp3`
(built by `tools/build-streak-voice.mjs` from `assets-src/streak/`).
ATLAS's occasional remarks (three per stage on stages 1 and 2,
`apps/web/public/audio/atlas-ambient/`) and the scripted ATLAS–VESAYET
dialogues (`apps/web/public/audio/dialogue/`, both built by
`tools/build-dialogue-voice.mjs` from `assets-src/atlas-ambient/` and
`assets-src/dialogue/`, not shipped) are ElevenLabs voices too: ATLAS's lines
use the same clone, and the enemy AI VESAYET was voiced by the developer with
ElevenLabs on the same paid plan: commercial use is allowed.

**Music:** "Last Stand" by gunesatakan (aliatakangunes), generated with Suno AI
(`apps/web/public/audio/music/last-stand.mp3`). It plays as lobby music on the
main menu and in the co-op waiting room after the first tap, and fades out when
a match starts. The Turkish section above keeps the full file lists.
It was made on Suno's free plan, so it is licensed for non-commercial use only:
it may ship only in free builds with payments and donations off (the itch.io
closed test) and must be regenerated on a paid plan or replaced before any
ad-supported or paid release.

**Wave music:** in matches, two of the developer's own tracks loop during the fights of waves 4, 6, 9, 10, 14, 16 and 18
(TRACK_01 on waves 6, 10, 14, 18; TRACK_02 on waves 4, 9, 16;
`apps/web/public/audio/music/track-01.mp3`, `track-02.mp3`). Made and licensed
by the developer, no usage limit. Other waves have no music.

**Removed:** the two commercial music tracks (Chipzel "Courtesy"; Dynoro
"Zver") are no longer shipped.

**AI disclosure:** some of the game's artwork (enemy and tower sprites, menu
and operator images) was created with generative AI tools, including OpenAI
gpt-image, the lobby music ("Last Stand") was generated with Suno AI, and the
ATLAS radio voice lines were generated with ElevenLabs. AI is used in graphics,
music and voice. Store-page AI disclosures (itch.io "Generative AI disclosure",
Steam content survey) are answered "yes, graphics, music and voice".

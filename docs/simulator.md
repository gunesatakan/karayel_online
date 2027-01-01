# Simülatör

Denge simülatörü artık oyunun **gerçek sunucu odasını** (`MatchRoom`) oynatır. Eski soyut ekonomi/DPS modeli oyundan kopmuştu (başlangıç altını 360 sanıyordu, seviye altın bedelini, isabeti, dönüş hızını, menzili, kontrolü, yerleşimi, ırkları ve lojistiği görmüyordu). Yeni simülatörde kural kopyası yok: her kural odanın kendisinden gelir, oyun değiştikçe simülatör kendiliğinden günceldir.

> **Güncelleme 2027-01-01 (namlu hedefe tam dönmeden ışın yok):** aşama 1, operatör başına aynı 16 tohum, önce → sonra: AttackLord 7/16 → 5/16 zafer (ortalama dalga 7,0 → 6,4; lazerin hasar payı %77 → %68), ZentaX 3/16 → 4/16 (7,1 → 6,9). Az tohum: kaba yön.
>
> **Güncelleme 2026-12-31 (düşman hızı 1,2 kat, doğum takvimi 0,7 → 0,42):** aşama 1, operatör başına aynı 8 tohum, önce → sonra: AttackLord 5/8 → 2/8 zafer (ortalama dalga 8,5 → 6,4), ZentaX 2/8 → 1/8 (8,4 → 7,1). Takvim 0,5 olsaydı sonuç aynıydı (toplam 3/16). Az tohum: kaba yön.
>
> **Güncelleme 2026-12-30 (10 dalga, mola):** bot her dalga sonu molasında kartlarını seçiyor, mağazadan alıyor ve kuruyor. Dalga sayıları artık 10 üzerinden (iki eski dalga bir dalga). Aşama 1, 8 tohum, `standard` politika: AttackLord 8/8 zafer (nexus canı ortalama 59), ZentaX 3/8 zafer (ortalama 8,9. dalga). Az tohum: yalnız kaba yön gösterir. Aşağıdaki sayılar 20 dalgalık düzenlerin ölçümü.

> **Güncelleme 2026-12-25 (tek nexus, aralıksız akış, sandık):** bot artık üs kurmuyor; nexusu sunucu sol alt köşeye koyuyor. Halka yalnız nexusun üst ve sağ yüzünü kapatan bir L (2 × (2 + yarıçap) parça; yarıçap 1x arenada 5, 2x arenada 7). Kapı varsayılan olarak nexusa en uzak köşede (`--gates corner`), öteki seçenek `facing`; `--base` ve `--gates away` kalktı. Bot dalga aralarını beklemiyor: işlerini akarken yapıyor, sandığı kendi parasıyla açıp genel ve kule eşyası alıyor. Aşağıdaki "Üs düzeninde yerleşim" ve doğrulama tabloları eski düzenin ölçümüdür.
>
> Aynı botla ölçüm (aşama 1, kuruluş başına 6 tohum, ulaşılan dalga): önceki sürüm (`6a03bfdd`) Atakan 4-7, Zeynep 4-9; yeni sürüm Atakan 6-7, Zeynep 8-13. Az tohum ve botun politikası da uyarlandı: yalnız kaba yön gösterir.

## Nasıl çalışır

`tools/sim/` altında:

| Dosya | Görevi |
|---|---|
| `world.mjs` | Tohumlu dünya: maç süresince `Date.now`, `performance.now` sanal saat, `Math.random` tohumlu üreteç; maç bitince eski hallerine döner. |
| `match.mjs` | Bot maçı sürücüsü. Odayı sunucunun kendi yoluyla kurar (`setupRoom` → `onJoin` → solo için doğrudan başlatma, co-op için lobi hazır + başlat); nexusu sunucu koyar. Tick'i 60 Hz (`1000/60` ms, Colyseus varsayılanı) doğrudan çağırır, ölçümleri toplar. |
| `policies.mjs` | Botlar ve kuruluş tarifleri. Bot odaya **yalnızca istemci mesajlarıyla** dokunur; mesajlar odanın kayıtlı işleyicilerinden (`onMessageHandlers`) geçer: gövde düzeltme, hız sınırı ve aşama kapısı gerçek oyundaki gibi. |
| `layout.mjs` | Botun harita okuması (üs düzeni, `docs/us-duzeni.md`): üssün yeri, halka planı (üssün çevresinde duvar halkası, açık kenara bakan yüzün köşesinde kapı), kapı yolları, düşmanın yolu (sürünün öğrenilmiş yolu: odanın görüşle gezinme alanı yürütülerek) ve uçuş çizgileri, kule yuvaları, kara yolunun açık kalıp kalmadığı (BFS). Yerleştirme geçerliliğini odanın `canPlaceTower`ına, üs yerini paylaşılan `getBasePlacementIssue`a sorar; üsleri ve açık kenarları snapshot'ın gösterdiğinden okur (`bases`, `team.edges`, `team.newEdges`). |
| `scoring.mjs` | Kart/eşya seçim puanı (karar sezgisi; etkiyi oda uygular). |
| `jobs.mjs`, `worker.mjs` | İş tanımı → maç; işleri çekirdeklere dağıtan iş parçacığı havuzu. |
| `replay.mjs` | Bağımsız yeniden oynatma: kaydedilen mesajları botsuz, msgpack ile kodlayıp odanın `_onMessage`ına (Colyseus'un soketten gelen mesajı işlediği yer) ham bayt olarak verir. |
| `validate.mjs` | Doğrulama: kimlik, belirlenimcilik, snapshot, hızlı kip hatası, performans. |
| `quick.mjs` | Eski soyut model (**yaklaşık**), `--mode quick`. |

Üretimde oynanan gerçek maçların kaydı ve yeniden oynatılması (tohumlu oda, kayıttaki saat ve mesajlar, parmak izi doğrulaması, profil): `docs/debug-recorder.md`, araçlar `tools/debug/`.

Değişen yalnızca dış dünya: saat sanal, zar tohumlu, ağ yayını kapalı (`broadcast` boş, snapshot/perf yayını tetiklenmiyor; bunun sonucu değiştirmediği ölçüldü, aşağıda). **Mermi ve enerji yapay olarak doldurulmaz**: işçiler, reaktör, fabrika, depo, taşıma gerçek oyundaki gibi çalışır. Tek kolaylık `--unsafe-free-logistics` bayrağıdır (varsayılan kapalı; açılırsa her tick mermi/enerji dolar ve rapor `unsafe: ["freeLogistics"]` ile işaretlenir). Yalnızca "lojistik olmasa ne olurdu" karşılaştırması içindir.

## Kullanım

Önce derleme (simülatör `apps/server/dist` ve `packages/shared/dist` okur):

```
npm run build:server
```

Tek operatör, aşama, tohumlar:

```
node tools/simulate.mjs --operator warrior --stage 1 --seeds 20 --policy standard
node tools/simulate.mjs --operator zeynep --stage 3 --seeds 50 --build hiza --json sonuc.jsonl
node tools/simulate.mjs --operator warrior --players 2 --partner-build hiza --seeds 10
node tools/simulate.mjs --operator warrior --stage 1 --seeds 20 --waves 5          (5. dalgada dur)
node tools/simulate.mjs --mode quick --operator warrior --stage 1 --seeds 1000     (YAKLAŞIK)
```

Seçenekler: `--seed N` (ilk tohum), `--policy` (aşağıda), `--build` (kuruluş), `--cards greedy|random|worst|focus:<eksen>`, `--shop greedy|random|none`, `--spacing isolated|trio|cluster`, `--no-walls`, `--gates corner|facing` (halkanın kapısı; aşağıda), `--no-skills`, `--no-hire`, `--servers N` (Atakan: N Sunucu; aşağıda), `--server-at N` (Sunucu kaçıncı savaş kulesinden sonra; 3), `--players 2` (ikinci oyuncu diğer operatör), `--workers N` (iş parçacığı; varsayılan çekirdek−1), `--json dosya` (koşu başına bir satır JSON), `--help`. Ölçüm bayrakları (GÜVENSİZ, raporun `unsafe` alanında işaretli): `--unsafe-free-logistics` (mermi/enerji her tick dolu), `--unsafe-immortal-base` (üs ölmez; 20 dalganın tamamı ölçülür), `--unsafe-server-level N` (Sunucu'lar deneyim harcamadan N. seviyede).

Çıktı: tohumlar üzerinden özet tablo (ortalama / medyan / p10 / p90 / min / max) — ulaşılan dalga, üs canı, sızıntı, öldürme, son DPS, kazanılan/harcanan/kalan altın, kalan deneyim, kayıp yapı, duvar, alınan işçi, maç süresi; kule türüne göre hasar payı, sık kartlar ve eşyalar, dalga başına ortalama sızıntı.

Koşu raporu (`--json`) alanları: `status` (`victory` / `defeat` / `stalled` / `capped`), `result` (`win`/`loss`), `waveReached` (temizlenen son dalga), `nexusHp` (ayakta üslerin canları toplamı; telde `team.health`), `bases[]` (üs kayıtları: sahibi, yeri, canı, düştü mü), `kills`, `leaks`, `leaksPerWave`, `waves[]` (dalga başına sızıntı, can kaybı, öldürme, üs canı, kule/duvar sayısı, kule hasarı, savaş saniyesi, DPS), `dpsFinal` (son üç dalganın kule hasarı / savaş saniyesi, duvar saati), `damageByTower`, `towersLost` (yıkılan yapılar, tür kırılımıyla), `wallsBuilt`, `wallsEnd`, `towersEnd`, `players[]` (altın kazanılan/harcanan/kalan, deneyim, kartlar, eşyalar, alınan işçi), `builds`, `decisions` (botun kararları: üs, plan, kapı, kur, yükselt, kart, satın al, işçi), `ticks`, `gameSeconds`, `wallSeconds`, `stall` (donmuş düşman bilgisi).

Kuruluş karşılaştırması aynı sürücüyü kullanır: `npm run compare:builds` (bkz. `docs/build-comparison.md`).

Doğrulama: `node tools/sim/validate.mjs` (hepsi) ya da `--identity`, `--determinism`, `--snapshots`, `--quick 20`, `--perf`.

## Botlar

Bir bot ilk hazırlıkta ve her dalga geçişinde sırayla: yeni açılan kenarın kapısını açar, eksik duvarı kurar, kaynak binalarını kurar/yükseltir, işçi alır, onarır, mağazadan alır ve eşyaları takar, kule yükseltir/kurar, sonra "devam" der. Savaşta 0,1 sn'de bir becerileri, 2 sn'de bir acil işleri (duvar, onarım, bol altında kule) yapar.

- **Yerleşim (halka):** üssün çevresinde `getRingRadius` kare uzakta kapalı duvar halkası (1x arenada 3: halka 8×8, 32 duvar parçası). Kapı (2 parça, üssün genişliği) açık kenara (`team.edges`) bakan yüzün köşesinde, fırıldak gibi (üst yüz sol, sağ yüz üst, alt yüz sağ, sol yüz alt köşe). Düşman (görüşle gezinme, `docs/us-duzeni.md`) halkanın yüzünü ve kapıyı gördüğü anda kapıya yöneliyor; ortak hafızayla arkadan gelenler kapıya baştan gidiyor, içeride köşeden üsse iniyor. Kör gezinmede elin yarısı halkayı dolaşıyordu ve köşe kapı yolu uzatıyordu; görüşle gezinmede bu kazanç küçüldü (ölçüm aşağıda). Yeni kenar açılınca (`team.newEdges`; 5., 10., 15. dalga) o yüzün kapısındaki duvarlar satılır. Kurulum sırası: açık kenara bakan yüz, komşu yüzler, arka yüz. Kurulamayan parça (yasak bölgeye değen kenar; arena 6 Aralık'tan beri bölgesiz) delik kalır. Dört yüzün kapı yolu (kapı ağzından üsse, düşmanın kendi kuralıyla yürütülmüş) ve üs boş tutulur. Düşmanın yolu tahmin edilmez: her açık kenar karesinden, planlanan halka ve mevcut yapılarla sürünün öğrenilmiş yolu (odanın görüşle gezinme alanı, `computeGoalField` + `walkGoalField`, çapraz adım dahil) yürütülür -- ilk düşmanlar keşfediyor, sürünün çoğu bilinen haritada en kısa yoldan gidiyor; uçanlar doğdukları yerden üssün ortasına düz uçar. Savaş kuleleri halkanın içinde, menzildeki yol ağırlığına göre sıralanan yuvalara (iç yer dolarsa halkanın iki kare dışına kadar yürünmeyen kareler, düşük puanla); hava vurabilen kuleler uçuş çizgilerine de bakar. Atakan kuleleri yalnız (Chebyshev ≥ 2, yalnızlık ×1,5), Zeynep kuleleri üçgen üçlüler (dizilim). Kaynak binaları halkanın içinde, açık kapıların yolundan ve harita kenarından uzak. Her yerleştirmeden önce açık kenarların her doğum karesinden bir üsse kara yolu var mı diye bakılır. `--no-walls` halkasız yayılım (kuleler üssün çevresinde, düşmanın yürüdüğü karelere de); `--gates facing` kapı yüzün ortasında (üssün hizası), `--gates away` açık kenarın karşısındaki yüzde (karşılaştırma için).
- **Ekonomi:** reaktör, (mermi kulesi varsa) hammadde deposu + mühimmat fabrikası + hammadde taşıyıcısı. İşçi hedefi kulelerin tahmini enerji/mermi ihtiyacından; geçen dalganın kıtlığı ve bina stokları darboğazı söyler (bina doluyken kule açsa taşıyıcı, bina boşsa toplayıcı). Fabrika üretim hızı ihtiyacın altındaysa önce seviye. Altın yetiyorsa gelişmiş işçi. Toplayıcılar en güvenli düğümlere (`getNodeSafety`: halkanın içi, sonra halkanın iki kare yakını ve açık kenarlardan uzak, sonra gerisi), aynı kademede üsse en yakına.
- **Kartlar:** `greedy` (kapsamı da sayan kaba puan; zayıf elde bir yenileme), `random`, `worst`, `focus:<eksen>`. Haritada kare isteyen ya da nexus canıyla ödenen kartları (Bariyer, Ziftli Zemin, Riskli Yatırım) bot, eli yalnız onlardan oluşmadıkça seçmez.
- **Mağaza:** `greedy` (puan/fiyat), `random`, `none`; bütçe altının %35'i. Kule eşyası en iyi uygun kuleye takılır.
- **Beceriler:** "en öndeki" düşman üssüne en yakın olan (odanın "ilk" hedeflemesi gibi; dört kenardan gelen düşmanda derinlik yakınlığı söylemiyor). Atakan: Execute en öndeki bağışık olmayan düşmana; Metal Kalkan üssüne 4,5 kareden yakın kara düşmanının 0,7 kare önüne, üsse giden yoluna dik, beş kare; Yönlendirme en kalabalık noktaya. Zeynep: itibar yettikçe komutlar (hız/yavaşlatma/menzil). Ultiler şarj dolunca, kalabalıkta (≥ 6) ya da en öndeki üssüne 3 kareden yakınken (Zeynep: sütun ultisi en kalabalık sütuna, üssüne yakın düşman daha ağır).
- **Operatör bedeni:** ZentaX ve AttackLord'un bedeni işi vardığında yapar (kurulum, duvar, onarım, AttackLord becerileri, ultiler). Sürücü her bot mesajından hemen sonra bedenin kuyruğunu bitirir (`settleOperatorBody`: beden hedefe ışınlanır, iş aynı kuralla yapılır); uçuş 1 sn'nin altında ve botun karar aralığına göre önemsiz. Bedenin temas hasarı ve düşerse yenilgi kuralı tick'te aynen işler (rapor `defeat`). Yeniden oynatma (`replay.mjs`) aynı kısayolu kullanır.
- **Donmuş düşman:** 20 sn kımıldamayan düşmanın yanına en ucuz savaş kulesi (gerekirse uzaktaki ucuz kule satılarak).
- **Sunucu (Atakan):** `--servers N` (varsayılan 0) ile N Sunucu destek yuvasına, `--server-at` savaş kulesinden sonra (kuruluşun karışımında Sunucu varsa orada da). Bağ kuralı kalıcı (`relinkServers`): en çok hasar veren kule + ona en uzak kule; her kurulumdan sonra ve her hazırlık başında yeniden. Uzak çift alanlarını en az örtüyor: biri boştayken öteki en sık meşgul, Yük Dengeleme en çok orada işliyor (aşağıda).

Adlı politikalar: `standard` (= `greedy`), `random-cards`, `worst-cards`, `no-shop`, `random-shop`, `no-skills`, `no-walls`, `cluster`, `passive`. Kuruluşlar: `node tools/simulate.mjs --help`.

### Üs düzeninde yerleşim (ölçüm)

Aşama 1, aynı 60 tohum (1–60), `standard` politika, varsayılan kuruluş; ortalama ulaşılan dalga (6 Aralık 2026, commit `8450fe3` üstünde: arena bölgesiz, kaynak düğümleri her yere eşit olasılıkla):

| Yerleşim | Atakan | Zeynep |
|---|---:|---:|
| Halka, kapı açık kenara bakan yüzün köşesinde, puanlı üs yeri (**varsayılan**, tek oyunculu) | 5,70 | 6,68 |
| Aynı, sunucunun üs yeri (`--base server`) | 5,07 | 6,50 |
| Halka, kapı yüzün ortasında, üssün hizasında (`--gates facing`; sunucunun üs yeri) | 4,07 | 5,17 |
| Halka, kapı açık kenarın karşısındaki yüzde (`--gates away`; sunucunun üs yeri) | 5,15 | 6,25 |
| Halkasız (`--no-walls`; sunucunun üs yeri) | 5,02 | 5,60 |
| Eski bot (yukarıdan aşağı huni; üssünü sunucu kuruyor) | 3,25 | 3,98 |

Co-op (Atakan + Zeynep, aşama 1, 24 tohum, köşe kapı): sunucunun üs yeri 7,67, puanlı yer (halkalar ayrık, arkadaşa yer bırakan) 7,33; yakın üsler kuleleri paylaşıyor. Bu yüzden `auto`: yalnızken puanlı yer, co-op'ta sunucunun yeri. (Arena bölgeliyken, `f357272`: tek oyunculuda puanlı yer 5,70 / 6,42, sunucunun yeri 5,57 / 6,57, eşit; co-op 7,25 / 7,75.)

- Kapı yüzün ortasındayken düşman çapraz adımlarla üssün hizasına toplanıp kapıdan dümdüz giriyor; koridor 3 kare. Atakan'ın kısa menzilli yalnız kuleleri ona az değiyor: 3. dalgada ortalama 4,7 sızıntı (köşe kapıda 2,4, puanlı yerle 1,3), halkasızdan da kötü. Köşe kapıda düşman yüz boyunca yürüyor, yarısı halkayı dolaşıyor.
- Ölümlerin çoğu 5. dalgada (tamamı uçan, 34 düşman): ortalama 4–6 sızıntı, duvar fark etmiyor. Uçanlar kenardan üsse 7–11 karelik düz çizgide geliyor (eski düzende 24 satır).

**Görüşle gezinme (9 Aralık 2026).** Yukarıdaki tablo kör gezinmeyle ölçüldü. Düşman artık 4 kare görüyor, gördüklerini dalgada paylaşıyor ve üsse bilinen haritada en kısa yoldan gidiyor (`docs/us-duzeni.md`). Aynı 60 tohum, varsayılan yerleşim (erken dalga canı tabanıyla, `dac9ae2`): Atakan 5,1 → 4,7, Zeynep 6,8 → 6,5. Köşe kapı artık düşmanın yarısını halkada dolaştırmıyor: kapıyı gören düşman (ve ortak hafızayla arkadakiler) kapıya dümdüz iniyor, içeride üsse 3 karelik yol kalıyor. Atakan'ın kaybı yine 3. dalgada (sızıntı 4,0 → 5,3).
- Üssün yeri: kenara 4 kare yakın üs kötü, sonra açılan kenarın düşmanı halkanın dibinde doğuyor (gözlem, puanlı yerin ilk sürümüyle 60 tohum: Zeynep'te kenara ≥ 6 kare 6,8, 4–5 kare ~5,3 dalga); puan bu yüzden en yakın kenara uzaklığı en ağır sayıyor.

### Sunucu: Yük Dengeleme (ölçüm)

Aşama 1, aynı 120 tohum (1–120), `standard` politika, varsayılan kuruluş (`balanced`: 2 Debug Lazer, 1 Takipçi, 1 Obsesyon), tek oyunculu; Sunucu `--servers 1` ile destek yuvasında, 3. savaş kulesinden sonra, bağ kuralı en çok hasar veren kule + ona en uzak kule (8 Aralık 2026, Yük Dengeleme'nin gerçek uygulaması). Ortalama ulaşılan dalga ± standart hata, eşli fark aynı tohumla:

| Kurulum | Dalga | Eşli fark | Sızıntı d1–4 / d5 |
|---|---:|---:|---:|
| Sunucu'suz | 6,12 ± 0,17 | | 2,31 / 6,02 |
| Sunucu Sv 1 (%33, aktarımda oyun saniyesinde 12 enerji) | 6,24 ± 0,16 | +0,13 ± 0,20 | 1,87 / 5,87 |
| Sunucu Sv 10 (%100; `--unsafe-server-level 10`) | 6,28 ± 0,16 | +0,17 ± 0,20 | 1,46 / 6,03 |

- Maç başına ~106 aktarılan atış (12 tohumluk prob: ~13 mermi + ~93 Debug Lazer ışını; en çok hasar veren kule çoğu maçta lazer), aktarılan mermilerin %65'i çarpıyor, aktarım toplam hasarın %3,8'i. Sunucu'nun enerjisi bağlı kulenin boş anlarının ~%9'unda yetmiyor.
- Kazanç ilk dalgalarda (1–4. dalga sızıntısı 2,31 → 1,87 → 1,46); 5. dalga (tamamı uçan) değişmiyor.
- Prototip (beyin fırtınası ölçümü, aynı tohumlar) Sv 1'de 6,45, Sv 10'da 6,56 vermişti. Fark: prototip eski kodun üstündeydi ve menzil paylaşımı hâlâ açıktı, yani aktarım alanı ortağın merkezinde iki menzilden büyüğüydü (ve bağlı kulenin kendi menzili de paylaşılıyordu). Gerçek uygulamada alan tasarım gereği ortağın kendi menzili. Aynı uygulamada (inceleme düzeltmelerinden önceki hâli; Sv 1'de 6,23) alanı max(A, B) yapan deneme 6,38 ± 0,17 (+0,27 ± 0,22). Aktarılan lazer öldürmesinin aşırı yüklemeyi açması aşama 1'de hiçbir şey değiştirmiyor (aşırı yükleme 5. seviyede açılıyor; deneme birebir aynı sonucu verdi).

## Doğrulama

`node tools/sim/validate.mjs` dört şeyi ölçer (bu makinede, 6 Aralık 2026, üs düzeni):

**1. Kimlik — bot maçı = bağımsız yeniden oynatma.** Botun gönderdiği her mesaj (üssü kuran `base:place` dahil) tick numarasıyla kaydedilir; `replay.mjs` aynı tohumla ve aynı katılım seçenekleriyle (`bases: 1`), botsuz, mesajları Colyseus'un soket yolundan (msgpack baytları → `_onMessage`) aynı tick'lerde verir. Maç sonu odanın parmak izi (oyuncu altını/deneyimi/kartları/eşyaları, her yapının seviyesi, konumu, canı, mermisi, enerjisi, verdiği hasar; her düşmanın canı ve konumu; her işçinin konumu ve yükü; her üssün yeri ve canı; sonuç, dalga, üs canı, öldürme) ve dalga başına sızıntı karşılaştırılır.

| Durum | Mesaj | Tick | Sonuç | Parmak izi |
|---|---:|---:|---|---|
| Atakan / aşama 1 / tohum 1 / standard / balanced | 157 | 12 285 | yenilgi, dalga 4 | birebir aynı |
| Zeynep / aşama 3 / tohum 2 / standard / hiza | 362 | 29 526 | yenilgi, dalga 6 | birebir aynı |
| Atakan / aşama 5 / tohum 3 / random-cards / obsession | 97 | 9 121 | yenilgi, dalga 2 | birebir aynı |
| Zeynep / aşama 2 / tohum 4 / random-shop / balanced | 417 | 22 805 | yenilgi, dalga 5 | birebir aynı |
| Atakan + Zeynep (co-op) / aşama 4 / tohum 5 | 2 145 | 63 290 | yenilgi, dalga 8 | birebir aynı |

Beşinde de sonuç farkı **sıfır**. Bu, (a) botun odayı mesaj dışında hiçbir yolla değiştirmediğini, (b) karar dizisinin maçı tamamen belirlediğini, (c) mesajların gerçek istemci yolundan da aynı etkiyi yaptığını gösterir. Kurgu gereği beklenen sonuç budur: simülatör oyunu taklit etmiyor, oyunu oynuyor.

**2. Belirlenimcilik.** Aynı tohum + politika: aynı süreçte farklı sırayla iki kez ve iş parçacığında bir kez; raporlar (`wallSeconds` hariç) birebir aynı (3/3). Test: `tests/bot-simulator.test.mjs`.

**3. Ağ yayını.** Snapshot/perf yayını açık (oda gerçek `broadcast` ve snapshot kodlamasıyla) ve kapalı iki maçın parmak izi **artık farklı** (0/2; 14 Ekim'de 2/2 aynıydı). Bot değil oyun: aynı kontrol eski botla da farklı çıkıyor. Atakan / aşama 1 / tohum 1'de ilk fark 789. tick: bir Obsesyon kulesinin ilk atışı yalnızca yayın açıkken (+2 zar; eski botla 638. tick'te bir Takipçi'de aynı şey). İz: `getSnapshot` → `getTowerInsight` → `getTowerActivity` → `getEnemiesNear` düşman konum ızgarasını sorguluyor; ızgara sorguda düşman gövdesini eşitliyor (`EnemyBodyGrid(…, syncEnemyBody)`) — muhtemel sebep, doğrulanmadı. Oyunda yayın hep açık, simülatör kapalı oynatıyor (hız için): sonuçlar oyundakinden tick düzeyinde sapabilir. Düzeltmesi sunucuda (ayrı iş). Aynı maç kapalıyken 2,1 sn, açıkken 4,2 sn sürüyor.

**4. Hızlı kipin hatası** aşağıda.

## Performans

Ryzen 7 9800X3D (8 çekirdek/16 iş parçacığı), Node 24, tick 1000/60 ms (sunucuyla aynı; tick büyütülmüyor, sonuç değişirdi). 6 Aralık 2026, üs düzeni (`validate.mjs --perf`):

- Tipik bot maçı (botun ulaştığı 2–8 dalga): tek iş parçacığında **1,5–6 sn**, tick başına 0,16–0,21 ms.
- Serbest lojistikle uzun maç (Atakan, aşama 1, tohum 3; 8. dalgada yenilgi): 4,9 sn, 0,24 ms/tick. 14 Ekim'de eski düzende tam 20 dalga (Zeynep/hiza, 65 708 tick) 16,7 sn sürmüştü (0,25 ms/tick).
- Havuz (15 iş parçacığı): 30 maç 30,3 sn → **maç başına 1,0 sn**. İki operatörlü 60 tohumluk tarama 1–2 dakika.
- Botun yerleşim planı (gezinme yürütmesi dahil) yalnızca üs ya da açık kenarlar değişince kuruluyor (maçta en fazla dört kez); kara yolu kontrolü (BFS) her yerleştirme denemesinde. 14 Ekim profili: zamanın %98'i odanın kendi tick'inde (`MatchRoom` %72, modifier çözümleme %15), bot %1,4. Hızlandırmalar: duvar saati beklenmiyor (tick doğrudan çağrılıyor), ağ yayını ve snapshot kodlaması kapalı (artık sonucu tick düzeyinde değiştiriyor, yukarıda), işler çekirdeklere dağıtılıyor.

## Hızlı kip (yaklaşık)

`--mode quick` eski haritasız modeldir; sabitleri artık paylaşılan paketten ve sunucudan okur: başlangıç altını (`getPlayerStartGold`, 2000), seviye altın bedeli (`getTowerLevelGoldCost`), ırk zaafı/direnci (`enemyRaceDefinitions`, ×2 / yarı), Atakan yalnızlık çarpanı, arena dalga sayısı, kart/eşya değerleri katalogdan (yarıya inen kritik hasar ve yüzde altın kartları dahil). Duvar modeli botun halkası: 1x arena (16×24, kare 34 px), halka yarıçapı (`getRingRadius`, 3: çevre 32 parça), dalganın açık kenarı başına bir kapı (`getRingWallTarget`: 1–4. dalga 30, 5–9. 28, 10–14. 26, sonra 24 duvar). Kara düşmanının yarısı yakın köşedeki kapıya yarım yüz, yarısı halkayı dolaşıp bir sonraki kapıya (çevre / kapı sayısı) yürüyor; kapı olduğu için halka kırılmıyor (eski 11 sütunluk tek hat modelinin tarama ve kırma bedeli yok). Lojistik, yerleşim, isabet, dönüş hızı, menzil, kontrol, özel düşmanlar, karşı ataklar ve ırk mekanikleri **yok**. Sonuç gerçek odaya göre çok iyimser:

| Operatör | Aşama | Gerçek oda: ort. dalga | Hızlı kip: ort. dalga | Hata (dalga) | Gerçek zafer | Hızlı zafer |
|---|---:|---:|---:|---:|---:|---:|
| Atakan | 1 | 5,25 | 20,0 | +14,75 | %0 | %100 |
| Atakan | 3 | 2,45 | 20,0 | +17,55 | %0 | %100 |
| Atakan | 5 | 2,90 | 20,0 | +17,10 | %0 | %100 |
| Zeynep | 1 | 6,45 | 20,0 | +13,55 | %0 | %100 |
| Zeynep | 3 | 3,90 | 20,0 | +16,10 | %0 | %100 |
| Zeynep | 5 | 1,95 | 20,0 | +18,05 | %0 | %100 |

Ortalama mutlak hata **16,2 dalga** (6 Aralık 2026, üs düzeni, bölgesiz arena; gerçek: 20 tohum (1000–1019), `standard` politika, varsayılan kuruluş; hızlı: 200 tohum). Hızlı kip gerçek odaya göre kalibre edilmedi: tek bir çarpanla düzeltmek aşamalar arası farkı (ırk mekanikleri, özel düşmanlar, lojistik, uçanların kısa yolu) yine kaçırırdı.

Bu yüzden hızlı kip yalnızca bir içerik değişikliğinin yönünü kabaca görmek için; denge kararları gerçek kiple verilmeli.

## Sınırlar

- Botlar sezgiseldir, usta oyuncu değildir: tek bir yerleşim kalıbı (üssün çevresinde tek halka; labirent ve iç duvar yok), kaba kart/eşya puanı, işçi gelişim ağacı ve uzmanlık seçimleri kullanılmaz, yerleştirmeli eşyalar (Bariyer, Ziftli Zemin) ve Riskli Yatırım alınmaz, ulti gücü yükseltilmez, tamir merkezi kurulmaz (onarım altınla). Kule yuvaları açılan her kenar için yeniden düzenlenmez: 5. dalgaya kadar 20 yuvanın çoğu dolu, yeni kapıya yeni kule az. Mutlak dalga sayıları iyi bir oyuncunun altındadır; asıl değer aynı bot altında karşılaştırmadır.
- Bot odanın durumunu sunucu tarafından okur (snapshot'ın gösterdiğinden fazlası değil: kuleler, düşmanlar, işçiler, stoklar, teklifler, üsler, açık kenarlar). Düşmanın yolunu odanın paylaşılan gezinme alanını yürüterek tahmin eder (bir oyuncunun düşmanı izleyerek öğrendiği şey: sürünün öğrenilmiş yolu); ilk düşmanların keşif sapmalarını ve kalkanı görmez.
- Bir dalga 6 oyun dakikasını aşarsa maç `stalled` olarak kesilir.

## Simülasyonda görülen oyun davranışları

Bunlar simülatörün değil oyunun davranışı; botlar gerçek odayı oynadığı için görünür oldular.

- **Lojistik baskın kısıt.** Üs düzeninde (6 Aralık, aşama 1, 60 tohum, köşe kapı, sunucunun üs yeri) aynı bot `--unsafe-free-logistics` ile Atakan'da 5,07 yerine 10,32, Zeynep'te 6,50 yerine 11,32 dalgaya (60'ta 3 zafer) ulaşıyor. Eski düzende (14 Ekim) Atakan 7,9 yerine 11,4, Zeynep/hiza 11,9 yerine 13,0 dalgaydı. O günkü ölçümler: bir toplayıcı 7,1 oyun saniyesinde 13,5 enerji topluyor; bir Debug Lazer ateş ederken saniyede ~8,5 enerji, her kule işletme için 0,6–1,4 enerji/sn yakıyor; L1 fabrika 0,5 mermi/sn üretiyor. İşçi alımı (+1,9 dalga) ve beceriler (+1,3 dalga) ölçülebilir fark yaratıyor.
- **Donmuş düşman (düzeldi).** Kör gezinme duvar takip ederken döngü kapandığını görüp "kır" kararı veriyordu; takip ettiği yapı yıkılmış ya da satılmışsa kıracak komşu yapı bulamıyor ve o karede sonsuza kadar duruyordu. Artık kıracak yapı yoksa gezgin arama kipine dönüyor (`breakThrough` → `forceEnemyReroute`). Botun 20 sn kımıldamayan düşmanın yanına kule kurma kuralı emniyet olarak duruyor.
- **Abartı (zeynep-8) arenada kurulamıyor.** Kenar yapısı, yanında `tower` karesi istiyor (`isValidAbartiEdgeSegment`; duvar bu şarttan muaf tutulmuş). Açık arenada hiç `tower` karesi yok; `abarti-hiza` kuruluşu bu yüzden fiilen `hiza`.
- **Uçan dalga üs düzeninin en ölümcül dalgası.** Uçanlar yapıları yok sayıp doğdukları kenardan üssün ortasına düz uçuyor; ortadaki üsse yol 7–11 kare (eski düzende 24 satır). 5. dalga (tamamı uçan, 34 düşman) botun en çok sızdırdığı dalga: ortalama 4–6 sızıntı, halka fark etmiyor; ölümlerin çoğu burada.
- **Yıkık yapı yerinde kalıyordu (çözüldü, 2026-12-08).** Canı sıfıra inen yapı artık haritadan kalkıyor: kare ve kontenjan boşalıyor, iade yok (sahibin isteği). Bot eskiden enkazı satıyordu; o adım kalktı, enkazdan gelen iade de yok.
- **Saf destek kuruluşları.** Taht Mührü tek başına hasar vermiyor (üçgen dizilim istiyor); tek başına Taht kuruluşu ilk dalgada düşüyor. Karşılaştırmada Taht yalnızca karışımlarda.

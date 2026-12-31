# Nexus ve akış

Oyunun temel akışı (sahibin kararı, 2026-12-25): takımın tek nexusu haritanın sol alt köşesinde sabit durur; düşmanlar üstten, 5. dalgadan sonra sağdan da gelir. Oyun 10 dalga; her dalgadan sonra kurulum molası var (2026-12-30; 25-30 Aralık arasında 20 dalga durmadan akıyordu). Önceki kural (6-25 Aralık 2026) her oyuncunun kendi üssünü kurduğu ve dört kenarın sırayla açıldığı düzendi.

Kuralların saf parçası `packages/shared/src/base/index.ts`, oda tarafı `apps/server/src/rooms/MatchRoom.ts` (`placeTeamNexus`, `destroyBase`, `getEnemyTargetBase`, `findReachedBase`, `updateSpawning`, `advanceStep`, `completeWave`).

## Nexus

- **Tek ve ortak.** 2×2 kare, sütun 0-1, en alt iki satır (`getNexusFootprint`). Oyuncu kurmuyor ve taşımıyor. Sahibi takım (`TEAM_BASE_OWNER_ID`), canı `BASE_MAX_HP` = 100 ve oyuncu sayısıyla artmıyor.
- **Düşerse herkes kaybeder.** Tek tek eleme yok. Öğreticide düşmüyor (taban `TUTORIAL_NEXUS_FLOOR`).
- **Sızıntı:** düşmanın merkezi nexusun içine girince çarpıp kayboluyor ve candan payını alıyor.
- **Can etkileri ortak nexusa:** Kan Bankası, Riskli Yatırım, tamirci nöbeti, AttackLord tamir dronları, şifacı becerisi ve ultisi, `nexus:mend`.
- İşçiler ve operatör bedeni nexusun dibinden çıkıyor. "İlk" hedefleme nexusa yakınlıkla (`getEnemyProgress`).
- **Kaynak düğümleri** tohumla haritanın her yerine düşüyor, yalnızca nexusun karelerine düşmüyor; bölgesel denge kuralı yok (2026-12-06).

## Kenarlar

- 1-4. dalga yalnız üst, 5. dalgadan sonra (`SIDE_EDGE_FROM_WAVE`) üst ve sağ (`getWaveEdges`). Sol ve alt hiçbir zaman açılmıyor; şampiyon, avcı, enerji yiyici, hasatçı dahil bütün düşmanlar bu kurala uyuyor.
- Doğumlar açık kenarlara sırayla dağılıyor; dalga paterninin giriş kuralı her kenarın kendi uzunluğuna uygulanıyor.
- Yaklaşan kenar bir dalga önceden telde (`team.newEdges`) ve haritada nabızlı şeritle yazıyor.

## Dalga, kademe ve mola (2026-12-30)

Sahibin isteği: "Toplam 10 dalga olsun. Yani dalgalar 2'şer 2'şer olsun. Kart ve eşya açma mantığı eskisi gibi olsun."

- **10 dalga, 20 kademe.** Zorluk eğrisi, takvimler ve düşman planı eski 20 basamakta duruyor (`FINAL_STEP`, odada `waveStep`). Oyuncunun dalgası iki kademe (`FINAL_WAVE`, `getStepWave`, odada `wave`): tek kademe dalganın ilk, çift kademe ikinci yarısı. Telde ve ekranda yalnız dalga var. `packages/shared` içinde "wave" adlı parametre, zorluk ya da fiyat hesaplıyorsa kademedir.
- **Yarılar arasında durma yok.** İlk yarının son düşmanı doğunca ikinci yarı başlıyor (`advanceStep`); o anda sahadaki düşmanlarla birlikte ara kayıt alınıyor (`pausedField`). Buradan dönülen maçta düşmanlar başlat düğmesine kadar donuk; dalga başı etkileri ikinci kez işlemiyor.
- **Dalga sonu.** İkinci yarının doğumları bitip saha ve karşı atak şeritleri boşalınca 2 sn sonra dalga kapanıyor (`completeWave`): dalga altını, dalga sayan kart ve eşyalar, savunma özeti, kayıt. Ayaktaki yapılar tam cana, bütün kuleler sıfır ısıya dönüyor (`renewTowersAfterWave`). 10. dalganın sonu zafer.
- **Kurulum molası** (`beginSetupBreak`): önce arka arkaya 2 elden birer bedava kart, sağ kenar açılmadan önce (5. dalga) 3 (`getSetupCardPicks`; koşu boyunca 19). Her el bir kez bedava değişiyor (`card:reroll`). Kartlar bitince eşya mağazası kendiliğinden açılıyor (`docs/kart-sistemi.md`), sonra başlat düğmesi bekleniyor. Kart ekranını bilmeyen eski bir istemci başlatırsa kalan kartlar elin ilkinden veriliyor. Maç başındaki kurulumda kart ve mağaza yok.
- Mola duran saha sayılıyor (boş `pausedField`): beceri dolmuyor, işçi çalışmıyor; beklemek kazanç getirmiyor.
- **İlk dört dalga yarı kalabalık.** `EARLY_WAVE_ENEMY_SHARE` = 0,5. Doğum aralığı iki kat, yani dalganın süresi aynı; öldürme altını, tecrübesi ve itibarı iki kat, yani toplam kazanç aynı. Dalgaya ek gelen hasatçı, Kundakçı ve Yıkıcı ne azalıyor ne de iki kat ödüyor.
- **Dalga sayan değerler.** Dalga iki kat uzun olduğu için dalga başına ödül iki kat, dalga sayan süreler yarım. Dalga altını iki kademenin toplamı (`getWaveCompletionGold`).
- **Eski kayıt.** 20 dalgalık kaydın dalgası kademe olarak okunuyor (`restoreCheckpoint`); karne ikişer birleşiyor (`mergeHalfWaves`).
- Düşman hızı 1,25 kat (2026-12-25), üstüne 1,2 kat daha (2026-12-31): `ENEMY_MOVEMENT_SPEED_MULTIPLIER` 0,525.
- **Toplu geliş (2026-12-31, sahibin isteği).** Doğum takvimi `WAVE_ENTRY_DURATION_RATIO` = 0,42 ile sıkıştırılıyor (önce 0,7): düşman sayısı ve sırası aynı, son düşman %40 daha erken doğuyor. Düşmanlar hızlandığı hâlde aralarındaki mesafe yaklaşık %28 kısaldı. Öğreticinin aralığı ayrı sabit (`TUTORIAL_SPAWN_INTERVAL_MS`), sıkışmıyor. Kozmetik kombo penceresi de bu orana bağlı.

Kartlar ve eşya mağazası: `docs/kart-sistemi.md`.

## Yön bulma: görüşle gezinme (9 Aralık 2026)

Düşman haritanın tamamını bilmiyor ama kör de değil (`packages/shared/src/navigation/sighted.ts`, odada `findSightedRoute`):

- **Görüş.** Her yeni kareye girince çevresindeki 4 kare yarıçaplı daireye bakıyor (`ENEMY_SIGHT_RADIUS_CELLS`). Duvarlar ve kare kaplayan yapılar görüşü kesiyor: duvarın arkası görünmüyor.
- **Ortak hafıza.** Düşmanlar gördüklerini paylaşıyor: öndekiler keşfediyor, arkadakiler öğrenilen yoldan gidiyor. Hafıza yarı geçişinde silinmiyor (sahadakiler yolunu unuturdu); yalnız yeni arenada ve öğretici döngüsünde boşalıyor (`resetSightKnowledge`). Bir yapı ancak kurulduktan sonra yeri görülmüşse biliniyor; görülmeden kurulan duvar bilinmiyor. Yıkılan ya da satılan yapının yeri hemen açık sayılıyor.
- **Plan.** Nexusa en kısa yol, bilinenlerle çizilmiş haritada aranıyor (nexustan geriye Dijkstra, sekiz yön, köşe kesmeden). Görülmemiş kare açık sayılıyor ama ihtiyat kadar pahalı (`ENEMY_UNSEEN_CELL_COST` = 3: dik adımda 1 yerine 3); düşman gördüğü yolu hayali kestirmeye yeğliyor. Yanıldığını görünce plan yenileniyor. Eşit yollar arasında önce çapraz (köşegene oturuyor, merdiven çizmiyor).
- **Kırma.** Bilinen haritada nexusa hiç yol yoksa (nexus bilinen duvarlarla tamamen kapalı) ikinci bir alan: bilinen yapılar kırılabilir sayılıyor (`ENEMY_BREAK_STRUCTURE_COST` + can / `ENEMY_BREAK_HP_PER_CELL`) ve en ucuz geçiş seçiliyor. Kaynak düğümü ve Metal Kalkan kırılamaz; yalnız onlar kapatıyorsa düşman bekliyor.

Neden: kör gezinme ("üsten uzaklaştıran yön en sona") oyuncunun kurduğu yolu izleyemiyordu. Yol bir an üsten uzaklaşmayı gerektirdiği yerde düşman geri dönüyor, sonra "çıkış yok" deyip duvarı kırıyordu (kanca tuzağı). Her şeyi bilen düşman da istenmedi. Artık yol kurmak işe yarıyor: koridoru görebildiği sürece düşman, üsten uzaklaşsa da izliyor. Basit halkanın köşe kapısı ise eskisi kadar oyalamıyor: kör düşmanların yarısı halkayı dolaşıyordu, gören düşman kapıyı görüp kısa yoldan giriyor.

"Ana kapı kaydı" uyarısı (`flow:shift`) açık kenarlardan üsse, sürünün öğrenilmiş yoluyla (her şeyi bilen alan, `walkGoalField`) yürüyüşle ve boş haritadaki doğal huniden farkla bulunuyor. Çıkmaz sokak ve kapalı çıkış hafızası yalnız eski kuralda (üssüz harita) var.

## Irk becerileri ve karşı ataklar

- **Kazıcı:** doğduğu kenarı terk edince (ya da 1,5 sn sonra) kazıyor; üssüne doğru 4–7 kare ileride, yola dik en fazla iki kare sapmayla çıkıyor; hiçbir ayakta üssün `nexusClearRows` kare yakınında çıkmıyor (`pickBurrowEmergenceToward`). Üsse yaklaştırmayan çıkış kazılmıyor.
- **Katlanma:** gezinme yönünde (bilinmiyorsa üssüne doğru) sıçrıyor; üssün dibine sıçramıyor.
- **Dirilen nişancı (Melis):** nexusun dibinden en yakın açık kenara yürüyor.
- **Karşı atak şeritleri:** dalganın açık kenarlarından birinden giriyor ve o kenardan içeri ilerliyor (`up`, alttan yukarı dahil); çapraz şerit o kenarın bir köşesinden karşı köşeye. Tel kodları `up` 5, `upRight` 6, `upLeft` 7.

## Protokol

- `base:place`, `base:rejected` ve katılımdaki `bases` seçeneği kalktı.
- Telde `bases: BaseSnapshot[]` tek kayıt (`ownerId: "team"`, `col`, `row`, `hp`, `maxHp`, `destroyed?`); `team.health/maxHealth` onun canı.
- Kart: `card:pick`, `card:reroll`; el oyuncu kaydında (`cardDraft`), yanıtlar `card:applied` ve `card:rejected`. Mağaza: yenileme `shop:reroll`, alım `shop:buy`; yanıtlar `shop:purchased` ve `shop:rejected`. Sandık mesajları (`chest:open`, `chest:close`) kalktı.
- Rekor anahtarı `w10@2` / `w10@4` (`getRunMapKey`); 20 dalgalık `base@` ve daha eski `arena@` rekorları silinmedi, yeni koşularla yarışmıyor.

## Eski kural

Hiç üs yokken (test düzeneğinin eski haritası, `createRoom`) oda eski kuralla oynuyor: düşmanlar üst satırdan doğup alt satıra yürüyor, sızıntı takımın tek canından. Yön bulma orada kör gezinme (`stepBlindNavigator`, "aşağı" hedefi): düşman önüne çıkan duvarı tutarak dolaşıyor; eski testler bu yüzden değişmeden geçiyor. Sunucunun kendi kurduğu üs yalnızca arenada (`arenaBuilt`).

## Açık işler

- Karşı atak şeritleri düşman değil; onlar da yalnız üst ve sağ kenardan giriyor.

## Tepe ve çukurlar kaldırıldı

2026-12-06'da sahibin isteğiyle arena tepe ve çukursuz (kurulum yasak bölgesiz) kuruluyor. Üretici (`packages/shared/src/build-zones.ts`, `generateBuildZones`) ve bölgeyi okuyan kurallar (inşa yasağı, %66 yavaşlatma, tepenin görüşü kesmesi, telde tam statik görüntü, istemci çizimi) yerinde duruyor; bölge yokken etkisizler. Testler bu kuralları bölgeyi kendileri kurarak sınıyor (`rollTestBuildZones`). Geri istenirse `configureArenaForScale` yeniden bölge üretmeye başlar.

Testler: `tests/player-base.test.mjs`, `tests/blind-navigation-goal.test.mjs`, `tests/wave-clear-pause.test.mjs`, `tests/shop-flow.test.mjs`.

## Oyun yalnız dalga aralarında bekler (2026-12-31)

Dalga akarken hiçbir şey oyunu durdurmaz: panel, çekmece, kule izdüşümü ve işçiye yer seçimi açıkken de düşman yürür. Tek istisna bağlantı kopması: odada bağlı kimse yoksa oyun dönüşe kadar bekler. 2026-12-27'de eklenen panel donması (`panel:hold`, `syncFreeze`, `runtime.setPaused`) sahibin isteğiyle kalktı.

- Oyun kurulum molasında (`setupPhase`: maç başı ve her dalganın sonu) oyuncu "Dalgayı başlat" diyene kadar bekler. Kayıttan dönen maç da aynı düğmeyi bekler.
- Molada gün ilerlemez: `dayClockMs` yalnız dalga oynanırken artar, sonraki dalga kaldığı saatten sürer. Yaratıcı mod deneme alanıdır, orada gün hep akar.
- "Dalgayı başlat" moladan açık kalan panelleri kapatır (`closePanels`).

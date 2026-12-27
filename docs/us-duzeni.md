# Nexus ve akış

Oyunun temel akışı (sahibin kararı, 2026-12-25): takımın tek nexusu haritanın sol alt köşesinde sabit durur; düşmanlar üstten, 8. dalgadan sonra sağdan da gelir; oyun 20 dalga boyunca durmadan akar. Önceki kural (6-25 Aralık 2026) her oyuncunun kendi üssünü kurduğu ve dört kenarın sırayla açıldığı düzendi.

Kuralların saf parçası `packages/shared/src/base/index.ts`, oda tarafı `apps/server/src/rooms/MatchRoom.ts` (`placeTeamNexus`, `destroyBase`, `getEnemyTargetBase`, `findReachedBase`, `updateSpawning`, `advanceWave`).

## Nexus

- **Tek ve ortak.** 2×2 kare, sütun 0-1, en alt iki satır (`getNexusFootprint`). Oyuncu kurmuyor ve taşımıyor. Sahibi takım (`TEAM_BASE_OWNER_ID`), canı `BASE_MAX_HP` = 100 ve oyuncu sayısıyla artmıyor.
- **Düşerse herkes kaybeder.** Tek tek eleme yok. Öğreticide düşmüyor (taban `TUTORIAL_NEXUS_FLOOR`).
- **Sızıntı:** düşmanın merkezi nexusun içine girince çarpıp kayboluyor ve candan payını alıyor.
- **Can etkileri ortak nexusa:** Kan Bankası, Riskli Yatırım, tamirci nöbeti, AttackLord tamir dronları, şifacı becerisi ve ultisi, `nexus:mend`.
- İşçiler ve operatör bedeni nexusun dibinden çıkıyor. "İlk" hedefleme nexusa yakınlıkla (`getEnemyProgress`).
- **Kaynak düğümleri** tohumla haritanın her yerine düşüyor, yalnızca nexusun karelerine düşmüyor; bölgesel denge kuralı yok (2026-12-06).

## Kenarlar

- 1-7. dalga yalnız üst, 8. dalgadan sonra (`SIDE_EDGE_FROM_WAVE`) üst ve sağ (`getWaveEdges`). Sol ve alt hiçbir zaman açılmıyor; şampiyon, avcı, enerji yiyici, hasatçı dahil bütün düşmanlar bu kurala uyuyor.
- Doğumlar açık kenarlara sırayla dağılıyor; dalga paterninin giriş kuralı her kenarın kendi uzunluğuna uygulanıyor.
- Yaklaşan kenar bir dalga önceden telde (`team.newEdges`) ve haritada nabızlı şeritle yazıyor.

## Aralıksız akış

- **Kurulum molası (2026-12-27).** 7. dalganın sahası temizlenince akış bir kez duruyor (`hasSetupBreakBefore`, `beginSetupBreak`): oyuncu arka arkaya 3 elden birer bedava genel kart seçiyor (`SETUP_BREAK_CARD_PICKS`, `card:pick`, telde `cardDraft`), savunmasını kuruyor ve başlat düğmesiyle sağ kenarın açıldığı 8. dalgaya geçiyor. Seçim bitmeden başlat düğmesi görünmüyor; kart ekranını bilmeyen eski bir istemci başlatırsa kalan kartlar elin ilkinden veriliyor. Takımda herkes kendi kartlarını seçiyor. Mola duran saha sayılıyor (boş `pausedField`): kule soğumuyor, beceri dolmuyor, işçi çalışmıyor ve iyileşmiyor, aşırı ısınan kule açılmıyor.
- **İlk 7 dalga yarı kalabalık (2026-12-27).** `EARLY_WAVE_ENEMY_SHARE` = 0,5. Doğum aralığı iki kat, yani dalganın süresi aynı; öldürme altını, tecrübesi ve itibarı iki kat, yani toplam kazanç aynı. Dalgaya ek gelen hasatçı, Kundakçı ve Yıkıcı ne azalıyor ne de iki kat ödüyor. Ulti şarjı öldürme başına aynı kaldı.
- Bunun dışında hazırlık evresi yalnız ilk dalgadan önce ve kayıtlı maça dönünce var; ikisinde de başlat düğmesi bekleniyor. Sonrasında dalganın son düşmanı doğunca sıradaki dalga başlıyor (`updateSpawning` → `advanceWave`); sahadakilerin ölmesi beklenmiyor.
- Kayıt dalga başında, sahadaki düşmanlarla birlikte alınıyor (`pausedField`). Dönülen maçta düşmanlar başlat düğmesine kadar donuk görünüyor; bu sırada kule soğumuyor, beceri ve ulti ne doluyor ne kullanılıyor, operatör ve işçi iyileşmiyor, ölen işçi dönmüyor. Üzerlerindeki geçici etkiler (yavaşlatma, yanık, işaret) düşüyor.
- Öbür geçişlerde: dalga altını, dalga sayan kart ve eşyalar, savunma özeti ve kontrol noktası kaydı. Oyun durmuyor; istemci yalnız kısa bir "DALGA n/20" damgası gösteriyor.
- **Bedava yenilenme yok:** geçiş yapıları onarmıyor, ısıyı sıfırlamıyor. Can tamirciyle ve altınla onarımla (artık her an), ısı soğuyarak iniyor.
- Son dalganın bütün düşmanları ölünce zafer.
- Düşman hızı 1,25 kat (2026-12-25).

Altınla açılan sandık ve genel eşyalar: `docs/kart-sistemi.md`.

## Yön bulma: görüşle gezinme (9 Aralık 2026)

Düşman haritanın tamamını bilmiyor ama kör de değil (`packages/shared/src/navigation/sighted.ts`, odada `findSightedRoute`):

- **Görüş.** Her yeni kareye girince çevresindeki 4 kare yarıçaplı daireye bakıyor (`ENEMY_SIGHT_RADIUS_CELLS`). Duvarlar ve kare kaplayan yapılar görüşü kesiyor: duvarın arkası görünmüyor.
- **Ortak hafıza.** Düşmanlar gördüklerini paylaşıyor: öndekiler keşfediyor, arkadakiler öğrenilen yoldan gidiyor. Hafıza dalga geçişinde silinmiyor (akış durmadığı için sahadakiler yolunu unuturdu); yalnız yeni arenada ve öğretici döngüsünde boşalıyor (`resetSightKnowledge`). Bir yapı ancak kurulduktan sonra yeri görülmüşse biliniyor; görülmeden kurulan duvar bilinmiyor. Yıkılan ya da satılan yapının yeri hemen açık sayılıyor.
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
- Kart mesajları (`card:choose`, `card:reroll`, `card:sync`, `card:choices`) kalktı; sandık `chest:open`, yenileme `shop:reroll`, alım `shop:buy`; yanıtlar `shop:purchased` ve `shop:rejected`.
- Rekor anahtarı `base@2` / `base@4` (`getRunMapKey`); eski `arena@` rekorları silinmedi, yeni koşularla yarışmıyor.

## Eski kural

Hiç üs yokken (test düzeneğinin eski haritası, `createRoom`) oda eski kuralla oynuyor: düşmanlar üst satırdan doğup alt satıra yürüyor, sızıntı takımın tek canından. Yön bulma orada kör gezinme (`stepBlindNavigator`, "aşağı" hedefi): düşman önüne çıkan duvarı tutarak dolaşıyor; eski testler bu yüzden değişmeden geçiyor. Sunucunun kendi kurduğu üs yalnızca arenada (`arenaBuilt`).

## Açık işler

- Karşı atak şeritleri düşman değil; onlar da yalnız üst ve sağ kenardan giriyor.

## Tepe ve çukurlar kaldırıldı

2026-12-06'da sahibin isteğiyle arena tepe ve çukursuz (kurulum yasak bölgesiz) kuruluyor. Üretici (`packages/shared/src/build-zones.ts`, `generateBuildZones`) ve bölgeyi okuyan kurallar (inşa yasağı, %66 yavaşlatma, tepenin görüşü kesmesi, telde tam statik görüntü, istemci çizimi) yerinde duruyor; bölge yokken etkisizler. Testler bu kuralları bölgeyi kendileri kurarak sınıyor (`rollTestBuildZones`). Geri istenirse `configureArenaForScale` yeniden bölge üretmeye başlar.

Testler: `tests/player-base.test.mjs`, `tests/blind-navigation-goal.test.mjs`, `tests/wave-clear-pause.test.mjs`, `tests/shop-flow.test.mjs`.

## Panel açıkken oyun durur (2026-12-27)

Tek kişilik maçta dalga akarken şunlardan biri ekrandaysa oyun durur, hepsi kapanınca kendiliğinden sürer:

- Kuleler, Beceriler, İşçi, Eşyalar çekmeceleri ve şeritleri (işçiye yer seçme, eşyayı takacak kuleyi seçme)
- Kule paneli, Detay, istatistik, ayarlar (≡), savunma özeti, sandık
- Parmaktaki kule izdüşümü ve duvar tutamacı

İstemci ekrandaki durumu her karede sunucununkiyle karşılaştırır ve yalnız fark varken `panel:hold { on }` yollar (`apps/web/src/panel-hold.ts`, liste: `PAUSING_PANELS`). Durduran sunucudur: `syncFreeze`, sandığın kullandığı donma yoluyla aynıdır, saat de durur.

- Takımda, kurulumda, öğreticide ve maç bitince panel oyunu durdurmaz.
- Panelden kullanılan beceri, ulti ya da elle eşya reddedilmez; kabul edilince oyunu sürdürür ve istemci açık panelleri kapatır (`panel:released`).
- "Dalgayı başlat" açık panelleri kapatır.
- Performans penceresi durdurmaz: akan oyunu ölçer.

Yeni bir panel eklenirse kök seçicisi `PAUSING_PANELS` listesine yazılmalı.

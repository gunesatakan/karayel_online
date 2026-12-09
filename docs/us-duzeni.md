# Üs düzeni

2026-12-06'dan beri oyunun temel akışı: oyuncu gezegene iniyor ve maç başında kendi üssünü kuruyor; düşmanlar haritanın dört kenarından gelip o üssü yok etmeye çalışıyor. Eskiden düşmanlar üst satırdan doğup alt satıra (nexus satırı) yürüyordu.

Kuralların saf parçası `packages/shared/src/base/index.ts`, oda tarafı `apps/server/src/rooms/MatchRoom.ts` (`placeBase`, `ensurePlayerBase`, `destroyBase`, `getEnemyTargetBase`, `findReachedBase`).

## Kurallar

- **Her oyuncunun kendi üssü var.** Çok oyunculuda ortak üs yok; her üssün kendi canı (`BASE_MAX_HP` = 100).
- **Üs 2×2 kare.** Dokunulan nokta en yakın ızgara köşesine oturuyor, üs o köşeyi ortalıyor (2×2 kulelerle aynı kural).
- **Nereye:** kenarlara en az `getBaseEdgeMargin` kare uzakta (kısa kenarın dörtte biri: 1x arenada 4, 2x arenada 6). Kaynak düğümünün, yapının ve başka bir üssün üstüne kurulamıyor; iki üs arasında en az bir boş kare kalmalı.
- **Kaynak düğümleri:** oyuncu haritayı görüp üssünü kendisi seçtiği için harita bir yöne kayırılmıyor (sahibin kararı, 2026-12-06). Düğümler tohumla, kenar ve aralık kurallarıyla haritanın her yerine eşit olasılıkla düşüyor; eski "alt %60'ta bir enerji ve bir barut" kuralı kalktı, yerine bölgesel denge kuralı gelmedi (`placeResourceNodes`). Sunucunun kendi kurduğu üs her tohumda ortadan en fazla bir kare kayıyor (öteki yuvalar kendi başlangıcından en fazla iki).
- **İlk dalgaya kadar taşınabiliyor**, sonra kilitleniyor (`base:rejected` `locked`).
- **Kenar planı:** 1–4. dalga tek kenar, 5–9. dalga iki, 10–14. dalga üç, 15'ten sonra dört kenar açık. Sıra oda tohumundan (`getStageEdgeOrder`); açılan kenar kapanmıyor, her dalga en fazla bir kenar ekliyor. Kurulumda sıradaki dalganın kenarları telde (`team.edges`, yeni açılan `team.newEdges`).
- **Doğum:** normal ve şampiyon doğumlar açık kenarlara sırayla dağılıyor; dalga paterninin giriş kuralı (şerit, kanat) her kenarın kendi uzunluğuna uygulanıyor. Avcı, ısıtıcı ve bombacı açık kenarlardan; enerji yiyici dört kenarın herhangi birinden (beklenmedik yönden gelmesi onun işi). Hasatçı akını açık kenarlara sırayla.
- **Hedef:** her düşman doğduğu yere en yakın ayakta üsse yürüyor ve doğarken ona bakıyor. Üssü düşerse ayakta kalan en yakın üsse dönüyor.
- **Sızıntı:** düşmanın merkezi ayakta bir üssün içine girince (hedefi olmasa da) eskiden nexusa vardığı gibi çarpıp kayboluyor ve o üssün canından payını alıyor. Nexus kalkanı önce üssün sahibininkini, yoksa bir takım arkadaşınınkini harcıyor.
- **Eleme:** canı biten üs düşüyor (`base:destroyed`), sahibi eleniyor: maç komutları işlemiyor (yalnızca `tower:stats`, `tower:preview`), kart ve hazırlık beklenmiyor, kuleleri yerinde kalıp ateş ediyor. Bütün üsler düşünce yenilgi. Öğreticide üs düşmüyor (taban `TUTORIAL_NEXUS_FLOOR`).
- **Can etkileri kullananın üssüne:** Kan Bankası, Riskli Yatırım, tamirci nöbeti, AttackLord tamir dronları, şifacı becerisi ve ultisi, `nexus:mend`.
- **İşçiler ve operatör bedeni** üssün dibinden çıkıyor; arenada ekip üsle birlikte iniyor (üssü olmayan oyuncunun işçisi yok).
- **"İlk" hedefleme** üsse yakınlıkla (`getEnemyProgress`): düşmanlar dört kenardan geldiği için yürünen yol yakınlığı söylemiyor.

## Yön bulma: görüşle gezinme (9 Aralık 2026)

Düşman haritanın tamamını bilmiyor ama kör de değil (`packages/shared/src/navigation/sighted.ts`, odada `findSightedRoute`):

- **Görüş.** Her yeni kareye girince çevresindeki 4 kare yarıçaplı daireye bakıyor (`ENEMY_SIGHT_RADIUS_CELLS`). Duvarlar ve kare kaplayan yapılar görüşü kesiyor: duvarın arkası görünmüyor.
- **Ortak hafıza.** Dalganın düşmanları gördüklerini paylaşıyor: öndekiler keşfediyor, arkadakiler öğrenilen yoldan gidiyor. Hafıza dalgayla bitiyor (`resetSightKnowledge`, `planWaveSpawns`). Bir yapı ancak kurulduktan sonra yeri görülmüşse biliniyor; görülmeden kurulan duvar bilinmiyor. Yıkılan ya da satılan yapının yeri hemen açık sayılıyor.
- **Plan.** Üsse en kısa yol, bilinenlerle çizilmiş haritada aranıyor (üsten geriye Dijkstra, sekiz yön, köşe kesmeden). Görülmemiş kare açık sayılıyor ama ihtiyat kadar pahalı (`ENEMY_UNSEEN_CELL_COST` = 3: dik adımda 1 yerine 3); düşman gördüğü yolu hayali kestirmeye yeğliyor. Yanıldığını görünce plan yenileniyor. Eşit yollar arasında önce çapraz (köşegene oturuyor, merdiven çizmiyor).
- **Kırma.** Bilinen haritada üsse hiç yol yoksa (üs bilinen duvarlarla tamamen kapalı) ikinci bir alan: bilinen yapılar kırılabilir sayılıyor (`ENEMY_BREAK_STRUCTURE_COST` + can / `ENEMY_BREAK_HP_PER_CELL`) ve en ucuz geçiş seçiliyor. Kaynak düğümü ve Metal Kalkan kırılamaz; yalnız onlar kapatıyorsa düşman bekliyor.

Neden: kör gezinme ("üsten uzaklaştıran yön en sona") oyuncunun kurduğu yolu izleyemiyordu. Yol bir an üsten uzaklaşmayı gerektirdiği yerde düşman geri dönüyor, sonra "çıkış yok" deyip duvarı kırıyordu (kanca tuzağı). Her şeyi bilen düşman da istenmedi. Artık yol kurmak işe yarıyor: koridoru görebildiği sürece düşman, üsten uzaklaşsa da izliyor. Basit halkanın köşe kapısı ise eskisi kadar oyalamıyor: kör düşmanların yarısı halkayı dolaşıyordu, gören düşman kapıyı görüp kısa yoldan giriyor.

"Ana kapı kaydı" uyarısı (`flow:shift`) açık kenarlardan üsse, sürünün öğrenilmiş yoluyla (her şeyi bilen alan, `walkGoalField`) yürüyüşle ve boş haritadaki doğal huniden farkla bulunuyor. Çıkmaz sokak ve kapalı çıkış hafızası yalnız eski kuralda (üssüz harita) var.

## Irk becerileri ve karşı ataklar

- **Kazıcı:** doğduğu kenarı terk edince (ya da 1,5 sn sonra) kazıyor; üssüne doğru 4–7 kare ileride, yola dik en fazla iki kare sapmayla çıkıyor; hiçbir ayakta üssün `nexusClearRows` kare yakınında çıkmıyor (`pickBurrowEmergenceToward`). Üsse yaklaştırmayan çıkış kazılmıyor.
- **Katlanma:** gezinme yönünde (bilinmiyorsa üssüne doğru) sıçrıyor; üssün dibine sıçramıyor.
- **Dirilen nişancı (Melis):** sahibinin üssünün dibinden en yakın açık kenara yürüyor.
- **Karşı atak şeritleri:** dalganın açık kenarlarından birinden giriyor ve o kenardan içeri ilerliyor (`up`, alttan yukarı dahil); çapraz şerit o kenarın bir köşesinden karşı köşeye. Tel kodları `up` 5, `upRight` 6, `upLeft` 7.

## Protokol

- Katılım seçeneği `bases: BASE_PROTOCOL`. Bildirmeyen eski istemcinin üssünü sunucu maç başlarken kuruyor (ortaya en yakın uygun yer). Üssünü kurmadan hazır diyen oyuncunun üssünü de sunucu kuruyor; dalga üssüz başlamıyor.
- `base:place {x, y}` (dünya noktası) → kurar ya da taşır; ret `base:rejected {reason}`: `outside`, `edge`, `blocked`, `base`, `locked`.
- Telde `bases?: BaseSnapshot[]` (`ownerId`, `col`, `row`, `hp`, `maxHp`, `destroyed?`) her karede tam; `team.health/maxHealth` üslerin toplamı (eski istemcinin HUD'u).
- Rekor anahtarı `base@2` / `base@4` (`getRunMapKey`); eski `arena@` rekorları silinmedi, yeni koşularla yarışmıyor.

## Eski kural

Hiç üs yokken (test düzeneğinin eski haritası, `createRoom`) oda eski kuralla oynuyor: düşmanlar üst satırdan doğup alt satıra yürüyor, sızıntı takımın tek canından. Yön bulma orada kör gezinme (`stepBlindNavigator`, "aşağı" hedefi): düşman önüne çıkan duvarı tutarak dolaşıyor; eski testler bu yüzden değişmeden geçiyor. Sunucunun kendi kurduğu üs yalnızca arenada (`arenaBuilt`).

## Açık işler

- Zeynep'in sütun ultisi dikey; yandan gelen düşmana daha az isabet ediyor.
- Üs ilk dalgadan önce taşınınca başlangıç enerji ve barut toplayıcıları eski yerin en yakın düğümüne gitmeyi sürdürüyor: `setPlayerBase` yalnız konumlarını taşıyor, varsayılan iş (`getDefaultGatherNodeId`) yeniden seçilmiyor.
- Uçan dalgalar (5., 10.; 15. ve 20.'nin yarısı) üs düzeninde kısa yoldan geliyor (kenardan üsse 7–11 kare, eski düzende 24 satır); bot simülatöründe ölümlerin çoğu 5. dalgada (`docs/simulator.md`).

Bot simülatörü üs düzenini oynuyor (6 Aralık 2026): bot `bases: 1` ile katılıp üssünü `base:place` ile kuruyor, üssün çevresine duvar halkası örüyor, kapıyı açık kenara bakan yüzün köşesine açıyor, yeni kenar açılınca o yüzün kapısını açıyor; ayrıntılar ve ölçüm `docs/simulator.md`.

## Tepe ve çukurlar kaldırıldı

2026-12-06'da sahibin isteğiyle arena tepe ve çukursuz (kurulum yasak bölgesiz) kuruluyor. Üretici (`packages/shared/src/build-zones.ts`, `generateBuildZones`) ve bölgeyi okuyan kurallar (inşa yasağı, %66 yavaşlatma, tepenin görüşü kesmesi, telde tam statik görüntü, istemci çizimi) yerinde duruyor; bölge yokken etkisizler. Testler bu kuralları bölgeyi kendileri kurarak sınıyor (`rollTestBuildZones`). Geri istenirse `configureArenaForScale` yeniden bölge üretmeye başlar.

Testler: `tests/player-base.test.mjs`, `tests/blind-navigation-goal.test.mjs`.

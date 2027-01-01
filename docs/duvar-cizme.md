# Duvar çizme

Duvar karelerin kenarına oturur (kare kaplamaz). Kurulum her zaman tekli yerleştirmenin kuralından geçer (`placeTower`: yasak bölge, dolu kenar, altın). Çizgi ve çerçeve yalnızca hangi kenarların isteneceğini belirler.

Saf geometri `packages/shared/src/placement/wall-line.ts` dosyasında; istemci önizlemesi ve sunucu aynı fonksiyonları kullanır.

## Hareketler

- **Tek duvar:** duvar karosuna dokun, sonra haritada kenarlara dokun ("Bitti" diyene kadar seçili kalır); ya da karoyu sürükle, bırak.
- **Çizgi:** sürüklerken parmağı 0,45 sn sabit tut (halka dolar, çapa atılır), sonra düz sürükle. Mesaj `wall:line`. Kurulan duvarın uçlarında 4 sn uzatma tutamacı çıkar.
- **Köşeden köşeye çerçeve** (2026-12-07): çapadan sonra parmak çapraz giderse çerçeve çizilir. Çapa kenarının parmağa uzak ucu bir köşe, parmağa en yakın ızgara köşesi karşı köşe olur. Çerçeveye geçmek için parmak çapa köşesinden iki eksende de en az `WALL_RECT_MIN_SPAN` (0,75 kare) uzaklaşmalı ve sürükleme yeterince çapraz olmalı: kısa eksendeki uzaklık uzun eksendekinin en az `WALL_RECT_MIN_RATIO` katı (%60, yaklaşık 31°). Köşe kuralı tek başına yetmiyordu: çapa kenarından dik inen çizgi çapa kenarının ucunda çiziliyor ve onu izleyen parmak o köşeden tam bir kare yanda kalıyor; uzun çizgide birkaç derecelik kayma da bir kareyi geçiyor. İkisi de çizgi kalır. Kare ve kareye yakın çerçeve (kule, üs) çizilir. Uzun ince çerçeve jestle çizilmez; iki çizgiyle ya da "Çevrele" ile yapılır. Mesaj `wall:rect {c1, r1, c2, r2, axis, gate}`. Köşeler tamsayı ızgara köşesidir; parçalar çapa köşesinden `axis` boyunca dolaşarak sıralanır.
- **Duvarla çevrele:** tek dokunuşla aynı çerçeveyi yollar.
  - Kule panelinde "Çevrele {bedel}g": oyuncunun kendi, kare kaplayan yapısı için çalışır; ayak izinin çevresini çevirir.
  - Kurulum kutusunda "Üssü çevrele {bedel}g": üssün 2×2 çevresini çevirir.
  - Basıldıktan sonra beden örerken düğme "Örülüyor…" yazar ve kapalıdır (en fazla 30 sn).
  - Çevrenin her kenarında duvar varsa panelde "Çevrili" yazar. Kurulamayan kenar kaldıysa (yasak bölge, başka yapı) "Çevrilemez" yazar. Kurulum kutusunda iki durumda da düğme gizlenir.
  - Altın bütün çevreye yetmiyorsa düğme kapalıdır.
  - Yaratıcı modda yoktur (çizgi gibi bedelli kanaldan gider).

## Kapı

Duvar oyuncunun işçisini de durdurur. Kapı yapılan duvardan işçi geçer, düşman geçmez. Kapalı bir çerçeve kuleye mermi taşıyan işçiyi dışarıda, üssün işçisini içeride bırakırdı. Bu yüzden her çerçevenin bir parçası kapı olarak kurulur:

- Çerçeve üssü içine almıyorsa kapı üsse en yakın parçadır (işçiler oradan gelir).
- Çerçeve üssü içine alıyorsa kapı en yakın kaynak düğümüne bakan parçadır.
- Çevrede oyuncunun kendi kapısı zaten varsa yeni kapı açılmaz.

Kapı parçası kurulamazsa (kenar bu arada doldu, altın yetmedi) kapı, kurulan parçalardan ona en yakın olana geçer; çerçeve kapısız kalmaz. Kapı yalnızca kurulacak parçalardan seçilir. Sırasını istemci gönderir (`gate`); kapı zaten oyuncunun kendi duvarında bedelsiz açılıp kapanabildiği için sunucu bu sırayı denetlemekle yetinir. Önizlemede kapı parçasının ortası boş çizilir ve etikette "1 kapı" yazar.

## Sınırlar

- Tek `wall:line` en fazla `WALL_LINE_SERVER_MAX_PIECES` (36) parça kurar.
- Tek `wall:rect` en fazla `WALL_RECT_SERVER_MAX_PIECES` (120) parça kurar; bu en büyük arenanın (24×36) çevresidir.
- İki mesajın da kovası dardır: 6 mesaj, saniyede 3.
- Altın yetmezse parçalar sırayla kurulur ve geri kalanı atlanır.
- Operatör bedeni olan oyuncuda bedel komut anında ayrılır, beden parçaları sırayla örer. Kuyrukta bekleyen parça yeniden ayrılmaz: aynı çerçeveye ikinci dokunuş sessizce yok sayılır. Örtüşen çerçevede yalnızca yeni parçalar ayrılır.
- Oynanabilen iki operatörün de bedeni var. Komut anında kurulum yalnızca bedeni düşmüş oyuncunun yolu.

Testler: `tests/wall-line.test.mjs`, `tests/wall-line-client.test.mjs`, `tests/wall-rect.test.mjs`.

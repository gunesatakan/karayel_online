# Gerçek cihaz test listesi

Tarayıcı emülasyonu dokunmatiği, ses kilidini, tam ekranı ve iOS araç çubuğunu tam taklit etmiyor. Yayından önce bu listeyi en az iki gerçek cihazda geç:

- **iPhone, Safari:** iOS 16 ya da üstü.
- **Android, Chrome:** orta segment bir telefon yeterli.

Her maddenin sonuna ✅ / ❌ ve kısa bir not yaz. ❌ için cihaz modelini, tarayıcıyı, dili ve mümkünse ekran görüntüsünü ekle.

## 1. Açılış

- [ ] Oyun 10 saniyeden kısa sürede menüye geliyor.
- [ ] İlk açılışta üstte veri bildirimi çıkıyor.
  - "Ayrıntılar" açılıp kapanıyor.
  - "Tamam" ve "Kapat" bildirimi kaldırıyor.
  - Sayfa yenilenince bildirim bir daha gelmiyor.
- [ ] Menüde yatay kaydırma yok; hiçbir yazı ekran dışına taşmıyor.
- [ ] Alt çubukta TR | EN değiştirilince menü anında o dile geçiyor; yenileyince seçim korunuyor.

## 2. Ses

- [ ] Menüde ilk dokunuştan sonra lobi müziği çalıyor (bekleme odasında da sürüyor); alt çubuktaki ♪ düğmesi onu kapatıp açıyor ve seçim yenilemede korunuyor. Maç başlayınca müzik kısa bir geçişle susuyor. Dalga 4, 6, 9, 10, 14, 16 ve 18'in savaşında dalga müziği yavaşça açılıp boşluksuz döngüde çalıyor, dalga temizlenince sönüyor; müzik kaydırıcısı onu da kısıyor. iOS'ta sessiz mod anahtarı kapalıyken dene.
- [ ] Uygulama arka plana alınıp geri dönülünce ses geri geliyor.
- [ ] Maç içi menü (☰) panelinde ses ayarları çalışıyor; titreşim yalnızca Android'de görünüyor. Panelin en üstündeki "Menüye dön" onay sorup ana menüye dönüyor.

## 3. Ekran

- [ ] **Android:** ilk dokunuşta tam ekrana geçiyor.
- [ ] **iPhone:** tam ekran yok (Safari desteklemiyor). Araç çubuğu açılıp kapanınca dokunuşlar yine doğru kareye düşüyor; harita kaymıyor.
- [ ] Telefon yatay çevrilince oyun bozulmuyor; dikeye dönünce eski düzene geliyor.
- [ ] Çentikli ekranda (notch, Dynamic Island) HUD ve alt çubuk kesilmiyor.

## 4. Bir maç (Türkçe, sonra İngilizce)

- [ ] **Savaşa Gir:** maç açılıyor; normal maçta eğitim kutusu yok.
- [ ] **Kule kurma:**
  - Kuleler'i aç ve bir kuleyi parmakla haritaya sürükle.
  - Kule doğru kareye konuyor; kötü bir kareye bırakınca uyarı çıkıyor.
- [ ] **Kule paneli:** bir kuleye dokunup paneli aç.
  - Sayılar okunuyor; paneli büyütüp küçültmek çalışıyor.
  - Bir satıra dokununca döküm açılıyor.
- [ ] **Akış:** Başlat'a bas. Dalgalar arasında oyun durmuyor; geçişte kısa "DALGA n/20" damgası çıkıyor. Takılma ya da ani yavaşlama var mı? Varsa hangi dalgada?
- [ ] **Nexus ve yön:** nexus sol alt köşede ve alt çubuğun altında kalmıyor. 7. dalgada sağ kenarda yaklaşan kenar uyarısı, 8. dalgadan sonra sağdan gelen düşman; soldan ve alttan gelen yok.
- [ ] **Dalga sonu kartları ve mağaza:**
  - Dalga bitince saha duruyor, damgadan sonra kart eli geliyor; arka arkaya 2 kart (5. dalgadan önce 3). "Değiştir" her elde bir kez.
  - Kartlar bitince mağaza kendiliğinden açılıyor: 3 eşya, "Yenile" bedeli yazıyor. Kapatınca alt çubuktaki düğmeden geri geliyor; dalga başlayınca düğme kayboluyor.
  - Bariyer ve Ziftli Zemin kartında haritadan kare seçimi çalışıyor; konan çelik blok ve zift lekesi haritada görünüyor; kalan hak yazıyor.
  - Takılacak kulesi olmayan eşyanın düğmesi kapalı ve "uygun kule yok" yazıyor.
  - Eşyaya dokununca mağaza, çekmeceler ve kule paneli kapanıyor; takılabileceği kuleler halkalı, takılamayanlar soluk; altta şerit (eşyanın adı, fiyatı, ne yaptığı, kaç kule, "Vazgeç"). Halkalı kuleye tek dokunuş altını kesip eşyayı takıyor, kule panelini açmıyor; bildirimde kulede ne değiştiği yazıyor, mağaza geri geliyor. Vazgeçmek ya da başka bir çekmece açmak altın kesmeden mağazaya döndürüyor.
  - Mağaza açıkken alt çubuk yerinde: "Kuleler" mağazayı kapatıp kule çekmecesini açıyor; "Dalgayı başlat" da çalışıyor.
- [ ] **Tek dokunuş:** karoya dokunmak işi yapıyor, basılı tutmak yalnızca anlatıyor; parmak kayınca ya da hızlı çift dokununca ikinci iş yapılmıyor. Satış yine onay soruyor.
- [ ] **Kule kurma:** karoya dokun, haritaya dokun: kule kuruluyor. Duvar "Bitti" diyene kadar seçili. Sürükleyerek kurma eskisi gibi.
- [ ] **İşçi:**
  - İşçi › Yönetim listesinin başındaki "İşçi Al" tek dokunuşla alıyor; işçi seçili geliyor.
  - İşçi › Yönetim: işçiye dokununca çekmece tek satıra iniyor, harita görünüyor; kaynağa ya da binaya dokununca atanıyor, İptal geri dönüyor.
  - Dalga sürerken satırlara dokunuş kaçmıyor; yük ve kalan sayıları akıyor.
  - İşçi › Ağaç parmakla kaydırılabiliyor.
- [ ] **Eğitim (ana menü › Eğitim):** ZentaX ile ayrı bölüm açılıyor; adımlar sırayla geliyor, her adım yapılınca geçiyor (mühimmat zinciri: toplayıcı → hammadde taşıyıcısı → cephane taşıyıcısı → teslimat); GEÇ ve ANLADIM çalışıyor; nexus ölmüyor; son adımdan sonra kısa zafer ve yalnızca "Ana Menü" düğmeli rapor. İlk kez açan cihazda ana menüde "Öğreticiyi oyna / Şimdi değil" kartı bir kez çıkıyor.
- [ ] **Maç sonu:** birkaç dalga sonra kaybet ya da kazan; maç raporu tam görünüyor. Ana menü, Tekrar ve Sonraki aşama düğmeleri çalışıyor.
- [ ] **İngilizce maç:** aynı akışı EN ile tekrarla; kesilen ya da taşan yazı var mı?

## 5. Kesintiler

- [ ] Dalga sırasında ekranı kilitle, 10 saniye bekle, aç: maç devam ediyor ya da yeniden bağlanıyor.
- [ ] Dalga sırasında uçak modunu 5 saniye aç, sonra kapat: "yeniden bağlanıyor" görünüp oyun geri geliyor.
- [ ] Başka bir uygulamaya geçip geri dön.
- [ ] Gelen arama ya da bildirim maçı bozmuyor.

## 6. itch.io üzerinden

Gizli bağlantıyla aç.

- [ ] "Run game" düğmesi oyunu başlatıyor.
- [ ] Oyun iframe'e sığıyor; kenarda kesik yok.
- [ ] Mobilde itch'in tam ekranı çalışıyor.
- [ ] İlerleme (aşama, nişan, dil, eğitim teklifi) yenilemeden sonra duruyor.
  - Safari'de ilerleme itch'e ayrı tutulabilir; Vercel sürümüyle paylaşılmaması normal.
- [ ] **Gizli sekme (Safari gizli gezinme ya da Chrome gizli):** oyun açılıyor ve oynanıyor; ilerlemenin kaydedilmemesi normal.

## 7. Performans

- [ ] 15. dalga ve sonrasında, 10 kuleden fazla varken akıcılık. "i" düğmesindeki FPS değerini not et.
- [ ] Pil tasarrufu modu açıkken oynanabiliyor mu?
- [ ] 20 dakikalık maçtan sonra telefon aşırı ısınıyor mu?

## Hata bildirimi şablonu

```
Cihaz / tarayıcı / dil:
Adım (yukarıdaki madde):
Beklenen:
Olan:
Ekran görüntüsü / video:
```

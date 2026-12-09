# Android paketi (APK): internetsiz, tek kişilik

## Paketi üretmek

```bash
npm run build:apk
```

Çıktı `dist/apk/nexhold-debug.apk`. Telefona kopyalanıp kurulur (telefonda "bilinmeyen uygulamaları yükle" izni gerekir). İlk derleme Gradle ve Android kütüphanelerini indirdiği için birkaç dakika sürer, sonrakiler yaklaşık bir dakika.

Gereken: Android Studio (kendi JDK'sı ve Android SDK 36). `JAVA_HOME` tanımlı değilse Android Studio'nun JDK'sı kullanılır.

## Nasıl çalışıyor

Web sürümünde oyun mantığı (`MatchRoom`) Fly.io'daki sunucuda döner, istemci yalnızca çizer; tek kişilik oyun da sunucuda bir oda açar. Telefon paketinde aynı `MatchRoom` cihazda çalışır:

- **Yerel oda.** `MatchRoom` bir Web Worker'da kurulur (`apps/web/src/local/local-room.worker.ts`). Simülasyon çizimden ayrı iş parçacığında döner; yoğun anda oyun mantığı gecikse de çizim donmaz.
- **Sunucu paketlerinin taklidi.** Worker sunucunun `MatchRoom.ts`ini doğrudan içe aktarır. `colyseus` (sunucu paketi) ile `node:crypto`, `node:perf_hooks`, `node:net` küçük taklitlere yönlenir (`apps/web/local-room-aliases.mjs`, `apps/web/src/local/shims/`). Oda mantığına dokunulmadı.
- **İstemci taklidi.** Oyun sunucuyla colyseus.js üzerinden konuşur ve odadan yalnızca `send`, `onMessage`, `onLeave`, `leave`, `roomId`, `sessionId` kullanır. `apps/web/src/local/local-client.ts` aynı yüzeyi worker'a bağlar; menü ve oyun sahnesi farkı görmez.
- **Yerel kip.** `apps/web/src/local/boot-local.ts` giriş noktasıdır: yerel kipi açar (`apps/web/src/local-mode.ts`), sonra oyunu yükler. Bu kipte sunucu sağlık kontrolü, telemetri, önbellek işçisi, "Online" menüsü ve Bounty Board rozeti kapalıdır.
- **Yazı tipleri.** Google'dan değil paketten (`@fontsource/*`); telefon internetsiz çalışır.

## Derleme kipleri

| Komut | Çıktı | Kullanım |
| --- | --- | --- |
| `npm run build --workspace @karayel/web` | `apps/web/dist` | Vercel (sunuculu) |
| `npm run build:itch` | `dist/itch/nexhold-web.zip` | itch.io, Bounty Board (sunuculu) |
| `npm run build:apk` | `dist/apk/nexhold-debug.apk` | Android, internetsiz |

Yerel kip yalnızca `vite build --mode offline` ile açılır (`apps/web/vite.config.ts`). Web derlemesi worker'ı, taklitleri ve paket yazı tiplerini içermez (`tests/local-room.test.mjs`).

## Android projesi

`apps/web/android` Capacitor 8.6.2 ile üretildi (`apps/web/capacitor.config.ts`, uygulama kimliği `com.gunesatakan.nexhold`). Elle yapılan değişiklikler:

- Ekran dikeye kilitli (`AndroidManifest.xml`, `screenOrientation="portrait"`).
- Uygulama simgeleri `apps/web/public/icon.svg`'nin şekillerinden üretildi (tüm yoğunluklar için normal, yuvarlak ve uyarlanabilir); uyarlanabilir simgenin zemini `#0F172A`.
- Gradle sarmalayıcısı 8.13 (Android Studio önbelleğinde vardı; Android Gradle eklentisi 8.13.0 için yeterli) ve indirme zaman aşımları uzun.

## HTTPS inceleyen antivirüs (Norton)

Norton HTTPS trafiğini kendi kök sertifikasıyla inceliyor. Windows ve Node bu sertifikaya güveniyor (`NODE_EXTRA_CA_CERTS`), Java'nın kendi deposu güvenmiyor ve Gradle indirme yapamıyor ("PKIX path building failed"). `build:apk`, `NODE_EXTRA_CA_CERTS` bir sertifika dosyasını gösteriyorsa JDK güven deposunun bir kopyasına yalnızca o sertifikayı ekleyip (`node_modules/.cache/karayel-apk/truststore.p12`) Gradle'ı o kopyayla çalıştırır. JDK'nın kendisine ve sistem ayarlarına dokunulmaz.

## Doğrulama (2026-12-09)

- Başsız Edge: çevrimdışı derleme açılıyor, tek kişilik maç başlıyor, ilk dalga oynanıyor; dışarıya hiç istek gitmiyor.
- Android 16 emülatörü (WebView 134): APK kuruluyor, menü ve savaş ekranı açılıyor, dalga oynanıyor, konsolda hata yok.
- Gerçek telefonda performans henüz ölçülmedi. Sunucu ölçümünde (dört oyuncu, 38 kule, 20. dalga) bir simülasyon adımı bu bilgisayarda ortalama 1,4 ms, en kötü %1'lik dilimde 4 ms; adım bütçesi 16,7 ms.

## Bilinen noktalar

- **Hata ayıklama paketi.** `assembleDebug` imzasız bir hata ayıklama paketi üretir; kişisel kullanım için yeterli. Play Store için imzalı sürüm paketi (`bundleRelease`) ve bir geliştirici hesabı gerekir.
- **Kayıt.** İlerleme telefonda, uygulamanın kendi deposunda tutulur; web sürümüyle paylaşılmaz. Uygulama kaldırılırsa silinir.
- **Çok oyunculu yok.** Yerel kipte yalnızca tek kişilik oyun var.
- **İlk dokunuş.** Menü, oyun motoru (Phaser) hazır olmadan gelen "Savaşa Gir" dokunuşunu sessizce yok sayıyor. Yavaş telefonda ilk dokunuş boşa gidebilir; bu web sürümünde de böyle.

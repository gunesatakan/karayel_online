# Atakan

## Kisa Ozet

Atakan, adaptif savunma, kule sinerjisi ve kontrollu kaos uzerine kurulu moduler bir strateji karakteridir.

Ham gucu en yuksek karakter degildir. Asil gucu, kulelerini dogru konumlandirmaktan, yalniz calisan kulelerden verim almaktan, isaretleme ve baglanti mekanikleriyle takim hasarini buyutmekten gelir.

Atakan oyuncusu oyunu "tek tek kule koyup beklemek" yerine, kuleler arasindaki iliskiyi ve dalga temposunu yoneterek oynar.

Sayilar 2026-12-08'de koddan (origin/main 94b7fa1) esitlendi; seviye tablolari `node tools/atakan-tables.mjs` ile uretilir (bkz. Kule Level Stat Tablolari).

## Karakter Kimligi

| Alan | Deger |
|---|---:|
| Karakter ID | `warrior` |
| Ad | AttackLord (oyunda gorunen ad; kodda ve bu belgede Atakan) |
| Rol | Moduler Stratejist |
| Tema | Adaptif savunma, kule sinerjisi, kontrollu kaos |

## Oynanis Felsefesi

Atakan'in oyun tarzi uc ana fikir uzerine kurulu:

1. **Moduler verimlilik**
   Kuleler tek basina veya dogru baglandiklarinda normal degerlerinin ustune cikar.

2. **Isaretleme ve takim hasari**
   Takipci kulesi dusmanlari isaretler. Isaretli dusmanlar Atakan'in diger kulelerinden ve takim arkadaslarindan daha fazla hasar alir.

3. **Gec oyun yatirimi**
   Ucube gibi kuleler erken oyunda pahali ve zayif baslar, fakat seviye aldikca ve seviye secimleriyle buyuk bir yatirima donusur.

## Pasif: Kendi Halinde Uretkenlik

**Aciklama:**  
Tek basina duran Atakan kuleleri daha verimli calisir. Dogru moduler kurulumla Atakan, ham guc eksigini kapatir.

**Mevcut uygulama:**

- Atakan'a ait kule, Sunucu haricinde yalniz durumdaysa pasif aktif olur.
- Yalniz sayilmasi icin kapladigi karelerin cevresindeki karelerin (kosegenler dahil;
  1x1 kulede sekiz kare, 2x2 Ucube'de on iki kare) bos olmasi gerekir. Olcum
  mesafe degil kare komsulugudur, bu yuzden harita olcegiyle birlikte buyur.
- Komsu sayimi kule sahibine bakmaz ve duvar disindaki her yapiyi (Sunucu, lojistik
  binalari dahil) komsu sayar; Sunucu yalnizca bonusu kendisi almaz.
- Duvar komsu sayilmaz (`countsAsTower`): kuleyi duvarla cevrelemek pasifi kapatmaz.
- Pasif aktifken (`ATAKAN_ISOLATION_DAMAGE_MULTIPLIER = 1.25`, `ATAKAN_ISOLATION_RANGE_MULTIPLIER = 1.5`, `packages/shared/src/balance/index.ts`):
  - Kule hasari `x1.25` olur (2026-12-25; once `x1.5`). Sonuc tam sayiya yuvarlanir: 2 -> 3, 5 -> 6.
  - Kule menzili `x1.5` olur.
  - Atis araligi degismez (`ATAKAN_ISOLATION_FIRE_RATE_MULTIPLIER = 1`); DPS kazanci hasarin kendisi kadar, `x1.25`. Eskiden hasar `x1.12`, aralik `x0.9` idi.
- Sunucu kulesi pasiften etkilenmez.

## Kuleler

Kulelerin tanimi `packages/shared/src/characters/atakan/turrets/index.ts`. Tablolardaki "tanim" degerleri oradaki alanlardir; oyunda uygulanan deger ayrica yazilmistir:

- Insa bedeli tanimdaki maliyetin 2 katidir (`getTowerBuildCost`).
- Vurus hasari tam sayidir ve seviye seviye elle yazilidir (`damageByLevel`; bkz. Level ve Upgrade Formulleri).
- Menzil tanimin `2/3`'udur (`GLOBAL_TOWER_RANGE_MULTIPLIER`) ve dunya birimiyle yazilir; 1 kare = 34 birim. Atakan kulelerinin seviye basina menzil artisi 5.5'tir (`ATAKAN_RANGE_PER_LEVEL`). Taban menziller ve artis 2026-10-14'te yariya indi (eskiden Takipci 112, artis 11).
- Atis araliklari oyun suresidir; gercek sure `/ 0.8` (`GAME_SPEED_MULTIPLIER`).

### 1. Takipci

**Rol:** Hasar, isaretleme  
**Sinif:** Hasar  
**Hasar turu:** Fiziksel  
**Vurus turu:** Mermi

Takipci, Atakan'in takim hasarini acan temel kulesidir. Dengeli tek hedef hasari verir ve vurdugu dusmana `Takipte` isareti koyar.

| Ozellik | Deger |
|---|---:|
| Maliyet | 84 altin (tanim 42) |
| Upgrade maliyeti | Deneyim + altin, insa bedeline orantili |
| Menzil | 56 (tanim); oyunda Lv1 37.3, Lv10 70.3 birim |
| Hasar | Lv1 2, Lv10 5 |
| Atis araligi | 720 ms (gercek 0.90 sn) |
| Mermi hizi | 340 |
| AOE | Yok |
| Yavaslatma | Yok |
| Ucan hedef | Vurabilir |

**Takipte mekanigi:**

- Takipci vurdugu hedefe `Takipte` uygular.
- Isaret suresi 6.5 saniyedir (oyun suresi; gercek ~8.1 sn). Sure esyalari isareti de uzatir.
- Takipte olan dusmanlar, Takipci haricindeki kaynaklardan 1 / 2 / 3 yiginda `+%15 / +%30 / +%60` hasar alir (`TRACKING_MARK_DAMAGE_BY_STACKS`, `packages/shared/src/tower-rules.ts`); dogrudan vurusta en az +1.
- Takipci kuleleri (takim arkadasininki dahil) isaretin kendisinden bonus hasar almaz.
- Debug Lazer, normal hedef seciminde Takipte dusmanlara oncelik verir.
- Atakan ultisindeki drone'lar, oyuncunun sectigi moda gore dusmana kamikaze saldirisi yapar veya usse can dondurur.

### 2. Sunucu

**Rol:** Yuk dengeleme
**Sinif:** Hibrit
**Saldiri:** Yok (kendisi ates etmez, hasar vermez)

Sunucu kendi basina saldirmaz. Haritanin her yerinden en fazla iki kuleye baglanir; ucuncu bir kuleye baglanirsa en eski bag duser, ayni kuleye yeniden dokunmak bagi kaldirir. Takim arkadasinin kulesine de baglanir (kulenin sahibine `link:joined` bildirimi gider). Kurallar `packages/shared/src/server-relay` ve `MatchRoom` (`findServerRelayTarget`, `updateTowers`, `spawnTowerProjectile`, `fireDebugLaser`).

| Ozellik | Deger |
|---|---:|
| Maliyet | 148 altin (tanim 74) |
| Upgrade maliyeti | Deneyim (6-9. seviye x2, 10. seviye x4) + altin (normal tablo) |
| Menzil | Global (haritanin her yerindeki kuleye baglanir) |
| Bag sayisi | 2 |
| Enerji deposu | 100 (mermi deposu yok) |

**Yuk Dengeleme (sahibin karari, 8 Aralik 2026):**

- Bagli kule (A) once kendi menzilinde, normal hedef secimiyle bakar. Hedef yoksa ortaginin (B) konumundan ve B'nin menzilinde, A'nin kendi hedefleme kipiyle (ilk, en guclu, isaretli...) ve A'nin hedefleyebildigi dusmanlar arasindan secer (havayi vuramayan kule ortaginin yerinden de vuramaz; siperin ardi B'nin yerinden bakilir). B'nin alani Debug Lazer asiri yuklemesinde bile normal menzilidir (haritayi kaplamaz).
- A hedefe doner (kendi donus hiziyla; kaba nisanda hedef konisine girene kadar); atis B'nin govde merkezinden cikar, B'den hedefe gider (namlu agzi ve koni sapmasi yok; oncul nisan varsa B'nin yerinden). A kendi atis araligiyla atar, kendi mermi/enerji/isisini harcar; B hicbir sey harcamaz, kendi atisi aksamaz.
- Hedef namlunun kilidi gibi tutulur: hedef gecerli kaldikca ve A ona henuz atmadiysa ya da kilit suresi (1,5 sn + kart payi) dolmadiysa ayni hedef. A kendi menzilinde hedef bulunca aktarim biter.
- Hasar = A'nin hasari eksi kayip (10 - Sunucu seviyesi, tablo asagida), en az 1. A'nin kart, esya ve yalnizlik (x1,25) carpanlari gecerli. Ayni cifti birden cok Sunucu bagliyorsa en yuksek seviyelisi (esitlikte once baglayan); enerjisi yetmeyen Sunucu aday degil.
- Oldurme, altin, deneyim, kart ve kule yiginlari A'nindir. Takipci isaretini koyar; Obsesyon'un odagi surer; Ucube ve "kesintisiz ates" yiginlari (Isinma Turu) aktarim hedefi buldukca hedefsiz sayilmaz, surer. Cifte Namlu'nun ikinci mermisi de B'den cikar.
- Mesafeye bakan her sey aktarimda atisin ciktigi yerden ve B'nin alaniyla olculur: merminin olu bolgesi (B'nin en kisa menzili; A'nin olu bolgesi degil), Lazer Telemetre'nin "menzilin dis yarisi" kritigi ve Uzak Menzil'in oldurme altini (`relayOrigin`, `getActiveRelayOrigin`). Aktarilan vurus A'nin menzilinin hep disinda oldugu icin A'dan olculseydi her vurus "uzak" sayilirdi.
- Debug Lazer: normal isin aktarilir (B'nin merkezinden hedefe, A'nin isini). Aktarilan isinla oldurulen isaretli dusman asiri yuklemeyi tetiklemez; asiri yukleme turu aktarilmaz.
- Aktaranlar (`canTowerRelayThroughServer`): yalnizca standart tek hedef atis (varsayilan balistik yurutucu) ve Debug Lazer'in normal isini. Bugun Takipci, Obsesyon, Debug Lazer, Ucube ve Zeynep'in Hiza Emri. Aktarmayanlar: aura kuleleri (Izolasyon, Saray Arsivi, Abarti), kaynak binalari, duvar, Tamir Merkezi, depo, Sunucu, ozel yurutuculu kuleler (yorunge, Sentez, Gosteri, Kin, lanet, fisilti) ve kendi hedef kilidi ya da dongusu olanlar (Hedefci, Parlama, Oluler Bagi, Kirik Ayna). Takim arkadasinin kulesinde de ayni kural. Aktarmayan kule yine ortagina alan verebilir (B olarak): ates eden ya da aura yuruten her kule (`canTowerHostServerRelay`).
- Enerji ("anlik tuketim yuksek"): Sunucu bosta enerji yakmaz. Aktarim yaparken atis basina 12 x A'nin atis araligi (oyun saniyesi) kadar enerji ceker: oyun saniyesinde 12 (gercek saniyede 9,6). Depoda yetmezse aktarim olmaz (A bosta kalir; ayni tikte baska bir kule depoyu bitirdiyse o atis da olmaz). Isciler Sunucu'ya oteki kuleler gibi enerji tasir; mermi tasimaz.
- Sunucu yikik, devre disi (`Tukenmis`, `offlineUntil`), beklemede ya da kolu kapaliyken aktarim yoktur.
- Kalkanlar (8 Aralik 2026): menzil ve soguma paylasimi, bilgi sistemi (tur basina bilgi, artislar, Bilgi Bankasi nisani, panel bolumu, tel alani).
- Degismeyen: Sunucu kontenjandan 1 yer tutar, komsu sayilir (yalnizligi bozar), yalnizlik bonusu almaz, ates etmez, insa bedeli ayni.

| Lv | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Aktarim kaybi (hasar) | 9 | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |

**Panel ve gorsel:**

- Sunucu panelinde "Yuk dengeleme" bolumu: aktarilan hasar ("−9 hasar", sonraki seviye), aktarim enerjisi (gercek saniyede 9,6) ve bag sayisi; nasil calistigi varsayilan kapali notta. Bagli kulenin panelinde "Sunucu bagi": "bostayken ortaginin alanina ates eder (−N hasar)" (en yuksek seviyeli Sunucu) ya da kule aktarmiyorsa "aktarmaz".
- Aktarilan atis (sahibin onayi): A'nin namlusu teper (A'dan mermi cikmaz); Sunucu'dan A'ya ve B'ye giden ince bag cizgileri ve kose ayraclari 220 ms boyunca kalinlasip sertlesir (`apps/web/src/vfx/atakan-signatures.ts`, `drawServerLinks`); B'nin govde merkezinden A'nin kendi mermisi ya da isini cikar. Kayan nokta, veri paketi, kod kivilcimi yok. Tel: `projectile:spawn` ve isinin `relay` alani (`ServerRelayWire`: Sunucu, A, B).
- Reaktorun cevresine sizan elektrik arklari canli cizilir ve hafifce dalgalanir (`apps/web/src/vfx/server-reactor.ts`). Bag calismadiginda arklar soner.

**Olcum (yuzdeli eski kuralla; bot, asama 1, 120 tohum, `docs/simulator.md` "Sunucu: Yuk Dengeleme"):** Sunucu'suz 6,12 dalga; Sunucu Sv 1 6,24 (+0,13 ± 0,20, 1-4. dalga sizintisi 2,31 -> 1,87); Sv 10 6,28 (+0,17 ± 0,20; 1-4. dalga 1,46). Mac basina ~106 aktarilan atis, toplam hasarin %3,8'i. Prototip (eski kod, menzil paylasimi acik: aktarim alani iki menzilden buyugu) 6,45 / 6,56 vermisti; alani ayni yapan deneme 6,38.

### 3. Izolasyon Kulesi

**Rol:** Alan kontrolu  
**Sinif:** Kontrol  
**Hasar turu:** Yok  
**Vurus turu:** Aura

Izolasyon Kulesi hasar vermek icin degil, dusman temposunu bozmak icin kullanilir.

| Ozellik | Deger |
|---|---:|
| Maliyet | 116 altin (tanim 58) |
| Upgrade maliyeti | Deneyim + altin, insa bedeline orantili |
| Menzil | 52 (tanim); oyunda Lv1 34.7, Lv10 67.7 birim |
| Hasar | 0 |
| Atis araligi | 620 ms (gercek 0.78 sn) |
| Yavaslatma | 850 ms (vurus yavaslatmasi; seviye basina +90 ms) |

**Izolasyon mekanigi:**

- Menzilindeki dusmanlari yavaslatir.
- Kendi karesi ve etrafindaki 1 karelik 3x3 alanda baska kule yoksa izole sayilir (Atakan pasifiyle ayni kural; duvar sayilmaz).
- Bu alan secili Izolasyon Kulesi uzerinde kare grid overlay olarak gorunur.
- Izole haldeyken atis yapmak yerine aura gibi calisir. Aura 220 ms'de bir tazelenir ve yaricapi kulenin menzilidir; izole kule Atakan pasifini de aldigi icin bu menzil `x1.5`'tir (Lv1 52, Lv10 101.5 birim).
- Izole aura, dusman alanin icindeyken anlik hiz carpani uygular. Dusman alandan ciktigi anda aura slow'u biter.
- Vurus yavaslatmasi ve izole aura ayni seviye egrisini kullanir (`ISOLATION_SLOW_CURVE`, `packages/shared/src/tower-rules.ts`):

```txt
Yavaslatma(L) = 0.10 + (clamp(L, 1, 10) - 1) * 0.40 / 9
Hiz carpani   = 1 - Yavaslatma(L)
```

| Level | Yavaslatma | Hiz carpani | Buz Kirigi kritigi |
|---:|---:|---:|---:|
| 1 | %10.0 | 0.900x | %15.0 |
| 2 | %14.4 | 0.856x | %21.7 |
| 3 | %18.9 | 0.811x | %28.3 |
| 4 | %23.3 | 0.767x | %35.0 |
| 5 | %27.8 | 0.722x | %41.7 |
| 6 | %32.2 | 0.678x | %48.3 |
| 7 | %36.7 | 0.633x | %55.0 |
| 8 | %41.1 | 0.589x | %61.7 |
| 9 | %45.6 | 0.544x | %68.3 |
| 10 | %50.0 | 0.500x | %75.0 |

- Buz Kirigi: vurus yavaslatmasi kritik gelirse yavaslatma kesri 1.5 kat olur (%40 -> %60), en fazla %90. Aura kritik gelmez (220 ms'lik tikte zar atmak yavaslatmayi titretirdi); kart Izolasyon'a vurus yavaslatmasindan isler.
- Diger kulelerin vurus yavaslatmasi duz %52'dir (hiz 0.48x); Buz Kirigi kritigiyle %78.
- Derin Dondurma %60 ya da daha fazla yavaslayan (hizi 0.4x'e ya da altina inen) dusmani dondurur. Izolasyon (en fazla %50) ve duz vurus yavaslatmasi (%52) buna yalnizca Buz Kirigi kritigiyle ulasir: 8. seviyeden itibaren Izolasyon'un kritik yavaslatmasi (%61.7 ve ustu) dondurur, 7. seviyede kritikle %55, dondurmaz. Tavandaki Sogutma Kanali (%60) ve Zeynep'in en guclu yavaslatma komutu (zincirli buyuk komut, otorite ~8 ve ustunde tam 0.4x) kritiksiz de dondurur.

### 4. Obsesyon Kulesi

**Rol:** Hasar  
**Sinif:** Hasar  
**Hasar turu:** Psisik  
**Vurus turu:** Carpma

Obsesyon Kulesi ayni hedefe odaklandikca guclenir. Tank dusmanlara oncelik verir.

| Ozellik | Deger |
|---|---:|
| Maliyet | 216 altin (tanim 108) |
| Upgrade maliyeti | Deneyim + altin, insa bedeline orantili |
| Menzil | 59 (tanim); oyunda Lv1 39.3, Lv10 72.3 birim |
| Hasar | Lv1 5, Lv10 20 |
| Atis araligi | 760 ms (gercek 0.95 sn; carpma kulesi, seviyeyle degismez) |
| Mermi hizi | 330 |
| Ucan hedef | Vurabilir |

**Odak mekanigi:**

- Ayni hedefe vurdukca `focusStacks` artar (birikimi olmayan kulenin ilk vurusu 0 yiginla).
- Her stack vurusa duz hasar ekler: Lv1-4 `+1`, Lv5-9 `+2`, Lv10 `+3`; en fazla 10 stack (`+10 / +20 / +30`). Puan yalnizlik carpanindan sonra eklenir.
- Hedef degisince birikimin yarisi (asagi yuvarli) 2 saniye korunur (`carry`; sahibin istegi, 2026-12-28): son vurustan sonra 2 saniye icinde yeni hedefe vurursa ilk vurus yarim birikimle, sonrakiler onun ustune `+1` ile gider. Gec kalirsa sifirdan baslar.
- Tank dusmanlara oncelik verir (hedefleme `strongest`).

**Korku mekanigi:**

- Korku etkisi kule seviye 3 ve sonrasinda acilir.
- Birikim 2'ye ulasinca (sifirdan 3. vurus; yarim birikimle daha erken) hedefe `Korku` uygulanir.
- Lv3-4 arasinda korku suresi 1.5 saniyedir.
- Lv5-6 arasinda korku suresi 3 saniyeye cikar.
- Lv7-9 arasinda korku suresi 4.5 saniyedir.
- Lv10'da korku suresi 6 saniye olur (sureler oyun suresi; `getObsessionFearDurationMs`, `apps/server/src/rooms/MatchRoom.ts`).
- Korkan dusman sure boyunca yol uzerinde geri kacar.
- Ayni hedefe ek vuruslar korku suresini tazeleyebilir.

### 5. Debug Lazer

**Rol:** Hasar, AOE  
**Sinif:** Hasar  
**Hasar turu:** Işık
**Vurus turu:** Odaklanma

Debug Lazer, dusmana mermi firlatmak yerine kule ile hedef arasinda lazer baglantisi kurar. Kucuk ama cok sik hasar vererek isaretli hedefleri eritmek icin tasarlanmistir.

| Ozellik | Deger |
|---|---:|
| Maliyet | 150 altin (tanim 75) |
| Upgrade maliyeti | Deneyim + altin, insa bedeline orantili |
| Menzil | 67 (tanim); oyunda Lv1 44.7, Lv10 77.7 birim |
| Hasar | Lv1 2, Lv10 6 |
| Atis araligi | Lv1 0.34 sn, Lv5 0.30 sn, Lv10 0.24 sn |
| Overdrive tick araligi | Normal atis araliginin yarisi: atis + ortasinda bir ara tik (Lv5 0.15 sn, Lv10 0.12 sn) |
| Mermi hizi | 620 |
| AOE radius | 10 |

**Normal mod:**

- Takipte dusmanlara oncelik verir.
- Odak lazeri hedefe dogrudan hasar verir.

**Overdrive:**

- Overdrive 5. seviyede acilir; altinda isaretli oldurme siradan bir oldurmedir.
- Debug Lazer (Lv5+), Takipte bir hedefi oldururse overdrive tetiklenir.
- Overdrive suresi 3 saniyedir (oyun hizi dahil gercek 3.75 sn); Lv10'da 4 saniye (gercek 5 sn). Sahibin istegi (2026-12-06): us haritanin ortasinda, dusman dort yandan geliyor; kiris tam tur atiyor (eskiden 2 ve 3 sn'lik zincir ve iki yana supurme).
- Tam tur: kiris oldurulen isaretli dusmanin yonunden cikar, saat yonunde 360 derece doner ve basladigi yonde biter. Hizi yarim kosinus egrisiyle degisir (`getDebugLaserOverdriveTurn`): yavas baslar, ortada en hizli (ortalamanin pi/2 kati; Lv5-9'da ~150 derece/sn), sonda yavaslar. Yavas baslangic ve bitis oldurulen dusmanin yonune denk geldigi icin o yondeki dusmanlar en cok vurusu alir.
- Lv10: tek kiris yerine iki isin; overdrive 4 saniye surer (gercek 5 sn). Ikisi de ayni yonden (oldurulen dusman) cikar, biri saat yonunde digeri tersine ayni egriyle tam tur atar; yarida arkada kesisir, sonda basladiklari yerde bulusur. Normal lazer overdrive boyunca susar.
- Kapanis vurusu yok: sonraki tik bitisten sonraya kalacaksa son tik kirisin bitise kadar gececegi yayi da tarar; isi freni araligi uzatsa da turun sonu bos kalmaz. Overdrive bitince namlu turun basladigi yonden devam eder.
- Kiris sondugunde -- ates edemedigi (enerji, mermi) karelerde ya da kule askida, uykuda, duraklatilmisken (0,2 sn'den uzun cizilmezse) -- o surede donulen yay sonradan vurulmaz; taranan yay kiris yeniden yandigi acidan baslar.
- Overdrive sirasinda:
  - Menzil harita sonuna kadar uzar.
  - Tick sikligi normal lazerin iki katidir (sahibin istegi, 2026-12-09): atis araligi normal lazerinkiyle ayni (atis hizi carpanlari dahil), her atisin sayacinin ortasinda bir ara tik vurur (`DEBUG_LASER_OVERDRIVE_TICKS_PER_SHOT = 2`).
  - Tick hasari normal vurustan 1 fazladir (`DEBUG_LASER_OVERDRIVE_DAMAGE_BONUS`).
  - Son tikten bu yana isinlarin taradigi yaydaki dusmanlar hasar alir; birden fazla isinin altindaki dusman tik basina bir kez vurulur.
  - Kaynak ve isi kule basina ve yalnizca atista: atis basina bir tuketim; ara tikte ve isin basina tuketim yok. Saniyedeki enerji ve isi normal lazerle ayni.
  - Hava hedeflerini normal isinla da overdrive'da da vurur (2026-12-28).

**Hararet:**

- 20 saniyelik pencere icinde 10 saniyeden fazla overdrive'da kalirsa hararet yapar.
- Hararet suresi 5 saniyedir.
- Hararet sirasinda kule calismaz.

### 6. Ucube

**Rol:** Gec oyun hasari  
**Sinif:** Hasar  
**Hasar turu:** Elektrik  
**Vurus turu:** Carpma

Ucube pahali ve zayif baslayan, fakat seviye aldikca buyuyen ve 4, 6, 8 ve 10. seviyelerde oyuncunun secimleriyle sekillenen yatirim kulesidir.

| Ozellik | Deger |
|---|---:|
| Maliyet | 480 altin (tanim 240) |
| Upgrade maliyeti | Deneyim + altin, insa bedeline orantili |
| Boyut | 2x2 (dort kare) |
| Menzil | 59 (tanim); oyunda Lv1 39.3, Lv10 72.3 birim |
| Hasar | Lv1 1, Lv10 7 |
| Atis araligi | 940 ms (gercek 1.18 sn; carpma kulesi, seviyeyle degismez) |
| Mermi hizi | 370 |
| Ucan hedef | Vurabilir |

**Calisma ritmi:**

- Aktif olarak hedef vurabildigi her saniye saldiri hizi stack kazanir. Yalnizca ates edebilirken sayilir: isi kilidinde, enerjisiz ya da muhimmatsiz beklerken stack ve hararet sayaci ilerlemez (stack silinmez, kaldigi yerden devam eder).
- Hedef bulamazsa aktif sure ve stackler sifirlanir.
- Stack basina atis araligi azalir.
- Stack etkisi:

```txt
Atis araligi carpani = 1 - stack * 0.04539
```

- Normal max stack 10'dur (aralik 513 ms).
- Genis Sarj secimiyle max stack 15'e, Derin Sarj secimiyle 20'ye cikar.
- 15 stackte atis araligi 300 ms, 20 stackte 87 ms olur.
- 20 saniye araliksiz calisirsa hararet yapar (Derin Sarj'la 25. saniyede: tavanda 5 saniye ates eder).
- Hararet suresi 10 saniyedir.
- Sogukkanlilik secimiyle hararet (zorunlu kapanma) tamamen kalkar.
- Atis isisi `~10` derece (carpma x elektrik tablosunun 28.6'si x `0.35`, Takipci duzeyi). Surekli atisi isi belirler (saniyede `soguma / atis isisi`); 28.6 ile Ucube diger hasar kulelerinin ucte biri hizda atabiliyor, birkac atista kilide girip uzun sure susuyordu.
- Isi kilidi acilinca (30 derece) bekleme suresi normal araliga iner. Eskiden kilide sokan atisin ~100 derecede frenlenmis araligi (yaklasik 100 kat) kilit acildiktan sonra da suruyordu; bu butun kuleler icin duzeltildi.
- Seviye secimleri 4, 6, 8 ve 10. seviyeye cikinca acilir; her kademede iki secenekten yalnizca biri alinir (`UCUBE_PERK_TIERS`, `packages/shared/src/index.ts`). Eskiden bu ozellikler dalgalar gectikce kendiliginden aciliyordu.

**Seviye secimleri:**

| Seviye | Secenek | Etki |
|---:|---|---|
| 4 | Zincir | Vurdugu hedefe en yakin 2 dusmana (3 kare icinde) seker. Seken hasar ana hasarin Lv4 %46, Lv5 %48, Lv6 %50, Lv7 %72, Lv8 %85, Lv9 %93, Lv10 %100'u. |
| 4 | Geri Itme | Vurdugu dusmani yolda 18 birim geri iter. |
| 6 | Kalibrasyon | Her vurus +1 hasar verir. |
| 6 | Genis Sarj | Max stack 10'dan 15'e cikar. |
| 8 | Genis Govde | Menzil 2 katina cikar, azami cani 2 katina cikar ve cani dolar. |
| 8 | Sogukkanlilik | 20 saniyelik zorunlu kapanma kalkar; hasar Lv8 x1.5, Lv9 x1.4, Lv10 x1.3. |
| 10 | Asiri Yuk | Hasar %100 artar. |
| 10 | Derin Sarj | Max stack 20'ye cikar; zorunlu kapanma 25. saniyeye kayar. |

## Beceriler

Atakan'in 3 aktif becerisi vardir.

### 1. Yonlendirme

**Cooldown:** 16 saniye  
**Sure:** 3 saniye (oyun suresi; gercek 3,75 sn)

Oyuncu haritada basili tutup surukleyerek bir alan secer. Bu sure boyunca mermi ve carpma vuruslu kuleler menzil sinirina takilmadan o alandaki dusmanlara saldirabilir; alandaki dusmanlara her vurus ayni sure boyunca +2 hasar verir (`PROJECTILE_GUIDANCE_DAMAGE_BONUS`). Takip isaretini ezmez, ustune eklenir.

**Mevcut uygulama:**

- Alan koordinati oyuncunun basili tutup surukledigi hedef noktadan gelir.
- Etki suresi 3000 ms (oyun suresi).
- Etki yari capi yaklasik 78 birimdir (~2.3 kare).
- `projectile` ve `impact` vurus tipli kuleleri etkiler.
- Alandaki dusmanlar tum hasar kaynaklarindan `x1.3` hasar alir. Bu pay dusmanin isareti olarak yazilir ve Takipte'nin yerine gecer (carpilmaz): Takipte'li dusman alanda `x1.3` alir; alandan cikinca Takipte payi, bir Takipci yeniden vurana kadar islemez.
- Kulelerin menzil disi hedeflere de uptime kazanmasini saglar.

### 2. Metal Kalkan

**Cooldown:** 30 saniye (oyun suresi; bekleme kartlariyla kisalir)  
**Sure:** 3 saniye (oyun suresi; duvar saatinde `/ GAME_SPEED_MULTIPLIER` = 3,75 sn)

Haritada basili tutup surukleyerek, basis noktasindan birakis noktasina, herhangi bir acida duz ve yikilmaz bir metal kalkan ceker. Yer dusmanlari icinden gecemez; karsi atagin kalkana denk gelen kismi orada durur. Refactor'un (kule tasima) yerine geldi; kule tasima artik yok.

Bu beceri yeni kullanim dilinin ilki: Beceriler sekmesinden silahlandirilmiyor. Sekmedeki satir bilgi (ad, "Haritada basılı tutup sürükle", bekleme durumu); dokunmak yalnizca ipucunu gosterir. Diger beceriler simdilik sekmede, eskisi gibi.

**Jest (istemci; kural `packages/shared/src/characters/atakan/skills/metal-shield.ts`):**

- Esik: isaretci basis noktasindan en az 0,6 hucre (ve ekranda en az 14 piksel) uzaklasmadan hicbir sey gorunmez, hicbir sey gitmez. Duz dokunus ve kucuk el titremesi eskisi gibi isler (kule secimi, yerlestirme vb.).
- Esigin disinda onizleme: basis noktasindan isaretciye ince bir top metali levha hatti, bir kenarinda soguk camgobegi cizgi. Birakinca kalkan cekilir.
- Azami boy karsi atak seridinin genisligi (`COUNTER_SURGE_WIDTH_COLUMNS` x hucre). Daha uzaga surukleme yonu korur, ucu kirpar.
- Isaretci esigin icine donerse onizleme kalkar; orada birakmak hicbir sey yapmaz. Ikinci parmak, `pointercancel`, yakalama kaybi ve harita disina cikmak jesti iptal eder.
- Fare ve dokunmatik ayni kural (farede yalnizca ana tus).
- Bekleme suresinde onizleme hic cikmaz; esik asildiginda en fazla 2,5 saniyede bir "Metal Kalkan N sn sonra hazır" yazar.
- Oncelik: haritada baska bir eylem bekliyor ya da suruyorsa kalkan jesti kapali -- cekmeceden kule surukleme, Yonlendirme / Execute hedeflemesi, isci hedefi, ulti sutunu, esya yerlestirme, isci yasagi, kart perdesi. Basis secili kulenin sat dugmesinde, performans kolunda ya da sahnenin tuvale cizdigi baska bir kontrolde basladiysa o kontrol onceliklidir.

**Sunucu:**

- Istek: `useSkill { slot: 1, x, y, x2, y2 }` (dunya koordinati; baslangic ve uc).
- Dogrulama: operator AttackLord, bekleme dolmus, iki nokta sonlu ve harita icinde, boy en az 0,5 hucre. Uzun gelen uc yonu korunarak azami boya kirpilir. Red `skill:rejected { slot: 1, reason: "bounds" | "short" | "invalid" }`; bekleme harcanmaz.
- Kalkan yapi degil: cani yok, hedef alinamaz, kirilamaz, kule listesine girmez.
- Yer dusmanlari: hucre merkezleri arasindaki gecisi kesen kalkan o gecisi kapatir; dusmanin kendi adimi ise gercek konumundan sorulur ("durdugum yerden o hucrenin merkezine duz yururken kalkani keser miyim"). Hareket adiminda son bir kapi var: kalkani kesen adim atilmaz. Kalkan belirirken cizgiye deyen dusman bulundugu tarafa itilir.
- Dusmanlar kalkani gorusle gezinmeyle dolasir (kalkan her zaman biliniyor; kalkan sahadayken capraz adim yok). Yol tumden kapaliysa bildikleri yapilara (duvar/kule) vururlar; kalkan hicbir zaman kirma adayi degildir ve kalkanin arkasinda kalan yapiya vurulamaz. Ulasilabilen yapi yoksa kalkan kalkana kadar beklerler.
- Kule avcisi, enerji yiyici, bombaci ve toplayici da durur: ozel yol alani kalkanin kestigi gecisi yok sayar (kirilacak engel degil, gecis yok).
- Ucan dusmanlar, isciler ve dusman mermileri engellenmez. Takimin tarafina gecmis dusmanlar (hukmedilmis, olumsuz, cevrilmis) etkilenmez.
- Kalkan belirince ve kalkinca gezinme tazelenir (`markShieldNavigationDirty`: kapali cikis ve cikmaz sokak hafizasi, ozel yol alanlari). Kule yerlesim onbellekleri ve ana kapi uyarisi (`flow:shift`) eskitilmez. Kalkan kalkinca, adimini kalkanin kestigi dusmanlarin gezinme durumu sifirlanir ve kalkan dururken aldiklari kirma kilidi duser.
- Karsi atak: on cizgi kalkana ulastiginda kalkanin seridin genislik eksenine izdusumu (seride kirpilmis) o serit icin kalici olarak durur; genisligin geri kalani ilerler. Yutulan parcanin arkasindaki yapilar o seritten hasar almaz. Kalkan harcanmaz. Hesap yone bagimsiz (`packages/shared/src/waves/surge-absorption.ts`).
- Yeni zar yok; kalkan cekilmeyen kosu eskisiyle bire bir ayni.

**Tel:**

- Snapshot `shields: [{ id, x1, y1, x2, y2, ms }]` (yalnizca kalkan varken; `ms` kalan omur). Her karede tam gittigi icin yeni katilan ve yeniden baglanan ilk karede gorur.
- Karsi atak kaydi `surges[].cut: [from, to, p, ...]` (yalnizca kesik varken): seridin genisliginde dusuk kenardan hucre cinsinden aralik ve on kenarin kesildigi ilerleme.

**Gorsel ve ses:** top metali levhalar, koyu derzler, uclarda dikme, iki uzun kenarda ince camgobegi enerji hatti; acilis ve kapanis hizli ve dogrusal. Serit, yutulan kisminda kalkanda kesik cizilir. Yere oturus sesi kayitli celik levha darbesi (CC0, Kenney Impact Sounds; `ball` ailesi, yeni dosya yok).

### 3. Execute

**Cooldown:** 32 saniye (oyun suresi; diger beceriler gibi `gameDeltaTime` ile akar ve bekleme kartlariyla kisalir)

Secilen tek bir dusmani aninda infaz eder. Ezicilere (brute), sampiyonlara ve kule avcilarina etkisizdir.

**Mevcut uygulama:**

- Oyuncu beceriye basar ("Bir düşmana dokun"), sonra haritada bir dusmana dokunur. Bos zemine dokunmak ya da beceriye tekrar basmak hedeflemeyi iptal eder.
- Istemci dokunulan dusmanin kimligini `useSkill { slot: 2, enemyId }` ile yollar. Konum degil kimlik: istemci dunyayi sunucunun yarim saniye gerisinden ciziyor.
- Hedef Ezici (brute), sampiyon ya da kule avcisiysa istek gitmez ve "Etkisiz" yazar; sunucu da ayni kurali (`isExecuteImmune`) yeniden sorar ve `skill:rejected { reason: "immune" }` yollar.
- Hedef yoksa, olmusse, hukmedilmisse (Zorba), olumsuzsa, cevrilmisse ya da hedeflenemiyorsa (yer altindaki kazici, fazdaki 4. boyut) `skill:rejected { reason: "invalid" }` gelir ("Hedef geçersiz").
- Iki red durumunda da bekleme suresi harcanmaz.
- Kusatma, piyade, kosucu, nisanci ve ucan dusmanlar infaz edilebilir.
- Oldurme normal yoldan gecer (`damageEnemy` -> `finishEnemyKill`, kaynak `warrior-skill-execute`): normal altin ve XP, seri, asist, kosu defteri. Oldurme atana yazilir.
- Hasar yapay oldugu icin tasan hasar primi odenmez (`SYNTHETIC_KILL_SOURCES`).
- Basarili infaz herkese `skill:execute` olarak gider: hedefin uzerinde nisangah kilidi ve sert beyaz flas (~320 ms), kuru bir kilit tiki ve agir bir darbe sesi (kayitli CC0 ornek, Kenney Impact Sounds; `execute` ailesi). Takim arkadasi gorseli soluk gorur, sesi duymaz.

## Ulti: Tam Otomasyon

Atakan'in ultisi, kulelerinden mini-drone cikarma fikrine dayanir.

**Kullanim sarti:** Ulti charge 100 olmalidir.  
**Kullanimdan sonra:** Ulti charge hemen 0'a iner.
**Dolum hizi:** Atakan ultisi normal ulti dolum hizinin ucte biriyle dolar; kill'den gelen ulti puani da ucte bire iner.

Ulti basildiginda oyuncunun her yapisi bir mini-drone uretir. Kod yapiyi sahibinin karakterinden sayar (`useAtakanUltimate`): savas kuleleri, Sunucu ve lojistik binalarinin yaninda Atakan oyuncusunun kurdugu duvar, depo ve Tamir Merkezi de drone cikarir ve Tukenmis olur. Drone'lar gercek oyun nesnesi olarak haritada hareket eder; kule sirasiyla 60 ms (oyun suresi) arayla, AttackLord'un bedeninden (beden dusmusse kuleden) cikar.

Kullanici ultiye bastiginda modu kendisi secer:

1. `Saldiri`: Drone'lar dusmana gider.
2. `Tamir`: Drone'lar usse gider.

**Onarim davranisi:**

- Drone sahibinin ussune (us duzeni; ussuz kuralda nexusa) ulasinca can havuzunu 3 artirir.
- Her drone ayri ayri 3 can yeniler.
- Can havuzu maksimum can degerini asamaz.

**Saldiri davranisi:**

- Drone once en az drone'un gittigi dusmani hedefler; esitlikte mevcut hedefini korur, sonra en yakini secer.
- Haritada hedeflenebilir dusman yoksa saldiri drone'u cikmaz; buna ragmen ulti enerjisi harcanmis olur. Menzil siniri yok (oyun ici aciklama "menzilinde düşman olmayan kule drone üretmez" diyor; kod oyle davranmiyor).
- Hedefe dogru ilerler ve temas ettiginde kamikaze saldirisi yapar.
- Drone hasari dalgayla buyumez (eskiden `dalga ^ 3`); ulti gucu kademesine baglidir (`ATAKAN_ULTIMATE_DRONE_DAMAGE`, `getUltimatePowerMultiplier`, `packages/shared/src/balance/index.ts`):

```txt
Hasar = round(12 * 2 ^ ultiGucu * ulti hasari kart carpani)
```

| Ulti gucu kademesi | Drone hasari | Sonraki kademe bedeli |
|---:|---:|---:|
| 0 | 12 | 100 altin |
| 1 | 24 | 150 altin |
| 2 | 48 | 225 altin |
| 3 | 96 | 338 altin |
| 4 | 192 | 506 altin |
| 5 | 384 | - |

**Gorsel davranis:**

- Saldiri drone'u kirmizi/altin renkte gorunur.
- Nexus onarim drone'u cyan/yesil renkte gorunur.
- Drone'lar hedeflerine dogru yavasca hareket eder; anlik hasar veya anlik heal olarak uygulanmaz.

**Tukenmislik:**

- Drone'lar cikarildiktan hemen sonra Atakan'in tum kuleleri 3 saniyeligine kapanir (gercek saat).
- Bu durum oyun icinde `Tukenmis` status'u olarak gorunur.

## Level ve Upgrade Formulleri

Kule seviyesi maksimum 10'dur.

### Upgrade maliyeti

Her seviye atlama deneyim ve altin ister; ikisi de insa bedelinden hesaplanir (`getTowerLevelExpCost`, `getTowerLevelGoldCost`, `packages/shared/src/index.ts`):

```txt
insa bedeli = round(tanimMaliyeti * 2)
deneyim     = insa bedeli * mevcutSeviye
altin       = round(insa bedeli * oran[hedefSeviye])
```

Bu nedenle ayni hedef level icin daha pahali kulelerin upgrade ucreti her zaman daha ucuz kulelerden yuksektir. Debug Lazer de bu formulu kullanir; eski ozel maliyet tablolari kalkti. Sunucu'nun deneyimi hedef seviyeye gore carpanli (`getServerLevelExpMultiplier`: 6-9. seviye x2, 10. seviye x4; toplam 14.504), altini normal tablo.

Altin oranlari (`TOWER_LEVEL_GOLD_COST_RATIOS`):

| Hedef seviye | Altin orani (insa bedelinin kati) |
|---:|---:|
| 2 | 0.5 |
| 3 | 0.7 |
| 4 | 0.9 |
| 5 | 10 |
| 6 | 1.2 |
| 7 | 1.5 |
| 8 | 1.9 |
| 9 | 2.4 |
| 10 | 40 |

5. ve 10. seviye gercek karar esikleridir: bir kuleyi sonuna kadar goturmek yenilerini kurmaktan cok daha pahalidir.

### Hasar artisi

Her saldiran kulenin on seviyelik tam sayi hasar listesi vardir (`damageByLevel`, `packages/shared/src/characters/*/turrets/index.ts`). Oyuncu hesabi kafadan yapabilsin diye (2026-12-24, "tek haneli denge") genel yuzdeli egri kalkti.

Pasif ve seviye secimi carpanlari bu sayinin uzerine biner ve sonuc tam sayiya yuvarlanir; duz puanlar (Obsesyon yigini, oldurme serisi, Kalibrasyon, isci etkileri, Yonlendirme) en son eklenir. Vurus yine tam sayi iner; artan kusurat kulede birikip sonraki vurusa eklenir (`takeWholeDamage`): 2 hasar +%25, dort vurusta 2+3+2+3 = 10.

Ucube Sogukkanlilik (8. seviye secimi): Lv8 `x1.5`, Lv9 `x1.4`, Lv10 `x1.3`.

### Atis hizi artisi

Genel olarak `projectile/mermi` kulelerin atis araligi seviye ile azalir (`FIRE_INTERVAL_PER_LEVEL = 0.06`):

```txt
Atis araligi = temelAtisAraligi * (1 - (seviye - 1) * 0.06)
```

`impact/carpma` kulelerde level kaynakli saldiri hizi artisi yoktur. Bu kulelerde atis araligi level 1'de neyse level 10'da da ayni kalir; seviyenin gucu vurus hasarindadir.

Minimum atis araligi:

- Normal kuleler: 80 ms
- Takipci ozel egri kullanir; 720 ms'den dogrusal inip Lv10'da 333 ms olur.
- Debug Lazer ozel egri kullanir: gercek 340 ms, Lv5'te 300 ms, Lv10'da 240 ms.
- Debug Lazer overdrive: atis araligi normal lazerinkiyle ayni, her atisin ortasinda bir ara tik (tik sikligi iki kat)
- Izolasyon'un izole aurasi atis degil, 220 ms'lik tazeleme tikidir.

### Menzil artisi

Sunucu haricindeki Atakan kulelerinde seviye basina menzil artar:

```txt
Menzil = (temelMenzil + (seviye - 1) * 5.5) * 2/3
```

5.5 Atakan'in artisidir (`ATAKAN_RANGE_PER_LEVEL`, ortak artis 11'in yarisi); `2/3` butun kulelerin ortak carpani (`GLOBAL_TOWER_RANGE_MULTIPLIER`). Sonuc dunya birimidir ve harita olcegiyle carpilir.

Atakan pasifi aktifse menzil de `x1.5` pasif carpaniyla etkilenir.

## Kule Level Stat Tablolari

Bu tablolardaki degerler pasif, Takipte bonusu, Obsesyon stacki, Ucube aktif stacki gibi gecici carpimlar olmadan hesaplanan baz degerlerdir (ayri sutunla belirtilenler haric).

Tablolar koddan uretilir; denge degisince yeniden uret:

```txt
npm run build --workspace @karayel/shared
node tools/atakan-tables.mjs
```

Tablo notlari:

- `Sonraki seviye`, o levelden bir sonraki levele gecisin deneyim / altin bedelidir.
- Level 10 maksimum level oldugu icin sonraki upgrade yoktur.
- Hasar tek vurusun hasaridir (`getTowerBaseLevelDamage`; kodeksin gosterdigi sayi).
- Atis araligi oyun suresi ms'dir; parantezde gercek saniye.
- Menzil dunya birimidir (kodeksteki sayi; 1 kare = 34 birim).
- DPS gercek saniye basina hasardir (`getTowerRealDps`, oyun hizi dahil); isi, enerji ve muhimmat sinirlari yok sayilir.
- Sunucu hic saldirmadigi icin hasar ve DPS degeri yoktur; gucu baglarindan gelir.
- Izolasyon Kulesi hasar vermez; seviye ile menzili, atis araligi ve yavaslatma degerleri degisir.

### Takipci - Level Statlari

| Lv | Hasar | Atis araligi | Menzil | DPS | Sonraki seviye (deneyim / altin) |
|---:|---:|---:|---:|---:|---:|
| 1 | 2 | 720 ms (0.90 sn) | 37.3 | 2.2 | 84 / 42 |
| 2 | 3 | 677 ms (0.85 sn) | 41.0 | 3.5 | 168 / 59 |
| 3 | 3 | 634 ms (0.79 sn) | 44.7 | 3.8 | 252 / 76 |
| 4 | 3 | 591 ms (0.74 sn) | 48.3 | 4.1 | 336 / 840 |
| 5 | 3 | 548 ms (0.69 sn) | 52.0 | 4.4 | 420 / 101 |
| 6 | 4 | 505 ms (0.63 sn) | 55.7 | 6.3 | 504 / 126 |
| 7 | 4 | 462 ms (0.58 sn) | 59.3 | 6.9 | 588 / 160 |
| 8 | 4 | 419 ms (0.52 sn) | 63.0 | 7.6 | 672 / 202 |
| 9 | 5 | 376 ms (0.47 sn) | 66.7 | 10.6 | 756 / 3360 |
| 10 | 5 | 333 ms (0.42 sn) | 70.3 | 12.0 | - |

Takipci'nin isaret mekanigi level esiklerine gore stacklenir:

- Takipte suresi: 6.5 saniye (oyun suresi).
- Lv1-4: En fazla 1 stack uygular. Takipci haricindeki kaynaklar hedefe x1.3 hasar verir.
- Lv5-9: En fazla 2 stack uygular. Takipci haricindeki kaynaklar hedefe x1.6 hasar verir.
- Lv10: En fazla 3 stack uygular. Takipci haricindeki kaynaklar hedefe x1.9 hasar verir.
- Takipci her vurusta kendi tavanindaki butun stackleri birden koyar (Lv10 ilk vurusta 3 stack).
- Dusuk level Takipci, daha yuksek stacklerin suresini yenileyemez. Ornegin Lv4 Takipci 2. stacki, Lv9 Takipci 3. stacki uzatamaz.
- Isaretin hasar payini son vuran Takipci'nin tavani belirler (`applyTrackingStacks`): Lv10'un isaretledigi dusmani Lv4 Takipci vurursa pay x1.3'e iner; ust stacklerin suresi ve gorseli (3 kertik) surer.
- Isaret payi kart ve esya isaret bonuslariyla (`markAmplification`) birlikte en fazla +%100'dur (`getMarkDamageMultiplier`).
- Gorsel isaret: dusmanin cevresinde kose ayracli nisangah (`apps/web/src/vfx/atakan-signatures.ts`). Stack sayisi soldaki kertik sayisi ve nisangahin darligiyla, isareti koyan Takipci'nin kademesi (Lv1-4 / 5-9 / 10) cizgi kalinligi ve rengiyle gosterilir; 3. kademede ayraclarin icinde beyaz-sicak bir cekirdek cizgisi var.

### Sunucu - Level Statlari

Sunucu saldirmaz; hasar, atis araligi ve DPS'i yoktur. Level aktarim kaybini (bagli kulenin ortaginin alanina atarken eksik vurdugu hasar) ve upgrade maliyetini degistirir.

| Lv | Aktarim kaybi (hasar) | Sonraki seviye (deneyim / altin) |
|---:|---:|---:|
| 1 | 9 | 148 / 74 |
| 2 | 8 | 296 / 104 |
| 3 | 7 | 444 / 133 |
| 4 | 6 | 592 / 1480 |
| 5 | 5 | 1480 / 178 |
| 6 | 4 | 1776 / 222 |
| 7 | 3 | 2072 / 281 |
| 8 | 2 | 2368 / 355 |
| 9 | 1 | 5328 / 5920 |
| 10 | 0 | - |

Aktarimda enerji: oyun saniyesinde 12 (gercek saniyede 9,6). Toplam deneyim 14.504 (normal formulle 6.660; 10. seviye Debug Lazer 6.750).

### Izolasyon Kulesi - Level Statlari

| Lv | Atis araligi | Menzil | Izole aura yaricapi (pasif dahil) | Vurus yavaslatma suresi | Sonraki seviye (deneyim / altin) |
|---:|---:|---:|---:|---:|---:|
| 1 | 620 ms (0.78 sn) | 34.7 | 52.0 | 850 ms | 116 / 58 |
| 2 | 583 ms (0.73 sn) | 38.3 | 57.5 | 940 ms | 232 / 81 |
| 3 | 546 ms (0.68 sn) | 42.0 | 63.0 | 1030 ms | 348 / 104 |
| 4 | 508 ms (0.64 sn) | 45.7 | 68.5 | 1120 ms | 464 / 1160 |
| 5 | 471 ms (0.59 sn) | 49.3 | 74.0 | 1210 ms | 580 / 139 |
| 6 | 434 ms (0.54 sn) | 53.0 | 79.5 | 1300 ms | 696 / 174 |
| 7 | 397 ms (0.50 sn) | 56.7 | 85.0 | 1390 ms | 812 / 220 |
| 8 | 360 ms (0.45 sn) | 60.3 | 90.5 | 1480 ms | 928 / 278 |
| 9 | 322 ms (0.40 sn) | 64.0 | 96.0 | 1570 ms | 1044 / 4640 |
| 10 | 285 ms (0.36 sn) | 67.7 | 101.5 | 1660 ms | - |

Izole auranin suresi yoktur: dusman aurada oldugu surece yavaslar (eski tablodaki 1500-2580 ms'lik "izole aura slow" kalkti). Yavaslatma gucu iki modda da yukaridaki egriden.

### Obsesyon Kulesi - Level Statlari

| Lv | Hasar | Atis araligi | Menzil | DPS | DPS (10 yigin) | Sonraki seviye (deneyim / altin) |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 5 | 760 ms (0.95 sn) | 39.3 | 5.3 | 15.8 | 216 / 108 |
| 2 | 6 | 760 ms (0.95 sn) | 43.0 | 6.3 | 16.8 | 432 / 151 |
| 3 | 8 | 760 ms (0.95 sn) | 46.7 | 8.4 | 18.9 | 648 / 194 |
| 4 | 9 | 760 ms (0.95 sn) | 50.3 | 9.5 | 20.0 | 864 / 2160 |
| 5 | 11 | 760 ms (0.95 sn) | 54.0 | 11.6 | 32.6 | 1080 / 259 |
| 6 | 13 | 760 ms (0.95 sn) | 57.7 | 13.7 | 34.7 | 1296 / 324 |
| 7 | 14 | 760 ms (0.95 sn) | 61.3 | 14.7 | 35.8 | 1512 / 410 |
| 8 | 16 | 760 ms (0.95 sn) | 65.0 | 16.8 | 37.9 | 1728 / 518 |
| 9 | 18 | 760 ms (0.95 sn) | 68.7 | 18.9 | 40.0 | 1944 / 8640 |
| 10 | 20 | 760 ms (0.95 sn) | 72.3 | 21.1 | 52.6 | - |

Obsesyon stackleri bu tablonun uzerine eklenir:

```txt
Efektif hasar = Level hasari * (1 + focusStack * 0.2)   (en fazla 10 stack, x3)
```

10 stack ayni hedefe 11. vurusta dolar (~9.5 gercek saniye).

Korku etkisi level 3 ve sonrasinda acilir.

### Debug Lazer - Level Statlari

| Lv | Hasar | Atis araligi | Menzil | DPS | Overdrive tik hasari (Lv5+) | Sonraki seviye (deneyim / altin) |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 2 | 272 ms (0.34 sn) | 44.7 | 5.9 | - | 150 / 75 |
| 2 | 2 | 264 ms (0.33 sn) | 48.3 | 6.1 | - | 300 / 105 |
| 3 | 3 | 256 ms (0.32 sn) | 52.0 | 9.4 | - | 450 / 135 |
| 4 | 3 | 248 ms (0.31 sn) | 55.7 | 9.7 | - | 600 / 1500 |
| 5 | 3 | 240 ms (0.30 sn) | 59.3 | 10.0 | 4 (+1) | 750 / 180 |
| 6 | 4 | 230 ms (0.29 sn) | 63.0 | 13.9 | 5 (+1) | 900 / 225 |
| 7 | 4 | 221 ms (0.28 sn) | 66.7 | 14.5 | 5 (+1) | 1050 / 285 |
| 8 | 5 | 211 ms (0.26 sn) | 70.3 | 18.9 | 6 (+1) | 1200 / 360 |
| 9 | 5 | 202 ms (0.25 sn) | 74.0 | 19.8 | 6 (+1) | 1350 / 6000 |
| 10 | 6 | 192 ms (0.24 sn) | 77.7 | 25.0 | 7 (+1) | - |

Debug Lazer'in upgrade maliyeti de genel formulden gelir (eski ozel tablo, Lv5 sonrasi 300-900g, kalkti).

Overdrive sirasinda (yalnizca Lv5+):

- Tick sikligi normal lazerin iki katidir: atis araligi ayni (kaynak ve isi bu ritimde harcanir), her atisin ortasinda bir ara tik vurur (sahibin istegi, 2026-12-09).
- Tick hasari normal vurustan 1 fazladir (`DEBUG_LASER_OVERDRIVE_DAMAGE_BONUS`).
- Menzil harita sonuna kadar uzar.

Kirisin altinda kalan hedefe overdrive DPS'i bu yuzden normal DPS'in iki katindan biraz fazladir (Lv5 ~x2.67, Lv9 ~x2.40, Lv10 ~x2.33). Tam turda kiris her yonun ustunden bir kez gecer: ortadaki hizli kisimda dusman basina genellikle bir-iki vurus (tik basina ~10-12 derece), yavas baslangic ve bitiste (oldurulen dusmanin yonu) tik ritminde art arda vurus. Lv10'da iki isin ters yonlere doner ve overdrive 4 saniyeye uzar: her yon iki kez taranir, tek hedefte de cevredeki kalabalikta da Lv9'dan gucludur.

### Ucube - Level Statlari

| Lv | Hasar | Atis araligi | Menzil | DPS (0 yigin) | DPS (10 yigin) | Sonraki seviye (deneyim / altin) |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 1 | 940 ms (1.18 sn) | 39.3 | 0.9 | 1.6 | 480 / 240 |
| 2 | 2 | 940 ms (1.18 sn) | 43.0 | 1.7 | 3.1 | 960 / 336 |
| 3 | 2 | 940 ms (1.18 sn) | 46.7 | 1.7 | 3.1 | 1440 / 432 |
| 4 | 3 | 940 ms (1.18 sn) | 50.3 | 2.6 | 4.7 | 1920 / 4800 |
| 5 | 3 | 940 ms (1.18 sn) | 54.0 | 2.6 | 4.7 | 2400 / 576 |
| 6 | 4 | 940 ms (1.18 sn) | 57.7 | 3.4 | 6.2 | 2880 / 720 |
| 7 | 4 | 940 ms (1.18 sn) | 61.3 | 3.4 | 6.2 | 3360 / 912 |
| 8 | 5 | 940 ms (1.18 sn) | 65.0 | 4.3 | 7.8 | 3840 / 1152 |
| 9 | 6 | 940 ms (1.18 sn) | 68.7 | 5.1 | 9.4 | 4320 / 19200 |
| 10 | 7 | 940 ms (1.18 sn) | 72.3 | 6.0 | 10.9 | - |

Bu tablo Ucube'nin secimsiz DPS'ini gosterir. Asil gec oyun gucu seviye secimleri ve yiginla ortaya cikar. Lv10 ornekleri (tek hedef, isi yok sayilir):

| Secimler | Vurus hasari | DPS |
|---|---:|---:|
| Secimsiz, 10 yigin | 7.0 | 10.9 |
| Genis Sarj (15 yigin) | 7.0 | 18.7 |
| Genis Sarj + Sogukkanlilik + Asiri Yuk (15 yigin) | 18.2 | 48.5 |
| Derin Sarj (20 yigin) | 7.0 | 64.6 |
| Kalibrasyon + Sogukkanlilik + Derin Sarj (20 yigin) | 10.9 | 100.8 |

Zincir secilmisse her vurus ayrica en yakin 2 dusmana ana hasarin Lv10'da %100'uyla seker.

Ucube aktif stackleri bu tablodaki atis araligini ayrica dusurur:

```txt
Stack carpani = 1 - stack * 0.04539
Efektif atis araligi = level atis araligi * stack carpani
```

15 stackte efektif atis araligi 300 ms, 20 stackte 87 ms olur. DPS 15 stacke gore ~x3.5.

Seviye secimleri 4, 6, 8 ve 10. seviyede acilir (bkz. Ucube bolumu):

- Seviye 4: Zincir (en yakin 2 dusmana seker; Lv4 `%46`, Lv5 `%48`, Lv6 `%50`, Lv7 `%72`, Lv8 `%85`, Lv9 `%93`, Lv10 `%100`) ya da Geri Itme (18 birim).
- Seviye 6: Kalibrasyon (+1 hasar) ya da Genis Sarj (max stack 15).
- Seviye 8: Genis Govde (menzil ve can 2 kat) ya da Sogukkanlilik (hararet yok, Lv8 x1.5 / Lv9 x1.4 / Lv10 x1.3 hasar).
- Seviye 10: Asiri Yuk (hasar %100) ya da Derin Sarj (max stack 20).

## Guncel Denge Hedefleri

Asagidaki degerler oyun hizinin `%20` yavaslatilmis hali dahil edilerek, gercek saniye DPS olarak hesaplanir; isi, enerji ve muhimmat sinirlari yok sayilir.

| Lv | Takipci DPS | Obsesyon DPS (0 / 10 yigin) | Debug Lazer DPS | Debug Lazer overdrive DPS (tek hedef, Lv5+) | Ucube DPS (10 yigin) | Ucube DPS (15 yigin, Genis Sarj, Lv6+) |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 2.2 | 5.3 / 15.8 | 5.9 | - | 1.6 | - |
| 2 | 3.5 | 6.3 / 16.8 | 6.1 | - | 3.1 | - |
| 3 | 3.8 | 8.4 / 18.9 | 9.4 | - | 3.1 | - |
| 4 | 4.1 | 9.5 / 20.0 | 9.7 | - | 4.7 | - |
| 5 | 4.4 | 11.6 / 32.6 | 10.0 | 26.7 | 4.7 | - |
| 6 | 6.3 | 13.7 / 34.7 | 13.9 | 34.7 | 6.2 | 10.7 |
| 7 | 6.9 | 14.7 / 35.8 | 14.5 | 36.2 | 6.2 | 10.7 |
| 8 | 7.6 | 16.8 / 37.9 | 18.9 | 45.5 | 7.8 | 13.3 |
| 9 | 10.6 | 18.9 / 40.0 | 19.8 | 47.6 | 9.4 | 16.0 |
| 10 | 12.0 | 21.1 / 52.6 | 25.0 | 58.3 | 10.9 | 18.7 |

Bu tabloya gore:

- Debug Lazer stacksiz karsilastirmada cogu seviyede onde kalir (Lv10'da `25 DPS`). Overdrive kirisin altindaki hedefe x2.3-2.7 verir. Sik ve kucuk vurdugu icin zirhtan en cok o etkilenir.
- Obsesyon ayni hedefte 10 stackte (Lv10 `+30` hasar) en guclu tek hedef kulelerindendir (Lv10 `~53 DPS`).
- Takipci'nin kendi DPS'i en dusuklerdendir (Lv10 `12`); degeri isaretin takima verdigi `+%15 / %30 / %60`'dan gelir.
- Ucube secimsiz 10 stackte Obsesyonun ve Debug Lazerin belirgin altinda kalir (Lv10 `11 DPS`); gucu seviye secimleriyle acilir.

## Durum Etkileri ve Etiketler

### Kill Streak Bufflari

Kill streak anonslari (NOT BAD haric) sadece ses/gorsel degildir; streak'i yapan oyuncunun mevcut tum turretlerine 3 saniyelik (oyun suresi; gercek 3.75 sn) buff verir. Tablo `KILL_STREAK_RULES` (packages/shared/src/balance/index.ts).

| Streak | Esik | Turret buff'i |
|---|---|---|
| Not Bad | 1,5 saniyede 3 kill | Yok (yalnizca anons) |
| Good | 2 saniyede 5 kill | +1 hasar |
| Granted | 5 saniyede 10 kill | +1 hasar |
| Unstoppable | 8 saniyede 15 kill | +1 hasar, odaklanma haric +%25 saldiri hizi |
| Rampage | 13 saniyede 24 kill | +1 hasar, +%25 saldiri hizi, tum dusmanlara 3 sn Korku |
| Slaughter | 18 saniyede 32 kill | +2 hasar, +%25 saldiri hizi, 3 sn Korku |
| Legendary | 22 saniyede 39 kill | +2 hasar, +%25 saldiri hizi, 3 sn Korku |
| I Made You For This | 25 saniyede 44 kill | +2 hasar, +%50 saldiri hizi, 3 sn Korku |
| What Are You | 29 saniyede 50 kill | +3 hasar, +%50 saldiri hizi, 3 sn Korku |

Saldiri hizi bonusu hicbir kademede odaklanma (focus) vuruslu kulelere islemez; Atakan'da bu Debug Lazer'dir.

Her streak tetiklendikten sonra ayni dalgada 60 saniye tekrar tetiklenemez. Dalga degisirse bu kilit acilir. Daha yuksek bir streak tetiklenirse alttaki streakler de ayni dalgada kilitlenir.

### Takipte

- Kaynak: Takipci.
- Sure: 6.5 saniye (oyun suresi).
- Etki: Takipci haricindeki hasar kaynaklarindan 1 / 2 / 3 stackte %15 / %30 / %60 daha fazla hasar.
- Stack limitleri: Lv1-4 en fazla 1, Lv5-9 en fazla 2, Lv10 en fazla 3.
- Debug Lazer hedef seciminde Takipte dusmanlari onceliklendirir.
- Atakan saldiri drone'lari Takipte onceligi kullanmaz; once en az drone'un gittigi, sonra en yakin dusmana saldirir.

### Korku

- Kaynak: Obsesyon Kulesi, seviye 3+.
- Kosul: Ayni hedefe 3. vurus.
- Sure: Lv3-4 `1.5 saniye`, Lv5-6 `3 saniye`, Lv7-9 `4.5 saniye`, Lv10 `6 saniye`.
- Etki: Dusman path uzerinde geri kacar.

### Hararet

- Kaynak: Debug Lazer ve Ucube.
- Etki: Kule gecici olarak calismaz.
- Debug Lazer harareti: 5 saniye.
- Ucube harareti: 10 saniye (Sogukkanlilik secimiyle hic yok).

### Tukenmis

- Kaynak: Tam Otomasyon ultisi.
- Etki: Atakan kuleleri 3 saniyeligine kapanir.

## Tasarim Notu

Atakan, dogru kurulumla guclenen bir karakter olarak tasarlanmistir. Onun gucu tek bir kulede degil; Takipci isareti, Sunucu linkleri, izole kule pasifi, Debug Lazer overdrive ve Ucube gec oyun yatiriminin birlikte calismasindadir.

Oyuncu icin ana karar sorulari:

- Hangi dusmanlar Takipte tutulacak?
- Hangi kuleler Sunucu'ya baglanacak?
- Izolasyon Kulesi gercekten yalniz kalabilecek mi?
- Ucube'ye erken yatirim yapmaya deger mi; seviye secimlerinde hangi yol?
- Execute hangi dusmana harcanmali: kacan bir kosucuya mi, nexusa dayanan bir kusatmaya mi?
- Tam Otomasyon savunma tamiri icin mi, kamikaze hasar icin mi saklanmali?

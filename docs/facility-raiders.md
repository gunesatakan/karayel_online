# Yıkıcı ve Kundakçı

Sahibin isteği (2026-12-27): cephanelik, hammadde deposu ve tamir merkezinin
yenisi 5000 altın; oyuncu bunları korumak zorunda kalsın diye bu üç binayı
(`isCoreFacility`) hedef alan iki düşman. Kurallar ve sayılar
`packages/shared/src/waves/facility-raid.ts` dosyasında.

| | Yıkıcı (`wrecker`) | Kundakçı (`arsonist`) |
|---|---|---|
| Gövde | Zırhlı Ezici, 2 kat can, +1 zırh | Çatlak Koşucu, 2,5 kat can |
| İlk dalga | 7 (14'te iki) | 4 (10'da iki, 16'da üç) |
| Binaya | 1,7 saniyede bir balyoz, taban 24 × dalga yapı çarpanı | 1,2 saniye durup ateşe verir |
| Duvar | iki kat hasar | kendi zayıf vuruşu, oyalanır |

- Bütün aşamalarda, dalganın kendi düşmanlarına ek gelirler; dalga planının
  zarına ve özel düşman bütçesine dokunmazlar. Öğreticide yoklar.
- Bina kalmayınca normal yoldan nexusa yürürler.
- Oyun sahanın boşalmasını beklerken (8. dalga molasından önce ve son dalgada)
  sahada yalnız onlar kaldıysa binaları bırakıp nexusa yürürler (2026-12-28).
  Yoksa kulelerin yetişmediği bir binanın ateşini tazeleyip duran Kundakçı
  molayı ve zaferi kilitliyordu. Akışta yeni düşman hep geldiği için orada
  işleri binadır.
- Yangın 12 saniye sürer, saniyede bir zırhı delen tam sayı hasar verir
  (4. dalgada toplam 72, 20. dalgada 120), üst üste binmez, oyun donunca durur.
  Kundakçı ölse de sürer. Tamircinin dokunuşu ya da altınla onarım söndürür;
  tamirci elindeki işi bırakıp yanan
  binaya gider. Binayı yıkımdan kurtaran beceriler de yangını söndürür.
- Kundakçı yanmayan binayı seçer; hepsi yanıyorsa en yakınını tazeler.

Bot ölçümü (1. aşama, 16'şar maç, akınlı ve akınsız): AttackLord ortalama son
dalga 9,4 ve 9,3; ZentaX 13,1 ve 14,8.

## Görseller

`apps/web/public/images/enemies/enemy-<ırk>-wrecker.png` ve `-arsonist.png`,
altı ırk için 512×512, en uzun kenar 450 piksel, `tools/lift-enemy-art.py` ile
aydınlatıldı. İsabet gövdeleri `tools/measure-enemy-hitboxes.mjs` ile ölçülür.
Higgsfield `nano_banana_3`, ırk başına bir referans sayfası (Ezici, Bombacı,
Hasatçı). Ortak istem:

> Flat lay game sprite, camera directly overhead, strict 90 degree top-down.
> Match exactly their art style. NEW ENEMY, a DEMOLISHER (two giant hammers at
> the front, broad heavy body) / an ARSONIST (slim body, two fuel tanks on the
> back, nozzle with a pilot flame). Head and front face DOWN toward the bottom.
> Transparent background, no ground, no shadow, no outer glow.

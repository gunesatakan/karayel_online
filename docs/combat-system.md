# Karayel Combat Sistemi

Bu dokuman, dusman, hasar ve vurus siniflandirmalarinin ortak sozlugudur.

## Dusman Statlari

Her dusman artik yalnizca HP ve hizdan olusmaz. Temel alanlar:

| Stat | Anlam |
|---|---|
| HP | Dusmanin asil cani. 0'a inince dusman olur. |
| Zirh | Her vurustan dusulen puan. Vurus en az 1 hasar verir; negatif zirh hasara eklenir. |
| Can yenileme | Saniye basina yenilenen HP. Maksimum HP'yi gecmez. |
| Hareket hizi | Yol uzerinde saniye basina ilerleme degeri. |
| Kalkan | HP'den once hasar yiyen ek bariyer. |
| Hareket tipi | `ground` veya `air`. `ground` dusmanlar yolu izler, `air` dusmanlar nexus koordinatina en uzak harita kosesinden nexusa direkt ucar. |
| Hasar direncleri | Irkin zayif oldugu tur iki kat, direncli oldugu tur yari hasar verir. |
| Durum direncleri | Slow, fear, tracking gibi etkilerin suresini azaltir. |
| Beceriler | Dusmanin ozel davranis etiketleri. |

## Hasar Turleri

| Tur | Kullanim |
|---|---|
| `physical` | Mermi, takipci gibi fiziksel hasarlar. |
| `electric` | Sunucu, Ucube ve elektrik zinciri. |
| `psychic` | Obsesyon ve zihinsel/CC temali hasarlar. Temel ozelligi: son vurus psisikse olduren kuleye 1 Aura Kristali doner (2026-12-28). Baska tur oldurduyse donmez; enerjiyle atan ya da baska mühimmat yakan kuleye de donmez. |
| `light` | Debug Lazer ve Gösteri Kulesi ışınları. |
| `fire` | Yanma ve ısı patlaması hasarı. |
| `true` | Zirh yok sayan saf hasar. Skill ve ulti hasarlari simdilik varsayilan olarak bu gruptadir. |
| `none` | Hasar vermeyen kontrol kuleleri. |

## Vurus Tipleri

| Tip | Anlam |
|---|---|
| `projectile` | Hedefe dogru takip eden mermi. |
| `impact` | Carpisma/patlama tipi vurus. |
| `focus` | Kanal/laser/tick hasari. |
| `aura` | Alan etkisi, genellikle kontrol. |

## Vurus Hesabi

Tek haneli denge (2026-12-24): can, kalkan, zirh ve hasar tam sayidir; oyuncu "kac vurusta olur" sorusunu kafadan cozebilsin diye. Kod: `packages/shared/src/combat.ts`.

```txt
1. hasar turu: zayifsa x2, direncliyse yarisi
2. zirh dusulur (en az 1 kalir)
3. once kalkan, sonra can; kalkan puani bir hasara mal olur
```

Ornekler:

```txt
5 hasar, 2 zirh           => 3
2 hasar, 9 zirh           => 1
4 hasar, zayif, 1 zirh    => 7
9 hasar, 2 kalkan         => 2 kalkan + 7 can
5 hasar, -1 zirh (kirik)  => 6
```

`true` (gercek) hasar ture ve zirha bakmaz.

Kart, esya, pasif ve isaret yuzdeleri kusurat uretebilir. Vurus yine tam sayi iner; kalan kulede birikir ve sonraki vurusa eklenir (`takeWholeDamage`), yani uzun vadede hicbir yuzde kaybolmaz.

Dusmanin altinda kalan cani sayi olarak yazar: `9`, kalkanliysa `9+2`. Can 99'u asarsa (sampiyon) cubuk cubuk okunur: `52 ×3`, 52 can ve arkasinda iki tam 99'luk cubuk (`getHealthBars`).

## Max HP Oranli Hasar

`maxHealthDamageRatio` tasiyan, `max HP yuzdesi` uzerinden calisan ek hasarlar kalkan varken tetiklenmez. (Bunu veren Sunucu'nun 10 dalga bag bonusu kaldirildi; mekanizma duruyor.) Bu hasar tipi dusmanin canina saplanan ek hasar olarak kabul edilir.

Uygulama sirasi:

1. Normal hasar armor, hasar direnci ve kalkan hesabindan gecer.
2. Kalkan 0'a inmis durumdaysa max HP oranli bonus HP'ye ek hasar olarak uygulanir.
3. Kalkan hala varsa max HP oranli bonus o vurus icin uygulanmaz.

## Mevcut Dusman Tanimlari

| Dusman | HP (dalga 1 / 5 / 10 / 20) | Zirh | Kalkan (dalga 1 / 5 / 10 / 20) | Hiz | Tip |
|---|---:|---:|---:|---:|---|
| Runner | 4 / 9 / 16 / 40 | 0 | 0 | 90 | ground |
| Siege | 4 / 10 / 18 / 45 | 0 | 0 | 42 | ground |
| Shooter | 5 / 12 / 22 / 55 | 0 | 2 / 5 / 10 / 25 | 44 | ground |
| Grunt | 6 / 13 / 24 / 60 | 0 | 0 | 50 | ground |
| Brute | 9 / 22 / 39 / 99 | 1 | 2 / 5 / 8 / 22 | 34 | ground |

HP ve kalkan dalga carpaniyla duz artar (`getWaveHpMultiplier`): ilk bes dalga `WAVE_HP_OPENING`, sonra 10. dalgaya kadar dalga basina +1/3, ardindan +0,6. 11. dalgadan itibaren runner disinda herkes 1 zirh daha tasir (`getWaveEnemyArmor`).

Vurus turune (mermi, carpma, odak) gore direnc yoktur; yalnizca hasar turu sayilir.

## Ucan Dalga Kurallari

| Dalga | Kural |
|---:|---|
| 5 | Tum dusmanlar `air` gelir. |
| 10 | Tum dusmanlar `air` gelir. |
| 15 | Kara ve ucan dusmanlar karisik gelir. |
| 20 | Kara ve ucan dusmanlar karisik gelir. |

Ucan dusmanlar path spawn noktasindan dogmaz. Hedef nexus koordinatina en uzak harita kosesinden baslar ve nexus'a dogru en kisa cizgide ilerler; yol karelerini takip etmezler. Ucan dusmanlar ayni dusman tipinin kara versiyonuna gore %25 HP ve %25 kalkanla gelir. Tamamen ucan dalgalarda toplam dusman sayisi normal dalga sayisi kadardir. Karisik dalgalarda her 2 spawn'dan 1'i ucan dusman olur. Su an Atakan tarafinda Takipci, Obsesyon Kulesi ve Ucube ucan hedefleri vurabilir. Sunucu, Izolasyon ve Debug Lazer ucan hedef secmez.

Kural tek yerde: `packages/shared/src/balance/index.ts` icindeki `getWaveAirMode` ve `isFlyingWaveSpawn`. Sunucu dusmani, istemci ongoruyu ve `tools/simulate.mjs` dengeyi ayni fonksiyondan okur.

Dalga ongorusu: takim kaydi `waveEnemyCount` (sunucunun `waveTarget`i) ve `waveAirMode` (`all` / `mixed`; ucansiz dalgada alan yok) tasir. Kurulumda `wave` siradaki dalgadir, yani iki alan da siradaki dalgayi anlatir. Kurulumda ust cubugun altinda "Sonraki dalga: N düşman" kutusu ve HAVA / KARIŞIK HAVA etiketi gorunur (kart secimi acikken kutu saklanir, etiket dalga numarasinin yanina gecer); dalga sirasinda HAVA etiketi dalga numarasinin yanindadir. Siradaki dalgada ucan varken oyuncunun ayakta hicbir kulesi havayi vuramiyorsa -- tanimdaki `engine.canHitAir` ya da kart/esya ile gelen `canHitAir` kilidi, hedef secimiyle ayni soru -- sunucu oyuncu kaydina `noAirDefense` yazar. Kutu "Kulelerin havadaki düşmanı vuramıyor!" uyarisini gosterir, etiket kirmiziya doner ve kurulum arasi basina bir kez toast cikar. Takim arkadasinin kuleleri sayilmaz.

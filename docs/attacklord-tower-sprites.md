# AttackLord kule görselleri

Takipçi, Sunucu, Obsesyon, Debug Lazer ve Ucube'nin üçer kademesi
(`apps/web/public/images/towers/tower-warrior-{1,2,4,5,6}-{levels-1-4,levels-5-9,level-10}.webp`).
Önceki set bakır kiremit çatılıydı ve oyunun koyu metal diline uymuyordu;
2026-12-24'te sahibin isteğiyle yenilendi. İzolasyon, onarım ve depo görselleri
zaten bu dildeydi: yeni setin üslup referansı onlar.

Üretim: Higgsfield, `nano_banana_3`, 1:1, 1024, saydam arka plan. Kuleye özel
eski taslak istemler (`tower-sprite-prompts.md`) bu kuleler için geçersiz.

## Kurallar

- Tam tepeden görünüş, yan duvar yok; tek ve tam yuvarlak disk.
- Dönen kulede namlu tam **sağa** bakar ve diskin sağ kenarında biter. Ağız
  yeri kurallarla bağlı (`muzzleOffset`: Obsesyon ve Ucube 0,97, Debug Lazer 0,89).
- Disk çerçevenin %94'ü (Obsesyon %93, Ucube %97,5): namlu ucu kareden taşmasın.
- Sunucu'nun çekirdeği ortada ve boyalı ark yok; arkları
  `apps/web/src/vfx/server-reactor.ts` çiziyor. Görsel değişirse
  `SERVER_REACTOR_CORE` ve `SERVER_REACTOR_ARCS` yeniden ölçülür.
- Boy: 128×128, Ucube (2×2) 256×256.

## Kademeler

| Kademe | Malzeme | Enerji |
|---|---|---|
| 1–4 | koyu çelik, eskimiş bronz | camgöbeği |
| 5–9 | fırçalanmış gümüş titanyum | mor |
| 10 | obsidyen, titanyum, az altın | buz beyazı-mavi, mor izler |

Kademe 1 metinden ve İzolasyon'un kademe 1 görselinden, kademe 5 ve 10 ise
kulenin kendi kademe 1 görseli (biçim) ile İzolasyon'un aynı kademesinden
(malzeme) üretildi. Kule yükselince aynı makine olarak kalması bundan.

## Ortak istem

```
Flat lay game sprite, camera directly overhead pointing straight down, strict 90
degree orthographic top-down view, only the top surface visible, no perspective,
no side walls. Match exactly the art style, materials, palette and lighting of
the reference image: hand-painted realistic sci-fi metal, dark gunmetal and worn
bronze plates, small cyan energy lights, crisp edges. NEW TOWER, do not copy the
reference layout: <kule>. One single complete tower, perfectly centered, circle
fills 94 percent of the square canvas, nothing sticks out of the circle. Strong
silhouette readable at 40 pixels. Transparent background, no ground, no cast
shadow, no outer glow, no text, no numbers, no UI, no tiles, no roof.
```

- **Takipçi:** wedge-shaped armored gun mantlet, TWO long parallel barrels to the
  RIGHT, cyan crosshair scope at the hub, bronze recoil sleeves.
- **Sunucu:** two server racks (top, bottom), two relay dishes (left, right),
  exactly centered round glowing core, no weapon.
- **Obsesyon:** very large camera-iris eye with a glowing pupil, bronze focus
  rings, ONE thick short cannon barrel to the RIGHT.
- **Debug Lazer:** triangular prism at the center feeding two focusing rails to
  the RIGHT, small lens nozzle, copper cooling fins on both flanks.
- **Ucube:** oversized patchwork siege cannon, burst reactor with electric
  cracks, tesla coils, ONE enormous wide-bore barrel to the RIGHT.

Yükseltme istemi: `Upgraded LEVEL 5 (Ultimate LEVEL 10) version of the machine in
the FIRST reference image. Same machine, same layout, same size and position.
Change materials to those of the SECOND reference image: <kademe malzemesi>.`

## Oyun boyuna indirme

`python tools/build-attacklord-towers.py <1024'luk kareler>`: diski çerçeveye
oturtur, tareti açar ve tabanı koyultur. Bu adım olmadan namlu ile taban aynı
tonda kalıyor, 24–50 pikselde kulenin nereye baktığı seçilmiyordu. Taretin
sınırları betikte elle ölçülü; kaynak görsel değişirse yeniden ölçülür. Ham
kareler depoda değil, Higgsfield hesabının geçmişinde (2026-12-24).

## Atışta enerji parlaması

`python tools/build-tower-core-glow.py`: kule görsellerinin yalnız renkli
(enerji) piksellerini ayıklar ve `apps/web/public/images/vfx/tower-core-glow.webp`
sayfasına pişirir. Kulenin üzerine ayrıca çizgi ya da akış çizilmez; ışık boyalı
kristal, bobin ve kanalların üzerinde yürür. Görsel değişirse bu araç da yeniden
çalıştırılır (İzolasyon dahil).

- Takipçi, Obsesyon, Ucube: kristal atıştan ~160 ms önce yanar, ışık namluya
  mermi çıkarken varır. İzolasyon'da merkezden bobinlere yayılır.
- Debug Lazer: ışın sürdükçe renkli parçalar yanık kalır, bitince söner.
- Sunucu: atış ya da ışın aktarırken çekirdeği yanar.
- ZentaX (aynı sayfa ve araç): Hiza Emri'nde ışık mızrağın pembe gövdesinde uca
  yürür, Gösteri'de ortadaki kristalden çevredekilere, Taht'ta halkadaki
  şimşekten namluya, Kin'de ağızdaki kordan taşın çatlaklarına yayılır. Saray
  Arşivi ve Abartı ateş etmez, parlamaz.
- Çalışma anı `apps/web/src/tower-core-glow.ts`; kule başına tek görüntü, ateş
  etmeyen kulede hiç yok. Hareket azaltmada dalga yok, lazerin ışığı sabit.

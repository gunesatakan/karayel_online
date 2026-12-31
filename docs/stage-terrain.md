# Dark stage terrain

Created with the built-in ImageGen tool. The source JPEGs are `assets-src/terrain/stage-1.jpg` through `stage-5.jpg`; the game uses the time-of-day versions built from them (last section).
No buildings are baked into these textures. The game draws its real structures, contact shadows and projectiles separately.
Textures are lit at runtime by the day and night cycle (see the last section).

## Prompt set

Common production direction: portrait 2:3, strict top-down orthographic flat rectangular battlefield. Empty, continuous traversable ground. No buildings, towers, units, foundation pads, text, UI, roads or obstacles inside the play area. Quiet low-contrast matte center, soft diffuse lighting, mild edge vignette. Median brightness around 15–20%, highlights capped around 30%, no bright glow. Environmental decoration confined to the outermost 3%. Painted realistic sci-fi strategy texture designed for luminous projectile visibility.

1. **Stone Siege:** charcoal basalt paving mixed with dark gray-brown compact earth, broad fractured slabs, fine dust, dim teal crystal veins at rocky corners.
2. **Steel Line:** matte blue-gray gunmetal industrial panels, thin seams and light wear, recessed edge cables, faint faded hazard markings at corners.
3. **Swarm:** dark desaturated olive-gray soil, subdued organic residue and faint roots; chitin, muted amber egg sacs and moss only at edges.
4. **Descent:** ash-covered charcoal volcanic stone, warm reddish-gray weathered slabs, faint deep crimson cracks and tiny broken black ruins at edges. No lava rivers.
5. **Fold:** near-black indigo obsidian, large subtle angular tessellation and faint thin violet seams, small folded crystal formations at edges. No void holes or floating islands.

## Gece ve gündüz (2026-12-26)

Her bölümün günün dört saatine ayrı görseli var: `apps/web/public/images/terrain/stage-N-<saat>.webp`. Hepsini `python tools/build-terrain-hours.py` kaynak zeminden (`assets-src/terrain/stage-N.jpg`) üretiyor: ışığın yönü, gölge, renk ve parlaklık değişiyor, taşların yeri aynı kalıyor.

| Saat | Duruyor | Sonrakine geçiş | Ortanca parlaklık (0-255) |
|---|---|---|---|
| Sabah (`morning`) | 45 sn | 12 sn | 44 |
| Akşam (`evening`) | 35 sn | 12 sn | 37 |
| Gece (`night`) | 25 sn | 10 sn | 13 |
| Gecenin körü (`midnight`) | 30 sn | 11 sn | 5 |

- Yalnızca görsel; oyun kuralı yok. Yalnızca zemin değişiyor: düşman, mermi, kule ve yazılar aynı parlaklıkta kalıyor (`apps/web/src/vfx/day-night.ts`).
- Saat sunucudan geliyor (`team.clock`, oynanan süre): herkes aynı anı görüyor, hazırlıkta duruyor, kayıttan devam ediyor.
- Karanlıkta tükenmemiş kaynaklar ve nexus zemini aydınlatıyor. Kulelerin çevresine ışık konmuyor (sahibin isteği): kule, ısı efektinden ve namlu neonundan belli oluyor.
- Bellek: ön yüklemede bölümlerin yalnızca sabahı var; öteki saatler oynanan bölüm için iniyor, bölüm değişince siliniyor. Gece görselleri yarı çözünürlükte.
- Bütün saatler yaklaşık dörtte bir karartıldı (sahibin isteği, 2026-12-31: gündüz fazla parlaktı; eskisi 60 / 50 / 17 / 6,5).
- Öğle vakti kaldırıldı (sahibin isteği, 2026-12-26). Her saatte düşman zeminden ayrılmalı (`tests/day-night.test.mjs`); zemini açmadan önce düşman görsellerine bak.

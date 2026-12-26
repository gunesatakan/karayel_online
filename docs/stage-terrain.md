# Dark stage terrain

Created with the built-in ImageGen tool. Saved as JPEG backgrounds in `apps/web/public/images/terrain/stage-1.jpg` through `stage-5.jpg`.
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

Işık oyun saatiyle dönüyor: 80 sn gündüz, 20 sn akşam, 60 sn gece, 20 sn şafak (`apps/web/src/vfx/day-night.ts`).

- Yalnızca görsel; oyun kuralı yok. Yalnızca zemin değişiyor: düşman, mermi, kule ve yazılar aynı parlaklıkta kalıyor.
- Saat sunucudan geliyor (`team.clock`, oynanan süre): herkes aynı anı görüyor, hazırlıkta duruyor, kayıttan devam ediyor.
- Gece tükenmemiş kaynaklar ve nexus zemini aydınlatıyor. Kulelerin çevresine ışık konmuyor (sahibin isteği): kule, ısı efektinden ve namlu neonundan belli oluyor.
- Bütün lambalar tek resme basılıyor; resim yalnızca bir kaynak tükenince yenileniyor (telefon ısınması).
- Zeminin en parlak hâli düşmandan en az 2,2 kat koyu (`tests/day-night.test.mjs`). Tonu değiştirirken bu sınıra uy.

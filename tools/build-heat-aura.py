"""
Isi halesinin sprite sayfasi: apps/web/public/images/vfx/heat-aura.webp

Kulenin arkasinda duran, kenari dalgalanan yumusak hale. Sayfa beyaz: rengi
istemci kulenin isisina gore boyuyor (`apps/web/src/heat-aura.ts`), boyunu ve
alfasini da o yaziyor. 64 kare (16 x 4), kare 128 px: 2048 x 512, ikinin
kuvveti (mipmap zinciri kurulabilsin).

Yaricap 0.5 (kare yarisinin orani) govdenin kenari; ic taraf dolu, cunku hale
isindikca buyuyor ve ici kulenin altinda kaliyor. Butun gurultuler acida ve
zamanda periyodik: 64. kareden 1. kareye dikis yok.

Kullanim: python tools/build-heat-aura.py [onizleme.png]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

SIZE, COLS, ROWS, SS = 128, 16, 4, 2
FRAMES = COLS * ROWS
BODY = 0.5


def periodic_noise(u, v, pu, pv, seed):
    """Gradyan gurultusu; u'da pu, v'de pv periyotlu. Sonuc ~[-1, 1]."""
    angles = np.random.default_rng(seed).uniform(0, 2 * np.pi, (pv, pu))
    gx, gy = np.cos(angles), np.sin(angles)
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu, v - iv
    fade = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    su, sv = fade(fu), fade(fv)
    total = 0
    for dv in (0, 1):
        for du in (0, 1):
            a, b = (iu + du) % pu, (iv + dv) % pv
            dot = gx[b, a] * (fu - du) + gy[b, a] * (fv - dv)
            total = total + dot * (su if du else 1 - su) * (sv if dv else 1 - sv)
    return total * 1.5


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


n = SIZE * SS
axis = (np.arange(n) + 0.5) / n * 2 - 1
x, y = np.meshgrid(axis, axis)
r = np.hypot(x, y)
turn = (np.arctan2(y, x) / (2 * np.pi)) % 1.0
sheet = Image.new("RGBA", (SIZE * COLS, SIZE * ROWS))

for frame in range(FRAMES):
    phase = frame / FRAMES
    out = np.clip(r - BODY, 0, None)
    # Dalga disari gittikce yana yatiyor: duz isin degil, kivrilan perde.
    lean = 0.055 * np.sin(2 * np.pi * (turn * 3 + phase)) * out / 0.3 + 0.10 * out / 0.3
    a = turn + lean
    # Uc perde ust uste: her birinin kenari ayri hizda dalgalaniyor, ust uste
    # bindikleri yer koyulasiyor. Kenarlar genis bir gecisle sonuyor.
    wave = lambda waves, turns, seed: periodic_noise(a * waves, phase * turns + 0 * a, waves, turns, seed)
    alpha = 0 * r
    for reach, swing, waves, turns, weight, seed in (
        (0.33, 0.34, 5, 2, 0.46, 11), (0.23, 0.27, 6, 3, 0.46, 23), (0.11, 0.09, 8, 4, 0.50, 35)):
        edge = reach + swing * wave(waves, turns, seed) + swing * 0.35 * wave(waves * 2, turns + 1, seed + 1)
        layer = smooth(1 - out / np.clip(edge, 0.05, None)) * weight
        alpha = alpha + layer * (1 - alpha)
    # Disari akan yogunluk dalgasi: perdenin icindeki aydinlik kivrimlar.
    ripple = periodic_noise(a * 9, out * 6 - phase * 3 + 21, 9, 3, 47)
    alpha = alpha * (1 + 0.45 * ripple * smooth(out / 0.10))
    # Ic taraf kulenin altinda; merkez bos kalabilir (saydam pikselli kule gorselleri).
    alpha = np.clip(alpha, 0, 1) * smooth((r - 0.30) / 0.10) * smooth((1.0 - r) / 0.10)
    # Disa dogru hafif koyulasan beyaz: boyaninca derinlik veriyor.
    shade = 1 - 0.30 * smooth(out / 0.34)
    pre = np.dstack([shade * alpha * 255] * 3 + [alpha * 255])
    pre = pre.reshape(SIZE, SS, SIZE, SS, 4).mean((1, 3))
    aa = pre[..., 3:4] / 255
    tile = np.dstack([np.where(aa > 0, pre[..., :3] / np.maximum(aa, 1e-4), 0), pre[..., 3]])
    sheet.paste(Image.fromarray(np.clip(tile + 0.5, 0, 255).astype(np.uint8), "RGBA"), (frame % COLS * SIZE, frame // COLS * SIZE))

target = Path(__file__).resolve().parent.parent / "apps/web/public/images/vfx/heat-aura.webp"
target.parent.mkdir(parents=True, exist_ok=True)
sheet.save(target, "WEBP", quality=80, alpha_quality=88, method=6)
print(target, sheet.size, target.stat().st_size)
if len(sys.argv) > 1:
    # Onizleme: ustte 10 isi seviyesi kule ustunde, altta ayni isida zaman.
    stops = np.array([[226, 5, 17], [254, 91, 5], [255, 184, 5], [252, 214, 110], [229, 229, 229], [85, 160, 251], [34, 139, 253]], float)
    color = lambda t: [np.interp(t * 6, range(7), stops[:, c]) for c in range(3)]
    tower = Image.open(target.parent.parent / "towers/tower-warrior-1-levels-1-4.webp").convert("RGBA")
    cell, view = 110, 220
    pv = Image.new("RGBA", (view * 10, view * 2), (30, 29, 30, 255))
    def draw(col, row, heat, frame):
        px = np.asarray(sheet.crop((frame % COLS * SIZE, frame // COLS * SIZE, frame % COLS * SIZE + SIZE, frame // COLS * SIZE + SIZE))).astype(float)
        px[..., :3] *= np.array(color(heat)) / 255
        px[..., 3] *= min(1, heat / 0.12) * (0.7 + 0.3 * heat)
        size = int(cell * (1.95 + 0.45 * heat) * 0.88)
        img = Image.fromarray(px.astype(np.uint8), "RGBA").resize((size, size), Image.BICUBIC)
        pv.alpha_composite(img, (col * view + (view - size) // 2, row * view + (view - size) // 2))
        t = tower.resize((cell, cell), Image.LANCZOS)
        pv.alpha_composite(t, (col * view + (view - cell) // 2, row * view + (view - cell) // 2))
    for i in range(10):
        draw(i, 0, (i + 0.6) / 9.6, i * 6 % FRAMES)
        draw(i, 1, 0.75, i * 4)
    pv.save(sys.argv[1])

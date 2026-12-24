"""
Elektrik duvarinin sprite sayfasi: apps/web/public/images/vfx/wall-arc.webp

Karenin iki kosesinde birer baglanti ucu, aralarinda ince ve parlak haki yesil
ark. 32 kare (4 x 8), kare 256 x 64: 1024 x 512, ikinin kuvveti (mipmap zinciri
kurulabilsin). Kare duzeni ve olculer `apps/web/src/wall-arc.ts` ile ayni:
  0-15  kapali duvar (dongu)
  16-30 kapi: ark iki kehribar sovede kesiliyor (dongu)
  31    guc yok: yalnizca sonuk uclar

Olculer dunya biriminde (kare 34 birim); kirilma noktalari zamanda periyodik,
dongude dikis yok.

Kullanim: python tools/build-wall-arc.py [onizleme.png]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

W, H, COLS, ROWS, SS = 256, 64, 4, 8, 2
CELL_PX, CELL = 208, 34
FULL, GATE = 16, 15
UNIT = CELL_PX / CELL * SS
GATE_SHARE = 0.34
CORE, BODY, EDGE = (226, 238, 158), (150, 172, 62), (84, 102, 32)
AMBER = (245, 158, 11)

ys, xs = np.mgrid[0:H * SS, 0:W * SS]
X = (xs + 0.5 - W * SS / 2) / UNIT + CELL / 2
Y = (ys + 0.5 - H * SS / 2) / UNIT


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


class Tile:
    """Onceden carpilmis renk + alfa; `over` ustune koyar."""
    def __init__(self):
        self.rgb, self.a = np.zeros(X.shape + (3,)), np.zeros(X.shape)

    def over(self, color, alpha):
        alpha = np.clip(alpha, 0, 1)
        self.rgb = np.array(color) * alpha[..., None] + self.rgb * (1 - alpha[..., None])
        self.a = alpha + self.a * (1 - alpha)

    def image(self):
        pre = np.dstack([self.rgb, self.a * 255]).reshape(H, SS, W, SS, 4).mean((1, 3))
        aa = pre[..., 3:4] / 255
        rgb = np.where(aa > 0, pre[..., :3] / np.maximum(aa, 1e-4), 0)
        return Image.fromarray(np.clip(np.dstack([rgb, pre[..., 3]]) + 0.5, 0, 255).astype(np.uint8), "RGBA")


def disc(tile, cx, radius, color, alpha=1.0, soft=0.16):
    tile.over(color, alpha * smooth((radius - np.hypot(X - cx, Y)) / soft + 0.5))


def bolt(tile, x0, x1, phase, seed, swing, thick, strength):
    """Kirik cizgi: kirilma noktalari zamanla kayiyor, uclari sabit."""
    count = max(4, round((x1 - x0) / 2.6))
    rng = np.random.default_rng(seed)
    px = np.linspace(x0, x1, count + 1)
    px[1:-1] += rng.uniform(-0.6, 0.6, count - 1)
    py = np.zeros(count + 1)
    for harmonic in (1, 2, 3):
        py += rng.normal(0, 1, count + 1) * np.sin(2 * np.pi * (harmonic * phase + rng.uniform(0, 1, count + 1))) / harmonic ** 0.4
    py = np.clip(py * 0.62, -1.25, 1.25) * swing
    py[0] = py[-1] = 0
    far = np.full(X.shape, 99.0)
    for ax, ay, bx, by in zip(px, py, px[1:], py[1:]):
        t = np.clip(((X - ax) * (bx - ax) + Y * (by - ay) - ay * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
        far = np.minimum(far, np.hypot(X - ax - t * (bx - ax), Y - ay - t * (by - ay)))
    # Dar hale (renk cevreye yayilmasin), renkli govde, beyaza yakin cekirdek.
    tile.over(EDGE, 0.55 * strength * smooth(1 - far / (thick * 1.9)))
    tile.over(BODY, strength * smooth((thick - far) / (thick * 0.45)))
    tile.over(CORE, strength * smooth((thick * 0.40 - far) / (thick * 0.35)))


def post(tile, cx, lit=True):
    disc(tile, cx, 1.9, (24, 28, 14))
    disc(tile, cx, 1.5, BODY if lit else (84, 92, 48))
    disc(tile, cx, 0.85, CORE if lit else (40, 45, 22))


def frame(index):
    tile = Tile()
    if index == FULL + GATE:
        post(tile, 0, False)
        post(tile, CELL, False)
        return tile.image()
    gate = index >= FULL
    phase = (index - FULL) / GATE if gate else index / FULL
    spans = [(0, CELL)]
    if gate:
        spans = [(0, CELL * (0.5 - GATE_SHARE / 2)), (CELL * (0.5 + GATE_SHARE / 2), CELL)]
    for i, (x0, x1) in enumerate(spans):
        # Ince yan kol yanip sonuyor; ana ark hep yerinde.
        side = 0.5 + 0.5 * np.sin(2 * np.pi * (2 * phase + 0.3 * i))
        bolt(tile, x0, x1, phase, 71 + i, 1.5, 0.34, 0.75 * side)
        bolt(tile, x0, x1, phase, 13 + i, 1.0, 0.78, 1.0)
    post(tile, 0)
    post(tile, CELL)
    if gate:
        for cx in (spans[0][1], spans[1][0]):
            disc(tile, cx, 1.6, (40, 24, 6))
            disc(tile, cx, 1.2, AMBER)
    return tile.image()


sheet = Image.new("RGBA", (W * COLS, H * ROWS))
for n in range(COLS * ROWS):
    sheet.paste(frame(n), (n % COLS * W, n // COLS * H))
target = Path(__file__).resolve().parent.parent / "apps/web/public/images/vfx/wall-arc.webp"
sheet.save(target, "WEBP", quality=88, alpha_quality=92, method=6)
print(target, sheet.size, target.stat().st_size)
if len(sys.argv) > 1:
    pv = Image.new("RGBA", (W * 3, H * 8), (38, 36, 36, 255))
    for row in range(8):
        for col, n in enumerate((row * 2, FULL + row, 31)):
            pv.alpha_composite(frame(n), (col * W, row * H))
    pv.save(sys.argv[1])

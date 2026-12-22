"""
Performans alevinin sprite sayfasi: apps/web/public/images/vfx/perf-flame.webp

Kule basina tek goruntu ciziliyor; alevin butun ayrintisi burada, bir kez
hesaplaniyor. Sayfa 16 kare x 4 guc kademesi, kare 128 px (2048 x 512: ikinin
kuvveti, mipmap zinciri kurulabilsin). Kademe satiri, zaman sutunu.

Alev kulenin govdesinden disari akan bir halka: yaricap 0.5 (kare yarisinin
orani) govdenin kenari. Gurultu hem aci hem akis ekseninde periyodik; akis bir
dongude tam sayida periyot ilerliyor, yani 16. kareden 1. kareye dikis yok.

Kullanim: python tools/build-flame.py [onizleme.png]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

SIZE, FRAMES, LEVELS, SS = 128, 16, 4, 2
BODY = 0.5
# Kademe: alev boyu (kare yarisi orani), parlaklik, dil sikligi.
SPEC = [(0.20, 0.70, 13), (0.30, 0.80, 12), (0.40, 0.88, 11), (0.49, 0.95, 10)]
rng = np.random.default_rng(20261222)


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


def ramp(t):
    """Sicaklik -> renk: koyu kizil, turuncu, sari, sicak beyaz."""
    stops = [0.0, 0.18, 0.42, 0.68, 0.88, 1.0]
    cols = np.array([[60, 4, 0], [168, 22, 4], [244, 92, 12], [255, 170, 44], [255, 226, 130], [255, 250, 226]], float)
    return np.stack([np.interp(t, stops, cols[:, c]) for c in range(3)], -1)


n = SIZE * SS
axis = (np.arange(n) + 0.5) / n * 2 - 1
x, y = np.meshgrid(axis, axis)
r = np.hypot(x, y)
turn = (np.arctan2(y, x) / (2 * np.pi)) % 1.0
sheet = Image.new("RGBA", (SIZE * FRAMES, SIZE * LEVELS))

for level, (height, gain, tongues) in enumerate(SPEC):
    for frame in range(FRAMES):
        phase = frame / FRAMES
        d = (r - BODY) / height
        flow = 1.1 * np.clip(d, -1, 4)
        # Diller yana salinir: aci, disari gittikce artan bir gurultuyle bukuluyor.
        sway = periodic_noise(turn * 6, flow * 0.8 - phase * 2 + 40, 6, 2, 7 + level)
        a = turn + sway * 0.028 * np.clip(d + 0.25, 0, 1.6)
        # Dilin boyu: genis dil + ince dil; sivri uc icin mutlak deger.
        broad = periodic_noise(a * tongues, phase * 3 + 0 * d, tongues, 3, 21 + level)
        fine = periodic_noise(a * tongues * 2, phase * 4 + 0 * d, tongues * 2, 4, 33 + level)
        ridge = 1 - np.abs(periodic_noise(a * tongues * 2, flow * 0.5 - phase * 3 + 60, tongues * 2, 3, 45 + level)) * 1.9
        reach = np.clip(0.26 + 0.62 * broad + 0.30 * fine + 0.52 * ridge, 0.07, 1.12)
        # Ic doku: disari akan iki katman.
        tex = 0.62 * periodic_noise(a * tongues * 2, flow * 1.5 - phase * 4 + 80, tongues * 2, 4, 57 + level) \
            + 0.38 * periodic_noise(a * tongues * 4, flow * 3.0 - phase * 8 + 80, tongues * 4, 8, 69 + level)
        heat = 1 - np.clip(d, 0, None) / reach
        heat = heat - 0.10 + tex * 0.62 * np.clip(d * 2.2 + 0.45, 0, 1)
        heat = np.clip(heat, 0, 1)
        # Govdenin altinda kalan ic taraf yumusakca sonuyor (kule ustunu orter).
        inner = np.clip((r - (BODY - 0.16)) / 0.16, 0, 1)
        core = np.clip(heat * gain, 0, 1)
        alpha = np.clip(core * 1.9, 0, 1) ** 1.15 * inner
        # Kare kenarinda kesilme olmasin.
        alpha *= np.clip((1.0 - r) / 0.05, 0, 1)
        # Kopan korlar: ust iki kademede, disari suzulen birkac nokta.
        rgb = ramp(core ** 1.25)
        if level >= 1:
            for spark in range(5 + level * 3):
                sr = np.random.default_rng(900 + level * 50 + spark)
                sa, off, reachs = sr.uniform(0, 2 * np.pi), sr.uniform(), sr.uniform(0.8, 1.25)
                life = (phase + off) % 1
                rad = BODY + height * (0.25 + life * reachs)
                ang = sa + 0.10 * np.sin(life * 5 + spark)
                size = (0.014 + 0.004 * level) * (1 - life * 0.6)
                glow = np.exp(-((x - np.cos(ang) * rad) ** 2 + (y - np.sin(ang) * rad) ** 2) / (2 * size ** 2 / 2))
                glow *= np.sin(np.pi * life) ** 0.7
                rgb = rgb * (1 - glow[..., None]) + np.array([255, 214, 120.]) * glow[..., None]
                alpha = np.maximum(alpha, glow)
        # Kucultme onceden carpilmis alfayla: kenarda koyu sac yok.
        pre = np.dstack([rgb * alpha[..., None], alpha * 255])
        pre = pre.reshape(SIZE, SS, SIZE, SS, 4).mean((1, 3))
        aa = pre[..., 3:4] / 255
        out = np.dstack([np.where(aa > 0, pre[..., :3] / np.maximum(aa, 1e-4), 0), pre[..., 3]])
        sheet.paste(Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), "RGBA"), (frame * SIZE, level * SIZE))

target = Path(__file__).resolve().parent.parent / "apps/web/public/images/vfx/perf-flame.webp"
target.parent.mkdir(parents=True, exist_ok=True)
sheet.save(target, "WEBP", quality=86, alpha_quality=90, method=6)
print(target, sheet.size, target.stat().st_size)
if len(sys.argv) > 1:
    # Onizleme: koyu zeminde, gercek kule ustunde, kademe x 5 kare.
    tower = Image.open(target.parent.parent / "towers/tower-warrior-1-levels-1-4.png").convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
    pv = Image.new("RGBA", (SIZE * 2 * 6, SIZE * 2 * LEVELS), (24, 26, 34, 255))
    for l in range(LEVELS):
        for i, f in enumerate((0, 1, 2, 8, 15)):
            tile = sheet.crop((f * SIZE, l * SIZE, (f + 1) * SIZE, (l + 1) * SIZE)).resize((SIZE * 2,) * 2, Image.BICUBIC)
            pv.alpha_composite(tile, (i * SIZE * 2, l * SIZE * 2))
            if i in (3, 4): pv.alpha_composite(tower, (i * SIZE * 2 + SIZE // 2, l * SIZE * 2 + SIZE // 2))
    pv.save(sys.argv[1])

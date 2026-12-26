"""Her bolum zemininden gunun bes saatine ayri harita gorseli uretir.

    python tools/build-terrain-hours.py [cikis klasoru]

Kaynak `assets-src/terrain/stage-N.jpg`. Taslarin ve catlaklarin yeri
bes gorselde de ayni: oyun birinden otekine gecerken zemin kaymiyor. Degisen
isigin yonu, golge, renk ve parlaklik. Kristal, lav ve damarlar gece de yaniyor.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets-src/terrain"
TARGET = ROOT / "apps/web/public/images/terrain"
# Karanlikta ayrinti yok: yari cozunurluk, telefonun bellegi icin.
HALF = {"night", "midnight"}

# median: zeminin ortanca parlakligi (0-255). light: isigin rengi. sun: isigin
# geldigi yon (x, y). relief: kabartma, shadow: dusen golge (uzunluk px, koyuluk).
HOURS = {
    "morning": dict(median=60, light=(1.10, 0.98, 0.90), sun=(1.0, -0.35), relief=0.75, shadow=(16, 0.36), glow=0.8),
    "noon": dict(median=88, light=(1.06, 1.00, 0.88), sun=(-0.25, -0.6), relief=0.5, shadow=(3, 0.2), glow=0.8),
    "evening": dict(median=50, light=(1.26, 0.90, 0.62), sun=(-1.0, -0.2), relief=0.8, shadow=(20, 0.42), glow=0.9),
    "night": dict(median=17, light=(0.62, 0.88, 1.62), sun=(0.5, -0.9), relief=0.7, shadow=(6, 0.25), glow=1.1),
    "midnight": dict(median=6.5, light=(0.50, 0.80, 1.85), sun=(0.5, -0.9), relief=0.6, shadow=(0, 0.0), glow=0.95),
}


def blur(field, radius):
    image = Image.fromarray(np.clip(field * 65535 / 255, 0, 65535).astype(np.uint16).astype(np.float32), mode="F")
    # PIL "F" kipinde Gauss yok: kutu bulanikligini uc kez elle.
    data = np.asarray(image, dtype=np.float64) * 255 / 65535
    size = max(1, int(round(radius)))
    for _ in range(3):
        for axis in (0, 1):
            pad = [(0, 0), (0, 0)]
            pad[axis] = (size + 1, size)
            total = np.cumsum(np.pad(data, pad, mode="edge"), axis=axis)
            top = np.take(total, range(2 * size + 1, total.shape[axis]), axis=axis)
            low = np.take(total, range(0, total.shape[axis] - 2 * size - 1), axis=axis)
            data = (top - low) / (2 * size + 1)
    return data


def luma(rgb):
    return rgb @ np.array([0.2126, 0.7152, 0.0722])


def shift(field, dx, dy):
    height, width = field.shape
    ys = np.clip(np.arange(height) + dy, 0, height - 1)
    xs = np.clip(np.arange(width) + dx, 0, width - 1)
    return field[np.ix_(ys, xs)]


def build(rgb, hour):
    light = luma(rgb)
    # Parlayan parcalar: cevresinden belirgin renkli ve doygun (kristal, lav, damar).
    spread = rgb.max(axis=2) - rgb.min(axis=2)
    glow = np.clip((spread - np.percentile(spread, 97) - 8) / 40, 0, 1)[..., None]
    # Yukseklik: buyuk leke (renk farki) haric, tas ve catlak olceginde acik = yuksek.
    height = blur(light, 1.5) - blur(light, 26)
    height = np.tanh(height / 14)
    sx, sy = hour["sun"]
    norm = float(np.hypot(sx, sy))
    sx, sy = sx / norm, sy / norm
    gy, gx = np.gradient(blur(height * 40, 1.2))
    relief = np.clip(1 - (gx * sx + gy * sy) * 0.11 * hour["relief"], 0.45, 1.7)
    shade = np.ones_like(light)
    length, dark = hour["shadow"]
    if length:
        cast = np.zeros_like(light)
        for step in range(1, length + 1):
            taller = shift(height, int(round(sx * step)), int(round(sy * step))) - height - 0.35 - step * 0.9 / length
            cast = np.maximum(cast, np.clip(taller * 2.2, 0, 1))
        shade = 1 - dark * blur(cast, 1.2)
    # Zeminin kendi rengi kisiliyor: gunes altinda kizil ve mor dusmanla yarismasin.
    muted = light[..., None] + (rgb - light[..., None]) * 0.6
    # Kontrast da: doku okunuyor ama ustundeki dovusun onune gecmiyor.
    middle = np.median(light)
    even = (np.maximum(light, 1) / middle) ** 0.78 * middle / np.maximum(light, 1)
    lit = muted * (even * relief * shade)[..., None]
    # Parlaklik: kontrast korunarak hedef ortancaya; vurgu yanmasin diye yumusak tavan.
    lit = lit / max(1.0, np.median(luma(lit))) * hour["median"]
    tint = np.array(hour["light"])
    lit = lit * tint / float(np.dot(tint, [0.2126, 0.7152, 0.0722]))
    ceiling = hour["median"] * 2.1
    lit = np.where(lit > ceiling * 0.6, ceiling * 0.6 + (ceiling * 0.4) * np.tanh((lit - ceiling * 0.6) / (ceiling * 0.4)), lit)
    return np.clip(lit * (1 - glow) + np.maximum(lit, rgb * hour["glow"]) * glow, 0, 255)


def build_stage(stage, out):
    rgb = np.asarray(Image.open(SOURCE / f"stage-{stage}.jpg").convert("RGB"), dtype=np.float64)
    lines = []
    for name, hour in HOURS.items():
        image = Image.fromarray(np.round(build(rgb, hour)).astype(np.uint8))
        if name in HALF:
            image = image.resize((image.width // 2, image.height // 2), Image.LANCZOS)
        path = out / f"stage-{stage}-{name}.webp"
        image.save(path, quality=78, method=5)
        middle = np.median(np.asarray(image).reshape(-1, 3), axis=0).astype(int).tolist()
        lines.append(f"{path.name} {path.stat().st_size // 1024} KB, ortanca {middle}")
    return lines


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else TARGET
    with ProcessPoolExecutor(max_workers=3) as pool:
        for lines in pool.map(build_stage, range(1, 6), [out] * 5):
            print(*lines, sep="\n")


if __name__ == "__main__":
    main()

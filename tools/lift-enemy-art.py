"""Koyu dusman resimlerini aydinlatir: harita koyu, govde ondan ayrilsin.

Sahibin istegi (2026-12-25): "Harita karanlik, dusmanlar da karanlik tonda
cizilmis ... Dusmanlari secmek de zor." Zemin 0,01-0,03 goreli parlaklikta,
dusman govdelerinin cogu 0,01-0,05'teydi. Govdenin ortanca parlakligi
TARGET'a cikiyor: ton ve doygunluk ayni, siluet (alfa) ayni, en koyu oyuklar
koyu kaliyor ki bicim okunsun. Zaten acik olan resme dokunmuyor, ikinci
calistirma bir sey degistirmiyor. Yeni dusman resmi eklenince calistir:

    python tools/lift-enemy-art.py [--check]
"""
import glob
import os
import sys

import numpy as np
from PIL import Image

TARGET = 0.17
#: Hedefin bu kadar altindaki resim yeterince acik sayiliyor.
SLACK = 0.95
#: Bu parlakligin (0-1) altindaki pikseller tam acilmiyor: oyuklar ve cizgiler.
DEEP = 0.07
DEEP_KEEP = 0.45
FOLDER = os.path.join(os.path.dirname(__file__), "..", "apps", "web", "public", "images", "enemies")


def luminance(rgb):
    linear = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return linear @ np.array([0.2126, 0.7152, 0.0722])


def lift(rgb, gamma):
    peak = rgb.max(axis=-1, keepdims=True)
    safe = np.maximum(peak, 1 / 255)
    t = np.clip(peak / DEEP, 0, 1)
    depth = DEEP_KEEP + (1 - DEEP_KEEP) * t * t * (3 - 2 * t)
    return np.clip(rgb * np.maximum(1, safe ** gamma / safe * depth), 0, 1)


def search(measure, low, high):
    """`measure` artarken TARGET'i gectigi nokta."""
    for _ in range(18):
        middle = (low + high) / 2
        if measure(middle) < TARGET:
            low = middle
        else:
            high = middle
    return high


def median(rgb, body):
    return float(np.median(luminance(rgb[body])))


def main():
    check = "--check" in sys.argv[1:]
    dark = []
    for path in sorted(glob.glob(os.path.join(FOLDER, "*.png"))):
        pixels = np.asarray(Image.open(path).convert("RGBA"))
        rgb = pixels[..., :3] / 255
        body = pixels[..., 3] > 150
        before = median(rgb, body)
        if before >= TARGET * SLACK:
            continue
        name = os.path.basename(path)
        dark.append(name)
        if check:
            print(f"{name}: {before:.3f}")
            continue
        # Acma miktari 1 - gama; en cok 0,75. Doygun mavi en acik halinde de koyu:
        # kalani beyaza karisarak tamamlaniyor.
        amount = search(lambda value: median(lift(rgb, 1 - value), body), 0, 0.75)
        lifted = lift(rgb, 1 - amount)
        pale = 0.0
        if median(lifted, body) < TARGET * 0.99:
            pale = search(lambda value: median(lifted + (1 - lifted) * value, body), 0, 0.5)
            lifted = lifted + (1 - lifted) * pale
        out = pixels.copy()
        out[..., :3] = np.round(lifted * 255).astype(np.uint8)
        # Gorunmeyen pikselin rengi oldugu gibi: dosya bosuna buyumesin.
        out[pixels[..., 3] == 0] = pixels[pixels[..., 3] == 0]
        Image.fromarray(out, "RGBA").save(path, optimize=True)
        print(f"{name}: {before:.3f} -> {median(out[..., :3] / 255, body):.3f} (acma {amount:.2f}, beyaz {pale:.2f})")
    if check and dark:
        sys.exit(f"{len(dark)} dusman resmi koyu")


if __name__ == "__main__":
    main()

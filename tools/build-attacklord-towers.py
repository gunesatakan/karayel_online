"""AttackLord kulelerini uretilen 1024'luk karelerden oyun boyuna indirir.

    python tools/build-attacklord-towers.py <kaynak klasoru>

Kaynak adlari: w<kule>-<1|5|10>.png (orn. w4-10.png). Istemler ve kurallar:
docs/attacklord-tower-sprites.md.

Uretilen gorselde namlu ile taban ayni tonda: 24-50 pikselde kulenin nereye
baktigi okunmuyordu. Burada tareti (asagidaki elle olculen sinirlar) aciyor,
tabani koyultuyor, dis bilezigi oldugu gibi birakiyoruz: bilezik kuleyi koyu
zeminden, taret de tabandan ayriliyor.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / "apps/web/public/images/towers"
SUFFIX = {"1": "levels-1-4", "5": "levels-5-9", "10": "level-10"}
# Diskin cerceveye orani; Obsesyon'un namlusu diskten tasiyor.
DISC = {"1": 0.9375, "2": 0.9375, "4": 0.93, "5": 0.9375, "6": 0.975}
SIZE = {"6": 256}
# Taretin sinirlari (1024'luk karede): cokgen, dikdortgen ya da daire (x, y, r).
TURRET = {
    "1": [("poly", [(298, 440), (345, 365), (480, 328), (675, 385), (675, 640), (480, 694), (345, 660), (298, 590)]),
          ("rect", (205, 390, 375, 635)), ("rect", (605, 420, 936, 479)), ("rect", (605, 547, 936, 606))],
    "2": [("circle", (509, 505, 200)), ("rect", (415, 85, 605, 270)), ("rect", (415, 755, 605, 940)),
          ("circle", (190, 511, 120)), ("circle", (828, 511, 120))],
    "4": [("circle", (509, 511, 200)), ("rect", (680, 402, 832, 620)), ("rect", (800, 438, 990, 586))],
    "5": [("circle", (512, 511, 125)), ("rect", (550, 400, 835, 632)), ("rect", (800, 438, 945, 592))],
    "6": [("circle", (420, 511, 215)), ("poly", [(450, 340), (530, 255), (690, 270), (705, 400), (705, 625), (690, 760), (530, 780), (450, 690)]),
          ("rect", (600, 395, 850, 640)), ("rect", (840, 415, 1002, 608))],
}
BASE = {"1": 0.66, "5": 0.6, "10": 0.72}
TURRET_GAMMA = {"1": 0.62, "5": 0.74, "10": 0.62}
RIM_GAMMA = {"1": 0.8, "5": 0.95, "10": 0.74}
LUMA = np.array([0.2126, 0.7152, 0.0722])


def lift(rgb, gamma):
    luma = np.clip(rgb @ LUMA, 1e-4, 1)[..., None]
    lifted = luma ** gamma
    return np.clip(lifted + (rgb * lifted / luma - lifted) * 1.08, 0, 1)


def turret_mask(size, shapes):
    mask = Image.new("L", size)
    draw = ImageDraw.Draw(mask)
    for kind, data in shapes:
        if kind == "poly":
            draw.polygon(data, fill=255)
        elif kind == "rect":
            draw.rounded_rectangle(data, 10, fill=255)
        else:
            x, y, r = data
            draw.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return mask


def build(source, tower, tier):
    pixels = np.array(Image.open(source / f"w{tower}-{tier}.png").convert("RGBA"))
    pixels[pixels[..., 3] < 10] = 0
    solid = pixels[..., 3] > 128
    cols, rows = np.where(solid.any(0))[0], np.where(solid.any(1))[0]
    radius = (rows[-1] - rows[0] + 1) / 2
    cx, cy = cols[0] + radius, rows[0] + radius

    height, width = solid.shape
    yy, xx = np.mgrid[0:height, 0:width]
    rim = np.clip((np.hypot(xx - cx, yy - cy) / radius - 0.86) / 0.05, 0, 1)[..., None]
    mask = turret_mask((width, height), TURRET[tower])
    soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(3)), float)[..., None] / 255
    shade = np.asarray(mask.filter(ImageFilter.GaussianBlur(20)), float)[..., None] / 255

    rgb = pixels[..., :3] / 255
    base = rgb * BASE[tier] * (1 - 0.35 * shade)
    base = base * (1 - rim) + lift(rgb, RIM_GAMMA[tier]) * rim
    out = base * (1 - soft) + lift(rgb, TURRET_GAMMA[tier]) * soft
    pixels[..., :3] = np.round(np.clip(out, 0, 1) * 255)

    side = int(np.ceil(radius / DISC[tower] * 2))
    frame = Image.new("RGBA", (side, side))
    frame.paste(Image.fromarray(pixels), (round(side / 2 - cx), round(side / 2 - cy)))
    size = SIZE.get(tower, 128)
    target = OUT / f"tower-warrior-{tower}-{SUFFIX[tier]}.webp"
    frame.resize((size, size), Image.LANCZOS).save(target, "WEBP", quality=92, method=6, alpha_quality=100)
    print(target.name, f"{target.stat().st_size // 1024} KB")


if __name__ == "__main__":
    for tower in DISC:
        for tier in SUFFIX:
            build(Path(sys.argv[1]), tower, tier)

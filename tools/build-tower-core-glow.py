"""Kulenin enerji parlamasi: atista kristalden namluya yuruyen isik.

    python tools/build-tower-core-glow.py

Yeni bir sey cizmiyor: kule gorsellerinin yalnizca renkli (enerji)
piksellerini ayikliyor ve isigi onlarin uzerinde yurutuyor. Satir basina bir
kule gorseli (AttackLord'da uc kademe, ZentaX'ta tek), sutun basina bir kare: 0-7 dalga (kristal yanar,
isik namluya varir, kristal soner), 8 hepsi yanik (surekli isin). Kare duzeni
ve olculer `apps/web/src/tower-core-glow.ts` ile ayni.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / "apps/web/public/images"
CELL = 96
WAVE_FRAMES = 8
TOWERS = ["warrior-1", "warrior-3", "warrior-4", "warrior-5", "warrior-6", "warrior-2"]
TIERS = ["levels-1-4", "levels-5-9", "level-10"]
# Enerjinin tonu (derece): camgobegi, mor, buz mavisi ve mor.
HUES = [(165, 215), (250, 305), (180, 290)]
# Namlusu olan kuleler: kristalin x'i, namlu ucu, namlunun yari eni (yari cerceve biriminde).
BARREL = {"warrior-1": (0, 0.9, 0.24), "warrior-4": (0, 0.99, 0.22), "warrior-5": (0, 0.9, 0.24), "warrior-6": (-0.18, 0.97, 0.26)}
# Kademe 1'de namlu renksiz: oradaki bronz da (kendi sicak tonuyla) isigi tasiyor.
BRONZE = {"warrior-1", "warrior-4"}
# ZentaX: kule basina tek gorsel. Ton araligi 360'i asabiliyor (pembeden kirmiziya).
COURT = {"zeynep-1": (312, 352), "zeynep-2": (305, 350), "zeynep-3": (290, 345), "zeynep-6": (325, 380)}
CORE_ENVELOPE = [0.6, 1, 0.95, 0.75, 0.55, 0.4, 0.25, 0.12]
SPREAD = 0.17


def step(value, low, high):
    return np.clip((value - low) / (high - low), 0, 1)


def emissive(rgb, hues, floor=(0.3, 0.6)):
    """Pikselin ne kadar enerji rengi oldugu (0-1)."""
    high, low = rgb.max(-1), rgb.min(-1)
    chroma = np.maximum(high - low, 1e-4)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(high == r, (g - b) / chroma % 6, np.where(high == g, (b - r) / chroma + 2, (r - g) / chroma + 4)) * 60
    hue = np.where(hue < hues[1] - 350, hue + 360, hue)
    inside = step(hue, hues[0] - 10, hues[0]) * step(-hue, -hues[1] - 10, -hues[1])
    return inside * step(chroma / np.maximum(high, 1e-4), 0.22, 0.45) * step(high, *floor)


def load(name):
    path = next(ROOT.glob(f"towers/tower-{name}.*"))
    pixels = np.asarray(Image.open(path).convert("RGBA"), float) / 255
    rgb, alpha = pixels[..., :3], pixels[..., 3]
    size = rgb.shape[0]
    grid = (np.arange(size) + 0.5) / size * 2 - 1
    x, y = np.meshgrid(grid, grid)
    return rgb, alpha, x, y


def build_row(tower, tier):
    rgb, alpha, x, y = load(f"{tower}-{TIERS[tier]}")
    core_x, tip, half = BARREL.get(tower, (0, 0.85, 0))
    radius = np.hypot(x - core_x, y)
    mask = emissive(rgb, HUES[tier]) * alpha
    # Kristalin beyaza yanmis gobegi renksiz: rengi degil, yeri belli.
    mask = np.maximum(mask, step(rgb.min(-1), 0.7, 0.9) * step(-radius, -0.2, -0.14) * alpha)
    corridor = step(half - np.abs(y), 0, 0.03) * step(x, core_x + 0.12, core_x + 0.18) if half else np.zeros_like(x)
    if tier == 0 and tower in BRONZE:
        mask = np.maximum(mask, 0.7 * corridor * emissive(rgb, (12, 42)) * alpha)

    if half:
        along = (x - core_x) / (tip - core_x)
        center = (1 - corridor) * step(-radius, -0.42, -0.24)
        body = (1 - corridor) * (1 - step(-radius, -0.42, -0.24)) * 0.22
    else:
        along = radius / tip
        corridor = step(radius, 0.16, 0.26)
        center = 1 - corridor
        body = np.zeros_like(x)
    return bake(rgb, mask, along, center, corridor, body)


def build_court_row(tower):
    rgb, alpha, x, y = load(tower)
    body = np.zeros_like(x)
    # Kin'in taslari koyu: parlaklik esigi daha asagida.
    mask = emissive(rgb, COURT[tower], (0.2, 0.5) if tower == "zeynep-6" else (0.3, 0.6)) * alpha
    if tower == "zeynep-1":
        # Mizrak: isik kabzadan uca, yalnizca pembe govdede.
        along = (x + 0.48) / 0.92
        center = step(-x, 0.3, 0.42)
    elif tower == "zeynep-2":
        # Orta kristalden cevredeki sekiz kristale.
        along = np.hypot(x, y) / 0.6
        center = step(-np.hypot(x, y), -0.27, -0.22)
    elif tower == "zeynep-3":
        # Halkadaki simsek sol dugumden tepeye, sag dugume, oradan namluya.
        sweep = (np.degrees(np.arctan2(y, x)) + 220) % 360
        ring = np.clip(sweep / 240, 0, 1) * 0.68
        muzzle = step(x, 0.47, 0.5) * step(0.2 - np.abs(y), 0, 0.03)
        along = np.where(muzzle > 0, 0.7 + (x - 0.47) / 0.38 * 0.3, ring)
        center = step(0.14 - along, 0, 0.06) * (1 - muzzle)
    else:
        # Agzin icindeki kordan cevredeki catlaklara.
        reach = np.hypot(x - 0.08, y - 0.05)
        along = reach / 0.62
        center = step(-reach, -0.24, -0.18)
    # Doygun pembe ve kirmizi zaten tam parlak: beyaz katilmadan yandigi gorunmuyor.
    return bake(rgb, mask, along, center, 1 - center, body, 0.32 if tower == "zeynep-6" else 0.18)


def bake(rgb, mask, along, center, corridor, body, white=0.08):
    size = rgb.shape[0]
    tint = rgb / np.maximum(rgb.max(-1), 1e-4)[..., None]
    tint = tint * (1 - white) + white
    frames = []
    for frame in range(WAVE_FRAMES + 1):
        if frame == WAVE_FRAMES:
            weight = center + corridor + body * 3
        else:
            head = -0.05 + frame / (WAVE_FRAMES - 2) * 1.05
            weight = (center + body) * CORE_ENVELOPE[frame] + corridor * np.exp(-(((along - head) / SPREAD) ** 2))
        strength = Image.fromarray((np.clip(mask * weight, 0, 1) * 255).astype("uint8"))
        # Cok ince bir yayilma: boyali parcanin kenari isinsin, cevresine tasmasin.
        halo = np.asarray(strength.filter(ImageFilter.GaussianBlur(size / 90)), float) / 255
        light = np.clip(np.maximum(np.asarray(strength, float) / 255, halo * 0.9), 0, 1)
        cell = np.dstack([tint * light[..., None], light])
        cell = (np.clip(cell, 0, 1) * 255).round().astype("uint8")
        small = np.asarray(Image.fromarray(cell, "RGBa").resize((CELL, CELL), Image.LANCZOS), float)
        small[small[..., 3] < 3] = 0
        a = np.maximum(small[..., 3:], 1)
        frames.append(np.dstack([np.clip(small[..., :3] / a * 255, 0, 255), small[..., 3]]).round().astype("uint8"))
    return np.hstack(frames)


sheet = np.vstack([build_row(tower, tier) for tower in TOWERS for tier in range(3)] + [build_court_row(tower) for tower in COURT])
target = ROOT / "vfx/tower-core-glow.webp"
Image.fromarray(sheet).save(target, "WEBP", quality=78, method=6, alpha_quality=90)
print(target.name, sheet.shape[1], "x", sheet.shape[0], f"{target.stat().st_size // 1024} KB")

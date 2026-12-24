#!/usr/bin/env python3
"""
Turns the Blender place coin renders into small WebP files for the app.

  python3 scripts/build-place-coins.py <renders dir> <matte png>

<renders dir> holds <slug>-<metal>.png (1024 px, from ph_cityrender.py in the master .blend).
<matte png> is one render of the same rig with a transparent film: every coin has the same outline, so
it sets the crop. Renders made with a transparent film (since 24 Dec: no glow, so they cut out cleanly)
keep their own alpha; older opaque renders are cut out with the matte's alpha.

Writes public/coins/places/<slug>-<metal>-<px>.webp at 256, 384 and 768 px (the app loads them from
the website and keeps them on the phone), and mobile/src/ui/placeCoins.ts, the list of slugs that have
art. City quests are "hunt-<area slug>", so city-bradford is the coin for hunt-city-bradford.
A place with only a gold render goes in GOLD_ONLY_COINS. The list is made from
every coin already in public/coins/places, so one folder of new renders can be added at a time.
"""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SIZES = (256, 384, 768)
METALS = ("bronze", "silver", "gold")
QUALITY = {256: 82, 384: 80, 768: 76}  # small coins need a little more quality to keep the rim letters crisp

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "coins" / "places"
LIST = ROOT / "mobile" / "src" / "ui" / "placeCoins.ts"


def cutout(matte_path: Path):
    a = np.asarray(Image.open(matte_path).getchannel("A"), dtype=np.float32)
    # The film keeps a faint glow everywhere (alpha 1-100); only the coin itself is near solid.
    a = np.clip((a - 100) / (254 - 100), 0, 1)
    ys, xs = np.where(a > 0.02)
    side = int(max(xs.max() - xs.min(), ys.max() - ys.min())) + 3
    cx, cy = (int(xs.min()) + int(xs.max())) // 2, (int(ys.min()) + int(ys.max())) // 2
    box = (cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side)
    return Image.fromarray((a * 255).astype(np.uint8)), box


def main():
    renders, matte = Path(sys.argv[1]), Path(sys.argv[2])
    alpha, box = cutout(matte)
    OUT.mkdir(parents=True, exist_ok=True)
    for f in sorted(renders.glob("*.png")):
        m = re.fullmatch(r"(.+)-(bronze|silver|gold)\.png", f.name)
        if not m:
            continue
        slug, metal = m.groups()
        src = Image.open(f)
        if src.mode == "RGBA" and src.getchannel("A").getextrema()[0] < 255:
            im = src
        else:
            im = src.convert("RGB")
            im.putalpha(alpha)
        im = im.crop(box)
        for px in SIZES:
            im.resize((px, px), Image.LANCZOS).save(OUT / f"{slug}-{metal}-{px}.webp", "WEBP", quality=QUALITY[px], method=6, alpha_quality=85)
    have = {m.groups() for f in OUT.glob("*-768.webp") if (m := re.fullmatch(r"(.+)-(bronze|silver|gold)-768\.webp", f.name))}
    slugs = {s for s, _ in have}
    full = sorted(s for s in slugs if all((s, m) in have for m in METALS))
    gold = sorted(s for s in slugs if s not in full and (s, "gold") in have)
    lines = lambda xs: "".join(f'  "{s}",\n' for s in xs)
    LIST.write_text(
        "/* Made by scripts/build-place-coins.py: place coins (Blender renders, 23 Dec 2026) on the website at\n"
        "   /coins/places/<slug>-<metal>-<256|384|768>.webp. A city quest \"hunt-city-x\" uses coin \"city-x\". */\n"
        f"export const PLACE_COINS: ReadonlySet<string> = new Set([\n{lines(full)}]);\n\n"
        "/* Places with a gold coin only, shown at every step (none since 24 Dec: countries have all three). */\n"
        f"export const GOLD_ONLY_COINS: ReadonlySet<string> = new Set([\n{lines(gold)}]);\n"
    )
    print(f"{len(full)} places in 3 metals, {len(gold)} in gold only")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Turns the finished character layers into the files the app loads.

    python3 scripts/build-character-art.py <folder with the master PNGs>

The masters (1530 x 2720 transparent PNGs, one per layer) live outside the repo, in the project's character
folder. Each one is cropped to its art and saved as WebP in three sizes under public/character/v2/:

    s   800 px tall canvas: icons, tiles and lists
    m  1600 px tall canvas: a hunter on the screen
    l  full size: the studio, up close

It also writes scripts/character-art.json: one row per file with its layer, where it sits on the canvas and
what it goes with (head, skin, expression, hair and eye colour, hat). scripts/character-art-sql.py turns that
into the item_art rows. File names carry a hash of the art, so a changed layer always gets a new address.

Boxes are snapped to 17 px, because 17 canvas pixels are exactly 5 (s) and 10 (m) file pixels: layers
line up to the pixel in every size.
"""
import hashlib
import io
import json
import re
import sys
from multiprocessing import Pool
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "character" / "v2"
CANVAS = (1530, 2720)
SIZES = {"s": 5 / 17, "m": 10 / 17, "l": 1}
QUALITY = 85

HEADS = "average|round|chiseled|thin|oval"
SKINS = "white|tanned|brown|black"
HAIR = "brown|black|blonde|ginger|grey"
EYES = "dark-brown|green|blue"
FACES = "neutral|focused|sad"
GENDER = {"f": "female", "m": "male"}
# One size fits both genders, although the file name says _m.
SHARED = {"headb", "sock", "shoe", "rack", "wrist", "glas", "head"}
SLOT = {"sock": "socks", "shoe": "shoes", "btm": "bottoms", "rack": "racket", "wrist": "wrist", "top": "top",
        "topb": "top", "glas": "glasses", "head": "headwear", "headb": "headwear"}


def tags(name: str):
    """What a master file is for, from its name. None = not part of the kit."""
    row = dict(item=None, layer=name.split("_")[0], gender="any", heads=[], skins=[], expressions=[], hair_colours=[], eye_colours=[], hats=[])

    def m(pattern: str):
        return re.fullmatch(pattern, name)

    if x := m(rf"body_({HEADS})_({SKINS})_([fm])_({FACES})"):
        return row | dict(item=f"head-{x[1]}-{GENDER[x[3]]}", gender=GENDER[x[3]], skins=[x[2]], expressions=[x[4]])
    if x := m(rf"eye_({EYES})_([fm])_({HEADS})_({SKINS})_({FACES})"):
        return row | dict(item=f"head-{x[3]}-{GENDER[x[2]]}", gender=GENDER[x[2]], eye_colours=[x[1]], skins=[x[4]], expressions=[x[5]])
    if x := m(rf"hand_({SKINS})_([fm])"):
        return row | dict(gender=GENDER[x[2]], skins=[x[1]])
    if x := m(rf"brow_3d_({HAIR})_(m_average|f)_({FACES})"):
        return row | dict(gender=GENDER[x[2][0]], hair_colours=[x[1]], expressions=[x[3]])
    if x := m(rf"beard_([a-z]+)_({HAIR})_m_({HEADS})(_sad)?"):
        # The oval head wears the average head's beards.
        heads = ["average", "oval"] if x[3] == "average" else [x[3]]
        return row | dict(item=f"beard-{x[1]}", gender="male", hair_colours=[x[2]], heads=heads,
                          expressions=["sad"] if x[4] else ["neutral", "focused"])
    if x := m(r"hairb_sports-hijab_([a-z-]+)_f"):
        return row | dict(item=f"hair-sports-hijab-{x[1]}", gender="female")
    if x := m(rf"hairf_sports-hijab_([a-z-]+)_f_({HEADS})"):
        # The oval head wears the chiseled head's hijab front.
        heads = ["chiseled", "oval"] if x[2] == "chiseled" else [x[2]]
        return row | dict(item=f"hair-sports-hijab-{x[1]}", gender="female", heads=heads)
    if x := m(rf"hairf_under-beanie_({HAIR})_f"):
        return row | dict(gender="female", hair_colours=[x[1]], hats=["beanie"])
    if x := m(rf"hairf_under-cap_({HAIR})_f"):
        return row | dict(gender="female", hair_colours=[x[1]], hats=["cap", "brim"])
    if x := m(rf"hairs_under-cap_({HAIR})_f"):
        return row | dict(gender="female", hair_colours=[x[1]], hats=["cap"])
    if x := m(rf"hairs_([a-z-]+)_({HAIR})_m_cap"):
        return row | dict(item=f"hair-{x[1]}", gender="male", hair_colours=[x[2]], hats=["cap"])
    if x := m(rf"hair[fb]_([a-z-]+)_({HAIR})_([fm])(_hat)?"):
        # Women's own hair comes off under a hat: the shared under-hat hair above takes over.
        return row | dict(item=f"hair-{x[1]}", gender=GENDER[x[3]], hair_colours=[x[2]],
                          hats=["cap", "beanie", "brim"] if x[4] else ["none"])
    if x := m(r"(headb|sock|shoe|btm|rack|wrist|topb|top|glas|head)_([a-z-]+)_([fm])"):
        return row | dict(item=f"{SLOT[x[1]]}-{x[2]}", gender="any" if x[1] in SHARED else GENDER[x[3]])
    return None


def build(job):
    path, row = job
    im = Image.open(path).convert("RGBA")
    assert im.size == CANVAS, f"{path}: {im.size}"
    x0, y0, x1, y1 = im.getchannel("A").point(lambda v: 255 * (v > 3)).getbbox()
    x0, y0 = x0 // 17 * 17, y0 // 17 * 17
    x1, y1 = -(-x1 // 17) * 17, -(-y1 // 17) * 17
    im = im.crop((x0, y0, x1, y1))
    code = f"{path.stem}.{hashlib.sha256(im.tobytes() + str((x0, y0)).encode()).hexdigest()[:8]}"
    # Resized with the colour weighted by its opacity, so no dark or light rim appears at the edges.
    pre = im.convert("RGBa")
    for size, k in SIZES.items():
        out = OUT / size / f"{code}.webp"
        if out.exists():
            continue
        pic = im if k == 1 else pre.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).convert("RGBA")
        b = io.BytesIO()
        pic.save(b, "WEBP", quality=QUALITY, method=4)
        out.write_bytes(b.getvalue())
    return row | dict(path=f"site:{code}", x=x0, y=y0, w=im.width, h=im.height), hashlib.md5(im.tobytes()).hexdigest()


def main():
    src = Path(sys.argv[1])
    for size in SIZES:
        (OUT / size).mkdir(parents=True, exist_ok=True)
    jobs = []
    for path in sorted(src.glob("*.png")):
        row = tags(path.stem)
        if row:
            jobs.append((path, row))
    with Pool() as pool:
        done = pool.map(build, jobs, chunksize=8)
    # The same picture for two cases (a mullet's back is the same under a hat) is one row.
    rows, seen = [], {}
    for row, digest in done:
        same = {k: v for k, v in row.items() if k not in ("hats", "path")}
        key = json.dumps([same, digest])
        if key in seen:
            seen[key]["hats"] = []
        else:
            seen[key] = row
            rows.append(row)
    keep = {r["path"][5:] for r in rows}
    for f in OUT.glob("*/*.webp"):
        if f.stem not in keep:
            f.unlink()
    lines = ",\n".join(json.dumps(r, separators=(",", ":")) for r in rows)
    (ROOT / "scripts" / "character-art.json").write_text(f"[\n{lines}\n]\n")
    print(len(jobs), "files,", len(rows), "rows")


if __name__ == "__main__":
    main()

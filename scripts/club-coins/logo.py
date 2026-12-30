"""Turns any club logo into the raised shape on its coin.

  python logo.py <logo.png|jpg|webp> <out.npy> [preview.png]

No design work per club: it finds the logo, throws away its background, scales it to fill the coin
without touching the ring, and gives each colour its own height. Returns notes for anything a person
should look at (tiny lettering, a photo instead of a logo, a very small file).
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

SIZE = 1600          # height map, covering the coin face from edge to edge
ROUND_FIT = 0.84     # a round badge sits just inside the coin's ring (0.90 of the face's radius)
FIT = 0.79           # anything else keeps a little more air
PLATE = 0.32         # height of a badge's own background, against 1 for the detail on it
MIN_STROKE = 0.013   # thinnest line that still shows on a phone, as a share of the face's radius


def load(path):
    im = Image.open(path)
    im.load()
    a = np.asarray(im.convert("RGBA"), np.float32)
    big = max(a.shape[:2])
    if big < 1000:  # work at one size, so every rule below means the same for every file
        k = 1000 / big
        im = Image.fromarray(a.astype(np.uint8)).resize((max(1, round(a.shape[1] * k)), max(1, round(a.shape[0] * k))), Image.LANCZOS)
    elif big > 1600:
        im = im.convert("RGBA"); im.thumbnail((1600, 1600), Image.LANCZOS)
    else:
        im = im.convert("RGBA")
    a = np.asarray(im, np.float32)
    a = np.pad(a, ((4, 4), (4, 4), (0, 0)), mode="edge" if a[..., 3].min() > 250 else "constant")
    return a, big


def border(a, w=8):
    return np.concatenate([a[:w].reshape(-1, a.shape[2]), a[-w:].reshape(-1, a.shape[2]), a[:, :w].reshape(-1, a.shape[2]), a[:, -w:].reshape(-1, a.shape[2])])


def smooth_step(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def ink_on(rgb, bg):
    """How far each pixel is from the background colour, 0 to 1, half way at the edge of the ink."""
    d = np.sqrt(((rgb - bg) ** 2).sum(-1))
    far = d[d > 40]
    top = np.percentile(far, 60) if far.size else 441
    return smooth_step(d, 0.25 * top, 0.75 * top)


def palette(px, most=5):
    """The logo's main colours: a small k-means, merging near-identical ones."""
    rng = np.random.default_rng(1)
    px = px[rng.choice(len(px), min(len(px), 20000), replace=False)]
    c = [px.mean(0)]
    for _ in range(most):  # farthest-point start, so a small but different colour isn't missed
        d = np.min([((px - k) ** 2).sum(1) for k in c], 0)
        c.append(px[np.argsort(d)[int(len(d) * 0.985)]])
    c = np.array(c)
    for _ in range(12):
        w = np.argmin(((px[:, None] - c[None]) ** 2).sum(2), 1)
        c = np.array([px[w == i].mean(0) if (w == i).any() else c[i] for i in range(len(c))])
    w = np.argmin(((px[:, None] - c[None]) ** 2).sum(2), 1)
    share = np.bincount(w, minlength=len(c)) / len(px)
    out = []
    for i in np.argsort(-share):
        if share[i] > 0.015 and all(np.sqrt(((c[i] - o) ** 2).sum()) > 70 for o in out):
            out.append(c[i])
    return np.array(out) if out else c[:1]


def enclosing(mask):
    """Smallest circle round the logo. Better than its box: a wide word and a tall crest both end up as big as they can be."""
    ys, xs = np.nonzero(mask & ~nd.binary_erosion(mask))
    p = np.c_[xs, ys].astype(np.float64)
    c = (p.max(0) + p.min(0)) / 2
    step = 0.5
    for i in range(4000):  # walk towards the farthest point, by less each time
        d = p - c
        j = np.argmax((d ** 2).sum(1))
        c += d[j] * step / (i + 1.5) if i > 20 else d[j] * 0.05
    return c, np.sqrt(((p - c) ** 2).sum(1).max())


def read(path):
    """-> height 0..1, the silhouette used for fitting, whether it's a round badge, notes, the file's size."""
    a, px = load(path)
    notes = []
    if px < 300:
        notes.append(f"small file ({px} px)")
    rgb, al = a[..., :3], a[..., 3] / 255
    if al.min() < 0.1 and (al < 0.1).mean() > 0.02:
        shape = al.copy()
    else:
        b = border(rgb)
        bg = np.median(b, 0)
        if (np.sqrt(((b - bg) ** 2).sum(1)) > 60).mean() > 0.25:
            notes.append("no plain background, looks like a photo")
        shape = ink_on(rgb, bg)
    solid = shape > 0.5
    lab, n = nd.label(solid)
    if n:
        size = np.bincount(lab.ravel()); size[0] = 0
        keep = size >= max(30, 0.00012 * size.sum())       # specks left by a JPG
        solid = keep[lab]; shape = np.where(nd.binary_dilation(solid, iterations=3), shape, 0)
        lab, n = nd.label(solid)
    if not solid.any():
        raise ValueError("nothing to raise: the file is blank")

    # Colours inside each separate piece. A piece whose edge is one colour with others inside is a badge: its own colour is the plate.
    core = nd.binary_erosion(solid, iterations=3)
    cols = palette(rgb[core if core.sum() > 500 else solid])
    near = np.argmin(((rgb[:, :, None] - cols[None, None]) ** 2).sum(3), 2)
    height = shape.copy()
    round_badge = False
    fit = solid
    for i, box in enumerate(nd.find_objects(lab), 1):
        piece = lab[box] == i
        area = piece.sum()
        if len(cols) < 2 or area < 0.02 * solid.sum():
            continue
        filled = nd.binary_fill_holes(piece)
        inner = nd.binary_erosion(piece, iterations=4)
        edge = nd.binary_erosion(filled, iterations=4) & ~nd.binary_erosion(filled, iterations=9) & piece
        if not edge.any() or inner.sum() < 0.45 * area:        # thin letters: their soft edges look like a second colour
            continue
        count = np.bincount(near[box][edge], minlength=len(cols))
        plate = int(np.argmax(count))
        other = inner & (near[box] != plate)
        if other.sum() < 0.03 * area:
            continue
        # Soft step between plate and detail, measured from the two colours, so diagonal edges stay clean.
        d = np.sqrt(((rgb[box][:, :, None] - cols[None, None]) ** 2).sum(3))
        rest = np.min(np.delete(d, plate, 2), 2)
        detail = smooth_step(d[..., plate] / (d[..., plate] + rest + 1e-3), 0.35, 0.65)
        rim = ~nd.binary_erosion(filled, iterations=4)
        detail = np.where(rim & (count[plate] > 0.8 * count.sum()), 0, detail)   # the blend at the outside edge isn't detail
        h, w = piece.shape
        fill = filled.sum() / (h * w)
        ratio = min(h, w) / max(h, w)
        circle = ratio > 0.93 and 0.75 < fill < 0.82
        tile = ratio > 0.4 and fill > 0.9
        whole = area > 0.6 * solid.sum()
        level = PLATE
        if whole and (circle or tile):
            level = 0                                        # the coin's own face takes the badge's place
            if circle:
                round_badge = True
        height[box] = np.where(piece, shape[box] * (level + (1 - level) * detail), height[box])
        if whole and tile:
            fit = np.zeros_like(solid)
            fit[box] = height[box] > 0.5
            fit |= solid & (lab != i)
    if len(cols) >= 5 and "photo" not in " ".join(notes):
        flat = np.sqrt(((rgb - cols[near]) ** 2).sum(-1))[core]
        if flat.size and (flat > 45).mean() > 0.35:
            notes.append("lots of shading, may lose detail")
    return height, fit, round_badge, notes, px


def build(path):
    height, fit, round_badge, notes, px = read(path)
    (cx, cy), r = enclosing(fit)
    ys, xs = np.nonzero(fit)
    if np.ptp(xs) > 4 * np.ptp(ys):
        notes.append("very wide logo, a square version would look bigger")
    want = (ROUND_FIT if round_badge else FIT) * SIZE / 2
    k = want / r
    # A round logo without a plate (just a ring and its contents) can use the larger size too.
    filled = nd.binary_fill_holes(fit)
    if not round_badge and filled.sum() > 0.93 * np.pi * r * r:
        k *= ROUND_FIT / FIT
    # Blur before shrinking, then sample onto the coin.
    if px < 1000:                                                # stair-steps from a small file
        height = smooth_step(nd.gaussian_filter(height, 0.45 * 1000 / px), 0.3, 0.7) if height.max() > 0.9 and not ((height > 0.2) & (height < 0.45)).mean() > 0.02 else nd.gaussian_filter(height, 0.4 * 1000 / px)
    src = nd.gaussian_filter(height, max(0, 0.45 / k)) if k < 1 else nd.gaussian_filter(height, 0.8)
    yy, xx = np.mgrid[:SIZE, :SIZE]
    c = (SIZE - 1) / 2
    out = nd.map_coordinates(src, [(yy - c) / k + cy, (xx - c) / k + cx], order=1, cval=0)
    # Lines too thin to see on a phone get thicker, up to a point.
    on = out > 0.5
    dt = nd.distance_transform_edt(on)
    ridge = on & (dt == nd.maximum_filter(dt, 5))
    widths = 2 * dt[ridge]
    need = MIN_STROKE * SIZE / 2
    thin = np.percentile(widths, 25) if widths.size else 0
    if thin < need:
        grow = min(2.2, (need - thin) / 2)
        out = nd.gaussian_filter(nd.grey_dilation(out, footprint=nd.generate_binary_structure(2, 1)) if grow < 1.2 else nd.grey_dilation(out, size=(3, 3)), 0.6)
        if thin < 0.55 * need:
            notes.append("very small lettering or thin lines")
    return np.clip(out, 0, 1).astype(np.float32), notes


def bevel(h, most=8.0):
    """Square steps to rounded, struck-looking edges. Thin letters get a tighter curve, so every stroke keeps a flat top to catch the light."""
    out = np.zeros_like(h)
    levels = [PLATE, 1.0] if ((h > PLATE * 0.7) & (h < PLATE * 1.3)).mean() > 0.01 else [1.0]
    below = 0
    for lv in levels:
        m = h > (below + lv) / 2
        d = nd.distance_transform_edt(m)
        d = nd.gaussian_filter(np.where(m, d, 0), 1.0)
        half = nd.maximum_filter(d, 25)                          # half the width of the stroke around here
        t = np.clip(d / np.clip(half * 0.45, 2.0, most), 0, 1)
        out += (lv - below) * np.sqrt(1 - (1 - t) ** 2)
        below = lv
    return nd.gaussian_filter(out, 0.7)


if __name__ == "__main__":
    h, notes = build(sys.argv[1])
    b = bevel(h)
    np.save(sys.argv[2], b.astype(np.float32))
    if len(sys.argv) > 3:
        Image.fromarray((b * 255).astype(np.uint8)).save(sys.argv[3])
    print("; ".join(notes) or "ok")

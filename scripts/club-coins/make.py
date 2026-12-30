"""Makes every club's coins from its uploaded logo. Run by the "Club coins" GitHub Action every few minutes.

  python make.py --due      # only says how many logos are waiting (needs nothing installed)
  python make.py [--minutes 30]

Env: SUPABASE_URL + SUPABASE_SECRET_KEY. For each club in club_coins_due(): downloads the logo, builds the
raised shape (logo.py), renders it unbagged and in each metal (render.py), uploads the pictures to the public
"club-coins" bucket and lists them in club_coins. A logo that can't be made into a coin is listed with a note
for staff, so it isn't tried again until the club uploads another. Logs name clubs by id only: they are public.
"""
import argparse, hashlib, json, os, pathlib, re, subprocess, sys, tempfile, time
import urllib.error, urllib.parse, urllib.request

DESIGN = 1   # raise this after changing how coins look, and every club's coins are made again
METALS = ("locked", "bronze", "silver", "gold")
SIZES = (256, 384, 768)
RENDER, CROP = 800, (23, 16)   # puts the coin exactly where it sits in the app's blank coins
MOST_BYTES = 5 * 1024 * 1024
HERE = pathlib.Path(__file__).parent


def call(method, path, body=None, headers=None, raw=False):
    url, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SECRET_KEY"]
    data = body if isinstance(body, (bytes, type(None))) else json.dumps(body).encode()
    h = {"apikey": key, "Content-Type": "application/json", **(headers or {})}
    if key.startswith("eyJ"):   # older service keys are also the bearer token; new ones go in apikey alone
        h["Authorization"] = f"Bearer {key}"
    with urllib.request.urlopen(urllib.request.Request(url + path, data, h, method=method), timeout=60) as r:
        out = r.read(MOST_BYTES + 1)
    return out if raw else json.loads(out or b"null")


def due():
    return call("POST", "/rest/v1/rpc/club_coins_due", {"current_design": DESIGN})


def render(logo, work):
    """The pictures, by name, and any notes. The logo is somebody else's file, so it's read without our keys around."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("SUPABASE")}
    def run(script, *args):
        return subprocess.run([sys.executable, str(HERE / script), *map(str, args)], env=env, capture_output=True, text=True, timeout=600)
    shape = run("logo.py", logo, work / "h.npy")
    if shape.returncode:
        return None, ["couldn’t find a logo in this file"]
    notes = [n for n in shape.stdout.strip().split("; ") if n and n != "ok"]
    r = run("render.py", work / "h.npy", work / "c", "--metals", ",".join(METALS), "--px", RENDER, "--samples", 64)
    if r.returncode or not all((work / f"c-{m}.png").exists() for m in METALS):
        print(r.stderr[-1500:])
        return None, ["the coin couldn’t be made"]
    from PIL import Image
    out = {}
    for m in METALS:
        big = Image.open(work / f"c-{m}.png").convert("RGBA").crop((*CROP, CROP[0] + 768, CROP[1] + 768))
        for px in SIZES:
            f = work / f"{m}-{px}.webp"
            (big if px == 768 else big.resize((px, px), Image.LANCZOS)).save(f, quality=88, method=6)
            out[f.name] = f.read_bytes()
    return out, notes


def clear(folder):
    if folder:
        call("DELETE", "/storage/v1/object/club-coins", {"prefixes": [f"{folder}/{m}-{px}.webp" for m in METALS for px in SIZES]})


def one(row):
    club, path, old = row["club_id"], row["logo_path"], row["old_folder"]
    if path is None:   # the logo was taken down
        call("DELETE", f"/rest/v1/club_coins?club_id=eq.{int(club)}")
        clear(old)
        return "cleared"
    logo = call("GET", "/storage/v1/object/club-media/" + urllib.parse.quote(path), raw=True)
    with tempfile.TemporaryDirectory() as t:
        work = pathlib.Path(t)
        ext = pathlib.PurePosixPath(path).suffix.lower()
        file = work / ("logo" + (ext if re.fullmatch(r"\.[a-z]{3,4}", ext) else ""))
        file.write_bytes(logo)
        pictures, notes = render(file, work)
    folder = None
    if pictures:
        folder = f"{int(club)}/{hashlib.sha256(f'{path}|{DESIGN}|{os.urandom(8).hex()}'.encode()).hexdigest()[:16]}"
        for name, data in pictures.items():
            call("POST", f"/storage/v1/object/club-coins/{folder}/{name}", data, {"Content-Type": "image/webp", "Cache-Control": "max-age=31536000"})
    call("POST", "/rest/v1/club_coins?on_conflict=club_id",
         {"club_id": club, "logo_path": path, "design": DESIGN, "folder": folder, "notes": notes, "made_at": "now"},
         {"Prefer": "resolution=merge-duplicates"})
    clear(old)
    return "made" if folder else "no coin"


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--due", action="store_true"); p.add_argument("--minutes", type=int, default=30, help="start no more clubs after this long")
    a = p.parse_args()
    try:
        rows = due()
    except urllib.error.HTTPError as e:
        if e.code == 404:   # the database update isn't live yet
            print("Waiting for the database update."); rows = []
        else: raise
    if a.due:
        print(f"{len(rows)} waiting")
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a") as f: f.write(f"due={len(rows)}\n")
        return
    wrong, start = 0, time.monotonic()
    for row in rows:
        if time.monotonic() - start > a.minutes * 60:
            break   # the next run carries on
        try:
            print(f"club {row['club_id']}: {one(row)}", flush=True)
        except (urllib.error.URLError, TimeoutError, subprocess.TimeoutExpired) as e:   # the next run tries again
            wrong += 1
            print(f"club {row['club_id']}: {type(e).__name__} {getattr(e, 'code', '')}", flush=True)
    if wrong:
        sys.exit(1)


if __name__ == "__main__":
    main()

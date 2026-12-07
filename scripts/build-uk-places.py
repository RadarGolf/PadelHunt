"""Builds mobile/src/lib/uk-places.json, the town and city list behind place search in the app.

Data: GeoNames "cities5000" (places of 5,000+ people), licensed CC BY 4.0, https://www.geonames.org/.
The geonamescache Python package ships a copy, so no GeoNames download is needed:

  pip download geonamescache --no-deps -d /tmp/gnc && unzip -o /tmp/gnc/*.whl -d /tmp/gnc/x
  python3 scripts/build-uk-places.py /tmp/gnc/x/geonamescache/data/cities5000.json

Each row is [name, lat, lng, population in thousands, nation, near]. Nation is E, S, W or N.
"near" is the nearest much bigger city within 40 km (or ""), so "Newport" in Shropshire and Wales can be told apart.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NATIONS = {"ENG": "E", "SCT": "S", "WLS": "W", "NIR": "N"}

src = json.loads(Path(sys.argv[1]).read_text())
rows = []
for c in src.values():
    nation = NATIONS.get(c.get("admin1code", ""))
    if c["countrycode"] != "GB" or not nation:
        continue
    pop = max(5, round((c.get("population") or 0) / 1000))
    rows.append([c["name"], round(c["latitude"], 3), round(c["longitude"], 3), pop, nation])

def km(a, b):
    import math
    x = math.radians(b[2] - a[2]) * math.cos(math.radians((a[1] + b[1]) / 2))
    y = math.radians(b[1] - a[1])
    return math.hypot(x, y) * 6371


big = [r for r in rows if r[3] >= 100]
for r in rows:
    near = [(km(r, b), b[0]) for b in big if b[3] >= 2 * r[3] and b[0] != r[0]]
    near = [n for n in near if n[0] <= 40]
    r.append(min(near)[1] if near else "")

# Biggest first, so the first matches for a short search are the places people mean.
rows.sort(key=lambda r: (-r[3], r[0]))
out = ROOT / "mobile/src/lib/uk-places.json"
out.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + "\n")
print(f"{len(rows)} places -> {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB)")

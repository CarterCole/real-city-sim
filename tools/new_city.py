#!/usr/bin/env python3
"""Start a new city: write tools/cities/<id>.config.json.

    python3 tools/new_city.py denver --name Denver --state Colorado --state-abbr CO \
        --county "Denver County" --county-fips 08031 --place-fips 0820000 --cbsa 19740 \
        --lat 39.7526 --lon -105.0001 --founded 1858-11 --timezone America/Denver

lat/lon is the spot the town began (the first plat, the landing, the depot), not the centre
of today's city: the game starts there and the map is centred on it. The FIPS codes pick
the county weather record and name the census geographies. Then:

    python3 tools/build_city.py <id>     # fetch the map, weather, storms and prices
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("id", help="lower-case id used in file names and the ?city= link, e.g. denver")
ap.add_argument("--name", required=True)
ap.add_argument("--state", required=True)
ap.add_argument("--state-abbr", required=True)
ap.add_argument("--county", required=True, help='e.g. "Denver County"')
ap.add_argument("--county-fips", required=True, help="5 digits: state + county")
ap.add_argument("--place-fips", help="7 digits: state + place")
ap.add_argument("--cbsa", help="5-digit metro area code")
ap.add_argument("--lat", type=float, required=True)
ap.add_argument("--lon", type=float, required=True)
ap.add_argument("--founded", required=True, help="YYYY or YYYY-MM: the month the game starts")
ap.add_argument("--timezone", required=True, help="IANA name, e.g. America/Denver")
ap.add_argument("--size", type=int, default=128, help="tiles across (default 128)")
ap.add_argument("--tile-miles", type=float, default=0.5, help="miles per tile (default 0.5, a 64-mile map)")
ap.add_argument("--forest-bearing", type=float, default=0, help="compass bearing from the centre toward the wooded side (0 north, 90 east)")
ap.add_argument("--forest-share", type=float, default=0.3, help="share of the map under trees before settlement, 0 to 1")
ap.add_argument("--stream-word", default="", help='what locals call a small river, singular,plural: "Bayou,bayous" or "Creek,creeks" (default: Stream, rivers and creeks)')
ap.add_argument("--water-exclude", default="", help="comma-separated names of lakes that did not exist at founding (reservoirs)")
a = ap.parse_args()

errs = []
if not re.fullmatch(r"[a-z][a-z0-9_]*", a.id): errs.append("id must be lower-case letters, digits and underscores")
if not re.fullmatch(r"\d{5}", a.county_fips): errs.append("--county-fips is 5 digits, e.g. 08031")
if a.place_fips and not re.fullmatch(r"\d{7}", a.place_fips): errs.append("--place-fips is 7 digits, e.g. 0820000")
if not re.fullmatch(r"\d{4}(-\d{1,2})?", a.founded): errs.append("--founded is YYYY or YYYY-MM")
US_BOXES = {"the lower 48": (24, 50, -125, -66), "Alaska": (51, 72, -180, -129), "Hawaii": (18.5, 23, -161, -154)}
if not any(s < a.lat < n and w < a.lon < e for s, n, w, e in US_BOXES.values()): errs.append("lat/lon is outside the fifty states (the county, census and price lookups are American)")
out = ROOT / "tools" / "cities" / f"{a.id}.config.json"
if out.exists(): errs.append(f"{out.relative_to(ROOT)} already exists")
if errs:
    print(json.dumps(dict(ok=False, errors=errs), indent=1)); sys.exit(1)

y, _, m = a.founded.partition("-")
cfg = {
    "id": a.id, "name": a.name, "state": a.state, "state_abbr": a.state_abbr, "county": a.county,
    "county_fips": a.county_fips, "place_fips": a.place_fips, "cbsa": a.cbsa,
    "lat": a.lat, "lon": a.lon, "founded": {"year": int(y), "month": int(m or 1)},
    "grid": {"size": a.size, "tile_miles": a.tile_miles}, "timezone": a.timezone,
    "vegetation": {"note": "Stylised tree cover before settlement.", "forest_bearing_deg": a.forest_bearing, "forest_share": a.forest_share},
    "terms": dict(zip(("stream", "streams"), [w.strip() for w in a.stream_word.split(",")])) if "," in a.stream_word else {},
    "curated": f"{a.id}.curated.json",
    "water_exclude": [s.strip() for s in a.water_exclude.split(",") if s.strip()],
    "stream_min_tiles": 26,
}
out.write_text(json.dumps(cfg, indent=2) + "\n")
print(json.dumps(dict(ok=True, file=str(out.relative_to(ROOT)), map_miles=a.size * a.tile_miles, next=f"python3 tools/build_city.py {a.id}"), indent=1))

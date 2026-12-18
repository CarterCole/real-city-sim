#!/usr/bin/env python3
"""Build a city pack for the game from public data.

    python3 tools/build_city.py houston            # fetch (cached) + build
    python3 tools/build_city.py houston --offline  # rebuild from cache only
    python3 tools/build_city.py houston --ascii    # print the terrain map

Reads   tools/cities/<id>.config.json   (where the city is, how big the map is; tools/new_city.py writes it)
        tools/cities/<id>.curated.json  (history, projects, people; tools/curate.py writes it)
Writes  data/cities/<id>.json           (everything the game loads)

Every fetch is cached under tools/cache/<id>/ so a rebuild is offline and the
public servers are asked once. Standard library only.

Sources (all listed again inside the pack under "sources"):
  terrain    Open-Meteo Elevation API (Copernicus DEM GLO-90)
  water,     OpenStreetMap via the Overpass API (ODbL)
  roads, rail
  weather    Open-Meteo Historical Weather API (ERA5, 1940 on)
             NOAA nClimDiv county series (1895 on)
  storms     NOAA NHC HURDAT2 best tracks (Atlantic 1851 on; Northeast and Central Pacific 1949 on)
  prices     Federal Reserve Bank of Minneapolis CPI estimate (1800 on)
"""
import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "real-city-sim-builder/0.1 (city pack build script)"
MILES_PER_DEG_LAT = 69.05


def log(*a):
    print(*a, file=sys.stderr, flush=True)


class Cache:
    def __init__(self, city, offline):
        self.dir = ROOT / "tools" / "cache" / city
        self.dir.mkdir(parents=True, exist_ok=True)
        self.offline = offline

    def get(self, name, url, data=None, pause=1.0, tries=6):
        f = self.dir / name
        if f.exists() and f.stat().st_size > 0:
            return f.read_bytes()
        if self.offline:
            raise SystemExit(f"--offline but {f} is not cached; run once without --offline")
        last = None
        for n in range(tries):
            try:
                log(f"  fetch {name}")
                req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=180) as r:
                    body = r.read()
                f.write_bytes(body)
                time.sleep(pause)
                return body
            except Exception as e:  # network errors: wait and retry
                last = e
                wait = 65 if "429" in str(e) else 5 * (n + 1)  # 429: the per-minute allowance is spent
                log(f"    {type(e).__name__}: {e}; retry in {wait}s")
                time.sleep(wait)
        raise SystemExit(f"could not fetch {url}: {last}")


class Grid:
    """Square grid of tiles, north up. Tile (x, y): x east, y south."""

    def __init__(self, cfg):
        self.n = cfg["grid"]["size"]
        self.tile_mi = cfg["grid"]["tile_miles"]
        self.lat0, self.lon0 = cfg["lat"], cfg["lon"]
        self.mi_per_deg_lon = MILES_PER_DEG_LAT * math.cos(math.radians(self.lat0))
        half = self.n * self.tile_mi / 2
        self.north = self.lat0 + half / MILES_PER_DEG_LAT
        self.south = self.lat0 - half / MILES_PER_DEG_LAT
        self.west = self.lon0 - half / self.mi_per_deg_lon
        self.east = self.lon0 + half / self.mi_per_deg_lon

    def bbox(self):
        return f"{self.south:.5f},{self.west:.5f},{self.north:.5f},{self.east:.5f}"

    def to_xy(self, lat, lon):
        """Fractional tile coordinates of a point."""
        x = (lon - self.west) * self.mi_per_deg_lon / self.tile_mi
        y = (self.north - lat) * MILES_PER_DEG_LAT / self.tile_mi
        return x, y

    def center(self, x, y):
        lon = self.west + (x + 0.5) * self.tile_mi / self.mi_per_deg_lon
        lat = self.north - (y + 0.5) * self.tile_mi / MILES_PER_DEG_LAT
        return lat, lon

    def inside(self, x, y):
        return 0 <= x < self.n and 0 <= y < self.n

    def line_tiles(self, pts):
        """Tiles crossed by a polyline of (lat, lon)."""
        out = []
        prev = None
        for lat, lon in pts:
            cur = self.to_xy(lat, lon)
            if prev is not None:
                steps = int(max(abs(cur[0] - prev[0]), abs(cur[1] - prev[1])) * 3) + 1
                for s in range(steps + 1):
                    t = s / steps
                    x = int(math.floor(prev[0] + (cur[0] - prev[0]) * t))
                    y = int(math.floor(prev[1] + (cur[1] - prev[1]) * t))
                    if self.inside(x, y) and (not out or out[-1] != (x, y)):
                        out.append((x, y))
            prev = cur
        return out


# ---------------------------------------------------------------- terrain

def fetch_elevation(cfg, g, cache):
    """Elevation in metres on a half-resolution lattice, upsampled to tiles."""
    m = g.n // 2
    pts = []
    for j in range(m):
        for i in range(m):
            pts.append(g.center(i * 2 + 0.5, j * 2 + 0.5))
    vals = []
    for k in range(0, len(pts), 100):
        chunk = pts[k:k + 100]
        q = urllib.parse.urlencode({
            "latitude": ",".join(f"{p[0]:.5f}" for p in chunk),
            "longitude": ",".join(f"{p[1]:.5f}" for p in chunk),
        })
        body = cache.get(f"elev_{k:05d}.json", "https://api.open-meteo.com/v1/elevation?" + q, pause=6)
        vals += json.loads(body)["elevation"]
    elev = [0.0] * (g.n * g.n)
    for y in range(g.n):
        for x in range(g.n):
            fx, fy = (x - 0.5) / 2, (y - 0.5) / 2
            i0, j0 = max(0, min(m - 2, int(fx))), max(0, min(m - 2, int(fy)))
            tx, ty = min(1, max(0, fx - i0)), min(1, max(0, fy - j0))
            a, b = vals[j0 * m + i0], vals[j0 * m + i0 + 1]
            c, d = vals[(j0 + 1) * m + i0], vals[(j0 + 1) * m + i0 + 1]
            elev[y * g.n + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
    return elev, vals, m


def overpass(cache, name, g, body):
    q = f"[out:json][timeout:170][bbox:{g.bbox()}];{body}"
    raw = cache.get(name, "https://overpass-api.de/api/interpreter",
                    data=urllib.parse.urlencode({"data": q}).encode(), pause=3)
    return json.loads(raw)["elements"]


def geom(el):
    return [(p["lat"], p["lon"]) for p in el.get("geometry", []) if p]


LAKES = {}  # name -> tiles of named standing water drawn on the map ("-name" for the ones water_exclude dropped); --ascii prints it


def build_utilities(cfg, g, cache):
    """The real power plants, water works and sewage works on the map: the only sites a player may build on."""
    els = overpass(cache, "osm_utilities.json", g,
                   '(nwr["power"="plant"]["name"];nwr["man_made"~"^(water_works|wastewater_plant)$"];);out tags center;')
    out = {"power": [], "water": [], "sewage": []}
    seen = set()
    for el in els:
        t = el.get("tags", {})
        at = el if "lat" in el else el.get("center")
        if not at:
            continue
        kind = "power" if t.get("power") == "plant" else "water" if t.get("man_made") == "water_works" else "sewage"
        x, y = g.to_xy(at["lat"], at["lon"])
        x, y = int(x), int(y)
        if not (0 <= x < g.n and 0 <= y < g.n) or (kind, y * g.n + x) in seen:
            continue
        seen.add((kind, y * g.n + x))
        out[kind].append({"name": t.get("name", ""), "tile": y * g.n + x})
    return out


def build_water(cfg, g, cache, elev, lattice, m):
    n = g.n
    water = [0] * (n * n)  # 0 land, 1 open water (bay, lake), 2 stream/bayou
    # Open water from the DEM: the lattice reads 0 m over the sea and big lakes.
    for y in range(n):
        for x in range(n):
            if lattice[min(m - 1, y // 2) * m + min(m - 1, x // 2)] <= 0.0:
                water[y * n + x] = 1
    # Named lakes and reservoirs from OpenStreetMap (even-odd fill over all ring edges).
    els = overpass(cache, "osm_water.json", g,
                   '(way["natural"="water"]["name"];relation["natural"="water"]["name"];);out geom;')
    for el in els:
        rings = [geom(el)] if el["type"] == "way" else [geom(mb) for mb in el.get("members", []) if mb.get("geometry")]
        edges = []
        for r in rings:
            xy = [g.to_xy(*p) for p in r]
            edges += list(zip(xy, xy[1:]))
        if len(edges) < 3:
            continue
        xs = [e[0][0] for e in edges] + [e[1][0] for e in edges]
        ys = [e[0][1] for e in edges] + [e[1][1] for e in edges]
        if (max(xs) - min(xs)) * (max(ys) - min(ys)) < 2.0:
            continue  # smaller than a couple of tiles
        nm = el.get("tags", {}).get("name", "")
        if any(x.lower() in nm.lower() for x in cfg.get("water_exclude", [])):
            LAKES["-" + nm] = 0
            continue  # e.g. flood-control pools that are dry land most of the time
        for ty in range(max(0, int(min(ys))), min(n, int(max(ys)) + 1)):
            for tx in range(max(0, int(min(xs))), min(n, int(max(xs)) + 1)):
                px, py = tx + 0.5, ty + 0.5
                hit = False
                for (x1, y1), (x2, y2) in edges:
                    if (y1 > py) != (y2 > py) and px < x1 + (py - y1) * (x2 - x1) / (y2 - y1):
                        hit = not hit
                if hit:
                    water[ty * n + tx] = 1
                    LAKES[nm] = LAKES.get(nm, 0) + 1
    # Rivers and named streams (the bayous).
    els = overpass(cache, "osm_waterways.json", g,
                   '(way["waterway"="river"];way["waterway"="stream"]["name"];);out tags geom;')
    by_name = {}
    rivers = set()
    for el in els:
        name = el.get("tags", {}).get("name")
        if not name:
            continue
        by_name.setdefault(name, set()).update(g.line_tiles(geom(el)))
        if el["tags"].get("waterway") == "river":
            rivers.add(name)
    streams = {}
    min_tiles = cfg.get("stream_min_tiles", 26)
    for name, tiles in sorted(by_name.items(), key=lambda kv: -len(kv[1])):
        if len(tiles) < min_tiles or "Canal" in name:  # keep the rivers and the long bayous
            continue
        streams[name] = sorted(y * n + x for x, y in tiles)
        for x, y in tiles:
            if water[y * n + x] == 0:
                water[y * n + x] = 2
    return water, streams


def build_roads(cfg, g, cache):
    n = g.n
    els = overpass(cache, "osm_motorways.json", g, 'way["highway"="motorway"]["ref"];out tags geom;')
    routes = {}
    for el in els:
        tags = el.get("tags", {})
        tiles = g.line_tiles(geom(el))
        for ref in re.split(r"\s*;\s*", tags.get("ref", "")):
            if ref:
                r = routes.setdefault(ref, {"tiles": set(), "names": {}})
                r["tiles"].update(tiles)
                nm = tags.get("name")
                if nm:
                    r["names"][nm] = r["names"].get(nm, 0) + len(tiles)
    out = {}
    for ref, r in routes.items():
        if len(r["tiles"]) < 6:
            continue
        names = sorted(r["names"], key=lambda k: -r["names"][k])[:4]
        out[ref] = {"names": names, "miles": round(len(r["tiles"]) * g.tile_mi * 0.85, 1),
                    "tiles": sorted(y * n + x for x, y in r["tiles"])}
    els = overpass(cache, "osm_arterials.json", g,
                   'way["highway"~"^(trunk|primary)$"]["name"];out tags geom;')
    els += overpass(cache, "osm_secondary.json", g, 'way["highway"="secondary"]["name"];out tags geom;')
    art = {}
    for el in els:
        nm = el["tags"]["name"]
        art.setdefault(nm, set()).update(g.line_tiles(geom(el)))
    arterials = {nm: sorted(y * n + x for x, y in t) for nm, t in art.items() if len(t) >= 8}
    return out, arterials


def build_rail(cfg, g, cache):
    n = g.n
    els = overpass(cache, "osm_rail.json", g, 'way["railway"="rail"]["usage"~"^(main|branch)$"];out tags geom;')
    tiles = set()
    for el in els:
        if el.get("tags", {}).get("service"):
            continue
        tiles.update(g.line_tiles(geom(el)))
    # Split into corridors by compass octant from the centre, so a pack can date each one.
    c = n / 2
    octs = {}
    names = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"]
    for x, y in tiles:
        ang = math.degrees(math.atan2(y + 0.5 - c, x + 0.5 - c)) % 360
        octs.setdefault(names[int((ang + 22.5) // 45) % 8], []).append(y * n + x)
    lr = set()
    for el in overpass(cache, "osm_lightrail.json", g, 'way["railway"~"^(light_rail|tram)$"];out tags geom;'):
        lr.update(g.line_tiles(geom(el)))
    return {k: sorted(v) for k, v in octs.items()}, sorted(y * n + x for x, y in lr)


def build_places(cfg, g, cache):
    els = overpass(cache, "osm_places.json", g, 'node["place"~"^(city|town|suburb|village)$"]["name"];out;')
    out = []
    for el in els:
        x, y = g.to_xy(el["lat"], el["lon"])
        if g.inside(int(x), int(y)):
            t = el["tags"]
            pop = t.get("population", "")
            out.append({"name": t["name"], "kind": t["place"], "x": int(x), "y": int(y),
                        "population": int(pop) if pop.isdigit() else None})
    rank = {"city": 0, "town": 1, "suburb": 2, "village": 3}
    out.sort(key=lambda p: (rank[p["kind"]], -(p["population"] or 0)))
    return out[:90]


def build_vegetation(cfg, g, elev, water):
    """Stylised tree cover: a value-noise field tilted toward the pack's forest bearing."""
    n = g.n
    v = cfg.get("vegetation", {})
    bearing = math.radians(v.get("forest_bearing_deg", 0))
    dx, dy = math.sin(bearing), -math.cos(bearing)
    share = v.get("forest_share", 0.4)

    def h(i, j):
        k = (i * 374761393 + j * 668265263) & 0xFFFFFFFF
        k = ((k ^ (k >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((k ^ (k >> 16)) & 0xFFFF) / 65535

    def noise(x, y, s):
        x, y = x / s, y / s
        i, j = int(math.floor(x)), int(math.floor(y))
        fx, fy = x - i, y - j
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        return (h(i, j) * (1 - fx) + h(i + 1, j) * fx) * (1 - fy) + (h(i, j + 1) * (1 - fx) + h(i + 1, j + 1) * fx) * fy

    out = [0] * (n * n)  # 0 prairie, 1 woods, 2 marsh
    for y in range(n):
        for x in range(n):
            if water[y * n + x] == 1:
                continue
            lean = ((x - n / 2) * dx + (y - n / 2) * dy) / (n / 2)
            f = 0.55 * noise(x, y, 9) + 0.25 * noise(x, y, 3.1) + 0.35 * lean + 0.25
            near_water = any(
                g.inside(x + ox, y + oy) and water[(y + oy) * n + x + ox] == 1
                for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if elev[y * n + x] < 1.5 and near_water:
                out[y * n + x] = 2
            elif f > 1 - share or (water[y * n + x] == 2 and noise(x, y, 2) > 0.3):
                out[y * n + x] = 1
    return out


# ---------------------------------------------------------------- weather

def build_weather(cfg, cache, first_year, last_year):
    """Monthly record per year: [rain_in, wettest_day_in, wettest_3day_in, mean_high_F, lowest_F, peak_gust_mph].
    1940 on: ERA5 daily reanalysis. 1895-1939: NOAA county monthly series (no daily extremes).
    Earlier: none (the game samples the 1895+ normals and says so)."""
    months = {}
    src = {}
    for y0 in range(1940, last_year + 1, 10):
        y1 = min(y0 + 9, last_year)
        q = urllib.parse.urlencode({
            "latitude": cfg["lat"], "longitude": cfg["lon"],
            "start_date": f"{y0}-01-01", "end_date": min(f"{y1}-12-31", time.strftime("%Y-%m-%d", time.gmtime(time.time() - 8 * 86400))),
            "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min,wind_gusts_10m_max",
            "timezone": cfg.get("timezone", "UTC"),
            "precipitation_unit": "inch", "temperature_unit": "fahrenheit", "wind_speed_unit": "mph",
        })
        d = json.loads(cache.get(f"era5_{y0}.json", "https://archive-api.open-meteo.com/v1/archive?" + q, pause=2))["daily"]
        t = d["time"]
        pr, hi, lo, gu = d["precipitation_sum"], d["temperature_2m_max"], d["temperature_2m_min"], d["wind_gusts_10m_max"]
        for i, day in enumerate(t):
            if pr[i] is None or hi[i] is None:
                continue
            key = day[:7]
            m = months.setdefault(key, {"p": [], "hi": [], "lo": [], "g": []})
            m["p"].append(pr[i]); m["hi"].append(hi[i]); m["lo"].append(lo[i]); m["g"].append(gu[i] or 0)
    out = {}
    for key, m in months.items():
        if len(m["p"]) < 25:
            continue
        p = m["p"]
        three = max(sum(p[i:i + 3]) for i in range(max(1, len(p) - 2)))
        out[key] = [round(sum(p), 2), round(max(p), 2), round(three, 2),
                    round(sum(m["hi"]) / len(m["hi"]), 1), round(min(m["lo"]), 1), round(max(m["g"]), 0)]
        src[key] = "era5"
    # NOAA nClimDiv county files: one line per county-year, 12 monthly values.
    listing = cache.get("nclimdiv_index.html", "https://www.ncei.noaa.gov/pub/data/cirs/climdiv/").decode("latin1")
    state_noaa = NOAA_STATE.get(cfg["county_fips"][:2])
    county = cfg["county_fips"][2:]
    series = {}
    for elem in ("pcpncy", "tmaxcy", "tmincy"):
        mt = sorted(set(re.findall(rf"climdiv-{elem}-v[0-9.]+-\d+", listing)))
        if not mt or not state_noaa:
            continue
        raw = cache.get(f"nclimdiv_{elem}.txt", f"https://www.ncei.noaa.gov/pub/data/cirs/climdiv/{mt[-1]}").decode("latin1")
        want = state_noaa + county
        for line in raw.splitlines():
            if line[:5] == want:
                yr = int(line[7:11])
                series.setdefault(elem, {})[yr] = [float(v) for v in line[11:].split()]
    for yr, vals in series.get("pcpncy", {}).items():
        for mi in range(12):
            key = f"{yr}-{mi + 1:02d}"
            if key in out or yr < first_year or vals[mi] < -9:
                continue
            hi = series.get("tmaxcy", {}).get(yr, [None] * 12)[mi]
            lo = series.get("tmincy", {}).get(yr, [None] * 12)[mi]
            if hi is None or hi < -90:
                continue
            # county mean monthly low, not the coldest night: flagged by source "nclimdiv"
            out[key] = [round(vals[mi], 2), None, None, round(hi, 1), round(lo, 1) if lo is not None else None, None]
            src[key] = "nclimdiv"
    return out, src


NOAA_STATE = {  # FIPS state -> NOAA climate division state code
    "01": "01", "04": "02", "05": "03", "06": "04", "08": "05", "09": "06", "10": "07", "12": "08", "13": "09",
    "16": "10", "17": "11", "18": "12", "19": "13", "20": "14", "21": "15", "22": "16", "23": "17", "24": "18",
    "25": "19", "26": "20", "27": "21", "28": "22", "29": "23", "30": "24", "31": "25", "32": "26", "33": "27",
    "34": "28", "35": "29", "36": "30", "37": "31", "38": "32", "39": "33", "40": "34", "41": "35", "42": "36",
    "44": "37", "45": "38", "46": "39", "47": "40", "48": "41", "49": "42", "50": "43", "51": "44", "53": "45",
    "54": "46", "55": "47", "56": "48",
    "02": "50",  # Alaska: borough series from 1925. Hawaii (15) has no county series: its record starts with ERA5 in 1940.
}


def _latest_hurdat(idx, basin):
    """Newest best-track file for a basin in NHC's listing: 'atl' (hurdat2-1851-YYYY-date.txt) or 'nepac'."""
    pat = r"hurdat2-1851-(\d{4})-(\d{6,8})[a-z]?\.txt" if basin == "atl" else r"hurdat2-nepac-1949-(\d{4})-(\d{6,8})[a-z]?\.txt"
    best = None
    for mt in re.finditer(pat, idx):
        d = mt.group(2)  # mmddyy or mmddyyyy
        key = (int(mt.group(1)), int(d[4:]) % 100, int(d[:2]), int(d[2:4]))
        if not best or key > best[0]:
            best = (key, mt.group(0))
    return best[1] if best else None


def build_storms(cfg, cache, first_year):
    """Tropical cyclones whose best track passed within 150 statute miles.
    Atlantic tracks for every city; the Northeast and Central Pacific file as well for a city
    west of 100 degrees (Hawaii, and the remnants that reach California and Arizona)."""
    idx = cache.get("hurdat_index.html", "https://www.nhc.noaa.gov/data/hurdat/").decode("latin1")
    files = [(_latest_hurdat(idx, "atl"), "hurdat2.txt")]
    if cfg["lon"] < -100:
        files.append((_latest_hurdat(idx, "nepac"), "hurdat2_nepac.txt"))
    lat0, lon0 = cfg["lat"], cfg["lon"]
    kx = MILES_PER_DEG_LAT * math.cos(math.radians(lat0))
    storms = []
    used = []
    for fname, cached in files:
        if not fname:
            continue
        used.append(fname)
        raw = cache.get(cached, "https://www.nhc.noaa.gov/data/hurdat/" + fname).decode("latin1")
        cur = None
        for line in raw.splitlines() + ["END,,"]:
            f = [s.strip() for s in line.split(",")]
            if len(f) < 6:  # header row or sentinel
                if cur and cur["best"]:
                    storms.append(cur)
                cur = {"id": f[0], "name": f[1].title() if len(f) > 1 else "", "best": None, "peak_kt": 0} if f[0] != "END" else None
                continue
            if cur is None:
                continue
            lat = float(f[4][:-1]) * (1 if f[4][-1] == "N" else -1)
            lon = float(f[5][:-1]) * (-1 if f[5][-1] == "W" else 1)
            wind = int(f[6]) if f[6].lstrip("-").isdigit() else 0
            dlon = (lon - lon0 + 180) % 360 - 180  # tracks near the date line
            dist = math.hypot((lat - lat0) * MILES_PER_DEG_LAT, dlon * kx)
            if dist <= 150 and wind >= 34:
                # strongest wind felt, discounting for distance from the centre
                score = wind * max(0.25, 1 - dist / 170)
                if not cur["best"] or score > cur["best"]["score"]:
                    cur["best"] = {"score": score, "date": f[0], "dist": dist, "wind": wind, "landfall": f[2] == "L"}
            cur["peak_kt"] = max(cur["peak_kt"], wind)
    out = []
    for s in storms:
        b = s["best"]
        yr = int(b["date"][:4])
        if yr < first_year:
            continue
        w = b["wind"]
        cat = 5 if w >= 137 else 4 if w >= 113 else 3 if w >= 96 else 2 if w >= 83 else 1 if w >= 64 else 0
        out.append({"id": s["id"], "name": None if s["name"] == "Unnamed" else s["name"], "year": yr,
                    "month": int(b["date"][4:6]), "day": int(b["date"][6:8]),
                    "wind_kt": w, "category": cat, "miles_away": round(b["dist"]),
                    "felt_kt": round(b["score"])})
    out.sort(key=lambda s: (s["year"], s["month"], s["day"]))
    return out, ", ".join(used)


def build_cpi(cache):
    """Annual CPI, 1967 = 100, 1800 on (Minneapolis Fed's spliced historical series)."""
    html = cache.get("cpi_1800.html",
                     "https://www.minneapolisfed.org/about-us/monetary-policy/inflation-calculator/consumer-price-index-1800-").decode("utf8", "ignore")
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html))
    rows = re.findall(r"\b(1[89]\d\d|20\d\d)\s+([\d.]+)\s+(?:-?[\d.]+%|NA)", text)
    cpi = {}
    for y, v in rows:
        cpi.setdefault(int(y), float(v))
    if len(cpi) < 200:
        raise SystemExit("CPI table did not parse; the page layout may have changed")
    return cpi


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("city")
    ap.add_argument("--offline", action="store_true", help="use only cached downloads")
    ap.add_argument("--ascii", action="store_true", help="print the terrain map and exit")
    a = ap.parse_args()

    cfg = json.loads((ROOT / "tools" / "cities" / f"{a.city}.config.json").read_text())
    cache = Cache(a.city, a.offline)
    g = Grid(cfg)
    n = g.n
    this_year = time.gmtime().tm_year

    log("terrain"); elev, lattice, m = fetch_elevation(cfg, g, cache)
    log("water"); water, streams = build_water(cfg, g, cache, elev, lattice, m)
    log("roads"); routes, arterials = build_roads(cfg, g, cache)
    log("rail"); rail, light_rail = build_rail(cfg, g, cache)
    log("places"); places = build_places(cfg, g, cache)
    log("plants and works"); utilities = build_utilities(cfg, g, cache)
    veg = build_vegetation(cfg, g, elev, water)

    if a.ascii:
        fw = {i for r in routes.values() for i in r["tiles"]}
        for y in range(0, n, 2):
            print("".join("~" if water[y * n + x] == 1 else "s" if water[y * n + x] == 2 else
                          "#" if (y * n + x) in fw else "^" if veg[y * n + x] == 1 else "." for x in range(n)))
        kept = sorted(((t, nm) for nm, t in LAKES.items() if t), reverse=True)
        print("named standing water (tiles): " + ("; ".join(f"{nm} {t}" for t, nm in kept) or "none"))
        print("left out by water_exclude: " + ("; ".join(sorted(nm[1:] for nm in LAKES if nm.startswith("-"))) or "none"))
        print("Lakes and reservoirs newer than the founding belong in water_exclude in the config (any part of the name, any case).")
        return

    log("weather"); weather, wsrc = build_weather(cfg, cache, cfg["founded"]["year"], this_year)
    log("storms"); storms, hurdat_file = build_storms(cfg, cache, cfg["founded"]["year"])
    log("prices"); cpi = build_cpi(cache)

    curated_path = ROOT / "tools" / "cities" / cfg.get("curated", f"{a.city}.curated.json")
    curated = json.loads(curated_path.read_text()) if curated_path.exists() else {}

    # weather packed as year -> 12 rows, plus which source each year came from
    wyears = {}
    for key, row in weather.items():
        y, mo = int(key[:4]), int(key[5:7])
        wyears.setdefault(y, [None] * 12)[mo - 1] = row
    wsource = {}
    for key, s in wsrc.items():
        wsource[int(key[:4])] = s

    pack = {
        "format": 1,
        "id": cfg["id"], "name": cfg["name"], "state": cfg["state"], "state_abbr": cfg["state_abbr"],
        "county": cfg["county"], "fips": {"county": cfg["county_fips"], "place": cfg.get("place_fips"), "cbsa": cfg.get("cbsa")},
        "lat": cfg["lat"], "lon": cfg["lon"], "founded": cfg["founded"],
        "terms": cfg.get("terms", {}),  # local words: {"stream": "Bayou", "streams": "bayous"}
        "built": time.strftime("%Y-%m-%d"),
        "grid": {
            "size": n, "tile_miles": g.tile_mi,
            "bounds": {"north": round(g.north, 5), "south": round(g.south, 5), "west": round(g.west, 5), "east": round(g.east, 5)},
            "elev_ft": [round(e * 3.28084) for e in elev],
            "water": "".join(str(w) for w in water),
            "veg": "".join(str(v) for v in veg),
        },
        "streams": streams,
        "routes": routes,
        "arterials": arterials,
        "rail": rail,
        "utilities": utilities,
        "light_rail": light_rail,
        "places": places,
        "weather": {"columns": ["rain_in", "wettest_day_in", "wettest_3day_in", "mean_high_F", "low_F", "peak_gust_mph"],
                    "note": "low_F is the coldest night from 1940 (ERA5) and the county's mean monthly low before that (nClimDiv).",
                    "source_by_year": wsource, "years": wyears},
        "storms": storms,
        "cpi": {"base": "1967=100", "years": cpi},
        "sources": [
            {"what": "Elevation", "name": "Open-Meteo Elevation API (Copernicus DEM GLO-90)", "url": "https://open-meteo.com/en/docs/elevation-api", "licence": "CC BY 4.0"},
            {"what": "Water, freeway and rail alignments, place names", "name": "OpenStreetMap contributors, via the Overpass API", "url": "https://www.openstreetmap.org/copyright", "licence": "ODbL 1.0"},
            {"what": "Daily weather 1940 on, summed by month", "name": "Open-Meteo Historical Weather API (ECMWF ERA5 reanalysis)", "url": "https://open-meteo.com/en/docs/historical-weather-api", "licence": "CC BY 4.0"},
            {"what": "Monthly county rain and temperature, 1895-1939", "name": "NOAA NCEI nClimDiv county series", "url": "https://www.ncei.noaa.gov/pub/data/cirs/climdiv/", "licence": "Public domain (U.S. Government work)"},
            {"what": "Tropical cyclone best tracks, Atlantic 1851 on" + (" and Pacific 1949 on" if "nepac" in hurdat_file else ""), "name": f"NOAA National Hurricane Center HURDAT2 ({hurdat_file})", "url": "https://www.nhc.noaa.gov/data/#hurdat", "licence": "Public domain (U.S. Government work)"},
            {"what": "Consumer prices, 1800 on", "name": "Federal Reserve Bank of Minneapolis, Consumer Price Index 1800-", "url": "https://www.minneapolisfed.org/about-us/monetary-policy/inflation-calculator/consumer-price-index-1800-", "licence": "Public"},
        ],
    }
    pack.update(curated)
    pack["sources"] = pack["sources"] + curated.get("extra_sources", [])
    pack.pop("extra_sources", None)

    out = ROOT / "data" / "cities" / f"{a.city}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(pack, separators=(",", ":")))
    # the start screen's list of cities
    if shutil.which("node"):
        subprocess.run(["node", str(ROOT / "tools" / "city_index.mjs")], check=True, stdout=subprocess.DEVNULL)
    else:
        print("node is not on PATH: run `node tools/city_index.mjs` to list this city on the start screen", file=sys.stderr)
    land = sum(1 for w in water if w != 1)
    print(json.dumps({
        "ok": True, "pack": str(out.relative_to(ROOT)), "bytes": out.stat().st_size,
        "tiles": n * n, "land_tiles": land, "streams": len(streams), "routes": {k: v["miles"] for k, v in routes.items()},
        "rail_corridors": {k: len(v) for k, v in rail.items()}, "places": len(places),
        "weather_years": [min(wyears), max(wyears)] if wyears else None, "storms": len(storms),
        "cpi_years": [min(cpi), max(cpi)], "curated_keys": sorted(curated.keys()),
    }, indent=1))


if __name__ == "__main__":
    main()

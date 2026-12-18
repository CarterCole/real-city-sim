#!/usr/bin/env python3
"""Turn a city's research files into the game layer of its pack. Works for any city.

    python3 tools/curate.py <id>            # writes tools/cities/<id>.curated.json
    python3 tools/curate.py <id> --draft    # writes a first tools/cities/<id>.design.py from the research
    python3 tools/build_city.py <id> --offline   # then rebuild the pack

Reads   research/<id>_{history,projects,demographics,businesses}.json   the sourced facts (whichever exist)
        tools/cities/<id>.config.json                                    where and when the city is
        tools/cities/<id>.design.py                                      the game's decisions about the facts (optional)

A city with only a history file and no design file already builds and plays: it gets the
real population curve and its dated events. Projects, decisions and effects come from the
design file. Its names, all optional:

  BENCH           dict(seed=[[year, pop], ...], early="county_population", late="metro_population",
                  blend=(1940, 1990), note="..."), or dict(points=[[year, pop], ...]) to give the curve outright
  GOAL            sentence with {peak_year} {peak_pct} {late_pop} {late_year} {name}
  START           dict(funds=, pop=, text=)
  P               {research project id: dict(year=, routes=/rail=/streams=/site=..., boost=, months=, needs=, gives=, ...)}
  NAME, KIND_FIX  shorter names; research kinds mapped to game kinds
  D               {research event id: [option, option, ...]}  first option is what the real city chose
  FX              {research event id: effects}  things that happen whatever the player does
  MOVE, BIG       {event id: (year, month)}; ids that get a banner
  SKIP_IF         {event id: technology or flag}  decision not offered once the player has it
  EXTRA_EVENTS    whole events written for the game (alternate history)
  REAL_ADOPTION   {technology id: year the real city got it}
  HOME_DENSITY    optional [[year, multiplier], ...]: how much more densely this city's blocks fill than the game's ordinary block
  FLAG_NAMES      {flag: "Needs ..."} wording for locked projects
  HIGHWAY_ROUTES  OpenStreetMap refs of the radial highways the state paves
  BUSINESS_FLAGS  {business category: flag it waits for}
  SOURCES         Almanac entries; {n_pages} is filled in
  DEMOGRAPHICS_NOTE

The full field reference is .claude/skills/add-city/references/design-file.md.
"""
import argparse
import json
import math
import re
import runpy
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FUNDING_NOTE = {
    "railroad": "Railroads were private companies helped by state land grants and local bond subscriptions; your share is the local subsidy.",
    "freeway": "Your share is the local one: right-of-way and matching money. State and federal highway funds carried the rest.",
    "tollway": "Toll revenue bonds carry most of it; your share is the public backing.",
}
FACTS = [("foreign_born_pct", "Born abroad", "pct"), ("median_age", "Median age", "num"), ("household_size", "People per household", "num"),
         ("median_household_income_usd", "Median household income", "usd"), ("poverty_pct", "In poverty", "pct"), ("bachelors_pct", "Adults with a degree", "pct"),
         ("housing_units", "Housing units", "num"), ("homeownership_pct", "Homes owner-occupied", "pct"), ("median_home_value_usd", "Median home value", "usd"),
         ("median_gross_rent_usd", "Median rent", "usd"), ("mean_commute_minutes", "Mean commute, minutes", "num"), ("vehicles_registered", "Vehicles registered", "num")]
# First guesses for --draft, by research kind: (game kind, months, boost, needs.techs, sprite)
DRAFT = {
    "railroad": ("railroad", 24, 0.005, ["railroad"], None), "port": ("port", 36, 0.004, [], "port"), "streetcar": ("transit", 24, 0.001, ["horsecar"], None),
    "freeway": ("freeway", 60, 0.004, ["freeways"], None), "tollway": ("tollway", 36, 0.002, ["tollways"], None), "bridge": ("bridge", 36, 0.001, ["freeways"], "bridge"),
    "tunnel": ("bridge", 36, 0.001, ["highways"], "bridge"), "airport": ("airport", 24, 0.003, ["airport"], "airport"), "flood": ("flood", 60, 0.001, ["flood_control"], "reservoir"),
    "water": ("water", 36, 0.002, ["waterworks"], "dam"), "landmark": ("landmark", 24, 0.0005, [], "hall"), "institution": ("institution", 24, 0.002, [], "campus"),
    "industry": ("industry", 24, 0.004, [], "mill"), "transit": ("transit", 48, 0.001, ["light_rail"], None), "stadium": ("stadium", 30, 0.001, [], "stadium"),
}


# Sentences written to whoever reads the research file, not to the player.
RESEARCH_NOTE = re.compile(r"Wikipedia|local_from|local_until|founded_year|_year\b|not (?:been )?(?:found|confirmed|sourced|verified|read)|general knowledge|left out of the game|"
                           r"search (?:summar|result|extract)|infobox|sources? (?:disagree|conflict|say|give|state|read)|in the (?:pages?|passages?|sources?) read|"
                           r"used here|[a-z]+_[a-z]+|the brief\b|the importer|unsourced|unverified|\bnull\b", re.I)
ABBREV = re.compile(r"(?:\b(?:St|Co|Mt|Ft|Mr|Mrs|Dr|Jr|Sr|Inc|Corp|Bros|Ave|No|Gen|Col|Capt|Gov|Rev|Sen|Rep|vs|ca)|\b[A-Z])\.$")


def tidy(text):
    """The same text without the researcher's notes to us."""
    parts = []
    for piece in re.split(r"(?<=[.!?])\s+(?=[A-Z\"'(“])", (text or "").strip()):
        if parts and ABBREV.search(parts[-1]):
            parts[-1] += " " + piece
        else:
            parts.append(piece)
    return " ".join(filter(None, map(_without_notes, parts)))


def _without_notes(sentence):
    """A note tacked on after a semicolon goes by itself; a sentence that opens with one goes whole."""
    if not RESEARCH_NOTE.search(sentence):
        return sentence
    clauses = sentence.split("; ")
    if RESEARCH_NOTE.search(clauses[0]):
        return ""
    return "; ".join(c for c in clauses if not RESEARCH_NOTE.search(c)).rstrip(".;") + "."


def die(msg):
    print(json.dumps(dict(ok=False, error=msg), indent=1))
    sys.exit(1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("city")
    ap.add_argument("--draft", action="store_true", help="write a first design file from the research and stop (never overwrites one)")
    a = ap.parse_args()
    cid = a.city
    cfg_path = ROOT / "tools" / "cities" / f"{cid}.config.json"
    if not cfg_path.exists():
        die(f"no {cfg_path.relative_to(ROOT)}: run python3 tools/new_city.py {cid} ... first")
    cfg = json.loads(cfg_path.read_text())
    name, founded = cfg["name"], cfg["founded"]["year"]

    def load(kind):
        f = ROOT / "research" / f"{cid}_{kind}.json"
        return json.loads(f.read_text()) if f.exists() else None

    hist, proj, demo, biz = load("history"), load("projects"), load("demographics"), load("businesses")
    design_path = ROOT / "tools" / "cities" / f"{cid}.design.py"
    if a.draft:
        return draft(cid, cfg, hist, proj, design_path)
    G = runpy.run_path(str(design_path)) if design_path.exists() else {}
    S = (hist or {}).get("series", {})
    warnings = []

    # ------------------------------------------------------------------ benchmark
    B = G.get("BENCH", {})
    start = G.get("START") or dict(funds=6000, pop=12, text=f"{founded}. {name} is a handful of people and a plan.")
    late_series = {}
    if B.get("points"):
        bench = sorted([list(p) for p in B["points"]])
    else:
        early_name, late_name = B.get("early", "county_population"), B.get("late", "metro_population")
        if early_name not in S:
            die(f"no population curve: research/{cid}_history.json needs series.{early_name} as [[year, people, source], ...] "
                f"(it has: {', '.join(S) or 'no series'}), or give BENCH = dict(points=[[year, people], ...]) in {design_path.relative_to(ROOT)}")
        early = {y: v for y, v, *_ in S[early_name] if v}
        late_series = {y: v for y, v, *_ in S.get(late_name, []) if v}
        y0, y1 = B.get("blend", (1940, 1990))
        seed = B.get("seed")
        if seed is None:  # the town on the day the game starts, if the first census came later
            t0 = founded + (cfg["founded"].get("month", 1) - 0.5) / 12
            seed = [[round(t0, 2), start["pop"]]] if min(early) > t0 else []
        bench = [list(p) for p in seed]
        for y in sorted(early):
            w = 0 if y <= y0 else 1 if y >= y1 else (y - y0) / (y1 - y0)
            m = late_series.get(y)
            bench.append([y, round(early[y] * (1 - w) + (m if m else early[y]) * w)])
        last_census = max([y for y in early if y % 10 == 0] or [max(early)])
        for y in sorted(late_series):  # yearly estimates since the last census come from the later series
            if y > last_census and y not in early:
                bench.append([y, late_series[y]])
        bench.sort()
    if len(bench) < 2:
        die("the population curve needs at least two points")

    def bench_at(y):
        for (ya, pa), (yb, pb) in zip(bench, bench[1:]):
            if ya <= y <= yb:
                return math.exp(math.log(pa) + (math.log(pb) - math.log(pa)) * (y - ya) / (yb - ya))
        return bench[-1][1] if y > bench[-1][0] else bench[0][1]

    pci = S.get("per_capita_income_vs_us") or []
    income_index = [[founded, 1.0], [1940, 1.0]] + [[r["year"], round(r["ratio_pct"] / 100, 3)] for r in pci] if pci else [[founded, 1.0], [bench[-1][0], 1.0]]
    peak = max(pci, key=lambda r: r["ratio_pct"]) if pci else None
    late_year = max(late_series) if late_series else bench[-1][0]
    late_pop = late_series[late_year] if late_series else bench[-1][1]
    if G.get("GOAL") and not peak:
        warnings.append("GOAL is not used: it needs series.per_capita_income_vs_us in the history file (for {peak_year} and {peak_pct})")
    if G.get("GOAL") and peak:
        goal = G["GOAL"].format(peak_year=peak["year"], peak_pct=peak["ratio_pct"], late_pop=late_pop, late_year=late_year, name=name)
    else:
        goal = f"Real {name}'s largest size on this map is {late_pop:,} people in {late_year}. Match it and you have kept pace with history. Pass it and you have built a {name} that never was."

    # ------------------------------------------------------------------ projects
    P, NAME, KIND_FIX = G.get("P", {}), G.get("NAME", {}), {"streetcar": "transit", "tunnel": "bridge", **G.get("KIND_FIX", {})}
    by_id = {p["id"]: p for p in (proj or {}).get("projects", [])}
    out_projects = []
    for pid, g in P.items():
        g = dict(g)
        r = by_id.get(pid)
        if r is None:
            if not g.get("name") or not g.get("kind"):
                die(f"design project '{pid}' is not in research/{cid}_projects.json; fix the id, or give it name=, kind= and why= to write it for the game")
            r = dict(name=g["name"], kind=g["kind"], why_it_mattered=g.pop("why", ""), sources=g.pop("sources", []), confidence="game")
        kind = g.pop("kind", None) or KIND_FIX.get(r["kind"], r["kind"])
        cost, cy = r.get("cost_nominal_usd"), r.get("cost_year")
        note = (r.get("cost_note") or "").strip()
        first = tidy(re.split(r"(?<=[.;])\s", note)[0]) if note else ""
        if re.search(r"field|null|confidence|unverified|not found", first, re.I):
            first = ""  # a note to the researcher, not to the player
        # year=None means the real city never built it: the player still can
        year = g.pop("year") if "year" in g else (r.get("first_open_year") or r.get("completed_year"))
        if g.pop("gate", False):  # arrives once the city is about as big as the real one was shortly before
            g.setdefault("needs", {})["pop"] = int(round(0.92 * bench_at(year - g.get("months", 24) / 12), -3))
        p = dict(id=pid, name=g.pop("name", None) or NAME.get(pid) or re.sub(r"\s*(\(| / ).*$", "", r["name"]).strip(), kind=kind, year=year,
                 build_months=g.pop("months", 24), why=tidy(r.get("why_it_mattered", "")), sources=r.get("sources", [])[:4],
                 confidence=r.get("confidence"))
        if cost and "cost_ipc" not in g:
            p["cost"], p["cost_year"] = cost, cy or r.get("first_open_year")
            p["real_note"] = f"Recorded cost: ${cost:,.0f} ({p['cost_year']}). {first}".rstrip()[:330]
        elif "cost_ipc" in g:
            p["real_note"] = "No cost was found on record; the price here is a game estimate."
        else:
            p["real_note"] = ("No total cost was found on record; priced per mile at the going rate. " + FUNDING_NOTE.get(kind, ""))[:330]
        if r.get("first_open_year") and r.get("completed_year") and r["completed_year"] != r["first_open_year"]:
            p["real_note"] += f" Built {r['first_open_year']}–{r['completed_year']}."
        g.setdefault("needs", {})
        p.update(g)
        out_projects.append(p)
    out_projects.sort(key=lambda p: (p["year"] or 9999))
    if by_id and len(by_id) > len(P):
        warnings.append(f"{len(by_id) - len([k for k in P if k in by_id])} researched projects are not in the game (no entry in P)")

    # ------------------------------------------------------------------ events
    D, FX, MOVE, BIG, SKIP_IF = G.get("D", {}), G.get("FX", {}), G.get("MOVE", {}), G.get("BIG", set()), G.get("SKIP_IF", {})
    events, notes = [], {}
    hist_ids = {e["id"] for e in (hist or {}).get("events", [])}
    for table, what in ((D, "D"), (FX, "FX"), (MOVE, "MOVE"), (SKIP_IF, "SKIP_IF")):
        for k in table:
            if k not in hist_ids:
                die(f"{what} names event '{k}', which is not in research/{cid}_history.json")
    undesigned = 0
    for e in (hist or {}).get("events", []):
        y, m = MOVE.get(e["id"], (e["year"], e.get("month")))
        ev = dict(id=e["id"], year=y, month=m, title=e["title"], text=tidy(e["summary"]), category=e["category"], sources=e.get("sources", [])[:3], kind="real")
        rn = e.get("real_numbers") or {}
        bits = []
        if rn.get("rain_inches"): bits.append(f"up to {rn['rain_inches']} in. of rain")
        if rn.get("homes_flooded"): bits.append(f"{rn['homes_flooded']:,} homes flooded")
        if rn.get("deaths"): bits.append(f"{rn['deaths']:,} deaths")
        if rn.get("damage_nominal_usd"): bits.append(f"${rn['damage_nominal_usd'] / 1e9:.1f} billion in damage" if rn["damage_nominal_usd"] >= 1e9 else f"${rn['damage_nominal_usd'] / 1e6:.1f} million in damage")
        if bits and m and e["category"] in ("flood", "weather", "disaster"):
            notes[f"{y}-{m}"] = ", ".join(bits) + "."
        if e["id"] in FX:
            ev["effects"], ev["kind"] = FX[e["id"]], "world"
        if e["id"] in BIG: ev["big"] = True
        dc = e.get("decision")
        if dc and e["id"] in D:
            labels = [dc["historical_choice"]] + dc["alternatives"]
            opts = []
            if len(D[e["id"]]) != len(labels):
                warnings.append(f"D[{e['id']!r}] has {len(D[e['id']])} options but the research gives {len(labels)} (the real choice, then each alternative); the extra ones are dropped")
            for k, (lab, o) in enumerate(zip(labels, D[e["id"]])):
                lab = o.get("label") or re.split(r"(?<=[a-z0-9\)])[.;]\s", lab)[0].rstrip(".")
                opt = dict(label=lab if len(lab) <= 120 else lab[:117] + "…", hint=o.get("hint", ""), effects=o.get("effects", {}), result=o.get("result", ""))
                if k == 0: opt["historical"] = True
                if o.get("alt"): opt["alt"] = True
                opts.append(opt)
            ev["decision"] = dict(question=dc["question"], options=opts, real=dc["historical_choice"], months=18)
            ev["kind"] = "decision"
            if e["id"] in SKIP_IF: ev["skip_if_flag"] = SKIP_IF[e["id"]]
        elif dc:
            undesigned += 1
        elif e["id"] in D:
            warnings.append(f"D[{e['id']!r}] is ignored: that event has no decision in the research (write it in EXTRA_EVENTS instead)")
        events.append(ev)
    if undesigned:
        warnings.append(f"{undesigned} researched decisions have no entry in D, so they appear as plain events")
    events += G.get("EXTRA_EVENTS", [])
    events.sort(key=lambda e: (e["year"], e["month"] or 6))

    n_pages = len({s for e in (hist or {}).get("events", []) for s in e.get("sources", [])})
    sources = [dict(s, name=s["name"].format(n_pages=n_pages)) for s in G.get("SOURCES", [])]
    if not sources and hist:
        sources = [dict(what="History timeline, decisions and population series", name=f"Researched for this pack from {n_pages} cited pages; every event carries its own links in the pack file", url="", licence="Facts; see each source")]
        if proj:
            sources.append(dict(what="Project dates, lengths and recorded costs", name="Researched for this pack; each project carries its own links", url="", licence="Facts; see each source"))
    curated = dict(
        start=start,
        benchmark=dict(population=bench, income_index=income_index,
                       note=B.get("note", f"Yardstick population: the census counts for {cfg.get('county', name)}."), goal=dict(text=goal)),
        real_adoption=G.get("REAL_ADOPTION", {}), flag_names=G.get("FLAG_NAMES", {}), highway_routes=G.get("HIGHWAY_ROUTES", []), home_density=G.get("HOME_DENSITY"),
        projects=out_projects, events=events, weather_notes=notes, extra_sources=sources,
    )

    # ------------------------------------------------------------------ demographics
    if demo:
        # city rows before county rows for the same year; rows without a Black count are partial releases
        rows = sorted((r for r in demo["series"].get("race_ethnicity", []) if r.get("black") is not None), key=lambda r: (r["year"], r.get("geo") != "city"))
        shares = {k: [] for k in ("white", "black", "hispanic", "asian", "other")}
        for r in rows:
            tot = r.get("total")
            if not tot: continue
            hisp = r.get("hispanic") or 0
            nhw = r.get("nh_white")
            white = nhw if nhw is not None else (r.get("white") or 0) - (hisp if r["year"] >= 1940 and (r.get("white") or 0) + (r.get("black") or 0) >= tot * 0.97 else 0)
            black, asian = r.get("black") or 0, r.get("asian") or 0
            other = max(0, tot - white - black - hisp - asian)
            if white <= 0: continue
            for k, v in (("white", white), ("black", black), ("hispanic", hisp), ("asian", asian), ("other", other)):
                if not shares[k] or shares[k][-1][0] != r["year"]:
                    shares[k].append([r["year"], round(v / tot, 4)])
        facts = {}
        for key, label, fmt in FACTS:
            rr = [[r[0], r[1]] for r in demo["series"].get(key, []) if isinstance(r, list) and len(r) >= 2 and r[1] is not None]
            if rr: facts[key] = dict(label=label, fmt=fmt, rows=sorted(rr))
        curated["demographics"] = dict(
            groups=["white", "black", "hispanic", "asian", "other"],
            labels=dict(white="White (non-Hispanic from 1970)", black="Black", hispanic="Hispanic or Latino (counted from 1970)", asian="Asian", other="Other"),
            shares=shares, facts=facts, waves=[dict(w, summary=tidy(w.get("summary", ""))) for w in demo.get("migration_waves", [])],
            note=G.get("DEMOGRAPHICS_NOTE", f"Real figures are the census counts for the city of {name} ({cfg.get('county', 'its county')} where the city series has gaps). Your city's mix is modelled: newcomers arrive in the proportions the census shows for the period, so a city that grows at a different time fills with different people."))
        curated["extra_sources"].append(dict(what="Census demographics by decade", name="U.S. Census Bureau (Working Paper 76 for 1850-1990; decennial census and ACS after); researched for this pack with links per figure", url="https://www.census.gov/library/working-papers/2005/demo/POP-twps0076.html", licence="Public domain (U.S. Government work)"))

    # ------------------------------------------------------------------ businesses
    if biz:
        FLAG = G.get("BUSINESS_FLAGS", {})
        out = []
        for b in biz["businesses"]:
            frm = b.get(f"{cid}_from_year") or b.get("local_from_year") or b.get("founded_year")
            until = b.get(f"{cid}_until_year") or b.get("local_until_year")
            if not frm or frm < founded: continue
            sl = (b.get("slogans") or [{}])[0] if b.get("slogans") else {}
            tm = sl.get("trademark") or {}
            hexes = (b.get("sign_colors") or {}).get("hex") or []
            out.append(dict(id=b["id"], name=b["name"], sign=re.sub(r"\s*\(.*$", "", b["name"])[:22], what=tidy(b.get("what", "")), category=b.get("category"),
                            tile_use="industrial" if b.get("tile_use") == "industrial" else "commercial", **{"from": frm}, until=until,
                            fate=tidy(b.get("fate", "")), fate_short="closes" if until else "", lat=b.get("lat"), lon=b.get("lon"),
                            needs_flag=FLAG.get(b.get("category")), slogan=sl.get("text"), trademark=tm.get("registration_or_serial"), trademark_url=tm.get("url"),
                            sign_color=hexes[0] if hexes else None, sources=(b.get("sources") or [])[:2]))
        curated["businesses"] = sorted(out, key=lambda b: b["from"])
        curated["extra_sources"].append(dict(what="Businesses: names, dates, fates, slogans and trademark records", name="Researched for this pack; each business carries its own links. Names and slogans are their owners' trademarks, used here as historical fact; signs are drawn in the game's own lettering, not the companies' logos.", url="https://tmsearch.uspto.gov/", licence="Facts; marks belong to their owners"))

    out = ROOT / "tools" / "cities" / f"{cid}.curated.json"
    out.write_text(json.dumps(curated, indent=1))
    print(json.dumps(dict(ok=True, file=str(out.relative_to(ROOT)), design=design_path.exists(), projects=len(out_projects), events=len(events),
                          decisions=sum(1 for e in events if e.get("decision")), world_events=sum(1 for e in events if e["kind"] == "world"),
                          demographics=bool(demo), businesses=len(curated.get("businesses", [])), benchmark=[bench[0], bench[-1]], warnings=warnings), indent=1))


def draft(cid, cfg, hist, proj, design_path):
    """A first design file: every researched project and decision listed with a guess to edit."""
    if design_path.exists():
        die(f"{design_path.relative_to(ROOT)} exists; --draft never overwrites a design file")
    if not hist:
        die(f"research/{cid}_history.json is missing; the draft is made from the research")
    name = cfg["name"]
    L = [f'"""{name}: the game\'s decisions about the researched facts. First draft made by tools/curate.py --draft.',
         "", "Every line here is a guess to check. Field reference: .claude/skills/add-city/references/design-file.md", '"""', ""]
    L += ["# The yardstick: which real population series the player is measured against.",
          f"BENCH = dict(early=\"county_population\", late=\"metro_population\", blend=(1940, 1990),",
          f"             note=\"Yardstick population: {cfg.get('county', name)}'s census count, sliding to the metro figure between 1940 and 1990.\")",
          f"START = dict(funds=6000, pop=12, text=\"{cfg['founded']['year']}. TODO: two or three sentences on the day the town began.\")", ""]
    L += ["# Projects. Uncomment the ones that belong in the game and say where each goes:",
          "#   routes=[\"I 10\"] rail=[\"NW\"] streams=[\"...\"] light_rail=True   an alignment from the map (names: node tools/check_city.mjs " + cid + " --names)",
          "#   site=[lat, lon], sprite=\"...\"                                   a place",
          "P = {"]
    for r in sorted((proj or {}).get("projects", []), key=lambda r: r.get("first_open_year") or r.get("completed_year") or 9999):
        kind, months, boost, techs, sprite = DRAFT.get(r["kind"], (r["kind"], 24, 0.001, [], "hall"))
        year = r.get("first_open_year") or r.get("completed_year")
        where = f'routes=["{r["osm_ref"]}"], ' if r.get("osm_ref") else ("rail=[\"?\"], " if kind == "railroad" else f'site=[{r.get("lat") or 0}, {r.get("lon") or 0}], sprite="{sprite}", ' if sprite else "")
        span = f"  # opened {r.get('first_open_year')}, finished {r.get('completed_year')}" + (f", ${r['cost_nominal_usd']:,.0f}" if r.get("cost_nominal_usd") else ", no cost on record")
        L.append(f'    # "{r["id"]}": dict(year={year}, {where}boost={boost}, months={months}, needs=dict(techs={json.dumps(techs)})),{span}')
    L += ["}", "", "# Decisions: one dict per option, in order; the first is what the real city chose.",
          "# effects: growth= (per year, for months=), revenue= (share of tax income), money= (share of a year of the city's income), flag=, adopt=", "D = {"]
    floods = []
    for e in hist.get("events", []):
        dc = e.get("decision")
        if dc:
            L.append(f'    # {e["year"]}: {dc["question"][:110]}')
            L.append(f'    # "{e["id"]}": [dict(hint=""), ' + ", ".join('dict(hint="", effects=dict())' for _ in dc.get("alternatives", [])) + "],")
        rn = e.get("real_numbers") or {}
        if e.get("category") in ("flood", "epidemic") or rn.get("homes_flooded"):
            floods.append(e)
    L += ["}", "", "# Things that happen whatever the player does. flood= is the storm's weight in inches of three-day rain over the",
          "# watershed (tune until node tools/sim_check.mjs wets about the real number of homes); epidemic= is the share of people lost.", "FX = {"]
    for e in floods:
        rn = e.get("real_numbers") or {}
        hint = ", ".join(f"{k}={v}" for k, v in rn.items() if v and k != "other")
        L.append(f'    # "{e["id"]}": dict({"epidemic=0.05" if e.get("category") == "epidemic" else "flood=10"}),  # {e["year"]} {e["title"][:60]} ({hint})')
    L += ["}", "", "# Year the real city got each technology (ids are in data/usa.json). Fill from the timeline; leave out what you cannot date.",
          "REAL_ADOPTION = dict()", "# Radial highways the state paves once Divided highways is adopted (refs as on the map).", "HIGHWAY_ROUTES = []", ""]
    design_path.write_text("\n".join(L))
    print(json.dumps(dict(ok=True, file=str(design_path.relative_to(ROOT)), projects_listed=len((proj or {}).get("projects", [])),
                          decisions_listed=sum(1 for e in hist.get("events", []) if e.get("decision")), effects_listed=len(floods)), indent=1))


if __name__ == "__main__":
    main()

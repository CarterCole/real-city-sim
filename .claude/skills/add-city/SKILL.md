---
name: add-city
description: Add a new playable city to Real City Sim, or continue one that is part-built - config, map and weather fetch, the four research files, the design file, calibration against the real population, and the checks. Use this whenever the user asks to "do", add, build, start, research or finish a city, town or metro for the game ("do Denver", "add Chicago next", "can we get Galveston in", "make a pack for my home town"), asks why a city's history does not replay properly, or wants to change which projects, decisions, landmarks or businesses a city has. Not for changing the simulation rules themselves or the renderer.
---

# Add a city

A city in this game is the real place: its real map, weather and storms, its real
population curve as the bar to beat, and its real projects, decisions and businesses at
their real dates and costs. The player does not draw roads. They decide when to fund what
the real city built, what to zone, what to tax, and how to answer the choices the city
really faced.

So adding a city is mostly gathering true things and then making a few hundred small
judgements about them. The work comes in three layers:

| Layer | Made by | Gives the game |
|---|---|---|
| Map and climate | `tools/build_city.py` from public data | terrain, water, every road and rail line, monthly weather, storms, prices |
| Research | four background agents, one JSON file each | the population curve, dated events and decisions, projects with costs, census demographics, businesses |
| Design | you, in `tools/cities/<id>.design.py` | which projects are playable and where they go, what decisions do, how much anything matters |

Houston is the worked example of all three: `tools/cities/houston.config.json`,
`research/houston_*.json`, `tools/cities/houston.design.py`. Denver is a test city with the
first layer and a population curve only: it loads and can be looked at, and it shows what a
city is without the other two (a town that crowds and then stops growing, because nothing
tells the game when its streetcars, railroads and freeways came).

## Before starting

Settle these with the user, because they are theirs to choose and they shape everything:

- **Which place, and its founding moment.** The game starts on a month and a spot: the
  first plat, the landing, the depot. Not the centre of today's city.
- **How far to take it.** The map layer is about 25 minutes of unattended fetching. Full
  research is four agents working roughly 30 to 70 minutes each and a few hundred thousand
  tokens apiece (that is what Houston took). Say so, and offer the map-and-curve city first
  if they only want to see the place.
- **Whether the engine can replay this city yet.** Read "Things that are still
  Houston-shaped" at the end before promising anything. The rules have replayed Houston in
  full and Denver's boom in a test. A city far larger than Denver before electric streetcars
  (150,000 or more by about 1890: Chicago, St. Louis, the eastern seaboard) leaned on cable
  cars and steam commuter lines the rules do not have. Tell the user that before an hour of
  research, not after.

Check whether the city is already started: `ls tools/cities/ research/ data/cities/`.

## 1. Config

```bash
python3 tools/new_city.py denver --name Denver --state Colorado --state-abbr CO --county "Denver County" --county-fips 08031 --place-fips 0820000 --cbsa 19740 --lat 39.7526 --lon -105.0001 --founded 1858-11 --timezone America/Denver
```

`--help` explains each flag. The ones that need thought:

- `--lat/--lon`: the founding spot. The map is centred here and the first tiles open here.
- `--county-fips`: picks the county weather record for 1895 to 1939.
- `--forest-bearing`, `--forest-share`: the tree cover before settlement is stylised, a
  noise field tilted toward one side. Say where the woods were (a prairie town: share 0.05).
- `--water-exclude`: reservoirs and lakes that did not exist at the founding. Otherwise the
  pioneers arrive to find the 1950 flood-control lake already full. The `--ascii` print in
  step 4 lists every named lake on the map with its size; add the modern ones to
  `water_exclude` in the config file by hand (any part of the name) and rebuild.
- `--stream-word "Creek,creeks"`: what locals call a small river. Houston's are bayous.
- `--size`, `--tile-miles`: default 128 tiles of half a mile, a 64-mile square. Keep it
  unless the metro is far smaller; the engine's travel times and densities were tuned at
  half a mile.

## 2. Fetch the map (start it first, it is slow)

```bash
python3 tools/build_city.py <id>
```

Run it in the background. Denver took 23 minutes: ten for elevation (the free service allows
a batch a minute, so a `429 ... retry in 65s` line is normal), seven for the OpenStreetMap
queries (a `502 ... retry` or two is normal there) and six for 85 years of daily weather.
Every download is cached in `tools/cache/<id>/`, so a stopped run resumes and every later
build uses `--offline` and takes seconds. Fetch one city at a time: two runs share the
same allowance and both crawl.

It needs nothing from the research, so start the research agents while it runs.

## 3. Research (in the background, all four at once)

Read `references/research-briefs.md` and send one agent per file. Each brief there has the
exact JSON shape `tools/curate.py` reads and a slot for a cover list. Write the cover lists
yourself: name the forty things you already know mattered in this city and ask for the
ones you do not. That list is the difference between a thin file and a rich one.

Only the history file is required (it carries the population curve). The others can come
later, or never; the game shows what it has.

The briefs must not contain anything about the user. They go to outside services.

When a file lands, read the agent's own list of what it could not confirm, and spot-check
a few figures against their links before building on them.

## 4. Look at the map

```bash
python3 tools/build_city.py <id> --offline --ascii
```

```bash
node tools/check_city.mjs <id> --names
```

The first prints the terrain (`~` open water, `s` stream, `#` freeway, `^` woods, `.` open
ground; north is up); the second lists what the design file will be able to refer
to: freeway refs, the compass octants that have main-line rail, named streams, with tile
counts. Look for the things that are wrong for the founding year (modern reservoirs: add
them to `water_exclude` and rebuild) and for what is missing (a famous road that is not a
motorway in OpenStreetMap will not be in `routes`).

## 5. First playable build

As soon as the history file exists:

```bash
python3 tools/curate.py <id>
```

```bash
python3 tools/build_city.py <id> --offline
```

```bash
node tools/check_city.mjs <id>
```

(The build needs the step 2 fetch to have finished.) `curate.py` prints what it used and warns about what it skipped; `check_city.mjs` fails on
anything that would break in play and warns about what is thin. Then open
`http://localhost:8765/?city=<id>&new=1&pace=sprint` (server: `python3 tools/serve.py 8765`).
At this point the city has its curve and its events and nothing to fund, and the history
replay will fail: the town crowds and then stalls, because the council has no adoption
years and no railroads to build. That is expected. This build is for looking at the place
and for reading the validator's warnings.

## 6. The design file

```bash
python3 tools/curate.py <id> --draft
```

This writes `tools/cities/<id>.design.py` with every researched project and decision as a
commented guess. It never overwrites: if a stub design file is already there (Denver has
one), move its `BENCH`, `START` and `SOURCES` aside, delete it, draft, and put them back. Now make the judgements. `references/design-file.md` is the field
reference and says how big each number should be; Houston's file shows every pattern in
use. A good order, rebuilding and running the checks after each:

1. **BENCH and START.** Which population series counts the people on this map, and seed
   points for the years before the first census. Get this right first: every growth rate
   in the game is this curve's slope.
2. **REAL_ADOPTION.** The year this city got each technology, from the timeline. The
   national rules give each technology an invention year, a population floor and
   prerequisites (`--names` prints them); `check_city.mjs` warns where a real year cannot
   be honoured, and the design reference says what to do about it.
3. **Railroads and the port or river.** Before 1900 these are most of what a city could
   do to grow, so they carry the early game.
4. **The rest of the projects, era by era.** For each: where it goes, what it needs, how
   much it matters. Not every researched project belongs in the game. Houston uses 85 of
   139. Prefer the ones a resident would name and the ones that changed where people live.
5. **Decisions.** What each option does. The real choice usually does nothing extra,
   because its consequences are already in the real curve.
6. **FX.** Floods, epidemics, busts and booms.
7. **Two or three roads not taken.** The user wants alternate history to be possible, and
   it is the part players remember: the capital that stayed, the transit system that was
   voted down. Where the research has the decision, give its alternative real teeth in `D`
   and mark that option `alt=True`; where it does not, write the choice in `EXTRA_EVENTS`.
   The real choice stays first. A project the city never built takes `year=None, alt=True`.

Place landmarks at their real coordinates and let the tools tell you about collisions. At
half a mile a tile a downtown is two tiles, and `check_city.mjs` warns when more than three
sited projects share one. Spread them with `overlay=True` or accept that some shift.

The 40 sprites are generic kinds (tower, dome, campus, refinery, ...), listed by `--names`
and shown in `gallery.html`. If the city's signature thing has no fitting kind, add one to
`SPECIAL` in `js/render/sprites.js` rather than borrowing a wrong one: drawing a new sprite
is a few lines of boxes.

## 7. Calibrate

The test of a city is that a council doing what the real city did, when it did it, ends up
with roughly the real city, and that a player who funds nothing does not.

```bash
node .claude/skills/verify-real-city-sim/verify.mjs history <id>
```

```bash
node .claude/skills/verify-real-city-sim/verify.mjs idle <id>
```

`history` fails if any decade is more than 20% from the real population, the end is more
than 5% off, or a project stalls for want of money. `node tools/sim_check.mjs <id>` prints
the decade table behind it; `--why` breaks each decade's growth into its terms; `--until
1950` stops there, which matters because the `still_lagging` line names what the council
is behind on at the end of the run, not along the way. After the table come the floods (the
simulated homes, then the recorded line for each storm the research has homes for) and how
far each sited project landed from its real coordinates.

A passing run is not tidy. Houston's has money below zero in three decades, the `short`
column (people turned away for want of land) at 1.00 in one, and `lag` at 1 in three. What
matters is whether `vs real` drifts and stays drifted. What the failures have meant so far:

| What you see | Usual cause |
|---|---|
| Too slow or too fast before the first census | the seed points. One point at the founding gives a smooth curve; a rush or a slow start needs its own points |
| Falls behind early and never recovers | the founding-years gap. Nothing later makes up a lost early decade; fix the seed and the first railroad, not the 1900s |
| `stalled_project_months` above 0, or a note "cannot meet its bond payments" | a project's share is too high for a town that size (set `local_share` from the research `funding` note), too many public works before 1880, or a `money=` effect bigger than a year's budget |
| Ahead of history by 15% or more for decades | boosts too large, or a project's `year` is its completion when the council starts it at `year - months` |
| Behind from one decade on, `lag` above 0 | something the council cannot start. Rerun with `--until <that decade>` and read `still_lagging`: an unmet flag, a `needs.pop` above the real population, a technology the rules will not allow that year (`check_city.mjs` warns about those) |
| Behind from one decade on, `mods` negative in `--why` | an event effect with no rebound, or one that fires every year |
| `short` near 1 for decades with `vs real` falling | the real city spread along roads that are not in `routes`: add `HIGHWAY_ROUTES`, or check a missing freeway project |
| "No room left within reach of town" in the news, before cars | the town is doubling up because it cannot spread. Real boom towns did; if it lasts decades, a horsecar or streetcar year is late or missing |
| A flood wets several times the recorded homes | lower that storm's `flood=`; check the stream it names exists on the map |

Fix the design file, not `data/usa.json`. The national rules are shared: if a change there
really is needed, rerun `verify.mjs history houston` and every other city before keeping it.
And do not loosen a check to get a pass. A city that cannot replay its own history has a
wrong number in it somewhere, and the table above is how to find it.

## 8. Play it, then say what is true

Drive it in the browser as `verify-real-city-sim` describes: start a game, open land, fund
the first railroad, answer a decision, run the history council to the present and look at
the skyline and the labels, open the census pop-up.

Then update `README.md` (it describes Houston only; add the new city and what is approximate
about it) and tell the user, in
plain terms: what is in, what the research could not confirm, which coordinates and years
are approximate, how close the history replay comes, and what you did not check. Business
names and slogans are used as historical facts; the game draws its own signs and never
copies a logo. Nothing is committed unless they ask.

## 9. Send it in (when they ask)

Cities reach the game as pull requests to the repository the user cloned or forked;
`CONTRIBUTING.md` is the contributor's side of this. When the user asks for one:

```bash
node tools/check_all.mjs <id>
```

It must pass: this is what the pull request is checked with. Then, on a branch named for the
city, commit the city's own files and nothing else: `tools/cities/<id>.config.json`,
`tools/cities/<id>.design.py`, `tools/cities/<id>.curated.json`, `research/<id>_*.json`,
`data/cities/<id>.json`, `data/cities/index.json` (the start screen's list of cities, which
`build_city.py` rewrites) and the `README.md` lines. `tools/cache/` is ignored by git; leave it
that way. A change to `data/usa.json` or the engine goes in its own pull request, with the
other cities' replays quoted.

Open the pull request with `gh pr create` (from a fork, `gh` offers to push the branch there)
and fill in `.github/pull_request_template.md` from what you told the user in step 8: what
could not be confirmed, what is approximate, the roads not taken, and the city's lines from
`check_all.mjs`. Show the user the title and body before it is posted; it is public and it
is in their name.

## Things that are still Houston-shaped

The format is generic, but the rules have replayed exactly one city. Denver was run as far
as its map, climate and curve, plus a throwaway probe with placeholder works, and that was
enough to find the first of these:

- **Big before streetcars.** Houston had 39,000 people when electric streetcars came and
  never ran out of land in reach. Denver had 107,000, which found the gap: the rules now let
  a city with no reachable land left crowd, up to four times a block's ordinary number,
  fading out as households get cars (`crowdLimit` and `_land` in `js/sim/city.js`). A probe
  of Denver with placeholder works then stayed within 9% of the real curve through the
  boom, a third of its people doubled up in 1890 and none by 1900. That is one test with
  made-up dates, not a calibrated city. A city of 150,000 or more before streetcars also
  needs cable cars and commuter rail, which do not exist as technologies; `check_city.mjs`
  warns about those. If a researched city crowds for decades where the real one did not,
  check its horsecar and streetcar years in `REAL_ADOPTION` before touching the engine,
  and keep `verify.mjs history houston` passing if you do touch it.
- Winter lows come from a weather reanalysis, which near mountains can read far colder than
  the airport record (Denver, January 1963: minus 44°F against a recorded minus 25°F). The
  freeze rule is relative to the city's own record, so it still fires about as often as it
  should, but the headline quotes the reanalysis figure.

- Storm tracks are HURDAT2: Atlantic from 1851 for every city, and the Northeast and Central
  Pacific from 1949 for a city west of 100 degrees. Only a few Pacific storms ever pass within
  150 miles of the mainland, so Los Angeles or Phoenix has almost none; Honolulu has a dozen.
- The lookups cover the fifty states. Alaska's county weather starts in 1925 and Hawaii has
  no county series at all (its record starts in 1940), so more of their early weather is
  borrowed. Neither has been built into a full city yet: expect to find something.
- Weather before 1895 is borrowed from recorded years, and the game says so.
- `routes` holds only roads tagged as motorways with a ref. A parkway or boulevard that
  matters is a named street: a project can use it with `arterials=["Name"]`, but streets
  also get built by themselves as the city spreads, so it suits a rebuild or a streetcar
  line more than a first road.
- Open water comes from sea-level elevation plus named lakes in OpenStreetMap. A city on a
  great lake or a bay above sea level has not been tried: look at the `--ascii` print before
  anything else.
- The freeze, heat and flood rules read the city's own weather record, so they scale with
  the climate. Snow, drought, wildfire, tornadoes and earthquakes are not modelled: they can
  only be events with effects.
- Rail is grouped by compass octant from the centre, so two lines leaving the same way are
  one corridor.
- The epidemic effect models yellow fever: it ends with mosquito control. For cholera or
  influenza use `pop_pct` with a rebound instead.
- The game calls small rivers whatever the config's `terms` says (`--stream-word
  "Creek,creeks"`); Houston's are bayous. Read the opening screen and the Almanac for the
  new city anyway, for wording that assumes a port or a coast.

When you hit a new one, fix it generically if it is small, and add it here either way.

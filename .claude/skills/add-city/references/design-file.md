# The design file

`tools/cities/<id>.design.py` is a plain Python file of tables. It holds the game's
decisions about the researched facts: which works are playable, where they go, how much
each matters, what a choice does. `tools/cities/houston.design.py` is the worked example;
read it beside this page. `python3 tools/curate.py <id> --draft` writes a first version
from the research with every project and decision listed as a commented guess.

Every table is optional. With none, the city still has its real population curve and its
dated events.

Contents: [BENCH](#bench-goal-start) · [P projects](#p-projects) · [D decisions](#d-decisions) ·
[FX](#fx-move-big-skip_if-extra_events) · [the rest](#the-rest) · [effects](#effects) ·
[how big should a number be](#how-big-should-a-number-be)

## BENCH, GOAL, START

```python
BENCH = dict(seed=[[1858.9, 20], [1859.5, 2000]], early="county_population", late="metro_population",
             blend=(1940, 1990), note="Yardstick population: ...")
```

The yardstick is the real population the player is measured against, and the engine's
growth rate each month is this curve's slope. It should count the people who live on the
map (64 miles square by default), which is why Houston uses the county early and the metro
late: the county held nearly everyone until the suburbs crossed its line. `early` and
`late` name series in the history file; between the two `blend` years the curve slides
from one to the other. A city that never outgrew its county can set `late` to a series
that does not exist and the early one is used throughout. `dict(points=[[year, people],
...])` gives the curve outright.

`seed` covers the years before the first census: `[year, people]` points, none in a year the
census series already has. Without it the town grows on a smooth curve from `START.pop` at the
founding to the first census, which misses an early rush or a slow start. Use sourced figures
where the timeline has them (a head count in a traveller's account, a city directory).

`GOAL` is the sentence in the History panel; `{peak_year}`, `{peak_pct}`, `{late_pop}`,
`{late_year}` and `{name}` are filled in. It is used only when the history file has
`per_capita_income_vs_us` (the peak comes from it); otherwise a plain default sentence is
written and `curate.py` says so. `START = dict(funds=, pop=, text=)` is the
opening: `pop` should match the first seed point, `funds` is dollars of the founding year
(Houston: 6000 for 12 people in 1836), `text` is the two or three sentences on the
new-game screen.

## P: projects

```python
P = {
    "research_project_id": dict(year=1870, rail=["N"], boost=0.008, months=24, needs=dict(techs=["railroad"]), short="DP"),
}
```

The key is the project's id in the research file, which supplies the name, the why, the
sources and the recorded cost. A key that is not in the research needs `name=`, `kind=` and
`why=` and is the game's own invention (say so with `alt=True`). `name=` and `kind=` also
override the research. `short=` is the label drawn on the map and used in "Needs ..." lines;
give one to anything with a long name.

The kind decides what building it does and who pays (`funding.project_share` in
`data/usa.json`): `railroad` lays track; `freeway`, `tollway` and `bridge` lay road; `transit`
lays light rail; `flood` with `streams` deepens those channels; `port`, `airport`,
`institution` and `industry` become centres people commute to; `landmark` and `water` are
paid in full by the city. Research kinds `streetcar` and `tunnel` become `transit` and
`bridge`; `KIND_FIX = {...}` adds to that mapping.

Where it goes. Pick one alignment or a site:

| Field | Meaning |
|---|---|
| `routes=["I 25"]` | freeway or tollway tiles, by OpenStreetMap ref |
| `rail=["NW"]` | the main-line track leaving the centre in that compass octant (N NE E SE S SW W NW) |
| `streams=["Cherry Creek"]` | a river or creek, for channel and levee works |
| `arterials=["Speer Boulevard"]` | a named street that is not a motorway (parkways, boulevards). `--names` lists the long ones |
| `light_rail=True` | all tram and light-rail track on the map |
| `sector=[a, b]` | keep only the slice of the alignment between two bearings seen from the centre, in map degrees: east 0, south 90, west 180, north 270. `[315, 45]` wraps through east |
| `within=[r0, r1]` | keep only tiles between two distances from the centre, in tiles |
| `loop=True` | a ring road: built around the clock, not outward |
| `site=[lat, lon], sprite="airport"` | a place. It lands on the tile at those coordinates |
| `overlay=True` | a landmark among offices: the block keeps its buildings and tenants |
| `on_water=True` | the site is meant to be on water (a bridge, a port basin) |
| `sprite_opts=dict(color="#c9a57c", height=30, crown="step", glass="#f3e3a2")` | `color` for `tower`, `hall`, `hotel`, `theater`, `museum`, `bridge`, `twin`; `roof` for `hotel`; `height`, `glass` and `crown` (`step`, `slant`, `gable`, `beacon`) for `tower` |

`node tools/check_city.mjs <id> --names` lists the route refs, rail octants, streams and
sprites that exist for this city, with tile counts. Two projects on one route need
`sector` or `within` to split it, or they pave the same tiles.

When and what it takes:

| Field | Meaning |
|---|---|
| `year` | when the real city had it. Earlier than this the player gains; later, loses. `None`: never built, no penalty for skipping it |
| `months` | how long it takes to build (default 24) |
| `needs=dict(techs=[], projects=[], flags=[], pop=, year=)` | what must be true before it can start |
| `gate=True` | adds `needs.pop` = 92% of the real population shortly before the real start, so it cannot be built absurdly early |
| `auto=True` | private money: it arrives by itself, free, once `needs` are met (refineries, hotels, towers) |
| `window=[y0, y1], lost_text=""` | after `y1` it goes to another city for good. `y0` is only shown: add `needs=dict(year=y0)` to hold it back until then |
| `hist_start=1961` | year the history-following council starts it, if not `year - months/12` |
| `alt=True` | the real city never built it; shown as such |

What it costs and gives:

| Field | Meaning |
|---|---|
| (nothing) | the recorded cost from the research, moved to the build year, times the local share for its kind (`funding.project_share` in `data/usa.json`) |
| `local_share=0.1` | override the share the city itself carries (read the research `funding` note) |
| `cost_ipc=9000` | no cost on record: a game price, in multiples of national income per person |
| `road_level=6` | a rebuild of a freeway at double width |
| `boost=0.004` | growth per year the player gains for each year ahead of the real city, and loses for each year behind |
| `gives=dict(flags=["deepwater"], flood_cap=2.2, amenity=0.3, nuisance=0.25, jobs_share=0.02)` | flags unlock other things; `flood_cap` is inches of storm the works absorb; amenity and nuisance spread to nearby land value; `jobs_share` makes it an employment centre. Every sited project gives amenity 0.2 unless told otherwise: an airport or a plant wants `amenity=0` |

## D: decisions

```python
D = {
    "research_event_id": [dict(hint="What it means for the player."),                       # what the real city chose
                          dict(hint="...", effects=dict(adopt="zoning")),                  # first researched alternative
                          dict(hint="...", effects=dict(growth=-0.0005, months=120))],
}
```

One dict per option, in the order `[historical_choice] + alternatives` from the research.
`label=` replaces the researched wording, `result=` is a line shown after choosing, and
`alt=True` tags an option as a road the real city did not take. The
real choice usually has no effects: its consequences are already in the real curve. A
researched decision with no entry here appears as a plain event.

## FX, MOVE, BIG, SKIP_IF, EXTRA_EVENTS

- `FX = {"event_id": effects}`: what an event does whatever the player chooses (a flood, an
  epidemic, a strike, a boom).
- `MOVE = {"event_id": (year, month)}`: fire it earlier, so a decision arrives while it can
  still be acted on (the land offer before the hospital, not after).
- `BIG = {"event_id", ...}`: gets a banner.
- `SKIP_IF = {"event_id": "zoning"}`: not offered once the player has that technology or
  flag.
- `EXTRA_EVENTS = [...]`: whole events written for the game, in pack form (see Houston's
  three): `id`, `year`, `month` (a number or None, but the key must be there), `title`,
  `text`, `category`, `kind="decision"`, and `decision=dict(question=, options=[...],
  months=18)`. Use it for a choice the research has no decision for.

## The rest

- `HOME_DENSITY = [[1950, 1.0], [1980, 1.8]]` (optional): a multiplier on how many people a
  residential block holds, by year. Leave it out unless the replay stops growing because the map
  is full (`short` near 1 and `lag` 0 after about 1960 in `sim_check.mjs`): a metro far denser than
  Houston, such as Los Angeles, needs it. Single-family-only blocks are not affected.
- `REAL_ADOPTION = dict(railroad=1870, ...)`: the year the real city got each technology in
  `data/usa.json`. Drives ahead-of/behind for technologies and tells the history council
  when to adopt. Leave out what the city never did; `zoning_note="..."` style keys add a
  remark. The national rules still apply: a technology cannot be adopted before it was
  invented, before the ones it follows, or below its population floor (1,500 people for a
  railroad, 100,000 for an airport, 250,000 for freeways, a million for light rail; `--names`
  prints them all). A real year the rules cannot honour leaves the history council behind for
  good, so `check_city.mjs` warns about each one. For a small city that really had the thing,
  date it to when the curve reaches the floor and say so in a `_note`.
- Flags the engine itself knows: `deepwater` (doubles what industry by open water can hold,
  and container shipping waits for it), `quarantine` (cuts epidemic losses by 40%),
  `streetcars_ended` (set by the `end_streetcars` effect). Any other flag is yours: it only
  gates what names it.
- `FLAG_NAMES = dict(deepwater="Needs a deepwater channel")`: wording for a locked project.
- `HIGHWAY_ROUTES = ["I 25", "US 6"]`: radial highways the state paves, free, once Divided
  highways is adopted.
- `BUSINESS_FLAGS = {"mining": "silver"}`: business categories that wait for a flag.
- `SOURCES = [dict(what=, name=, url=, licence=)]`: Almanac entries; `name` is required and
  `{n_pages}` in it becomes the number of pages the history cites. Say here what is
  approximate.
- `DEMOGRAPHICS_NOTE`, `NAME = {id: "shorter name"}`.

## Effects

Used by `D` options, `FX` and `EXTRA_EVENTS`.

| Effect | Meaning |
|---|---|
| `growth=0.002, months=120` | added to the yearly growth rate for that long |
| `revenue=-0.05, months=30` | share of tax income gained or lost for that long |
| `money=-0.02` | one payment, as a share of what all the city's people earn in a year (negative costs). The city's own tax take is roughly 3% of that, so `-0.03` is about a whole year's budget |
| `flag="oil"`, `unflag=` | set or clear a flag that projects, businesses and events wait on |
| `end_streetcars=1` | the streetcar lines are torn up and stop spreading |
| `adopt="flood_control"` | the city gets that technology now |
| `flood=26` | a storm of that weight (see below) |
| `epidemic=0.1` | share of people lost, less if the city has water works, sewers and health funding; nothing once it has mosquito control. A third of the loss returns over the next three years by itself |
| `pop_pct=-0.05` | negative: that share of people gone at once. Positive: that share arrives over the following year |
| `shock=dict(depth=0.025, months=60, revenue=0.15, real_have=4, mitigators=[ids])` | a bust in the main industry: `depth` a year off growth, softened by how many of the `mitigators` (projects or technologies) the player has beyond the `real_have` the real city had |

## How big should a number be

The engine already grows the city at the real rate. Everything here moves it relative to
that, so the numbers are small.

- **boost**: 0.0005 for a landmark, 0.001 to 0.002 for a stadium or a second-rank road,
  0.004 to 0.006 for a main freeway or airport, 0.008 for the first railroad, up to 0.016
  for the one thing that made the city (Houston's deepwater channel). The whole
  ahead-or-behind term is capped at 3% a year, so thirty projects at 0.005 are not thirty
  times one.
- **growth** in a decision: 0.0005 to 0.002 for decades; 0.02 only for something like
  keeping a state capital.
- **money**: 0.001 to 0.01 for a fee, a survey or a subsidy; 0.02 to 0.03 is a year of the
  city's whole budget; past about 0.04 a town with no savings hits its borrowing limit and
  defaults. Houston's largest is 0.1, for a rescue the player chooses knowing the price.
- **flood**: start at about two thirds of the storm's peak three-day rain in inches, then tune
  against the homes actually flooded. Small storms read high; do not chase them.
- **Events the real curve already contains** (a bust, a boom, an exodus): the real city
  lost and regained those people, so give a `growth`, `shock` or `pop_pct` event a matching
  rebound (see Houston's `oil_bust_trough_1987`) or the player pays twice. `epidemic`
  rebounds by itself.

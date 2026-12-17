# Adding a city

Real City Sim plays a real city's history, so a new city is mostly research: its map and
weather are fetched, and its railroads, freeways, floods, decisions and businesses are looked
up, dated and linked to a source. Cities come in as pull requests. Houston is the worked
example; Denver is a map with nothing researched yet, waiting for someone.

Any city in the contiguous United States can be added. Read "Things that are still
Houston-shaped" at the end of [the add-city skill](.claude/skills/add-city/SKILL.md) first:
it lists what the rules cannot replay yet (a city of 150,000 or more before electric
streetcars, Pacific storms, a city on a great lake).

## With Claude Code

The repository carries the whole procedure as a skill, so Claude Code can do the work with
you.

1. Fork the repository, clone your fork and open the folder in
   [Claude Code](https://claude.com/claude-code).
2. Ask for the city: "add Galveston" or "finish Denver". The `add-city` skill in
   `.claude/skills/` loads by itself. It asks you where and when the city starts, fetches the
   map, sends out the research, writes the design file with you and calibrates the result
   against the real population.
3. When it is done, ask it to open the pull request.

What it costs, from the two cities so far: the map fetch is about 25 minutes of waiting
(free public services, with rate limits), and full research is four agents of 30 to 70
minutes and a few hundred thousand tokens each. A map-and-population-curve city, like
Denver today, needs only the fetch and is a fine first pull request.

## By hand

The same steps without Claude are in the README under
[Adding a city](README.md#adding-a-city), and the two references the skill uses are plain
documents: [the research briefs](.claude/skills/add-city/references/research-briefs.md) (the
JSON shape of each research file) and
[the design file reference](.claude/skills/add-city/references/design-file.md). You need
Python 3 and Node 18 or newer, and nothing else.

## What goes in the pull request

For a city with the id `galveston`:

| File | What it is |
|---|---|
| `tools/cities/galveston.config.json` | where, when, how big |
| `research/galveston_history.json` (and `_projects`, `_demographics`, `_businesses` if researched) | the record, every figure with its link |
| `tools/cities/galveston.design.py` | which projects are playable and what decisions do |
| `tools/cities/galveston.curated.json` | written by `tools/curate.py` |
| `data/cities/galveston.json` | the built pack the game loads |
| `data/cities/index.json` | the start screen's list of cities, rewritten by the build |
| `README.md` | a line for the city, and what is approximate about it |

Leave out `tools/cache/` (the downloads; it is ignored by git).

Before you open it, run what the pull request will be checked with:

```bash
node tools/check_all.mjs
```

It checks that every pack is sound and that every researched city still replays its own
history: within 20% of the real population in every decade and 5% at the end, and far behind
when nothing is funded. A map-only city is checked but not replayed. The same command runs
on every pull request. Then play the city in the browser (`python3 tools/serve.py 8765`, then
`http://localhost:8765/?city=galveston&new=1&pace=sprint`) and look at the opening screen,
the Projects panel and a census.

## What a city has to be

- **True, and sourced.** Every date, cost and figure has a link in the research file. Say in
  the pull request what could not be confirmed and which years or sites are approximate.
- **Replayable.** Fix a city that will not replay in its own design file, not by loosening a
  check or by changing `data/usa.json`. The national rules are shared by every city: a change
  there has to keep every other city passing, and belongs in its own pull request.
- **Its own art.** Buildings and landmarks are drawn in code (`js/render/sprites.js`).
  Business names and slogans are used as historical facts; nobody's logo or artwork is
  copied.
- **Public data.** The fetched layers are OpenStreetMap (ODbL), Copernicus DEM, ECMWF ERA5
  and NOAA records, credited in the game's Almanac. Research may cite anything, but may only
  copy facts, not text.

## Licence

The project is under the [Apache License 2.0](LICENSE). A pull request is offered under the
same licence, and a city's fetched data keeps the terms of its sources ([NOTICE](NOTICE)).

## Other changes

Fixes to the simulation, the renderer or the tools are welcome too. Run
`node tools/check_all.mjs` before and after, and for a change to the rules quote the decade
table from `node tools/sim_check.mjs houston` both ways in the pull request.

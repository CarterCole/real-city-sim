![REAL CITY SIM](.github/banner.png)

# Real City Sim

An isometric city builder where the city is a real one and its history is the tech tree.
You start Houston in August 1836 with twelve people on a bayou and a treasury of $6,000,
and you play forward through the railroads, Spindletop, the Ship Channel, air conditioning,
the freeways, NASA, the oil bust and Harvey. The real city's record is the bar to clear:
play well and you build a Houston bigger and richer than the one that exists; play badly
and you fall behind it.

![Downtown Houston in the game, 1986](docs/houston-1986.jpg)

The first city is Houston, Texas. The city format is generic, so any US city can be added
(see [Adding a city](#adding-a-city)).

Play it at **https://city.cartercole.net**.

## Run it

```bash
python3 tools/serve.py 8765
```

Then open http://localhost:8765. There is no build step and nothing to install: it is plain
JavaScript modules and a canvas. The game saves in the browser as you play.

## Desktop app

`desktop/` wraps the same page in Electron, for a machine with no Python or for playing it
as its own window. The save lives in the app's profile instead of a browser's.

```bash
npm run build:win
```

writes `dist/RealCitySim-<version>-win-x64.zip`: unzip it anywhere and run
`Real City Sim.exe`. The build is not code-signed, so Windows SmartScreen asks once
("More info", then "Run anyway"). The command runs on Windows, macOS and Linux; the
"Windows build" workflow runs it on a Windows machine, starts the app there, and attaches
the zip to a release when a `v*` tag is pushed. `npm --prefix desktop run smoke` boots the app with no
window and a throwaway profile, plays a century and writes a screenshot.

## The public site

`python3 tools/stage_site.py` stages the site in `dist/site`: the same files, plus a favicon,
link preview tags and a page counter ([carterlitics](https://github.com/CarterCole/carterlitics),
in its anonymous mode: no cookie, no visitor id, no banner). The files in this repository
carry none of that, so the local server, the desktop app and a fork send nothing anywhere.

The counter gets page views, script errors and these events from `js/track.js`. Each carries
the city and the game year, and nothing about the player:

| Event | When | Also carries |
|---|---|---|
| `game_start`, `game_resume` | a city is founded, or a save is reopened | pace |
| `game_reset` | "Start over" | population |
| `away` | time passed while the page was closed | months, whether the 12-hour cap was hit |
| `census` | each game decade | your population, the real one, the gap, the council in charge |
| `project_start`, `tech_adopt` | a project is funded, a technology adopted | its id |
| `decision`, `decision_later` | a decision is answered or put off | its id, the option, whether the real city took it |
| `land` | land is opened, zoned, built on or cleared | the tool, how many tiles, the building or zone |
| `budget` | the tax rate, a service budget or the council is changed | which one and its new value |
| `tool`, `panel`, `lens`, `pace`, `pause` | those controls | which one |
| `tour` | the tour of the screen is closed | where it was opened from, the step reached, whether it was finished |
| `save_export` | "Save to a file" | |
| `city_pick` | another city is chosen | which city, and from where (the start screen or a game) |
| `outbound` | a source link in the Almanac is followed | the host and path |

## What you control, and what history controls

You can lay streets, highways, rail and streetcar lines by hand, but only where the real ones
run: pick Streets, Rail or Transit and gold lines show the real alignments to drag across.
Nothing can be drawn anywhere else. Street crews also pave the real arterials on their own as
land opens, unless you tell them to wait. The port, the airports, the reservoirs and the
landmarks go where the real ones are, because the map is the real map. You decide:

| You decide | History decides |
|---|---|
| Which land to open for building, and when | Where the bayous, coast and high ground are |
| Which real streets and lines to lay yourself, and when | The alignments: there is no other place to put them |
| Whether to adopt zoning at all, or use deed restrictions | Where every freeway, rail line and toll road runs |
| Parks, schools, fire and police stations, hospitals, detention basins | Where the port, airports, universities and stadiums stand |
| The tax rate and how well each service is funded | What each real project cost (scaled to the money of the day) |
| When to fund each real project, in what order, or never | The weather: real monthly rain and temperature, real hurricanes |
| When to adopt each technology (before or after the real city did) | The national economy, wars, oil prices and panics |
| How to answer the decisions the real city faced | Which businesses were founded, and when |

Houston never adopted zoning; voters turned it down in 1948, 1962 and 1993. In the game
that is your choice. Some decisions and projects never happened in the real city at all
(keeping the capital, keeping the streetcars, building the 1991 monorail): they are marked
as such and they are where the game departs furthest from the record.

## Power, water and sewage

Once the town takes up electric light, waterworks or sewers, the Utilities tool is how it keeps
up. Plants go on the real power plant, water works and sewage works sites from OpenStreetMap,
marked in gold. The small early works (steam power house, pumping station, sewer outfall) may
also stand on a real street, beside water for the last two. Lines and mains run only along real
streets. They are paid from a utility fund filled by rates, not from taxes. After a few years'
grace, people left without a service slow the town's growth, and plants wear out after sixty
years. When the council is set to work, it looks after all of this itself.

The demand, capacity and price figures (in `data/usa.json`) are round game numbers, not research.

## Running the town

Each January (every fifth at Sprint pace) the budget comes to your desk, unless the council is
running things or you switch it off: the tax rate, what each department gets, utility bills, and
ordinances to pass or repeal. Advisers say what is wrong and what would fix it, and the News
panel reads as the town's paper. Ordinance figures are round game numbers.

## How growth works

Each month the city grows at the rate the real Houston grew that month, plus or minus what
you have done differently:

- **Ahead of or behind history.** Every project and technology has the year the real city
  got it. Have it earlier and it adds growth for every year you are ahead; lack it after
  that year and it costs you.
- **Room.** People only move in if there is opened land within reach of work. How far
  "within reach" goes depends on how people travel: on foot, by mule car, electric
  streetcar, car, freeway.
- **Crowding.** Before cars, a town with no land left in reach does not stop: newcomers
  double up, to as much as four times a block's ordinary number. Crowded blocks run down
  and fever spreads faster through them. Deed-restricted blocks do not crowd. Streetcars
  and opened land let people spread out again; once most households have a car, nobody
  doubles up and a city out of land turns people away.
- **Services, taxes, traffic, floods, pollution, zoning.** Each moves the rate a little.

So doing exactly what the real city did, when it did it, gives you roughly the real city.
The Progress panel shows the sum for the current year, line by line.

Money is in the dollars of the day. Named projects use their recorded cost, moved from the
year it was spent to the year you build using national income per person, times the share
the city itself carried (a railroad was mostly private money; a freeway mostly state and
federal). You can borrow up to a year and a half of revenue.

## How long it takes

A game month is one step. You pick the pace when you start and can change it at any time:

| Pace | One game year takes | All 190 years of Houston |
|---|---|---|
| Chronicle | 3 hours | about 24 days |
| Season | 20 minutes | about 3 days |
| Sprint | 1 minute | about 3 hours |

Time keeps passing while the page is closed, up to 12 hours per absence, unless you left
the game paused. A city council you choose in the Budget panel acts while you are away: it
can do nothing, keep land open and site schools, or do what the real city did.

## After the record ends

The real population curve stops at the latest census estimate. The game does not: play on
and the yardstick becomes a projection (the growth of the record's last ten years, fading
over a generation toward a slow long-run rate), and the top bar says "vs projected". Wages
and prices keep rising at about their recent pace. Each year one of the last thirty recorded
years of weather comes round again whole, with its storms and freezes, and the news says
which year it was. The Progress panel gains a group called "Tomorrow (imagined)": denser
housing, driverless fleets, surge gates, fusion. None of that is history and the game says
so. The numbers are in `future` in `data/usa.json`. Real works that are planned or were
never built (a city's coastal barrier, a rail line voted down) are ordinary projects and
can be funded in any year.

## What is real

Everything below is in `data/cities/houston.json`, with its source and licence listed in
the game's Almanac panel.

| What | Source | How it gets in |
|---|---|---|
| Elevation | Copernicus DEM, via the Open-Meteo elevation API | fetched by `tools/build_city.py` |
| Bayous, bay, freeway and rail alignments, place names | OpenStreetMap, via Overpass | fetched |
| Monthly weather from 1940 | ECMWF ERA5, via Open-Meteo | fetched |
| Monthly weather 1895 to 1939 | NOAA nClimDiv county series | fetched |
| Hurricanes from 1851 | NOAA HURDAT2 best tracks | fetched |
| Prices from 1800 | Minneapolis Fed consumer price index | fetched |
| 133 dated events and 39 decisions | researched, each with its own links | `research/houston_history.json` |
| 85 projects with dates, lengths and recorded costs | researched, each with its own links | `research/houston_projects.json` |
| 140 businesses with founding dates, fates, slogans and trademark records | researched, each with its own links | `research/houston_businesses.json` |
| Population, income and jobs series | US Census, BEA, Greater Houston Partnership | in the history file |
| Census demographics by decade, 1850 on | US Census reports and data books, ACS, each figure with its link | `research/houston_demographics.json` |

Each census year the game shows your city beside the real count: population, who lives
there, and the real city's households, income and housing.

![The census of 2000](docs/census-2000.jpg)

What is not real, and says so in the game: weather before 1895 is borrowed from recorded
years; the sites of landmarks are placed by hand to the nearest half-mile tile; the share
of each project's cost the city carried is a rule of thumb by kind of project; and the
growth effect of each project is a game number, not a measurement. Who lives in your city is
modelled: newcomers arrive in the mix the census shows for those years.

Business names and slogans belong to their owners and are used as historical facts. The
game draws its own signs and does not copy anyone's logo. All building and landmark art is
generated in code (`js/render/sprites.js`); open `gallery.html` on the local server to see
every sprite.

## Checking it

```bash
node tools/sim_check.mjs houston
```

This plays the whole history headless with the council that does what the real city did,
and prints your population against the real one by decade, the treasury, the floods
against the recorded ones, and how far each landmark landed from its real coordinates. On
the current data it stays within 13% of the real population for 190 years and ends 1%
above it. `--mode keepup` shows what happens if you never fund anything: about 30,000
people in 2026.

## Adding a city

A city is three layers, and each one plays on its own:

1. **Map and climate.** `python3 tools/new_city.py <id> ...` writes the config (where,
   when, how big); `python3 tools/build_city.py <id>` fetches terrain, water, roads, rail,
   weather, storms and prices. This needs no research and works anywhere in the fifty
   states. The first fetch takes about 25 minutes; after that it is cached.
2. **Research.** Four files in `research/`, each with links for every figure: history and
   population, projects with costs, census demographics, businesses. Only the history file
   is required.
3. **Design.** `tools/cities/<id>.design.py`: which researched projects are playable and
   where they go, what each decision does, how much anything matters.
   `python3 tools/curate.py <id> --draft` writes a first version from the research.

`python3 tools/curate.py <id>` joins the research and the design into the pack,
`node tools/check_city.mjs <id>` checks that everything the design names exists on the map
and in the rules, and `node tools/sim_check.mjs <id>` replays the history. A built city is
listed on the start screen and under the city's name in a game (`data/cities/index.json`,
written by the build), and opens directly with `?city=<id>`.

The whole procedure, with the research briefs and a field reference for the design file,
is written up as a skill for Claude Code in `.claude/skills/add-city/`.

Cities come in as pull requests: [CONTRIBUTING.md](CONTRIBUTING.md) says what goes in one.
`node tools/check_all.mjs` runs what a pull request is checked with.

Denver is a test of the first layer only: its real map, weather and census
curve, with no research behind it yet. Its 1880s boom is the reason blocks can crowd.

National rules that are the same for every city (technologies and the year each was
invented, eras, costs, service budgets, pacing, national events) are in `data/usa.json`.

[ROADMAP.md](ROADMAP.md) lists what to add next, ordered by how hard the data is to get.

## Layout

```
index.html, css/        the page
js/sim/city.js          the simulation: land, growth, money, floods, projects, events
js/sim/council.js       the council that acts while you are away
js/render/              sprites drawn in code, and the isometric map view
js/ui.js                panels, tools, pop-ups
js/track.js             what the public site counts
data/usa.json           national rules
data/cities/            built city packs, and index.json: the list the start screen offers
tools/build_city.py     fetches and builds a pack
tools/new_city.py       starts a city: writes its config
tools/curate.py         joins a city's research and design files into its curated layer
tools/cities/           per city: config, design file, curated layer
tools/check_city.mjs    checks a built pack against the map and the rules
tools/sim_check.mjs     plays the history headless and reports
tools/check_all.mjs     checks every city the way a pull request is checked
tools/stage_site.py     stages the public site, with its page counter
tools/serve.py          local server with caching off
desktop/                the Electron shell and its Windows build
research/               the researched history, with sources
```

## Licence

The code is under the [Apache License 2.0](LICENSE). The city packs are built from public
records that keep their own terms, chiefly OpenStreetMap (ODbL) for the map and Open-Meteo
(CC BY 4.0) for elevation and weather: [NOTICE](NOTICE) lists them, and so does the game's
Almanac.

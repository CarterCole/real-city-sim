# Research briefs

Four files hold a city's sourced history. Each is written by one research agent, started
in the background, all four at once. `tools/curate.py` reads exactly the shapes below, so
give each agent its shape verbatim.

Fill the `{…}` slots yourself before sending. The most valuable slot is the **cover list**:
a specific list of what to look for in this city. A brief that only says "research Denver's
infrastructure" returns the obvious dozen; a brief that names forty things returns eighty.
Draft each cover list from what you know of the city, then say "add others you find that
mattered".

Put this paragraph at the top of every brief (it is what kept the Houston files honest):

> I'm building a history-driven city-builder game; this city is {CITY}, {STATE}. The game
> replays real history from the {FOUNDED} founding to today. I need a sourced dataset
> researched from the web. Accuracy matters more than coverage: every number needs a source
> URL, and anything you could not confirm must be null with a note saying what you found
> instead. Never estimate or invent a figure. If two sources disagree, give both in the
> note and pick the better-sourced one. Write descriptions in your own words (no copied
> passages). Write only the one file named below; other agents are writing other files in
> the same folder.

And end every brief with: "When done, reply with the file path, the counts, which parts you
could not source, and the figures you are least sure of."

Contents: [1 history](#1-history-and-series) · [2 projects](#2-projects) ·
[3 demographics](#3-demographics) · [4 businesses](#4-businesses)

---

## 1. History and series

File: `research/{id}_history.json`. This one is required: it carries the population curve.

Ask for two parts. Everything must be inside `series` or `events`: an agent that parks
overflow under another top-level key (Houston's put twelve in `extra_events`) has written
events the game never sees.

**Series**, each row `[year, value, "source url"]`:

- `county_population`: {COUNTY} decennial census counts from the first census after
  founding to 2020, plus the latest estimate. **Required.**
- `metro_population`: the metro area ({CBSA name}) for every year available (at least
  1950 on, and yearly estimates since 2020). Used once the city outgrows the county.
- `city_population`, `city_land_area_sq_mi` (annexation history), `metro_gdp_usd`,
  `metro_employment` at the peaks and troughs of the local economy.
- `per_capita_income_vs_us`: rows shaped `{"year": 1981, "ratio_pct": 121.7, "source": ""}`,
  the metro's per-capita personal income as a percentage of the national figure (BEA, from
  1969). This sets how rich the city is against the country and names its best year;
  the design file's `GOAL` sentence is not used without it.
- Whatever the city lives on: the price of oil, port tonnage, steel output, cattle
  receipts, silver production, auto output. Name the one or two that fit.

**Events**, 90 to 130 of them, each real and dated. Give the cover list here: founding
(who, what was paid, acreage), early government, epidemics with deaths, fires, floods and
storms with rain, deaths, damage and homes flooded, the arrival of each railroad and
utility, booms and busts with job numbers, wars, strikes and riots, civil rights,
annexations, zoning and planning fights, votes on transit and bonds, firsts worth a toast,
and anything notable through the present year. For every point where the city really faced
a choice, fill `decision`.

```json
{ "series": { "county_population": [[1860, 4749, "url"]], "metro_population": [], "city_population": [],
              "per_capita_income_vs_us": [{"year": 1969, "ratio_pct": 104.2, "source": "url"}] },
  "events": [ { "id": "snake_case", "year": 1900, "month": 9, "title": "short",
    "category": "founding|weather|flood|epidemic|economy|oil|industry|politics|zoning|annexation|transport|war|civil_rights|science|culture|disaster|environment",
    "summary": "2-3 sentences, own words",
    "real_numbers": { "deaths": null, "damage_nominal_usd": null, "rain_inches": null, "homes_flooded": null, "jobs_delta": null, "other": "" },
    "decision": null,
    "sources": ["url"], "confidence": "high|medium|low" } ] }
```

A decision is `{"question": "the choice the city really faced", "historical_choice": "what
really happened", "alternatives": ["", ""], "consequence_note": "what it led to"}`. `month`
may be null. Events in category flood, weather or disaster with a month and numbers become
the "what really happened" line under the game's own storm report.

## 2. Projects

File: `research/{id}_projects.json`. The real works the player funds: each at its real date
and its real cost in the dollars of the day.

Cover list, by kind: every railroad into the city with its opening year and the direction
it leaves town; the port or river works; streetcar and interurban systems (first, electric,
last); every freeway and tollway by route, with first segment, completion and cost; bridges
and tunnels; airports; dams, reservoirs, levees, channel works and the flood or water
district; universities, hospitals and research centres; stadiums and arenas; the dozen
buildings and parks people would name; the plants and yards the economy ran on; rail
transit and the votes on it; and the big things proposed and never built.

```json
{ "projects": [ { "id": "snake_case", "name": "",
    "kind": "railroad|port|streetcar|freeway|tollway|bridge|tunnel|airport|flood|water|landmark|institution|industry|transit|stadium",
    "osm_ref": "I 70",
    "first_open_year": 1952, "completed_year": 1973, "miles": null,
    "cost_nominal_usd": null, "cost_year": null, "cost_note": "what the figure covers, and any disagreement",
    "funding": "who paid: city bonds, county, state, federal share, tolls, private",
    "lat": null, "lon": null,
    "segments": [ { "name": "", "opened_year": 0, "miles": null, "cost_nominal_usd": null, "source": "url" } ],
    "why_it_mattered": "one or two sentences, own words",
    "sources": ["url"], "confidence": "high|medium|low" } ] }
```

`osm_ref` is the road number as OpenStreetMap writes it ("I 25", "US 36", "CO 470"), or
null. Ask for `lat`/`lon` of every project that is a place rather than a line: it saves
placing them by hand later. `funding` is how you will set each project's local share.

## 3. Demographics

File: `research/{id}_demographics.json`. Census figures for the city (the county where the
city series has gaps), by decade.

Tell the agent: the official Census API refuses every data query without a key, but
`https://data.census.gov/api/access/data/table?id={TABLE}&g={GEOID}` answered without one
in December 2026 (GEOIDs `1600000US{place_fips}`, `0500000US{county_fips}`,
`310XX00US{cbsa}`; `{TABLE}` is a table id such as DP02, DP03, DP04, DP05, B19013 or P1).
`research/houston_demographics.json` ends with a `generic_sources` list of what worked for
any city; paste it into the brief. Working Paper 76 (race by decade for large cities, 1790 to 1990) and
the County and City Data Books (1949 to 1983, scanned at archive.org) cover the years
before 2000.

```json
{ "series": {
    "race_ethnicity": [ { "year": 1970, "geo": "city", "total": 0, "white": 0, "nh_white": null, "black": 0,
                          "hispanic": null, "asian": null, "source": "url", "note": "" } ],
    "foreign_born_pct": [[1870, 16.7, "url", "note"]],
    "median_age": [], "household_size": [], "median_household_income_usd": [], "poverty_pct": [], "bachelors_pct": [],
    "housing_units": [], "homeownership_pct": [], "median_home_value_usd": [], "median_gross_rent_usd": [],
    "mean_commute_minutes": [], "vehicles_registered": [] },
  "migration_waves": [ { "id": "", "years": "1840-1870", "title": "", "summary": "", "numbers": {}, "sources": [], "not_confirmed": "" } ] }
```

Simple series are `[year, value, source, note]`, value null where unconfirmed. In
`race_ethnicity`, `geo` is "city" or "county"; `hispanic` and `nh_white` are null before
the census counted them (1970); include enslaved and free counts for 1850 and 1860 where
they apply, because they are part of the real history. Rows with a null `black` count are
skipped by the game (they are partial releases).

## 4. Businesses

File: `research/{id}_businesses.json`. 80 to 140 businesses founded in, headquartered in or
strongly tied to the city, across every era.

Cover list, by category: the first merchants, banks and mills; department stores and local
retail chains; restaurants and food chains that started here or define the place;
breweries; the industries the city is known for and their suppliers; the corporate
headquarters that came and went; newspapers and broadcasters; hospitals; hotels; sports
teams as businesses, with arrival years; the developers who built the famous
neighbourhoods and suburbs; and national chains only where their arrival year in the city
is sourced.

Say plainly: brand details are wanted as facts only. Sign colours in words (hex only where
an official page states it), slogans with the years used, and for registered marks the
USPTO number, owner and status with the record URL (tsdr.uspto.gov, tmsearch.uspto.gov).
Do not download logo files. If no registry record is found, `trademark` is null.

```json
{ "businesses": [ { "id": "snake_case", "name": "",
    "category": "merchant|bank|retail|grocery|restaurant|food_chain|brewery|oil|oilfield_services|energy|petrochem|mining|manufacturing|shipping|rail|tech|airline|media|hospital|developer|hotel|sports|services|insurance",
    "tile_use": "commercial|industrial|office|institution",
    "founded_year": 0, "local_from_year": 0, "local_until_year": null,
    "founders": "", "what": "one sentence, own words", "origin_place": "", "lat": null, "lon": null,
    "scale": [ { "year": 0, "metric": "locations|employees|revenue_usd", "value": 0, "source": "url" } ],
    "fate": "", "precondition": "what in the city made it possible", "is_chain": true,
    "sign_colors": { "words": "", "hex": [], "source": null },
    "slogans": [ { "text": "", "years": "", "trademark": null, "source": "url" } ],
    "sources": ["url"], "confidence": "high|medium|low" } ] }
```

A trademark is `{"registration_or_serial": "", "owner": "", "status": "", "url": ""}`.
`local_from_year` is when the business arrived in this city (the founding year if it began
here); `local_until_year` is when it closed, left or lost its name, null if it is still
here. Ask the agent to say, in its report, which null `local_until_year` values mean "still
open" and which mean "end date not found".

---

## Reading the reports

Each agent ends with what it could not confirm. Carry those forward: they go in the
Almanac wording (`SOURCES` in the design file) and in what you tell the user. A research
report is the agent's account, not proof. Spot-check three or four figures from each file
against their own source links before building on them, and check the things the game
leans on hardest: the census counts, the years of the big projects, and the storm numbers.

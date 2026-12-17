# Roadmap

Phases are ordered by how hard the data is to get and to fit into the game, easiest first.
"Works for any city" means the step is a script that takes a city id; "per city" means
someone has to research or clean it for each place.

## Phase 0. Open data with no key (done)

Fetched by `tools/build_city.py`, works for any US city.

| Data | Source | In the game as |
|---|---|---|
| Elevation | Copernicus DEM via Open-Meteo | flood depth, height above the nearest water |
| Water, freeways, arterials, rail, place names | OpenStreetMap via Overpass | the map, and every alignment |
| Monthly weather 1940 on | ERA5 via Open-Meteo | rain, heat, freezes, flooding |
| Monthly weather 1895 to 1939 | NOAA nClimDiv | the same |
| Hurricane tracks 1851 on | NOAA HURDAT2 | wind and surge on the real dates |
| Prices 1800 on | Minneapolis Fed CPI | dollars of the day |

## Phase 1. Researched history with citations (done for Houston)

Per city. Gathered by research agents into `research/*.json`, every record with its links,
then mapped into the pack by a curation script.

- Timeline: 133 events, 39 decisions with what the real city chose.
- Projects: 85 real works with dates, lengths and recorded costs.
- Businesses: 140, with founding dates, fates, 63 slogans and 16 trademark registrations
  confirmed against the USPTO record.
- Population, income and jobs series for the benchmark curve.
- Demographics by census year from 1850 (race and ethnicity, foreign-born, age, households,
  income, housing, commuting, vehicles), plus 11 migration waves. Figures for 1950 to 1980
  were read from scanned data books and are the least certain.

Known gaps: only 16 of the 140 businesses have had their trademarks looked up; landmark
coordinates are placed by hand; technology adoption years are missing for a few items.

## Phase 2. Free APIs and bulk files (days each)

Works for any city once written. Each needs a free key or a large download, and a small
amount of code in `build_city.py`.

| Data | Source | What it would add |
|---|---|---|
| Census counts and ACS by place and county | Census API (free key; without one every data query is refused) | demographics for any city without research |
| County GDP and personal income | BEA regional API (free key) | the income curve for any city |
| Jobs by industry | BLS QCEW | what the city's economy is made of, by year |
| Oil, gas and power prices | EIA API (free key) | boom and bust timing for energy cities |
| Daily station weather back to the 1880s | NOAA GHCN-Daily | real weather before 1895, and real single-day storms |
| Peak streamflow | USGS NWIS gauges | floods measured on each bayou, not modelled |
| Flood zones | FEMA National Flood Hazard Layer | the real mapped floodplain as a lens and a rule |
| Land cover by year, 1985 on | USGS NLCD / Annual NLCD | where the real city had actually built by each year |
| Year built of every bridge | FHWA National Bridge Inventory | freeway opening dates per segment, for any city |
| Historic places with year built | National Register (NPS) | landmark candidates with coordinates |
| Trademarks | USPTO Trademark Search / bulk data | slogans and marks for every business |
| Transit ridership and lines | National Transit Database | transit that matters in the model |

Start with the Census and BEA pulls: together they remove most of the per-city research
for the benchmark curve and demographics.

## Phase 3. Large or awkward datasets (weeks each)

Mostly per metro. These need registration, gigabyte downloads or real GIS work.

| Data | Source | What it would add |
|---|---|---|
| Year built of every parcel | county appraisal district (HCAD for Houston) | the real growth map: which tiles filled in which decade. The single biggest gain in realism |
| Census tracts back to 1910 | IPUMS NHGIS (registration) | where each group lived, by decade |
| City limits by year | city planning department GIS | annexation as a mechanic |
| Jobs by block, 2002 on | Census LEHD LODES | real job centres instead of modelled ones |
| Building footprints and heights | Microsoft / OpenStreetMap | the real skyline per tile |
| Toxic releases and air quality | EPA TRI and AQS | pollution from named plants |
| Home lending | HMDA, HUD | who could buy where |
| Channel and reservoir as-builts | county flood control district | drainage capacity per bayou |

## Phase 4. Archives and scans (months, by hand or with vision models)

Per city, and the hardest to automate.

- Sanborn fire insurance maps (Library of Congress): block-by-block buildings, 1880s to 1950s.
- HOLC "residential security" maps (Mapping Inequality has them as polygons).
- City directories: which business stood on which street in which year.
- Newspaper archives (Portal to Texas History, Chronicling America) for events and prices.
- Historical USGS topographic maps, georeferenced, for roads and rail that no longer exist.
- City annual reports: the real tax rate, revenue and debt by year, to replace the national
  rule of thumb for budgets.
- Weather observers before 1895 (Signal Service, Smithsonian volunteers).

## Phase 5. A second city, then any city

- Run the whole pipeline for a second, different city (a rail hub or a mill town) to find
  what is still Houston-shaped in the rules.
- Done after building Denver's map and curve: a city with no land left in reach now crowds
  (up to four times a block's ordinary number, fading out with car ownership), so a boom
  town on foot and horsecar can be replayed. Tested on Denver with placeholder works only.
  Still missing for the largest nineteenth-century cities: cable cars and steam commuter
  lines as technologies.
- Done: the curation step is generic (`tools/curate.py` plus one design file per city), a
  validator checks a pack (`tools/check_city.mjs`), and the procedure is a skill
  (`.claude/skills/add-city/`). Still to do: research a second city in full.
- State packs: shared state events, highway programmes and laws.

## Phase 6. Art

- Landmark sprites generated from reference descriptions (for example with a local ComfyUI
  pipeline) and reduced to the game's pixel grid, replacing the code-drawn stand-ins.
- A building set per era and per region.
- Sound: weather, traffic, an era-appropriate soundtrack.

## Game mechanics still to build

Independent of data. In rough order of value:

1. Power, water and sewer as networks with plants and capacity, not just technologies.
2. Traffic on each route, so widening one freeway moves congestion to the next.
3. Neighbouring towns as rivals and partners (Galveston before and after 1900).
4. Annexation as a decision, once city limits are in.
5. Elections: decisions that voters can overturn, as they did with zoning.
6. Scenario starts: begin in 1901, 1945 or 1982 with the real city in place.

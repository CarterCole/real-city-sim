# Features

| Feature | Where | How to reach it | Check |
|---|---|---|---|
| Growth against history | `js/sim/city.js` `growth()` | Progress panel, top table | `verify.mjs history`, `verify.mjs idle` |
| Real projects on real sites | `js/sim/city.js` `projectTiles`, `siteTile` | Projects panel; hover a card to see the alignment | last lines of `tools/sim_check.mjs` (miles from real site) |
| Floods from real rain | `js/sim/city.js` `_weather` | Flood risk lens; storms in the News panel | flood lines of `tools/sim_check.mjs` against recorded homes |
| Crowding before cars | `js/sim/city.js` `crowdLimit`, `_land` | demand meter tooltip; "crowded" on a block in Look; "No room left within reach of town" in the news | Houston never crowds (history replay unchanged); Denver left to itself crowds from the 1870s: in the browser at `?city=denver&new=1`, turn the council on and run to 1885 |
| Demand meter and panel | `js/ui.js` `demand()`, `p_demand`; the counts come from `_land` in `js/sim/city.js` | click the R C I meter in the top bar | in the browser: `game.tickN(72)`, open the panel; with nothing opened by a railroad the Industry card says there is no land that suits, in red |
| Tour of the screen | `js/ui.js` `tourSteps`, `tour`, `tourGo` | starts after the start screen the first time (`localStorage` key `rcs.tour`); the ? in the top bar after that | remove `rcs.tour`, load `?new=1` with no `pace`, pick a pace: ten steps, arrows step, Esc leaves, no month passes while it is up |
| Land, zoning, buildings | `js/sim/city.js` `apply()` | tools 2 to 5 | in the browser: open land, place a park, adopt Zoning, zone |
| Pace, save, time away | `js/main.js` | pace menu; reload | `?away=7200` at Season pace advances 72 months |

Gotchas

- Downtown is one or two tiles wide at half a mile a tile, so a dozen landmarks share it
  and some are pushed up to a mile and a half away. Airports, the port and campuses land
  within half a tile.
- The historian council borrows against a limit of 1.5 years of revenue. Raising service
  costs or project shares can bankrupt it in the 1850s: rerun `verify.mjs history` after
  touching `data/usa.json`.
- `?pace=` skips the start screen and so never starts the tour by itself: the desktop smoke test and
  scripted runs rely on that.
- Changing the founding-years rush (`s.t < 48` in `_economy`) moves the whole curve,
  because nothing later makes up a lost early decade.

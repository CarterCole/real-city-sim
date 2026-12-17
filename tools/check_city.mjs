// Check a built city pack: does everything the design names exist on the map and in the rules?
//   node tools/check_city.mjs <city>           JSON: ok, errors, warnings. Exit 1 on any error.
//   node tools/check_city.mjs <city> --names   the names a design file can refer to (routes, rail, streams, sprites, technologies)
import { existsSync, readFileSync } from "node:fs";
import { City } from "../js/sim/city.js";
import { SPECIAL_KINDS } from "../js/render/sprites.js";

const args = process.argv.slice(2), id = args.find((a) => !a.startsWith("--"));
if (!id) { console.error("usage: node tools/check_city.mjs <city> [--names]"); process.exit(2); }
const root = new URL("..", import.meta.url), packUrl = new URL(`data/cities/${id}.json`, root);
if (!existsSync(packUrl)) { console.log(JSON.stringify({ ok: false, errors: [`data/cities/${id}.json is missing: run python3 tools/build_city.py ${id}`] }, null, 1)); process.exit(1); }
const pack = JSON.parse(readFileSync(packUrl)), usa = JSON.parse(readFileSync(new URL("data/usa.json", root)));
const techs = new Set(usa.techs.map((t) => t.id));
const count = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, (v.tiles || v).length]));

if (args.includes("--names")) {
  console.log(JSON.stringify({
    routes_tiles: count(pack.routes), rail_octants_tiles: count(pack.rail), streams_tiles: count(pack.streams), light_rail_tiles: (pack.light_rail || []).length,
    arterials_tiles: Object.fromEntries(Object.entries(count(pack.arterials)).filter(([, k]) => k >= 12).sort((x, y) => y[1] - x[1])),
    arterials_note: `${Object.keys(pack.arterials || {}).length} named streets in all; those under 12 tiles are not listed. A project can name them with arterials=[...]`, places: (pack.places || []).filter((p) => p.kind === "city" || p.kind === "town").map((p) => p.name),
    bounds: pack.grid.bounds, sprites: SPECIAL_KINDS, technologies: usa.techs.map((t) => `${t.id} (${t.year}${t.min_pop ? `, ${t.min_pop.toLocaleString()} people` : ""}${(t.needs || []).length ? `, after ${t.needs.join(" and ")}` : ""}${t.needs_flag ? `, flag ${t.needs_flag}` : ""})`),
    weather_years: [Math.min(...Object.keys(pack.weather.years)), Math.max(...Object.keys(pack.weather.years))], storms: pack.storms.length,
  }, null, 1));
  process.exit(0);
}

const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);
const projects = pack.projects || [], events = pack.events || [], pids = new Set(projects.map((p) => p.id));

// the yardstick
const bench = pack.benchmark?.population;
if (!bench || bench.length < 2) err("benchmark.population needs at least two [year, people] points");
else {
  for (let i = 1; i < bench.length; i++) if (bench[i][0] <= bench[i - 1][0]) err(`benchmark years are not increasing at ${bench[i][0]}`);
  if (bench.some((b) => !(b[1] > 0))) err("benchmark has a point with no people");
  const t0 = pack.founded.year + ((pack.founded.month || 1) - 1) / 12;
  if (bench[0][0] > t0 + 1) warn(`the population curve starts in ${bench[0][0]} but the game starts in ${pack.founded.year}: until then the city is held at the first figure (${bench[0][1]}). Add BENCH seed points for the founding years`);
  if (bench[bench.length - 1][0] < new Date().getFullYear() - 6) warn(`the population curve ends in ${bench[bench.length - 1][0]}`);
}
if (!pack.start?.text || /TODO/.test(pack.start.text)) warn("START text is missing or still a TODO");

// everything that can set a flag
const given = new Set(["streetcars_ended", "quarantine"]);
const eachFx = (fn) => { for (const e of events) { if (e.effects) fn(e.effects, e.id); for (const o of e.decision?.options || []) fn(o.effects || {}, e.id); } };
eachFx((fx) => { if (fx.flag) given.add(fx.flag); });
for (const p of projects) for (const f of p.gives?.flags || []) given.add(f);

let city = null;
try { city = new City(pack, usa); } catch (e) { err(`the game cannot load this pack: ${e.message}`); }
const B = pack.grid.bounds, octants = new Set(Object.keys(pack.rail || {}));
const sites = new Map();
for (const p of projects) {
  const at = `project ${p.id}`;
  for (const t of p.needs?.techs || []) if (!techs.has(t)) err(`${at}: needs unknown technology '${t}'`);
  for (const q of p.needs?.projects || []) if (!pids.has(q)) err(`${at}: needs unknown project '${q}'`);
  for (const f of p.needs?.flags || []) if (!given.has(f)) err(`${at}: needs flag '${f}', which no event, decision or project ever sets`);
  for (const r of p.routes || []) if (!pack.routes[r]) err(`${at}: route '${r}' is not on the map (see --names)`);
  for (const r of p.arterials || []) if (!(pack.arterials || {})[r]) err(`${at}: street '${r}' is not on the map (see arterials_tiles in --names)`);
  for (const r of p.rail || []) if (!octants.has(r)) err(`${at}: rail corridor '${r}' is not on the map; there is track toward ${[...octants].join(", ") || "nowhere"}`);
  for (const r of p.streams || []) if (!pack.streams[r]) err(`${at}: stream '${r}' is not on the map (see --names)`);
  if (p.light_rail && !(pack.light_rail || []).length) err(`${at}: there is no light rail or tram track on the map`);
  if (p.sprite && !SPECIAL_KINDS.includes(p.sprite)) err(`${at}: no sprite called '${p.sprite}' (see --names)`);
  const lined = p.routes || p.rail || p.streams || p.light_rail || p.arterials;
  if (lined && city && !city.projectTiles(p).length) err(`${at}: its alignment comes out empty (check sector= and within=)`);
  if (p.site) {
    const [lat, lon] = p.site;
    if (!(lat <= B.north && lat >= B.south && lon >= B.west && lon <= B.east)) err(`${at}: site ${lat}, ${lon} is off the map (${B.south}..${B.north}, ${B.west}..${B.east})`);
    else if (city) { const i = city.siteTile(p); sites.set(i, [...(sites.get(i) || []), p.id]); }
    if (!p.sprite) warn(`${at}: has a site but no sprite`);
  }
  if (!lined && !p.site) warn(`${at}: has neither an alignment nor a site, so nothing is drawn for it`);
  if (!(p.boost >= 0)) err(`${at}: boost is missing`);
  if (p.boost > 0.02) warn(`${at}: boost ${p.boost} is very large (the whole catch-up term is capped at 3% a year)`);
  if (p.year && p.needs?.pop && city && p.needs.pop > 1.05 * city.realPop(p.year)) warn(`${at}: needs ${p.needs.pop} people, more than the real city had in ${p.year}`);
}
for (const [, ids] of sites) if (ids.length > 3) warn(`${ids.length} sited projects share one tile and will be pushed apart: ${ids.join(", ")}`);

const FX = new Set(["growth", "revenue", "money", "months", "flag", "unflag", "end_streetcars", "flood", "adopt", "epidemic", "pop_pct", "shock"]);
eachFx((fx, eid) => {
  for (const k in fx) if (!FX.has(k)) err(`event ${eid}: unknown effect '${k}'`);
  if (fx.adopt && !techs.has(fx.adopt)) err(`event ${eid}: adopts unknown technology '${fx.adopt}'`);
  for (const m of fx.shock?.mitigators || []) if (!pids.has(m) && !techs.has(m)) err(`event ${eid}: shock mitigator '${m}' is neither a project nor a technology`);
  if ((fx.growth || fx.revenue) && !fx.months) warn(`event ${eid}: growth or revenue effect without months lasts one year`);
});
const seen = new Set();
for (const e of events) {
  if (seen.has(e.id)) err(`event id '${e.id}' is used twice`); seen.add(e.id);
  if (!e.year) err(`event ${e.id}: no year`);
  if (e.year < pack.founded.year) warn(`event ${e.id} (${e.year}) is before the game starts and will never fire`);
  if (e.decision) {
    const o = e.decision.options || [];
    if (o.length < 2) err(`event ${e.id}: a decision needs at least two options`);
    if (!o[0]?.historical) err(`event ${e.id}: the first option must be the one the real city chose (historical)`);
    if (o.length && o.every((x) => !Object.keys(x.effects || {}).length)) warn(`event ${e.id}: no option does anything`);
  }
  if (e.skip_if_flag && !techs.has(e.skip_if_flag) && !given.has(e.skip_if_flag)) err(`event ${e.id}: skip_if_flag '${e.skip_if_flag}' is neither a technology nor a flag anything sets`);
}
for (const k in pack.real_adoption || {}) if (!k.endsWith("_note") && !techs.has(k)) err(`real_adoption: unknown technology '${k}'`);
// Before cars a city out of reachable land crowds, up to four times a block's ordinary number. That has been run as far as Denver's size.
if (city) {
  const trolley = typeof pack.real_adoption?.electric_streetcar === "number" ? pack.real_adoption.electric_streetcar : 1890;
  let y = Math.ceil(pack.founded?.year || bench[0][0]);
  while (y < trolley && city.realPop(y) < 150000) y++;
  if (y < trolley) warn(`the real city passed 150,000 people about ${y}, before electric streetcars (${trolley}). The engine has housed about 100,000 on foot and horsecar (a Denver test); a city this large then leaned on cable cars and steam commuter lines the rules do not have, so expect the history replay to fall behind from the ${Math.floor(y / 10) * 10}s (see "Things that are still Houston-shaped" in the add-city skill)`);
}

// A real adoption year the rules cannot honour leaves the history council behind for good, and every project needing that technology unbuilt.
const flagSet = new Set(["streetcars_ended", "quarantine"]);
for (const p of projects) for (const fl of p.gives?.flags || []) flagSet.add(fl);
for (const e of events) { if (e.effects?.flag) flagSet.add(e.effects.flag); for (const o of e.decision?.options || []) if (o.effects?.flag) flagSet.add(o.effects.flag); }
for (const t of usa.techs) {
  const y = pack.real_adoption?.[t.id];
  if (typeof y !== "number") continue;
  const at = `real_adoption.${t.id} = ${y}`;
  if (y < t.year) warn(`${at}: the rules have it invented in ${t.year}, so it cannot be adopted before then`);
  if (t.min_pop && city && city.realPop(y) < t.min_pop * 0.95) warn(`${at}: it needs ${t.min_pop.toLocaleString()} people and the real curve has ${Math.round(city.realPop(y)).toLocaleString()} that year, so the history council adopts it late`);
  for (const nd of t.needs || []) { const yn = pack.real_adoption?.[nd]; if (typeof yn !== "number") warn(`${at}: it comes after '${nd}', which has no real_adoption year, so the history council never gets either`); else if (yn > y) warn(`${at}: it comes after '${nd}', which is dated ${yn}`); }
  if (t.needs_flag && !flagSet.has(t.needs_flag)) warn(`${at}: it waits for the flag '${t.needs_flag}', which nothing in this city sets (a project's gives.flags or an event effect)`);
}
for (const t of usa.techs) if (!t.future && pack.real_adoption && !(t.id in pack.real_adoption) && !(`${t.id}_note` in pack.real_adoption)) warn(`real_adoption has no year for '${t.id}': the player is never ahead of or behind history on it`);
for (const r of pack.highway_routes || []) if (!pack.routes[r]) err(`highway_routes: '${r}' is not on the map (see --names)`);
for (const b of pack.businesses || []) if (b.needs_flag && !given.has(b.needs_flag)) err(`business ${b.id}: waits for flag '${b.needs_flag}', which nothing sets`);
if (!projects.length) warn("no projects: the player has nothing to fund. Run python3 tools/curate.py <city> --draft once the research is in");
if (!events.some((e) => e.decision)) warn("no decisions");
if (!pack.demographics) warn("no demographics");
if (!(pack.businesses || []).length) warn("no businesses");

console.log(JSON.stringify({ ok: !errors.length, city: id, projects: projects.length, events: events.length, errors, warnings }, null, 1));
process.exit(errors.length ? 1 : 0);

// Headless history run: the council does everything in the year the real city did it.
// If the model is fair, this run should stay close to the real population curve.
//   node tools/sim_check.mjs [city] [--mode historian|keepup] [--until 2026] [--quiet]
import { readFileSync } from "node:fs";
import { City } from "../js/sim/city.js";
import { councilStep } from "../js/sim/council.js";

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const id = args[0] && !args[0].startsWith("--") ? args[0] : "houston";
const mode = opt("mode", "historian"), until = +opt("until", 2026), quiet = args.includes("--quiet");
const root = new URL("..", import.meta.url);
const pack = JSON.parse(readFileSync(new URL(`data/cities/${id}.json`, root)));
const usa = JSON.parse(readFileSync(new URL("data/usa.json", root)));
const city = new City(pack, usa);
const t0 = Date.now();
const rows = [], floods = [], notes = [];
const WHY = ["total", "gB", "drivers", "svc", "tax", "cong", "flood", "env", "mods"], why = {}; let whyN = 0; const whyRows = [];
let minMoney = 0, minMoneyYear = 0, stalls = 0, worst = 0;
city.on((type, item) => {
  if (type !== "news") return;
  if (item.cat === "flood" && item.homes) floods.push([item.y, item.m + 1, item.homes, item.title]);
  if (/cannot meet|chance has passed/.test(item.title)) notes.push(`${item.y}: ${item.title}`);
});
const $ = (v) => (Math.abs(v) >= 1e9 ? (v / 1e9).toFixed(1) + "B" : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1) + "M" : Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(0) + "k" : v.toFixed(0));
while (city.year < until) {
  city.s.council = mode; // the utilities ask whether a council is at work
  councilStep(city, mode);
  city.tick();
  const s = city.s;
  for (const k in s.proj) if (s.proj[k].stalled) stalls++;
  { const g = city.growth(); for (const k of WHY) why[k] = (why[k] || 0) + g[k]; whyN++; }
  if (s.money < minMoney) { minMoney = s.money; minMoneyYear = city.year; }
  if (city.month === 0 && (city.year % 10 === 0 || city.year === until)) {
    const real = city.realPop(city.year), g = city.growth();
    worst = Math.max(worst, Math.abs(Math.log(s.pop / real)));
    { const r = { decade_to: city.year }; for (const k of WHY) r[k] = ((why[k] / whyN) * 100).toFixed(2); r.perTile = Math.round(s.pop / Math.max(1, s.stat.platted)); r.vacant = s.stat.vacant; r.developed = (s.stat.developed || 0).toFixed(2); whyRows.push(r); for (const k of WHY) why[k] = 0; whyN = 0; }
    rows.push({
      year: city.year, pop: Math.round(s.pop), real: Math.round(real), "vs real": ((s.pop / real - 1) * 100).toFixed(0) + "%",
      money: $(s.money), "money/rev": (s.money / (s.stat.rev || 1)).toFixed(2), tax: (s.tax * 100).toFixed(2), "rev/yr": $(s.stat.rev || 0), "svc+maint": $((s.stat.svc || 0) + (s.stat.maintYear || 0)), "debt cap": $(city.debtLimit()),
      jobs: Math.round(s.jobs), opened: s.stat.platted, cong: (s.stat.congestion || 0).toFixed(2), cov: Object.values(s.stat.cov || {}).map((v) => v.toFixed(1)).join("/"),
      lead: g.lead.length, lag: g.lag.length, drv: (g.drivers * 100).toFixed(2), short: (s.stat.shortage || 0).toFixed(2),
    });
  }
}
const s = city.s;
if (!quiet) console.table(rows);
if (args.includes("--why")) console.table(whyRows);
const built = Object.entries(s.proj).filter(([, st]) => st.done).length, total = pack.projects.length;
const g = city.growth();
console.log(JSON.stringify({
  city: id, mode, ended: city.year, seconds: ((Date.now() - t0) / 1000).toFixed(1), pop: Math.round(s.pop), real: Math.round(city.realPop()),
  worst_gap_pct: Math.round((Math.exp(worst) - 1) * 100), min_money: $(minMoney), min_money_year: minMoneyYear, stalled_project_months: stalls,
  projects_built: `${built}/${total}`, techs: Object.keys(s.techs).length + "/" + usa.techs.length, zoning: s.zoning, businesses_open: Object.values(s.biz).filter((b) => b.tile != null && !b.gone).length,
  still_lagging: g.lag.map((l) => l.id).join(" "), notes,
}, null, 1));
console.log("floods (year, month, homes): " + floods.filter((f) => f[2] > 300).map((f) => `${f[0]}-${f[1]}: ${f[2].toLocaleString()}`).join("; "));
const realFloods = pack.weather_notes || {};
for (const k of Object.keys(realFloods).sort((x, y) => parseFloat(x) - parseFloat(y))) if (/homes/.test(realFloods[k])) console.log(`  real ${k}: ${realFloods[k]}`);

// Sited works must stand where the real ones do: report how far each landed from its real coordinates.
const B = pack.grid.bounds, N = city.n, milesPerTile = pack.grid.tile_miles || 0.5;
const off = [];
for (const p of pack.projects) {
  const st = s.proj[p.id];
  if (!p.site || !st || st.tile == null) continue;
  const rx = ((p.site[1] - B.west) / (B.east - B.west)) * N, ry = ((B.north - p.site[0]) / (B.north - B.south)) * N;
  const d = Math.hypot((st.tile % N) + 0.5 - rx, Math.floor(st.tile / N) + 0.5 - ry) * milesPerTile;
  off.push([p.short || p.name, d, p.sprite]);
}
off.sort((a, b) => b[1] - a[1]);
console.log(`sited works: ${off.length} placed; furthest from its real coordinates: ${off.slice(0, 4).map(([nm, d]) => `${nm} ${d.toFixed(1)} mi`).join("; ")}`);
for (const hit of off.filter((o) => o[2] === "airport")) console.log(`  ${hit[0]}: ${hit[1].toFixed(2)} miles from the real site`);

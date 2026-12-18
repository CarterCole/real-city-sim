// Writes data/cities/index.json, the list of cities the game offers on its start screen.
//   node tools/city_index.mjs           write it (tools/build_city.py does this after each build)
//   node tools/city_index.mjs --check   exit 1 if it does not match the packs
//
// A city with projects is a researched one; a city with none is a map, weather and a
// population curve only, and the picker says so. Researched cities come first.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = new URL("../data/cities/", import.meta.url), file = new URL("index.json", dir);
const entries = readdirSync(dir).filter((f) => /^[a-z0-9]+\.json$/.test(f) && f !== "index.json") // <id>.towers.json and the like are not packs
.map((f) => {
  const p = JSON.parse(readFileSync(new URL(f, dir)));
  return { id: p.id, name: p.name, state: p.state, founded: p.founded.year, projects: (p.projects || []).length, decisions: (p.events || []).filter((e) => e.decision).length };
}).sort((a, b) => (b.projects > 0) - (a.projects > 0) || a.name.localeCompare(b.name));
const text = "[\n" + entries.map((e) => " " + JSON.stringify(e)).join(",\n") + "\n]\n";

if (process.argv.includes("--check")) {
  const ok = existsSync(file) && readFileSync(file, "utf8") === text;
  console.log(JSON.stringify({ ok, cities: entries.length, errors: ok ? [] : ["data/cities/index.json does not match the packs: run node tools/city_index.mjs"] }, null, 1));
  process.exit(ok ? 0 : 1);
}
writeFileSync(file, text);
console.log(`wrote data/cities/index.json: ${entries.map((e) => e.id).join(", ")}`);

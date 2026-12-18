// Check every city pack in data/cities, the way a pull request is checked.
//   node tools/check_all.mjs            every city
//   node tools/check_all.mjs denver     just these
//
// Every pack must pass tools/check_city.mjs. A pack with projects is a researched city, so it
// must also replay its own history (within 20% of the real population every decade and 5% at
// the end) and fall far behind when nothing is funded. A pack with no projects is a map and
// a population curve only, and is not replayed. Exit 1 if anything fails.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const verify = ".claude/skills/verify-real-city-sim/verify.mjs";
const all = readdirSync(new URL("../data/cities/", import.meta.url)).filter((f) => /^[a-z0-9]+\.json$/.test(f) && f !== "index.json").map((f) => f.slice(0, -5)).sort();
const ids = process.argv.slice(2).length ? process.argv.slice(2) : all;

// Each tool prints JSON and exits 1 on failure; either way the JSON is what we want.
const run = (args) => {
  try { return JSON.parse(execFileSync("node", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 })); }
  catch (e) { try { return JSON.parse(e.stdout); } catch { return { ok: false, errors: [String(e.stderr || e.message).trim().split("\n").pop()] }; } }
};

let failed = 0;
const step = (city, name, r, detail) => {
  const problems = [...(r.errors || []), ...(r.fails || [])];
  console.log(`${r.ok ? "ok  " : "FAIL"} ${city.padEnd(14)} ${name.padEnd(8)} ${r.ok ? detail : problems.join("; ")}`);
  if (!r.ok) failed++;
};

const doctor = run([verify, "doctor"]);
step("(project)", "doctor", { ok: doctor.ok, errors: (doctor.checks || []).filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`) }, `${(doctor.checks || []).length} checks`);

const index = run(["tools/city_index.mjs", "--check"]);
step("(project)", "cities", index, `${index.cities} cities in the start screen's list`);

for (const id of ids) {
  if (!all.includes(id)) { step(id, "pack", { ok: false, errors: [`data/cities/${id}.json is missing`] }); continue; }
  const pack = JSON.parse(readFileSync(new URL(`../data/cities/${id}.json`, import.meta.url)));
  if (pack.id !== id) step(id, "pack", { ok: false, errors: [`the pack's id is "${pack.id}" but the file is ${id}.json`] });
  const c = run(["tools/check_city.mjs", id]);
  step(id, "pack", c, `${c.projects} projects, ${c.events} events, ${(c.warnings || []).length} warnings`);
  if (!(pack.projects || []).length) { console.log(`    ${id.padEnd(14)} map and population curve only: history is not replayed`); continue; }
  const h = run([verify, "history", id]);
  step(id, "history", h, h.summary ? `ends at ${h.summary.pop.toLocaleString("en-US")} against a real ${h.summary.real.toLocaleString("en-US")}, worst decade ${h.summary.worst_gap_pct}% off` : "");
  const idle = run([verify, "idle", id]);
  step(id, "idle", idle, `funding nothing ends at ${Number(idle.pop).toLocaleString("en-US")}`);
}
console.log(failed ? `\n${failed} check${failed > 1 ? "s" : ""} failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);

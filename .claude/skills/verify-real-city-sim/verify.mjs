#!/usr/bin/env node
// Control CLI for checking Real City Sim. JSON out; exit code 1 when a check fails.
//   node .claude/skills/verify-real-city-sim/verify.mjs doctor
//   node .claude/skills/verify-real-city-sim/verify.mjs history [city]
//   node .claude/skills/verify-real-city-sim/verify.mjs idle [city]
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const [cmd, city = "houston"] = process.argv.slice(2);
const out = (o) => { console.log(JSON.stringify(o, null, 1)); process.exit(o.ok ? 0 : 1); };
const run = (bin, args) => execFileSync(bin, args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
const summary = (text) => JSON.parse(text.slice(text.indexOf("\n{") + 1, text.indexOf("\n}") + 2));

if (cmd === "doctor") {
  const checks = [];
  const add = (name, fn) => { try { checks.push({ name, ok: true, detail: fn() }); } catch (e) { checks.push({ name, ok: false, detail: String(e.message || e).split("\n")[0] }); } };
  add("node 18 or newer", () => { const v = Number(process.versions.node.split(".")[0]); if (v < 18) throw new Error(`node ${process.versions.node}: install Node 18+`); return process.versions.node; });
  add("python3", () => run("python3", ["--version"]).trim());
  for (const f of ["js/main.js", "js/ui.js", "js/sim/city.js", "js/sim/council.js", "js/render/view.js", "js/render/sprites.js"]) add(`syntax ${f}`, () => { run("node", ["--check", f]); return "ok"; });
  add("national rules parse", () => { const u = JSON.parse(readFileSync(join(root, "data/usa.json"), "utf8")); return `${u.techs.length} technologies`; });
  add(`city pack ${city}`, () => {
    const f = join(root, `data/cities/${city}.json`);
    if (!existsSync(f)) throw new Error(`missing: run python3 tools/build_city.py ${city}`);
    const p = JSON.parse(readFileSync(f, "utf8"));
    return `${p.projects.length} projects, ${p.events.length} events, ${(p.businesses || []).length} businesses, demographics ${p.demographics ? "yes" : "no"}`;
  });
  out({ ok: checks.every((c) => c.ok), checks });
} else if (cmd === "history") {
  // The council that does what the real city did must land near the real city.
  const s = summary(run("node", ["tools/sim_check.mjs", city, "--quiet"]));
  const end = Math.abs(s.pop / s.real - 1) * 100;
  const fails = [];
  if (s.worst_gap_pct > 20) fails.push(`worst decade gap ${s.worst_gap_pct}% is over 20%`);
  if (end > 5) fails.push(`final population is ${end.toFixed(1)}% from the real one (limit 5%)`);
  if (s.stalled_project_months > 0) fails.push(`${s.stalled_project_months} project-months stalled for want of money`);
  out({ ok: !fails.length, fails, summary: s });
} else if (cmd === "idle") {
  // A player who funds nothing must end far behind: otherwise choices do not matter.
  const s = summary(run("node", ["tools/sim_check.mjs", city, "--mode", "keepup", "--quiet"]));
  const share = s.pop / s.real;
  out({ ok: share < 0.25, fails: share < 0.25 ? [] : [`doing nothing still reaches ${(share * 100).toFixed(0)}% of the real city`], pop: s.pop, real: s.real });
} else {
  console.error("usage: verify.mjs doctor | history [city] | idle [city]\n  doctor   files parse and the city pack is built\n  history  replay the real city's choices; fail if it strays from the record\n  idle     replay with nothing funded; fail if that still keeps up");
  process.exit(2);
}

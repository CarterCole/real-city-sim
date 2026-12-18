// Power, water and sewage. Plants stand on the real plant sites from the map (the small early
// works may also go beside water, or for power on any real street), and lines and mains run only
// along real streets. They are a self-supporting utility with its own fund, filled by rates, so
// the city's treasury is left alone. When the council is working it keeps them up by itself;
// when it does nothing, that is the player's job, and a town left short stops growing.

import { USE } from "./city.js";
import { lerpSeries, clamp } from "./util.js";
import { demandMult } from "./civics.js";

export const KINDS = ["power", "water", "sewage"];
export const PLANT_BASE = 200; // bld codes from here up are plants, by their place in usa.utilities.plants

const layerOf = (city, kind) => (kind === "power" ? city.wire : city.pipe);

export function setup(city) {
  const s = city.s;
  const fresh = !s.plants;
  s.plants ||= [];
  s.util ||= { fund: 0, rate: 1, short: {}, cap: {}, dem: {}, cov: {} };
  city.covered = new Uint8Array(city.n2); // bit per kind
  if (!city.usa.utilities) return;
  // A save from before utilities existed gets what its town would already have built.
  if (fresh && s.t > 0) { layAll(city); autoBuild(city, true); }
}

export const active = (city, kind) => city.has(city.usa.utilities.kinds[kind].tech);
export const plantType = (city, id) => city.usa.utilities.plants.find((p) => p.id === id);

export function demand(city, kind) {
  const d = city.usa.utilities.kinds[kind], per = lerpSeries(d.demand, city.year);
  const people = city.s.pop + city.s.jobs * 0.5;
  return ((people * per) / (kind === "power" ? 1000 : 1e6)) * demandMult(city, kind); // MW, or million gallons a day
}

const retired = (city, p) => city.year - p.y >= (city.usa.utilities.life || 60);
export function capacity(city, kind) {
  let c = 0;
  for (const p of city.s.plants) { const t = plantType(city, p.t); if (t && t.kind === kind && !retired(city, p)) c += t.size; }
  return c;
}

export function plantCost(city, t) { return t.size * city.usa.utilities.kinds[t.kind].cost * city.ipc(); }
export function lineCost(city, tool) { return city.usa.utilities.lines[tool] * city.ipc(); }

// How far the utility will borrow against its rates.
export function creditLeft(city) {
  const u = city.usa.utilities, ipc = city.ipc();
  let lim = 0;
  for (const k of KINDS) if (active(city, k)) {
    const small = Math.min(...u.plants.filter((p) => p.kind === k && available(city, p)).map((p) => p.size), Infinity);
    lim += demand(city, k) * u.kinds[k].cost * ipc * 1.5 + (isFinite(small) ? small * u.kinds[k].cost * ipc * 3 : 0);
  }
  return city.s.util.fund + lim;
}

export function available(city, t) {
  return city.year >= t.from && (!t.to || city.year <= t.to) && active(city, t.kind) && (!t.needs || city.has(t.needs));
}

// ------------------------------------------------------------------ where things may go

export function realSites(city, kind) {
  const n = city.n, list = city.pack.utilities?.[kind] || [];
  return list.map((p) => p.tile).filter((i) => i >= 0 && i < n * n);
}

const around = (city, i, r, test) => {
  const n = city.n, x = i % n, y = (i / n) | 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (city.inMap(x + dx, y + dy) && test((y + dy) * n + x + dx)) return true;
  return false;
};

// Is there a right of way here: a street that is paved, or one the real map has.
export const onStreet = (city, i) => city.road[i] > 0 || city.realSet("road", 1).has(i);

export function siteProblem(city, t, i) {
  if (city.water[i] === 1) return "Not in open water";
  if (city.use[i] === USE.SPECIAL || city.bld[i] || city.s.marks[i] != null) return "Something already stands there";
  const sites = realSites(city, t.kind);
  if (sites.some((j) => around(city, j, 1, (k) => k === i))) return null;
  if (!t.early && sites.length) return `A ${t.name.toLowerCase()} goes on one of the real sites marked on the map`;
  if (!around(city, i, 1, (k) => onStreet(city, k))) return "It has to stand on a real street";
  if (t.kind !== "power" && !around(city, i, 3, (k) => city.water[k])) return "It has to stand beside water";
  return null;
}

export function place(city, id, i, free) {
  const t = plantType(city, id), s = city.s;
  if (!t || !available(city, t)) return { ok: false, why: "That plant cannot be built now" };
  const why = siteProblem(city, t, i);
  if (why) return { ok: false, why };
  const cost = plantCost(city, t);
  if (!free && cost > creditLeft(city)) return { ok: false, why: "The utility cannot borrow that much", cost };
  s.util.fund -= free === "gift" ? 0 : cost;
  city._evict(i);
  city.use[i] = USE.SPECIAL; city.built[i] = city.year; city.cond[i] = 100; city.plat[i] = 1;
  city.bld[i] = PLANT_BASE + city.usa.utilities.plants.indexOf(t);
  s.plants.push({ t: id, i, y: city.year });
  city.touch(i);
  return { ok: true, cost, count: 1 };
}

export function remove(city, i) {
  const k = city.s.plants.findIndex((p) => p.i === i);
  if (k >= 0) city.s.plants.splice(k, 1);
}

// ------------------------------------------------------------------ who is served

export function coverage(city) {
  const n = city.n, r = city.usa.utilities.reach ?? 3;
  city.covered.fill(0);
  KINDS.forEach((kind, bit) => {
    const layer = layerOf(city, kind), seen = new Uint8Array(city.n2), q = [];
    const mark = (i, reach) => around(city, i, reach, (k) => { city.covered[k] |= 1 << bit; return false; });
    for (const p of city.s.plants) {
      if (plantType(city, p.t)?.kind !== kind || retired(city, p)) continue;
      mark(p.i, r);
      around(city, p.i, 2, (k) => { if (layer[k] && !seen[k]) { seen[k] = 1; q.push(k); } return false; });
    }
    while (q.length) {
      const i = q.pop();
      mark(i, r);
      around(city, i, 1, (k) => { if (layer[k] && !seen[k]) { seen[k] = 1; q.push(k); } return false; });
    }
  });
}

const auto = (city) => city.s.council !== "off";

export function update(city) {
  const s = city.s;
  if (!city.usa.utilities) return;
  if (!auto(city)) coverage(city);
  else city.covered.fill(7); // the council's crews connect everyone
  let total = 0;
  const on = [0, 0, 0];
  for (let i = 0; i < city.n2; i++) {
    const p = city.pop[i] + city.jobs[i];
    if (!p) continue;
    total += p;
    for (let b = 0; b < 3; b++) if (city.covered[i] & (1 << b)) on[b] += p;
  }
  KINDS.forEach((k, b) => {
    const kd = city.usa.utilities.kinds[k], dem = demand(city, k), cap = capacity(city, k), cov = total ? on[b] / total : 1;
    const served = cov * Math.min(1, cap / Math.max(1e-9, dem * cov));
    s.util.dem[k] = dem; s.util.cap[k] = cap; s.util.cov[k] = cov;
    // a new service gets a few years before anyone holds its absence against the city
    const due = active(city, k) && (s.t - s.techs[kd.tech]) / 12 >= (city.usa.utilities.grace_years ?? 5);
    s.util.short[k] = due && dem > 0 ? clamp(1 - served, 0, 1) : 0;
  });
}

export function penalty(city) {
  const u = city.usa.utilities;
  if (!u || !city.s.util) return 0;
  let p = 0;
  for (const k of KINDS) p -= u.kinds[k].penalty * (city.s.util.short[k] || 0);
  return p - (u.rate_penalty || 0) * ((city.s.util.rate ?? 1) - 1);
}

// ------------------------------------------------------------------ the month

export function monthly(city) {
  const s = city.s, u = city.usa.utilities;
  if (!u) return;
  const ipc = city.ipc();
  let income = 0; // a year's rates
  for (const k of KINDS) if (active(city, k)) income += Math.min(s.util.cap[k] || 0, demand(city, k)) * u.kinds[k].cost * ipc * u.return_rate * s.util.rate;
  s.util.income = income;
  // a utility does not hoard: beyond a few years of rates, the surplus goes back to the customers
  s.util.fund = Math.min(s.util.fund + income / 12, Math.max(s.util.fund, income * 6));
  if (auto(city) && (city.month === 0 || KINDS.some((k) => active(city, k) && !capacity(city, k)))) { layAll(city); autoBuild(city); }
  if (city.month === 0) {
    update(city);
    const msg = { power: ["Brownouts", "without reliable power"], water: ["The taps run low", "without piped water"], sewage: ["Sewage in the streets", "without a sewer that works"] };
    for (const k of KINDS) if (s.util.short[k] > 0.08) city.news({ title: msg[k][0], text: `${Math.round(s.util.short[k] * 100)}% of the town is ${msg[k][1]}. Build a plant, or run lines from one (the Utilities tool).`, cat: "disaster" });
    for (const p of s.plants) if (city.year - p.y === (u.life || 60)) city.news({ title: `The ${plantType(city, p.t).name.toLowerCase()} of ${p.y} is worn out`, text: "It produces nothing now. Clear it and build its replacement.", cat: "economy" });
  }
}

// Crews put lines and mains along every paved street.
function layAll(city) {
  const power = active(city, "power"), pipes = active(city, "water") || active(city, "sewage");
  for (let i = 0; i < city.n2; i++) if (city.road[i]) { if (power) city.wire[i] = 1; if (pipes) city.pipe[i] = 1; }
}

// The council's engineers: enough plant for the demand, with some to spare.
export function autoBuild(city, gift) {
  const s = city.s, u = city.usa.utilities;
  for (const k of KINDS) {
    if (!active(city, k)) continue;
    for (let tries = 0; tries < 24; tries++) {
      const need = demand(city, k) * 1.15;
      if (capacity(city, k) >= need && capacity(city, k) > 0) break;
      const types = u.plants.filter((t) => t.kind === k && available(city, t));
      if (!types.length) break;
      // the smallest that covers the gap, but no smaller than a quarter of the whole need; else the biggest there is
      types.sort((a, b) => a.size - b.size);
      const want = Math.max(need - capacity(city, k), need / 4);
      const t = types.find((x) => x.size >= want) || types[types.length - 1];
      const dead = s.plants.find((p) => plantType(city, p.t)?.kind === k && retired(city, p));
      if (dead) { city.use[dead.i] = USE.EMPTY; city.bld[dead.i] = 0; city.touch(dead.i); remove(city, dead.i); }
      const i = bestSite(city, t);
      if (i < 0 || !place(city, t.id, i, gift ? "gift" : true).ok) break;
    }
  }
}

function bestSite(city, t) {
  const n = city.n, c = city.s.center, cx = c % n, cy = (c / n) | 0;
  const far = (i) => Math.hypot((i % n) - cx, ((i / n) | 0) - cy);
  const free = (i) => !siteProblem(city, t, i);
  const real = realSites(city, t.kind).filter(free).sort((a, b) => far(a) - far(b));
  if (real.length) return real[0];
  // no real site left: beside a street, out of downtown, on empty ground if there is any
  const all = [...city.realSet("road", 1)].filter((i) => far(i) >= 3);
  all.sort((a, b) => (city.use[a] === USE.EMPTY ? 0 : 1) - (city.use[b] === USE.EMPTY ? 0 : 1) || far(a) - far(b));
  const early = { ...t, early: true };
  return all.find((i) => !siteProblem(city, early, i) && (t.early || !realSites(city, t.kind).length)) ?? all.find((i) => !siteProblem(city, early, i)) ?? -1;
}

// The simulation. One step is one game month. No DOM: runs in the browser and under node.
//
// The idea in one paragraph: the city's real population curve is the tide. Each month the
// city grows at the rate the real city grew that month, plus or minus what you have done
// differently: every technology and project has the year the real city got it, and being
// ahead of that year adds growth while being behind takes it away. Growth only lands where
// there is platted land within about half an hour of work at the speed of the day, so the
// shape of the city follows the transport you build. Real monthly weather falls on the real
// terrain, and what floods depends on where you let people build.

import * as utilities from "./utilities.js";
import * as civics from "./civics.js";
import { rng32, hash2, lerpSeries, logSeries, clamp, Heap, b64, unb64 } from "./util.js";

export const USE = { EMPTY: 0, R: 1, C: 2, I: 3, SPECIAL: 4 };
export const ZONE = { ANY: 0, R_LOW: 1, R: 2, C: 3, I: 4 };
export const TUNE = {
  // stage in feet = k * (inches of 3-day rain * runoff - what the bayous can carry) ^ pow
  flood: { k: 0.9, pow: 0.27, cap: 5.2, dist: 1.35, runoff: 1.2, paved: 0.5 },
  baselineFlood: 0.003, floodGrowth: 0.5, floodMin: -0.012, floodMax: 0.0015, nuisNorm: 0.2, covFull: 0.86, congNorm: 0.6, growthFloor: -0.1,
  crowdMax: 4, // before cars, with no land left in reach, a block holds up to this many times its ordinary number (families doubling up, boarders, tenements)

  taxGrowth: 0.25, svcGrowth: 0.004, churn: 0.0025, debtLimitYears: 1.5, driverCap: 0.03, townPop: 6000,
};

const SAVE_ARRAYS = [
  ["road", Uint8Array], ["rail", Uint8Array], ["transit", Uint8Array], ["plat", Uint8Array], ["zone", Uint8Array],
  ["use", Uint8Array], ["pop", Float32Array], ["jobs", Float32Array], ["built", Uint16Array], ["cond", Uint8Array],
  ["drain", Uint8Array], ["bld", Uint16Array], ["fmem", Uint8Array], ["wip", Uint8Array],
  ["wire", Uint8Array], ["pipe", Uint8Array],
];

export class City {
  constructor(pack, usa, save) {
    this.pack = pack;
    this.usa = usa;
    const n = (this.n = pack.grid.size);
    const n2 = (this.n2 = n * n);
    this.tileMi = pack.grid.tile_miles;
    this.water = Uint8Array.from(pack.grid.water, Number);
    this.veg = Uint8Array.from(pack.grid.veg, Number);
    this.elev = Int16Array.from(pack.grid.elev_ft);
    for (const [name, T] of SAVE_ARRAYS) this[name] = new T(n2);
    // derived, rebuilt on load
    this.access = new Float32Array(n2).fill(999);
    this.hand = new Float32Array(n2);
    this.amen = new Float32Array(n2);
    this.nuis = new Float32Array(n2);
    this.fwNear = new Uint8Array(n2);
    this.junc = new Float32Array(n2);
    this.railNear = new Uint8Array(n2);
    this.portNear = new Uint8Array(n2);
    this.depth = new Float32Array(n2); // last flood depth, for drawing
    this._w = new Float32Array(n2);
    this._room = new Float32Array(n2);
    this._crowdRoom = new Float32Array(n2);
    this._over = new Float32Array(n2);
    this.cover = new Uint8Array(n2); // bit per service: which tiles a school, station or hospital reaches
    this.det = new Uint8Array(n2);   // near a detention basin
    this.artTiles = Int32Array.from(new Set(Object.values(pack.arterials || {}).flat()));
    this.artCursor = 0;
    this.techById = Object.fromEntries(usa.techs.map((t) => [t.id, t]));
    this.projById = Object.fromEntries((pack.projects || []).map((p) => [p.id, p]));
    this.bench = pack.benchmark.population;
    this.recordEnd = this.bench[this.bench.length - 1][0]; // the last year the real curve has a figure for
    this._trend = this._benchTrend();
    this.listeners = [];
    this.dirtyTiles = new Set();
    this.allDirty = true;
    this._buildHand();
    this._heat = this._heatIndex();
    if (save) this._load(save);
    else this._found();
    this.s.marks = this.s.marks || {};
    utilities.setup(this);
    { // radial highway tiles, nearest first
      const n1 = this.n, c = this.s.center, cx = c % n1, cy = (c / n1) | 0, set = new Set();
      for (const ref of pack.highway_routes || []) for (const i of pack.routes[ref]?.tiles || []) set.add(i);
      this.hwTiles = [...set].sort((a, b) => Math.hypot((a % n1) - cx, ((a / n1) | 0) - cy) - Math.hypot((b % n1) - cx, ((b / n1) | 0) - cy));
    }
    this._deriveStatic();
    this.recomputeAccess();
    this._yearly(true);
  }

  // ---------------------------------------------------------------- time & prices
  get year() { return this.pack.founded.year + Math.floor((this.pack.founded.month - 1 + this.s.t) / 12); }
  get month() { return (this.pack.founded.month - 1 + this.s.t) % 12; } // 0..11
  get yearFrac() { return this.year + (this.month + 0.5) / 12; }
  // Wages and prices keep climbing past the last figure on record, at the pace data/usa.json gives for the future.
  ipc(y = this.yearFrac) {
    const pts = this.usa.income_per_capita.points, last = pts[pts.length - 1];
    return y <= last[0] ? lerpSeries(pts, y) : last[1] * Math.exp((this.usa.future?.income_growth ?? 0) * (y - last[0]));
  }
  cpi(y = this.year) {
    const c = this.pack.cpi.years;
    if (c[y] != null) return c[y];
    const last = (this._cpiLast ??= Math.max(...Object.keys(c).map(Number)));
    return y < last ? c[last] : c[last] * Math.exp((this.usa.future?.price_growth ?? 0) * (y - last));
  }
  // The yardstick. Up to the end of the record it is the real population. Past it there is no history to follow,
  // so it becomes a projection: the growth rate of the record's last years, fading over a generation toward the long-run rate.
  realPop(y = this.yearFrac) {
    const dt = y - this.recordEnd;
    if (dt <= 0) return logSeries(this.bench, y);
    const F = this.usa.future || {}, gInf = F.long_run_growth ?? 0, tau = F.fade_years ?? 30;
    return this.bench[this.bench.length - 1][1] * Math.exp(gInf * dt + (this._trend - gInf) * tau * (1 - Math.exp(-dt / tau)));
  }
  _benchTrend() {
    const F = this.usa.future || {}, b = this.bench, [y1, p1] = b[b.length - 1];
    const y0 = Math.max(b[0][0], y1 - (F.trend_years ?? 10));
    if (y1 <= y0) return 0;
    return clamp(Math.log(p1 / Math.max(1, logSeries(b, y0))) / (y1 - y0), F.trend_min ?? -0.01, F.trend_max ?? 0.025);
  }
  // The yardstick as points for a chart: the real record, then one projected point a year up to y.
  benchTo(y) {
    const out = this.bench.slice();
    for (let yy = Math.floor(this.recordEnd) + 1; yy <= y; yy++) out.push([yy, Math.round(this.realPop(yy))]);
    return out;
  }
  // True once the game has run past the real record: from here "real" figures are projections.
  beyondRecord(y = this.year) { return y > this.recordEnd; }
  has(tech) { return this.s.techs[tech] !== undefined; }
  flag(f) { return !!this.s.flags[f]; }
  idx(x, y) { return y * this.n + x; }
  inMap(x, y) { return x >= 0 && y >= 0 && x < this.n && y < this.n; }

  // ---------------------------------------------------------------- founding & saves
  _found() {
    const p = this.pack, n = this.n;
    const st = p.start || {};
    this.s = {
      v: 1, city: p.id, seed: (Math.random() * 2 ** 31) | 0, t: 0, pace: this.usa.pace.default, lastReal: Date.now(),
      money: st.funds ?? 3000, tax: this.usa.services.tax_default, svc: { safety: 1, health: 1, schools: 1, works: 1 },
      pop: 0, jobs: 0, techs: {}, techWip: {}, proj: {}, flags: {}, mods: [], fired: {}, pending: [], decided: {},
      news: [], queue: [], biz: {}, groups: null, hist: [], census: [], council: "off",
      stat: {}, lost: 0, zoning: false, started: Date.now(), marks: {},
    };
    let c = st.center ? this.idx(st.center[0], st.center[1]) : this.idx(n >> 1, n >> 1);
    if (this.water[c] === 1) c = this._nearestLand(c);
    this.s.center = c;
    const cx = c % n, cy = (c / n) | 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const i = this.idx(cx + dx, cy + dy);
      if (this.water[i] !== 1) { this.plat[i] = 1; this.cond[i] = 80; }
    }
    this.road[c] = 1;
    this.use[c] = USE.R; this.pop[c] = st.pop ?? 12; this.built[c] = this.year; this.s.pop = this.pop[c];
    this.news({ title: `${p.name} is founded`, text: st.text || `A townsite is surveyed in ${p.county}, ${p.state}.`, cat: "founding", big: true });
  }

  _nearestLand(c) {
    const n = this.n, cx = c % n, cy = (c / n) | 0;
    for (let r = 1; r < n; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, y = cy + dy;
      if (this.inMap(x, y) && this.water[this.idx(x, y)] === 0) return this.idx(x, y);
    }
    return c;
  }

  toJSON() {
    const out = { s: this.s, a: {} };
    for (const [name] of SAVE_ARRAYS) out.a[name] = b64(this[name]);
    return out;
  }

  _load(save) {
    this.s = save.s;
    for (const [name, T] of SAVE_ARRAYS) if (save.a[name]) this[name] = unb64(save.a[name], T);
  }

  news(item) {
    item.t = this.s.t; item.y = this.year; item.m = this.month;
    this.s.news.push(item);
    if (this.s.news.length > 400) this.s.news.splice(0, this.s.news.length - 400);
    for (const f of this.listeners) f("news", item);
  }

  on(f) { this.listeners.push(f); }
  emit(type, data) { for (const f of this.listeners) f(type, data); }
  touch(i) { this.dirtyTiles.add(i); }

  // ---------------------------------------------------------------- static terrain derivations
  _buildHand() {
    // Height above the nearest water, in feet, plus a little per tile of distance: how much
    // water has to rise before this tile is wet.
    const n = this.n, n2 = this.n2, dist = new Int16Array(n2).fill(-1), src = new Int32Array(n2), q = new Int32Array(n2);
    let h = 0, t = 0;
    for (let i = 0; i < n2; i++) if (this.water[i]) { dist[i] = 0; src[i] = i; q[t++] = i; }
    while (h < t) {
      const i = q[h++], x = i % n, y = (i / n) | 0;
      for (let k = 0; k < 4; k++) {
        const xx = x + (k === 0) - (k === 1), yy = y + (k === 2) - (k === 3);
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx;
        if (dist[j] < 0) { dist[j] = dist[i] + 1; src[j] = src[i]; q[t++] = j; }
      }
    }
    this.wdist = dist;
    for (let i = 0; i < n2; i++) {
      const d = dist[i] < 0 ? 40 : dist[i];
      const rise = dist[i] < 0 ? 20 : Math.max(0, this.elev[i] - this.elev[src[i]]);
      this.hand[i] = this.water[i] ? 0 : rise * 0.6 + TUNE.flood.dist * d;
    }
  }

  _heatIndex() {
    // Mean July-August high from the pack's real weather: scales how much air conditioning matters.
    let sum = 0, k = 0;
    const ys = this.pack.weather.years;
    for (const y in ys) for (const m of [6, 7]) { const r = ys[y][m]; if (r && r[3] != null) { sum += r[3]; k++; } }
    return k ? clamp((sum / k - 80) / 12, 0, 1.3) : 0.5;
  }

  _freezeLine() {
    // A hard freeze is a night about ten degrees colder than this city's usual coldest night of the year
    // (16F in Houston, far below zero in Denver), not a fixed temperature.
    const ys = this.pack.weather.years, src = this.pack.weather.source_by_year || {}, mins = [];
    for (const y in ys) {
      if (src[y] !== "era5") continue;
      let lo = Infinity;
      for (const r of ys[y]) if (r && r[4] != null && r[4] < lo) lo = r[4];
      if (lo < Infinity) mins.push(lo);
    }
    if (mins.length < 10) return -Infinity;
    mins.sort((x, y) => x - y);
    return mins[mins.length >> 1] - 10;
  }

  _deriveStatic() {
    const n = this.n;
    this.portNear.fill(0);
    for (let i = 0; i < this.n2; i++) {
      if (this.water[i]) continue;
      const x = i % n, y = (i / n) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (this.inMap(xx, yy) && this.water[yy * n + xx] === 1) this.portNear[i] = 1;
      }
    }
    // navigable channel tiles (a project can mark more)
    const ch = this.pack.channel_tiles || [];
    for (const i of ch) {
      const x = i % n, y = (i / n) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (this.inMap(xx, yy) && !this.water[yy * n + xx]) this.portNear[yy * n + xx] = 1;
      }
    }
  }

  // ---------------------------------------------------------------- travel time
  speeds() {
    // mph by road level and for transit, at today's technology
    const s = this.s, yr = this.yearFrac;
    let road = [0, 3.5, 4.5, 5, 5, 5, 5];
    let local = 3;
    if (this.has("automobile")) {
      const since = (s.t - s.techs.automobile) / 12;
      const share = clamp(since / 22, 0.08, 1); // car ownership takes a generation
      const auto = this.techById.automobile.speed.road;
      const cong = s.stat.congestion || 0;
      road = road.map((v, l) => {
        let a = auto[l];
        if (l >= 4) a /= 1 + 0.9 * Math.max(0, cong - 0.8) ** 1.5;
        else if (l === 3) a /= 1 + 0.35 * Math.max(0, cong - 0.9);
        return v + (a - v) * share;
      });
      local = 3 + 9 * share;
    }
    let transit = 0;
    for (const id of ["horsecar", "electric_streetcar"]) if (this.has(id)) transit = this.techById[id].speed.transit;
    void yr;
    return { road, local, transit, lrt: this.has("light_rail") ? 20 : 0 };
  }

  recomputeAccess() {
    const n = this.n, n2 = this.n2, acc = this.access, sp = this.speeds();
    const { road, rail, transit, plat, water } = this;
    // speed on each tile
    const v = this._w;
    for (let i = 0; i < n2; i++) {
      if (water[i] === 1 && !road[i]) { v[i] = 0; continue; }
      let s = plat[i] ? sp.local : Math.max(this.veg[i] ? 2 : 2.6, sp.local * 0.6 - 1); // county roads once there are cars
      if (water[i] === 2 && !road[i]) s = 0.8; // fording a bayou
      if (road[i]) s = Math.max(s, sp.road[road[i]]);
      if (transit[i] === 1 && sp.transit) s = Math.max(s, sp.transit);
      if (transit[i] === 2 && sp.lrt) s = Math.max(s, sp.lrt);
      v[i] = s;
    }
    acc.fill(999);
    const heap = new Heap(4096);
    // job centres: the founding tile, plus any tile that has become a real employment centre
    const s = this.s;
    acc[s.center] = 0; heap.push(0, s.center);
    let maxJ = 0;
    for (let i = 0; i < n2; i++) if (this.jobs[i] > maxJ) maxJ = this.jobs[i];
    // a second downtown counts once it is big: an office cluster at a freeway crossing, a medical centre, a port
    const thr = clamp(maxJ * 0.3, 2500, 12000);
    for (let i = 0; i < n2; i++) if (i !== s.center && this.jobs[i] >= thr) { acc[i] = 5; heap.push(5, i); }
    for (const id in s.proj) { const st = s.proj[id], p = this.projById[id]; if (st.done && st.tile != null && p && CENTRE_KINDS.has(p.kind) && acc[st.tile] > 6) { acc[st.tile] = 6; heap.push(6, st.tile); } }
    const half = this.tileMi * 60;
    while (heap.n) {
      const i = heap.pop(), c = heap.topCost;
      if (c > acc[i] + 1e-4) continue;
      if (c > 120) break;
      const x = i % n, y = (i / n) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx;
        if (!v[j]) continue;
        const d = dx && dy ? 1.414 : 1;
        const nc = c + (d * half) / ((v[i] + v[j]) * 0.5);
        if (nc < acc[j]) { acc[j] = nc; heap.push(nc, j); }
      }
    }
    // things that depend on the network
    this.fwNear.fill(0); this.junc.fill(0); this.railNear.fill(0);
    for (let i = 0; i < n2; i++) {
      if (road[i] < 4 && !rail[i]) continue;
      const x = i % n, y = (i / n) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx;
        if (road[i] >= 5) { this.fwNear[j] = 1; this.junc[j]++; }
        if (rail[i]) this.railNear[j] = 1;
      }
    }
    for (let i = 0; i < n2; i++) this.junc[i] = this.junc[i] >= 5 ? Math.min(1, (this.junc[i] - 4) / 3) : 0;
    this.netDirty = false;
  }

  // ---------------------------------------------------------------- capacity & attraction
  densityTech() {
    let d = 1;
    if (this.has("steel_frame")) d = this.techById.steel_frame.density;
    if (this.year >= 1960 && this.has("ac_commercial")) d *= 2.4;
    for (const t of this.usa.techs) if (t.density_mult && this.has(t.id)) d *= t.density_mult;
    return d;
  }

  // How far past its ordinary number a block can be pushed when there is no land left in reach.
  // A city on foot, horsecar and streetcar packs in; as households get cars over a generation, nobody doubles up any more.
  crowdLimit() {
    const got = this.s.techs.automobile;
    const cars = got == null ? 0 : clamp((this.s.t - got) / 12 / 22, 0.08, 1);
    return 1 + (TUNE.crowdMax - 1) * (1 - cars);
  }
  capR(i, dens) {
    const a = this.access[i];
    let cap = 650 + 1500 * Math.exp(-a / 10) * (dens > 1 ? 1 + 0.9 * Math.exp(-a / 5) : 1);
    if (this.zone[i] === ZONE.R_LOW) cap = Math.min(cap, 950);
    if (this.transit[i]) cap *= 1.25;
    if (this.road[i] >= 5) cap *= 0.85;
    if (this._homeMult === undefined || this._homeMultT !== this.s.t) { let m = 1; for (const t of this.usa.techs) if (t.home_density && this.has(t.id)) m *= t.home_density; if (this.pack.home_density) m *= lerpSeries(this.pack.home_density, this.year); this._homeMult = m; this._homeMultT = this.s.t; }
    if (this.zone[i] !== ZONE.R_LOW) cap *= this._homeMult;
    return cap;
  }

  capC(i, dens, auto) {
    const a = this.access[i];
    let cap = 300 + 6200 * dens * Math.exp(-a / 3.2);
    if (auto) cap += 16000 * this.junc[i] + 1100 * this.fwNear[i];
    if (this.transit[i]) cap *= 1.2;
    return cap;
  }

  capI(i) {
    let cap = 700;
    if (this.portNear[i]) cap *= this.flag("deepwater") ? 3 : 1.5;
    if (this.year > 1940) cap *= 1.3;
    return cap;
  }

  scoreR(i) {
    const a = this.access[i];
    if (a > 75) return 0;
    let s = Math.exp(-Math.max(0, a - 8) / 12) * (1 + this.amen[i]) * (1 - Math.min(0.8, this.nuis[i]));
    s /= 1 + this.fmem[i] / 40;
    if (this.cond[i] < 35) s *= 0.6;
    return s;
  }

  scoreC(i, auto) {
    const a = this.access[i];
    let s = 1.5 * Math.exp(-a / 7) + (this.road[i] >= 3 ? 0.15 : 0) + (this.transit[i] ? 0.2 : 0);
    if (auto) s += 0.5 * this.fwNear[i] + 1.2 * this.junc[i];
    if (!this.road[i]) s *= 0.5;
    return s;
  }

  scoreI(i, auto) {
    const a = this.access[i];
    if (a > 55) return 0;
    let s = this.railNear[i] * 1 + this.portNear[i] * (this.flag("deepwater") ? 2 : 0.8) + (auto && this.fwNear[i] ? 0.5 : 0);
    if (!s && this.year < 1870 && a < 8) s = 0.3; // workshops in a walking town
    if (a < 5) s *= 0.4;
    return s;
  }

  // ---------------------------------------------------------------- the month
  tick() {
    const s = this.s;
    s.t++;
    const yr = this.year, mo = this.month;
    this._events(yr, mo);
    this._weather(yr, mo);
    this._construction();
    this._economy();
    if (this.netDirty || mo === 0) this.recomputeAccess();
    this._land();
    this._budget();
    utilities.monthly(this);
    if (mo === 0) this._yearly(false);
    this._businesses(yr, mo);
    if (mo === 0 && yr % 10 === 0) this._census(yr);
    for (let i = 0; i < this.n2; i++) if (this.depth[i] > 0) { this.depth[i] = 0; this.touch(i); }
    if (this._floodNow) { for (const [i, d] of this._floodNow) this.depth[i] = d; this._floodNow = null; }
    this.emit("tick");
  }

  // growth rate per year this month, and what makes it up
  growth() {
    const s = this.s, y = this.yearFrac;
    const gB = Math.log(this.realPop(y + 1 / 12) / this.realPop(y)) * 12;
    let drivers = 0;
    const lead = [], lag = [];
    const consider = (id, name, boost, realYear, have) => {
      if (!boost || realYear == null) return;
      const hist = y >= realYear;
      if (have && !hist) { drivers += boost; lead.push({ id, name, boost, realYear }); }
      else if (!have && hist) { drivers -= boost; lag.push({ id, name, boost, realYear }); }
    };
    const adopt = this.pack.real_adoption || {};
    for (const t of this.usa.techs) {
      const b = t.climate === "heat" ? t.boost * this._heat : t.boost;
      // an imagined technology has no real year to be ahead of or behind: it simply helps once the city has it
      if (t.future) { if (b && this.has(t.id)) { drivers += b; lead.push({ id: t.id, name: t.name, boost: b, realYear: null }); } }
      else consider(t.id, t.name, b, adopt[t.id], this.has(t.id));
    }
    for (const p of this.pack.projects || []) {
      const st = s.proj[p.id];
      consider(p.id, p.name, p.boost, p.year, st && st.done);
    }
    const cov = s.stat.cov || {};
    let svc = TUNE.svcGrowth * (s.svc.works - 1);
    for (const k of ["safety", "health", "schools"]) svc += TUNE.svcGrowth * 1.6 * (s.svc[k] * (0.55 + 0.45 * Math.min(1, (cov[k] ?? 1) / TUNE.covFull)) - 1);
    const tax = -TUNE.taxGrowth * (s.tax - this.usa.services.tax_default);
    const cong = this.has("automobile") ? -0.006 * clamp((s.stat.congestion || 0) - TUNE.congNorm, -0.3, 2) : 0;
    const flood = clamp(-TUNE.floodGrowth * ((s.stat.floodIdx || 0) - TUNE.baselineFlood), TUNE.floodMin, TUNE.floodMax);
    const env = -0.006 * ((s.stat.nuisR ?? TUNE.nuisNorm) * civics.nuisanceMult(this) - TUNE.nuisNorm);
    const zoning = s.zoning ? -0.0015 : 0;
    let mods = 0;
    for (const m of s.mods) if (m.g && m.until > s.t) mods += m.g;
    // being far ahead or far behind history stops adding up: the tenth missing thing matters less than the first
    const raw = drivers; drivers = TUNE.driverCap * Math.tanh(drivers / TUNE.driverCap);
    const util = utilities.penalty(this);
    const ord = civics.growth(this);
    const total = Math.max(TUNE.growthFloor, gB + drivers + svc + tax + cong + flood + env + zoning + mods + util + ord);
    return { total, gB, drivers, raw, svc, tax, cong, flood, env, zoning, mods, util, ord, lead, lag };
  }

  _economy() {
    const s = this.s;
    const g = this.growth();
    s.stat.g = g.total; s.stat.gB = g.gB; s.stat.gDrivers = g.drivers;
    this._want = s.pop * (Math.exp(g.total / 12) - 1);
    // early days: a real town is settled in a rush; let demand outrun compound growth
    if (s.displaced > 0.5) { const d = s.displaced * 0.34; this._want += d; s.displaced -= d; }
    if (s.t < 48) this._want = Math.max(this._want, (this.realPop() * 0.98 - s.pop) * 0.12);
  }

  _land() {
    const s = this.s, n2 = this.n2, { use, pop, jobs, plat, zone, cond, built } = this;
    const auto = this.has("automobile"), dens = this.densityTech(), yr = this.year;
    const w = this._w, room = this._room, crowdRoom = this._crowdRoom, overBy = this._over;
    const want = this._want, crowdK = this.crowdLimit(), crowding = crowdK > 1.001;
    // job targets: about 42 jobs per 100 people; industry's share falls over time
    const jobTarget = s.pop * 0.42;
    const special = s.stat.specialJobs || 0;
    const iShare = lerpSeries([[1830, 0.42], [1900, 0.42], [1950, 0.34], [1980, 0.24], [2020, 0.15]], yr);
    const wantI = Math.max(0, (jobTarget - special) * iShare), wantC = Math.max(0, (jobTarget - special) * (1 - iShare));
    let curR = 0, curC = 0, curI = 0, roomR = 0, roomC = 0, roomI = 0, wR = 0, wC = 0, wI = 0, lossW = 0, vacant = 0, vacantR = 0, vacantC = 0, vacantI = 0, over = 0, crowdSum = 0;
    const bestR = [], bestC = [], bestI = [];
    const keep = (arr, score, i, k) => {
      if (arr.length < k) arr.push([score, i]);
      else { let m = 0; for (let q = 1; q < k; q++) if (arr[q][0] < arr[m][0]) m = q; if (arr[m][0] < score) arr[m] = [score, i]; }
    };
    const rules = this.flag("floodplain_rules") || this.has("floodplain_rules");
    for (let i = 0; i < n2; i++) {
      if (!plat[i]) continue;
      const u = use[i];
      if (u === USE.R) {
        const cap = this.capR(i, dens), sc = this.scoreR(i), r = Math.max(0, cap - pop[i]);
        curR += pop[i]; room[i] = r; w[i] = sc * sc * r; roomR += r; wR += w[i];
        // crowding: how far past its ordinary number the block is, and how much further it could be pushed
        const ov = crowding ? Math.max(0, pop[i] - cap) : 0, lim = zone[i] === ZONE.R_LOW ? cap : cap * crowdK;
        overBy[i] = ov; over += ov;
        crowdRoom[i] = crowding ? Math.max(0, lim - Math.max(pop[i], cap)) * sc : 0; crowdSum += crowdRoom[i];
        if (ov > cap * 0.15 && cond[i] > 25 && hash2(i, s.t) < 0.2) cond[i]--; // crowded blocks run down
        lossW += pop[i] * (1.3 - Math.min(1, sc));
      } else if (u === USE.C) {
        const cap = this.capC(i, dens, auto), r = Math.max(0, cap - jobs[i]);
        curC += jobs[i]; room[i] = r; w[i] = this.scoreC(i, auto) * r; roomC += r; wC += w[i];
      } else if (u === USE.I) {
        const cap = this.capI(i), r = Math.max(0, cap - jobs[i]);
        curI += jobs[i]; room[i] = r; w[i] = this.scoreI(i, auto) * r; roomI += r; wI += w[i];
      } else if (u === USE.EMPTY && !this.wip[i]) {
        if (rules && this.hand[i] < 2.2 && this.drain[i] < 2) continue; // mapped floodplain stays open
        vacant++;
        const z = zone[i];
        if (s.zoning && z === ZONE.ANY) continue; // a zoned city builds nothing on unzoned land
        if (z === ZONE.ANY || z === ZONE.R || z === ZONE.R_LOW) { const sr = this.scoreR(i); keep(bestR, sr, i, 14); if (sr > 0.02) vacantR++; }
        if (z === ZONE.ANY || z === ZONE.C) { const sc = this.scoreC(i, auto); keep(bestC, sc, i, 4); if (sc > 0.02) vacantC++; }
        if (z === ZONE.ANY || z === ZONE.I) { const si = this.scoreI(i, auto); if (si > 0) keep(bestI, si, i, 4); if (si > 0.02) vacantI++; }
      }
    }
    // open new land for each use when the room in existing tiles runs short
    const open = (best, u, need, per) => {
      best.sort((a, b) => b[0] - a[0]);
      let k = 0;
      for (const [sc, i] of best) {
        if (need <= 0 || sc <= 0.02 || use[i] !== USE.EMPTY) break;
        use[i] = u; built[i] = yr; cond[i] = 90; this.touch(i);
        need -= per; k++;
      }
      return k;
    };
    const dC = wantC - curC, dI = wantI - curI;
    open(bestC, USE.C, dC * 6 - roomC, 400);
    open(bestI, USE.I, dI * 6 - roomI, 500);
    const openedR = open(bestR, USE.R, Math.max(want * 8, 30) - roomR, 500);

    // residents: newcomers spread over the blocks with room, best blocks first; what overflows a block tries the others
    let moved = 0;
    // when there is room again, people leave the crowded blocks for it, a few a month
    let relocate = 0;
    if (over > 1 && want >= 0 && roomR > want) {
      relocate = Math.min(over * 0.03, roomR - want);
      const f = relocate / over;
      for (let i = 0; i < n2; i++) if (use[i] === USE.R && overBy[i] > 0) pop[i] -= overBy[i] * f;
    }
    if (want > 0 || relocate > 0) {
      const need = Math.max(0, want) + relocate;
      let left = Math.min(need, roomR);
      for (let pass = 0; pass < 4 && left > 0.5 && wR > 1e-9; pass++) {
        let got = 0, w2 = 0;
        for (let i = 0; i < n2; i++) if (use[i] === USE.R && w[i] > 0) {
          const d = Math.min(room[i], (left * w[i]) / wR);
          if (d > 0) { pop[i] += d; got += d; w[i] *= room[i] > d ? (room[i] - d) / room[i] : 0; room[i] -= d; if (!pass && cond[i] < 100) cond[i]++; }
          w2 += w[i];
        }
        left -= got; moved += got; wR = w2;
      }
      // no room and no land to build on within reach: the rest crowd into the blocks that exist, best placed first
      let rest = need - moved;
      for (let pass = 0; pass < 3 && rest > 0.5 && !openedR && crowdSum > 1e-9; pass++) {
        let got = 0, c2 = 0;
        for (let i = 0; i < n2; i++) if (use[i] === USE.R && crowdRoom[i] > 0) {
          const sc = Math.max(1e-6, this.scoreR(i)), cr = crowdRoom[i] / sc, d = Math.min(cr, (rest * crowdRoom[i]) / crowdSum);
          pop[i] += d; got += d; crowdRoom[i] = (cr - d) * sc; c2 += crowdRoom[i];
        }
        rest -= got; moved += got; crowdSum = c2;
      }
      moved -= relocate; // they were here already
      s.stat.shortage = want > 0 ? clamp(1 - moved / want, 0, 1) : 0;
    } else if (want < 0 && lossW > 0) {
      for (let i = 0; i < n2; i++) if (use[i] === USE.R && pop[i] > 0) {
        const sc = this.scoreR(i);
        const d = (want * pop[i] * (1.3 - Math.min(1, sc))) / lossW;
        pop[i] = Math.max(0, pop[i] + d); moved += d;
        if (cond[i] > 5 && hash2(i, s.t) < 0.3) cond[i]--;
      }
      s.stat.shortage = 0;
    }
    s.lost += Math.max(0, want - Math.max(0, moved));
    // churn: a few households a month leave the worst blocks for the best ones (nobody leaves unless there is somewhere to go)
    if (wR > 1e-9 && curR > 500 && lossW > 0) {
      const mv = Math.min(curR * TUNE.churn, roomR * 0.2);
      let take = 0;
      for (let i = 0; i < n2; i++) if (use[i] === USE.R && w[i] > 0) { const d = Math.min(room[i], (mv * w[i]) / wR); pop[i] += d; take += d; }
      const f = take / lossW;
      for (let i = 0; i < n2; i++) if (use[i] === USE.R && pop[i] > 0) pop[i] = Math.max(0, pop[i] - f * pop[i] * (1.3 - Math.min(1, this.scoreR(i))));
    }
    // jobs follow, a little each month
    const moveJobs = (delta, u, wsum) => {
      if (delta > 0 && wsum > 0) {
        for (let i = 0; i < n2; i++) if (use[i] === u && w[i] > 0) jobs[i] += Math.min(room[i], (delta * 0.25 * w[i]) / wsum);
      } else if (delta < 0) {
        const cur = u === USE.C ? curC : curI;
        if (cur > 0) { const f = 1 + (delta * 0.25) / cur; for (let i = 0; i < n2; i++) if (use[i] === u) jobs[i] *= f; }
      }
    };
    moveJobs(dC, USE.C, wC);
    moveJobs(dI, USE.I, wI);
    // totals, levels, abandonment
    let P = 0, J = 0;
    for (let i = 0; i < n2; i++) {
      const u = use[i];
      if (u === USE.R) {
        P += pop[i];
        if (pop[i] < 4 && cond[i] < 30) { use[i] = USE.EMPTY; pop[i] = 0; this.touch(i); }
      } else if (u === USE.C || u === USE.I) {
        J += jobs[i];
        if (jobs[i] < 3 && cond[i] < 30) { use[i] = USE.EMPTY; jobs[i] = 0; this.touch(i); }
      }
    }
    s.pop = P; s.jobs = J + special;
    s.stat.roomR = roomR; s.stat.wantC = wantC; s.stat.wantI = wantI; s.stat.vacant = vacant; s.stat.vacantR = vacantR; s.stat.vacantC = vacantC; s.stat.vacantI = vacantI; s.stat.crowded = over; s.stat.curC = curC; s.stat.curI = curI; s.stat.roomC = roomC; s.stat.roomI = roomI;
    // say so once when the town starts doubling up, and once when it eases
    const crowdShare = over / Math.max(1, P);
    if (crowdShare > 0.1 && !s.crowdTold) {
      s.crowdTold = 1;
      this.news({ title: "No room left within reach of town", text: `Newcomers are doubling up: about ${Math.round(crowdShare * 100)}% of the people now live in crowded blocks. Fever spreads faster there and the blocks run down. Faster transit, better roads or more opened land would let the town spread.`, cat: "economy", big: true });
    } else if (crowdShare < 0.02 && s.crowdTold) {
      delete s.crowdTold;
      this.news({ title: "The crowding eases", text: "With new land in reach, families are leaving the packed blocks for homes of their own.", cat: "economy" });
    }
    this._groups(moved);
  }

  level(i) {
    const u = this.use[i];
    // A city's HOME_DENSITY puts more people in the same buildings: it should not turn its bungalows into towers.
    if (u === USE.R) { const p = this.zone[i] === ZONE.R_LOW || !this.pack.home_density ? this.pop[i] : this.pop[i] / Math.max(1, lerpSeries(this.pack.home_density, this.year)); return this.pop[i] < 1 ? 0 : p < 60 ? 1 : p < 260 ? 2 : p < 750 ? 3 : p < 1500 ? 4 : p < 2600 ? 5 : 6; }
    if (u === USE.C) { const j = this.jobs[i]; return j < 1 ? 0 : j < 150 ? 1 : j < 600 ? 2 : j < 2200 ? 3 : j < 7000 ? 4 : j < 16000 ? 5 : 6; }
    if (u === USE.I) { const j = this.jobs[i]; return j < 1 ? 0 : j < 200 ? 1 : j < 700 ? 2 : 3; }
    return 0;
  }

  _groups(delta) {
    // Who arrives follows the real census mix of the day; see the pack's demographics.
    const s = this.s, demo = this.pack.demographics;
    if (!demo || !demo.shares) return;
    const y = this.yearFrac, keys = demo.groups;
    const at = (yy) => keys.map((k) => lerpSeries(demo.shares[k], yy));
    if (!s.groups) { const a = at(y); s.groups = Object.fromEntries(keys.map((k, i) => [k, s.pop * a[i]])); return; }
    const now = at(y), next = at(y + 1);
    // If the real city's share of a group rose d in a year in which it grew g, newcomers were now + d/g of that group.
    const gReal = Math.max(0.012, Math.log(this.realPop(y + 1) / this.realPop(y)));
    let arr = keys.map((k, i) => Math.max(0, now[i] + (next[i] - now[i]) / gReal));
    const as = arr.reduce((a, b) => a + b, 0) || 1;
    arr = arr.map((v) => v / as);
    let tot = 0;
    keys.forEach((k, i) => {
      let v = s.groups[k] || 0;
      if (delta > 0) v += delta * arr[i];
      v += (s.pop * now[i] - v) * 0.0012; // births, deaths and moves pull slowly toward the real mix
      s.groups[k] = Math.max(0, v); tot += s.groups[k];
    });
    if (tot > 0) for (const k of keys) s.groups[k] *= s.pop / tot;
  }

  // ---------------------------------------------------------------- money
  revenueYear() {
    const s = this.s;
    let shock = 0;
    for (const m of s.mods) if (m.rev && m.until > s.t) shock += m.rev;
    return s.pop * this.ipc() * s.tax * (0.85 + 0.3 * clamp(s.stat.landValue ?? 0.5, 0, 1)) * (1 + shock) * (s.stat.incomeIdx || 1) * civics.revenueMult(this);
  }

  servicesYear() {
    const s = this.s;
    let share = 0;
    for (const it of this.usa.services.items) share += it.share * s.svc[it.id];
    return s.pop * this.ipc() * (share + civics.costShare(this));
  }

  debtLimit() { return Math.max(2000, this.revenueYear() * TUNE.debtLimitYears); }
  canPay(cost) { return this.s.money - cost >= -this.debtLimit(); }
  pay(cost) { if (!this.canPay(cost)) return false; this.s.money -= cost; return true; }

  // dry: work out the yearly figures for the budget window without spending a month of them
  _budget(dry) {
    const s = this.s;
    const rev = this.revenueYear() / 12, svc = this.servicesYear() / 12, maint = (s.stat.maintYear || 0) / 12;
    const rate = lerpSeries(this.usa.bond_rate_pct.points, this.year) / 100;
    const interest = s.money < 0 ? (-s.money * rate) / 12 : 0;
    if (dry) { s.stat.rev = rev * 12; s.stat.svc = svc * 12; s.stat.interest = interest * 12; s.stat.bondRate = rate; return; }
    s.money += rev - svc - maint - interest;
    // Past the limit the creditors take a loss rather than lend more: debt stops growing, and the city's name suffers.
    const floor = -this.debtLimit() * 1.25;
    if (s.money < floor) { s.money = floor; if (!s.mods.some((m) => m.label === "Default on city bonds")) s.mods.push({ g: -0.006, until: s.t + 24, label: "Default on city bonds" }); }
    s.stat.rev = rev * 12; s.stat.svc = svc * 12; s.stat.interest = interest * 12; s.stat.bondRate = rate;
    if (s.money < -this.debtLimit() * 1.15 && !s.flags._insolvent) {
      s.flags._insolvent = 1;
      this.news({ title: "City cannot meet its bond payments", text: "Creditors refuse new loans. Cut spending or raise the tax rate.", cat: "economy", big: true });
    } else if (s.money > -this.debtLimit() * 0.8) delete s.flags._insolvent;
  }

  cost(kind, level = 1) {
    const c = this.usa.costs, ipc = this.ipc();
    if (kind === "plat") return c.plat * ipc;
    if (kind === "road") return c.road[level] * ipc * (level >= 5 ? this.fwShare() : 1);
    if (kind === "rail") return c.rail * ipc * this.usa.funding.rail_local_share;
    if (kind === "transit") return c.transit[level] * ipc;
    if (kind === "drain") return c.drain[level] * ipc;
    if (kind === "build") return this.usa.buildings[level].cost * ipc;
    if (kind === "bulldoze") return c.bulldoze * ipc;
    return 0;
  }

  fwShare() {
    let sh = lerpSeries(this.usa.funding.freeway_local_share, this.year);
    if (!this.has("interstate") && this.year >= 1956) sh = 0.5;
    if (this.has("tollways")) sh *= 0.6;
    return sh;
  }

  // A technology is priced as a slice of a year's ordinary revenue: waterworks for a big city cost more than for a town.
  techCost(t) { return (t.cost / 2000) * Math.max(500, this.s.pop) * this.ipc() * this.usa.services.tax_default; }

  projectShare(p) {
    if (p.local_share != null) return p.local_share;
    const F = this.usa.funding;
    if (p.kind === "freeway") return p.cost ? lerpSeries(F.freeway_local_share, p.cost_year || p.year) : this.fwShare();
    return F.project_share[p.kind] ?? 1;
  }

  projectCost(p) {
    if (p.auto) return 0; // private money
    const share = this.projectShare(p), ipc = this.ipc(), c = this.usa.costs;
    // The real recorded cost, moved to today's wage level, times the share the city itself paid.
    if (p.cost) return (p.cost * ipc) / this.ipc(p.cost_year || p.year) * share;
    if (p.cost_ipc) return p.cost_ipc * ipc * share;
    const tiles = this.projectTiles(p).length;
    const per = p.kind === "railroad" ? c.rail : p.kind === "transit" ? c.transit[2] : p.kind === "freeway" || p.kind === "tollway" || p.kind === "bridge" ? c.road[p.road_level || 5] : 0;
    return per && tiles ? tiles * per * ipc * share : c.project_default * ipc * share;
  }

  // ---------------------------------------------------------------- player actions
  // Each returns { ok, cost?, why? }. Tiles are index arrays.
  maxRoad() { let m = 1; for (const t of this.usa.techs) if (t.unlock?.road && this.has(t.id)) m = Math.max(m, t.unlock.road); return m; }
  maxDrain() { return this.has("flood_control") ? 3 : this.has("sewers") ? 2 : 1; }
  maxTransit() { return this.has("light_rail") ? 2 : this.has("horsecar") ? 1 : 0; }

  // Streets, lines and highways can only be laid where the real ones run. Returns those tiles, or null for tools that go anywhere.
  realSet(tool, level) {
    if (tool !== "road" && tool !== "rail" && tool !== "transit") return null;
    const k = tool === "rail" ? "rail" : tool === "road" ? (level >= 4 ? "highway" : "street") : level >= 2 ? "lightrail" : "streetcar";
    this._real ||= {};
    if (!this._real[k]) {
      const p = this.pack, streets = Object.values(p.arterials || {}).flat(), highways = Object.values(p.routes || {}).flatMap((r) => r.tiles);
      const src = { rail: Object.values(p.rail || {}).flat(), highway: highways, street: streets.concat(highways), streetcar: streets, lightrail: p.light_rail || [] };
      this._real[k] = new Set(src[k]);
    }
    return this._real[k];
  }

  quote(tool, tiles, level) {
    if (tool === "wire" || tool === "pipe" || tool === "plant") return this._utility(tool, tiles, level, true);
    let cost = 0, count = 0;
    const c = this.usa.costs, real = this.realSet(tool, level);
    for (const i of tiles) {
      const wtr = this.water[i];
      if (real && (!real.has(i) || (this.wip[i] && tool !== "transit"))) continue; // not on a real line, or already being built
      if (tool === "plat") { if (wtr || this.plat[i]) continue; cost += this.cost("plat"); count++; }
      else if (tool === "road") {
        if (this.road[i] >= level) continue;
        if (wtr === 1 && level < 3) continue;
        cost += (this.cost("road", level) - (this.road[i] ? this.cost("road", this.road[i]) * 0.5 : 0)) * (wtr ? c.bridge_factor * (wtr === 1 ? 2 : 1) : 1); count++;
      } else if (tool === "rail") { if (this.rail[i]) continue; cost += this.cost("rail") * (wtr ? c.bridge_factor : 1); count++; }
      else if (tool === "transit") { if (this.transit[i] >= level || !this.road[i]) continue; cost += this.cost("transit", level); count++; }
      else if (tool === "drain") { if (wtr === 1 || this.drain[i] >= level) continue; cost += this.cost("drain", level); count++; }
      else if (tool === "zone") { if (wtr === 1 || this.zone[i] === level) continue; count++; }
      else if (tool === "build") { if (wtr || this.use[i] === USE.SPECIAL || this.bld[i] || this.s.marks[i] != null) continue; cost += this.cost("build", level) + (!this.usa.buildings[level].service && this.pop[i] + this.jobs[i] > 0 ? this.cost("bulldoze") * 3 : 0); count++; }
      else if (tool === "bulldoze") { if (!this.plat[i] && !this.road[i] && !this.rail[i]) continue; cost += this.cost("bulldoze"); count++; }
    }
    return { cost, count };
  }

  // Lines, mains and plants are paid from the utility fund, not the treasury.
  _utility(tool, tiles, level, dry) {
    const u = this.usa.utilities;
    if (!u) return { ok: false, why: "No utilities here", cost: 0, count: 0 };
    if (tool === "plant") {
      const t = utilities.plantType(this, level), why = t && utilities.available(this, t) ? utilities.siteProblem(this, t, tiles[0]) : "That plant cannot be built now";
      if (dry) return { cost: why ? 0 : utilities.plantCost(this, t), count: why ? 0 : 1, why, fund: true };
      const r = utilities.place(this, level, tiles[0]);
      if (r.ok) { utilities.update(this); this.emit("change"); }
      return r;
    }
    const layer = tool === "wire" ? this.wire : this.pipe;
    const todo = tiles.filter((i) => !layer[i] && this.water[i] !== 1 && utilities.onStreet(this, i));
    const cost = todo.length * utilities.lineCost(this, tool), count = todo.length;
    if (dry) return { cost, count, fund: true };
    if (tool === "wire" ? !utilities.active(this, "power") : !(utilities.active(this, "water") || utilities.active(this, "sewage"))) return { ok: false, why: tool === "wire" ? "Adopt Electric light first" : "Adopt Waterworks first" };
    if (!count) return { ok: false, why: tool === "wire" ? "Lines run along real streets, and there is none to wire there" : "Mains run under real streets, and there is none to pipe there" };
    if (cost > utilities.creditLeft(this)) return { ok: false, why: "The utility cannot borrow that much", cost };
    this.s.util.fund -= cost;
    for (const i of todo) { layer[i] = 1; this.touch(i); }
    utilities.update(this);
    this.emit("change");
    return { ok: true, cost, count };
  }

  apply(tool, tiles, level = 1) {
    if (tool === "wire" || tool === "pipe" || tool === "plant") return this._utility(tool, tiles, level);
    if (tool === "road" && level > this.maxRoad()) return { ok: false, why: "That road type is not invented yet" };
    if (tool === "rail" && !this.has("railroad")) return { ok: false, why: "Adopt the Railroad first" };
    if (tool === "transit" && level > this.maxTransit()) return { ok: false, why: "Adopt streetcars first" };
    if (tool === "drain" && level > this.maxDrain()) return { ok: false, why: "That drainage work is not available yet" };
    if (tool === "build") {
      const b = this.usa.buildings[level];
      if (this.year < b.year) return { ok: false, why: `Not before ${b.year}` };
      if (b.needs && !this.has(b.needs)) return { ok: false, why: `Needs ${this.techById[b.needs].name}` };
    }
    if (tool === "zone" && level >= ZONE.R && !this.s.zoning) return { ok: false, why: "The city has no zoning. Deed restrictions (homes only) are all you can apply" };
    const { cost, count } = this.quote(tool, tiles, level), real = this.realSet(tool, level);
    if (real && !tiles.some((i) => real.has(i))) return { ok: false, why: tool === "rail" ? "No real railroad ran there" : tool === "road" ? (level >= 4 ? "No real highway runs there" : "No real street runs there") : level >= 2 ? "No real light rail runs there" : "Streetcars ran on the real main streets only" };
    if (!count) return { ok: false, why: tool === "transit" ? "Pave the street first, or the line is already there" : "Nothing to do there" };
    if (!this.pay(cost)) return { ok: false, why: "Not enough money or credit", cost };
    const slow = (tool === "road" && level >= 4) || tool === "rail";
    const done = [];
    for (const i of tiles) {
      const wtr = this.water[i];
      if (real && (!real.has(i) || (this.wip[i] && tool !== "transit"))) continue;
      if (tool === "plat") { if (wtr || this.plat[i]) continue; this.plat[i] = 1; this.cond[i] = 85; if (this.s.zoning && !this.zone[i]) this.zone[i] = level || ZONE.R; }
      else if (tool === "road") { if (this.road[i] >= level || (wtr === 1 && level < 3)) continue; if (slow) { done.push(i); this.wip[i] = 1; } else this.road[i] = level; }
      else if (tool === "rail") { if (this.rail[i]) continue; done.push(i); this.wip[i] = 1; }
      else if (tool === "transit") { if (this.transit[i] >= level || !this.road[i]) continue; this.transit[i] = level; }
      else if (tool === "drain") { if (wtr === 1 || this.drain[i] >= level) continue; this.drain[i] = level; }
      else if (tool === "zone") { if (wtr === 1) continue; this.zone[i] = level; }
      else if (tool === "build") {
        if (wtr || this.use[i] === USE.SPECIAL || this.bld[i] || this.s.marks[i] != null) continue;
        // A school, station or hospital stands among the houses it serves. A park or a basin takes the whole block.
        if (!this.usa.buildings[level].service || this.use[i] === USE.EMPTY) { this._evict(i); this.use[i] = USE.SPECIAL; this.built[i] = this.year; }
        this.bld[i] = 1 + level; this.plat[i] = 1; this.cond[i] = 100;
      } else if (tool === "bulldoze") {
        this._evict(i); if (this.use[i] !== USE.EMPTY || this.bld[i]) { if (this.bld[i] >= utilities.PLANT_BASE) utilities.remove(this, i); this.use[i] = USE.EMPTY; this.bld[i] = 0; } else { this.road[i] = 0; this.rail[i] = 0; this.transit[i] = 0; this.wire[i] = 0; this.pipe[i] = 0; }
      }
      this.touch(i);
    }
    if (slow && done.length) {
      const per = tool === "rail" ? 3 : level >= 5 ? 0.7 : 1.5; // tiles a month
      this.s.queue.push({ kind: tool, level, tiles: done, i: 0, per, acc: 0, label: tool === "rail" ? "Railroad" : level >= 5 ? "Freeway" : "Highway" });
    }
    if (tool !== "zone" && tool !== "drain") this.netDirty = true;
    this.s.stat.dirtyAmen = 1;
    this.emit("change");
    return { ok: true, cost, count };
  }

  canAdopt(t) {
    const s = this.s;
    if (this.has(t.id)) return { ok: false, why: "Adopted" };
    if (s.techWip[t.id]) return { ok: false, why: "Under way" };
    if (this.year < t.year) return { ok: false, why: `Not invented until ${t.year}` };
    for (const nd of t.needs || []) if (!this.has(nd)) return { ok: false, why: `Needs ${this.techById[nd].name}` };
    if (t.min_pop && s.pop < t.min_pop) return { ok: false, why: `Needs ${t.min_pop.toLocaleString()} people` };
    if (t.needs_flag && !this.flag(t.needs_flag)) return { ok: false, why: t.needs_flag === "deepwater" ? "Needs a deepwater port" : `Needs ${t.needs_flag}` };
    const cost = this.techCost(t);
    if (!this.canPay(cost)) return { ok: false, why: "Not enough money or credit", cost };
    return { ok: true, cost };
  }

  adopt(id) {
    const t = this.techById[id], c = this.canAdopt(t);
    if (!c.ok) return c;
    this.pay(c.cost);
    this.s.techWip[id] = this.s.t + (t.policy ? 3 : 10);
    this.emit("change");
    return c;
  }

  projectTiles(p) {
    if (p._tiles) return p._tiles;
    const n = this.n, c = this.s.center, cx = c % n, cy = (c / n) | 0;
    let tiles = [];
    for (const ref of p.routes || []) tiles = tiles.concat(this.pack.routes[ref]?.tiles || []);
    for (const oct of p.rail || []) tiles = tiles.concat(this.pack.rail[oct] || []);
    if (p.light_rail) tiles = tiles.concat(this.pack.light_rail || []);
    if (p.arterials) for (const nm of p.arterials) tiles = tiles.concat(this.pack.arterials[nm] || []);
    for (const nm of p.streams || []) tiles = tiles.concat(this.pack.streams[nm] || []);
    tiles = [...new Set(tiles)];
    if (p.within) { // keep only the stretch between two distances from the centre, in tiles
      tiles = tiles.filter((i) => { const d = Math.hypot((i % n) - cx, ((i / n) | 0) - cy); return d >= p.within[0] && d <= p.within[1]; });
    }
    if (p.sector) { // a compass slice seen from the centre, in map degrees: east 0, south 90, west 180, north 270
      const [a, b] = p.sector;
      tiles = tiles.filter((i) => {
        const dx = (i % n) - cx, dy = ((i / n) | 0) - cy;
        if (Math.hypot(dx, dy) < 2.5) return true;
        const ang = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
        return a <= b ? ang >= a && ang <= b : ang >= a || ang <= b;
      });
    }
    if (p.loop) tiles.sort((a, b) => Math.atan2(((a / n) | 0) - cy, (a % n) - cx) - Math.atan2(((b / n) | 0) - cy, (b % n) - cx));
    else tiles.sort((a, b) => Math.hypot((a % n) - cx, ((a / n) | 0) - cy) - Math.hypot((b % n) - cx, ((b / n) | 0) - cy));
    p._tiles = tiles;
    return tiles;
  }

  siteTile(p) {
    if (!p.site) return -1;
    const b = this.pack.grid.bounds, n = this.n;
    const x = clamp(Math.floor(((p.site[1] - b.west) / (b.east - b.west)) * n), 0, n - 1);
    const y = clamp(Math.floor(((b.north - p.site[0]) / (b.north - b.south)) * n), 0, n - 1);
    let i = y * n + x;
    if (this.water[i] === 1 && !p.on_water) i = this._nearestLand(i);
    return i;
  }

  unmet(p) {
    const s = this.s, nd = p.needs || {};
    if (nd.year && this.year < nd.year) return `Not possible before ${nd.year}`;
    for (const t of nd.techs || []) if (!this.has(t)) return `Needs ${this.techById[t]?.name || t}`;
    for (const q of nd.projects || []) if (!s.proj[q]?.done) return `Needs ${this.projById[q]?.short || this.projById[q]?.name || q}`;
    for (const f of nd.flags || []) if (!this.flag(f)) return this.pack.flag_names?.[f] || `Needs ${f.replace(/_/g, " ")}`;
    if (nd.pop && s.pop < nd.pop) return `Needs ${nd.pop.toLocaleString("en-US")} people`;
    return null;
  }

  canStart(p) {
    const s = this.s, st = s.proj[p.id];
    if (st?.done) return { ok: false, why: "Built" };
    if (st?.lost) return { ok: false, why: "Lost: it went to another city" };
    if (st) return { ok: false, why: "Under construction" };
    if (p.auto) return { ok: false, why: "Private: it comes when the city is ready for it" };
    const why = this.unmet(p);
    if (why) return { ok: false, why };
    const cost = this.projectCost(p);
    const months = p.build_months || 24;
    if (!this.canPay(cost / months * 3)) return { ok: false, why: "Not enough money or credit", cost };
    return { ok: true, cost, months };
  }

  start(id) {
    const p = this.projById[id], c = this.canStart(p);
    if (!c.ok) return c;
    const tiles = this.projectTiles(p);
    this.s.proj[id] = { t0: this.s.t, months: c.months, paid: 0, cost: c.cost, i: 0 };
    for (const i of tiles) if (p.kind !== "port" && p.kind !== "flood") { this.wip[i] = 1; this.touch(i); }
    this.news({ title: `Work begins: ${p.name}`, text: `Your share is ${fmtUSD(c.cost)} over ${c.months} months.` + (p.year ? ` The real one opened in ${p.year}.` : " The real city never built it."), cat: p.kind });
    this.emit("change");
    return c;
  }

  decide(id, k) {
    const s = this.s, ev = (this.pack.events || []).find((e) => e.id === id);
    const pi = s.pending.findIndex((p) => p.id === id);
    if (!ev || pi < 0) return { ok: false };
    const opt = ev.decision.options[k];
    s.pending.splice(pi, 1);
    s.decided[id] = k;
    this._effects(opt.effects || {}, ev.title);
    this.news({ title: `${ev.title}: ${opt.label}`, text: (opt.result || "") + (opt.historical ? " This is what the real city did." : ev.decision.real ? ` The real city: ${ev.decision.real}` : ""), cat: ev.category || "politics" });
    this.emit("change");
    return { ok: true };
  }

  setTax(v) { this.s.tax = clamp(v, 0.01, 0.06); this.emit("change"); }
  setService(id, v) { this.s.svc[id] = clamp(v, 0.25, 1.5); this.emit("change"); }

  // ---------------------------------------------------------------- construction
  _construction() {
    const s = this.s;
    for (const id in s.techWip) if (s.techWip[id] <= s.t) {
      delete s.techWip[id]; s.techs[id] = s.t;
      const t = this.techById[id], real = (this.pack.real_adoption || {})[id];
      if (id === "zoning") { s.zoning = true; for (let i = 0; i < this.n2; i++) if (this.plat[i] && !this.zone[i]) this.zone[i] = this.use[i] === USE.C ? ZONE.C : this.use[i] === USE.I ? ZONE.I : ZONE.R; }
      this.news({ title: `${t.name} comes to ${this.pack.name}`, text: t.does + (real ? ` Real ${this.pack.name}: ${real}.` : t.policy ? "" : ""), cat: "tech", big: true });
      this.netDirty = true;
    }
    this._publicWorks();
    for (const job of s.queue) {
      job.acc += job.per;
      while (job.acc >= 1 && job.i < job.tiles.length) {
        const i = job.tiles[job.i++]; job.acc--;
        if (job.kind === "rail") this.rail[i] = 1; else this.road[i] = Math.max(this.road[i], job.level);
        this.wip[i] = 0; this.touch(i); this.netDirty = true;
      }
    }
    if (s.queue.some((j) => j.i >= j.tiles.length)) {
      for (const j of s.queue) if (j.i >= j.tiles.length && j.kind === "rail") this._railCheck();
      s.queue = s.queue.filter((j) => j.i < j.tiles.length);
    }
    for (const id in s.proj) {
      const st = s.proj[id];
      if (st.done || st.lost) continue;
      const p = this.projById[id];
      const inst = st.cost / st.months;
      if (inst > 0 && !this.pay(inst)) { st.stalled = 1; continue; }
      st.stalled = 0; st.paid += inst; st.n = (st.n || 0) + 1;
      const tiles = this.projectTiles(p);
      const frac = Math.min(1, st.n / st.months);
      const upto = Math.floor(frac * tiles.length);
      for (; st.i < upto; st.i++) this._projectTile(p, tiles[st.i]);
      if (frac >= 0.999) this._finish(p, st);
    }
    // windows: an opportunity not taken goes elsewhere. Private works arrive when their conditions are met.
    for (const p of this.pack.projects || []) {
      if (p.auto && !s.proj[p.id] && !this.unmet(p)) {
        s.proj[p.id] = { t0: s.t, months: p.build_months || 12, paid: 0, cost: 0, i: 0, n: 0 };
        const site = this.siteTile(p);
        if (site >= 0) { this.wip[site] = 1; this.touch(site); }
      }
      if (p.window && !s.proj[p.id] && this.year > p.window[1]) {
        s.proj[p.id] = { lost: 1 };
        this.news({ title: `${p.name}: the chance has passed`, text: p.lost_text || "It went to another city.", cat: "economy", big: true });
      }
    }
  }

  _publicWorks() {
    // Streets are not yours to route: the real arterial roads get built, on their real lines,
    // as land near them is opened. The streets budget sets how fast the crews keep up.
    const s = this.s, n = this.n;
    // A player laying streets by hand can tell the crews to wait. The history council always lets them work.
    const art = s.autoStreets === false && s.council !== "historian" ? [] : this.artTiles;
    const lvl = Math.min(3, this.maxRoad());
    // Paid out of the Streets & drainage budget: half of it goes to new work, so the pace follows the city's size.
    const works = this.usa.services.items.find((it) => it.id === "works").share;
    s.stat.worksAcc = Math.min(40, (s.stat.worksAcc || 0) + (Math.max(300, s.pop) * works * s.svc.works * 0.5) / 12 / this.usa.costs.road[lvl]);
    let scanned = 0;
    while (art.length && s.stat.worksAcc >= 1 && scanned < 600) {
      const i = art[this.artCursor]; this.artCursor = (this.artCursor + 1) % art.length; scanned++;
      if (this.road[i] >= lvl || this.wip[i]) continue;
      const x = i % n, y = (i / n) | 0;
      let near = this.plat[i];
      for (let k = 0; k < 4 && !near; k++) { const xx = x + (k === 0) - (k === 1), yy = y + (k === 2) - (k === 3); if (this.inMap(xx, yy) && this.plat[yy * n + xx]) near = 1; }
      if (!near) continue;
      this.road[i] = lvl; this.touch(i); this.netDirty = true; s.stat.worksAcc -= this.water[i] ? 3 : 1;
    }
    // State highways: once the highway department exists, the real radial routes are paved outward from town.
    if (this.has("highways") && this.hwTiles.length) {
      let k = Math.ceil(3 * s.svc.works);
      s.stat.hw = s.stat.hw || 0;
      while (k > 0 && s.stat.hw < this.hwTiles.length) { // the state pays
        const i = this.hwTiles[s.stat.hw];
        if (this.road[i] < 4) { this.road[i] = 4; this.touch(i); this.netDirty = true; k--; }
        s.stat.hw++;
      }
    }
    // streetcar lines creep out along built arterials from the centre while the system lasts
    if (this.month === 0 && this.has("horsecar") && !this.flag("streetcars_ended")) {
      const yrs = (s.t - s.techs.horsecar) / 12, el = this.has("electric_streetcar") ? (s.t - s.techs.electric_streetcar) / 12 : -1;
      const reach = Math.min(el >= 0 ? 10 : 4, 2 + yrs * 0.2 + Math.max(0, el) * 0.35);
      const c = s.center, cx = c % n, cy = (c / n) | 0;
      for (const i of this.artTiles) {
        if (this.transit[i] || !this.road[i]) continue;
        if (Math.hypot((i % n) - cx, ((i / n) | 0) - cy) <= reach) { this.transit[i] = 1; this.touch(i); this.netDirty = true; } // a private company lays the track
      }
    }
  }

  _projectTile(p, i) {
    if (p.kind === "railroad") this.rail[i] = 1;
    else if (p.kind === "transit") { this.transit[i] = 2; if (!this.road[i]) this.road[i] = 3; }
    else if (p.road_level) this.road[i] = Math.max(this.road[i], p.road_level);
    else if (p.kind === "freeway" || p.kind === "tollway" || p.kind === "bridge" || p.kind === "tunnel") this.road[i] = Math.max(this.road[i], 5);
    else if (p.kind === "flood" && p.streams) this.drain[i] = Math.max(this.drain[i], 2);
    this.wip[i] = 0; this.touch(i); this.netDirty = true;
  }

  _finish(p, st) {
    const s = this.s;
    st.done = s.t;
    const tiles = this.projectTiles(p);
    for (; st.i < tiles.length; st.i++) this._projectTile(p, tiles[st.i]);
    let site = this.siteTile(p);
    if (site >= 0 && p.sprite) {
      this.wip[site] = 0; this.touch(site);
      const i = (site = this._freeSite(site, p.on_water));
      const k = this.pack.projects.indexOf(p);
      this.plat[i] = 1;
      if (p.overlay) s.marks[i] = k; // a landmark among the offices: the block keeps its tenants
      else {
        this._evict(i);
        this.use[i] = USE.SPECIAL; this.built[i] = this.year; this.cond[i] = 100; this.bld[i] = 50 + k;
      }
      st.tile = i; this.touch(i);
    }
    for (const f of p.gives?.flags || []) s.flags[f] = 1;
    if (p.kind === "railroad") this._railCheck();
    const ahead = p.year ? p.year - this.year : 0;
    const cmp = !p.year ? " The real city never built this." : ahead > 0 ? ` You are ${ahead} year${ahead > 1 ? "s" : ""} ahead of the real city (${p.year}).` : ahead < 0 ? ` The real one opened in ${p.year}, ${-ahead} year${ahead < -1 ? "s" : ""} before yours.` : ` Right on the real date.`;
    this.news({ title: `${p.name} opens`, text: (p.why || "") + cmp, cat: p.kind, big: true });
    s.stat.dirtyAmen = 1; this.netDirty = true;
  }

  _freeSite(i, onWater) {
    // the real spot, or the nearest tile no other landmark stands on
    const n = this.n, x0 = i % n, y0 = (i / n) | 0, s = this.s;
    for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = x0 + dx, y = y0 + dy;
      if (!this.inMap(x, y)) continue;
      const j = y * n + x;
      if (this.use[j] === USE.SPECIAL || this.bld[j] || s.marks[j] != null || (this.water[j] === 1 && !onWater)) continue;
      return j;
    }
    return i;
  }

  _evict(i) {
    // people and firms cleared off a block look for room elsewhere over the next months
    const s = this.s;
    s.displaced = (s.displaced || 0) + this.pop[i];
    s.pop -= this.pop[i]; this.pop[i] = 0; this.jobs[i] = 0;
  }

  _railCheck() {
    // A rail corridor counts when track runs unbroken from near the centre to the map edge.
    const n = this.n, seen = new Uint8Array(this.n2), q = [];
    const c = this.s.center, cx = c % n, cy = (c / n) | 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = cx + dx, y = cy + dy;
      if (this.inMap(x, y) && this.rail[y * n + x]) { seen[y * n + x] = 1; q.push(y * n + x); }
    }
    const edges = new Set();
    while (q.length) {
      const i = q.pop(), x = i % n, y = (i / n) | 0;
      if (x < 2 || y < 2 || x > n - 3 || y > n - 3) {
        const ang = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
        edges.add(Math.round(((ang + 360) % 360) / 45) % 8);
      }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (!this.inMap(xx, yy)) continue;
        const j = yy * n + xx;
        if (this.rail[j] && !seen[j]) { seen[j] = 1; q.push(j); }
      }
    }
    const before = this.s.stat.railLines || 0;
    this.s.stat.railLines = edges.size;
    if (edges.size > before) this.news({ title: `A railroad reaches out of the county (${edges.size} line${edges.size > 1 ? "s" : ""})`, text: "Cotton, lumber and cattle now come in by rail.", cat: "transport" });
  }

  // ---------------------------------------------------------------- weather
  weatherRow(yr, mo) {
    const W = this.pack.weather, row = W.years[yr]?.[mo];
    if (row) return { row, source: W.source_by_year[yr] || "era5" };
    // no record that far back: borrow the same month from a recorded year, chosen by a fixed hash
    const ys = this._wYears || (this._wYears = Object.keys(W.years).map(Number).filter((y) => W.source_by_year[y] === "era5" && W.years[y].every(Boolean)));
    if (!ys.length) return { row: [3.5, 1, 1.5, 80, 50, 25], source: "none" };
    if (yr > ys[ys.length - 1]) {
      // past the end of the record: one of the last recorded years comes round again whole, storms and all
      const recent = ys.slice(-(this.usa.future?.weather_years ?? 30));
      const pick = recent[Math.floor(hash2(yr, (this.s?.seed ?? 0) % 9973) * recent.length)];
      return { row: W.years[pick][mo], source: "projected", from: pick };
    }
    const pick = ys[Math.floor(hash2(yr * 12 + mo, this.pack.lat * 1000) * ys.length)];
    return { row: W.years[pick][mo], source: "reconstructed", from: pick };
  }

  _weather(yr, mo) {
    const s = this.s, { row, source, from } = this.weatherRow(yr, mo);
    const [rain, d1, d3, hi, lo, gust] = row;
    const again = source === "projected"; // a recorded year's weather, replayed in a year the record has not reached
    s.stat.weather = { rain, d1, d3, hi, lo, gust, source, from };
    this._again = again ? from : null;
    const stormYear = again ? from : yr;
    const storms = (this.pack.storms || []).filter((st) => st.year === stormYear && st.month === mo + 1).map((st) => (again ? { ...st, name: null } : st));
    let r3 = d3 ?? rain * 0.42;
    if (source === "reconstructed") r3 = Math.min(r3, 7); // borrowed weather never invents a catastrophe
    let forced = null;
    for (const m of s.mods) if (m.flood && m.until > s.t && !m.used) { forced = m; m.used = 1; }
    if (forced) r3 = forced.flood; // a named historical storm: the pack's figure stands in for the gridded record, which smooths out the worst cells
    const strongest = storms.sort((a, b) => b.felt_kt - a.felt_kt)[0];
    if (strongest && source !== "era5" && !again && !forced) r3 = Math.max(r3, 3 + strongest.felt_kt / 12);
    this._flood(r3, strongest, yr, mo);
    if (strongest && strongest.felt_kt >= 50) this._wind(strongest);
    if ((source === "era5" || again) && lo != null && lo < (this.freezeLine ??= this._freezeLine())) this._freeze(lo);
    s.stat.fmemDecay = 1;
  }

  _flood(r3, storm, yr, mo) {
    const s = this.s, F = TUNE.flood;
    const developed = s.stat.developed || 0; // share of land paved over
    const runoff = 1 + F.runoff * Math.min(1, developed / F.paved); // pavement sheds what prairie used to soak up
    const cap = F.cap + (s.stat.floodCap || 0);
    const stage = F.k * Math.max(0, r3 * runoff - cap) ** F.pow;
    const surge = storm && storm.felt_kt >= 64 ? (storm.felt_kt - 52) / 4.5 : 0;
    s.stat.lastStage = stage;
    if (stage <= 0.3 && surge <= 0) return;
    let homes = 0, people = 0, tiles = 0, dmg = 0;
    const now = [];
    const ipc = this.ipc();
    for (let i = 0; i < this.n2; i++) {
      if (this.water[i] === 1) continue;
      let d = stage - this.hand[i] - this.drain[i] * 1.4 - this.det[i] * 1.5;
      if (surge > 0 && this.portNear[i] | (this.wdist[i] <= 3 && this.elev[i] < surge * 1.6)) d = Math.max(d, surge - this.elev[i] * 0.5);
      if (d <= 0.15) continue;
      now.push([i, d]);
      const u = this.use[i];
      if (u === USE.EMPTY && !this.road[i]) continue;
      tiles++;
      const pp = this.pop[i];
      if (pp > 0) {
        const hit = Math.min(1, d / 4);
        people += pp * hit; homes += (pp * hit) / 2.8;
        this.cond[i] = Math.max(5, this.cond[i] - Math.round(10 + 25 * hit));
        this.fmem[i] = Math.min(255, this.fmem[i] + Math.round(30 + 50 * hit));
        dmg += pp * hit * ipc * 0.5;
      }
      if (this.jobs[i] > 0) { dmg += this.jobs[i] * Math.min(1, d / 4) * ipc * 0.8; this.cond[i] = Math.max(5, this.cond[i] - 8); }
      this.touch(i);
    }
    this._floodNow = now;
    if (people < Math.max(20, s.pop * 0.002) && surge <= 0) return;
    const cityCost = dmg * 0.06;
    s.money -= cityCost;
    s.stat.flood5 = (s.stat.flood5 || 0) + people;
    const name = storm ? (storm.name ? `${storm.category ? "Hurricane" : "Tropical Storm"} ${storm.name}` : storm.category ? "A hurricane" : "A tropical storm") : null;
    const real = this._again ? null : (this.pack.weather_notes || {})[`${yr}-${mo + 1}`];
    const again = this._again ? ` (The record has run out: this is the weather of ${this._again} come round again.)` : "";
    this.news({
      title: name ? `${name} floods ${this.pack.name}` : stage > 3 ? `${((w) => w[0].toUpperCase() + w.slice(1))(this.pack.terms?.streams || "rivers")} out of their banks` : "Flooding after heavy rain",
      text: `${r3.toFixed(1)} in. of rain in three days${surge > 0 ? ` and a ${Math.round(surge)} ft surge` : ""}. About ${Math.round(homes).toLocaleString("en-US")} homes took water; damage near ${fmtUSD(dmg)}.` + (real ? ` Real ${this.pack.name}: ${real}` : "") + again,
      cat: "flood", big: people > s.pop * 0.02, homes: Math.round(homes),
    });
  }

  _wind(storm) {
    const s = this.s, k = storm.felt_kt, codes = this.has("wind_codes") ? 0.5 : 1;
    const sev = clamp((k - 45) / 80, 0, 1) * codes;
    let dmg = 0;
    for (let i = 0; i < this.n2; i++) {
      if (this.use[i] === USE.EMPTY) continue;
      if (hash2(i, s.t) < sev) { this.cond[i] = Math.max(5, this.cond[i] - Math.round(30 * sev)); this.touch(i); }
      dmg += (this.pop[i] + this.jobs[i]) * sev * 0.12;
    }
    dmg *= this.ipc();
    s.money -= dmg * 0.05;
    const nm = storm.name ? `Hurricane ${storm.name}` : "A hurricane";
    if (k >= 64) this.news({ title: `${storm.category >= 1 ? nm : "A tropical storm"} strikes`, text: `Winds near ${Math.round(k * 1.15)} mph in town (the centre passed ${storm.miles_away} miles away). Damage near ${fmtUSD(dmg)}.`, cat: "weather", big: sev > 0.25 });
  }

  _freeze(lo) {
    const s = this.s;
    let codes = this.has("wind_codes") ? 0.4 : 1;
    for (const t of this.usa.techs) if (t.freeze_proof && this.has(t.id)) codes *= t.freeze_proof;
    if (!this.has("electric_light")) return;
    const sev = clamp((this.freezeLine + 2 - lo) / 14, 0, 1) * codes;
    const dmg = s.pop * this.ipc() * 0.02 * sev;
    s.money -= dmg * 0.1;
    s.mods.push({ g: -0.004 * sev, until: s.t + 12, label: "Hard freeze" });
    this.news({ title: `Hard freeze: ${Math.round(lo)}°F`, text: `Pipes burst and the lights go out across town. Damage near ${fmtUSD(dmg)}.` + (codes < 1 ? " Weatherised plants kept most of the grid up." : ""), cat: "weather", big: sev > 0.4 });
  }

  // ---------------------------------------------------------------- history
  _events(yr, mo) {
    const s = this.s;
    for (const e of this.usa.national_events) {
      if (e.year === yr && e.month - 1 === mo && !s.fired["us_" + e.year]) {
        s.fired["us_" + e.year] = s.t;
        if (e.revenue && e.months) s.mods.push({ rev: e.revenue, until: s.t + e.months, label: e.title });
        this.news({ title: e.title, text: e.text, cat: "nation", big: true });
      }
    }
    for (const e of this.pack.events || []) {
      if (s.fired[e.id] !== undefined) continue;
      if (e.year !== yr || ((e.month || 6) - 1) !== mo) continue;
      s.fired[e.id] = s.t;
      if (e.skip_if_flag && (this.flag(e.skip_if_flag) || this.has(e.skip_if_flag))) continue; // a flag, or a technology already adopted
      if (e.effects) this._effects(e.effects, e.title);
      if (e.decision) {
        s.pending.push({ id: e.id, t: s.t, due: s.t + (e.decision.months || 24) });
        this.news({ title: e.title, text: e.text, cat: e.category, big: true, decision: e.id });
      } else {
        this.news({ title: e.title, text: e.text, cat: e.category, big: !!e.big, real: e.kind === "real" });
      }
    }
    // decisions left unanswered go the way the real city went
    for (const p of [...s.pending]) if (p.due <= s.t) {
      const ev = this.pack.events.find((e) => e.id === p.id);
      const k = Math.max(0, ev.decision.options.findIndex((o) => o.historical));
      this.decide(p.id, k);
    }
    s.mods = s.mods.filter((m) => m.until > s.t);
  }

  _effects(fx, label) {
    const s = this.s;
    if (fx.growth) s.mods.push({ g: fx.growth, until: s.t + (fx.months || 12), label });
    if (fx.revenue) s.mods.push({ rev: fx.revenue, until: s.t + (fx.months || 12), label });
    if (fx.money) s.money += fx.money * this.ipc() * Math.max(300, s.pop); // a share of everything the city earns in a year
    if (fx.flag) s.flags[fx.flag] = 1;
    if (fx.unflag) delete s.flags[fx.unflag];
    if (fx.end_streetcars) { s.flags.streetcars_ended = 1; for (let i = 0; i < this.n2; i++) if (this.transit[i] === 1) { this.transit[i] = 0; this.touch(i); } this.netDirty = true; }
    if (fx.flood) s.mods.push({ flood: fx.flood, until: s.t + 2, label });
    if (fx.adopt && !this.has(fx.adopt)) { s.techs[fx.adopt] = s.t; if (fx.adopt === "zoning") s.techWip.zoning = s.t, delete s.techs.zoning; }
    if (fx.epidemic) {
      // share of people lost, cut by what the city has done about health
      let loss = fx.epidemic;
      if (this.has("public_health")) loss = 0;
      else { if (this.has("waterworks")) loss *= 0.8; if (this.has("sewers")) loss *= 0.7; loss *= 1.5 - 0.5 * s.svc.health; if (this.flag("quarantine")) loss *= 0.6; loss *= 1 + Math.min(1, (s.stat.crowded || 0) / Math.max(1, s.pop)); } // fever runs through crowded blocks
      this._lose(loss);
      s.mods.push({ g: fx.epidemic / 3, until: s.t + 36, label: "Newcomers after the fever" }); // the real town refilled within a few years
    }
    if (fx.pop_pct < 0) this._lose(-fx.pop_pct);
    else if (fx.pop_pct > 0) s.mods.push({ g: fx.pop_pct, until: s.t + 12, label }); // newcomers arrive over a year, as fast as there is room for them
    if (fx.shock) {
      // a bust in one industry: softened by everything else the city lives on
      const sh = fx.shock, have = (sh.mitigators || []).filter((id) => s.proj[id]?.done || this.has(id)).length;
      const relief = clamp(((have - (sh.real_have ?? 0)) / Math.max(1, (sh.mitigators || []).length)) * 1.5, -0.6, 0.75);
      s.mods.push({ g: -sh.depth * (1 - relief), rev: -(sh.revenue || 0) * (1 - relief), until: s.t + sh.months, label });
      s.stat.bustRelief = relief;
      s.flags._bust = s.t + sh.months;
    }
  }

  _lose(share) {
    if (share <= 0) return;
    for (let i = 0; i < this.n2; i++) if (this.pop[i] > 0) this.pop[i] *= 1 - share;
    this.s.pop *= 1 - share;
  }

  // ---------------------------------------------------------------- yearly bookkeeping
  _yearly(boot) {
    const s = this.s, n = this.n, n2 = this.n2, c = this.usa.costs;
    // amenity and nuisance fields
    this.amen.fill(0); this.nuis.fill(0); this.cover.fill(0); this.det.fill(0);
    const covPop = { schools: 0, safety: 0, health: 0 };
    const spread = (arr, i, r, v) => {
      const x = i % n, y = (i / n) | 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        arr[yy * n + xx] += v / (1 + Math.max(Math.abs(dx), Math.abs(dy)));
      }
    };
    let maint = 0, developed = 0, land = 0, special = 0, floodCap = 0, lvSum = 0, lvN = 0, nuisR = 0, popR = 0, demand = 0, capMi = 0, platted = 0;
    const projs = this.pack.projects || [];
    for (let i = 0; i < n2; i++) {
      if (this.water[i] !== 1) land++;
      const u = this.use[i];
      if (this.bld[i]) {
        const plant = this.bld[i] >= utilities.PLANT_BASE ? this.usa.utilities.plants[this.bld[i] - utilities.PLANT_BASE] : null;
        if (plant?.nuis) spread(this.nuis, i, 3, plant.nuis);
        const p = !plant && this.bld[i] >= 50 ? projs[this.bld[i] - 50] : null, b = p || plant ? null : this.usa.buildings[this.bld[i] - 1];
        if (p) { spread(this.amen, i, 3, p.gives?.amenity ?? 0.2); if (p.gives?.nuisance) spread(this.nuis, i, 3, p.gives.nuisance); }
        else if (b) {
          if (b.amenity) spread(this.amen, i, b.radius, b.amenity);
          const bit = b.service ? SVC_BIT[b.service] : 0, x0 = i % n, y0 = (i / n) | 0, r = b.radius;
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            const xx = x0 + dx, yy = y0 + dy;
            if (xx < 0 || yy < 0 || xx >= n || yy >= n || dx * dx + dy * dy > r * r + 1) continue;
            if (bit) this.cover[yy * n + xx] |= bit;
            if (b.id === "detention") this.det[yy * n + xx] = 1;
          }
        }
      }
      if (u === USE.I && this.jobs[i] > 50) spread(this.nuis, i, 2, 0.3 * Math.min(2, this.jobs[i] / 700));
      if (this.veg[i] === 1 && u === USE.EMPTY) this.amen[i] += 0.04;
      if (this.zone[i] === ZONE.R_LOW) this.amen[i] += 0.12;
      if (this.road[i] >= 5) this.nuis[i] += 0.12;
      const r = this.road[i];
      if (r) { maint += c.road[r] * (r >= 4 ? 0.3 : 1); capMi += [0, 0.3, 0.6, 1, 3, 8, 15][r]; }
      if (this.rail[i]) maint += 0;
      if (this.transit[i]) maint += c.transit[this.transit[i]] * 0.6;
      if (this.drain[i]) maint += c.drain[this.drain[i]];
      if (this.plat[i]) { maint += c.plat * 0.5; platted++; }
      if (u !== USE.EMPTY) developed++;
    }
    for (const i in s.marks) { const p = projs[s.marks[i]]; if (p) spread(this.amen, +i, 2, p.gives?.amenity ?? 0.15); }
    for (const p of projs) {
      const st = s.proj[p.id];
      if (!st?.done) continue;
      if (p.gives?.flood_cap) floodCap += p.gives.flood_cap;
      if (p.gives?.jobs_share) special += p.gives.jobs_share * s.pop * 0.42;
      if (p.cost && !p.auto) maint += (p.cost / this.ipc(p.cost_year || p.year)) * this.projectShare(p) * 0.6;
    }
    for (const t of this.usa.techs) if (this.has(t.id)) { if (t.flood_cap) floodCap += t.flood_cap; if (t.road_capacity) capMi *= t.road_capacity; }
    for (let i = 0; i < n2; i++) if (this.use[i] === USE.R && this.pop[i] > 0) {
      nuisR += this.nuis[i] * this.pop[i]; popR += this.pop[i];
      const cv = this.cover[i];
      if (cv & 1) covPop.schools += this.pop[i]; if (cv & 2) covPop.safety += this.pop[i]; if (cv & 4) covPop.health += this.pop[i];
      if (cv) this.amen[i] += 0.04 * ((cv & 1) + ((cv >> 1) & 1) + ((cv >> 2) & 1));
      lvSum += Math.exp(-this.access[i] / 14) * (1 + this.amen[i]) * (this.cond[i] / 100) * this.pop[i]; lvN += this.pop[i];
      demand += this.pop[i] * 0.42 * Math.min(60, this.access[i]);
      // slow ageing; upkeep spending slows it
      if (!boot && hash2(i, s.t) < 0.35 / s.svc.works && this.cond[i] > 20) this.cond[i]--;
      if (!boot && this.fmem[i] > 0) this.fmem[i] = Math.floor(this.fmem[i] * 0.8);
    }
    const ipc = this.ipc();
    s.stat.maintYear = maint * ipc * c.maintenance_share * s.svc.works;
    s.stat.developed = land ? developed / land : 0;
    s.stat.platted = platted;
    s.stat.specialJobs = special;
    utilities.update(this);
    s.stat.floodCap = floodCap;
    s.stat.landValue = lvN ? clamp(lvSum / lvN, 0, 1) : 0.5;
    s.stat.nuisR = popR ? nuisR / popR : 0;
    s.stat.cov = {};
    for (const k in covPop) s.stat.cov[k] = popR < TUNE.townPop ? 1 : covPop[k] / popR; // a small town needs no branch stations
    // congestion: commuter-minutes asked of the road network against what it can carry
    const auto = this.has("automobile");
    const cars = auto ? clamp((s.t - s.techs.automobile) / 12 / 22, 0.08, 1) : 0; // car ownership takes a generation
    s.stat.congestion = auto && capMi > 0 ? (demand * cars) / (capMi * 5200) : 0;
    s.stat.floodIdx = s.pop > 0 ? (s.stat.flood5 || 0) / s.pop / 5 : 0;
    s.stat.flood5 = (s.stat.flood5 || 0) * 0.8;
    // income index: a city ahead of its real self is richer per head, behind is poorer
    const inc = this.pack.benchmark.income_index;
    s.stat.incomeIdx = (inc ? lerpSeries(inc, this.year) : 1) * clamp(1 + 3 * (s.stat.gDrivers || 0), 0.75, 1.3) * (0.9 + 0.1 * s.svc.schools);
    s.stat.gdp = s.pop * ipc * s.stat.incomeIdx;
    s.stat.realGdp = this.realPop() * ipc * (inc ? lerpSeries(inc, this.year) : 1);
    if (!boot) {
      s.hist.push([this.year, Math.round(s.pop), Math.round(this.realPop(this.year)), Math.round(s.money), Math.round(s.stat.gdp), Math.round(s.jobs)]);
      this.allDirty = true;
    }
  }

  _census(yr) {
    const s = this.s, real = Math.round(this.realPop(yr));
    const landMi = (s.stat.platted || 1) * this.tileMi * this.tileMi;
    const rec = { year: yr, pop: Math.round(s.pop), real, sqmi: Math.round(landMi * 10) / 10, density: Math.round(s.pop / landMi), groups: s.groups ? { ...s.groups } : null, jobs: Math.round(s.jobs), gdp: s.stat.gdp };
    s.census.push(rec);
    const pct = real ? Math.round((s.pop / real - 1) * 100) : 0;
    this.news({ title: `Census of ${yr}: ${Math.round(s.pop).toLocaleString("en-US")} people`, text: this.beyondRecord(yr) ? `The projection for the ${this.pack.name} area was ${real.toLocaleString("en-US")}: the real record ended in ${Math.floor(this.recordEnd)}. You are ${pct >= 0 ? pct + "% ahead of" : -pct + "% behind"} it.` : `The real ${this.pack.name} area counted ${real.toLocaleString("en-US")}. You are ${pct >= 0 ? pct + "% ahead of" : -pct + "% behind"} history.`, cat: "census", big: true, census: yr });
    this.emit("census", rec);
  }

  _businesses(yr, mo) {
    if (mo !== 3) return; // once a year, in April
    const s = this.s, list = this.pack.businesses || [], n = this.n;
    const taken = new Map();
    for (const id in s.biz) { const st = s.biz[id]; if (st.tile != null && !st.gone) taken.set(st.tile, (taken.get(st.tile) || 0) + 1); }
    for (const b of list) {
      const st = s.biz[b.id];
      if (st) {
        if (!st.gone && b.until && yr >= b.until) { st.gone = yr; this.news({ title: `${b.name}: ${b.fate_short || "gone"}`, text: b.fate || "", cat: "business" }); }
        continue;
      }
      if (yr < b.from || (b.until && yr >= b.until)) continue;
      if (yr - b.from > 40) { s.biz[b.id] = { never: 1 }; continue; }
      // it comes when the city is big enough: at least 60% of the size the real city had then
      if (s.pop < 0.6 * this.realPop(b.from)) continue;
      if (b.needs_flag && !this.flag(b.needs_flag)) continue;
      const want = b.tile_use === "industrial" ? USE.I : USE.C;
      let home = -1, best = 1e9;
      const site = b.lat != null ? this.siteTile({ site: [b.lat, b.lon] }) : s.center;
      const sx = site % n, sy = (site / n) | 0;
      for (let i = 0; i < this.n2; i++) if (this.use[i] === want && this.jobs[i] > 20) {
        const d = Math.hypot((i % n) - sx, ((i / n) | 0) - sy) + hash2(i, b.from) * 0.5 + (taken.get(i) || 0) * 1.2; // spread the signs along the street
        if (d < best) { best = d; home = i; }
      }
      if (home < 0) continue;
      s.biz[b.id] = { y: yr, tile: home }; taken.set(home, (taken.get(home) || 0) + 1);
      const late = yr - b.from;
      this.news({ title: `${b.name} opens`, text: `${b.what || ""}${late > 0 ? ` (Real ${this.pack.name}: ${b.from}.)` : ""}${b.slogan ? ` “${b.slogan}”` : ""}`, cat: "business", biz: b.id });
    }
  }

  tenants(i) {
    const out = [];
    for (const b of this.pack.businesses || []) { const st = this.s.biz[b.id]; if (st && st.tile === i && !st.gone) out.push(b); }
    return out;
  }
}

const SVC_BIT = { schools: 1, safety: 2, health: 4 };
const CENTRE_KINDS = new Set(["institution", "airport", "port", "industry"]);

function fmtUSD(v) {
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(a / 1e9).toFixed(1)} billion`;
  if (a >= 1e6) return `$${(a / 1e6).toFixed(1)} million`;
  return `$${Math.round(a).toLocaleString("en-US")}`;
}

export { rng32 };

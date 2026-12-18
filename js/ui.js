// Everything outside the map: the top bar, tools, panels, the newspaper, decisions.

import { USE, ZONE } from "./sim/city.js";
import * as utilities from "./sim/utilities.js";
import * as civics from "./sim/civics.js";
import { money, num, MONTHS, clamp } from "./sim/util.js";
import { track, trackIn } from "./track.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const USE_NAME = ["Open lots", "Homes", "Shops & offices", "Industry", "Public"];
const KIND_ORDER = ["railroad", "port", "streetcar", "freeway", "tollway", "bridge", "tunnel", "transit", "airport", "flood", "water", "institution", "landmark", "stadium", "industry"];
const KIND_NAME = { railroad: "Railroads", port: "Port & ship channel", streetcar: "Streetcars", freeway: "Freeways", tollway: "Toll roads", bridge: "Bridges", tunnel: "Tunnels", transit: "Transit", airport: "Airports", flood: "Flood control", water: "Water supply", institution: "Institutions", landmark: "Landmarks", stadium: "Stadiums", industry: "Industry" };

export class UI {
  constructor(city, view, host) {
    this.city = city; this.view = view; this.host = host;
    this.tool = { id: "inspect" }; this.panel = null; this.seenNews = city.s.news.length; this.queue = [];
    $("cityName").textContent = city.pack.name;
    if ((host.cities || []).length > 1) { // the city's name opens the list of cities
      const brand = $("cityName").parentElement;
      brand.classList.add("pick"); brand.title = "Choose another city"; brand.tabIndex = 0; brand.setAttribute("role", "button");
      brand.onclick = () => this.cities();
      brand.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.cities(); } };
    }
    const pace = $("pace");
    pace.innerHTML = city.usa.pace.modes.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
    pace.value = city.s.pace;
    pace.onchange = () => { city.s.pace = pace.value; host.save(); trackIn(city, "pace", { pace: pace.value }); this.toast(city.usa.pace.modes.find((m) => m.id === pace.value).blurb); };
    $("pause").onclick = () => this.togglePause();
    $("overlay").onchange = (e) => { view.overlay = e.target.value; view.dirty = true; trackIn(city, "lens", { lens: e.target.value }); };
    document.querySelectorAll("[data-tool]").forEach((b) => (b.onclick = () => { trackIn(city, "tool", { tool: b.dataset.tool }); this.pickTool(b.dataset.tool); }));
    document.querySelectorAll("[data-panel]").forEach((b) => (b.onclick = () => { trackIn(city, "panel", { panel: b.dataset.panel }); this.open(b.dataset.panel); }));
    $("panelClose").onclick = () => this.open(null);
    $("panelBody").addEventListener("click", (e) => this.click(e));
    $("panelBody").addEventListener("input", (e) => this.input(e));
    // sliders report where they were left, not every step on the way
    $("panelBody").addEventListener("change", (e) => this.changed(e));
    $("panelBody").addEventListener("mouseover", (e) => { const el = e.target.closest("[data-ghost]"); if (el) this.ghost(el.dataset.ghost); });
    $("panelBody").addEventListener("mouseleave", () => this.ghost(null));
    $("modalCard").addEventListener("click", (e) => this.modalClick(e));
    $("modalCard").addEventListener("input", (e) => this.input(e));
    $("modalCard").addEventListener("change", (e) => this.changed(e));
    $("ticker").onclick = () => this.open("news");
    $("help").onclick = () => this.tour(0, "help");
    $("coach").addEventListener("click", (e) => { const b = e.target.closest("[data-coach]"); if (b) this.tourGo(b.dataset.coach); });
    addEventListener("resize", () => { if (this.touring()) this.tour(this.tourAt); });
    city.on((type, data) => {
      // the yearly budget, for a mayor who is running things (at Sprint, every fifth year)
      if (type === "tick" && city.month === 0 && city.s.council !== "historian" && city.s.budgetWindow !== false && city.s.pop > 1000 && (city.s.pace !== "sprint" || city.year % 5 === 0) && !this.queue.some((q) => q.type === "budget")) this.queue.push({ type: "budget" });
      if (type === "news") { if (data.decision) this.queue.push({ type: "decision", id: data.decision }); else if (data.census) { this.queue = this.queue.filter((q) => q.type !== "census"); this.queue.push({ type: "census", year: data.census }); } if (data.big) this.toast(data.title); }
    });
    for (const p of city.s.pending) this.queue.push({ type: "decision", id: p.id });
  }

  // ---------------------------------------------------------------- top bar
  refresh(full) {
    const c = this.city, s = c.s, st = s.stat;
    this.guide();
    const us = $("utilState"); if (us) us.innerHTML = this.utilityState();
    $("date").textContent = `${MONTHS[c.month]} ${c.year}`;
    const era = [...c.usa.eras].reverse().find((e) => c.year >= e.from);
    $("era").textContent = era ? era.name : "";
    $("pop").textContent = num(s.pop);
    const real = c.realPop(), d = real > 0 ? s.pop / real - 1 : 0;
    const vs = $("popVs"); vs.textContent = `${d >= 0 ? "+" : ""}${Math.round(d * 100)}% vs ${c.beyondRecord() ? "projected" : "real"} ${num(real)}`; vs.className = d >= 0 ? "up" : "down";
    $("money").textContent = money(s.money);
    const net = (st.rev || 0) - (st.svc || 0) - (st.maintYear || 0) - (st.interest || 0);
    const ne = $("net"); ne.textContent = `${net >= 0 ? "+" : ""}${money(net)}/yr`; ne.className = net >= 0 ? "up" : "down";
    const w = st.weather;
    if (w) $("weather").innerHTML = `<b>${w.rain.toFixed(1)}"</b> rain · <b>${Math.round(w.hi)}°</b>/${w.lo == null ? "–" : Math.round(w.lo) + "°"} <span title="${w.source === "era5" ? "ERA5 reanalysis, real daily record" : w.source === "nclimdiv" ? "NOAA county monthly record" : w.source === "projected" ? `Past the end of the record: the weather of ${w.from}, come round again` : "No record this early: borrowed from a recorded year"}">${w.source === "era5" ? "●" : w.source === "nclimdiv" ? "◐" : w.source === "projected" ? "↻" : "○"}</span>`;
    const dm = this.demand();
    $("dR").style.height = `${Math.round(dm.r * 22)}px`;
    $("dC").style.height = `${Math.round(dm.c * 22)}px`;
    $("dI").style.height = `${Math.round(dm.i * 22)}px`;
    $("demand").title = (dm.sh > 0.05 ? "Newcomers are being turned away: open more land" : dm.crowded > 0.05 ? `No room in reach: ${Math.round(dm.crowded * 100)}% of people are doubled up in crowded blocks. Faster transit or more land relieves it` : `Room for about ${num(dm.lots)} more people on opened land`) + ". Click for the numbers.";
    $("pause").textContent = this.host.isPaused() ? "▶" : "❚❚";
    const unseen = s.news.length - this.seenNews;
    const badge = $("newsBadge"); badge.hidden = unseen <= 0 || this.panel === "news"; badge.textContent = unseen > 99 ? "99+" : unseen;
    const last = s.news[s.news.length - 1];
    if (last) $("ticker").innerHTML = `<time>${MONTHS[last.m]} ${last.y}</time><b>${esc(last.title)}</b><span>${esc(last.text || "")}</span>`;
    if (this.panel && (full || c.month === 0 || this.panel === "news" || this.panel === "projects" || this.panel === "demand")) this.render();
    this.pump();
  }

  // The demand meter: how much each use wants against the room it has. Each bar runs from 0 to 1.
  //   R: a year of newcomers against the room for them (room left in built blocks, plus about 600 people
  //      for each empty lot homes would take), or the share turned away this month if that is worse.
  //   C, I: the jobs still missing against the room in blocks of that kind.
  demand() {
    const c = this.city, st = c.s.stat;
    const want = c._want || 0, lots = (st.roomR || 0) + (st.vacantR ?? st.vacant ?? 0) * 600;
    const sh = st.shortage || 0, crowded = (st.crowded || 0) / Math.max(1, c.s.pop);
    const gapC = (st.wantC || 0) - (st.curC || 0), gapI = (st.wantI || 0) - (st.curI || 0);
    return {
      want, lots, sh, crowded, gapC, gapI,
      r: Math.max(clamp((Math.max(0, want) * 12) / Math.max(100, lots), 0.05, 1), sh),
      c: clamp((gapC * 8) / Math.max(200, st.roomC || 0), 0.05, 1),
      i: clamp((gapI * 8) / Math.max(200, st.roomI || 0), 0.05, 1),
    };
  }

  clock(frac) { $("monthBar").firstElementChild.style.width = `${Math.round(clamp(frac, 0, 1) * 100)}%`; }
  togglePause() { this.host.setPaused(!this.host.isPaused()); trackIn(this.city, "pause", { on: this.host.isPaused() }); $("pause").textContent = this.host.isPaused() ? "▶" : "❚❚"; }
  blocking() { return !$("modal").hidden || this.touring(); }
  escape() { if (this.touring()) this.tourGo("end"); else if (!$("modal").hidden && this.modalDismiss) this.closeModal(); else if (this.panel) this.open(null); else this.pickTool("inspect"); }

  toast(text, bad) { const box = $("toasts"); while (box.children.length >= 4) box.firstElementChild.remove(); const t = document.createElement("div"); t.className = "toast" + (bad ? " bad" : ""); t.textContent = text; $("toasts").append(t); setTimeout(() => t.remove(), 4600); }
  quote(x, y, text, ok) { const q = $("quote"); if (text == null) { q.hidden = true; return; } q.hidden = false; q.textContent = text; q.className = ok ? "" : "bad"; q.style.left = x + 14 + "px"; q.style.top = y + 14 + "px"; }

  // ---------------------------------------------------------------- tools
  pickTool(id) {
    const c = this.city;
    document.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("on", b.dataset.tool === id));
    this.view.utilities = id === "util";
    const sub = $("sub"); sub.innerHTML = "";
    const opt = (label, small, on, fn, disabled) => { const b = document.createElement("button"); b.innerHTML = `${esc(label)}<small>${esc(small)}</small>`; if (on) b.className = "on"; b.disabled = !!disabled; b.onclick = fn; sub.append(b); };
    if (id === "inspect") this.tool = { id };
    if (id === "plat") {
      this.tool = { id, level: c.s.zoning ? this.tool.level || ZONE.R : 0 };
      const note = document.createElement("p");
      note.textContent = c.s.zoning ? "Drag to open land. It is zoned as chosen under Zone." : `Drag to open land for building: ${money(c.cost("plat"))} a tile. With no zoning, builders decide what goes up. Roads follow on their real lines.`;
      sub.append(note);
    }
    if (id === "zone") {
      const zs = c.s.zoning ? [[ZONE.R_LOW, "Houses only", "Single-family, low density"], [ZONE.R, "Residential", "Any homes, any height"], [ZONE.C, "Commercial", "Shops and offices"], [ZONE.I, "Industrial", "Plants, yards and warehouses"]]
        : [[ZONE.R_LOW, "Deed restriction", "Houses only on these lots. Private covenants: the one land-use rule a city without zoning has."], [ZONE.ANY, "Lift restriction", "Let the market decide"]];
      const cur = zs.some((z) => z[0] === this.tool.level) && this.tool.id === "zone" ? this.tool.level : zs[0][0];
      this.tool = { id, level: cur };
      for (const [lv, name, small] of zs) opt(name, small, lv === cur, () => { this.tool.level = lv; this.pickTool("zone"); });
      if (!c.s.zoning) { const p = document.createElement("p"); p.innerHTML = c.has("zoning") ? "" : c.year >= 1916 ? "Zoning exists elsewhere. Adopt it under Progress if you want to say what goes where." : "Zoning has not been invented (New York, 1916)."; if (p.innerHTML) sub.append(p); }
      this.view.overlay = "zones"; $("overlay").value = "zones";
    }
    if (id === "build") {
      const cur = this.tool.id === "build" ? this.tool.level : 0;
      this.tool = { id, level: cur, single: true };
      c.usa.buildings.forEach((b, k) => { const locked = c.year < b.year || (b.needs && !c.has(b.needs)); opt(`${b.name} · ${money(c.cost("build", k))}`, locked ? (b.needs ? `Needs ${c.techById[b.needs].name}` : `From ${b.year}`) : b.does, k === cur, () => { this.tool.level = k; this.pickTool("build"); }, locked); });
      this.view.overlay = "services"; $("overlay").value = "services";
    }
    if (id === "bulldoze") { this.tool = { id }; const p = document.createElement("p"); p.textContent = "Drag to clear buildings (a buy-out). The land stays open."; sub.append(p); }
    if (id === "road" || id === "rail" || id === "transit") this.lineTool(id, opt, sub);
    if (id === "util") this.utilityTool(opt, sub);
    this.guide();
    this.view.dirty = true;
  }

  // Lines, mains and plants: choose what to lay, and see whether there is enough of each.
  utilityTool(opt, sub) {
    const c = this.city, u = c.usa.utilities;
    const types = u.plants.filter((t) => utilities.available(c, t));
    const pick = this.utilPick && (this.utilPick === "wire" || this.utilPick === "pipe" || types.some((t) => t.id === this.utilPick)) ? this.utilPick : "wire";
    this.tool = pick === "wire" || pick === "pipe" ? { id: pick, nav: "util" } : { id: "plant", level: pick, single: true, nav: "util" };
    const state = document.createElement("p");
    state.innerHTML = this.utilityState();
    state.id = "utilState";
    sub.append(state);
    const choose = (id) => () => { this.utilPick = id; this.pickTool("util"); };
    const power = utilities.active(c, "power"), water = utilities.active(c, "water") || utilities.active(c, "sewage");
    opt(`Power lines · ${money(utilities.lineCost(c, "wire"))}`, power ? "a tile, along real streets" : "adopt Electric light first", pick === "wire", choose("wire"), !power);
    opt(`Water mains · ${money(utilities.lineCost(c, "pipe"))}`, water ? "a tile, under real streets" : "adopt Waterworks first", pick === "pipe", choose("pipe"), !water);
    for (const t of types) opt(`${t.name} · ${money(utilities.plantCost(c, t))}`, `${t.size.toLocaleString()} ${u.kinds[t.kind].unit}`, pick === t.id, choose(t.id));
  }

  utilityState() {
    const c = this.city, s = c.s, u = c.usa.utilities;
    const on = utilities.KINDS.filter((k) => utilities.active(c, k));
    if (!on.length) return "The town has wells, lamps and privies. Adopt Waterworks, Sewers or Electric light under Progress to take on a utility.";
    const fmt = (v) => (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString());
    const rows = on.map((k) => `<b>${k[0].toUpperCase() + k.slice(1)}</b> ${fmt(s.util.cap[k] || 0)} of ${fmt(utilities.demand(c, k))} ${u.kinds[k].unit}${s.util.short[k] > 0.01 ? ` · <span class="down">${Math.round(s.util.short[k] * 100)}% without</span>` : ""}`);
    return rows.join("<br>") + `<br>Utility fund ${money(s.util.fund)} (rates, not taxes)` + (s.council !== "off" ? "<br>The council keeps these up for you." : "<br>Plants and lines are yours to build.");
  }

  // Streets, rails and streetcars: the player lays them, but only where the real ones run.
  lineTool(id, opt, sub) {
    const c = this.city;
    const all = id === "road" ? [[1, "Trail"], [2, "Graded road"], [3, "Paved arterial"], [4, "Highway"], [5, "Freeway"]] : id === "rail" ? [[1, "Railroad"]] : [[1, "Streetcar"], [2, "Light rail"]];
    const max = id === "road" ? c.maxRoad() : id === "rail" ? (c.has("railroad") ? 1 : 0) : c.maxTransit();
    const prev = this.tool.id === id ? this.tool.level : 0;
    const cur = prev && prev <= max ? prev : Math.max(1, id === "road" ? Math.min(3, max) : 1);
    this.tool = { id, level: cur };
    for (const [lv, name] of all) opt(`${name} · ${money(c.cost(id === "road" ? "road" : id, id === "rail" ? undefined : lv))}`, lv <= max ? "a tile" : "not invented or adopted yet", lv === cur, () => { this.tool.level = lv; this.pickTool(id); }, lv > max);
    const p = document.createElement("p");
    p.textContent = `Gold lines show where the real ${id === "rail" ? "railroads" : id === "transit" ? "lines" : cur >= 4 ? "highways" : "streets"} of ${c.pack.name} run. Drag across them to build; nothing can be laid anywhere else.` + (id === "transit" ? " A line needs a street under it." : id === "rail" ? " Private companies carry almost all of the cost. Track steers where works and yards go; the trade a great line brings comes from funding it under Projects." : "");
    sub.append(p);
    if (id === "road") {
      const auto = c.s.autoStreets !== false;
      opt(auto ? "Crews also pave on their own" : "Crews wait for you", auto ? "Press to lay every street yourself" : "Press to let the works budget pave streets", false, () => { c.s.autoStreets = !auto; this.host.save(); trackIn(c, "auto_streets", { on: !auto }); this.pickTool(id); });
    }
  }

  // What the tool in hand could still build, shown on the map.
  guide() {
    const t = this.tool, c = this.city;
    this.view.sites = null;
    if (t.id === "plant") {
      const pt = utilities.plantType(c, t.level);
      this.view.guide = null; this.view.sites = utilities.realSites(c, pt.kind).filter((i) => !utilities.siteProblem(c, pt, i)); this.view.dirty = true; return;
    }
    if (t.id === "wire" || t.id === "pipe") {
      const layer = c[t.id], streets = new Set(c.realSet("road", 1));
      for (let i = 0; i < c.n2; i++) if (c.road[i]) streets.add(i);
      this.view.guide = { all: streets, todo: [...streets].filter((i) => !layer[i] && c.water[i] !== 1) }; this.view.dirty = true; return;
    }
    const real = c.realSet(t.id, t.level);
    if (!real) { this.view.guide = null; return; }
    const have = c[t.id], level = t.id === "rail" ? 1 : t.level;
    this.view.guide = { all: real, todo: [...real].filter((i) => have[i] < level && !(c.wip[i] && t.id !== "transit") && c.water[i] !== 1) };
    this.view.dirty = true;
  }

  // ---------------------------------------------------------------- hover and inspect
  describe(i) {
    const c = this.city, n = c.n, x = i % n, y = (i / n) | 0;
    const u = c.use[i], w = c.water[i];
    const lines = [];
    let title = w === 1 ? "Open water" : w === 2 ? this.streamName(i) || c.pack.terms?.stream || "Stream" : c.plat[i] ? USE_NAME[u] : c.veg[i] === 1 ? "Woods" : c.veg[i] === 2 ? "Marsh" : "Prairie";
    const bcode = c.bld[i], mark = c.s.marks[i];
    if (bcode >= utilities.PLANT_BASE) title = c.usa.utilities.plants[bcode - utilities.PLANT_BASE].name;
    else if (bcode) title = bcode >= 50 ? c.pack.projects[bcode - 50].name : c.usa.buildings[bcode - 1].name + (u === USE.R ? " and homes" : "");
    else if (mark != null) title = c.pack.projects[mark].name;
    if (c.pop[i] >= 1) lines.push(`${num(c.pop[i])} residents` + (u === USE.R && c.crowdLimit() > 1.001 && c.pop[i] > c.capR(i, c.densityTech()) * 1.15 ? " · <i>crowded</i>" : ""));
    if (c.jobs[i] >= 1) lines.push(`${num(c.jobs[i])} jobs`);
    if (w !== 1) {
      lines.push(`${Math.round(c.access[i])} min to work · ${c.elev[i]} ft`);
      const h = c.hand[i] + c.drain[i] * 1.4 + c.det[i] * 1.5;
      lines.push(h < 2.2 ? "<i>Floods in ordinary storms</i>" : h < 4.5 ? "<i>Floods in big storms</i>" : h < 7.5 ? "Floods only in the worst storms" : "High ground");
      if (c.road[i]) lines.push(["", "Trail", "Graded road", "Paved arterial", "Highway", "Freeway", "Wide freeway"][c.road[i]] + (this.roadName(i) ? `: ${this.roadName(i)}` : ""));
      if (c.rail[i]) lines.push("Railroad");
      if (c.transit[i]) lines.push(c.transit[i] === 2 ? "Light rail" : "Streetcar line");
      if (c.zone[i] === ZONE.R_LOW) lines.push(c.s.zoning ? "Zoned: houses only" : "Deed-restricted: houses only");
      else if (c.s.zoning && c.zone[i]) lines.push("Zoned: " + ["", "", "residential", "commercial", "industrial"][c.zone[i]]);
      if (c.cond[i] < 35 && u !== USE.EMPTY) lines.push("<i>Run down</i>");
      if (c.built[i] && u !== USE.EMPTY) lines.push(`Built ${c.built[i]}`);
      for (const b of c.tenants(i)) lines.push(`<b>${esc(b.name)}</b>${b.slogan ? ` — “${esc(b.slogan)}”${b.trademark ? " ®" : ""}` : ""}`);
    }
    return { title, lines, x, y };
  }

  streamName(i) { const s = this.city.pack.streams; this._si ||= (() => { const m = new Map(); for (const k in s) for (const t of s[k]) if (!m.has(t)) m.set(t, k); return m; })(); return this._si.get(i); }
  roadName(i) {
    const p = this.city.pack;
    this._ri ||= (() => { const m = new Map(); for (const k in p.arterials) for (const t of p.arterials[k]) if (!m.has(t)) m.set(t, k); for (const k in p.routes) for (const t of p.routes[k].tiles) m.set(t, p.routes[k].names[0] || k); return m; })();
    return this._ri.get(i);
  }

  tip(i, x, y) {
    const t = $("tip");
    if (i < 0) { t.hidden = true; return; }
    const d = this.describe(i);
    t.innerHTML = `<b>${esc(d.title)}</b><br>${d.lines.join("<br>")}`;
    t.hidden = false; t.style.left = Math.min(x + 16, innerWidth - 300) + "px"; t.style.top = Math.min(y + 18, innerHeight - 160) + "px";
  }
  hideTip() { $("tip").hidden = true; }
  inspect(i) { const c = this.city, b = c.bld[i], k = b >= utilities.PLANT_BASE ? null : b >= 50 ? b - 50 : c.s.marks[i]; if (k != null && c.pack.projects[k]) { this.focus = c.pack.projects[k].id; this.open("projects"); } }
  ghost(id) { const p = id && this.city.projById[id]; const tiles = p ? this.city.projectTiles(p) : null; const site = p ? this.city.siteTile(p) : -1; this.view.ghost = p ? new Set(site >= 0 ? [...tiles, site] : tiles) : null; this.view.dirty = true; }

  // ---------------------------------------------------------------- panels
  open(name) {
    this.panel = name; $("panel").hidden = !name;
    document.querySelectorAll("[data-panel]").forEach((b) => b.classList.toggle("on", b.dataset.panel === name));
    if (name === "news") this.seenNews = this.city.s.news.length;
    if (!name) this.ghost(null);
    if (name) { this.render(); if (!this.focus) $("panel").scrollTop = 0; }
  }

  render() {
    const top = $("panel").scrollTop;
    $("panelBody").innerHTML = this["p_" + this.panel]();
    if (this.focus) { const el = document.querySelector(`[data-ghost="${this.focus}"]`); if (el) el.scrollIntoView({ block: "center" }); this.focus = null; }
    else $("panel").scrollTop = top;
  }

  p_projects() {
    const c = this.city, s = c.s, list = c.pack.projects || [];
    let h = `<h2>Projects</h2><p class="lede">The real ${esc(c.pack.name)}, on its real alignments and sites. You do not choose where; you choose when, in what order, and whether at all. Costs are the recorded ones, moved to today's wages, times the share the city itself carried. Hover to see where it goes.</p>`;
    const groups = {};
    for (const p of list) (groups[p.kind] ||= []).push(p);
    const kinds = [...KIND_ORDER.filter((k) => groups[k]), ...Object.keys(groups).filter((k) => !KIND_ORDER.includes(k))];
    const row = (p) => {
      const st = s.proj[p.id], can = c.canStart(p);
      const cls = st?.done ? "done" : st?.lost ? "lost" : can.ok ? "ready" : "";
      const lead = p.alt ? `<span class="tag lead">the real city never built it</span>` : p.year ? (st?.done ? null : c.year < p.year ? `<span class="tag lead">${p.year - c.year} yr before the real one</span>` : `<span class="tag lag">real city had it in ${p.year}</span>`) : "";
      let foot;
      if (st?.done) foot = `<span class="why">Opened ${c.pack.founded.year + Math.floor((c.pack.founded.month - 1 + st.done) / 12)}${p.year ? ` · real ${p.year}` : ""}</span>`;
      else if (st?.lost) foot = `<span class="why">Lost</span>`;
      else if (st) foot = `<span class="why">${st.stalled ? "Stalled: no money" : p.auto ? "Private money, on its way" : "Building"} · ${Math.round(((st.n || 0) / st.months) * 100)}%</span>`;
      else foot = `<span class="why">${can.ok ? `${money(can.cost)} over ${can.months} mo` : esc(can.why) + (can.cost ? ` · ${money(can.cost)}` : "")}</span><button class="btn" data-act="start" data-id="${p.id}" ${can.ok ? "" : "disabled"}>Fund it</button>`;
      const boost = p.boost ? `<span class="tag">growth ${p.boost >= 0.008 ? "●●●" : p.boost >= 0.004 ? "●●" : "●"}</span>` : "";
      return `<div class="item ${cls}" data-ghost="${p.id}"><header><b>${esc(p.name)}</b><span>${p.year || ""}</span></header>
        <p>${esc(p.why || "")}</p>${p.real_note ? `<p class="real">${esc(p.real_note)}${p.sources?.[0] ? ` <a href="${esc(p.sources[0])}" target="_blank" rel="noopener">source</a>` : ""}</p>` : ""}
        <div>${lead || ""}${boost}${p.window ? `<span class="tag lag">window ${p.window[0]}–${p.window[1]}</span>` : ""}</div>
        ${st && !st.done && !st.lost ? `<div class="bar"><i style="width:${Math.round(((st.n || 0) / st.months) * 100)}%"></i></div>` : ""}<footer>${foot}</footer></div>`;
    };
    for (const k of kinds) {
      const items = groups[k].filter((p) => !p.auto || s.proj[p.id]).sort((a, b) => (a.year || 9999) - (b.year || 9999));
      // show what is built or within reach; keep the far future folded away
      const show = items.filter((p) => s.proj[p.id] || !p.year || p.year <= c.year + 30 || c.canStart(p).ok);
      if (!show.length) continue;
      h += `<h3>${KIND_NAME[k] || k}</h3>` + show.map(row).join("");
    }
    return h;
  }

  p_tech() {
    const c = this.city, s = c.s, adopt = c.pack.real_adoption || {};
    let h = `<h2>Progress</h2><p class="lede">Each of these existed somewhere in the country from the year shown. Bring it here before the real ${esc(c.pack.name)} did and you pull ahead of history; wait, and you fall behind.</p>`;
    const g = c.growth();
    h += `<div class="item"><header><b>Growth this year</b><span>${(g.total * 100).toFixed(1)}%</span></header><table>
      <tr><td>${c.beyondRecord() ? "Projected" : "Real"} ${esc(c.pack.name)} at this date</td><td>${(g.gB * 100).toFixed(1)}%</td></tr>
      <tr><td>Ahead of / behind history</td><td>${fmtPct(g.drivers)}</td></tr><tr><td>Services & coverage</td><td>${fmtPct(g.svc)}</td></tr>
      <tr><td>Tax rate</td><td>${fmtPct(g.tax)}</td></tr><tr><td>Traffic</td><td>${fmtPct(g.cong)}</td></tr><tr><td>Flooding</td><td>${fmtPct(g.flood)}</td></tr>
      <tr><td>Pollution near homes</td><td>${fmtPct(g.env)}</td></tr>${s.zoning ? `<tr><td>Zoning (dearer housing)</td><td>${fmtPct(g.zoning)}</td></tr>` : ""}${g.mods ? `<tr><td>Events</td><td>${fmtPct(g.mods)}</td></tr>` : ""}</table>
      ${g.lead.length ? `<p class="why">Ahead on: ${g.lead.map((d) => `<span class="tag lead">${esc(d.name)}</span>`).join("")}</p>` : ""}${g.lag.length ? `<p class="why">Behind on: ${g.lag.map((d) => `<span class="tag lag">${esc(d.name)} (${d.realYear})</span>`).join("")}</p>` : ""}</div>`;
    const groups = {};
    for (const t of c.usa.techs) (groups[t.group] ||= []).push(t);
    for (const gname in groups) {
      const items = groups[gname].filter((t) => c.has(t.id) || t.year <= c.year + 25).sort((a, b) => a.year - b.year);
      if (!items.length) continue;
      h += `<h3>${esc(gname)}</h3>`;
      for (const t of items) {
        const has = c.has(t.id), wip = s.techWip[t.id], can = c.canAdopt(t), real = adopt[t.id];
        const when = has ? `Adopted ${c.pack.founded.year + Math.floor((c.pack.founded.month - 1 + s.techs[t.id]) / 12)}` : wip ? "Under way" : can.ok ? money(can.cost) : can.why + (can.cost ? ` · ${money(can.cost)}` : "");
        h += `<div class="item ${has ? "done" : can.ok ? "ready" : ""}"><header><b>${esc(t.name)}</b><span>invented ${t.year}</span></header><p>${esc(t.does)}</p>
          <div>${t.future ? `<span class="tag">imagined: no city has it yet</span>` : real ? `<span class="tag ${!has && c.year >= real ? "lag" : ""}">real ${esc(c.pack.name)}: ${real}</span>` : t.policy ? `<span class="tag">real ${esc(c.pack.name)}: ${adopt[t.id + "_note"] || "never"}</span>` : ""}${t.policy ? `<span class="tag">a choice</span>` : ""}</div>
          <footer><span class="why">${esc(when)}</span>${has || wip ? "" : `<button class="btn" data-act="adopt" data-id="${t.id}" ${can.ok ? "" : "disabled"}>Adopt</button>`}</footer></div>`;
      }
    }
    return h;
  }

  budgetBody() {
    const c = this.city, s = c.s, st = s.stat;
    const net = (st.rev || 0) - (st.svc || 0) - (st.maintYear || 0) - (st.interest || 0);
    let h = `<p class="lede">Dollars of ${c.year}. Income per person in the country this year is about ${money(c.ipc())}.</p>
    <table><tr><th></th><th>per year</th></tr><tr><td>Taxes</td><td>${money(st.rev || 0)}</td></tr><tr><td>Services</td><td>-${money(st.svc || 0)}</td></tr>
    <tr><td>Upkeep of streets and works</td><td>-${money(st.maintYear || 0)}</td></tr><tr><td>Interest (${((st.bondRate || 0) * 100).toFixed(1)}%)</td><td>-${money(st.interest || 0)}</td></tr>
    <tr><td><b>Balance</b></td><td><b>${money(net)}</b></td></tr><tr><td>Treasury</td><td>${money(s.money)}</td></tr><tr><td>Borrowing limit</td><td>${money(c.debtLimit())}</td></tr></table>
    <h3>Tax rate</h3><div class="row"><label>Share of local income</label><input type="range" min="1" max="6" step="0.1" value="${(s.tax * 100).toFixed(1)}" data-in="tax"><output>${(s.tax * 100).toFixed(1)}%</output></div>
    <p class="why">The habit of the country is about 3%. Every point above it costs about a quarter-point of growth a year; every point below adds it, and starves the services below.</p><h3>Services</h3>`;
    for (const it of c.usa.services.items) {
      const cov = st.cov?.[it.id];
      h += `<div class="row"><label>${esc(it.name)}${cov != null ? ` <span class="why">${Math.round(cov * 100)}% covered</span>` : ""}</label><input type="range" min="25" max="150" step="5" value="${Math.round(s.svc[it.id] * 100)}" data-in="svc" data-id="${it.id}"><output>${Math.round(s.svc[it.id] * 100)}%</output></div>`;
    }
    h += `<p class="why">Coverage is the share of residents within reach of a school, station or hospital you have placed (Build). Streets & drainage sets how fast the real arterial roads follow newly opened land.</p>`;
    if (utilities.KINDS.some((k) => utilities.active(c, k))) {
      h += `<h3>Utility rates</h3><div class="row"><label>Water, power and sewer bills</label><select data-in="rate">${[[0.75, "Cheap"], [1, "Ordinary"], [1.5, "Dear"]].map(([v, n]) => `<option value="${v}"${(s.util.rate ?? 1) === v ? " selected" : ""}>${n}</option>`).join("")}</select></div>
      <p class="why">Bills fill the utility fund (${money(s.util.fund)}), which pays for plants and lines. Cheap bills draw a few more people; dear ones build faster.</p>`;
    }
    h += `<h3>Ordinances</h3>`;
    for (const o of c.usa.ordinances.filter((o) => c.year >= o.from)) h += `<label class="ord"><input type="checkbox" data-in="ord" data-id="${o.id}"${s.ord?.[o.id] ? " checked" : ""}> <b>${esc(o.name)}</b> <span class="why">${esc(o.does)}${o.cost ? ` Costs ${money(s.pop * c.ipc() * o.cost)} a year.` : o.revenue ? ` Brings ${money((st.rev || 0) * o.revenue)} a year.` : ""}</span></label>`;
    return h;
  }

  adviserList(limit) {
    const list = civics.advisers(this.city).slice(0, limit);
    return list.length ? list.map((a) => `<div class="news"><time>${esc(a.who)}</time><p>${esc(a.text)}</p></div>`).join("") : `<p class="why">Nobody has a complaint worth bringing you.</p>`;
  }

  p_budget() {
    const c = this.city, s = c.s;
    return `<h2>Budget</h2>${this.budgetBody()}<h3>Your advisers</h3>${this.adviserList(6)}
    <h3>While you are away</h3><div class="row"><label>City council</label><select data-in="council"><option value="off"${s.council === "off" ? " selected" : ""}>Does nothing</option><option value="keepup"${s.council === "keepup" ? " selected" : ""}>Opens land, sites schools, runs utilities</option><option value="historian"${s.council === "historian" ? " selected" : ""}>Does what the real city did, when it did it</option></select></div>
    <p class="why">Time keeps passing for up to ${c.usa.pace.offline_cap_hours} hours after you close the page, then waits for you.</p>
    <label class="ord"><input type="checkbox" data-in="yearly"${s.budgetWindow !== false ? " checked" : ""}> <b>Bring me the budget every January</b></label>
    <h3>Game</h3><p><button class="btn ghost" data-act="export">Save to a file</button> <button class="btn ghost" data-act="reset">Start over</button>${(this.host.cities || []).length > 1 ? ` <button class="btn ghost" data-act="cities">Another city</button>` : ""}</p>`;
  }

  budgetWindow() {
    const c = this.city;
    this.showModal(`<div class="kicker">The annual budget</div><h2>${c.year}</h2>${this.budgetBody()}<h3>Your advisers</h3>${this.adviserList(4)}
      <label class="ord"><input type="checkbox" data-in="yearly"${c.s.budgetWindow !== false ? " checked" : ""}> <b>Bring me the budget every January</b></label>
      <p style="text-align:right"><button class="btn" data-m="close">Adopt the budget</button></p>`);
    this.budgetOpen = true;
  }

  // after a slider is let go or a box ticked, redraw the figures where they are being shown
  changed(e) {
    const el = e.target, k = el.dataset.in; if (!k) return;
    trackIn(this.city, "budget", { what: k, ...(el.dataset.id ? { id: el.dataset.id } : {}), value: el.type === "checkbox" ? String(el.checked) : el.value });
    if (!$("modal").hidden && this.budgetOpen) { const card = $("modalCard"), top = card.scrollTop; this.budgetWindow(); card.scrollTop = top; }
    else if (this.panel === "budget") this.render();
  }

  p_news() {
    const c = this.city, items = c.s.news.slice(-120).reverse();
    const lead = items.find((n) => n.big && !n.real) || items[0];
    let h = `<div class="masthead"><h2>The ${esc(c.pack.name)} Ledger</h2><time>${MONTHS[c.month]} ${c.year} · ${num(c.s.pop)} readers, more or less</time></div>`;
    if (lead) h += `<div class="lead"><h3>${esc(lead.title)}</h3><p>${esc(lead.text || "")}</p></div>`;
    h += `<h3>Letters and grumbles</h3>${this.adviserList(3)}<h3>The record</h3><p class="lede">What happened in your city, and what was happening in the real one.</p>`;
    for (const n of items) h += `<div class="news ${n.big ? "big" : ""} ${n.cat || ""} ${n.real ? "realnote" : ""}"><time>${MONTHS[n.m]} ${n.y}${n.real ? " · in the real city" : ""}</time><b>${esc(n.title)}</b><p>${esc(n.text || "")}</p></div>`;
    return h;
  }

  p_charts() {
    const c = this.city, s = c.s, hist = s.hist;
    const real = c.realPop(), d = real ? (s.pop / real - 1) * 100 : 0;
    let h = `<h2>You against history</h2><p class="lede">${num(s.pop)} people in ${c.year}; ${c.beyondRecord() ? `the real record ended in ${Math.floor(c.recordEnd)}, and the projection for the ${esc(c.pack.name)} area is ${num(real)}` : `the real ${esc(c.pack.name)} area had ${num(real)}`}. You are ${d >= 0 ? `${d.toFixed(0)}% ahead` : `${(-d).toFixed(0)}% behind`}.</p>`;
    const benchAll = c.benchTo(c.year + 1);
    h += chart(hist.map((r) => [r[0], r[1]]), benchAll.filter((p) => p[0] <= c.year + 1), benchAll, true);
    h += `<div class="legend"><i style="background:#40e0ff"></i>You<i style="background:#ffd75e"></i>${c.beyondRecord() ? `Real to ${Math.floor(c.recordEnd)}, then projected` : "Real, to date"}<i style="background:#3a4f73"></i>Real, still to come (log scale)</div>`;
    const b = c.pack.benchmark;
    if (b.goal) h += `<h3>The mark to beat</h3><div class="item"><p>${esc(b.goal.text)}</p></div>`;
    h += `<h3>Economy</h3><table><tr><th></th><th>You</th><th>Real</th></tr><tr><td>Output (GDP)</td><td>${money(s.stat.gdp || 0)}</td><td>${money(s.stat.realGdp || 0)}</td></tr><tr><td>Jobs</td><td>${num(s.jobs)}</td><td>—</td></tr><tr><td>People turned away for want of a lot</td><td>${num(s.lost)}</td><td></td></tr></table>`;
    if (s.groups) {
      const demo = c.pack.demographics;
      h += `<h3>Who lives here</h3><table><tr><th></th><th>You</th><th>Real ${c.year}</th></tr>` + demo.groups.map((k) => `<tr><td>${esc(demo.labels?.[k] || k)}</td><td>${((s.groups[k] / Math.max(1, s.pop)) * 100).toFixed(1)}%</td><td>${(lerp(demo.shares[k], c.year) * 100).toFixed(1)}%</td></tr>`).join("") + `</table><p class="why">${esc(demo.note || "")}</p>`;
    }
    if (s.census.length) {
      h += `<h3>Census returns</h3><table><tr><th>Year</th><th>You</th><th>Real</th><th>Per sq mi</th></tr>` + s.census.slice().reverse().map((r) => `<tr><td>${r.year}</td><td>${num(r.pop)}</td><td>${num(r.real)}</td><td>${num(r.density)}</td></tr>`).join("") + `</table>`;
    }
    const open = (c.pack.businesses || []).filter((b) => s.biz[b.id]?.tile != null && !s.biz[b.id].gone).sort((a, b) => s.biz[b.id].y - s.biz[a.id].y);
    if (open.length) {
      h += `<h3>Doing business here (${open.length})</h3>` + open.slice(0, 14).map((b) => `<div class="src"><b>${esc(b.name)}</b> · since ${s.biz[b.id].y}${b.from !== s.biz[b.id].y ? ` (real ${b.from})` : ""}${b.slogan ? `<br>“${esc(b.slogan)}”${b.trademark ? ` · U.S. trademark no. ${esc(b.trademark)}` : ""}` : ""}</div>`).join("");
      h += `<p class="why">Real firms, real dates. Names and slogans belong to their owners; the signs on the map are the game's own lettering.</p>`;
    }
    const snap = this.snapshot(c.year);
    if (snap.length) h += `<h3>The real city, about ${c.year}</h3><table>` + snap.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("") + `</table>`;
    return h;
  }

  snapshot(year) {
    // nearest real census figures at or before this year
    const f = this.city.pack.demographics?.facts || {}, out = [];
    for (const k in f) { const rows = f[k].rows.filter((r) => r[0] <= year); if (rows.length) { const r = rows[rows.length - 1]; out.push([`${f[k].label} (${r[0]})`, f[k].fmt === "usd" ? money(r[1]) : f[k].fmt === "pct" ? r[1] + "%" : r[1] < 100 ? String(r[1]) : num(r[1])]); } }
    return out;
  }

  // The numbers behind the demand meter, and what to do about each bar.
  p_demand() {
    const c = this.city, s = c.s, st = s.stat, d = this.demand();
    const meter = (v, col) => `<div class="bar"><i style="width:${Math.round(v * 100)}%;background:${col}"></i></div>`;
    const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    const jobs = (st.wantC || 0) + (st.wantI || 0), iPct = jobs > 0 ? Math.round(((st.wantI || 0) / jobs) * 100) : 42;
    const auto = c.has("automobile"), lotsR = st.vacantR ?? st.vacant ?? 0;
    let h = `<h2>Demand</h2><p class="lede">What the three bars in the top bar are measuring this month. A tall bar means that use wants more room than the opened land gives it.</p>`;

    // homes
    const years = d.want > 0 ? d.lots / (d.want * 12) : Infinity;
    const whyR = d.sh > 0.05 ? [`${Math.round(d.sh * 100)}% of this month's newcomers found no home and went elsewhere. Open more land within about half an hour of work.`, 1]
      : d.crowded > 0.05 ? [`No room in reach: ${Math.round(d.crowded * 100)}% of people are doubled up in crowded blocks. More opened land, better roads or faster transit lets the town spread.`, 1]
      : d.want <= 0 ? [d.want < -0.5 ? "People are leaving, so homes want nothing new. The Progress panel shows what is dragging growth down." : "Nobody is arriving this month, so homes want nothing new.", 0]
      : years < 1 ? ["Less than a year of room left at this rate. Open land now.", 1]
      : [`Room for about ${years > 20 ? "20 years or more" : years < 2 ? "a year and a half" : Math.round(years) + " years"} of newcomers at this rate.`, 0];
    h += `<h3><i class="sw" style="background:var(--good)"></i>R · Homes</h3><div class="item">${meter(d.r, "var(--good)")}<table>
      ${row(d.want < -0.5 ? "People leaving this month" : "People arriving this month", num(Math.abs(d.want)))}
      ${row("Room left in blocks already built", num(st.roomR || 0))}
      ${row("Empty opened lots homes would take", lotsR ? `${lotsR} · about ${num(lotsR * 600)} people` : "none")}
      ${row("Turned away since the founding", num(s.lost))}</table>
      <p class="why${whyR[1] ? " bad" : ""}">${whyR[0]}</p></div>`;

    // jobs: the same three rows and the same reasoning for shops and for industry
    const work = (gap, want, cur, room, lots, what, where, zoned, fix) => {
      const short = Math.max(0, gap);
      const why = short < 1 ? [`As many ${what} jobs as the people here support.`, 0]
        : short * 6 <= room ? [`${num(short)} jobs short. The blocks have room, and about a quarter of the gap fills each month.`, 0]
        : (lots ?? 1) > 0 ? [`${num(short)} jobs short and the blocks are nearly full. Builders are starting new ones on the best empty lots: ${where}.`, 0]
        : [`${num(short)} jobs short, and there is no empty opened land ${s.zoning ? `zoned ${zoned} ` : ""}that suits. It has to be ${where}. ${fix}`, 1];
      return `<table>${row("Jobs the city wants", num(want))}${row("Jobs there now", num(cur))}${row("Room in the blocks of this kind", num(room))}</table><p class="why${why[1] ? " bad" : ""}">${why[0]}</p>`;
    };
    h += `<h3><i class="sw" style="background:#5aa2ff"></i>C · Shops &amp; offices</h3><div class="item">${meter(d.c, "#5aa2ff")}${work(d.gapC, st.wantC || 0, st.curC || 0, st.roomC || 0, st.vacantC, "shop and office", `close to the centre, on a main road or a streetcar line${auto ? ", or where freeways cross" : ""}`, "commercial", "Open land there.")}</div>`;
    h += `<h3><i class="sw" style="background:var(--gold)"></i>I · Industry</h3><div class="item">${meter(d.i, "var(--gold)")}${work(d.gapI, st.wantI || 0, st.curI || 0, st.roomI || 0, st.vacantI, "industrial", `beside a railroad or the port${auto ? ", or by a freeway" : ""}, and within an hour of the centre`, "industrial", "Open land along one, or fund one under Projects.")}</div>`;

    h += `<h3>How it works</h3><div class="item"><p><b>R is people.</b> Each month the city draws newcomers at its growth rate (Progress shows what that is made of). They fill the blocks with room, the best placed first. When room runs short, builders start new blocks on empty opened lots within reach of work. The bar is a year of newcomers against all that room: full means it is gone within the year.</p>
      <p><b>C and I are jobs.</b> The city wants about 42 jobs for every 100 people, ${iPct}% of them in industry in ${c.year}, a share that falls as the decades pass. Each bar is the jobs still missing against the room in blocks of that kind: it is full once the room is under eight times the gap, which is about when builders start new blocks. Jobs follow people, so these bars rise after the homes do.</p>
      <p><b>Nothing is built on land you have not opened.</b> ${s.zoning ? "Under zoning each lot takes only the use it is zoned for." : "With no zoning, builders choose the use for each lot; a deed restriction (Zone) keeps a lot for houses."}</p></div>
      <h3>What jobs are for</h3><div class="item"><p>Jobs do not raise growth by themselves. A block with thousands of them becomes a second downtown and shortens the trip to work around it, which puts more land in reach of homes. Real firms open only where a commercial or industrial block can take them. Industry dirties the air over the homes beside it, and that does cost growth.</p>
      <p class="why">The Land use lens colours the map the same way: homes green, commerce blue, industry gold.</p></div>`;
    return h;
  }

  p_almanac() {
    const c = this.city, p = c.pack;
    let h = `<h2>Almanac</h2><p class="lede">What is real here and what is the game. The map, the weather, the storms, the prices, the dates and the costs are real and listed below. How fast you grow relative to the real city is the game's model.</p>
    <h3>How it works</h3><div class="item"><p>The city grows each month at the rate the real one grew that month, plus or minus what you did differently: every technology and project carries the year the real city got it. Ahead of that year you gain; behind it you lose. Growth lands only on land you have opened, within about half an hour of work at the speed of the day, so the city's shape follows its transport.</p>
    <p>One tile is half a mile. The map is ${c.n * c.tileMi} miles across, centred on ${esc(p.name)}'s founding site. Rain is the real monthly record falling on the real ground; what floods depends on where you let people build and what you built to drain it.</p></div>
    <h3>Time</h3><div class="item"><p>${c.usa.pace.modes.map((m) => `<b>${m.name}</b>: ${m.blurb}`).join("<br>")}</p><p class="why">At Chronicle pace the ${2026 - p.founded.year} years since ${p.founded.year} take about ${Math.round(((2026 - p.founded.year) * 12 * 900) / 86400)} days of real time.</p></div><h3>Sources</h3>`;
    for (const sc of p.sources || []) h += `<div class="src"><b>${esc(sc.what)}</b><br>${esc(sc.name)} · ${esc(sc.licence || "")}<br><a href="${esc(sc.url)}" target="_blank" rel="noopener">${esc(sc.url)}</a></div>`;
    h += `<h3>Model inputs, not facts</h3><div class="src">${esc(c.usa.income_per_capita.note)}</div><div class="src">${esc(c.usa.bond_rate_pct.note)}</div><div class="src">${esc(c.usa.costs.note)}</div>`;
    if (p.benchmark.note) h += `<div class="src">${esc(p.benchmark.note)}</div>`;
    h += `<h3>Add your city</h3><div class="src">Every city here is built from public records by the tools in the game's repository, and any city in the fifty states can be added.<br><a href="https://github.com/CarterCole/real-city-sim/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">How to add a city</a></div>`;
    return h;
  }

  click(e) {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const c = this.city, act = b.dataset.act, id = b.dataset.id;
    let r;
    if (act === "start") r = c.start(id);
    if (act === "adopt") r = c.adopt(id);
    if (act === "cities") { this.cities(); return; }
    if (act === "reset") { if (confirm("Abandon this city and found a new one?")) this.host.reset(); return; }
    if (act === "export") { trackIn(c, "save_export"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(c.toJSON())], { type: "application/json" })); a.download = `${c.pack.id}-${c.year}.json`; a.click(); return; }
    if (r && !r.ok) this.toast(r.why, true);
    if (r?.ok) { trackIn(c, act === "start" ? "project_start" : "tech_adopt", { id }); this.view.invalidate(c.dirtyTiles); c.dirtyTiles.clear(); this.host.save(); if (act === "adopt" && id === "zoning") this.pickTool(this.tool.id); }
    this.refresh(true);
  }

  input(e) {
    const el = e.target, c = this.city, k = el.dataset.in; if (!k) return;
    if (k === "tax") { c.setTax(el.value / 100); el.nextElementSibling.textContent = Number(el.value).toFixed(1) + "%"; }
    if (k === "svc") { c.setService(el.dataset.id, el.value / 100); el.nextElementSibling.textContent = el.value + "%"; }
    if (k === "council") c.s.council = el.value;
    if (k === "rate") c.s.util.rate = Number(el.value);
    if (k === "ord") (c.s.ord ||= {})[el.dataset.id] = el.checked;
    if (k === "yearly") c.s.budgetWindow = el.checked;
    c._budget(true); this.host.save();
  }

  // ---------------------------------------------------------------- modals
  pump() {
    if (this.blocking() || !this.queue.length) return;
    const q = this.queue.shift();
    if (q.type === "decision") { if (this.city.s.pending.some((p) => p.id === q.id)) this.decision(q.id); else this.pump(); }
    else if (q.type === "census") this.census(q.year);
    else if (q.type === "budget") this.budgetWindow();
  }

  showModal(html, dismiss = true) { this.budgetOpen = false; $("modalCard").innerHTML = html; $("modal").hidden = false; this.modalDismiss = dismiss; }
  closeModal() { $("modal").hidden = true; this.pump(); }
  modalClick(e) {
    const pick = e.target.closest("[data-city]");
    if (pick) { if (pick.dataset.city === this.city.pack.id) this.closeModal(); else UI.goCity(pick.dataset.city, "game"); return; }
    const b = e.target.closest("[data-m]"); if (!b) return;
    if (b.dataset.m === "close") this.closeModal();
    if (b.dataset.m === "later") { trackIn(this.city, "decision_later"); this.closeModal(); }
    if (b.dataset.m === "opt") { const d = this.city.pack.events.find((e) => e.id === b.dataset.id)?.decision; trackIn(this.city, "decision", { id: b.dataset.id, option: Number(b.dataset.k), alt: !!d?.options[Number(b.dataset.k)]?.alt }); this.city.decide(b.dataset.id, Number(b.dataset.k)); this.host.save(); this.view.invalidate(); this.closeModal(); this.refresh(true); }
  }

  decision(id) {
    const c = this.city, ev = c.pack.events.find((e) => e.id === id), d = ev.decision, pend = c.s.pending.find((p) => p.id === id);
    const left = Math.max(0, pend.due - c.s.t);
    this.showModal(`<div class="kicker">${MONTHS[c.month]} ${c.year} · a decision</div><h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p><p><b>${esc(d.question)}</b></p>
      ${d.options.map((o, k) => `<button class="opt" data-m="opt" data-id="${id}" data-k="${k}"><b>${esc(o.label)}</b><small>${esc(o.hint || "")}</small>${o.alt ? `<div class="hist" style="color:#40e0ff">a road the real city did not take</div>` : ""}</button>`).join("")}
      <p class="why">Leave it ${left} month${left === 1 ? "" : "s"} and the council does what the real city did. <button class="btn ghost" data-m="later">Decide later</button></p>`, true);
  }

  census(year) {
    const c = this.city, r = c.s.census.find((x) => x.year === year); if (!r) return;
    const demo = c.pack.demographics, pct = r.real ? Math.round((r.pop / r.real - 1) * 100) : 0;
    let rows = `<tr><td>Population</td><td>${r.pop.toLocaleString("en-US")}</td><td>${r.real.toLocaleString("en-US")}</td></tr><tr><td>Opened land</td><td>${r.sqmi} sq mi</td><td></td></tr><tr><td>People per square mile</td><td>${r.density.toLocaleString("en-US")}</td><td></td></tr><tr><td>Jobs</td><td>${r.jobs.toLocaleString("en-US")}</td><td></td></tr>`;
    if (r.groups && demo) for (const k of demo.groups) rows += `<tr><td>${esc(demo.labels?.[k] || k)}</td><td>${((r.groups[k] / Math.max(1, r.pop)) * 100).toFixed(1)}%</td><td>${(lerp(demo.shares[k], year) * 100).toFixed(1)}%</td></tr>`;
    const snap = this.snapshot(year).map(([k, v]) => `<tr><td>${esc(k)}</td><td></td><td>${esc(v)}</td></tr>`).join("");
    this.showModal(`<div class="kicker">The decennial census</div><h2>Census of ${year}</h2><p>${pct >= 0 ? `Your ${esc(c.pack.name)} is <b>${pct}% larger</b> than the real one was.` : `Your ${esc(c.pack.name)} is <b>${-pct}% smaller</b> than the real one was.`}</p>
      <table><tr><th></th><th>Yours</th><th>Real ${esc(c.pack.name)}</th></tr>${rows}${snap}</table><p style="text-align:right"><button class="btn" data-m="close">Carry on</button></p>`);
  }

  away(months, y0, p0, capped) {
    const c = this.city, d = c.s.pop - p0;
    this.showModal(`<div class="kicker">While you were away</div><h2>${months >= 12 ? `${(months / 12).toFixed(1)} years` : `${months} months`} passed</h2><p>It is ${MONTHS[c.month]} ${c.year}. The city ${d >= 0 ? "gained" : "lost"} ${num(Math.abs(d))} people.${capped ? ` Time stopped after ${c.usa.pace.offline_cap_hours} hours and waited for you.` : ""}</p>
      ${c.s.news.slice(-6).reverse().map((n) => `<div class="news ${n.big ? "big" : ""}"><time>${MONTHS[n.m]} ${n.y}</time><b>${esc(n.title)}</b></div>`).join("")}<p style="text-align:right"><button class="btn" data-m="close">Back to work</button></p>`);
  }

  // ---------------------------------------------------------------- the tour
  // A walk round the screen, one control at a time. It starts by itself after the start screen the first
  // time anyone plays, and the ? in the top bar brings it back. `at` is what a step rings (several
  // selectors are ringed together); a step with nothing to ring, or whose control is hidden, sits mid-screen.
  tourSteps() {
    const c = this.city, name = esc(c.pack.name);
    return [
      { title: `Running ${c.pack.name}`, html: `<p>It is ${c.year}. Your ${name} grows as fast as the real one did: faster where you get ahead of history, slower where you fall behind it.</p><p>This tour goes round the screen one control at a time.</p>` },
      { at: "#popChip, #moneyChip", title: "People and money", html: `<p><b>People</b> is your population, and how far ahead of or behind the real ${name} you are on this date.</p><p><b>Treasury</b> is the city's money and its yearly balance. Below zero it is bonded debt.</p><p>Click either one for the detail.</p>` },
      { at: ".chip.pace", title: "Time", html: `<p>The bar under the date fills as each month passes. Pause with ❚❚ or the space bar, and choose here how fast time runs.</p><p>Time waits while a pop-up or this tour is open.</p>` },
      { at: "#demand", title: "Demand: R, C, I", html: `<p>Three bars: <b class="rc-r">R</b> homes, <b class="rc-c">C</b> shops and offices, <b class="rc-i">I</b> industry. A tall bar means that use wants more room than the opened land gives it.</p><p>R is people: newcomers come every month and need a block with room, or an empty lot within reach of work. C and I are jobs, about 42 for every 100 people, and they follow the homes.</p><p>When R stands tall, open land. Click the meter for the numbers behind each bar.</p>` },
      { at: '[data-tool="plat"]', title: "Open land", html: `<p>Nothing is built on land you have not opened. Pick this tool and drag across the map: ${money(c.cost("plat"))} a tile.</p><p>Builders do the rest, month by month: homes within about half an hour of work, shops and offices near the centre and on main roads, industry beside a railroad or the port.</p>` },
      { at: '[data-tool="zone"]', title: "Zone", html: c.s.zoning ? `<p>Each opened lot takes only the use it is zoned for: houses only, any homes, commerce or industry. Drag across the map to rezone.</p>` : `<p>Without zoning, builders choose what goes on each lot. The one rule you have is a deed restriction, which keeps lots for houses.</p><p>Adopt Zoning under Progress${c.year < 1916 ? " (New York invents it in 1916)" : ""} and you say where homes, commerce and industry go.</p>` },
      { at: '[data-tool="build"], [data-tool="bulldoze"]', title: "Build and Clear", html: `<p>Schools, fire and police stations and hospitals cover the people within reach of them, and good cover adds to growth. Parks raise the value of the land around them.</p><p>Clear buys out whatever stands on a tile.</p>` },
      { at: "#tools [data-panel]", title: "The panels", html: `<p><b>Projects</b> and <b>Progress</b> hold the real city's railroads, port, freeways and landmarks, and the inventions of each age. Each carries the year the real ${name} got it: have it sooner and you grow faster than history, later and you grow slower.</p><p><b>Budget</b> sets taxes, services and what the council does while you are away. <b>News</b> is the paper, <b>History</b> charts you against the real city, and the <b>Almanac</b> says where every number comes from.</p>` },
      { at: "#lens", title: "Lens", html: `<p>Colours the map by one measure. <b>Land use</b> shows homes green, commerce blue and industry gold, the colours of the demand bars. <b>Minutes to work</b> shows how far out people will settle.</p>` },
      { title: "Now open some land", html: `<p>Pick <b>Open land</b>, drag across a few tiles beside the town and let the months run. Hover over any tile to see who lives and works there.</p><p>The <b class="rc-c">?</b> in the top bar brings this tour back.</p>` },
    ];
  }

  static toured() { try { return !!localStorage.getItem("rcs.tour"); } catch { return false; } }
  touring() { return !$("coach").hidden; }

  tour(k, from) {
    const steps = this.tourSteps(), st = steps[k], last = k === steps.length - 1;
    if (from) { this.tourFrom = from; this.open(null); this.pickTool("inspect"); this.hideTip(); }
    this.tourAt = k;
    const coach = $("coach"), card = $("coachCard"), ring = $("coachRing");
    card.innerHTML = `<div class="kicker">A tour of the screen · ${k + 1} of ${steps.length}</div><h2>${esc(st.title)}</h2>${st.html}
      <footer>${last ? "" : `<button class="btn ghost" data-coach="end">Skip</button>`}<span class="spacer"></span>${k ? `<button class="btn ghost" data-coach="back">Back</button>` : ""}<button class="btn" data-coach="${last ? "end" : "next"}">${last ? "Done" : "Next"}</button></footer>`;
    coach.hidden = false;
    const rects = st.at ? [...document.querySelectorAll(st.at)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.left < innerWidth && r.top < innerHeight) : []; // shown, and not pushed off a narrow screen
    coach.classList.toggle("plain", !rects.length);
    const w = card.offsetWidth, h = card.offsetHeight, m = 8, gap = 12;
    let spot = [(innerWidth - w) / 2, (innerHeight - h) / 2];
    if (rects.length) {
      const x0 = Math.min(...rects.map((r) => r.left)) - 5, y0 = Math.min(...rects.map((r) => r.top)) - 5, x1 = Math.max(...rects.map((r) => r.right)) + 5, y1 = Math.max(...rects.map((r) => r.bottom)) + 5;
      Object.assign(ring.style, { left: x0 + "px", top: y0 + "px", width: x1 - x0 + "px", height: y1 - y0 + "px" });
      // beside the control, wherever the card fits without covering it: below for the top bar, to the right for the rest
      const cx = clamp(x0, m, innerWidth - w - m), cy = clamp(y0, m, innerHeight - h - m);
      const right = [x1 + gap, cy], below = [cx, y1 + gap], above = [cx, y0 - gap - h], left = [x0 - gap - w, cy];
      spot = (y0 < 50 ? [below, right, left, above] : [right, below, above, left]).find(([x, y]) => x >= m && y >= m && x + w <= innerWidth - m && y + h <= innerHeight - m) || spot;
    }
    card.style.left = Math.max(m, spot[0]) + "px"; card.style.top = Math.max(m, spot[1]) + "px";
    card.querySelector(".btn:not(.ghost)").focus();
  }

  tourGo(where) {
    const n = this.tourSteps().length;
    if (where === "next" && this.tourAt < n - 1) return this.tour(this.tourAt + 1);
    if (where === "back") { if (this.tourAt > 0) this.tour(this.tourAt - 1); return; }
    $("coach").hidden = true;
    try { localStorage.setItem("rcs.tour", "1"); } catch { /* it will offer itself again */ }
    trackIn(this.city, "tour", { from: this.tourFrom, step: this.tourAt + 1, finished: this.tourAt === n - 1 });
    this.pump();
  }

  // Keys while the tour is up: arrows step, Esc leaves. Enter and space press the focused button by themselves.
  tourKey(k) {
    if (!this.touring()) return false;
    if (k === "escape") this.tourGo("end"); else if (k === "arrowright") this.tourGo("next"); else if (k === "arrowleft") this.tourGo("back");
    return true;
  }

  // ---------------------------------------------------------------- choosing a city
  // One button per city in data/cities/index.json. A saved game is marked; a city with no
  // projects is a map and a census curve with nothing researched, and says so.
  static cityButtons(cities, current, compact) {
    const playing = (id) => { try { return !!localStorage.getItem(`rcs.save.${id}`); } catch { return false; } };
    return `<div class="${compact ? "cities" : "citylist"}">${cities.map((c) => {
      const what = c.projects ? `${c.projects} real projects and ${c.decisions} decisions to play` : "Map, weather and census only: nothing researched yet";
      return compact
        ? `<button data-city="${esc(c.id)}"${c.id === current ? ' class="on" aria-current="true"' : ""} title="${esc(what)}">${esc(c.name)} <small>${c.founded}${playing(c.id) && c.id !== current ? " · in progress" : ""}</small></button>`
        : `<button class="opt${c.id === current ? " on" : ""}" data-city="${esc(c.id)}"><b>${esc(c.name)}, ${esc(c.state)} · ${c.founded}</b><small>${what}.${c.id === current ? " You are here." : playing(c.id) ? " You have a game in progress." : ""}</small></button>`;
    }).join("")}</div>`;
  }

  static goCity(id, from) {
    track("city_pick", { to: id, from });
    location.href = location.pathname + (id === "houston" ? "" : `?city=${encodeURIComponent(id)}`);
  }

  // In a game: the list, opened from the city's name or the Budget panel.
  cities() {
    const c = this.city;
    this.showModal(`<div class="kicker">Real City Sim</div><h2>Choose a city</h2>${UI.cityButtons(this.host.cities, c.pack.id)}
      <p class="why">Each city is its own game. ${esc(c.pack.name)} is saved and, unless you paused it, time there keeps passing for up to ${c.usa.pace.offline_cap_hours} hours, as it does when the page is closed.</p><p style="text-align:right"><button class="btn ghost" data-m="close">Stay in ${esc(c.pack.name)}</button></p>`);
  }

  // A ?city= that is not here.
  static noCity(id, cities) {
    $("modalCard").innerHTML = `<div class="kicker">Real City Sim</div><h2>No city called “${esc(id)}”</h2><p>These are the cities that have been built so far.</p>${UI.cityButtons(cities, null)}`;
    $("modal").hidden = false;
    $("modalCard").onclick = (e) => { const b = e.target.closest("[data-city]"); if (b) UI.goCity(b.dataset.city, "missing"); };
  }

  static newGame(pack, usa, go, cities = []) {
    const years = 2026 - pack.founded.year;
    $("modalCard").innerHTML = `${cities.length > 1 ? UI.cityButtons(cities, pack.id, true) : ""}<div class="kicker">${esc(pack.county)}, ${esc(pack.state)} · ${pack.founded.year}</div><h2>${esc(pack.name)}</h2>
      <p>${esc(pack.start?.text || "")}</p><p>The land, the ${esc(pack.terms?.streams || "rivers and creeks")}, the weather, the prices and the dates are real. Roads, rails, airports and the other great works go where the real ones went; you decide when to pay for them, how to tax, whether to zone, where the city opens land and what public buildings go up. Play it better than history and it outgrows the real ${esc(pack.name)}; play it worse and it never becomes it.</p>
      <p><b>How fast should time pass?</b></p><div class="paces">${usa.pace.modes.map((m) => `<button class="opt" data-pace="${m.id}"><b>${m.name}${m.id === usa.pace.default ? " (as intended)" : ""}</b><small>${m.blurb} All ${years} years: about ${fmtDur(years * 12 * m.seconds_per_month)}.</small></button>`).join("")}</div>
      <p class="why">You can change pace at any time. Time keeps passing for up to ${usa.pace.offline_cap_hours} hours after you close the page.</p>`;
    $("modal").hidden = false;
    $("modalCard").onclick = (e) => {
      const pick = e.target.closest("[data-city]");
      if (pick) { if (pick.dataset.city !== pack.id) UI.goCity(pick.dataset.city, "start"); return; }
      const b = e.target.closest("[data-pace]"); if (!b) return; $("modalCard").onclick = null; $("modal").hidden = true; go(b.dataset.pace); };
  }
}

function fmtPct(v) { return `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2)}%`; }
function fmtDur(sec) { return sec >= 86400 * 2 ? `${Math.round(sec / 86400)} days` : sec >= 7200 ? `${Math.round(sec / 3600)} hours` : `${Math.round(sec / 60)} minutes`; }
function lerp(pts, x) { if (!pts?.length) return 0; if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = pts[i - 1], [c2, d] = pts[i]; return b + ((d - b) * (x - a)) / (c2 - a); } return pts[pts.length - 1][1]; }

function chart(mine, realPast, realAll, log) {
  const W = 400, H = 190, pad = 30, all = [...mine, ...realAll];
  if (!all.length) return "";
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0]));
  const f = (v) => (log ? Math.log10(Math.max(10, v)) : v);
  const y0 = f(10), y1 = Math.max(...all.map((p) => f(p[1]))) * 1.02;
  const X = (x) => pad + ((x - x0) / Math.max(1, x1 - x0)) * (W - pad - 6), Y = (v) => H - 18 - ((f(v) - y0) / (y1 - y0)) * (H - 28);
  const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  let grid = "";
  for (let e = 2; e <= 7; e++) { const v = 10 ** e; if (f(v) > y1) break; grid += `<line x1="${pad}" x2="${W - 6}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1a2f52"/><text x="2" y="${Y(v) + 3}" fill="#8fa6c8" font-size="9">${num(v)}</text>`; }
  for (let y = Math.ceil(x0 / 50) * 50; y <= x1; y += 50) grid += `<text x="${X(y)}" y="${H - 4}" fill="#8fa6c8" font-size="9" text-anchor="middle">${y}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${grid}<path d="${path(realAll)}" fill="none" stroke="#3a4f73" stroke-width="1.5" stroke-dasharray="3 3"/><path d="${path(realPast)}" fill="none" stroke="#ffd75e" stroke-width="1.6"/>${mine.length > 1 ? `<path d="${path(mine)}" fill="none" stroke="#40e0ff" stroke-width="2"/>` : ""}</svg>`;
}

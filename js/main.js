// Boot, the clock, saving, and input on the map.

import { City } from "./sim/city.js";
import { councilStep } from "./sim/council.js";
import { View } from "./render/view.js";
import * as utilities from "./sim/utilities.js";
import { UI } from "./ui.js";
import { money } from "./sim/util.js";
import { trackIn } from "./track.js";

const qs = new URLSearchParams(location.search);
const CITY = qs.get("city") || "houston";
const SAVE_KEY = `rcs.save.${CITY}`;

const load = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); });
// The city list is only for the picker, and a city that is not there (a mistyped ?city=) gets the picker too.
const [pack, usa, cities] = await Promise.all([load(`data/cities/${CITY}.json`).catch(() => null), load("data/usa.json"), load("data/cities/index.json").catch(() => [])]);
// real towers, for the cities that have a list of them
const towers = await load(`data/cities/${CITY}.towers.json`).catch(() => null);
if (pack && towers) { pack.towers = towers.towers; pack.sources.push(...towers.sources); }

let city, view, ui;
let paused = false, acc = 0, last = performance.now(), sinceSave = 0;

function secondsPerMonth() {
  const o = qs.get("spm");
  if (o) return Number(o);
  return (usa.pace.modes.find((m) => m.id === city.s.pace) || usa.pace.modes[0]).seconds_per_month;
}

function save() {
  city.s.lastReal = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(city.toJSON())); } catch (e) { console.warn("save failed", e); }
}

function step() {
  councilStep(city, city.s.council);
  city.tick();
  view.invalidate(city.allDirty ? null : city.dirtyTiles);
  city.allDirty = false; city.dirtyTiles.clear();
  view.rain = Math.max(0, (city.s.stat.weather?.rain || 0) - 6) / 3;
}

function start(saved, opts = {}) {
  city = new City(pack, usa, saved);
  if (opts.pace) city.s.pace = opts.pace;
  const canvas = document.getElementById("map");
  view = new View(canvas, city);
  ui = new UI(city, view, { save, reset, cities, setPaused: (p) => { paused = p; city.s.paused = p; }, isPaused: () => paused, secondsPerMonth, step });
  bindMap(canvas);
  trackIn(city, saved ? "game_resume" : "game_start", { pace: city.s.pace });
  city.on((type, r) => { if (type === "census") trackIn(city, "census", { pop: r.pop, real: r.real, vs_real_pct: r.real ? Math.round((r.pop / r.real - 1) * 100) : 0, council: city.s.council, non_interaction: true }); });
  window.game = { city, view, ui, step, tickN: (n) => { for (let i = 0; i < n; i++) step(); ui.refresh(true); }, save, reset };
  // catch up on time that passed while the page was closed
  paused = !!city.s.paused; // a game left paused stays paused, and no time passes while it is closed
  if (saved && !paused) {
    const cap = usa.pace.offline_cap_hours * 3600;
    // ?away=<seconds> pretends the page was closed that long (for testing the catch-up)
    const away = Math.min(cap, (Date.now() - (city.s.lastReal || Date.now())) / 1000 + Number(qs.get("away") || 0));
    const months = Math.floor(away / secondsPerMonth());
    if (months > 0) {
      const y0 = city.year, p0 = city.s.pop;
      for (let i = 0; i < months; i++) step();
      ui.away(months, y0, p0, away >= cap);
      trackIn(city, "away", { months, capped: away >= cap, non_interaction: true });
    }
  }
  ui.refresh(true);
  if (opts.tour) ui.tour(0, "start");
  requestAnimationFrame(frame);
}

function reset() { trackIn(city, "game_reset", { pop: Math.round(city.s.pop) }); localStorage.removeItem(SAVE_KEY); location.href = location.pathname + location.search; }

function frame(now) {
  const dt = Math.min(1, (now - last) / 1000); last = now;
  if (!paused && !ui.blocking()) {
    acc += dt;
    const spm = secondsPerMonth();
    let n = 0;
    while (acc >= spm && n < 24) { acc -= spm; step(); n++; }
    if (n) { ui.refresh(false); sinceSave += n; if (sinceSave >= Math.max(1, Math.round(30 / spm))) { save(); sinceSave = 0; } }
    ui.clock(acc / spm);
  }
  if (view.dirty) view.draw(now);
  requestAnimationFrame(frame);
}

function bindMap(cv) {
  let drag = null, painting = null;
  const tilesFor = (a, b) => { // rectangle between two tiles
    const n = city.n, x0 = Math.min(a % n, b % n), x1 = Math.max(a % n, b % n), y0 = Math.min((a / n) | 0, (b / n) | 0), y1 = Math.max((a / n) | 0, (b / n) | 0);
    const out = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(y * n + x);
    return out;
  };
  const preview = (ev) => {
    const tool = ui.tool, i = view.pick(ev.clientX, ev.clientY);
    if (!painting || i < 0) return;
    const tiles = tool.single ? [i] : tilesFor(painting.from, i);
    const q = city.quote(tool.id, tiles, tool.level);
    const ok = q.count > 0 && (q.fund ? q.cost <= utilities.creditLeft(city) : city.canPay(q.cost));
    const real = city.realSet(tool.id, tool.level), line = tool.id === "wire" || tool.id === "pipe";
    view.brush = { tiles: real ? tiles.filter((t) => real.has(t)) : line ? tiles.filter((t) => utilities.onStreet(city, t)) : tiles, ok }; view.dirty = true; painting.tiles = tiles;
    ui.quote(ev.clientX, ev.clientY, q.count ? `${q.count} tile${q.count > 1 ? "s" : ""} · ${money(q.cost)}` : q.why || "nothing to do here", ok);
  };
  cv.addEventListener("pointerdown", (ev) => {
    cv.setPointerCapture(ev.pointerId);
    const i = view.pick(ev.clientX, ev.clientY);
    if (ev.button === 0 && ui.tool.id !== "inspect" && i >= 0 && !ev.shiftKey) { painting = { from: i, tiles: [i] }; preview(ev); }
    else drag = { x: ev.clientX, y: ev.clientY, moved: 0 };
  });
  cv.addEventListener("pointermove", (ev) => {
    if (drag) { const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); view.pan(dx * view.dpr, dy * view.dpr); drag.x = ev.clientX; drag.y = ev.clientY; ui.hideTip(); return; }
    if (painting) return preview(ev);
    const i = view.pick(ev.clientX, ev.clientY);
    if (i !== view.hover) { view.hover = i; view.dirty = true; }
    ui.tip(i, ev.clientX, ev.clientY);
  });
  const up = (ev) => {
    if (painting) {
      const tool = ui.tool, r = city.apply(tool.id, painting.tiles, tool.level);
      if (!r.ok) ui.toast(r.why, true); else { trackIn(city, "land", { tool: tool.id, tiles: r.count, ...(tool.id === "build" ? { what: city.usa.buildings[tool.level].id } : tool.id === "zone" ? { level: tool.level } : {}) }); view.invalidate(city.dirtyTiles); city.dirtyTiles.clear(); city._yearly(true); city.recomputeAccess(); ui.refresh(true); save(); }
      painting = null; view.brush = null; view.dirty = true; ui.quote();
    } else if (drag && drag.moved < 5) { const i = view.pick(ev.clientX, ev.clientY); if (i >= 0) ui.inspect(i); }
    drag = null;
  };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", () => { drag = null; painting = null; view.brush = null; ui.quote(); });
  cv.addEventListener("pointerleave", () => { view.hover = -1; view.dirty = true; ui.hideTip(); });
  cv.addEventListener("wheel", (ev) => { ev.preventDefault(); view.setZoom(ev.deltaY < 0 ? 1 : -1, ev.clientX, ev.clientY); }, { passive: false });
  cv.addEventListener("contextmenu", (ev) => ev.preventDefault());
  window.addEventListener("resize", () => view.resize());
  window.addEventListener("keydown", (ev) => {
    if (ev.target.tagName === "INPUT" || ev.target.tagName === "SELECT") return;
    const k = ev.key.toLowerCase(), stepPx = 80 * view.dpr;
    if (ui.tourKey(k)) return;
    if (k === "w" || k === "arrowup") view.pan(0, stepPx);
    else if (k === "s" || k === "arrowdown") view.pan(0, -stepPx);
    else if (k === "a" || k === "arrowleft") view.pan(stepPx, 0);
    else if (k === "d" || k === "arrowright") view.pan(-stepPx, 0);
    else if (k === "+" || k === "=") view.setZoom(1);
    else if (k === "-") view.setZoom(-1);
    else if (k === " ") { ev.preventDefault(); ui.togglePause(); }
    else if (k === "escape") ui.escape();
    else if (k >= "1" && k <= "9") ui.pickTool(["inspect", "plat", "zone", "build", "bulldoze", "road", "rail", "transit", "util"][k - 1]);
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  window.addEventListener("beforeunload", save);
}

// ---- boot: resume a save, or pick a pace for a new city
let saved = null;
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch { saved = null; }
if (qs.get("new")) saved = null;
if (!pack) UI.noCity(CITY, cities);
else if (saved && saved.s?.city === CITY) start(saved);
else if (qs.get("pace")) start(null, { pace: qs.get("pace") });
else UI.newGame(pack, usa, (pace) => start(null, { pace, tour: !UI.toured() }), cities);

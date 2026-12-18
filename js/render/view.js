// The map view: camera, cached tile chunks, overlays, picking.

import { sprite, specialSprite, towersSprite, eraStyle, TW, TH, TOP, ART, setArt, TERRAIN } from "./sprites.js";
import { USE } from "../sim/city.js";
import { hash2, clamp } from "../sim/util.js";

const CH = 16; // tiles per chunk side
const ZOOMS = [0.5, 1, 2, 3, 4, 6, 8];
const MAX_PIXELS = 45e6; // chunk bitmaps kept (about 180 MB); the longest unseen go first
const SKIRT = 12; // the cut earth shown along the map's two near edges
// by road level: surface, width and shoulder (tile units)
const ROAD_STYLE = [null,
  { col: "#a58452", w: 0.11 }, // track
  { col: "#c2ab7c", w: 0.15, edge: "#8f7a50" }, // gravel
  { col: "#6d6f74", w: 0.17, edge: "#bcb9ae" }, // paved street
  { col: "#5b5e64", w: 0.21, edge: "#c6c3b8", mark: "#e8e6da" }, // arterial
  { col: "#45484f", w: 0.27, edge: "#a7a9ae", mark: "#f0cd4a" }, // highway
  { col: "#383b42", w: 0.34, edge: "#b4b6bb", mark: "#f0cd4a" }, // freeway
];
const CARS = ["#d6453b", "#f1efe6", "#2f66b8", "#e8b32e", "#2b2d33", "#4f9a6a"];

export class View {
  constructor(canvas, city) {
    this.cv = canvas; this.g = canvas.getContext("2d");
    this.city = city;
    this.zi = 3; this.zoom = ZOOMS[this.zi];
    const c = city.s.center;
    this.cx = (c % city.n) + 0.5; this.cy = Math.floor(c / city.n) + 0.5; // camera centre, tile coords
    this.chunks = new Map();
    this.overlay = "none";
    this.ghost = null;   // Set of tile indices to highlight (a project's real alignment)
    this.brush = null;   // { tiles: [], ok: bool }
    this.utilities = false; // draw the power lines and mains
    this.sites = null;   // tiles of the real plant sites, while a plant is in hand
    this.guide = null;   // { todo, all }: real tiles the tool in hand could still build a real street or line
    this.hover = -1;
    this.dirty = true;
    this.rain = 0;
    this.labels = true;
    this.towers = new Map(); // tile -> the real towers standing on it
    this.towerKey = "";
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.cv.width = Math.floor(this.cv.clientWidth * dpr); this.cv.height = Math.floor(this.cv.clientHeight * dpr);
    this.dirty = true;
  }

  setZoom(step, sx, sy) {
    const before = sx != null ? this.pick(sx, sy, true) : null;
    this.zi = clamp(this.zi + step, 0, ZOOMS.length - 1); this.zoom = ZOOMS[this.zi];
    if (before) { const after = this.pick(sx, sy, true); this.cx += before[0] - after[0]; this.cy += before[1] - after[1]; }
    this.clampCam(); this.dirty = true;
  }

  pan(dxPx, dyPx) {
    const z = this.zoom * this.dpr, a = dxPx / (TW / 2) / z, b = dyPx / (TH / 2) / z;
    this.cx -= (a + b) / 2; this.cy -= (b - a) / 2;
    this.clampCam(); this.dirty = true;
  }

  clampCam() { const n = this.city.n; this.cx = clamp(this.cx, 0, n); this.cy = clamp(this.cy, 0, n); }
  centerOn(i) { const n = this.city.n; this.cx = (i % n) + 0.5; this.cy = Math.floor(i / n) + 0.5; this.dirty = true; }

  // tile -> screen pixel of the diamond's top corner
  toScreen(tx, ty) {
    const z = this.zoom * this.dpr;
    return [this.cv.width / 2 + ((tx - ty) - (this.cx - this.cy)) * (TW / 2) * z, this.cv.height / 2 + ((tx + ty) - (this.cx + this.cy)) * (TH / 2) * z];
  }

  pick(sxCss, syCss, frac) {
    const z = this.zoom * this.dpr, x = sxCss * this.dpr - this.cv.width / 2, y = syCss * this.dpr - this.cv.height / 2;
    const a = x / (TW / 2) / z, b = y / (TH / 2) / z;
    const tx = (a + b) / 2 + this.cx, ty = (b - a) / 2 + this.cy;
    if (frac) return [tx, ty];
    const ix = Math.floor(tx), iy = Math.floor(ty);
    return this.city.inMap(ix, iy) ? iy * this.city.n + ix : -1;
  }

  invalidate(tiles) {
    const n = this.city.n;
    if (!tiles) { for (const c of this.chunks.values()) c.dirty = true; this.dirty = true; return; }
    for (const i of tiles) {
      const x = i % n, y = (i / n) | 0;
      // a tile's art can depend on its neighbours (road joins), so refresh the chunks around it too
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const k = `${Math.floor((x + dx) / CH)},${Math.floor((y + dy) / CH)}`;
        const c = this.chunks.get(k); if (c) c.dirty = true;
      }
    }
    this.dirty = true;
  }

  // bitmap detail to match the screen: 1 zoomed right out, up to 4 close in
  _setDetail() {
    const k = clamp(Math.ceil(this.zoom * this.dpr), 1, 4);
    if (k !== ART) { this.chunks.clear(); setArt(k); }
  }

  _trim(seen) {
    const max = Math.max(seen, Math.floor(MAX_PIXELS / (CH * TW * (CH * TH + TOP + SKIRT) * ART * ART)));
    for (const k of this.chunks.keys()) { if (this.chunks.size <= max) break; this.chunks.delete(k); }
  }

  // Which tile and corner each real tower stands on this year. A landmark keeps its own tile,
  // and a full tile passes the next tower to the nearest one with room.
  _placeTowers() {
    const city = this.city, list = city.pack.towers;
    if (!list) return;
    const key = `${city.year}|${Object.keys(city.s.marks).length}`;
    if (key === this.towerKey) return;
    this.towerKey = key;
    const n = city.n, p = city.pack, g = p.grid, b = g.bounds, next = new Map();
    const free = (x, y) => { const i = y * n + x; return city.inMap(x, y) && city.water[i] !== 1 && !city.bld[i] && city.s.marks[i] == null && city.level(i) > 0 && (next.get(i)?.length || 0) < 4; };
    for (const t of list.filter((t) => t.year <= city.year).sort((a, c) => a.year - c.year)) {
      const x = Math.floor(((t.lon - b.west) / (b.east - b.west)) * g.size), y = Math.floor(((b.north - t.lat) / (b.north - b.south)) * g.size);
      const near = NEARBY.find(([dx, dy]) => free(x + dx, y + dy));
      if (!near) continue;
      const i = (y + near[1]) * n + x + near[0], here = next.get(i) || [];
      here.push({ name: t.name, slot: [3, 0, 1, 2][here.length], h: Math.round(t.height_ft * 0.055), style: t.style, color: t.color });
      next.set(i, here);
    }
    for (const here of next.values()) here.sort((a, c) => a.slot - c.slot);
    const changed = [...new Set([...this.towers.keys(), ...next.keys()])].filter((i) => JSON.stringify(this.towers.get(i)) !== JSON.stringify(next.get(i)));
    this.towers = next;
    if (changed.length) this.invalidate(changed);
  }

  _chunk(cx, cy) {
    const k = `${cx},${cy}`;
    let c = this.chunks.get(k);
    if (!c) {
      const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(CH * TW * ART, (CH * TH + TOP + SKIRT) * ART) : Object.assign(document.createElement("canvas"), { width: CH * TW * ART, height: (CH * TH + TOP + SKIRT) * ART });
      c = { cv, g: cv.getContext("2d"), dirty: true }; this.chunks.set(k, c);
    }
    else { this.chunks.delete(k); this.chunks.set(k, c); }
    if (c.dirty) { this._paintChunk(c, cx, cy); c.dirty = false; }
    return c;
  }

  _paintChunk(c, cx, cy) {
    const g = c.g, city = this.city, n = city.n;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.cv.width, c.cv.height);
    g.setTransform(ART, 0, 0, ART, 0, 0);
    g.imageSmoothingEnabled = false;
    const ox = (CH * TW) / 2 - TW / 2, oy = TOP;
    const put = (s, px, py) => g.drawImage(s, px, py - TOP, TW, TH + TOP);
    for (let s = 0; s < CH * 2 - 1; s++) for (let lx = Math.max(0, s - CH + 1); lx <= Math.min(s, CH - 1); lx++) {
      const ly = s - lx, x = cx * CH + lx, y = cy * CH + ly;
      if (x >= n || y >= n) continue;
      const i = y * n + x, px = ox + (lx - ly) * (TW / 2), py = oy + (lx + ly) * (TH / 2);
      const v = Math.floor(hash2(x, y) * 8), w = city.water[i], u = city.use[i], b = city.bld[i];
      const mark = city.s.marks[i], lvl = !b && mark == null && u !== USE.EMPTY ? city.level(i) : 0;
      const era = lvl > 0 ? eraStyle(city.usa, city.built[i] || city.year) : 0;
      const kind = w === 1 ? "water" : city.plat[i] ? "plat" : city.veg[i] === 1 ? "woods" : city.veg[i] === 2 ? "marsh" : "prairie";
      this._edge(g, px, py, x, y, w === 1);
      if (lvl > 0) put(sprite("lot", u, lvl, era, v & 3), px, py);
      else put(sprite("terrain", kind, v & 3), px, py);
      if (w === 1) this._shore(g, px, py, x, y);
      else this._relief(g, px, py, x, y);
      if (w === 2) this._stream(g, px, py, i);
      if (city.drain[i] >= 2 && w === 2) { g.fillStyle = "rgba(210,210,200,.5)"; g.fillRect(px + 13, py + 7, 6, 2); }
      this._roads(g, px, py, i);
      if ((this.utilities || this.overlay === "utilities") && (city.wire[i] || city.pipe[i])) this._lines(g, px, py, i);
      if (city.wip[i]) this._works(g, px, py);
      if (b >= 200) put(specialSprite(city.usa.utilities.plants[b - 200].sprite), px, py);
      else if (b >= 50) { const p = city.pack.projects[b - 50]; put(specialSprite(p.sprite || "hall", p.sprite_opts), px, py); }
      else if (b >= 1) put(specialSprite(city.usa.buildings[b - 1].sprite), px, py);
      else if (mark != null) { const p = city.pack.projects[mark]; put(specialSprite(p.sprite || "hall", p.sprite_opts), px, py); }
      else if (lvl > 0 && this.towers.has(i)) put(towersSprite(this.towers.get(i), city.road[i] > 0), px, py);
      else if (lvl > 0) put(sprite("building", u, lvl, era, v | (city.cond[i] < 35 ? 8 : 0) | (city.road[i] ? 16 : 0)), px, py);
      if (city.depth[i] > 0) { g.fillStyle = `rgba(70,140,210,${clamp(0.3 + city.depth[i] * 0.1, 0.3, 0.7)})`; diamond(g, px, py); g.fill(); }
    }
  }

  // the slab of earth under the two near edges of the map
  _edge(g, px, py, x, y, wet) {
    const n = this.city.n;
    const face = (x0, y0, x1, y1, col) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x1, y1 + SKIRT - 2); g.lineTo(x0, y0 + SKIRT - 2); g.fill();
    };
    if (y === n - 1) { face(px, py + 8, px + 16, py + 16, "#6a4a30"); face(px, py + 8, px + 16, py + 16, wet ? "rgba(36,95,150,.75)" : "rgba(0,0,0,0)"); }
    if (x === n - 1) { face(px + 16, py + 16, px + 32, py + 8, wet ? "#2a6da8" : "#8a6440"); }
  }

  // sand or mud wherever water meets land, with a line of foam
  _shore(g, px, py, x, y) {
    const city = this.city, n = city.n;
    const land = (dx, dy) => city.inMap(x + dx, y + dy) && city.water[(y + dy) * n + x + dx] !== 1;
    g.save(); g.translate(px + 16, py); g.transform(16, 8, -16, 8, 0, 0);
    for (const [dx, dy, u, v, w, d] of [[-1, 0, 0, 0, 1, 1], [1, 0, 1, 0, -1, 1], [0, -1, 0, 0, 1, 1], [0, 1, 0, 1, 1, -1]]) {
      if (!land(dx, dy)) continue;
      const strip = (a, b, col) => { g.fillStyle = col; if (dx) g.fillRect(u + w * a, v, w * (b - a), d); else g.fillRect(u, v + d * a, w, d * (b - a)); };
      strip(0, 0.09, "#b9a673"); strip(0.09, 0.15, "#e4ddc0"); strip(0.15, 0.26, "rgba(120,190,215,.45)");
    }
    g.restore();
  }

  // light from the west: ground falling away from it is darker
  _relief(g, px, py, x, y) {
    const city = this.city, n = city.n, e = city.elev;
    if (!e) return;
    const at = (a, b) => e[clamp(b, 0, n - 1) * n + clamp(a, 0, n - 1)];
    const k = clamp((at(x + 1, y) - at(x - 1, y) + at(x, y - 1) - at(x, y + 1)) / 60, -1, 1);
    if (Math.abs(k) < 0.08) return;
    g.fillStyle = k > 0 ? `rgba(255,246,200,${(k * 0.22).toFixed(2)})` : `rgba(10,24,40,${(-k * 0.3).toFixed(2)})`;
    diamond(g, px, py); g.fill();
  }

  // a building site: turned earth, a crane
  _works(g, px, py) {
    g.fillStyle = "rgba(150,108,62,.75)"; g.beginPath(); g.moveTo(px + 16, py + 3); g.lineTo(px + 26, py + 8); g.lineTo(px + 16, py + 13); g.lineTo(px + 6, py + 8); g.fill();
    g.fillStyle = "#f2c230"; g.fillRect(px + 15.5, py - 4, 1, 13); g.fillRect(px + 12, py - 4, 11, 1);
    g.fillStyle = "#2b2b30"; g.fillRect(px + 21.5, py - 3, 0.4, 5); g.fillRect(px + 12, py - 3, 2, 1.5); g.fillRect(px + 20.5, py + 2, 2, 1.5);
  }

  _stream(g, px, py, i) {
    const city = this.city, n = city.n, x = i % n, y = (i / n) | 0;
    const links = DIRS.filter(([dx, dy]) => {
      const xx = x + dx, yy = y + dy;
      if (!city.inMap(xx, yy) || !city.water[yy * n + xx]) return false;
      return !(dx && dy && (city.water[y * n + xx] || city.water[yy * n + x])); // no lattice where a bayou is two tiles wide
    });
    for (const [col, width] of [["#8b7d50", 5.6], [TERRAIN.stream, 3.8], ["rgba(170,215,240,.55)", 0.7]]) {
      g.strokeStyle = col; g.lineWidth = width; g.lineCap = "round";
      for (const [dx, dy] of links.length ? links : [[0.3, -0.3]]) { g.beginPath(); g.moveTo(px + 16, py + 8); g.lineTo(px + 16 + (dx - dy) * 8, py + 8 + (dx + dy) * 4); g.stroke(); }
    }
  }

  // Power lines and water mains, run a little to either side of the street they follow.
  _lines(g, px, py, i) {
    const city = this.city, n = city.n, x = i % n, y = (i / n) | 0;
    for (const [layer, col, off] of [[city.wire, "#ffe14a", -2], [city.pipe, "#38d8ff", 2]]) {
      if (!layer[i]) continue;
      g.strokeStyle = col; g.lineWidth = 1; g.beginPath();
      let links = 0;
      for (const [dx, dy] of DIRS) {
        const xx = x + dx, yy = y + dy;
        if (!city.inMap(xx, yy) || !layer[yy * n + xx]) continue;
        if (dx && dy && (layer[y * n + xx] || layer[yy * n + x])) continue;
        links++; g.moveTo(px + 16, py + 8 + off); g.lineTo(px + 16 + (dx - dy) * 8, py + 8 + off + (dx + dy) * 4);
      }
      if (!links) { g.moveTo(px + 13, py + 8 + off); g.lineTo(px + 19, py + 8 + off); }
      g.stroke();
    }
  }

  // roads and rails are drawn flat in tile space (0..1 each way), so they foreshorten with the ground
  _roads(g, px, py, i) {
    const city = this.city, n = city.n, x = i % n, y = (i / n) | 0;
    const links = (arr, min) => DIRS.filter(([dx, dy]) => {
      const xx = x + dx, yy = y + dy;
      if (!city.inMap(xx, yy) || arr[yy * n + xx] < min) return false;
      // skip a diagonal when the two straight steps around it exist (avoids filled triangles)
      return !(dx && dy && (arr[y * n + xx] >= min || arr[yy * n + x] >= min));
    });
    const road = city.road[i], rail = city.rail[i], tr = city.transit[i];
    if (!road && !rail && !tr) return;
    g.save(); g.translate(px + 16, py); g.transform(16, 8, -16, 8, 0, 0);
    const lay = (dirs, col, width, dash, off = 0) => {
      g.strokeStyle = col; g.lineWidth = width; g.lineCap = "butt"; g.setLineDash(dash || []);
      for (const [dx, dy] of dirs) {
        const ox = (-dy * off) / Math.hypot(dx, dy), oy = (dx * off) / Math.hypot(dx, dy);
        g.beginPath(); g.moveTo(0.5 + ox, 0.5 + oy); g.lineTo(0.5 + dx * 0.5 + ox, 0.5 + dy * 0.5 + oy); g.stroke();
      }
      g.setLineDash([]);
    };
    const hub = (col, r) => { g.fillStyle = col; g.beginPath(); g.arc(0.5, 0.5, r, 0, Math.PI * 2); g.fill(); };
    const or = (d) => (d.length ? d : [[0.6, 0], [-0.6, 0]]);
    if (road) {
      const st = ROAD_STYLE[road], d = or(links(city.road, 1));
      if (st.edge) { hub(st.edge, st.w / 2 + 0.05); lay(d, st.edge, st.w + 0.1); }
      hub(st.col, st.w / 2); lay(d, st.col, st.w);
      if (st.mark) lay(d, st.mark, 0.025, [0.12, 0.09]);
      if (road >= 3 && city.year >= 1912) { // traffic, parked where the hash puts it
        d.forEach(([dx, dy], k) => {
          const h = hash2(i, k + 11);
          if (h > 0.09 * (road - 2)) return;
          const t = 0.18 + hash2(i, k + 31) * 0.22, len = Math.hypot(dx, dy), off = st.w / 4;
          const cx = 0.5 + dx * t - (dy / len) * off, cy = 0.5 + dy * t + (dx / len) * off;
          g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(cx - 0.05, cy - 0.03, dx && !dy ? 0.14 : 0.08, dx && !dy ? 0.08 : 0.14);
          g.fillStyle = CARS[Math.floor(hash2(i, k + 53) * CARS.length)]; g.fillRect(cx - 0.035, cy - 0.04, dx && !dy ? 0.11 : 0.065, dx && !dy ? 0.065 : 0.11);
        });
      }
    }
    if (rail) {
      const d = or(links(city.rail, 1));
      lay(d, "#8d8272", 0.15); lay(d, "#4a3626", 0.13, [0.035, 0.055]);
      lay(d, "#d5d8de", 0.018, null, 0.035); lay(d, "#d5d8de", 0.018, null, -0.035);
    }
    if (tr) {
      const d = or(links(city.transit, 1));
      if (tr === 2) { lay(d, "#f4ece0", 0.1); lay(d, "#d9342e", 0.055); }
      else lay(d, "#c9763a", 0.04, [0.14, 0.06]);
    }
    g.restore();
  }

  draw(time) {
    const g = this.g, city = this.city, n = city.n, z = this.zoom * this.dpr;
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#0b1626"; g.fillRect(0, 0, this.cv.width, this.cv.height);
    this._setDetail();
    this._placeTowers();
    const nc = Math.ceil(n / CH);
    let seen = 0;
    const W = CH * TW * z, H = (CH * TH + TOP + SKIRT) * z;
    for (let s = 0; s < nc * 2 - 1; s++) for (let cx = Math.max(0, s - nc + 1); cx <= Math.min(s, nc - 1); cx++) {
      const cy = s - cx;
      const [sx, sy] = this.toScreen(cx * CH, cy * CH);
      const x0 = sx - W / 2, y0 = sy - TOP * z;
      if (x0 > this.cv.width || y0 > this.cv.height || x0 + W < 0 || y0 + H < 0) continue;
      const c = this._chunk(cx, cy);
      seen++;
      g.drawImage(c.cv, Math.round(x0), Math.round(y0), Math.round(W), Math.round(H));
    }
    this._trim(seen);
    this._overlays(g, z, time);
    if (this.labels) this._labels(g, z);
    if (this.rain > 0) this._rain(g, time);
    this.dirty = this.rain > 0;
  }

  _visible() {
    // tile bounds covering the screen
    const a = this.pick(0, 0, true), b = this.pick(this.cv.clientWidth, 0, true), c = this.pick(0, this.cv.clientHeight, true), d = this.pick(this.cv.clientWidth, this.cv.clientHeight, true);
    const n = this.city.n;
    return [clamp(Math.floor(Math.min(a[0], c[0])) - 1, 0, n - 1), clamp(Math.floor(Math.min(a[1], b[1])) - 1, 0, n - 1), clamp(Math.ceil(Math.max(b[0], d[0])) + 1, 0, n - 1), clamp(Math.ceil(Math.max(c[1], d[1])) + 1, 0, n - 1)];
  }

  // The real streets or lines still to be built, as thin gold strokes from tile to tile.
  _guide(g, z) {
    const city = this.city, n = city.n, { todo, all } = this.guide, mid = (TH / 2) * z;
    g.strokeStyle = "rgba(255,206,70,.85)"; g.lineWidth = Math.max(1, 1.1 * z); g.lineCap = "round";
    g.beginPath();
    for (const i of todo) {
      const x = i % n, y = (i / n) | 0, [sx, sy] = this.toScreen(x, y);
      if (sx < -64 || sy < -64 || sx > this.cv.width + 64 || sy > this.cv.height + 64) continue;
      let links = 0;
      for (const [dx, dy] of DIRS) {
        const xx = x + dx, yy = y + dy;
        if (!city.inMap(xx, yy) || !all.has(yy * n + xx)) continue;
        // skip a diagonal when the two straight steps around it exist
        if (dx && dy && (all.has(y * n + xx) || all.has(yy * n + x))) continue;
        links++; g.moveTo(sx, sy + mid); g.lineTo(sx + (dx - dy) * (TW / 4) * z, sy + mid + (dx + dy) * (TH / 4) * z);
      }
      if (!links) { g.moveTo(sx - 4 * z, sy + mid); g.lineTo(sx + 4 * z, sy + mid); }
    }
    g.stroke();
  }

  _tilePath(g, x, y, z) {
    const [sx, sy] = this.toScreen(x, y), hw = (TW / 2) * z, hh = (TH / 2) * z;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + hw, sy + hh); g.lineTo(sx, sy + 2 * hh); g.lineTo(sx - hw, sy + hh); g.closePath();
  }

  _overlays(g, z, time) {
    const city = this.city, n = city.n, ov = this.overlay;
    if (ov !== "none") {
      const [x0, y0, x1, y1] = this._visible();
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * n + x;
        if (city.water[i] === 1) continue;
        let col = null;
        if (ov === "flood") { const h = city.hand[i] + city.drain[i] * 1.4 + city.det[i] * 1.5; col = h < 2.2 ? "rgba(40,110,230,.62)" : h < 4.5 ? "rgba(70,150,235,.42)" : h < 7.5 ? "rgba(120,185,240,.24)" : null; }
        else if (ov === "commute") { const a = city.access[i]; col = a > 90 ? null : `hsla(${clamp(130 - a * 3, 0, 130)},85%,50%,.42)`; }
        else if (ov === "value") { if (city.use[i] === USE.EMPTY && !city.plat[i]) continue; const v = Math.exp(-city.access[i] / 14) * (1 + city.amen[i]) * (1 - Math.min(0.8, city.nuis[i])); col = `hsla(${clamp(v * 160, 0, 150)},80%,50%,.45)`; }
        else if (ov === "pollution") { const p = city.nuis[i]; col = p > 0.03 ? `rgba(150,70,30,${clamp(p * 0.9, 0.12, 0.7)})` : null; }
        else if (ov === "zones") { const u = city.use[i], zn = city.zone[i]; col = u === 1 ? "rgba(80,190,90,.45)" : u === 2 ? "rgba(70,130,230,.5)" : u === 3 ? "rgba(230,190,60,.5)" : u === 4 ? "rgba(200,200,200,.4)" : zn === 1 ? "rgba(150,230,150,.35)" : zn === 2 ? "rgba(80,190,90,.25)" : zn === 3 ? "rgba(70,130,230,.25)" : zn === 4 ? "rgba(230,190,60,.25)" : city.plat[i] ? "rgba(255,255,255,.16)" : null; }
        else if (ov === "utilities") { if (!city.plat[i]) continue; let want = 0; ["power", "water", "sewage"].forEach((k, b) => { if (city.has(city.usa.utilities.kinds[k].tech)) want |= 1 << b; }); const have = city.covered[i] & want; col = !want ? "rgba(255,255,255,.14)" : have === want ? "rgba(80,190,90,.35)" : have ? "rgba(230,150,50,.45)" : "rgba(220,60,50,.5)"; }
        else if (ov === "services") { const c = city.cover[i]; if (!city.plat[i]) continue; const k = (c & 1) + ((c >> 1) & 1) + ((c >> 2) & 1); col = ["rgba(220,60,50,.45)", "rgba(230,150,50,.4)", "rgba(220,210,70,.35)", "rgba(80,190,90,.35)"][k]; }
        else if (ov === "density") { const p = city.pop[i] + city.jobs[i]; col = p > 5 ? `rgba(240,${clamp(220 - p / 30, 40, 220)},60,${clamp(0.2 + p / 6000, 0.2, 0.7)})` : null; }
        if (col) { g.fillStyle = col; this._tilePath(g, x, y, z); g.fill(); }
      }
    }
    if (this.guide) this._guide(g, z);
    if (this.sites) {
      g.strokeStyle = "rgba(255,206,70,1)"; g.fillStyle = "rgba(255,206,70,.45)"; g.lineWidth = Math.max(1.5, 1.5 * z);
      for (const i of this.sites) { this._tilePath(g, i % n, (i / n) | 0, z); g.fill(); g.stroke(); }
    }
    if (this.ghost) {
      const pulse = 0.45 + 0.25 * Math.sin(time / 300);
      g.fillStyle = `rgba(64,224,255,${pulse})`;
      for (const i of this.ghost) { this._tilePath(g, i % n, (i / n) | 0, z); g.fill(); }
      this.dirty = true;
    }
    if (this.brush) {
      g.fillStyle = this.brush.ok ? "rgba(255,255,255,.4)" : "rgba(240,70,60,.45)";
      for (const i of this.brush.tiles) { this._tilePath(g, i % n, (i / n) | 0, z); g.fill(); }
    }
    if (this.hover >= 0) { g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = Math.max(1, this.dpr); this._tilePath(g, this.hover % n, (this.hover / n) | 0, z); g.stroke(); }
  }

  _labels(g, z) {
    const city = this.city, n = city.n;
    if (this.zoom < 1) return;
    g.textAlign = "center"; g.textBaseline = "bottom";
    const placed = [];
    const put = (text, i, size, col, lift) => {
      const [sx, sy] = this.toScreen((i % n) + 0.5, Math.floor(i / n) + 0.5);
      if (sx < -80 || sy < -20 || sx > this.cv.width + 80 || sy > this.cv.height + 40) return;
      g.font = `600 ${size * this.dpr}px ui-monospace, Menlo, monospace`;
      const w = g.measureText(text).width / 2 + 3 * this.dpr, h = (size + 3) * this.dpr, y = sy - lift * z;
      for (const r of placed) if (Math.abs(r[0] - sx) < r[2] + w && Math.abs(r[1] - y) < h) return; // first come, first labelled
      placed.push([sx, y, w]);
      g.lineWidth = 3 * this.dpr; g.strokeStyle = "rgba(8,16,30,.85)"; g.strokeText(text, sx, y); g.fillStyle = col; g.fillText(text, sx, y);
    };
    if (this.zoom >= 2) {
      const done = (city.pack.projects || []).filter((p) => city.s.proj[p.id]?.tile != null).sort((a, b) => (b.boost || 0) - (a.boost || 0));
      for (const p of done) put(p.short || p.name, city.s.proj[p.id].tile, 9, "#ffe9a8", 14 + (p.label_lift || 0));
    }
    if (this.zoom >= 4) for (const [tile, here] of this.towers) if (city.level(tile) > 0) {
      const top = here.reduce((a, c) => (c.h > a.h ? c : a));
      put(top.name + (here.length > 1 ? ` +${here.length - 1}` : ""), tile, 8, "#e8f4ff", top.h - 4);
    }
    for (const p of city.pack.places || []) {
      if (p.kind !== "city" && p.kind !== "town" && this.zoom < 3) continue;
      const i = p.y * n + p.x;
      const built = city.plat[i] || city.pop[i] > 0;
      put(p.name, i, p.kind === "city" ? 11 : 9, built ? "rgba(235,240,250,.9)" : "rgba(170,190,215,.45)", 2);
    }
    if (this.zoom >= 2) {
      if (this.zoom >= 3) {
        const seen = new Map(); // one sign per block: the newest tenant, and a count of the rest
        for (const b of city.pack.businesses || []) { const st = city.s.biz[b.id]; if (st && st.tile != null && !st.gone) { const e = seen.get(st.tile); if (!e) seen.set(st.tile, { b, y: st.y, k: 1 }); else { e.k++; if (st.y >= e.y) { e.b = b; e.y = st.y; } } } }
        for (const [tile, e] of seen) put((e.b.sign || e.b.name) + (e.k > 1 ? ` +${e.k - 1}` : ""), tile, 8, e.b.sign_color || "#9fe8ff", 7);
      }
    }
  }

  _rain(g, time) {
    const w = this.cv.width, h = this.cv.height, k = Math.min(260, Math.floor(this.rain * 26));
    g.strokeStyle = "rgba(190,215,255,.35)"; g.lineWidth = this.dpr;
    g.beginPath();
    for (let j = 0; j < k; j++) {
      const x = (hash2(j, 7) * w + time * 0.5) % w, y = (hash2(j, 13) * h + time * (0.9 + hash2(j, 3) * 0.5)) % h;
      g.moveTo(x, y); g.lineTo(x - 5 * this.dpr, y + 12 * this.dpr);
    }
    g.stroke();
  }
}

// offsets within five tiles, nearest first
const NEARBY = [];
for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) NEARBY.push([dx, dy]);
NEARBY.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]);

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function diamond(g, px, py) { g.beginPath(); g.moveTo(px + 16, py); g.lineTo(px + 32, py + 8); g.lineTo(px + 16, py + 16); g.lineTo(px, py + 8); g.closePath(); }

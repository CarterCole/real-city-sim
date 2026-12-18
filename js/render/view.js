// The map view: camera, cached tile chunks, overlays, picking.

import { sprite, specialSprite, eraStyle, TW, TH, TOP, TERRAIN } from "./sprites.js";
import { USE } from "../sim/city.js";
import { hash2, clamp } from "../sim/util.js";

const CH = 16; // tiles per chunk side
const ZOOMS = [0.5, 1, 2, 3, 4];
const ROAD_STYLE = [null, ["#8a6a42", 1, [2, 2]], ["#c9b38a", 1, null], ["#8d8f94", 2, null], ["#6c6f75", 2.6, null], ["#4a4d54", 3.6, null], ["#3a3d44", 4.8, null]];

export class View {
  constructor(canvas, city) {
    this.cv = canvas; this.g = canvas.getContext("2d");
    this.city = city;
    this.zi = 2; this.zoom = ZOOMS[this.zi];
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

  _chunk(cx, cy) {
    const k = `${cx},${cy}`;
    let c = this.chunks.get(k);
    if (!c) {
      const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(CH * TW, CH * TH + TOP) : Object.assign(document.createElement("canvas"), { width: CH * TW, height: CH * TH + TOP });
      c = { cv, g: cv.getContext("2d"), dirty: true }; this.chunks.set(k, c);
    }
    if (c.dirty) { this._paintChunk(c, cx, cy); c.dirty = false; }
    return c;
  }

  _paintChunk(c, cx, cy) {
    const g = c.g, city = this.city, n = city.n, style = eraStyle(city.usa, city.year);
    g.clearRect(0, 0, c.cv.width, c.cv.height);
    const ox = (CH * TW) / 2 - TW / 2, oy = TOP;
    void style;
    for (let s = 0; s < CH * 2 - 1; s++) for (let lx = Math.max(0, s - CH + 1); lx <= Math.min(s, CH - 1); lx++) {
      const ly = s - lx, x = cx * CH + lx, y = cy * CH + ly;
      if (x >= n || y >= n) continue;
      const i = y * n + x, px = ox + (lx - ly) * (TW / 2), py = oy + (lx + ly) * (TH / 2);
      const v = Math.floor(hash2(x, y) * 4), w = city.water[i], u = city.use[i];
      let kind = w === 1 ? "water" : city.plat[i] ? "plat" : city.veg[i] === 1 ? "woods" : city.veg[i] === 2 ? "marsh" : "prairie";
      g.drawImage(sprite("terrain", kind, v), px, py - TOP);
      if (w === 2) this._stream(g, px, py, i);
      if (city.drain[i] >= 2 && w === 2) { g.fillStyle = "rgba(210,210,200,.5)"; g.fillRect(px + 13, py + 7, 6, 2); }
      this._roads(g, px, py, i);
      if ((this.utilities || this.overlay === "utilities") && (city.wire[i] || city.pipe[i])) this._lines(g, px, py, i);
      if (city.wip[i]) { g.fillStyle = "#f2c230"; g.fillRect(px + 14, py + 6, 4, 4); g.fillStyle = "#1f1f1f"; g.fillRect(px + 15, py + 7, 2, 2); }
      const b = city.bld[i];
      if (b >= 200) g.drawImage(specialSprite(city.usa.utilities.plants[b - 200].sprite), px, py - TOP);
      else if (b >= 50) { const p = city.pack.projects[b - 50]; g.drawImage(specialSprite(p.sprite || "hall", p.sprite_opts), px, py - TOP); }
      else if (b >= 1) { g.drawImage(specialSprite(city.usa.buildings[b - 1].sprite), px, py - TOP);
      } else if (city.s.marks[i] != null) {
        const p = city.pack.projects[city.s.marks[i]];
        g.drawImage(specialSprite(p.sprite || "hall", p.sprite_opts), px, py - TOP);
      } else if (u !== USE.EMPTY) {
        const lvl = city.level(i);
        if (lvl > 0) {
          const era = eraStyle(city.usa, city.built[i] || city.year);
          g.drawImage(sprite("building", u, lvl, era, v | (city.cond[i] < 35 ? 4 : 0)), px, py - TOP);
        }
      }
      if (city.depth[i] > 0) { g.fillStyle = `rgba(70,140,210,${clamp(0.3 + city.depth[i] * 0.1, 0.3, 0.7)})`; diamond(g, px, py); g.fill(); }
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

  _stream(g, px, py, i) {
    const city = this.city, n = city.n, x = i % n, y = (i / n) | 0;
    g.strokeStyle = TERRAIN.stream; g.lineWidth = 3; g.lineCap = "round";
    let any = false;
    for (const [dx, dy] of DIRS) {
      const xx = x + dx, yy = y + dy;
      if (!city.inMap(xx, yy) || !city.water[yy * n + xx]) continue;
      if (dx && dy && (city.water[y * n + xx] || city.water[yy * n + x])) continue; // no lattice where a bayou is two tiles wide
      any = true; g.beginPath(); g.moveTo(px + 16, py + 8); g.lineTo(px + 16 + (dx - dy) * 8, py + 8 + (dx + dy) * 4); g.stroke();
    }
    if (!any) { g.fillStyle = TERRAIN.stream; g.fillRect(px + 14, py + 7, 4, 2); }
  }

  _roads(g, px, py, i) {
    const city = this.city, n = city.n, x = i % n, y = (i / n) | 0;
    const draw = (arr, min, styleOf) => {
      if (arr[i] < min) return;
      const st = styleOf(arr[i]);
      g.strokeStyle = st[0]; g.lineWidth = st[1]; g.setLineDash(st[2] || []); g.lineCap = "butt";
      let links = 0;
      for (const [dx, dy] of DIRS) {
        const xx = x + dx, yy = y + dy;
        if (!city.inMap(xx, yy) || arr[yy * n + xx] < min) continue;
        // skip a diagonal when the two straight steps around it exist (avoids filled triangles)
        if (dx && dy && (arr[y * n + xx] >= min || arr[yy * n + x] >= min)) continue;
        links++; g.beginPath(); g.moveTo(px + 16, py + 8); g.lineTo(px + 16 + (dx - dy) * 8, py + 8 + (dx + dy) * 4); g.stroke();
      }
      if (!links) { g.beginPath(); g.moveTo(px + 12, py + 8); g.lineTo(px + 20, py + 8); g.stroke(); }
      g.setLineDash([]);
    };
    draw(city.road, 1, (l) => ROAD_STYLE[l]);
    if (city.road[i] >= 5) { g.fillStyle = "#e8d27a"; g.fillRect(px + 15.5, py + 7.5, 1, 1); }
    draw(city.rail, 1, () => ["#2a2420", 1.2, [1.5, 1.5]]);
    draw(city.transit, 1, (l) => (l === 2 ? ["#d9342e", 1.2, null] : ["#c9763a", 0.9, [3, 1]]));
  }

  draw(time) {
    const g = this.g, city = this.city, n = city.n, z = this.zoom * this.dpr;
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#0b1626"; g.fillRect(0, 0, this.cv.width, this.cv.height);
    const nc = Math.ceil(n / CH);
    const W = CH * TW * z, H = (CH * TH + TOP) * z;
    for (let s = 0; s < nc * 2 - 1; s++) for (let cx = Math.max(0, s - nc + 1); cx <= Math.min(s, nc - 1); cx++) {
      const cy = s - cx;
      const [sx, sy] = this.toScreen(cx * CH, cy * CH);
      const x0 = sx - W / 2, y0 = sy - TOP * z;
      if (x0 > this.cv.width || y0 > this.cv.height || x0 + W < 0 || y0 + H < 0) continue;
      const c = this._chunk(cx, cy);
      g.drawImage(c.cv, Math.round(x0), Math.round(y0), Math.round(W), Math.round(H));
    }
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

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function diamond(g, px, py) { g.beginPath(); g.moveTo(px + 16, py); g.lineTo(px + 32, py + 8); g.lineTo(px + 16, py + 16); g.lineTo(px, py + 8); g.closePath(); }

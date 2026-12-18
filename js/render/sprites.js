// Pixel sprites, drawn in code. One tile is a 32x16 diamond; a sprite is 32 wide and up to
// TOP pixels taller than the diamond. Everything is built from shaded boxes in tile space.

export const TW = 32, TH = 16, TOP = 60;

const cache = new Map();

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * f)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * f)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * f)));
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); // hex out, so a shaded colour can be shaded again
}

function rnd(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Pen {
  constructor() {
    this.cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(TW, TH + TOP) : Object.assign(document.createElement("canvas"), { width: TW, height: TH + TOP });
    this.g = this.cv.getContext("2d");
  }
  px(u, v, z = 0) { return [16 + (u - v) * 16, TOP + (u + v) * 8 - z]; }
  poly(pts, fill) {
    const g = this.g;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fillStyle = fill; g.fill();
  }
  // a box standing on the ground: back corner (u, v), size w x d in tile units, h pixels tall
  box(u, v, w, d, h, col, roof) {
    const p = (a, b, z) => this.px(a, b, z);
    this.poly([p(u, v + d, 0), p(u + w, v + d, 0), p(u + w, v + d, h), p(u, v + d, h)], shade(col, 0.72));
    this.poly([p(u + w, v, 0), p(u + w, v + d, 0), p(u + w, v + d, h), p(u + w, v, h)], shade(col, 0.9));
    this.poly([p(u, v, h), p(u + w, v, h), p(u + w, v + d, h), p(u, v + d, h)], roof || shade(col, 1.12));
  }
  // rows of windows on both visible faces
  windows(u, v, w, d, h, col, step = 3, from = 2) {
    const g = this.g;
    for (let z = from; z < h - 1; z += step) {
      const [ax, ay] = this.px(u, v + d, z), [bx, by] = this.px(u + w, v + d, z), [cx, cy] = this.px(u + w, v, z);
      g.fillStyle = col;
      for (let x = Math.ceil(ax) + 1; x < bx - 0.5; x += 2) g.fillRect(x, Math.round(ay + ((by - ay) * (x - ax)) / (bx - ax || 1)), 1, 1);
      g.fillStyle = shade("#ffffff", 0.0) && col;
      for (let x = Math.ceil(bx) + 1; x < cx - 0.5; x += 2) g.fillRect(x, Math.round(by + ((cy - by) * (x - bx)) / (cx - bx || 1)), 1, 1);
    }
  }
  gable(u, v, w, d, h, wall, roof) {
    this.box(u, v, w, d, h, wall, roof);
    const [ax, ay] = this.px(u + w / 2, v, h + 2), [bx, by] = this.px(u + w / 2, v + d, h + 2);
    const p = (a, b, z) => this.px(a, b, z);
    this.poly([p(u, v, h), [ax, ay], [bx, by], p(u, v + d, h)], shade(roof, 0.85));
    this.poly([p(u + w, v, h), [ax, ay], [bx, by], p(u + w, v + d, h)], roof);
  }
  tree(u, v, col = "#2f6b33", s = 1) {
    const [x, y] = this.px(u, v), g = this.g;
    g.fillStyle = "#4a3320"; g.fillRect(Math.round(x), Math.round(y) - 2, 1, 2);
    g.fillStyle = shade(col, 0.8); g.fillRect(Math.round(x) - 1 * s, Math.round(y) - 3 - s, 2 * s + 1, 2 + s);
    g.fillStyle = col; g.fillRect(Math.round(x) - s + 1, Math.round(y) - 5 - s, 2 * s - 1 || 1, 2);
  }
  dot(u, v, z, col, w = 1, h = 1) { const [x, y] = this.px(u, v, z); this.g.fillStyle = col; this.g.fillRect(Math.round(x), Math.round(y), w, h); }
  ground(col) { const p = (a, b) => this.px(a, b); this.poly([p(0, 0), p(1, 0), p(1, 1), p(0, 1)], col); }
  patch(u, v, w, d, col) { const p = (a, b) => this.px(a, b); this.poly([p(u, v), p(u + w, v), p(u + w, v + d), p(u, v + d)], col); }
}

// era palettes: walls, roofs, glass
const ERA = [
  { wall: ["#b08a5a", "#c9a877", "#9c7a4e", "#d8c9a8"], roof: ["#6b4a32", "#7d5a3c", "#5a4130"], glass: "#3a2f22", tower: ["#b89a6a"] },
  { wall: ["#a8523c", "#b96a4c", "#d9d2c0", "#8f4634"], roof: ["#4a3a36", "#5c4640", "#39302e"], glass: "#2b2420", tower: ["#a8523c", "#93503c"] },
  { wall: ["#b9694c", "#d6c7a6", "#e6dfcd", "#9c5a44"], roof: ["#4d4440", "#6a3e33", "#3b3a3c"], glass: "#2f3a44", tower: ["#c9b592", "#b9694c"] },
  { wall: ["#d9c9a3", "#e9e0c8", "#c4a984", "#b9694c"], roof: ["#7a4a38", "#5a5550", "#474a52"], glass: "#33414f", tower: ["#d8c8a4", "#c9b996", "#e3d6b8"] },
  { wall: ["#e8e4da", "#d9d2bf", "#cfc0a0", "#c9a58a"], roof: ["#6d5a4a", "#807468", "#5f6064"], glass: "#3f6f8f", tower: ["#dcdcd4", "#8fa9b8", "#b8b2a2"] },
  { wall: ["#d8c7ab", "#cdb89a", "#e4d9c4", "#c2a88c"], roof: ["#6a5446", "#544c48", "#7b6a58"], glass: "#2f6f8c", tower: ["#5f8fa8", "#3f5f78", "#a8684c", "#2f3f4f"] },
  { wall: ["#ddd3c0", "#c9c2b4", "#e9e4da", "#b8a890"], roof: ["#55504c", "#6c6258", "#484a50"], glass: "#4f9fbf", tower: ["#7fb4cc", "#5f97b4", "#9fc4d4", "#40607a"] },
];

export const TERRAIN = {
  prairie: ["#7d9a4b", "#86a352", "#789447", "#8aa655"],
  woods: ["#5f8a45", "#648f49", "#5a8441", "#69944c"],
  marsh: ["#6f8f5e", "#688a63", "#75946a", "#62865c"],
  plat: ["#9aa56a", "#a0aa70", "#95a065", "#a4ae74"],
  water: ["#2d6a9c", "#2f6fa2", "#2b6696", "#3172a6"],
  stream: "#3f84b4",
};

function terrainSprite(kind, variant) {
  const p = new Pen();
  if (kind === "water") { p.ground(TERRAIN.water[variant]); p.dot(0.3 + variant * 0.1, 0.5, 0, "#4f8fc0", 2); p.dot(0.7, 0.3 + variant * 0.1, 0, "#4f8fc0", 2); return p.cv; }
  p.ground(TERRAIN[kind][variant]);
  const r = rnd(variant * 7 + kind.length);
  if (kind === "woods") for (let k = 0; k < 4; k++) p.tree(0.12 + r() * 0.76, 0.12 + r() * 0.76, ["#2f6b33", "#35733a", "#2a6230"][k % 3]);
  if (kind === "prairie") for (let k = 0; k < 5; k++) p.dot(0.1 + r() * 0.8, 0.1 + r() * 0.8, 0, k % 2 ? "#93ad5c" : "#6f8c41", 1);
  if (kind === "marsh") for (let k = 0; k < 6; k++) p.dot(0.1 + r() * 0.8, 0.1 + r() * 0.8, 0, k % 2 ? "#3f84b4" : "#8fa66a", 2);
  if (kind === "plat") { p.g.globalAlpha = 0.35; for (let k = 1; k < 4; k++) { p.patch(k / 4 - 0.01, 0.04, 0.02, 0.92, "#c9c2a0"); p.patch(0.04, k / 4 - 0.01, 0.92, 0.02, "#c9c2a0"); } p.g.globalAlpha = 1; }
  return p.cv;
}

function lots(r, count, hasRoad) {
  // scatter positions on a jittered grid, keeping the middle cross clear when a road runs through
  const out = [];
  const g = count <= 2 ? 2 : count <= 6 ? 3 : 4;
  const cells = [];
  for (let a = 0; a < g; a++) for (let b = 0; b < g; b++) cells.push([a, b]);
  for (let k = cells.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [cells[k], cells[j]] = [cells[j], cells[k]]; }
  for (const [a, b] of cells) {
    if (out.length >= count) break;
    const u = 0.08 + (a + 0.15 + r() * 0.2) * (0.84 / g), v = 0.08 + (b + 0.15 + r() * 0.2) * (0.84 / g);
    if (hasRoad && Math.abs(u + 0.5 * (0.84 / g) * 0.5 - 0.5) < 0.09 && Math.abs(v - 0.5) < 0.09) continue;
    out.push([u, v, 0.84 / g]);
  }
  out.sort((p, q) => p[0] + p[1] - (q[0] + q[1]));
  return out;
}

function buildingSprite(use, lvl, era, variant, blight) {
  const p = new Pen(), r = rnd(use * 1000 + lvl * 100 + era * 10 + variant), E = ERA[era];
  const pick = (a) => a[Math.floor(r() * a.length)];
  const dim = blight ? 0.72 : 1;
  const col = (c) => (blight ? shade(c, dim) : c);
  if (use === 1) {
    const n = [0, 2, 4, 7, 10, 6, 4][lvl];
    for (const [u, v, c] of lots(r, n, true)) {
      if (lvl <= 4) {
        const big = lvl === 4 && r() < 0.3;
        const w = c * (big ? 0.62 : 0.42), h = big ? 5 : lvl >= 3 && r() < 0.4 ? 4 : 3;
        p.gable(u, v, w, w * 0.9, h, col(pick(E.wall)), col(pick(E.roof)));
        if (era >= 3 && r() < 0.5) p.tree(u + c * 0.7, v + c * 0.6);
        else if (r() < 0.25) p.tree(u + c * 0.75, v + c * 0.2);
      } else {
        const h = lvl === 5 ? 6 + Math.floor(r() * 6) : 12 + Math.floor(r() * 16);
        const w = c * (lvl === 5 ? 0.7 : 0.6), wc = col(pick(era >= 5 ? E.tower : E.wall));
        p.box(u, v, w, w, h, wc);
        p.windows(u, v, w, w, h, blight ? "#222" : era >= 4 ? "#cfe4ee" : "#f1e2a8", lvl === 5 ? 2 : 3);
      }
    }
  } else if (use === 2) {
    if (lvl <= 2) {
      for (const [u, v, c] of lots(r, lvl === 1 ? 2 : 5, true)) {
        const w = c * 0.7, h = 3 + Math.floor(r() * 2) + (lvl - 1);
        p.box(u, v, w, c * 0.55, h, col(pick(E.wall)), col(pick(E.roof)));
        p.dot(u + w, v + c * 0.2, 1, era >= 3 ? "#ffd75e" : "#e8d9a0", 2, 1); // lit shopfront
      }
    } else {
      const n = lvl === 3 ? 5 : lvl === 4 ? 5 : lvl === 5 ? 4 : 4;
      const hmin = [0, 0, 0, 6, 11, 18, 28][lvl], hvar = [0, 0, 0, 5, 9, 14, 20][lvl];
      for (const [u, v, c] of lots(r, n, true)) {
        const tall = r();
        const h = Math.round(hmin + hvar * tall * tall + (tall > 0.8 ? hvar * 0.4 : 0));
        const w = c * (0.62 + r() * 0.2), wc = col(pick(E.tower));
        if (era === 3 && h > 12) { // setback tower of the 1920s and 30s
          p.box(u, v, w, w, Math.round(h * 0.6), wc); p.windows(u, v, w, w, Math.round(h * 0.6), "#f3e3a2");
          const q = Math.round(h * 0.6);
          const pp = new Proxy(p, {});
          void pp;
          shiftBox(p, u + w * 0.2, v + w * 0.2, w * 0.6, w * 0.6, q, h - q, wc);
        } else if (era >= 5 && h > 20 && r() < 0.5) { // glass tower with a pitched or stepped crown
          p.box(u, v, w, w, h, wc); p.windows(u, v, w, w, h, shade(E.glass, 1.6), 2);
          shiftBox(p, u + w * 0.15, v + w * 0.15, w * 0.7, w * 0.7, h, 3, wc);
          shiftBox(p, u + w * 0.32, v + w * 0.32, w * 0.36, w * 0.36, h + 3, 3, wc);
        } else {
          p.box(u, v, w, w, h, wc);
          p.windows(u, v, w, w, h, blight ? "#222" : era >= 4 ? shade(E.glass, 1.7) : "#f3e3a2", era >= 4 ? 2 : 3);
        }
      }
    }
  } else if (use === 3) {
    const wall = col(era <= 1 ? "#8c6e4a" : era <= 3 ? "#9c5a44" : "#b9b6ae"), roof = col(era <= 1 ? "#5c4630" : "#6f7378");
    if (lvl === 1) { p.box(0.15, 0.2, 0.3, 0.22, 3, wall, roof); p.box(0.58, 0.55, 0.26, 0.2, 2, wall, roof); p.patch(0.2, 0.6, 0.25, 0.2, col("#a08a5c")); }
    if (lvl === 2) {
      p.box(0.12, 0.14, 0.42, 0.3, 4, wall, roof); p.box(0.58, 0.5, 0.3, 0.34, 3, wall, roof);
      p.box(0.5, 0.2, 0.06, 0.06, 11, col("#7a4a3a")); smoke(p, 0.53, 0.23, 11);
      p.box(0.16, 0.62, 0.22, 0.2, 2, wall, roof);
    }
    if (lvl === 3) {
      if (era >= 3) { // tank farm and cracking towers
        tank(p, 0.14, 0.14, 0.2, 4, col("#d8d8d2")); tank(p, 0.42, 0.12, 0.2, 4, col("#cfcfc8")); tank(p, 0.14, 0.44, 0.2, 4, col("#c8c8c2"));
        p.box(0.62, 0.5, 0.07, 0.07, 14, col("#9aa0a6")); p.box(0.74, 0.62, 0.06, 0.06, 18, col("#8e949a")); p.dot(0.77, 0.65, 20, "#ff9a2e", 2, 2); p.dot(0.77, 0.65, 22, "#ffd75e", 1, 1);
        p.box(0.46, 0.62, 0.22, 0.2, 3, wall, roof); p.box(0.66, 0.2, 0.05, 0.05, 10, col("#9aa0a6")); smoke(p, 0.68, 0.22, 10);
      } else {
        p.box(0.1, 0.12, 0.5, 0.34, 5, wall, roof); p.box(0.14, 0.56, 0.4, 0.28, 4, wall, roof); p.box(0.66, 0.5, 0.2, 0.36, 3, wall, roof);
        p.box(0.62, 0.16, 0.06, 0.06, 13, col("#7a4a3a")); smoke(p, 0.65, 0.19, 13); p.box(0.76, 0.3, 0.05, 0.05, 10, col("#7a4a3a")); smoke(p, 0.78, 0.32, 10);
      }
    }
  }
  return p.cv;
}

function shiftBox(p, u, v, w, d, z, h, col) {
  // a box that starts z pixels above the ground (an upper stage of a tower)
  const q = (a, b, zz) => p.px(a, b, z + zz);
  p.poly([q(u, v + d, 0), q(u + w, v + d, 0), q(u + w, v + d, h), q(u, v + d, h)], shade(col, 0.72));
  p.poly([q(u + w, v, 0), q(u + w, v + d, 0), q(u + w, v + d, h), q(u + w, v, h)], shade(col, 0.9));
  p.poly([q(u, v, h), q(u + w, v, h), q(u + w, v + d, h), q(u, v + d, h)], shade(col, 1.12));
}

function smoke(p, u, v, z) { p.dot(u, v, z + 2, "rgba(220,220,220,.8)", 2, 2); p.dot(u + 0.04, v - 0.04, z + 5, "rgba(220,220,220,.55)", 3, 2); p.dot(u + 0.1, v - 0.1, z + 8, "rgba(220,220,220,.3)", 3, 2); }

function tank(p, u, v, s, h, col) {
  const [x, y] = p.px(u + s / 2, v + s / 2), g = p.g, rx = s * 14, ry = s * 7;
  g.fillStyle = shade(col, 0.75); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(x - rx, y - h, rx * 2, h);
  g.fillStyle = col; g.fillRect(x, y - h, rx, h);
  g.fillStyle = shade(col, 1.1); g.beginPath(); g.ellipse(x, y - h, rx, ry, 0, 0, Math.PI * 2); g.fill();
}

function dome(p, u, v, s, h, col) {
  const [x, y] = p.px(u + s / 2, v + s / 2), g = p.g, rx = s * 15, ry = s * 7.5;
  g.fillStyle = shade(col, 0.7); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.fillRect(x - rx, y - 4, rx * 2, 4);
  g.fillStyle = shade(col, 0.88); g.fillRect(x, y - 4, rx, 4);
  g.fillStyle = col; g.beginPath(); g.ellipse(x, y - 4, rx, ry + h, 0, Math.PI, 0); g.fill(); g.beginPath(); g.ellipse(x, y - 4, rx, ry, 0, 0, Math.PI); g.fill();
  g.fillStyle = shade(col, 1.15); g.beginPath(); g.ellipse(x - rx * 0.25, y - 4 - h * 0.5, rx * 0.45, (ry + h) * 0.4, 0, 0, Math.PI * 2); g.fill();
}

// Landmarks. Each is a small picture of a real kind of place; the name comes from the pack.
const SPECIAL = {
  school(p) { p.ground("#8fa860"); p.box(0.18, 0.24, 0.56, 0.3, 5, "#b9694c", "#5c4640"); p.windows(0.18, 0.24, 0.56, 0.3, 5, "#f3e3a2", 2); p.box(0.42, 0.3, 0.08, 0.08, 9, "#b9694c", "#39302e"); p.dot(0.46, 0.34, 12, "#c93a3a", 2, 1); p.patch(0.3, 0.66, 0.36, 0.2, "#b9a878"); p.tree(0.84, 0.7); },
  firehouse(p) { p.ground("#9d9a8c"); p.box(0.22, 0.26, 0.5, 0.36, 6, "#a8382e", "#4a3a36"); p.dot(0.72, 0.36, 1, "#2b2420", 1, 4); p.dot(0.72, 0.48, 1, "#2b2420", 1, 4); p.box(0.26, 0.3, 0.1, 0.1, 13, "#93503c", "#39302e"); p.dot(0.5, 0.8, 1, "#d9342e", 4, 2); },
  clinic(p) { p.ground("#8fa860"); p.box(0.16, 0.2, 0.6, 0.4, 10, "#e8e4da", "#b8b2a2"); p.windows(0.16, 0.2, 0.6, 0.4, 10, "#7fb4cc", 2); p.dot(0.44, 0.38, 12, "#d9342e", 4, 1); p.dot(0.47, 0.38, 13, "#d9342e", 1, 4); p.tree(0.86, 0.75); },
  park(p) { p.ground("#5f9a4a"); const r = rnd(3); for (let k = 0; k < 9; k++) p.tree(0.1 + r() * 0.8, 0.1 + r() * 0.8, k % 2 ? "#2f7a36" : "#3a8a40"); p.patch(0.4, 0.4, 0.22, 0.2, "#4f8fc0"); },
  zoo(p) { SPECIAL.park(p); p.box(0.2, 0.2, 0.14, 0.14, 3, "#d8c090", "#a8683c"); p.dot(0.6, 0.62, 2, "#e8c05a", 2, 3); },
  capitol(p) { p.ground("#9aa56a"); p.gable(0.25, 0.3, 0.5, 0.3, 6, "#e6dcc0", "#7a5238"); p.dot(0.5, 0.45, 12, "#c93a3a", 1, 3); p.dot(0.52, 0.45, 12, "#f1f1f1", 2, 2); },
  station(p) { p.ground("#9d9a8c"); p.box(0.15, 0.25, 0.6, 0.3, 6, "#a8523c", "#5c4640"); p.box(0.42, 0.3, 0.12, 0.12, 14, "#b96a4c", "#39302e"); p.windows(0.15, 0.25, 0.6, 0.3, 6, "#f3e3a2"); p.patch(0.05, 0.7, 0.9, 0.05, "#3a3a3a"); },
  port(p) {
    p.ground("#8f8d82"); p.patch(0, 0.62, 1, 0.38, "#2f6fa2");
    p.box(0.1, 0.12, 0.34, 0.26, 4, "#9c7a4e", "#6f7378"); p.box(0.52, 0.14, 0.3, 0.22, 4, "#8c6e4a", "#6f7378");
    p.box(0.2, 0.5, 0.04, 0.04, 12, "#c93a3a"); shiftBox(p, 0.2, 0.5, 0.04, 0.3, 11, 1, "#c93a3a");
    p.box(0.62, 0.5, 0.04, 0.04, 12, "#d9902e"); shiftBox(p, 0.62, 0.5, 0.04, 0.3, 11, 1, "#d9902e");
    p.box(0.3, 0.74, 0.45, 0.12, 2, "#3a3f48", "#b9463a"); p.box(0.6, 0.76, 0.1, 0.08, 5, "#e8e4da");
  },
  containers(p) {
    p.ground("#8f8d82"); p.patch(0, 0.66, 1, 0.34, "#2f6fa2");
    const cs = ["#c93a3a", "#2f6f8c", "#d9902e", "#3f8a4a", "#e8e4da"]; const r = rnd(9);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) p.box(0.08 + a * 0.2, 0.08 + b * 0.16, 0.16, 0.1, 2 + Math.floor(r() * 3), cs[(a + b * 2) % 5]);
    for (const u of [0.2, 0.55]) { p.box(u, 0.58, 0.04, 0.04, 16, "#2f6f8c"); shiftBox(p, u, 0.58, 0.04, 0.34, 15, 1, "#2f6f8c"); }
    p.box(0.25, 0.78, 0.55, 0.12, 2, "#2b3038", "#3f8a4a");
  },
  refinery(p) { p.ground("#8a8678"); const c = buildingSprite(3, 3, 4, 1, false); p.g.drawImage(c, 0, 0); },
  campus(p) { p.ground("#6fa052"); p.box(0.14, 0.14, 0.5, 0.16, 5, "#d6b48a", "#a8523c"); p.box(0.14, 0.34, 0.14, 0.4, 4, "#d6b48a", "#a8523c"); p.box(0.56, 0.5, 0.26, 0.2, 4, "#c9a57c", "#a8523c"); p.box(0.36, 0.16, 0.08, 0.1, 10, "#d6b48a", "#a8523c"); for (const [u, v] of [[0.4, 0.5], [0.46, 0.66], [0.8, 0.3], [0.34, 0.8]]) p.tree(u, v); },
  medical(p) {
    p.ground("#8f8d82");
    p.box(0.1, 0.12, 0.26, 0.26, 16, "#e8e4da"); p.windows(0.1, 0.12, 0.26, 0.26, 16, "#7fb4cc", 2);
    p.box(0.46, 0.14, 0.3, 0.24, 22, "#dcdcd4"); p.windows(0.46, 0.14, 0.3, 0.24, 22, "#7fb4cc", 2);
    p.box(0.16, 0.52, 0.3, 0.3, 10, "#cfd6da"); p.windows(0.16, 0.52, 0.3, 0.3, 10, "#5f97b4", 2);
    p.box(0.58, 0.54, 0.26, 0.26, 28, "#b8ccd6"); p.windows(0.58, 0.54, 0.26, 0.26, 28, "#eaf6fb", 2);
    p.dot(0.6, 0.27, 24, "#d9342e", 3, 1); p.dot(0.62, 0.27, 25, "#d9342e", 1, 3);
  },
  nasa(p) {
    p.ground("#7fa055"); p.box(0.1, 0.14, 0.4, 0.2, 5, "#e8e4da", "#b8b2a2"); p.box(0.14, 0.44, 0.24, 0.3, 7, "#dcdcd4", "#b8b2a2"); p.windows(0.14, 0.44, 0.24, 0.3, 7, "#3f6f8f", 2);
    // a rocket standing on display
    const [x, y] = p.px(0.72, 0.6), g = p.g;
    g.fillStyle = "#f1f1f1"; g.fillRect(x - 1, y - 30, 3, 30); g.fillStyle = "#1f1f1f"; g.fillRect(x - 1, y - 22, 3, 2); g.fillRect(x - 1, y - 12, 3, 2);
    g.fillStyle = "#d9342e"; g.fillRect(x, y - 33, 1, 3); g.fillStyle = "#9aa0a6"; g.fillRect(x - 3, y - 4, 2, 4); g.fillRect(x + 2, y - 4, 2, 4);
  },
  airport(p) {
    p.ground("#86a352"); p.patch(0.05, 0.42, 0.9, 0.1, "#55585c"); p.patch(0.44, 0.05, 0.1, 0.9, "#55585c");
    for (let k = 0; k < 6; k++) { p.dot(0.12 + k * 0.14, 0.47, 0, "#f1f1f1", 2, 1); }
    p.box(0.62, 0.62, 0.28, 0.2, 4, "#dcdcd4", "#8fa9b8"); p.box(0.7, 0.56, 0.05, 0.05, 11, "#c9c2b4"); shiftBox(p, 0.68, 0.54, 0.09, 0.09, 11, 2, "#3f6f8f");
    p.dot(0.25, 0.3, 2, "#f1f1f1", 5, 1); p.dot(0.27, 0.3, 3, "#f1f1f1", 1, 3);
  },
  dome(p) { p.ground("#8f8d82"); dome(p, 0.1, 0.1, 0.8, 9, "#e3e0d6"); },
  stadium(p) {
    p.ground("#8f8d82"); const [x, y] = p.px(0.5, 0.5), g = p.g;
    g.fillStyle = "#8e949a"; g.beginPath(); g.ellipse(x, y - 3, 13, 7.5, 0, 0, Math.PI * 2); g.fill(); g.fillRect(x - 13, y - 9, 26, 6);
    g.fillStyle = "#b8bec4"; g.beginPath(); g.ellipse(x, y - 9, 13, 7.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#4f9a4a"; g.beginPath(); g.ellipse(x, y - 8, 8, 4.5, 0, 0, Math.PI * 2); g.fill();
  },
  ballpark(p) {
    SPECIAL.stadium(p); const [x, y] = p.px(0.5, 0.5), g = p.g;
    g.fillStyle = "#a8523c"; g.fillRect(x - 13, y - 10, 9, 6); g.fillStyle = "#c9a45c"; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 5, y - 9); g.lineTo(x, y - 12); g.lineTo(x - 5, y - 9); g.fill();
  },
  arena(p) { p.ground("#8f8d82"); p.box(0.16, 0.16, 0.66, 0.66, 7, "#b9694c", "#c9c2b4"); p.windows(0.16, 0.16, 0.66, 0.66, 7, "#7fb4cc", 3); },
  tower(p, o = {}) {
    const col = o.color || "#5f8fa8", h = o.height || 44;
    p.ground("#8f8d82"); p.box(0.3, 0.3, 0.38, 0.38, h, col); p.windows(0.3, 0.3, 0.38, 0.38, h, o.glass || "#cfe4ee", 2);
    if (o.crown === "beacon") { shiftBox(p, 0.38, 0.38, 0.22, 0.22, h, 4, col); p.dot(0.49, 0.49, h + 6, "#fff7c2", 2, 2); }
    if (o.crown === "gable") { shiftBox(p, 0.34, 0.34, 0.3, 0.3, h, 3, col); shiftBox(p, 0.4, 0.4, 0.18, 0.18, h + 3, 3, col); shiftBox(p, 0.45, 0.45, 0.08, 0.08, h + 6, 3, col); }
    if (o.crown === "step") { shiftBox(p, 0.36, 0.36, 0.26, 0.26, h, 5, col); shiftBox(p, 0.42, 0.42, 0.14, 0.14, h + 5, 5, col); }
    if (o.crown === "slant") { const q = (a, b, z) => p.px(a, b, z); p.poly([q(0.3, 0.3, h), q(0.68, 0.3, h + 7), q(0.68, 0.68, h + 7), q(0.3, 0.68, h)], shade(col, 1.2)); p.poly([q(0.68, 0.3, h), q(0.68, 0.68, h), q(0.68, 0.68, h + 7), q(0.68, 0.3, h + 7)], shade(col, 0.9)); }
    for (const [u, v] of [[0.12, 0.2], [0.8, 0.5], [0.2, 0.8]]) p.tree(u, v);
  },
  twin(p, o = {}) { // two matching dark trapezoid towers
    const col = o.color || "#3b3a3c"; p.ground("#8f8d82");
    for (const [u, v] of [[0.14, 0.2], [0.52, 0.48]]) { p.box(u, v, 0.32, 0.32, 34, col); p.windows(u, v, 0.32, 0.32, 34, "#8a8a8a", 2); const q = (a, b, z) => p.px(a, b, z); p.poly([q(u, v, 34), q(u + 0.32, v, 40), q(u + 0.32, v + 0.32, 40), q(u, v + 0.32, 34)], shade(col, 1.3)); }
  },
  monument(p) { // a tall shaft with a star on top, by a reflecting pool
    p.ground("#7fa055"); p.patch(0.42, 0.62, 0.12, 0.32, "#4f8fc0"); p.box(0.3, 0.2, 0.36, 0.36, 4, "#d9d2bf");
    p.box(0.43, 0.33, 0.1, 0.1, 46, "#e6dfcd"); const [x, y] = p.px(0.48, 0.38, 50);
    p.g.fillStyle = "#f4f0e0"; p.g.fillRect(x - 2, y, 5, 1); p.g.fillRect(x, y - 2, 1, 5); p.g.fillRect(x - 1, y - 1, 3, 3);
  },
  powerhouse(p) { p.ground("#9d9a8c"); p.box(0.14, 0.26, 0.5, 0.36, 8, "#8a5a48", "#4a3a36"); p.windows(0.14, 0.26, 0.5, 0.36, 8, "#ffd75e"); p.box(0.7, 0.3, 0.08, 0.08, 22, "#93503c"); smoke(p, 0.74, 0.34, 22); },
  coalstation(p) { p.ground("#8a8678"); p.box(0.1, 0.34, 0.54, 0.34, 11, "#7d7f86", "#55585c"); for (const u of [0.68, 0.84]) { p.box(u, 0.2, 0.07, 0.07, 30, "#b9b4a8", "#c93a3a"); smoke(p, u + 0.03, 0.23, 30); } p.patch(0.14, 0.74, 0.34, 0.2, "#26242a"); },
  gasstation(p) { p.ground("#8f8d82"); p.box(0.1, 0.22, 0.58, 0.3, 8, "#c9ccd0", "#6f7780"); for (const u of [0.18, 0.36, 0.54]) p.box(u, 0.56, 0.07, 0.07, 17, "#8e949a", "#55585c"); tank(p, 0.68, 0.6, 0.22, 6, "#e6e2d8"); },
  nuclear(p) { p.ground("#7fa055"); for (const [u, v] of [[0.08, 0.3], [0.38, 0.08]]) { tank(p, u, v, 0.3, 20, "#d8d5cc"); smoke(p, u + 0.14, v + 0.14, 21); } dome(p, 0.56, 0.54, 0.3, 7, "#e3e0d6"); },
  solar(p) { p.ground("#b8a878"); for (let k = 0; k < 4; k++) p.patch(0.08, 0.1 + k * 0.2, 0.62, 0.11, k % 2 ? "#23406e" : "#2b4a7c"); p.box(0.76, 0.3, 0.16, 0.34, 4, "#e6e2d8", "#3f8a6a"); },
  pumps(p) { p.ground("#8fa860"); p.box(0.18, 0.24, 0.42, 0.34, 7, "#b9694c", "#5c4640"); p.box(0.66, 0.3, 0.1, 0.1, 17, "#93503c", "#39302e"); p.patch(0.18, 0.7, 0.66, 0.18, "#3a7fb0"); },
  waterworks(p) { p.ground("#8fa860"); p.box(0.12, 0.12, 0.34, 0.26, 7, "#d9cfb4", "#7a5238"); for (const [u, v] of [[0.54, 0.14], [0.54, 0.54], [0.14, 0.54]]) { tank(p, u, v, 0.32, 3, "#b8b2a2"); const [x, y] = p.px(u + 0.16, v + 0.16, 3), g = p.g; g.fillStyle = "#4fa0d0"; g.beginPath(); g.ellipse(x, y, 3.4, 1.7, 0, 0, Math.PI * 2); g.fill(); } },
  outfall(p) { p.ground("#8a8678"); p.box(0.2, 0.2, 0.3, 0.26, 5, "#a8523c", "#4a3a36"); p.patch(0.36, 0.46, 0.14, 0.5, "#5a5038"); p.patch(0.2, 0.78, 0.64, 0.16, "#6a6a48"); },
  treatment(p) { p.ground("#8fa860"); p.box(0.1, 0.1, 0.3, 0.24, 6, "#c9c2b4", "#6f7780"); for (const [u, v] of [[0.52, 0.12], [0.12, 0.5], [0.52, 0.54]]) { tank(p, u, v, 0.34, 3, "#b8b2a2"); const [x, y] = p.px(u + 0.17, v + 0.17, 3), g = p.g; g.fillStyle = "#6f7f48"; g.beginPath(); g.ellipse(x, y, 3.6, 1.8, 0, 0, Math.PI * 2); g.fill(); } },
  hall(p, o = {}) { p.ground("#8fa860"); const c = o.color || "#d9cfb4"; p.box(0.14, 0.26, 0.7, 0.34, 7, c); p.windows(0.14, 0.26, 0.7, 0.34, 7, "#3a3f48", 3); p.box(0.38, 0.32, 0.22, 0.22, 20, c); p.windows(0.38, 0.32, 0.22, 0.22, 20, "#3a3f48", 3); p.patch(0.4, 0.68, 0.18, 0.26, "#4f8fc0"); },
  museum(p, o = {}) { p.ground("#7fa055"); const c = o.color || "#e6dfcd"; p.box(0.16, 0.22, 0.66, 0.4, 6, c, "#b8b2a2"); for (let k = 0; k < 6; k++) p.dot(0.84, 0.26 + k * 0.06, 1, "#f8f4e8", 1, 5); for (const [u, v] of [[0.2, 0.8], [0.5, 0.82], [0.85, 0.8]]) p.tree(u, v); },
  chapel(p) { p.ground("#7fa055"); p.box(0.3, 0.3, 0.38, 0.38, 6, "#b9907a", "#8a6a5a"); p.patch(0.36, 0.74, 0.22, 0.16, "#3a3f48"); p.box(0.45, 0.8, 0.03, 0.03, 9, "#5a4a3a"); for (const [u, v] of [[0.14, 0.2], [0.82, 0.3], [0.16, 0.7]]) p.tree(u, v); },
  theater(p, o = {}) { p.ground("#8f8d82"); const c = o.color || "#e8e4da"; p.box(0.14, 0.18, 0.7, 0.56, 9, c); for (let k = 0; k < 7; k++) p.dot(0.84, 0.22 + k * 0.07, 1, shade(c, 0.6), 1, 8); p.dot(0.3, 0.74, 3, "#ffd75e", 8, 1); },
  hotel(p, o = {}) { p.ground("#7fa055"); const c = o.color || "#d8c8a4"; p.box(0.2, 0.2, 0.56, 0.3, 22, c, o.roof || "#3f8a6a"); p.windows(0.2, 0.2, 0.56, 0.3, 22, "#f3e3a2", 2); p.patch(0.3, 0.62, 0.4, 0.24, "#4fb0d0"); },
  mall(p) { p.ground("#8f8d82"); p.box(0.08, 0.3, 0.84, 0.26, 5, "#dcdcd4"); const q = (a, b, z) => p.px(a, b, z); p.poly([q(0.08, 0.36, 5), q(0.92, 0.36, 5), q(0.92, 0.43, 8), q(0.08, 0.43, 8)], "#9fd0e4"); p.poly([q(0.08, 0.43, 8), q(0.92, 0.43, 8), q(0.92, 0.5, 5), q(0.08, 0.5, 5)], "#7fb4cc"); p.box(0.6, 0.62, 0.22, 0.22, 24, "#b8b2a2"); p.windows(0.6, 0.62, 0.22, 0.22, 24, "#f3e3a2", 2); },
  convention(p) { p.ground("#8f8d82"); p.box(0.06, 0.26, 0.88, 0.36, 6, "#f1f1f1"); for (const u of [0.16, 0.4, 0.64, 0.84]) { p.box(u, 0.6, 0.04, 0.04, 9, "#c93a3a"); } p.dot(0.1, 0.62, 3, "#2f6f8c", 26, 2); },
  reservoir(p) { p.ground("#6f9a52"); p.patch(0.08, 0.08, 0.84, 0.7, "#3a7fb0"); p.patch(0.08, 0.78, 0.84, 0.08, "#b8b2a2"); p.dot(0.3, 0.3, 0, "#5a9fd0", 3, 1); p.dot(0.6, 0.5, 0, "#5a9fd0", 3, 1); },
  dam(p) { SPECIAL.reservoir(p); },
  bridge(p, o = {}) { p.patch(0, 0.35, 1, 0.3, "#55585c"); const c = o.color || "#f2c230"; for (const u of [0.3, 0.68]) { p.box(u, 0.36, 0.04, 0.04, 26, c); p.box(u, 0.6, 0.04, 0.04, 26, c); const g = p.g; g.strokeStyle = c; g.lineWidth = 0.6; for (let k = 1; k <= 4; k++) { const [x0, y0] = p.px(u + 0.02, 0.5, 26), [x1, y1] = p.px(u + 0.02 + k * 0.07, 0.5, 0), [x2, y2] = p.px(u + 0.02 - k * 0.07, 0.5, 0); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x0, y0); g.lineTo(x2, y2); g.stroke(); } } },
  ship(p) { p.ground("#2f6fa2"); p.patch(0, 0, 1, 0.3, "#7fa055"); p.box(0.14, 0.5, 0.72, 0.16, 3, "#6f7780", "#8e949a"); p.box(0.4, 0.52, 0.18, 0.12, 8, "#8e949a"); p.box(0.47, 0.55, 0.03, 0.03, 15, "#55585c"); p.dot(0.24, 0.58, 4, "#55585c", 5, 1); p.dot(0.7, 0.58, 4, "#55585c", 5, 1); },
  fair(p) { // amusement park: a wheel and a coaster
    p.ground("#7fa055"); const [x, y] = p.px(0.36, 0.4), g = p.g;
    g.strokeStyle = "#f1f1f1"; g.lineWidth = 1; g.beginPath(); g.arc(x, y - 12, 9, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x, y - 12); g.lineTo(x + 4, y); g.stroke();
    for (let k = 0; k < 8; k++) { g.fillStyle = ["#d9342e", "#f2c230", "#2f6f8c"][k % 3]; g.fillRect(x + Math.round(Math.cos(k * 0.785) * 9) - 1, y - 12 + Math.round(Math.sin(k * 0.785) * 9) - 1, 2, 2); }
    g.strokeStyle = "#c9a45c"; g.beginPath(); const [a, b] = p.px(0.5, 0.8); g.moveTo(a - 2, b); g.quadraticCurveTo(a + 4, b - 16, a + 9, b - 2); g.quadraticCurveTo(a + 12, b - 9, a + 14, b - 6); g.stroke();
    p.box(0.7, 0.2, 0.14, 0.14, 4, "#d9342e", "#f2c230");
  },
  cemetery(p) { p.ground("#5f9a4a"); const r = rnd(5); for (let k = 0; k < 12; k++) p.dot(0.15 + r() * 0.7, 0.15 + r() * 0.7, 1, "#e6e2d8", 1, 2); for (const [u, v] of [[0.2, 0.2], [0.8, 0.4], [0.3, 0.8], [0.7, 0.75]]) p.tree(u, v, "#2a6230"); },
  brewery(p) { p.ground("#9d9a8c"); p.box(0.16, 0.2, 0.44, 0.36, 9, "#a8523c", "#4a3a36"); p.windows(0.16, 0.2, 0.44, 0.36, 9, "#f3e3a2"); p.box(0.62, 0.3, 0.07, 0.07, 15, "#93503c"); smoke(p, 0.65, 0.33, 15); tank(p, 0.6, 0.6, 0.2, 5, "#c9a45c"); },
  market(p) { p.ground("#9d9a8c"); p.box(0.2, 0.24, 0.56, 0.4, 5, "#d9d2c0", "#a8523c"); p.box(0.44, 0.38, 0.1, 0.1, 12, "#d9d2c0", "#5c4640"); for (let k = 0; k < 4; k++) p.dot(0.24 + k * 0.14, 0.74, 1, ["#d9342e", "#f2c230", "#3f8a4a", "#2f6f8c"][k], 3, 2); },
  waterwall(p) { SPECIAL.tower(p, { color: "#3f4f5f", height: 46, crown: "beacon", glass: "#8fb4c8" }); const q = (a, b, z) => p.px(a, b, z); p.poly([q(0.08, 0.78, 0), q(0.26, 0.78, 0), q(0.26, 0.78, 6), q(0.08, 0.78, 6)], "#9fd0e4"); },
  shipyard(p) { SPECIAL.port(p); p.box(0.36, 0.7, 0.4, 0.16, 4, "#6f7780"); },
  mill(p) { p.ground("#9d9a8c"); p.box(0.12, 0.16, 0.56, 0.4, 7, "#6f7378", "#55585c"); for (const u of [0.2, 0.36, 0.52]) { p.box(u, 0.24, 0.05, 0.05, 16, "#55585c"); smoke(p, u + 0.02, 0.26, 16); } p.dot(0.7, 0.42, 3, "#ff9a2e", 3, 2); },
  cotton(p) { p.ground("#9d9a8c"); p.box(0.14, 0.2, 0.5, 0.36, 5, "#9c7a4e", "#5c4630"); for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) p.box(0.62 + b * 0.14, 0.5 + a * 0.13, 0.1, 0.09, 2, "#f4f0e0"); },
};

export function sprite(kind, a = 0, b = 0, c = 0, d = 0) {
  const key = `${kind}|${a}|${b}|${c}|${d}`;
  let s = cache.get(key);
  if (s) return s;
  if (kind === "terrain") s = terrainSprite(a, b);
  else if (kind === "building") s = buildingSprite(a, b, c, d & 3, d & 4);
  else {
    const p = new Pen(), f = SPECIAL[kind] || SPECIAL.hall;
    f(p, a || {});
    s = p.cv;
  }
  cache.set(key, s);
  return s;
}

export function specialSprite(kind, opts) {
  const key = `sp|${kind}|${JSON.stringify(opts || {})}`;
  let s = cache.get(key);
  if (!s) { const p = new Pen(); (SPECIAL[kind] || SPECIAL.hall)(p, opts || {}); s = p.cv; cache.set(key, s); }
  return s;
}

export const SPECIAL_KINDS = Object.keys(SPECIAL);
export function eraStyle(usa, year) { let st = 0; for (const e of usa.eras) if (year >= e.from) st = e.style; return st; }

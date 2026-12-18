// Pixel sprites, drawn in code. One tile is a 32x16 diamond; a sprite is 32 wide and up to
// TOP pixels taller than the diamond. Those are layout units: the bitmap is ART times finer,
// so draw a sprite at TW x (TH + TOP). Everything is built from shaded boxes in tile space.

export const TW = 32, TH = 16, TOP = 60;
// bitmap pixels per layout unit; the view raises it as you zoom in, so close up stays sharp
export let ART = 2;
export function setArt(k) { if (k !== ART) { ART = k; cache.clear(); } }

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
    const w = TW * ART, h = (TH + TOP) * ART;
    this.cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
    this.g = this.cv.getContext("2d");
    this.g.scale(ART, ART);
  }
  px(u, v, z = 0) { return [16 + (u - v) * 16, TOP + (u + v) * 8 - z]; }
  poly(pts, fill) {
    const g = this.g;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fillStyle = fill; g.fill();
  }
  line(pts, col, width = 0.5) {
    const g = this.g;
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = col; g.lineWidth = width; g.stroke();
  }
  // a box standing z pixels up: back corner (u, v), size w x d in tile units, h pixels tall
  box(u, v, w, d, h, col, roof, z = 0) {
    const p = (a, b, zz) => this.px(a, b, z + zz), top = roof || shade(col, 1.14);
    this.poly([p(u, v + d, 0), p(u + w, v + d, 0), p(u + w, v + d, h), p(u, v + d, h)], shade(col, 0.66));
    this.poly([p(u + w, v, 0), p(u + w, v + d, 0), p(u + w, v + d, h), p(u + w, v, h)], shade(col, 0.95));
    this.poly([p(u, v, h), p(u + w, v, h), p(u + w, v + d, h), p(u, v + d, h)], top);
    // a lit rim round the roof and a dark corner and footing, so neighbours read as separate buildings
    this.line([p(u, v + d, h), p(u + w, v + d, h), p(u + w, v, h)], shade(top, 1.25));
    this.line([p(u, v + d, h), p(u, v + d, 0), p(u + w, v + d, 0), p(u + w, v, 0), p(u + w, v, h)], "rgba(20,16,24,.45)");
    this.line([p(u + w, v + d, 0), p(u + w, v + d, h)], shade(col, 1.2), 0.4);
  }
  // rows of windows on both visible faces; a few catch the light, a few are dark
  windows(u, v, w, d, h, col, step = 3, from = 2, z0 = 0) {
    const faces = [[(t, z) => this.px(u + w * t, v + d, z0 + z), w, shade(col, 0.82)], [(t, z) => this.px(u + w, v + d * (1 - t), z0 + z), d, col]];
    const tall = Math.max(1, step * 0.55);
    faces.forEach(([p, len, c], f) => {
      const n = Math.max(1, Math.round((len * 16) / 2.4));
      for (let z = from, row = 0; z + tall < h - 0.5; z += step, row++) for (let k = 0; k < n; k++) {
        const t0 = (k + 0.22) / n, t1 = (k + 0.78) / n, q = (row * 7 + k * 5 + f * 3) % 11;
        this.poly([p(t0, z), p(t1, z), p(t1, z + tall), p(t0, z + tall)], q === 0 ? shade(c, 1.45) : q === 4 || q === 7 ? shade(c, 0.7) : c);
      }
    });
  }
  // horizontal floor lines (ribbon glass and masonry cornices)
  bands(u, v, w, d, h, col, step = 3, from = 2, z0 = 0) {
    for (let z = from; z < h; z += step) this.line([this.px(u, v + d, z0 + z), this.px(u + w, v + d, z0 + z), this.px(u + w, v, z0 + z)], col, 0.6);
  }
  gable(u, v, w, d, h, wall, roof, rise = 3.5) {
    this.box(u, v, w, d, h, wall, roof);
    const p = (a, b, z) => this.px(a, b, z);
    const back = p(u + w / 2, v, h + rise), front = p(u + w / 2, v + d, h + rise);
    this.poly([p(u, v, h), back, front, p(u, v + d, h)], shade(roof, 1.22));
    this.poly([p(u, v + d, h), front, p(u + w, v + d, h)], shade(wall, 0.7));
    this.poly([p(u + w, v, h), back, front, p(u + w, v + d, h)], shade(roof, 0.86));
    this.line([back, front], shade(roof, 1.45));
    this.line([p(u, v + d, h), front, p(u + w, v + d, h)], shade(roof, 0.55));
  }
  // flat-topped pyramid roof or spire
  hip(u, v, w, d, z, rise, col) {
    const p = (a, b, zz) => this.px(a, b, zz), apex = p(u + w / 2, v + d / 2, z + rise);
    this.poly([p(u, v, z), apex, p(u, v + d, z)], shade(col, 1.2));
    this.poly([p(u, v + d, z), apex, p(u + w, v + d, z)], shade(col, 0.7));
    this.poly([p(u + w, v, z), apex, p(u + w, v + d, z)], shade(col, 0.98));
  }
  shadow(u, v, w, d, h) {
    const k = Math.min(0.2, h * 0.008);
    this.poly([this.px(u, v + d), this.px(u + w, v + d), this.px(u + w - k, v + d + k), this.px(u - k, v + d + k)], "rgba(10,14,30,.28)");
  }
  tree(u, v, col = "#2f6b33", s = 1) {
    const [x, y] = this.px(u, v), g = this.g;
    const disc = (cx, cy, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
    disc(x - 1.2 * s, y + 0.2, 2.4 * s, 1.1 * s, "rgba(10,20,20,.3)");
    g.fillStyle = "#4a3320"; g.fillRect(x - 0.5, y - 2.5 * s, 1, 2.5 * s);
    disc(x, y - 4 * s, 2.4 * s, 2.3 * s, shade(col, 0.68));
    disc(x + 0.4 * s, y - 4.6 * s, 1.8 * s, 1.7 * s, col);
    disc(x + 0.8 * s, y - 5.2 * s, 0.9 * s, 0.8 * s, shade(col, 1.35));
  }
  pine(u, v, col = "#245a37", s = 1) {
    const [x, y] = this.px(u, v), g = this.g;
    g.fillStyle = "rgba(10,20,20,.3)"; g.beginPath(); g.ellipse(x - s, y + 0.2, 2 * s, s, 0, 0, Math.PI * 2); g.fill();
    for (let k = 0; k < 3; k++) {
      const by = y - 1.5 - k * 2 * s, hw = (2.6 - k * 0.6) * s;
      this.poly([[x - hw, by], [x, by - 3.2 * s], [x, by + 0.6]], shade(col, 0.75));
      this.poly([[x + hw, by], [x, by - 3.2 * s], [x, by + 0.6]], shade(col, 1.12));
    }
  }
  dot(u, v, z, col, w = 1, h = 1) { const [x, y] = this.px(u, v, z); this.g.fillStyle = col; this.g.fillRect(Math.round(x * ART) / ART, Math.round(y * ART) / ART, w, h); }
  ground(col) { this.patch(-0.015, -0.015, 1.03, 1.03, col); } // a hair over, so tiles leave no seam
  patch(u, v, w, d, col) { const p = (a, b) => this.px(a, b); this.poly([p(u, v), p(u + w, v), p(u + w, v + d), p(u, v + d)], col); }
  // grain: speckle the diamond with a few shades
  grain(r, cols, count, w = 0.5, h = 0.5) { for (let k = 0; k < count; k++) this.dot(0.03 + r() * 0.94, 0.03 + r() * 0.94, 0, cols[k % cols.length], w, h); }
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
  prairie: ["#739b45", "#769e47", "#709843", "#79a049"],
  woods: ["#4f7f3a", "#52823c", "#4c7c38", "#55853e"],
  marsh: ["#647f55", "#678258", "#617c52", "#6a855a"],
  plat: ["#97965f", "#9a9962", "#94935c", "#9d9b64"],
  water: ["#245f96", "#266299", "#235d93", "#28649b"],
  stream: "#3b86bd",
};

function terrainSprite(kind, variant) {
  const p = new Pen(), base = TERRAIN[kind][variant & 3], r = rnd(variant * 37 + kind.length * 11 + 1);
  p.ground(base);
  if (kind === "water") {
    p.grain(r, [shade(base, 1.08), shade(base, 0.92)], 60, 1.5, 0.5);
    for (let k = 0; k < 3; k++) { const u = 0.2 + r() * 0.6, v = 0.2 + r() * 0.6; p.dot(u, v, 0, "#5b9bd0", 3, 0.5); p.dot(u + 0.04, v - 0.04, 0.6, "#a9d0ee", 1.5, 0.5); }
    return p.cv;
  }
  p.grain(r, [shade(base, 1.13), shade(base, 0.87), shade(base, 1.06), shade(base, 0.94)], 130, 1, 0.5);
  if (kind === "prairie") for (let k = 0; k < 6; k++) { const u = 0.1 + r() * 0.8, v = 0.1 + r() * 0.8; p.dot(u, v, 1, "#98b95c", 0.5, 1.5); p.dot(u + 0.03, v - 0.01, 0.8, "#5c8636", 0.5, 1.2); if (variant > 1 && k < 2) p.dot(u, v + 0.05, 0.5, k ? "#e6d46a" : "#d9d9c8", 0.5, 0.5); }
  if (kind === "woods") {
    const spots = [[0.24, 0.24], [0.7, 0.22], [0.47, 0.47], [0.22, 0.7], [0.75, 0.55], [0.55, 0.8]];
    spots.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
    for (const [u, v] of spots) if (r() < 0.9) { const uu = u + (r() - 0.5) * 0.14, vv = v + (r() - 0.5) * 0.14, c = ["#34783a", "#3d8340", "#2c6a34", "#478a3c"][Math.floor(r() * 4)]; if (r() < 0.3) p.pine(uu, vv, shade(c, 0.85)); else p.tree(uu, vv, c, 0.95 + r() * 0.35); }
  }
  if (kind === "marsh") { for (let k = 0; k < 7; k++) p.patch(0.08 + r() * 0.72, 0.08 + r() * 0.72, 0.12, 0.07, "#3f7ea6"); for (let k = 0; k < 14; k++) { const u = 0.1 + r() * 0.8, v = 0.1 + r() * 0.8; p.dot(u, v, 1.6, k % 3 ? "#a7b06c" : "#7a5a32", 0.5, 2); } }
  if (kind === "plat") { // graded lots, surveyor's strings and stakes
    for (let k = 1; k < 4; k++) { p.patch(k / 4 - 0.008, 0.05, 0.016, 0.9, "rgba(232,224,184,.4)"); p.patch(0.05, k / 4 - 0.008, 0.9, 0.016, "rgba(232,224,184,.4)"); }
    for (const [u, v] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]]) p.dot(u, v, 1.5, "#f4ead0", 0.5, 2);
    p.patch(0.14 + r() * 0.5, 0.14 + r() * 0.5, 0.2, 0.18, "rgba(150,112,70,.5)");
  }
  return p.cv;
}

// The ground under a developed tile. Roads are painted over it, buildings over those.
function lotSprite(use, lvl, era, variant) {
  const p = new Pen(), r = rnd(use * 131 + lvl * 17 + era * 5 + variant + 3);
  const early = era <= 1;
  let base;
  if (use === 1) base = lvl >= 6 && !early ? "#9b9c94" : early ? "#8e9457" : "#66963f";
  else if (use === 2) base = early ? "#a08d64" : lvl >= 3 ? "#a7a59c" : "#98968c";
  else base = early ? "#927c55" : "#85807a";
  p.ground(base);
  p.grain(r, [shade(base, 1.1), shade(base, 0.9)], 90, 1, 0.5);
  if (use === 1) { if (!early) for (let k = 0; k < 2; k++) p.patch(0.06 + r() * 0.6, 0.08 + r() * 0.8, 0.28, 0.035, "#b9b6aa"); }
  else if (use === 2 && !early) { for (let k = 1; k < 5; k++) p.patch(k / 5, 0.03, 0.008, 0.94, "rgba(60,60,60,.18)"); p.line([p.px(0.02, 0.98), p.px(0.98, 0.98), p.px(0.98, 0.02)], "#c9c6ba", 0.8); }
  else if (use === 3) for (let k = 0; k < 4; k++) p.patch(0.06 + r() * 0.75, 0.06 + r() * 0.75, 0.14, 0.12, "rgba(60,45,30,.3)");
  return p.cv;
}

const FLAT_ROOF = ["#8d8a84", "#6f6b68", "#a9a498", "#5d5f66", "#7d5548"];

// a flat roof's clutter: parapet, plant room, air handlers, a water tank or a mast
function rooftop(p, u, v, w, d, h, r, era) {
  const q = (a, b) => p.px(a, b, h);
  p.poly([q(u + 0.03, v + 0.03), q(u + w - 0.03, v + 0.03), q(u + w - 0.03, v + d - 0.03), q(u + 0.03, v + d - 0.03)], FLAT_ROOF[Math.floor(r() * FLAT_ROOF.length)]);
  const k = r();
  if (era >= 4) { p.box(u + w * 0.2, v + d * 0.2, w * 0.28, d * 0.22, 1.6, "#c9ccd0", null, h); if (k < 0.5) p.box(u + w * 0.55, v + d * 0.55, w * 0.22, d * 0.2, 1.2, "#aeb2b8", null, h); }
  if (k > 0.72 && era >= 2 && era <= 4) { // wooden water tank on legs
    p.box(u + w * 0.55, v + d * 0.25, w * 0.04, d * 0.04, 2, "#4a3a2a", null, h);
    p.box(u + w * 0.48, v + d * 0.18, w * 0.24, d * 0.24, 3, "#8a6038", null, h + 2);
    p.hip(u + w * 0.48, v + d * 0.18, w * 0.24, d * 0.24, h + 5, 2, "#5a4434");
  } else if (k < 0.22 && era >= 4 && h > 18) { p.box(u + w * 0.45, v + d * 0.45, 0.015, 0.015, 7, "#d8d8d8", null, h); p.dot(u + w * 0.46, v + d * 0.46, h + 8, "#ff5a4a", 1, 1); }
}

function block(p, u, v, w, d, h, wall, glass, r, era, step = 3) {
  p.shadow(u, v, w, d, h);
  p.box(u, v, w, d, h, wall);
  p.windows(u, v, w, d, h, glass, step);
  if (era <= 3 && h > 6) p.bands(u, v, w, d, h + 1, shade(wall, 1.3), h, h - 1.2);
  rooftop(p, u, v, w, d, h, r, era);
}

function tower(p, u, v, w, h, wall, E, r, era, blight) {
  const glass = blight ? "#26242a" : E.glass;
  p.shadow(u, v, w, w, h);
  if (era >= 5 && r() < 0.65) { // curtain wall: glass all over, with a sheen down one face
    const body = blight ? "#44505a" : ["#4f8cab", "#3d6f8e", "#6aa3a0", "#8a6650", "#3c4c60", "#7f9fc0"][Math.floor(r() * 6)];
    p.box(u, v, w, w, h, body);
    p.bands(u, v, w, w, h, shade(body, 1.4), 3, 3);
    p.poly([p.px(u + w, v + w * 0.55, 0), p.px(u + w, v + w * 0.3, 0), p.px(u + w, v + w * 0.3, h), p.px(u + w, v + w * 0.55, h)], "rgba(220,240,255,.28)");
    const k = r();
    if (k < 0.33) { p.box(u + w * 0.15, v + w * 0.15, w * 0.7, w * 0.7, 3, body, null, h); p.box(u + w * 0.3, v + w * 0.3, w * 0.4, w * 0.4, 3, body, null, h + 3); }
    else if (k < 0.5) p.hip(u, v, w, w, h, 6, shade(body, 1.2));
    else rooftop(p, u, v, w, w, h, r, era);
  } else if (era >= 3 && h > 14 && r() < 0.6) { // setbacks, stone piers and a crown
    const h1 = Math.round(h * 0.58), h2 = Math.round(h * 0.28), h3 = h - h1 - h2;
    p.box(u, v, w, w, h1, wall); p.windows(u, v, w, w, h1, glass);
    p.box(u + w * 0.14, v + w * 0.14, w * 0.72, w * 0.72, h2, wall, null, h1); p.windows(u + w * 0.14, v + w * 0.14, w * 0.72, w * 0.72, h2, glass, 3, 1, h1);
    p.box(u + w * 0.28, v + w * 0.28, w * 0.44, w * 0.44, h3, wall, null, h1 + h2); p.windows(u + w * 0.28, v + w * 0.28, w * 0.44, w * 0.44, h3, glass, 3, 1, h1 + h2);
    p.hip(u + w * 0.28, v + w * 0.28, w * 0.44, w * 0.44, h, 4, r() < 0.5 ? "#5f9a86" : shade(wall, 0.9));
  } else block(p, u, v, w, w, h, wall, glass, r, era, era >= 4 ? 2.5 : 3);
}

function house(p, u, v, w, h, E, r, era, col) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const wall = col(pick(E.wall)), roof = col(pick(E.roof));
  p.shadow(u, v, w, w * 0.9, h + 2);
  p.gable(u, v, w, w * 0.9, h, wall, roof);
  const face = (t, z) => p.px(u + w * t, v + w * 0.9, z);
  p.poly([face(0.16, 0), face(0.36, 0), face(0.36, 2.4), face(0.16, 2.4)], "#4a2f22"); // door
  p.poly([face(0.56, 1), face(0.82, 1), face(0.82, 2.4), face(0.56, 2.4)], "#bfe0ee"); // window
  p.poly([p.px(u + w, v + w * 0.6, 1), p.px(u + w, v + w * 0.3, 1), p.px(u + w, v + w * 0.3, 2.4), p.px(u + w, v + w * 0.6, 2.4)], "#35506a");
  if (r() < 0.4) p.box(u + w * 0.62, v + w * 0.2, 0.035, 0.035, 3.5, "#8a4a3a", null, h + 0.5); // chimney
}

// Where buildings stand on a tile: the four corners when a road crosses it, else a 2 x 2 block.
function corners(road) {
  const s = road ? 0.33 : 0.43, a = 0.03, b = 1 - 0.03 - s;
  return { s, at: [[a, a], [b, a], [a, b], [b, b]] }; // back, right, left, front: painting order
}

function buildingSprite(use, lvl, era, variant, blight, road = false) {
  const p = new Pen(), r = rnd(use * 4001 + lvl * 307 + era * 41 + variant + 1), E = ERA[era];
  const pick = (a) => a[Math.floor(r() * a.length)];
  const col = (c) => (blight ? shade(c, 0.68) : c);
  const { s, at } = corners(road);
  const green = () => pick(["#3a7f3c", "#4a8c3a", "#2f6e38"]);
  const garden = (u, v) => { if (r() < 0.7) p.tree(u + s * (0.25 + r() * 0.5), v + s * (0.25 + r() * 0.5), green()); if (r() < 0.45) p.tree(u + s * r(), v + s * r(), green(), 0.7); };
  if (use === 1) {
    if (lvl <= 4) {
      const filled = [0, 1 + (variant & 1), 2 + (variant & 1), 3 + (variant & 1), 4][lvl];
      const order = [0, 1, 2, 3].sort(() => r() - 0.5).slice(0, filled);
      at.forEach(([u, v], k) => {
        if (!order.includes(k)) return garden(u, v);
        const w = s * (lvl === 4 ? 0.82 : 0.6 + r() * 0.12), h = lvl >= 3 && r() < 0.5 ? 6 : 3.6;
        house(p, u + (s - w) * r(), v + (s - w) * r(), w, h, E, r, era, col);
        if (era >= 2 && r() < 0.5) p.tree(u + s * 0.92, v + s * 0.92, green(), 0.75);
      });
    } else if (lvl === 5) {
      at.forEach(([u, v]) => {
        if (r() < 0.18) return garden(u, v);
        const h = 6 + Math.floor(r() * 5), wall = col(pick(era >= 5 ? E.tower : E.wall));
        block(p, u, v, s * 0.94, s * 0.94, h, wall, blight ? "#222" : E.glass, r, era);
      });
    } else {
      at.forEach(([u, v], k) => {
        if (k === 3 && r() < 0.6) return garden(u, v);
        tower(p, u, v, s * 0.92, k === 0 ? 24 + Math.floor(r() * 12) : 9 + Math.floor(r() * 11), col(pick(era >= 5 ? E.tower : E.wall)), E, r, era, blight);
      });
    }
  } else if (use === 2) {
    if (lvl <= 2) {
      at.forEach(([u, v], k) => {
        if (lvl === 1 && k !== (variant & 3) && r() < 0.6) return;
        const w = s * 0.9, d = s * 0.8, h = 4.5 + Math.floor(r() * 3) + (lvl - 1) * 2, wall = col(pick(E.wall));
        p.shadow(u, v, w, d, h); p.box(u, v, w, d, h, wall);
        rooftop(p, u, v, w, d, h, r, era);
        const awn = col(pick(["#c8443a", "#2f7f6a", "#d99a2e", "#3a62a8", "#8a4a7a"]));
        const f = (t, z, out = 0) => p.px(u + w * t, v + d + out, z);
        p.poly([f(0.08, 0.3), f(0.92, 0.3), f(0.92, 2.6), f(0.08, 2.6)], blight ? "#2a2628" : "#cfe6ee");
        p.poly([f(0.02, 3.8), f(0.98, 3.8), f(0.98, 2.4, 0.05), f(0.02, 2.4, 0.05)], awn);
        if (h > 6) p.windows(u, v, w, d, h, E.glass, 3, 5);
      });
    } else if (lvl <= 4) {
      at.forEach(([u, v], k) => {
        if (k === 3 && r() < 0.35) return;
        const h = lvl === 3 ? 6 + Math.floor(r() * 7) : 9 + Math.floor(r() * 12);
        if (lvl === 4 && k === 0) tower(p, u, v, s * 0.95, h + 8, col(pick(E.tower)), E, r, era, blight);
        else block(p, u, v, s * 0.95, s * 0.95, h, col(pick(k % 2 ? E.wall : E.tower)), blight ? "#222" : E.glass, r, era);
      });
    } else {
      const top = lvl === 5 ? 30 : 42;
      at.forEach(([u, v], k) => {
        const main = k === (variant & 1 ? 1 : 0);
        const h = main ? top + Math.floor(r() * 12) : k === 3 ? 7 + Math.floor(r() * 8) : 16 + Math.floor(r() * (lvl === 5 ? 14 : 22));
        const wall = col(pick(E.tower));
        if (k === 3 && !main) block(p, u, v, s * 0.95, s * 0.95, h, wall, blight ? "#222" : E.glass, r, era);
        else tower(p, u, v, main && !road ? s * 1.05 : s * 0.95, h, wall, E, r, era, blight);
      });
    }
  } else if (use === 3) {
    const wall = col(era <= 1 ? "#8c6e4a" : era <= 3 ? "#9c5a44" : pick(["#b9b6ae", "#8fa0ac", "#c2a878"]));
    const roof = col(era <= 1 ? "#5c4630" : "#6f7378");
    const shed = (u, v, w, d, h) => { // saw-tooth factory roof
      p.shadow(u, v, w, d, h + 2); p.box(u, v, w, d, h, wall, roof);
      p.windows(u, v, w, d, h, blight ? "#222" : "#d9c98a", 3, 1.5);
      if (era >= 1) for (let k = 0; k < 3; k++) { const a = u + (w * k) / 3, q = (x, y, z) => p.px(x, y, z); p.poly([q(a, v, h), q(a, v + d, h), q(a + w * 0.08, v + d, h + 2.6), q(a + w * 0.08, v, h + 2.6)], "#a9cbd8"); p.poly([q(a + w * 0.08, v, h + 2.6), q(a + w * 0.08, v + d, h + 2.6), q(a + w / 3, v + d, h), q(a + w / 3, v, h)], shade(roof, 1.15)); }
    };
    const stack = (u, v, h) => { const c = col(era >= 4 ? "#c9c6c0" : "#8a4a38"); p.box(u, v, 0.06, 0.06, h, c); p.box(u - 0.005, v - 0.005, 0.07, 0.07, 1.5, col("#b8362e"), null, h - 4); if (!blight) smoke(p, u + 0.03, v + 0.03, h); };
    const crates = (u, v) => { for (let k = 0; k < 5; k++) p.box(u + r() * s * 0.7, v + r() * s * 0.7, 0.09, 0.07, 1.5 + r() * 2, col(pick(era >= 4 ? ["#b8362e", "#2f6f8c", "#d9902e", "#3f8a4a"] : ["#9c7a4e", "#7d5f3c"]))); };
    const [A, B, C, D] = at;
    if (lvl === 1) { shed(...A, s, s * 0.8, 4); crates(...B); shed(...D, s * 0.8, s * 0.7, 3); }
    else if (lvl === 2) { shed(...A, s, s, 5); stack(B[0] + 0.1, B[1] + 0.1, 12); shed(...C, s * 0.9, s * 0.8, 4); crates(...D); }
    else if (era >= 3 && variant & 1) { // tank farm and cracking towers
      for (const [u, v] of [A, C]) tank(p, u + 0.04, v + 0.04, s * 0.8, 5, col("#dcdcd4"));
      for (let k = 0; k < 3; k++) p.box(B[0] + k * 0.09, B[1] + k * 0.05, 0.055, 0.055, 15 + k * 5, col("#9aa0a6"));
      p.dot(B[0] + 0.2, B[1] + 0.12, 28, "#ff9a2e", 1.5, 2.5); p.dot(B[0] + 0.21, B[1] + 0.13, 29, "#ffe070", 1, 1);
      shed(...D, s, s, 4);
    } else { shed(...A, s, s, 7); stack(B[0] + 0.08, B[1] + 0.08, 16); stack(B[0] + 0.22, B[1] + 0.16, 13); shed(...C, s, s, 5); shed(...D, s, s * 0.9, 4); }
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

// Real towers that share a tile. Each is { h, style, color }, at most four, listed back to front.
function towerSprite(list, road) {
  const p = new Pen(), { s, at } = corners(road), r = rnd(list.length * 97 + Math.round(list[0].h));
  list.forEach(({ slot, h, style, color }) => {
    const [u, v] = at[slot], w = s * 0.96;
    p.shadow(u, v, w, w, h);
    p.box(u, v, w, w, h, color);
    if (style === "glass" || style === "crown") {
      p.bands(u, v, w, w, h, shade(color, 1.45), 3, 3);
      p.poly([p.px(u + w, v + w * 0.6, 0), p.px(u + w, v + w * 0.32, 0), p.px(u + w, v + w * 0.32, h), p.px(u + w, v + w * 0.6, h)], "rgba(225,242,255,.25)");
    } else p.windows(u, v, w, w, h, style === "stone" ? "#4a5868" : "#2c3a4c", style === "stone" ? 3 : 2.5);
    if (style === "crown") { p.box(u + w * 0.14, v + w * 0.14, w * 0.72, w * 0.72, 3, color, null, h); p.hip(u + w * 0.14, v + w * 0.14, w * 0.72, w * 0.72, h + 3, 4, shade(color, 1.15)); }
    else rooftop(p, u, v, w, w, h, r, 5);
  });
  return p.cv;
}

export function towersSprite(list, road) {
  const key = `tw|${road ? 1 : 0}|${JSON.stringify(list)}`;
  let s = cache.get(key);
  if (!s) { s = towerSprite(list, road); cache.set(key, s); }
  return s;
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
  refinery(p) { p.ground("#8a8678"); const c = buildingSprite(3, 3, 4, 1, false); p.g.drawImage(c, 0, 0, TW, TH + TOP); },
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
  else if (kind === "lot") s = lotSprite(a, b, c, d);
  else if (kind === "building") s = buildingSprite(a, b, c, d & 7, d & 8, !!(d & 16)); // variant | 8 run down | 16 road through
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

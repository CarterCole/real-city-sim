// Small shared helpers. No DOM here: the simulation also runs under node.

export function rng32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(a, b) {
  let k = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) >>> 0;
  k = Math.imul(k ^ (k >>> 13), 1274126177) >>> 0;
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}

// Piecewise-linear lookup in [[x, y], ...] sorted by x; flat beyond the ends.
export function lerpSeries(pts, x) {
  if (!pts || !pts.length) return 0;
  if (x <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (x >= last[0]) return last[1];
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] <= x) lo = mid; else hi = mid;
  }
  const [x0, y0] = pts[lo], [x1, y1] = pts[hi];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

// Same, interpolating in log space (for populations and prices).
export function logSeries(pts, x) {
  if (!pts || !pts.length) return 0;
  if (x <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (x >= last[0]) return last[1];
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid][0] <= x) lo = mid; else hi = mid;
  }
  const [x0, y0] = pts[lo], [x1, y1] = pts[hi];
  const a = Math.log(Math.max(1, y0)), b = Math.log(Math.max(1, y1));
  return Math.exp(a + ((b - a) * (x - x0)) / (x1 - x0));
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function money(v) {
  const s = v < 0 ? "-" : "";
  const a = Math.abs(v);
  if (a >= 1e12) return `${s}$${(a / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(a >= 1e10 ? 1 : 2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e4) return `${s}$${Math.round(a / 1e3)}k`;
  return `${s}$${Math.round(a).toLocaleString("en-US")}`;
}

export function num(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + "M";
  if (a >= 1e4) return Math.round(v / 1e3) + "k";
  return Math.round(v).toLocaleString("en-US");
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Typed arrays <-> base64, for saves.
export function b64(arr) {
  const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

export function unb64(str, Type) {
  const s = atob(str);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return new Type(u8.buffer);
}

// Min-heap over (cost, node) pairs, for the travel-time search.
export class Heap {
  constructor(cap) { this.c = new Float32Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  push(cost, val) {
    if (this.n >= this.c.length) {
      const c = new Float32Array(this.n * 2), v = new Int32Array(this.n * 2);
      c.set(this.c); v.set(this.v); this.c = c; this.v = v;
    }
    let i = this.n++;
    const { c, v } = this;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (c[p] <= cost) break;
      c[i] = c[p]; v[i] = v[p]; i = p;
    }
    c[i] = cost; v[i] = val;
  }
  pop() {
    const { c, v } = this;
    const top = v[0];
    this.topCost = c[0];
    const n = --this.n;
    if (n > 0) {
      const cost = c[n], val = v[n];
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= n) break;
        if (k + 1 < n && c[k + 1] < c[k]) k++;
        if (c[k] >= cost) break;
        c[i] = c[k]; v[i] = v[k]; i = k;
      }
      c[i] = cost; v[i] = val;
    }
    return top;
  }
}

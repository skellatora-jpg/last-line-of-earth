// Pixel-art texture set, generated procedurally in a "hand-pixelled" style:
// limited hue-shifted ramps, bevels (light top-left / dark bottom-right), ordered-dither clusters,
// cracks, rivets, stains. Nearest-neighbour magnification keeps texels crisp next to the sprite art.
import { THREE } from './core.js';

const CACHE = {};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.47);

// deterministic RNG per texture so tiles look the same every run
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// hue-shifted ramp: n shades from dark (cool/purple) to light (warm)
export function ramp(hex, n = 6, spread = 0.9) {
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace); const out = []; const o = {};
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5; // -0.5 .. 0.5
    const h = (hsl.h - t * 0.08 + 1) % 1, s = Math.min(1, hsl.s * (1 + Math.abs(t) * 0.3)), l = Math.max(0.03, Math.min(0.97, hsl.l + t * spread * 0.62));
    new THREE.Color().setHSL(h, s, l, THREE.SRGBColorSpace).getRGB(o, THREE.SRGBColorSpace); out.push([o.r * 255 | 0, o.g * 255 | 0, o.b * 255 | 0]);
  }
  return out;
}

class Pix {
  constructor(w, h, seed) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); this.r = rng(seed); }
  set(x, y, c, a = 255) { x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h; const i = (y * this.w + x) * 4; this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = a; }
  get(x, y) { x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h; const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  // value-noise clusters quantized onto a ramp with ordered dither -> chunky pixel-art texture
  cluster(x0, y0, w, h, R, lo, hi, scale = 6, amp = 1.1) {
    const g = {}; const cell = (i, j) => { const k = i + ',' + j; return g[k] ?? (g[k] = this.r()); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = x / scale, fy = y / scale, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const v = (cell(ix, iy) * (1 - sx) + cell(ix + 1, iy) * sx) * (1 - sy) + (cell(ix, iy + 1) * (1 - sx) + cell(ix + 1, iy + 1) * sx) * sy;
      const t = (v - 0.5) * amp + 0.5 + BAYER[(y & 3) * 4 + (x & 3)] * 0.35;
      const k = Math.max(lo, Math.min(hi, Math.round(lo + t * (hi - lo))));
      this.set(x0 + x, y0 + y, R[k]);
    }
  }
  bevel(x, y, w, h, R, hiK, loK) { for (let i = 0; i < w; i++) { this.set(x + i, y, R[hiK]); this.set(x + i, y + h - 1, R[loK]); } for (let j = 0; j < h; j++) { this.set(x, y + j, R[hiK]); this.set(x + w - 1, y + j, R[loK]); } }
  speck(x0, y0, w, h, n, c) { for (let i = 0; i < n; i++) this.set(x0 + (this.r() * w | 0), y0 + (this.r() * h | 0), c); }
  crack(x, y, len, dark, light, dir = 1) {
    for (let i = 0; i < len; i++) { this.set(x, y, dark); this.set(x + 1, y, light); y += 1; if (this.r() < 0.45) x += this.r() < 0.5 ? -1 : 1; if (this.r() < 0.12 && dir) this.crack(x, y, len - i >> 1, dark, light, 0); }
  }
  rivet(x, y, R, k) { this.set(x, y, R[Math.min(R.length - 1, k + 2)]); this.set(x + 1, y, R[k]); this.set(x, y + 1, R[k]); this.set(x + 1, y + 1, R[Math.max(0, k - 2)]); }
  stain(x0, y0, len, R, k) { for (let j = 0; j < len; j++) if (this.r() < 0.8 - j / len * 0.6) { const c = this.get(x0, y0 + j); this.set(x0, y0 + j, [c[0] * 0.82, c[1] * 0.8, c[2] * 0.85]); } }
  texture(repeat = true) {
    const cv = document.createElement('canvas'); cv.width = this.w; cv.height = this.h;
    cv.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.anisotropy = 4;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
}
const make = (key, w, h, fn) => CACHE[key] || (CACHE[key] = (() => { const p = new Pix(w, h, hash(key)); fn(p); return p.texture(); })());

// ---------- walls ----------
export const pxBrick = (hex = '#a0402e', mortar = '#4a3a34') => make('brick' + hex, 128, 128, p => {
  const R = ramp(hex, 7), M = ramp(mortar, 4); p.cluster(0, 0, 128, 128, M, 0, 2, 3);
  for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) { // chunky blocks: 32x16 texels
    const off = r % 2 ? 16 : 0, x = c * 32 + off + 1, y = r * 16 + 1, w = 30, h = 14;
    const base = 2 + (p.r() * 3 | 0) - (p.r() < 0.08 ? 1 : 0);
    p.cluster(x, y, w, h, R, Math.max(0, base - 1), Math.min(6, base + 1), 4, 1.4);
    p.rect(x + 1, y + h - 2, w - 2, 1, R[Math.max(0, base - 1)]); p.rect(x + 1, y + 1, w - 2, 1, R[Math.min(6, base + 1)]);
    p.bevel(x, y, w, h, R, Math.min(6, base + 2), Math.max(0, base - 2));
    if (p.r() < 0.3) { const cx = x + 2 + (p.r() * 24 | 0); p.set(cx, y, M[0]); p.set(cx + 1, y, M[0]); p.set(cx, y + 1, M[1]); } // chip
    if (p.r() < 0.06) p.rect(x + 1, y + 1, w - 2, h - 2, R[0]); // burnt brick
  }
  for (let i = 0; i < 3; i++) p.crack(p.r() * 128 | 0, p.r() * 100 | 0, 10 + p.r() * 18 | 0, M[0], R[5]);
});

export const pxConcrete = (hex = '#8c8a84') => make('conc' + hex, 128, 128, p => {
  const R = ramp(hex, 7, 0.7); p.cluster(0, 0, 128, 128, R, 2, 4, 7);
  for (let by = 0; by < 128; by += 32) for (let bx = 0; bx < 128; bx += 64) { const o = (by / 32) % 2 ? 32 : 0; p.bevel(bx + o, by, 64, 32, R, 5, 0); }
  for (let i = 0; i < 9; i++) p.stain(p.r() * 128 | 0, p.r() * 128 | 0, 6 + p.r() * 20 | 0, R, 1);
  for (let i = 0; i < 2; i++) p.crack(p.r() * 128 | 0, p.r() * 128 | 0, 8 + p.r() * 14 | 0, R[0], R[5]);
  p.speck(0, 0, 128, 128, 60, R[1]); p.speck(0, 0, 128, 128, 30, R[6]);
});

export const pxMetal = (tint = [70, 64, 90], hazard = false) => make('metal' + tint + hazard, 128, 128, p => {
  const hex = '#' + tint.map(v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
  const R = ramp(hex, 7, 0.75); p.cluster(0, 0, 128, 128, R, 2, 4, 9, 0.8);
  for (let py = 0; py < 128; py += 64) for (let px = 0; px < 128; px += 64) {
    p.bevel(px, py, 64, 64, R, 6, 0); p.bevel(px + 1, py + 1, 62, 62, R, 5, 1);
    for (const [a, b] of [[4, 4], [58, 4], [4, 58], [58, 58], [31, 4], [31, 58]]) p.rivet(px + a, py + b, R, 3);
    for (let i = 0; i < 4; i++) { let x = px + 8 + (p.r() * 48 | 0), y = py + 8 + (p.r() * 48 | 0); for (let k = 0; k < 5 + p.r() * 6; k++) { p.set(x, y, R[5]); x++; if (p.r() < 0.5) y++; } } // scratches
  }
  if (hazard) for (let y = 112; y < 128; y++) for (let x = 0; x < 128; x++) p.set(x, y, ((x + y) >> 3) % 2 ? [230, 180, 30] : [30, 26, 30]);
  for (let i = 0; i < 5; i++) p.stain(p.r() * 128 | 0, p.r() * 128 | 0, 6 + p.r() * 14 | 0, R, 1);
});

export const pxRock = () => make('rock', 128, 256, p => {
  const bands = ['#c08a5a', '#b07448', '#d0a070', '#9a6440', '#c89462', '#a8704a'].map(h => ramp(h, 6, 0.6));
  let y = 0, bi = 0; const edges = [];
  while (y < 256) { const hgt = 14 + (p.r() * 26 | 0); const R = bands[bi++ % bands.length]; p.cluster(0, y, 128, hgt, R, 1, 4, 5, 1.2); edges.push([y, R]); y += hgt; }
  for (const [ey, R] of edges) { let yy = ey; for (let x = 0; x < 128; x++) { if (p.r() < 0.3) yy += p.r() < 0.5 ? -1 : 1; yy = Math.max(ey - 2, Math.min(ey + 2, yy)); p.set(x, yy, R[0]); p.set(x, yy + 1, R[5]); } }
  for (let i = 0; i < 7; i++) p.crack(p.r() * 128 | 0, p.r() * 230 | 0, 14 + p.r() * 26 | 0, [60, 34, 26], [230, 190, 140]);
  for (let i = 0; i < 40; i++) { const x = p.r() * 126 | 0, yy = p.r() * 254 | 0; p.set(x, yy, [235, 200, 150]); p.set(x + 1, yy + 1, [70, 40, 30]); }
});

// windows facade for city towers / buildings; base = wall colour, night lights some windows
export const pxFacade = (base = '#f4ecd8', night = false, style = 0) => make(`fac${base}${night}${style}`, 128, 128, p => {
  const R = ramp(base, 7, 0.6), G = ramp(night ? '#1a2238' : '#3e6488', 5, 0.7), L = ramp('#ffd070', 5, 0.5);
  p.cluster(0, 0, 128, 128, R, 3, 4, 8, 0.9);
  for (let f = 0; f < 2; f++) {
    const y = f * 64 + 16;
    p.rect(0, f * 64 + 56, 128, 2, R[1]); p.rect(0, f * 64 + 58, 128, 1, R[6]); // floor band
    for (let i = 0; i < 4; i++) {
      const x = i * 32 + 6, w = style === 0 ? 26 : 20, h = style === 2 ? 30 : 24, lit = night && p.r() < 0.45;
      const W = lit ? L : G; p.rect(x - 1, y - 1, w + 2, h + 2, R[0]);
      for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) p.set(x + k, y + j, W[(j < 3 ? 3 : (k + (h - j)) % 11 < 2 ? 4 : 1 + ((j > h * 0.6) | 0))]);
      p.rect(x + (w >> 1), y, 1, h, R[1]); if (style !== 1) p.rect(x, y + (h >> 1), w, 1, R[1]);
      p.rect(x - 2, y + h + 1, w + 4, 2, R[6]); p.rect(x - 2, y + h + 3, w + 4, 1, R[1]); // sill
      if (!night && p.r() < 0.2) p.rect(x + 2, y + 2, w - 4, h - 4, R[0]); // shattered / boarded
    }
  }
  for (let i = 0; i < 8; i++) p.stain(p.r() * 128 | 0, p.r() * 128 | 0, 10 + p.r() * 20 | 0, R, 1);
});

// ---------- floors ----------
export const pxGround = (theme) => make('g_' + theme, 128, 128, p => {
  if (theme === 'wasteland' || theme === 'ruins') {
    const R = ramp(theme === 'ruins' ? '#9a8c78' : '#c49a6a', 7, 0.6); p.cluster(0, 0, 128, 128, R, 2, 4, 6, 1.3);
    for (let i = 0; i < 46; i++) { const x = p.r() * 126 | 0, y = p.r() * 126 | 0, s = 1 + (p.r() * 2 | 0); p.rect(x, y, s + 1, s, R[5]); p.rect(x + 1, y + s, s + 1, 1, R[0]); }
    for (let i = 0; i < 4; i++) p.crack(p.r() * 128 | 0, p.r() * 128 | 0, 8 + p.r() * 16 | 0, R[0], R[5]);
    if (theme === 'ruins') for (let by = 0; by < 128; by += 32) for (let bx = 0; bx < 128; bx += 32) if (p.r() < 0.5) p.bevel(bx, by, 32, 32, R, 5, 0);
  } else if (theme === 'city') {
    const R = ramp('#4a4c54', 6, 0.5); p.cluster(0, 0, 128, 128, R, 1, 3, 3, 1.4); p.speck(0, 0, 128, 128, 120, R[4]);
    for (let i = 0; i < 5; i++) p.crack(p.r() * 128 | 0, p.r() * 128 | 0, 10 + p.r() * 22 | 0, R[0], R[4]);
    for (let i = 0; i < 3; i++) { const cx = p.r() * 128, cy = p.r() * 128, rr = 5 + p.r() * 8; for (let y = -rr; y < rr; y++) for (let x = -rr; x < rr; x++) if (x * x + y * y < rr * rr && p.r() < 0.7) p.set(cx + x | 0, cy + y | 0, R[0]); }
  } else if (theme === 'base') {
    const R = ramp('#7a786e', 6, 0.55); p.cluster(0, 0, 128, 128, R, 2, 3, 6);
    for (let by = 0; by < 128; by += 32) for (let bx = 0; bx < 128; bx += 32) p.bevel(bx, by, 32, 32, R, 4, 0);
    for (let i = 0; i < 10; i++) p.stain(p.r() * 128 | 0, p.r() * 128 | 0, 4 + p.r() * 10 | 0, R, 1);
    for (let x = 0; x < 128; x++) if (((x >> 2) & 1)) p.set(x, 63, [210, 170, 40]);
  } else if (theme === 'harbor') {
    const R = ramp('#5e6066', 6, 0.55); p.cluster(0, 0, 128, 128, R, 1, 3, 5);
    for (let by = 0; by < 128; by += 64) for (let bx = 0; bx < 128; bx += 64) p.bevel(bx, by, 64, 64, R, 4, 0);
    for (let i = 0; i < 6; i++) { const x = p.r() * 120 | 0, y = p.r() * 120 | 0; for (let k = 0; k < 14; k++) p.set(x + (p.r() * 8 | 0), y + (p.r() * 8 | 0), [110, 60, 34]); } // rust
  } else if (theme === 'ship') {
    const R = ramp('#565070', 6, 0.55); p.cluster(0, 0, 128, 128, R, 2, 3, 8, 0.8);
    for (let by = 0; by < 128; by += 64) for (let bx = 0; bx < 128; bx += 64) { p.bevel(bx, by, 64, 64, R, 5, 0); for (const [a, b] of [[4, 4], [58, 4], [4, 58], [58, 58]]) p.rivet(bx + a, by + b, R, 3); }
    for (let x = 0; x < 128; x++) { p.set(x, 0, [170, 90, 255]); p.set(0, x, [170, 90, 255]); p.set(x, 64, [120, 60, 200]); p.set(64, x, [120, 60, 200]); }
  } else {
    const R = ramp('#646464', 6); p.cluster(0, 0, 128, 128, R, 1, 4, 5);
  }
});
export const pxRoad = () => make('road', 128, 128, p => { const R = ramp('#4c4e58', 6, 0.45); p.cluster(0, 0, 128, 128, R, 1, 3, 3, 1.3); p.speck(0, 0, 128, 128, 140, R[4]); for (let i = 0; i < 6; i++) p.crack(p.r() * 128 | 0, p.r() * 128 | 0, 10 + p.r() * 20 | 0, R[0], R[4]); });
export const pxWalk = () => make('walk', 64, 64, p => { const R = ramp('#b0aa9c', 6, 0.5); p.cluster(0, 0, 64, 64, R, 2, 4, 4); for (let by = 0; by < 64; by += 32) for (let bx = 0; bx < 64; bx += 32) p.bevel(bx, by, 32, 32, R, 5, 0); p.speck(0, 0, 64, 64, 20, R[1]); });
export const pxGrass = () => make('grass', 64, 64, p => { const R = ramp('#5c9646', 6, 0.6); p.cluster(0, 0, 64, 64, R, 1, 4, 3, 1.4); for (let i = 0; i < 50; i++) { const x = p.r() * 64 | 0, y = p.r() * 64 | 0; p.set(x, y, R[5]); p.set(x, y + 1, R[3]); } });

// ---------- props ----------
export const pxCrate = () => make('crate', 64, 64, p => {
  const W = ramp('#a07040', 6, 0.6), M = ramp('#6a6a72', 5, 0.6);
  for (let i = 0; i < 4; i++) { p.cluster(0, i * 16, 64, 16, W, 1, 3, 4, 1.2); p.rect(0, i * 16 + 15, 64, 1, W[0]); p.rect(0, i * 16, 64, 1, W[4]); }
  for (let k = 0; k < 64; k++) { const j = k; p.set(k, j, W[5]); p.set(k + 1, j, W[4]); p.set(k + 2, j, W[0]); }
  p.bevel(0, 0, 64, 64, W, 0, 0); p.bevel(1, 1, 62, 62, W, 5, 1);
  for (const [a, b] of [[2, 2], [56, 2], [2, 56], [56, 56]]) { p.rect(a, b, 6, 6, M[2]); p.bevel(a, b, 6, 6, M, 4, 0); p.rivet(a + 2, b + 2, M, 2); }
});
export const pxBarrel = (hex = '#b03a2a') => make('barrel' + hex, 64, 64, p => {
  const R = ramp(hex, 6, 0.6), M = ramp('#58585e', 5);
  for (let x = 0; x < 64; x++) { const t = Math.sin((x / 64) * Math.PI * 2) * 0.5 + 0.5; for (let y = 0; y < 64; y++) p.set(x, y, R[Math.max(0, Math.min(5, Math.round(1 + t * 3.4 + BAYER[(y & 3) * 4 + (x & 3)])))]); }
  for (const y of [6, 30, 56]) { p.rect(0, y, 64, 3, M[2]); p.rect(0, y, 64, 1, M[4]); p.rect(0, y + 2, 64, 1, M[0]); }
  for (let i = 0; i < 6; i++) p.stain(p.r() * 64 | 0, p.r() * 40 | 0, 8 + p.r() * 14 | 0, R, 1);
});
export const pxSandbag = () => make('sandbag', 64, 32, p => {
  const R = ramp('#a89468', 6, 0.6);
  for (let r = 0; r < 2; r++) for (let c = -1; c < 3; c++) { const x = c * 24 + (r ? 12 : 0), y = r * 16; p.cluster(x + 1, y + 1, 22, 14, R, 2, 4, 4); p.bevel(x + 1, y + 1, 22, 14, R, 5, 0); p.set(x + 4, y + 7, R[1]); p.set(x + 18, y + 7, R[1]); }
});

// floor grate (alpha slots so the dark under-floor shows through) and debris/casings decal
// floor decals for hand-dressed areas (alpha cut-outs)
const clearPix = p => { for (let i = 0; i < p.w * p.h; i++) p.d[i * 4 + 3] = 0; };
export const pxStripes = () => make('stripes', 64, 16, p => { // yellow/black hazard edge paint, worn
  const Y = ramp('#e0b020', 4, 0.5), K = ramp('#202024', 3, 0.4);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 64; x++) { const band = ((x + y) >> 3) & 1; p.set(x, y, band ? Y[1 + (p.r() < 0.2 ? 1 : 0)] : K[1]); if (p.r() < 0.06) p.set(x, y, [90, 86, 80]); }
  for (let x = 0; x < 64; x++) { p.set(x, 0, K[0]); p.set(x, 15, K[0]); }
});
export const pxCrackDecal = (seed = 0) => make('crackd' + seed, 64, 64, p => {
  clearPix(p); const D = [24, 20, 18], L = [120, 112, 100];
  for (let k = 0; k < 4; k++) { let x = 32 + (p.r() * 8 - 4 | 0), y = 32 + (p.r() * 8 - 4 | 0); const dx = p.r() * 2 - 1, dy = p.r() * 2 - 1;
    for (let i = 0; i < 26; i++) { p.set(x, y, D); if (p.r() < 0.5) p.set(x + 1, y, L, 160); x += Math.round(dx + p.r() * 1.4 - 0.7); y += Math.round(dy + p.r() * 1.4 - 0.7); if (x < 1 || y < 1 || x > 62 || y > 62) break; } }
  for (let i = 0; i < 18; i++) p.set(26 + (p.r() * 12 | 0), 26 + (p.r() * 12 | 0), D, 200);
});
export const pxOil = () => make('oil', 64, 64, p => { // dark puddle with a rainbow sheen pixel or two
  clearPix(p); const O = ramp('#1a1814', 3, 0.3);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const dx = (x - 32) / 30, dy = (y - 32) / 22, n = Math.sin(x * 0.4) * 0.08 + Math.cos(y * 0.5) * 0.08; const d = dx * dx + dy * dy + n; if (d < 1) p.set(x, y, O[d < 0.5 ? 0 : 1], d > 0.85 ? 150 : 220); }
  for (let i = 0; i < 10; i++) p.set(20 + (p.r() * 24 | 0), 24 + (p.r() * 16 | 0), [70, 60 + (p.r() * 60 | 0), 110], 200);
});
export const pxDirt = (hex = '#5a4a36') => make('dirt' + hex, 64, 64, p => { // soft patch of dirt/sand tracked over hard floors
  clearPix(p); const R = ramp(hex, 4, 0.5);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const dx = (x - 32) / 31, dy = (y - 32) / 31; const d = dx * dx + dy * dy; if (d < 1 && p.r() < 1.1 - d) p.set(x, y, R[p.r() * 4 | 0], 200); }
});
export const pxMarking = (hex = '#e8e4d8') => make('mark' + hex, 64, 8, p => { const R = ramp(hex, 3, 0.4); for (let y = 0; y < 8; y++) for (let x = 0; x < 64; x++) p.set(x, y, R[1 + (p.r() < 0.3 ? 1 : 0)], p.r() < 0.12 ? 0 : 230); });

export const pxGrate = () => make('grate', 64, 64, p => {
  const M = ramp('#4a4a52', 5, 0.6);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) p.set(x, y, [8, 8, 10]);
  for (let y = 0; y < 64; y += 8) { p.rect(0, y, 64, 3, M[2]); p.rect(0, y, 64, 1, M[4]); p.rect(0, y + 2, 64, 1, M[0]); }
  p.bevel(0, 0, 64, 64, M, 4, 0); p.bevel(1, 1, 62, 62, M, 3, 1);
  for (const [a, b] of [[3, 3], [59, 3], [3, 59], [59, 59]]) p.rivet(a, b, M, 2);
  for (let i = 0; i < 6; i++) p.set(p.r() * 64 | 0, p.r() * 64 | 0, [110, 60, 34]);
});
export const pxDebris = (seed = 0) => make('debris' + seed, 64, 64, p => {
  for (let i = 0; i < 64 * 64; i++) p.d[i * 4 + 3] = 0;
  const B = ramp('#c89a40', 4, 0.6), S = ramp('#6a6058', 4, 0.6), P = ramp('#d8d0b8', 3, 0.5);
  for (let i = 0; i < 9; i++) { // spent casings: 2x5 brass sticks with a highlight
    const x = 4 + p.r() * 54 | 0, y = 4 + p.r() * 54 | 0, hz = p.r() < 0.5;
    for (let k = 0; k < 5; k++) { const xx = hz ? x + k : x, yy = hz ? y : y + k; p.set(xx, yy, B[k === 0 ? 0 : 2]); p.set(hz ? xx : xx + 1, hz ? yy + 1 : yy, B[k === 4 ? 3 : 1]); }
  }
  for (let i = 0; i < 14; i++) { const x = p.r() * 62 | 0, y = p.r() * 62 | 0; p.set(x, y, S[2]); p.set(x + 1, y, S[1]); p.set(x, y + 1, S[0]); } // grit
  for (let i = 0; i < 2; i++) { const x = p.r() * 50 | 0, y = p.r() * 50 | 0; p.rect(x, y, 7, 5, P[1]); p.rect(x, y, 7, 1, P[2]); p.rect(x + 1, y + 2, 4, 1, P[0]); } // paper scraps
});

export const pxTileFloor = (hex = '#a8a090') => make('tile' + hex, 64, 64, p => {
  const R = ramp(hex, 6, 0.55); p.cluster(0, 0, 64, 64, R, 2, 3, 5);
  for (let by = 0; by < 64; by += 32) for (let bx = 0; bx < 64; bx += 32) { p.bevel(bx, by, 32, 32, R, 4, 0); p.bevel(bx + 1, by + 1, 30, 30, R, 4, 1); }
  for (let i = 0; i < 4; i++) p.stain(p.r() * 64 | 0, p.r() * 64 | 0, 4 + p.r() * 8 | 0, R, 1);
  p.crack(p.r() * 64 | 0, p.r() * 64 | 0, 10, R[0], R[4]); p.speck(0, 0, 64, 64, 16, R[1]);
});

// ---------- vehicles ----------
// car body faces (box UVs: each face gets the whole texture). wreck = burnt shell, rust, smashed glass.
const carRamp = (hex, wreck) => wreck ? ramp('#3a3230', 6, 0.5) : ramp(hex, 6, 0.75);
const GLASS = ramp('#3a5a78', 6, 0.8), CHROME = ramp('#9a9aa4', 5, 0.8), RUST = ramp('#8a4a22', 5, 0.6);
function grime(p, R, wreck, w, h) {
  for (let i = 0; i < (wreck ? 60 : 10); i++) p.set(p.r() * w | 0, p.r() * h | 0, wreck ? RUST[p.r() * 4 | 0] : R[1]);
  if (wreck) for (let i = 0; i < 5; i++) p.stain(p.r() * w | 0, p.r() * h * 0.5 | 0, 6 + p.r() * 10 | 0, R, 0);
}
export const pxCarSide = (hex = '#c03030', wreck = false) => make('cside' + hex + wreck, 128, 48, p => {
  const R = carRamp(hex, wreck);
  p.cluster(0, 0, 128, 48, R, 2, 3, 10, 0.6);
  p.rect(0, 30, 128, 2, R[5]); p.rect(0, 32, 128, 1, R[1]);                    // shoulder highlight + crease
  p.rect(0, 44, 128, 4, R[0]);                                                  // sill shadow
  for (let x = 8; x < 120; x++) for (let y = 4; y < 22; y++) {                  // window strip with slanted pillars
    const pil = (x > 58 && x < 64) || x < 8 + (22 - y) * 0.6 || x > 120 - (22 - y) * 0.5; if (pil) continue;
    const k = wreck ? (p.r() < 0.6 ? 0 : 1) : Math.min(5, 1 + ((x + y * 2) % 23 < 3 ? 4 : (y < 8 ? 2 : 1)));
    p.set(x, y, GLASS[k]);
  }
  p.rect(6, 22, 116, 1, CHROME[wreck ? 1 : 3]);
  for (const x of [60, 96]) { p.rect(x, 23, 1, 20, R[0]); }                     // door seams
  for (const x of [50, 86]) { p.rect(x, 27, 5, 2, CHROME[wreck ? 1 : 4]); }     // handles
  for (const cx of [24, 104]) for (let x = -14; x <= 14; x++) for (let y = 34; y < 48; y++) if (Math.hypot(x, (y - 48) * 1.1) < 14) p.set(cx + x, y, [14, 12, 14]);
  p.bevel(0, 0, 128, 48, R, 4, 0); grime(p, R, wreck, 128, 48);
});
export const pxCarFront = (hex = '#c03030', wreck = false) => make('cfront' + hex + wreck, 64, 32, p => {
  const R = carRamp(hex, wreck); p.cluster(0, 0, 64, 32, R, 2, 3, 8, 0.6);
  p.rect(14, 10, 36, 9, [20, 20, 24]); for (let x = 15; x < 49; x += 3) p.rect(x, 11, 1, 7, CHROME[2]);   // grille
  for (const x of [3, 51]) { p.rect(x, 9, 10, 7, wreck ? [40, 36, 30] : [255, 244, 200]); p.bevel(x, 9, 10, 7, CHROME, 4, 0); }
  p.rect(0, 23, 64, 5, CHROME[wreck ? 1 : 2]); p.rect(24, 24, 16, 3, [230, 220, 120]); grime(p, R, wreck, 64, 32);
});
export const pxCarBack = (hex = '#c03030', wreck = false) => make('cback' + hex + wreck, 64, 32, p => {
  const R = carRamp(hex, wreck); p.cluster(0, 0, 64, 32, R, 2, 3, 8, 0.6);
  for (const x of [2, 50]) { p.rect(x, 8, 12, 6, wreck ? [50, 20, 20] : [230, 40, 30]); p.rect(x, 8, 12, 1, [255, 140, 120]); }
  p.rect(22, 14, 20, 7, [220, 220, 210]); p.rect(24, 16, 16, 3, [40, 40, 50]); p.rect(0, 24, 64, 4, CHROME[wreck ? 1 : 2]); grime(p, R, wreck, 64, 32);
});
export const pxCarTop = (hex = '#c03030', wreck = false) => make('ctop' + hex + wreck, 64, 64, p => {
  const R = carRamp(hex, wreck); p.cluster(0, 0, 64, 64, R, 2, 4, 12, 0.6);
  p.rect(8, 6, 48, 16, GLASS[wreck ? 0 : 2]); p.rect(8, 44, 48, 12, GLASS[wreck ? 0 : 1]); p.rect(10, 24, 44, 18, R[3]); p.bevel(10, 24, 44, 18, R, 5, 1); grime(p, R, wreck, 64, 64);
});
// soot licking up a wrecked vehicle: darkens what is there, heavier toward one end and the top
function soot(p, w, h, n = 7) { for (let b = 0; b < n; b++) { const cx = p.r() * w, cy = p.r() * h * 0.7, rad = (0.14 + p.r() * 0.2) * Math.max(w, h) * 0.5; for (let y = Math.max(0, cy - rad | 0); y < Math.min(h, cy + rad); y++) for (let x = Math.max(0, cx - rad | 0); x < Math.min(w, cx + rad); x++) { const d = Math.hypot(x - cx, (y - cy) * 1.3) / rad; if (d < 1 && p.r() > d * d) { const c = p.get(x, y), k = 0.3 + d * 0.45; p.set(x, y, [c[0] * k, c[1] * k, c[2] * k]); } } } }
export const pxBusSide = (hex = '#e8b020', wreck = false) => make('busside' + hex + wreck, 128, 48, p => {
  const R = ramp(hex, 6, 0.75); p.cluster(0, 0, 128, 48, R, 2, 3, 10, 0.6);
  for (let x = 4; x < 124; x++) { const pane = (x - 4) / 15 | 0, pil = (x - 4) % 15 < 2; if (pil) continue; const broken = wreck && ((pane * 7 + 3) % 5 < 2);
    for (let y = 5; y < 22; y++) p.set(x, y, broken ? [14 + (p.r() < 0.1 ? 40 : 0), 14, 18] : GLASS[Math.min(5, 1 + ((x + y * 2) % 23 < 3 ? 4 : (y < 9 ? 2 : 1)))]); }
  p.rect(2, 22, 124, 1, CHROME[wreck ? 1 : 3]);
  p.rect(0, 25, 128, 3, [236, 232, 220]); p.rect(0, 28, 128, 1, R[1]);            // livery stripe
  p.rect(108, 5, 13, 39, R[1]); p.rect(109, 6, 5, 37, GLASS[wreck ? 0 : 2]); p.rect(115, 6, 5, 37, GLASS[wreck ? 0 : 2]); // folding door
  for (const cx of [22, 96]) for (let x = -10; x <= 10; x++) for (let y = 36; y < 48; y++) if (Math.hypot(x, (y - 48) * 1.05) < 10) p.set(cx + x, y, [14, 12, 14]);
  p.rect(0, 45, 128, 3, R[0]); p.bevel(0, 0, 128, 48, R, 4, 0); grime(p, R, false, 128, 48);
  if (wreck) { soot(p, 128, 48, 6); for (let i = 0; i < 50; i++) p.set(p.r() * 128 | 0, 24 + p.r() * 22 | 0, RUST[p.r() * 4 | 0]); }
});
export const pxBusEnd = (hex = '#e8b020', wreck = false, front = true) => make('busend' + hex + wreck + front, 64, 64, p => {
  const R = ramp(hex, 6, 0.75); p.cluster(0, 0, 64, 64, R, 2, 3, 8, 0.6);
  if (front) { p.rect(8, 2, 48, 5, [30, 26, 20]); for (let x = 12; x < 52; x += 2) if (p.r() < 0.6) p.set(x, 4, [255, 170, 40]); }      // destination board
  p.rect(5, 9, 54, 22, GLASS[wreck ? 0 : 2]); if (!wreck) for (let i = 0; i < 20; i++) p.set(8 + i * 2, 12 + i, GLASS[5]); else for (let i = 0; i < 4; i++) p.crack(10 + p.r() * 44 | 0, 10, 16, [8, 8, 10], GLASS[3]);
  p.rect(31, 9, 2, 22, R[1]); p.bevel(5, 9, 54, 22, CHROME, 4, 0);
  for (const x of [4, 50]) { p.rect(x, 40, 10, 6, front ? (wreck ? [40, 36, 30] : [255, 244, 200]) : (wreck ? [50, 20, 20] : [230, 40, 30])); p.bevel(x, 40, 10, 6, CHROME, 4, 0); }
  if (front) { p.rect(20, 38, 24, 9, [20, 20, 24]); for (let x = 21; x < 43; x += 3) p.rect(x, 39, 1, 7, CHROME[2]); } else p.rect(22, 40, 20, 6, [220, 220, 210]);
  p.rect(0, 52, 64, 6, CHROME[wreck ? 1 : 2]); p.rect(0, 58, 64, 6, R[0]); p.bevel(0, 0, 64, 64, R, 4, 0); grime(p, R, false, 64, 64); if (wreck) soot(p, 64, 64, 4);
});
export const pxBusTop = (hex = '#e8b020', wreck = false) => make('bustop' + hex + wreck, 32, 128, p => {
  const R = ramp(hex, 6, 0.6); p.cluster(0, 0, 32, 128, R, 3, 4, 10, 0.5);
  for (const y of [22, 62, 100]) { p.rect(10, y, 12, 10, R[2]); p.bevel(10, y, 12, 10, R, 5, 0); }
  for (let y = 0; y < 128; y += 16) p.rect(0, y, 32, 1, R[2]); if (wreck) soot(p, 32, 128, 6);
});
export const pxCargoSide = (hex = '#d8d0c0', wreck = false) => make('cargo' + hex + wreck, 128, 64, p => {
  const R = ramp(hex, 6, 0.6); p.cluster(0, 0, 128, 64, R, 2, 4, 12, 0.5);
  for (let x = 0; x < 128; x += 8) { p.rect(x, 2, 1, 58, R[1]); p.rect(x + 1, 2, 1, 58, R[5]); }       // corrugation
  p.rect(0, 26, 128, 10, [176, 44, 34]); p.rect(0, 25, 128, 1, [90, 20, 16]); p.rect(0, 36, 128, 1, [90, 20, 16]);
  for (let x = 0; x < 128; x += 8) p.rect(x, 26, 1, 10, [120, 28, 22]);
  p.rect(0, 0, 128, 2, CHROME[1]); p.rect(0, 60, 128, 4, R[0]); p.bevel(0, 0, 128, 64, R, 4, 0); grime(p, R, wreck, 128, 64);
  for (let i = 0; i < 6; i++) p.stain(p.r() * 128 | 0, 2, 20 + p.r() * 30 | 0, R, 0); if (wreck) soot(p, 128, 64, 6);
});
export const pxCabSide = (hex = '#b8342a', wreck = false) => make('cab' + hex + wreck, 48, 48, p => {
  const R = ramp(hex, 6, 0.7); p.cluster(0, 0, 48, 48, R, 2, 3, 8, 0.6);
  p.rect(8, 5, 30, 15, GLASS[wreck ? 0 : 2]); p.bevel(8, 5, 30, 15, CHROME, 4, 0); if (!wreck) for (let i = 0; i < 10; i++) p.set(12 + i * 2, 8 + i, GLASS[5]);
  p.rect(7, 22, 1, 20, R[0]); p.rect(39, 22, 1, 20, R[0]); p.rect(30, 26, 5, 2, CHROME[wreck ? 1 : 4]);
  for (let x = -9; x <= 9; x++) for (let y = 37; y < 48; y++) if (Math.hypot(x, (y - 48) * 1.05) < 9) p.set(24 + x, y, [14, 12, 14]);
  p.bevel(0, 0, 48, 48, R, 4, 0); grime(p, R, false, 48, 48); if (wreck) soot(p, 48, 48, 3);
});
export const pxTire = () => make('tire', 32, 32, p => {
  const R = ramp('#2a2a2e', 5, 0.5); p.rect(0, 0, 32, 32, R[1]); for (let y = 0; y < 32; y += 4) { p.rect(0, y, 32, 2, R[0]); p.rect(0, y + 2, 32, 1, R[2]); }
});
export const pxRim = () => make('rim', 32, 32, p => {
  const R = ramp('#2a2a2e', 5, 0.5); p.rect(0, 0, 32, 32, R[1]);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot(x - 15.5, y - 15.5); if (d < 9) p.set(x, y, CHROME[d < 3 ? 1 : d > 7.5 ? 1 : 3]); }
  for (let a = 0; a < 5; a++) for (let r = 3; r < 8; r++) p.set(15.5 + Math.cos(a * 1.257) * r | 0, 15.5 + Math.sin(a * 1.257) * r | 0, CHROME[0]);
});
// military plate: camo blotches, panel seams, rivets, a stencilled RR star and number
export const pxArmor = (hex = '#5a6a3a', wreck = false) => make('armor' + hex + wreck, 128, 128, p => {
  const R = wreck ? ramp('#33302c', 6, 0.5) : ramp(hex, 6, 0.6), C = wreck ? ramp('#24201e', 4, 0.3) : ramp('#3a3a2a', 4, 0.4);
  p.cluster(0, 0, 128, 128, R, 1, 4, 14, 1.1);
  for (let i = 0; i < 9; i++) { const x = p.r() * 128 | 0, y = p.r() * 128 | 0, rx = 8 + p.r() * 14, ry = 5 + p.r() * 9; for (let j = -ry; j < ry; j++) for (let k = -rx; k < rx; k++) if ((k / rx) ** 2 + (j / ry) ** 2 < 1 - p.r() * 0.15) p.set(x + k, y + j, C[1 + (p.r() < 0.3 ? 1 : 0)]); }
  for (const s of [0, 64]) { p.rect(0, s, 128, 1, R[0]); p.rect(0, s + 1, 128, 1, R[5]); p.rect(s, 0, 1, 128, R[0]); p.rect(s + 1, 0, 1, 128, R[5]); }
  for (let x = 4; x < 128; x += 10) { p.rivet(x, 4, R, 3); p.rivet(x, 68, R, 3); }
  if (!wreck) { p.rect(80, 84, 30, 18, [180, 30, 30]); p.rect(84, 88, 22, 10, [240, 230, 210]); p.rect(88, 90, 3, 6, [180, 30, 30]); p.rect(99, 90, 3, 6, [180, 30, 30]); }
  if (wreck) for (let i = 0; i < 80; i++) p.set(p.r() * 128 | 0, p.r() * 128 | 0, RUST[p.r() * 4 | 0]);
});
export const pxTracks = () => make('tracks', 64, 32, p => {
  const R = ramp('#3a3834', 5, 0.6); p.rect(0, 0, 64, 32, R[1]); for (let x = 0; x < 64; x += 6) { p.rect(x, 0, 4, 32, R[2]); p.rect(x, 0, 1, 32, R[4]); p.rect(x + 3, 0, 1, 32, R[0]); }
  p.rect(0, 0, 64, 3, R[0]); p.rect(0, 29, 64, 3, R[0]);
});
// starship hull: plating with seams, vents and glowing strips (Frieza Force pearl / Red Ribbon crimson)
export const pxHull = (hex = '#d8d0e8', glow = '#c070ff') => make('hull' + hex + glow, 128, 128, p => {
  const R = ramp(hex, 6, 0.55), Gl = ramp(glow, 4, 0.5);
  p.cluster(0, 0, 128, 128, R, 2, 4, 16, 0.8);
  for (let y = 0; y < 128; y += 32) { p.rect(0, y, 128, 1, R[0]); p.rect(0, y + 1, 128, 1, R[5]); const off = (y / 32 % 2) * 24; for (let x = off; x < 128; x += 48) { p.rect(x, y, 1, 32, R[0]); p.rect(x + 1, y, 1, 32, R[5]); } }
  for (let i = 0; i < 6; i++) { const x = p.r() * 110 | 0, y = (p.r() * 4 | 0) * 32 + 10; for (let k = 0; k < 4; k++) p.rect(x, y + k * 3, 14, 1, R[0]); }
  for (const y of [48, 112]) { p.rect(0, y, 128, 2, Gl[3]); p.rect(0, y + 2, 128, 1, Gl[1]); }
  for (let x = 6; x < 128; x += 16) p.rivet(x, 20, R, 3);
});

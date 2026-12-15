import * as THREE from 'three';
import { TAU } from './config.js';
export { TAU };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smoothstep = (a, b, v) => { const t = invLerp(a, b, v); return t * t * (3 - 2 * t); };
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

export function angNorm(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}
export function angDiff(a, b) { return angNorm(b - a); }
export function dampAngle(a, b, lambda, dt) {
  return a + angDiff(a, b) * (1 - Math.exp(-lambda * dt));
}
export function lerpAngle(a, b, t) { return a + angDiff(a, b) * t; }

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const r = mulberry32(seed);
  const f = () => r();
  f.range = (a, b) => a + (b - a) * r();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  f.pick = (arr) => arr[Math.floor(r() * arr.length)];
  f.chance = (p) => r() < p;
  return f;
}

export function formatMoney(n) {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function canvasTex(canvas, { srgb = true, repeat = false, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

// Soft white radial glow, tinted by material color. Used for glow sprites & points.
let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.18, 'rgba(255,255,255,.92)');
  grd.addColorStop(0.42, 'rgba(255,255,255,.36)');
  grd.addColorStop(0.72, 'rgba(255,255,255,.09)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  _glowTex = canvasTex(c, { srgb: false });
  return _glowTex;
}

// Flat light pool disc (white radial, tinted + additive).
let _poolTex = null;
export function poolTexture() {
  if (_poolTex) return _poolTex;
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,.95)');
  grd.addColorStop(0.35, 'rgba(255,255,255,.5)');
  grd.addColorStop(0.7, 'rgba(255,255,255,.14)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  _poolTex = canvasTex(c, { srgb: false });
  return _poolTex;
}

// Soft round particle texture
let _dotTex = null;
export function dotTexture() {
  if (_dotTex) return _dotTex;
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,.85)');
  grd.addColorStop(0.8, 'rgba(255,255,255,.2)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  _dotTex = canvasTex(c, { srgb: false });
  return _dotTex;
}

export function hexToCss(hex) { return '#' + hex.toString(16).padStart(6, '0'); }

// Segment vs 2D AABB. Returns true if the segment intersects the box.
export function segIntersectsAABB(ax, az, bx, bz, x1, z1, x2, z2) {
  let tmin = 0, tmax = 1;
  const dx = bx - ax, dz = bz - az;
  // X slab
  if (Math.abs(dx) < 1e-9) {
    if (ax < x1 || ax > x2) return false;
  } else {
    let t1 = (x1 - ax) / dx, t2 = (x2 - ax) / dx;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  // Z slab
  if (Math.abs(dz) < 1e-9) {
    if (az < z1 || az > z2) return false;
  } else {
    let t1 = (z1 - az) / dz, t2 = (z2 - az) / dz;
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }
  return true;
}

// Ray vs 3D AABB; returns t of first hit in [0, maxT] or Infinity.
export function rayAABB(ox, oy, oz, dx, dy, dz, x1, y1, z1, x2, y2, z2, maxT) {
  let tmin = 0, tmax = maxT;
  const axes = [[ox, dx, x1, x2], [oy, dy, y1, y2], [oz, dz, z1, z2]];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return Infinity;
    } else {
      let t1 = (lo - o) / d, t2 = (hi - o) / d;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}

export function cssRgb(hex, a = 1) {
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  return `rgba(${r},${g},${b},${a})`;
}

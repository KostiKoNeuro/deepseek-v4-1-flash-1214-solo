/* ==========================================================================
   THE SNOWMAN WHO WANTED TO SEE SUMMER
   A wordless 38-second New Year cartoon. Everything is drawn in code on a
   single canvas from a timeline function t -> frame; sound effects are
   synthesised live with Web Audio; the score is the generated music excerpt.
   ========================================================================== */
'use strict';

const W = 1280, H = 720, DUR = 38.6;
const TAU = Math.PI * 2;
const PLOT_LINE = "A snowman melts into a cloud to finally see summer, then flies home to snow a white New Year on his town.";

/* Master timeline (seconds). Shared by the renderer and the sound effects. */
const T = {
  fadeIn: 0.8,
  blink1: 1.08, blink2: 1.62,
  notice: 1.35, sparkle: 2.0,
  bubbleIn: 2.65, bubbleOut: 6.0,
  towel: 6.5, popLounge: 6.86, lampSlide: 6.85, lampOn: 7.26,
  firstDrip: 8.05, wobble: 8.48, panic: 8.82, leap: 9.2, land: 9.38,
  pat1: 9.44, pat2: 9.55, restore: 9.64, inhale: 9.74, breath: 9.82, lampOff: 10.1,
  sad: 10.15, clockLook: 10.55, idea: 10.86, casePop: 10.98, caseGrab: 11.12,
  march: 11.3, arrive: 12.9, wish: 13.55, midnight: 14.3, chime2: 14.75, chime3: 15.2,
  swirl: 15.0, portal: 16.35, summer: 18.1,
  dance: 19.0, butterflyOn: 20.5, butterflyOff: 21.25, summerDrip: 21.55,
  loungeSum: 23.45, meltSink: 25.55, vanish: 26.2, steam: 26.42, cloudIn: 26.88, cloudFull: 27.55,
  flip: 27.85, flipEnd: 28.45, thought: 30.0, thoughtPop: 31.0, flyOff: 31.0, cutHome: 32.1,
  homeArrive: 32.58, shake: 33.35, snowStart: 33.5, girlWave: 35.0, D: DUR
};
const TICKS = [12.9, 13.18, 13.46, 13.74, 14.02];

/* ------------------------------------------------------------------ utils */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const mix = (a, b, t) => lerp(a, b, clamp(t));
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const eOut = t => 1 - Math.pow(1 - clamp(t), 3);
const eOut5 = t => 1 - Math.pow(1 - clamp(t), 5);
const eIn = t => { t = clamp(t); return t * t * t; };
const eIn2 = t => { t = clamp(t); return t * t; };
const eInOut = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const eBack = t => { t = clamp(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const eElastic = t => { t = clamp(t); if (t === 0 || t === 1) return t; const c4 = TAU / 3; return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1; };
/* bell-shaped 0 -> 1 -> 0 over [a,b] */
const pulse = (t, a, b) => { const p = (t - a) / (b - a); return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p); };
/* 1 inside [a,b], smooth edges (0.12s) */
const win = (t, a, b, e = 0.1) => smooth(seg(t, a, a + e)) * (1 - smooth(seg(t, b - e, b)));
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); };
const rnd = (seed, i = 0) => hash(seed * 13.37 + i * 7.713 + 0.1234);
const rrange = (seed, i, a, b) => a + (b - a) * rnd(seed, i);

function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b); t = clamp(t);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}
const lighten = (h, t) => mixHex(h, '#fff4dc', t);
const darken = (h, t) => mixHex(h, '#0a1024', t);

/* ------------------------------------------------------------------ canvas */
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

/* deterministic soft film-grain tile */
const grainCanvas = document.createElement('canvas');
(function makeGrain() {
  grainCanvas.width = 160; grainCanvas.height = 160;
  const g = grainCanvas.getContext('2d');
  const id = g.createImageData(160, 160);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = Math.floor(rnd(777, i) * 255);
    id.data[i] = v; id.data[i + 1] = v; id.data[i + 2] = v;
    id.data[i + 3] = 26;
  }
  g.putImageData(id, 0, 0);
})();
const grainPattern = ctx.createPattern(grainCanvas, 'repeat');

/* ------------------------------------------------------------------ assets */
const SRC = {
  winter: 'assets/bg_winter.png',
  summer: 'assets/bg_summer.png',
  base: 'assets/sp_snowman.png',
  lounge: 'assets/sp_lounge.png',
  puddle: 'assets/sp_puddle.png',
  cloud: 'assets/sp_cloud.png'
};
const IMG = {};
let assetsReady = false;
const loadPromise = Promise.all(Object.keys(SRC).map(key => new Promise((resolve, reject) => {
  const im = new Image();
  im.onload = () => { IMG[key] = im; resolve(key); };
  im.onerror = () => reject(new Error('Could not load ' + SRC[key]));
  im.src = SRC[key];
}))).then(() => { assetsReady = true; return true; });

/* sprite dimensions helper: width for a given drawn height */
const sprW = (key, h) => h * IMG[key].width / IMG[key].height;

/* ------------------------------------------------------------------ camera */
function clampCam(c) {
  const z = c.z, mx = 640 / z, my = 360 / z;
  return { z, x: clamp(c.x, mx, W - mx), y: clamp(c.y, my, H - my) };
}
function applyCam(c) {
  ctx.translate(W / 2, H / 2);
  ctx.scale(c.z, c.z);
  ctx.translate(-c.x, -c.y);
}
function w2s(c, x, y) { return [(x - c.x) * c.z + W / 2, (y - c.y) * c.z + H / 2]; }

/* ------------------------------------------------------------------ sprite transforms */
/*
  Draws an image anchored at (x, y). Default anchor is bottom-centre (0.5, 1).
  Options: ax, ay, rot (radians), sx, sy, dx, dy, alpha, flip, blend.
  `post(w,h)` runs in sprite-local pixel space (top-left origin) AFTER the image
  is drawn, so overlays (eyes, brows, suitcase) share the sprite's transform.
*/
function drawSprite(key, x, y, h, o, post) {
  const img = IMG[key];
  const w = h * img.width / img.height;
  const ax = o.ax ?? 0.5, ay = o.ay ?? 1;
  const sx = (o.sx ?? 1) * (o.flip ? -1 : 1), sy = o.sy ?? 1;
  const alpha = o.alpha ?? 1;
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.translate(x + (o.dx || 0), y + (o.dy || 0));
  if (o.rot) ctx.rotate(o.rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  ctx.globalAlpha *= alpha;
  if (o.blend) ctx.globalCompositeOperation = o.blend;
  ctx.translate(-ax * w, -ay * h);
  ctx.drawImage(img, 0, 0, w, h);
  if (post) { ctx.save(); post(w, h); ctx.restore(); }
  ctx.restore();
}

/* where a sprite-local uv point lands in world space (ignores alpha/blend) */
function sprPt(key, x, y, h, o, u, v) {
  const img = IMG[key], w = h * img.width / img.height;
  const ax = o.ax ?? 0.5, ay = o.ay ?? 1;
  const sx = (o.sx ?? 1) * (o.flip ? -1 : 1), sy = o.sy ?? 1;
  const lx = (u - ax) * w * sx, ly = (v - ay) * h * sy;
  const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
  return [x + (o.dx || 0) + lx * c - ly * s, y + (o.dy || 0) + lx * s + ly * c];
}

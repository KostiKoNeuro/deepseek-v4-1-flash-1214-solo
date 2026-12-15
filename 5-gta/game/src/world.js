// ============================================================================
// MIRAGE BAY — procedural city builder
// ============================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ROADS, BLOCKS, ROAD_HALF, BLOCK_HALF, GRID_EDGE, LAND, BEACH_Z, SHORE_Z, WATER_Y,
  PIER, TOWER_POS, TOWER_MARK, LIGHTHOUSE, FERRIS, PIER_MARK, STREET_NAMES_X, STREET_NAMES_Z, TAU,
} from './config.js';
import {
  makeRng, makeCanvas, canvasTex, clamp, lerp, glowTexture, poolTexture, cssRgb, segIntersectsAABB, hexToCss,
} from './utils.js';

// ----------------------------------------------------------------------------
// Facade styles: one canvas of 4x4 bays/floors, tiled across merged wall meshes.
// ----------------------------------------------------------------------------
const FACADE_DEFS = {
  teal_deco:    { kind: 'deco',     wall: '#268f93', trim: '#f3e4c3', frame: '#123a42', bayW: 3.3, floorH: 3.4,  seed: 11, litProb: 0.34, cool: 0.1 },
  coral_deco:   { kind: 'deco',     wall: '#dd6a58', trim: '#f7e6c8', frame: '#4b1f1c', bayW: 3.3, floorH: 3.4,  seed: 12, litProb: 0.36, cool: 0.08 },
  cream_deco:   { kind: 'deco',     wall: '#e9d2a4', trim: '#fff5dd', frame: '#5b4632', bayW: 3.3, floorH: 3.4,  seed: 13, litProb: 0.32, cool: 0.08 },
  white_deco:   { kind: 'white',    wall: '#e7e2d3', trim: '#b9b3a2', frame: '#39424e', bayW: 3.1, floorH: 3.5,  seed: 14, litProb: 0.38, cool: 0.2 },
  pastel_pink:  { kind: 'pastel',   wall: '#e293aa', trim: '#fff0e8', frame: '#5b2a3a', bayW: 3.3, floorH: 3.25, seed: 15, litProb: 0.34, cool: 0.06 },
  lavender:     { kind: 'pastel',   wall: '#8e72c6', trim: '#f1e8ff', frame: '#2e2253', bayW: 3.3, floorH: 3.25, seed: 16, litProb: 0.36, cool: 0.15 },
  aqua_pastel:  { kind: 'pastel',   wall: '#5fb3b8', trim: '#fbf0d9', frame: '#1c464d', bayW: 3.3, floorH: 3.25, seed: 17, litProb: 0.35, cool: 0.1 },
  brick:        { kind: 'brick',    wall: '#9a4a3b', trim: '#e6ceb0', frame: '#3a1c17', bayW: 3.2, floorH: 3.3,  seed: 18, litProb: 0.35, cool: 0.05 },
  concrete:     { kind: 'concrete', wall: '#8f99a6', trim: '#6b7480', frame: '#2a3038', bayW: 3.8, floorH: 3.6,  seed: 19, litProb: 0.42, cool: 0.35 },
  glass_blue:   { kind: 'glass',    wall: '#25568a', trim: '#1a3a60', frame: '#122842', bayW: 2.5, floorH: 3.8,  seed: 20, litProb: 0.4,  cool: 0.55 },
  glass_dark:   { kind: 'glass',    wall: '#1b283c', trim: '#111a28', frame: '#0c131f', bayW: 2.5, floorH: 3.8,  seed: 21, litProb: 0.36, cool: 0.65 },
  aqua_glass:   { kind: 'glass',    wall: '#1d7c92', trim: '#145466', frame: '#0c3542', bayW: 2.5, floorH: 3.8,  seed: 22, litProb: 0.4,  cool: 0.5 },
  bronze_glass: { kind: 'glass',    wall: '#6a4636', trim: '#3e2a22', frame: '#2a1b15', bayW: 2.5, floorH: 3.8,  seed: 23, litProb: 0.38, cool: 0.15 },
};

const LIT_WARM = ['#ffd489', '#ffc06a', '#ffe0a8', '#ffb45e', '#ffcf99'];
const LIT_COOL = ['#a9ecff', '#8fdcff', '#c8f4ff', '#ffe6b5'];

function glassGradient(g, x, y, w, h, warm = false) {
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  if (warm) {
    gr.addColorStop(0, '#9fd0ef'); gr.addColorStop(0.45, '#4f79a6'); gr.addColorStop(1, '#27436a');
  } else {
    gr.addColorStop(0, '#86bfe8'); gr.addColorStop(0.5, '#3a6998'); gr.addColorStop(1, '#20395d');
  }
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  // sky reflection streak
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = 'rgba(255,255,255,.14)';
  g.beginPath(); g.moveTo(x + w * 0.1, y + h); g.lineTo(x + w * 0.42, y); g.lineTo(x + w * 0.62, y); g.lineTo(x + w * 0.3, y + h); g.closePath(); g.fill();
  g.restore();
}

function litWindow(eg, x, y, w, h, color, rng) {
  const gr = eg.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, color);
  gr.addColorStop(1, '#c97b36');
  eg.fillStyle = gr; eg.fillRect(x, y, w, h);
  // inner silhouettes: blinds, curtains, a lamp band
  eg.fillStyle = 'rgba(30,14,4,.34)';
  if (rng.chance(0.55)) {
    const bh = h * rng.range(0.15, 0.42);
    eg.fillRect(x, y + h - bh, w, bh);
  }
  if (rng.chance(0.4)) {
    eg.fillStyle = 'rgba(255,255,255,.25)';
    eg.fillRect(x + w * rng.range(0.1, 0.5), y + h * 0.15, w * rng.range(0.08, 0.22), h * 0.5);
  }
  eg.fillStyle = 'rgba(0,0,0,.35)';
  eg.fillRect(x, y, w, 2);
}

function buildFacadeTextures(key) {
  const s = FACADE_DEFS[key];
  const rng = makeRng(7000 + s.seed * 131);
  const S = 512, cell = 128;
  const c = makeCanvas(S, S), e = makeCanvas(S, S);
  const g = c.getContext('2d'), eg = e.getContext('2d');
  g.fillStyle = s.wall; g.fillRect(0, 0, S, S);
  eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);

  // plaster / material noise
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = rng.chance(0.5) ? `rgba(255,255,255,${rng.range(0.012, 0.05)})` : `rgba(0,0,0,${rng.range(0.015, 0.055)})`;
    const w = rng.range(3, 22), h = rng.range(2, 9);
    g.fillRect(rng.range(0, S), rng.range(0, S), w, h);
  }
  if (s.kind === 'brick') {
    for (let y = 0; y < S; y += 9) {
      g.fillStyle = 'rgba(40,15,10,.22)'; g.fillRect(0, y, S, 1.5);
      const off = (Math.floor(y / 9) % 2) * 10;
      for (let x = off; x < S; x += 20) {
        g.fillStyle = 'rgba(40,15,10,.16)'; g.fillRect(x, y, 1.5, 9);
        if (rng.chance(0.25)) { g.fillStyle = `rgba(${rng.chance(0.5) ? '255,170,120' : '40,10,5'},${rng.range(0.04, 0.14)})`; g.fillRect(x + 2, y + 1.5, 17, 7); }
      }
    }
  }

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x0 = col * cell, y0 = row * cell;
      const wx = s.kind === 'glass' ? 32 : s.kind === 'concrete' ? 0 : 34;
      // local cell drawing helpers
      let win = { x: x0 + 32, y: y0 + 22, w: 64, h: 82 };
      const pickLit = () => rng.chance(s.litProb);

      if (s.kind === 'glass') {
        // full curtain-wall bay
        g.fillStyle = s.frame; g.fillRect(x0, y0, cell, cell);
        glassGradient(g, x0 + 4, y0 + 4, cell - 8, cell - 22, false);
        // horizontal spandrel
        g.fillStyle = s.trim; g.fillRect(x0, y0 + cell - 18, cell, 18);
        g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x0, y0 + cell - 18, cell, 2);
        // mullions
        g.fillStyle = s.frame; g.fillRect(x0 + 62, y0, 2, cell - 18); g.fillRect(x0, y0, cell, 3);
        win = { x: x0 + 6, y: y0 + 6, w: cell - 12, h: cell - 26 };
        if (pickLit()) {
          const colr = rng.chance(s.cool) ? rng.pick(LIT_COOL) : rng.pick(LIT_WARM);
          const mode = rng.chance(0.4) ? 'half' : 'full';
          if (mode === 'full') litWindow(eg, win.x, win.y, win.w, win.h, colr, rng);
          else if (rng.chance(0.5)) litWindow(eg, win.x, win.y, win.w / 2 - 1, win.h, colr, rng);
          else litWindow(eg, win.x + win.w / 2 + 1, win.y, win.w / 2 - 1, win.h, colr, rng);
          eg.fillStyle = '#000'; eg.fillRect(x0 + 61, y0 + 4, 3, cell - 22);
        }
      } else if (s.kind === 'deco') {
        // pilasters + stepped window
        g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x0, y0, 3, cell); g.fillRect(x0 + cell - 3, y0, 3, cell);
        g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x0, y0 + cell - 4, cell, 4);
        g.fillStyle = s.trim; g.fillRect(x0 + 28, y0 + 14, 72, 4);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x0 + 28, y0 + 20, 72, 2);
        g.fillStyle = s.trim; g.fillRect(x0 + 30, y0 + 22, 68, 84);
        glassGradient(g, x0 + 35, y0 + 27, 58, 74, true);
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.fillRect(x0 + 35, y0 + 61, 58, 2); g.fillRect(x0 + 63, y0 + 27, 2, 74);
        g.fillStyle = s.trim; g.fillRect(x0 + 26, y0 + 106, 76, 5);
        g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x0 + 26, y0 + 111, 76, 3);
        win = { x: x0 + 36, y: y0 + 28, w: 56, h: 72 };
        if (pickLit()) {
          const colr = rng.chance(s.cool) ? rng.pick(LIT_COOL) : rng.pick(LIT_WARM);
          litWindow(eg, win.x, win.y, win.w, win.h, colr, rng);
          eg.fillStyle = '#000'; eg.fillRect(x0 + 62, y0 + 28, 3, 72); eg.fillRect(x0 + 36, y0 + 60, 56, 2.5);
        }
      } else if (s.kind === 'pastel') {
        g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x0 + 2, y0, 2, cell);
        g.fillStyle = s.trim; g.fillRect(x0 + 29, y0 + 19, 70, 78);
        glassGradient(g, x0 + 34, y0 + 24, 60, 68);
        g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x0 + 34, y0 + 57, 60, 2); g.fillRect(x0 + 63, y0 + 24, 2, 68);
        // balcony
        g.fillStyle = s.trim; g.fillRect(x0 + 22, y0 + 96, 84, 6);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0 + 22, y0 + 102, 84, 3);
        g.strokeStyle = 'rgba(20,20,30,.55)'; g.lineWidth = 1.5;
        g.beginPath();
        for (let bx = x0 + 28; bx <= x0 + 100; bx += 9) { g.moveTo(bx, y0 + 102); g.lineTo(bx, y0 + 118); }
        g.moveTo(x0 + 24, y0 + 109); g.lineTo(x0 + 104, y0 + 109); g.stroke();
        win = { x: x0 + 35, y: y0 + 25, w: 58, h: 66 };
        if (pickLit()) {
          const colr = rng.chance(s.cool) ? rng.pick(LIT_COOL) : rng.pick(LIT_WARM);
          litWindow(eg, win.x, win.y, win.w, win.h, colr, rng);
          eg.fillStyle = '#000'; eg.fillRect(x0 + 62, y0 + 25, 3, 66); eg.fillRect(x0 + 35, y0 + 56, 58, 2.5);
        }
      } else if (s.kind === 'brick') {
        g.fillStyle = s.trim; g.fillRect(x0 + 31, y0 + 22, 66, 86);
        // arched window
        const ar = 30;
        g.save();
        g.beginPath();
        g.moveTo(x0 + 36, y0 + 103); g.lineTo(x0 + 36, y0 + 52); g.arc(x0 + 64, y0 + 52, 28, Math.PI, 0); g.lineTo(x0 + 92, y0 + 103); g.closePath(); g.clip();
        glassGradient(g, x0 + 36, y0 + 24, 56, 80, true);
        g.fillStyle = 'rgba(255,255,255,.32)'; g.fillRect(x0 + 62, y0 + 24, 3, 80); g.fillRect(x0 + 36, y0 + 60, 56, 2.5);
        g.restore();
        g.fillStyle = s.trim; g.fillRect(x0 + 28, y0 + 104, 72, 6);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0 + 30, y0 + 110, 68, 3);
        win = { x: x0 + 38, y: y0 + 30, w: 52, h: 70 };
        if (pickLit()) {
          const colr = rng.pick(LIT_WARM);
          eg.save(); eg.beginPath();
          eg.moveTo(x0 + 38, y0 + 102); eg.lineTo(x0 + 38, y0 + 56); eg.arc(x0 + 64, y0 + 56, 26, Math.PI, 0); eg.lineTo(x0 + 90, y0 + 102); eg.closePath(); eg.clip();
          litWindow(eg, x0 + 36, y0 + 26, 58, 80, colr, rng);
          eg.restore();
          eg.fillStyle = '#000'; eg.fillRect(x0 + 62, y0 + 26, 3, 80); eg.fillRect(x0 + 36, y0 + 62, 58, 2.5);
        }
      } else if (s.kind === 'concrete') {
        // horizontal ribbon windows
        g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(x0, y0 + 104, cell, 24);
        g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x0, y0 + 104, cell, 2);
        g.fillStyle = s.frame; g.fillRect(x0 + 4, y0 + 28, cell - 8, 62);
        const third = (cell - 12) / 3;
        for (let k = 0; k < 3; k++) {
          const px = x0 + 6 + k * (third + 1.5);
          glassGradient(g, px, y0 + 31, third - 1, 56);
          if (rng.chance(s.litProb)) {
            const colr = rng.chance(s.cool) ? rng.pick(LIT_COOL) : rng.pick(LIT_WARM);
            litWindow(eg, px + 1, y0 + 33, third - 3, 52, colr, rng);
            eg.fillStyle = 'rgba(0,0,0,.3)'; eg.fillRect(px + 1, y0 + 58, third - 3, 2.5);
          }
        }
      } else if (s.kind === 'white') {
        // fluted art-deco tower: vertical fins, narrow tall windows
        for (let k = 0; k < 8; k++) {
          g.fillStyle = k % 2 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.09)';
          g.fillRect(x0 + k * 16 + 1, y0, 3, cell);
        }
        g.fillStyle = s.trim; g.fillRect(x0 + 38, y0 + 14, 52, 96);
        glassGradient(g, x0 + 43, y0 + 19, 42, 86, false);
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0 + 63, y0 + 19, 2, 86);
        for (let k = 1; k < 5; k++) { g.fillRect(x0 + 43, y0 + 19 + k * 17, 42, 2); }
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x0 + 36, y0 + 110, 56, 4);
        win = { x: x0 + 44, y: y0 + 21, w: 40, h: 84 };
        if (pickLit()) {
          const colr = rng.chance(s.cool) ? rng.pick(LIT_COOL) : rng.pick(LIT_WARM);
          litWindow(eg, win.x, win.y, win.w, win.h, colr, rng);
          eg.fillStyle = '#000';
          for (let k = 1; k < 5; k++) eg.fillRect(win.x, win.y + k * 17, win.w, 2.5);
          eg.fillRect(x0 + 63, win.y, 2.5, win.h);
        }
      }
    }
  }
  // subtle horizontal floor shadow lines
  for (let row = 0; row <= 4; row++) {
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, row * cell - 1, S, 2);
  }
  return { map: canvasTex(c, { repeat: true, aniso: 8 }), emissiveMap: canvasTex(e, { repeat: true, aniso: 4 }) };
}

// ----------------------------------------------------------------------------
// Sign / billboard canvas helpers
// ----------------------------------------------------------------------------
function neonSignCanvas(text, color, { vertical = false, font = 'Bebas Neue', weight = 400, bg = null, sub = null, padding = 26, border = false } = {}) {
  const c = makeCanvas(16, 16), g0 = c.getContext('2d');
  const fontSize = 120;
  g0.font = `${weight} ${fontSize}px "${font}"`;
  let w, h;
  if (vertical) {
    const chars = [...text];
    const cw = Math.max(...chars.map(ch => g0.measureText(ch).width));
    w = Math.ceil(cw + padding * 2 + 24);
    h = Math.ceil(chars.length * fontSize * 0.86 + padding * 2 + 10);
  } else {
    const tw = g0.measureText(text).width;
    w = Math.ceil(tw + padding * 2 + 24);
    h = Math.ceil(fontSize * 1.08 + padding * 2 + (sub ? 54 : 0));
  }
  // round up to po2-ish for mipmaps
  w = Math.ceil(w / 4) * 4; h = Math.ceil(h / 4) * 4;
  const cv = makeCanvas(w, h), g = cv.getContext('2d');
  if (bg) {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,.14)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  if (border) {
    g.strokeStyle = color; g.lineWidth = 8; g.shadowColor = color; g.shadowBlur = 22;
    g.strokeRect(10, 10, w - 20, h - 20);
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${weight} ${fontSize}px "${font}"`;
  const passes = [
    { blur: 46, alpha: 0.95, color }, { blur: 24, alpha: 0.95, color },
    { blur: 24, alpha: 0.95, color }, { blur: 6, alpha: 1, color: '#ffffff' },
  ];
  const drawAt = (txt, x, y) => {
    for (const p of passes) {
      g.shadowColor = color; g.shadowBlur = p.blur; g.globalAlpha = p.alpha;
      g.fillStyle = p.color; g.fillText(txt, x, y);
    }
    g.globalAlpha = 0.92; g.shadowBlur = 0; g.fillStyle = '#fffdf5';
    g.font = `${weight} ${Math.floor(fontSize * 0.965)}px "${font}"`;
    g.fillText(txt, x, y);
    g.font = `${weight} ${fontSize}px "${font}"`;
  };
  if (vertical) {
    const chars = [...text];
    const startY = padding + fontSize * 0.42;
    chars.forEach((ch, i) => drawAt(ch, w / 2, startY + i * fontSize * 0.86));
  } else {
    drawAt(text, w / 2, padding + fontSize * 0.48);
    if (sub) {
      g.shadowBlur = 8; g.shadowColor = color; g.globalAlpha = 1;
      g.font = `600 ${Math.floor(fontSize * 0.25)}px "Barlow Condensed"`;
      g.fillStyle = '#fff3d0'; g.fillText(sub, w / 2, h - padding - 12);
    }
  }
  return { canvas: cv, aspect: w / h };
}

function billboardCanvas({ title, sub, bg1, bg2, accent, fg = '#ffffff', badge = null, style = 'big' }) {
  const w = 768, h = 256;
  const cv = makeCanvas(w, h), g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, bg1); gr.addColorStop(1, bg2);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // decorative shapes
  g.globalAlpha = 0.18; g.fillStyle = accent;
  g.beginPath(); g.arc(w * 0.86, h * 0.52, 130, 0, TAU); g.fill();
  g.globalAlpha = 0.1;
  for (let i = 0; i < 6; i++) g.fillRect(0, 30 + i * 38, w, 10);
  g.globalAlpha = 1;
  // border
  g.strokeStyle = accent; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = accent; g.fillRect(24, 24, 12, h - 48);
  // texts
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = fg;
  g.font = '400 120px "Bebas Neue"';
  let fs = 120;
  while (g.measureText(title).width > w - 190 && fs > 50) { fs -= 4; g.font = `400 ${fs}px "Bebas Neue"`; }
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 0; g.shadowOffsetY = 5; g.shadowOffsetX = 0;
  g.fillText(title, 56, 138);
  g.shadowOffsetY = 0;
  g.fillStyle = accent;
  g.font = '700 42px "Barlow Condensed"';
  while (g.measureText(sub).width > w - 140 && g.font.length) {
    // shrink if huge
    let sfs = 42; g.font = `700 ${sfs}px "Barlow Condensed"`;
    let tw = g.measureText(sub).width;
    if (tw <= w - 120) break;
    sfs = Math.max(24, Math.floor(sfs * (w - 120) / tw)); g.font = `700 ${sfs}px "Barlow Condensed"`;
    break;
  }
  g.fillText(sub, 58, 204);
  if (badge) {
    g.save();
    g.translate(w - 112, 84); g.rotate(0.14);
    g.fillStyle = accent; g.fillRect(-70, -30, 140, 60);
    g.fillStyle = bg2; g.font = '400 44px "Bebas Neue"'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(badge, 0, 3);
    g.restore();
  }
  return cv;
}

// ============================================================================
// WORLD
// ============================================================================
export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'world';
    scene.add(this.root);

    this.colliders = [];       // {x1,x2,z1,z2,y0,y1,kind}
    this.losColliders = [];    // buildings only
    this.blocks = [];          // {ix,iz,cx,cz,special}
    this.parkingSpots = [];    // curb-side parking spots
    this.windowMats = [];      // {mat, day, night}
    this.neonMats = [];        // {mat, day, night}
    this.billboardMats = [];
    this.lampBulbMats = [];
    this.glowMats = [];        // {mat, prop, day, night}
    this.towerRings = [];
    this.boats = [];
    this.gulls = [];
    this.beaconPositions = [];
    this.lampPositions = [];
    this.poolSpecs = [];
    this.animatedNeon = [];
    this.rng = makeRng(424242);

    this.geo = {
      walls: new Map(),       // styleKey -> geometry[]
      roof: [],
      trim: new Map(),        // colorHex -> geometry[]
      dark: [],
      steel: [],
      woodTank: [],
    };
    this.night = 0;
    this._buildMaterials();
    this._buildGround();
    this._buildMarkings();
    this._buildBlocks();
    this._buildLandmarksOutside();
    this._buildStreetFurniture();
    this._finalizeBatches();
    this._buildPoints();
    this._buildPedLoops();
    this._buildParkingSpots();
  }

  // ---------------------------------------------------------------- materials
  _buildMaterials() {
    this.styles = {};
    for (const key of Object.keys(FACADE_DEFS)) {
      const def = FACADE_DEFS[key];
      const tex = buildFacadeTextures(key);
      const mat = new THREE.MeshStandardMaterial({
        map: tex.map, emissiveMap: tex.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.03,
        roughness: def.kind === 'glass' ? 0.32 : 0.86, metalness: def.kind === 'glass' ? 0.35 : 0.02,
      });
      this.styles[key] = { def, mat };
      this.windowMats.push({ mat, day: 0.025, night: 1.55 });
    }
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0x4a505c, roughness: 0.95, metalness: 0.05 });
    this.trimMats = new Map();
    this.woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.85 });
    this.tankMat = new THREE.MeshStandardMaterial({ color: 0x8b6a4d, roughness: 0.9 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x252b38, roughness: 0.8, metalness: 0.25 });
    this.steelMat = new THREE.MeshStandardMaterial({ color: 0xb8c2d0, roughness: 0.45, metalness: 0.65 });
  }

  _trimMat(hex) {
    if (!this.trimMats.has(hex)) this.trimMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82, metalness: 0.02 }));
    return this.trimMats.get(hex);
  }

  // ---------------------------------------------------------------- helpers
  addCollider(x1, x2, z1, z2, y1 = 10, kind = 'building', los = true) {
    const c = { x1: Math.min(x1, x2), x2: Math.max(x1, x2), z1: Math.min(z1, z2), z2: Math.max(z1, z2), y0: 0, y1, kind };
    this.colliders.push(c);
    if (los) this.losColliders.push(c);
    return c;
  }

  // Merged facade wall box. Faces: S(+Z), N(-Z), E(+X), W(-X)
  addWallBox(cx, y0, cz, w, d, h, styleKey, { vOff = 0 } = {}) {
    const st = this.styles[styleKey] || this.styles.concrete;
    const def = st.def;
    const floors = Math.max(1, Math.round(h / def.floorH));
    const v0 = vOff + 0, v1 = vOff + floors / 4;
    const make = (width, rotY, px, pz) => {
      const bays = Math.max(1, Math.round(width / def.bayW));
      const u1 = bays / 4;
      const g = new THREE.PlaneGeometry(width, h);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * u1, v0 + uv.getY(i) * (v1 - v0));
      }
      g.rotateY(rotY);
      g.translate(px, y0 + h / 2, pz);
      return g;
    };
    const list = this.geo.walls.get(styleKey) || [];
    list.push(make(w, 0, cx, cz + d / 2));
    list.push(make(w, Math.PI, cx, cz - d / 2));
    list.push(make(d, Math.PI / 2, cx + w / 2, cz));
    list.push(make(d, -Math.PI / 2, cx - w / 2, cz));
    this.geo.walls.set(styleKey, list);
    // roof
    const roof = new THREE.PlaneGeometry(w, d);
    roof.rotateX(-Math.PI / 2); roof.translate(cx, y0 + h, cz);
    this.geo.roof.push(roof);
  }

  addTrim(cx, cy, cz, w, h, d, hex = 0xffffff) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(cx, cy, cz);
    const list = this.geo.trim.get(hex) || [];
    list.push(g); this.geo.trim.set(hex, list);
  }
  addDark(cx, cy, cz, w, h, d) { const g = new THREE.BoxGeometry(w, h, d); g.translate(cx, cy, cz); this.geo.dark.push(g); }

  addRoofPlane(cx, cy, cz, w, d, hex) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(cx, cy, cz);
    const list = this.geo.trim.get(hex) || []; list.push(g); this.geo.trim.set(hex, list);
  }

  // Add a full building; returns descriptor.
  addBuilding({ x, z, w, d, floors, y0 = 0.1, style = 'concrete', collider = true, roofProps = true, trimColor = null, name = '' }) {
    const st = this.styles[style] || this.styles.concrete;
    const h = floors * st.def.floorH;
    const vOff = Math.round((y0 - 0.1) / st.def.floorH) / 4;
    this.addWallBox(x, y0, z, w, d, h, style, { vOff });
    // parapet trim
    const tc = trimColor ?? parseInt(st.def.trim.replace('#', '0x'), 16);
    this.addTrim(x, y0 + h + 0.12, z, w + 0.5, 0.34, d + 0.5, tc);
    if (collider) this.addCollider(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y0 + h, 'building', true);
    const b = { x, z, w, d, floors, y0, h, top: y0 + h + 0.3, style, name };
    if (roofProps) this._addRoofProps(b, this.rng);
    return b;
  }

  _addRoofProps(b, rng) {
    const top = b.top;
    const ix = rng.range(-b.w * 0.26, b.w * 0.26), iz = rng.range(-b.d * 0.26, b.d * 0.26);
    if (rng.chance(0.72)) {
      const aw = rng.range(1.6, 3.0), ad = rng.range(1.4, 2.4), ah = rng.range(0.7, 1.2);
      this.addTrim(b.x + ix, top + ah / 2, b.z + iz, aw, ah, ad, 0x737d8c);
    }
    const isTall = b.h > 30;
    if (isTall) {
      // rooftop antenna + red beacon
      const ah = rng.range(4, 11);
      const ax = b.x + rng.range(-b.w * 0.2, b.w * 0.2), az = b.z + rng.range(-b.d * 0.2, b.d * 0.2);
      this.addDark(ax, top + ah / 2, az, 0.16, ah, 0.16);
      this.beaconPositions.push(ax, top + ah, az);
    } else if (rng.chance(0.45)) {
      // classic rooftop water tank
      const tx = b.x + rng.range(-b.w * 0.25, b.w * 0.25), tz = b.z + rng.range(-b.d * 0.25, b.d * 0.25);
      const r = rng.range(1.0, 1.45), th = rng.range(2.0, 3.0);
      const tank = new THREE.CylinderGeometry(r, r, th, 9); tank.translate(tx, top + 1.2 + th / 2, tz);
      const cap = new THREE.ConeGeometry(r * 1.12, r * 0.7, 9); cap.translate(tx, top + 1.2 + th + r * 0.35, tz);
      this.geo.woodTank.push(tank, cap);
      for (const [lx, lz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
        this.addDark(tx + lx * r, top + 0.6, tz + lz * r, 0.14, 1.2, 0.14);
      }
    } else if (rng.chance(0.35)) {
      // small stair bulkhead
      const sw = rng.range(2.2, 3.4), sd = rng.range(2.0, 3.0), sh = rng.range(1.4, 2.2);
      this.addTrim(b.x + rng.range(-b.w * 0.24, b.w * 0.24), top + sh / 2, b.z + rng.range(-b.d * 0.24, b.d * 0.24), sw, sh, sd, 0x9a9488);
    }
  }

  // Neon sign plane. opts: {color, vertical, height, sub, x,y,z, rotY, bg, border, font, weight}
  addSign(text, color, { x, y, z, rotY = 0, height = 1.4, vertical = false, sub = null, bg = null, border = false, font = 'Bebas Neue', weight = 400, nightMul = 1.35, dayMul = 0.78, doubleBack = false }) {
    const sg = neonSignCanvas(text, color, { vertical, sub, bg, border, font, weight });
    const tex = canvasTex(sg.canvas, { aniso: 8 });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    mat.color.setScalar(dayMul);
    this.neonMats.push({ mat, day: dayMul, night: nightMul });
    const h = vertical ? height : height;
    const w = h * sg.aspect;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z); mesh.rotation.y = rotY; mesh.renderOrder = 3;
    this.root.add(mesh);
    if (bg) {
      // solid backing for legibility
      const back = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, h * 0.96), new THREE.MeshBasicMaterial({ color: 0x0b1020, toneMapped: false }));
      back.position.set(x, y, z); back.rotation.y = rotY; back.translateZ(-0.04);
      this.root.add(back);
    }
    return { mesh, mat, w, h, canvas: sg.canvas };
  }

  addBillboard(ad, { x, y, z, width = 13, rotY = 0, nightMul = 1.06, dayMul = 0.9 }) {
    const cv = billboardCanvas(ad);
    const tex = canvasTex(cv, { aniso: 8 });
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    mat.color.setScalar(dayMul);
    this.billboardMats.push({ mat, day: dayMul, night: nightMul });
    const h = width * (256 / 768);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, h), mat);
    mesh.position.set(x, y, z); mesh.rotation.y = rotY;
    this.root.add(mesh);
    // frame + backing + poles
    const back = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.5, h + 0.5), new THREE.MeshBasicMaterial({ color: 0x10141d }));
    back.position.copy(mesh.position); back.rotation.y = rotY; back.translateZ(-0.08);
    back.translateY(0.0);
    this.root.add(back);
    // support poles (aligned along local Z thickness)
    const dirX = Math.sin(rotY), dirZ = Math.cos(rotY);
    const px = Math.cos(rotY), pz = -Math.sin(rotY);
    for (const off of [-width * 0.3, width * 0.3]) {
      const poleH = 2.4;
      const cx = x + px * off - dirX * 0.18, cz = z + pz * off - dirZ * 0.18;
      this.addDark(cx, y - h / 2 - poleH / 2 + 0.2, cz, 0.22, poleH + 0.4, 0.22);
    }
    // frame rails
    const railT = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.22, 0.24), this.darkMat);
    railT.position.copy(mesh.position); railT.rotation.y = rotY; railT.translateY(h / 2 + 0.2); railT.translateZ(-0.1);
    this.root.add(railT);
    const railB = railT.clone(); railB.translateY(-h - 0.4); this.root.add(railB);
    return { mesh, w: width, h };
  }

  // ---------------------------------------------------------------- ground
  _buildGround() {
    // Asphalt base
    const ac = makeCanvas(256, 256), ag = ac.getContext('2d');
    ag.fillStyle = '#3a4354'; ag.fillRect(0, 0, 256, 256);
    const rng = makeRng(55);
    for (let i = 0; i < 5200; i++) {
      const v = rng.int(42, 86);
      ag.fillStyle = `rgba(${v},${v + 4},${v + 14},${rng.range(0.16, 0.45)})`;
      ag.fillRect(rng.range(0, 256), rng.range(0, 256), rng.range(1, 3), rng.range(1, 3));
    }
    for (let i = 0; i < 12; i++) {
      ag.strokeStyle = `rgba(10,12,20,${rng.range(0.15, 0.3)})`; ag.lineWidth = rng.range(0.6, 1.6);
      ag.beginPath(); let x = rng.range(0, 256), y = rng.range(0, 256); ag.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += rng.range(-28, 28); y += rng.range(-28, 28); ag.lineTo(x, y); }
      ag.stroke();
    }
    const asphaltTex = canvasTex(ac, { repeat: true, aniso: 8 });
    asphaltTex.repeat.set(46, 46);
    const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(392, 410), new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.93, metalness: 0.03 }));
    asphalt.rotation.x = -Math.PI / 2; asphalt.position.set(0, 0, 9);
    asphalt.receiveShadow = true;
    this.root.add(asphalt);

    // Sidewalk plate texture
    const sc = makeCanvas(256, 256), sg = sc.getContext('2d');
    sg.fillStyle = '#c9c2b6'; sg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { const v = rng.int(120, 225); sg.fillStyle = `rgba(${v},${v - 4},${v - 12},${rng.range(0.05, 0.18)})`; sg.fillRect(rng.range(0, 256), rng.range(0, 256), rng.range(1, 4), rng.range(1, 4)); }
    sg.strokeStyle = 'rgba(90,84,76,.34)'; sg.lineWidth = 2;
    for (let k = 0; k <= 4; k++) { sg.beginPath(); sg.moveTo(k * 64, 0); sg.lineTo(k * 64, 256); sg.stroke(); sg.beginPath(); sg.moveTo(0, k * 64); sg.lineTo(256, k * 64); sg.stroke(); }
    this.sidewalkMat = new THREE.MeshStandardMaterial({ map: canvasTex(sc, { repeat: true, aniso: 8 }), roughness: 0.9 });
    this.sidewalkMat.color.set(0xf2e9da);
    this.concreteMat = new THREE.MeshStandardMaterial({ color: 0xb7b3aa, roughness: 0.9 });
    this.promenadeMat = new THREE.MeshStandardMaterial({ color: 0xd8c8b0, roughness: 0.92 });

    // Promenade ring around the city (outer 8m strip)
    const prom = [];
    const mkProm = (cx, cz, w, d, y = 0.05) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(cx, y, cz); prom.push(g); };
    mkProm(-192, 4, 8, 384); mkProm(192, 4, 8, 384); mkProm(0, -192, 384, 8);
    const promMesh = new THREE.Mesh(mergeGeometries(prom), this.promenadeMat);
    promMesh.receiveShadow = true; this.root.add(promMesh);

    // Block plates (44x44 sidewalk slabs, top at y=0.1)
    const plateGeos = [];
    for (const [ix, cx] of BLOCKS.entries()) {
      for (const [iz, cz] of BLOCKS.entries()) {
        const g = new THREE.BoxGeometry(44, 0.12, 44);
        const uv = g.attributes.uv;
        // scale UVs on all faces so sidewalk texture tiles every ~5.5m
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 8);
        g.translate(cx, 0.04, cz);
        plateGeos.push(g);
      }
    }
    const plates = new THREE.Mesh(mergeGeometries(plateGeos), this.sidewalkMat);
    plates.receiveShadow = true; this.root.add(plates);

    // Curb trims around each block (thin darker outline at base)
    // (kept as geometry for visual crispness)
    const curbGeos = [];
    for (const cx of BLOCKS) for (const cz of BLOCKS) {
      const edges = [[cx, cz - 22.2, 44.6, 0.42], [cx, cz + 22.2, 44.6, 0.42], [cx - 22.2, cz, 0.42, 44.6], [cx + 22.2, cz, 0.42, 44.6]];
      for (const [ex, ez, ew, ed] of edges) { const g = new THREE.BoxGeometry(ew, 0.14, ed); g.translate(ex, 0.04, ez); curbGeos.push(g); }
    }
    const curbs = new THREE.Mesh(mergeGeometries(curbGeos), new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.9 }));
    this.root.add(curbs);
  }

  // ---------------------------------------------------------------- road markings
  _buildMarkings() {
    const white = [], yellow = [];
    const add = (arr, cx, cz, w, d, y = 0.03, rot = 0) => {
      const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); if (rot) g.rotateY(rot);
      g.translate(cx, y, cz); arr.push(g);
    };
    for (const r of ROADS) {
      for (let i = 0; i < ROADS.length - 1; i++) {
        const a = ROADS[i], b = ROADS[i + 1];
        const s = a + 11, e = b - 11, len = e - s, mid = (s + e) / 2;
        // --- road along Z at x = r (runs north-south)
        add(yellow, r - 0.22, mid, 0.15, len); add(yellow, r + 0.22, mid, 0.15, len);
        for (let z = s + 1; z < e - 2; z += 6) {
          add(white, r - 3.9, z + 1.5, 0.14, 3.0); add(white, r + 3.9, z + 1.5, 0.14, 3.0);
        }
        // --- road along X at z = r
        add(yellow, mid, r - 0.22, len, 0.15); add(yellow, mid, r + 0.22, len, 0.15);
        for (let x = s + 1; x < e - 2; x += 6) {
          add(white, x + 1.5, r - 3.9, 3.0, 0.14); add(white, x + 1.5, r + 3.9, 3.0, 0.14);
        }
      }
    }
    // Crosswalks + stop lines at every intersection
    for (const rx of ROADS) for (const rz of ROADS) {
      for (const side of [-1, 1]) {
        // crosswalk across N-S road (bars long along Z) at z = rz + side*10.6
        const cz0 = rz + side * 10.6;
        for (let k = -3.5; k <= 3.5; k += 1) add(white, rx + k * 2.0, cz0, 0.62, 2.6, 0.032);
        // stop line for traffic approaching the intersection: northbound lane (east side) stops south of intersection, etc.
        add(white, rx + 2.05 + 1.8, rz + side * 13.0, 3.5, 0.34, 0.032);
        add(white, rx - 4.05, rz + side * 13.0, 3.5, 0.34, 0.032);
        // crosswalk across E-W road at x = rx + side*10.6
        const cx0 = rx + side * 10.6;
        for (let k = -3.5; k <= 3.5; k += 1) add(white, cx0, rz + k * 2.0, 2.6, 0.62, 0.032);
        add(white, rx + side * 13.0, rz + 2.0, 3.5, 0.34, 0.032);
        add(white, rx + side * 13.0, rz - 4.05, 3.5, 0.34, 0.032);
      }
    }
    // Coastal parking strip hatch + arrows near pier? subtle
    const wm = new THREE.Mesh(mergeGeometries(white), new THREE.MeshBasicMaterial({ color: 0xe9e6dc, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const ym = new THREE.Mesh(mergeGeometries(yellow), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    wm.renderOrder = 1; ym.renderOrder = 1;
    this.root.add(wm, ym);
  }

  // ---------------------------------------------------------------- blocks
  _buildBlocks() {
    const specials = {
      '3,1': (cx, cz) => this._blockTower(cx, cz),
      '2,3': (cx, cz) => this._blockPark(cx, cz),
      '0,5': (cx, cz) => this._blockCasaRico(cx, cz),
      '4,5': (cx, cz) => this._blockHotelMirage(cx, cz),
      '5,5': (cx, cz) => this._blockCasino(cx, cz),
      '5,4': (cx, cz) => this._blockPoliceHQ(cx, cz),
      '1,5': (cx, cz) => this._blockFunland(cx, cz),
      '0,0': (cx, cz) => this._blockRadio(cx, cz),
    };
    for (let ix = 0; ix < 6; ix++) for (let iz = 0; iz < 6; iz++) {
      const cx = BLOCKS[ix], cz = BLOCKS[iz];
      const key = `${ix},${iz}`;
      const blk = { ix, iz, cx, cz, special: key };
      this.blocks.push(blk);
      if (specials[key]) { specials[key](cx, cz); blk.special = key; }
      else { blk.special = null; this._generateBlock(ix, iz, cx, cz, blk); }
    }
    // Billboards on carefully picked blocks (facing south +Z so they read from the beach side)
    const ads = [
      { title: 'VEX FOR MAYOR', sub: 'ONE CITY. ONE MIRAGE.', bg1: '#0d1a3a', bg2: '#1c2f65', accent: '#ffc24b', fg: '#ffffff', badge: 'VOTE' },
      { title: 'TACO LOCO', sub: 'LIVE A LITTLE. EAT A LOT.', bg1: '#ff8a3d', bg2: '#ff5535', accent: '#ffe9b8', fg: '#fff7e6', badge: '24H' },
      { title: 'MIRAGE FM 98.6', sub: 'YOUR SUNSET SOUNDTRACK', bg1: '#3a0f5c', bg2: '#ff2fb3', accent: '#27e6ff', fg: '#ffffff' },
      { title: 'K-BUST 104.7', sub: 'IF IT HAPPENS, WE ARE THERE FIRST.', bg1: '#181c26', bg2: '#7a1420', accent: '#ff4655', fg: '#ffffff', badge: 'LIVE' },
      { title: "MIKA'S GARAGE", sub: 'WE FIX WHAT YOU BREAK.', bg1: '#171a1f', bg2: '#3b3f46', accent: '#ffd23d', fg: '#ffffff' },
      { title: 'SOL BANK', sub: 'YOUR FUTURE, GUARANTEED.*', bg1: '#0b3b5c', bg2: '#1ba7b5', accent: '#ffe08a', fg: '#ffffff' },
      { title: 'SUNBURN COLA', sub: 'TASTE THE HEAT.', bg1: '#c2264b', bg2: '#ff7a45', accent: '#ffe66d', fg: '#fff7e6' },
      { title: 'VISIT MIRAGE BAY', sub: 'STAY FOR THE SUNSET. STAY OUT OF TROUBLE.', bg1: '#1c2f65', bg2: '#ff6f61', accent: '#ffe0a8', fg: '#ffffff' },
    ];
    const spots = [
      { ix: 1, iz: 2, ad: 0, width: 15, side: 'S', minH: 14 },
      { ix: 3, iz: 3, ad: 1, width: 14, side: 'S', minH: 12 },
      { ix: 0, iz: 4, ad: 2, width: 15, side: 'S', minH: 12 },
      { ix: 4, iz: 2, ad: 3, width: 14, side: 'W', minH: 14 },
      { ix: 2, iz: 4, ad: 4, width: 13, side: 'S', minH: 9 },
      { ix: 2, iz: 2, ad: 5, width: 14, side: 'E', minH: 14 },
      { ix: 4, iz: 3, ad: 6, width: 14, side: 'S', minH: 12 },
      { ix: 1, iz: 3, ad: 7, width: 14, side: 'N', minH: 12 },
      { ix: 2, iz: 1, ad: 0, width: 14, side: 'S', minH: 30 },
      { ix: 4, iz: 4, ad: 3, width: 12, side: 'E', minH: 12 },
    ];
    for (const sp of spots) this._placeBillboard(sp, ads[sp.ad]);
  }

  _placeBillboard({ ix, iz, width, side, minH, height = 3.4 }, ad) {
    const cx = BLOCKS[ix], cz = BLOCKS[iz];
    const blk = this.blocks.find(b => b.ix === ix && b.iz === iz);
    const bl = blk && blk.buildings ? blk.buildings : [];
    let top = minH;
    for (const b of bl) if (b.top > top) top = b.top;
    const rotY = side === 'S' ? 0 : side === 'N' ? Math.PI : side === 'W' ? -Math.PI / 2 : Math.PI / 2;
    let x = cx, z = cz;
    if (side === 'S') z = cz + 9.5;
    if (side === 'N') z = cz - 9.5;
    if (side === 'W') x = cx - 9.5;
    if (side === 'E') x = cx + 9.5;
    this.addBillboard(ad, { x, y: top + 2.7 + height / 2, z, width, rotY });
  }

  _signOnFace(b, side, text, color, { y = null, height = 1.5, offset = 0.1, xShift = 0, zShift = 0, vertical = false, sub = null, bg = null, border = false, font = 'Bebas Neue', weight = 400 }) {
    const yy = y ?? (b.y0 + Math.min(b.h * 0.62, 6.6));
    if (side === 'S') return this.addSign(text, color, { x: b.x + xShift, y: yy, z: b.z + b.d / 2 + offset + zShift, rotY: 0, height, vertical, sub, bg, border, font, weight });
    if (side === 'N') return this.addSign(text, color, { x: b.x + xShift, y: yy, z: b.z - b.d / 2 - offset - zShift, rotY: Math.PI, height, vertical, sub, bg, border, font, weight });
    if (side === 'E') return this.addSign(text, color, { x: b.x + b.w / 2 + offset + zShift, y: yy, z: b.z + xShift, rotY: Math.PI / 2, height, vertical, sub, bg, border, font, weight });
    return this.addSign(text, color, { x: b.x - b.w / 2 - offset - zShift, y: yy, z: b.z + xShift, rotY: -Math.PI / 2, height, vertical, sub, bg, border, font, weight });
  }

  _generateBlock(ix, iz, cx, cz, blk) {
    const rng = makeRng(9000 + ix * 977 + iz * 131);
    const zone = iz <= 1 ? 'downtown' : iz <= 3 ? 'midtown' : 'beach';
    const buildings = [];

    if (zone === 'downtown') {
      const glass = ['glass_blue', 'glass_dark', 'aqua_glass', 'bronze_glass', 'concrete', 'white_deco'];
      const layout = rng.pick(['tower', 'tower', 'single', 'pair']);
      const baseFloors = iz === 0 ? rng.int(15, 23) : rng.int(10, 18);
      if (layout === 'tower') {
        const podFloors = 1;
        const pod = this.addBuilding({ x: cx, z: cz, w: 35, d: 31, floors: podFloors, style: rng.pick(['concrete', 'white_deco']), roofProps: false });
        const st = rng.pick(glass); const fl = baseFloors;
        const tw = rng.range(21, 26), td = rng.range(18, 23);
        const ox = rng.range(-2.5, 2.5), oz = rng.range(-2.5, 2.5);
        const t = this.addBuilding({ x: cx + ox, z: cz + oz, w: tw, d: td, floors: fl, y0: pod.top, style: st, collider: false, roofProps: true });
        // decorative roof crown
        if (rng.chance(0.65)) {
          const cw = tw * 0.62, cd = td * 0.62;
          const c = this.addBuilding({ x: cx + ox, z: cz + oz, w: cw, d: cd, floors: 1, y0: t.top, style: st === 'concrete' ? 'glass_dark' : st, collider: false, roofProps: false });
          if (rng.chance(0.5)) this.addTrim(cx + ox, c.top + 0.5, cz + oz, cw * 0.5, 1.0, cd * 0.5, 0x2a3342);
        }
        buildings.push({ ...t, x: cx, z: cz, w: 30, d: 28, h: t.h, top: t.top, facadeZ: cz + 15.5 + 0.1 });
        // Neon crown band on some towers
        if (rng.chance(0.55)) {
          const col = rng.pick([0x27e6ff, 0xff3f90, 0xffc24b]);
          this._addNeonStrip(cx + ox, pod.top + t.h - 1.2, cz + oz, tw + 0.3, td + 0.3, col);
        }
      } else if (layout === 'single') {
        const st = rng.pick(glass);
        const w = rng.range(26, 31), d = rng.range(24, 29);
        const b = this.addBuilding({ x: cx + rng.range(-1, 1), z: cz + rng.range(-1, 1), w, d, floors: baseFloors, style: st });
        buildings.push(b);
        if (rng.chance(0.5)) this._addNeonStrip(b.x, b.top - 1.0, b.z, w + 0.3, d + 0.3, rng.pick([0x27e6ff, 0xff3f90]));
      } else {
        const stA = rng.pick(glass), stB = rng.pick(glass);
        const fA = Math.max(5, baseFloors - rng.int(2, 5)), fB = Math.max(6, baseFloors + rng.int(-2, 3));
        const bA = this.addBuilding({ x: cx - 8.7, z: cz + rng.range(-1, 1), w: 16.4, d: rng.range(24, 29), floors: fA, style: stA });
        const bB = this.addBuilding({ x: cx + 8.7, z: cz + rng.range(-1, 1), w: 16.4, d: rng.range(24, 29), floors: fB, style: stB });
        buildings.push(bA, bB);
      }
    } else if (zone === 'midtown') {
      const styles = ['teal_deco', 'coral_deco', 'cream_deco', 'brick', 'pastel_pink', 'lavender', 'white_deco', 'concrete', 'aqua_glass'];
      const layout = rng.pick(['pair', 'quad', 'single', 'pairZ']);
      if (layout === 'single') {
        const st = rng.pick(styles);
        const floors = rng.int(5, 9);
        const b = this.addBuilding({ x: cx, z: cz, w: rng.range(26, 30), d: rng.range(24, 28), floors, style: st, trimColor: 0xf5ead4 });
        // stepped deco crown
        if (rng.chance(0.7)) {
          const b2 = this.addBuilding({ x: cx, z: cz, w: b.w * 0.58, d: b.d * 0.58, floors: rng.int(1, 2), y0: b.top, style: st, collider: false, roofProps: false });
          this.addTrim(cx, b2.top + 0.2, cz, b2.w + 0.3, 0.4, b2.d + 0.3, 0xf5ead4);
        }
        buildings.push(b);
      } else if (layout === 'pair') {
        const f1 = rng.int(4, 8), f2 = rng.int(5, 9);
        buildings.push(this.addBuilding({ x: cx - 8.7, z: cz, w: 16.4, d: rng.range(24, 28), floors: f1, style: rng.pick(styles) }));
        buildings.push(this.addBuilding({ x: cx + 8.7, z: cz, w: 16.4, d: rng.range(24, 28), floors: f2, style: rng.pick(styles) }));
      } else if (layout === 'pairZ') {
        const f1 = rng.int(4, 7), f2 = rng.int(5, 9);
        buildings.push(this.addBuilding({ x: cx, z: cz - 8.7, w: rng.range(24, 28), d: 16.4, floors: f1, style: rng.pick(styles) }));
        buildings.push(this.addBuilding({ x: cx, z: cz + 8.7, w: rng.range(24, 28), d: 16.4, floors: f2, style: rng.pick(styles) }));
      } else {
        const opts = [[-8.9, -8.9], [8.9, -8.9], [-8.9, 8.9], [8.9, 8.9]];
        for (const [ox, oz] of opts) {
          buildings.push(this.addBuilding({ x: cx + ox, z: cz + oz, w: 16.4, d: 16.4, floors: rng.int(4, 8), style: rng.pick(styles) }));
        }
      }
      // facade signs on some midtown blocks
      const signPool = [['HOTEL', '#ff3f90', true], ['CINEMA', '#ffc24b', false], ['ARCADE', '#27e6ff', false], ['DINER', '#ff5a6e', false], ['RECORDS', '#27e6ff', false], ['BILLIARDS', '#ffc24b', false]];
      if (rng.chance(0.75) && buildings.length) {
        const b = rng.pick(buildings);
        const sgn = rng.pick(signPool);
        const side = rng.pick(['S', 'N', 'E', 'W']);
        this._signOnFace(b, side, sgn[0], sgn[1], { height: sgn[2] ? 4.4 : 1.5, vertical: sgn[2], y: sgn[2] ? b.y0 + b.h * 0.55 : b.y0 + 4.6, border: !sgn[2] });
      }
    } else {
      // beachfront: narrow colourful pastel rows
      const styles = ['pastel_pink', 'cream_deco', 'coral_deco', 'teal_deco', 'lavender', 'white_deco', 'aqua_pastel'];
      const layout = rng.pick(['row3', 'row3', 'pair', 'single']);
      if (layout === 'row3') {
        for (const ox of [-11.9, 0, 11.9]) {
          const floors = rng.int(3, 6);
          const st = rng.pick(styles);
          const b = this.addBuilding({ x: cx + ox, z: cz + rng.range(-1.5, 0.5), w: 11.3, d: rng.range(20, 25), floors, style: st });
          buildings.push(b);
        }
      } else if (layout === 'pair') {
        buildings.push(this.addBuilding({ x: cx - 9.2, z: cz, w: 17.4, d: rng.range(22, 26), floors: rng.int(3, 6), style: rng.pick(styles) }));
        buildings.push(this.addBuilding({ x: cx + 9.2, z: cz, w: 17.4, d: rng.range(22, 26), floors: rng.int(4, 7), style: rng.pick(styles) }));
      } else {
        const b = this.addBuilding({ x: cx, z: cz, w: 30, d: 24, floors: rng.int(4, 7), style: rng.pick(styles) });
        const b2 = this.addBuilding({ x: cx, z: cz, w: 16, d: 13, floors: 1, y0: b.top, style: b.style, collider: false, roofProps: false });
        buildings.push(b);
      }
      // storefront neon signs (south face = facing the beach road)
      const names = [['SURF SHACK', '#27e6ff'], ['TIKI BAR', '#ff9a3d'], ['PIZZA', '#ff5a5a'], ['MOTEL', '#ff3f90'], ['24H MART', '#5cf2ab'], ['CANTINA', '#ffc24b'], ['TATTOO', '#c78bff'], ['GYM', '#27e6ff'], ['PAWN + LOAN', '#ffc24b'], ['ALOHA', '#ff6f9f']];
      const chosen = [];
      const pool = rng.shuffle ? names : names;
      for (let k = 0; k < Math.min(2, buildings.length); k++) {
        const b = rng.pick(buildings);
        if (chosen.includes(b)) continue; chosen.push(b);
        const nm = rng.pick(names);
        const side = rng.pick(['S', 'S', 'S', 'N', 'E', 'W']);
        this._signOnFace(b, side, nm[0], nm[1], { height: 1.25, y: b.y0 + 4.2, border: true, bg: 'rgba(10,12,24,.82)' });
        if (rng.chance(0.6)) this._signOnFace(b, side, rng.pick(['OPEN', 'VACANCY', 'BAR']), rng.pick(['#ff3f90', '#27e6ff', '#ffc24b']), { height: 2.6, vertical: true, y: b.y0 + Math.min(b.h * 0.62, 9.5), xShift: rng.range(-b.w * 0.3, b.w * 0.3), offset: 0.12 });
        // awning over storefront
        const acol = rng.pick([0xff6f61, 0x1fb8b0, 0xffc24b, 0xff3f90, 0x2a9d9f]);
        if (side === 'S') this.addTrim(b.x, b.y0 + 3.25, b.z + b.d / 2 + 0.5, b.w * 0.72, 0.16, 1.05, acol);
        else if (side === 'N') this.addTrim(b.x, b.y0 + 3.25, b.z - b.d / 2 - 0.5, b.w * 0.72, 0.16, 1.05, acol);
      }
    }
    blk.buildings = buildings;
  }

  _addNeonStrip(cx, y, cz, w, d, colHex) {
    // four thin emissive bars around a roof line
    const col = new THREE.Color(colHex);
    const mat = new THREE.MeshBasicMaterial({ color: col.clone(), toneMapped: false });
    this.neonMats.push({ mat, day: 0.55, night: 2.2, isColorMat: true, base: col.clone() });
    const t = 0.28, h = 0.42;
    const geos = [];
    const mk = (x, z, ww, dd) => { const g = new THREE.BoxGeometry(ww, h, dd); g.translate(x, y, z); geos.push(g); };
    mk(cx, cz - d / 2, w, t); mk(cx, cz + d / 2, w, t); mk(cx - w / 2, cz, t, d); mk(cx + w / 2, cz, t, d);
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    this.root.add(mesh);
    return mesh;
  }

  // ============================================================ LANDMARK BLOCKS
  _blockTower(cx, cz) {
    // Podium + glass tower + rotating halo + spire. cx=30, cz=-90
    const podium = this.addBuilding({ x: cx, z: cz - 6, w: 36, d: 24, floors: 2, style: 'glass_dark', collider: true, roofProps: false, trimColor: 0xd8c9a8 });
    // Podium's building collider already added. Ensure forecourt (z -84..-68) stays open.
    const T = { x: cx, z: cz - 7.5 };
    const tower = this.addBuilding({ x: T.x, z: T.z, w: 24, d: 17, floors: 38, y0: podium.top, style: 'glass_dark', collider: false, roofProps: false });
    // silver vertical fins
    for (const fx of [-12, -4, 4, 12]) {
      this.addTrim(T.x + fx, podium.top + tower.h / 2, T.z + 8.62, 0.5, tower.h, 0.25, 0xd7deea);
    }
    // crown
    const crown = this.addBuilding({ x: T.x, z: T.z, w: 16, d: 11, floors: 2, y0: tower.top, style: 'glass_blue', collider: false, roofProps: false, trimColor: 0xffc24b });
    // spire
    const spireBase = crown.top;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.9, 15, 8), this.steelMat);
    spire.position.set(T.x, spireBase + 7.5, T.z); this.root.add(spire);
    this.beaconPositions.push(T.x, spireBase + 15.2, T.z);
    this.towerTop = { x: T.x, y: spireBase, z: T.z };

    // Rotating neon halo rings
    const ringMatA = new THREE.MeshBasicMaterial({ color: 0x27e6ff, toneMapped: false });
    const ringMatB = new THREE.MeshBasicMaterial({ color: 0xff3f90, toneMapped: false });
    this.windowMats.push({ mat: ringMatA, day: 0.6, night: 2.4, isColorMat: true, base: new THREE.Color(0x27e6ff) });
    this.windowMats.push({ mat: ringMatB, day: 0.6, night: 2.4, isColorMat: true, base: new THREE.Color(0xff3f90) });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(11, 0.26, 8, 72), ringMatA);
    ringA.rotation.x = Math.PI / 2; ringA.position.set(T.x, spireBase - 1.5, T.z);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.2, 8, 64), ringMatB);
    ringB.rotation.x = Math.PI / 2; ringB.rotation.z = 0.3; ringB.position.set(T.x, spireBase + 2.2, T.z);
    this.root.add(ringA, ringB);
    this.towerRings.push({ ringA, ringB, matA: ringMatA, matB: ringMatB });

    // huge MIRAGE neon on the podium roof facing south, plus vertical side sign
    this.addSign('MIRAGE', '#27e6ff', { x: cx, y: podium.top + 2.9, z: cz + 6.35, rotY: 0, height: 3.2, sub: 'VEXCORP INTERNATIONAL', weight: 400 });
    this.addSign('VEX', '#ff3f90', { x: cx + 12.15, y: podium.top + 13, z: cz - 1.0, rotY: Math.PI / 2, height: 7.5, vertical: true });
    this.addSign('VEX', '#ff3f90', { x: cx - 12.15, y: podium.top + 13, z: cz - 1.0, rotY: -Math.PI / 2, height: 7.5, vertical: true });

    // Forecourt: light concrete pad + decorative gold lines
    this.addRoofPlane(cx, 0.115, cz + 14.2, 31, 12.2, 0xd9cfbd);
    // planters & glass entrance canopy (clear lane x 20..40)
    this.addTrim(cx - 13.5, 0.65, cz + 10.2, 2.2, 1.1, 4.2, 0xe8e0d2);
    this.addTrim(cx + 13.5, 0.65, cz + 10.2, 2.2, 1.1, 4.2, 0xe8e0d2);
    this.addCollider(cx - 14.6, cx - 12.4, cz + 8.1, cz + 12.3, 1.3, 'planter', false);
    this.addCollider(cx + 12.4, cx + 14.6, cz + 8.1, cz + 12.3, 1.3, 'planter', false);
    // glass canopy at entrance
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x16334a, emissive: 0x1c9fd0, emissiveIntensity: 0.3, roughness: 0.2, metalness: 0.5 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(14, 0.25, 3.2), canopyMat);
    canopy.position.set(cx, 4.6, cz + 9.9); this.root.add(canopy);
    this.windowMats.push({ mat: canopyMat, day: 0.25, night: 1.3, isEmissive: true });
    this.addTrim(cx - 6.6, 2.35, cz + 9.0, 0.28, 4.5, 0.28, 0xd7deea);
    this.addTrim(cx + 6.6, 2.35, cz + 9.0, 0.28, 4.5, 0.28, 0xd7deea);
    // doors glow
    const doorMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false });
    doorMat.color.setScalar(0.7);
    this.neonMats.push({ mat: doorMat, day: 0.7, night: 1.7, isColorMat: true, base: new THREE.Color(0x9fe8ff) });
    const doors = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.6), doorMat);
    doors.position.set(cx, 1.9, cz + 6.08); this.root.add(doors);
    this.addSign('SOLSTICE LOBBY', '#ffd27a', { x: cx, y: 5.6, z: cz + 6.12, rotY: 0, height: 0.85 });
  }

  _blockPark(cx, cz) {
    // grass
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f8a55, roughness: 1 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(39, 39), grassMat);
    grass.rotation.x = -Math.PI / 2; grass.position.set(cx, 0.112, cz); grass.receiveShadow = true; this.root.add(grass);
    // paths (cross)
    const pathMat = new THREE.MeshStandardMaterial({ color: 0xd8c9ac, roughness: 0.95 });
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(39, 4), pathMat); p1.rotation.x = -Math.PI / 2; p1.position.set(cx, 0.12, cz);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(4, 39), pathMat); p2.rotation.x = -Math.PI / 2; p2.position.set(cx, 0.121, cz);
    this.root.add(p1, p2);
    // fountain
    const stone = new THREE.MeshStandardMaterial({ color: 0xd9d2c2, roughness: 0.85 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 0.9, 24), stone); basin.position.set(cx, 0.55, cz); basin.castShadow = true; this.root.add(basin);
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x2fb6d9, emissive: 0x27c8ff, emissiveIntensity: 0.25, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.9 });
    const water = new THREE.Mesh(new THREE.CylinderGeometry(5.15, 5.15, 0.1, 24), waterMat); water.position.set(cx, 0.99, cz); this.root.add(water);
    this.windowMats.push({ mat: waterMat, day: 0.25, night: 1.2, isEmissive: true });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 2.6, 12), stone); col.position.set(cx, 2.0, cz); col.castShadow = true; this.root.add(col);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 0.5, 0.5, 16), stone); bowl.position.set(cx, 3.3, cz); this.root.add(bowl);
    const sunMat = new THREE.MeshStandardMaterial({ color: 0xffc24b, emissive: 0xff9a3d, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.7 });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), sunMat); sun.position.set(cx, 4.15, cz); this.root.add(sun);
    this.windowMats.push({ mat: sunMat, day: 0.55, night: 1.6, isEmissive: true });
    this.fountain = { x: cx, z: cz, water };
    this.addCollider(cx - 5.9, cx + 5.9, cz - 5.9, cz + 5.9, 1.2, 'fountain', false);
    // trees (merged trunks + canopies) and colliders
    const rng = makeRng(31337);
    const trunkGeos = [], leafGeos = [];
    const spots = [[-15, -15], [14, -14], [-15, 15], [15, 14], [-10, -11], [11, 11], [-12, 10], [12, -10], [-16, -6], [16, 6], [-16, 5], [16, -5], [-6, -16], [6, 16], [5, -16], [-5, -16], [8, 8], [-8, -8]];
    for (const [ox, oz] of spots) {
      const x = cx + ox + rng.range(-1, 1), z = cz + oz + rng.range(-1, 1);
      if (Math.abs(ox) < 4 || Math.abs(oz) < 4) continue;
      const th = rng.range(2.4, 3.8);
      const tr = new THREE.CylinderGeometry(0.22, 0.34, th, 7); tr.translate(x, 0.1 + th / 2, z); trunkGeos.push(tr);
      const cr = rng.range(2.0, 3.0);
      const c1 = new THREE.IcosahedronGeometry(cr, 1); c1.scale(1, 0.85, 1); c1.translate(x, 0.1 + th + cr * 0.55, z); leafGeos.push(c1);
      const c2 = new THREE.IcosahedronGeometry(cr * 0.65, 1); c2.translate(x + rng.range(-1, 1), 0.1 + th + cr * 0.95, z + rng.range(-1, 1)); leafGeos.push(c2);
      this.addCollider(x - 0.5, x + 0.5, z - 0.5, z + 0.5, 3, 'tree', false);
    }
    const trunks = new THREE.Mesh(mergeGeometries(trunkGeos), new THREE.MeshStandardMaterial({ color: 0x6a4a33, roughness: 0.95 }));
    const leaves = new THREE.Mesh(mergeGeometries(leafGeos), new THREE.MeshStandardMaterial({ color: 0x2d7a4c, roughness: 0.9, flatShading: true }));
    trunks.castShadow = true; leaves.castShadow = true;
    this.root.add(trunks, leaves);
    // benches
    for (const [ox, oz, rot] of [[-8, 2.6, 0], [8, -2.6, 0], [2.6, -8, Math.PI / 2], [-2.6, 8, Math.PI / 2]]) {
      this.addTrim(cx + ox, 0.55, cz + oz, 2.4, 0.14, 0.6, 0x7a5434);
      this.addTrim(cx + ox, 0.3, cz + oz, 2.0, 0.4, 0.4, 0x3a3f4a);
    }
    this.addSign('PARQUE DEL SOL', '#ffd27a', { x: cx, y: 2.6, z: cz + 19.4, rotY: 0, height: 0.9, bg: 'rgba(10,16,20,.72)', border: true });
  }

  _blockCasaRico(cx, cz) {
    // Hero's apartment block. Start is at (cx, cz - 18.4) facing north.
    const b = this.addBuilding({ x: cx - 4, z: cz - 6, w: 28, d: 24, floors: 4, style: 'coral_deco', trimColor: 0xf7e6c8 });
    // stepped crown
    this.addBuilding({ x: cx - 4, z: cz - 6, w: 16, d: 13, floors: 1, y0: b.top, style: 'coral_deco', collider: false, roofProps: false, trimColor: 0xf7e6c8 });
    this._signOnFace(b, 'N', 'CASA RICO', '#ff4f8b', { height: 1.7, y: b.y0 + 8.4, border: true, bg: 'rgba(20,8,20,.78)', sub: 'APARTMENTS · ROOMS · NO REFUNDS' });
    this._signOnFace(b, 'N', 'VACANCY', '#27e6ff', { height: 3.0, vertical: true, y: b.y0 + 4.8, xShift: 9.8 });
    // awning + stoop on the north face (towards the street & hero's start)
    this.addTrim(cx - 4, 3.25, b.z - 12.55, 18, 0.18, 1.15, 0x1f8f8f);
    this.addTrim(cx - 4, 0.3, b.z - 12.75, 20, 0.3, 1.6, 0xe8dcc6);
    const doorMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false }); doorMat.color.setScalar(0.7);
    this.neonMats.push({ mat: doorMat, day: 0.7, night: 1.65, isColorMat: true, base: new THREE.Color(0xffe2a8) });
    const cdoors = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.5), doorMat); cdoors.position.set(cx - 4, 1.55, b.z - 12.06); cdoors.rotation.y = Math.PI; this.root.add(cdoors);
    // mailbox & lamp outside
    this.addTrim(cx + 7.8, 1.25, b.z - 12.7, 0.5, 0.95, 0.5, 0x1f8f8f);
    // courtyard on the east side: palms + planters (kept out of the start spot)
    this.addTrim(cx + 12.6, 0.6, cz - 3, 3.6, 0.95, 12.5, 0xe8dcc6);
    this.addCollider(cx + 10.8, cx + 14.4, cz - 9.6, cz + 3.6, 1.1, 'planter', false);
    this._roofBillboard = { x: cx, z: cz, top: b.top };
    // rooftop AC & water tank are automatic. Add laundry lines? skip.
    this.casaRico = b;
  }

  _blockHotelMirage(cx, cz) {
    // grand pastel hotel with pool courtyard on the south side
    const b = this.addBuilding({ x: cx, z: cz - 9, w: 25, d: 22, floors: 12, style: 'pastel_pink', trimColor: 0xfff0e4 });
    const top1 = this.addBuilding({ x: cx, z: cz - 9, w: 17, d: 15, floors: 3, y0: b.top, style: 'pastel_pink', collider: false, roofProps: false, trimColor: 0xfff0e4 });
    const top2 = this.addBuilding({ x: cx, z: cz - 9, w: 9, d: 8, floors: 1, y0: top1.top, style: 'cream_deco', collider: false, roofProps: false, trimColor: 0xfff0e4 });
    // roof neon sign facing the sea (+Z) and another facing north
    this.addSign('HOTEL MIRAGE', '#ff3f90', { x: cx, y: top1.top + 2.8, z: cz + 0.6, rotY: 0, height: 2.8, sub: 'OCEANFRONT · POOL · VACANCY', border: false });
    this.addSign('HOTEL', '#27e6ff', { x: cx - 6.2, y: b.y0 + 22, z: b.z + 11.1 + 0.05, rotY: 0, height: 6.2, vertical: true });
    this.addSign('MIRAGE', '#ff3f90', { x: cx + 6.2, y: b.y0 + 22, z: b.z + 11.1 + 0.05, rotY: 0, height: 6.2, vertical: true });
    // ring neon above entrance
    this._addNeonStrip(cx, b.top - 1.0, cz - 9, 25.4, 22.4, 0xff3f90);
    // entrance canopy
    this.addTrim(cx, 4.4, b.z + 11.9, 12, 0.25, 2.6, 0xfff0e4);
    this.addTrim(cx - 5.6, 2.2, b.z + 12.4, 0.3, 4.3, 0.3, 0xd7b8b0); this.addTrim(cx + 5.6, 2.2, b.z + 12.4, 0.3, 4.3, 0.3, 0xd7b8b0);
    const doorMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false }); doorMat.color.setScalar(0.7);
    this.neonMats.push({ mat: doorMat, day: 0.7, night: 1.65, isColorMat: true, base: new THREE.Color(0xffe2a8) });
    const doors = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.2), doorMat); doors.position.set(cx, 1.8, b.z + 11.05); this.root.add(doors);
    // pool courtyard z ~ cz+3 .. cz+18
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xeadbc2, roughness: 0.9 });
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(36, 16), deckMat); deck.rotation.x = -Math.PI / 2; deck.position.set(cx, 0.115, cz + 11); this.root.add(deck);
    const poolMat = new THREE.MeshStandardMaterial({ color: 0x1fb3cf, emissive: 0x27d6ff, emissiveIntensity: 0.3, roughness: 0.12, metalness: 0.25 });
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.5), poolMat); pool.rotation.x = -Math.PI / 2; pool.position.set(cx - 5, 0.125, cz + 11.5); this.root.add(pool);
    this.windowMats.push({ mat: poolMat, day: 0.3, night: 1.15, isEmissive: true });
    this.addCollider(cx - 11.6, cx + 1.6, cz + 8.1, cz + 14.9, 0.5, 'pool', false);
    this.pool = { x: cx - 5, z: cz + 11.5, w: 13, d: 6.5 };
    // pool umbrellas + loungers as trims
    for (const [ux, uz, col] of [[cx + 5.5, cz + 10.2, 0xffc24b], [cx + 9.5, cz + 12.8, 0x1fb8b0], [cx + 4.5, cz + 14.2, 0xff6f61]]) {
      this.addTrim(ux, 1.3, uz, 0.09, 2.4, 0.09, 0xf0ece2);
      this._addUmbrellaTop(ux, 2.6, uz, 2.1, col);
      this.addTrim(ux + 1.5, 0.35, uz, 0.8, 0.22, 1.9, 0xf4ede0);
    }
    this._signOnFace(b, 'W', 'MIRAGE', '#27e6ff', { height: 4.4, vertical: true, y: b.y0 + 20, xShift: 0 });
    this.hotelMirage = b;
  }

  _blockCasino(cx, cz) {
    const b = this.addBuilding({ x: cx, z: cz - 5, w: 34, d: 24, floors: 4, style: 'cream_deco', trimColor: 0xffd98a });
    const crown = this.addBuilding({ x: cx, z: cz - 5, w: 20, d: 14, floors: 2, y0: b.top, style: 'coral_deco', collider: false, roofProps: false, trimColor: 0xffd98a });
    this.addBuilding({ x: cx, z: cz - 5, w: 10, d: 7, floors: 1, y0: crown.top, style: 'cream_deco', collider: false, roofProps: false, trimColor: 0xffd98a });
    // gold trims along roof edges
    this.addTrim(cx, b.top + 0.2, cz - 5, 34.6, 0.45, 24.6, 0xffc24b);
    // sunburst marquee
    this.addSign('EL SOL', '#ffc24b', { x: cx, y: crown.top + 2.6, z: cz + 2.6, rotY: 0, height: 3.4, sub: 'CASINO · HOTEL · ALL YOU CAN DREAM', border: true, bg: 'rgba(36,8,24,.86)' });
    this.addSign('CASINO', '#ff3f90', { x: cx + 0.0, y: b.y0 + 5.4, z: b.z + 12.16, rotY: 0, height: 1.7, border: true, bg: 'rgba(36,8,24,.8)' });
    this.addSign('JACKPOT', '#27e6ff', { x: cx - 15.3, y: b.y0 + 9.8, z: cz - 13.0, rotY: -Math.PI / 2, height: 2.6, vertical: true });
    // giant coin / sun disc above the marquee
    const coinMat = new THREE.MeshBasicMaterial({ color: 0xffc24b, toneMapped: false }); coinMat.color.setScalar(0.7);
    this.neonMats.push({ mat: coinMat, day: 0.7, night: 1.9, isColorMat: true, base: new THREE.Color(0xffc24b) });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.3, 28), new THREE.MeshStandardMaterial({ color: 0xffc24b, emissive: 0xffb02e, emissiveIntensity: 0.55, metalness: 0.8, roughness: 0.25 }));
    coin.rotation.x = Math.PI / 2; coin.position.set(cx - 11.5, crown.top + 2.6, cz + 2.9); this.root.add(coin);
    this.windowMats.push({ mat: coin.material, day: 0.5, night: 1.4, isEmissive: true });
    // red carpet entrance
    this.addTrim(cx, 0.13, b.z + 12.0 + 3.5, 5.5, 0.05, 9.0, 0xb0233a);
    this.addTrim(cx - 5.5, 2.2, b.z + 13.6, 0.3, 4.3, 0.3, 0xffd98a); this.addTrim(cx + 5.5, 2.2, b.z + 13.6, 0.3, 4.3, 0.3, 0xffd98a);
    this.addTrim(cx, 4.45, b.z + 13.0, 13, 0.3, 3.6, 0xb0233a);
    this.casino = b;
  }

  _blockPoliceHQ(cx, cz) {
    const b = this.addBuilding({ x: cx, z: cz - 2, w: 28, d: 24, floors: 7, style: 'concrete', trimColor: 0xdfe6f0 });
    this.addBuilding({ x: cx, z: cz - 2, w: 18, d: 15, floors: 2, y0: b.top, style: 'glass_blue', collider: false, roofProps: true, trimColor: 0xdfe6f0 });
    this._signOnFace(b, 'W', 'MIRAGE BAY POLICE', '#7db4ff', { height: 1.7, y: b.y0 + 12.4, border: true, bg: 'rgba(8,16,36,.84)' });
    this._signOnFace(b, 'W', 'POLICE', '#27e6ff', { height: 4.6, vertical: true, y: b.y0 + 6.4, xShift: -8, zShift: 0 });
    this._signOnFace(b, 'S', 'TO PROTECT & SERVE', '#ffc24b', { height: 1.0, y: b.y0 + 5.4 });
    // blue neon strip on the roofline
    this._addNeonStrip(cx, b.top - 0.9, cz - 2, 28.3, 24.3, 0x3f8cff);
    // steps
    this.addTrim(cx, 0.25, b.z + 12.5, 16, 0.5, 2.2, 0xcfd6e0);
    this.addTrim(cx, 0.5, b.z + 12.1, 10, 0.5, 1.4, 0xcfd6e0);
    this.policeHQ = b;
  }

  _blockFunland(cx, cz) {
    const b1 = this.addBuilding({ x: cx - 8.6, z: cz - 4, w: 17.2, d: 24, floors: 4, style: 'teal_deco', trimColor: 0xf3e4c3 });
    const b2 = this.addBuilding({ x: cx + 8.8, z: cz - 4, w: 16.6, d: 24, floors: 3, style: 'cream_deco', trimColor: 0xfff5dd });
    this._signOnFace(b1, 'S', 'FUNLAND', '#ff3f90', { height: 1.9, y: b1.y0 + 9.6, border: true, bg: 'rgba(14,10,34,.84)', sub: 'ARCADE · PINBALL · SKEEBALL' });
    this._signOnFace(b1, 'S', 'ARCADE', '#27e6ff', { height: 3.6, vertical: true, y: b1.y0 + 5.2, xShift: -5.5 });
    this._signOnFace(b2, 'S', 'TACO LOCO', '#ff9a3d', { height: 1.7, y: b2.y0 + 4.6, border: true, bg: 'rgba(40,14,4,.84)', sub: 'LIVE A LITTLE. EAT A LOT.' });
    this.addTrim(b1.x, b1.y0 + 3.2, b1.z + 12.6, 14, 0.18, 1.1, 0xff3f90);
    this.addTrim(b2.x, b2.y0 + 3.2, b2.z + 12.6, 13.5, 0.18, 1.1, 0x1fb8b0);
    // giant taco disc on the roof of Taco Loco
    const tacoMat = new THREE.MeshStandardMaterial({ color: 0xffc24b, emissive: 0xff9a3d, emissiveIntensity: 0.4, roughness: 0.5 });
    const taco = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 24, 1, false, 0, Math.PI), tacoMat);
    taco.rotation.z = Math.PI / 2; taco.rotation.y = 0; taco.position.set(b2.x, b2.top + 1.6, b2.z + 4); this.root.add(taco);
    this.windowChk = true; this.windowMats.push({ mat: tacoMat, day: 0.3, night: 1.3, isEmissive: true });
    this.addBillboard({ title: 'TACO LOCO', sub: 'LIVE A LITTLE. EAT A LOT.', bg1: '#ff8a3d', bg2: '#ff5535', accent: '#ffe9b8', fg: '#fff7e6', badge: '24H' }, { x: b2.x, y: b2.top + 4.2, z: b2.z + 8.5, width: 11.5, rotY: 0 });
  }

  _blockRadio(cx, cz) {
    const b = this.addBuilding({ x: cx, z: cz, w: 28, d: 26, floors: 11, style: 'white_deco', trimColor: 0xd8d8e0 });
    this.addBuilding({ x: cx, z: cz, w: 17, d: 15, floors: 2, y0: b.top, style: 'white_deco', collider: false, roofProps: false, trimColor: 0xd8d8e0 });
    // radio mast
    const mastH = 34;
    this.addDark(cx, b.top + 5.6 + mastH / 2, cz, 0.55, mastH, 0.55);
    for (let k = 0; k < 4; k++) {
      const w = 5.6 - k * 1.1, y = b.top + 10 + k * 8;
      this.addDark(cx, y, cz, w, 0.16, 0.16);
    }
    this.beaconPositions.push(cx, b.top + 5.6 + mastH + 0.4, cz);
    this.addSign('K-BUST 104.7', '#ff4655', { x: cx, y: b.top + 4.2, z: cz + 13.3, rotY: 0, height: 2.2, border: true, bg: 'rgba(18,8,12,.86)', sub: 'NEWS · TRAFFIC · TROUBLE' });
    this._signOnFace(b, 'W', 'K-BUST', '#ff4655', { height: 5.4, vertical: true, y: b.y0 + 21, xShift: 0 });
    this.windowMats.push({ mat: new THREE.MeshBasicMaterial({ color: 0xff3030 }), day: 0.4, night: 2, isColorMat: true, base: new THREE.Color(0xff3030) });
  }

  // ============================================================ OUTSIDE LANDMARKS
  _buildLandmarksOutside() {
    this._buildPier();
    this._buildFerris();
    this._buildLighthouse();
    this._buildBeachExtras();
  }

  _buildPier() {
    const P = PIER;
    // wooden deck
    const wc = makeCanvas(256, 256), g = wc.getContext('2d');
    g.fillStyle = '#a8764b'; g.fillRect(0, 0, 256, 256);
    const rng = makeRng(88);
    for (let y = 0; y < 256; y += 16) {
      g.fillStyle = `rgba(${rng.chance(0.5) ? '255,225,180' : '40,20,5'},${rng.range(0.04, 0.16)})`; g.fillRect(0, y, 256, 16);
      g.fillStyle = 'rgba(30,16,6,.55)'; g.fillRect(0, y, 256, 2);
      for (let x = 0; x < 256; x += 64) { if (rng.chance(0.7)) { g.fillStyle = 'rgba(30,16,6,.5)'; g.fillRect(x + rng.range(-20, 20), y, 2, 16); } }
      for (let k = 0; k < 8; k++) { g.fillStyle = `rgba(20,10,4,${rng.range(0.1, 0.3)})`; g.fillRect(rng.range(0, 256), y + rng.range(2, 14), rng.range(4, 20), 1.5); }
    }
    const woodTex = canvasTex(wc, { repeat: true, aniso: 8 }); woodTex.repeat.set(3, 10);
    const deckMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(P.x2 - P.x1, 0.42, P.z2 - P.z1), deckMat);
    deck.position.set(0, 0.1 - 0.21, (P.z1 + P.z2) / 2);
    deck.receiveShadow = true; this.root.add(deck);
    // piles
    const pileMat = new THREE.MeshStandardMaterial({ color: 0x5d4433, roughness: 0.95 });
    const pileGeos = [];
    for (let z = P.z1 + 4; z <= P.z2; z += 6) for (const x of [P.x1 + 0.5, P.x2 - 0.5]) {
      const c = new THREE.CylinderGeometry(0.34, 0.38, 3.2, 7); c.translate(x, -1.2, z); pileGeos.push(c);
    }
    this.root.add(new THREE.Mesh(mergeGeometries(pileGeos), pileMat));

    // railings (left, right, back; leave front open to beach)
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.8 });
    const railGeos = [];
    const addPost = (x, z, h = 1.05) => { const b = new THREE.BoxGeometry(0.14, h, 0.14); b.translate(x, 0.1 + h / 2, z); railGeos.push(b); };
    const addRail = (x, y, z, w, d) => { const b = new THREE.BoxGeometry(w, 0.12, d); b.translate(x, y, z); railGeos.push(b); };
    for (let z = P.z1 + 1; z <= P.z2 - 0.4; z += 3.6) { addPost(P.x1 + 0.25, z); addPost(P.x2 - 0.25, z); }
    addRail(P.x1 + 0.25, 1.12, (P.z1 + P.z2) / 2, 0.14, P.z2 - P.z1);
    addRail(P.x1 + 0.25, 0.65, (P.z1 + P.z2) / 2, 0.08, P.z2 - P.z1);
    addRail(P.x2 - 0.25, 1.12, (P.z1 + P.z2) / 2, 0.14, P.z2 - P.z1);
    addRail(P.x2 - 0.25, 0.65, (P.z1 + P.z2) / 2, 0.08, P.z2 - P.z1);
    for (let x = P.x1 + 0.25; x <= P.x2; x += 3.6) addPost(x, P.z2 - 0.4);
    addRail(0, 1.12, P.z2 - 0.4, P.x2 - P.x1, 0.14);
    addRail(0, 0.65, P.z2 - 0.4, P.x2 - P.x1, 0.08);
    // entry arch at z = 207
    for (const x of [P.x1 + 0.6, P.x2 - 0.6]) addPost(x, 207, 7.2);
    addRail(0, 7.1, 207, P.x2 - P.x1, 0.25);
    this.root.add(new THREE.Mesh(mergeGeometries(railGeos), railMat));
    // arch sign
    this.addSign('PIER 9', '#27e6ff', { x: 0, y: 8.1, z: 206.85, rotY: Math.PI, height: 2.9, sub: 'MARINA · CHARTERS · FRESH FISH', border: true, bg: 'rgba(8,14,32,.86)' });
    this.addSign('PIER 9', '#ff3f90', { x: 0, y: 8.1, z: 207.15, rotY: 0, height: 2.9, sub: 'MARINA · CHARTERS · FRESH FISH', border: true, bg: 'rgba(8,14,32,.86)' });
    // ticket kiosk on the east side near the end
    const kioskMat = new THREE.MeshStandardMaterial({ color: 0xf1e3c8, roughness: 0.85 });
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.8, 3.6), kioskMat); kiosk.position.set(6.9, 1.5, 251.5); kiosk.castShadow = true; this.root.add(kiosk);
    const kroof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 1.3, 4), new THREE.MeshStandardMaterial({ color: 0xff5a6e, roughness: 0.7 })); kroof.rotation.y = Math.PI / 4; kroof.position.set(6.9, 3.55, 251.5); this.root.add(kroof);
    this.addCollider(5.4, 8.4, 249.6, 253.4, 4, 'kiosk', false);
    this.addSign('TICKETS', '#ffc24b', { x: 6.9, y: 2.45, z: 249.64, rotY: Math.PI, height: 0.55 });
    // crates & barrels on the west side
    for (const [x, z, s] of [[-7.2, 244, 1.2], [-6.9, 246.2, 1.0], [-7.4, 252, 1.3], [-6.0, 253.4, 0.9]]) {
      this.addTrim(x, 0.1 + s / 2, z, s, s, s, 0xa87848);
    }
    this.addCollider(-8.0, -5.4, 243, 254, 2.5, 'crates', false);
    this._pierPierLights = [[-8.2, 212], [8.2, 212], [-8.2, 226], [8.2, 226], [-8.2, 240], [8.2, 240], [-8.2, 254], [8.2, 254]];
    // boats moored around the pier (animated bobbing)
    this._addBoat(-15, 219, 0.15, 'Coral Runner', 0x1fa9b8, 0xfff3df);
    this._addBoat(15, 233, Math.PI + 0.1, 'La Sirena', 0xff6f61, 0xfff3df);
    this._addBoat(-16, 243, -0.08, 'Tipsy Tuna', 0xffc24b, 0x25324a);
    this._addBoat(17, 250, Math.PI - 0.1, 'Noche Sol', 0x7c56d9, 0xfff3df);
    this._addBoat(-28, 228, 0.2, 'Sea Vega', 0xeef1f5, 0x27a9c0);
  }

  _addBoat(x, z, rotY, name, hullHex, cabinHex) {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: hullHex, roughness: 0.45, metalness: 0.15 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: cabinHex, roughness: 0.5 });
    // hull: squat elongated box + pointed bow
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 6.2), hullMat); hull.position.y = 0.15; g.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.6, 4), hullMat); bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 0.42); bow.position.set(0, 0.18, -4.2); g.add(bow);
    const deckTop = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.14, 6.24), whiteMat); deckTop.position.y = 0.7; g.add(deckTop);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 2.5), whiteMat); cabin.position.set(0, 1.38, 0.8); g.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.55, 1.7), new THREE.MeshStandardMaterial({ color: 0x16334a, roughness: 0.15, metalness: 0.5 })); glass.position.set(0, 1.55, 0.55); g.add(glass);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.1, 2.7), hullMat); roof.position.set(0, 2.08, 0.8); g.add(roof);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6), whiteMat); mast.position.set(0, 3.7, 0.4); g.add(mast);
    g.position.set(x, WATER_Y + 0.15, z); g.rotation.y = rotY;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.root.add(g);
    this.boats.push({ group: g, baseY: WATER_Y + 0.15, phase: this.boats.length * 1.7, x, z, rotY });
  }

  _buildFerris() {
    const F = FERRIS;
    const g = new THREE.Group();
    const R = 17.5, hubY = 23.5;
    g.position.set(F.x, 0.1, F.z);
    // supports (A-frame in XY? wheel plane XY, so supports spread along Z)
    const supMat = new THREE.MeshStandardMaterial({ color: 0xe9edf5, roughness: 0.5, metalness: 0.4 });
    for (const sz of [-2.2, 2.2]) {
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.65, 29, 0.65), supMat);
        leg.position.set(sx * 5.2, 12.8, sz);
        leg.rotation.z = sx * -0.19;
        leg.castShadow = true; g.add(leg);
      }
    }
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x394150, roughness: 0.85 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(15, 1.2, 7.5), baseMat); base.position.y = 0.6; g.add(base);
    // wheel group rotates around Z
    const wheel = new THREE.Group(); wheel.position.set(0, hubY, 0); g.add(wheel);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xf0f3f8, roughness: 0.45, metalness: 0.4 });
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3.4, 16), rimMat); hub.rotation.x = Math.PI / 2; wheel.add(hub);
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 3.8, 12), new THREE.MeshStandardMaterial({ color: 0xffc24b, metalness: 0.6, roughness: 0.3 })); hubCap.rotation.x = Math.PI / 2; wheel.add(hubCap);
    for (let side = -1; side <= 1; side += 2) {
      const zz = side * 1.55;
      const torus = new THREE.Mesh(new THREE.TorusGeometry(R, 0.34, 8, 80), rimMat); torus.position.z = zz; wheel.add(torus);
      const torusIn = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.2, 6, 64), rimMat); torusIn.position.z = zz; wheel.add(torusIn);
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * TAU;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, R, 0.16), rimMat);
        spoke.position.set(Math.cos(ang) * R / 2, Math.sin(ang) * R / 2, zz); spoke.rotation.z = ang - Math.PI / 2; wheel.add(spoke);
      }
    }
    // connecting spacers
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * TAU;
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 3.1), rimMat);
      s.position.set(Math.cos(ang) * R, Math.sin(ang) * R, 0); wheel.add(s);
    }
    // neon rings on rim (will glow at night)
    const neonCols = [0xff3f90, 0x27e6ff, 0xffc24b, 0x9a6bff];
    const neonMatA = new THREE.MeshBasicMaterial({ color: 0xff3f90, toneMapped: false });
    const neonMatB = new THREE.MeshBasicMaterial({ color: 0x27e6ff, toneMapped: false });
    this.neonMats.push({ mat: neonMatA, day: 0.8, night: 2.1, isColorMat: true, base: new THREE.Color(0xff3f90) });
    this.neonMats.push({ mat: neonMatB, day: 0.8, night: 2.1, isColorMat: true, base: new THREE.Color(0x27e6ff) });
    for (const s of [-1, 1]) {
      const n1 = new THREE.Mesh(new THREE.TorusGeometry(R + 0.42, 0.14, 6, 80), neonMatA); n1.position.z = s * 1.9; wheel.add(n1);
      const n2 = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.1, 6, 64), neonMatB); n2.position.z = s * 1.9; wheel.add(n2);
    }
    // gondolas: children of wheel positioned on rim, counter-rotated to stay upright
    const gondolas = [];
    const gCols = [0xff5a6e, 0x27e6ff, 0xffc24b, 0x9a6bff, 0x5cf2ab, 0xff8a3d];
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * TAU;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(ang) * (R + 0.2), Math.sin(ang) * (R + 0.2), 0);
      const col = gCols[k % gCols.length];
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.0, 2.5), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55 }));
      cabin.position.y = -1.9; pivot.add(cabin);
      const glassM = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.7, 2.56), new THREE.MeshStandardMaterial({ color: 0x16334a, roughness: 0.2, metalness: 0.4 })); glassM.position.y = -1.55; pivot.add(glassM);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 2.8), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 })); cap.position.y = -0.86; pivot.add(cap);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), rimMat); arm.position.y = -0.45; pivot.add(arm);
      wheel.add(pivot);
      gondolas.push(pivot);
    }
    this.root.add(g);
    // sign
    this.addSign('SUN WHEEL', '#ffc24b', { x: F.x, y: 46.5, z: F.z + 0.2, rotY: 0, height: 2.6, border: true, bg: 'rgba(26,8,24,.84)' });
    this.addSign('SUN WHEEL', '#ffc24b', { x: F.x, y: 46.5, z: F.z - 0.2, rotY: Math.PI, height: 2.6, border: true, bg: 'rgba(26,8,24,.84)' });
    // lattice arch over entrance
    this.addCollider(F.x - 7.5, F.x + 7.5, F.z - 3.8, F.z + 3.8, 4, 'ferris', false);
    this.ferris = { wheel, gondolas, angle: 0, x: F.x, z: F.z };
  }

  _buildLighthouse() {
    const L = LIGHTHOUSE; // 177, 202
    // octagonal concrete apron
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.9 });
    const apron = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.2, 0.3, 24), apronMat);
    apron.position.set(L.x, 0.08, L.z + 2); apron.receiveShadow = true; this.root.add(apron);
    // painted compass ring
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc24b, toneMapped: false }); ringMat.color.setScalar(0.75);
    this.neonMats.push({ mat: ringMat, day: 0.75, night: 1.6, isColorMat: true, base: new THREE.Color(0xffc24b) });
    const ring = new THREE.Mesh(new THREE.RingGeometry(7.6, 8.1, 40), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.set(L.x, 0.24, L.z + 2); this.root.add(ring);
    // tower: striped tapered cylinder
    const tc = makeCanvas(64, 256), tg = tc.getContext('2d');
    const bands = 6;
    for (let i = 0; i < bands; i++) { tg.fillStyle = i % 2 ? '#d8374a' : '#f4efe4'; tg.fillRect(0, i * 256 / bands, 64, 256 / bands + 1); }
    for (let i = 0; i < 500; i++) { tg.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + Math.random() * 0.05})`; tg.fillRect(Math.random() * 64, Math.random() * 256, 3, 2); }
    const stripeTex = canvasTex(tc, { repeat: true }); stripeTex.wrapS = THREE.RepeatWrapping;
    const towerMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.8 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.3, 23, 20), towerMat);
    tower.position.set(L.x, 0.22 + 11.5, L.z + 2.4); tower.castShadow = true; this.root.add(tower);
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.8, 1.3, 20), new THREE.MeshStandardMaterial({ color: 0xb9b3a6, roughness: 0.9 }));
    baseRing.position.set(L.x, 0.85, L.z + 2.4); this.root.add(baseRing);
    // gallery
    const gal = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 2.6, 0.5, 20), new THREE.MeshStandardMaterial({ color: 0x2a3140, roughness: 0.6, metalness: 0.4 }));
    gal.position.set(L.x, 23.9, L.z + 2.4); this.root.add(gal);
    // lantern room: emissive glass
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0xfff2c2, emissive: 0xffd36a, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.1 });
    this.windowMats.push({ mat: lanternMat, day: 0.4, night: 2.4, isEmissive: true });
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 2.6, 12), lanternMat); lantern.position.set(L.x, 25.5, L.z + 2.4); this.root.add(lantern);
    // mullions
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; this.addDark(L.x + Math.cos(a) * 1.58, 25.5, L.z + 2.4 + Math.sin(a) * 1.58, 0.14, 2.6, 0.14); }
    // dome + finial
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.5, metalness: 0.3 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.8, 16, 10, 0, TAU, 0, Math.PI / 2), domeMat); dome.position.set(L.x, 26.8, L.z + 2.4); this.root.add(dome);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.4, 8), domeMat); finial.position.set(L.x, 29.3, L.z + 2.4); this.root.add(finial);
    // rotating beam group with two opposite cones
    const beam = new THREE.Group(); beam.position.set(L.x, 25.5, L.z + 2.6); this.root.add(beam);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    for (const s of [1, -1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(7.5, 105, 20, 1, true), beamMat);
      cone.rotation.x = -s * Math.PI / 2; // cone tip along +Z? default cone along +Y, tip at +h/2... open ended
      cone.position.set(0, 0, s * 52.5);
      beam.add(cone);
    }
    this.lighthouse = { beam, beamMat, lanternMat, x: L.x, z: L.z + 2.4, angle: 0 };
    this.addCollider(L.x - 3.5, L.x + 3.5, L.z - 1.2, L.z + 6.0, 24, 'lighthouse', false);
    // rocks around the back and sides of the apron
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c5f68, roughness: 0.95, flatShading: true });
    const rocks = [];
    const rng = makeRng(707);
    const rockPos = [[-11, 10, 3.5], [-7, 13.5, 3], [0, 14.5, 3.6], [7, 13.8, 3.2], [11.5, 10.5, 3.4], [-13, 5.5, 2.6], [13, 5.5, 2.8], [-14, 0.5, 2.2], [14.2, 1, 2.4], [-10.5, -5.5, 1.6], [11.2, -5.2, 1.8]];
    for (const [ox, oz, s] of rockPos) {
      const geo = new THREE.DodecahedronGeometry(s, 0);
      const m = new THREE.Mesh(geo, rockMat);
      m.position.set(L.x + ox, 0.1 + s * 0.25, L.z + oz); m.rotation.set(rng.range(0, 3), rng.range(0, 3), rng.range(0, 3)); m.scale.set(1.2, 0.65, 1.0); m.castShadow = true; rocks.push(m); this.root.add(m);
    }
    // bench + sign
    this.addSign('OLD LIGHTHOUSE', '#ffc24b', { x: L.x - 6.5, y: 2.6, z: L.z - 8.2, rotY: -0.5, height: 1.0, bg: 'rgba(14,12,20,.82)', border: true, sub: 'EST. 1926 · KEEP THE LIGHT ON' });
    this.addTrim(L.x - 6.4, 0.5, L.z - 8.0, 0.25, 0.8, 0.25, 0x5d4433);
  }

  _buildBeachExtras() {
    // sand plane z 196..214
    const sc = makeCanvas(256, 256), g = sc.getContext('2d');
    g.fillStyle = '#e6c48b'; g.fillRect(0, 0, 256, 256);
    const rng = makeRng(123);
    for (let i = 0; i < 1600; i++) {
      const c = rng.chance(0.5) ? '255,240,205' : '150,110,60';
      g.fillStyle = `rgba(${c},${rng.range(0.05, 0.2)})`; g.fillRect(rng.range(0, 256), rng.range(0, 256), rng.range(1, 4), rng.range(1, 3));
    }
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(140,100,55,${rng.range(0.08, 0.2)})`; g.lineWidth = rng.range(1, 2.2);
      g.beginPath(); const y = rng.range(0, 256); g.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 6);
      g.stroke();
    }
    const sandTex = canvasTex(sc, { repeat: true, aniso: 8 }); sandTex.repeat.set(24, 2.4);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(392, 18), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.045, 205); sand.receiveShadow = true; this.root.add(sand);
    // curvy shoreline sand lip + foam strip
    const fc = makeCanvas(256, 64), fg = fc.getContext('2d');
    fg.clearRect(0, 0, 256, 64);
    for (let i = 0; i < 3; i++) {
      fg.strokeStyle = `rgba(255,255,255,${0.55 - i * 0.15})`; fg.lineWidth = 5 - i;
      fg.beginPath();
      for (let x = 0; x <= 256; x += 8) { const y = 12 + i * 12 + Math.sin(x * 0.06 + i * 1.3) * 5 + Math.sin(x * 0.13 + i) * 2; if (x === 0) fg.moveTo(x, y); else fg.lineTo(x, y); }
      fg.stroke();
    }
    const foamTex = canvasTex(fc, { repeat: true }); foamTex.wrapS = THREE.RepeatWrapping; foamTex.repeat.set(26, 1);
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(392, 5.5), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.85, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.05, 212.6); this.root.add(foam);
    this.foam = foam; this.foamTex = foamTex;

    // beach umbrellas + towels + loungers
    const cols = [0xff5a6e, 0x27c6e6, 0xffc24b, 0x9a6bff, 0x5cf2ab, 0xff8a3d, 0xff3f90];
    const towelCols = [0xffe0a8, 0x9fe8ff, 0xffb3c9, 0xd7ffb3];
    const spots = [];
    for (let x = -168; x <= 160; x += 17) {
      if (Math.abs(x) < 22 || Math.abs(x + 134) < 20 || Math.abs(x - 177) < 24) continue;
      spots.push([x + rng.range(-3, 3), 203.2 + rng.range(-1.2, 1.6)]);
      spots.push([x + 7 + rng.range(-3, 3), 207.2 + rng.range(-0.8, 1.2)]);
    }
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      const col = cols[i % cols.length];
      // pole + cone umbrella
      this.addTrim(x, 1.25, z, 0.08, 2.3, 0.08, 0xf4efe4);
      const cone = new THREE.ConeGeometry(1.7, 0.65, 10); cone.translate(x, 2.45, z);
      const cg = this.geo.trim.get(col) || []; cg.push(cone); this.geo.trim.set(col, cg);
      // two loungers/towels
      this.addRoofPlane(x + 1.3, 0.075, z + 0.6, 0.9, 2.0, towelCols[i % towelCols.length]);
      const g2 = new THREE.BoxGeometry(1.7, 0.12, 0.7); g2.rotateY(rng.range(-0.3, 0.3)); g2.translate(x - 1.8, 0.2, z + rng.range(-0.6, 0.6)); const lg = this.geo.trim.get(0xf4efe4) || []; lg.push(g2); this.geo.trim.set(0xf4efe4, lg);
    }
    // lifeguard towers
    this._addLifeguard(-62, 206.5, 0xff5a6e);
    this._addLifeguard(102, 205.8, 0x27c6e6);
    // gulls circling the pier
    for (let i = 0; i < 9; i++) {
      const bird = this._makeGull();
      this.root.add(bird);
      this.gulls.push({ mesh: bird, cx: 0 + rng.range(-55, 55), cz: 222 + rng.range(-20, 14), r: rng.range(14, 38), h: rng.range(16, 34), speed: rng.range(0.18, 0.35) * (rng.chance(0.5) ? 1 : -1), phase: rng.range(0, TAU), flap: rng.range(4, 7) });
    }
  }

  _addUmbrellaTop(x, y, z, r, col) {
    const cone = new THREE.ConeGeometry(r, 0.6, 10); cone.translate(x, y, z);
    const cg = this.geo.trim.get(col) || []; cg.push(cone); this.geo.trim.set(col, cg);
  }

  _addLifeguard(x, z, colHex) {
    const wood = 0x9c6d45;
    for (const [ox, oz] of [[-1.5, -1.3], [1.5, -1.3], [-1.5, 1.3], [1.5, 1.3]]) this.addTrim(x + ox, 1.1, z + oz, 0.22, 2.2, 0.22, wood);
    this.addTrim(x, 2.3, z, 4.0, 0.22, 3.4, wood);
    this.addTrim(x, 3.5, z - 0.2, 3.2, 2.2, 2.6, 0xf3e6cf);
    this.addTrim(x, 4.75, z - 0.2, 4.0, 0.22, 3.4, colHex);
    const cone = new THREE.ConeGeometry(3.1, 1.0, 4); cone.rotateY(Math.PI / 4); cone.translate(x, 5.35, z - 0.2);
    const cg = this.geo.trim.get(0xf3e6cf) || []; cg.push(cone); this.geo.trim.set(0xf3e6cf, cg);
    // ramp
    const ramp = new THREE.BoxGeometry(1.3, 0.14, 4.6); ramp.rotateX(0.5); ramp.translate(x + 2.6, 1.25, z + 1.0);
    const wg = this.geo.trim.get(wood) || []; wg.push(ramp); this.geo.trim.set(wood, wg);
    this.addCollider(x - 2.2, x + 2.2, z - 1.9, z + 1.9, 5, 'lifeguard', false);
  }

  _makeGull() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xfcfcf8, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.2, 5), mat); body.rotation.x = Math.PI / 2; g.add(body);
    const wingG = new THREE.PlaneGeometry(1.6, 0.42);
    wingG.translate(0.8, 0, 0);
    const wl = new THREE.Mesh(wingG, mat); wl.position.set(0.08, 0.05, 0); g.add(wl);
    const wr = new THREE.Mesh(wingG, mat); wr.position.set(-0.08, 0.05, 0); wr.rotation.y = Math.PI; g.add(wr);
    g.userData = { wl, wr };
    g.scale.setScalar(1.25);
    return g;
  }

  // ============================================================ STREET FURNITURE
  _buildStreetFurniture() {
    // Street lamps along every road segment (both sides)
    const poles = [];
    this.lampPositions = []; // {x,z,bx,bz}
    for (const axis of [0, 1]) { // 0: road along Z (x fixed), 1: road along X (z fixed)
      for (const r of ROADS) for (let i = 0; i < ROADS.length - 1; i++) {
        const mid = (ROADS[i] + ROADS[i + 1]) / 2;
        for (const side of [-1, 1]) {
          const off = side * 9.4; // on the sidewalk, facing road
          let px, pz, bx, bz;
          if (axis === 0) { px = r + off; pz = mid; bx = r + side * 6.6; bz = mid; }
          else { px = mid; pz = r + off; bx = mid; bz = r + side * 6.6; }
          // skip if spot falls inside a special-block forecourt opening (tower) or on pier entrance
          if (Math.abs(px - TOWER_POS.x) < 12 && pz > -86 && pz < -64) continue;
          if (Math.abs(px) < 12 && pz > 180) continue;
          this.lampPositions.push({ x: px, z: pz, bx, bz });
        }
      }
    }
    const poleMat = this.darkMat;
    const poleGeos = [];
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xf3ead6, toneMapped: false });
    this.lampBulbMats.push({ mat: bulbMat, day: 0.85, night: 2.6, base: new THREE.Color(0xfff1c8) });
    const bulbGeos = [];
    for (const L of this.lampPositions) {
      // vertical pole
      const p = new THREE.CylinderGeometry(0.09, 0.14, 6.8, 6); p.translate(L.x, 3.5, L.z); poleGeos.push(p);
      // arm from pole top toward bulb
      const dx = L.bx - L.x, dz = L.bz - L.z, len = Math.hypot(dx, dz);
      const arm = new THREE.BoxGeometry(0.11, 0.11, len); // along local z; orient to direction
      const ang = Math.atan2(dx, dz);
      const m = new THREE.Matrix4().makeRotationY(ang); m.setPosition(L.x + dx / 2, 6.85, L.z + dz / 2);
      arm.applyMatrix4(new THREE.Matrix4().makeRotationY(ang)); arm.translate(L.x + dx / 2, 6.85, L.z + dz / 2);
      // rotateY(ang) maps local z to (sin,0,cos) = (dx,dz)/len, correct
      poleGeos.push(arm);
      const bulb = new THREE.BoxGeometry(0.55, 0.16, 0.85); bulb.rotateY(ang); bulb.translate(L.bx, 6.72, L.bz); bulbGeos.push(bulb);
      // add pool spec under the lamp
      this.poolSpecs.push({ x: L.bx, z: L.bz, r: 7.5, hex: 0xffc98a });
    }
    // pier lamps
    for (const [px, pz] of this._pierPierLights) {
      const p = new THREE.CylinderGeometry(0.08, 0.12, 4.6, 6); p.translate(px, 2.4, pz); poleGeos.push(p);
      const bulb = new THREE.BoxGeometry(0.45, 0.22, 0.45); bulb.translate(px, 4.8, pz); bulbGeos.push(bulb);
      this.poolSpecs.push({ x: px, z: pz, r: 6.2, hex: 0xffcf8f });
    }
    const polesMesh = new THREE.Mesh(mergeGeometries(poleGeos), poleMat); polesMesh.castShadow = true; this.root.add(polesMesh);
    const bulbMesh = new THREE.Mesh(mergeGeometries(bulbGeos), bulbMat); this.root.add(bulbMesh);

    // borders / railings along west, north, east promenades
    const railGeos = [];
    const addBar = (cx, cy, cz, w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(cx, cy, cz); railGeos.push(g); };
    // west edge x=-195.6, z from -195 to 195; east edge x=195.6; north z=-195.6
    for (let z = -194; z <= 194; z += 4.5) { addBar(-195.5, 0.55, z, 0.16, 1.0, 0.16); addBar(195.5, 0.55, z, 0.16, 1.0, 0.16); }
    addBar(-195.5, 1.02, 0, 0.16, 0.14, 390); addBar(-195.5, 0.56, 0, 0.1, 0.1, 390);
    addBar(195.5, 1.02, 0, 0.16, 0.14, 390); addBar(195.5, 0.56, 0, 0.1, 0.1, 390);
    for (let x = -194; x <= 194; x += 4.5) addBar(x, 0.55, -195.5, 0.16, 1.0, 0.16);
    addBar(0, 1.02, -195.5, 390, 0.14, 0.16); addBar(0, 0.56, -195.5, 390, 0.1, 0.1);
    // south promenade sea wall near pier gap
    for (const sx of [-1, 1]) {
      const len = 180;
      const cx = sx * (12 + len / 2);
      addBar(cx, 0.35, 195.8, len, 0.7, 0.5);
    }
    const rails = new THREE.Mesh(mergeGeometries(railGeos), new THREE.MeshStandardMaterial({ color: 0xece5d8, roughness: 0.7 }));
    this.root.add(rails);

    // park lamps? skip, street lamps cover
    // Hydrants & bins & benches near start / pier / plaza / beach promenade
    const propSpots = [
      [-147.5, 130.2, 'hydrant'], [-152.5, 129.3, 'bin'], [-140.5, 129.4, 'benchN'],
      [18, -73, 'bin'], [42, -72.5, 'hydrant'], [-14, 131.2, 'hydrant'], [-8, 130, 'bin'],
      [11.2, 205.5, 'benchE'], [-11.2, 211, 'bin'], [60, 190.2, 'benchN'], [78, 191.5, 'hydrant'], [-80, 190.8, 'benchN'], [-40, 190.6, 'bin'], [130, 190.2, 'benchN'],
    ];
    for (const [x, z, kind] of propSpots) {
      if (kind === 'hydrant') { this.addTrim(x, 0.55, z, 0.34, 0.8, 0.34, 0xd93b3b); this.addTrim(x, 0.82, z, 0.5, 0.16, 0.5, 0xd93b3b); this.addCollider(x - 0.3, x + 0.3, z - 0.3, z + 0.3, 1, 'prop', false); }
      if (kind === 'bin') { this.addTrim(x, 0.62, z, 0.72, 1.0, 0.72, 0x37424f); this.addCollider(x - 0.4, x + 0.4, z - 0.4, z + 0.4, 1.2, 'prop', false); }
      if (kind === 'benchN') { this.addTrim(x, 0.55, z, 2.4, 0.14, 0.62, 0x8a5a3a); this.addTrim(x, 0.3, z, 2.0, 0.4, 0.4, 0x3a3f4a); }
      if (kind === 'benchE') { this.addTrim(x, 0.55, z, 0.62, 0.14, 2.4, 0x8a5a3a); this.addTrim(x, 0.3, z, 0.4, 0.4, 2.0, 0x3a3f4a); }
    }
    // Start block: potted palms & stoop details + "RICO" parking sign
    this._addPotPlant(-159.5, 130.6, 0x9c6d45, 0x2d8a52, 1.5);
    this._addPotPlant(-162.6, 130.6, 0x9c6d45, 0x2d8a52, 1.2);
    this.addSign('RICO', '#ffc24b', { x: -147.8, y: 2.55, z: 131.8, rotY: Math.PI, height: 0.62, bg: 'rgba(12,16,28,.85)', border: true });
    // Tower plaza planters with small palms
    for (const sx of [-1, 1]) {
      this._addPotPlant(TOWER_POS.x + sx * 13.5, TOWER_POS.z + 10.2, 0xe8e0d2, 0x2d8a52, 1.75);
      this._addPotPlant(TOWER_POS.x + sx * 15.2, TOWER_POS.z + 13.4, 0xe8e0d2, 0x2d8a52, 1.3);
    }
  }

  _addPotPlant(x, z, potHex, leafHex, size = 1.4) {
    this.addTrim(x, 0.1 + 0.4, z, 1.3 * size * 0.7, 0.8, 1.3 * size * 0.7, potHex);
    // simple boxy shrub + trunk
    const trunk = new THREE.CylinderGeometry(0.11, 0.16, 1.5 * size, 6); trunk.translate(x, 0.5 + 0.75 * size, z);
    const cg = this.geo.trim.get(0x7a5636) || []; cg.push(trunk); this.geo.trim.set(0x7a5636, cg);
    for (let k = 0; k < 5; k++) {
      const leaf = new THREE.ConeGeometry(0.34 * size, 2.0 * size, 4);
      leaf.rotateZ(Math.PI / 2 - 0.5 + k * 0.25); leaf.rotateY(k * 1.25);
      leaf.translate(x + Math.cos(k * 1.25) * 0.85 * size, 0.5 + 1.55 * size, z + Math.sin(k * 1.25) * 0.85 * size);
      const lg = this.geo.trim.get(leafHex) || []; lg.push(leaf); this.geo.trim.set(leafHex, lg);
    }
  }

  // ============================================================ PALMS (instanced)
  _buildPalms(finalizeBefore) {
    // (called from _finalizeBatches)
  }

  _finalizeBatches() {
    // walls
    for (const [key, geos] of this.geo.walls) {
      const merged = mergeGeometries(geos);
      const mesh = new THREE.Mesh(merged, this.styles[key].mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    // roofs
    if (this.geo.roof.length) {
      const roof = new THREE.Mesh(mergeGeometries(this.geo.roof), this.roofMat);
      roof.receiveShadow = true; this.root.add(roof);
    }
    // colored trims
    for (const [hex, geos] of this.geo.trim) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), hex === 0x737d8c || hex === 0x9a9488 ? new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8, metalness: 0.15 }) : this._trimMat(hex));
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    if (this.geo.dark.length) {
      const d = new THREE.Mesh(mergeGeometries(this.geo.dark), this.darkMat); d.castShadow = true; this.root.add(d);
    }
    if (this.geo.woodTank.length) {
      const t = new THREE.Mesh(mergeGeometries(this.geo.woodTank), this.tankMat); t.castShadow = true; this.root.add(t);
    }
    this._buildPalmsAndTrees();
  }

  _buildPalmsAndTrees() {
    // ---- Palm geometry with vertex colours: trunk + fronds + coconuts
    const parts = [];
    const addPart = (geo, hex) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      const col = new THREE.Color(hex);
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      parts.push(g);
    };
    // curved trunk from stacked cylinders
    let tx = 0, ty = 0;
    for (let k = 0; k < 5; k++) {
      const r0 = 0.26 - k * 0.028, r1 = 0.26 - (k + 1) * 0.028;
      const seg = new THREE.CylinderGeometry(r1, r0, 1.55, 7);
      tx = k * k * 0.045; ty = 0.3 + k * 1.5;
      seg.rotateZ(-k * 0.055); seg.translate(tx, ty + 0.75, 0);
      addPart(seg, k % 2 ? 0x8a6544 : 0x7a5639);
    }
    const topX = tx + 0.35, topY = ty + 1.55;
    // fronds
    const frondGeo = (len, width, droop) => {
      const g = new THREE.PlaneGeometry(width, len, 1, 5);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) + len / 2; // 0..len from base
        const t = y / len;
        const z = Math.sin(t * Math.PI * 0.86) * len * 0.42 - t * t * len * droop;
        const x = pos.getX(i) * (0.35 + Math.sin(t * Math.PI) * 0.9) * (1 - t * 0.55);
        pos.setXYZ(i, x, t * len * 0.42 - t * t * len * 0.55, z);
      }
      g.computeVertexNormals();
      return g;
    };
    const nF = 9;
    for (let k = 0; k < nF; k++) {
      const ang = (k / nF) * TAU + (k % 2) * 0.16;
      const len = 3.4 + (k % 3) * 0.45;
      const f = frondGeo(len, 0.85, 0.35 + (k % 2) * 0.15);
      f.rotateX(-0.42 - (k % 3) * 0.12);
      f.rotateY(ang);
      f.translate(topX, topY - 0.05, 0);
      addPart(f, [0x2f8a4f, 0x3b9a58, 0x267a46, 0x44a862][k % 4]);
    }
    for (let k = 0; k < 3; k++) {
      const nut = new THREE.IcosahedronGeometry(0.17, 0);
      nut.translate(topX + Math.cos(k * 2.1) * 0.24, topY - 0.3, Math.sin(k * 2.1) * 0.24);
      addPart(nut, 0x5a3c22);
    }
    const palmGeo = mergeGeometries(parts);
    const palmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    // instance transforms
    const palmSpots = [];
    const rng = makeRng(2025);
    // along promenade z=192.5
    for (let x = -178; x <= 178; x += 13.5) {
      if (Math.abs(x) < 18) continue;
      if (Math.abs(x + 134) < 14) continue;
      if (Math.abs(x - 177) < 16) continue;
      palmSpots.push([x + rng.range(-1.5, 1.5), rng.chance(0.35) ? 203.5 + rng.range(0, 2.5) : 192.2 + rng.range(-1.2, 1.2), rng.range(0.85, 1.25)]);
    }
    // scattered along beach & around landmarks
    for (let x = -175; x <= 165; x += 24) {
      if (Math.abs(x) < 24 || Math.abs(x + 134) < 20 || Math.abs(x - 177) < 24) continue;
      palmSpots.push([x + rng.range(-5, 5), 200 + rng.range(-1.5, 3.5), rng.range(0.9, 1.35)]);
    }
    // around city blocks corners (sidewalk corners)
    for (let i = 0; i < 26; i++) {
      const ix = rng.int(0, 5), iz = rng.int(2, 4);
      const sx = rng.chance(0.5) ? 1 : -1, sz = rng.chance(0.5) ? 1 : -1;
      palmSpots.push([BLOCKS[ix] + sx * 20.3, BLOCKS[iz] + sz * 20.3, rng.range(0.75, 1.05)]);
    }
    // tower plaza, start courtyard, park
    palmSpots.push([TOWER_POS.x - 13.5, TOWER_POS.z + 10.2, 0.72], [TOWER_POS.x + 13.5, TOWER_POS.z + 10.2, 0.72]);
    palmSpots.push([-136.2, 150, 0.9], [-137.5, 160, 0.8], [-60, 196.5, 1.05], [60, 194, 0.95]);
    const palms = new THREE.InstancedMesh(palmGeo, palmMat, palmSpots.length);
    const dummy = new THREE.Object3D();
    palmSpots.forEach(([x, z, s], i) => {
      dummy.position.set(x, groundYStatic(x, z), z);
      dummy.rotation.set(0, rng.range(0, TAU), 0);
      dummy.scale.set(s, s * rng.range(0.92, 1.12), s);
      dummy.updateMatrix(); palms.setMatrixAt(i, dummy.matrix);
    });
    palms.instanceMatrix.needsUpdate = true; palms.castShadow = true;
    this.root.add(palms);
    this.palms = palms;
  }

  // ============================================================ POINTS (lamps, beacons, pools)
  _buildPoints() {
    // Lamp glow points
    const pos = [];
    for (const L of this.lampPositions) { pos.push(L.bx, 6.7, L.bz); }
    for (const [px, pz] of this._pierPierLights) pos.push(px, 4.8, pz);
    // ferris hub & rim light points
    pos.push(FERRIS.x, 24.1, FERRIS.z - 2, FERRIS.x, 24.1, FERRIS.z + 2);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const lampGlowMat = new THREE.PointsMaterial({
      map: glowTexture(), color: 0xffc98a, size: 2.6, sizeAttenuation: true, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const lampPts = new THREE.Points(pg, lampGlowMat);
    lampPts.frustumCulled = false; lampPts.renderOrder = 4;
    this.root.add(lampPts);
    this.lampGlowMat = lampGlowMat;

    // Red beacons on rooftops
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(this.beaconPositions, 3));
    this.beaconMat = new THREE.PointsMaterial({
      map: glowTexture(), color: 0xff3038, size: 2.2, sizeAttenuation: true, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const bp = new THREE.Points(bg, this.beaconMat); bp.frustumCulled = false; bp.renderOrder = 4;
    this.root.add(bp);

    // Lighthouse lantern glow sprite
    const ls = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe6a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    ls.position.set(this.lighthouse.x, 25.5, this.lighthouse.z - 0.2); ls.scale.setScalar(16); this.root.add(ls);
    this.lighthouseGlow = ls.material;

    // Light pools: merged quads with vertex colors + additive radial texture
    const geos = [];
    const col = new THREE.Color();
    const makePool = (x, z, r, hex) => {
      const g = new THREE.PlaneGeometry(r * 2, r * 2);
      g.rotateX(-Math.PI / 2); g.rotateY(Math.random() * TAU); g.translate(x, 0.045, z);
      col.set(hex);
      const cols = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < g.attributes.position.count; i++) { cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      geos.push(g);
    };
    for (const s of this.poolSpecs) makePool(s.x, s.z, s.r, s.hex);
    // pier warm pools & neon area glows (subtle)
    makePool(TOWER_POS.x, TOWER_POS.z + 14, 13, 0x27b6ff);
    makePool(TOWER_POS.x, TOWER_POS.z - 15, 16, 0xff3f90);
    const pools = mergeGeometries(geos);
    this.poolMat = new THREE.MeshBasicMaterial({ map: poolTexture(), vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const poolMesh = new THREE.Mesh(pools, this.poolMat); poolMesh.renderOrder = 2; this.root.add(poolMesh);
    // NOTE: the previous makePool call had a typo chain; colors are set correctly inside makePool.
  }

  // ============================================================ NIGHT / ANIMATION
  applyNight(n, time = 0) {
    this.night = n;
    for (const w of this.windowMats) {
      const v = lerp(w.day, w.night, n);
      if (w.isColorMat) w.mat.color.copy(w.base).multiplyScalar(v);
      else if (w.isEmissive) w.mat.emissiveIntensity = v;
      else { w.mat.emissiveIntensity = v; }
    }
    for (const m of this.neonMats) {
      const v = lerp(m.day, m.night, n);
      if (m.isColorMat) m.mat.color.copy(m.base).multiplyScalar(v);
      else m.mat.color.setScalar(v);
    }
    for (const b of this.billboardMats) b.mat.color.setScalar(lerp(b.day, b.night, n));
    for (const b of this.lampBulbMats) b.mat.color.copy(b.base).multiplyScalar(lerp(b.day, b.night, n));
    this.lampGlowMat.opacity = 0.85 * n;
    this.poolMat.opacity = 0.42 * n;
    this.beaconMat.opacity = n * (0.55 + 0.45 * Math.abs(Math.sin(time * 2.4)));
    this.lighthouseGlow.opacity = 0.85 * n;
    this.lighthouse.beamMat.opacity = 0.14 * n;
  }

  update(dt, time, camera) {
    this.time = time;
    // ferris wheel
    if (this.ferris) {
      this.ferris.angle += dt * 0.085;
      const a = this.ferris.angle;
      this.ferris.wheel.rotation.z = a;
      for (const g of this.ferris.gondolas) g.rotation.z = -a;
    }
    // lighthouse beam
    if (this.lighthouse) {
      this.lighthouse.angle += dt * 0.72;
      this.lighthouse.beam.rotation.y = this.lighthouse.angle;
    }
    // boats bob
    for (const b of this.boats) {
      b.group.position.y = b.baseY + Math.sin(time * 1.15 + b.phase) * 0.16;
      b.group.rotation.z = Math.sin(time * 0.9 + b.phase) * 0.035;
      b.group.rotation.x = Math.sin(time * 0.7 + b.phase * 1.3) * 0.025;
    }
    // tower rings
    for (const r of this.towerRings) {
      r.ringA.rotation.z += dt * 0.35;
      r.ringB.rotation.z -= dt * 0.6;
      r.ringA.position.y += Math.sin(time * 1.1) * dt * 0.4;
    }
    if (this.towerRings[0]) {
      const yBase = this.towerTop.y - 1.5;
      this.towerRings[0].ringA.position.y = yBase + Math.sin(time * 0.8) * 0.6;
    }
    // foam scroll
    if (this.foamTex) this.foamTex.offset.x = (time * 0.02) % 1;
    // gulls
    for (const gl of this.gulls) {
      const a = gl.phase + time * gl.speed;
      const x = gl.cx + Math.cos(a) * gl.r, z = gl.cz + Math.sin(a) * gl.r * 0.7;
      const y = gl.h + Math.sin(a * 2.3) * 2.2;
      gl.mesh.position.set(x, y, z);
      gl.mesh.rotation.y = -a + (gl.speed > 0 ? Math.PI / 2 : -Math.PI / 2) * -1;
      gl.mesh.rotation.z = gl.speed > 0 ? -0.25 : 0.25;
      const flap = Math.sin(time * gl.flap + gl.phase) * 0.55;
      gl.mesh.userData.wl.rotation.z = flap; gl.mesh.userData.wr.rotation.z = -flap;
    }
    // beacons blink handled in applyNight (called each frame when night > 0)
  }

  // ============================================================ QUERIES
  addParkingCars() {} // implemented by vehicle system

  _buildPedLoops() {
    this.pedLoops = [];
    for (const cx of BLOCKS) for (const cz of BLOCKS) {
      // don't send pedestrians wandering through the tower forecourt or police lot
      this.pedLoops.push({ cx, cz, half: 20.6 });
    }
    // beach promenade loop (long strip)
    this.pedLoops.push({ cx: -100, cz: 191.6, half: 19, rect: [80, 1.4] });
    this.pedLoops.push({ cx: 100, cz: 191.6, half: 19, rect: [80, 1.4] });
  }

  _buildParkingSpots() {
    const add = (x, z, yaw, road) => this.parkingSpots.push({ x, z, yaw, road });
    for (const axis of [0, 1]) {
      for (const r of ROADS) for (let i = 0; i < ROADS.length - 1; i++) {
        const mid = (ROADS[i] + ROADS[i + 1]) / 2;
        for (const off of [-15, 12]) {
          const along = mid + off;
          if (axis === 0) {
            // road along Z at x=r. southbound lane x=r-6, yaw=0 (+Z). northbound x=r+6, yaw=PI
            if (Math.abs(r) < 12 && along > 150) continue; // keep pier approach clear
            add(r - 6.0, along, 0, STREET_NAMES_X[ROADS.indexOf(r)]);
            add(r + 6.0, along + 6, Math.PI, STREET_NAMES_X[ROADS.indexOf(r)]);
          } else {
            add(along, r + 6.0, Math.PI / 2, STREET_NAMES_Z[ROADS.indexOf(r)]);
            add(along + 6, r - 6.0, -Math.PI / 2, STREET_NAMES_Z[ROADS.indexOf(r)]);
          }
        }
      }
    }
  }

  isOnLand(x, z) {
    if (x >= -194 && x <= 194 && z >= -194 && z <= 211.2) return true;
    if (x >= PIER.x1 + 1.0 && x <= PIER.x2 - 1.0 && z >= 198 && z <= PIER.z2 - 2.4) return true;
    return false;
  }

  isOnRoad(x, z) {
    // near any road centerline within half width, outside blocks
    const nx = Math.round((x + 180) / 60), nz = Math.round((z + 180) / 60);
    const rx = ROADS[clamp(nx, 0, 6)], rz = ROADS[clamp(nz, 0, 6)];
    if (Math.abs(x - rx) <= ROAD_HALF && z >= -GRID_EDGE && z <= GRID_EDGE) return { axis: 'z', road: rx, name: STREET_NAMES_X[clamp(nx, 0, 6)] };
    if (Math.abs(z - rz) <= ROAD_HALF && x >= -GRID_EDGE && x <= GRID_EDGE) return { axis: 'x', road: rz, name: STREET_NAMES_Z[clamp(nz, 0, 6)] };
    return null;
  }

  nearestRoadName(x, z) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < ROADS.length; i++) { const d = Math.abs(x - ROADS[i]); if (d < bd) { bd = d; bi = i; } }
    let bj = 0; bd = 1e9;
    for (let j = 0; j < ROADS.length; j++) { const d = Math.abs(z - ROADS[j]); if (d < bd) { bd = d; bj = j; } }
    const dx = Math.abs(x - ROADS[bi]), dz = Math.abs(z - ROADS[bj]);
    // prefer the closest one; if in the middle of a block, use the nearest
    if (dx <= dz) return { axis: 'z', name: STREET_NAMES_X[bi], idx: bi, dist: dx };
    return { axis: 'x', name: STREET_NAMES_Z[bj], idx: bj, dist: dz };
  }

  districtAt(x, z) {
    if (z >= 186) return { id: 'marina', name: 'MARINA BEACH' };
    if (z < -50) return { id: 'downtown', name: 'DOWNTOWN MIRAGE' };
    if (z < 70) return { id: 'midtown', name: 'MIDTOWN' };
    return { id: 'oldtown', name: 'OLD TOWN' };
  }

  // Ground height for characters (cosmetic)
  groundY(x, z) {
    if (z > 200 && Math.abs(x) < 9.5) return 0.1; // pier
    for (const cx of BLOCKS) if (Math.abs(x - cx) <= 22) for (const cz of BLOCKS) if (Math.abs(z - cz) <= 22) return 0.1;
    if (z >= 196) return 0.05;
    return 0.02;
  }

  // Push a circle (character) out of colliders. Returns corrected {x,z}.
  resolveCircle(x, z, r, skipSmall = false) {
    for (let iter = 0; iter < 2; iter++) {
      for (const c of this.colliders) {
        if (c.kind === 'pool') continue;
        if (x + r < c.x1 || x - r > c.x2 || z + r < c.z1 || z - r > c.z2) continue;
        // closest point on AABB
        const qx = clamp(x, c.x1, c.x2), qz = clamp(z, c.z1, c.z2);
        let dx = x - qx, dz = z - qz;
        let d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2), push = r - d;
            x += (dx / d) * push; z += (dz / d) * push;
          } else {
            // centre inside box: push out via nearest face
            const l = x - c.x1, rr = c.x2 - x, t = z - c.z1, b = c.z2 - z;
            const m = Math.min(l, rr, t, b);
            if (m === l) x = c.x1 - r; else if (m === rr) x = c.x2 + r; else if (m === t) z = c.z1 - r; else z = c.z2 + r;
          }
        }
      }
    }
    // world boundary
    const land = this.isOnLand(x, z);
    if (!land) {
      // clamp to nearest valid: if on pier x range, clamp z; else clamp to land edge
      if (z > 190 && Math.abs(x) < 14) { x = clamp(x, PIER.x1 + 1.0 + r, PIER.x2 - 1.0 - r); z = Math.min(z, PIER.z2 - 2.4 - r); if (z < 198) z = 198; }
      else { x = clamp(x, -194 + r, 194 - r); z = clamp(z, -194 + r, 211.2 - r); }
      if (!this.isOnLand(x, z)) { x = clamp(x, -193, 193); z = clamp(z, -193, 210.5); }
    }
    return { x, z };
  }

  // Line of sight in 2D against buildings
  hasLOS(ax, az, bx, bz) {
    for (const c of this.losColliders) {
      if (segIntersectsAABB(ax, az, bx, bz, c.x1, c.z1, c.x2, c.z2)) return false;
    }
    return true;
  }

  // A* over the 7x7 road grid. Returns array of node indices [i,j] from start (exclusive) to goal (inclusive).
  nearestNode(x, z) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < ROADS.length; i++) { const d = Math.abs(x - ROADS[i]); if (d < bd) { bd = d; bi = i; } }
    let bj = 0; bd = 1e9;
    for (let j = 0; j < ROADS.length; j++) { const d = Math.abs(z - ROADS[j]); if (d < bd) { bd = d; bj = j; } }
    return [bi, bj];
  }

  findPath(si, sj, gi, gj) {
    const N = 7;
    const key = (i, j) => j * N + i;
    const open = [{ i: si, j: sj, g: 0, f: Math.abs(si - gi) + Math.abs(sj - gj) }];
    const came = new Map(); const gScore = new Map(); gScore.set(key(si, sj), 0);
    const closed = new Set();
    let found = false;
    while (open.length) {
      // pop lowest f (tiny graph, linear scan fine)
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k].f < open[bi].f) bi = k;
      const cur = open.splice(bi, 1)[0];
      const ck = key(cur.i, cur.j);
      if (closed.has(ck)) continue;
      closed.add(ck);
      if (cur.i === gi && cur.j === gj) { found = true; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = cur.i + di, nj = cur.j + dj;
        if (ni < 0 || ni >= N || nj < 0 || nj >= N) continue;
        const nk = key(ni, nj);
        if (closed.has(nk)) continue;
        const ng = cur.g + 1;
        if (gScore.has(nk) && gScore.get(nk) <= ng) continue;
        gScore.set(nk, ng); came.set(nk, ck);
        open.push({ i: ni, j: nj, g: ng, f: ng + Math.abs(ni - gi) + Math.abs(nj - gj) });
      }
    }
    if (!found) return [];
    const path = [];
    let k = key(gi, gj);
    const startK = key(si, sj);
    while (k !== startK) {
      const j = Math.floor(k / N), i = k % N;
      path.push([i, j]);
      k = came.get(k);
      if (k === undefined) break;
    }
    path.reverse();
    return path;
  }
}

// world-independent helper used by instanced palms before finalisation
function groundYStatic(x, z) {
  if (z > 200 && Math.abs(x) < 9.5) return 0.1;
  for (const cx of BLOCKS) if (Math.abs(x - cx) <= 22) for (const cz of BLOCKS) if (Math.abs(z - cz) <= 22) return 0.05;
  if (z >= 196) return 0.03;
  return 0.01;
}

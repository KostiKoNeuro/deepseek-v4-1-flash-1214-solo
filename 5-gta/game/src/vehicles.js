// ============================================================================
// MIRAGE BAY — vehicles: procedural models, arcade physics, traffic system
// ============================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  CAR_TYPES, CAR_COLORS, START_CAR, ROADS, BLOCKS, TOWER_POS, PIER, LAND, PIER_MARK, BEACH_Z, SHORE_Z,
} from './config.js';
import {
  clamp, lerp, damp, angDiff, dampAngle, makeRng, makeCanvas, canvasTex, glowTexture, TAU,
} from './utils.js';
import { AIDriver } from './ai.js';

// ---------------------------------------------------------------- materials
const paintCache = new Map();
export function paintMat(hex) {
  if (!paintCache.has(hex)) paintCache.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.3, metalness: 0.55 }));
  return paintCache.get(hex);
}
const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1626, roughness: 0.06, metalness: 0.72 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x12151c, roughness: 0.55, metalness: 0.35 });
const blackMat = new THREE.MeshStandardMaterial({ color: 0x07080b, roughness: 0.8, metalness: 0.1 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd2d8e2, roughness: 0.2, metalness: 0.92 });
const tireMat = new THREE.MeshStandardMaterial({ color: 0x0c0d11, roughness: 0.93 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xc5ccd8, roughness: 0.28, metalness: 0.88 });
const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.4, metalness: 0.1 });

function rb(w, h, d, r = 0.08, seg = 2) { return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); }
function pushGeo(list, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz);
  geo.translate(x, y, z);
  list.push(geo.index ? geo.toNonIndexed() : geo);
}
function buildMerged(list) {
  if (!list.length) return null;
  return mergeGeos(list);
}
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
function mergeGeos(list) { return mergeGeometries(list); }

function decalTexture({ text, sub = '', stripe = '#27e6ff', fg = '#ffffff', bg = null, w = 512, h = 128, font = 74 }) {
  const cv = makeCanvas(w, h), g = cv.getContext('2d');
  g.clearRect(0, 0, w, h);
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  // speed stripe
  g.fillStyle = stripe;
  g.beginPath(); g.moveTo(0, h * 0.72); g.lineTo(w, h * 0.44); g.lineTo(w, h * 0.56); g.lineTo(0, h * 0.86); g.closePath(); g.fill();
  g.fillStyle = fg;
  g.font = `400 ${font}px "Bebas Neue"`;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillText(text, 22, h * 0.6);
  if (sub) {
    g.font = '700 24px "Barlow Condensed"'; g.fillStyle = fg; g.globalAlpha = 0.9;
    g.textAlign = 'right'; g.fillText(sub, w - 18, h * 0.62);
  }
  return canvasTex(cv, { aniso: 8 });
}

function addDecal(bodyGroup, tex, w, h, x, y, z, side) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.color.setScalar(0.95);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  bodyGroup.add(m);
  return m;
}

// ----------------------------------------------------------------------------
// buildCarMesh(type, color) -> visual model
// ----------------------------------------------------------------------------
export function buildCarMesh(type, colorHex, opts = {}) {
  const spec = CAR_TYPES[type] || CAR_TYPES.sol;
  const L = spec.len, W = spec.wid, R = spec.wheelR;

  let paint = colorHex;
  let paint2 = null;      // secondary body colour
  let sirenNeeded = false;
  let glassList = [], paintList = [], paint2List = [], darkList = [], chromeList = [], blackList = [], stripeList = [];
  let headList = [], tailList = [];
  let roofTopY = 1.4, roofZ = -0.2;
  const wheelPos = [];
  let bodyH = 0.64, baseY = R * 0.78, cabinLen = 2.0, cabinZ = -0.15, cabinW = W * 0.82, cabinH = 0.56, roofLen = 1.3;

  const stdLower = (cfg = {}) => {
    const bH = cfg.bodyH ?? 0.64; baseY = cfg.baseY ?? R * 0.78; bodyH = bH;
    cabinLen = cfg.cabinLen ?? 2.0; cabinZ = cfg.cabinZ ?? -0.15; cabinH = cfg.cabinH ?? 0.56; cabinW = cfg.cabinW ?? W * 0.82; roofLen = cfg.roofLen ?? 1.32; roofZ = cfg.roofZ ?? cabinZ;
    const yTop = baseY + bH;
    // main tub
    pushGeo(paintList, rb(W, bH, L, 0.14, 3), 0, baseY + bH / 2, 0);
    // greenhouse glass
    pushGeo(glassList, rb(cabinW, cabinH, cabinLen, 0.15, 3), 0, yTop + cabinH / 2 - 0.04, cabinZ);
    // roof
    pushGeo(paintList, rb(cabinW * 0.9, 0.075, roofLen, 0.035, 2), 0, yTop + cabinH - 0.035, roofZ);
    // pillars
    const px = cabinW / 2 - 0.025;
    const zF = cabinZ + cabinLen / 2 - 0.06, zB = cabinZ - cabinLen / 2 + 0.06;
    for (const sx of [-1, 1]) {
      pushGeo(paintList, new THREE.BoxGeometry(0.07, cabinH, 0.1), sx * px, yTop + cabinH / 2 - 0.04, zF, -0.24, 0, 0);
      pushGeo(paintList, new THREE.BoxGeometry(0.07, cabinH, 0.1), sx * px, yTop + cabinH / 2 - 0.04, zB, 0.2, 0, 0);
      // B pillar
      pushGeo(darkList, new THREE.BoxGeometry(0.045, cabinH * 0.86, 0.09), sx * (cabinW / 2 - 0.005), yTop + cabinH / 2 - 0.04, cabinZ + (cfg.bPillar ?? 0.05));
      // mirrors
      pushGeo(paintList, rb(0.15, 0.09, 0.16, 0.035, 2), sx * (W / 2 + 0.08), yTop + 0.1, cabinZ + cabinLen / 2 - 0.12);
      // door handles
      pushGeo(chromeList, new THREE.BoxGeometry(0.03, 0.035, 0.18), sx * (W / 2 + 0.008), yTop - 0.15, cabinZ + 0.35);
      if (cabinLen > 2.5) pushGeo(chromeList, new THREE.BoxGeometry(0.03, 0.035, 0.18), sx * (W / 2 + 0.008), yTop - 0.15, cabinZ - 0.55);
    }
    // bumpers
    pushGeo(darkList, rb(W * 0.99, 0.24, 0.3, 0.09, 2), 0, baseY + 0.14, L / 2 + 0.02);
    pushGeo(darkList, rb(W * 0.99, 0.24, 0.3, 0.09, 2), 0, baseY + 0.14, -L / 2 - 0.02);
    // side skirts
    pushGeo(darkList, new THREE.BoxGeometry(W + 0.015, 0.13, L * 0.64), 0, baseY + 0.04, 0);
    // grille
    pushGeo(blackList, new THREE.BoxGeometry(W * 0.42, 0.17, 0.06), 0, baseY + bH * 0.62, L / 2 + 0.015);
    // head/tail lights
    for (const sx of [-1, 1]) {
      pushGeo(headList, rb(0.36, 0.14, 0.07, 0.03, 2), sx * W * 0.31, baseY + bH * 0.68, L / 2 + 0.005);
      pushGeo(tailList, rb(0.38, 0.13, 0.07, 0.03, 2), sx * W * 0.31, baseY + bH * 0.72, -L / 2 - 0.005);
    }
    roofTopY = yTop + cabinH; roofZ = roofZ;
    // wheels
    const wb = spec.wheelbase / 2;
    wheelPos.push([-1, wb], [1, wb], [-1, -wb], [1, -wb]);
  };

  switch (type) {
    case 'pico': {
      paint = colorHex ?? 0xff7a3d;
      stdLower({ bodyH: 0.68, baseY: R * 0.74, cabinLen: 2.15, cabinZ: -0.2, cabinH: 0.58, roofLen: 1.72, roofZ: -0.27, bPillar: -0.25 });
      // rear hatch trim
      pushGeo(darkList, new THREE.BoxGeometry(W * 0.8, 0.06, 0.06), 0, baseY + bodyH + 0.42, -L / 2 + 0.1);
      break;
    }
    case 'sol':
    case 'taxi': {
      paint = type === 'taxi' ? 0xffc62e : (colorHex ?? 0x1f3d7a);
      stdLower({ bodyH: 0.64, baseY: R * 0.78, cabinLen: 2.05, cabinZ: -0.16, cabinH: 0.56, roofLen: 1.3, roofZ: -0.16 });
      if (type === 'taxi') {
        // checker stripe
        for (const sx of [-1, 1]) pushGeo(stripeList, new THREE.BoxGeometry(0.02, 0.08, L * 0.62), sx * (W / 2 + 0.006), baseY + 0.42, 0);
        // roof light
        const signGeo = new THREE.BoxGeometry(0.66, 0.2, 0.26); signGeo.translate(0, roofTopY - 0.03 + 0.14, roofZ + 0.05);
        const signMat = new THREE.MeshBasicMaterial({ color: 0xfff0a0, toneMapped: false }); signMat.color.setScalar(0.95);
        // handled below via extra
        opts._taxiSign = { geo: signGeo, mat: signMat };
      }
      break;
    }
    case 'sport': {
      paint = colorHex ?? 0xffc43d;
      stdLower({ bodyH: 0.48, baseY: R * 0.6, cabinLen: 1.72, cabinZ: -0.14, cabinH: 0.43, cabinW: W * 0.76, roofLen: 0.86, roofZ: -0.3, bPillar: -0.1 });
      // spoiler
      pushGeo(paintList, rb(W * 0.86, 0.055, 0.36, 0.025, 2), 0, baseY + bodyH + 0.24, -L / 2 + 0.22);
      for (const sx of [-1, 1]) pushGeo(darkList, new THREE.BoxGeometry(0.07, 0.26, 0.16), sx * W * 0.3, baseY + bodyH + 0.1, -L / 2 + 0.24);
      // side intakes + splitter + diffuser
      for (const sx of [-1, 1]) pushGeo(blackList, new THREE.BoxGeometry(0.05, 0.17, 0.48), sx * (W / 2 + 0.012), baseY + 0.36, -0.55);
      pushGeo(darkList, rb(W * 0.94, 0.07, 0.42, 0.03, 2), 0, baseY - 0.01, L / 2 - 0.06);
      // hood vents
      for (const sx of [-1, 1]) pushGeo(blackList, new THREE.BoxGeometry(0.18, 0.025, 0.44), sx * 0.3, baseY + bodyH + 0.005, L * 0.27);
      break;
    }
    case 'muscle': {
      paint = colorHex ?? 0xd93b4a;
      stdLower({ bodyH: 0.58, baseY: R * 0.74, cabinLen: 1.92, cabinZ: -0.42, cabinH: 0.46, roofLen: 1.16, roofZ: -0.42, bPillar: -0.1 });
      // hood scoop + stripes + ducktail
      pushGeo(darkList, rb(0.62, 0.15, 0.9, 0.05, 2), 0, baseY + bodyH + 0.06, L * 0.26);
      for (const sx of [-1, 1]) {
        pushGeo(stripeList, new THREE.BoxGeometry(0.16, 0.02, 1.1), sx * 0.16, baseY + bodyH + 0.012, L * 0.255);
        pushGeo(stripeList, new THREE.BoxGeometry(0.16, 0.02, L * 0.24), sx * 0.16, baseY + bodyH + 0.012, -L * 0.4);
      }
      pushGeo(paintList, rb(W * 0.9, 0.06, 0.3, 0.03, 2), 0, baseY + bodyH + 0.1, -L / 2 + 0.12);
      // side exhaust pipes
      for (const sx of [-1, 1]) for (const off of [0.06, 0.16]) pushGeo(chromeList, new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), sx * (W / 2 - 0.02), baseY + 0.12, -L / 2 + 0.32 + off, 0, 0, Math.PI / 2);
      break;
    }
    case 'suv': {
      paint = colorHex ?? 0x343b4a;
      stdLower({ bodyH: 0.8, baseY: R * 0.82, cabinLen: 2.95, cabinZ: -0.28, cabinH: 0.58, cabinW: W * 0.87, roofLen: 2.62, roofZ: -0.32, bPillar: 0.15 });
      roofTopY = baseY + bodyH + cabinH;
      // roof rails
      for (const sx of [-1, 1]) pushGeo(darkList, new THREE.BoxGeometry(0.06, 0.06, 2.3), sx * W * 0.34, roofTopY + 0.055, -0.32);
      // lower cladding
      for (const sx of [-1, 1]) pushGeo(darkList, rb(0.07, 0.22, L * 0.7, 0.03, 2), sx * (W / 2 + 0.015), baseY + 0.13, 0);
      // spare-ish rear bumper guard
      pushGeo(darkList, rb(W * 0.88, 0.2, 0.2, 0.06, 2), 0, baseY + 0.26, -L / 2 - 0.08);
      break;
    }
    case 'van':
    case 'taco': {
      paint = type === 'taco' ? 0xf7efdd : (colorHex ?? 0xeef1f5);
      paint2 = type === 'taco' ? 0xff7a3d : null;
      baseY = R * 0.72; bodyH = 1.84;
      // main tall box slightly shorter than full length
      pushGeo(paintList, rb(W, 1.78, L * 0.8, 0.13, 3), 0, baseY + 0.89, -L * 0.08);
      // cab nose
      pushGeo(paintList, rb(W * 0.95, 1.18, L * 0.26, 0.14, 3), 0, baseY + 0.59, L * 0.35);
      // windshield (sloped)
      pushGeo(glassList, rb(W * 0.84, 0.62, 0.1, 0.05, 2), 0, baseY + 1.24, L * 0.4 + 0.06, -0.28);
      // cab side windows
      for (const sx of [-1, 1]) pushGeo(glassList, new THREE.BoxGeometry(0.05, 0.5, 0.72), sx * (W * 0.475 + 0.045), baseY + 1.3, L * 0.34);
      // roof slab over cab
      pushGeo(paintList, rb(W * 0.9, 0.08, L * 0.24, 0.04, 2), 0, baseY + 1.63, L * 0.32);
      // front bumper/grille/lights
      pushGeo(darkList, rb(W * 0.97, 0.26, 0.28, 0.09, 2), 0, baseY + 0.16, L / 2 + 0.02);
      pushGeo(blackList, new THREE.BoxGeometry(W * 0.44, 0.2, 0.06), 0, baseY + 0.5, L / 2 + 0.015);
      for (const sx of [-1, 1]) {
        pushGeo(headList, rb(0.3, 0.17, 0.07, 0.03, 2), sx * W * 0.33, baseY + 0.58, L / 2 - 0.05);
        pushGeo(tailList, new THREE.BoxGeometry(0.16, 0.34, 0.06), sx * W * 0.4, baseY + 0.66, -L * 0.48 - 0.02);
        pushGeo(chromeList, new THREE.BoxGeometry(0.03, 0.035, 0.16), sx * (W / 2 + 0.008), baseY + 0.92, L * 0.27 + 0.05);
      }
      pushGeo(darkList, new THREE.BoxGeometry(W + 0.02, 0.12, L * 0.8), 0, baseY + 0.04, -L * 0.08);
      roofTopY = baseY + 1.78; roofZ = -L * 0.08;
      const wb = spec.wheelbase / 2;
      wheelPos.push([-1, wb], [1, wb], [-1, -wb], [1, -wb]);
      if (type === 'taco') {
        // serving window + awning on the left (+X) side
        pushGeo(blackList, new THREE.BoxGeometry(0.05, 0.62, 1.65), W / 2 + 0.015, baseY + 1.22, -0.3);
        pushGeo(paint2List, rb(0.5, 0.06, 1.85, 0.03, 2), W / 2 + 0.24, baseY + 1.62, -0.3, 0, 0, -0.22);
        // side band
        for (const sx of [-1, 1]) pushGeo(paint2List, new THREE.BoxGeometry(0.02, 0.2, L * 0.76), sx * (W / 2 + 0.012), baseY + 0.66, -L * 0.08);
      }
      break;
    }
    case 'limo': {
      paint = colorHex ?? 0x0e1015;
      stdLower({ bodyH: 0.64, baseY: R * 0.78, cabinLen: 4.15, cabinZ: -0.12, cabinH: 0.56, roofLen: 3.25, roofZ: -0.12, bPillar: 0.05, cabinW: W * 0.82 });
      // extra chrome pillars along the long cabin
      for (const sx of [-1, 1]) {
        pushGeo(paintList, new THREE.BoxGeometry(0.075, 0.56, 0.1), sx * (W * 0.41 - 0.025), baseY + 0.64 + 0.24, 0.55);
        pushGeo(paintList, new THREE.BoxGeometry(0.075, 0.56, 0.1), sx * (W * 0.41 - 0.025), baseY + 0.64 + 0.24, -0.65);
        pushGeo(chromeList, new THREE.BoxGeometry(0.02, 0.05, L * 0.72), sx * (W / 2 + 0.008), baseY + 0.34, 0);
      }
      break;
    }
    case 'police':
    case 'policeSuv': {
      paint = 0x161c2a; paint2 = 0xf2f2ee; sirenNeeded = true;
      const cfg = type === 'police'
        ? { bodyH: 0.66, baseY: R * 0.78, cabinLen: 2.08, cabinZ: -0.16, cabinH: 0.56, roofLen: 1.32, roofZ: -0.16 }
        : { bodyH: 0.8, baseY: R * 0.82, cabinLen: 2.95, cabinZ: -0.28, cabinH: 0.58, cabinW: W * 0.87, roofLen: 2.62, roofZ: -0.32, bPillar: 0.15 };
      stdLower(cfg);
      // white roof & hood & trunk
      pushGeo(paint2List, rb(cabinW * 0.92, 0.085, roofLen + 0.06, 0.04, 2), 0, baseY + bodyH + cabinH - 0.03, roofZ);
      pushGeo(paint2List, rb(W * 0.8, 0.035, L * 0.21, 0.02, 2), 0, baseY + bodyH + 0.008, L * 0.345);
      pushGeo(paint2List, rb(W * 0.8, 0.035, L * 0.14, 0.02, 2), 0, baseY + bodyH + 0.008, -L * 0.4);
      // push bar
      pushGeo(darkList, new THREE.BoxGeometry(W * 0.72, 0.09, 0.08), 0, baseY + 0.52, L / 2 + 0.19);
      pushGeo(darkList, new THREE.BoxGeometry(W * 0.72, 0.09, 0.08), 0, baseY + 0.24, L / 2 + 0.19);
      for (const sx of [-1, 1]) pushGeo(darkList, new THREE.BoxGeometry(0.08, 0.42, 0.22), sx * W * 0.3, baseY + 0.36, L / 2 + 0.16);
      // roof spotlight + antenna
      pushGeo(darkList, new THREE.BoxGeometry(0.24, 0.1, 0.16), 0.34, baseY + bodyH + cabinH + 0.05, roofZ + roofLen / 2 - 0.12);
      pushGeo(darkList, new THREE.BoxGeometry(0.025, 0.7, 0.025), 0, baseY + bodyH + cabinH + 0.34, roofZ - roofLen / 2 + 0.2);
      if (type === 'policeSuv') {
        for (const sx of [-1, 1]) pushGeo(darkList, new THREE.BoxGeometry(0.07, 0.22, L * 0.7), sx * (W / 2 + 0.015), baseY + 0.13, 0);
      }
      break;
    }
    case 'armored': {
      paint = 0x2a3142; paint2 = 0xd7a53d; sirenNeeded = true;
      baseY = R * 0.72;
      // chassis
      pushGeo(blackList, rb(W * 0.96, 0.5, L, 0.06, 2), 0, baseY + 0.25, 0);
      // cab
      const cabZ = L * 0.3;
      pushGeo(paintList, rb(W * 0.92, 1.62, L * 0.27, 0.12, 3), 0, baseY + 0.5 + 0.81, cabZ);
      // sloped windshield
      pushGeo(glassList, rb(W * 0.76, 0.52, 0.1, 0.05, 2), 0, baseY + 0.5 + 1.14, cabZ + L * 0.135, -0.22);
      for (const sx of [-1, 1]) pushGeo(glassList, new THREE.BoxGeometry(0.05, 0.44, 0.72), sx * (W * 0.46 + 0.015), baseY + 0.5 + 1.2, cabZ + 0.02);
      // cargo box
      const boxZ = -L * 0.16;
      pushGeo(paintList, rb(W, 2.08, L * 0.58, 0.1, 3), 0, baseY + 0.5 + 1.04, boxZ);
      // armour slats + gold band on box sides
      for (const sx of [-1, 1]) {
        for (let k = 0; k < 4; k++) pushGeo(darkList, new THREE.BoxGeometry(0.035, 0.09, L * 0.5), sx * (W / 2 + 0.012), baseY + 0.75 + k * 0.42, boxZ);
        pushGeo(paint2List, new THREE.BoxGeometry(0.04, 0.14, L * 0.56), sx * (W / 2 + 0.015), baseY + 0.62, boxZ);
        pushGeo(paint2List, new THREE.BoxGeometry(0.04, 0.14, L * 0.56), sx * (W / 2 + 0.015), baseY + 0.92, boxZ);
      }
      // cab roof + box roof hatch
      pushGeo(paintList, rb(W * 0.86, 0.09, L * 0.25, 0.04, 2), 0, baseY + 0.5 + 1.62 + 0.03, cabZ);
      pushGeo(darkList, rb(1.1, 0.16, 1.1, 0.05, 2), 0, baseY + 0.5 + 2.08 + 0.06, boxZ + 0.4);
      // ram bumper + grille
      pushGeo(darkList, rb(W * 1.02, 0.34, 0.34, 0.08, 2), 0, baseY + 0.28, L / 2 + 0.1);
      for (const sx of [-1, 1]) pushGeo(darkList, new THREE.BoxGeometry(0.14, 0.42, 0.34), sx * W * 0.3, baseY + 0.56, L / 2 + 0.12);
      pushGeo(darkList, new THREE.BoxGeometry(W * 0.66, 0.08, 0.08), 0, baseY + 0.76, L / 2 + 0.26);
      pushGeo(blackList, new THREE.BoxGeometry(W * 0.5, 0.3, 0.08), 0, baseY + 0.72, L / 2 + 0.02);
      for (const sx of [-1, 1]) {
        pushGeo(headList, rb(0.3, 0.2, 0.08, 0.03, 2), sx * W * 0.36, baseY + 0.74, L / 2 + 0.01);
        pushGeo(tailList, new THREE.BoxGeometry(0.3, 0.16, 0.07), sx * W * 0.37, baseY + 0.8, -L / 2 - 0.015);
      }
      // 6 wheels: front pair + 2 rear axles
      wheelPos.push([-1, L * 0.3], [1, L * 0.3], [-1, -L * 0.13], [1, -L * 0.13], [-1, -L * 0.34], [1, -L * 0.34]);
      roofTopY = baseY + 0.5 + 2.08; roofZ = boxZ;
      break;
    }
    default: stdLower();
  }

  // ---- materials
  const pMat = paintMat(paint);
  const p2Mat = paint2 !== null ? paintMat(paint2) : paintMat(0xf2f2ee);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false }); headMat.color.setScalar(0.85);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2634, toneMapped: false }); tailMat.color.setScalar(0.6);

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group(); group.add(bodyGroup);

  const mergeAdd = (list, mat) => {
    if (!list.length) return null;
    const m = new THREE.Mesh(mergeGeometries(list), mat);
    m.castShadow = true; m.receiveShadow = false;
    bodyGroup.add(m); return m;
  };
  mergeAdd(paintList, pMat);
  if (paint2List.length) mergeAdd(paint2List, p2Mat);
  mergeAdd(glassList, glassMat);
  mergeAdd(darkList, darkMat);
  mergeAdd(blackList, blackMat);
  mergeAdd(chromeList, chromeMat);
  if (stripeList.length) mergeAdd(stripeList, stripeMat);
  mergeAdd(headList, headMat);
  mergeAdd(tailList, tailMat);

  if (opts._taxiSign) {
    const m = new THREE.Mesh(opts._taxiSign.geo, opts._taxiSign.mat); bodyGroup.add(m);
  }

  // ---- wheels
  const wheels = [];
  const wb = spec.wheelbase / 2;
  const wheelWidth = type === 'armored' ? 0.36 : 0.25;
  const wheelSpecs = wheelPos.map(([sx, z]) => ({ x: sx * (W / 2 - (type === 'armored' ? 0.08 : 0.03)), z, front: Math.abs(z - wb) < 0.2 || (type === 'armored' && z > 0) }));
  for (const ws of wheelSpecs) {
    const pivot = new THREE.Group(); pivot.position.set(ws.x, R, ws.z); group.add(pivot);
    const spin = new THREE.Group(); pivot.add(spin);
    const tireG = new THREE.CylinderGeometry(R, R, wheelWidth, 16); tireG.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireG, tireMat); tire.castShadow = true; spin.add(tire);
    const rimR = R * (type === 'armored' ? 0.52 : 0.62);
    const rimG = new THREE.CylinderGeometry(rimR, rimR, wheelWidth + 0.03, 12); rimG.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimG, rimMat); spin.add(rim);
    // 5 spokes for a bit of motion read
    for (let k = 0; k < 5; k++) {
      const sp = new THREE.BoxGeometry(wheelWidth + 0.045, 0.055, 0.07);
      sp.translate(0, 0, 0); sp.rotateX((k / 5) * TAU);
      // raised hub bar: dark slot spokes
      const sm = new THREE.Mesh(sp, darkMat); sm.position.set(0, 0, 0); sm.geometry.translate(0, rimR * 0.55, 0); spin.add(sm);
    }
    wheels.push({ pivot, spin, radius: R, front: ws.front, x: ws.x, z: ws.z });
  }

  // ---- decals
  if (type === 'police' || type === 'policeSuv') {
    const tex = decalTexture({ text: 'MIRAGE BAY POLICE', sub: 'TO PROTECT & SERVE', stripe: '#2c7dff', fg: '#ffffff', font: 60 });
    const dw = type === 'police' ? 2.5 : 2.7;
    for (const sx of [-1, 1]) addDecal(bodyGroup, tex, dw, dw * 0.25, sx * (W / 2 + 0.02), baseY + bodyH * 0.56, -0.05, sx);
    const roofTex = decalTexture({ text: 'POLICE', sub: '', stripe: 'rgba(0,0,0,0)', fg: '#12151c', w: 384, h: 128, font: 108 });
    for (const sx of [-1, 1]) {
      const m = addDecal(bodyGroup, roofTex, 1.5, 0.42, sx * (W / 2 + 0.021), baseY + bodyH + cabinH - 0.02 + 0.0, roofZ, sx);
      m.rotation.set(-Math.PI / 2, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 'YXZ');
      m.rotation.set(-Math.PI / 2, 0, 0);
      m.position.set(0, baseY + bodyH + cabinH + 0.015, roofZ + 0.62);
      m.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    }
  } else if (type === 'taco') {
    const tex = decalTexture({ text: 'TACO LOCO', sub: 'LIVE A LITTLE · EAT A LOT', stripe: '#ff3f8e', fg: '#ff7a3d', font: 78 });
    for (const sx of [-1, 1]) addDecal(bodyGroup, tex, 2.9, 0.72, sx * (W / 2 + 0.014), baseY + 1.32, -L * 0.08, sx);
    // roof sign board
    const signTex = decalTexture({ text: 'TACO LOCO', sub: '', stripe: '#ffd27a', fg: '#fff6e6', bg: '#c9355b', w: 512, h: 160, font: 104 });
    const smat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }); smat.color.setScalar(0.98);
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.66, 0.14), smat); board.position.set(0, roofTopY + 0.62, 0.2); bodyGroup.add(board);
    for (const sx of [-1, 1]) { const g = new THREE.BoxGeometry(0.08, 0.36, 0.08); g.translate(sx * 0.8, roofTopY + 0.2, 0.2); bodyGroup.add(new THREE.Mesh(g, darkMat)); }
  } else if (type === 'armored') {
    const tex = decalTexture({ text: 'VEX-1', sub: 'ARMORED · MIRAGE BAY', stripe: '#ffc24b', fg: '#ffd98a', font: 84 });
    for (const sx of [-1, 1]) addDecal(bodyGroup, tex, 2.7, 0.68, sx * (W / 2 + 0.03), baseY + 1.55, -L * 0.16, sx);
  } else if (type === 'limo') {
    const tex = decalTexture({ text: 'EL SOL', sub: 'CASINO VIP', stripe: '#ffc24b', fg: '#ffe2a0', font: 72 });
    for (const sx of [-1, 1]) addDecal(bodyGroup, tex, 2.0, 0.5, sx * (W / 2 + 0.018), baseY + bodyH * 0.55, -0.1, sx);
  }

  // ---- siren lightbar
  let siren = null;
  if (sirenNeeded) {
    const barY = roofTopY + 0.12;
    const barZ = type === 'armored' ? roofZ + 0.6 : roofZ;
    const base = rb(type === 'policeSuv' ? 1.3 : 1.16, 0.07, 0.3, 0.03, 2); base.translate(0, barY - 0.09, barZ);
    const baseMesh = new THREE.Mesh(base, darkMat); bodyGroup.add(baseMesh);
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff2634, toneMapped: false });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x2f7aff, toneMapped: false });
    redMat.color.setScalar(0.4); blueMat.color.setScalar(0.4);
    const red = new THREE.Mesh(rb(0.5, 0.15, 0.26, 0.04, 2), redMat); red.position.set(-0.3, barY + 0.02, barZ); bodyGroup.add(red);
    const blue = new THREE.Mesh(rb(0.5, 0.15, 0.26, 0.04, 2), blueMat); blue.position.set(0.3, barY + 0.02, barZ); bodyGroup.add(blue);
    const mkGlow = (hex, x) => {
      const m = new THREE.SpriteMaterial({ map: glowTexture(), color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const s = new THREE.Sprite(m); s.position.set(x, barY + 0.05, barZ); s.scale.set(2.3, 2.0, 1); bodyGroup.add(s); return s;
    };
    siren = { redMat, blueMat, redGlow: mkGlow(0xff2634, -0.3), blueGlow: mkGlow(0x2f7aff, 0.3) };
  }

  // ---- headlight glow sprites (visible at night)
  const headGlows = [];
  for (const sx of [-1, 1]) {
    const m = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff0c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const s = new THREE.Sprite(m); s.position.set(sx * W * 0.31, baseY + bodyH * 0.7, L / 2 + 0.16); s.scale.set(1.7, 1.15, 1); s.visible = false; bodyGroup.add(s); headGlows.push(s);
  }

  // ---- overdrive underglow
  const ugMat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x27e6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const ugMesh = new THREE.Mesh(new THREE.PlaneGeometry(W + 1.8, L + 1.9), ugMat);
  ugMesh.rotation.x = -Math.PI / 2; ugMesh.position.y = 0.075; ugMesh.renderOrder = 2; ugMesh.visible = false;
  group.add(ugMesh);

  // flame / boost cone at rear (hidden unless boosting)
  const boostMat = new THREE.MeshBasicMaterial({ color: 0x66f0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const boostFlames = [];
  for (const sx of [-0.3, 0.3]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.5, 8, 1, true), boostMat);
    cone.rotation.x = Math.PI / 2; cone.position.set(sx * (type === 'sport' ? 0.45 : 0.7), baseY + 0.26, -L / 2 - 0.6);
    cone.visible = false; group.add(cone); boostFlames.push(cone);
  }

  return {
    group, bodyGroup, wheels, headMat, tailMat, siren, headGlows, ugMat, ugMesh, boostMat, boostFlames,
    dims: { L, W, baseY, bodyH, roofTopY, wheelR: R },
  };
}

// ----------------------------------------------------------------------------
// Vehicle
// ----------------------------------------------------------------------------
let _vid = 1;
export class Vehicle {
  constructor(game, { type = 'sol', x = 0, z = 0, yaw = 0, color = null, colorName = null, kind = 'parked', driver = null } = {}) {
    this.id = _vid++;
    this.game = game;
    this.type = type;
    this.spec = CAR_TYPES[type] || CAR_TYPES.sol;
    this.kind = kind;
    this.driver = driver;      // null | 'player' | 'ai'
    this.ai = null;
    const ci = CAR_COLORS.find(c => c.hex === color);
    this.color = color ?? (type === 'taxi' ? 0xffc62e : type === 'police' || type === 'policeSuv' ? 0x161c2a : type === 'armored' ? 0x2a3142 : CAR_COLORS[(this.id * 7) % CAR_COLORS.length].hex);
    this.colorName = colorName || ci?.name || (type === 'taxi' ? 'Taxi Yellow' : type === 'police' || type === 'policeSuv' ? 'PD Black & White' : type === 'armored' ? 'Gunmetal' : 'Custom');
    this.pos = new THREE.Vector2(x, z);
    this.prevX = x; this.prevZ = z;
    this.yaw = yaw;
    this.vx = 0; this.vz = 0;
    this.steer = 0; this.steerInput = 0;
    this.speed = 0;          // signed forward speed
    this.latSpeed = 0;
    this.input = { throttle: 0, steer: 0, handbrake: false, boost: false, maxSpeedMul: 1 };
    this.maxHealth = this.spec.hp;
    this.health = this.maxHealth;
    this.destroyed = false;
    this.disabledTimer = 0;
    this.stallTimer = 0;
    this.drifting = false;
    this.airTime = 0;
    this.braking = false;
    this.sirenOn = false;
    this.underglowOn = false;
    this.boostActive = false;
    this.isPlayer = false;
    this.isCop = !!this.spec.isCop && (kind === 'police' || kind === 'patrol' || kind === 'truck');
    this.hold = false;
    this.hitCooldown = 0;
    this.smokeTimer = 0;
    this.wheelSpin = 0;
    this.tiltPitch = 0; this.tiltRoll = 0;
    this.visual = buildCarMesh(type, color);
    this.mesh = this.visual.group;
    this.mesh.position.set(x, 0, z); this.mesh.rotation.y = yaw;
    game.scene.add(this.mesh);
    this.removeTimer = -1;
    this.offroad = false;
    this._nearMissCd = 0;
  }

  fwdX() { return Math.sin(this.yaw); }
  fwdZ() { return Math.cos(this.yaw); }
  absSpeed() { return Math.hypot(this.vx, this.vz); }

  setInput(throttle = 0, steer = 0, handbrake = false, boost = false, maxSpeedMul = 1) {
    this.input.throttle = throttle; this.input.steer = steer; this.input.handbrake = handbrake; this.input.boost = boost; this.input.maxSpeedMul = maxSpeedMul;
  }

  applyImpulse(ix, iz) { this.vx += ix; this.vz += iz; }

  step(dt) {
    this.prevX = this.pos.x; this.prevZ = this.pos.y;
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.disabledTimer > 0) this.disabledTimer -= dt;
    if (this.stallTimer > 0) this.stallTimer -= dt;
    const spec = this.spec;
    let inp = this.input;
    if (this.destroyed) {
      // roll to a stop
      const dr = Math.exp(-2.6 * dt); this.vx *= dr; this.vz *= dr;
      this.pos.x += this.vx * dt; this.pos.y += this.vz * dt;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      this.speed = this.vx * fx + this.vz * fz; this.latSpeed = 0; this.drifting = false; this.braking = false;
      return;
    }
    if (this.disabledTimer > 0 || this.stallTimer > 0) {
      inp = { throttle: 0, steer: 0, handbrake: true, boost: false, maxSpeedMul: 1 };
    }
    const boost = !!inp.boost && inp.throttle > 0.1;
    this.boostActive = boost;
    const maxV = spec.maxSpeed * (inp.maxSpeedMul || 1) * (boost ? 1.24 : 1);
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const oldVf = this.vx * fx + this.vz * fz;
    let vf = oldVf;
    const t = clamp(inp.throttle || 0, -1, 1);
    const accel = spec.accel * (boost ? 1.7 : 1) * ((inp.maxSpeedMul || 1) > 1.05 ? 1.15 : 1);
    let braking = false;
    if (t > 0.01) {
      if (vf < -0.6) { vf = Math.min(0, vf + spec.brake * t * dt); braking = true; }
      else {
        const k = 1 - clamp(vf / maxV, 0, 1);
        vf += accel * t * (0.3 + 0.7 * k) * dt;
      }
    } else if (t < -0.01) {
      if (vf > 0.6) { vf = Math.max(0, vf + spec.brake * t * dt); braking = true; }
      else {
        const k = 1 - clamp(-vf / (maxV * 0.34), 0, 1);
        vf += accel * 0.72 * t * (0.45 + 0.55 * k) * dt;
      }
    } else {
      vf *= Math.exp(-0.5 * dt);
      if (Math.abs(vf) < 0.06) vf = 0;
    }
    // aerodynamic drag / cap
    vf *= Math.exp(-(0.006 + 0.00022 * Math.abs(vf)) * dt);
    if (vf > maxV) vf = Math.max(maxV, vf - 14 * dt);
    if (vf < -maxV * 0.36) vf = Math.min(-maxV * 0.36, vf + 14 * dt);
    if (inp.handbrake) { vf *= Math.exp(-1.25 * dt); braking = braking || oldVf > 1; }
    // write engine delta along old forward
    this.vx += (vf - oldVf) * fx; this.vz += (vf - oldVf) * fz;
    // steering
    this.steer = damp(this.steer, clamp(inp.steer || 0, -1, 1), 9, dt);
    const spd = Math.abs(vf);
    const turnEffort = clamp(spd / 5.0, 0, 1) * (1 - 0.56 * clamp(spd / spec.maxSpeed, 0, 1));
    const handbrakeSlide = inp.handbrake && spd > 5;
    const yawRate = this.steer * spec.turn * turnEffort * (handbrakeSlide ? 1.34 : 1) * (boost ? 1.06 : 1);
    if (spd > 0.3) this.yaw += yawRate * dt * Math.sign(vf);
    // new axes
    fx = Math.sin(this.yaw); fz = Math.cos(this.yaw);
    const rx = -fz, rz = fx;
    let nvf = this.vx * fx + this.vz * fz;
    let nvl = this.vx * rx + this.vz * rz;
    const grip = spec.grip * (inp.handbrake ? 0.2 : 1) * (boost ? 0.9 : 1);
    nvl *= Math.exp(-grip * dt);
    // low speed lateral clamp
    if (spd < 1.2) nvl *= Math.exp(-8 * dt);
    this.vx = fx * nvf + rx * nvl; this.vz = fz * nvf + rz * nvl;
    this.pos.x += this.vx * dt; this.pos.y += this.vz * dt;
    this.speed = nvf; this.latSpeed = nvl; this.braking = braking;
    this.drifting = Math.abs(nvl) > 3.2 && spd > 7 && !this.airTime;
    this.wheelSpin += nvf * dt / spec.wheelR;
  }

  syncMesh(dt, night, time) {
    const v = this.visual;
    this.mesh.position.set(this.pos.x, 0, this.pos.y);
    this.mesh.rotation.y = this.yaw;
    // body tilt
    const acc = (this.speed - (this._prevSpeed ?? 0)) / Math.max(dt, 0.001); this._prevSpeed = this.speed;
    let tp = this.destroyed ? 0.03 : clamp(-acc * 0.0035, -0.045, 0.05);
    let tr = this.destroyed ? 0.06 : clamp(this.steer * this.speed * 0.0016, -0.05, 0.05);
    this.tiltPitch = damp(this.tiltPitch, tp, 6, dt); this.tiltRoll = damp(this.tiltRoll, tr, 6, dt);
    v.bodyGroup.rotation.x = this.tiltPitch; v.bodyGroup.rotation.z = this.tiltRoll;
    // wheels
    for (const w of v.wheels) {
      w.spin.rotation.x = this.wheelSpin;
      if (w.front) w.pivot.rotation.y = this.steer * 0.48;
    }
    // lights
    const alive = !this.destroyed;
    v.headMat.color.setRGB(1.0, 0.94, 0.8).multiplyScalar(alive ? lerp(0.85, 2.3, night) : 0.12);
    const tailK = (alive ? lerp(0.62, 1.25, night) : 0.15) * (this.braking ? 1.9 : 1);
    v.tailMat.color.setRGB(1.0, 0.14, 0.2).multiplyScalar(tailK);
    const glowOn = night > 0.04 && alive;
    for (const s of v.headGlows) { s.visible = glowOn; s.material.opacity = night * 0.62; }
    // siren
    if (v.siren) {
      const s = v.siren;
      if (this.sirenOn && alive) {
        if (this.disabledTimer > 0) {
          const f = Math.sin(time * 40 + this.id) > 0 ? 0.55 : 0.1;
          s.redMat.color.setScalar(f); s.blueMat.color.setScalar(f * 0.8);
          s.redGlow.material.opacity = f * 0.5; s.blueGlow.material.opacity = f * 0.4;
        } else {
          const ph = time * 8.5 + this.id * 1.3;
          const redOn = Math.sin(ph) > 0;
          s.redMat.color.setRGB(1, 0.12, 0.18).multiplyScalar(redOn ? 2.2 : 0.22);
          s.blueMat.color.setRGB(0.16, 0.45, 1).multiplyScalar(redOn ? 0.22 : 2.4);
          s.redGlow.material.opacity = redOn ? 0.75 : 0.04;
          s.blueGlow.material.opacity = redOn ? 0.04 : 0.75;
        }
      } else {
        s.redMat.color.setScalar(0.35 * (alive ? 1 : 0.1)); s.blueMat.color.setScalar(0.35 * (alive ? 1 : 0.1));
        s.redGlow.material.opacity = 0; s.blueGlow.material.opacity = 0;
      }
    }
    // underglow & boost flames
    const ugOn = this.underglowOn && alive;
    v.ugMesh.visible = ugOn || this.boostActive;
    if (v.ugMesh.visible) {
      const target = this.boostActive ? 0.95 : (0.5 + 0.16 * Math.sin(time * 7 + this.id));
      v.ugMat.color.set(this.boostActive ? 0x7df3ff : 0x27e6ff);
      v.ugMat.opacity = damp(v.ugMat.opacity, target, 12, dt);
    }
    for (const f of v.boostFlames) {
      f.visible = this.boostActive;
      if (this.boostActive) {
        const s = 0.75 + Math.sin(time * 43 + f.position.x * 9) * 0.28;
        f.scale.set(1, s, 1); v.boostMat.opacity = 0.85;
      }
    }
  }

  dispose() {
    this.game.scene.remove(this.mesh);
    this.mesh.traverse(o => { if (o.isMesh) { /* geometries are unique per car; materials shared except few */ } });
  }
}

// ----------------------------------------------------------------------------
// VehicleSystem — owns physics world, traffic, parked cars, collisions
// ----------------------------------------------------------------------------
export class VehicleSystem {
  constructor(game) {
    this.game = game;
    this.vehicles = [];
    this._colPairs = [];
    this._tmp = new THREE.Vector2();
    this.trafficTimer = 0;
    this.trafficTarget = 16;
  }

  add(v) { this.vehicles.push(v); return v; }
  remove(v) {
    const i = this.vehicles.indexOf(v); if (i >= 0) this.vehicles.splice(i, 1);
    v.dispose();
  }

  createVehicle(opts) {
    const v = new Vehicle(this.game, opts);
    this.vehicles.push(v);
    return v;
  }

  // ---------------------------------------------------------------- initial city cars
  initCars() {
    const rng = makeRng(24680);
    const w = this.game.world;
    const colors = CAR_COLORS.map(c => c.hex);
    const pickCol = () => colors[rng.int(0, colors.length - 1)];
    const placed = [];
    const farEnough = (x, z, minD) => placed.every(p => Math.hypot(p.x - x, p.z - z) >= minD);

    // 1) Hero's neighbour: the orange Pico outside Casa Rico
    const first = this.createVehicle({ type: START_CAR.type, x: START_CAR.x, z: START_CAR.z, yaw: START_CAR.yaw, color: 0xff7a3d, colorName: 'Sunset Orange', kind: 'parked' });
    first.isStarterCar = true;
    placed.push({ x: START_CAR.x, z: START_CAR.z });

    // 2) Hand-placed flavour cars
    const hand = [
      { type: 'sol', x: -128, z: 114.3, yaw: -Math.PI / 2, color: 0x1fb8b0 },    // north curb near start street
      { type: 'muscle', x: 126, z: 125.8, yaw: Math.PI / 2, color: 0xd93b4a },     // on road z=120 east side
      { type: 'sport', x: -59.8, z: 84, yaw: Math.PI, color: 0xffc43d },           // near pier approach
      { type: 'taxi', x: 6, z: 150, yaw: 0, color: 0xffc62e },
      { type: 'taco', x: 42, z: 190.2, yaw: Math.PI / 2 + 0.1, color: 0xf7efdd },  // on the promenade near the pier
      { type: 'suv', x: -12, z: 120, yaw: Math.PI, color: 0x343b4a },
      { type: 'limo', x: 66, z: 185.5, yaw: Math.PI, color: 0x0e1015 },            // outside Hotel Mirage-ish on Ocean Drive
      { type: 'van', x: 24, z: -66, yaw: Math.PI / 2, color: 0x55b6f2 },
      { type: 'sport', x: 160, z: 185.5, yaw: 0, color: 0xf0559a },                // near lighthouse road
      { type: 'sol', x: 174, z: 168, yaw: 0, color: 0xeef1f5 },
      { type: 'muscle', x: 42, z: -66.2, yaw: Math.PI / 2, color: 0x7c56d9 },      // by the tower
      { type: 'pico', x: -96, z: 185.5, yaw: Math.PI, color: 0x1fb8b0 },
      // Police cruisers parked outside HQ (steal at your own risk)
      { type: 'police', x: 113.9, z: 82, yaw: Math.PI, color: 0x161c2a, kind: 'parked' },
      { type: 'police', x: 113.9, z: 100, yaw: Math.PI, color: 0x161c2a, kind: 'parked' },
    ];
    for (const h of hand) {
      if (!farEnough(h.x, h.z, 7)) continue;
      this.createVehicle({ ...h, kind: h.kind || 'parked' });
      placed.push({ x: h.x, z: h.z });
    }

    // 3) Random parked cars from the curb spots, spread around the city with cluster seeding
    const spots = w.parkingSpots.slice();
    // deterministic shuffle
    for (let i = spots.length - 1; i > 0; i--) { const j = rng.int(0, i); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    const hotspots = [{ x: -150, z: 120, n: 3, r: 75 }, { x: 0, z: 184, n: 3, r: 75 }, { x: 30, z: -62, n: 3, r: 75 }, { x: 160, z: 180, n: 3, r: 80 }, { x: 0, z: 0, n: 3, r: 90 }];
    const hotCounts = hotspots.map(() => 0);
    const typePool = ['sol', 'sol', 'pico', 'pico', 'suv', 'suv', 'van', 'muscle', 'sport', 'taxi', 'limo'];
    const addSpot = (s) => {
      const type = typePool[rng.int(0, typePool.length - 1)];
      let color = pickCol();
      if (type === 'taxi') color = 0xffc62e;
      const farEnough = placed.every(p => Math.hypot(p.x - s.x, p.z - s.z) >= 8.5);
      if (!farEnough) return false;
      // don't park on the mission markers
      if (Math.hypot(s.x - 0, s.z - 240) < 12 || Math.hypot(s.x - TOWER_POS.x, s.z - (TOWER_POS.z + 14)) < 12) return false;
      this.createVehicle({ type, x: s.x, z: s.z, yaw: s.yaw, color, kind: 'parked' });
      placed.push({ x: s.x, z: s.z });
      return true;
    };
    for (let hi = 0; hi < hotspots.length; hi++) {
      const hs = hotspots[hi];
      for (const s of spots) {
        if (hotCounts[hi] >= hs.n) break;
        if (Math.hypot(s.x - hs.x, s.z - hs.z) > hs.r) continue;
        if (addSpot(s)) hotCounts[hi]++;
      }
    }
    let guard = 0;
    while (placed.length < 40 && guard++ < 400) addSpot(spots[rng.int(0, spots.length - 1)]);

    // 4) Moving traffic
    for (let i = 0; i < this.trafficTarget; i++) this.spawnTrafficCar(true);
  }

  // ---------------------------------------------------------------- traffic spawning
  _randomTrafficSpec() {
    const pool = ['sol', 'sol', 'pico', 'pico', 'suv', 'van', 'taxi', 'muscle', 'sport', 'limo', 'taco', 'suv'];
    const type = pool[Math.floor(Math.random() * pool.length)];
    let color = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)].hex;
    if (type === 'taxi') color = 0xffc62e;
    if (type === 'taco') color = 0xf7efdd;
    return { type, color };
  }

  // Spawn a traffic car on a random road edge, respecting distance constraints.
  spawnTrafficCar(initial = false, avoidNearPlayer = true) {
    const w = this.game.world;
    const pp = this.game.player ? this.game.player.getPos() : { x: -150, z: 130 };
    let best = null;
    for (let tries = 0; tries < 24; tries++) {
      const axis = Math.random() < 0.5 ? 0 : 1;
      const ri = Math.floor(Math.random() * ROADS.length);
      const seg = Math.floor(Math.random() * (ROADS.length - 1));
      const dir = Math.random() < 0.5 ? 1 : -1;
      const a = ROADS[seg] + (dir > 0 ? 8 : ROADS[seg + 1] - ROADS[seg] - 8);
      const b = ROADS[seg + 1] - (dir > 0 ? 8 : ROADS[seg + 1] - ROADS[seg] - 8);
      const t = 0.2 + Math.random() * 0.6;
      const along = dir > 0 ? a + (b - a) * t : a - (a - b) * t;
      const lane = 2.2;
      let x, z, yaw, cur, next;
      if (axis === 0) { // road along Z at x=ROADS[ri]
        const i = seg + (dir > 0 ? 0 : 1), j = i + dir;
        // +Z (south) is yaw 0, on the -X side lane (x = r - lane). -Z (north) yaw PI, lane +X (r + lane)
        x = ROADS[ri] + (dir > 0 ? -lane : lane); z = along; yaw = dir > 0 ? 0 : Math.PI;
        cur = [ri, i]; next = [ri, j];
      } else {
        const j = ri, i = seg + (dir > 0 ? 0 : 1), inext = i + dir;
        x = along; z = ROADS[ri] + (dir > 0 ? lane : -lane); yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        cur = [i, j]; next = [inext, j];
      }
      const dPlayer = Math.hypot(x - pp.x, z - pp.z);
      if (avoidNearPlayer && dPlayer < 42) continue;
      if (initial && dPlayer > 130) continue;
      if (this.vehicles.some(v => Math.hypot(v.pos.x - x, v.pos.y - z) < 7)) continue;
      best = { x, z, yaw, cur, next };
      if (dPlayer < 115) break;
    }
    if (!best) return null;
    const { type, color } = this._randomTrafficSpec();
    const v = this.createVehicle({ type, x: best.x, z: best.z, yaw: best.yaw, color, kind: 'traffic', driver: 'ai' });
    v.ai = new AIDriver(this.game, 'traffic');
    v.ai.initTraffic(v, best.cur, best.next);
    v.vx = Math.sin(best.yaw) * 8; v.vz = Math.cos(best.yaw) * 8;
    return v;
  }

  _maintainTraffic(dt) {
    this.trafficTimer -= dt;
    if (this.trafficTimer > 0) return;
    this.trafficTimer = 0.6;
    let traffic = 0;
    const pp = this.game.player ? this.game.player.getPos() : { x: 0, z: 0 };
    for (const v of this.vehicles) {
      if (v.kind === 'traffic') {
        traffic++;
        // recycle far-away traffic
        if (Math.hypot(v.pos.x - pp.x, v.pos.y - pp.z) > 185 || v.pos.y > 230 || v.pos.y < -200) {
          const idx = this.vehicles.indexOf(v); if (idx >= 0) this.vehicles.splice(idx, 1); v.dispose(); traffic--;
        }
      }
    }
    if (traffic < this.trafficTarget) this.spawnTrafficCar(false, true);
  }

  // Safely teleport a stuck traffic car to another road edge away from the player.
  resetTrafficCar(v) {
    const w = this.game.world;
    const pp = this.game.player ? this.game.player.getPos() : { x: 0, z: 0 };
    for (let tries = 0; tries < 24; tries++) {
      const axis = Math.random() < 0.5 ? 0 : 1;
      const ri = Math.floor(Math.random() * ROADS.length), seg = Math.floor(Math.random() * (ROADS.length - 1));
      const dir = Math.random() < 0.5 ? 1 : -1;
      const r0 = ROADS[seg], r1 = ROADS[seg + 1];
      const along = dir > 0 ? r0 + 14 + Math.random() * (r1 - r0 - 28) : r1 - 14 - Math.random() * (r1 - r0 - 28);
      let x, z, yaw, cur, next;
      if (axis === 0) {
        const i = seg + (dir > 0 ? 0 : 1), j = i + dir;
        x = ROADS[ri] + (dir > 0 ? -2.2 : 2.2); z = along; yaw = dir > 0 ? 0 : Math.PI; cur = [ri, i]; next = [ri, j];
      } else {
        const j = ri, i = seg + (dir > 0 ? 0 : 1), inext = i + dir;
        x = along; z = ROADS[ri] + (dir > 0 ? 2.2 : -2.2); yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2; cur = [i, j]; next = [inext, j];
      }
      const d = Math.hypot(x - pp.x, z - pp.z);
      if (d < 34 || d > 150) continue;
      if (this.vehicles.some(o => o !== v && Math.hypot(o.pos.x - x, o.pos.y - z) < 7)) continue;
      v.pos.set(x, z); v.yaw = yaw; v.vx = Math.sin(yaw) * 7; v.vz = Math.cos(yaw) * 7; v.steer = 0;
      v._revT = 0; v._stuckT = 0; v._revCount = 0;
      if (v.ai) v.ai.initTraffic(v, cur, next);
      return true;
    }
    v._revCount = 0; v._revT = 0; v._stuckT = 0;
    return false;
  }

  // ---------------------------------------------------------------- physics update
  update(dt, night, time) {
    const game = this.game, world = game.world;
    const playerV = game.player ? game.player.currentVehicle : null;

    // 1) controllers fill inputs
    for (const v of this.vehicles) {
      if (v.ai && v.driver === 'ai') v.ai.update(dt, v);
      else if (v.driver === 'player' && game.player) game.player.fillVehicleInput(v);
      else if (!v.driver) v.setInput(0, 0, true, false, 1);
    }
    // 2) step & static collisions
    for (const v of this.vehicles) {
      v.step(dt);
      world.isOnLand(v.pos.x, v.pos.y);
      if (!world.isOnLand(v.pos.x, v.pos.y)) {
        // try sliding
        const ox = v.prevX, oz = v.prevZ;
        let fixed = false;
        if (world.isOnLand(v.pos.x, oz)) { v.pos.y = oz; v.vz = 0; fixed = true; }
        else if (world.isOnLand(ox, v.pos.y)) { v.pos.x = ox; v.vx = 0; fixed = true; }
        if (!fixed) { v.pos.x = ox; v.pos.y = oz; v.vx *= -0.2; v.vz *= -0.2; }
        if (v === playerV) {
          this._boundaryCd = (this._boundaryCd || 0) - dt;
          if (this._boundaryCd <= 0) {
            this._boundaryCd = 1.2;
            game.fx.waterSplash(v.pos.x, v.pos.y);
            game.onBoundaryBump(v);
          }
        }
      }
      v._staticHit = null;
      if (!v.destroyed) this._resolveStatic(v, world, game);
    }
    // 3) vehicle-vehicle collisions
    this._resolveVehiclePairs(dt, game, playerV);
    // 4) after-collision checks: damage, smoke, wreck removal, noise FX
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.removeTimer > 0) {
        v.removeTimer -= dt;
        if (v.removeTimer <= 0) { this.vehicles.splice(i, 1); v.dispose(); continue; }
      }
      if (v.health < v.maxHealth * 0.45 && !v.destroyed) {
        v.smokeTimer -= dt;
        if (v.smokeTimer <= 0) {
          v.smokeTimer = 0.09;
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
          const sev = v.health / v.maxHealth;
          const sx = v.pos.x + fx * v.spec.len * 0.32, sz = v.pos.y + fz * v.spec.len * 0.32;
          game.fx.smoke(sx, 0.95, sz, v.vx * 0.3 + (Math.random() - 0.5), 1.2 + Math.random(), v.vz * 0.3 + (Math.random() - 0.5), {
            life: 1.1 + Math.random() * 0.6, size: 0.45, size1: 2.4 + (1 - sev) * 1.5, color: sev < 0.22 ? 0x26262a : 0x7d7f86, alpha: sev < 0.22 ? 0.6 : 0.4, drag: 1.0,
          });
          if (sev < 0.22 && Math.random() < 0.5) game.fx.spark(sx, 1.0, sz, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, { life: 0.4, size: 0.22, color: 0xff8a2a });
        }
      }
    }
    // 5) tyre smoke + skids + audio feedback for player/active vehicles
    for (const v of this.vehicles) {
      if (v.destroyed) continue;
      const sliding = v.drifting || (v.input.handbrake && v.absSpeed() > 5);
      if (sliding) {
        this._skidAcc = (this._skidAcc || 0) + dt;
        if (this._skidAcc > 0.035) {
          this._skidAcc = 0;
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx;
          const rearZ = -v.spec.len * 0.3;
          const bx = v.pos.x + fx * rearZ, bz = v.pos.y + fz * rearZ;
          const halfW = v.spec.wid * 0.42;
          const onSand = v.pos.y > 196;
          for (const s of [-1, 1]) {
            const wx = bx + rx * halfW * s, wz = bz + rz * halfW * s;
            if (onSand) game.fx.dust(wx, wz); else { game.fx.tireSmoke(wx, wz, 1); game.fx.addSkid(wx, wz, world.groundY(wx, wz) + 0.012, v.yaw, Math.min(1, Math.abs(v.latSpeed) / 8)); }
          }
        }
      }
    }
    // 6) sync visuals
    for (const v of this.vehicles) v.syncMesh(dt, night, time);
    // 7) traffic maintenance
    this._maintainTraffic(dt);
  }

  _resolveStatic(v, world, game) {
    const spec = v.spec;
    const r = spec.wid * 0.5 + 0.08;
    const off = spec.len * 0.27;
    let impact = 0, hnx = 0, hnz = 0, hitCollider = null;
    for (const c of world.colliders) {
      if (c.kind === 'prop') continue;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      // quick reject
      const qx = v.pos.x, qz = v.pos.y;
      if (qx + off + r < c.x1 || qx - off - r > c.x2 || qz + off + r < c.z1 || qz - off - r > c.z2) continue;
      for (const s of [1, -1]) {
        const cx = v.pos.x + fx * off * s, cz = v.pos.y + fz * off * s;
        const nx0 = clamp(cx, c.x1, c.x2), nz0 = clamp(cz, c.z1, c.z2);
        let dx = cx - nx0, dz = cz - nz0;
        let d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        let nx, nz, pen;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = r - d; }
        else {
          const l = cx - c.x1, rr = c.x2 - cx, t = cz - c.z1, b = c.z2 - cz;
          const m = Math.min(l, rr, t, b);
          if (m === l) { nx = -1; nz = 0; pen = l + r; } else if (m === rr) { nx = 1; nz = 0; pen = rr + r; }
          else if (m === t) { nx = 0; nz = -1; pen = t + r; } else { nx = 0; nz = 1; pen = b + r; }
        }
        v.pos.x += nx * pen; v.pos.y += nz * pen;
        // velocity response
        const vn = v.vx * nx + v.vz * nz;
        if (vn < 0) {
          const rest = 0.28;
          v.vx -= nx * vn * (1 + rest); v.vz -= nz * vn * (1 + rest);
          // scrub a bit of speed
          v.vx *= 0.9; v.vz *= 0.9;
          const imp = -vn;
          if (imp > impact) { impact = imp; hnx = nx; hnz = nz; hitCollider = c; }
          // small yaw nudge
          const rx = -fz, rz = fx;
          const nDotR = nx * rx + nz * rz;
          v.yaw -= s * nDotR * clamp(imp * 0.006, 0, 0.09);
          // re-evaluate circle positions on next collision
        }
      }
    }
    if (impact > 3.2 && v.hitCooldown <= 0) {
      v.hitCooldown = 0.22;
      const dmg = clamp((impact - 3.2) * 1.25, 0, 38);
      const point = { x: v.pos.x + hnx * -r, z: v.pos.y + hnz * -r };
      this.damageVehicle(v, dmg, impact > 9 ? 'crash' : 'scrape');
      game.onVehicleImpact(v, point, impact, hitCollider);
    }
  }

  _resolveVehiclePairs(dt, game, playerV) {
    const vs = this.vehicles.slice();
    const n = vs.length;
    for (let i = 0; i < n; i++) {
      const a = vs[i];
      for (let j = i + 1; j < n; j++) {
        const b = vs[j];
        const dx0 = b.pos.x - a.pos.x, dz0 = b.pos.y - a.pos.y;
        const maxD = (a.spec.len + b.spec.len) * 0.5 + 1.2;
        if (dx0 * dx0 + dz0 * dz0 > maxD * maxD) continue;
        // near miss detection for player (handled earlier, skip)
        const afx = Math.sin(a.yaw), afz = Math.cos(a.yaw), arx = -afz, arz = afx;
        const bfx = Math.sin(b.yaw), bfz = Math.cos(b.yaw), brx = -bfz, brz = bfx;
        const ac = [[a.pos.x + afx * a.spec.len * 0.27, a.pos.y + afz * a.spec.len * 0.27], [a.pos.x - afx * a.spec.len * 0.27, a.pos.y - afz * a.spec.len * 0.27]];
        const bc = [[b.pos.x + bfx * b.spec.len * 0.27, b.pos.y + bfz * b.spec.len * 0.27], [b.pos.x - bfx * b.spec.len * 0.27, b.pos.y - bfz * b.spec.len * 0.27]];
        const ra = a.spec.wid * 0.5 + 0.06, rb = b.spec.wid * 0.5 + 0.06;
        let bestPen = 0, bnx = 0, bnz = 0, bcx = 0, bcz = 0, aOff = 0;
        for (const [ai, acp] of ac.entries()) for (const bcp of bc) {
          const dx = bcp[0] - acp[0], dz = bcp[1] - acp[1];
          const d2 = dx * dx + dz * dz, rr = ra + rb;
          if (d2 < rr * rr) {
            const d = Math.sqrt(Math.max(d2, 1e-6));
            const pen = rr - d;
            if (pen > bestPen) { bestPen = pen; bnx = d > 1e-4 ? dx / d : dx0 || 1; bnz = d > 1e-4 ? dz / d : dz0 || 0; bcx = acp[0] + bnx * (ra - pen * 0.5); bcz = acp[1] + bnz * (ra - pen * 0.5); aOff = ai === 0 ? 1 : -1; }
          }
        }
        if (bestPen <= 0) continue;
        const ma = a.destroyed ? a.spec.mass * 2.2 : a.spec.mass, mb = b.destroyed ? b.spec.mass * 2.2 : b.spec.mass;
        const ima = 1 / ma, imb = 1 / mb, imSum = ima + imb;
        // positional correction
        const corr = Math.max(bestPen - 0.01, 0) * 0.8;
        a.pos.x -= bnx * corr * (ima / imSum); a.pos.y -= bnz * corr * (ima / imSum);
        b.pos.x += bnx * corr * (imb / imSum); b.pos.y += bnz * corr * (imb / imSum);
        // impulse
        const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
        const vn = rvx * bnx + rvz * bnz;
        if (vn < 0) {
          const e = 0.22;
          const jimp = -(1 + e) * vn / imSum;
          a.vx -= bnx * jimp * ima; a.vz -= bnz * jimp * ima;
          b.vx += bnx * jimp * imb; b.vz += bnz * jimp * imb;
          const rel = -vn;
          if (rel > 2.4) {
            const th = (a, b) => {
              if (a.hitCooldown > 0) return;
              a.hitCooldown = 0.2;
              let dmg = clamp(rel * 0.75 * (mb / (ma + mb)) * 2.0, 0, 30);
              // patrol units nudge rather than demolish the player; low heat is gentler still
              const wl = game.police.wanted;
              if (a === playerV && b.kind === 'police') dmg *= (wl <= 1 ? 0.15 : 0.5);
              if (b === playerV && a.kind === 'police') dmg *= (wl <= 1 ? 0.6 : 0.85);
              this.damageVehicle(a, dmg, 'crash');
            };
            th(a, b); th(b, a);
          }
          // yaw kicks
          const arDotN = bnx * arx + bnz * arz, brDotN = bnx * brx + bnz * brz;
          a.yaw -= aOff * arDotN * clamp(rel * 0.004, 0, 0.08) * (mb / (ma + mb)) * 2;
          b.yaw += aOff * brDotN * clamp(rel * 0.004, 0, 0.08) * (ma / (ma + mb)) * 2;
          // event callbacks for impacts involving player
          if (rel > 3 && (a === playerV || b === playerV)) {
            const other = a === playerV ? b : a;
            game.onPlayerCarContact(other, rel, bcx, bcz);
          }
        }
      }
    }
  }

  damageVehicle(v, amount, source = 'crash') {
    if (v.destroyed || amount <= 0) return;
    v.health = Math.max(0, v.health - amount);
    if (v.health <= 0) this.destroyVehicle(v, source);
  }

  destroyVehicle(v, source = 'crash') {
    if (v.destroyed) return;
    v.destroyed = true; v.health = 0; v.sirenOn = false; v.disabledTimer = 0;
    v.boostActive = false;
    const game = this.game;
    game.fx.explosion(v.pos, v.type === 'armored' ? 1.7 : 1.0);
    game.audio.playExplosion(v === game.player?.currentVehicle ? 1 : 0.6);
    if (v.removeTimer < 0) v.removeTimer = v.kind === 'parked' ? 30 : 7.5;
    game.onVehicleDestroyed(v, source);
  }

  // EMP pulse: stall traffic, disables handled by AI/police; returns count hit
  onEmp(pos, radius, sourceV) {
    let n = 0;
    for (const v of this.vehicles) {
      if (v === sourceV || v.destroyed) continue;
      const d = Math.hypot(v.pos.x - pos.x, v.pos.y - pos.z);
      if (d > radius) continue;
      if (v.isCop) continue; // cops handled by police system
      v.stallTimer = Math.max(v.stallTimer, 2.8);
      if (v.driver !== 'player') { v.vx *= 0.35; v.vz *= 0.35; }
      this.game.fx.sparkBurst(v.pos, { count: 10, speed: 6, color: 0x27e6ff, life: 0.4, y: 0.8 });
      n++;
    }
    return n;
  }

  // Find best vehicle the player can interact with (point-to-box distance)
  findNearestVehicle(x, z, maxDist = 3.1, exclude = null) {
    let best = null, bestD = maxDist;
    for (const v of this.vehicles) {
      if (v === exclude || v.destroyed || v.kind === 'truck') continue;
      if (v.removeTimer > 0) continue;
      const dx = x - v.pos.x, dz = z - v.pos.y;
      if (Math.abs(dx) > v.spec.len + 4 || Math.abs(dz) > v.spec.len + 4) continue;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx;
      const lx = dx * rx + dz * rz;
      const lz = dx * fx + dz * fz;
      const cx = clamp(lx, -v.spec.wid / 2 - 0.25, v.spec.wid / 2 + 0.25);
      const cz = clamp(lz, -v.spec.len / 2 - 0.3, v.spec.len / 2 + 0.3);
      const d = Math.hypot(lx - cx, lz - cz);
      if (d <= bestD) { bestD = d; best = v; }
    }
    return best;
  }
}

// ============================================================================
// MIRAGE BAY — stylised low-poly characters (Rico, Vex, Mika) + animation rig
// ============================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeCanvas, canvasTex, clamp, lerp, damp } from './utils.js';

const matCache = new Map();
function M(color, { rough = 0.72, metal = 0.0, emissive = null, emissiveIntensity = 0, side = THREE.FrontSide } = {}) {
  const key = `${color}|${rough}|${metal}|${emissive}|${emissiveIntensity}|${side}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side });
  if (emissive !== null) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = emissiveIntensity; }
  matCache.set(key, m);
  return m;
}

function rbox(w, h, d, r = 0.03, seg = 2) { return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); }
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false;
  return m;
}

export function makeBackEmblem() {
  const c = makeCanvas(256, 208), g = c.getContext('2d');
  // sun with stripes
  const cx = 128, cy = 76, R = 50;
  const grd = g.createLinearGradient(0, cy - R, 0, cy + R);
  grd.addColorStop(0, '#ffe27a'); grd.addColorStop(0.55, '#ff9a3d'); grd.addColorStop(1, '#ff3f8e');
  g.fillStyle = grd;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5; i++) g.fillRect(cx - R, cy + 4 + i * 10, R * 2, 3 + i * 0.8);
  g.globalCompositeOperation = 'source-over';
  // rays
  g.strokeStyle = 'rgba(255,226,122,.8)'; g.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * (R + 8), cy + Math.sin(a) * (R + 8));
    g.lineTo(cx + Math.cos(a) * (R + 22 + (i % 2) * 8), cy + Math.sin(a) * (R + 22 + (i % 2) * 8)); g.stroke();
  }
  // text
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = '400 70px "Bebas Neue"';
  g.lineWidth = 7; g.strokeStyle = '#0a3a3e'; g.lineJoin = 'round';
  g.strokeText('VEGA', 128, 170);
  g.fillStyle = '#fff4d8'; g.fillText('VEGA', 128, 170);
  g.font = '700 17px "Barlow Condensed"'; g.fillStyle = '#ffd27a';
  g.fillText('MIRAGE BAY · 07', 128, 194);
  return canvasTex(c, { aniso: 4 });
}

export const CHARACTER_OPTS = {
  rico: {
    skin: 0xc98d63, jacket: 0x109e96, jacketDark: 0x0b7b76, trim: 0xffc24b, shirt: 0xf4efe2, pants: 0x1c2740, shoes: 0xf1ede2,
    shoeSole: 0xff7a3d, hair: 0x1d1612, hairStyle: 'quiff', glasses: 'aviator', emblem: true, chain: true, jacketStyle: 'bomber', scale: 0.96,
  },
  vex: {
    skin: 0xd6a37e, jacket: 0xf1ede2, jacketDark: 0xd6d0c4, trim: 0xffc24b, shirt: 0x14161c, pants: 0xe6e1d5, shoes: 0x14151a,
    shoeSole: 0x0a0a0c, hair: 0x2a2622, hairStyle: 'slick', glasses: 'mirror', emblem: false, chain: false, jacketStyle: 'suit', tie: 0xffc24b, scale: 1.03,
  },
  mika: {
    skin: 0xd49a72, jacket: 0x14264a, jacketDark: 0x0e1c38, trim: 0xffc24b, shirt: 0x0d1528, pants: 0x101c36, shoes: 0x0c0c10,
    shoeSole: 0x050506, hair: 0x1a1210, hairStyle: 'bob', glasses: 'none', emblem: false, chain: false, jacketStyle: 'uniform', tie: 0x0c1830, cap: true, badge: true, scale: 0.93,
  },
};

export function buildCharacter(inputOpts) {
  const o = Object.assign({}, CHARACTER_OPTS.rico, inputOpts);
  const skin = M(o.skin, { rough: 0.62 });
  const skinDark = M(new THREE.Color(o.skin).multiplyScalar(0.82).getHex(), { rough: 0.65 });
  const jacket = M(o.jacket, { rough: o.jacketStyle === 'bomber' ? 0.45 : 0.72 });
  const jacketDark = M(o.jacketDark, { rough: 0.6 });
  const trim = M(o.trim, { rough: 0.45, metal: 0.35 });
  const shirt = M(o.shirt, { rough: 0.8 });
  const pants = M(o.pants, { rough: 0.82 });
  const shoes = M(o.shoes, { rough: 0.55 });
  const sole = M(o.shoeSole, { rough: 0.6 });
  const hair = M(o.hair, { rough: 0.62 });
  const gold = M(0xffc94d, { rough: 0.28, metal: 0.85 });
  const dark = M(0x14161c, { rough: 0.55 });

  const group = new THREE.Group();
  const body = new THREE.Group(); group.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.96; body.add(hips);
  // pelvis
  hips.add(mesh(rbox(0.39, 0.24, 0.26, 0.06), pants, 0, 0.02, 0));
  if (o.jacketStyle !== 'bomber') hips.add(mesh(rbox(0.4, 0.06, 0.27, 0.02), dark, 0, 0.12, 0));

  // torso
  const torso = new THREE.Group(); torso.position.y = 1.04; body.add(torso);
  const chest = mesh(rbox(0.5, 0.5, 0.3, 0.085), jacket, 0, 0.25, 0);
  torso.add(chest);
  // shoulders slight pads
  torso.add(mesh(rbox(0.18, 0.16, 0.28, 0.06), jacketDark, -0.235, 0.43, 0));
  torso.add(mesh(rbox(0.18, 0.16, 0.28, 0.06), jacketDark, 0.235, 0.43, 0));

  if (o.jacketStyle === 'bomber') {
    // open jacket front: white tee + collar + ribbed hem and cuffs are gold trim
    torso.add(mesh(rbox(0.18, 0.44, 0.05, 0.02), shirt, 0, 0.25, 0.142));
    // jacket lapels
    const lapL = mesh(new THREE.BoxGeometry(0.075, 0.34, 0.045), jacketDark, 0.105, 0.3, 0.158); lapL.rotation.z = 0.15; torso.add(lapL);
    const lapR = mesh(new THREE.BoxGeometry(0.075, 0.34, 0.045), jacketDark, -0.105, 0.3, 0.158); lapR.rotation.z = -0.15; torso.add(lapR);
    // ribbed hem
    torso.add(mesh(rbox(0.47, 0.075, 0.31, 0.03), trim, 0, 0.02, 0));
    // collar
    const colL = mesh(rbox(0.14, 0.09, 0.15, 0.04), jacketDark, 0.115, 0.525, -0.02); colL.rotation.z = 0.35; torso.add(colL);
    const colR = mesh(rbox(0.14, 0.09, 0.15, 0.04), jacketDark, -0.115, 0.525, -0.02); colR.rotation.z = -0.35; torso.add(colR);
    // gold chain
    const chain = mesh(new THREE.TorusGeometry(0.085, 0.017, 6, 14, Math.PI), gold, 0, 0.47, 0.168); chain.rotation.z = Math.PI; torso.add(chain);
    // chest stripe accent (left breast)
    torso.add(mesh(new THREE.BoxGeometry(0.07, 0.03, 0.02), trim, 0.16, 0.36, 0.155));
  } else if (o.jacketStyle === 'suit') {
    torso.add(mesh(rbox(0.17, 0.46, 0.05, 0.02), shirt, 0, 0.25, 0.142));
    // white lapels
    const lapL = mesh(rbox(0.085, 0.4, 0.045, 0.02), jacket, 0.09, 0.31, 0.158); lapL.rotation.z = 0.17; torso.add(lapL);
    const lapR = mesh(rbox(0.085, 0.4, 0.045, 0.02), jacket, -0.09, 0.31, 0.158); lapR.rotation.z = -0.17; torso.add(lapR);
    // black shirt V + gold tie
    torso.add(mesh(rbox(0.1, 0.36, 0.03, 0.01), shirt, 0, 0.33, 0.162));
    torso.add(mesh(rbox(0.045, 0.26, 0.025, 0.01), M(o.tie, { rough: 0.4, metal: 0.3 }), 0, 0.3, 0.176));
    // pocket square
    torso.add(mesh(new THREE.BoxGeometry(0.07, 0.035, 0.02), M(0xff3f90, { rough: 0.5 }), 0.17, 0.38, 0.152));
    // gold buttons
    torso.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), gold, 0, 0.12, 0.155));
    torso.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), gold, 0, 0.22, 0.155));
  } else {
    // police chief uniform
    torso.add(mesh(rbox(0.17, 0.44, 0.04, 0.02), shirt, 0, 0.26, 0.142));
    torso.add(mesh(rbox(0.36, 0.07, 0.315, 0.03), dark, 0, 0.02, 0)); // belt line
    torso.add(mesh(new THREE.BoxGeometry(0.075, 0.055, 0.03), gold, 0, 0.025, 0.16)); // buckle
    // lapels
    const lapL = mesh(rbox(0.08, 0.36, 0.045, 0.02), jacketDark, 0.095, 0.31, 0.158); lapL.rotation.z = 0.16; torso.add(lapL);
    const lapR = mesh(rbox(0.08, 0.36, 0.045, 0.02), jacketDark, -0.095, 0.31, 0.158); lapR.rotation.z = -0.16; torso.add(lapR);
    // gold buttons
    for (let i = 0; i < 3; i++) torso.add(mesh(new THREE.SphereGeometry(0.021, 8, 6), gold, 0, 0.14 + i * 0.095, 0.158));
    // badge + name bar
    const badge = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 6), gold, -0.155, 0.37, 0.157); badge.rotation.x = Math.PI / 2; torso.add(badge);
    torso.add(mesh(new THREE.BoxGeometry(0.11, 0.028, 0.02), gold, 0.155, 0.27, 0.157));
    // shoulder epaulettes
    torso.add(mesh(new THREE.BoxGeometry(0.16, 0.035, 0.09), gold, -0.22, 0.505, 0));
    torso.add(mesh(new THREE.BoxGeometry(0.16, 0.035, 0.09), gold, 0.22, 0.505, 0));
  }

  // back emblem
  if (o.emblem) {
    const tex = makeBackEmblem();
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: true }));
    em.position.set(0, 0.28, -0.154); em.rotation.y = Math.PI; torso.add(em);
  }

  // head
  const head = new THREE.Group(); head.position.y = 0.62; torso.add(head);
  head.add(mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.12, 10), skinDark, 0, 0.02, 0));
  const skull = mesh(rbox(0.285, 0.32, 0.29, 0.09, 3), skin, 0, 0.16, 0.005); head.add(skull);
  // jaw slightly forward
  head.add(mesh(rbox(0.21, 0.11, 0.2, 0.05), skin, 0, 0.055, 0.045));
  // ears
  head.add(mesh(rbox(0.045, 0.09, 0.07, 0.02), skinDark, -0.148, 0.155, 0));
  head.add(mesh(rbox(0.045, 0.09, 0.07, 0.02), skinDark, 0.148, 0.155, 0));
  // nose
  head.add(mesh(rbox(0.06, 0.085, 0.075, 0.025), skinDark, 0, 0.125, 0.16));
  // mouth
  head.add(mesh(new THREE.BoxGeometry(0.085, 0.018, 0.02), M(0x6d3a34, { rough: 0.7 }), 0.01, 0.045, 0.152));
  // eyebrows (visible above glasses)
  if (o.glasses !== 'mirror') {
    head.add(mesh(new THREE.BoxGeometry(0.075, 0.022, 0.02), hair, -0.07, 0.235, 0.15));
    head.add(mesh(new THREE.BoxGeometry(0.075, 0.022, 0.02), hair, 0.07, 0.235, 0.15));
  }

  // hair
  if (o.hairStyle === 'quiff') {
    head.add(mesh(rbox(0.305, 0.115, 0.32, 0.055, 3), hair, 0, 0.325, -0.015));
    const q = mesh(rbox(0.26, 0.125, 0.15, 0.06, 3), hair, -0.025, 0.365, 0.085); q.rotation.z = 0.14; q.rotation.x = -0.22; head.add(q);
    // signature mullet at the back
    head.add(mesh(rbox(0.3, 0.22, 0.09, 0.04), hair, 0, 0.16, -0.148));
    head.add(mesh(rbox(0.16, 0.12, 0.07, 0.03), hair, 0, 0.035, -0.14));
    // sideburns
    head.add(mesh(new THREE.BoxGeometry(0.03, 0.14, 0.09), hair, -0.144, 0.215, 0.025));
    head.add(mesh(new THREE.BoxGeometry(0.03, 0.14, 0.09), hair, 0.144, 0.215, 0.025));
  } else if (o.hairStyle === 'slick') {
    const t = mesh(rbox(0.31, 0.115, 0.34, 0.055, 3), hair, 0, 0.325, -0.02); t.rotation.x = 0.06; head.add(t);
    head.add(mesh(rbox(0.3, 0.17, 0.1, 0.04), hair, 0, 0.2, -0.143));
    // silver temples
    const silver = M(0xc9c9cf, { rough: 0.5, metal: 0.2 });
    head.add(mesh(new THREE.BoxGeometry(0.035, 0.11, 0.15), silver, -0.143, 0.26, 0.02));
    head.add(mesh(new THREE.BoxGeometry(0.035, 0.11, 0.15), silver, 0.143, 0.26, 0.02));
  } else if (o.hairStyle === 'bob') {
    head.add(mesh(rbox(0.32, 0.14, 0.33, 0.06, 3), hair, 0, 0.31, -0.025));
    head.add(mesh(rbox(0.34, 0.26, 0.14, 0.06), hair, 0, 0.17, -0.125));
    head.add(mesh(rbox(0.07, 0.24, 0.22, 0.03), hair, -0.155, 0.17, -0.035));
    head.add(mesh(rbox(0.07, 0.24, 0.22, 0.03), hair, 0.155, 0.17, -0.035));
  }

  // glasses
  const lensMat = M(0x0c1018, { rough: 0.08, metal: 0.6 });
  if (o.glasses === 'aviator') {
    for (const s of [-1, 1]) {
      const lens = mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.028, 12), lensMat, s * 0.073, 0.185, 0.157);
      lens.rotation.x = Math.PI / 2; lens.scale.set(1.15, 1, 0.82); head.add(lens);
      const rim = mesh(new THREE.TorusGeometry(0.058, 0.011, 6, 16), gold, s * 0.073, 0.185, 0.172); rim.scale.set(1.15, 0.84, 1); head.add(rim);
      head.add(mesh(new THREE.BoxGeometry(0.018, 0.016, 0.16), gold, s * 0.148, 0.2, 0.085));
    }
    head.add(mesh(new THREE.BoxGeometry(0.05, 0.018, 0.02), gold, 0, 0.205, 0.17));
    head.add(mesh(new THREE.BoxGeometry(0.22, 0.016, 0.02), gold, 0, 0.23, 0.166));
  } else if (o.glasses === 'mirror') {
    const visor = mesh(rbox(0.27, 0.072, 0.045, 0.02), M(0x9fb6cc, { rough: 0.06, metal: 0.95 }), 0, 0.195, 0.158); head.add(visor);
    head.add(mesh(new THREE.BoxGeometry(0.295, 0.018, 0.03), gold, 0, 0.238, 0.162));
    head.add(mesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), gold, -0.15, 0.215, 0.08));
    head.add(mesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), gold, 0.15, 0.215, 0.08));
  }

  // cap
  if (o.cap) {
    const navy = M(0x0f1f40, { rough: 0.7 });
    head.add(mesh(rbox(0.36, 0.13, 0.36, 0.06, 3), navy, 0, 0.37, -0.01));
    head.add(mesh(rbox(0.32, 0.055, 0.33, 0.02), M(0x0a1530, { rough: 0.5 }), 0, 0.305, 0));
    head.add(mesh(new THREE.BoxGeometry(0.325, 0.016, 0.335), gold, 0, 0.332, 0));
    const visor = mesh(rbox(0.3, 0.035, 0.17, 0.03), M(0x0c1018, { rough: 0.55, metal: 0.15 }), 0, 0.288, 0.2); visor.rotation.x = 0.22; head.add(visor);
    const badge = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 6), gold, 0, 0.37, 0.175); badge.rotation.x = Math.PI / 2; head.add(badge);
  }

  // legs
  const mkLeg = (side) => {
    const leg = new THREE.Group(); leg.position.set(side * 0.115, 0.96, 0); body.add(leg);
    leg.add(mesh(rbox(0.175, 0.46, 0.21, 0.06), pants, 0, -0.23, 0));
    const shin = new THREE.Group(); shin.position.y = -0.46; leg.add(shin);
    shin.add(mesh(rbox(0.15, 0.38, 0.18, 0.05), pants, 0, -0.19, 0));
    const shoe = mesh(rbox(0.17, 0.125, 0.32, 0.055), shoes, 0, -0.42, 0.055); shin.add(shoe);
    const soleM = mesh(rbox(0.175, 0.04, 0.33, 0.02), sole, 0, -0.475, 0.055); shin.add(soleM);
    // toe cap accent
    shin.add(mesh(rbox(0.14, 0.05, 0.1, 0.02), sole, 0, -0.4, 0.17));
    return { leg, shin };
  };
  const L = mkLeg(-1), R = mkLeg(1);

  // arms
  const mkArm = (side) => {
    const arm = new THREE.Group(); arm.position.set(side * 0.315, 1.52 - 1.04, 0); torso.add(arm);
    arm.add(mesh(rbox(0.155, 0.35, 0.175, 0.06), jacket, 0, -0.165, 0));
    // shoulder patch / stripe
    if (o.jacketStyle === 'bomber') arm.add(mesh(new THREE.BoxGeometry(0.16, 0.035, 0.18), trim, 0, -0.085, 0));
    const fore = new THREE.Group(); fore.position.y = -0.33; arm.add(fore);
    fore.add(mesh(rbox(0.14, 0.3, 0.155, 0.05), jacket, 0, -0.14, 0));
    if (o.jacketStyle === 'bomber') fore.add(mesh(rbox(0.152, 0.065, 0.166, 0.03), trim, 0, -0.26, 0));
    else if (o.jacketStyle === 'suit') fore.add(mesh(rbox(0.145, 0.03, 0.16, 0.01), shirt, 0, -0.275, 0));
    if (o.jacketStyle === 'uniform') fore.add(mesh(new THREE.BoxGeometry(0.155, 0.03, 0.17), gold, 0, -0.2, 0));
    // hand
    fore.add(mesh(rbox(0.115, 0.14, 0.13, 0.05), skin, 0, -0.36, 0.005));
    // watch on left wrist (side=+1 is local +X = left)
    if (side > 0 && (o.chain || o.badge || o.jacketStyle === 'bomber')) {
      fore.add(mesh(rbox(0.155, 0.04, 0.17, 0.015), gold, 0, -0.3, 0));
    }
    return { arm, fore };
  };
  const AL = mkArm(1), AR = mkArm(-1);

  group.scale.setScalar(o.scale || 1);

  const rig = {
    group, body, hips, torso, head,
    legL: L.leg, legR: R.leg, shinL: L.shin, shinR: R.shin,
    armL: AL.arm, armR: AR.arm, foreL: AL.fore, foreR: AR.fore,
    phase: 0, idleT: Math.random() * 10, mode: 'idle',
  };
  group.traverse(o2 => { if (o2.isMesh) { o2.castShadow = true; } });
  return rig;
}

export function resetPose(rig) {
  rig.body.position.set(0, 0, 0); rig.body.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0); rig.torso.position.set(0, 1.04, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.legL.rotation.set(0, 0, 0); rig.legR.rotation.set(0, 0, 0);
  rig.shinL.rotation.set(0, 0, 0); rig.shinR.rotation.set(0, 0, 0);
  rig.armL.rotation.set(0, 0, 0.07); rig.armR.rotation.set(0, 0, -0.07);
  rig.foreL.rotation.set(-0.12, 0, 0); rig.foreR.rotation.set(-0.12, 0, 0);
}

// Procedural animation. opts: {speed, dt, time, airborne, vy, mode}
export function animateCharacter(rig, { speed = 0, dt = 0.016, time = 0, airborne = false, vy = 0, mode = 'auto' } = {}) {
  const moving = speed > 0.3 && mode !== 'idle' && mode !== 'talk' && mode !== 'cheer' && mode !== 'stagger';
  if (mode === 'stagger') {
    // knocked around: arms flailing, body leaning; caller handles specific pose via time
    rig.body.position.y = 0;
    rig.body.rotation.z = Math.sin(time * 6) * 0.12;
    rig.torso.rotation.x = 0.15;
    rig.armL.rotation.set(-0.4, 0, 1.1 + Math.sin(time * 7) * 0.25);
    rig.armR.rotation.set(-0.4, 0, -1.0 - Math.sin(time * 7 + 1) * 0.25);
    rig.legL.rotation.x = 0.25; rig.legR.rotation.x = -0.2;
    rig.shinL.rotation.x = 0.35; rig.shinR.rotation.x = 0.2;
    return;
  }
  if (airborne) {
    rig.phase += dt * 4;
    rig.legL.rotation.x = damp(rig.legL.rotation.x, -0.65, 12, dt); rig.legR.rotation.x = damp(rig.legR.rotation.x, 0.35, 12, dt);
    rig.shinL.rotation.x = damp(rig.shinL.rotation.x, 1.0, 12, dt); rig.shinR.rotation.x = damp(rig.shinR.rotation.x, 0.55, 12, dt);
    const up = clamp((vy + 6) / 12, 0, 1);
    rig.armL.rotation.x = damp(rig.armL.rotation.x, -0.5, 10, dt); rig.armR.rotation.x = damp(rig.armR.rotation.x, -0.5, 10, dt);
    rig.armL.rotation.z = damp(rig.armL.rotation.z, 0.95 + 0.3 * up, 10, dt); rig.armR.rotation.z = damp(rig.armR.rotation.z, -0.95 - 0.3 * up, 10, dt);
    rig.foreL.rotation.x = damp(rig.foreL.rotation.x, -0.5, 10, dt); rig.foreR.rotation.x = damp(rig.foreR.rotation.x, -0.5, 10, dt);
    rig.torso.rotation.x = damp(rig.torso.rotation.x, -0.08, 8, dt);
    rig.body.position.y = damp(rig.body.position.y, 0, 14, dt);
    return;
  }
  if (moving) {
    const amp = clamp(speed / 6.5, 0.38, 1.05);
    const cadence = 4.4 + speed * 1.65;
    rig.phase += dt * cadence;
    const s = Math.sin(rig.phase), c = Math.cos(rig.phase);
    rig.legL.rotation.x = -s * 0.78 * amp;
    rig.legR.rotation.x = s * 0.78 * amp;
    rig.shinL.rotation.x = Math.max(0, Math.sin(rig.phase - 0.55)) * 1.05 * amp;
    rig.shinR.rotation.x = Math.max(0, Math.sin(rig.phase + Math.PI - 0.55)) * 1.05 * amp;
    rig.armL.rotation.x = s * 0.72 * amp; rig.armR.rotation.x = -s * 0.72 * amp;
    rig.armL.rotation.z = 0.1; rig.armR.rotation.z = -0.1;
    rig.foreL.rotation.x = -0.55 - Math.max(0, -s) * 0.55 * amp;
    rig.foreR.rotation.x = -0.55 - Math.max(0, s) * 0.55 * amp;
    rig.torso.rotation.x = 0.06 + 0.1 * amp;
    rig.torso.rotation.y = s * 0.07 * amp;
    rig.head.rotation.y = -s * 0.05 * amp;
    rig.body.position.y = Math.abs(c) * 0.052 * amp;
    rig.body.rotation.z = s * 0.028 * amp;
  } else {
    // ease limbs back to idle
    const t = 1 - Math.exp(-10 * dt);
    rig.idleT += dt;
    rig.legL.rotation.x = lerp(rig.legL.rotation.x, 0, t); rig.legR.rotation.x = lerp(rig.legR.rotation.x, 0, t);
    rig.shinL.rotation.x = lerp(rig.shinL.rotation.x, 0, t); rig.shinR.rotation.x = lerp(rig.shinR.rotation.x, 0, t);
    rig.torso.rotation.x = lerp(rig.torso.rotation.x, 0.015, t); rig.torso.rotation.y = lerp(rig.torso.rotation.y, 0, t);
    rig.head.rotation.y = Math.sin(time * 0.5 + rig.idleT) * 0.06;
    rig.head.rotation.x = Math.sin(time * 0.7) * 0.02;
    rig.body.position.y = Math.sin(time * 1.8 + rig.idleT) * 0.008;
    rig.body.rotation.z = lerp(rig.body.rotation.z, 0, t);
    const armSwing = Math.sin(time * 1.6 + rig.idleT) * 0.03;
    rig.armL.rotation.x = lerp(rig.armL.rotation.x, armSwing, t); rig.armR.rotation.x = lerp(rig.armR.rotation.x, -armSwing, t);
    rig.armL.rotation.z = lerp(rig.armL.rotation.z, 0.09, t); rig.armR.rotation.z = lerp(rig.armR.rotation.z, -0.09, t);
    rig.foreL.rotation.x = lerp(rig.foreL.rotation.x, -0.16, t); rig.foreR.rotation.x = lerp(rig.foreR.rotation.x, -0.16, t);
    if (mode === 'talk') {
      rig.armR.rotation.x = -0.55 + Math.sin(time * 5) * 0.18;
      rig.armR.rotation.z = -0.25 - Math.sin(time * 3.1) * 0.12;
      rig.foreR.rotation.x = -0.9 + Math.sin(time * 6.3) * 0.25;
      rig.head.rotation.x = Math.sin(time * 4.2) * 0.035;
      rig.armL.rotation.x = -0.15 + Math.sin(time * 2.3) * 0.1;
      rig.torso.rotation.x = 0.03 + Math.sin(time * 2.1) * 0.015;
    } else if (mode === 'cheer') {
      rig.armR.rotation.x = -2.5 + Math.sin(time * 7) * 0.25; rig.armR.rotation.z = -0.35;
      rig.foreR.rotation.x = -0.25;
      rig.armL.rotation.x = 0.1; rig.armL.rotation.z = 0.25;
      rig.torso.rotation.x = -0.06;
    }
  }
}

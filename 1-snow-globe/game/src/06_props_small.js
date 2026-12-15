/* ═══════════════════════════ small props: pines, houses, lamps, gifts, sled, snowmen, reindeer ═══════════════════════════ */
function registerProp(opts) {
  const p = Object.assign({
    kind: 'prop',
    obj: null,
    x: 0, z: 0, yaw: 0,
    lift: 0,
    tilt: new THREE.Vector2(),
    tiltVel: new THREE.Vector2(),
    state: 'up',            // 'up' | 'falling' | 'down'
    k: 55, c: 5.5, drive: 0.016, maxTilt: 0.5,
    canTopple: false, tipAngle: 0.36, lieAngle: 1.45,
    height: 0.4,
    radius: 0.15,
    baseY: 0, yawVel: 0, extraYaw: 0, hop: 0, hopVel: 0,
    catcher: null,
    alive: true,
    homeX: 0, homeZ: 0, homeYaw: 0,
    shuffle: true,
    sound: 'thud',
  }, opts);
  p.fallDir = new THREE.Vector2(0, 1);
  p.tilt.set(0, 0);
  world.props.push(p);
  return p;
}

function placeProp(p, x, z, yaw, snap = true) {
  p.x = x; p.z = z;
  if (yaw !== undefined && yaw !== null) p.yaw = yaw;
  p.baseY = groundY(x, z) + p.lift;
  if (snap) {
    p.tilt.set(0, 0); p.tiltVel.set(0, 0); p.state = 'up'; p.extraYaw = 0; p.hop = 0; p.hopVel = 0;
  }
  if (p.catcher) { p.catcher.x = x; p.catcher.z = z; p.catcher.y = p.baseY + p.catcher.height; }
}
function applyPropTransform(p) {
  const o = p.obj;
  if (!o) return;
  o.position.set(p.x, p.baseY + p.hop, p.z);
  o.rotation.set(p.tilt.x, p.yaw + p.extraYaw, p.tilt.y, 'YXZ');
}
function resetPropState(p) {
  p.tilt.set(0, 0); p.tiltVel.set(0, 0); p.state = 'up'; p.extraYaw = 0; p.hop = 0; p.hopVel = 0;
  applyPropTransform(p);
}

/* ─────────────── pine tree ─────────────── */
function buildPine(opts = {}) {
  const h = opts.height || 0.7;
  const r = opts.radius || 0.21;
  const tiers = opts.tiers || (h > 0.6 ? 4 : 3);
  const g = new THREE.Group();
  const trunkH = h * 0.18;
  const trunk = mesh(cyl(0.036, 0.05, trunkH + 0.04, 8), MAT.trunk, { parent: g, pos: [0, (trunkH + 0.04) / 2, 0] });
  let baseY = trunkH * 0.9;
  const totalFoliage = h - baseY;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1 || 1);
    const tierH = totalFoliage * (0.42 - 0.06 * f);
    const tierR = r * (1 - 0.62 * f);
    const y = baseY + (totalFoliage - tierH * 0.58) * (i / tiers) + tierH * 0.42;
    const cone = mesh(new THREE.ConeGeometry(tierR, tierH, 11, 1), i % 2 === 0 ? MAT.pine : MAT.pineDark, { parent: g, pos: [0, y, 0], rot: [0, i * 0.7, 0] });
    // snow dollops sitting on the branch skirt
    const blobs = i === tiers - 1 ? 3 : 5;
    for (let k = 0; k < blobs; k++) {
      const a = (k / blobs) * TAU + i * 1.3;
      const blob = mesh(sphereGeo(1, 8, 6), MAT.snowBright, {
        parent: g, cast: false,
        pos: [Math.cos(a) * tierR * 0.62, y - tierH * 0.28, Math.sin(a) * tierR * 0.62],
        scale: [tierR * 0.36, tierR * 0.12, tierR * 0.36],
        rot: [0, -a, 0.32],
      });
    }
    if (i === tiers - 1) {
      // snowy cap at the very tip
      const cap = mesh(new THREE.ConeGeometry(tierR * 0.5, tierH * 0.36, 9), MAT.snowBright, { parent: g, pos: [0, y + tierH * 0.32, 0] });
    }
  }
  return g;
}

/* ─────────────── storybook cottage ─────────────── */
let windowMats = null;
function initWindowAssets() {
  if (windowMats) return;
  const [c, g] = makeCanvas(64, 64);
  const gr = g.createRadialGradient(32, 34, 2, 32, 34, 36);
  gr.addColorStop(0, '#fff4c8');
  gr.addColorStop(0.42, '#ffc968');
  gr.addColorStop(0.82, '#f59a36');
  gr.addColorStop(1, '#c96a22');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = canvasTex(c, { aniso: 2 });
  windowMats = [
    new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.02, 0.86, 0.62), toneMapped: false }),
    new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.98, 0.78, 0.56), toneMapped: false }),
    new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.9, 0.86, 0.72), toneMapped: false }),
  ];
}

function makeWindow(wm, ww, wh, panes = 4) {
  const g = new THREE.Group();
  const frame = mesh(rbox(ww + 0.036, wh + 0.036, 0.034, 0.012, 2), MAT.woodDark, { parent: g, pos: [0, 0, 0] });
  const pane = mesh(new THREE.BoxGeometry(ww, wh, 0.02), wm, { parent: g, pos: [0, 0, 0.014], cast: false });
  // mullions
  mesh(new THREE.BoxGeometry(0.013, wh, 0.03), MAT.woodDark, { parent: g, pos: [0, 0, 0.022], cast: false });
  for (let i = 1; i < panes / 2 + 0.5; i++) {
    if (panes >= 4) mesh(new THREE.BoxGeometry(ww, 0.013, 0.03), MAT.woodDark, { parent: g, pos: [0, i === 1 ? 0 : 0, 0.022], cast: false });
  }
  // extra horizontal bar for a 6-pane feel
  if (panes === 6) {
    mesh(new THREE.BoxGeometry(ww, 0.012, 0.03), MAT.woodDark, { parent: g, pos: [0, wh * 0.17, 0.022], cast: false });
    mesh(new THREE.BoxGeometry(ww, 0.012, 0.03), MAT.woodDark, { parent: g, pos: [0, -wh * 0.17, 0.022], cast: false });
  }
  mesh(new THREE.BoxGeometry(ww + 0.075, 0.024, 0.052), MAT.woodWarm, { parent: g, pos: [0, -(wh / 2 + 0.026), 0.024], cast: false });
  return g;
}

function buildHouse(def, index) {
  const g = new THREE.Group();
  const w = def.w, d = def.d, h = def.h, rh = def.rh;
  const fh = 0.058;
  const wallMat = new THREE.MeshStandardMaterial({ color: def.wall, roughness: 0.82, metalness: 0.0 });
  const gableMat = new THREE.MeshStandardMaterial({ color: def.gable || def.wall, roughness: 0.84, metalness: 0.0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: def.roof, roughness: 0.62, metalness: 0.0 });
  const doorMat = new THREE.MeshStandardMaterial({ color: def.door, roughness: 0.55, metalness: 0.0 });
  const wm = windowMats[index % windowMats.length];

  // stone footing
  mesh(rbox(w + 0.07, fh, d + 0.07, 0.022, 2), MAT.stone, { parent: g, pos: [0, fh / 2, 0] });
  // warm plaster walls
  mesh(rbox(w, h, d, 0.035, 3), wallMat, { parent: g, pos: [0, fh + h / 2, 0] });

  // attic prism
  const gd = d - 0.035;
  const tri = new THREE.Shape();
  tri.moveTo(-w / 2 - 0.012, 0); tri.lineTo(w / 2 + 0.012, 0); tri.lineTo(0, rh); tri.closePath();
  const atticGeo = new THREE.ExtrudeGeometry(tri, { depth: gd, bevelEnabled: false, steps: 1, curveSegments: 1 });
  atticGeo.translate(0, 0, -gd / 2);
  mesh(atticGeo, gableMat, { parent: g, pos: [0, fh + h - 0.003, 0] });
  const apexY = fh + h + rh;

  // roof slabs + thick snow blanket
  const eaveOut = 0.065;
  const dx = w / 2 + eaveOut;
  const dy = rh + 0.02;
  const slopeLen = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const roofD = d + 0.17;
  for (const s of [-1, 1]) {
    const rotZ = -s * ang; // s=+1 → right slope, s=-1 → left slope
    const nx = s * Math.sin(ang), ny = Math.cos(ang);
    const cx = s * dx / 2, cy = apexY - dy / 2 + 0.006;
    mesh(new THREE.BoxGeometry(slopeLen + 0.035, 0.046, roofD), roofMat, {
      parent: g, pos: [cx + nx * 0.016, cy + ny * 0.016, 0], rot: [0, 0, rotZ],
    });
    // snow layer
    const snow = mesh(new RoundedBoxGeometry(slopeLen * 0.965, 0.075, roofD + 0.035, 3, 0.035), MAT.snowBright, {
      parent: g, pos: [cx + nx * 0.082, cy + ny * 0.082 - 0.004, 0.0], rot: [0, 0, rotZ],
    });
    snow.receiveShadow = true;
    // round snow lip along the eave
    const ex = s * (dx - 0.06), ey = apexY - dy * (1 - 0.06 / dx) - 0.02;
    for (let k = 0; k < 4; k++) {
      const zz = -roofD / 2 + 0.07 + (k / 3) * (roofD - 0.14);
      mesh(sphereGeo(0.05, 8, 6), MAT.snowBright, {
        parent: g, cast: false, pos: [ex, ey + 0.045, zz], scale: [1.0, 0.72, 1.15 + (k % 2) * 0.12],
      });
    }
  }
  // snow ridge roll
  {
    const ridge = mesh(capsule(0.062, roofD - 0.08, 4, 10), MAT.snowBright, { parent: g, pos: [0, apexY + 0.085, 0], rot: [Math.PI / 2, 0, 0] });
    ridge.scale.set(1, 1, 1.0);
    mesh(sphereGeo(0.062, 10, 8), MAT.snowBright, { parent: g, pos: [0, apexY + 0.085, roofD / 2 - 0.04] });
    mesh(sphereGeo(0.062, 10, 8), MAT.snowBright, { parent: g, pos: [0, apexY + 0.085, -roofD / 2 + 0.04] });
  }
  // icicles under the front eave
  for (let k = 0; k < 4; k++) {
    const s = k % 2 === 0 ? -1 : 1;
    const ix = s * (dx - 0.12 - Math.floor(k / 2) * 0.06);
    const iy = apexY - dy * (Math.abs(ix) / dx) - 0.036;
    const ic = mesh(new THREE.ConeGeometry(0.018, 0.075 + (k % 3) * 0.02, 6), MAT.ice, {
      parent: g, cast: false, pos: [ix, iy - 0.035, d / 2 + 0.075], rot: [Math.PI, 0, 0],
    });
  }

  // timber framing
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.04, h + 0.01, 0.04), MAT.woodDark, { parent: g, pos: [sx * (w / 2 - 0.012), fh + h / 2, sz * (d / 2 - 0.012)] });
    mesh(new THREE.BoxGeometry(0.032, 0.034, d + 0.02), MAT.woodDark, { parent: g, pos: [sx * (w / 2) + sx * 0.002, fh + 0.03, 0] });
  }
  for (const sz of [-1, 1]) {
    mesh(new THREE.BoxGeometry(w + 0.015, 0.034, 0.03), MAT.woodDark, { parent: g, pos: [0, fh + h - 0.022, sz * (d / 2 + 0.002)] });
    mesh(new THREE.BoxGeometry(w + 0.015, 0.03, 0.03), MAT.woodDark, { parent: g, pos: [0, fh + 0.035, sz * (d / 2 + 0.002)] });
  }
  // gable edge beams front
  const gl = Math.hypot(w / 2 + 0.02, rh);
  const ga = Math.atan2(rh, w / 2 + 0.02);
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(gl + 0.02, 0.038, 0.032), MAT.woodDark, {
      parent: g, pos: [s * (w / 4 + 0.012), fh + h + rh / 2 - 0.002, d / 2 - 0.004], rot: [0, 0, -s * ga],
    });
  }
  // side-wall mid beams
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.03, 0.032, d + 0.01), MAT.woodDark, { parent: g, pos: [s * (w / 2 + 0.002), fh + h * 0.56, 0] });
  }

  // chimney
  const chimX = (def.chimSide || 1) * w * 0.22;
  const chimZ = -d * 0.16;
  const chimBase = fh + h + rh * 0.32;
  const chimTop = apexY + 0.17 + (def.chimTall || 0);
  const chimH = chimTop - chimBase;
  const chimMat = def.brick ? MAT.stoneWarm : MAT.stoneDark;
  mesh(rbox(0.105, chimH, 0.1, 0.016, 2), chimMat, { parent: g, pos: [chimX, (chimBase + chimTop) / 2, chimZ] });
  mesh(rbox(0.135, 0.034, 0.13, 0.012, 2), MAT.stone, { parent: g, pos: [chimX, chimTop - 0.004, chimZ] });
  mesh(rbox(0.125, 0.052, 0.12, 0.022, 2), MAT.snowBright, { parent: g, pos: [chimX, chimTop + 0.036, chimZ] });
  mesh(cyl(0.036, 0.036, 0.02, 10), MAT.coal, { parent: g, pos: [chimX, chimTop + 0.064, chimZ] });
  // tiny brick courses
  for (let i = 0; i < 3; i++) {
    mesh(new THREE.BoxGeometry(0.112, 0.009, 0.106), MAT.stone, { parent: g, pos: [chimX, chimBase + 0.06 + i * (chimH - 0.14) / 3, chimZ], cast: false });
  }

  // door, wreath & step
  const doorW = 0.118, doorH = 0.192;
  const doorZ = d / 2 + 0.014;
  mesh(rbox(doorW + 0.036, doorH + 0.03, 0.032, 0.014, 2), MAT.woodDark, { parent: g, pos: [0, fh + doorH / 2 + 0.004, doorZ - 0.008] });
  mesh(rbox(doorW, doorH, 0.034, 0.034, 3), doorMat, { parent: g, pos: [0, fh + doorH / 2 + 0.004, doorZ + 0.004] });
  mesh(sphereGeo(0.014, 10, 8), MAT.goldBright, { parent: g, pos: [doorW * 0.3, fh + doorH * 0.46, doorZ + 0.028], cast: false });
  // door panel lines
  mesh(new THREE.BoxGeometry(0.008, doorH * 0.7, 0.01), MAT.woodDark, { parent: g, pos: [0, fh + doorH * 0.48, doorZ + 0.023], cast: false });
  // little arched top window in the door
  mesh(cyl(0.026, 0.026, 0.014, 14), wm, { parent: g, pos: [0, fh + doorH * 0.74, doorZ + 0.024], rot: [Math.PI / 2, 0, 0], cast: false });
  // wreath
  const wr = mesh(new THREE.TorusGeometry(0.042, 0.015, 8, 20), MAT.wreath, { parent: g, pos: [0, fh + doorH * 0.56, doorZ + 0.036], cast: false });
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + 0.4;
    mesh(sphereGeo(0.011, 6, 5), MAT.berry, { parent: g, pos: [Math.cos(a) * 0.036, fh + doorH * 0.56 + Math.sin(a) * 0.036, doorZ + 0.052], cast: false });
  }
  mesh(sphereGeo(0.02, 8, 6), MAT.berry, { parent: g, pos: [-0.02, fh + doorH * 0.56 - 0.04, doorZ + 0.052], scale: [1.3, 0.7, 0.6], rot: [0, 0, 0.5], cast: false });
  mesh(sphereGeo(0.02, 8, 6), MAT.berry, { parent: g, pos: [0.02, fh + doorH * 0.56 - 0.04, doorZ + 0.052], scale: [1.3, 0.7, 0.6], rot: [0, 0, -0.5], cast: false });
  // front step
  mesh(rbox(0.2, 0.036, 0.085, 0.011, 2), MAT.stone, { parent: g, pos: [0, 0.022, d / 2 + 0.085] });

  // windows on the front wall
  const winY = fh + h * 0.58;
  for (const s of [-1, 1]) {
    const win = makeWindow(wm, 0.094, 0.118, 6);
    win.position.set(s * (w / 2 - 0.092), winY, d / 2 + 0.014);
    g.add(win);
    // shutters give each cottage a little extra colour
    if (def.shutters) {
      const sm = new THREE.MeshStandardMaterial({ color: def.shutters, roughness: 0.65 });
      for (const ss of [-1, 1]) {
        mesh(rbox(0.036, 0.135, 0.02, 0.005, 2), sm, { parent: g, pos: [s * (w / 2 - 0.092) + ss * 0.066, winY, d / 2 + 0.004], cast: false });
        for (let l = 0; l < 4; l++) mesh(new THREE.BoxGeometry(0.03, 0.008, 0.012), MAT.woodDark, { parent: g, pos: [s * (w / 2 - 0.092) + ss * 0.066, winY - 0.045 + l * 0.03, d / 2 + 0.015], cast: false });
      }
    }
    // window box with tiny snow & red berries
    mesh(rbox(0.13, 0.034, 0.05, 0.012, 2), MAT.woodWarm, { parent: g, pos: [s * (w / 2 - 0.092), winY - 0.088, d / 2 + 0.04] });
    mesh(rbox(0.125, 0.026, 0.045, 0.012, 2), MAT.snowBright, { parent: g, pos: [s * (w / 2 - 0.092), winY - 0.066, d / 2 + 0.042], cast: false });
    for (let k = 0; k < 3; k++) mesh(sphereGeo(0.011, 6, 5), k === 1 ? MAT.holly : MAT.berry, { parent: g, pos: [s * (w / 2 - 0.092) - 0.036 + k * 0.036, winY - 0.05, d / 2 + 0.062], cast: false });
  }
  // gable window (round porthole)
  if (def.roundWindow !== false) {
    const gy = fh + h + rh * 0.36, gz = d / 2 - 0.006;
    const ringM = mesh(new THREE.TorusGeometry(0.061, 0.018, 8, 24), MAT.woodDark, { parent: g, pos: [0, gy, gz], cast: false });
    mesh(cyl(0.055, 0.055, 0.022, 20), wm, { parent: g, pos: [0, gy, gz + 0.004], rot: [Math.PI / 2, 0, 0], cast: false });
    mesh(new THREE.BoxGeometry(0.012, 0.11, 0.02), MAT.woodDark, { parent: g, pos: [0, gy, gz + 0.018], cast: false });
    mesh(new THREE.BoxGeometry(0.11, 0.012, 0.02), MAT.woodDark, { parent: g, pos: [0, gy, gz + 0.018], cast: false });
  }
  // side windows
  for (const s of [-1, 1]) {
    if (def.sideWindows === false) break;
    const win = makeWindow(wm, 0.088, 0.11, 4);
    win.position.set(s * (w / 2 + 0.012), fh + h * 0.57, s > 0 ? 0.015 : -0.015);
    win.rotation.y = s * Math.PI / 2;
    g.add(win);
  }
  // snow drift against the walls
  const drifts = [[-w / 2 - 0.01, 0.035, d * 0.22, 0.14], [w / 2 + 0.02, 0.03, -d * 0.2, 0.12], [-w * 0.28, 0.028, d / 2 + 0.03, 0.12], [w * 0.32, 0.03, d / 2 + 0.02, 0.1], [w * 0.18, 0.035, -d / 2 - 0.04, 0.14], [-w * 0.3, 0.035, -d / 2 - 0.03, 0.12]];
  for (const [x, y, z, r] of drifts) {
    mesh(sphereGeo(r, 10, 7), MAT.snowBright, { parent: g, pos: [x, y, z], scale: [1.2, 0.48, 1.0], cast: false, receive: true, rot: [0, rr(0, 3), 0] });
  }
  // door lantern with a warm glow sprite
  const lx = 0.128, ly = fh + doorH * 0.86, lz = d / 2 + 0.062;
  mesh(new THREE.BoxGeometry(0.012, 0.012, 0.06), MAT.black, { parent: g, pos: [lx, ly + 0.055, lz - 0.025], cast: false });
  mesh(rbox(0.048, 0.062, 0.048, 0.012, 2), MAT.gold, { parent: g, pos: [lx, ly, lz], cast: false });
  mesh(rbox(0.032, 0.044, 0.054, 0.01, 2), basicGlow(0xffc46b, 1.7), { parent: g, pos: [lx, ly, lz], cast: false });
  mesh(new THREE.ConeGeometry(0.04, 0.032, 4), MAT.gold, { parent: g, pos: [lx, ly + 0.048, lz], rot: [0, Math.PI / 4, 0], cast: false });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffb45c, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.scale.setScalar(0.3);
  halo.position.set(lx, ly, lz + 0.03);
  g.add(halo);

  g.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial) { o.castShadow = o.castShadow !== false; } });
  const rec = {
    group: g, def, index, wallMat, gableMat, roofMat, doorMat,
    chimneyLocal: new THREE.Vector3(chimX, chimTop + 0.09, chimZ),
    halo,
    width: w, depth: d, height: apexY + 0.12,
    radius: Math.hypot(w, d) * 0.5 + 0.045,
  };
  world.houses.push(rec);
  return rec;
}

/* ─────────────── candy/wood lamp post ─────────────── */
function buildLampPost(candy = true) {
  const g = new THREE.Group();
  const postH = 0.46;
  mesh(cyl(0.06, 0.085, 0.055, 12), MAT.stoneDark, { parent: g, pos: [0, 0.028, 0] });
  mesh(cyl(0.048, 0.064, 0.04, 12), MAT.stone, { parent: g, pos: [0, 0.072, 0] });
  if (candy) {
    const segs = 6, segH = (postH - 0.09) / segs;
    for (let i = 0; i < segs; i++) {
      mesh(cyl(0.024, 0.026, segH + 0.004, 10), i % 2 === 0 ? MAT.candyWhite : MAT.candyRed, { parent: g, pos: [0, 0.09 + segH * (i + 0.5), 0] });
    }
  } else {
    mesh(cyl(0.022, 0.03, postH - 0.09, 10), MAT.woodDark, { parent: g, pos: [0, 0.09 + (postH - 0.09) / 2, 0] });
  }
  const topY = postH + 0.04;
  // little cross arm
  mesh(new THREE.BoxGeometry(0.16, 0.022, 0.026), MAT.gold, { parent: g, pos: [0, topY - 0.055, 0] });
  const lanY = topY - 0.08;
  mesh(rbox(0.075, 0.09, 0.075, 0.016, 2), MAT.brass, { parent: g, pos: [0, lanY, 0] });
  mesh(rbox(0.056, 0.068, 0.086, 0.012, 2), basicGlow(0xffd082, 1.9), { parent: g, pos: [0, lanY, 0], cast: false });
  mesh(rbox(0.094, 0.024, 0.094, 0.011, 2), MAT.snowBright, { parent: g, pos: [0, lanY + 0.052, 0] });
  mesh(sphereGeo(0.02, 8, 6), MAT.goldBright, { parent: g, pos: [0, lanY + 0.076, 0], cast: false });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffc070, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.scale.setScalar(0.52);
  halo.position.set(0, lanY, 0.02);
  g.add(halo);
  return { group: g, height: topY + 0.08, halo };
}

/* ─────────────── gift box ─────────────── */
let giftMats = null;
function initGiftMats() {
  if (giftMats) return;
  giftMats = [
    new THREE.MeshStandardMaterial({ color: 0xc22f35, roughness: 0.5, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0x1f7a55, roughness: 0.5, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0x2f5da3, roughness: 0.5, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0x7d4292, roughness: 0.5, metalness: 0.05 }),
    new THREE.MeshStandardMaterial({ color: 0xe8d9bd, roughness: 0.55, metalness: 0.0 }),
    new THREE.MeshStandardMaterial({ color: 0xe07a2e, roughness: 0.5, metalness: 0.05 }),
  ];
}
function buildGift(w, h, d, matIdx = 0, ribbonIdx = 0) {
  initGiftMats();
  const g = new THREE.Group();
  const m = giftMats[matIdx % giftMats.length];
  const rMat = [MAT.giftGold, MAT.candyRed, MAT.snowBright, MAT.giftGold][ribbonIdx % 4];
  mesh(rbox(w, h, d, Math.min(w, h, d) * 0.14, 2), m, { parent: g, pos: [0, h / 2, 0] });
  const rw = Math.min(w, d) * 0.18;
  mesh(new THREE.BoxGeometry(rw, h + 0.008, d + 0.008), rMat, { parent: g, pos: [0, h / 2, 0], cast: false });
  mesh(new THREE.BoxGeometry(w + 0.008, h + 0.008, rw), rMat, { parent: g, pos: [0, h / 2, 0], cast: false });
  // bow loops
  for (const s of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.22, Math.min(w, d) * 0.065, 6, 14), rMat, {
      parent: g, pos: [s * Math.min(w, d) * 0.18, h + 0.025, 0], rot: [Math.PI / 2, 0, s * 0.7], scale: [1, 0.72, 1],
    });
  }
  mesh(sphereGeo(Math.min(w, d) * 0.11, 8, 6), rMat, { parent: g, pos: [0, h + 0.022, 0], cast: false });
  return g;
}

/* ─────────────── little wooden sled ─────────────── */
function buildSled() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xbb2e33, roughness: 0.45, metalness: 0.05 });
  for (const s of [-1, 1]) {
    // runner
    mesh(new THREE.BoxGeometry(0.035, 0.03, 0.5), MAT.woodDark, { parent: g, pos: [s * 0.12, 0.03, 0] });
    const curl = mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 16, Math.PI), MAT.woodDark, { parent: g, pos: [s * 0.12, 0.09, 0.25], rot: [0, Math.PI / 2, Math.PI] });
    // uprights
    for (const zz of [-0.15, 0.13]) mesh(new THREE.BoxGeometry(0.03, 0.1, 0.032), MAT.woodWarm, { parent: g, pos: [s * 0.12, 0.09, zz] });
  }
  // slatted seat
  for (let i = 0; i < 4; i++) {
    mesh(new THREE.BoxGeometry(0.3, 0.018, 0.06), i % 2 === 0 ? red : MAT.woodWarm, { parent: g, pos: [0, 0.15, -0.13 + i * 0.08] });
  }
  mesh(new THREE.BoxGeometry(0.3, 0.02, 0.035), red, { parent: g, pos: [0, 0.215, -0.185] });
  for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.03, 0.07, 0.035), red, { parent: g, pos: [s * 0.12, 0.185, -0.185] });
  // rope + tiny gift cargo
  mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 14), MAT.giftGold, { parent: g, pos: [0, 0.158, 0.12], rot: [Math.PI / 2, 0, 0], cast: false });
  const cargo = buildGift(0.14, 0.1, 0.12, 1, 0);
  cargo.position.set(0, 0.16, -0.02);
  g.add(cargo);
  return g;
}

/* ─────────────── snowman (small or giant) ─────────────── */
function buildSnowman(opts = {}) {
  const giant = !!opts.giant;
  const g = new THREE.Group();
  const hatList = [];
  const bottomR = 0.172, midR = 0.128, headR = 0.098;
  const bY = bottomR * 0.9, mY = bY + bottomR * 0.74 + midR * 0.66, hY = mY + midR * 0.76 + headR * 0.68;
  // snow balls
  mesh(sphereGeo(bottomR, 20, 16), MAT.snowBright, { parent: g, pos: [0, bY, 0], scale: [1, 0.94, 1], receive: true });
  mesh(sphereGeo(midR, 18, 14), MAT.snowBright, { parent: g, pos: [0, mY, 0], scale: [1, 0.95, 1], receive: true });
  const headG = new THREE.Group();
  headG.position.set(0, hY, 0.005);
  g.add(headG);
  mesh(sphereGeo(headR, 18, 14), MAT.snowBright, { parent: headG });

  // face
  for (const s of [-1, 1]) {
    const eye = mesh(sphereGeo(0.016, 10, 8), MAT.coal, { parent: headG, pos: [s * 0.036, 0.022, headR * 0.86], cast: false });
    eye.scale.set(1, 1.2, 0.6);
    // twinkle in eye
    mesh(sphereGeo(0.005, 6, 5), MAT.yetiEyeWhite, { parent: headG, pos: [s * 0.036 - 0.005, 0.028, headR * 0.86 + 0.009], cast: false });
  }
  // carrot nose
  const carrotG = new THREE.Group();
  carrotG.position.set(0, -0.008, headR * 0.84);
  carrotG.rotation.x = Math.PI / 2 + 0.16;
  headG.add(carrotG);
  mesh(new THREE.ConeGeometry(0.021, 0.125, 10), MAT.carrot, { parent: carrotG, pos: [0, 0.045, 0] });
  // coal smile
  for (let i = 0; i < 5; i++) {
    const t = (i - 2) / 2;
    const a = t * 0.75;
    const x = Math.sin(a) * headR * 0.58, y = -0.04 - Math.cos(a) * 0.03 + 0.014;
    mesh(sphereGeo(0.0095, 6, 5), MAT.coal, { parent: headG, pos: [x, y, Math.cos(a) * headR * 0.9], cast: false });
  }
  // coal buttons
  for (let i = 0; i < 3; i++) {
    mesh(sphereGeo(0.016, 8, 6), MAT.coal, { parent: g, pos: [0.01, mY - 0.035 + (i - 1) * 0.05, midR * 0.97 - Math.abs(i - 1) * 0.012], cast: false });
  }
  // twig arms
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * midR * 0.86, mY + 0.028, 0);
    arm.rotation.z = s * 1.13;
    arm.rotation.x = 0.12;
    g.add(arm);
    mesh(cyl(0.012, 0.017, 0.27, 6), MAT.twigs, { parent: arm, pos: [0, 0.135, 0] });
    mesh(cyl(0.008, 0.012, 0.1, 5), MAT.twigs, { parent: arm, pos: [s * 0.032, 0.205, 0.01], rot: [0, 0, -s * 0.75] });
    mesh(cyl(0.007, 0.01, 0.075, 5), MAT.twigs, { parent: arm, pos: [-s * 0.02, 0.25, -0.015], rot: [0.3, 0, s * 0.5] });
    arms.push(arm);
  }
  // scarf
  const scarfCol = giant ? MAT.candyRed : (opts.scarf || MAT.candyRed);
  const scarf = mesh(new THREE.TorusGeometry(0.094, 0.034, 8, 22), scarfCol, { parent: g, pos: [0, mY + midR * 0.82, 0.004], rot: [Math.PI / 2, 0, 0.08] });
  mesh(rbox(0.065, giant ? 0.27 : 0.17, 0.032, 0.014, 2), scarfCol, { parent: g, pos: [0.062, mY + 0.055, midR * 0.84], rot: [0.12, 0.1, -0.12] });
  for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.016, 0.035, 0.026), MAT.snowBright, { parent: g, pos: [0.038 + i * 0.022, mY - (giant ? 0.06 : 0.012), midR * 0.9 + 0.02], rot: [0.12, 0, -0.12], cast: false });

  /* hats */
  const hatRoot = new THREE.Group();
  hatRoot.position.set(0.006, hY + headR * 0.9, -0.006);
  hatRoot.rotation.z = -0.09;
  g.add(hatRoot);
  // santa hat
  {
    const hg = new THREE.Group(); hatRoot.add(hg);
    mesh(cyl(0.103, 0.108, 0.046, 18), MAT.snowBright, { parent: hg, pos: [0, 0.018, 0] });
    mesh(new THREE.ConeGeometry(0.094, 0.215, 18, 3), MAT.redBright, { parent: hg, pos: [0.028, 0.14, -0.008], rot: [0, 0, -0.36] });
    mesh(sphereGeo(0.042, 10, 8), MAT.snowBright, { parent: hg, pos: [0.112, 0.222, -0.01] });
    hatList.push({ name: 'santa', group: hg });
  }
  // gold crown
  {
    const hg = new THREE.Group(); hatRoot.add(hg);
    mesh(cyl(0.078, 0.088, 0.058, 16, true), MAT.goldBright, { parent: hg, pos: [0, 0.04, 0] }).material.side = THREE.DoubleSide;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const tip = mesh(new THREE.ConeGeometry(0.027, 0.07, 6), MAT.goldBright, { parent: hg, pos: [Math.cos(a) * 0.079, 0.1, Math.sin(a) * 0.079] });
      mesh(sphereGeo(0.013, 6, 5), i % 2 === 0 ? MAT.ruby : MAT.ice, { parent: hg, pos: [Math.cos(a) * 0.083, 0.038, Math.sin(a) * 0.083], cast: false });
    }
    hatList.push({ name: 'crown', group: hg });
  }
  // top hat
  {
    const hg = new THREE.Group(); hatRoot.add(hg);
    mesh(cyl(0.129, 0.135, 0.022, 20), MAT.black, { parent: hg, pos: [0, 0.02, 0] });
    mesh(cyl(0.085, 0.092, 0.19, 20), MAT.black, { parent: hg, pos: [0, 0.125, 0] });
    mesh(cyl(0.095, 0.096, 0.036, 20), giant ? MAT.goldBright : MAT.redBright, { parent: hg, pos: [0, 0.062, 0] });
    if (giant) {
      // holly sprig on the giant's hat
      mesh(sphereGeo(0.035, 8, 6), MAT.holly, { parent: hg, pos: [0.06, 0.065, 0.085], scale: [1.5, 0.8, 0.5], cast: false });
      mesh(sphereGeo(0.028, 8, 6), MAT.holly, { parent: hg, pos: [0.02, 0.068, 0.095], scale: [1.5, 0.8, 0.5], rot: [0, 0, -0.5], cast: false });
      mesh(sphereGeo(0.026, 8, 6), MAT.berry, { parent: hg, pos: [0.042, 0.07, 0.108], cast: false });
    }
    hatList.push({ name: 'top', group: hg });
  }
  // party hat
  {
    const hg = new THREE.Group(); hatRoot.add(hg);
    const pm = new THREE.MeshStandardMaterial({ color: 0x2aa6a0, roughness: 0.45 });
    const pm2 = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.45 });
    mesh(new THREE.ConeGeometry(0.088, 0.24, 16), pm, { parent: hg, pos: [0, 0.128, 0] });
    for (let i = 0; i < 3; i++) mesh(new THREE.TorusGeometry(0.072 - i * 0.02, 0.012, 6, 18), pm2, { parent: hg, pos: [0, 0.07 + i * 0.055, 0], rot: [Math.PI / 2, 0, 0], cast: false });
    mesh(sphereGeo(0.035, 10, 8), MAT.berry, { parent: hg, pos: [0, 0.262, 0] });
    hatList.push({ name: 'party', group: hg });
  }
  function setHat(name) { for (const h of hatList) h.group.visible = (h.name === name); }
  setHat(opts.hat || 'santa');

  // cheeks & extra giant details
  if (giant) {
    // glowing lantern in one twig hand
    const lant = new THREE.Group();
    lant.position.set(0.0, 0.33, 0.0);
    arms[1].add(lant);
    mesh(rbox(0.075, 0.09, 0.075, 0.016, 2), MAT.brass, { parent: lant });
    mesh(rbox(0.056, 0.068, 0.086, 0.012, 2), basicGlow(0xffcb70, 2.0), { parent: lant, cast: false });
    mesh(new THREE.ConeGeometry(0.06, 0.045, 4), MAT.brass, { parent: lant, pos: [0, 0.065, 0], rot: [0, Math.PI / 4, 0] });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffc070, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    halo.scale.setScalar(0.45);
    lant.add(halo);
    // holly buttons of gold on the belly
    for (let i = 0; i < 3; i++) {
      const gem = mesh(sphereGeo(0.028, 10, 8), MAT.goldBright, { parent: g, pos: [0.0, mY - 0.055 + (i - 1) * 0.075, bottomR * 0.0 + midR * 0.98 - Math.abs(i - 1) * 0.018], cast: false });
    }
  }

  g.userData = { setHat, arms, hatRoot, headG, topY: hY + headR + 0.28, bottomR };
  return g;
}

/* ─────────────── Rudolph the tiny reindeer ─────────────── */
function buildReindeer() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // torso (facing +z)
  const torso = mesh(capsule(0.115, 0.25, 5, 14), MAT.furBrown, { parent: body, pos: [0, 0.355, 0], rot: [Math.PI / 2, 0, 0] });
  torso.scale.set(1.0, 1.0, 0.96);
  // belly fluff
  mesh(sphereGeo(0.11, 12, 10), MAT.furCream, { parent: body, pos: [0, 0.31, 0.03], scale: [0.86, 0.72, 1.25] });
  // fluffy chest ruff
  for (let i = 0; i < 3; i++) mesh(sphereGeo(0.065, 8, 6), MAT.furCream, { parent: body, pos: [(i - 1) * 0.045, 0.39 - Math.abs(i - 1) * 0.02, 0.2 - Math.abs(i - 1) * 0.03], scale: [0.8, 0.9, 0.8] });
  // white tail
  mesh(sphereGeo(0.052, 10, 8), MAT.furCream, { parent: body, pos: [0, 0.43, -0.245], scale: [0.86, 1.15, 0.8] });

  // neck & head
  const neck = new THREE.Group();
  neck.position.set(0, 0.41, 0.17);
  body.add(neck);
  mesh(capsule(0.068, 0.12, 4, 12), MAT.furBrown, { parent: neck, pos: [0, 0.07, 0.035], rot: [-0.5, 0, 0] });
  const head = new THREE.Group();
  head.position.set(0, 0.185, 0.075);
  neck.add(head);
  // red collar with bell
  mesh(new THREE.TorusGeometry(0.082, 0.024, 8, 20), MAT.candyRed, { parent: neck, pos: [0, 0.01, 0.018], rot: [Math.PI / 2 - 0.5, 0, 0] });
  mesh(sphereGeo(0.03, 10, 8), MAT.goldBright, { parent: neck, pos: [0, -0.025, 0.085], cast: false });
  mesh(sphereGeo(0.09, 14, 12), MAT.furBrown, { parent: head, scale: [0.92, 0.92, 1.02] });
  // cream snout
  mesh(sphereGeo(0.068, 12, 10), MAT.furCream, { parent: head, pos: [0, -0.032, 0.078], scale: [0.92, 0.82, 1.15] });
  // nose — bright red and glowing
  mesh(sphereGeo(0.031, 12, 10), MAT.noseRed, { parent: head, pos: [0, -0.022, 0.152], cast: false });
  const noseHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff4034, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  noseHalo.scale.setScalar(0.22);
  noseHalo.position.set(0, -0.022, 0.165);
  head.add(noseHalo);
  // eyes
  for (const s of [-1, 1]) {
    mesh(sphereGeo(0.019, 8, 8), MAT.eyeDark, { parent: head, pos: [s * 0.055, 0.028, 0.06], cast: false });
    mesh(sphereGeo(0.006, 6, 5), MAT.yetiEyeWhite, { parent: head, pos: [s * 0.059 + 0.002, 0.036, 0.076], cast: false });
  }
  // ears
  for (const s of [-1, 1]) {
    mesh(sphereGeo(0.05, 10, 8), MAT.furBrown, { parent: head, pos: [s * 0.085, 0.07, -0.02], scale: [0.55, 1.1, 0.42], rot: [0.2, 0, -s * 0.75] });
    mesh(sphereGeo(0.03, 8, 6), MAT.furCream, { parent: head, pos: [s * 0.09, 0.068, -0.008], scale: [0.45, 1.0, 0.32], rot: [0.2, 0, -s * 0.75], cast: false });
  }
  // antlers
  for (const s of [-1, 1]) {
    const ant = new THREE.Group();
    ant.position.set(s * 0.048, 0.075, -0.015);
    head.add(ant);
    const beam = mesh(capsule(0.012, 0.15, 3, 6), MAT.antler, { parent: ant, pos: [s * 0.035, 0.11, -0.03], rot: [-0.38, 0, -s * 0.48] });
    const tine1 = mesh(capsule(0.009, 0.075, 3, 5), MAT.antler, { parent: ant, pos: [s * 0.028, 0.12, 0.028], rot: [0.9, 0, -s * 0.3] });
    const tine2 = mesh(capsule(0.009, 0.085, 3, 5), MAT.antler, { parent: ant, pos: [s * 0.075, 0.2, -0.005], rot: [0.4, 0, -s * 0.85] });
    const tine3 = mesh(capsule(0.008, 0.06, 3, 5), MAT.antler, { parent: ant, pos: [s * 0.05, 0.215, -0.03], rot: [-0.5, 0, -s * 0.2] });
  }

  // legs
  const legs = [];
  const legPos = [[-0.088, 0.135], [0.088, 0.135], [-0.095, -0.13], [0.095, -0.13]];
  for (const [lx, lz] of legPos) {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.295, lz);
    body.add(leg);
    mesh(capsule(0.035, 0.2, 4, 8), MAT.furBrown, { parent: leg, pos: [0, -0.135, 0] });
    mesh(cyl(0.038, 0.04, 0.05, 8), MAT.hoof, { parent: leg, pos: [0, -0.272, 0.004] });
    // fluffy knee tuft
    mesh(sphereGeo(0.04, 7, 6), MAT.furCream, { parent: leg, pos: [0, -0.08, 0.022], scale: [0.9, 1.1, 0.6], cast: false });
    legs.push(leg);
  }

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return { root, body, neck, head, legs, noseHalo, topY: 0.86 };
}

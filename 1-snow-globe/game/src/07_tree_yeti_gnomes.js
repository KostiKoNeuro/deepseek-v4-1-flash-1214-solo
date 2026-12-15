/* ═══════════════════════════ the big Christmas tree ═══════════════════════════ */
const TREE_TIERS = [
  { r: 0.435, h: 0.48, y: 0.20 },
  { r: 0.375, h: 0.44, y: 0.43 },
  { r: 0.315, h: 0.40, y: 0.65 },
  { r: 0.250, h: 0.37, y: 0.89 },
  { r: 0.185, h: 0.33, y: 1.11 },
  { r: 0.120, h: 0.29, y: 1.32 },
];
function treeEnvelopeRadius(y) {
  let best = 0.03;
  for (const t of TREE_TIERS) {
    if (y >= t.y && y <= t.y + t.h) {
      const tt = (t.y + t.h - y) / t.h;
      best = Math.max(best, t.r * Math.pow(tt, 0.85));
    }
  }
  return best;
}
function makeTierGeometry(radius, height) {
  const pts = [];
  const N = 10;
  for (let i = 0; i <= N; i++) {
    const t = i / N; // 0 top → 1 bottom
    pts.push(new THREE.Vector2(Math.max(0.0001, radius * Math.pow(t, 0.86)), height * (1 - t)));
  }
  return new THREE.LatheGeometry(pts, 20);
}

function buildTree() {
  const root = new THREE.Group();
  root.name = 'tree';
  const sway = new THREE.Group();
  root.add(sway);

  const greenA = new THREE.MeshStandardMaterial({ color: 0x14513e, roughness: 0.78, metalness: 0.0 });
  const greenB = new THREE.MeshStandardMaterial({ color: 0x0f4435, roughness: 0.82, metalness: 0.0 });
  const greenC = new THREE.MeshStandardMaterial({ color: 0x1b6049, roughness: 0.74, metalness: 0.0 });

  // trunk & snowy base
  mesh(cyl(0.075, 0.1, 0.42, 10), MAT.trunk, { parent: sway, pos: [0, 0.18, 0] });
  const skirt = mesh(sphereGeo(0.37, 16, 10), MAT.snowBright, { parent: sway, pos: [0, 0.02, 0], scale: [1, 0.23, 1], receive: true });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.31 + 0.4;
    mesh(sphereGeo(0.11, 9, 6), MAT.snowBright, { parent: sway, pos: [Math.cos(a) * 0.3, 0.045, Math.sin(a) * 0.3], scale: [1.2, 0.45, 1], rot: [0, a, 0], cast: false });
  }
  // tiers
  const tierGeos = TREE_TIERS.map((t) => makeTierGeometry(t.r, t.h));
  TREE_TIERS.forEach((t, i) => {
    const m = mesh(tierGeos[i], [greenA, greenB, greenA, greenC, greenB, greenC][i], {
      parent: sway, pos: [0, t.y, 0], rot: [0, i * 0.55, 0],
    });
    m.receiveShadow = true;
  });

  // snow resting on the branch skirts
  {
    const count = 74;
    const snowGeo = sphereGeo(1, 8, 6);
    const inst = new THREE.InstancedMesh(snowGeo, MAT.snowBright, count);
    const dummy = new THREE.Object3D();
    const r = mulberry32(555);
    let idx = 0;
    for (let i = 0; i < TREE_TIERS.length; i++) {
      const t = TREE_TIERS[i];
      const blobs = i === TREE_TIERS.length - 1 ? 8 : 13;
      for (let k = 0; k < blobs && idx < count; k++) {
        const a = (k / blobs) * TAU + r() * 0.5 + i * 0.9;
        const tt = i === TREE_TIERS.length - 1 ? 0.45 + r() * 0.4 : 0.78 + r() * 0.16;
        const rr0 = t.r * Math.pow(tt, 0.86) * 1.0;
        dummy.position.set(Math.cos(a) * rr0, t.y + t.h * (1 - tt) + 0.018, Math.sin(a) * rr0);
        const s = t.r * (0.16 + r() * 0.08);
        dummy.scale.set(s * 1.25, s * 0.42, s * 1.05);
        dummy.rotation.set(0, -a + r() * 0.4, 0.35);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.count = idx;
    inst.castShadow = false;
    inst.receiveShadow = true;
    sway.add(inst);
  }

  // gold bead garland spiral
  {
    const pts = [];
    const n = 96;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      const y = 0.30 + f * 1.24;
      const a = f * TAU * 2.15 + 0.5;
      const rad = treeEnvelopeRadius(y) * 1.03 + 0.024;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = mesh(new THREE.TubeGeometry(curve, 110, 0.009, 5, false), MAT.goldBright, { parent: sway, cast: false });
  }

  // baubles — glossy glass balls with palette-driven colours
  const baubleMats = [];
  for (let i = 0; i < 5; i++) {
    baubleMats.push(new THREE.MeshPhysicalMaterial({
      color: 0xcc3344, roughness: 0.16, metalness: 0.35, clearcoat: 1.0, clearcoatRoughness: 0.06,
      envMap: envMap, envMapIntensity: 1.25, emissive: 0x220000, emissiveIntensity: 0.3,
    }));
  }
  const capGeo = cyl(0.013, 0.015, 0.018, 8);
  const r = mulberry32(888);
  let bCount = 0;
  for (let ti = 0; ti < TREE_TIERS.length; ti++) {
    const t = TREE_TIERS[ti];
    const n = [9, 8, 7, 6, 5, 4][ti];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + ti * 0.83 + (r() - 0.5) * 0.3;
      const tt = 0.36 + r() * 0.42;
      const rad = t.r * Math.pow(tt, 0.86) * 1.015;
      const y = t.y + t.h * (1 - tt) + 0.01;
      const bm = baubleMats[bCount % baubleMats.length];
      const size = 0.031 + (bCount % 3) * 0.006;
      const b = mesh(sphereGeo(size, 12, 10), bm, { parent: sway, pos: [Math.cos(a) * rad, y, Math.sin(a) * rad], cast: false });
      mesh(capGeo, MAT.goldBright, { parent: sway, pos: [Math.cos(a) * rad, y + size + 0.004, Math.sin(a) * rad], cast: false });
      bCount++;
    }
  }

  // fairy lights — four instanced colour groups wound up the tree
  const bulbGroupCount = 4;
  const bulbsPer = 19;
  const bulbMats = [];
  for (let i = 0; i < bulbGroupCount; i++) bulbMats.push(basicGlow(0xffd27a, 3.0));
  const bulbGeo = sphereGeo(0.022, 8, 6);
  const bulbInst = [];
  for (let i = 0; i < bulbGroupCount; i++) {
    const im = new THREE.InstancedMesh(bulbGeo, bulbMats[i], bulbsPer);
    im.castShadow = false;
    im.frustumCulled = false;
    bulbInst.push(im);
    sway.add(im);
  }
  {
    const dummy = new THREE.Object3D();
    const counts = [0, 0, 0, 0];
    const total = bulbGroupCount * bulbsPer;
    for (let i = 0; i < total; i++) {
      const f = i / (total - 1);
      const y = 0.29 + f * 1.30;
      const a = f * TAU * 2.6 + 0.2 + 0.085 * Math.sin(f * 19);
      const rad = treeEnvelopeRadius(y) * 1.045 + 0.018;
      const gi = i % bulbGroupCount;
      dummy.position.set(Math.cos(a) * rad, y + 0.012 * Math.sin(i * 2.1), Math.sin(a) * rad);
      const sc = 0.85 + ((i * 7) % 5) * 0.09;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      bulbInst[gi].setMatrixAt(counts[gi]++, dummy.matrix);
    }
  }

  // glowing star on top
  const starGroup = new THREE.Group();
  starGroup.position.set(0, 1.685, 0);
  sway.add(starGroup);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2;
    const rad = i % 2 === 0 ? 0.12 : 0.052;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i === 0) starShape.moveTo(x, y); else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 2 });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({ color: 0xffd77a, emissive: 0xffb233, emissiveIntensity: 2.3, roughness: 0.25, metalness: 0.55, envMap: envMap, envMapIntensity: 1.1 });
  const star = mesh(starGeo, starMat, { parent: starGroup, cast: false });
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffc65e, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  starGlow.scale.setScalar(0.78);
  starGroup.add(starGlow);
  const starSpark = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.spark, color: 0xfff0c8, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  starSpark.scale.setScalar(0.46);
  starGroup.add(starSpark);
  const starLight = new THREE.PointLight(0xffc46b, 0.85, 2.6, 2.0);
  starGroup.add(starLight);

  const rec = {
    root, sway, star, starGroup, starGlow, starSpark, starMat, starLight,
    bulbMats, bulbInst, baubleMats,
    height: 1.72, starY: 1.685, radius: 0.44,
    bulbBase: bulbMats.map((m) => m.color.clone()),
    placedOnGround: true,
    groundX: 0.24, groundZ: 0.10, groundYaw: 0,
    // dynamic transform helpers used by layout
    tx: 0.24, ty: 0, tz: 0.10, ts: 1, followsYeti: false,
    swayX: 0, swayZ: 0, swayVX: 0, swayVZ: 0,
  };
  return rec;
}

/* ═══════════════════════════ the yeti (sleeping surprise) ═══════════════════════════ */
function buildYeti() {
  const root = new THREE.Group();
  root.name = 'yeti';
  const rig = new THREE.Group();
  root.add(rig);

  // torso — big soft pear
  const lower = mesh(sphereGeo(1, 28, 22), MAT.fur, { parent: rig, pos: [0, 0.43, 0], scale: [0.48, 0.42, 0.41] });
  const chest = mesh(sphereGeo(1, 28, 22), MAT.fur, { parent: rig, pos: [0, 0.84, 0.01], scale: [0.455, 0.42, 0.38] });
  const belly = mesh(sphereGeo(1, 24, 18), MAT.yetiBelly, { parent: rig, pos: [0, 0.62, 0.292], scale: [0.315, 0.335, 0.13], cast: false });
  const bellyButton = mesh(sphereGeo(0.024, 8, 6), MAT.yetiSkin, { parent: rig, pos: [0, 0.60, 0.418], scale: [1, 1, 0.4], cast: false });

  // feet poking out in front (blue toes)
  for (const s of [-1, 1]) {
    const foot = new THREE.Group();
    foot.position.set(s * 0.34, 0.115, 0.33);
    rig.add(foot);
    mesh(sphereGeo(1, 16, 12), MAT.fur, { parent: foot, scale: [0.225, 0.125, 0.3] });
    for (let k = -1; k <= 1; k++) {
      mesh(sphereGeo(0.068, 10, 8), MAT.yetiSkin, { parent: foot, pos: [k * 0.088, -0.005, 0.265 - Math.abs(k) * 0.02], scale: [0.85, 0.8, 0.7], cast: false });
    }
  }

  // shaggy shoulder & chest fur tufts
  const tuftGeo = new THREE.ConeGeometry(0.065, 0.19, 6);
  const upV = new THREE.Vector3(0, 1, 0);
  function addTuft(px, py, pz, dx, dy, dz, sc = 1) {
    const m = new THREE.Mesh(tuftGeo, MAT.furTuft);
    m.position.set(px, py, pz);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    m.quaternion.setFromUnitVectors(upV, dir);
    m.scale.setScalar(sc);
    m.castShadow = false;
    rig.add(m);
  }
  const tuftSpecs = [
    // shoulders ruff
    [-0.40, 1.02, 0.12, -0.9, -0.35, 0.3], [-0.45, 0.94, 0.0, -1, -0.45, 0.0], [-0.42, 0.84, -0.18, -0.8, -0.5, -0.5],
    [0.40, 1.02, 0.12, 0.9, -0.35, 0.3], [0.45, 0.94, 0.0, 1, -0.45, 0.0], [0.42, 0.84, -0.18, 0.8, -0.5, -0.5],
    [-0.26, 0.84, -0.32, -0.35, -0.5, -0.9], [0.26, 0.84, -0.32, 0.35, -0.5, -0.9], [0, 0.9, -0.37, 0, -0.4, -1],
    [-0.43, 0.62, 0.18, -0.95, -0.25, 0.25], [0.43, 0.62, 0.18, 0.95, -0.25, 0.25],
    [-0.38, 0.52, -0.14, -0.9, -0.2, -0.3], [0.38, 0.52, -0.14, 0.9, -0.2, -0.3],
  ];
  for (const t of tuftSpecs) addTuft(...t, 1.0 + (Math.abs(t[0]) > 0.4 ? 0.1 : 0));
  // chest fluff under the chin
  addTuft(-0.17, 1.0, 0.3, -0.25, -0.2, 0.95, 0.8); addTuft(0.17, 1.0, 0.3, 0.25, -0.2, 0.95, 0.8);

  /* ----- head ----- */
  const head = new THREE.Group();
  head.position.set(0, 1.225, 0.075);
  rig.add(head);
  mesh(sphereGeo(1, 28, 22), MAT.fur, { parent: head, scale: [0.36, 0.315, 0.315] });
  // blue face mask
  mesh(sphereGeo(1, 24, 18), MAT.yetiSkin, { parent: head, pos: [0, -0.012, 0.226], scale: [0.262, 0.212, 0.105], cast: false });
  // cheek fluff
  for (const s of [-1, 1]) {
    mesh(sphereGeo(0.105, 12, 10), MAT.furTuft, { parent: head, pos: [s * 0.245, -0.055, 0.165], scale: [1.0, 1.05, 0.86], cast: false });
    mesh(sphereGeo(0.07, 10, 8), MAT.furTuft, { parent: head, pos: [s * 0.195, -0.15, 0.2], scale: [1.0, 0.95, 0.8], cast: false });
  }
  // forehead fluff
  mesh(sphereGeo(0.09, 10, 8), MAT.furTuft, { parent: head, pos: [-0.06, 0.235, 0.19], scale: [1.1, 0.75, 0.75], cast: false });
  mesh(sphereGeo(0.08, 10, 8), MAT.furTuft, { parent: head, pos: [0.075, 0.238, 0.175], scale: [1.0, 0.7, 0.75], cast: false });
  // horns
  for (const s of [-1, 1]) {
    const horn = mesh(new THREE.ConeGeometry(0.052, 0.19, 10), MAT.horn, { parent: head, pos: [s * 0.275, 0.215, 0.025], rot: [0, 0, -s * 0.62] });
    mesh(sphereGeo(0.062, 10, 8), MAT.horn, { parent: head, pos: [s * 0.238, 0.175, 0.025], cast: false });
  }
  // ears
  for (const s of [-1, 1]) mesh(sphereGeo(0.085, 10, 8), MAT.fur, { parent: head, pos: [s * 0.345, -0.01, 0.02], scale: [0.55, 1.0, 0.75], cast: false });

  // eyes
  const eyes = {};
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * 0.108, 0.048, 0.29);
    head.add(eg);
    const white = mesh(sphereGeo(0.068, 16, 12), MAT.yetiEyeWhite, { parent: eg, scale: [0.96, 1.0, 0.5], cast: false });
    const pupil = mesh(sphereGeo(0.036, 14, 10), MAT.eyeDark, { parent: eg, pos: [s * -0.004, -0.003, 0.034], scale: [1, 1, 0.55], cast: false });
    const glint = mesh(sphereGeo(0.012, 8, 6), MAT.yetiEyeWhite, { parent: pupil, pos: [-0.014, 0.014, 0.03], cast: false });
    eyes[s < 0 ? 'R' : 'L'] = { group: eg, white, pupil, glint, baseX: s * 0.108, baseY: 0.048 };
  }
  // brows
  const brows = {};
  for (const s of [-1, 1]) {
    const b = mesh(capsule(0.026, 0.09, 3, 8), MAT.furTuft, { parent: head, pos: [s * 0.115, 0.135, 0.3], rot: [0, 0, Math.PI / 2 + s * 0.22], cast: false });
    brows[s < 0 ? 'R' : 'L'] = b;
  }
  // nose
  mesh(sphereGeo(1, 16, 12), MAT.yetiNose, { parent: head, pos: [0, -0.035, 0.372], scale: [0.082, 0.06, 0.07] });
  for (const s of [-1, 1]) mesh(sphereGeo(0.012, 6, 5), MAT.mouth, { parent: head, pos: [s * 0.028, -0.052, 0.432], scale: [1, 0.8, 0.4], cast: false });
  // mouth with two little fangs
  const mouthG = new THREE.Group();
  mouthG.position.set(0, -0.128, 0.322);
  head.add(mouthG);
  const mouth = mesh(sphereGeo(1, 16, 10), MAT.mouth, { parent: mouthG, scale: [0.098, 0.04, 0.032], cast: false });
  for (const s of [-1, 1]) {
    mesh(new THREE.ConeGeometry(0.018, 0.055, 8), MAT.yetiEyeWhite, { parent: mouthG, pos: [s * 0.052, 0.022, 0.014], cast: false });
  }
  // lower lip/tongue hint
  const tongue = mesh(sphereGeo(1, 12, 8), new THREE.MeshStandardMaterial({ color: 0xc65a6d, roughness: 0.55 }), { parent: mouthG, pos: [0, -0.016, 0.016], scale: [0.052, 0.018, 0.02], cast: false });
  // Santa hat
  const hatG = new THREE.Group();
  hatG.position.set(0.02, 0.205, -0.01);
  hatG.rotation.z = -0.14;
  head.add(hatG);
  {
    // fluffy brim built from a fat torus plus little pom-poms
    const brim = mesh(new THREE.TorusGeometry(0.23, 0.064, 12, 34), MAT.furTuft, { parent: hatG, pos: [0, 0.035, 0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      mesh(sphereGeo(0.072, 9, 7), MAT.furTuft, { parent: hatG, pos: [Math.cos(a) * 0.235, 0.038, Math.sin(a) * 0.235], scale: [1, 0.9, 1], cast: false });
    }
    mesh(new THREE.ConeGeometry(0.222, 0.35, 24, 3), MAT.redBright, { parent: hatG, pos: [0, 0.215, 0], rot: [0, 0, 0.06] });
    mesh(new THREE.ConeGeometry(0.11, 0.22, 18), MAT.redBright, { parent: hatG, pos: [0.13, 0.38, 0.0], rot: [0, 0, -0.95] });
    const pom = mesh(sphereGeo(0.09, 14, 10), MAT.furTuft, { parent: hatG, pos: [0.25, 0.43, 0.0] });
    // little fold detail
    mesh(new THREE.TorusGeometry(0.145, 0.03, 8, 24), MAT.redBright, { parent: hatG, pos: [0.04, 0.25, 0], rot: [Math.PI / 2, 0, 0.06], scale: [1, 1, 0.65], cast: false });
  }

  /* ----- arms ----- */
  const armGeo = capsule(0.13, 0.4, 6, 14);
  const hands = [];
  const arms = {};
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.43, 0.96, 0.04);
    rig.add(arm);
    mesh(armGeo, MAT.fur, { parent: arm, pos: [0, -0.31, 0] });
    // fluffy cuff
    mesh(new THREE.TorusGeometry(0.125, 0.045, 8, 20), MAT.furTuft, { parent: arm, pos: [0, -0.55, 0], rot: [Math.PI / 2, 0, 0], cast: false });
    const hand = new THREE.Group();
    hand.position.set(0, -0.68, 0.015);
    arm.add(hand);
    mesh(sphereGeo(1, 16, 12), MAT.yetiSkin, { parent: hand, scale: [0.18, 0.165, 0.155] });
    for (let k = -1; k <= 1; k++) {
      mesh(sphereGeo(0.068, 10, 8), MAT.yetiSkin, { parent: hand, pos: [k * 0.086, -0.115, 0.035], scale: [0.86, 1.0, 0.9], cast: false });
    }
    mesh(sphereGeo(0.072, 10, 8), MAT.yetiSkin, { parent: hand, pos: [s * 0.155, -0.035, 0.05], rotation: [0, 0, 0], scale: [0.9, 1.1, 0.9], cast: false });
    arms[s < 0 ? 'R' : 'L'] = arm;
    hands.push(hand);
  }
  // rest pose
  arms.L.rotation.set(-0.08, 0, 0.36);
  arms.R.rotation.set(-0.08, 0, -0.36);
  arms.L.userData.rest = new THREE.Vector3(-0.08, 0, 0.36);
  arms.R.userData.rest = new THREE.Vector3(-0.08, 0, -0.36);

  // hiding treat: a little red scarf tucked around the neck (visible from first wave onward)
  const neckScarf = new THREE.Group();
  rig.add(neckScarf);
  mesh(new THREE.TorusGeometry(0.315, 0.07, 10, 28), MAT.candyRed, { parent: neckScarf, pos: [0, 1.055, 0.03], rot: [Math.PI / 2 + 0.12, 0, 0], scale: [1.02, 0.92, 1] });
  mesh(rbox(0.16, 0.3, 0.06, 0.025, 2), MAT.candyRed, { parent: neckScarf, pos: [0.23, 0.9, 0.285], rot: [0.1, 0.15, -0.18] });
  for (let i = 0; i < 3; i++) mesh(rbox(0.045, 0.06, 0.05, 0.02, 2), MAT.snowBright, { parent: neckScarf, pos: [0.19 + i * 0.045, 0.735, 0.3], rot: [0.1, 0, -0.18], cast: false });
  neckScarf.visible = false;

  root.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });

  const yeti = {
    root, rig, head, mouthG, mouth, tongue, hatG, neckScarf, arms, eyes, brows, hands, belly, lower, chest,
    expr: { eyeOpen: 1.0, mouthOpen: 1.0, browAng: 0.0, browY: 0.0 },
    pose: { pos: new THREE.Vector3(-0.40, 0, -0.42), yaw: 0.28 },
    lookX: 0, lookY: 0,
    armTargets: { L: new THREE.Vector3(), R: new THREE.Vector3() },
    visibleAmount: 0,
  };
  return yeti;
}

function setYetiArmTargets(yeti, L, R) {
  yeti.armTargets.L.set(L[0], L[1], L[2]);
  yeti.armTargets.R.set(R[0], R[1], R[2]);
}

/* ═══════════════════════════ sleeping snowdrift (with toes & a snooze bubble) ═══════════════════════════ */
function buildMound() {
  const root = new THREE.Group();
  root.name = 'mound';
  const rig = new THREE.Group();
  root.add(rig);
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.86, metalness: 0.0 });
  // body of the drift
  mesh(sphereGeo(1, 26, 18), snowMat, { parent: rig, pos: [0, 0.24, -0.02], scale: [0.62, 0.46, 0.5], receive: true });
  mesh(sphereGeo(1, 24, 16), snowMat, { parent: rig, pos: [-0.05, 0.44, -0.12], scale: [0.44, 0.3, 0.38], receive: true });
  mesh(sphereGeo(1, 22, 16), snowMat, { parent: rig, pos: [0.34, 0.2, -0.02], scale: [0.32, 0.26, 0.33], receive: true });
  mesh(sphereGeo(1, 22, 16), snowMat, { parent: rig, pos: [-0.36, 0.18, 0.0], scale: [0.3, 0.24, 0.33], receive: true });
  mesh(sphereGeo(1, 22, 16), snowMat, { parent: rig, pos: [0.08, 0.16, 0.22], scale: [0.4, 0.2, 0.3], receive: true });
  // two huge furry feet poking out of the snow — a hint of who's under there
  for (const s of [-1, 1]) {
    const foot = new THREE.Group();
    foot.position.set(s * 0.27, 0.085, 0.34);
    foot.rotation.y = s * -0.16;
    rig.add(foot);
    mesh(sphereGeo(1, 18, 14), MAT.fur, { parent: foot, scale: [0.21, 0.115, 0.29] });
    const cap = mesh(sphereGeo(1, 14, 10), MAT.snowBright, { parent: foot, pos: [0, 0.075, -0.05], scale: [0.19, 0.07, 0.22], cast: false });
    for (let k = -1; k <= 1; k++) {
      mesh(sphereGeo(0.07, 10, 8), MAT.yetiSkin, { parent: foot, pos: [k * 0.086, -0.01, 0.25 - Math.abs(k) * 0.018], scale: [0.88, 0.8, 0.72], cast: false });
    }
  }
  // horn nubs & a tuft peeking through the snow
  mesh(new THREE.ConeGeometry(0.04, 0.11, 8), MAT.horn, { parent: rig, pos: [0.22, 0.62, -0.16], rot: [0.2, 0, -0.5] });
  mesh(new THREE.ConeGeometry(0.035, 0.085, 8), MAT.horn, { parent: rig, pos: [-0.33, 0.46, -0.09], rot: [0.1, 0, 0.9] });
  // snooze bubble
  const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0x74bdf5, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.5, clearcoat: 1.0, envMap: envMap, envMapIntensity: 1.8, depthWrite: false });
  const bubble = mesh(sphereGeo(0.105, 20, 14), bubbleMat, { parent: rig, pos: [0.07, 0.57, 0.17], cast: false });
  mesh(sphereGeo(0.022, 8, 6), MAT.yetiEyeWhite, { parent: bubble, pos: [-0.035, 0.035, 0.085], scale: [1, 0.7, 0.3], cast: false });
  const bubbleHighlight = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0x8fd4ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  bubbleHighlight.scale.setScalar(0.5);
  bubble.add(bubbleHighlight);
  // little snow pile marking "Zzz" spots
  const zPuffs = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xcfe8ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sp.scale.setScalar(0.09 + i * 0.025);
    sp.position.set(0.38 + i * 0.11, 0.62 + i * 0.13, 0.05);
    rig.add(sp);
    zPuffs.push(sp);
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { root, rig, bubble, zPuffs, phase: 0 };
}

/* ═══════════════════════════ juggling orbs (act 3) ═══════════════════════════ */
function buildJuggleBalls() {
  const group = new THREE.Group();
  group.visible = false;
  const items = [];
  const cols = [0x59e6ff, 0xff7ac8, 0xffd36b];
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Color(cols[i]);
    const outerMat = new THREE.MeshPhysicalMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.72, clearcoat: 1.0, envMap: envMap, envMapIntensity: 1.4 });
    const coreMat = basicGlow(cols[i], 2.6);
    const orb = new THREE.Group();
    mesh(sphereGeo(0.128, 20, 16), outerMat, { parent: orb, cast: false });
    mesh(sphereGeo(0.072, 12, 10), coreMat, { parent: orb, cast: false });
    // icy sparkle shell ring
    const ring = mesh(new THREE.TorusGeometry(0.175, 0.014, 6, 28), outerMat, { parent: orb, cast: false });
    ring.rotation.x = 1.1; ring.rotation.y = i * 1.1;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: cols[i], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    halo.scale.setScalar(0.85);
    orb.add(halo);
    group.add(orb);
    items.push({ orb, ring, outerMat, coreMat, halo, color: cols[i] });
  }
  return { group, items, amount: 0 };
}

/* ═══════════════════════════ gnome villagers ═══════════════════════════ */
const GNOME_LOOKS = [
  { hat: 0xd93a3f, tunic: 0x2a7a59 },
  { hat: 0x2a8c82, tunic: 0xc48a2e },
  { hat: 0x7b4297, tunic: 0x3d6aa8 },
  { hat: 0xe07b2e, tunic: 0x8c2f3a },
  { hat: 0x3a6fb5, tunic: 0xb23a48 },
  { hat: 0xb62d4f, tunic: 0x2f7d74 },
  { hat: 0x2e8b57, tunic: 0xd0a23c },
  { hat: 0xd4a02c, tunic: 0x6b3f8f },
];

function buildGnome(index) {
  const look = GNOME_LOOKS[index % GNOME_LOOKS.length];
  const hatMat = new THREE.MeshStandardMaterial({ color: look.hat, roughness: 0.62, metalness: 0.0 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: look.tunic, roughness: 0.72, metalness: 0.0 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x4a2f22, roughness: 0.7 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.8 });
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  // boots
  const feet = [];
  for (const s of [-1, 1]) {
    const f = mesh(sphereGeo(1, 12, 9), bootMat, { parent: rig, pos: [s * 0.048, 0.032, 0.028], scale: [0.048, 0.034, 0.072] });
    feet.push(f);
  }
  // round belly tunic
  mesh(sphereGeo(1, 20, 14), tunicMat, { parent: rig, pos: [0, 0.178, 0.0], scale: [0.108, 0.142, 0.098] });
  // belt and buckle
  const belt = mesh(new THREE.TorusGeometry(0.096, 0.021, 8, 24), MAT.belt, { parent: rig, pos: [0, 0.165, 0.003], rot: [Math.PI / 2, 0, 0], scale: [1.05, 0.93, 1.0] });
  mesh(rbox(0.044, 0.038, 0.022, 0.008, 2), MAT.goldBright, { parent: rig, pos: [0, 0.163, 0.108], cast: false });
  mesh(rbox(0.024, 0.018, 0.014, 0.006, 2), MAT.belt, { parent: rig, pos: [0, 0.163, 0.117], cast: false });
  // collar trim
  mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 20), MAT.beard, { parent: rig, pos: [0, 0.283, 0.012], rot: [Math.PI / 2, 0, 0], cast: false });

  // arms
  const armGeo = capsule(0.027, 0.085, 4, 8);
  const arms = {};
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.096, 0.245, 0.012);
    arm.rotation.set(-0.18, 0, s * 0.62);
    rig.add(arm);
    mesh(armGeo, tunicMat, { parent: arm, pos: [0, -0.062, 0] });
    mesh(sphereGeo(0.035, 9, 7), gloveMat, { parent: arm, pos: [0, -0.135, 0.004] });
    arms[s < 0 ? 'R' : 'L'] = arm;
  }

  // head
  const head = new THREE.Group();
  head.position.set(0, 0.322, 0.008);
  rig.add(head);
  mesh(sphereGeo(0.083, 20, 16), MAT.skin, { parent: head, scale: [1, 0.97, 0.96] });
  // beard: hanging cone + fluff
  const beard = mesh(new THREE.ConeGeometry(0.074, 0.185, 14, 2), MAT.beard, { parent: head, pos: [0, -0.068, 0.064], rot: [Math.PI, 0, 0], scale: [1.05, 1, 0.62] });
  mesh(sphereGeo(0.047, 10, 8), MAT.beard, { parent: head, pos: [-0.054, -0.012, 0.054], scale: [1.0, 0.95, 0.75], cast: false });
  mesh(sphereGeo(0.047, 10, 8), MAT.beard, { parent: head, pos: [0.054, -0.012, 0.054], scale: [1.0, 0.95, 0.75], cast: false });
  mesh(sphereGeo(0.03, 9, 7), MAT.beard, { parent: head, pos: [-0.026, -0.014, 0.084], scale: [1.2, 0.72, 0.85], rot: [0, 0, 0.3], cast: false });
  mesh(sphereGeo(0.03, 9, 7), MAT.beard, { parent: head, pos: [0.026, -0.014, 0.084], scale: [1.2, 0.72, 0.85], rot: [0, 0, -0.3], cast: false });
  // rosy nose
  mesh(sphereGeo(0.034, 12, 10), MAT.skinNose, { parent: head, pos: [0, -0.002, 0.094], scale: [1.0, 0.94, 1.08] });
  // eyes
  const eyeL = new THREE.Group(); eyeL.position.set(0.032, 0.022, 0.075); head.add(eyeL);
  mesh(sphereGeo(0.0155, 10, 8), MAT.eyeDark, { parent: eyeL, scale: [1, 1.12, 0.6] });
  mesh(sphereGeo(0.0052, 6, 5), MAT.yetiEyeWhite, { parent: eyeL, pos: [-0.005, 0.006, 0.011], cast: false });
  const eyeR = new THREE.Group(); eyeR.position.set(-0.032, 0.022, 0.075); head.add(eyeR);
  mesh(sphereGeo(0.0155, 10, 8), MAT.eyeDark, { parent: eyeR, scale: [1, 1.12, 0.6] });
  mesh(sphereGeo(0.0052, 6, 5), MAT.yetiEyeWhite, { parent: eyeR, pos: [-0.005, 0.006, 0.011], cast: false });
  // brows
  mesh(capsule(0.011, 0.036, 3, 6), MAT.beard, { parent: head, pos: [0.033, 0.058, 0.069], rot: [0.15, 0, Math.PI / 2 - 0.32], cast: false });
  mesh(capsule(0.011, 0.036, 3, 6), MAT.beard, { parent: head, pos: [-0.033, 0.058, 0.069], rot: [0.15, 0, Math.PI / 2 + 0.32], cast: false });
  // open mouth for panicking
  const mouth = mesh(sphereGeo(1, 10, 8), MAT.mouth, { parent: head, pos: [0, -0.036, 0.084], scale: [0.001, 0.001, 0.001], cast: false });
  // hat
  const hat = new THREE.Group();
  hat.position.set(0, 0.372, -0.004);
  hat.rotation.x = -0.06;
  head.add(hat);
  mesh(new THREE.TorusGeometry(0.084, 0.026, 8, 24), MAT.beard, { parent: hat, pos: [0, 0.014, 0], rot: [Math.PI / 2, 0, 0] });
  const hatMain = mesh(new THREE.ConeGeometry(0.087, 0.215, 16, 2), hatMat, { parent: hat, pos: [0, 0.118, 0] });
  const hatTip = new THREE.Group();
  hatTip.position.set(0.0, 0.21, 0.0);
  hat.add(hatTip);
  mesh(new THREE.ConeGeometry(0.042, 0.105, 10), hatMat, { parent: hatTip, pos: [0.03, 0.036, 0.0], rot: [0, 0, -0.72] });
  mesh(sphereGeo(0.03, 9, 7), MAT.beard, { parent: hatTip, pos: [0.076, 0.062, 0.0], cast: false });
  // tiny holly sprig on the hat
  mesh(sphereGeo(0.016, 7, 5), MAT.holly, { parent: hat, pos: [-0.05, 0.06, 0.068], scale: [1.4, 0.8, 0.5], rot: [0, 0, 0.5], cast: false });
  mesh(sphereGeo(0.011, 6, 5), MAT.berry, { parent: hat, pos: [-0.047, 0.066, 0.074], cast: false });

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  root.scale.setScalar(1.06);
  return {
    index, root, rig, head, hat, hatTip, arms, feet, eyeL, eyeR, mouth, beard, look,
    x: 0, z: 0, yaw: 0, state: 'idle',
    // ai fields
    tx: 0, tz: 0, speed: 0, speedCur: 0, phase: index * 1.37, timer: 0.5 + index * 0.23,
    panic: 0, panicTarget: 0, cheer: 0, orbitA: index * 0.8, tumble: 0, tumbleAng: 0, tumbleVel: 0,
    hopY: 0, hopVel: 0, walkAmt: 0, targetYaw: 0, facing: 0, spot: new THREE.Vector2(0, 0.5),
    stall: 0,
  };
}

/* ═══════════════════════════ sparkle / magic dust pool ═══════════════════════════ */
class SparklePool {
  constructor(max = 520) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uPix: { value: renderer.getPixelRatio() } },
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vCol; varying float vA;
        uniform float uPix;
        void main() {
          vCol = aColor; vA = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (740.0 / max(0.6, -mv.z)) * uPix;
        }
      `,
      fragmentShader: /* glsl */`
        varying vec3 vCol; varying float vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float d = length(q);
          float core = smoothstep(0.24, 0.0, d);
          float glow = smoothstep(0.5, 0.0, d);
          float cross = max(0.0, 1.0 - abs(q.x) * 16.0) * max(0.0, 1.0 - abs(q.y) * 2.4) + max(0.0, 1.0 - abs(q.y) * 16.0) * max(0.0, 1.0 - abs(q.x) * 2.4);
          float a = clamp(core + glow * 0.45 + cross * 0.8, 0.0, 1.5) * vA;
          if (a < 0.003) discard;
          gl_FragColor = vec4(vCol * (1.0 + core * 0.8), a);
        }
      `,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 12;
  }
  emit(x, y, z, count, { colors = [0xffd27a, 0xfff1cf, 0x9fe8ff], speed = 0.8, up = 0.5, size = 0.14, life = 0.9, spread = 0.04, gravity = -0.6, radial = 0 } = {}) {
    for (let n = 0; n < count; n++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
      const c = colors[Math.floor(Math.random() * colors.length)];
      const tmp = new THREE.Color(c);
      const a = Math.random() * TAU, el = (Math.random() - 0.25) * Math.PI * 0.85;
      const sp = speed * (0.35 + Math.random() * 0.85);
      let vx, vy, vz;
      if (radial > 0) {
        const b = Math.random() * TAU;
        vx = Math.cos(b); vz = Math.sin(b); vy = Math.random() * 1.2 - 0.2;
        const l = Math.hypot(vx, vy, vz) || 1;
        vx = vx / l * sp; vy = vy / l * sp; vz = vz / l * sp;
      } else {
        vx = Math.cos(a) * Math.cos(el) * sp; vz = Math.sin(a) * Math.cos(el) * sp; vy = Math.abs(Math.sin(el)) * sp * (1 + up) + up * 0.3;
      }
      this.pos[i * 3] = x + (Math.random() - 0.5) * spread * 2;
      this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * spread * 2;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * spread * 2;
      this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
      this.col[i * 3] = tmp.r; this.col[i * 3 + 1] = tmp.g; this.col[i * 3 + 2] = tmp.b;
      this.maxLife[i] = life * (0.6 + Math.random() * 0.7);
      this.life[i] = this.maxLife[i];
      this.baseSize[i] = size * (0.55 + Math.random() * 0.9);
      this.gravity = gravity;
      this.gravityPer = this.gravityPer || new Float32Array(this.max);
      this.gravityPer[i] = gravity;
    }
  }
  update(dt) {
    const { pos, vel, life, maxLife, alpha, size, baseSize, col } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { alpha[i] = 0; size[i] = 0; continue; }
      life[i] -= dt;
      const t = Math.max(0, life[i] / maxLife[i]);
      vel[i * 3 + 1] += (this.gravityPer ? this.gravityPer[i] : -0.6) * dt;
      const dr = Math.exp(-1.6 * dt);
      vel[i * 3] *= dr; vel[i * 3 + 2] *= dr;
      // gentle curl
      vel[i * 3] += Math.sin(life[i] * 5 + i) * 0.25 * dt;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const tw = 0.65 + 0.35 * Math.sin(life[i] * 22 + i * 1.3);
      alpha[i] = Math.pow(t, 0.7) * tw;
      size[i] = baseSize[i] * (0.65 + 0.5 * t);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
  }
}

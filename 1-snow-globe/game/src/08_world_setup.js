/* ═══════════════════════════ world constants: palettes, acts, slots ═══════════════════════════ */
const PALETTES = [
  { name: 'classic', lights: [0xffd27a, 0xff5a4d, 0x5ff2c8, 0xffe6b0], baubles: [0xd8303c, 0xe6b04a, 0x1f9d86, 0x3f6fc4, 0xf2ead8], aurora: [0x38ffc0, 0x6388ff, 0xffc76a], warm: 0xffb25e, cool: 0x6fe0ff, halo: 0xffb45c, glass: 0x9fd0ff },
  { name: 'aurora', lights: [0x58ffd8, 0x74a8ff, 0xc38bff, 0xfff1c4], baubles: [0x36c9b3, 0x6ca0f2, 0xa474ea, 0xe8e2ff, 0xf1c15c], aurora: [0x38ffd0, 0x8f6dff, 0x5fd0ff], warm: 0xffb877, cool: 0x6fe6ff, halo: 0x8fd8ff, glass: 0x9fe4ff },
  { name: 'candy', lights: [0xff77cc, 0xffd36b, 0x6fe6ff, 0xffffff], baubles: [0xe8459e, 0xffcf5c, 0x59c9e8, 0xf6f1ff, 0xc44ad0], aurora: [0xff5fc0, 0xffb45a, 0x7f8cff], warm: 0xffa46e, cool: 0xff8ad8, halo: 0xff9ad6, glass: 0xffc4ec },
  { name: 'emerald', lights: [0x86ff8f, 0xffd36b, 0xff6254, 0xfff4c9], baubles: [0x2aa66c, 0xe7b34a, 0xc9343f, 0x4fa5c9, 0xf4ecd8], aurora: [0x6dff9a, 0xffd36b, 0x39c7ff], warm: 0xffb25e, cool: 0x7dffb0, halo: 0xffc46b, glass: 0xbff5d8 },
];

const YETI_A = { x: -0.46, z: -0.42, yaw: 0.24 };
const YETI_B = { x: -0.02, z: 0.055, yaw: 0.03 };
const TREE_HOME = { x: 0.26, z: 0.02 };
const YETI_GIFT_LOCAL = [0.01, 0.33, -0.03]; // (unused placeholder; kept for tuning notes)

const HOUSE_SLOTS = [
  { x: -0.80, z: 0.46 },
  { x: -0.94, z: 0.05 },
  { x: 0.42, z: -0.77 },
  { x: 0.96, z: -0.02 },
  { x: 0.79, z: 0.55 },
].map((s) => {
  const tx = s.x * 0.2, tz = s.z * 0.2 + 0.95;
  return { ...s, yaw: Math.atan2(tx - s.x, tz - s.z) };
});
const HOUSE_YAW_OFF = [0.06, -0.05, 0.03, -0.07, 0.04];

const HOUSE_DEFS = [
  { w: 0.49, d: 0.45, h: 0.36, rh: 0.30, wall: 0xf2e3c8, gable: 0xf6ead4, roof: 0xb52a2e, door: 0x1f6b4c, shutters: 0x2a6a55, chimSide: 1, brick: true, roundWindow: true },
  { w: 0.46, d: 0.43, h: 0.35, rh: 0.31, wall: 0xe8dcc6, gable: 0xefe3cf, roof: 0x1d6a52, door: 0xb02f36, shutters: 0xb23a3f, chimSide: -1, brick: false, roundWindow: true },
  { w: 0.51, d: 0.45, h: 0.38, rh: 0.29, wall: 0xe2e8ee, gable: 0xe9eef3, roof: 0x2f4d86, door: 0xc18a2f, shutters: 0x33578f, chimSide: 1, brick: false, chimTall: 0.02, roundWindow: true },
  { w: 0.43, d: 0.44, h: 0.43, rh: 0.31, wall: 0xf0e1d3, gable: 0xf5e8dc, roof: 0x6d3159, door: 0x24694f, shutters: 0x7a3d66, chimSide: -1, brick: true, roundWindow: false },
  { w: 0.48, d: 0.43, h: 0.35, rh: 0.28, wall: 0xeeddc2, gable: 0xf2e3cc, roof: 0xa95724, door: 0x2c4f86, shutters: 0x2f5a8c, chimSide: 1, brick: true, roundWindow: true },
];

const ACTS = [
  {
    name: 'hush', yeti: false, pose: 'sleep', yetiPos: YETI_A, treeOnGround: true, giant: false, juggle: false,
    snowHat: 'santa', snowPos: { x: 0.14, z: 0.84, yaw: -0.3 }, deer: { x: -0.54, z: 0.86, yaw: 0.5 },
    gnomeMode: 'wander',
  },
  {
    name: 'hello', yeti: true, pose: 'wave', yetiPos: YETI_A, treeOnGround: true, giant: false, juggle: false,
    snowHat: 'crown', snowPos: { x: 0.14, z: 0.84, yaw: -0.3 }, deer: { x: -0.54, z: 0.86, yaw: 0.5 },
    gnomeMode: 'cheer',
  },
  {
    name: 'lift', yeti: true, pose: 'lift', yetiPos: YETI_B, treeOnGround: false, giant: false, juggle: false,
    snowHat: 'top', snowPos: { x: 0.14, z: 0.84, yaw: -0.3 }, deer: { x: -0.54, z: 0.86, yaw: 0.5 },
    gnomeMode: 'orbit',
  },
  {
    name: 'juggle', yeti: true, pose: 'juggle', yetiPos: YETI_A, treeOnGround: true, giant: false, juggle: true,
    snowHat: 'party', snowPos: { x: 0.14, z: 0.84, yaw: -0.3 }, deer: { x: -0.54, z: 0.86, yaw: 0.5 },
    gnomeMode: 'watch',
  },
  {
    name: 'giant', yeti: true, pose: 'proud', yetiPos: YETI_A, treeOnGround: true, giant: true, juggle: false,
    giantPos: { x: 0.04, z: 0.82, yaw: -0.10 }, giantScale: 1.75,
    snowHat: 'santa', snowPos: { x: 0.14, z: 0.84, yaw: -0.3 }, deer: { x: -0.54, z: 0.86, yaw: 0.5 },
    gnomeMode: 'fete',
  },
];

const GIFT_SLOTS = [
  [{ x: 0.00, z: 0.40, yaw: 0.2 }, { x: 0.48, z: 0.31, yaw: -0.3 }, { x: 0.57, z: 0.42, yaw: 0.5 }, { x: -0.10, z: 0.27, yaw: -0.2 }, { x: 0.17, z: 0.51, yaw: 0.7 }],
  [{ x: 0.00, z: 0.40, yaw: 0.2 }, { x: 0.48, z: 0.31, yaw: -0.3 }, { x: 0.57, z: 0.42, yaw: 0.5 }, { x: -0.10, z: 0.27, yaw: -0.2 }, { x: 0.17, z: 0.51, yaw: 0.7 }],
  [{ x: 0.56, z: 0.34, yaw: 0.2 }, { x: 0.65, z: 0.44, yaw: -0.3 }, { x: 0.52, z: 0.20, yaw: 0.5 }, { x: 0.30, z: 0.62, yaw: -0.2 }, { x: 0.46, z: 0.58, yaw: 0.7 }],
  [{ x: 0.00, z: 0.40, yaw: 0.2 }, { x: 0.48, z: 0.31, yaw: -0.3 }, { x: 0.57, z: 0.42, yaw: 0.5 }, { x: -0.10, z: 0.27, yaw: -0.2 }, { x: 0.17, z: 0.51, yaw: 0.7 }],
  [{ x: 0.00, z: 0.40, yaw: 0.2 }, { x: 0.48, z: 0.31, yaw: -0.3 }, { x: 0.57, z: 0.42, yaw: 0.5 }, { x: -0.10, z: 0.27, yaw: -0.2 }, { x: 0.17, z: 0.51, yaw: 0.7 }],
];

const PINE_SPOTS = [
  { x: 0.92, z: -0.47, h: 0.64, seed: 1 },
  { x: -1.00, z: -0.28, h: 0.52, seed: 2 },
  { x: 0.01, z: -1.01, h: 0.64, seed: 3 },
];
const LAMP_SPOTS = [
  { x: -0.42, z: 0.60, candy: true },
];
const SLED_SPOT = { x: 0.60, z: 0.985, yaw: -1.05 };

/* ═══════════════════════════ build the whole miniature world ═══════════════════════════ */
function buildVillage() {
  buildTerrain();
  const interior = world.interior;
  initWindowAssets();
  initGiftMats();

  /* houses */
  HOUSE_DEFS.forEach((def, i) => {
    const rec = buildHouse(def, i);
    interior.add(rec.group);
    const catcher = { x: 0, z: 0, r: 0.205, y: 0, height: def.h + def.rh * 0.66 + 0.075, flat: true, active: true, owner: 'house' };
    const prop = registerProp({
      kind: 'house', obj: rec.group, canTopple: false, k: 92, c: 6.2, drive: 0.115, maxTilt: 0.30, tipAngle: 9, lieAngle: 1.5,
      height: rec.height, radius: 0.25, slot: i, yawOff: HOUSE_YAW_OFF[i], catcher,
      shuffle: true, shrinkRadius: 0.24,
    });
    prop.house = rec;
    rec.prop = prop;
    world.snowCatchers.push(catcher);
  });

  /* decorative pines (tippable) */
  PINE_SPOTS.forEach((sp, i) => {
    const g = buildPine({ height: sp.h, radius: sp.h * 0.31 });
    interior.add(g);
    const p = registerProp({
      kind: 'pine', obj: g, x: sp.x, z: sp.z, yaw: i * 1.1, k: 48, c: 3.8, drive: 0.16, canTopple: true, tipAngle: 0.34, lieAngle: 1.46, toppleAt: 0.42, toppleRate: 1.4,
      height: sp.h, radius: sp.h * 0.26, sound: 'thock', homeX: sp.x, homeZ: sp.z, homeYaw: i * 1.1,
    });
    p.home = { x: sp.x, z: sp.z, yaw: i * 1.1 };
  });

  /* lamp posts */
  LAMP_SPOTS.forEach((sp, i) => {
    const l = buildLampPost(sp.candy);
    interior.add(l.group);
    const p = registerProp({
      kind: 'lamp', obj: l.group, x: sp.x, z: sp.z, yaw: 0.2 * i, k: 55, c: 4.0, drive: 0.17, canTopple: true, tipAngle: 0.28, lieAngle: 1.42, toppleAt: 0.40, toppleRate: 1.7,
      height: l.height, radius: 0.06, sound: 'clink',
    });
    p.home = { x: sp.x, z: sp.z, yaw: 0.2 * i };
    p.halo = l.halo;
    world.lamps.push(p);
  });

  /* sled */
  {
    const g = buildSled();
    interior.add(g);
    const p = registerProp({
      kind: 'sled', obj: g, x: SLED_SPOT.x, z: SLED_SPOT.z, yaw: SLED_SPOT.yaw, k: 50, c: 4.0, drive: 0.16, canTopple: true, tipAngle: 0.42, lieAngle: 1.42, toppleAt: 0.45, toppleRate: 1.2,
      height: 0.22, radius: 0.17, sound: 'thock',
    });
    p.home = { x: SLED_SPOT.x, z: SLED_SPOT.z, yaw: SLED_SPOT.yaw };
    world.sled = p;
  }

  /* gift boxes */
  const giftDefs = [
    { w: 0.145, h: 0.12, d: 0.135, mat: 0, rib: 0 },
    { w: 0.125, h: 0.105, d: 0.115, mat: 1, rib: 2 },
    { w: 0.095, h: 0.085, d: 0.095, mat: 3, rib: 0 },
    { w: 0.115, h: 0.1, d: 0.105, mat: 2, rib: 0 },
    { w: 0.09, h: 0.075, d: 0.085, mat: 5, rib: 2 },
  ];
  giftDefs.forEach((d, i) => {
    const g = buildGift(d.w, d.h, d.d, d.mat, d.rib);
    interior.add(g);
    const p = registerProp({
      kind: 'gift', obj: g, x: 0, z: 0, yaw: 0, k: 62, c: 4.5, drive: 0.26, canTopple: true, tipAngle: 0.5, lieAngle: 1.5, toppleAt: 0.50, toppleRate: 1.8,
      height: d.h, radius: 0.07, sound: 'thock', giftSlot: i,
    });
    p.gift = { w: d.w, h: d.h, d: d.d };
    world.gifts.push(p);
  });

  /* little snowman */
  {
    const rig = buildSnowman({ hat: 'santa' });
    interior.add(rig);
    const catcher = { x: 0, z: 0, r: 0.125, y: 0, height: 0.42, flat: false, rise: 0.22, active: true, owner: 'snowman' };
    const p = registerProp({
      kind: 'snowman', obj: rig, x: 0.14, z: 0.84, yaw: -0.3, k: 32, c: 3.0, drive: 0.10, canTopple: true, tipAngle: 0.28, lieAngle: 1.42, toppleAt: 0.38, toppleRate: 2.0,
      height: 0.72, radius: 0.145, catcher, sound: 'thud',
    });
    p.rig = rig;
    world.snowCatchers.push(catcher);
    world.snowman = { rig, prop: p, setHat: rig.userData.setHat };
  }

  /* giant snowman (act 4) */
  {
    const rig = buildSnowman({ giant: true, hat: 'top' });
    interior.add(rig);
    const catcher = { x: 0, z: 0, r: 0.27, y: 0, height: 0, flat: false, rise: 0.92, active: false, owner: 'giant' };
    const p = registerProp({
      kind: 'giant', obj: rig, x: 0.04, z: 0.82, yaw: -0.10, k: 30, c: 3.2, drive: 0.05, canTopple: false, maxTilt: 0.22, tipAngle: 9, lieAngle: 1.42,
      height: 1.45, radius: 0.3, catcher, scaleCur: 0, sound: 'thud',
    });
    p.rig = rig;
    rig.visible = false;
    rig.scale.setScalar(0.0001);
    world.snowCatchers.push(catcher);
    world.giantSnowman = { rig, prop: p, scale: 1.85 };
  }

  /* reindeer */
  {
    const rig = buildReindeer();
    interior.add(rig.root);
    const p = registerProp({
      kind: 'reindeer', obj: rig.root, x: -0.54, z: 0.86, yaw: 0.5, k: 42, c: 3.6, drive: 0.10, canTopple: true, tipAngle: 0.44, lieAngle: 1.40, toppleAt: 0.50, toppleRate: 1.5,
      height: 0.86, radius: 0.2, sound: 'thud',
    });
    p.rig = rig;
    world.reindeer = { rig, prop: p };
  }

  /* the great tree */
  {
    const tree = buildTree();
    interior.add(tree.root);
    world.tree = tree;
    world.snowCatchers.push({ x: TREE_HOME.x, z: TREE_HOME.z, r: 0.42, y: 0, flat: false, rise: 1.12, active: true, owner: 'tree' });
    world.treeCatcher = world.snowCatchers[world.snowCatchers.length - 1];
  }

  /* yeti + present */
  {
    const yeti = buildYeti();
    interior.add(yeti.root);
    // giant gift he cradles in act 1
    const gift = buildGift(0.45, 0.4, 0.38, 0, 0);
    gift.position.set(0.10, 0.68, 0.54);
    gift.rotation.y = 0.14;
    yeti.rig.add(gift);
    yeti.gift = gift;
    gift.visible = false;
    yeti.root.visible = false;
    world.yeti = yeti;
    world.snowCatchers.push({ x: yeti.pose.pos.x, z: yeti.pose.pos.z, r: 0.45, y: 0, flat: false, rise: 0.96, active: false, owner: 'yeti' });
    world.yetiCatcher = world.snowCatchers[world.snowCatchers.length - 1];
  }

  /* sleeping drift */
  {
    const mound = buildMound();
    interior.add(mound.root);
    mound.root.position.set(YETI_A.x, groundY(YETI_A.x, YETI_A.z), YETI_A.z);
    mound.root.rotation.y = 0.2;
    world.mound = mound;
  }

  /* juggling orbs */
  {
    const balls = buildJuggleBalls();
    interior.add(balls.group);
    world.balls = balls;
  }

  /* snow sparkles */
  world.particles = new SparklePool(560);
  interior.add(world.particles.points);

  /* the villagers */
  for (let i = 0; i < 8; i++) {
    const gn = buildGnome(i);
    interior.add(gn.root);
    world.gnomes.push(gn);
  }
}

/* ═══════════════════════════ palettes & materials ═══════════════════════════ */
function applyPalette(palIdx) {
  const pal = PALETTES[palIdx % PALETTES.length];
  const tree = world.tree;
  if (tree) {
    tree.bulbColors = pal.lights.map((c) => new THREE.Color(c).multiplyScalar(2.7));
    tree.baubleMats.forEach((m, i) => {
      const c = new THREE.Color(pal.baubles[i % pal.baubles.length]);
      m.color.copy(c);
      m.emissive.copy(c).multiplyScalar(0.28);
      m.emissiveIntensity = 0.55;
    });
    tree.starMat.emissive.set(pal.lights[0]).lerp(new THREE.Color(0xffb233), 0.55);
    tree.starGlow.material.color.set(pal.lights[0]).lerp(new THREE.Color(0xffc65e), 0.45);
    tree.starLight.color.set(tree.starGlow.material.color);
  }
  if (world.aurora) {
    world.aurora.mat.uniforms.uColA.value.set(pal.aurora[0]);
    world.aurora.mat.uniforms.uColB.value.set(pal.aurora[1]);
    world.aurora.mat.uniforms.uColC.value.set(pal.aurora[2]);
  }
  if (world.warmLight) world.warmLight.color.set(pal.warm);
  if (glassMat) glassMat.uniforms.uTint.value.set(pal.glass);
  for (const l of world.lamps) if (l.halo) l.halo.material.color.set(pal.halo);
  world.paletteInfo = pal;
}

/* ═══════════════════════════ house slot shuffling ═══════════════════════════ */
function shuffleHouseSlots(forceChange = true) {
  const houses = world.houses;
  const prev = houses.map((h) => h.prop.slot);
  let arr, tries = 0;
  do {
    arr = shuffle([0, 1, 2, 3, 4]);
    tries++;
  } while (forceChange && tries < 30 && arr.every((v, i) => v === prev[i]));
  houses.forEach((h, i) => { h.prop.slot = arr[i]; });
  // gifts pick a fresh permutation of their anchors too
  const gPrev = world.gifts.map((g) => g.giftSlot);
  let gArr, gTries = 0;
  do {
    gArr = shuffle([0, 1, 2, 3, 4]);
    gTries++;
  } while (world.gifts.length === 5 && gTries < 30 && gArr.every((v, i) => v === gPrev[i]));
  world.gifts.forEach((g, i) => { g.giftSlot = gArr[i % gArr.length]; });
}

function houseTarget(h) {
  const s = HOUSE_SLOTS[h.prop.slot];
  return { x: s.x, z: s.z, yaw: s.yaw + h.prop.yawOff };
}
function giftTarget(g, act) {
  const slots = GIFT_SLOTS[act] || GIFT_SLOTS[0];
  const s = slots[g.giftSlot % slots.length];
  return { x: s.x, z: s.z, yaw: s.yaw };
}

/* tree target while carried by the yeti in act 2 */
function carriedTreeTarget(out) {
  const y = world.yeti;
  const yaw = y.carryYaw !== undefined ? y.carryYaw : YETI_B.yaw;
  const lx = 0.0, lz = 0.17;
  let bob = y.liftBob || 0;
  out.set(
    y.tx + Math.sin(yaw) * lz + Math.cos(yaw) * lx,
    y.baseY + 1.385 + bob,
    y.tz + Math.cos(yaw) * lz - Math.sin(yaw) * lx
  );
  return out;
}

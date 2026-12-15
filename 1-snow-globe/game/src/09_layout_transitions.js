/* ═══════════════════════════ acts, poses, live transforms & the magical rearrangement ═══════════════════════════ */
const L = {
  yetiX: YETI_A.x, yetiZ: YETI_A.z, yetiBaseY: groundY(YETI_A.x, YETI_A.z), yetiYaw: YETI_A.yaw,
  yetiScale: 0, yetiHop: 0,
  treePos: new THREE.Vector3(TREE_HOME.x, groundY(TREE_HOME.x, TREE_HOME.z), TREE_HOME.z),
  treeScale: 1, treeSpin: 0,
  giantScale: 0,
  moundScale: 1,
  actBag: null,
  lastRevealed: -1,
};
const _treeTarget = new THREE.Vector3(), _tmpV = new THREE.Vector3();

/* ─────────────── material / mode switch for an act ─────────────── */
function applyActMaterials(act, palIdx) {
  const A = ACTS[act];
  applyPalette(palIdx);
  sim.palette = palIdx;
  const y = world.yeti;
  y.poseName = A.pose;
  y.gift.visible = (A.pose === 'wave');
  y.neckScarf.visible = A.yeti;
  world.snowman.setHat(A.snowHat);
  world.snowman.rig.visible = !A.giant;
  world.balls.group.visible = A.juggle;
  world.giantSnowman.rig.visible = A.giant;
  if (A.giant) {
    const gp = world.giantSnowman.prop;
    gp.x = A.giantPos.x; gp.z = A.giantPos.z; gp.yaw = A.giantPos.yaw;
    gp.extraYaw = 0; gp.baseY = groundY(gp.x, gp.z);
  }
  if (typeof gnomesSetMode === 'function') gnomesSetMode(A.gnomeMode, false, act);
}

/* ─────────────── snap every actor instantly to an act (initial state / debug) ─────────────── */
function snapProp(p, x, z, yaw) {
  placeProp(p, x, z, yaw, true);
  p.baseY = groundY(x, z) + p.lift;
  resetPropState(p);
}
function snapAct(act, palIdx = sim.palette, { silent = false } = {}) {
  const A = ACTS[act];
  sim.act = act;
  sim.transition = null;

  // Yeti
  const y = world.yeti;
  L.yetiX = A.yetiPos.x; L.yetiZ = A.yetiPos.z; L.yetiBaseY = groundY(A.yetiPos.x, A.yetiPos.z); L.yetiYaw = A.yetiPos.yaw;
  L.yetiScale = A.yeti ? 1 : 0; L.yetiHop = 0;
  y.tx = L.yetiX; y.tz = L.yetiZ; y.baseY = L.yetiBaseY; y.carryYaw = L.yetiYaw;
  y.root.visible = A.yeti;
  y.root.position.set(L.yetiX, L.yetiBaseY, L.yetiZ);
  y.root.rotation.set(0, L.yetiYaw, 0);
  y.root.scale.setScalar(Math.max(0.0001, L.yetiScale));

  // Mound
  L.moundScale = A.yeti ? 0 : 1;
  world.mound.root.visible = !A.yeti;
  world.mound.rig.scale.setScalar(1);

  // Tree
  L.treeScale = 1; L.treeSpin = 0;
  if (A.treeOnGround) L.treePos.set(TREE_HOME.x, groundY(TREE_HOME.x, TREE_HOME.z), TREE_HOME.z);
  else carriedTreeTarget(L.treePos);
  world.tree.root.position.copy(L.treePos);
  world.tree.root.rotation.set(0, 0, 0);
  world.tree.root.scale.setScalar(1);
  world.tree.sway.rotation.set(0, 0, 0);
  if (world.tree) { world.tree.swayX = world.tree.swayZ = world.tree.swayVX = world.tree.swayVZ = 0; }
  if (world.treeCatcher) world.treeCatcher.active = true;

  // Houses
  for (const h of world.houses) {
    const t = houseTarget(h);
    snapProp(h.prop, t.x, t.z, t.yaw);
  }
  // Static props home
  for (const p of world.props) {
    if (p.kind === 'pine' || p.kind === 'lamp' || p.kind === 'sled') {
      snapProp(p, p.home.x, p.home.z, p.home.yaw);
    }
  }
  // Small snowman
  snapProp(world.snowman.prop, A.snowPos.x, A.snowPos.z, A.snowPos.yaw);
  // Reindeer
  snapProp(world.reindeer.prop, A.deer.x, A.deer.z, A.deer.yaw);
  world.reindeer.prop.rig.body.rotation.set(0, 0, 0);
  world.reindeer.prop.rig.body.position.set(0, 0, 0);
  // Giant
  const gp = world.giantSnowman.prop;
  if (A.giant) {
    snapProp(gp, A.giantPos.x, A.giantPos.z, A.giantPos.yaw);
    L.giantScale = A.giantScale;
    gp.rig.visible = true;
    gp.rig.scale.setScalar(L.giantScale);
  } else {
    snapProp(gp, ACTS[4].giantPos.x, ACTS[4].giantPos.z, ACTS[4].giantPos.yaw);
    L.giantScale = 0;
    gp.rig.visible = false;
    gp.rig.scale.setScalar(0.0001);
  }
  // Gifts
  for (const g of world.gifts) {
    const t = giftTarget(g, act);
    snapProp(g, t.x, t.z, t.yaw);
    g.obj.scale.setScalar(1);
  }
  // Balls
  world.balls.amount = A.juggle ? 1 : 0;
  world.balls.group.visible = A.juggle;

  // Palette, hats, gnome mode
  applyActMaterials(act, palIdx);
  // Snap yeti arms & expression immediately
  updateYetiVisual(0.016, true);
  updateTreeVisual(0.016, true);
  updateBallsVisual(0.016, true);
  updateMoundVisual(0.016, true);
  syncDynamicCatchers();
  if (typeof gnomeSnapAll === 'function') gnomeSnapAll(true);
}

/* ─────────────── start the big rearrangement after a strong shake ─────────────── */
function nextWonderAct() {
  const cur = sim.act;
  if (cur === 0) { L.actBag = null; return 1; }
  if (!L.actBag || L.actBag.length === 0) {
    let pool = [1, 2, 3, 4].filter((a) => a !== cur);
    // make sure the first non-scripted wonder isn't a repeat of the very last one
    if (L.lastRevealed && pool.length > 1) {
      pool = pool.filter((a) => a !== L.lastRevealed);
      if (pool.length === 0) pool = [1, 2, 3, 4].filter((a) => a !== cur);
    }
    L.actBag = shuffle(pool);
  }
  return L.actBag.shift();
}

function beginReveal() {
  if (sim.transition) return;
  const fromAct = sim.act;
  const newAct = nextWonderAct();
  L.lastRevealed = newAct;
  const newPal = (sim.palette + 1) % PALETTES.length;
  const A = ACTS[newAct];
  const fromA = ACTS[fromAct];

  // new house & gift arrangement
  shuffleHouseSlots(true);

  const y = world.yeti, tree = world.tree;
  const houseFrom = world.houses.map((h) => ({ x: h.prop.x, z: h.prop.z, yaw: h.prop.yaw }));
  const houseTo = world.houses.map((h) => houseTarget(h));
  const giftFrom = world.gifts.map((g) => ({ x: g.x, z: g.z, yaw: g.yaw }));
  const giftTo = world.gifts.map((g) => giftTarget(g, newAct));

  sim.transition = {
    t: 0, dur: 1.66, swP: 0.22,
    fromAct, toAct: newAct, newPal, switched: false,
    yetiFrom: {
      x: L.yetiX, z: L.yetiZ, baseY: L.yetiBaseY, yaw: L.yetiYaw, scale: L.yetiScale,
      visible: fromA.yeti, treeOnGround: fromA.treeOnGround,
    },
    yetiTo: { x: A.yetiPos.x, z: A.yetiPos.z, baseY: groundY(A.yetiPos.x, A.yetiPos.z), yaw: A.yetiPos.yaw, scale: A.yeti ? 1 : 0 },
    treeFromPos: tree.root.position.clone(),
    treeWasHands: !fromA.treeOnGround,
    treeToHands: !A.treeOnGround,
    treeMoving: (!fromA.treeOnGround) !== (!A.treeOnGround) || (A.treeOnGround && tree.root.position.distanceTo(_tmpV.set(TREE_HOME.x, groundY(TREE_HOME.x, TREE_HOME.z), TREE_HOME.z)) > 0.12) || (!A.treeOnGround),
    houseFrom, houseTo,
    houseLanded: [false, false, false, false, false],
    snowFrom: { x: world.snowman.prop.x, z: world.snowman.prop.z, yaw: world.snowman.prop.yaw },
    snowTo: { ...A.snowPos },
    deerFrom: { x: world.reindeer.prop.x, z: world.reindeer.prop.z, yaw: world.reindeer.prop.yaw },
    deerTo: { ...A.deer },
    giantFrom: L.giantScale,
    giantTo: A.giant ? A.giantScale : 0,
    giantToPos: A.giant ? { ...A.giantPos } : { x: world.giantSnowman.prop.x, z: world.giantSnowman.prop.z, yaw: world.giantSnowman.prop.yaw },
    giantBurst: false,
    giftFrom, giftTo, giftLanded: world.gifts.map(() => false),
    snowBurst: false, deerBurst: false,
    poppedProps: [],
    finished: false,
  };

  sim.charge = 0;
  sim.strongCount++;
  sim.pendingReveal = 0;
  hideHint();

  // opening poofs: everything shivers, snow-dust blooms from the drift and the treetops
  poofBurst(YETI_A.x, groundY(YETI_A.x, YETI_A.z) + 0.42, YETI_A.z, 26, [0xffffff, 0xd9f1ff, 0xffe4ae], 1.15, 0.15);
  for (const h of world.houses) {
    if (h.prop.x === undefined) continue;
    poofBurst(h.prop.x, h.prop.baseY + 0.3, h.prop.z, 6, [0xffffff, 0xffe9c4, 0xcfe8ff], 0.6, 0.1);
  }
  SFX.revealStart(fromAct, newAct);
}

/* ─────────────── sparkle helpers (interior coordinates) ─────────────── */
function poofBurst(x, y, z, count, colors, speed = 0.8, size = 0.14) {
  if (!world.particles) return;
  world.particles.emit(x, y, z, count, { colors, speed, size: size * 1.25, life: 1.0, up: 0.4, spread: 0.055, gravity: -0.5 });
}
function magicRing(x, y, z, count, colors, speed = 0.7, size = 0.12) {
  if (!world.particles) return;
  world.particles.emit(x, y, z, count, { colors, speed, size: size * 1.3, life: 1.15, spread: 0.08, gravity: -0.1, radial: 1 });
}

/* ─────────────── transition step ─────────────── */
function updateTransition(tr, dt) {
  tr.t += dt;
  const p = saturate(tr.t / tr.dur);
  const { swP } = tr;
  const A = ACTS[tr.toAct];
  const pal = PALETTES[tr.newPal];

  if (!tr.switched) {
    const k = easeInOutCubic(saturate(p / swP));
    // wind-up: old tableau dissolves into light
    L.yetiX = tr.yetiFrom.x; L.yetiZ = tr.yetiFrom.z; L.yetiBaseY = tr.yetiFrom.baseY; L.yetiYaw = tr.yetiFrom.yaw;
    L.yetiScale = tr.yetiFrom.scale * (1 - k * 0.97);
    L.giantScale = tr.giantFrom * (1 - k * 0.97);
    L.moundScale = (tr.fromAct === 0 ? 1 : 0) * (1 - k * 0.95);
    world.balls.amount = (tr.fromAct && ACTS[tr.fromAct].juggle ? 1 : 0) * (1 - k);
    L.treeScale = 1 - k * 0.82;
    L.treeSpin = k * 0.5;
    L.treePos.copy(tr.treeFromPos);
    // nervous quiver just before the pop
    const jitter = k * k * 0.04;
    L.treePos.x += Math.sin(sim.time * 42) * jitter;
    L.treePos.z += Math.cos(sim.time * 37) * jitter;
    if (p >= swP) {
      tr.switched = true;
      doActSwitch(tr);
    }
    return;
  }

  const q = saturate((p - swP) / (1 - swP));

  /* ---- the yeti pops back in, sliding to his new spot if he moved ---- */
  const yt = tr.yetiTo;
  const growT = easeOutBack(saturate(q / 0.44), 1.55);
  L.yetiScale = Math.max(0, growT) * (yt.scale > 0 ? 1 : 0);
  if (tr.yetiFrom.visible && tr.yetiFrom.scale > 0.5) {
    const kt = easeInOutCubic(saturate(q / 0.46));
    L.yetiX = lerp(tr.yetiFrom.x, yt.x, kt);
    L.yetiZ = lerp(tr.yetiFrom.z, yt.z, kt);
    L.yetiBaseY = groundY(L.yetiX, L.yetiZ);
    L.yetiHop = Math.sin(Math.PI * saturate(q / 0.5)) * 0.2;
  } else {
    L.yetiX = yt.x; L.yetiZ = yt.z; L.yetiBaseY = yt.baseY; L.yetiHop = 0;
  }
  L.yetiYaw = yt.yaw;

  /* ---- giant snowman swells into being ---- */
  if (tr.giantTo > 0) {
    const kg = saturate((q - 0.16) / 0.46);
    L.giantScale = kg <= 0 ? 0 : Math.max(0, easeOutBack(kg, 1.45)) * tr.giantTo;
    const gp = world.giantSnowman.prop;
    gp.rig.visible = kg > 0.01;
    gp.x = tr.giantToPos.x; gp.z = tr.giantToPos.z; gp.yaw = tr.giantToPos.yaw;
    gp.baseY = groundY(gp.x, gp.z);
    gp.tilt.set(0, 0); gp.tiltVel.set(0, 0); gp.hop = Math.sin(Math.PI * kg) * 0.1;
    gp.extraYaw = (1 - easeOutCubic(saturate((q - 0.1) / 0.56))) * TAU;
    if (kg > 0.05 && !tr.giantBurst) {
      tr.giantBurst = true;
      poofBurst(gp.x, gp.baseY + 0.2, gp.z, 34, [0xffffff, 0xd7efff, 0xffe6b4, pal.halo], 1.1, 0.15);
      SFX.pop(tr.toAct);
    }
  } else {
    L.giantScale = 0;
    world.giantSnowman.rig.visible = false;
  }

  /* ---- juggling orbs sparkle in ---- */
  if (A.juggle) {
    world.balls.group.visible = true;
    world.balls.amount = saturate((q - 0.26) / 0.28);
    if (q > 0.3 && !tr.ballsBurst) {
      tr.ballsBurst = true;
      SFX.chimeCluster();
    }
  } else {
    world.balls.amount = 0;
    world.balls.group.visible = false;
  }

  /* ---- houses hop, twirl & land in their new places ---- */
  for (let i = 0; i < world.houses.length; i++) {
    const prop = world.houses[i].prop;
    const from = tr.houseFrom[i], to = tr.houseTo[i];
    const moved = Math.hypot(to.x - from.x, to.z - from.z) > 0.03 || Math.abs(angleDelta(from.yaw, to.yaw)) > 0.06;
    const delay = 0.03 + i * 0.05 + (i % 2) * 0.025;
    const span = moved ? 0.62 : 0.42;
    const kq = easeInOutCubic(saturate((q - delay) / span));
    if (moved) {
      prop.x = lerp(from.x, to.x, kq);
      prop.z = lerp(from.z, to.z, kq);
      prop.baseY = groundY(prop.x, prop.z);
      prop.yaw = from.yaw;
      const dir = i % 2 === 0 ? 1 : -1;
      prop.extraYaw = angleDelta(from.yaw, to.yaw) * kq + dir * TAU * kq;
      prop.hop = Math.sin(Math.PI * kq) * 0.27;
    } else {
      prop.x = to.x; prop.z = to.z; prop.baseY = groundY(to.x, to.z);
      prop.yaw = to.yaw; prop.extraYaw = 0;
      const kk = saturate((q - delay) / 0.34);
      prop.hop = Math.sin(Math.PI * kk) * 0.055;
    }
    if (q >= 0.985 || kq >= 1) {
      prop.x = to.x; prop.z = to.z; prop.yaw = to.yaw; prop.baseY = groundY(to.x, to.z);
      prop.extraYaw = 0;
      const settle = saturate((q - (delay + span)) / 0.1);
      prop.hop = moved ? Math.sin(Math.PI * settle) * 0.03 * (1 - settle) : 0;
      if (moved && kq > 0.55 && !tr.houseLanded[i]) {
        tr.houseLanded[i] = true;
        poofBurst(to.x, prop.baseY + 0.08, to.z, 12, [0xffffff, 0xe2f2ff, pal.halo], 0.65, 0.11);
      }
    }
  }

  /* ---- little snowman hops to its new spot ---- */
  {
    const prop = world.snowman.prop;
    const from = tr.snowFrom, to = tr.snowTo;
    const moved = Math.hypot(to.x - from.x, to.z - from.z) > 0.03;
    const kq = easeInOutCubic(saturate((q - 0.08) / 0.56));
    if (moved) {
      prop.x = lerp(from.x, to.x, kq); prop.z = lerp(from.z, to.z, kq);
      prop.baseY = groundY(prop.x, prop.z);
      prop.yaw = from.yaw;
      prop.extraYaw = angleDelta(from.yaw, to.yaw) * kq + TAU * kq;
      prop.hop = Math.sin(Math.PI * kq) * 0.19;
    } else {
      prop.x = to.x; prop.z = to.z; prop.yaw = to.yaw; prop.extraYaw = 0; prop.baseY = groundY(to.x, to.z);
      const kk = saturate((q - 0.08) / 0.34);
      prop.hop = Math.sin(Math.PI * kk) * 0.06;
    }
    if (kq >= 1) {
      prop.x = to.x; prop.z = to.z; prop.yaw = to.yaw; prop.extraYaw = 0; prop.baseY = groundY(to.x, to.z); prop.hop = 0;
      if (moved && !tr.snowBurst) {
        tr.snowBurst = true;
        poofBurst(to.x, prop.baseY + 0.08, to.z, 12, [0xffffff, 0xd9f0ff, pal.halo], 0.6, 0.1);
      }
    }
  }

  /* ---- reindeer canters to its new mark ---- */
  {
    const rig = world.reindeer.rig, prop = world.reindeer.prop;
    const from = tr.deerFrom, to = tr.deerTo;
    const moved = Math.hypot(to.x - from.x, to.z - from.z) > 0.03;
    const kq = easeInOutCubic(saturate((q - 0.1) / 0.56));
    if (moved) {
      prop.x = lerp(from.x, to.x, kq); prop.z = lerp(from.z, to.z, kq);
      prop.baseY = groundY(prop.x, prop.z);
      prop.yaw = from.yaw;
      prop.extraYaw = angleDelta(from.yaw, to.yaw) * kq;
      prop.hop = Math.abs(Math.sin(kq * Math.PI * 2)) * 0.08 + Math.sin(Math.PI * kq) * 0.05;
    } else {
      prop.x = to.x; prop.z = to.z; prop.yaw = to.yaw; prop.extraYaw = 0; prop.baseY = groundY(to.x, to.z);
      prop.hop = Math.sin(Math.PI * saturate((q - 0.08) / 0.3)) * 0.06;
    }
    if (kq >= 1) { prop.x = to.x; prop.z = to.z; prop.yaw = to.yaw; prop.extraYaw = 0; prop.baseY = groundY(to.x, to.z); prop.hop = 0; }
  }

  /* ---- gifts hop & twirl to fresh nooks ---- */
  for (let i = 0; i < world.gifts.length; i++) {
    const g = world.gifts[i];
    const from = tr.giftFrom[i], to = tr.giftTo[i];
    const moved = Math.hypot(to.x - from.x, to.z - from.z) > 0.02;
    const delay = 0.12 + i * 0.035;
    const kq = easeInOutCubic(saturate((q - delay) / 0.5));
    if (moved) {
      g.x = lerp(from.x, to.x, kq); g.z = lerp(from.z, to.z, kq); g.baseY = groundY(g.x, g.z);
      g.yaw = from.yaw; g.extraYaw = angleDelta(from.yaw, to.yaw) * kq + (i % 2 ? -1 : 1) * TAU * kq;
      g.hop = Math.sin(Math.PI * kq) * 0.16;
    } else {
      g.x = to.x; g.z = to.z; g.yaw = to.yaw; g.baseY = groundY(to.x, to.z); g.extraYaw = 0;
      g.hop = Math.sin(Math.PI * saturate((q - delay) / 0.3)) * 0.035;
    }
    if (kq >= 1) {
      g.x = to.x; g.z = to.z; g.yaw = to.yaw; g.extraYaw = 0; g.baseY = groundY(to.x, to.z); g.hop = 0;
      if (moved && !tr.giftLanded[i]) {
        tr.giftLanded[i] = true;
        poofBurst(to.x, g.baseY + 0.06, to.z, 5, [0xffffff, 0xffe9b8, pal.halo], 0.45, 0.075);
      }
    }
  }

  if (p >= 1 && !tr.finished) {
    tr.finished = true;
    finishTransition(tr);
  }
}

/* called at the exact moment the old tableau vanishes and the new one begins to appear */
function doActSwitch(tr) {
  const A = ACTS[tr.toAct];
  const pal = PALETTES[tr.newPal];
  const prevAct = sim.act;
  sim.act = tr.toAct;

  // Yeti / tree target bookkeeping
  const y = world.yeti;
  y.poseName = A.pose;
  y.gift.visible = (A.pose === 'wave');
  y.neckScarf.visible = A.yeti;
  y.carryYaw = A.yetiPos.yaw;

  // reset static props & any toppled props; note which ones were knocked down for a puff of snow
  for (const p of world.props) {
    if (['pine', 'lamp', 'sled'].includes(p.kind)) {
      const wasDown = p.state !== 'up';
      if (wasDown) {
        poofBurst(p.x, p.baseY + 0.08, p.z, 8, [0xffffff, 0xe5f3ff], 0.55, 0.09);
      }
      p.tilt.set(0, 0); p.tiltVel.set(0, 0); p.state = 'up'; p.extraYaw = 0; p.hop = 0;
    } else if (p.kind === 'gift' || p.kind === 'snowman' || p.kind === 'reindeer' || p.kind === 'giant' || p.kind === 'house') {
      p.tilt.set(0, 0); p.tiltVel.set(0, 0); p.state = 'up';
    }
  }
  if (world.reindeer) {
    world.reindeer.rig.body.rotation.set(0, 0, 0);
    world.reindeer.rig.body.position.set(0, 0, 0);
    world.reindeer.rig.root.rotation.x = 0;
  }

  applyActMaterials(tr.toAct, tr.newPal);

  // big arrival burst around the yeti's spot and a shimmer around the tree
  const yb = groundY(A.yetiPos.x, A.yetiPos.z);
  poofBurst(A.yetiPos.x, yb + 0.4, A.yetiPos.z, 58, [0xffffff, 0xdff3ff, 0xffe6b2, pal.aurora[0], pal.aurora[1]], 1.6, 0.18);
  magicRing(TREE_HOME.x, groundY(TREE_HOME.x, TREE_HOME.z) + 0.45, TREE_HOME.z, 36, [pal.aurora[0], pal.aurora[1], pal.lights[0], 0xffffff], 0.95, 0.14);
  magicRing(0, 0.25, 0, 30, [0xffffff, pal.halo, pal.aurora[1]], 1.8, 0.14);
  magicRing(0.0, -0.8, 0.65, 24, [0xffffff, 0xffe9b8, pal.halo, pal.lights[1]], 0.75, 0.13);

  // gnome village celebrates the new wonder
  if (typeof gnomesSetMode === 'function') gnomesSetMode(A.gnomeMode, false, tr.toAct);
  if (typeof gnomesSnapToSpots === 'function') gnomesSnapToSpots();

  SFX.revealSwitch(tr.toAct, prevAct, pal);
}

function finishTransition(tr) {
  // pin every actor to its final mark
  L.treeScale = 1; L.treeSpin = 0;
  for (let i = 0; i < world.houses.length; i++) {
    const p = world.houses[i].prop; const to = tr.houseTo[i];
    p.x = to.x; p.z = to.z; p.yaw = to.yaw; p.baseY = groundY(to.x, to.z); p.extraYaw = 0; p.hop = 0;
  }
  const sp = world.snowman.prop; sp.x = tr.snowTo.x; sp.z = tr.snowTo.z; sp.yaw = tr.snowTo.yaw; sp.baseY = groundY(sp.x, sp.z); sp.extraYaw = 0; sp.hop = 0;
  const dp = world.reindeer.prop; dp.x = tr.deerTo.x; dp.z = tr.deerTo.z; dp.yaw = tr.deerTo.yaw; dp.baseY = groundY(dp.x, dp.z); dp.extraYaw = 0; dp.hop = 0;
  if (tr.giantTo > 0) {
    const gp = world.giantSnowman.prop; gp.x = tr.giantToPos.x; gp.z = tr.giantToPos.z; gp.yaw = tr.giantToPos.yaw; gp.baseY = groundY(gp.x, gp.z); gp.extraYaw = 0; gp.hop = 0;
    L.giantScale = tr.giantTo;
  }
  world.balls.amount = ACTS[tr.toAct].juggle ? 1 : 0;
  L.yetiX = tr.yetiTo.x; L.yetiZ = tr.yetiTo.z; L.yetiBaseY = tr.yetiTo.baseY; L.yetiYaw = tr.yetiTo.yaw; L.yetiHop = 0;
  L.yetiScale = ACTS[tr.toAct].yeti ? 1 : 0;
  const pal = PALETTES[tr.newPal];
  magicRing(tr.yetiTo.x, tr.yetiTo.baseY + 0.5, tr.yetiTo.z, 26, [0xffffff, pal.aurora[0], pal.halo], 0.8, 0.14);
  SFX.revealEnd(tr.toAct);
  if (typeof onRevealFinished === 'function') onRevealFinished(tr.toAct);
  sim.transition = null;
}

/* ═══════════════════════════ per-frame actor visuals ═══════════════════════════ */
const _poseL = new THREE.Vector3(), _poseR = new THREE.Vector3();
const _yetiExprTarget = { eyeOpen: 1, mouthOpen: 1, browY: 0, browAng: 0, headX: 0, headY: 0, headZ: 0 };

function computeYetiPose(poseName, t, outL, outR, expr) {
  expr.eyeOpen = 1; expr.mouthOpen = 1; expr.browY = 0; expr.browAng = 0; expr.headX = 0; expr.headY = 0; expr.headZ = 0;
  switch (poseName) {
    case 'wave': {
      // left arm cradles the big present in front of his tummy, right arm waves hello
      outL.set(-1.40 + Math.sin(t * 1.9) * 0.025, 0.20, -0.45 + Math.sin(t * 2.2) * 0.02);
      outR.set(-0.18, 0.10, -2.52 + Math.sin(t * 7.4) * 0.27);
      expr.eyeOpen = 0.24; expr.mouthOpen = 1.3; expr.browY = 0.022; expr.browAng = -0.06;
      expr.headY = Math.sin(t * 1.5) * 0.11; expr.headX = 0.025 + Math.sin(t * 1.8) * 0.025; expr.headZ = Math.sin(t * 1.1) * 0.05;
      break;
    }
    case 'lift': {
      const b = Math.sin(t * 2.5) * 0.045;
      outL.set(-0.30, 0.02, 2.86 + b);
      outR.set(-0.30, -0.02, -2.86 - b);
      expr.eyeOpen = 0.24; expr.mouthOpen = 1.2; expr.browY = 0.024; expr.browAng = -0.05;
      expr.headX = -0.15; expr.headY = Math.sin(t * 1.25) * 0.07; expr.headZ = 0.035 * Math.sin(t * 1.25);
      break;
    }
    case 'juggle': {
      const T = t * 3.05;
      const s = Math.sin(T), c = Math.cos(T);
      outL.set(-1.18 + 0.24 * s, 0.06 * s, 1.12 + 0.4 * c);
      outR.set(-1.18 - 0.24 * s, -0.06 * s, -1.12 + 0.4 * c);
      expr.eyeOpen = 1.16; expr.mouthOpen = 1.12; expr.browY = 0.02; expr.browAng = 0.02;
      expr.headY = Math.sin(T) * 0.17; expr.headX = -0.12 + 0.06 * Math.cos(T * 2); expr.headZ = Math.sin(T) * 0.04;
      break;
    }
    case 'proud': {
      // delighted applause for the giant snowman
      const clap = 0.5 + 0.5 * Math.sin(t * 8.2);
      outL.set(-1.12 + 0.05 * clap, 0.22, -0.14 - 0.42 * clap);
      outR.set(-1.12 + 0.05 * clap, -0.22, 0.14 + 0.42 * clap);
      expr.eyeOpen = 0.24; expr.mouthOpen = 1.4; expr.browY = 0.028; expr.browAng = -0.06;
      expr.headX = 0.02 + 0.04 * clap; expr.headY = Math.sin(t * 2.4) * 0.1; expr.headZ = Math.sin(t * 4.1) * 0.05;
      break;
    }
    default: {
      outL.set(-0.08, 0, 0.36); outR.set(-0.08, 0, -0.36);
    }
  }
}

function updateYetiVisual(dt, snap = false) {
  const y = world.yeti;
  if (!y) return;
  const visible = L.yetiScale > 0.004;
  y.root.visible = visible;
  y.root.position.set(L.yetiX, L.yetiBaseY + L.yetiHop, L.yetiZ);
  y.root.rotation.set(0, L.yetiYaw, 0);
  y.root.scale.setScalar(Math.max(0.0001, L.yetiScale));
  y.tx = L.yetiX; y.tz = L.yetiZ; y.baseY = L.yetiBaseY; y.carryYaw = L.yetiYaw;

  const t = sim.time;
  const poseName = y.poseName || 'sleep';
  computeYetiPose(poseName, t, _poseL, _poseR, _yetiExprTarget);
  y.liftBob = poseName === 'lift' ? 0.008 + Math.sin(t * 2.5) * 0.028 : 0;

  const lam = snap ? 1000 : 9.5;
  for (const key of ['L', 'R']) {
    const target = key === 'L' ? _poseL : _poseR;
    const arm = y.arms[key];
    arm.rotation.x = damp(arm.rotation.x, target.x, lam, dt);
    arm.rotation.y = damp(arm.rotation.y, target.y, lam, dt);
    arm.rotation.z = damp(arm.rotation.z, target.z, lam, dt);
  }
  // expression
  const e = y.expr;
  e.eyeOpen = damp(e.eyeOpen, _yetiExprTarget.eyeOpen, snap ? 1000 : 7.5, dt);
  e.mouthOpen = damp(e.mouthOpen, _yetiExprTarget.mouthOpen, snap ? 1000 : 7.5, dt);
  e.browY = damp(e.browY, _yetiExprTarget.browY, snap ? 1000 : 7.5, dt);
  e.browAng = damp(e.browAng, _yetiExprTarget.browAng, snap ? 1000 : 7.5, dt);
  for (const key of ['L', 'R']) {
    const eye = y.eyes[key];
    eye.group.scale.y = e.eyeOpen;
    // keep eyes round when wide; hide the little catchlight when eyes are squeezed shut
    eye.glint.visible = e.eyeOpen > 0.55;
  }
  for (const key of ['L', 'R']) {
    const s = key === 'L' ? 1 : -1;
    const b = y.brows[key];
    b.position.y = 0.135 + e.browY;
    b.rotation.z = Math.PI / 2 + s * (0.2 + e.browAng);
  }
  y.mouth.scale.y = 0.04 * (0.45 + e.mouthOpen * 0.85);
  y.tongue.scale.y = 0.018 * (0.5 + e.mouthOpen * 0.6);
  y.mouthG.position.y = -0.128 - (e.mouthOpen - 1) * 0.012;
  y.head.rotation.x = damp(y.head.rotation.x, _yetiExprTarget.headX, snap ? 1000 : 6, dt);
  y.head.rotation.y = damp(y.head.rotation.y, _yetiExprTarget.headY, snap ? 1000 : 6, dt);
  y.head.rotation.z = damp(y.head.rotation.z, _yetiExprTarget.headZ, snap ? 1000 : 6, dt);
  // soft breathing & idle bounce
  const br = Math.sin(t * 2.05);
  y.rig.position.y = br * 0.012;
  y.rig.rotation.z = Math.sin(t * 1.4) * 0.011;
  y.rig.rotation.x = poseName === 'juggle' ? Math.sin(t * 3.05 * 2) * 0.012 : 0;
  // belly & chest jiggle subtly
  const squash = 1 + Math.sin(t * 2.05 + 0.6) * 0.012;
  y.chest.scale.set(0.455, 0.42 * squash, 0.38);
}

function updateTreeVisual(dt, snap = false) {
  const tree = world.tree, tr = sim.transition;
  if (!tree) return;
  const t = sim.time;

  if (tr) {
    if (!tr.switched) {
      // handled in updateTransition (shrinks)
    } else {
      const p = saturate(tr.t / tr.dur);
      const q = saturate((p - tr.swP) / (1 - tr.swP));
      // where does the tree belong now?
      if (ACTS[tr.toAct].treeOnGround) _treeTarget.set(TREE_HOME.x, groundY(TREE_HOME.x, TREE_HOME.z), TREE_HOME.z);
      else carriedTreeTarget(_treeTarget);
      if (tr.treeMoving) {
        const kt = easeInOutCubic(saturate(q / 0.64));
        L.treePos.lerpVectors(tr.treeFromPos, _treeTarget, kt);
        L.treePos.y += Math.sin(Math.PI * kt) * 0.34;
        L.treeScale = Math.max(0.08, easeOutBack(saturate(q / 0.38), 1.3));
        L.treeSpin = (1 - kt) * (Math.PI * 2);
        if (q >= 0.64) {
          L.treePos.copy(_treeTarget); L.treeScale = 1; L.treeSpin = 0;
          if (!tr.treeLanded) {
            tr.treeLanded = true;
            const pal = PALETTES[tr.newPal];
            poofBurst(L.treePos.x, L.treePos.y + 0.2, L.treePos.z, 18, [0xffffff, pal.halo, pal.aurora[0]], 0.8, 0.12);
            SFX.treeWhoosh();
          }
        }
      } else {
        const kb = easeOutBack(saturate(q / 0.36), 1.6);
        L.treePos.copy(_treeTarget);
        L.treeScale = Math.max(0.05, kb);
        L.treeSpin = 0;
      }
    }
  } else if (!ACTS[sim.act].treeOnGround) {
    carriedTreeTarget(_treeTarget);
    L.treePos.lerp(_treeTarget, 1 - Math.exp(-22 * dt));
    L.treeScale = 1; L.treeSpin = 0;
  }

  tree.root.position.copy(L.treePos);
  tree.root.rotation.set(0, L.treeSpin, 0);
  tree.root.scale.setScalar(L.treeScale);

  // sway from shaking physics + calm living sway
  const idleSway = Math.sin(t * 0.7) * 0.006;
  tree.sway.rotation.z = tree.swayZ + idleSway;
  tree.sway.rotation.x = tree.swayX + Math.sin(t * 0.55 + 1.2) * 0.005;

  // star
  tree.star.rotation.y = t * 0.95;
  tree.starSpark.material.rotation = t * 0.35;
  const pulse = 0.9 + 0.1 * Math.sin(t * 2.6) + sim.charge * 0.25 + sim.power * 0.2;
  tree.starGlow.scale.setScalar((0.74 + sim.charge * 0.3 + sim.power * 0.15) * pulse);
  tree.starGlow.material.opacity = saturate(0.75 + sim.charge * 0.25 + sim.power * 0.15);
  tree.starMat.emissiveIntensity = 2.1 + sim.charge * 2.6 + sim.power * 0.8 + 0.25 * Math.sin(t * 3.1);
  tree.star.scale.setScalar(1 + sim.charge * 0.12 + 0.03 * Math.sin(t * 3.1));
  tree.starLight.intensity = 0.8 + sim.charge * 1.2;

  // bulbs twinkle in palette colours
  if (tree.bulbColors) {
    for (let i = 0; i < tree.bulbMats.length; i++) {
      const tw = 0.82 + 0.22 * Math.sin(t * 2.5 + i * 1.9) + sim.charge * 0.2 + sim.power * 0.12;
      tree.bulbMats[i].color.copy(tree.bulbColors[i]).multiplyScalar(tw);
    }
  }
  // baubles gently breathe
  tree.baubleMats.forEach((m, i) => { m.emissiveIntensity = 0.5 + 0.2 * Math.sin(t * 1.8 + i); });
}

let _ballSparkTimer = 0;
function updateBallsVisual(dt, snap = false) {
  const balls = world.balls;
  if (!balls) return;
  const A = ACTS[sim.act];
  if (!A.juggle && !(sim.transition && sim.transition.toAct === 3 && sim.transition.switched)) {
    if (balls.amount <= 0.01) balls.group.visible = false;
  }
  if (balls.amount <= 0.005) { for (const it of balls.items) it.orb.scale.setScalar(0.0001); return; }
  balls.group.visible = true;
  const t = sim.time;
  const T = t * 3.05;
  const yaw = L.yetiYaw;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const pal = PALETTES[sim.palette];
  let spark = false;
  for (let i = 0; i < 3; i++) {
    const it = balls.items[i];
    const ph = T + i * (TAU / 3);
    const lx = Math.sin(ph) * 0.54;
    const ly = 1.72 + Math.abs(Math.cos(ph)) * 0.48;
    const lz = 0.40 + Math.cos(ph * 2) * 0.07;
    it.orb.position.set(
      L.yetiX + lx * cy + lz * sy,
      L.yetiBaseY + ly,
      L.yetiZ - lx * sy + lz * cy
    );
    const pop = easeOutBack(saturate(balls.amount * 1.45 - i * 0.16), 1.6);
    it.orb.scale.setScalar(Math.max(0.0001, pop));
    it.ring.rotation.z = t * 2.1 + i * 1.3;
    it.ring.rotation.y = i * 1.1 + t * 0.7;
    it.outerMat.emissiveIntensity = 0.75 + 0.35 * Math.sin(t * 5 + i * 2.1);
    it.halo.material.opacity = 0.45 + 0.15 * Math.sin(t * 4.2 + i);
    if (balls.amount > 0.95 && ly > 2.12) spark = true;
  }
  _ballSparkTimer -= dt;
  if (spark && _ballSparkTimer <= 0 && !snap) {
    _ballSparkTimer = 0.09;
    const it = balls.items[Math.floor(Math.random() * 3)];
    world.particles.emit(it.orb.position.x, it.orb.position.y, it.orb.position.z, 2, { colors: [it.color, 0xffffff, pal.aurora[0]], speed: 0.25, size: 0.09, life: 0.55, up: 0.1, spread: 0.05, gravity: -0.25 });
  }
}

function updateMoundVisual(dt, snap = false) {
  const m = world.mound;
  if (!m) return;
  const t = sim.time;
  const vis = L.moundScale > 0.012;
  m.root.visible = vis;
  if (!vis) return;
  const breath = Math.sin(t * 1.85);
  const cycle = (t % 4.4) / 4.4;
  let bubbleScale = 0;
  if (cycle < 0.86) bubbleScale = smoothstep(0, 0.15, cycle / 0.86) * (0.25 + 0.95 * (cycle / 0.86));
  else bubbleScale = 0;
  m.bubble.scale.setScalar(Math.max(0.0001, bubbleScale));
  m.bubble.visible = bubbleScale > 0.04;
  m.bubble.position.set(0.07, 0.56 + breath * 0.02 + bubbleScale * 0.05, 0.18 + bubbleScale * 0.04);
  m.rig.scale.set(1 + breath * 0.018, 1 + breath * 0.03, 1 + breath * 0.018);
  m.rig.scale.multiplyScalar(L.moundScale);
  // nervous rumble as the globe gets shaken
  const rumble = sim.power * sim.power;
  m.rig.rotation.z = Math.sin(t * 46) * 0.035 * rumble + Math.sin(t * 1.1) * 0.008;
  m.rig.rotation.x = Math.cos(t * 39) * 0.022 * rumble;
  // floating Zzz puffs
  for (let i = 0; i < 3; i++) {
    const zc = (cycle * 1.25 + i * 0.24) % 1;
    const sp = m.zPuffs[i];
    sp.position.set(0.34 + zc * 0.38 + Math.sin(zc * 8 + i) * 0.03, 0.58 + zc * 0.42, 0.06);
    sp.material.opacity = Math.sin(Math.PI * zc) * 0.5 * (0.6 + 0.4 * Math.sin(t * 2 + i));
    sp.scale.setScalar(0.07 + zc * 0.1 + i * 0.015);
  }
}

function syncDynamicCatchers() {
  const t = sim.time;
  if (!world.snowCatchers) return;
  for (const c of world.snowCatchers) {
    if (c.owner === 'house') {
      const h = world.houses.find((hh) => hh.prop.catcher === c);
      if (h) { c.x = h.prop.x; c.z = h.prop.z; c.y = groundY(h.prop.x, h.prop.z) + c.height; c.active = true; }
    } else if (c.owner === 'snowman') {
      const p = world.snowman.prop;
      c.x = p.x; c.z = p.z; c.y = p.baseY + 0.34; c.active = p.state === 'up' && !ACTS[sim.act].giant;
    } else if (c.owner === 'tree') {
      c.x = L.treePos.x; c.z = L.treePos.z;
      c.y = L.treePos.y + 0.30 * L.treeScale;
      c.r = 0.41 * L.treeScale; c.rise = 1.1 * L.treeScale;
      c.active = L.treeScale > 0.45;
    } else if (c.owner === 'yeti') {
      const on = L.yetiScale > 0.35;
      c.active = on;
      if (on) {
        c.x = L.yetiX; c.z = L.yetiZ; c.y = L.yetiBaseY + 0.34 * L.yetiScale;
        c.r = 0.43 * L.yetiScale; c.rise = 0.95 * L.yetiScale;
      }
    } else if (c.owner === 'giant') {
      const gp = world.giantSnowman.prop;
      const gs = L.giantScale;
      c.active = gs > 0.4;
      if (c.active) {
        c.x = gp.x; c.z = gp.z; c.y = gp.baseY + 0.26 * gs; c.r = 0.21 * gs; c.rise = 0.52 * gs;
      }
    }
  }
}

function updateLayout(dt) {
  const tr = sim.transition;
  if (tr) updateTransition(tr, dt);
  else updateActorsIdle(dt);
  // giant snowman scale follows L.giantScale
  if (world.giantSnowman) {
    const gp = world.giantSnowman.prop;
    const gs = L.giantScale;
    gp.rig.scale.setScalar(Math.max(0.0001, gs));
    gp.rig.visible = gs > 0.012;
    if (gs > 0.012) applyPropTransform(gp);
  }
  updateYetiVisual(dt);
  updateTreeVisual(dt);
  updateBallsVisual(dt);
  updateMoundVisual(dt);
  syncDynamicCatchers();
}

function updateActorsIdle(dt) {
  const A = ACTS[sim.act];
  // ensure stable resting values (transitions already pin them)
  L.yetiHop = damp(L.yetiHop, 0, 14, dt);
  if (A.yeti) { L.yetiScale = damp(L.yetiScale, 1, 18, dt); }
  if (A.giant) L.giantScale = damp(L.giantScale, A.giantScale, 14, dt);
  else L.giantScale = 0;
  L.moundScale = A.yeti ? 0 : 1;
}

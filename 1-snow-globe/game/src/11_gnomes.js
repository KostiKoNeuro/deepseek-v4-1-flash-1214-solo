/* ═══════════════════════════ gnome villagers: strolling, panicking, celebrating ═══════════════════════════ */
const GN = {
  mode: 'wander',
  orbitX: YETI_B.x, orbitZ: YETI_B.z, orbitR: 0.59,
  lastSqueak: -10,
  lastPanic: -10,
};

const WANDER_START = [
  [-0.15, 0.48], [0.06, 0.62], [-0.44, 0.26], [0.42, 0.66],
  [-0.24, 0.78], [0.46, 0.84], [-0.50, 0.32], [-0.10, 0.98],
];
const FORM_SPOTS = {
  cheer: [[-0.28, 0.42], [-0.08, 0.55], [-0.16, 0.72], [-0.38, 0.28], [-0.52, 0.20], [0.04, 0.64], [0.44, 0.64], [-0.26, 0.88]],
  watch: [[-0.28, 0.42], [-0.08, 0.55], [-0.16, 0.72], [-0.38, 0.28], [-0.52, 0.20], [0.04, 0.64], [0.44, 0.64], [-0.26, 0.88]],
  fete: [[-0.28, 0.52], [-0.44, 0.42], [-0.30, 0.34], [-0.48, 0.28], [-0.36, 0.72], [0.36, 0.56], [0.48, 0.72], [0.42, 0.86]],
};

let _obstacles = [];
function collectObstacles() {
  const obs = [];
  for (const h of world.houses) {
    const p = h.prop;
    obs.push({ x: p.x, z: p.z, r: 0.245 });
  }
  for (const p of world.props) {
    if (p.kind === 'pine') obs.push({ x: p.home.x, z: p.home.z, r: 0.105 });
    else if (p.kind === 'lamp') obs.push({ x: p.home.x, z: p.home.z, r: 0.055 });
    else if (p.kind === 'sled') obs.push({ x: p.home.x, z: p.home.z, r: 0.14 });
  }
  // snowman / giant (they swap in act 4)
  if (ACTS[sim.act] && ACTS[sim.act].giant) {
    const gp = world.giantSnowman.prop;
    obs.push({ x: gp.x, z: gp.z, r: 0.30 * (L.giantScale / 1.75 || 1) });
  } else {
    const sp = world.snowman.prop;
    obs.push({ x: sp.x, z: sp.z, r: 0.16 });
  }
  const dp = world.reindeer.prop;
  obs.push({ x: dp.x, z: dp.z, r: 0.165 });
  if (L.yetiScale > 0.35) obs.push({ x: L.yetiX, z: L.yetiZ, r: 0.47 });
  if (L.moundScale > 0.4) obs.push({ x: YETI_A.x, z: YETI_A.z, r: 0.42 });
  if (L.treePos.y < -0.55 && L.treeScale > 0.4) obs.push({ x: L.treePos.x, z: L.treePos.z, r: 0.43 });
  return obs;
}
function isFree(x, z, extra = 0) {
  const lim = 1.035 - extra;
  if (x * x + z * z > lim * lim) return false;
  for (let i = 0; i < _obstacles.length; i++) {
    const o = _obstacles[i];
    const dx = x - o.x, dz = z - o.z;
    const rr2 = o.r + 0.07 + extra;
    if (dx * dx + dz * dz < rr2 * rr2) return false;
  }
  return true;
}
function resolveSpot(x, z) {
  if (isFree(x, z, 0)) return { x, z };
  for (let ring = 1; ring <= 7; ring++) {
    const rad = ring * 0.075;
    let best = null, bestD = 1e9;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + ring * 0.37;
      const px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
      if (isFree(px, pz, 0) && rad < bestD) { best = { x: px, z: pz }; bestD = rad; }
    }
    if (best) return best;
  }
  return { x: 0.02, z: 0.55 };
}
function randomFreeSpot(cx = 0, cz = 0.4, minR = 0.15, maxR = 0.95, avoid = null, minAvoid = 0.22) {
  for (let k = 0; k < 18; k++) {
    const a = Math.random() * TAU, rad = Math.sqrt(Math.random()) * maxR;
    const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad;
    if (!isFree(x, z, 0)) continue;
    if (avoid && Math.hypot(x - avoid.x, z - avoid.z) < minAvoid) continue;
    return { x, z };
  }
  // widen the search to anywhere in the globe
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * TAU, rad = Math.sqrt(Math.random()) * 1.02;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (isFree(x, z, 0) && (!avoid || Math.hypot(x - avoid.x, z - avoid.z) > minAvoid)) return { x, z };
  }
  return null;
}

function gnomeAnchorForMode(mode) {
  if (mode === 'fete') {
    const gp = world.giantSnowman.prop;
    return { x: gp.x, z: gp.z };
  }
  return { x: L.yetiX, z: L.yetiZ };
}

function gnomesSetMode(mode, snap, act) {
  GN.mode = mode;
  _obstacles = collectObstacles();
  for (const g of world.gnomes) {
    g.atSpot = false; g.walking = false; g.gatherT = 0; g.orbitJoin = false; g.orbiting = false;
    if (mode === 'wander') {
      g.timer = 0.3 + Math.random() * 1.5;
      g.cheerTarget = 0;
    } else if (mode === 'orbit') {
      g.orbitAngle = (g.index / 8) * TAU + 0.42;
      g.orbitJoin = true;
      g.joinT = 0;
      g.cheerTarget = 1;
    } else {
      const list = FORM_SPOTS[mode] || FORM_SPOTS.cheer;
      const sp = resolveSpot(list[g.index % list.length][0], list[g.index % list.length][1]);
      g.spot.set(sp.x, sp.z);
      g.cheerTarget = mode === 'watch' ? 0.62 : 1;
    }
  }
  if (typeof SMOKE !== 'undefined' && false) { /* reserved */ }
}

function gnomeSnapAll(initial = false) {
  _obstacles = collectObstacles();
  for (const g of world.gnomes) {
    g.panic = 0; g.panicTarget = 0; g.tumbleAng = 0; g.downTimer = 0; g.recover = false;
    g.hopY = 0; g.hopVel = 0; g.speedCur = 0; g.walkAmt = 0; g.walkPhase = g.index * 1.3;
    if (GN.mode === 'wander') {
      const sp = resolveSpot(WANDER_START[g.index % 8][0], WANDER_START[g.index % 8][1]);
      g.x = sp.x; g.z = sp.z;
      g.yaw = g.targetYaw = Math.random() * TAU;
      g.timer = 0.4 + Math.random() * 1.8; g.walking = false; g.cheer = 0; g.cheerAmt = 0;
    } else if (GN.mode === 'orbit') {
      g.orbitAngle = (g.index / 8) * TAU + 0.42;
      g.x = GN.orbitX + Math.cos(g.orbitAngle) * GN.orbitR;
      g.z = GN.orbitZ + Math.sin(g.orbitAngle) * GN.orbitR;
      g.yaw = g.targetYaw = -g.orbitAngle;
      g.orbitJoin = false; g.orbiting = true; g.cheer = 1; g.cheerAmt = 1;
    } else {
      g.x = g.spot.x; g.z = g.spot.y;
      const an = gnomeAnchorForMode(GN.mode);
      if (GN.mode === 'cheer' || GN.mode === 'fete') {
        const dx = an.x - g.x, dz = an.z - g.z, l = Math.hypot(dx, dz) || 1;
        g.yaw = g.targetYaw = Math.atan2((dx / l) * 0.42, (dz / l) * 0.42 + 0.95);
      } else {
        g.yaw = g.targetYaw = Math.atan2(an.x - g.x, an.z - g.z);
      }
      g.atSpot = true; g.cheer = g.cheerTarget = GN.mode === 'watch' ? 0.62 : 1; g.cheerAmt = g.cheer;
    }
    gnomeApplyVisual(g, 0.016, true);
  }
}

// At the magical switch of a wonder, the villagers hop straight into their new formation,
// as if the swirl of snow had carried them there.
function gnomesSnapToSpots() {
  _obstacles = collectObstacles();
  for (const g of world.gnomes) {
    g.panic = 0; g.panicTarget = 0; g.downTimer = 0; g.recover = false; g.tumbleAng = 0;
    g.hopY = 0; g.hopVel = 0.9 + Math.random() * 0.5; g.speedCur = 0; g.walkAmt = 0; g.gatherT = 0; g.joinT = 0;
    if (GN.mode === 'orbit') {
      g.orbitAngle = (g.index / 8) * TAU + 0.42;
      g.x = GN.orbitX + Math.cos(g.orbitAngle) * GN.orbitR;
      g.z = GN.orbitZ + Math.sin(g.orbitAngle) * GN.orbitR;
      g.yaw = g.targetYaw = -g.orbitAngle;
      g.orbitJoin = false; g.orbiting = true; g.atSpot = false;
      g.cheer = g.cheerTarget = 1;
    } else if (GN.mode === 'cheer' || GN.mode === 'watch' || GN.mode === 'fete') {
      g.x = g.spot.x; g.z = g.spot.y;
      const an = gnomeAnchorForMode(GN.mode);
      if (GN.mode === 'cheer' || GN.mode === 'fete') {
        const dx = an.x - g.x, dz = an.z - g.z, l = Math.hypot(dx, dz) || 1;
        g.yaw = g.targetYaw = Math.atan2((dx / l) * 0.42, (dz / l) * 0.42 + 0.95);
      } else {
        g.yaw = g.targetYaw = Math.atan2(an.x - g.x, an.z - g.z);
      }
      g.atSpot = true; g.walking = false; g.orbiting = false; g.orbitJoin = false;
      g.cheer = g.cheerTarget;
    }
  }
}

/* ─────────────── gentle steering helper ─────────────── */
function moveGnomeToward(g, tx, tz, speed, dt, keepInBounds = true) {
  let dx = tx - g.x, dz = tz - g.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.012) {
    g.speedCur = damp(g.speedCur, 0, 14, dt);
    return true;
  }
  let mx = dx / d, mz = dz / d;
  // personal space
  for (const o of world.gnomes) {
    if (o === g) continue;
    const ox = g.x - o.x, oz = g.z - o.z;
    const od = Math.hypot(ox, oz);
    if (od > 0.001 && od < 0.125) { mx += (ox / od) * (0.125 - od) * 5.5; mz += (oz / od) * (0.125 - od) * 5.5; }
  }
  const ml = Math.hypot(mx, mz) || 1;
  mx /= ml; mz /= ml;
  g.speedCur = damp(g.speedCur, speed, 9, dt);
  g.walkAmt = damp(g.walkAmt, 1, 9, dt);
  const step = g.speedCur * dt;
  let nx = g.x + mx * step, nz = g.z + mz * step;
  if (isFree(nx, nz, 0)) {
    g.x = nx; g.z = nz;
  } else if (isFree(nx, g.z, 0)) {
    g.x = nx;
  } else if (isFree(g.x, nz, 0)) {
    g.z = nz;
  } else {
    // rotate direction to slip around the obstacle
    let slipped = false;
    for (const ang of [0.7, -0.7, 1.3, -1.3, 1.9, -1.9]) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const rx = mx * ca - mz * sa, rz = mx * sa + mz * ca;
      const tx2 = g.x + rx * step, tz2 = g.z + rz * step;
      if (isFree(tx2, tz2, 0)) { g.x = tx2; g.z = tz2; slipped = true; break; }
    }
    if (!slipped) { g.speedCur = damp(g.speedCur, 0, 12, dt); return false; }
  }
  g.targetYaw = Math.atan2(mx, mz);
  return false;
}

function startGnomeTumble(g) {
  if (g.downTimer > 0 || g.recover) return;
  g.downTimer = 0.55 + Math.random() * 0.45;
  g.tumbleDir = Math.random() * TAU;
  const sp = 0.9 + Math.random() * 1.1 + sim.agitate * 0.8;
  g.tumbleVX = Math.sin(g.yaw) * sp;
  g.tumbleVZ = Math.cos(g.yaw) * sp;
  g.tumbleAng = Math.max(g.tumbleAng, 0.05);
  SFX.squeak(g.index, true);
}

function updateGnomes(dt) {
  if (!world.gnomes.length) return;
  _obstacles = collectObstacles();
  const t = sim.time;
  const transp = !!sim.transition;
  const panicking = !transp && (sim.agitate > 0.075 || sim.power > 0.12);
  const anchor = gnomeAnchorForMode(GN.mode);

  for (const g of world.gnomes) {
    /* ---------- panic level ---------- */
    g.panicTarget = panicking ? 1 : 0;
    const wasPanic = g.panic;
    g.panic = damp(g.panic, g.panicTarget, g.panicTarget > 0.5 ? 12 : 2.2, dt);
    if (wasPanic < 0.35 && g.panic >= 0.35) {
      // fresh scare!
      g.timer = 0.1;
      g.gatherT = 0;
      if (t - GN.lastPanic > 0.22) {
        GN.lastPanic = t;
        if (t - GN.lastSqueak > 0.3 && Math.random() < 0.8) SFX.squeak(g.index, false);
      }
      // a strong jolt can knock a gnome clean off his feet
      if (sim.power > 0.62 && Math.random() < 0.42) startGnomeTumble(g);
    }

    /* ---------- tumbling ---------- */
    if (g.downTimer > 0) {
      g.downTimer -= dt;
      g.tumbleAng = Math.min(1.5, g.tumbleAng + 7.5 * dt);
      const dx = g.tumbleVX * dt, dz = g.tumbleVZ * dt;
      if (isFree(g.x + dx, g.z + dz, -0.01)) { g.x += dx; g.z += dz; }
      const dk = Math.exp(-3.6 * dt); g.tumbleVX *= dk; g.tumbleVZ *= dk;
      g.speedCur = damp(g.speedCur, 0, 10, dt);
      if (g.downTimer <= 0) { g.recover = true; SFX.squeak(g.index, false); }
    } else if (g.recover) {
      g.tumbleAng = damp(g.tumbleAng, 0, 10, dt);
      if (g.tumbleAng < 0.025) { g.tumbleAng = 0; g.recover = false; }
      g.speedCur = damp(g.speedCur, 0, 10, dt);
    } else if (g.tumbleAng > 0.001) {
      g.tumbleAng = damp(g.tumbleAng, 0, 12, dt);
    }

    if (g.downTimer > 0 || g.recover) {
      g.hopY = Math.max(0, g.hopY - 2 * dt);
      g.cheer = damp(g.cheer, 1, 8, dt);
      gnomeApplyVisual(g, dt);
      continue;
    }

    /* ---------- panic: scatter & run ---------- */
    if (g.panic > 0.45) {
      g.walking = false; g.atSpot = false; g.orbiting = false; g.orbitJoin = false;
      g.cheer = damp(g.cheer, 1, 9, dt);
      g.timer -= dt;
      const dGoal = Math.hypot(g.tx - g.x, g.tz - g.z);
      if (g.timer <= 0 || dGoal < 0.07) {
        const sp = randomFreeSpot(-0.02, 0.44, 0.02, 0.50, { x: g.x, z: g.z }, 0.24 + Math.random() * 0.22)
                || randomFreeSpot(0, 0.35, 0.05, 0.9, { x: g.x, z: g.z }, 0.28);
        if (sp) { g.tx = sp.x; g.tz = sp.z; }
        g.timer = 0.24 + Math.random() * 0.32;
        if (g.hopY <= 0.001 && Math.random() < 0.45) g.hopVel = 1.15 + Math.random() * 0.75;
        if (Math.random() < 0.35 + sim.power * 0.25 && t - GN.lastSqueak > 0.35) { GN.lastSqueak = t; SFX.squeak(g.index, false); }
      }
      const panicSpeed = 0.82 + sim.agitate * 0.55 + sim.power * 0.2;
      const blocked = !moveGnomeToward(g, g.tx, g.tz, panicSpeed, dt);
      if (blocked) g.timer = 0;
      // occasionally trip while being flung about
      if (g.panic > 0.7 && Math.random() < dt * (0.14 + sim.power * 0.45)) startGnomeTumble(g);
    } else if (GN.mode === 'wander') {
      /* ---------- act 0: peaceful strolling ---------- */
      g.cheer = damp(g.cheer, 0, 5, dt);
      if (g.walking) {
        g.walkTimeout -= dt;
        const reached = moveGnomeToward(g, g.tx, g.tz, 0.19, dt);
        if (reached || g.walkTimeout <= 0 || !isFree(g.x, g.z, 0)) {
          g.walking = false; g.timer = 0.7 + Math.random() * 2.2;
        }
      } else {
        g.speedCur = damp(g.speedCur, 0, 10, dt);
        g.walkAmt = damp(g.walkAmt, 0, 8, dt);
        g.timer -= dt;
        if (g.timer <= 0) {
          const sp = randomFreeSpot(0, 0.42, 0.2, 0.85, { x: g.x, z: g.z }, 0.18);
          if (sp) { g.tx = sp.x; g.tz = sp.z; g.walking = true; g.walkTimeout = 2.4 + Math.random() * 2.2; }
          else g.timer = 0.6;
        }
      }
    } else if (GN.mode === 'orbit') {
      /* ---------- act 2: ring dance around the yeti ---------- */
      g.cheer = damp(g.cheer, 1, 6, dt);
      g.walkAmt = damp(g.walkAmt, 1, 6, dt);
      const tx = GN.orbitX + Math.cos(g.orbitAngle) * GN.orbitR;
      const tz = GN.orbitZ + Math.sin(g.orbitAngle) * GN.orbitR;
      if (!g.orbiting) {
        g.joinT += dt;
        const reached = moveGnomeToward(g, tx, tz, 0.68, dt);
        if (reached || g.joinT > 3.2 || Math.hypot(tx - g.x, tz - g.z) < 0.14) {
          g.orbiting = true;
          g.orbitAngle = Math.atan2(g.z - GN.orbitZ, g.x - GN.orbitX);
        }
      } else {
        g.orbitAngle += dt * 0.66;
        g.x = GN.orbitX + Math.cos(g.orbitAngle) * GN.orbitR;
        g.z = GN.orbitZ + Math.sin(g.orbitAngle) * GN.orbitR;
        g.targetYaw = -g.orbitAngle;
        g.speedCur = damp(g.speedCur, 0.4, 8, dt);
        // little skip every few beats
        g.walkPhase += dt * 11;
      }
    } else {
      /* ---------- acts 1/3/4: gather & celebrate around the yeti / giant snowman ---------- */
      g.cheer = damp(g.cheer, g.cheerTarget, 6, dt);
      if (!g.atSpot) {
        g.gatherT += dt;
        const reached = moveGnomeToward(g, g.spot.x, g.spot.y, 0.74, dt);
        if (reached || g.gatherT > 2.1) {
          // a little catch-up hop lands them neatly on their mark
          if (!reached) { g.x = g.spot.x; g.z = g.spot.y; g.hopVel = 0.9; }
          g.atSpot = true;
          let an2 = anchor;
          if (GN.mode === 'cheer' || GN.mode === 'fete') {
            const dx = an2.x - g.x, dz = an2.z - g.z, l = Math.hypot(dx, dz) || 1;
            g.targetYaw = Math.atan2((dx / l) * 0.42, (dz / l) * 0.42 + 0.95);
          }
        }
      } else {
        g.speedCur = damp(g.speedCur, 0, 10, dt);
        g.walkAmt = damp(g.walkAmt, 0, 9, dt);
        // cheering gnomes angle themselves mostly toward the viewer so we can see their happy faces
        if (GN.mode === 'cheer' || GN.mode === 'fete') {
          const dx = anchor.x - g.x, dz = anchor.z - g.z, l = Math.hypot(dx, dz) || 1;
          g.targetYaw = Math.atan2((dx / l) * 0.42, (dz / l) * 0.42 + 0.95);
        } else {
          g.targetYaw = Math.atan2(anchor.x - g.x, anchor.z - g.z);
        }
      }
    }

    // vertical hop physics
    if (g.hopY > 0 || g.hopVel > 0) {
      g.hopY += g.hopVel * dt;
      g.hopVel -= 4.6 * dt;
      if (g.hopY <= 0) { g.hopY = 0; g.hopVel = 0; }
    }

    // face travel direction while moving, anchor while gathering
    let wantYaw = g.targetYaw;
    if (g.speedCur > 0.08 && (GN.mode === 'wander' && g.walking || g.panic > 0.45 || g.orbitJoin && !g.orbiting || (!g.atSpot && (GN.mode === 'cheer' || GN.mode === 'watch' || GN.mode === 'fete')))) {
      wantYaw = g.targetYaw;
    }
    g.yaw += angleDelta(g.yaw, wantYaw) * (1 - Math.exp(-11 * dt));

    gnomeApplyVisual(g, dt);
  }
  // keep gnomes from stacking perfectly while orbiting/dancing (cheap separation)
  for (let i = 0; i < world.gnomes.length; i++) {
    const a = world.gnomes[i];
    if (a.downTimer > 0) continue;
    for (let j = i + 1; j < world.gnomes.length; j++) {
      const b = world.gnomes[j];
      if (b.downTimer > 0) continue;
      const dx = a.x - b.x, dz = a.z - b.z;
      const d2 = dx * dx + dz * dz;
      const minD = 0.088;
      if (d2 > 0.00001 && d2 < minD * minD && a.panic < 0.45 && b.panic < 0.45 && GN.mode !== 'orbit') {
        const d = Math.sqrt(d2), push = (minD - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        if (isFree(a.x + nx * push, a.z + nz * push, 0)) { a.x += nx * push; a.z += nz * push; }
        if (isFree(b.x - nx * push, b.z - nz * push, 0)) { b.x -= nx * push; b.z -= nz * push; }
      }
    }
  }
}

/* ─────────────── gnome animation (poses are blended by panic / cheer) ─────────────── */
function gnomeApplyVisual(g, dt, snap = false) {
  const t = sim.time;
  const root = g.root, rig = g.rig;
  const ground = groundY(g.x, g.z);
  root.position.set(g.x, ground, g.z);
  root.rotation.y = g.yaw;

  const panic = g.panic;
  const cheer = g.cheer;
  const watchMode = GN.mode === 'watch' && panic < 0.5;
  const up = saturate(Math.max(panic, cheer * (watchMode ? 0.72 : 1)));
  const walkAmt = saturate(g.walkAmt);
  g.walkPhase += dt * (g.speedCur * 15.5 + up * 2.2 + 0.35 * walkAmt);
  const wp = g.walkPhase;
  const moving = saturate(g.speedCur / 0.25);

  // feet
  const step = Math.sin(wp) * 0.036 * walkAmt;
  g.feet[0].position.set(0.048, 0.032 + Math.max(0, step) * 0.55, 0.028 + step);
  g.feet[1].position.set(-0.048, 0.032 + Math.max(0, -step) * 0.55, 0.028 - step);

  // arms
  const wave = Math.sin(t * 9.4 + g.index * 1.7);
  const wave2 = Math.cos(t * 7.8 + g.index * 1.1);
  const restLX = -0.18 - g.speedCur * 0.35, restLZ = 0.60 + Math.sin(wp) * 0.38 * walkAmt;
  const restRX = -0.18 - g.speedCur * 0.35, restRZ = -0.60 + Math.sin(wp) * 0.38 * walkAmt;
  let upLZ, upRZ, upX;
  if (watchMode) {
    // hands clasped in awe / pointing up at the juggling orbs
    upLZ = 1.95 + 0.18 * Math.sin(t * 5.2 + g.index * 0.9);
    upRZ = -1.95 - 0.18 * Math.sin(t * 5.2 + g.index * 0.9);
    upX = -0.45;
  } else {
    upLZ = 2.48 + wave * 0.28;
    upRZ = -2.48 - wave * 0.28;
    upX = -0.22 + wave2 * 0.18;
  }
  const tLX = lerp(restLX, upX, up), tLZ = lerp(restLZ, upLZ, up);
  const tRX = lerp(restRX, upX, up), tRZ = lerp(restRZ, upRZ, up);
  const lam = snap ? 1000 : 16;
  g.arms.L.rotation.x = damp(g.arms.L.rotation.x, tLX, lam, dt);
  g.arms.L.rotation.z = damp(g.arms.L.rotation.z, tLZ, lam, dt);
  g.arms.R.rotation.x = damp(g.arms.R.rotation.x, tRX, lam, dt);
  g.arms.R.rotation.z = damp(g.arms.R.rotation.z, tRZ, lam, dt);

  // body hop, waddle & tumble
  const bounceFreq = panic > 0.5 ? 10.5 : 5.4;
  const bounceAmp = watchMode ? 0.016 : 0.05;
  const cheerBounce = Math.abs(Math.sin(t * bounceFreq + g.index * 1.13)) * bounceAmp * up * (g.downTimer > 0 || g.recover ? 0 : 1);
  const bob = Math.abs(Math.sin(wp)) * 0.018 * walkAmt;
  rig.position.y = bob + g.hopY + cheerBounce + Math.sin(g.tumbleAng) * 0.055;
  rig.position.x = 0; rig.position.z = 0;
  const walkLean = g.speedCur * 0.11;
  const tAng = g.tumbleAng;
  rig.rotation.x = walkLean + Math.cos(g.tumbleDir || 0) * tAng + Math.sin(t * 2.1 + g.index) * 0.02 * up;
  rig.rotation.z = Math.sin(wp) * 0.065 * walkAmt + Math.sin(g.tumbleDir || 0) * tAng + Math.sin(t * 2.7 + g.index * 1.9) * 0.035 * up;
  rig.rotation.y = panic > 0.5 ? Math.sin(t * 13 + g.index) * 0.12 * panic : 0;

  // head: look up at the wonder, look around when idle, jitter in panic
  let hx, hy, hz;
  if (panic > 0.45) {
    hx = -0.06 + Math.sin(t * 8.2 + g.index) * 0.07;
    hy = Math.sin(t * 6.4 + g.index * 2.1) * 0.16;
    hz = Math.sin(t * 9.1 + g.index) * 0.08;
  } else if (up > 0.25) {
    hx = (watchMode ? -0.38 : -0.24) + Math.sin(t * 5.4 + g.index) * 0.035;
    hy = Math.sin(t * 1.6 + g.index * 0.7) * 0.07;
    hz = Math.sin(t * 2.7 + g.index * 1.9) * 0.05 * up;
  } else {
    hx = 0.02 + Math.sin(t * 0.9 + g.index) * 0.03;
    hy = moving > 0.2 ? 0 : Math.sin(t * 0.75 + g.index * 1.9) * 0.38 * (g.walking ? 0 : 1);
    hz = 0;
  }
  const hlam = snap ? 1000 : 8;
  g.head.rotation.x = damp(g.head.rotation.x, hx, hlam, dt);
  g.head.rotation.y = damp(g.head.rotation.y, hy, hlam, dt);
  g.head.rotation.z = damp(g.head.rotation.z, hz, hlam, dt);

  // floppy hat tip
  g.hatTip.rotation.z = -0.72 + Math.sin(t * (3.6 + panic * 9 + up * 3) + g.index * 1.4) * (0.07 + 0.34 * Math.max(panic, up * 0.5));
  g.hatTip.rotation.x = Math.sin(t * 5.1 + g.index) * (0.04 + 0.16 * panic);
  g.hat.rotation.z = Math.sin(t * 1.3 + g.index) * 0.025 + panic * 0.08;

  // face: eyes go wide, mouth pops open when scared
  const eyeS = 1 + panic * 0.52;
  g.eyeL.scale.setScalar(eyeS); g.eyeR.scale.setScalar(eyeS);
  const mo = Math.max(panic, g.tumbleAng * 0.8);
  g.mouth.scale.set(0.001 + 0.03 * mo, 0.001 + 0.048 * mo, 0.001 + 0.018 * mo);
  g.mouth.position.y = -0.038 - mo * 0.004;
  // beard lifts a hair when bouncing
  g.beard.rotation.x = Math.PI + (g.tumbleAng * 0.28) - up * 0.035 + Math.sin(wp * 2) * 0.02 * walkAmt;
}

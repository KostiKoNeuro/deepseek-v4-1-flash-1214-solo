/* ═══════════════════════════ grabbing, shaking, charge & toppling physics ═══════════════════════════ */
const REVEAL_CHARGE = 0.9;
const drag = {
  active: false, pointerId: null,
  startPX: 0, startPY: 0, startTX: 0, startTY: 0,
  lastX: 0, lastY: 0, lastT: 0, vx: 0, vy: 0,
};
let worldPerPixel = 0.007;
const raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _hitC = new THREE.Vector3();

function updateWorldPerPixel() {
  // distance from the camera to the globe centre
  const d = camera.position.distanceTo(CAM_LOOK);
  worldPerPixel = (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / window.innerHeight;
}

function pointerHitsGlobe(cx, cy) {
  const rect = canvasEl.getBoundingClientRect();
  _ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
  _ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(_ndc, camera);
  // generous hit sphere around the glass dome
  _hitC.set(PH.x, PH.y, 0);
  const hitGlass = raycaster.ray.intersectSphere(new THREE.Sphere(_hitC, R_GLOBE + 0.08), _v1) !== null;
  if (hitGlass) return true;
  // and the base
  _hitC.set(PH.x, PH.y - 2.15, 0);
  const hitBase = raycaster.ray.intersectSphere(new THREE.Sphere(_hitC, 1.08), _v1) !== null;
  return hitBase;
}

function hideHint() {
  if (sim.hintDone) return;
  sim.hintDone = true;
  const el = document.getElementById('hint');
  if (el) el.classList.add('gone');
}

function onPointerDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  initAudioOnGesture();
  if (!pointerHitsGlobe(e.clientX, e.clientY)) return;
  e.preventDefault();
  if (sim.autoShake) endAutoShake(false);
  sim.pendingReveal = 0;
  drag.active = true;
  drag.pointerId = e.pointerId;
  try { canvasEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  drag.startPX = e.clientX; drag.startPY = e.clientY;
  drag.startTX = PH.posTX; drag.startTY = PH.posTY;
  drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastT = performance.now();
  drag.vx = 0; drag.vy = 0;
  PH.lastInputT = sim.time;
  sim.held = true;
  canvasEl.style.cursor = 'grabbing';
  hideHint();
  SFX.pickup();
}

function onPointerMove(e) {
  if (drag.active && e.pointerId === drag.pointerId) {
    const now = performance.now();
    const dtp = Math.max(0.004, (now - drag.lastT) / 1000);
    const mdx = e.clientX - drag.lastX, mdy = e.clientY - drag.lastY;
    if (Math.abs(mdx) + Math.abs(mdy) > 0.01) {
      const gx = (e.clientX - drag.startPX) * worldPerPixel * 1.18;
      const gy = -(e.clientY - drag.startPY) * worldPerPixel * 1.18;
      const ntx = clamp(drag.startTX + gx, -1.08, 1.08);
      const nty = clamp(drag.startTY + gy, -0.40, 0.52);
      // world-space pointer velocity for tilt lag
      const pvx = clamp((mdx * worldPerPixel * 1.18) / dtp, -14, 14);
      const pvy = clamp((-mdy * worldPerPixel * 1.18) / dtp, -14, 14);
      drag.vx = damp(drag.vx, pvx, 16, 0.016);
      drag.vy = damp(drag.vy, pvy, 16, 0.016);
      PH.posTX = ntx; PH.posTY = nty;
      PH.lastInputT = sim.time;
    }
    drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastT = now;
    return;
  }
  if (e.pointerType === 'mouse') {
    const hit = pointerHitsGlobe(e.clientX, e.clientY);
    canvasEl.style.cursor = hit ? 'grab' : '';
  }
}

function releaseDrag(triggerPending = true) {
  if (!drag.active) return;
  drag.active = false;
  drag.pointerId = null;
  PH.posTX = 0; PH.posTY = 0;
  sim.held = !!sim.autoShake;
  canvasEl.style.cursor = pointerHitsGlobe(lastPointerX, lastPointerY) ? 'grab' : '';
  if (triggerPending && sim.charge >= REVEAL_CHARGE - 0.001 && !sim.transition) {
    sim.pendingReveal = 0.32;
  }
  SFX.drop();
}
let lastPointerX = -1, lastPointerY = -1;

function onPointerUp(e) {
  if (!drag.active || e.pointerId !== drag.pointerId) return;
  releaseDrag(true);
}

/* ─────────────── keyboard auto-shake (also makes the toy keyboard-accessible) ─────────────── */
function startAutoShake() {
  initAudioOnGesture();
  if (sim.autoShake) return;
  if (drag.active) releaseDrag(false);
  hideHint();
  sim.autoShake = { t: 0, dur: 1.32 };
  sim.held = true;
  PH.lastInputT = sim.time;
}
function endAutoShake(triggerPending = true) {
  if (!sim.autoShake) return;
  sim.autoShake = null;
  PH.posTX = 0; PH.posTY = 0;
  sim.held = drag.active;
  if (triggerPending && sim.charge >= REVEAL_CHARGE - 0.001 && !sim.transition) sim.pendingReveal = 0.32;
}

function initInput() {
  updateWorldPerPixel();
  canvasEl.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', (e) => {
    lastPointerX = e.clientX; lastPointerY = e.clientY;
    onPointerMove(e);
  }, { passive: true });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('blur', () => { if (drag.active) releaseDrag(true); });
  canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (e.code === 'Space' || e.key === ' ') {
      if (e.repeat) return;
      e.preventDefault();
      startAutoShake();
    } else if (e.key === 'Enter' && document.activeElement === document.body) {
      // Enter also shakes, quietly
      startAutoShake();
    }
  });
}

/* ─────────────── globe spring physics + shake energy ─────────────── */
const _autoTarget = { x: 0, y: 0 };
function updateGlobePhysics(dt) {
  // keyboard auto-shake generates an energetic back-and-forth motion of the target
  if (sim.autoShake) {
    const a = sim.autoShake;
    a.t += dt;
    const t = a.t;
    const env = smoothstep(0, 0.16, t) * (1 - smoothstep(a.dur - 0.22, a.dur, t));
    const x = Math.sin(t * TAU * 3.45 + 0.3) * 0.96 * (0.82 + 0.18 * Math.sin(t * TAU * 1.2));
    const y = Math.sin(t * TAU * 1.75 + 1.2) * 0.24;
    PH.posTX = clamp(env * x, -1.08, 1.08);
    PH.posTY = clamp(env * y, -0.40, 0.52);
    if (t >= a.dur) endAutoShake(true);
  }
  sim.held = drag.active || !!sim.autoShake;
  const active = sim.held;
  const K = active ? 310 : 135;
  const C = active ? 21.5 : 7.4;
  PH.ax = (PH.posTX - PH.x) * K - PH.vx * C;
  PH.ay = (PH.posTY - PH.y) * K - PH.vy * C;
  PH.vx += PH.ax * dt; PH.vy += PH.ay * dt;
  PH.x += PH.vx * dt; PH.y += PH.vy * dt;
  // keep the toy from wandering off screen
  if (PH.x > 1.18) { PH.x = 1.18; if (PH.vx > 0) PH.vx *= -0.25; }
  if (PH.x < -1.18) { PH.x = -1.18; if (PH.vx < 0) PH.vx *= -0.25; }
  if (PH.y > 0.62) { PH.y = 0.62; if (PH.vy > 0) PH.vy *= -0.25; }
  if (PH.y < -0.5) { PH.y = -0.5; if (PH.vy < 0) PH.vy *= -0.25; }

  // lagging tilt (top leans into the drag direction like a real grabbed dome)
  const dvx = drag.active ? drag.vx : 0, dvy = drag.active ? drag.vy : 0;
  let rzT = 0, rxT = 0;
  if (active) {
    const tx = drag.active ? PH.posTX : PH.x;
    rzT = clamp(-(tx * 0.085 + dvx * 0.022), -0.27, 0.27);
    rxT = clamp(PH.posTY * 0.075 + dvy * 0.02, -0.18, 0.22);
  }
  const Kt = active ? 125 : 70;
  const Ct = active ? 10.5 : 3.8;
  PH.rotVZ += ((rzT - PH.rotZ) * Kt - PH.rotVZ * Ct) * dt;
  PH.rotVX += ((rxT - PH.rotX) * Kt - PH.rotVX * Ct) * dt;
  PH.rotZ += PH.rotVZ * dt; PH.rotX += PH.rotVX * dt;

  world.toy.position.set(PH.x, PH.y, 0);
  world.toy.rotation.set(PH.rotX, 0, PH.rotZ);

  // smoothed acceleration drives snow, props and villagers
  const kA = 1 - Math.exp(-dt * 24);
  PH.accSm.x += (clamp(PH.ax, -460, 460) - PH.accSm.x) * kA;
  PH.accSm.y += (clamp(PH.ay, -460, 460) - PH.accSm.y) * kA;
  const accMag = PH.accSm.length();
  const raw = saturate((accMag - 8) / 132);
  PH.powerRaw = raw;
  sim.power = damp(sim.power, raw, raw > sim.power ? 20 : 6.5, dt);
  const targetAg = saturate(raw * 1.15 + (active && sim.charge > 0.15 ? 0.08 : 0));
  sim.agitate = damp(sim.agitate, targetAg, targetAg > sim.agitate ? 11 : 2.4, dt);

  /* charge for the wonder-making shake */
  if (active && !sim.transition) {
    const drive = smoothstep(0.25, 0.72, raw);
    if (drive > 0.01) {
      sim.charge = Math.min(1.12, sim.charge + dt * (0.6 + 1.05 * raw) * drive);
    }
    if (sim.charge >= REVEAL_CHARGE - 0.001 && !PH.chargeReady) {
      PH.chargeReady = true;
      SFX.chargeReady();
    }
  } else if (!sim.pendingReveal) {
    sim.charge = Math.max(0, sim.charge - dt * (sim.transition ? 3.0 : 0.24));
  }
  if (sim.charge < 0.45) PH.chargeReady = false;

  // if the player keeps the dome perfectly still while it's fully charged, treat it as a release
  if (drag.active && sim.charge >= REVEAL_CHARGE - 0.001 && sim.time - PH.lastInputT > 0.62 && raw < 0.12 && !sim.transition) {
    releaseDrag(true);
  }

  // fire the rearrangement once the globe has been released (or auto-shake finished)
  if (!active && !sim.transition && sim.pendingReveal > 0) {
    sim.pendingReveal -= dt;
    if (sim.pendingReveal <= 0) {
      if (sim.charge >= REVEAL_CHARGE - 0.001) beginReveal();
      else sim.pendingReveal = 0;
    }
  }
}

/* ─────────────── tipping / rocking props ─────────────── */
function startPropFall(p, ix, iz) {
  if (p.state !== 'up') return;
  let fx = ix, fz = iz;
  const mag = Math.hypot(fx, fz);
  if (mag < 1e-3) { const a = Math.random() * TAU; fx = Math.cos(a); fz = Math.sin(a); }
  else { fx /= mag; fz /= mag; }
  // make sure a fallen prop stays inside the glass: limit how far it can tip toward the rim
  const r = Math.hypot(p.x, p.z) + 1e-4;
  const erx = p.x / r, erz = p.z / r;
  const out = fx * erx + fz * erz;
  const maxOut = clamp((1.165 - r) / Math.max(0.15, p.height), -1, 1);
  if (out > maxOut) {
    fx -= erx * (out - maxOut); fz -= erz * (out - maxOut);
    const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  }
  p.fallFx = fx; p.fallFz = fz;
  p.fallAng = Math.max(0.04, Math.min(p.tipAngle * 0.85, Math.hypot(p.tilt.x, p.tilt.y)));
  p.fallVel = 1.7 + Math.random() * 1.3 + sim.power * 1.8;
  p.state = 'falling';
  SFX.wobble(p.kind);
}

function updatePropsPhysics(dt) {
  if (sim.transition) {
    for (const p of world.props) applyPropTransform(p);
    return;
  }
  const ax = PH.accSm.x, ay = PH.accSm.y;
  const pw = sim.power;
  for (const p of world.props) {
    if (p.kind === 'giant' && L.giantScale <= 0.012) continue;
    if (p.filtX === undefined) { p.filtX = 0; p.filtY = 0; }
    p.filtX = damp(p.filtX, ax, 2.4, dt);
    p.filtY = damp(p.filtY, ay, 2.4, dt);

    if (p.state === 'up') {
      const nz = (Math.random() - 0.5) * 2, nx = (Math.random() - 0.5) * 2;
      const dRZ = (ax * 0.55 + p.filtX * 0.45) * p.drive + nz * p.drive * 82 * pw;
      const dRX = -(ay * 0.30 + p.filtY * 0.30) * p.drive + nx * p.drive * 64 * pw;
      p.tiltVel.y += (dRZ - p.k * p.tilt.y - p.c * p.tiltVel.y) * dt;
      p.tiltVel.x += (dRX - p.k * p.tilt.x - p.c * p.tiltVel.x) * dt;
      p.tilt.x += p.tiltVel.x * dt;
      p.tilt.y += p.tiltVel.y * dt;
      const ang = Math.hypot(p.tilt.x, p.tilt.y);
      if (ang > p.maxTilt) {
        const s = p.maxTilt / ang;
        p.tilt.x *= s; p.tilt.y *= s;
        const vn = (p.tiltVel.x * p.tilt.x + p.tiltVel.y * p.tilt.y) / (p.maxTilt * p.maxTilt);
        if (vn > 0) { p.tiltVel.x -= p.tilt.x * vn * 0.7; p.tiltVel.y -= p.tilt.y * vn * 0.7; }
      }
      if (p.canTopple) {
        const level = pw + Math.max(0, (sim.charge - 0.25) * 0.2);
        const threat = smoothstep(p.toppleAt - 0.10, p.toppleAt + 0.22, level);
        if (threat > 0.01 && Math.random() < dt * threat * p.toppleRate) {
          // inertial direction: the top is flung opposite to the globe's acceleration, plus a chaotic kick
          const fx = -ax + (Math.random() - 0.5) * 140;
          const fz = -ay * 0.55 + (Math.random() - 0.5) * 140;
          startPropFall(p, fx, fz);
        }
      }
      if (p.kind === 'house') p.hop = Math.abs(Math.sin(sim.time * 27 + p.slot * 1.7)) * 0.02 * pw * pw;
      else if (p.kind === 'giant') p.hop = Math.abs(Math.sin(sim.time * 19)) * 0.03 * pw;
    } else if (p.state === 'falling') {
      p.fallVel += 10.5 * Math.sin(p.fallAng + 0.42) * dt;
      p.fallAng += p.fallVel * dt;
      if (p.fallAng >= p.lieAngle) {
        p.fallAng = p.lieAngle;
        if (p.fallVel > 1.15) {
          const b = p.fallVel;
          p.fallVel = -b * 0.24;
          SFX.thud(p.kind, b);
          poofBurst(p.x + p.fallFx * p.height * 0.42, p.baseY + 0.06, p.z + p.fallFz * p.height * 0.42, 5, [0xffffff, 0xe4f2ff], 0.4, 0.08);
        } else {
          p.fallVel = 0; p.state = 'down';
        }
      } else if (p.fallAng < 0.015 && p.fallVel < -0.1) {
        p.state = 'up'; p.fallAng = 0; p.fallVel = 0; p.tilt.set(0, 0, 0);
      }
      if (p.state === 'falling') {
        const a = Math.max(0, p.fallAng);
        p.tilt.set(p.fallFz * a, -p.fallFx * a);
      } else if (p.state === 'down') {
        p.tilt.set(p.fallFz * p.lieAngle, -p.fallFx * p.lieAngle);
      }
    } else if (p.state === 'down') {
      p.tilt.set(p.fallFz * p.lieAngle, -p.fallFx * p.lieAngle);
      p.tiltVel.set(0, 0);
    }
    applyPropTransform(p);
  }
}

/* ─────────────── reindeer antics ─────────────── */
function updateReindeer(dt) {
  const r = world.reindeer;
  if (!r) return;
  const { rig, prop } = r;
  const lying = prop.state === 'down' || prop.state === 'falling';
  const p = lying ? 0 : clamp(sim.power * 1.35 + sim.agitate * 0.85, 0, 1);
  prop._panic = damp(prop._panic ?? 0, p, p > (prop._panic ?? 0) ? 12 : 3.2, dt);
  const pp = prop._panic;
  prop._gphase = (prop._gphase || 0) + dt * (2.1 + pp * 17);
  const gp = prop._gphase, t = sim.time;
  if (pp > 0.03) {
    const s1 = Math.sin(gp), s2 = Math.sin(gp + Math.PI * 0.92);
    rig.body.position.y = Math.abs(Math.sin(gp)) * 0.075 * pp;
    rig.body.rotation.x = -0.14 * pp + Math.sin(gp * 2) * 0.09 * pp;
    rig.body.rotation.z = Math.sin(gp) * 0.055 * pp;
    rig.legs[0].rotation.x = s1 * 0.95 * pp;
    rig.legs[1].rotation.x = s2 * 0.95 * pp;
    rig.legs[2].rotation.x = s2 * 0.85 * pp;
    rig.legs[3].rotation.x = s1 * 0.85 * pp;
    rig.neck.rotation.x = -0.32 * pp + Math.sin(gp * 0.5 + 1) * 0.22 * pp;
    rig.head.rotation.z = Math.sin(gp + 0.7) * 0.17 * pp;
    rig.head.rotation.x = Math.sin(gp * 0.5) * 0.12 * pp;
  } else {
    rig.body.position.y = Math.sin(t * 2.0) * 0.006;
    rig.body.rotation.x = damp(rig.body.rotation.x, 0, 8, dt);
    rig.body.rotation.z = damp(rig.body.rotation.z, 0, 8, dt);
    for (const l of rig.legs) l.rotation.x = damp(l.rotation.x, 0, 8, dt);
    rig.neck.rotation.x = damp(rig.neck.rotation.x, 0, 6, dt);
    rig.head.rotation.x = damp(rig.head.rotation.x, Math.sin(t * 0.9 + 0.3) * 0.11, 6, dt);
    rig.head.rotation.z = damp(rig.head.rotation.z, Math.sin(t * 0.6) * 0.09, 6, dt);
  }
  rig.noseHalo.material.opacity = 0.42 + 0.25 * pp + 0.1 * Math.sin(t * 5.2);
  rig.noseHalo.scale.setScalar(0.2 + pp * 0.1 + 0.025 * Math.sin(t * 4.0));
}

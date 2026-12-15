// ============================================================================
// MIRAGE BAY — instanced pedestrians (walk loops, panic, phone calls, knockdowns)
// ============================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BLOCKS, TAU } from './config.js';
import { clamp, lerp, angNorm, makeRng, makeCanvas, canvasTex, glowTexture } from './utils.js';

const MAX_PEDS = 46;
const SKINS = [0xf2c7a5, 0xd9a273, 0xa8714c, 0x7a4a2e, 0xf7d7bd, 0xc68a5e, 0x8d5a3b];
const SHIRTS = [0xff6f61, 0x27c6e6, 0xffc24b, 0x9a6bff, 0x5cf2ab, 0xff3f90, 0xf4efe2, 0x384a7a, 0xff8a3d, 0x1fb8b0, 0xd94b5b, 0x66d17a];
const PANTS = [0x232a3d, 0x3b4761, 0x695a49, 0x1b1e26, 0x4a5a7c, 0xd9d2c0, 0x2f3a4f];
const HAIRS = [0x1b1410, 0x3a2618, 0x6a4a2a, 0x9a8a78, 0xd9c07a, 0x2a2a2e, 0x552f1c];

export class PedSystem {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group(); this.root.name = 'peds'; game.scene.add(this.root);
    this.peds = [];
    this.onCallPolice = null;
    this.rng = makeRng(13579);
    this._initMeshes();
    this._initSprites();
    this._spawnInitial();
  }

  _initMeshes() {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.02 });
    const g = {
      torso: new RoundedBoxGeometry(0.42, 0.54, 0.25, 2, 0.08),
      head: new RoundedBoxGeometry(0.26, 0.29, 0.26, 2, 0.085),
      hair: new RoundedBoxGeometry(0.285, 0.12, 0.285, 2, 0.05),
      arm: new RoundedBoxGeometry(0.1, 0.56, 0.11, 2, 0.04).translate(0, -0.28, 0),
      leg: new RoundedBoxGeometry(0.14, 0.8, 0.165, 2, 0.05).translate(0, -0.4, 0),
      shoe: new RoundedBoxGeometry(0.15, 0.11, 0.28, 2, 0.045).translate(0, -0.8, 0.05),
    };
    this.meshes = {};
    for (const key of ['torso', 'head', 'hair', 'armL', 'armR', 'legL', 'legR', 'shoeL', 'shoeR']) {
      const geo = key.startsWith('arm') ? g.arm : key.startsWith('leg') ? g.leg : key.startsWith('shoe') ? g.shoe : g[key];
      const m = new THREE.InstancedMesh(geo, mat, MAX_PEDS);
      m.frustumCulled = false; m.castShadow = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const c = new THREE.Color(0xffffff);
      for (let i = 0; i < MAX_PEDS; i++) m.setColorAt(i, c);
      this.root.add(m); this.meshes[key] = m;
    }
    this._zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this._dummyM = new THREE.Matrix4();
    this._rootM = new THREE.Matrix4();
    this._partM = new THREE.Matrix4();
    this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(1, 1, 1);
  }

  _initSprites() {
    const cv = makeCanvas(64, 64), c = cv.getContext('2d');
    c.fillStyle = '#ffc24b'; c.strokeStyle = '#1a1206'; c.lineWidth = 6;
    c.beginPath(); c.arc(32, 32, 24, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#1a1206'; c.font = '400 46px "Bebas Neue"'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('!', 32, 35);
    const tex = canvasTex(cv);
    this.callSprites = [];
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
      s.scale.setScalar(0.95); s.visible = false; s.renderOrder = 8; this.root.add(s); this.callSprites.push(s);
    }
  }

  _loopPerim(loop) {
    const hx = loop.rect ? loop.rect[0] : loop.half, hz = loop.rect ? loop.rect[1] : loop.half;
    return 4 * (hx + hz);
  }
  _loopPoint(loop, s) {
    const hx = loop.rect ? loop.rect[0] : loop.half, hz = loop.rect ? loop.rect[1] : loop.half;
    const P = 4 * (hx + hz);
    s = ((s % P) + P) % P;
    const cx = loop.cx, cz = loop.cz;
    const l0 = 2 * hx, l1 = l0 + 2 * hz, l2 = l1 + 2 * hx;
    if (s < l0) return { x: cx - hx + s, z: cz - hz, dx: 1, dz: 0 };
    if (s < l1) return { x: cx + hx, z: cz - hz + (s - l0), dx: 0, dz: 1 };
    if (s < l2) return { x: cx + hx - (s - l1), z: cz + hz, dx: -1, dz: 0 };
    return { x: cx - hx, z: cz + hz - (s - l2), dx: 0, dz: -1 };
  }
  _nearestOnLoop(loop, x, z) {
    const hx = loop.rect ? loop.rect[0] : loop.half, hz = loop.rect ? loop.rect[1] : loop.half;
    const cx = loop.cx, cz = loop.cz;
    const pts = [
      { x: clamp(x, cx - hx, cx + hx), z: cz - hz, s: clamp(x, cx - hx, cx + hx) - (cx - hx) },
      { x: cx + hx, z: clamp(z, cz - hz, cz + hz), s: 2 * hx + (clamp(z, cz - hz, cz + hz) - (cz - hz)) },
      { x: clamp(x, cx - hx, cx + hx), z: cz + hz, s: 2 * hx + 2 * hz + ((cx + hx) - clamp(x, cx - hx, cx + hx)) },
      { x: cx - hx, z: clamp(z, cz - hz, cz + hz), s: 4 * hx + 2 * hz + ((cz + hz) - clamp(z, cz - hz, cz + hz)) },
    ];
    let best = pts[0], bd = 1e9;
    for (const p of pts) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } }
    return best;
  }

  _randColors() {
    const r = this.rng;
    return {
      skin: SKINS[r.int(0, SKINS.length - 1)], shirt: SHIRTS[r.int(0, SHIRTS.length - 1)],
      pants: PANTS[r.int(0, PANTS.length - 1)], hair: HAIRS[r.int(0, HAIRS.length - 1)],
      shoe: r.chance(0.6) ? 0xf1ede2 : 0x1e2026,
    };
  }

  _applyColors(i, c) {
    const set = (m, hex) => { const col = new THREE.Color(hex); m.setColorAt(i, col); m.instanceColor.needsUpdate = true; };
    set(this.meshes.torso, c.shirt); set(this.meshes.armL, c.shirt); set(this.meshes.armR, c.shirt);
    set(this.meshes.head, c.skin); set(this.meshes.hair, c.hair);
    set(this.meshes.legL, c.pants); set(this.meshes.legR, c.pants);
    set(this.meshes.shoeL, c.shoe); set(this.meshes.shoeR, c.shoe);
  }

  _spawnInitial() {
    const loops = this.game.world.pedLoops;
    const r = this.rng;
    // 0: the nosy neighbour on Casa Rico's sidewalk — guaranteed witness for the first car theft
    const casaIdx = 0 * 6 + 5;
    this._addPed({ loop: casaIdx, s: 24.0, dir: 1, nosy: true, colors: { skin: 0xd9a273, shirt: 0xffc24b, pants: 0x4a5a7c, hair: 0x6a4a2a, shoe: 0x1e2026 } });
    const startLoops = [casaIdx, 0 * 6 + 4, 1 * 6 + 5, 1 * 6 + 4, 0 * 6 + 3, 1 * 6 + 3];
    for (let k = 0; k < 7; k++) this._addPed({ loop: startLoops[k % startLoops.length], s: r.range(0, 150), dir: r.chance(0.5) ? 1 : -1 });
    const pierLoops = [36, 37, 2 * 6 + 5, 3 * 6 + 5, 2 * 6 + 4, 3 * 6 + 4, 4 * 6 + 5];
    for (let k = 0; k < 8; k++) this._addPed({ loop: pierLoops[k % pierLoops.length], s: r.range(0, 100), dir: r.chance(0.5) ? 1 : -1 });
    const towerLoops = [3 * 6 + 1, 3 * 6 + 2, 2 * 6 + 1, 4 * 6 + 1, 2 * 6 + 2, 4 * 6 + 2, 2 * 6 + 0, 3 * 6 + 0];
    for (let k = 0; k < 9; k++) this._addPed({ loop: towerLoops[k % towerLoops.length], s: r.range(0, 160), dir: r.chance(0.5) ? 1 : -1 });
    while (this.peds.length < 34) {
      const li = r.int(0, loops.length - 1);
      this._addPed({ loop: li, s: r.range(0, this._loopPerim(loops[li])), dir: r.chance(0.5) ? 1 : -1 });
    }
    for (const p of this.peds) this._placeOnLoop(p);
  }

  _addPed({ loop, s, dir, colors = null, nosy = false, state = 'walk', x = null, z = null, threat = null }) {
    let i = this.peds.length;
    if (i >= MAX_PEDS) i = this._pickRecycleSlot();
    const r = this.rng;
    const ped = {
      i, active: true, loop, s, dir: dir || 1, speed: r.range(1.25, 1.85), baseSpeed: r.range(1.25, 1.85),
      scale: r.range(0.9, 1.05), colors: colors || this._randColors(), nosy: !!nosy,
      state, x: x ?? 0, z: z ?? 0, y: 0.1, yaw: 0, phase: r.range(0, TAU),
      timer: 0, idleT: r.range(2, 7), callT: 0, panicT: 0, fallT: 0, fallAngle: 0, kbx: 0, kbz: 0,
      threatX: threat?.x ?? x ?? 0, threatZ: threat?.z ?? z ?? 0, noHitT: 0, called: false, hadDriverLook: false,
      armUp: 0,
    };
    this.peds[i] = ped;
    this._applyColors(i, ped.colors);
    if (x === null && loop != null) this._placeOnLoop(ped);
    else if (loop === null) ped.loop = -1;
    return ped;
  }

  _pickRecycleSlot() {
    // choose slot farthest from player (never slot 0 if nosy neighbour still around)
    const pp = this.game.player ? this.game.player.getPos() : { x: 0, z: 0 };
    let best = 0, bd = -1;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i]; if (p.nosy) continue;
      const d = Math.hypot(p.x - pp.x, p.z - pp.z);
      if (d > bd) { bd = d; best = i; }
    }
    return best;
  }

  _placeOnLoop(p) {
    if (p.loop < 0) return;
    const loop = this.game.world.pedLoops[p.loop];
    const pt = this._loopPoint(loop, p.s);
    p.x = pt.x; p.z = pt.z; p.yaw = Math.atan2(pt.dx * p.dir, pt.dz * p.dir);
  }

  _respawnAtLoop(p, loopIdx, s, dir) {
    p.loop = loopIdx; p.s = s; p.dir = dir; p.state = 'walk'; p.timer = 0; p.idleT = this.rng.range(2.5, 8);
    p.fallT = 0; p.fallAngle = 0; p.kbx = 0; p.kbz = 0; p.panicT = 0; p.callT = 0; p.called = false; p.nosy = false;
    p.colors = this._randColors(); p.speed = p.baseSpeed = this.rng.range(1.25, 1.85); p.scale = this.rng.range(0.9, 1.05);
    this._applyColors(p.i, p.colors);
    this._placeOnLoop(p);
  }

  // Spawn a panicked driver ejected from a carjacked vehicle.
  spawnDriver(x, z, threat, colors = null) {
    const c = colors || { ...this._randColors(), shirt: this.rng.chance(0.5) ? 0x2c7dff : this.rng.pick(SHIRTS) };
    const p = this._addPed({ loop: -1, s: 0, dir: 1, colors: c, state: 'panic', x, z, threat });
    p.panicT = 6.5; p.nosy = false; p.y = this.game.world.groundY(x, z); p.speed = 5.4;
    return p;
  }

  // Alert nearby pedestrians about a crime. Returns number who start calling the cops.
  alertCrime(pos, radius = 26, crimeType = 'gta') {
    let callers = 0;
    for (const p of this.peds) {
      if (!p.active || p.state === 'fall' || p.state === 'panic' || p.state === 'call') continue;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d > radius) continue;
      if (p.nosy || Math.random() < 0.5) {
        p.state = 'call'; p.callT = p.nosy ? 1.1 : 1.25 + Math.random() * 0.6; p.called = false;
        p.threatX = pos.x; p.threatZ = pos.z; p.crimeType = crimeType; p.crimeEvent = null; callers++;
      }
    }
    return callers;
  }

  panicNear(pos, radius, threatPos = null) {
    const tx = threatPos ? threatPos.x : pos.x, tz = threatPos ? threatPos.z : pos.z;
    for (const p of this.peds) {
      if (!p.active || p.state === 'fall' || p.state === 'panic') continue;
      if (Math.hypot(p.x - pos.x, p.z - pos.z) > radius) continue;
      p.state = 'panic'; p.panicT = 4.5 + Math.random() * 3.5; p.threatX = tx; p.threatZ = tz; p.speed = 5.0 + Math.random() * 1.2;
    }
  }

  anyInFront(x, z, fx, fz, dist, lat) {
    for (const p of this.peds) {
      if (!p.active) continue;
      if (p.state === 'fall' || p.state === 'panic') continue;
      const dx = p.x - x, dz = p.z - z;
      if (Math.abs(dx) > dist + 2 || Math.abs(dz) > dist + 2) continue;
      const ahead = dx * fx + dz * fz;
      const side = Math.abs(dx * -fz + dz * fx);
      if (ahead > -0.5 && ahead < dist && side < lat) return true;
    }
    return false;
  }

  update(dt, time) {
    const game = this.game, world = game.world;
    const player = game.player;
    const pp = player ? player.getPos() : { x: 0, z: 0 };
    const loops = world.pedLoops;
    let spriteIdx = 0;

    // vehicle-vs-ped checks (player only, plus visual knockdowns for any fast car)
    const cars = game.vehicles.vehicles;
    for (const p of this.peds) if (p.noHitT > 0) p.noHitT -= dt;

    for (let vi = 0; vi < cars.length; vi++) {
      const v = cars[vi];
      if (v.destroyed) continue;
      const sp = v.absSpeed();
      if (sp < 3.2) continue;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx;
      const halfL = v.spec.len * 0.5 + 0.35, halfW = v.spec.wid * 0.5 + 0.3;
      for (const p of this.peds) {
        if (!p.active || p.state === 'fall' || p.noHitT > 0) continue;
        const dx = p.x - v.pos.x, dz = p.z - v.pos.y;
        if (dx * dx + dz * dz > (halfL + 2) * (halfL + 2)) continue;
        const lx = dx * rx + dz * rz, lz = dx * fx + dz * fz;
        if (Math.abs(lx) < halfW && Math.abs(lz) < halfL) {
          // knock down
          p.state = 'fall'; p.fallT = 2.6; p.fallAngle = 0; p.noHitT = 4;
          p.kbx = v.vx * 0.6 + lx * 2.0; p.kbz = v.vz * 0.6 + lz * 2.0;
          p.threatX = v.pos.x; p.threatZ = v.pos.y;
          const impact = { x: p.x, y: 0.8, z: p.z };
          game.fx.sparkBurst(impact, { count: 6, speed: 4, color: 0xffffff, life: 0.3, y: 1.1, up: 0.4 });
          game.audio.playYelp(0.7);
          if (v === player.currentVehicle) game.onPlayerHitPed(p, v, sp);
          else if (v.kind === 'police' || v.kind === 'truck') { /* cops knock slightly fewer; still fun */ }
        }
      }
    }

    for (const p of this.peds) {
      if (!p.active) continue;
      // recycle far pedestrians (skip the nosy neighbour near the start, never recycle slot 0 before mission ends)
      const dPlayer = Math.hypot(p.x - pp.x, p.z - pp.z);
      if (dPlayer > 150 && p.i !== 0 && p.state === 'walk' && Math.random() < 0.02) {
        // find loop 40..95m from player
        for (let tries = 0; tries < 6; tries++) {
          const li = Math.floor(Math.random() * loops.length);
          const loop = loops[li];
          if (Math.hypot(loop.cx - pp.x, loop.cz - pp.z) < 38 || Math.hypot(loop.cx - pp.x, loop.cz - pp.z) > 105) continue;
          const per = this._loopPerim(loop);
          this._respawnAtLoop(p, li, Math.random() * per, Math.random() < 0.5 ? 1 : -1);
          break;
        }
      }

      let legSwing = 0, armL = 0, armR = 0, armLZ = 0.08, armRZ = -0.08, bob = 0, lean = 0;
      if (p.state === 'walk') {
        if (p.idleT > 0 && p.idleT < 1e9) { /* idle countdown handled below */ }
        if (p.idleT <= 0) {
          // pause at the spot
          p.idleT = this.rng.range(2, 6);
          p.state = 'idle'; p.timer = this.rng.range(1.2, 3.4);
        } else {
          p.idleT -= dt;
          p.s += p.dir * p.speed * dt;
          this._advanceOnLoop(p);
          const spdN = p.speed / 1.6;
          p.phase += dt * (5.6 * p.speed);
          legSwing = Math.sin(p.phase) * 0.58; armL = -Math.sin(p.phase) * 0.5; armR = Math.sin(p.phase) * 0.5;
          bob = Math.abs(Math.cos(p.phase)) * 0.035;
        }
      } else if (p.state === 'idle') {
        p.timer -= dt;
        if (p.timer <= 0) { p.state = 'walk'; p.idleT = this.rng.range(2, 7); }
        armLZ = 0.1; armRZ = -0.1;
      } else if (p.state === 'call') {
        p.callT -= dt;
        // phone hand up to ear
        armR = -2.55; armRZ = -0.32; armLZ = 0.14;
        lean = 0.04 * Math.sin(time * 9 + p.i);
        if (p.callT <= 0) {
          if (!p.called) {
            p.called = true;
            if (this.onCallPolice) this.onCallPolice(p, p.threatX, p.threatZ);
          }
          p.state = 'panic'; p.panicT = 4.5 + Math.random() * 2.5; p.called = true; p.speed = 4.8 + Math.random() * 1.0;
        }
      } else if (p.state === 'panic') {
        p.panicT -= dt;
        let dx = p.x - p.threatX, dz = p.z - p.threatZ;
        let dl = Math.hypot(dx, dz);
        if (dl < 0.5) { const a = Math.random() * TAU; dx = Math.cos(a); dz = Math.sin(a); dl = 1; }
        dx /= dl; dz /= dl;
        // steer around blockers / walls
        const nx = p.x + dx * p.speed * dt, nz = p.z + dz * p.speed * dt;
        const res = world.resolveCircle(nx, nz, 0.34);
        p.x = res.x; p.z = res.z;
        // if stuck (barely moved), slide sideways
        if (Math.abs(res.x - nx) + Math.abs(res.z - nz) > 0.02) {
          const sideA = Math.atan2(dz, dx) + (p.dir > 0 ? 1.2 : -1.2);
          p.threatX = p.x - Math.cos(sideA) * 3; p.threatZ = p.z - Math.sin(sideA) * 3;
        }
        const targetYaw = Math.atan2(dx, dz);
        p.yaw += angNorm(targetYaw - p.yaw) * Math.min(1, dt * 10);
        p.phase += dt * 13.5;
        legSwing = Math.sin(p.phase) * 0.9; armL = -Math.sin(p.phase) * 0.7; armR = Math.sin(p.phase) * 0.7;
        armLZ = 2.3 + Math.sin(time * 11 + p.i) * 0.22; armRZ = -2.3 - Math.sin(time * 11 + p.i) * 0.22;
        bob = Math.abs(Math.cos(p.phase)) * 0.06; lean = 0.15;
        if (p.panicT <= 0) {
          // settle onto nearest loop
          let bl = 0, bd = 1e9;
          for (let li = 0; li < loops.length; li++) { const l = loops[li]; const d = (l.cx - p.x) ** 2 + (l.cz - p.z) ** 2; if (d < bd) { bd = d; bl = li; } }
          const nr = this._nearestOnLoop(loops[bl], p.x, p.z);
          p.loop = bl; p.s = nr.s; p.speed = p.baseSpeed; p.state = 'walk'; p.idleT = this.rng.range(1.5, 5);
          p.x = nr.x; p.z = nr.z;
          const pt = this._loopPoint(loops[bl], p.s + p.dir * 0.2);
          p.yaw = Math.atan2((pt.x - nr.x) * p.dir, (pt.z - nr.z) * p.dir);
        }
      } else if (p.state === 'fall') {
        p.fallT -= dt;
        p.fallAngle = lerp(p.fallAngle, -Math.PI / 2 * 0.92, Math.min(1, dt * 9));
        p.x += p.kbx * dt; p.z += p.kbz * dt;
        const dr = Math.exp(-3.5 * dt); p.kbx *= dr; p.kbz *= dr;
        const res = world.resolveCircle(p.x, p.z, 0.4); p.x = res.x; p.z = res.z;
        armLZ = 1.3; armRZ = -1.3; armL = -0.3; armR = -0.3; legSwing = 0.12;
        if (p.fallT <= 0) {
          p.state = 'panic'; p.panicT = 5.0; p.fallAngle = 0; p.speed = 5.0; p.noHitT = 1.0;
        }
      }

      if (p.state === 'walk' || p.state === 'idle') {
        // keep on ground
        const gy = world.groundY(p.x, p.z);
        p.y = gy;
      } else p.y = world.groundY(p.x, p.z);

      // Call indicator sprite
      if (p.state === 'call' && spriteIdx < this.callSprites.length) {
        const s = this.callSprites[spriteIdx++];
        s.visible = true; s.position.set(p.x, p.y + 2.35 + Math.sin(time * 8 + p.i) * 0.08, p.z);
      }

      this._writeInstance(p, { legSwing, armL, armR, armLZ, armRZ, bob, lean, time });
    }

    // hide unused call sprites
    for (let k = spriteIdx; k < this.callSprites.length; k++) this.callSprites[k].visible = false;
    // clear matrices of unused slots
    for (let i = this.peds.length; i < MAX_PEDS; i++) {
      for (const key in this.meshes) { this.meshes[key].setMatrixAt(i, this._zero); this.meshes[key].instanceMatrix.needsUpdate = true; }
    }
    for (const key in this.meshes) this.meshes[key].instanceMatrix.needsUpdate = true;
  }

  _advanceOnLoop(p) {
    if (p.loop < 0) return;
    const loop = this.game.world.pedLoops[p.loop];
    const per = this._loopPerim(loop);
    p.s = ((p.s % per) + per) % per;
    const pt = this._loopPoint(loop, p.s);
    const res = this.game.world.resolveCircle(pt.x, pt.z, 0.3);
    p.x = res.x; p.z = res.z;
    const ty = Math.atan2(pt.dx * p.dir, pt.dz * p.dir);
    p.yaw = p.yaw + angNorm(ty - p.yaw) * 0.25;
  }

  _writeInstance(p, { legSwing, armL, armR, armLZ, armRZ, bob, lean, time }) {
    const s = p.scale;
    const e = this._e, q = this._q, v = this._v, rootM = this._rootM, partM = this._partM, meshes = this.meshes;
    // root: pos + yaw
    e.set(0, p.yaw, 0); q.setFromEuler(e);
    v.set(p.x, p.y, p.z);
    rootM.compose(v, q, this._v2.set(s, s, s));
    if (p.fallAngle !== 0) {
      e.set(p.fallAngle, 0, 0); q.setFromEuler(e);
      partM.compose(v.set(0, 0.15, 0), q, this._v2.set(1, 1, 1));
      rootM.multiply(partM);
    }
    const setPart = (mesh, ox, oy, oz, rx, rz = 0) => {
      e.set(rx, 0, rz); q.setFromEuler(e);
      partM.compose(v.set(ox, oy, oz), q, this._v2.set(1, 1, 1));
      partM.premultiply(rootM);
      mesh.setMatrixAt(p.i, partM);
    };
    const hipY = 0.82 * s;
    // torso & head (bob + lean)
    e.set(lean, p.state === 'call' ? 0.25 * Math.sin(time * 5 + p.i) : 0, 0); q.setFromEuler(e);
    partM.compose(v.set(0, (1.16 + bob) * s, 0), q, this._v2.set(1, 1, 1)); partM.premultiply(rootM);
    meshes.torso.setMatrixAt(p.i, partM);
    const headY = 1.67 + bob, headX = Math.sin(lean) * 0.3;
    partM.compose(v.set(lean * 0.3, headY * s, headX * s * 0), q.identity(), this._v2.set(1, 1, 1)); partM.premultiply(rootM);
    meshes.head.setMatrixAt(p.i, partM);
    // hair
    e.set(0, 0, 0); q.setFromEuler(e);
    partM.compose(v.set(lean * 0.3, (headY + 0.135) * s, -0.015 * s), q, this._v2.set(1, 1, 1)); partM.premultiply(rootM);
    meshes.hair.setMatrixAt(p.i, partM);
    // arms
    setPart(meshes.armL, 0.265 * s, (1.43 + bob) * s, 0, armL, armLZ);
    setPart(meshes.armR, -0.265 * s, (1.43 + bob) * s, 0, armR, armRZ);
    // legs
    const legY = hipY;
    setPart(meshes.legL, 0.105 * s, legY, 0, legSwing);
    setPart(meshes.legR, -0.105 * s, legY, 0, -legSwing);
    // shoes follow leg swings (geometry is already positioned at the foot in leg space)
    setPart(meshes.shoeL, 0.105 * s, legY, 0, legSwing);
    setPart(meshes.shoeR, -0.105 * s, legY, 0, -legSwing);
  }
}

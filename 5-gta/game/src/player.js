// ============================================================================
// MIRAGE BAY — Rico Vega: on-foot controls, vehicle theft, camera, Overdrive
// ============================================================================
import * as THREE from 'three';
import { START, SPEED_KMH, TOWER_POS } from './config.js';
import { clamp, lerp, damp, dampAngle, angNorm, rayAABB, TAU } from './utils.js';
import { buildCharacter, animateCharacter, CHARACTER_OPTS, resetPose } from './characters.js';

export class Player {
  constructor(game) {
    this.game = game;
    this.rig = buildCharacter(CHARACTER_OPTS.rico);
    this.rig.group.position.set(START.x, 0.1, START.z);
    this.rig.group.rotation.y = START.yaw;
    game.scene.add(this.rig.group);

    this.pos = new THREE.Vector2(START.x, START.z);
    this.vel = { x: 0, z: 0 };
    this.yaw = START.yaw;
    this.vy = 0; this.onGround = true; this.jumpY = 0.1; this.groundY = 0.1;
    this.health = 100; this.maxHealth = 100; this.lastDamageT = -99;
    this.currentVehicle = null;
    this.invulnerable = false;
    this.enterCd = 0; this.lookIdle = 99; this.speed = 0; this.stepT = 0;

    this.camYaw = START.yaw + 0.0; this.camPitch = 0.27; this.fov = 58;
    this.camPos = new THREE.Vector3(START.x, 3.2, START.z + 6); this.camLook = new THREE.Vector3(START.x, 1.5, START.z - 2);
    this.camInit = false;

    // Overdrive
    this.overdriveUnlocked = false;
    this.odCharge = 0;
    this.boostTimer = 0;
    this.odCooldown = 0;
    this.overdriveUsed = 0;

    this._tmpA = new THREE.Vector3(); this._tmpB = new THREE.Vector3();
    this._trailT = 0;
    this.rig.phase = 0;
  }

  get onFoot() { return !this.currentVehicle; }

  getPos() {
    const v = this.currentVehicle;
    return v ? { x: v.pos.x, z: v.pos.y } : { x: this.pos.x, z: this.pos.y };
  }
  getVel() {
    const v = this.currentVehicle;
    return v ? { x: v.vx, z: v.vz } : { x: this.vel.x, z: this.vel.z };
  }
  getAimPoint() {
    const v = this.currentVehicle;
    if (v) return { x: v.pos.x, y: 1.0, z: v.pos.y };
    const baseY = this.onGround ? this.groundY : this.jumpY;
    return { x: this.pos.x, y: baseY + 1.15, z: this.pos.y };
  }
  isVisibleToCops() { return true; }
  onFootMovingFast() { return this.onFoot && Math.hypot(this.vel.x, this.vel.z) > 6.4; }

  // ------------------------------------------------------------------ state changes
  resetAt(x, z, yaw, { health = 100 } = {}) {
    if (this.currentVehicle) this._detachFromVehicle();
    this.pos.set(x, z); this.yaw = yaw; this.camYaw = yaw; this.camPitch = 0.27;
    this.vel.x = 0; this.vel.z = 0; this.vy = 0; this.onGround = true;
    this.groundY = this.game.world.groundY(x, z); this.jumpY = this.groundY;
    this.health = health; this.lastDamageT = -99;
    this.rig.group.visible = true; resetPose(this.rig);
    this.enterCd = 0.3; this.camInit = false; this.boostTimer = 0;
  }

  _detachFromVehicle() {
    const v = this.currentVehicle;
    if (!v) return;
    v.driver = null; v.isPlayer = false; v.underglowOn = false; v.boostActive = false; v.sirenOn = false;
    v.setInput(0, 0, true);
    const i = this.game.police.cops.indexOf(v); if (i >= 0) this.game.police.cops.splice(i, 1);
    this.currentVehicle = null; this.rig.group.visible = true;
  }

  enterVehicle(v, { silent = false, skipEvents = false } = {}) {
    const g = this.game;
    if (this.currentVehicle) this._detachFromVehicle();
    // remove from police registry if it was a patrol / cop car
    const ci = g.police.cops.indexOf(v); if (ci >= 0) g.police.cops.splice(ci, 1);
    this.currentVehicle = v;
    v.driver = 'player'; v.isPlayer = true; v.ai = null; v.isCop = false; v.kind = 'stolen'; v.hold = false; v.sirenOn = false;
    v.underglowOn = this.overdriveUnlocked;
    this.rig.group.visible = false;
    this.pos.set(v.pos.x, v.pos.y); this.yaw = v.yaw; this.camYaw = v.yaw; this.camPitch = 0.25;
    this.enterCd = 0.35;
    if (!silent) {
      g.audio.playDoor();
      if (!skipEvents) g.onPlayerEnteredVehicle(v, false);
    }
  }

  exitVehicle({ silent = false } = {}) {
    const g = this.game, v = this.currentVehicle;
    if (!v) return;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx;
    const off = v.spec.wid / 2 + 0.8;
    // prefer the left side (local +X), fall back to right
    let px = v.pos.x - rx * off, pz = v.pos.y - rz * off;
    let res = g.world.resolveCircle(px, pz, 0.42);
    if (!g.world.isOnLand(res.x, res.z)) {
      px = v.pos.x + rx * off; pz = v.pos.y + rz * off;
      res = g.world.resolveCircle(px, pz, 0.42);
    }
    const vvx = v.vx, vvz = v.vz;
    this._detachFromVehicle();
    this.pos.set(res.x, res.z); this.yaw = v.yaw; this.camYaw = v.yaw;
    this.vel.x = vvx * 0.35; this.vel.z = vvz * 0.35; this.vy = 0; this.onGround = true;
    this.groundY = g.world.groundY(res.x, res.z); this.jumpY = this.groundY;
    this.enterCd = 0.4; this.boostTimer = 0;
    if (!silent) { g.audio.playDoor(); g.onPlayerExitedVehicle(v); }
  }

  tryInteract() {
    const g = this.game;
    if (this.enterCd > 0 || g.mission.inCutscene) return;
    if (this.currentVehicle) {
      const v = this.currentVehicle;
      if (v.absSpeed() > 17) { g.ui.toast('Too fast to bail out!', '', '⚠', 1300); return; }
      this.exitVehicle();
      return;
    }
    if (g.mode !== 'play') return;
    const v = g.vehicles.findNearestVehicle(this.pos.x, this.pos.y, 3.2);
    if (!v) return;
    if (v.kind === 'truck') { g.ui.toast('VEX-1 is armoured. You need Overdrive — or a bigger truck.', 'cyan', '🛡', 2200); return; }
    const wasOccupied = !!v.ai && v.driver === 'ai';
    const wasCop = v.kind === 'police' || v.kind === 'patrol' || v.spec.isCop;
    if (wasOccupied) {
      // carjack: pull the driver out
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx;
      const dx = this.pos.x - v.pos.x, dz = this.pos.y - v.pos.y;
      const side = (dx * rx + dz * rz) >= 0 ? 1 : -1; // +1 = right side (local -X?) whatever, on the player's side
      const ox = v.pos.x + rx * side * (v.spec.wid / 2 + 1.0), oz = v.pos.y + rz * side * (v.spec.wid / 2 + 1.0);
      const res = g.world.resolveCircle(ox, oz, 0.4);
      const copColors = { skin: 0xd9a273, shirt: 0x27447a, pants: 0x13203c, hair: 0x2a2018, shoe: 0x101014 };
      g.peds.spawnDriver(res.x, res.z, { x: v.pos.x, z: v.pos.y }, wasCop ? copColors : null);
      g.audio.playYelp(0.9);
      v.ai = null; v.hold = false; v.sirenOn = false;
      g.stats.carjacks++;
      if (wasCop) { g.police.notifyCrime('copCar', { x: v.pos.x, z: v.pos.y }, { direct: true }); g.ui.toast('CARJACKED A POLICE CRUISER', 'red', '🚨', 2000); }
      else { g.police.notifyCrime('carjack', { x: v.pos.x, z: v.pos.y }); g.radio.emit('carjack', { car: v.colorName + ' ' + v.spec.name }); }
    } else {
      const pos = { x: v.pos.x, z: v.pos.y };
      g.audio.playAlarm();
      g.stats.carsStolen++;
      if (v.spec.isCop) {
        g.police.notifyCrime('copCar', pos, {});
        g.radio.emit('copCar', {});
        g.ui.toast('STOLE A POLICE CRUISER', 'red', '🚨', 1900);
      } else {
        g.police.notifyCrime('gta', pos, {});
        const ev = v.type === 'taco' ? 'taco' : v.type === 'limo' ? 'limo' : v.type === 'sport' ? 'sport' : 'gta';
        g.radio.emit(ev, { car: v.colorName + ' ' + v.spec.name });
      }
    }
    this.enterVehicle(v, { skipEvents: false });
  }

  // ------------------------------------------------------------------ overdrive
  unlockOverdrive(charge = 100) {
    this.overdriveUnlocked = true; this.odCharge = clamp(charge, 0, 100);
    if (this.currentVehicle) this.currentVehicle.underglowOn = true;
  }
  addCharge(n) {
    if (!this.overdriveUnlocked) return;
    this.odCharge = clamp(this.odCharge + n, 0, 100);
  }
  tryOverdrive() {
    const g = this.game, v = this.currentVehicle;
    if (!v || g.mode !== 'play' || g.mission.inCutscene) return false;
    if (!this.overdriveUnlocked) { g.ui.toast('MIRAGE OVERDRIVE offline — finish the job to unlock it.', 'cyan', '⚡', 1800); return false; }
    if (this.odCooldown > 0) return false;
    if (this.odCharge < 50) { g.audio.playBoostFail(); g.ui.toast(`Overdrive charging… ${Math.floor(this.odCharge)}%`, 'cyan', '⚡', 1200); return false; }
    this.odCharge -= 50; this.boostTimer = 3.4; this.odCooldown = 1.0; v.boostActive = true;
    this.overdriveUsed++;
    const pos = { x: v.pos.x, z: v.pos.y };
    g.fx.empPulse(pos, 32);
    g.fx.addShake(0.65);
    g.audio.playOverdrive();
    const copsHit = g.police.onEmp(pos, 32, v);
    g.vehicles.onEmp(pos, 32, v);
    g.mission.onEmp(pos, 32);
    g.stats.overdrives++;
    g.radio.emit('boost', {});
    g.ui.flashVignette('boost', 0.9);
    if (copsHit > 0) g.ui.toast(`OVERDRIVE PULSE — ${copsHit} police unit${copsHit > 1 ? 's' : ''} fried!`, 'cyan', '⚡', 2000);
    else g.ui.toast('MIRAGE OVERDRIVE!', 'cyan', '⚡', 1700);
    return true;
  }

  onNearMiss() {
    this.game.audio.playNearMiss();
    if (!this.overdriveUnlocked) return;
    const before = this.odCharge;
    this.addCharge(18);
    if (this.odCharge > before + 0.5 && this.odCharge < 99.5) this.game.ui.toast('NEAR MISS  +18% OVERDRIVE', 'cyan', '⚡', 1300);
  }

  // ------------------------------------------------------------------ damage
  takeShotDamage(amount, cop = null) {
    if (this.invulnerable) return;
    const g = this.game;
    if (this.currentVehicle) {
      const v = this.currentVehicle;
      g.vehicles.damageVehicle(v, amount, 'shots');
      g.fx.sparkBurst({ x: v.pos.x, z: v.pos.y }, { count: 7, speed: 5, color: 0xffd27a, life: 0.35, y: 1.0, up: 0.4 });
      g.fx.addShake(0.16);
      g.ui.flashVignette('hit', 0.65);
    } else {
      this.health -= amount; this.lastDamageT = g.time;
      g.fx.flashScreen(0.14, '#ff3040'); g.fx.addShake(0.3); g.audio.playThump(0.3);
      g.ui.flashVignette('hit', 0.75);
      g.ui.damagePulse();
      if (this.health <= 0) { this.health = 0; g.onWasted(cop ? 'SHOT BY MIRAGE BAY PD' : 'WASTED'); }
    }
  }
  takeDamage(amount, reason = '') {
    if (this.invulnerable) return;
    const g = this.game;
    if (this.currentVehicle) { g.vehicles.damageVehicle(this.currentVehicle, amount, reason); return; }
    this.health -= amount; this.lastDamageT = g.time;
    g.ui.flashVignette('hit', 0.7); g.audio.playThump(0.3);
    if (this.health <= 0) { this.health = 0; g.onWasted(reason || 'WASTED'); }
  }

  // ------------------------------------------------------------------ vehicle input
  fillVehicleInput(v) {
    const inp = this.game.input;
    const th = ((inp.isDown('KeyW') || inp.isDown('ArrowUp')) ? 1 : 0) - ((inp.isDown('KeyS') || inp.isDown('ArrowDown')) ? 1 : 0);
    const st = ((inp.isDown('KeyA') || inp.isDown('ArrowLeft')) ? 1 : 0) - ((inp.isDown('KeyD') || inp.isDown('ArrowRight')) ? 1 : 0);
    const hb = inp.isDown('Space');
    const boost = this.boostTimer > 0 && this.overdriveUnlocked;
    // Mirage firmware: once Overdrive is injected, every ride unlocks extra top end
    const fw = this.overdriveUnlocked ? Math.max(1.16, 37 / v.spec.maxSpeed) : 1;
    v.setInput(th, st, hb, boost, fw);
  }

  // ------------------------------------------------------------------ per-frame update
  update(dt, input, time) {
    const g = this.game;
    if (this.enterCd > 0) this.enterCd -= dt;
    if (this.odCooldown > 0) this.odCooldown -= dt;
    if (this.boostTimer > 0) {
      this.boostTimer -= dt;
      if (this.currentVehicle) { this.currentVehicle.boostActive = this.boostTimer > 0; }
    }
    const sens = 0.0026;
    if (input.mouseDX || input.mouseDY) {
      this.camYaw -= input.mouseDX * sens;
      const pit = this.camPitch + input.mouseDY * sens * 0.8;
      this.camPitch = clamp(pit, 0.04, 0.85);
      this.lookIdle = 0;
    } else this.lookIdle += dt;

    if (g.mission.inCutscene) return;

    const v = this.currentVehicle;
    if (v) {
      // ---- driving
      this.fillVehicleInput(v);
      if (this.lookIdle > 0.85) this.camYaw = dampAngle(this.camYaw, v.yaw, 3.4, dt);
      this.camPitch = damp(this.camPitch, 0.25, 1.2, dt) + 0; // slowly settle
      this.pos.set(v.pos.x, v.pos.y); this.yaw = v.yaw;
      this.rig.group.visible = false;
      this.boostTimer = Math.max(0, this.boostTimer);
      // passive overdrive charge
      if (this.overdriveUnlocked) {
        let gain = 0.45;
        if (v.drifting) gain += 10;
        if (g.police.wanted > 0) gain += 3.2;
        this.addCharge(gain * dt);
      }
      // boost trail sparks
      if (v.boostActive) {
        this._trailT -= dt;
        if (this._trailT <= 0) {
          this._trailT = 0.035;
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
          const bx = v.pos.x - fx * v.spec.len * 0.5, bz = v.pos.y - fz * v.spec.len * 0.5;
          g.fx.spark(bx + (Math.random() - 0.5) * 1.2, 0.4 + Math.random() * 0.3, bz + (Math.random() - 0.5) * 1.2,
            -fx * 5 + (Math.random() - 0.5) * 2, 0.6 + Math.random(), -fz * 5 + (Math.random() - 0.5) * 2,
            { life: 0.32, size: 0.34, color: Math.random() < 0.5 ? 0x27e6ff : 0xd4fbff, grav: 2, drag: 1.5, floor: -2 });
        }
      }
      // boundary bump effect on foot health etc. handled by game
    } else {
      // ---- on foot
      const inF = ((input.isDown('KeyW') || input.isDown('ArrowUp')) ? 1 : 0) - ((input.isDown('KeyS') || input.isDown('ArrowDown')) ? 1 : 0);
      const inR = ((input.isDown('KeyD') || input.isDown('ArrowRight')) ? 1 : 0) - ((input.isDown('KeyA') || input.isDown('ArrowLeft')) ? 1 : 0);
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), rx = -fz, rz = fx;
      let mx = fx * inF + rx * inR, mz = fz * inF + rz * inR;
      const ml = Math.hypot(mx, mz);
      const sprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
      const maxSp = sprint ? 7.1 : 4.35;
      if (ml > 0.01) {
        mx /= ml; mz /= ml;
        this.vel.x = damp(this.vel.x, mx * maxSp, 13, dt);
        this.vel.z = damp(this.vel.z, mz * maxSp, 13, dt);
        this.yaw = dampAngle(this.yaw, Math.atan2(mx, mz), 13, dt);
      } else {
        this.vel.x = damp(this.vel.x, 0, 13, dt); this.vel.z = damp(this.vel.z, 0, 13, dt);
      }
      const world = g.world;
      let nx = this.pos.x + this.vel.x * dt, nz = this.pos.y + this.vel.z * dt;
      const res = world.resolveCircle(nx, nz, 0.42);
      if (Math.abs(res.x - nx) > 0.002) this.vel.x *= 0.3;
      if (Math.abs(res.z - nz) > 0.002) this.vel.z *= 0.3;
      this.pos.x = res.x; this.pos.y = res.z;
      const gy = world.groundY(this.pos.x, this.pos.y);
      if (input.wasPressed('Space') && this.onGround) { this.vy = 5.9; this.onGround = false; g.audio.playJump(); }
      if (!this.onGround) {
        this.vy -= 17.5 * dt; this.jumpY += this.vy * dt;
        if (this.jumpY <= gy) { this.jumpY = gy; this.onGround = true; this.vy = 0; g.audio.playLand(); }
      } else {
        // smooth ground step
        this.jumpY = damp(this.jumpY, gy, 18, dt);
        if (Math.abs(this.jumpY - gy) < 0.01) this.jumpY = gy;
      }
      this.groundY = gy;
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      // footsteps
      if (this.onGround && this.speed > 0.8) {
        this.stepT -= dt;
        if (this.stepT <= 0) { this.stepT = sprint ? 0.27 : 0.4; g.audio.playFootstep(gy > 0.06 && this.pos.y > 190); }
      } else this.stepT = 0.12;
      // mesh
      this.rig.group.position.set(this.pos.x, this.onGround ? this.jumpY : this.jumpY, this.pos.y);
      this.rig.group.rotation.y = this.yaw;
      animateCharacter(this.rig, { speed: this.speed, dt, time, airborne: !this.onGround, vy: this.vy });
      // auto-follow camera only when running straight forward (keeps strafing predictable)
      if (this.speed > 1.2 && this.lookIdle > 0.9 && inF > 0 && inR === 0) this.camYaw = dampAngle(this.camYaw, this.yaw, 1.5, dt);
      // slow foot charge trickle
      if (this.overdriveUnlocked) this.addCharge(0.25 * dt);
    }
    // heal over time
    if (this.health < this.maxHealth && time - this.lastDamageT > 6) this.health = Math.min(this.maxHealth, this.health + 5.5 * dt);
  }

  // ------------------------------------------------------------------ interaction prompt info
  getPrompt() {
    const g = this.game;
    if (g.mode !== 'play' || g.mission.inCutscene) return null;
    if (this.currentVehicle) {
      if (this.enterCd > 0.2) return null;
      const spd = Math.round(this.currentVehicle.absSpeed() * SPEED_KMH);
      return { html: `<span class="pkey">F</span> EXIT VEHICLE`, cls: '' };
    }
    const v = g.vehicles.findNearestVehicle(this.pos.x, this.pos.y, 3.2);
    if (!v) return null;
    if (v.kind === 'truck') return { html: `<span class="pkey">F</span> VEX-1 <span class="pdim">— armoured. EMP it.</span>`, cls: 'cop' };
    const occ = !!v.ai && v.driver === 'ai';
    const cop = v.kind === 'police' || v.kind === 'patrol' || v.spec.isCop;
    const nm = v.spec.name.toUpperCase();
    if (occ) return { html: `<span class="pkey">F</span> ${cop ? 'CARJACK CRUISER' : 'CARJACK'} <span class="pdim">· ${v.colorName} ${nm}</span>`, cls: cop ? 'cop' : 'accent' };
    return { html: `<span class="pkey">F</span> STEAL ${nm} <span class="pdim">· ${v.colorName}</span>`, cls: cop ? 'cop' : 'accent' };
  }

  // ------------------------------------------------------------------ camera
  _collideCamera(pivot, desired) {
    const dx = desired.x - pivot.x, dy = desired.y - pivot.y, dz = desired.z - pivot.z;
    const maxT = Math.hypot(dx, dy, dz);
    let best = 1;
    const cols = this.game.world.losColliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (pivot.x + dx < c.x1 - 1 || pivot.x > c.x2 + 1 || pivot.z + dz < c.z1 - 1 || pivot.z > c.z2 + 1) {
        // coarse reject along the segment bounding box
        const minx = Math.min(pivot.x, desired.x), maxx = Math.max(pivot.x, desired.x), minz = Math.min(pivot.z, desired.z), maxz = Math.max(pivot.z, desired.z);
        if (maxx < c.x1 || minx > c.x2 || maxz < c.z1 || minz > c.z2) continue;
      }
      const t = rayAABB(pivot.x, pivot.y, pivot.z, dx, dy, dz, c.x1, 0, c.z1, c.x2, c.y1 + 1.5, c.z2, 1);
      if (t < 1) { const tt = Math.max(0.07, t - 0.05 / Math.max(1, maxT) * 5); if (tt < best) best = tt; }
    }
    return best;
  }

  updateCamera(camera, dt, time) {
    const g = this.game;
    let targetFov = 58;
    let pivotX, pivotY, pivotZ, desiredX, desiredY, desiredZ, lookX, lookY, lookZ;
    const v = this.currentVehicle;
    if (v) {
      const ratio = clamp(Math.abs(v.speed) / v.spec.maxSpeed, 0, 1.25);
      const boost = v.boostActive ? 1 : 0;
      const dist = 8.2 + ratio * 2.7 + boost * 1.4;
      const pitch = clamp(this.camPitch + ratio * 0.035, 0.07, 0.8);
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      pivotX = v.pos.x; pivotY = 1.35; pivotZ = v.pos.y;
      desiredX = pivotX - fx * cp * dist; desiredY = pivotY + sp * dist + 0.35; desiredZ = pivotZ - fz * cp * dist;
      // look slightly ahead of the car along its heading
      const cfx = Math.sin(v.yaw), cfz = Math.cos(v.yaw);
      lookX = v.pos.x + cfx * (2.2 + ratio * 3.2); lookY = 1.3 + 0.25 * ratio; lookZ = v.pos.y + cfz * (2.2 + ratio * 3.2);
      targetFov = 62 + ratio * 13 + boost * 9;
    } else {
      const baseY = this.jumpY;
      const dist = 5.8;
      const pitch = clamp(this.camPitch, 0.04, 0.85);
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      pivotX = this.pos.x; pivotY = baseY + 1.45; pivotZ = this.pos.y;
      desiredX = pivotX - fx * cp * dist; desiredY = pivotY + sp * dist; desiredZ = pivotZ - fz * cp * dist;
      lookX = pivotX + fx * 1.4; lookY = pivotY + 0.05; lookZ = pivotZ + fz * 1.4;
      targetFov = 58 + clamp(this.speed / 7.1, 0, 1) * 3;
    }
    // camera collision
    this._tmpA.set(pivotX, pivotY, pivotZ); this._tmpB.set(desiredX, desiredY, desiredZ);
    const t = this._collideCamera(this._tmpA, this._tmpB);
    if (t < 1) {
      desiredX = pivotX + (desiredX - pivotX) * t;
      desiredY = pivotY + (desiredY - pivotY) * t;
      desiredZ = pivotZ + (desiredZ - pivotZ) * t;
      // if we had to pull in very close, lift the camera over the shoulder instead of clipping the hero
      if (t < 0.34) desiredY += (0.34 - t) * (v ? 4.5 : 7.0);
    }
    if (!this.camInit) {
      this.camPos.set(desiredX, desiredY, desiredZ); this.camLook.set(lookX, lookY, lookZ); this.camInit = true; this.fov = targetFov;
    } else {
      const kp = 1 - Math.exp(-(v ? 10 : 13) * dt);
      const kl = 1 - Math.exp(-(v ? 12 : 15) * dt);
      this.camPos.x = lerp(this.camPos.x, desiredX, kp); this.camPos.y = lerp(this.camPos.y, desiredY, kp); this.camPos.z = lerp(this.camPos.z, desiredZ, kp);
      this.camLook.x = lerp(this.camLook.x, lookX, kl); this.camLook.y = lerp(this.camLook.y, lookY, kl); this.camLook.z = lerp(this.camLook.z, lookZ, kl);
      this.fov = damp(this.fov, targetFov, 5, dt);
    }
    camera.position.copy(this.camPos);
    const sh = g.fx.getShakeOffset();
    camera.position.x += sh.x; camera.position.y += sh.y;
    camera.lookAt(this.camLook);
    if (Math.abs(camera.fov - this.fov) > 0.02) { camera.fov = this.fov; camera.updateProjectionMatrix(); }
  }
}

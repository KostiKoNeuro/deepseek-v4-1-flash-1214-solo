// ============================================================================
// MIRAGE BAY — "SPECIAL DELIVERY": story mission, twists & cutscenes
// ============================================================================
import * as THREE from 'three';
import {
  START, PIER_MARK, TOWER_POS, TOWER_MARK, LIGHTHOUSE, FERRIS, CAR_TYPES,
} from './config.js';
import { clamp, damp, makeRng, glowTexture, TAU } from './utils.js';
import { buildCharacter, animateCharacter, CHARACTER_OPTS, resetPose } from './characters.js';
import { AIDriver } from './ai.js';

const TRUCK_PATH = [
  [30, -57.8], [60, -57.8], [120, -57.8], [165, -57.8],
  [168.5, -57.2], [174.2, -54.4], [177.4, -48.0], [177.9, -37.0],
  [177.8, 22], [177.8, 90], [177.8, 140], [177.8, 181], [176.4, 191.2],
];

const fmtTime = (sec) => {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

export class Mission {
  constructor(game) {
    this.game = game;
    this.phase = 'title';       // title | intro | pickup | handoff | escape | tower | chase | finale | done | free
    this.inCutscene = false;
    this.cut = null;
    this.checkpoint = 0;
    this.marker = null;
    this.timer = 0;
    this.blackout = false;
    this.truck = null;
    this.truckActive = false;
    this.justFinishedT = 0;
    this.truckRamCd = 0;
    this.hintsT = 0;
    this.phaseT = 0;
    this.failReason = '';
    this._rigs = [];

    // 3D marker
    const mg = new THREE.Group();
    this.markerCol = new THREE.Color('#ffc24b');
    this.mkMatRing = new THREE.MeshBasicMaterial({ color: 0xffc24b, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.mkMatRing2 = new THREE.MeshBasicMaterial({ color: 0xffc24b, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.mkMatBeam = new THREE.MeshBasicMaterial({ color: 0xffc24b, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.mkMatGem = new THREE.MeshBasicMaterial({ color: 0xffc24b, toneMapped: false });
    const ringG = new THREE.RingGeometry(4.35, 5.05, 64); ringG.rotateX(-Math.PI / 2);
    const ring2G = new THREE.RingGeometry(2.0, 2.35, 48); ring2G.rotateX(-Math.PI / 2);
    this.mkRing = new THREE.Mesh(ringG, this.mkMatRing); this.mkRing.position.y = 0.12; this.mkRing.renderOrder = 4;
    this.mkRing2 = new THREE.Mesh(ring2G, this.mkMatRing2); this.mkRing2.position.y = 0.13; this.mkRing2.renderOrder = 4;
    this.mkBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 70, 14, 1, true), this.mkMatBeam); this.mkBeam.position.y = 35; this.mkBeam.renderOrder = 3;
    this.mkGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), this.mkMatGem); this.mkGem.scale.set(1, 1.45, 1); this.mkGem.position.y = 4.4; this.mkGem.renderOrder = 5;
    this.mkGemInner = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); this.mkGemInner.scale.set(1, 1.45, 1); this.mkGem.add(this.mkGemInner);
    mg.add(this.mkRing, this.mkRing2, this.mkBeam, this.mkGem);
    mg.visible = false; game.scene.add(mg);
    this.markerGroup = mg;

    // story characters
    this.vex = this._makeRig(CHARACTER_OPTS.vex);
    this.mika = this._makeRig(CHARACTER_OPTS.mika);
    this.guardA = this._makeRig({ ...CHARACTER_OPTS.mika, cap: true, badge: true, skin: 0xb97f58, hairStyle: 'slick', hair: 0x2a1e16, glasses: 'none', scale: 0.95 });
    this.guardB = this._makeRig({ ...CHARACTER_OPTS.mika, cap: true, badge: true, skin: 0xe0b18c, hairStyle: 'slick', hair: 0x5a3a20, glasses: 'none', scale: 0.98 });
    this.storyCruisers = [];
    this._rigMode = new Map();
    // soft cinematic key light that follows the cutscene camera (lights faces at night)
    this.cutLight = new THREE.PointLight(0xfff1dc, 0, 34, 2);
    this.cutLight.position.set(0, 5, 0);
    game.scene.add(this.cutLight);
    this._cutFwd = new THREE.Vector3();
  }

  _makeRig(opts) {
    const rig = buildCharacter(opts);
    rig.group.visible = false;
    this.game.scene.add(rig.group);
    this._rigs.push(rig);
    return rig;
  }
  _placeRig(rig, x, z, yaw, visible = true, mode = 'idle') {
    rig.group.position.set(x, this.game.world.groundY(x, z), z);
    rig.group.rotation.y = yaw; rig.group.visible = visible; resetPose(rig); this._rigMode.set(rig, mode);
  }
  _hideRigs() {
    for (const r of this._rigs) r.group.visible = false;
    this._rigMode.clear();
  }
  _animateRigs(dt, time) {
    for (const r of this._rigs) {
      if (!r.group.visible) continue;
      const mode = this._rigMode.get(r) || 'idle';
      animateCharacter(r, { speed: 0, dt, time, mode });
    }
  }

  // ============================================================ entry points
  beginStory() {
    const g = this.game;
    g.resetRunState();
    this.phase = 'intro'; this.checkpoint = 0; this.blackout = false; this.truckActive = false; this.timer = 0;
    this._destroyTruck();
    g.player.resetAt(START.x, START.z, START.yaw);
    g.player.overdriveUnlocked = false; g.player.odCharge = 0; g.player.boostTimer = 0;
    g.money = 124; g.ui.setMoneyInstant(124);
    g.env.setNight(0, true);
    g.police.reset(true); g.police.unlock();
    this._startIntroCutscene();
  }

  beginFreeRoam() {
    const g = this.game;
    g.resetRunState();
    this.phase = 'free'; this.checkpoint = 0; this.blackout = false; this.truckActive = false; this.timer = 0;
    this._destroyTruck();
    g.player.resetAt(START.x, START.z, START.yaw);
    g.player.unlockOverdrive(100);
    g.env.setNight(0.0, true);
    g.police.reset(true); g.police.unlock();
    g.money = 500; g.ui.setMoneyInstant(500);
    g.stats = g.freshStats();
    g.mode = 'play';
    g.ui.setCinema(false);
    g.ui.showHud(true);
    g._banner({ small: 'FREE ROAM · NO RULES', big: 'MIRAGE BAY IS YOURS', sub: 'Steal any car · Break the law · Press Q for Overdrive', cls: 'gold', duration: 3600 });
    g.radio.emit('missionStart', {}, { force: true });
  }

  _startIntroCutscene() {
    const g = this.game;
    g.mode = 'intro';
    g.ui.showHud(true); g.ui.setCinema(true);
    this._hideRigs();
    g.ui.clearDialogue();
    g.audio.setMusicTarget(0.5);
    const camStart = { pos: [-148, 46, 150], look: [15, 28, -80], fov: 55 };
    this._startCutscene({
      cameraStart: camStart,
      duration: 11.2,
      steps: [
        { t: 0, cam: { pos: [-150, 44, 152], look: [10, 30, -85], fov: 56 }, cap: ['MIRAGE BAY · 7:42 PM', "Golden hour. <em>Rent's due.</em>"] },
        { t: 3.7, cam: { pos: [-139.5, 1.82, 128.3], look: [-137.9, 1.45, 134.0], fov: 36 }, cap: ['RICO VEGA', 'Courier. Wheelman (self-taught). <em>Currently broke.</em>'] },
        { t: 7.5, cam: { pos: [13, 5.4, 217], look: [-1, 2.2, 244], fov: 50 }, cap: ['TONIGHT', 'One phone call changes <em>everything.</em>'] },
      ],
      onEnd: () => this._beginPickup(),
    });
  }

  _beginPickup() {
    const g = this.game;
    this.phase = 'pickup'; this.checkpoint = 0; this.phaseT = 0;
    this.inCutscene = false; this.cut = null;
    g.mode = 'play';
    g.ui.setCinema(false); g.ui.showHud(true);
    g.player.invulnerable = false; g.player.camInit = false;
    g._banner({ small: 'CHAPTER 1', big: 'SPECIAL DELIVERY', sub: 'Steal a car · Bring it to Pier 9', cls: 'gold', duration: 3400 });
    g.audio.playPhone();
    const lines = [
      ['MIKA', "Rico? It's Mika. I've got a job for you — five grand, ten minutes.", 'mika', 0.7],
      ['RICO', 'Five grand? For what, a kidney?', 'rico', 0.14],
      ['MIKA', 'A delivery. Steal any car you like and bring it to Pier 9. Try not to make a scene.', 'mika', 0.14],
      ['RICO', 'No promises.', 'rico', 0.2],
    ];
    for (const [sp, tx, cls, d] of lines) setTimeout(() => { if (this.phase === 'pickup' && !this.inCutscene) g.ui.dialogue(sp, tx, cls); }, d * 1000);
    g.radio.emit('missionStart', {}, { force: false });
    g.audio.setMusicTarget(0.42);
    g.missionCardFlash();
  }

  // ============================================================ restart / checkpoints
  restartCheckpoint() {
    const g = this.game;
    g.ui.hideFail(); g.ui.clearDialogue(); g.ui.setCinema(false);
    this.inCutscene = false; this.cut = null;
    g.mode = 'play'; g.player.invulnerable = false; g.player.health = 100; g.player.lastDamageT = -99;
    g.player.camInit = false;
    g.police.clearAllCops(); g.police.chaseCap = 6;
    this._hideRigs(); this._removeStoryCruisers();
    this.failReason = '';
    g.ui.showHud(true);
    if (this.checkpoint <= 0 || this.phase === 'handoff' || this.phase === 'intro') {
      // back to the very beginning of the job
      if (g.player.currentVehicle) g.player._detachFromVehicle();
      this._destroyTruck();
      g.env.setNight(0, true); this.blackout = false;
      g.police.reset(true); g.police.unlock(); g.onWantedChanged(0, false, '');
      g.player.resetAt(START.x, START.z, START.yaw);
      g.player.overdriveUnlocked = false; g.player.odCharge = 0; g.player.boostTimer = 0;
      this.timer = 0; this.phase = 'pickup'; this.phaseT = 0;
      g._banner({ small: 'CHECKPOINT', big: 'SPECIAL DELIVERY', sub: 'Fresh start outside Casa Rico', cls: 'gold', duration: 2600 });
      g.ui.dialogue('MIKA', "Let's try that again. Any car, Pier 9, five grand. Go.", 'mika');
    } else if (this.checkpoint === 1) {
      // lockdown escape, at the pier, inside a hot Mirage GT
      this._destroyTruck();
      g.env.setNight(0, true); this.blackout = false;
      g.police.reset(true); g.police.unlock();
      const car = this._spawnStoryCar('sport', 0, 236, Math.PI, 0xffc43d);
      g.player.resetAt(0, 236, Math.PI);
      g.player.enterVehicle(car, { silent: true, skipEvents: true });
      g.player.overdriveUnlocked = true; g.player.odCharge = 100; g.player.boostTimer = 0;
      car.underglowOn = true;
      this.phase = 'escape'; this.phaseT = 0;
      g.police.setLockdown(3, '');
      g.police.chaseCap = 3;
      g.police.spawnScriptedCops([
        { x: -3.5, z: 246, yaw: Math.PI, type: 'police' }, { x: 3.5, z: 250, yaw: Math.PI, type: 'police' }, { x: 22, z: 179, yaw: -0.9, type: 'police' },
      ]);
      g.ui.banner({ small: 'CHECKPOINT', big: 'LOCKDOWN', sub: 'Escape the pier — reach Mirage Tower', cls: 'red', duration: 2800 });
      g.ui.toast('MIRAGE OVERDRIVE READY — press Q to EMP nearby cruisers', 'cyan', '⚡', 3200);
    } else if (this.checkpoint === 2) {
      // Vex-1 chase restart
      g.env.setNight(1, true); this.blackout = true;
      g.police.reset(true); g.police.unlock();
      g.world.applyNight(1, g.time);
      const car = this._spawnStoryCar('sport', 30, -73, 0, 0xffc43d);
      g.player.resetAt(30, -73, 0);
      g.player.enterVehicle(car, { silent: true, skipEvents: true });
      g.player.overdriveUnlocked = true; g.player.odCharge = 100; g.player.boostTimer = 0;
      car.underglowOn = true;
      this._destroyTruck();
      this._spawnTruck(104, -57.8, Math.PI / 2, 2);
      this.phase = 'chase'; this.phaseT = 0; this.truckActive = true;
      g.police.setLockdown(4, '');
      g.police.chaseCap = 3;
      g.police.spawnScriptedCops([{ x: 30, z: -20, yaw: Math.PI, type: 'police' }, { x: 120, z: -30, yaw: Math.PI, type: 'police' }]);
      g.ui.banner({ small: 'CHECKPOINT', big: 'STOP VEX-1', sub: 'Destroy the armored truck before the lighthouse', cls: 'red', duration: 2800 });
      g.ui.dialogue('MIKA', "He's heading for the Old Lighthouse! Ram him or EMP him — don't let that truck reach the light!", 'mika');
    }
    g.ui.setWanted(g.police.wanted, { lockdown: g.police.minWanted > 0 });
    g.radio.newsT = 6;
  }

  respawnFreeRoam() {
    const g = this.game;
    g.ui.hideFail(); g.ui.clearDialogue();
    g.player.invulnerable = false; g.player.health = 100; g.player.lastDamageT = -99;
    if (g.player.currentVehicle) g.player._detachFromVehicle();
    g.police.reset(true); g.police.unlock(); g.onWantedChanged(0, false, '');
    g.player.resetAt(-137.8, 134.2, Math.PI);
    g.mode = 'play';
    g._banner({ small: 'MIRAGE GENERAL', big: 'PATCHED UP', sub: 'The heat is off... for now', cls: 'cyan', duration: 2600 });
  }

  // ============================================================ helpers
  _spawnStoryCar(type, x, z, yaw, color) {
    const g = this.game;
    const v = g.vehicles.createVehicle({ type, x, z, yaw, color, kind: 'stolen' });
    return v;
  }
  _makeStoryCop(x, z, yaw, frozen = true) {
    const g = this.game;
    let v = null;
    for (let k = 0; k < 6; k++) {
      const tx = x + (k % 2 ? 0 : (k ? 4.5 * (k % 3 ? 1 : -1) : 0));
      const clash = g.vehicles.vehicles.some(o => Math.hypot(o.pos.x - tx, o.pos.y - z) < 3.2);
      if (!clash) { x = tx; break; }
    }
    v = g.vehicles.createVehicle({ type: 'police', x, z, yaw, color: 0x161c2a, kind: 'police', driver: 'ai' });
    v.ai = new AIDriver(g, 'police'); v.ai.promoteToPolice(v);
    v.isCop = true; v.frozen = frozen; v.sirenOn = true; v._scripted = true;
    g.police.cops.push(v);
    return v;
  }
  _removeStoryCruisers() {
    for (const c of this.storyCruisers) {
      const i = this.game.police.cops.indexOf(c); if (i >= 0) this.game.police.cops.splice(i, 1);
      const j = this.game.vehicles.vehicles.indexOf(c); if (j >= 0) this.game.vehicles.remove(c);
    }
    this.storyCruisers.length = 0;
  }
  _destroyTruck() {
    if (this.truck) {
      const j = this.game.vehicles.vehicles.indexOf(this.truck); if (j >= 0) this.game.vehicles.remove(this.truck);
      this.truck = null;
    }
    this.truckActive = false;
  }
  _spawnTruck(x, z, yaw, wpIndex = 0) {
    const g = this.game;
    const v = g.vehicles.createVehicle({ type: 'armored', x, z, yaw, color: 0x2a3142, kind: 'truck', driver: 'ai' });
    v.ai = new AIDriver(g, 'truck'); v.ai.setTruckPath(TRUCK_PATH, wpIndex);
    v.isCop = true; v.sirenOn = true; v.truckSpeed = 14.0; v._arrived = false;
    this.truck = v; this.truckActive = true;
    return v;
  }

  // ============================================================ cutscene engine
  _startCutscene({ setup, steps, duration, cameraStart, onEnd }) {
    const g = this.game;
    g.ui.clearDialogue();
    this.inCutscene = true;
    g.player.invulnerable = true;
    g.input.exitPointerLock();
    g.ui.setCinema(true);
    g.ui.setPrompt(null);
    g.ui.setCinemaCaption('', '');
    g.ui.clearSpeedFx();
    if (g.player) g.player.boostTimer = 0;
    if (g.player && g.player.currentVehicle) { g.player.currentVehicle.boostActive = false; }
    this.markerGroup.visible = false;
    if (setup) setup();
    this.cut = {
      t: 0, steps: steps.slice().sort((a, b) => a.t - b.t), next: 0, duration, onEnd, active: true,
      camPos: new THREE.Vector3(...cameraStart.pos), targetPos: new THREE.Vector3(...cameraStart.pos),
      camLook: new THREE.Vector3(...cameraStart.look), targetLook: new THREE.Vector3(...cameraStart.look),
      camFov: cameraStart.fov || 52, targetFov: cameraStart.fov || 52, truck: null,
    };
    if (cameraStart.truck) this.cut.truck = cameraStart.truck;
  }

  _endCutscene() {
    const c = this.cut; if (!c) return;
    this.cut = null; this.inCutscene = false; this.cutLight.intensity = 0;
    const g = this.game;
    g.ui.clearDialogue(); g.ui.setCinema(false); g.ui.setCinemaCaption('', '');
    if (c.onEnd) c.onEnd();
  }

  updateCutscene(dt, time) {
    const c = this.cut; if (!c) return;
    const g = this.game;
    c.t += dt;
    while (c.next < c.steps.length && c.steps[c.next].t <= c.t) {
      const s = c.steps[c.next++];
      if (s.fn) s.fn();
      if (s.cam) { c.targetPos.set(...s.cam.pos); c.targetLook.set(...s.cam.look); c.targetFov = s.cam.fov || 52; if (s.snap) { c.camPos.copy(c.targetPos); c.camLook.copy(c.targetLook); c.camFov = c.targetFov; } }
      if (s.cap) g.ui.setCinemaCaption(s.cap[0], s.cap[1]);
      if (s.line) g.ui.dialogue(s.line[0], s.line[1], s.line[2] || 'mika');
      if (s.mode) this._rigMode.set(s.mode[0], s.mode[1]);
      if (s.fnAfter) s.fnAfter();
    }
    const k = 1 - Math.exp(-3.0 * dt);
    c.camPos.lerp(c.targetPos, k); c.camLook.lerp(c.targetLook, k);
    c.camFov = damp(c.camFov, c.targetFov, 2.8, dt);
    const cam = g.camera;
    cam.position.copy(c.camPos);
    cam.position.x += Math.sin(time * 0.8) * 0.07; cam.position.y += Math.cos(time * 0.95) * 0.06;
    // extra shake during the blackout beat
    if (c.shake > 0) { c.shake = Math.max(0, c.shake - dt); cam.position.x += Math.sin(time * 61) * 0.08 * c.shake; cam.position.y += Math.cos(time * 73) * 0.06 * c.shake; }
    cam.lookAt(c.camLook);
    if (Math.abs(cam.fov - c.camFov) > 0.02) { cam.fov = c.camFov; cam.updateProjectionMatrix(); }
    // follow light slightly above & behind the camera
    cam.getWorldDirection(this._cutFwd);
    this.cutLight.position.set(cam.position.x + this._cutFwd.x * 2.2, cam.position.y + 1.6, cam.position.z + this._cutFwd.z * 2.2);
    this.cutLight.intensity = 7.5;

    // moving truck during the tower cutscene
    if (c.truck) {
      const tr = this.truck; if (tr) {
        const tt = clamp(c.t - c.truck.t0, 0, 99);
        const x = c.truck.x0 + tt * c.truck.speed;
        tr.pos.set(x, c.truck.z); tr.yaw = c.truck.yaw; tr.vx = c.truck.speed; tr.vz = 0; tr.steer = 0;
        tr.syncMesh(dt, g.env.night, time);
        if (Math.random() < dt * 14) {
          g.fx.smoke(x - 3, 2.3, c.truck.z + (Math.random() - 0.5) * 0.9, -2 - Math.random() * 2, 1.5, (Math.random() - 0.5), { life: 1.3, size: 0.5, size1: 2.8, color: 0x33363f, alpha: 0.35 });
        }
      }
    }
    this._animateRigs(dt, time);
    // skip
    if (c.t > 0.45 && (g.input.wasPressed('Space') || g.input.wasPressed('Enter'))) { this._endCutscene(); return; }
    if (c.t >= c.duration) this._endCutscene();
  }

  // ============================================================ handoff cutscene @ Pier 9
  startHandoff() {
    const g = this.game;
    this.phase = 'handoff'; this.phaseT = 0;
    g.stats.timesHandedOff = (g.stats.timesHandedOff || 0) + 1;
    // freeze player & car, park car neatly in front of Vex
    const pv = g.player.currentVehicle;
    if (pv) {
      pv.pos.set(0, 237.6); pv.yaw = 0; pv.vx = 0; pv.vz = 0; pv.steer = 0; pv.setInput(0, 0, true);
      g.player.camYaw = 0;
    }
    g.police.clearAllCops(); g.police.wanted = 0; g.police.minWanted = 0; g.onWantedChanged(0, false, '');
    g.peds.panicNear({ x: 0, z: 243 }, 16, { x: 0, z: 236 });
    // place characters
    this._placeRig(this.vex, 0, 246.6, Math.PI, true, 'idle');
    this._placeRig(this.guardA, -4.3, 250.2, Math.PI, true, 'idle');
    this._placeRig(this.guardB, 4.3, 250.2, Math.PI, true, 'idle');
    // two cruisers parked behind the guards, lightbars blazing
    this.storyCruisers = [
      this._makeStoryCop(-5.3, 255.0, Math.PI, true),
      this._makeStoryCop(5.3, 255.0, Math.PI, true),
    ];
    for (const c of this.storyCruisers) c.syncMesh(0.016, g.env.night, g.time);
    g.ui.dialogClose?.();

    const VEX = (tx) => ['VEX', tx, 'vex'];
    const RICO = (tx) => ['RICO', tx, 'rico'];
    const steps = [
      { t: 0.05, cam: { pos: [5.4, 3.3, 231.2], look: [0, 1.5, 246.5], fov: 42 }, cap: ['PIER 9 · MARINA BEACH', 'The handoff.'], line: VEX("Rico Vega. The city's most reliable pair of hands."), mode: [this.vex, 'talk'] },
      { t: 4.2, cam: { pos: [-1.75, 1.78, 243.9], look: [0, 1.64, 246.6], fov: 31 }, cap: ['PIER 9 · MARINA BEACH', ''], line: RICO("You're... the Chief of Police. Am I delivering donuts?"), mode: [this.vex, 'idle'] },
      { t: 8.3, cam: { pos: [-7.2, 3.0, 250.6], look: [0.4, 1.45, 246.4], fov: 40 }, cap: ['PIER 9 · MARINA BEACH', ''], line: VEX("Something sweeter. The Mirage Core. And as of right now, you're the thief who stole it."), mode: [this.vex, 'talk'] },
      { t: 8.5, fn: () => { g.fx.flashScreen(0.35, '#ff2a3a'); g.fx.addShake(0.5); g.audio.playStar(3); } },
      { t: 14.2, cam: { pos: [1.9, 1.82, 243.9], look: [0, 1.64, 246.6], fov: 30 }, cap: ['PIER 9 · MARINA BEACH', ''], line: VEX('Gentlemen — arrest the courier.'), mode: [this.vex, 'talk'] },
      { t: 16.9, fn: () => { for (const r of [this.guardA, this.guardB]) this._rigMode.set(r, 'talk'); } },
    ];
    steps.forEach((s, i) => { if (s.t === undefined) s.t = 0; });
    this._startCutscene({
      cameraStart: { pos: [12, 8, 220], look: [0, 1.5, 245], fov: 48 },
      duration: 18.6, steps,
      onEnd: () => {
        this._hideRigs();
        for (const c of this.storyCruisers) { c.frozen = false; c.hold = false; c._thinkT = 0; }
        this.storyCruisers = [];
        this._beginEscape();
      },
    });
  }

  _beginEscape() {
    const g = this.game;
    this.phase = 'escape'; this.checkpoint = 1; this.phaseT = 0;
    g.mode = 'play'; g.player.invulnerable = false; g.player.camInit = false;
    g.player.unlockOverdrive(100);
    const pv = g.player.currentVehicle;
    if (pv) {
      // turn the car around: the getaway is north, back down the pier
      pv.pos.set(0, 235.5); pv.yaw = Math.PI; pv.vx = 0; pv.vz = 0; pv.steer = 0; pv.angle = 0;
      pv.underglowOn = true; pv.health = pv.maxHealth;
      pv.syncMesh(0.016, g.env.night, g.time);
    }
    g.player.camYaw = Math.PI; g.player.lookIdle = 99; g.player.pos.set(0, 235.5);
    g._lastDistBanner = g.time; g._lastDistrict = '';
    g.police.wanted = 0; g.police.minWanted = 0; g.police.evadeTimer = 0;
    g.police.setLockdown(3, '');
    g.police.chaseCap = 3;
    g.police.spawnScriptedCops([{ x: 22, z: 179, yaw: -0.9, type: 'police', hold: false }]);
    g.ui.banner({ small: 'LOCKDOWN', big: 'ESCAPE THE PIER', sub: 'Mirage Tower · Downtown — follow the marker', cls: 'red', duration: 3200 });
    g.ui.toast('MIRAGE OVERDRIVE ONLINE — press Q to fire an EMP pulse', 'cyan', '⚡', 3600);
    g.audio.setMusicTarget(0.45);
    g.audio.playDispatch();
    const lines = [
      ['MIKA', "Rico! The briefcase was bait — Vex is using you as the fall guy for Operation Blackout!", 'mika', 0.5],
      ['MIKA', "But every car in this city runs on the Mirage grid, and I just injected OVERDRIVE into yours. Press Q: it EMPs every cruiser within thirty metres and boosts your ride!", 'mika', 0.14],
      ['RICO', "Now you tell me. Where do I go?", 'rico', 0.14],
      ['MIKA', "Mirage Tower — Downtown. Go, and watch your six!", 'mika', 0.14],
    ];
    for (const [sp, tx, cls, d] of lines) setTimeout(() => { if (this.phase === 'escape' && !this.inCutscene && g.mode === 'play') g.ui.dialogue(sp, tx, cls); }, 500 + d * 1000);
    g.radio.emit('chase', {}, { force: false });
  }

  // ============================================================ tower cutscene (blackout)
  startTower() {
    const g = this.game;
    this.phase = 'tower'; this.phaseT = 0;
    const pv = g.player.currentVehicle;
    if (pv) { pv.pos.set(TOWER_POS.x, TOWER_MARK.z + 1.5); pv.yaw = Math.PI; pv.vx = 0; pv.vz = 0; pv.steer = 0; pv.setInput(0, 0, true); }
    g.police.clearAllCops(); g.police.wanted = 0; g.police.minWanted = 0; g.police.chaseCap = 6;
    this.storyCruisers = [];
    // prepare Vex-1 on Vex Plaza, speeding east
    this._destroyTruck();
    const tr = g.vehicles.createVehicle({ type: 'armored', x: 62, z: -57.8, yaw: Math.PI / 2, color: 0x2a3142, kind: 'truck' });
    this.truck = tr; this.truckActive = false;
    // blackout begins: sky darkens during the cutscene
    this.blackout = true;
    g.env.setNight(1); g.env.setNightSpeed(0.27);
    g.audio.playThump(0.6);
    g.fx.flashScreen(0.5, '#9fe8ff');
    g.radio.emit('missionStart', {}, {});

    const VEX = (tx) => ['VEX', tx, 'vex'];
    const MIKA = (tx) => ['MIKA', tx, 'mika'];
    this._placeRig(this.mika, 0, 0, 0, false);
    const steps = [
      { t: 0.05, cam: { pos: [8, 26, -44], look: [30, 86, -96], fov: 58 }, cap: ['MIRAGE TOWER · 8:58 PM', 'Operation Blackout.'], line: VEX("Citizens of Mirage Bay... the thief Rico Vega has seized our city's grid."), fn: () => { g.audio.playOverdrive(); } },
      { t: 5.6, cam: { pos: [70, 3.4, -48.5], look: [78, 2.0, -57.8], fov: 46 }, cap: ['MIRAGE TOWER · 8:58 PM', ''], line: VEX("For your safety, I'm declaring martial law. Good night, Mirage Bay."), fn: () => { g.fx.flashScreen(0.6, '#bfefff'); g.audio.playExplosion(0.45); } },
      { t: 10.2, cam: { pos: [112, 5.2, -44], look: [128, 1.9, -57.8], fov: 50 }, cap: ['VEX PLAZA · EASTBOUND', ''], line: MIKA("He's making a run for the Old Lighthouse with the Core! Stop that truck, Rico — EMP it, ram it, do whatever it takes!"), fn: () => { g.audio.playChatter(); } },
    ];
    this._startCutscene({
      cameraStart: { pos: [-10, 14, -30], look: [30, 50, -90], fov: 55 },
      duration: 16.4, steps,
      cameraStart2: null,
      truck: { x0: 62, z: -57.8, yaw: Math.PI / 2, speed: 12.5, t0: 1.2 },
      onEnd: () => this._beginChase(),
    });
    // truck movement timing
    this.cut.truck = { x0: 52, z: -57.8, yaw: Math.PI / 2, speed: 6.6, t0: 1.0 };
    this.cut.shake = 0.6;
  }

  _beginChase() {
    const g = this.game;
    this.phase = 'chase'; this.checkpoint = 2; this.phaseT = 0;
    g.mode = 'play'; g.player.invulnerable = false; g.player.camInit = false;
    g.env.setNight(1, true); g.env.setNightSpeed(0.4);
    g.police.clearAllCops(); g.police.wanted = 0; g.police.minWanted = 0; g.police.evadeTimer = 0;
    // put the truck on the road with its AI running
    const tr = this.truck;
    if (tr) {
      const x = 56 + Math.max(0, 16.4 - 1.2) * 13.2; // keep it ahead around x≈256? clamp to road end
      tr.pos.set(106, -57.8); tr.yaw = Math.PI / 2; tr.vx = 9; tr.vz = 0; tr.removeTimer = -1; tr.disabledTimer = 0;
      tr.driver = 'ai';
      tr.ai = new AIDriver(g, 'truck'); tr.ai.setTruckPath(TRUCK_PATH, 3); // target (165,-57.8) next
      tr.isCop = true; tr.sirenOn = true; tr.truckSpeed = 14.0; tr._arrived = false; tr._revT = 0; tr._stuckT = 0; tr._revCount = 0;
      this.truckActive = true;
    }
    const pv = g.player.currentVehicle;
    if (pv) {
      pv.pos.set(TOWER_POS.x, TOWER_MARK.z + 2.0); pv.yaw = 0; pv.vx = 0; pv.vz = 0; pv.steer = 0;
      pv.health = Math.min(pv.maxHealth, Math.max(pv.health, 78)); pv.underglowOn = true; pv.syncMesh(0.016, 1, g.time);
    }
    g.player.unlockOverdrive(100); g.player.boostTimer = 0; g.player.camYaw = 0; g.player.lookIdle = 99;
    g._lastDistBanner = g.time; g._lastDistrict = '';
    g.police.setLockdown(4, '');
    g.police.chaseCap = 3;
    g.police.spawnScriptedCops([{ x: 30, z: -25, yaw: Math.PI, type: 'police' }, { x: 110, z: -58, yaw: Math.PI / 2, type: 'police' }]);
    g.ui.banner({ small: 'FINAL ACT', big: 'STOP VEX-1', sub: 'Destroy the armored truck before it reaches the Old Lighthouse', cls: 'red', duration: 3400 });
    g.ui.dialogue('MIKA', "I patched your ride and topped off Overdrive. Don't let him reach the lighthouse!", 'mika');
    g.radio.newsT = 5; g.radio.emit('chase', {}, { force: false });
    g.audio.setMusicTarget(0.45);
  }

  // ============================================================ Vex-1 interaction
  onEmp(pos, radius) {
    if (this.phase !== 'chase' || !this.truck || this.truck.destroyed) return;
    const tr = this.truck;
    const d = Math.hypot(tr.pos.x - pos.x, tr.pos.y - pos.z);
    if (d <= radius + 5) {
      tr.disabledTimer = Math.max(tr.disabledTimer, 2.6);
      tr.vx *= 0.5; tr.vz *= 0.5;
      this.game.fx.sparkBurst(tr.pos, { count: 26, speed: 11, color: 0x27e6ff, life: 0.65, y: 1.6 });
      this.game.vehicles.damageVehicle(tr, 30, 'emp');
      if (!tr.destroyed) this.game.ui.toast('VEX-1 HIT — 30% SHIELD DAMAGE', 'cyan', '⚡', 1700);
    }
  }

  onPlayerRam(other, rel) {
    if (this.phase !== 'chase' || other !== this.truck || !this.truck || this.truck.destroyed) return;
    if (this.truckRamCd > 0) return;
    if (rel < 4.5) return;
    const pcv = this.game.player.currentVehicle;
    if (!pcv) return;
    this.truckRamCd = 0.38;
    const tr = this.truck;
    const dmg = clamp(rel * 1.0, 6, 36);
    this.game.fx.sparkBurst({ x: (tr.pos.x + pcv.pos.x) / 2, z: (tr.pos.y + pcv.pos.y) / 2 }, { count: 18, speed: 12, color: 0xffc24b, life: 0.5, y: 1.2 });
    this.game.fx.addShake(0.45);
    this.game.vehicles.damageVehicle(tr, dmg, 'ram');
    if (!tr.destroyed) {
      tr.vx += Math.sin(pcv.yaw) * 2.5; tr.vz += Math.cos(pcv.yaw) * 2.5;
      this.game.ui.toast(`VEX-1 ARMOUR HIT — ${Math.round(dmg)}%`, 'gold', '💥', 1300);
    }
  }

  onTruckDestroyed() {
    if (this.phase !== 'chase' && this.phase !== 'tower') return;
    const tr = this.truck;
    this.truckActive = false;
    if (tr) {
      tr.removeTimer = 120; tr.ai = null; tr.sirenOn = false; tr.vx = 0; tr.vz = 0;
      tr.pos.x = clamp(tr.pos.x, 150, 176); tr.pos.y = clamp(tr.pos.y, 150, 190);
      if (!this.game.world.isOnLand(tr.pos.x, tr.pos.y)) { tr.pos.set(171, 188.5); }
      tr.pos.set(170.5, 189.2); tr.yaw = 0.5; tr.syncMesh(0.016, 1, this.game.time);
    }
    this._startFinale();
  }

  onTruckArrived() {
    if (this.phase !== 'chase') return;
    this.failMission('FAILED', 'VEX GOT AWAY', "VEX-1 reached the Old Lighthouse and vanished into the dark. Mirage Bay's grid belongs to Vex now.", 'red');
  }

  // ============================================================ finale @ lighthouse
  _startFinale() {
    const g = this.game;
    this.phase = 'finale'; this.phaseT = 0;
    g.police.clearAllCops(); g.police.wanted = 0; g.police.minWanted = 0; g.onWantedChanged(0, false, '');
    g.env.setNight(1, true); this.blackout = true;
    g.ui.setWanted(0, { lockdown: false });
    // stop player car & kill any boost FX for the cinematic
    const pv = g.player.currentVehicle;
    if (pv) { pv.vx = 0; pv.vz = 0; pv.boostActive = false; pv.setInput(0, 0, true); }
    g.player.boostTimer = 0;
    // ---- stage the wreck on the open beach in front of the lighthouse
    const tx = 148.2, tz = 192.3, tyaw = 1.62;
    if (this.truck) {
      this.truck.pos.set(tx, tz); this.truck.yaw = tyaw; this.truck.vx = 0; this.truck.vz = 0;
      this.truck.disabledTimer = 50; this.truck.syncMesh(0.016, 1, g.time);
    }
    const vx = 156.2, vz = 196.2;
    this._placeRig(this.vex, vx, vz, -1.5, true, 'stagger');
    // Mika's cruiser rolls up (lights on, siren quiet)
    const cx = 138.8, cz = 199.4;
    const cruiser = g.vehicles.createVehicle({ type: 'police', x: cx, z: cz, yaw: 1.42, color: 0x161c2a, kind: 'story' });
    cruiser.sirenOn = false; cruiser.vx = 0; cruiser.vz = 0; cruiser.syncMesh(0.016, 1, g.time);
    this.storyCruisers = [cruiser];
    const mx = 144.4, mz = 197.0;
    this._placeRig(this.mika, mx, mz, 1.64, true, 'idle');
    g.fx.explosion({ x: tx - 0.5, z: tz - 0.6 }, 0.9);
    g.audio.playExplosion(0.75);

    const VEX = (t) => ['VEX', t, 'vex'];
    const MIKA = (t) => ['MIKA', t, 'mika'];
    const RICO = (t) => ['RICO', t, 'rico'];
    const CAP = 'OLD LIGHTHOUSE · LIGHTHOUSE POINT';
    const steps = [
      { t: 0.05, cam: { pos: [134.2, 5.6, 182.8], look: [151.5, 2.4, 196.0], fov: 42 }, cap: [CAP, 'The last light.'], line: VEX("You think you've won? I own every badge in this city—"), mode: [this.mika, 'idle'] },
      { t: 1.5, cam: { pos: [152.9, 1.88, 197.8], look: [vx, 1.52, vz], fov: 30 } },
      { t: 4.1, cam: { pos: [148.4, 1.84, 198.7], look: [mx, 1.56, mz], fov: 30 }, cap: [CAP, ''], line: MIKA("Correction. You owned every badge except mine. Mika Chen — Mirage Bay Chief of Police."), mode: [this.mika, 'talk'], fn: () => { this._rigMode.set(this.vex, 'idle'); } },
      { t: 9.6, cam: { pos: [150.2, 2.05, 199.9], look: [156.0, 1.52, 196.6], fov: 33 }, cap: [CAP, ''], line: RICO("Wait. You're the Chief? Then this whole delivery was... a sting?"), mode: [this.mika, 'idle'] },
      { t: 14.0, cam: { pos: [147.9, 1.84, 199.7], look: [mx, 1.56, mz], fov: 29 }, cap: [CAP, ''], line: MIKA("He was selling the city's Core. I needed someone he couldn't buy. The five grand is real, Rico."), mode: [this.mika, 'talk'] },
      { t: 20.2, cam: { pos: [153.5, 1.9, 198.9], look: [vx, 1.52, vz], fov: 28 }, cap: [CAP, ''], line: VEX("You'll regret this!"), mode: [this.mika, 'idle'], fn: () => { this._rigMode.set(this.vex, 'talk'); } },
      { t: 22.2, cam: { pos: [153.4, 3.4, 200.2], look: [147.4, 1.5, 197.2], fov: 42 }, cap: [CAP, ''], line: MIKA("Special Projects is hiring. Mostly driving very fast. You'll have to steal your own company car."), mode: [this.mika, 'talk'], fn: () => { this._rigMode.set(this.vex, 'idle'); } },
      { t: 29.0, cam: { pos: [133.5, 7.2, 185.8], look: [159.0, 7.6, 202.0], fov: 52 }, cap: ['MIRAGE BAY', '<em>The city is yours. For now.</em>'], mode: [this.mika, 'cheer'] },
    ];
    this._startCutscene({
      cameraStart: { pos: [131, 9, 181], look: [155, 3.5, 197], fov: 46 },
      duration: 32.6, steps,
      onEnd: () => this._completeMission(),
    });
  }

  _completeMission() {
    const g = this.game;
    this._hideRigs();
    // leave Mika's cruiser parked as a getaway car
    for (const c of this.storyCruisers) {
      c.sirenOn = false; c.frozen = false; c.kind = 'parked'; c.driver = null; c.ai = null; c.isCop = false; c.setInput(0, 0, true);
      c.health = c.maxHealth;
    }
    this.storyCruisers = [];
    if (this.truck) { this.truck.removeTimer = 90; }
    this.phase = 'done'; this.inCutscene = false; this.cut = null;
    const rp = g.player.getPos(); g._resultFocus.set(rp.x, 0, rp.z); g._orbitT = 0;
    g.ui.setCinema(false); g.ui.clearDialogue();
    g.ui.setWanted(0, { lockdown: false });
    g.police.reset(true); g.police.unlock();
    g.player.invulnerable = false;
    if (g.player.currentVehicle) { g.player.currentVehicle.health = g.player.currentVehicle.maxHealth; }
    g.player.boostTimer = 0;
    // payout & stats
    g.stats.time = this.timer;
    g.addMoney(5000, true);
    g.audio.playCash();
    g.audio.playMissionPassed();
    g.audio.setMusicTarget(0.2);
    this.justFinishedT = 8;
    const s = g.stats;
    const minutes = this.timer / 60;
    let rank = 'B', rankSub = 'The job got done. Style is optional.';
    if (this.timer <= 390 && s.copsWrecked >= 1) { rank = 'S'; rankSub = 'Sunburn Legend — fast, loud, uninsurable.'; }
    else if (this.timer <= 540) { rank = 'A'; rankSub = 'Wheelman Supreme — Vex never stood a chance.'; }
    g.mode = 'results';
    g.ui.setPrompt(null);
    g.input.exitPointerLock();
    g.ui.showResults({
      rank, payout: 5000,
      teaser: "The city is yours. For now.",
      next: 'RICO VEGA WILL RETURN IN · “MIRAGE BAY: COASTLINE JUSTICE”',
      stats: [
        { label: 'MISSION TIME', value: fmtTime(this.timer), sub: rankSub },
        { label: 'VEHICLES STOLEN', value: String(s.carsStolen + s.carjacks), unit: 'RIDES', sub: `${s.carjacks} carjacked` },
        { label: 'COP CARS WRECKED', value: String(s.copsWrecked), sub: s.copsWrecked >= 3 ? 'A headache for the motor pool' : 'The city will send a bill' },
        { label: 'OVERDRIVE PULSES', value: String(s.overdrives), sub: 'Fried circuitry, glowing results' },
        { label: 'TOP SPEED', value: String(Math.round(s.topSpeed * 3.6)), unit: 'KM/H', sub: 'Allegedly on a public road' },
        { label: 'DRIFT TIME', value: s.driftTime.toFixed(1), unit: 'SEC', sub: 'Tire budget: exceeded' },
        { label: 'NEAR MISSES', value: String(s.nearMisses), sub: 'Paint jobs spared' },
        { label: 'MAX HEAT', value: '★'.repeat(Math.max(1, s.maxWanted)), sub: 'Five-star flavour' },
      ],
    });
    g.radio.newsT = 2.5;
    g.radio.newsIdx.calm = 0;
  }

  failMission(kicker, title, sub, cls = 'red') {
    const g = this.game;
    if (g.mode !== 'play' && g.mode !== 'intro') return;
    g.mode = 'failed';
    g.audio.setHorn(false);
    g.audio.playMissionFailed();
    g.input.exitPointerLock();
    g.ui.setPrompt(null);
    const isChaseFail = title === 'VEX GOT AWAY';
    g.ui.showFail({
      kicker, title, sub, cls,
      retrySub: this.checkpoint === 2 ? 'Retry the Vex-1 chase' : this.checkpoint === 1 ? 'Retry the pier escape' : 'Restart from the beginning',
    });
  }

  // ============================================================ per-frame update (gameplay)
  update(dt, time) {
    const g = this.game;
    if (this.inCutscene) return;
    if (this.justFinishedT > 0) this.justFinishedT -= dt;
    if (this.truckRamCd > 0) this.truckRamCd -= dt;
    this.phaseT += dt;

    const active = this.phase === 'pickup' || this.phase === 'escape' || this.phase === 'chase';
    if (active) this.timer += dt;

    const p = g.player, pp = p.getPos();

    if (this.phase === 'pickup') {
      if (p.currentVehicle) {
        const d = Math.hypot(pp.x - PIER_MARK.x, pp.z - PIER_MARK.z);
        if (d < 10.6 && pp.z > 223) { this.startHandoff(); return; }
      }
    } else if (this.phase === 'escape') {
      const d = Math.hypot(pp.x - TOWER_MARK.x, pp.z - TOWER_MARK.z);
      if (p.currentVehicle) {
        if (d < 9.6) { this.startTower(); return; }
      } else if (d < 16) {
        this.hintsT -= dt;
        if (this.hintsT <= 0) { this.hintsT = 3.5; g.ui.toast('You need wheels to chase Vex — grab any car!', 'gold', '🚗', 2000); }
      }
    } else if (this.phase === 'chase') {
      if (this.truck && (Math.random() < dt * 16)) {
        const tr = this.truck;
        const sev = tr.health / tr.maxHealth;
        g.fx.smoke(tr.pos.x + (Math.random() - 0.5), 2.3, tr.pos.y + (Math.random() - 0.5), (Math.random() - 0.5) * 1.4, 1.2 + Math.random(), (Math.random() - 0.5) * 1.4,
          { life: 1.0 + Math.random() * 0.7, size: 0.55, size1: sev < 0.35 ? 3.4 : 2.4, color: sev < 0.35 ? 0x26262a : 0x555962, alpha: 0.4 });
        if (sev < 0.4 && Math.random() < 0.25) g.fx.spark(tr.pos.x, 2.2, tr.pos.y, (Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5, { life: 0.5, size: 0.3, color: 0xffa03a });
      }
    }
    this._updateMarker(dt, time);
  }

  _pickupTarget() {
    const g = this.game, p = g.player;
    const pp = p.getPos();
    let best = null, bd = 1e9;
    for (const v of g.vehicles.vehicles) {
      if (v.destroyed || v.kind === 'truck' || v.removeTimer > 0) continue;
      const d = Math.hypot(v.pos.x - pp.x, v.pos.y - pp.z);
      const score = d - (v.isStarterCar ? 30 : 0) - (v.driver === 'ai' ? 3 : 0);
      if (score < bd) { bd = score; best = v; }
    }
    if (best) return { x: best.pos.x, z: best.pos.y, color: '#27e6ff', radius: 4.2, isCar: true };
    return { x: PIER_MARK.x, z: PIER_MARK.z, color: '#ffc24b', radius: 8.5 };
  }

  getObjective() {
    const g = this.game, p = g.player;
    const pp = p.getPos();
    switch (this.phase) {
      case 'pickup': {
        if (p.currentVehicle) return { chapter: 'CHAPTER 1 · SPECIAL DELIVERY', title: 'DRIVE TO PIER 9', desc: 'Head for Marina Beach and take the pier all the way to the end. The handoff is waiting.', x: PIER_MARK.x, z: PIER_MARK.z, color: '#ffc24b' };
        const t = this._pickupTarget();
        return { chapter: 'CHAPTER 1 · SPECIAL DELIVERY', title: 'STEAL ANY CAR', desc: 'Walk up to any car and press F. Parked, moving, even a police cruiser — any ride will do.', x: t.x, z: t.z, color: '#27e6ff' };
      }
      case 'escape':
        return { chapter: 'CHAPTER 1 · SPECIAL DELIVERY', title: 'REACH MIRAGE TOWER', desc: 'Break out of the pier lockdown and get to the tower forecourt in Downtown. Press Q to EMP nearby cruisers!', x: TOWER_MARK.x, z: TOWER_MARK.z, color: '#ffc24b' };
      case 'chase': {
        const tr = this.truck;
        return { chapter: 'FINAL ACT · BLACKOUT', title: 'STOP VEX-1', desc: 'Destroy the armored truck before it reaches the Old Lighthouse. Ram it, or hit Q to EMP it!', x: tr ? tr.pos.x : LIGHTHOUSE.x, z: tr ? tr.pos.y : LIGHTHOUSE.z, color: '#ff9a3d' };
      }
      case 'done':
        return { chapter: 'EPILOGUE · FREE ROAM', title: 'THE CITY IS YOURS', desc: 'Steal anything on four wheels. Outrun the law. Try for five stars. Press Q for Mirage Overdrive.', x: null, z: null };
      case 'free':
        return { chapter: 'FREE ROAM · NO RULES', title: 'MIRAGE BAY IS YOURS', desc: 'Steal any car. Break the law. Shake the cops with Mirage Overdrive [Q]. How much heat can you handle?', x: null, z: null };
      default:
        return { chapter: 'CHAPTER 1 · SPECIAL DELIVERY', title: 'SPECIAL DELIVERY', desc: '', x: null, z: null };
    }
  }

  getMarker() {
    const g = this.game;
    if (this.inCutscene) return null;
    if (this.phase === 'pickup') {
      const o = this.getObjective();
      return { x: o.x, z: o.z, color: o.color };
    }
    if (this.phase === 'escape') return { x: TOWER_MARK.x, z: TOWER_MARK.z, color: '#ffc24b' };
    if (this.phase === 'chase' && this.truck && !this.truck.destroyed) return { x: this.truck.pos.x, z: this.truck.pos.y, color: '#ff9a3d' };
    return null;
  }

  _updateMarker(dt, time) {
    const g = this.game;
    const show = !this.inCutscene && (this.phase === 'pickup' || this.phase === 'escape' || (this.phase === 'chase' && this.truck && !this.truck.destroyed));
    this.markerGroup.visible = show;
    if (!show) return;
    const o = this.getObjective();
    if (o.x === null) { this.markerGroup.visible = false; return; }
    const isCar = this.phase === 'pickup' && !g.player.currentVehicle;
    const isTruck = this.phase === 'chase';
    const col = new THREE.Color(o.color || '#ffc24b');
    this.mkMatRing.color.copy(col); this.mkMatRing2.color.copy(col); this.mkMatBeam.color.copy(col); this.mkMatGem.color.copy(col);
    const sc = isCar ? 0.62 : isTruck ? 0.85 : 1;
    this.markerGroup.position.set(o.x, 0.02, o.z);
    this.markerGroup.scale.setScalar(sc);
    const pulse = 1 + 0.07 * Math.sin(time * 3.1);
    this.mkRing.scale.setScalar(pulse); this.mkRing2.scale.setScalar(2 - pulse * 0.6);
    this.mkMatRing.opacity = 0.62 + 0.25 * Math.sin(time * 3.1);
    this.mkGem.rotation.y += dt * 1.9; this.mkGem.position.y = 4.5 + Math.sin(time * 2.4) * 0.28;
    if (isTruck) { this.mkMatBeam.opacity = 0.05; this.mkGem.visible = false; this.mkRing.position.y = 0.14; }
    else { this.mkMatBeam.opacity = 0.12; this.mkGem.visible = true; }
  }
}

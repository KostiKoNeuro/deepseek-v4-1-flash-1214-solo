// ============================================================================
// MIRAGE BAY: OVERDRIVE — game bootstrap, loop & glue
// ============================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { START, TOWER_MARK, PIER_MARK, SPEED_KMH } from './config.js';
import { clamp, lerp, damp, formatMoney, glowTexture } from './utils.js';
import { World } from './world.js';
import { Environment } from './environment.js';
import { FX } from './fx.js';
import { Input } from './input.js';
import { AudioEngine, STATIONS } from './audio.js';
import { RadioDJ } from './radio.js';
import { UI } from './ui.js';
import { VehicleSystem } from './vehicles.js';
import { PedSystem } from './peds.js';
import { PoliceSystem } from './police.js';
import { Player } from './player.js';
import { Mission } from './mission.js';
import { animateCharacter } from './characters.js';

const $ = (id) => document.getElementById(id);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const fmtTime = (sec) => { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return `${m}:${String(s).padStart(2, '0')}`; };

class Game {
  constructor() {
    this.mode = 'loading';
    this.time = 0;
    this.money = 124;
    this.stats = this.freshStats();
    this.pauseKind = null;
    this._nmCd = new Map();
    this._titleFocus = new THREE.Vector3(0, 0, -45);
    this._resultFocus = new THREE.Vector3(0, 0, 0);
    this._orbitT = 0;
    this._lastDistrict = '';
    this._lastDistBanner = -99;
    this._boundaryToastT = -99;
    this._fpsAcc = 0; this._fpsFrames = 0; this._qualityDropped = false;
    this._camTmp = new THREE.Vector3();
  }

  freshStats() {
    return { carsStolen: 0, carjacks: 0, overdrives: 0, copsWrecked: 0, driftTime: 0, nearMisses: 0, topSpeed: 0, crashes: 0, pedHits: 0, time: 0, maxWanted: 0, timesHandedOff: 0 };
  }

  async init() {
    const ui0 = $('ui');
    const prog = (p, text) => { const f = $('load-fill'); if (f) f.style.width = `${p}%`; const t = $('load-text'); if (t && text) t.textContent = text; };
    prog(8, 'WARMING UP THE NEON...');
    await nextFrame();

    // ---- renderer
    const viewport = $('viewport');
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    viewport.appendChild(renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.25, 3600);
    this.camera.position.set(0, 80, 200); this.camera.lookAt(0, 25, -40);

    // ---- composer + bloom
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.62, 0.8);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    prog(20, 'RAISING THE SKYLINE...');
    await nextFrame();
    this.env = new Environment(this.scene);
    this.ui = new UI(this);
    this.input = new Input(renderer.domElement);

    prog(36, 'POURING ASPHALT & NEON...');
    await nextFrame();
    this.world = new World(this.scene);

    prog(64, 'PARKING CARS, WAKING PEDESTRIANS...');
    await nextFrame();
    this.fx = new FX(this.scene);
    this.audio = new AudioEngine(this);
    this.radio = new RadioDJ(this);
    this.vehicles = new VehicleSystem(this);
    this.vehicles.initCars();
    this.peds = new PedSystem(this);
    this.police = new PoliceSystem(this);
    this.player = new Player(this);
    this.player.camInit = false;

    prog(84, 'HIRING A HERO, WRITING TWISTS...');
    await nextFrame();
    this.mission = new Mission(this);

    this._bindControls();

    prog(100, 'READY.');
    await nextFrame();
    this.ui.setRadio(STATIONS[0], STATIONS[0].genre, false);
    this.ui.hideLoading();
    this.mode = 'title';
    this.mission.phase = 'title';
    this.env.setNight(0, true);
    this.ui.setMoneyInstant(this.money);
    this.ui.showHud(false);
    this.ui.hideResults(); this.ui.hideFail(); this.ui.hidePause(); this.ui.hideMap();
    window.__game = this;
    window.__ready = true;

    window.addEventListener('resize', () => this._onResize());
    this._last = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h); this.composer.setSize(w, h);
  }

  // ------------------------------------------------------------------ controls
  _bindControls() {
    const blurBtn = (el, fn) => {
      el.addEventListener('click', (e) => { e.preventDefault(); el.blur(); this.audio.init(); this.audio.resume(); this.audio.playUi(); fn(); });
      el.addEventListener('mouseenter', () => { if (this.audio.ready) this.audio.playHover(); });
    };
    blurBtn($('btn-start'), () => this.startStory());
    blurBtn($('btn-free'), () => this.startFreeRoam());
    blurBtn($('btn-continue'), () => this.continueFreeRoam());
    blurBtn($('btn-retry'), () => this.retry());
    blurBtn($('btn-fail-title'), () => location.reload());
    blurBtn($('btn-resume'), () => this.resumeGame());
    blurBtn($('btn-restart-cp'), () => { this.ui.hidePause(); this.pauseKind = null; this.mission.restartCheckpoint(); this.audio.setMusicTarget(0.45); });
    blurBtn($('btn-pause-title'), () => location.reload());

    const inp = this.input;
    inp._captureCodes.add('Enter');
    inp.onKey('Enter', () => {
      if (this.mode === 'title') this.startStory();
      else if (this.mode === 'results') this.continueFreeRoam();
      else if (this.mode === 'failed' || this.mode === 'busted' || this.mode === 'wasted') this.retry();
      else if (this.mode === 'paused' && this.pauseKind === 'pause') this.resumeGame();
    });
    inp.onKey('KeyF', () => {
      if (this.mode === 'title') this.startFreeRoam();
      else if (this.mode === 'play' && !this.mission.inCutscene) this.player.tryInteract();
      else if (this.mode === 'play' && this.mission.inCutscene) { /* skip handled in cutscene */ }
    });
    inp.onKey('KeyQ', () => { if (this.mode === 'play' && !this.mission.inCutscene) this.player.tryOverdrive(); });
    inp.onKey('KeyR', () => {
      if (this.mode === 'title' || this.mode === 'play' || this.mode === 'results') { this.audio.nextStation(); this.radio.onStationChanged(); }
    });
    inp.onKey('KeyH', () => { /* continuous horn read in audio state */ });
    inp.onKey('KeyM', () => {
      if (this.mode === 'play' && !this.mission.inCutscene) this.pauseGame('map');
      else if (this.mode === 'paused' && this.pauseKind === 'map') this.resumeGame();
    });
    inp.onKey('Escape', () => {
      if (this.mode === 'paused') this.resumeGame();
      else if (this.mode === 'play' && !this.mission.inCutscene) this.pauseGame('pause');
    });
    inp.onKey('KeyP', () => {
      if (this.mode === 'play' && !this.mission.inCutscene) this.pauseGame('pause');
      else if (this.mode === 'paused' && this.pauseKind === 'pause') this.resumeGame();
    });
    inp.onKey('KeyT', () => { if (this.mode === 'failed' || this.mode === 'busted' || this.mode === 'wasted') location.reload(); });

    // click canvas to capture the mouse while playing
    this.renderer.domElement.addEventListener('mousedown', () => {
      if (this.mode === 'play' && !this.mission.inCutscene) {
        this.audio.init(); this.audio.resume();
        this.input.requestPointerLock();
      }
    });
    // context menu off on canvas
    this.renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ------------------------------------------------------------------ top-level mode transitions
  startStory() {
    if (this.mode !== 'title') return;
    document.activeElement?.blur?.();
    this.audio.init(); this.audio.resume(); this.audio.playUi();
    this.input.releaseAll(); this._nmCd.clear();
    this.ui.hideTitle();
    this.radio.onStationChanged();
    this.mission.beginStory();
  }
  startFreeRoam() {
    if (this.mode !== 'title') return;
    document.activeElement?.blur?.();
    this.audio.init(); this.audio.resume(); this.audio.playUi();
    this.input.releaseAll(); this._nmCd.clear();
    this.ui.hideTitle();
    this.radio.onStationChanged();
    this.mission.beginFreeRoam();
  }
  continueFreeRoam() {
    if (this.mode !== 'results') return;
    this.ui.hideResults();
    this.mode = 'play';
    this.mission.phase = 'done';
    this.mission.inCutscene = false;
    this.ui.showHud(true); this.ui.setCinema(false);
    this.audio.setMusicTarget(0.45);
    this.player.invulnerable = false; this.player.camInit = false;
    this.input.releaseAll();
    this.ui.banner({ small: 'FREE ROAM UNLOCKED', big: 'THE CITY IS YOURS', sub: 'Steal anything · Lose the cops · Chase five stars', cls: 'gold', duration: 3600 });
    this.radio.newsT = 1.5;
    this.ui.setWanted(0, { lockdown: false });
  }
  retry() {
    if (!(this.mode === 'failed' || this.mode === 'busted' || this.mode === 'wasted')) return;
    this.audio.playUi();
    this.input.releaseAll();
    this.mode = 'play';
    if (this.mission.phase === 'free' || this.mission.phase === 'done' || this.mission.phase === 'title') this.mission.respawnFreeRoam();
    else this.mission.restartCheckpoint();
    this.audio.setMusicTarget(0.45);
  }
  pauseGame(kind) {
    if (this.mode !== 'play' || this.mission.inCutscene) return;
    this.mode = 'paused'; this.pauseKind = kind;
    this.input.exitPointerLock(); this.input.releaseAll();
    this.audio.setHorn(false); this.audio.setMusicTarget(0.12);
    if (kind === 'pause') this.ui.showPause(); else if (kind === 'map') this.ui.showMap();
  }
  resumeGame() {
    if (this.mode !== 'paused') return;
    if (this.pauseKind === 'map') this.ui.hideMap(); this.ui.hidePause();
    this.pauseKind = null; this.mode = 'play';
    this.audio.setMusicTarget(0.45);
    this.input.releaseAll();
    this.ui.updateOverlayFx(0.1, { speedRatio: 0, boost: false, wanted: this.police.wanted });
  }

  resetRunState() {
    this.ui.clearDialogue(); this.ui.hideResults(); this.ui.hideFail(); this.ui.hidePause(); this.ui.hideMap(); this.ui.hideBanner();
    this.ui.setCinema(false); this.ui.setPrompt(null);
    this.police.clearAllCops(); this.police.reset(true); this.police.unlock(); this.police.chaseCap = 6; this.police._cd = {};
    this.mission._hideRigs(); this.mission._removeStoryCruisers(); this.mission.storyCruisers = []; this.mission._destroyTruck();
    if (this.player.currentVehicle) this.player.exitVehicle({ silent: true });
    this.player.overdriveUnlocked = false; this.player.odCharge = 0; this.player.boostTimer = 0; this.player.invulnerable = false;
    this.env.setNightSpeed(0.4);
    this.stats = this.freshStats();
    this._nmCd.clear(); this._lastDistrict = ''; this._lastDistBanner = -99;
    this.input.releaseAll();
    this.ui.updateOverlayFx(0.1, { speedRatio: 0, boost: false, wanted: 0 });
  }

  // ------------------------------------------------------------------ callbacks from systems
  onWantedChanged(w, up, label) {
    this.stats.maxWanted = Math.max(this.stats.maxWanted, w);
    this.ui.setWanted(w, { lockdown: this.police.minWanted > 0 });
    if (up) {
      if (this.audio.ready) this.audio.playStar(w);
      this.ui.flashVignette('heat', 1.1);
      if (label) this.ui.toast(`WANTED LEVEL ${w} — ${label}`, 'red', '★', 2700);
      this.radio.emit('chase', {});
    } else if (label === 'HEAT LOST') {
      if (this.audio.ready) this.audio.playEvade();
      if (w === 0) this.ui.toast('YOU LOST THE COPS', 'green', '✓', 2800);
      else this.ui.toast(`HEAT DROPPING — ${w} star${w > 1 ? 's' : ''} left`, 'gold', '★', 2200);
      this.radio.emit('loseStars', {});
    }
  }

  onPlayerEnteredVehicle(v, wasCarjack) {
    // small quality-of-life hint when Overdrive not yet unlocked
    if (!this.player.overdriveUnlocked && this.mission.phase === 'free') {
      this.ui.toast('TIP: drift, near-miss traffic and wait to charge Overdrive', 'cyan', '⚡', 2600);
    }
  }
  onPlayerExitedVehicle(v) { /* nothing */ }

  onVehicleImpact(v, point, impact, collider) {
    const pv = this.player.currentVehicle;
    if (v === pv) {
      const k = clamp(impact / 20, 0.1, 1);
      this.audio.playCrash(k * 0.9);
      this.fx.sparksAt({ x: point.x, z: point.z }, Math.round(4 + k * 10), 0xffc24b);
      this.fx.addShake(k * 0.45);
      if (impact > 9) { this.stats.crashes++; this.ui.flashVignette('hit', 0.35); }
    } else if (impact > 7) {
      const pp = this.player.getPos();
      if (Math.hypot(v.pos.x - pp.x, v.pos.y - pp.z) < 45) {
        this.fx.sparksAt({ x: point.x, z: point.z }, 5, 0xffc24b);
        this.audio.playCrash(clamp(impact / 34, 0.08, 0.35));
      }
    }
  }

  onPlayerCarContact(other, rel, x, z) {
    this.fx.sparksAt({ x, z }, Math.min(16, 4 + Math.round(rel)), 0xffc24b);
    const k = clamp(rel / 24, 0.12, 1);
    this.audio.playCrash(k); this.fx.addShake(k * 0.5); this.ui.flashVignette('hit', 0.35);
    if (rel > 9) this.stats.crashes++;
    if (other === this.mission.truck) {
      this.mission.onPlayerRam(other, rel);
    } else if ((other.kind === 'police' || other.kind === 'patrol' || other.spec.isCop) && rel > 6.5 && this.police.wanted === 0) {
      this.police.notifyCrime('hitCopCar', { x, z });
    }
  }

  onPlayerHitPed(ped, v, sp) {
    this.stats.pedHits++;
    this.police.notifyCrime('hitPed', { x: v.pos.x, z: v.pos.y });
    this.peds.panicNear({ x: ped.x, z: ped.z }, 14, { x: v.pos.x, z: v.pos.y });
    this.ui.flashVignette('hit', 0.4); this.audio.playThump(0.42);
  }

  onBoundaryBump(v) {
    this.audio.playThump(0.35);
    if (this.time - this._boundaryToastT > 2.2) { this._boundaryToastT = this.time; this.ui.toast("Rico can't swim! The sea is off-limits.", '', '🌊', 1900); }
  }

  onVehicleDestroyed(v, source) {
    const p = this.player;
    if (v === this.mission.truck) { this.mission.onTruckDestroyed(); return; }
    if (p.currentVehicle === v) {
      this.fx.flashScreen(0.42, '#ffd9a0'); this.fx.addShake(1.0);
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const sideX = Math.cos(v.yaw), sideZ = -Math.sin(v.yaw);
      let ex = v.pos.x - fx * 1.5 + sideX * 2.2, ez = v.pos.y - fz * 1.5 + sideZ * 2.2;
      const res = this.world.resolveCircle(ex, ez, 0.45); ex = res.x; ez = res.z;
      p._detachFromVehicle();
      p.pos.set(ex, ez); p.vel.x = 0; p.vel.z = 0; p.yaw = v.yaw; p.camYaw = v.yaw; p.camInit = false;
      p.groundY = this.world.groundY(ex, ez); p.jumpY = p.groundY; p.onGround = true; p.boostTimer = 0;
      p.health = Math.max(10, p.health - 30); p.lastDamageT = this.time;
      p.invulnerable = true; setTimeout(() => { if (p) p.invulnerable = false; }, 1100);
      if (p.health <= 0) { this.onWasted('BLOWN UP'); return; }
      this.ui.toast('CAR WRECKED — grab new wheels!', 'red', '💥', 2400);
    }
    if ((v.kind === 'police' || v.kind === 'patrol') && !v._scriptedCounted) {
      v._scriptedCounted = true;
      this.stats.copsWrecked++; this.police.statsThisRun.copsWrecked++;
      if (source !== 'traffic' && source !== 'script') {
        p.addCharge(18);
        if (p.overdriveUnlocked) this.ui.toast('CRUISER WRECKED  +18% OVERDRIVE', 'cyan', '⚡', 1600);
      }
      if (this.police.wanted > 0) this.radio.emit('wreckCop', {});
    }
  }

  onBusted(cop) {
    if (this.mode !== 'play' || this.mission.inCutscene) return;
    this.mode = 'busted';
    this.audio.setHorn(false); this.audio.playBustedSting(); this.input.exitPointerLock();
    this.ui.setPrompt(null);
    const free = this.mission.phase === 'free' || this.mission.phase === 'done';
    this.ui.showFail({
      kicker: free ? 'CAUGHT BY THE LAW' : 'MISSION FAILED', title: 'BUSTED',
      sub: cop && cop.colorName ? "Mirage Bay's finest finally caught up with you. Bail is going to cost a fortune." : "The long arm of the law caught up with you.",
      cls: 'busted', retrySub: free ? 'Walk free (heat cleared)' : this.mission.checkpoint === 2 ? 'Retry the Vex-1 chase' : this.mission.checkpoint === 1 ? 'Retry the pier escape' : 'Restart the job',
    });
  }

  onWasted(reason) {
    if (this.mode !== 'play' || this.mission.inCutscene) return;
    this.mode = 'wasted';
    this.audio.setHorn(false); this.audio.playMissionFailed(); this.audio.playBustedSting(); this.input.exitPointerLock();
    this.ui.setPrompt(null);
    const free = this.mission.phase === 'free' || this.mission.phase === 'done';
    this.ui.showFail({
      kicker: free ? 'YOU DIED' : 'MISSION FAILED', title: 'WASTED',
      sub: free ? (reason || 'Rico Vega is taking a nap. A permanent one.') : (reason || 'Rico Vega is down — and the city keeps spinning without him.'),
      cls: '', retrySub: free ? 'Wake up at Casa Rico' : this.mission.checkpoint === 2 ? 'Retry the Vex-1 chase' : this.mission.checkpoint === 1 ? 'Retry the pier escape' : 'Restart the job',
    });
  }

  _banner(opts) { this._lastDistBanner = this.time; this.ui.banner(opts); }
  missionCardFlash() { const el = $('hud-mission'); if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  addMoney(n, bump = false) { this.money += n; this.ui.setMoney(this.money, bump); }

  // ------------------------------------------------------------------ main loop
  _loop(now) {
    requestAnimationFrame(this._loop);
    let dt = (now - this._last) / 1000; this._last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc > 2.5) {
      const fps = this._fpsFrames / this._fpsAcc;
      if (fps < 38 && !this._qualityDropped) {
        this._qualityDropped = true; this.pixelRatio = 1.0;
        this.renderer.setPixelRatio(1.0); this.composer.setPixelRatio(1.0);
        this.renderer.setSize(window.innerWidth, window.innerHeight); this.composer.setSize(window.innerWidth, window.innerHeight);
      }
      this._fpsAcc = 0; this._fpsFrames = 0;
    }
    if (this.mode !== 'paused') { this.time += dt; this._update(dt); }
    this.input.endFrame();
    this.composer.render();
  }

  _update(dt) {
    const t = this.time, mode = this.mode;
    const p = this.player, m = this.mission;

    // environment & world are always alive
    const pp = p.getPos();
    const focus = (mode === 'title') ? this._titleFocus : this._camTmp.set(pp.x, 0, pp.z);
    this.env.update(dt, t, this.camera, focus);
    this.world.applyNight(this.env.night, t);
    this.world.update(dt, t, this.camera);

    if (mode === 'title') {
      this.vehicles.update(dt, this.env.night, t);
      this.peds.update(dt, t);
      p.rig.group.visible = true;
      animateCharacter(p.rig, { speed: 0, dt, time: t });
      this._titleCamera(dt);
      this.mission.markerGroup.visible = false;
      this.fx.update(dt); this.ui.update(dt);
      this.audio.setMusicTarget(0.5);
      this.audio.update(dt, t, { inCar: false, speed: 0, maxSpeed: 30, throttle: 0, drift: 0, horn: false, cops: [], camPos: this.camera.position, camYaw: this._camYawFromCamera(), z: 0, engineBase: 85 });
      this._post();
      return;
    }
    if (mode === 'intro') {
      m.updateCutscene(dt, t);
      this.peds.update(dt, t);
      this.fx.update(dt); this.ui.update(dt);
      this.audio.update(dt, t, this._audioState(false));
      this._post();
      return;
    }
    if (mode === 'play' && m.inCutscene) {
      m.updateCutscene(dt, t);
      this.peds.update(dt, t);
      this.fx.update(dt); this.ui.update(dt);
      this.audio.update(dt, t, this._audioState(true));
      this._updateHud(dt);
      this._post();
      return;
    }
    if (mode === 'play') {
      this._updatePlay(dt, t);
      this._post();
      return;
    }
    if (mode === 'results') {
      this._orbitT += dt;
      const c = this._resultFocus;
      const a = this._orbitT * 0.12 + 2.2;
      this.camera.position.set(c.x + Math.cos(a) * 24, 9.5 + Math.sin(this._orbitT * 0.2) * 1.2, c.z + Math.sin(a) * 24);
      this.camera.lookAt(c.x - 1.5, 5.0, c.z - 3.0);
      if (Math.abs(this.camera.fov - 48) > 0.05) { this.camera.fov = 48; this.camera.updateProjectionMatrix(); }
      this.peds.update(dt, t);
      this.fx.update(dt); this.ui.update(dt); this.radio.update(dt);
      this.audio.update(dt, t, { inCar: false, speed: 0, maxSpeed: 30, throttle: 0, drift: 0, horn: false, cops: [], camPos: this.camera.position, camYaw: this._camYawFromCamera(), z: pp.z, engineBase: 85 });
      this.audio.setMusicTarget(0.4);
      this._post();
      return;
    }
    // failed / busted / wasted: keep the world breathing behind the overlay
    this.peds.update(dt, t);
    this.fx.update(dt); this.ui.update(dt);
    this.audio.update(dt, t, { inCar: false, speed: 0, maxSpeed: 30, throttle: 0, drift: 0, horn: false, cops: [], camPos: this.camera.position, camYaw: p.camYaw, z: pp.z, engineBase: 85 });
    this._post();
  }

  _post() {
    const n = this.env.night;
    const v = this.player.currentVehicle;
    const boost = v && v.boostActive ? 1 : 0;
    this.bloom.strength = lerp(0.24, 0.88, Math.pow(n, 0.8)) + boost * 0.14;
    this.bloom.threshold = lerp(0.82, 0.74, n);
    this.renderer.toneMappingExposure = lerp(1.22, 1.02, n);
  }

  // ------------------------------------------------------------------ title camera
  _titleCamera(dt) {
    const t = this.time;
    // slow golden-hour orbit over the east side of the city; skyline, sea and streets drift by on the right
    const a = 0.52 + Math.sin(t * 0.04) * 0.15;
    const r = 258;
    const cx = Math.cos(a) * r, cz = 22 + Math.sin(a) * r, cy = 66 + Math.sin(t * 0.08) * 5;
    const k = 1 - Math.exp(-2.0 * dt);
    this.camera.position.x = lerp(this.camera.position.x, cx, this._titleInit ? k : 1);
    this.camera.position.y = lerp(this.camera.position.y, cy, this._titleInit ? k : 1);
    this.camera.position.z = lerp(this.camera.position.z, cz, this._titleInit ? k : 1);
    this._titleInit = true;
    this.camera.lookAt(18, 22, -52);
    if (Math.abs(this.camera.fov - 52) > 0.05) { this.camera.fov = 52; this.camera.updateProjectionMatrix(); }
  }
  _camYawFromCamera() {
    const f = new THREE.Vector3(); this.camera.getWorldDirection(f);
    return Math.atan2(f.x, f.z);
  }

  // ------------------------------------------------------------------ gameplay update
  _updatePlay(dt, t) {
    const p = this.player, m = this.mission, inp = this.input;
    p.update(dt, inp, t);
    this.vehicles.update(dt, this.env.night, t);
    this.peds.update(dt, t);
    this.police.update(dt, t);
    m.update(dt, t);
    if (m.inCutscene) {
      // let the cutscene take over the camera right away
      if (m.cut) { m.updateCutscene(0.0001, t); }
    } else if (this.mode === 'play') {
      p.updateCamera(this.camera, dt, t);
    }
    if (this.mode !== 'play') {
      // mode changed inside an event (busted / wasted / fail)
      this.fx.update(dt); this.ui.update(dt); this.radio.update(dt);
      this.audio.update(dt, t, this._audioState(false));
      this._post();
      return;
    }
    this._updateGameplayExtras(dt, t);
    this.fx.update(dt); this.ui.update(dt); this.radio.update(dt);
    this.audio.update(dt, t, this._audioState(true));
    this._updateHud(dt);
  }

  _updateGameplayExtras(dt, t) {
    const p = this.player, v = p.currentVehicle, s = this.stats;
    if (!v) return;
    s.topSpeed = Math.max(s.topSpeed, v.absSpeed());
    if (v.drifting) s.driftTime += dt;
    if (v.absSpeed() > 11) {
      const list = this.vehicles.vehicles;
      for (let i = 0; i < list.length; i++) {
        const o = list[i]; if (o === v || o.destroyed) continue;
        const dx = o.pos.x - v.pos.x, dz = o.pos.y - v.pos.y;
        const lim = (v.spec.len + o.spec.len) * 0.5 + 2.9;
        const d2 = dx * dx + dz * dz;
        if (d2 > lim * lim) continue;
        const minD = (v.spec.len + o.spec.len) * 0.34;
        if (d2 < minD * minD) continue;
        const rel = Math.hypot(o.vx - v.vx, o.vz - v.vz);
        if (rel < 9) continue;
        const last = this._nmCd.get(o.id) ?? -99;
        if (t - last < 3.5) continue;
        this._nmCd.set(o.id, t);
        s.nearMisses++;
        p.onNearMiss();
        if (Math.random() < 0.28) this.radio.emit('nearMiss', {});
      }
    }
  }

  _audioState(includeCops = true) {
    const p = this.player, v = p.currentVehicle, inp = this.input;
    let drift = 0;
    if (v) {
      const hand = v.input.handbrake && Math.abs(v.speed) > 4;
      drift = clamp(Math.max(Math.abs(v.latSpeed) / 7, hand ? 0.5 : 0), 0, 1) * (v.absSpeed() > 4 ? 1 : 0);
      if (v.boostActive) drift = Math.max(drift, 0.22);
    }
    return {
      inCar: !!v, speed: v ? v.absSpeed() : 0, maxSpeed: v ? v.spec.maxSpeed : 30, throttle: v ? v.input.throttle : 0,
      boost: !!(v && v.boostActive), drift, horn: !!(v && this.mode === 'play' && !this.mission.inCutscene && inp.isDown('KeyH')),
      cops: includeCops ? this.police.cops : [], camPos: this.camera.position, camYaw: this.mission.inCutscene || this.mode === 'intro' ? this._camYawFromCamera() : p.camYaw,
      z: p.getPos().z, engineBase: v ? v.spec.engine : 85,
    };
  }

  // ------------------------------------------------------------------ HUD
  _updateHud(dt) {
    const p = this.player, m = this.mission, ui = this.ui, pp = p.getPos(), v = p.currentVehicle;
    const o = m.getObjective();
    const activePhase = m.phase === 'pickup' || m.phase === 'escape' || m.phase === 'chase';
    let dist = null;
    if (o.x !== null) dist = Math.hypot(pp.x - o.x, pp.z - o.z);
    ui.setMission({ chapter: o.chapter, title: o.title, desc: o.desc, dist, timer: activePhase ? '⏱ ' + fmtTime(m.timer) : '' });
    ui.setVehicleHud(v, p);

    // context prompt (overdrive advice takes priority)
    let prompt = null;
    if (!m.inCutscene) {
      if (v && p.overdriveUnlocked && p.odCharge >= 50 && p.odCooldown <= 0 && !v.boostActive) {
        let inRange = 0;
        for (const c of this.police.cops) if (c.kind === 'police' && !c.destroyed && c.disabledTimer <= 0 && Math.hypot(c.pos.x - pp.x, c.pos.y - pp.z) < 32) inRange++;
        if (m.phase === 'chase' && m.truck && !m.truck.destroyed && Math.hypot(m.truck.pos.x - pp.x, m.truck.pos.y - pp.z) < 34) inRange++;
        if (inRange > 0) prompt = { html: `<span class="pkey">Q</span> MIRAGE OVERDRIVE <span class="pdim">· EMP ${inRange} target${inRange > 1 ? 's' : ''} in range</span>`, cls: 'od' };
      }
      if (!prompt) prompt = p.getPrompt();
    }
    ui.setPrompt(prompt);

    // district & clock
    const d = this.world.districtAt(pp.x, pp.z);
    if (d.name !== this._lastDistrict) {
      const first = this._lastDistrict === '';
      this._lastDistrict = d.name;
      if (!first && this.time - this._lastDistBanner > 9 && !m.inCutscene && !this.ui.el.banner.classList.contains('show')) this._banner({ small: 'MIRAGE BAY', big: d.name, sub: '', cls: 'gold', duration: 2200 });
    }
    let clock;
    if (this.env.night > 0.75) clock = '11:58 PM';
    else {
      const mins = 19 * 60 + 42 + Math.floor(this.time / 2.5);
      const h24 = Math.floor(mins / 60) % 24, mm = mins % 60;
      const h12 = ((h24 + 11) % 12) + 1; clock = `${h12}:${String(mm).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`;
    }
    ui.setMeta(d.name, clock);
    ui.drawRadar(this);
    if (m.inCutscene) ui.clearSpeedFx();
    else ui.updateOverlayFx(dt, { speedRatio: v ? v.absSpeed() / v.spec.maxSpeed : p.speed / 7.1, boost: !!(v && v.boostActive), wanted: this.police.wanted });
  }
}

// ---------------------------------------------------------------------------
async function boot() {
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const game = new Game();
    await game.init();
  } catch (e) {
    console.error(e);
    window.__bootError = String(e && e.stack || e);
    const t = $('load-text'); if (t) { t.textContent = 'FAILED TO START: ' + (e && e.message || e); t.style.color = '#ff6b76'; }
  }
}
boot();

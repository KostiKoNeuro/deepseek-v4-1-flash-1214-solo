// ============================================================================
// MIRAGE BAY — crime, wanted level, police dispatch, pursuit & busted logic
// ============================================================================
import { ROADS, CAR_TYPES } from './config.js';
import { clamp, angNorm } from './utils.js';
import { AIDriver } from './ai.js';

const CRIME_DEFS = {
  gta:      { stars: 1, mode: 'atleast', label: 'GRAND THEFT AUTO', pedRadius: 27 },
  carjack:  { stars: 1, mode: 'atleast', label: 'CARJACKING', pedRadius: 28 },
  copCar:   { stars: 2, mode: 'atleast', label: 'STEALING A POLICE CRUISER', pedRadius: 32 },
  hitPed:   { stars: 1, mode: 'add', label: 'HIT AND RUN', pedRadius: 26, cd: 2.5 },
  hitCopCar:{ stars: 1, mode: 'add', label: 'RECKLESS DRIVING', pedRadius: 14, cd: 2.0 },
  reckless: { stars: 1, mode: 'atleast', label: 'RECKLESS DRIVING', pedRadius: 18, cd: 5 },
};

const DESIRED = [0, 2, 3, 4, 5, 6];

export class PoliceSystem {
  constructor(game) {
    this.game = game;
    this.wanted = 0;
    this.minWanted = 0;
    this.cops = [];            // all police-ish vehicles (patrols + chasers)
    this.evadeTimer = 0;
    this.evadeNeed = 10;
    this.pursuitT = 0; this.everSeen = false;
    this.seen = false;
    this.searching = false;
    this.spawnTimer = 0;
    this.patrolTimer = 0;
    this.bustTimer = 0;
    this.evId = 0;
    this._cd = {};
    this._radioT = 0;
    this._sirenT = 0;
    this.statsThisRun = { copsWrecked: 0, maxWanted: 0 };
    game.peds.onCallPolice = (ped) => this._onWitnessCall(ped);
  }

  // ------------------------------------------------------------ wanted control
  reset(silent = true) {
    this.wanted = 0; this.minWanted = 0; this.evadeTimer = 0; this.bustTimer = 0; this.seen = false; this.searching = false; this.pursuitT = 0; this.everSeen = false;
    this.clearAllCops();
    if (!silent) this.game.onWantedChanged(0, false, '');
  }
  setWantedExact(n, label = '', { force = false } = {}) {
    n = clamp(n, 0, 5);
    if (!force && n === this.wanted) return;
    const up = n > this.wanted;
    if (this.wanted === 0 && n > 0) { this.pursuitT = 0; this.everSeen = false; }
    this.wanted = n;
    this.evadeTimer = 0; this.bustTimer = 0;
    if (up) this.statsThisRun.maxWanted = Math.max(this.statsThisRun.maxWanted, n);
    this.game.onWantedChanged(this.wanted, up, label);
  }
  setLockdown(n, label = 'LOCKDOWN') {
    this.minWanted = n;
    if (this.wanted < n) this.setWantedExact(n, label, { force: true });
    else this.game.onWantedChanged(this.wanted, false, label);
  }
  unlock() { this.minWanted = 0; }
  addStars(n, label = '') {
    const nw = clamp(Math.max(this.minWanted, this.wanted + n), 0, 5);
    if (nw !== this.wanted) { const up = nw > this.wanted; this.wanted = nw; this.evadeTimer = 0; if (up) this.statsThisRun.maxWanted = Math.max(this.statsThisRun.maxWanted, nw); this.game.onWantedChanged(this.wanted, up, label); }
  }

  applyCrimeEvent(ev) {
    if (ev.applied) return;
    ev.applied = true;
    const def = CRIME_DEFS[ev.type] || CRIME_DEFS.gta;
    const now = this.game.time;
    if (def.cd && now - (this._cd[ev.type] ?? -99) < def.cd) return;
    if (def.cd) this._cd[ev.type] = now;
    let nw;
    if (def.mode === 'atleast') nw = Math.max(this.wanted, def.stars);
    else nw = this.wanted + def.stars;
    nw = clamp(Math.max(nw, this.minWanted), 0, 5);
    if (nw > this.wanted) {
      const up = true;
      if (this.wanted === 0) { this.pursuitT = 0; this.everSeen = false; }
      this.wanted = nw; this.evadeTimer = 0;
      this.statsThisRun.maxWanted = Math.max(this.statsThisRun.maxWanted, nw);
      this.game.onWantedChanged(this.wanted, up, ev.label || def.label);
    } else if (ev.type === 'gta' || ev.type === 'carjack') {
      // still refresh search state
      this.evadeTimer = 0;
    }
  }

  // Called by gameplay when the player breaks the law.
  notifyCrime(type, pos, opts = {}) {
    const def = CRIME_DEFS[type] || CRIME_DEFS.gta;
    const ev = { id: ++this.evId, type, stars: def.stars, label: opts.label || def.label, pos: { ...pos }, applied: false };
    // 1) cops / patrols with line of sight
    let direct = false;
    for (const c of this.cops) {
      if (c.destroyed || c.removeTimer > 0) continue;
      const d = Math.hypot(c.pos.x - pos.x, c.pos.y - pos.z);
      if (d < 58 && this.game.world.hasLOS(c.pos.x, c.pos.y, pos.x, pos.z)) {
        direct = true;
        if (c.kind === 'patrol' && this.wanted === 0 && !opts.noPromote) this.promotePatrol(c);
      }
    }
    // 2) pedestrians witnessing & calling
    const callers = this.game.peds.alertCrime(pos, opts.pedRadius ?? def.pedRadius ?? 26, type);
    for (const p of this.game.peds.peds) if (p.state === 'call' && p.crimeType === type && !p.crimeEvent) p.crimeEvent = ev;
    if (direct || opts.direct) {
      this.applyCrimeEvent(ev);
    } else if (callers === 0 && this.wanted === 0 && type !== 'hitPed') {
      this.game.ui.toast('No witnesses. This time.', '', '👁', 2200);
    }
    return ev;
  }

  _onWitnessCall(ped) {
    if (ped.crimeEvent) {
      this.applyCrimeEvent(ped.crimeEvent);
      ped.crimeEvent = null;
    }
  }

  // ------------------------------------------------------------ spawn helpers
  _nodeSpawn(minD = 55, maxD = 108) {
    const p = this.game.player; const pp = p.getPos();
    let best = null;
    for (let tries = 0; tries < 40; tries++) {
      const i = Math.floor(Math.random() * ROADS.length), j = Math.floor(Math.random() * ROADS.length);
      // offset slightly into the right lane
      const x = ROADS[i] + (Math.random() < 0.5 ? -2.4 : 2.4), z = ROADS[j] + (Math.random() < 0.5 ? -2.4 : 2.4);
      const d = Math.hypot(x - pp.x, z - pp.z);
      if (d < minD || d > maxD) continue;
      if (this.game.vehicles.vehicles.some(v => Math.hypot(v.pos.x - x, v.pos.y - z) < 7.5)) continue;
      best = { x: ROADS[i], z: ROADS[j] };
      if (d < 85) break;
    }
    return best;
  }

  spawnCop(opts = {}) {
    const g = this.game;
    let { x, z, yaw, type, hold = false, silent = false } = opts;
    if (x === undefined) {
      const sp = this._nodeSpawn(44, 84);
      if (!sp) return null;
      x = sp.x; z = sp.z;
    }
    if (yaw === undefined) yaw = Math.random() * Math.PI * 2;
    if (!type) type = (this.wanted >= 4 && Math.random() < 0.45) ? 'policeSuv' : 'police';
    // avoid spawning on top of another vehicle
    for (let k = 0; k < 4; k++) {
      if (!g.vehicles.vehicles.some(v => Math.hypot(v.pos.x - x, v.pos.y - z) < 4.5)) break;
      x += 4.6; z += 2.2;
    }
    const v = g.vehicles.createVehicle({ type, x, z, yaw, color: 0x161c2a, kind: 'police', driver: 'ai' });
    v.ai = new AIDriver(g, 'police'); v.ai.promoteToPolice(v);
    v.isCop = true; v.hold = hold; v._scripted = !!opts.scripted;
    v._thinkT = Math.random() * 0.2; v._shootT = 1.2 + Math.random() * 1.2;
    v.sirenOn = true;
    this.cops.push(v);
    if (!silent) g.audio.playDispatch();
    return v;
  }

  spawnScriptedCops(list) {
    const out = [];
    for (const o of list) { const c = this.spawnCop({ ...o, scripted: true, silent: true }); if (c) out.push(c); }
    return out;
  }

  spawnPatrol() {
    const g = this.game;
    const sp = this._nodeSpawn(38, 105);
    if (!sp) return null;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    // choose a valid neighbor edge from sp
    const i = ROADS.indexOf(sp.x), j = ROADS.indexOf(sp.z);
    const opts = dirs.map(([di, dj]) => [i + di, j + dj]).filter(([a, b]) => a >= 0 && a < ROADS.length && b >= 0 && b < ROADS.length);
    if (!opts.length) return null;
    const next = opts[Math.floor(Math.random() * opts.length)];
    const dirX = Math.sign(next[0] - i), dirZ = Math.sign(next[1] - j);
    const x = ROADS[i] - dirZ * 2.0 + dirX * 3, z = ROADS[j] + dirX * 2.0 + dirZ * 3;
    if (g.vehicles.vehicles.some(v => Math.hypot(v.pos.x - x, v.pos.y - z) < 7)) return null;
    const type = Math.random() < 0.25 ? 'policeSuv' : 'police';
    const v = g.vehicles.createVehicle({ type, x, z, yaw: Math.atan2(dirX, dirZ), color: 0x161c2a, kind: 'patrol', driver: 'ai' });
    v.ai = new AIDriver(g, 'patrol'); v.ai.initTraffic(v, [i, j], next);
    v.isCop = true; v.sirenOn = false;
    v.vx = Math.sin(v.yaw) * 9; v.vz = Math.cos(v.yaw) * 9;
    this.cops.push(v);
    return v;
  }

  promotePatrol(v) {
    if (v.kind !== 'patrol') return;
    v.kind = 'police'; v.sirenOn = true; v.hold = false;
    v.ai.promoteToPolice(v);
    this.game.ui.toast('Patrol unit joined the pursuit!', 'red', '🚨', 1800);
  }

  despawn(v) {
    const i = this.cops.indexOf(v); if (i >= 0) this.cops.splice(i, 1);
    const j = this.game.vehicles.vehicles.indexOf(v); if (j >= 0) this.game.vehicles.remove(v);
  }

  clearAllCops() {
    for (const v of this.cops.slice()) { const j = this.game.vehicles.vehicles.indexOf(v); if (j >= 0) this.game.vehicles.remove(v); }
    this.cops.length = 0;
    this.patrolTimer = 2.5;
  }

  relocateCop(v) {
    const p = this.game.player; const pp = p.getPos();
    for (let tries = 0; tries < 16; tries++) {
      const i = Math.floor(Math.random() * ROADS.length), j = Math.floor(Math.random() * ROADS.length);
      const d = Math.hypot(ROADS[i] - pp.x, ROADS[j] - pp.z);
      if (d < 32 || d > 75) continue;
      if (this.game.vehicles.vehicles.some(o => o !== v && Math.hypot(o.pos.x - ROADS[i], o.pos.y - ROADS[j]) < 6)) continue;
      v.pos.set(ROADS[i], ROADS[j]); v.vx = 0; v.vz = 0; v.yaw = Math.atan2(pp.x - ROADS[i], pp.z - ROADS[j]); v._path = null; v._thinkT = 0;
      return;
    }
  }

  canShoot() {
    return this.wanted >= 3 && this.game.mode === 'play' && !this.game.mission.inCutscene;
  }

  copShoot(cop, dist) {
    const g = this.game, p = g.player;
    if (!p || p.invulnerable || g.mode !== 'play') return;
    const fx = Math.sin(cop.yaw), fz = Math.cos(cop.yaw);
    const from = { x: cop.pos.x + fx * cop.spec.len * 0.42 + (-fz) * 0.5, y: 1.15, z: cop.pos.y + fz * cop.spec.len * 0.42 + fx * 0.5 };
    const to = p.getAimPoint();
    const hitChance = clamp(0.38 - dist * 0.005, 0.1, 0.36);
    const hit = Math.random() < hitChance;
    const end = hit ? to : { x: to.x + (Math.random() - 0.5) * 3.2, y: to.y + (Math.random() - 0.5) * 1.6, z: to.z + (Math.random() - 0.5) * 3.2 };
    g.fx.tracer(from, end, 0xffe2a0);
    g.audio.playGunshot(clamp(1 - dist / 60, 0.15, 0.75));
    if (hit) {
      g.fx.sparkBurst({ x: to.x, z: to.z }, { count: 6, speed: 4.5, color: 0xffd27a, life: 0.3, y: to.y, up: 0.35 });
      p.takeShotDamage(p.onFoot ? 5.2 : 2.4, cop);
    }
  }

  onEmp(pos, radius, sourceV) {
    let hit = 0;
    for (const c of this.cops) {
      if (c.destroyed || c === sourceV) continue;
      const d = Math.hypot(c.pos.x - pos.x, c.pos.y - pos.z);
      if (d > radius) continue;
      c.disabledTimer = Math.max(c.disabledTimer, 5.0);
      c.hold = false; c._sees = false; c._los = false;
      c.vx *= 0.45; c.vz *= 0.45;
      this.game.fx.sparkBurst(c.pos, { count: 18, speed: 9, color: 0x27e6ff, life: 0.55, y: 1.0 });
      hit++;
    }
    return hit;
  }

  // ------------------------------------------------------------ frame update
  update(dt, time) {
    const g = this.game, p = g.player;
    if (!p) return;
    const pp = p.getPos();
    // prune cops that were removed/wrecked & timed out
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i];
      if (g.vehicles.vehicles.indexOf(c) < 0) { this.cops.splice(i, 1); continue; }
      if (c.destroyed && c.removeTimer <= 0) { this.despawn(c); continue; }
    }
    if (g.mode !== 'play') { this.game.ui.setEvade(0, this.wanted, false, false); return; }

    // ---- sight / evasion
    let seen = false;
    for (const c of this.cops) {
      if (c.destroyed || c.disabledTimer > 0 || c.removeTimer > 0) continue;
      if (c.kind === 'patrol') {
        const d = Math.hypot(c.pos.x - pp.x, c.pos.y - pp.z);
        const los = d < 42 && g.world.hasLOS(c.pos.x, c.pos.y, pp.x, pp.z);
        if (this.wanted > 0 && los && d < 36 && Math.random() < 0.2) this.promotePatrol(c);
        if (los && d < 46) seen = true;
      } else if (c.kind === 'police') {
        if (c._sees) seen = true;
      }
    }
    this.seen = seen;
    this.searching = this.wanted > 0 && !seen && this.minWanted === 0;
    this.evadeNeed = 7 + this.wanted * 3;

    if (this.wanted > 0) {
      this.pursuitT += dt;
      if (seen) this.everSeen = true;
      if (this.minWanted > 0) { this.evadeTimer = 0; }
      else if (seen) this.evadeTimer = 0;
      else if (!this.everSeen && this.pursuitT < 14) { this.evadeTimer = 0; }
      else {
        this.evadeTimer += dt;
        if (this.evadeTimer >= this.evadeNeed) {
          this.evadeTimer = 0;
          const nw = Math.max(this.minWanted, this.wanted - 1);
          const dropped = this.wanted - nw;
          this.wanted = nw;
          g.onWantedChanged(this.wanted, false, 'HEAT LOST');
          if (nw === 0) { this.clearAllCops(); this.everSeen = false; this.pursuitT = 0; }
          else {
            // make the farthest unit peel off
            let far = null, fd = 0;
            for (const c of this.cops) { if (c.kind !== 'police') continue; const d = Math.hypot(c.pos.x - pp.x, c.pos.y - pp.z); if (d > fd) { fd = d; far = c; } }
            if (far && fd > 30) this.despawn(far);
          }
        }
      }
    }

    // ---- dispatch
    const chasers = this.cops.filter(c => c.kind === 'police' && !c.destroyed);
    const patrols = this.cops.filter(c => c.kind === 'patrol' && !c.destroyed);
    if (this.wanted > 0) {
      const desired = Math.min(DESIRED[this.wanted], this.chaseCap ?? 6);
      if (chasers.length < desired) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = Math.max(0.7, 2.1 - this.wanted * 0.22);
          this.spawnCop();
        }
      } else if (chasers.length > desired) {
        // let the farthest car drop back if it's far away
        let far = null, fd = 0;
        for (const c of chasers) { const d = Math.hypot(c.pos.x - pp.x, c.pos.y - pp.z); if (d > fd) { fd = d; far = c; } }
        if (far && fd > 105) this.despawn(far);
      }
      // patrols that are close join the chase once heat is on
      for (const c of patrols) {
        if (chasers.length >= desired + 1) break;
        const d = Math.hypot(c.pos.x - pp.x, c.pos.y - pp.z);
        if (d < 35 && this.wanted >= 2) { this.promotePatrol(c); }
      }
    } else {
      // free roam patrols
      if (patrols.length < 2) {
        this.patrolTimer -= dt;
        if (this.patrolTimer <= 0) { this.patrolTimer = 3.5; this.spawnPatrol(); }
      }
      // recycle far patrols
      for (const c of patrols) {
        const d = Math.hypot(c.pos.x - pp.x, c.pos.y - pp.z);
        if (d > 185 || c.pos.y > 232) this.despawn(c);
      }
    }
    // siren flag state
    for (const c of this.cops) {
      c.sirenOn = c.kind === 'police' && !c.destroyed;
      if (c.kind === 'patrol') c.sirenOn = false;
    }

    // ---- busted
    const pv = p.currentVehicle;
    const inp = g.input;
    const flooring = inp.isDown('KeyW') || inp.isDown('ArrowUp');
    const canBeBusted = this.wanted > 0 && !p.invulnerable && !g.mission.inCutscene && g.mode === 'play';
    const surrender = pv ? (pv.absSpeed() < 1.3 && !flooring) : !p.onFootMovingFast();
    if (canBeBusted && surrender) {
      let near = null, nd = 1e9;
      for (const c of this.cops) {
        if (c.destroyed || c.disabledTimer > 0 || c.kind === 'patrol') continue;
        const d = Math.hypot(c.pos.x - pp.x, c.pos.y - pp.z);
        if (d < nd) { nd = d; near = c; }
      }
      const lim = p.onFoot ? 4.9 : 5.6;
      if (near && nd < lim) this.bustTimer += dt; else this.bustTimer = Math.max(0, this.bustTimer - dt * 2.5);
      if (this.bustTimer > 1.4) { this.bustTimer = 0; g.onBusted(near); }
    } else this.bustTimer = Math.max(0, this.bustTimer - dt * 2);

    // ---- radio chatter
    this._radioT -= dt;
    if (this.wanted > 0 && this._radioT <= 0 && g.radio) {
      this._radioT = 10 + Math.random() * 5;
      if (this.wanted >= 2 || chasers.some(c => c._sees)) g.radio.policeChatter();
    }
    g.ui.setEvade(this.wanted > 0 && this.minWanted === 0 ? this.evadeTimer / this.evadeNeed : 0, this.wanted, this.searching, seen);
  }
}

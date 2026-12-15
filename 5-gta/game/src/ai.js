// ============================================================================
// MIRAGE BAY — AI drivers: traffic, patrol, police pursuit, VEX-1 truck
// ============================================================================
import { ROADS } from './config.js';
import { clamp, angNorm, angDiff } from './utils.js';

const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function lanePoint(cur, next, offset = 2.2) {
  const di = Math.sign(next[0] - cur[0]), dj = Math.sign(next[1] - cur[1]);
  const tx = ROADS[next[0]], tz = ROADS[next[1]];
  // right vector for dir (di,dj): (-dj, di)
  return { x: tx + (-dj) * offset, z: tz + di * offset };
}

export class AIDriver {
  constructor(game, mode = 'traffic') {
    this.game = game;
    this.mode = mode; // 'traffic' | 'patrol' | 'police' | 'truck'
    this.cur = [0, 0]; this.next = [1, 0]; this.prev = null;
    this.truckPath = null; this.wp = 0;
    this.thinkT = 0;
  }

  initTraffic(v, cur, next, prev = null) {
    v._cur = cur; v._next = next; v._prev = prev;
    this.cur = cur; this.next = next; this.prev = prev;
  }

  update(dt, v) {
    switch (this.mode) {
      case 'traffic': this._updateTraffic(dt, v, 11.5); break;
      case 'patrol': this._updateTraffic(dt, v, 12.5); break;
      case 'police': this._updatePolice(dt, v); break;
      case 'truck': this._updateTruck(dt, v); break;
      default: v.setInput(0, 0, true); break;
    }
  }

  // ---------------------------------------------------------------- traffic / patrol
  _chooseNext(v) {
    const cur = v._next, prev = v._cur;
    const opts = [];
    for (const [di, dj] of NEIGHBORS) {
      const ni = cur[0] + di, nj = cur[1] + dj;
      if (ni < 0 || ni >= ROADS.length || nj < 0 || nj >= ROADS.length) continue;
      if (prev && ni === prev[0] && nj === prev[1]) continue; // no U-turns
      const isStraight = (cur[0] - prev[0] === di && cur[1] - prev[1] === dj);
      opts.push({ n: [ni, nj], w: isStraight ? 0.56 : 0.22 });
    }
    if (!opts.length) { v._prev = v._next; v._cur = [v._next[0] - (prev[0] - v._next[0] || 1) * 0, v._next[1]]; v._next = prev; return; }
    let sum = 0; for (const o of opts) sum += o.w;
    let r = Math.random() * sum;
    let pick = opts[0].n;
    for (const o of opts) { r -= o.w; if (r <= 0) { pick = o.n; break; } }
    v._prev = v._cur; v._cur = v._next; v._next = pick;
  }

  _updateTraffic(dt, v, cruise) {
    if (v._revT > 0) {
      v._revT -= dt;
      v.setInput(-1, -(v._revSteer || 0), false);
      return;
    }
    // stuck-count safety
    if (v._revCount >= 3) {
      v._revCount = 0;
      if (this.mode === 'traffic') { this.game.vehicles.resetTrafficCar(v); return; }
    }
    const cur = v._cur, next = v._next;
    if (!cur || !next) return;
    const lp = lanePoint(cur, next, this.mode === 'patrol' ? 2.0 : 2.2);
    let dx = lp.x - v.pos.x, dz = lp.z - v.pos.y;
    let dist = Math.hypot(dx, dz);
    // advance when close to the target node or if we've crossed it
    const ni = ROADS[next[0]], nj = ROADS[next[1]];
    const dirX = Math.sign(next[0] - cur[0]), dirZ = Math.sign(next[1] - cur[1]);
    const past = (v.pos.x - ni) * dirX + (v.pos.y - nj) * dirZ > 1.5;
    if (dist < 5.0 || past) {
      this._chooseNext(v);
      return;
    }
    const blocked = this._trafficBlocked(v);
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    // slow down for turns
    const desired = Math.atan2(dx, dz);
    const diff = angDiff(v.yaw, desired);
    const turnSlow = 1 - clamp((Math.abs(diff) - 0.2) / 1.0, 0, 0.55);
    this._driveTo(v, lp.x, lp.z, cruise * turnSlow, { blocked });
  }

  _trafficBlocked(v) {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const spd = Math.max(0, v.speed);
    const look = 4.4 + spd * 0.62;
    const px = v.pos.x + fx * look, pz = v.pos.y + fz * look;
    const vs = this.game.vehicles.vehicles;
    for (let i = 0; i < vs.length; i++) {
      const o = vs[i]; if (o === v) continue;
      const rx = o.pos.x - px, rz = o.pos.y - pz;
      if (rx * rx + rz * rz > 16) continue;
      const relx = o.pos.x - v.pos.x, relz = o.pos.y - v.pos.y;
      const ahead = relx * fx + relz * fz;
      if (ahead < 1.2) continue;
      const lat = Math.abs(relx * -fz + relz * fx);
      const reach = (o.spec.wid + v.spec.wid) * 0.5 + 1.4;
      if (lat > reach) continue;
      // project obstacle along path
      const along = Math.hypot(relx, relz);
      const threshold = 3.2 + v.spec.len * 0.5 + o.spec.len * 0.35 + Math.max(0, spd - (o.destroyed ? 0 : Math.max(0, o.speed))) * 0.5;
      if (along < threshold) {
        // if the obstacle is moving away faster and we're slow, don't block
        if (!o.destroyed && o.speed > spd + 4 && along > 6.5) continue;
        return true;
      }
    }
    const p = this.game.player;
    if (p && p.onFoot) {
      const pp = p.getPos();
      const relx = pp.x - v.pos.x, relz = pp.z - v.pos.y;
      const ahead = relx * fx + relz * fz;
      const lat = Math.abs(relx * -fz + relz * fx);
      if (ahead > 0.8 && ahead < 6.5 + spd * 0.5 && lat < 1.9) return true;
    }
    if (this.game.peds) {
      const ax = v.pos.x + fx * (v.spec.len * 0.5 + 2.2), az = v.pos.y + fz * (v.spec.len * 0.5 + 2.2);
      if (this.game.peds.anyInFront(ax, az, fx, fz, 3.6 + spd * 0.42, 1.7)) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- police
  promoteToPolice(v) {
    this.mode = 'police';
    v._thinkT = 0; v._revT = 0; v._path = null; v._pathI = 0; v._shootT = 1.0; v._los = false; v._direct = false;
  }

  _updatePolice(dt, v) {
    const game = this.game, p = game.player;
    if (!p) { v.setInput(0, 0, true); return; }
    if (v.frozen) { v.setInput(0, 0, true); v._sees = false; v._los = false; return; }
    if (v.disabledTimer > 0) { v.setInput(0, 0, true); v._sees = false; return; }
    if (v._revT > 0) {
      v._revT -= dt;
      v.setInput(-1, -(v._revSteer || 0), false);
      return;
    }
    if (v.hold) {
      const pp0 = p.getPos(); const d0 = Math.hypot(pp0.x - v.pos.x, pp0.z - v.pos.y);
      if (d0 > 24) { v.setInput(0, 0, true); v._sees = false; v._los = false; return; }
      v.hold = false; v._thinkT = 0;
    }
    const pp = p.getPos(); const pv = p.getVel();
    const dx = pp.x - v.pos.x, dz = pp.z - v.pos.y;
    const dist = Math.hypot(dx, dz);
    const world = game.world;
    v._thinkT -= dt;
    if (v._thinkT <= 0) {
      v._thinkT = 0.38 + Math.random() * 0.18;
      const los = dist < 80 && world.hasLOS(v.pos.x, v.pos.y, pp.x, pp.z);
      v._los = los;
      v._sees = los && dist < 68 && p.isVisibleToCops();
      v._direct = dist < 42 && (los || dist < 14) && !p.invulnerable;
      if (!v._direct) {
        const sn = world.nearestNode(v.pos.x, v.pos.y), gn = world.nearestNode(pp.x, pp.z);
        v._path = world.findPath(sn[0], sn[1], gn[0], gn[1]);
        v._pathI = 0;
      }
    }
    let tx, tz, speedLim;
    const wLevel = game.police.wanted;
    const wFac = wLevel <= 1 ? 0.78 : wLevel === 2 ? 0.88 : wLevel === 3 ? 0.93 : wLevel === 4 ? 0.99 : 1.03;
    if (v._direct) {
      const lead = clamp(dist / 34, 0, 1) * 0.2;
      tx = pp.x + pv.x * lead; tz = pp.z + pv.z * lead;
      speedLim = v.spec.maxSpeed * 1.0 * wFac;
      if (p.onFoot && dist < 12) speedLim = Math.min(speedLim, Math.max(0, (dist - 4.4) * 2.4));
      // 1-star patrols tail the suspect closely instead of PIT-ing them into the next century
      if (wLevel <= 1 && p.currentVehicle) {
        const pspd = p.currentVehicle.absSpeed();
        if (dist < 11) {
          const inv = 1 / (pspd + 0.01);
          const back = pspd < 2.5 ? 6.0 : 7.6;
          tx = pp.x - pv.x * inv * back; tz = pp.z - pv.z * inv * back;
          speedLim = Math.max(3, pspd + (dist < 7 ? -1.5 : 1.5));
          if (pspd < 2.5) speedLim = 0; // suspect stopped: park behind and wait for the arrest
        }
      }
    } else {
      const path = v._path;
      if (path && v._pathI < path.length) {
        let node = path[v._pathI];
        let nx = ROADS[node[0]], nz = ROADS[node[1]];
        if (Math.hypot(nx - v.pos.x, nz - v.pos.y) < 6.5) {
          v._pathI++;
          if (v._pathI < path.length) { node = path[v._pathI]; nx = ROADS[node[0]]; nz = ROADS[node[1]]; }
        }
        tx = nx; tz = nz;
      } else { tx = pp.x; tz = pp.z; }
      speedLim = v.spec.maxSpeed * 0.95 * Math.max(0.84, wFac);
    }
    this._driveTo(v, tx, tz, speedLim, { steerGain: 2.3 });
    // stuck far away → relocate
    if (v._revCount >= 4) {
      v._revCount = 0;
      if (!v._direct && dist > 55) game.police.relocateCop(v);
    }
    // shooting
    if (v._shootT === undefined) v._shootT = 1.2;
    v._shootT -= dt;
    if (v._shootT <= 0 && v._los && dist < 36 && dist > 5 && !p.invulnerable) {
      if (game.police.canShoot()) {
        v._shootT = 1.65 + Math.random() * 1.25;
        game.police.copShoot(v, dist);
      } else v._shootT = 0.4;
    }
  }

  // ---------------------------------------------------------------- VEX-1
  setTruckPath(path, start = 0) { this.mode = 'truck'; this.truckPath = path; this.wp = start; }

  _updateTruck(dt, v) {
    if (!this.truckPath) { v.setInput(0, 0, true); return; }
    if (v.disabledTimer > 0) { v.setInput(0, 0, true); v._truckSees = false; return; }
    if (v._revT > 0) {
      v._revT -= dt; v.setInput(-1, -(v._revSteer || 0), false); return;
    }
    const target = this.truckPath[Math.min(this.wp, this.truckPath.length - 1)];
    const dx = target[0] - v.pos.x, dz = target[1] - v.pos.y;
    const dist = Math.hypot(dx, dz);
    if (dist < 6.2) {
      if (this.wp < this.truckPath.length - 1) { this.wp++; return; }
      // reached the end
      v.setInput(0, 0, true);
      if (!v._arrived) { v._arrived = true; this.game.mission.onTruckArrived(); }
      return;
    }
    const desired = Math.atan2(dx, dz);
    const diff = angDiff(v.yaw, desired);
    const cruise = v.truckSpeed || 20.5;
    const slow = 1 - clamp((Math.abs(diff) - 0.1) / 0.9, 0, 0.62);
    this._driveTo(v, target[0], target[1], cruise * slow, { steerGain: 2.1 });
    v._sees = true;
  }

  // ---------------------------------------------------------------- core steering
  _driveTo(v, tx, tz, speedLimit, opts = {}) {
    const dx = tx - v.pos.x, dz = tz - v.pos.y;
    const desired = Math.atan2(dx, dz);
    const diff = angNorm(desired - v.yaw);
    const gain = opts.steerGain ?? 2.15;
    let steer = clamp(diff * gain, -1, 1);
    if (Math.abs(diff) > 2.5) steer = Math.sign(diff);
    let targetSpeed = Math.max(0, speedLimit) * (1 - clamp((Math.abs(diff) - 0.16) / 0.95, 0, 0.72));
    const spd = v.speed;
    if (opts.blocked) {
      const throttle = spd > 0.7 ? -1 : 0;
      v.setInput(throttle, steer * 0.35, spd < 0.25, false);
      v._stuckT = 0;
      return;
    }
    let throttle = 0, handbrake = false;
    if (spd < targetSpeed - 0.6) throttle = 1;
    else if (spd > targetSpeed + 1.8) throttle = -1;
    else throttle = 0.25;
    if (Math.abs(diff) > 0.55 && spd > targetSpeed + 4.5) throttle = -1;
    if (targetSpeed < 0.4 && spd > 0.9) throttle = -1;
    // stuck detection
    if (Math.abs(spd) < 0.55 && throttle > 0.4) {
      v._stuckT = (v._stuckT || 0) + 1 / 60;
      if (v._stuckT > (this.mode === 'traffic' || this.mode === 'patrol' ? 1.8 : 1.25)) {
        v._stuckT = 0; v._revT = 0.9; v._revSteer = steer; v._revCount = (v._revCount || 0) + 1;
        v.setInput(-1, -steer, false);
        return;
      }
    } else if (Math.abs(spd) > 2) v._stuckT = 0;
    v.setInput(throttle, steer, handbrake, false, 1);
  }
}

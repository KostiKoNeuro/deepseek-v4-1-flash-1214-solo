import sys, time, math, json
sys.path.insert(0, 'tools')
from pwhelpers import Run

def ang_norm(a):
    a = (a + math.pi) % (2 * math.pi)
    if a < 0: a += 2 * math.pi
    return a - math.pi

class Bot(Run):
    def tel(self):
        return self.ev("""() => { const g=window.__game, p=g.player, v=p.currentVehicle, m=g.mission;
          const pp = v ? {x:v.pos.x,z:v.pos.y} : {x:p.pos.x,z:p.pos.y};
          return {mode:g.mode, phase:m.phase, cut:m.inCutscene, x:pp.x, z:pp.z, yaw: v ? v.yaw : p.yaw, camYaw:p.camYaw,
            inCar: !!v, spd: v ? v.absSpeed() : p.speed, fwd: v ? v.speed : 0, hp: v ? v.health : p.health, carHp: v ? v.health : null,
            wanted:g.police.wanted, minW:g.police.minWanted, cops: g.police.cops.filter(c=>!c.destroyed).map(c=>({x:+c.pos.x.toFixed(1),z:+c.pos.y.toFixed(1),d:+Math.hypot(c.pos.x-pp.x,c.pos.y-pp.z).toFixed(1),kind:c.kind,dis:c.disabledTimer>0,sees:!!c._sees})),
            evade:g.police.evadeTimer, seen:g.police.seen, od: p.overdriveUnlocked ? p.odCharge : -1, boost: v ? v.boostActive : false,
            money:g.money, night:g.env.night, truck: m.truck ? {x:m.truck.pos.x, z:m.truck.pos.y, hp:m.truck.health, dead:m.truck.destroyed, dis:m.truck.disabledTimer} : null,
            playerOnFoot: p.onFoot, health: p.health, inv: p.invulnerable, fail: !document.getElementById('fail-screen').classList.contains('hidden'), results: !document.getElementById('results-screen').classList.contains('hidden'),
            distObj: (()=>{const o=m.getObjective(); return o.x===null?null:+Math.hypot(o.x-pp.x,o.z-pp.z).toFixed(1);})()}; }""")

    def keys_clear(self):
        for k in ['KeyW','KeyA','KeyS','KeyD','Space','KeyQ','KeyF','ShiftLeft','KeyH','KeyR']:
            try: self.pg.keyboard.up(k)
            except Exception: pass

    def walk_to(self, tx, tz, tol=2.2, timeout=20, sprint=False):
        self.keys_clear()
        t0 = time.time(); last = self.tel()
        if sprint: self.pg.keyboard.down('ShiftLeft')
        while time.time() - t0 < timeout:
            t = self.tel()
            if t['mode'] != 'play' or t['cut']: break
            dx, dz = tx - t['x'], tz - t['z']
            d = math.hypot(dx, dz)
            if d < tol: break
            want = math.atan2(dx, dz)
            rel = ang_norm(want - t['camYaw'])
            # camera-relative: forward if cos>0 else back; right if sin>0
            keys = set()
            if math.cos(rel) > 0.25: keys.add('KeyW')
            elif math.cos(rel) < -0.25: keys.add('KeyS')
            if math.sin(rel) < -0.25: keys.add('KeyD')
            elif math.sin(rel) > 0.25: keys.add('KeyA')
            for k in ['KeyW','KeyA','KeyS','KeyD']:
                if k in keys:
                    self.pg.keyboard.down(k)
                else:
                    self.pg.keyboard.up(k)
            time.sleep(0.05)
        for k in ['KeyW','KeyA','KeyS','KeyD','ShiftLeft']:
            self.pg.keyboard.up(k)
        return self.tel()

    def drive_path(self, pts, timeout=60, cruise=20, arrive=6.0, stop_at_end=True, on_tick=None, reverse_on_stuck=True, use_boost=False, log=False):
        """Drive through world-space waypoints with keyboard inputs. Returns telemetry."""
        self.keys_clear()
        idx = 0; t0 = time.time(); last_progress = time.time(); stuck_t = 0.0; rev_until = 0.0; steer_rev = 0
        steer_key = None; w_down = False; s_down = False
        tick_t = 0
        def set_steer(k):
            nonlocal steer_key
            if steer_key == k: return
            if steer_key: self.pg.keyboard.up(steer_key)
            steer_key = k
            if k: self.pg.keyboard.down(k)
        def set_w(down):
            nonlocal w_down
            if w_down != down:
                w_down = down
                self.pg.keyboard.down('KeyW') if down else self.pg.keyboard.up('KeyW')
        def set_s(down):
            nonlocal s_down
            if s_down != down:
                s_down = down
                self.pg.keyboard.down('KeyS') if down else self.pg.keyboard.up('KeyS')
        try:
            while time.time() - t0 < timeout:
                t = self.tel()
                if t['mode'] != 'play' or t['cut'] or not t['inCar']:
                    if log: print('  [bot] stop condition', t['mode'], t['cut'], t['inCar'])
                    break
                if on_tick:
                    on_tick(t, time.time() - t0)
                # waypoint selection
                while idx < len(pts):
                    dx, dz = pts[idx][0] - t['x'], pts[idx][1] - t['z']
                    d = math.hypot(dx, dz)
                    if d < arrive and idx < len(pts) - 1:
                        idx += 1; continue
                    if idx == len(pts) - 1 and d < arrive:
                        break
                    break
                if idx >= len(pts):
                    break
                tx, tz = pts[idx]
                dx, dz = tx - t['x'], tz - t['z']
                d = math.hypot(dx, dz)
                if idx == len(pts) - 1 and d < arrive:
                    if stop_at_end:
                        set_w(False); set_steer(None); set_s(t['fwd'] > 1.5)
                        if abs(t['fwd']) < 1.5: break
                    else:
                        break
                    time.sleep(0.05); continue
                if log and time.time() - tick_t > 1.0:
                    tick_t = time.time(); print(f"  [bot] wp{idx}/{len(pts)-1} pos=({t['x']:.1f},{t['z']:.1f}) spd={t['spd']:.1f} d={d:.1f} copNear={min([c['d'] for c in t['cops']] or [999])}")
                now = time.time()
                if now < rev_until:
                    # reversing out of a stuck spot
                    set_s(True); set_w(False); set_steer('KeyD' if steer_rev > 0 else 'KeyA')
                    time.sleep(0.05); continue
                want = math.atan2(dx, dz)
                diff = ang_norm(want - t['yaw'])
                # stuck handling
                if t['spd'] < 0.9:
                    stuck_t += 0.05
                else:
                    stuck_t = 0; last_progress = now
                if reverse_on_stuck and stuck_t > 1.3:
                    rev_until = now + 1.0; steer_rev = 1 if diff > 0 else -1; stuck_t = 0
                    if log: print('  [bot] stuck -> reverse')
                    continue
                # steering: steer + = turn left (increases yaw)
                sk = None
                thr = 0.09
                if diff > thr: sk = 'KeyA'
                elif diff < -thr: sk = 'KeyD'
                set_steer(sk)
                # speed control
                target_v = cruise
                if abs(diff) > 0.5: target_v = min(cruise, 8.5)
                elif abs(diff) > 0.25: target_v = min(cruise, 13)
                if idx == len(pts) - 1:
                    target_v = min(target_v, max(5.5, d * 1.1))
                if t['fwd'] < target_v - 1.0:
                    set_w(True); set_s(False)
                elif t['fwd'] > target_v + 2.5:
                    set_w(False); set_s(True)
                else:
                    set_w(True); set_s(False)
                time.sleep(0.045)
        finally:
            self.keys_clear()
        return self.tel()

    def press_key(self, code, wait=0.35):
        self.pg.keyboard.press(code); time.sleep(wait)

import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot

b = Bot()
LOG = {}
def log(*a): print(*a, flush=True)

def skip_cut(timeout=40, wait_before=0.9):
    t0 = time.time()
    # wait until cutscene active or phase changed
    while time.time() - t0 < timeout:
        t = b.tel()
        if t['cut'] or t['mode'] == 'intro' and not t['cut']:
            break
        if t['results']: return b.tel()
        time.sleep(0.1)
    time.sleep(wait_before)
    t = b.tel(); log('   [cut] phase', t['phase'], 'cut', t['cut'], 'mode', t['mode'])
    if t['cut'] or t['mode'] == 'intro':
        b.pg.keyboard.press('Space')
    # wait for cutscene to end
    t0 = time.time()
    while time.time() - t0 < timeout:
        t = b.tel()
        if not t['cut'] and t['mode'] not in ('intro',):
            break
        time.sleep(0.1)
    return b.tel()

class QUser:
    def __init__(self, near=30, tug=34): self.cool = 0; self.near = near; self.tug = tug
    def __call__(self, t, el):
        now = time.time()
        if now < self.cool: return False
        if t['od'] < 50: return False
        nearCop = any((not c['dis']) and c['d'] < self.near and c['kind']=='police' for c in t['cops'])
        nearTruck = t['truck'] and (not t['truck']['dead']) and (t['truck']['dis'] <= 0) and (__import__('math').hypot(t['truck']['x']-t['x'], t['truck']['z']-t['z']) < self.tug)
        if nearCop or nearTruck:
            b.pg.keyboard.press('KeyQ'); self.cool = now + 0.8
            log(f"   [Q] executed at el={el:.1f} od={t['od']:.0f} cop={nearCop} truck={nearTruck}")
            return True
        return False

def mk_ticker(prefix, every=2.0):
    st = {'t': -99}
    def cb(t, el):
        if el - st['t'] > every:
            st['t'] = el
            near = min([c['d'] for c in t['cops'] if c['kind']=='police'] or [999])
            tr = t['truck']
            log(f"  [{prefix}] t={el:.1f} pos=({t['x']:.0f},{t['z']:.0f}) yaw={t['yaw']:.2f} spd={t['spd']:.1f} hp={t['hp']:.0f} od={t['od']:.0f} boost={t['boost']} W={t['wanted']} cops={len(t['cops'])} near={near:.0f} truck={None if not tr else (round(tr['x']), round(tr['z']), round(tr['hp']), round(tr['dis'],1))} phase={t['phase']} cut={t['cut']} mode={t['mode']}")
    return cb

try:
    # ---------------- INTRO
    b.press_key('Enter', 1.0)
    t = skip_cut(wait_before=1.0)
    log('after intro:', t['phase'], t['mode'], 'cut', t['cut'])

    # ---------------- PICKUP
    b.walk_to(-143.2, 128.2, tol=1.6, timeout=8)
    time.sleep(0.3)
    b.press_key('KeyF', 0.5)
    t = b.tel(); log('steal:', t['inCar'], round(t['x'],1), round(t['z'],1), 'phase', t['phase'])
    pts = [(-132,122),(-118,120.4),(-64,120.4),(-14,120.4),(0,124),(2.2,136),(2.2,176),(2.0,190),(0,204),(0,222),(0,236)]
    # stop as soon as handoff triggers: poll through on_tick
    state = {'stop': False}
    def pick_cb(t, el):
        if t['phase'] == 'handoff' or t['cut']: state['stop'] = True
        if state['stop']:
            raise KeyboardInterrupt
    try:
        t = b.drive_path(pts, timeout=60, cruise=22, arrive=6, stop_at_end=False, on_tick=pick_cb)
    except KeyboardInterrupt:
        b.keys_clear()
    time.sleep(0.3)
    t = b.tel(); log('PICKUP END:', {k:t[k] for k in ['phase','cut','x','z','hp','wanted','mode']})
    b.shot('run_pier_arrive.png')
    if t['phase'] == 'handoff':
        t = skip_cut(wait_before=1.2)
    log('after handoff skip:', {k:t[k] for k in ['phase','cut','x','z','yaw','hp','wanted','minW','od','inCar','mode']})
    b.shot('run_escape_start.png')

    # ---------------- ESCAPE
    qu = QUser(near=28, tug=30)
    escape_pts = [(2.2,224),(2.2,192),(2.2,176),(2.2,128),(2.2,70),(2.2,12),(2.2,-46),(6,-56.5),(20,-57.8),(27.5,-63),(30,-73)]
    state = {'stop': False}
    def esc_cb(t, el):
        qu(t, el)
        if t['phase'] == 'tower' or t['cut']:
            state['stop'] = True
            raise KeyboardInterrupt
    try:
        t = b.drive_path(escape_pts, timeout=60, cruise=27, arrive=6.5, stop_at_end=False, on_tick=esc_cb, log=False)
    except KeyboardInterrupt:
        b.keys_clear()
    time.sleep(0.4)
    t = b.tel(); log('ESCAPE END:', {k:t[k] for k in ['phase','cut','x','z','hp','wanted','od','mode']})
    b.shot('run_tower_arrive.png')
    if t['cut'] or t['phase'] == 'tower':
        time.sleep(0.8); b.shot('run_tower_cut1.png'); time.sleep(3.5); b.shot('run_tower_cut2.png')
        t = skip_cut(wait_before=0.3, timeout=30)
    log('after tower skip:', {k:t[k] for k in ['phase','cut','x','z','yaw','hp','wanted','minW','od','inCar','mode','night','truck']})
    b.shot('run_chase_start.png')

    # ---------------- CHASE
    qu2 = QUser(near=26, tug=35)
    chase_pts = [(30,-64),(36,-59),(58,-57.8),(100,-57.8),(150,-57.8),(168,-56.5),(176,-48),(177.8,-25),(177.8,20),(177.8,80),(177.8,130),(177.8,168),(177.8,182),(176,190)]
    state = {'stop': False, 'shots': 0}
    def chase_cb(t, el):
        qu2(t, el)
        if t['phase'] == 'finale' or (t['truck'] and t['truck']['dead']):
            state['stop'] = True
            raise KeyboardInterrupt
        if t['fail'] or t['mode'] != 'play':
            log('  [chase] FAIL/mode', t['mode'], t['fail'], 'phase', t['phase'], t['wanted'])
            raise KeyboardInterrupt
    try:
        t = b.drive_path(chase_pts, timeout=95, cruise=38, arrive=7, stop_at_end=False, on_tick=chase_cb, log=True)
    except KeyboardInterrupt:
        b.keys_clear()
    time.sleep(0.4)
    t = b.tel(); log('CHASE END:', {k:t[k] for k in ['phase','cut','x','z','hp','wanted','od','mode','truck','fail','results']})
    b.shot('run_finale_arrive.png')
    if t['phase'] == 'finale' and t['cut']:
        time.sleep(0.8); b.shot('run_finale_cut1.png'); time.sleep(4.0); b.shot('run_finale_cut2.png'); time.sleep(5.5); b.shot('run_finale_cut3.png')
        t = skip_cut(wait_before=0.4, timeout=80)
        time.sleep(0.6)
        t = b.tel(); log('AFTER FINALE:', {k:t[k] for k in ['phase','cut','mode','results','fail','money']})
        b.shot('run_results.png')
    log('LOGS:')
    b.dump_logs(20)
finally:
    b.keys_clear()
    b.close()

import sys, time, json, math
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
def log(*a): print(*a, flush=True)

def skip_cut(timeout=45, wait_before=0.8):
    t0 = time.time()
    while time.time() - t0 < timeout:
        t = b.tel()
        if t['cut'] or (t['mode'] == 'intro' and not t['cut']) or t['results']: break
        time.sleep(0.08)
    time.sleep(wait_before)
    t = b.tel()
    if t['cut'] or t['mode'] == 'intro': b.pg.keyboard.press('Space')
    t0 = time.time()
    while time.time() - t0 < timeout:
        t = b.tel()
        if (not t['cut'] and t['mode'] not in ('intro',)) or t['results']: break
        time.sleep(0.08)
    return b.tel()

def q_cb_gen(near_cop, near_tug, shot_prefix=None):
    st = {'cool': 0, 'shots': 0, 'tick': -9, 'el': 0}
    def cb(t, el):
        st['el'] = el
        now = time.time()
        if el - st['tick'] > 2.5:
            st['tick'] = el
            nc = [c['d'] for c in t['cops'] if c['kind']=='police' and not c['dis']]
            tr = t['truck']
            log(f"   t={el:.1f} pos=({t['x']:.0f},{t['z']:.0f}) spd={t['spd']:.0f} hp={t['hp']:.0f} od={t['od']:.0f} boost={int(t['boost'])} W={t['wanted']} nearCop={min(nc or [999]):.0f} truck={None if not tr else (round(tr['x']), round(tr['z']), round(tr['hp']), round(tr['dis'],1))} phase={t['phase']}")
        if shot_prefix and st['shots'] < 4 and el > 3.5 + st['shots'] * 3.2 and t['truck'] and not t['truck']['dead'] and abs(t['x'] - t['truck']['x']) + abs(t['z'] - t['truck']['z']) < 55:
            b.shot(f"{shot_prefix}_{st['shots']}.png"); st['shots'] += 1
        if now < st['cool']: return
        if t['od'] < 50: return
        nearCop = any((not c['dis']) and c['d'] < near_cop and c['kind']=='police' for c in t['cops'])
        nearTruck = t['truck'] and (not t['truck']['dead']) and (t['truck']['dis'] <= 0) and math.hypot(t['truck']['x']-t['x'], t['truck']['z']-t['z']) < near_tug
        if nearCop or nearTruck:
            b.pg.keyboard.press('KeyQ'); st['cool'] = now + 0.8
            log(f"   [Q] el={el:.1f} od={t['od']:.0f} cop={nearCop} truck={nearTruck}")
    return cb

try:
    b.press_key('Enter', 0.8)
    t = skip_cut(wait_before=0.8); log('INTRO done ->', t['phase'])
    # pickup
    b.walk_to(-143.2, 128.2, tol=1.6, timeout=8); time.sleep(0.3); b.press_key('KeyF', 0.5)
    pts = [(-132,122),(-118,120.4),(-64,120.4),(-14,120.4),(0,124),(2.2,136),(2.2,176),(2.0,190),(0,204),(0,222),(0,236)]
    cb1 = q_cb_gen(0, 0)
    def pick_cb(t, el):
        cb1(t, el)
        if t['phase'] == 'handoff' or t['cut']: raise KeyboardInterrupt
    try: b.drive_path(pts, timeout=70, cruise=24, arrive=6, stop_at_end=False, on_tick=pick_cb)
    except KeyboardInterrupt: b.keys_clear()
    time.sleep(0.3); t = b.tel(); log('AT PIER:', t['phase'], 'hp', round(t['hp']), 'mode', t['mode'])
    if t['phase'] == 'handoff':
        time.sleep(0.8); b.shot('final_handoff.png')
        t = skip_cut(wait_before=0.6)
    log('ESCAPE start:', {k:t[k] for k in ['phase','wanted','od','inCar']})
    # escape
    cb2 = q_cb_gen(28, 0)
    esc = [(2.2,224),(2.2,192),(2.2,176),(2.2,128),(2.2,70),(2.2,12),(2.2,-46),(6,-56.5),(20,-57.8),(27.5,-63),(30,-73)]
    def esc_cb(t, el):
        cb2(t, el)
        if t['phase'] == 'tower' or t['cut']: raise KeyboardInterrupt
    try: b.drive_path(esc, timeout=80, cruise=27, arrive=6.5, stop_at_end=False, on_tick=esc_cb)
    except KeyboardInterrupt: b.keys_clear()
    time.sleep(0.5); t = b.tel(); log('AT TOWER:', t['phase'], 'hp', round(t['hp']), 'wanted', t['wanted'], 'mode', t['mode'])
    if t['cut'] or t['phase'] == 'tower':
        time.sleep(1.5); b.shot('final_blackout.png')
        t = skip_cut(wait_before=0.5, timeout=40)
    log('CHASE start:', {k:t[k] for k in ['phase','wanted','od','inCar','night','hp']})
    if t['mode'] != 'play' or t['phase'] != 'chase': raise SystemExit('not in chase: ' + str(t))
    b.shot('final_chase_start.png')
    # chase
    cb3 = q_cb_gen(22, 34, shot_prefix='final_chase')
    chase = [(30,-63),(40,-58.5),(66,-57.8),(110,-57.8),(150,-57.6),(166,-57.2),(173.5,-53.5),(177.3,-44),(177.9,-10),(177.8,40),(177.8,95),(177.8,140),(177.8,172),(177.5,184),(176,190)]
    def chase_cb(t, el):
        cb3(t, el)
        if t['phase'] == 'finale' or (t['truck'] and t['truck']['dead']): raise KeyboardInterrupt
        if t['fail'] or t['mode'] != 'play':
            log('CHASE FAILED', t['mode'], t['fail'], t['phase']); raise KeyboardInterrupt
    try: b.drive_path(chase, timeout=95, cruise=29, arrive=5, stop_at_end=False, on_tick=chase_cb)
    except KeyboardInterrupt: b.keys_clear()
    time.sleep(0.5); t = b.tel(); log('FINALE?:', {k:t[k] for k in ['phase','cut','mode','fail','results','hp','x','z','truck']})
    if t['phase'] == 'finale' and t['cut']:
        time.sleep(1.2); b.shot('final_finale_a.png'); time.sleep(3.5); b.shot('final_finale_b.png'); time.sleep(5.0); b.shot('final_finale_c.png')
        t = skip_cut(wait_before=0.4, timeout=80)
        time.sleep(0.7); t = b.tel()
    log('RESULT:', {k:t[k] for k in ['phase','mode','results','fail','money']})
    b.shot('final_results.png')
    if t['mode'] == 'results':
        b.press_key('Enter', 1.2)
        log('CONTINUE:', {k:b.tel()[k] for k in ['mode','phase','results','resultsHidden' if False else 'wanted','money']})
        b.shot('final_freeroam_unlocked.png')
    log('LOGS:'); b.dump_logs(20)
finally:
    b.keys_clear(); b.close()

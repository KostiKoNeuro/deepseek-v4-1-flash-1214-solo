import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('KeyF', 1.2)
    t = b.walk_to(-143.2, 128.2, tol=1.6, timeout=8)
    print('walked to', round(t['x'],1), round(t['z'],1))
    time.sleep(0.3)
    b.press_key('KeyF', 0.5)
    t = b.tel()
    print('inCar', t['inCar'], 'car', round(t['x'],1), round(t['z'],1))
    seen_state = {'maxcops':0, 'chase':False}
    def tick(t, el):
        near = min([c['d'] for c in t['cops']] or [999])
        if el - seen_state.get('last', -9) > 1.0:
            seen_state['last'] = el
            print(f"  t={el:.1f} pos=({t['x']:.0f},{t['z']:.0f}) spd={t['spd']:.1f} hp={t['hp']} wanted={t['wanted']} cops={len(t['cops'])} near={near} sees={[c['sees'] for c in t['cops']]} seen={t['seen']} evade={t['evade']:.1f}")
        if near < 20: seen_state['chase'] = True
    pts = [(-126, 121.5), (-116, 120.5), (-64, 120.5), (-50, 121), (-12, 120.5), (40, 120.5), (56, 112), (57.8, 65), (56, 61)]
    t = b.drive_path(pts, timeout=26, cruise=21, arrive=6, stop_at_end=False, on_tick=tick, log=True)
    print('END', {k:t[k] for k in ['x','z','spd','hp','wanted','seen','evade','inCar','mode','phase']})
    b.shot('g_chase1.png')
    time.sleep(0.5)
    b.dump_logs(15)
finally:
    b.close()

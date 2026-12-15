import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('Enter', 1.0)
    b.press_key('Space', 1.0)
    print('phase after intro skip:', b.tel()['phase'])
    b.walk_to(-143.2, 128.2, tol=1.6, timeout=8)
    time.sleep(0.3)
    b.press_key('KeyF', 0.5)
    t = b.tel(); print('inCar', t['inCar'], round(t['x'],1), round(t['z'],1), 'phase', t['phase'], 'wanted', t['wanted'])
    last = {'t': -9}
    def tick(t, el):
        if el - last['t'] > 2.5:
            last['t'] = el
            print(f"  t={el:.1f} pos=({t['x']:.0f},{t['z']:.0f}) spd={t['spd']:.1f} hp={t['hp']:.0f} wanted={t['wanted']} cops={len(t['cops'])} near={min([c['d'] for c in t['cops']] or [999]):.0f} phase={t['phase']} cut={t['cut']}")
    pts = [(-132,122),(-118,120.4),(-64,120.4),(-14,120.4),(0,124),(2.2,136),(2.2,176),(2.0,190),(0,204),(0,222),(0,236)]
    t = b.drive_path(pts, timeout=60, cruise=22, arrive=6, stop_at_end=False, on_tick=tick, log=False)
    print('after pier drive:', {k:t[k] for k in ['x','z','spd','hp','wanted','phase','cut','mode']})
    b.shot('g_cut_h1.png'); time.sleep(2.2); b.shot('g_cut_h2.png'); time.sleep(3.6); b.shot('g_cut_h3.png'); time.sleep(5.5); b.shot('g_cut_h4.png')
    time.sleep(1.0); b.shot('g_cut_h5.png')
    print('cut state:', {k:b.tel()[k] for k in ['phase','cut','wanted','minW','od','inCar','mode']})
    time.sleep(4.5)
    t=b.tel(); print('after cutscene:', {k:t[k] for k in ['phase','cut','wanted','minW','od','inCar','mode','x','z','hp']})
    time.sleep(1.2); b.shot('g_escape1.png')
    b.dump_logs(15)
finally:
    b.close()

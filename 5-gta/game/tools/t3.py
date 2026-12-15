import sys, time, json
sys.path.insert(0, 'tools')
from pwhelpers import Run
r = Run()
try:
    r.press('KeyF', 1.5)
    r.pg.keyboard.down('KeyW'); r.pg.keyboard.down('KeyA'); time.sleep(2.35); r.pg.keyboard.up('KeyW'); r.pg.keyboard.up('KeyA')
    time.sleep(0.2)
    print('near:', json.dumps(r.ev("() => { const g=window.__game; const p=g.player; const c=g.vehicles.findNearestVehicle(p.pos.x,p.pos.y,5); return {p:[p.pos.x.toFixed(1),p.pos.y.toFixed(1)], near: c?[c.type,c.pos.x,c.pos.y]:null, prompt: document.getElementById('hud-prompt').innerText}; }")))
    r.shot('g_nearcar.png')
    r.press('KeyF', 0.8)
    print('after F:', json.dumps(r.state()))
    r.shot('g_incar.png')
    r.hold('KeyW', 2.2)
    print('driving:', json.dumps(r.state()))
    r.shot('g_driving.png')
    time.sleep(2.0)
    print('later:', json.dumps(r.state()))
    r.shot('g_driving2.png')
    r.dump_logs(20)
finally:
    r.close()

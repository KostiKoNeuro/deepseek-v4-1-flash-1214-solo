import sys, time, json
sys.path.insert(0, 'tools')
from pwhelpers import Run
r = Run()
try:
    r.press('KeyF', 1.5)
    print('freeroam:', json.dumps(r.state()))
    r.shot('g_free1.png')
    r.hold('KeyW', 1.2)
    time.sleep(0.3)
    print('walked:', json.dumps(r.state()))
    r.shot('g_free2.png')
    # try to find starter car and walk toward it via camera-relative keys? print nearest car dist
    print(r.ev("() => { const g=window.__game; const p=g.player; const c=g.vehicles.vehicles.find(v=>v.isStarterCar); return {car:[c.pos.x,c.pos.y,c.yaw], dist:Math.hypot(c.pos.x-p.pos.x,c.pos.y-p.pos.y), camYaw:p.camYaw, yaw:p.yaw}; }"))
    r.dump_logs(20)
finally:
    r.close()

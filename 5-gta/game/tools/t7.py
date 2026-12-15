import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('KeyF', 1.2)
    b.ev("""() => { const g=window.__game, p=g.player; g.ui.hideBanner(); g.env.setNight(1,true); g.env.setNightSpeed(0.4); g.world.applyNight(1,g.time);
      const v=g.vehicles.createVehicle({type:'sport', x:0, z:-57.8, yaw:Math.PI/2, color:0xffc43d, kind:'stolen'});
      p.resetAt(0,-57.8,Math.PI/2); p.enterVehicle(v,{silent:true, skipEvents:true}); p.unlockOverdrive(100); v.underglowOn=true; p.camInit=false; p.camYaw=Math.PI/2; p.lookIdle=99;
      g.police.setLockdown(3,''); return 1; }""")
    time.sleep(0.8); b.shot('night_a.png'); time.sleep(2.5); b.shot('night_b.png')
    # accelerate
    b.pg.keyboard.down('KeyW'); time.sleep(1.4); b.shot('night_c.png'); b.pg.keyboard.press('KeyQ'); time.sleep(0.35); b.shot('night_d.png'); time.sleep(1.2); b.shot('night_e.png'); b.pg.keyboard.up('KeyW')
    # fps measure
    fps = b.ev("new Promise(res=>{let n=0;const t0=performance.now();function f(){n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else res(n/2);} requestAnimationFrame(f);})")
    print('fps', fps, 'state', {k:b.tel()[k] for k in ['mode','phase','wanted','cops']})
    b.dump_logs(15)
finally:
    b.keys_clear(); b.close()

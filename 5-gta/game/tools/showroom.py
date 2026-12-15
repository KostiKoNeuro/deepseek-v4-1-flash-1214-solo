import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('KeyF', 1.2)
    b.ev("""() => { const g=window.__game, p=g.player; g.ui.hideBanner();
      const V = g.camera.position.constructor;
      const types=['pico','sol','taxi','sport','muscle','van','taco','suv','limo','police','policeSuv','armored'];
      const cols=[0xff7a3d,0x1fb8b0,0xffc62e,0xffc43d,0xd93b4a,0x55b6f2,0xf7efdd,0x343b4a,0x0e1015,0x161c2a,0x161c2a,0x2a3142];
      window.__show = [];
      types.forEach((t,i)=>{ const v=g.vehicles.createVehicle({type:t, x:79+i*5.0, z:203.2, yaw:Math.PI*0.82, color:cols[i], kind:'parked'}); window.__show.push(v); });
      g.police.reset(true); g.police.spawnTimer=999; g.police.patrolTimer=999;
      p.resetAt(60, 192, 0);
      g.mission.cut = { t:0, steps:[], next:0, duration: 999, onEnd: null, active:true, camPos:new V(103.5, 4.6, 186.5), targetPos:new V(103.5, 4.6, 186.5), camLook:new V(104, 1.3, 203.2), targetLook:new V(104, 1.3, 203.2), camFov:52, targetFov:52 };
      g.mission.inCutscene = true; return 1; }""")
    time.sleep(1.2); b.shot('showroom.png')
    b.ev("""() => { const m=window.__game.mission, V=window.__game.camera.position.constructor; m.cut.camPos.set(92.5,2.4,193.5); m.cut.targetPos.set(92.5,2.4,193.5); m.cut.camLook.set(92.5,1.1,203.2); m.cut.targetLook.set(92.5,1.1,203.2); m.cut.camFov=50; m.cut.targetFov=50; return 1; }""")
    time.sleep(0.8); b.shot('showroom2.png')
    b.ev("""() => { const m=window.__game.mission; m.cut.camPos.set(118,2.4,193.5); m.cut.targetPos.set(118,2.4,193.5); m.cut.camLook.set(119.5,1.3,203.2); m.cut.targetLook.set(119.5,1.3,203.2); m.cut.camFov=50; m.cut.targetFov=50; return 1; }""")
    time.sleep(0.8); b.shot('showroom3.png')
    b.dump_logs(10)
finally:
    b.close()

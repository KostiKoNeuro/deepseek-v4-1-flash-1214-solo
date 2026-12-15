import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
def brief():
    t=b.tel(); return {k:t[k] for k in ['mode','phase','cut','x','z','yaw','inCar','wanted','minW','od','night','hp','fail','results']}
try:
    b.press_key('KeyF', 1.2)
    # 1) busted on foot
    b.ev("() => { const g=window.__game; g.police.clearAllCops(); g.police.setWantedExact(1,'TEST',{force:true}); const c=g.police.spawnCop({x:-135.5,z:131.5,yaw:Math.PI}); c._thinkT=99; c.frozen=true; g._lastDistBanner=g.time+99; return 1; }")
    time.sleep(2.2)
    print('busted?', b.ev("() => ({mode:window.__game.mode, title:document.getElementById('fail-title').textContent, vis:!document.getElementById('fail-screen').classList.contains('hidden')})"))
    b.shot('fail_busted.png')
    b.press_key('Enter', 1.2)
    print('after retry:', brief())
    # 2) wanted decay
    b.ev("() => { const g=window.__game; g.police.clearAllCops(); g.police.setWantedExact(2,'TEST2',{force:true}); g.police.everSeen=true; g.police.spawnTimer=99; g.police.evadeTimer=12.9; g.police.evadeNeed=13; return 1; }")
    time.sleep(0.9)
    print('after decay 1:', brief())
    b.ev("() => { const g=window.__game; g.police.evadeTimer=12.9; return 1; }")
    time.sleep(0.9)
    print('after decay 2:', brief())
    # 3) checkpoints via story
    b.ev("() => { const g=window.__game; g.mission.beginStory(); return 1; }")
    time.sleep(0.5); b.press_key('Space', 0.8)
    b.ev("() => { const m=window.__game.mission; m.phase='escape'; m.checkpoint=1; m.restartCheckpoint(); return 1; }")
    time.sleep(1.0)
    print('cp1:', brief(), b.ev("() => { const g=window.__game; return {cops:g.police.cops.length, car:g.player.currentVehicle?g.player.currentVehicle.type:null, od:g.player.odCharge}; }"))
    b.shot('cp1.png')
    b.ev("() => { const m=window.__game.mission; m.phase='chase'; m.checkpoint=2; m.restartCheckpoint(); return 1; }")
    time.sleep(1.0)
    print('cp2:', brief(), b.ev("() => { const g=window.__game; const t=g.mission.truck; return {cops:g.police.cops.length, car:g.player.currentVehicle?g.player.currentVehicle.type:null, truck:t?[t.pos.x.toFixed(1),t.pos.y.toFixed(1),t.driver,Math.round(t.health)]:null, night:g.env.night}; }"))
    b.shot('cp2.png')
    # 4) Vex escapes
    b.ev("() => { const g=window.__game, t=g.mission.truck; g.police.clearAllCops(); g.police.chaseCap=0; g.police.wanted=0; g.police.spawnTimer=99; g.player.invulnerable=true; t.pos.set(176.4,184); t.yaw=0.1; t.vx=0; t.vz=8; t.ai.wp=9; return 1; }")
    time.sleep(4.0)
    print('vex escaped?', b.ev("() => ({mode:window.__game.mode, title:document.getElementById('fail-title').textContent, sub:document.getElementById('fail-sub').textContent, vis:!document.getElementById('fail-screen').classList.contains('hidden')})"))
    b.shot('fail_vex.png')
    b.press_key('Enter', 1.0)
    print('after retry cp2:', brief(), b.ev("() => { const g=window.__game; return {car:g.player.currentVehicle?g.player.currentVehicle.type:null, truck: g.mission.truck?[g.mission.truck.pos.x.toFixed(0),g.mission.truck.pos.y.toFixed(0)]:null}; }"))
    # 5) wasted
    time.sleep(0.5)
    b.ev("() => { const g=window.__game; g.player.invulnerable=false; g.mode='play'; g.onWasted('TEST WASTED'); return 1; }")
    time.sleep(0.5)
    print('wasted?', b.ev("() => ({mode:window.__game.mode, title:document.getElementById('fail-title').textContent, vis:!document.getElementById('fail-screen').classList.contains('hidden')})"))
    b.shot('fail_wasted.png')
    b.dump_logs(20)
finally:
    b.close()

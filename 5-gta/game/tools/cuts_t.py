import sys, time
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('KeyF', 1.2)
    b.ev("""() => { const g=window.__game, p=g.player, m=g.mission; g.ui.hideBanner(); g.police.reset(true);
      const v=g.vehicles.createVehicle({type:'sport', x:30, z:-75, yaw:Math.PI, color:0xffc43d, kind:'stolen'});
      p.resetAt(30,-75,Math.PI); p.enterVehicle(v,{silent:true,skipEvents:true}); m.phase='escape'; m.startTower(); return 1; }""")
    for dt,name in [(2.0,'tw_a'),(4.5,'tw_b'),(2.5,'tw_c'),(2.2,'tw_d'),(2.5,'tw_e'),(2.5,'tw_f')]:
        time.sleep(dt); b.shot(name+'.png'); t=b.tel(); print(name, t['phase'], t['cut'], 'night', round(t['night'],2))
    b.dump_logs(10)
finally:
    b.close()

import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('KeyF', 1.2)
    b.ev("""() => { const g=window.__game, p=g.player, m=g.mission; g.ui.hideBanner();
      const v=g.vehicles.createVehicle({type:'sport', x:0, z:237.6, yaw:0, color:0xffc43d, kind:'stolen'});
      p.resetAt(0,237.6,0); p.enterVehicle(v,{silent:true, skipEvents:true}); g.police.reset(true);
      m.phase='pickup'; m.startHandoff(); return 1; }""")
    waits=[(1.4,'ho_a'),(1.0,'ho_b'),(2.2,'ho_c'),(2.0,'ho_d'),(4.2,'ho_e'),(2.6,'ho_f'),(1.6,'ho_g')]
    for dt,name in waits:
        time.sleep(dt); b.shot(name+'.png'); t=b.tel(); print(name, t['phase'], t['cut'])
    b.dump_logs(10)
finally:
    b.close()

import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('KeyF', 1.2)
    b.ev("() => { const g=window.__game; g.ui.hideBanner(); const m=g.mission; m._spawnTruck(170.5,189.2,0.5,0); m.phase='chase'; m._startFinale(); return 1; }")
    waits=[(0.9,'fin_a'),(1.2,'fin_b'),(2.5,'fin_c'),(5.2,'fin_d'),(4.8,'fin_e'),(5.7,'fin_f'),(2.5,'fin_g'),(3.2,'fin_h'),(4.5,'fin_i'),(4.0,'fin_j')]
    for dt,name in waits:
        time.sleep(dt); b.shot(name+'.png'); t=b.tel(); print(name, t['cut'], t['phase'])
    b.dump_logs(10)
finally:
    b.close()

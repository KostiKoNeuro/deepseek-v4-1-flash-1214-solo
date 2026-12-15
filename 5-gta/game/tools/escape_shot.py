import sys, time
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('Enter', 0.7); time.sleep(0.8); b.press_key('Space', 0.7)
    b.ev("() => { const g=window.__game, m=g.mission; m.phase='escape'; m.checkpoint=1; m.restartCheckpoint(); return 1; }")
    time.sleep(0.9)
    b.pg.keyboard.down('KeyW'); time.sleep(1.35)
    b.pg.keyboard.press('KeyQ'); time.sleep(0.28)
    b.pg.screenshot(path='docs/screenshots/06-escape-overdrive.png')
    b.pg.keyboard.up('KeyW')
    b.dump_logs(8)
finally:
    b.keys_clear(); b.close()

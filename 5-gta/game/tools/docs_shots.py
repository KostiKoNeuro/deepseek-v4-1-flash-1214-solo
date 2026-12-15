import sys, time
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    time.sleep(2.5); b.pg.screenshot(path='docs/screenshots/01-title.png')
    b.press_key('Enter', 0.9); time.sleep(0.5); b.pg.screenshot(path='docs/screenshots/02-intro-skyline.png')
    b.press_key('Space', 0.8)
    time.sleep(4.6)
    b.walk_to(-141.8, 128.6, tol=1.6, timeout=8); time.sleep(0.5)
    b.pg.screenshot(path='docs/screenshots/03-on-foot-steal.png')
    b.press_key('KeyF', 0.7); time.sleep(0.8)
    b.pg.screenshot(path='docs/screenshots/04-first-wheels.png')
    b.dump_logs(10)
finally:
    b.close()

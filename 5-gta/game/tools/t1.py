import sys, time, json
sys.path.insert(0, 'tools')
from pwhelpers import Run
r = Run()
try:
    r.press('Enter', 1.2)
    print('after enter:', json.dumps(r.state()))
    r.shot('g_intro1.png')
    time.sleep(3.5); r.shot('g_intro2.png')
    r.press('Space', 0.8)
    print('after skip:', json.dumps(r.state()))
    r.shot('g_play1.png')
    r.dump_logs(25)
finally:
    r.close()

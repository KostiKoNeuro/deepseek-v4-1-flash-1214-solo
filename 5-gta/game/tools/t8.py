import sys, time, json
sys.path.insert(0, 'tools')
from bot import Bot
b = Bot()
try:
    b.press_key('Enter', 0.6)
    time.sleep(1.2); b.shot('intro_a.png')
    time.sleep(3.0); b.shot('intro_b.png')
    time.sleep(3.8); b.shot('intro_c.png')
    b.press_key('Space', 0.8)
    print('after intro:', b.tel()['phase'])
    b.press_key('Escape', 0.6); b.shot('pause_a.png'); print('paused mode', b.tel()['mode'])
    b.press_key('Escape', 0.5); print('resumed mode', b.tel()['mode'])
    b.press_key('KeyM', 0.6); b.shot('map_a.png'); print('map mode', b.tel()['mode'])
    b.press_key('KeyM', 0.5); print('after map close mode', b.tel()['mode'])
    # radio cycle while on foot
    for i in range(3):
        b.press_key('KeyR', 0.4)
        print('station', i, b.ev("() => { const a=window.__game.audio.currentStation(); return [a.id, a.name, document.getElementById('radio-station').textContent, document.getElementById('title-station').textContent]; }"))
    b.dump_logs(15)
finally:
    b.close()

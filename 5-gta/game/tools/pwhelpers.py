import time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
DOCS = ROOT / 'docs'
DOCS.mkdir(exist_ok=True)

class Run:
    def __init__(self, headless=True):
        self.logs = []
        self.p = sync_playwright().start()
        self.b = self.p.chromium.launch(headless=headless, args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        self.pg = self.b.new_page(viewport={'width': 1280, 'height': 720})
        self.pg.on('console', lambda m: self.logs.append(f'[{m.type}] {m.text}'))
        self.pg.on('pageerror', lambda e: self.logs.append(f'[pageerror] {e} :: {(getattr(e, "stack", "") or "")[:500]}'))
        self.pg.goto(URL)
        self.pg.wait_for_function('window.__ready === true || window.__bootError', timeout=30000)
        time.sleep(0.6)

    def ev(self, js):
        return self.pg.evaluate(js)

    def key(self, code, hold=0.08):
        self.pg.keyboard.down(code); time.sleep(hold); self.pg.keyboard.up(code)

    def press(self, code, wait=0.25):
        self.pg.keyboard.press(code); time.sleep(wait)

    def hold(self, code, sec):
        self.pg.keyboard.down(code); time.sleep(sec); self.pg.keyboard.up(code)

    def shot(self, name):
        p = DOCS / name
        self.pg.screenshot(path=str(p))
        return str(p)

    def state(self):
        return self.ev("""() => { const g = window.__game; if(!g) return {err:'no game'}; const p=g.player, v=p.currentVehicle, m=g.mission;
          return {mode:g.mode, phase:m.phase, cut:m.inCutscene, pos:[+p.getPos().x.toFixed(1), +p.getPos().z.toFixed(1)], onFoot:p.onFoot,
            car: v ? {type:v.type,x:+v.pos.x.toFixed(1),z:+v.pos.y.toFixed(1),yaw:+v.yaw.toFixed(2),spd:+v.absSpeed().toFixed(1),hp:Math.round(v.health),boost:v.boostActive} : null,
            wanted:g.police.wanted, minW:g.police.minWanted, cops:g.police.cops.length, copsNear:g.police.cops.filter(c=>!c.destroyed && Math.hypot(c.pos.x-p.getPos().x,c.pos.y-p.getPos().z)<40).length,
            evade:+(g.police.evadeTimer||0).toFixed(1), seen:g.police.seen, night:+g.env.night.toFixed(2), od: g.player.overdriveUnlocked ? Math.round(g.player.odCharge) : -1,
            money:g.money, truck: m.truck ? {x:+m.truck.pos.x.toFixed(1),z:+m.truck.pos.y.toFixed(1),hp:Math.round(m.truck.health),dead:m.truck.destroyed} : null,
            stats:g.stats, time:+g.time.toFixed(1), audio:g.audio.ready, err: window.__bootError||null}; }""")

    def dump_logs(self, n=30):
        for l in self.logs[-n:]:
            print(l)

    def close(self):
        try:
            self.b.close()
        finally:
            self.p.stop()

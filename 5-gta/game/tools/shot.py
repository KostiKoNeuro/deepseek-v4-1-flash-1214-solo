import sys, os, time, json
from playwright.sync_api import sync_playwright
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
url = (ROOT / 'index.html').as_uri()
out = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'docs' / 'test.png')
js = sys.argv[2] if len(sys.argv) > 2 else None
wait = float(sys.argv[3]) if len(sys.argv) > 3 else 2.5
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}'))
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url)
    try:
        pg.wait_for_function('window.__ready === true || window.__bootError', timeout=25000)
    except Exception as e:
        logs.append('WAIT FAIL: ' + str(e))
    time.sleep(wait)
    if js:
        try:
            r = pg.evaluate(js)
            print('EVAL:', json.dumps(r, default=str)[:3000])
        except Exception as e:
            print('EVAL ERR:', e)
        time.sleep(1.0)
    pg.screenshot(path=out)
    print('\n'.join(logs[:40]))
    print('boot:', pg.evaluate('window.__bootError || "ok"'))
    b.close()

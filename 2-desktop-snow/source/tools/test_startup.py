import ctypes, ctypes.wintypes as wt, json, os, socket, subprocess, sys, time
from PIL import ImageGrab
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from mouse import click, move
user32 = ctypes.WinDLL("user32")
user32.GetForegroundWindow.restype = wt.HWND

def h(cmd, port=47124):
    s=socket.create_connection(("127.0.0.1",port),timeout=8); f=s.makefile("rwb"); f.write((cmd+"\n").encode()); f.flush(); r=f.readline().decode().strip(); s.close(); return r
def ctl(cmd, port=47123, timeout=8):
    s=socket.create_connection(("127.0.0.1",port),timeout=timeout); f=s.makefile("rwb"); f.write((cmd+"\n").encode()); f.flush(); r=f.readline().decode().strip(); s.close(); return r
def st(): return json.loads(ctl("STATE"))

# Close any old focuswin; create a fresh real window and focus it with a real mouse click.
while True:
    try:
        h("DESTROY focuswin"); break
    except Exception:
        try:
            h("QUIT"); time.sleep(0.5)
        except Exception:
            break
print("create:", h("CREATE focuswin Focus_Window 300 260 760 420 0x00281E14"))
h("TOP focuswin"); time.sleep(0.2)
click(500, 360); time.sleep(0.25)
before = json.loads(h("STATE"))
fg_before = before["foreground_hwnd"]
print("foreground before launch:", before["foreground_name"], fg_before, "clicks:", [(w["name"], w["clicks"], w["activations"], w["focus"]) for w in before["windows"] if w["name"]=="focuswin"])

data_dir = os.path.join(ROOT, ".testdata", "f_start")
subprocess.run(["cmd", "/c", "rmdir", "/s", "/q", data_dir], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
env = dict(os.environ); env["SNOWFALL_LOG"] = "1"
p = subprocess.Popen([os.path.join(ROOT, "target", "release", "snowfall.exe"), "--debug", "47123", "--data-dir", data_dir], cwd=ROOT, env=env)
time.sleep(0.2)
mid = json.loads(h("STATE"))
fg_mid = user32.GetForegroundWindow()
print("0.2s after launch: fg hwnd", fg_mid, "unchanged?", fg_mid == fg_before)
# wait for auto advent
for _ in range(60):
    try:
        j = st(); break
    except Exception:
        time.sleep(0.1)
time.sleep(3.2)
j = st()
mid = json.loads(h("STATE"))
fg_after = user32.GetForegroundWindow()
print("3.4s after launch: fg", fg_after, "unchanged?", fg_after == fg_before, "fg name", mid["foreground_name"])
print("focuswin counts:", [(w["name"], w["clicks"], w["activations"], w["focus"]) for w in mid["windows"] if w["name"]=="focuswin"])
print("snow: card", j["card"] and (j["card"]["eyebrow"], j["card"]["title"]), "fx", j["fx"]["on"], j["fx"]["aurora"], "level", j["level"], "flakes", j["flakes"], "overlay", j["overlay"], "tray_added", j["tray_added"])
print("foreground_title(snow):", j["foreground_title"])
ImageGrab.grab(all_screens=True).save(os.path.join(ROOT, "shots", "20_startup_card.png"))
# Click on the window under the snow and ensure clicks pass through & focus stays
click(500, 360); time.sleep(0.3)
mid = json.loads(h("STATE")); j = st()
print("after real click under snow: clicks", [(w["name"], w["clicks"], w["activations"], w["focus"]) for w in mid["windows"] if w["name"]=="focuswin"], "fg", mid["foreground_name"], "snow fg", j["foreground_title"], "overlay==fg?", j["foreground_hwnd"] == j["overlay"]["hwnd"])

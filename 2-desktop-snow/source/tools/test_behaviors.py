import ctypes, ctypes.wintypes as wt, json, os, socket, subprocess, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from mouse import click, move
from fastshot import grab

PORT = 47123
HPORT = 47124
EXE = os.path.join(ROOT, "target", "release", "snowfall.exe")

def h(cmd, port=HPORT):
    s = socket.create_connection(("127.0.0.1", port), timeout=8); f = s.makefile("rwb")
    f.write((cmd + "\n").encode()); f.flush(); r = f.readline().decode().strip(); s.close(); return r
def ctl(cmd, timeout=8):
    s = socket.create_connection(("127.0.0.1", PORT), timeout=timeout); f = s.makefile("rwb")
    f.write((cmd + "\n").encode()); f.flush(); r = f.readline().decode().strip(); s.close(); return r
def st(): return json.loads(ctl("STATE"))
def hstate(): return json.loads(h("STATE"))
def roof(j, title):
    r = [x for x in j["roofs"] if x["title"] == title]
    return r[0] if r else None

def wait_ready(timeout=8):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if ctl("PING", 1) == "PONG": return True
        except Exception: time.sleep(0.1)
    return False

# --- setup ---
for name in ["lowwin", "topwin", "fs", "focuswin", "polar", "notes"]:
    try: h("DESTROY " + name)
    except Exception: pass
time.sleep(0.4)
# close stray snowfall
try: ctl("QUIT", 1)
except Exception: pass
time.sleep(0.6)
data_dir = os.path.join(ROOT, ".testdata", "beh")
subprocess.run(["cmd", "/c", "rmdir", "/s", "/q", data_dir], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
env = dict(os.environ); env["SNOWFALL_LOG"] = "1"
p = subprocess.Popen([EXE, "--debug", str(PORT), "--data-dir", data_dir, "--no-card"], cwd=ROOT, env=env)
assert wait_ready(), "snowfall did not start"

print("== 1. occlusion ==")
print(h("CREATE lowwin Valley_Log 300 430 700 380 0x00402030"))
print(h("CREATE topwin Summit_Notes 150 200 800 440 0x0030241A"))
h("TOP lowwin"); h("TOP topwin"); time.sleep(0.3)
click(500, 222); time.sleep(0.3)   # real click on topwin's title bar activates it
print("fg after activating topwin:", hstate()["foreground_name"])
time.sleep(4.0)
j = st(); lo = roof(j, "Valley_Log"); hi = roof(j, "Summit_Notes")
exposed = [round(v, 1) for v in lo["heights"][:14]]
covered_sample = [round(v, 1) for v in lo["heights"][30:50]]
print("lowwin rect", lo["rect"], "exposed-left-cols", exposed, "covered-sample", covered_sample, "avg", lo["avg_h"], "snow_px", lo["snow_px"])
print("topwin avg", hi["avg_h"], "max", hi["max_h"])

print("== 2. move topwin away; lowwin accumulates; drift rides along with moves ==")
h("MOVE topwin 1040 150"); time.sleep(0.3)
print(h("CREATE notes Aurora_Notes 180 640 520 260 0x00281E14"))
# move a fresh window and verify heights ride along
print(h("TOP notes")); time.sleep(0.2)
# bring notes over topwin? just wait for snow on topwin/notes
time.sleep(3.0)
j = st(); tw = roof(j, "Summit_Notes")
print("summit before move: rect", tw["rect"], "avg", tw["avg_h"], "sample", [round(v,1) for v in tw["heights"][10:20]])
heights_before = tw["heights"]
h("MOVE topwin 1090 190"); time.sleep(0.12)
j = st(); tw2 = roof(j, "Summit_Notes")
print("summit after move +40,+40: rect", tw2["rect"], "avg", tw2["avg_h"], "sample", [round(v,1) for v in tw2["heights"][10:20]])
# compare core (avoiding edges and new deposit): diff small positive growth, same shape
diffs = [round(b - a, 2) for a, b in zip(heights_before[10:60], tw2["heights"][10:60])]
print("height diffs after move (should be >=0 since snow keeps falling; no reset/jump):", diffs[:12], "min", min(diffs), "max", max(diffs))

print("== 3. shrink window -> removed snow drops ==")
j = st(); before_created = j["counters"]["chunks_created_total"]; tw = roof(j, "Summit_Notes")
print("summit before resize avg", tw["avg_h"], "rect", tw["rect"])
h("RESIZE topwin 420 440"); time.sleep(0.15)
j = st(); tw3 = roof(j, "Summit_Notes")
print("after shrink: rect", tw3["rect"], "created chunks", j["counters"]["chunks_created_total"] - before_created, "chunks now", j["chunks"], "cols", tw3["cols"])
time.sleep(1.4)
j = st(); print("after chunks land: chunks", j["chunks"], "landed", j["counters"]["chunks_landed_total"], "taskbar snow", [r["snow_px"] for r in j["roofs"] if r["kind"] == "taskbar"])

print("== 4. minimize window -> snow drops; restore -> bare roof ==")
time.sleep(2.0)
j = st(); tw = roof(j, "Summit_Notes"); before_created = j["counters"]["chunks_created_total"]; closes0 = j["counters"]["closes_total"]
print("summit before minimize avg", tw["avg_h"], "max", tw["max_h"])
h("MINIMIZE topwin"); time.sleep(0.2)
j = st(); twm = roof(j, "Summit_Notes")
print("after minimize: roof present?", twm is not None, "closes", j["counters"]["closes_total"] - closes0, "chunks created", j["counters"]["chunks_created_total"] - before_created, "chunks now", j["chunks"])
print("events:", [(e["kind"], e["detail"][:50]) for e in j["events"][:2]])
time.sleep(1.3)
h("SHOW topwin"); time.sleep(0.6)
j = st(); tws = roof(j, "Summit_Notes"); print("after restore: roof", tws is not None, tws and (tws["avg_h"], tws["max_h"], tws["rect"]))

print("== 5. fullscreen app pauses the overlay ==")
print(h("CREATE_BORDERLESS fs Full_Game 0 0 1920 1080 0x00101020"))
h("TOP fs"); time.sleep(0.25); click(960, 700); time.sleep(1.0)
j = st(); hs = hstate()
print("fullscreen: foreground", hs["foreground_name"], "paused", j["paused_fullscreen"], "overlay visible", j["overlay"]["visible"], "fps", j["fps"])
im = grab(); im.crop((1920, 0, 3840, 1080)).resize((960, 540)).save(os.path.join(ROOT, "shots", "26_fullscreen.png"))
h("CLOSE fs"); time.sleep(1.2)
j = st(); hs = hstate()
print("after closing fullscreen: paused", j["paused_fullscreen"], "overlay visible", j["overlay"]["visible"], "foreground", hs["foreground_name"], "fps", j["fps"])

print("== done setup, leaving app running ==")

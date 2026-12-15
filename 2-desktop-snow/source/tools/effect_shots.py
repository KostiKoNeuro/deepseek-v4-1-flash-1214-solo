import json, os, socket, subprocess, sys, time
from PIL import ImageGrab

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXE = os.path.join(ROOT, "target", "release", "snowfall.exe")
PORT = 47123

def ctl(cmd, timeout=6):
    s = socket.create_connection(("127.0.0.1", PORT), timeout=timeout)
    f = s.makefile("rwb"); f.write((cmd + "\n").encode()); f.flush()
    line = f.readline().decode("utf-8", "replace").strip(); s.close(); return line

def state():
    return json.loads(ctl("STATE"))

def wait_ready(timeout=8):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if ctl("PING", 1) == "PONG":
                return True
        except Exception:
            time.sleep(0.1)
    return False

def run_day(day, target_age=4.0, extra=None, tag=None):
    data_dir = os.path.join(ROOT, ".testdata", f"eff_{tag or day}")
    subprocess.run(["cmd", "/c", "rmdir", "/s", "/q", data_dir], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    args = [EXE, "--debug", str(PORT), "--data-dir", data_dir, "--surprise-now", "--day", str(day)]
    if extra: args += extra
    env = dict(os.environ); env["SNOWFALL_LOG"] = "1"
    p = subprocess.Popen(args, cwd=ROOT, env=env)
    if not wait_ready():
        print("day", day, "FAILED to start"); p.kill(); return None
    t0 = time.time(); j = None
    while time.time() - t0 < 40:
        j = state()
        if j["fx"]["on"] and j["fx"]["age"] >= target_age:
            break
        time.sleep(0.15)
    im = ImageGrab.grab(all_screens=True)
    out = os.path.join(ROOT, "shots", f"eff_{tag or day}.png")
    im.save(out)
    j = state()
    print(f"day {day} {j['surprise']['title']!r} fx_age={j['fx']['age']} fps={j['fps']} high={j['high_fps']} d2d={j['prof_ms']['d2d']} ulw={j['prof_ms']['ulw']} render={j['prof_ms']['render']} card={j['card']['title'] if j['card'] else None}")
    try: ctl("QUIT")
    except Exception: pass
    try: p.wait(timeout=3)
    except Exception: p.kill()
    return out

if __name__ == "__main__":
    specs = sys.argv[1:]
    for sp in specs:
        parts = sp.split(":")
        day = int(parts[0])
        age = float(parts[1]) if len(parts) > 1 else 4.0
        run_day(day, age)
        time.sleep(0.4)

import socket, sys, json
port = int(sys.argv[1])
args = sys.argv[2:]
raw = False
if args and args[0] == "--raw":
    raw = True; args = args[1:]
cmds = args or ["PING"]
s = socket.create_connection(("127.0.0.1", port), timeout=8)
f = s.makefile("rwb")
for cmd in cmds:
    f.write((cmd + "\n").encode()); f.flush()
    line = f.readline().decode("utf-8", "replace").rstrip("\r\n")
    if raw:
        print(line)
    elif len(line) > 1200:
        try:
            j = json.loads(line)
            print(json.dumps(j, indent=1)[:6000])
        except Exception:
            print(line[:1200] + f"... [{len(line)} chars]")
    else:
        print(line)

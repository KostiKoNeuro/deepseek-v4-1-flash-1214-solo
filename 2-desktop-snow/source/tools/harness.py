"""Real Win32 test windows with a localhost control socket.

Usage: python harness.py <control_port>
Commands (one per line):
  CREATE <name> <title> <x> <y> <w> <h> [color_hex]
  MOVE <name> <x> <y>            (SetWindowPos, no activate)
  RESIZE <name> <w> <h>
  CLOSE <name>
  MINIMIZE <name>
  HIDE <name> / SHOW <name>
  FOCUS <name>
  TOP <name>                     (bring to top of z-order, no activate)
  FULLSCREEN <name> <0|1>
  BORDERLESS <name> <0|1>
  SETPOS <name> <x> <y> <w> <h>
  STATE
  RESET_COUNTS
  QUIT
"""
import ctypes, ctypes.wintypes as wt, json, queue, socket, sys, threading, time

user32 = ctypes.WinDLL("user32", use_last_error=True)
gdi32 = ctypes.WinDLL("gdi32", use_last_error=True)
dwmapi = ctypes.WinDLL("dwmapi")
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

LRESULT = ctypes.c_ssize_t
WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM)

class WNDCLASSEXW(ctypes.Structure):
    _fields_ = [("cbSize", wt.UINT), ("style", wt.UINT), ("lpfnWndProc", WNDPROC), ("cbClsExtra", ctypes.c_int),
                ("cbWndExtra", ctypes.c_int), ("hInstance", wt.HINSTANCE), ("hIcon", wt.HICON), ("hCursor", wt.HANDLE),
                ("hbrBackground", wt.HBRUSH), ("lpszMenuName", wt.LPCWSTR), ("lpszClassName", wt.LPCWSTR), ("hIconSm", wt.HICON)]

class PAINTSTRUCT(ctypes.Structure):
    _fields_ = [("hdc", wt.HDC), ("fErase", wt.BOOL), ("rcPaint", wt.RECT), ("fRestore", wt.BOOL), ("fIncUpdate", wt.BOOL), ("rgbReserved", ctypes.c_byte * 32)]

class CREATESTRUCTW(ctypes.Structure):
    _fields_ = [("lpCreateParams", ctypes.c_void_p), ("hInstance", wt.HINSTANCE), ("hMenu", wt.HMENU), ("hwndParent", wt.HWND),
                ("cy", ctypes.c_int), ("cx", ctypes.c_int), ("y", ctypes.c_int), ("x", ctypes.c_int), ("style", wt.DWORD),
                ("lpszName", wt.LPCWSTR), ("lpszClass", wt.LPCWSTR), ("dwExStyle", wt.DWORD)]

user32.DefWindowProcW.restype = LRESULT
user32.DefWindowProcW.argtypes = [wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM]
user32.CreateWindowExW.restype = wt.HWND
user32.CreateWindowExW.argtypes = [wt.DWORD, wt.LPCWSTR, wt.LPCWSTR, wt.DWORD, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wt.HWND, wt.HMENU, wt.HINSTANCE, ctypes.c_void_p]
user32.SetWindowPos.argtypes = [wt.HWND, wt.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wt.UINT]
user32.GetWindowRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
user32.GetClientRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
user32.ShowWindow.argtypes = [wt.HWND, ctypes.c_int]
user32.DestroyWindow.argtypes = [wt.HWND]
user32.SetForegroundWindow.argtypes = [wt.HWND]
user32.GetForegroundWindow.restype = wt.HWND
user32.SetFocus.argtypes = [wt.HWND]
user32.BeginPaint.argtypes = [wt.HWND, ctypes.POINTER(PAINTSTRUCT)]
user32.BeginPaint.restype = wt.HDC
user32.EndPaint.argtypes = [wt.HWND, ctypes.POINTER(PAINTSTRUCT)]
user32.FillRect.argtypes = [wt.HDC, ctypes.POINTER(wt.RECT), wt.HBRUSH]
user32.DrawTextW.argtypes = [wt.HDC, wt.LPCWSTR, ctypes.c_int, ctypes.POINTER(wt.RECT), wt.UINT]
user32.InvalidateRect.argtypes = [wt.HWND, ctypes.c_void_p, wt.BOOL]
user32.RedrawWindow.argtypes = [wt.HWND, ctypes.c_void_p, wt.HRGN, wt.UINT]
user32.LoadCursorW.restype = wt.HANDLE
user32.LoadCursorW.argtypes = [wt.HINSTANCE, ctypes.c_void_p]
user32.RegisterClassExW.argtypes = [ctypes.POINTER(WNDCLASSEXW)]
user32.GetWindowLongPtrW.restype = ctypes.c_ssize_t
user32.GetWindowLongPtrW.argtypes = [wt.HWND, ctypes.c_int]
user32.SetWindowLongPtrW.restype = ctypes.c_ssize_t
user32.SetWindowLongPtrW.argtypes = [wt.HWND, ctypes.c_int, ctypes.c_ssize_t]
user32.PeekMessageW.argtypes = [ctypes.POINTER(wt.MSG), wt.HWND, wt.UINT, wt.UINT, wt.UINT]
user32.TranslateMessage.argtypes = [ctypes.POINTER(wt.MSG)]
user32.DispatchMessageW.argtypes = [ctypes.POINTER(wt.MSG)]
user32.PostQuitMessage.argtypes = [ctypes.c_int]
user32.IsWindow.argtypes = [wt.HWND]
user32.SetWindowTextW.argtypes = [wt.HWND, wt.LPCWSTR]
user32.GetWindowTextW.argtypes = [wt.HWND, wt.LPWSTR, ctypes.c_int]
user32.GetClassNameW.argtypes = [wt.HWND, wt.LPWSTR, ctypes.c_int]
user32.SetProcessDpiAwarenessContext.argtypes = [ctypes.c_void_p]
dwmapi.DwmGetWindowAttribute.argtypes = [wt.HWND, wt.DWORD, ctypes.c_void_p, wt.DWORD]
gdi32.CreateSolidBrush.restype = wt.HBRUSH
gdi32.CreateSolidBrush.argtypes = [wt.DWORD]
gdi32.DeleteObject.argtypes = [wt.HANDLE]
gdi32.CreateFontW.restype = ctypes.c_void_p
gdi32.CreateFontW.argtypes = [ctypes.c_int]*5 + [wt.DWORD]*8 + [wt.LPCWSTR]
user32.PostMessageW.argtypes = [wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM]
user32.PostMessageW.restype = wt.BOOL
user32.SetWindowLongPtrW.restype = ctypes.c_ssize_t
user32.SetWindowTextW.argtypes = [wt.HWND, wt.LPCWSTR]
gdi32.SetBkMode.argtypes = [wt.HDC, ctypes.c_int]
gdi32.SetTextColor.argtypes = [wt.HDC, wt.DWORD]
gdi32.SelectObject.argtypes = [wt.HDC, wt.HANDLE]
gdi32.SelectObject.restype = wt.HANDLE
kernel32.GetModuleHandleW.restype = wt.HINSTANCE
kernel32.GetModuleHandleW.argtypes = [wt.LPCWSTR]

WS_OVERLAPPEDWINDOW = 0x00CF0000
WS_POPUP = 0x80000000
WS_VISIBLE = 0x10000000
SW_SHOW = 5
SW_HIDE = 0
SW_MINIMIZE = 6
SW_SHOWNOACTIVATE = 4
SWP_NOZORDER = 0x0004
SWP_NOACTIVATE = 0x0010
SWP_FRAMECHANGED = 0x0020
GWL_STYLE = -16
GWL_EXSTYLE = -20
WM_DESTROY = 0x0002
WM_PAINT = 0x000F
WM_ERASEBKGND = 0x0014
WM_CLOSE = 0x0010
WM_LBUTTONDOWN = 0x0201
WM_LBUTTONUP = 0x0202
WM_RBUTTONDOWN = 0x0204
WM_ACTIVATE = 0x0006
WM_SETFOCUS = 0x0007
WM_NCCREATE = 0x0081
WM_NCDESTROY = 0x0082
DT_LEFT = 0
DT_CENTER = 1
DT_TOP = 0
DT_SINGLELINE = 0x20
DT_NOPREFIX = 0x800
TRANSPARENT = 1

windows = {}       # hwnd -> Window
by_name = {}
pending = queue.Queue()
running = True
wndproc_ref = None

class Window:
    def __init__(self, name, title, hwnd, color):
        self.name = name; self.title = title; self.hwnd = hwnd; self.color = color
        self.clicks = 0; self.last_click = None; self.rclicks = 0
        self.activations = 0; self.focus = 0; self.paint_count = 0

def wndproc(hwnd, msg, wp, lp):
    w = windows.get(hwnd)
    if msg == WM_NCCREATE:
        cs = ctypes.cast(lp, ctypes.POINTER(CREATESTRUCTW)).contents
        try:
            name = ctypes.wstring_at(cs.lpCreateParams)
            if w is None and name:
                pass
        except Exception:
            pass
        return user32.DefWindowProcW(hwnd, msg, wp, lp)
    if w is not None:
        if msg == WM_LBUTTONDOWN:
            w.clicks += 1
            x = ctypes.c_short(lp & 0xFFFF).value; y = ctypes.c_short((lp >> 16) & 0xFFFF).value
            w.last_click = (x, y, time.time())
            return 0
        if msg == WM_LBUTTONUP:
            return 0
        if msg == WM_RBUTTONDOWN:
            w.rclicks += 1
            return 0
        if msg == WM_ACTIVATE:
            if (wp & 0xFFFF) in (1, 2):
                w.activations += 1
            return 0
        if msg == WM_SETFOCUS:
            w.focus += 1
            return 0
        if msg == WM_ERASEBKGND:
            return 1
        if msg == WM_PAINT:
            ps = PAINTSTRUCT()
            hdc = user32.BeginPaint(hwnd, ctypes.byref(ps))
            rc = wt.RECT(); user32.GetClientRect(hwnd, ctypes.byref(rc))
            br = gdi32.CreateSolidBrush(w.color)
            user32.FillRect(hdc, ctypes.byref(rc), br)
            gdi32.DeleteObject(br)
            gdi32.SetBkMode(hdc, TRANSPARENT)
            # accent band + labels so snow and cursor trails are easy to see
            gdi32.SetTextColor(hdc, 0x00FFFFFF)
            f = gdi32.CreateFontW(28, 0, 0, 0, 700, 0, 0, 0, 1, 0, 0, 0, 0, "Segoe UI")
            old = gdi32.SelectObject(hdc, f)
            r2 = wt.RECT(24, 18, rc.right - 20, 70)
            user32.DrawTextW(hdc, w.title, -1, ctypes.byref(r2), DT_LEFT | DT_TOP | DT_SINGLELINE | DT_NOPREFIX)
            f2 = gdi32.CreateFontW(17, 0, 0, 0, 400, 0, 0, 0, 1, 0, 0, 0, 0, "Segoe UI")
            gdi32.SelectObject(hdc, f2)
            gdi32.SetTextColor(hdc, 0x00D8E4F2)
            txt = f"{w.name}  |  clicks: {w.clicks}   activations: {w.activations}   focus: {w.focus}"
            r3 = wt.RECT(24, 58, rc.right - 20, 100)
            user32.DrawTextW(hdc, txt, -1, ctypes.byref(r3), DT_LEFT | DT_TOP | DT_SINGLELINE | DT_NOPREFIX)
            # draw a row of dots across the middle to visualize cursor trails
            gdi32.SelectObject(hdc, old)
            gdi32.DeleteObject(f); gdi32.DeleteObject(f2)
            user32.EndPaint(hwnd, ctypes.byref(ps))
            w.paint_count += 1
            return 0
        if msg == WM_CLOSE:
            user32.DestroyWindow(hwnd)
            return 0
        if msg == WM_DESTROY:
            return 0
    return user32.DefWindowProcW(hwnd, msg, wp, lp)

wndproc_ref = WNDPROC(wndproc)

def register_class():
    hinst = kernel32.GetModuleHandleW(None)
    wc = WNDCLASSEXW()
    wc.cbSize = ctypes.sizeof(WNDCLASSEXW)
    wc.style = 0x0008 | 0x0001 | 0x0002  # CS_DBLCLKS|VREDRAW|HREDRAW
    wc.lpfnWndProc = wndproc_ref
    wc.hInstance = hinst
    wc.hCursor = user32.LoadCursorW(None, ctypes.c_void_p(32512))
    wc.hbrBackground = None
    wc.lpszClassName = "SnowHarnessWindow"
    wc.lpszMenuName = None
    atom = user32.RegisterClassExW(ctypes.byref(wc))
    if not atom:
        raise ctypes.WinError(ctypes.get_last_error())
    return hinst

def make_window(name, title, x, y, w, h, color=0x00203040, style=WS_OVERLAPPEDWINDOW | WS_VISIBLE, exstyle=0):
    hinst = kernel32.GetModuleHandleW(None)
    hwnd = user32.CreateWindowExW(exstyle, "SnowHarnessWindow", title, style, x, y, w, h, None, None, hinst, None)
    if not hwnd:
        raise ctypes.WinError(ctypes.get_last_error())
    win = Window(name, title, hwnd, color)
    windows[hwnd] = win
    by_name[name] = win
    user32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)
    user32.SetWindowPos(hwnd, None, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED)
    user32.RedrawWindow(hwnd, None, None, 0x0001 | 0x0004 | 0x0100 | 0x0400)
    return win

def rect_of(hwnd):
    r = wt.RECT(); user32.GetWindowRect(hwnd, ctypes.byref(r))
    return [r.left, r.top, r.right, r.bottom]

def ext_rect_of(hwnd):
    r = wt.RECT()
    hr = dwmapi.DwmGetWindowAttribute(hwnd, 9, ctypes.byref(r), ctypes.sizeof(r))
    if hr != 0:
        return rect_of(hwnd) + [False]
    return [r.left, r.top, r.right, r.bottom, True]

def state():
    fg = user32.GetForegroundWindow()
    out = []
    for w in by_name.values():
        if user32.IsWindow(w.hwnd):
            out.append({"name": w.name, "title": w.title, "hwnd": w.hwnd, "window_rect": rect_of(w.hwnd), "ext_rect": ext_rect_of(w.hwnd),
                        "clicks": w.clicks, "rclicks": w.rclicks, "activations": w.activations, "focus": w.focus,
                        "last_click": w.last_click, "paints": w.paint_count})
    return {"windows": out, "foreground_hwnd": fg, "foreground_name": next((w.name for w in by_name.values() if w.hwnd == fg), None), "pid": kernel32.GetCurrentProcessId() if hasattr(kernel32, "GetCurrentProcessId") else None}

def handle(cmd):
    global running
    p = cmd.split()
    if not p:
        return "ERR empty"
    op = p[0].upper()
    if op == "STATE":
        return json.dumps(state())
    if op == "CREATE":
        name, title = p[1], p[2]
        x, y, w, h = map(int, p[3:7])
        color = int(p[7], 16) if len(p) > 7 else 0x00203040
        win = make_window(name, title, x, y, w, h, color)
        return json.dumps({"ok": True, "hwnd": win.hwnd})
    if op == "CREATE_BORDERLESS":
        name, title = p[1], p[2]
        x, y, w, h = map(int, p[3:7])
        color = int(p[7], 16) if len(p) > 7 else 0x00203040
        win = make_window(name, title, x, y, w, h, color, style=WS_POPUP | WS_VISIBLE)
        return json.dumps({"ok": True, "hwnd": win.hwnd})
    if op == "MOVE":
        w = by_name[p[1]]; x, y = int(p[2]), int(p[3])
        r = rect_of(w.hwnd)
        user32.SetWindowPos(w.hwnd, None, x, y, r[2] - r[0], r[3] - r[1], SWP_NOZORDER | SWP_NOACTIVATE)
        return "OK"
    if op == "RESIZE":
        w = by_name[p[1]]; ww, hh = int(p[2]), int(p[3])
        r = rect_of(w.hwnd)
        user32.SetWindowPos(w.hwnd, None, r[0], r[1], ww, hh, SWP_NOZORDER | SWP_NOACTIVATE)
        return "OK"
    if op == "SETPOS":
        w = by_name[p[1]]; x, y, ww, hh = map(int, p[2:6])
        user32.SetWindowPos(w.hwnd, None, x, y, ww, hh, SWP_NOZORDER | SWP_NOACTIVATE)
        return "OK"
    if op == "CLOSE":
        w = by_name.get(p[1])
        if w:
            user32.PostMessageW(w.hwnd, WM_CLOSE, 0, 0) if hasattr(user32, "PostMessageW") else user32.DestroyWindow(w.hwnd)
        return "OK"
    if op == "DESTROY":
        w = by_name.pop(p[1], None)
        if w:
            windows.pop(w.hwnd, None)
            user32.DestroyWindow(w.hwnd)
        return "OK"
    if op == "MINIMIZE":
        w = by_name[p[1]]; user32.ShowWindow(w.hwnd, SW_MINIMIZE); return "OK"
    if op == "HIDE":
        w = by_name[p[1]]; user32.ShowWindow(w.hwnd, SW_HIDE); return "OK"
    if op == "SHOW":
        w = by_name[p[1]]; user32.ShowWindow(w.hwnd, SW_SHOWNOACTIVATE); return "OK"
    if op == "FOCUS":
        w = by_name[p[1]]; user32.SetForegroundWindow(w.hwnd); user32.SetFocus(w.hwnd); return "OK"
    if op == "TOP":
        w = by_name[p[1]]
        flags = 0x0001 | 0x0002 | 0x0010  # NOSIZE | NOMOVE | NOACTIVATE
        # Bump to topmost then back to normal: reliably raises above other normal windows.
        user32.SetWindowPos(w.hwnd, wt.HWND(-1), 0, 0, 0, 0, flags)
        user32.SetWindowPos(w.hwnd, wt.HWND(-2), 0, 0, 0, 0, flags)
        return "OK"
    if op == "FULLSCREEN":
        w = by_name[p[1]]; on = p[2] == "1"
        if on:
            user32.SetWindowLongPtrW(w.hwnd, GWL_STYLE, WS_POPUP | WS_VISIBLE)
            user32.SetWindowPos(w.hwnd, None, 0, 0, 1920, 1080, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED)
        return "OK"
    if op == "BORDERLESS":
        w = by_name[p[1]]; on = p[2] == "1"
        st = WS_POPUP if on else WS_OVERLAPPEDWINDOW
        user32.SetWindowLongPtrW(w.hwnd, GWL_STYLE, st | WS_VISIBLE)
        r = rect_of(w.hwnd)
        user32.SetWindowPos(w.hwnd, None, r[0], r[1], r[2] - r[0], r[3] - r[1], SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED)
        user32.RedrawWindow(w.hwnd, None, None, 0x0400 | 0x0001 | 0x0004)
        return "OK"
    if op == "RESET_COUNTS":
        for w in by_name.values():
            w.clicks = w.rclicks = w.activations = w.focus = 0; w.last_click = None
        return "OK"
    if op == "QUIT":
        running = False
        return "OK"
    return "ERR unknown " + op

def server(port):
    ls = socket.socket(); ls.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    ls.bind(("127.0.0.1", port)); ls.listen(8)
    def client(conn):
        f = conn.makefile("rwb")
        for line in f:
            cmd = line.decode("utf-8", "replace").strip()
            if not cmd:
                continue
            ev = threading.Event(); box = {}
            pending.put((cmd, ev, box))
            ev.wait(5)
            resp = box.get("r", "ERR timeout")
            f.write((resp + "\n").encode()); f.flush()
            if cmd.upper().startswith("QUIT"):
                break
        conn.close()
    while True:
        try:
            conn, _ = ls.accept()
        except OSError:
            break
        threading.Thread(target=client, args=(conn,), daemon=True).start()

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 47124
    user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    register_class()
    threading.Thread(target=server, args=(port,), daemon=True).start()
    msg = wt.MSG()
    last = time.time()
    while running:
        while user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 1):
            if msg.message == 0x0012:  # WM_QUIT
                running = False; break
            user32.TranslateMessage(ctypes.byref(msg))
            user32.DispatchMessageW(ctypes.byref(msg))
        try:
            while True:
                cmd, ev, box = pending.get_nowait()
                try:
                    box["r"] = handle(cmd)
                except Exception as e:
                    box["r"] = "ERR " + repr(e)
                ev.set()
        except queue.Empty:
            pass
        if not by_name:
            # still alive: keep pumping even with no windows
            pass
        time.sleep(0.002)

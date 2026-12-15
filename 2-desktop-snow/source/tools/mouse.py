import ctypes, time, sys
user32 = ctypes.WinDLL("user32", use_last_error=True)
user32.SetCursorPos.argtypes=[ctypes.c_int, ctypes.c_int]
user32.mouse_event.argtypes=[ctypes.c_uint, ctypes.c_uint, ctypes.c_uint, ctypes.c_uint, ctypes.c_void_p]
user32.keybd_event.argtypes=[ctypes.c_ubyte, ctypes.c_ubyte, ctypes.c_uint, ctypes.c_void_p]
MOUSEEVENTF_LEFTDOWN=0x0002; MOUSEEVENTF_LEFTUP=0x0004
MOUSEEVENTF_RIGHTDOWN=0x0008; MOUSEEVENTF_RIGHTUP=0x0010
MOUSEEVENTF_MOVE=0x0001

def move(x,y, steps=1, delay=0.0):
    user32.SetCursorPos(int(x), int(y))
    if delay: time.sleep(delay)

def glide(points, steps_per=12, dt=0.008, button=None):
    """Move the real mouse smoothly through world points; optional button 'left'/'right' held."""
    if button=='left': user32.mouse_event(MOUSEEVENTF_LEFTDOWN,0,0,0,None)
    if button=='right': user32.mouse_event(MOUSEEVENTF_RIGHTDOWN,0,0,0,None)
    cur=None
    for p in points:
        if cur is None:
            user32.SetCursorPos(int(p[0]), int(p[1])); cur=p; time.sleep(0.03); continue
        for i in range(1,steps_per+1):
            t=i/steps_per
            x=cur[0]+(p[0]-cur[0])*t; y=cur[1]+(p[1]-cur[1])*t
            user32.SetCursorPos(int(round(x)), int(round(y)))
            time.sleep(dt)
        cur=p
    if button=='left': user32.mouse_event(MOUSEEVENTF_LEFTUP,0,0,0,None)
    if button=='right': user32.mouse_event(MOUSEEVENTF_RIGHTUP,0,0,0,None)

def click(x,y):
    user32.SetCursorPos(int(x),int(y)); time.sleep(0.06)
    user32.mouse_event(MOUSEEVENTF_LEFTDOWN,0,0,0,None); time.sleep(0.04)
    user32.mouse_event(MOUSEEVENTF_LEFTUP,0,0,0,None); time.sleep(0.05)

def rclick(x,y):
    user32.SetCursorPos(int(x),int(y)); time.sleep(0.06)
    user32.mouse_event(MOUSEEVENTF_RIGHTDOWN,0,0,0,None); time.sleep(0.04)
    user32.mouse_event(MOUSEEVENTF_RIGHTUP,0,0,0,None); time.sleep(0.05)

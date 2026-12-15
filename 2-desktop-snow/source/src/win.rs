//! Thin, focused Win32 helpers (geometry, window discovery, autostart).

use windows::core::{w, PCWSTR, BOOL};
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Dwm::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::System::Registry::*;
use windows::Win32::System::Threading::GetCurrentProcessId;
use windows::Win32::UI::HiDpi::*;
use windows::Win32::UI::WindowsAndMessaging::*;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl Rect {
    pub fn from_rect(r: RECT) -> Self {
        Self { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
    }
    #[allow(dead_code)]
    pub fn to_rect(self) -> RECT {
        RECT { left: self.left, top: self.top, right: self.right, bottom: self.bottom }
    }
    pub fn width(&self) -> i32 {
        self.right - self.left
    }
    pub fn height(&self) -> i32 {
        self.bottom - self.top
    }
    #[allow(dead_code)]
    pub fn contains(&self, x: f32, y: f32) -> bool {
        x >= self.left as f32 && x < self.right as f32 && y >= self.top as f32 && y < self.bottom as f32
    }
    pub fn intersect(&self, o: &Rect) -> Rect {
        Rect {
            left: self.left.max(o.left),
            top: self.top.max(o.top),
            right: self.right.min(o.right),
            bottom: self.bottom.min(o.bottom),
        }
    }
    pub fn is_empty(&self) -> bool {
        self.right <= self.left || self.bottom <= self.top
    }
}

#[derive(Clone, Debug)]
pub struct WinInfo {
    pub hwnd: isize,
    pub title: String,
    pub class: String,
    pub rect: Rect,
    pub raw: Rect,
}

pub fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn from_wide(buf: &[u16]) -> String {
    let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..end])
}

pub fn own_pid() -> u32 {
    unsafe { GetCurrentProcessId() }
}

pub fn set_dpi_awareness() {
    unsafe {
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    }
}

pub fn virtual_screen() -> Rect {
    unsafe {
        Rect {
            left: GetSystemMetrics(SM_XVIRTUALSCREEN),
            top: GetSystemMetrics(SM_YVIRTUALSCREEN),
            right: GetSystemMetrics(SM_XVIRTUALSCREEN) + GetSystemMetrics(SM_CXVIRTUALSCREEN),
            bottom: GetSystemMetrics(SM_YVIRTUALSCREEN) + GetSystemMetrics(SM_CYVIRTUALSCREEN),
        }
    }
}

pub fn primary_work_area() -> Rect {
    unsafe {
        let mut r = RECT::default();
        let ok = SystemParametersInfoW(
            SPI_GETWORKAREA,
            0,
            Some(&mut r as *mut _ as *mut core::ffi::c_void),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        );
        if ok.is_ok() && r.right > r.left && r.bottom > r.top {
            Rect::from_rect(r)
        } else {
            virtual_screen()
        }
    }
}

pub fn cursor_pos() -> (i32, i32) {
    unsafe {
        let mut p = POINT::default();
        if GetCursorPos(&mut p).is_ok() {
            (p.x, p.y)
        } else {
            (0, 0)
        }
    }
}

pub fn foreground_window() -> isize {
    unsafe { GetForegroundWindow().0 as isize }
}

fn class_name(hwnd: HWND) -> String {
    let mut buf = [0u16; 256];
    let n = unsafe { GetClassNameW(hwnd, &mut buf) };
    if n <= 0 {
        String::new()
    } else {
        from_wide(&buf[..n as usize])
    }
}

fn window_title(hwnd: HWND) -> String {
    let mut buf = [0u16; 512];
    let n = unsafe { GetWindowTextW(hwnd, &mut buf) };
    if n <= 0 {
        String::new()
    } else {
        from_wide(&buf[..n as usize])
    }
}

pub fn window_title_class(hwnd: isize) -> (String, String) {
    let h = HWND(hwnd as *mut core::ffi::c_void);
    if hwnd == 0 || unsafe { !IsWindow(Some(h)).as_bool() } {
        return (String::new(), String::new());
    }
    (window_title(h), class_name(h))
}

fn is_shell_class(class: &str) -> bool {
    matches!(
        class,
        "Progman"
            | "WorkerW"
            | "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "Windows.UI.Core.CoreWindow"
            | "MultitaskingViewFrame"
            | "ForegroundStaging"
            | "ApplicationManager_DesktopShellWindow"
            | "TaskListThumbnailWnd"
            | "XamlExplorerHostIslandWindow"
            | "TopLevelWindowForOverflowXamlIsland"
            | "Shell_InputSwitchTopLevelWindow"
            | "Shell_LightDismissOverlay"
            | "SysShadow"
            | "tooltips_class32"
            | "#32768"
            | "Base_PowerMessageWindow"
            | "EdgeUiInputTopWndClass"
            | "NarratorHelperWindow"
            | "Windows.Internal.Shell.TabProxyWindow"
            | "Shell_DocsFlyout"
            | "UserInputWindow"
            | "IME"
            | "MSCTFIME UI"
            | "GDI+ Hook Window Class"
    )
}

fn visible_frame(hwnd: HWND) -> Option<Rect> {
    unsafe {
        let mut r = RECT::default();
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut r as *mut _ as *mut core::ffi::c_void,
            core::mem::size_of::<RECT>() as u32,
        )
        .is_ok()
            && r.right > r.left
            && r.bottom > r.top
        {
            return Some(Rect::from_rect(r));
        }
        GetWindowRect(hwnd, &mut r).ok()?;
        Some(Rect::from_rect(r))
    }
}

/// Visible taskbars in z-order (main taskbar first, then secondary monitors).
pub fn taskbars(vs: Rect) -> Vec<(isize, Rect)> {
    let mut handles: Vec<HWND> = Vec::new();
    unsafe {
        if let Ok(h) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !h.0.is_null() {
                handles.push(h);
            }
        }
        struct Ctx {
            list: Vec<HWND>,
        }
        unsafe extern "system" fn cb(hwnd: HWND, lp: LPARAM) -> BOOL {
            let ctx = &mut *(lp.0 as *mut Ctx);
            let mut buf = [0u16; 64];
            let n = GetClassNameW(hwnd, &mut buf);
            if n > 0 && from_wide(&buf[..n as usize]) == "Shell_SecondaryTrayWnd" {
                ctx.list.push(hwnd);
            }
            BOOL(1)
        }
        let mut ctx = Ctx { list: Vec::new() };
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
        handles.extend(ctx.list);
    }
    let mut out = Vec::new();
    for h in handles {
        unsafe {
            if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() {
                continue;
            }
            let mut r = RECT::default();
            if GetWindowRect(h, &mut r).is_err() {
                continue;
            }
            let mut rect = Rect::from_rect(r).intersect(&Rect { left: vs.left, top: -100000, right: vs.right, bottom: 100000 });
            if rect.width() < 24 || rect.height() < 8 {
                continue;
            }
            // A retracted (auto-hidden) taskbar may be positioned offscreen.
            if rect.bottom <= vs.top + 2 || rect.top >= vs.bottom - 2 {
                continue;
            }
            rect.top = rect.top.clamp(vs.top, vs.bottom - 8);
            out.push((h.0 as isize, rect));
        }
    }
    out
}

/// Top-level, visible, uncloaked application windows in z-order (top first).
pub fn list_windows(vs: Rect, pid: u32) -> Vec<WinInfo> {
    struct Ctx {
        vs: Rect,
        pid: u32,
        out: Vec<WinInfo>,
    }
    unsafe extern "system" fn cb(hwnd: HWND, lp: LPARAM) -> BOOL {
        let ctx = &mut *(lp.0 as *mut Ctx);
        if let Some(w) = inspect_window(hwnd, ctx.vs, ctx.pid) {
            ctx.out.push(w);
        }
        BOOL(1)
    }
    let mut ctx = Ctx { vs, pid, out: Vec::new() };
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
    }
    ctx.out
}

fn inspect_window(hwnd: HWND, vs: Rect, pid: u32) -> Option<WinInfo> {
    unsafe {
        if hwnd.0.is_null() || !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return None;
        }
        let mut wpid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut wpid));
        if wpid == pid {
            return None;
        }
        let mut cloaked = 0u32;
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut core::ffi::c_void,
            core::mem::size_of::<u32>() as u32,
        )
        .is_ok()
            && cloaked != 0
        {
            return None;
        }
        let class = class_name(hwnd);
        if is_shell_class(&class) {
            return None;
        }
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        if ex & WS_EX_TOOLWINDOW.0 != 0 || ex & WS_EX_NOACTIVATE.0 != 0 {
            return None;
        }
        // Fully transparent layered windows are invisible helpers.
        if ex & WS_EX_LAYERED.0 != 0 {
            let mut key = COLORREF(0);
            let mut alpha = 0u8;
            let mut flags = LAYERED_WINDOW_ATTRIBUTES_FLAGS(0);
            if GetLayeredWindowAttributes(hwnd, Some(&mut key), Some(&mut alpha), Some(&mut flags)).is_ok()
                && (flags.0 & LWA_ALPHA.0) != 0
                && alpha == 0
            {
                return None;
            }
        }
        let title = window_title(hwnd);
        if title.trim().is_empty() {
            return None;
        }
        let raw = visible_frame(hwnd)?;
        if raw.width() < 100 || raw.height() < 30 {
            return None;
        }
        if raw.top < vs.top || raw.top >= vs.bottom - 2 {
            return None;
        }
        let rect = Rect {
            left: raw.left.max(vs.left),
            top: raw.top,
            right: raw.right.min(vs.right),
            bottom: raw.bottom,
        };
        if rect.width() < 24 {
            return None;
        }
        Some(WinInfo { hwnd: hwnd.0 as isize, title, class, rect, raw })
    }
}

/// True when the foreground window is a real fullscreen app (game, video, F11).
pub fn is_fullscreen_foreground(pid: u32) -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return false;
        }
        let mut wpid = 0u32;
        GetWindowThreadProcessId(fg, Some(&mut wpid));
        if wpid == pid {
            return false;
        }
        let class = class_name(fg);
        if is_shell_class(&class) {
            return false;
        }
        // Maximized windows are normal desktop citizens, not fullscreen apps.
        if IsZoomed(fg).as_bool() {
            return false;
        }
        let mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        if mon.0.is_null() {
            return false;
        }
        let mut mi = MONITORINFO { cbSize: core::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(mon, &mut mi).as_bool() {
            return false;
        }
        let mut wr = RECT::default();
        if GetWindowRect(fg, &mut wr).is_err() {
            return false;
        }
        let m = mi.rcMonitor;
        wr.left <= m.left + 1 && wr.top <= m.top + 1 && wr.right >= m.right - 1 && wr.bottom >= m.bottom - 1
    }
}

#[allow(dead_code)]
pub fn set_foreground(hwnd: isize) {
    if hwnd == 0 {
        return;
    }
    unsafe {
        let h = HWND(hwnd as *mut core::ffi::c_void);
        if IsWindow(Some(h)).as_bool() {
            let _ = SetForegroundWindow(h);
        }
    }
}

const RUN_KEY: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
const RUN_VALUE: PCWSTR = w!("Snowfall");

pub fn autostart_enabled() -> bool {
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, RUN_KEY, Some(0), KEY_QUERY_VALUE, &mut hkey) != ERROR_SUCCESS {
            return false;
        }
        let mut size = 0u32;
        let ok = RegQueryValueExW(hkey, RUN_VALUE, None, None, None, Some(&mut size)) == ERROR_SUCCESS && size > 2;
        let _ = RegCloseKey(hkey);
        ok
    }
}

pub fn set_autostart(enabled: bool) -> bool {
    unsafe {
        let mut hkey = HKEY::default();
        if RegCreateKeyExW(
            HKEY_CURRENT_USER,
            RUN_KEY,
            None,
            PCWSTR::null(),
            REG_OPTION_NON_VOLATILE,
            KEY_SET_VALUE | KEY_QUERY_VALUE,
            None,
            &mut hkey,
            None,
        ) != ERROR_SUCCESS
        {
            return false;
        }
        let ok = if enabled {
            match std::env::current_exe() {
                Ok(p) => {
                    let val = format!("\"{}\"", p.display());
                    let mut bytes: Vec<u8> = Vec::new();
                    for u in val.encode_utf16().chain(std::iter::once(0)) {
                        bytes.extend_from_slice(&u.to_le_bytes());
                    }
                    RegSetValueExW(hkey, RUN_VALUE, None, REG_SZ, Some(&bytes)) == ERROR_SUCCESS
                }
                Err(_) => false,
            }
        } else {
            let r = RegDeleteValueW(hkey, RUN_VALUE);
            r == ERROR_SUCCESS || r == ERROR_FILE_NOT_FOUND
        };
        let _ = RegCloseKey(hkey);
        ok
    }
}

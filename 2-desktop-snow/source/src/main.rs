#![recursion_limit = "1024"]
#![windows_subsystem = "windows"]

mod advent;
mod debug;
mod draw;
mod gfx;
mod sim;
mod win;

use advent::Surprise;
use draw::Ui;
use gfx::Gfx;
use serde_json::json;
use sim::*;
use std::fs::{self, File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::mpsc::{Receiver, Sender};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use win::Rect;
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::*;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::SystemInformation::GetLocalTime;
use windows::Win32::System::Threading::CreateMutexW;
use windows::Win32::UI::Shell::*;
use windows::Win32::UI::WindowsAndMessaging::*;

const APP_NAME: &str = "Snowfall";
const WM_TRAYICON: u32 = WM_APP + 1;
const CMD_MORE: u32 = 101;
const CMD_LESS: u32 = 102;
const CMD_SURPRISE: u32 = 103;
const CMD_AUTOSTART: u32 = 104;
const CMD_EXIT: u32 = 105;

static PENDING_TRAY: AtomicU32 = AtomicU32::new(0);
static TASKBAR_CREATED_MSG: AtomicU32 = AtomicU32::new(0);
static TRAY_RECREATED: AtomicBool = AtomicBool::new(false);
static LOGGER: Mutex<Option<File>> = Mutex::new(None);

fn log(msg: &str) {
    if let Ok(mut guard) = LOGGER.lock() {
        if let Some(f) = guard.as_mut() {
            let _ = writeln!(f, "[{:?}] {}", SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0), msg);
            let _ = f.flush();
        }
    }
}

fn log_init(dir: &PathBuf) {
    let _ = fs::create_dir_all(dir);
    if let Ok(f) = OpenOptions::new().create(true).append(true).open(dir.join("snowfall.log")) {
        if let Ok(mut guard) = LOGGER.lock() {
            *guard = Some(f);
        }
    }
    std::panic::set_hook(Box::new(|info| {
        log(&format!("PANIC: {}", info));
    }));
}

// ---------------------------------------------------------------------------
// Options, date, config
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Default)]
struct Opts {
    debug_port: Option<u16>,
    day: Option<u32>,
    no_card: bool,
    level: Option<i32>,
    surprise_now: bool,
    data_dir: Option<PathBuf>,
    no_single: bool,
}

fn parse_args() -> Opts {
    let mut o = Opts::default();
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--debug" => {
                if i + 1 < args.len() {
                    o.debug_port = args[i + 1].parse().ok();
                    i += 1;
                }
            }
            "--day" => {
                if i + 1 < args.len() {
                    o.day = args[i + 1].parse().ok();
                    i += 1;
                }
            }
            "--level" => {
                if i + 1 < args.len() {
                    o.level = args[i + 1].parse().ok();
                    i += 1;
                }
            }
            "--no-card" => o.no_card = true,
            "--surprise-now" => o.surprise_now = true,
            "--no-single" => o.no_single = true,
            "--data-dir" => {
                if i + 1 < args.len() {
                    o.data_dir = Some(PathBuf::from(&args[i + 1]));
                    i += 1;
                }
            }
            _ => {}
        }
        i += 1;
    }
    o
}

#[derive(Clone, Debug)]
struct TimeParts {
    year: u16,
    month: u32,
    day: u32,
    day_of_year: u32,
    key: String,
}

impl TimeParts {
    fn now() -> Self {
        let st = unsafe { GetLocalTime() };
        let month = st.wMonth.max(1) as u32;
        let day = st.wDay.max(1) as u32;
        const CUM: [u32; 12] = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
        let leap = (st.wYear % 4 == 0 && st.wYear % 100 != 0) || st.wYear % 400 == 0;
        let mut doy = CUM[(month as usize - 1).min(11)] + day;
        if leap && month > 2 {
            doy += 1;
        }
        Self {
            year: st.wYear,
            month,
            day,
            day_of_year: doy,
            key: format!("{:04}-{:02}-{:02}", st.wYear, month, day),
        }
    }
}

#[derive(Clone, Debug)]
struct Config {
    level: i32,
    last_advent: String,
}

fn resolve_data_dir(opts: &Opts) -> PathBuf {
    if let Some(d) = &opts.data_dir {
        return d.clone();
    }
    if let Ok(d) = std::env::var("SNOWFALL_DATA_DIR") {
        if !d.is_empty() {
            return PathBuf::from(d);
        }
    }
    if let Ok(a) = std::env::var("APPDATA") {
        if !a.is_empty() {
            return PathBuf::from(a).join("Snowfall");
        }
    }
    std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.join("SnowfallData"))).unwrap_or_else(|| PathBuf::from("SnowfallData"))
}

fn load_config(dir: &PathBuf) -> Config {
    let mut cfg = Config { level: DEFAULT_LEVEL, last_advent: String::new() };
    if let Ok(text) = fs::read_to_string(dir.join("settings.cfg")) {
        for line in text.lines() {
            if let Some((k, v)) = line.split_once('=') {
                match k.trim() {
                    "level" => {
                        if let Ok(n) = v.trim().parse::<i32>() {
                            cfg.level = n.clamp(MIN_LEVEL, MAX_LEVEL);
                        }
                    }
                    "last_advent" => cfg.last_advent = v.trim().to_string(),
                    _ => {}
                }
            }
        }
    }
    cfg
}

fn save_config(dir: &PathBuf, cfg: &Config) {
    let _ = fs::create_dir_all(dir);
    let text = format!("level={}\nlast_advent={}\n", cfg.level, cfg.last_advent);
    if fs::write(dir.join("settings.cfg"), text).is_err() {
        log("failed to save settings");
    }
}

fn current_surprise(opts: &Opts, date: &TimeParts) -> Surprise {
    advent::surprise_for(date.month, date.day, date.day_of_year, opts.day)
}

fn eyebrow_for(s: &Surprise, date: &TimeParts, opts: &Opts) -> String {
    if opts.day.is_some() {
        if s.day <= 24 {
            format!("DECEMBER {:02}  ·  DAY {:02} OF 24", s.day, s.day)
        } else {
            format!("DECEMBER {:02}  ·  {}", s.day, s.title.to_uppercase())
        }
    } else if date.month == 12 {
        if date.day <= 24 {
            format!("DECEMBER {:02}  ·  DAY {:02} OF 24", date.day, date.day)
        } else if date.day == 25 {
            "DECEMBER 25  ·  CHRISTMAS DAY".to_string()
        } else if date.day == 31 {
            "DECEMBER 31  ·  NEW YEAR'S EVE".to_string()
        } else {
            format!("DECEMBER {:02}  ·  WINTER WONDER", date.day)
        }
    } else if date.month == 1 && date.day == 1 {
        "JANUARY 01  ·  NEW YEAR'S DAY".to_string()
    } else {
        format!("{} {:02}  ·  WINTER SURPRISE", s.month_label, date.day)
    }
}

// ---------------------------------------------------------------------------
// Tray window plumbing
// ---------------------------------------------------------------------------

unsafe extern "system" fn tray_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    if msg == WM_TRAYICON {
        let mouse_msg = (lp.0 as u32) & 0xFFFF;
        PENDING_TRAY.store(mouse_msg + 1, Ordering::SeqCst);
        return LRESULT(0);
    }
    let tc = TASKBAR_CREATED_MSG.load(Ordering::Relaxed);
    if tc != 0 && msg == tc {
        TRAY_RECREATED.store(true, Ordering::SeqCst);
        return LRESULT(0);
    }
    if msg == WM_DESTROY {
        PostQuitMessage(0);
        return LRESULT(0);
    }
    DefWindowProcW(hwnd, msg, wp, lp)
}

fn load_tray_icon(hinst: HINSTANCE) -> HICON {
    unsafe {
        let cx = GetSystemMetrics(SM_CXSMICON);
        let cy = GetSystemMetrics(SM_CYSMICON);
        if let Ok(h) = LoadImageW(Some(hinst), PCWSTR(1 as *const u16), IMAGE_ICON, cx, cy, LR_DEFAULTCOLOR) {
            return HICON(h.0);
        }
        if let Ok(i) = LoadIconW(Some(hinst), PCWSTR(1 as *const u16)) {
            return i;
        }
        LoadIconW(None, IDI_APPLICATION).unwrap_or_default()
    }
}

fn make_nid(hwnd: HWND, hicon: HICON, tip: &str) -> NOTIFYICONDATAW {
    let mut nid: NOTIFYICONDATAW = unsafe { std::mem::zeroed() };
    nid.cbSize = core::mem::size_of::<NOTIFYICONDATAW>() as u32;
    nid.hWnd = hwnd;
    nid.uID = 1;
    nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
    nid.uCallbackMessage = WM_TRAYICON;
    nid.hIcon = hicon;
    for (dst, src) in nid.szTip.iter_mut().zip(tip.encode_utf16().take(126)) {
        *dst = src;
    }
    nid
}

unsafe fn add_item(menu: HMENU, flags: MENU_ITEM_FLAGS, id: usize, text: &str) {
    let wbuf = win::wide(text);
    let _ = AppendMenuW(menu, flags, id, PCWSTR(wbuf.as_ptr()));
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

struct App {
    opts: Opts,
    data_dir: PathBuf,
    cfg: Config,
    hinst: HINSTANCE,
    vs: Rect,
    gfx: Gfx,
    sim: Sim,
    ui: Ui,
    date: TimeParts,
    tray_hwnd: HWND,
    tray_icon: HICON,
    tray_added: bool,
    paused_fullscreen: bool,
    slow_timer: f32,
    geom_initialized: bool,
    auto_timer: f32,
    date_timer: f32,
    quit: bool,
    frames: u64,
    fps: f32,
    fps_time: f32,
    fps_frames: u32,
    prof_geom: f64,
    prof_step: f64,
    prof_render: f64,
    prof_n: f64,
    cursor_prev: (i32, i32),
    busy_until: f32,
    debug_rx: Option<Receiver<debug::DebugRequest>>,
}

impl App {
    fn new(opts: Opts, data_dir: PathBuf, hinst: HINSTANCE, debug_rx: Option<Receiver<debug::DebugRequest>>) -> Result<Self, String> {
        let mut cfg = load_config(&data_dir);
        if let Some(l) = opts.level {
            cfg.level = l.clamp(MIN_LEVEL, MAX_LEVEL);
        }
        let vs = win::virtual_screen();

        // Hidden tray window.
        let tc = unsafe { RegisterWindowMessageW(w!("TaskbarCreated")) };
        TASKBAR_CREATED_MSG.store(tc, Ordering::SeqCst);
        let wc = WNDCLASSEXW {
            cbSize: core::mem::size_of::<WNDCLASSEXW>() as u32,
            lpfnWndProc: Some(tray_proc),
            hInstance: hinst,
            lpszClassName: w!("SnowfallTrayWnd"),
            ..Default::default()
        };
        unsafe {
            let _ = RegisterClassExW(&wc);
        }
        let tray_hwnd = unsafe {
            CreateWindowExW(
                WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
                w!("SnowfallTrayWnd"),
                w!("Snowfall"),
                WS_OVERLAPPED,
                0,
                0,
                0,
                0,
                None,
                None,
                Some(hinst),
                None,
            )
        }
        .map_err(|e| format!("tray window: {e}"))?;

        let gfx = Gfx::new(vs, hinst).map_err(|e| format!("overlay graphics: {e}"))?;
        let seed = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(0x5EED) ^ ((win::own_pid() as u64) << 17) ^ 0xA5A5_1234_9E37_79B9;
        let sim = Sim::new(vs, cfg.level, seed);
        let date = TimeParts::now();
        let need_auto = opts.surprise_now || (!opts.no_card && cfg.last_advent != date.key);
        let auto_timer = if need_auto {
            if opts.surprise_now { 0.15 } else { 0.8 }
        } else {
            -1.0
        };
        let tray_icon = load_tray_icon(hinst);

        let mut app = Self {
            opts,
            data_dir,
            cfg,
            hinst,
            vs,
            gfx,
            sim,
            ui: Ui::default(),
            date,
            tray_hwnd,
            tray_icon,
            tray_added: false,
            paused_fullscreen: false,
            slow_timer: 10.0,
            geom_initialized: false,
            auto_timer,
            date_timer: 0.0,
            quit: false,
            frames: 0,
            fps: 0.0,
            fps_time: 0.0,
            fps_frames: 0,
            prof_geom: 0.0,
            prof_step: 0.0,
            prof_render: 0.0,
            prof_n: 0.0,
            cursor_prev: win::cursor_pos(),
            busy_until: 0.0,
            debug_rx,
        };
        app.add_tray();
        log(&format!(
            "started pid={} vs={:?} level={} auto_timer={} surprise={}",
            win::own_pid(),
            app.vs,
            app.sim.level,
            app.auto_timer,
            current_surprise(&app.opts, &app.date).title
        ));
        Ok(app)
    }

    fn tray_tip(&self) -> String {
        let s = current_surprise(&self.opts, &self.date);
        format!(
            "{} — {} ({}/10)  ·  {} today",
            APP_NAME, LEVEL_NAMES[self.sim.level as usize], self.sim.level, s.title
        )
    }

    fn add_tray(&mut self) {
        let tip = self.tray_tip();
        let nid = make_nid(self.tray_hwnd, self.tray_icon, &tip);
        let ok = unsafe { Shell_NotifyIconW(NIM_ADD, &nid) }.as_bool();
        if ok {
            self.tray_added = true;
            log("tray icon added");
        } else {
            log("tray icon add failed (explorer busy?)");
        }
    }

    fn update_tray_tip(&mut self) {
        if !self.tray_added {
            return;
        }
        let tip = self.tray_tip();
        let mut nid = make_nid(self.tray_hwnd, self.tray_icon, &tip);
        nid.uFlags = NIF_TIP;
        unsafe {
            let _ = Shell_NotifyIconW(NIM_MODIFY, &nid);
        }
    }

    fn remove_tray(&mut self) {
        if self.tray_added {
            let nid = make_nid(self.tray_hwnd, self.tray_icon, "");
            unsafe {
                let _ = Shell_NotifyIconW(NIM_DELETE, &nid);
            }
            self.tray_added = false;
        }
    }

    // -- actions ------------------------------------------------------------

    fn change_level(&mut self, delta: i32, verb: &str) {
        let old = self.sim.level;
        let new = (old + delta).clamp(MIN_LEVEL, MAX_LEVEL);
        if new == old {
            if delta > 0 {
                self.ui.show_toast("Whiteout (10/10)  ·  as heavy as it gets");
            } else {
                self.ui.show_toast("First flakes (0/10)  ·  as light as it gets");
            }
            return;
        }
        self.sim.set_level(new);
        self.cfg.level = new;
        save_config(&self.data_dir, &self.cfg);
        self.update_tray_tip();
        self.ui.show_toast(format!("{}  ·  {} ({}/10)", verb, LEVEL_NAMES[new as usize], new));
        self.sim.event("level", format!("{} -> {} ({}/10)", verb, LEVEL_NAMES[new as usize], new));
        log(&format!("level {} -> {}", old, new));
    }

    fn more_snow(&mut self) {
        self.change_level(1, "More snow");
    }
    fn less_snow(&mut self) {
        self.change_level(-1, "Less snow");
    }

    fn play_surprise(&mut self, from_user: bool) {
        self.date = TimeParts::now();
        let s = current_surprise(&self.opts, &self.date);
        let eyebrow = eyebrow_for(&s, &self.date, &self.opts);
        self.sim.trigger_fx(s.fx);
        self.ui.show_card(s, eyebrow, 9.0);
        self.auto_timer = -1.0;
        self.cfg.last_advent = self.date.key.clone();
        save_config(&self.data_dir, &self.cfg);
        self.sim.event("surprise", format!("{} ({})", s.title, if from_user { "user" } else { "auto" }));
        log(&format!("surprise: {} ({})", s.title, if from_user { "user" } else { "auto" }));
    }

    fn toggle_autostart(&mut self) {
        let cur = win::autostart_enabled();
        let ok = win::set_autostart(!cur);
        let text = if ok {
            if cur { "Start with Windows  ·  Off" } else { "Start with Windows  ·  On" }
        } else {
            "Start with Windows  ·  could not update"
        };
        self.ui.show_toast(text);
        self.sim.event("autostart", format!("enabled={} ok={}", !cur, ok));
    }

    fn show_tray_menu(&mut self) {
        unsafe {
            let Ok(menu) = CreatePopupMenu() else { return };
            let now_fg = GetForegroundWindow();
            let date = TimeParts::now();
            let sur = current_surprise(&self.opts, &date);
            let month_title = {
                let m = advent::month_label(date.month, date.day);
                let mut c = String::new();
                let mut upper = true;
                for ch in m.chars() {
                    if upper {
                        c.extend(ch.to_uppercase());
                        upper = false;
                    } else {
                        c.extend(ch.to_lowercase());
                    }
                }
                c
            };
            let header = format!("{}  ·  {} {:02}", APP_NAME, month_title, date.day);
            add_item(menu, MF_STRING | MF_GRAYED, 0, &header);
            let intensity = format!("Snow intensity: {} ({}/10)", LEVEL_NAMES[self.sim.level as usize], self.sim.level);
            add_item(menu, MF_STRING | MF_GRAYED, 0, &intensity);
            let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());

            let more_flags = if self.sim.level >= MAX_LEVEL { MF_STRING | MF_GRAYED } else { MF_STRING };
            let less_flags = if self.sim.level <= MIN_LEVEL { MF_STRING | MF_GRAYED } else { MF_STRING };
            add_item(menu, more_flags, CMD_MORE as usize, "More snow");
            add_item(menu, less_flags, CMD_LESS as usize, "Less snow");
            let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());

            let surprise_label = if sur.is_advent {
                format!("Today's December surprise: {}", sur.title)
            } else {
                format!("Today's winter surprise: {}", sur.title)
            };
            add_item(menu, MF_STRING, CMD_SURPRISE as usize, &surprise_label);
            let auto = win::autostart_enabled();
            let auto_flags = if auto { MF_STRING | MF_CHECKED } else { MF_STRING };
            add_item(menu, auto_flags, CMD_AUTOSTART as usize, "Start with Windows");
            let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
            add_item(menu, MF_STRING, CMD_EXIT as usize, "Exit");

            let _ = SetForegroundWindow(self.tray_hwnd);
            let (mx, my) = win::cursor_pos();
            let flags = TRACK_POPUP_MENU_FLAGS(TPM_RIGHTBUTTON.0 | TPM_RETURNCMD.0 | TPM_NONOTIFY.0);
            let cmd = TrackPopupMenuEx(menu, flags.0, mx, my, self.tray_hwnd, None).0 as u32;
            let _ = PostMessageW(Some(self.tray_hwnd), WM_NULL, WPARAM(0), LPARAM(0));
            let _ = DestroyMenu(menu);
            if now_fg != self.tray_hwnd && now_fg != self.gfx.hwnd && !now_fg.0.is_null() {
                let _ = SetForegroundWindow(now_fg);
            }
            log(&format!("tray menu command {}", cmd));
            match cmd {
                CMD_MORE => self.more_snow(),
                CMD_LESS => self.less_snow(),
                CMD_SURPRISE => self.play_surprise(true),
                CMD_AUTOSTART => self.toggle_autostart(),
                CMD_EXIT => self.quit = true,
                _ => {}
            }
        }
    }

    fn handle_pending(&mut self) {
        if TRAY_RECREATED.swap(false, Ordering::SeqCst) {
            self.tray_added = false;
            self.add_tray();
        }
        let p = PENDING_TRAY.swap(0, Ordering::SeqCst);
        if p != 0 {
            let m = p - 1;
            if m == WM_RBUTTONUP || m == WM_CONTEXTMENU {
                self.show_tray_menu();
            } else if m == WM_LBUTTONUP || m == WM_LBUTTONDBLCLK {
                self.play_surprise(true);
            }
        }
    }

    fn rebuild_display(&mut self, vs: Rect) {
        log(&format!("display change -> {:?}", vs));
        match Gfx::new(vs, self.hinst) {
            Ok(g) => {
                self.gfx = g;
                self.vs = vs;
                let level = self.sim.level;
                let seed = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(1) | 1;
                self.sim = Sim::new(vs, level, seed);
                self.geom_initialized = false;
                if self.paused_fullscreen {
                    self.gfx.hide();
                }
            }
            Err(e) => log(&format!("display rebuild failed: {e}")),
        }
    }

    // -- per-frame ----------------------------------------------------------

    fn frame(&mut self, dt: f32) {
        self.frames += 1;
        self.slow_timer += dt;
        self.date_timer += dt;
        if self.date_timer >= 1.0 {
            self.date_timer = 0.0;
            let d = TimeParts::now();
            if d.key != self.date.key {
                log(&format!("date rollover {} -> {}", self.date.key, d.key));
                self.date = d;
                self.update_tray_tip();
                if !self.opts.no_card {
                    self.auto_timer = 0.9;
                }
            }
        }
        if self.slow_timer >= 0.35 {
            self.slow_timer = 0.0;
            let fs = win::is_fullscreen_foreground(win::own_pid());
            if fs != self.paused_fullscreen {
                self.paused_fullscreen = fs;
                if fs {
                    self.gfx.hide();
                } else {
                    self.gfx.show_no_activate();
                }
                self.sim.event("pause", format!("fullscreen={}", fs));
                log(&format!("fullscreen pause -> {}", fs));
            }
            let vs_now = win::virtual_screen();
            if vs_now != self.vs {
                self.rebuild_display(vs_now);
            }
        }
        if self.auto_timer > 0.0 {
            self.auto_timer -= dt;
            if self.auto_timer <= 0.0 {
                self.auto_timer = -1.0;
                self.play_surprise(false);
            }
        }
        if self.paused_fullscreen {
            return;
        }
        self.fps_time += dt;
        self.fps_frames += 1;
        if self.fps_time >= 0.5 {
            self.fps = self.fps_frames as f32 / self.fps_time;
            self.fps_time = 0.0;
            self.fps_frames = 0;
        }

        let tp0 = Instant::now();
        let tabs = win::taskbars(self.vs);
        let wins = win::list_windows(self.vs, win::own_pid());
        let initial = !self.geom_initialized;
        self.geom_initialized = true;
        self.sim.sync_geometry(&tabs, &wins, self.sim.time, initial);
        let tp1 = Instant::now();
        let cursor = win::cursor_pos();
        if cursor != self.cursor_prev {
            self.cursor_prev = cursor;
            self.busy_until = self.sim.time as f32 + 0.8;
        }
        self.sim.step(dt, cursor);
        self.ui.update(dt);
        let tp2 = Instant::now();
        if self.gfx.visible {
            draw::render(&self.gfx, &self.sim, &self.ui);
        }
        let tp3 = Instant::now();
        self.prof_geom += (tp1 - tp0).as_secs_f64() * 1000.0;
        self.prof_step += (tp2 - tp1).as_secs_f64() * 1000.0;
        self.prof_render += (tp3 - tp2).as_secs_f64() * 1000.0;
        self.prof_n += 1.0;
    }

    fn needs_high_fps(&self) -> bool {
        self.sim.time as f32 <= self.busy_until || !self.sim.chunks.is_empty() || self.sim.puffs.len() > 26
    }

    // -- debug snapshot & commands -------------------------------------------

    fn state_json(&self) -> String {
        let vs = self.vs;
        let date = TimeParts::now();
        let sur = current_surprise(&self.opts, &date);
        let rect_j = |r: Rect| json!({"left": r.left, "top": r.top, "right": r.right, "bottom": r.bottom, "width": r.width(), "height": r.height()});
        let roofs: Vec<serde_json::Value> = self
            .sim
            .roofs
            .iter()
            .map(|r| {
                json!({
                    "kind": if r.is_taskbar { "taskbar" } else { "window" },
                    "hwnd": r.hwnd,
                    "title": r.title,
                    "class": r.class,
                    "rect": rect_j(r.rect),
                    "cols": r.ncols(),
                    "max_h": round2(r.max_height()),
                    "avg_h": round2(r.avg_height()),
                    "snow_px": round2(r.heights.iter().sum::<f32>() * CELL),
                    "open_left": r.open_left,
                    "open_right": r.open_right,
                    "heights": r.heights.iter().map(|h| round2(*h)).collect::<Vec<_>>(),
                })
            })
            .collect();
        let events: Vec<serde_json::Value> = self.sim.events.iter().rev().take(30).map(|e| json!({"t": round2(e.t as f32), "kind": e.kind, "detail": e.detail})).collect();
        let exstyle = unsafe { GetWindowLongPtrW(self.gfx.hwnd, GWL_EXSTYLE) as u32 };
        let fg = win::foreground_window();
        let (fg_title, fg_class) = win::window_title_class(fg);
        let j = json!({
            "pid": win::own_pid(),
            "time": round2(self.sim.time as f32),
            "frames": self.frames,
            "fps": round2(self.fps),
            "high_fps": self.needs_high_fps(),
            "prof_ms": {"geom": (self.prof_geom / self.prof_n.max(1.0) * 100.0).round() / 100.0, "step": (self.prof_step / self.prof_n.max(1.0) * 100.0).round() / 100.0, "render": (self.prof_render / self.prof_n.max(1.0) * 100.0).round() / 100.0, "d2d": (self.gfx.stat_draw_ms.get() as f64 * 100.0).round() / 100.0, "ulw": (self.gfx.stat_update_ms.get() as f64 * 100.0).round() / 100.0, "sec_bg": (self.gfx.stat_sections.borrow()[0] as f64 * 100.0).round() / 100.0, "sec_fl0": (self.gfx.stat_sections.borrow()[1] as f64 * 100.0).round() / 100.0, "sec_roofs": (self.gfx.stat_sections.borrow()[2] as f64 * 100.0).round() / 100.0, "sec_fl1": (self.gfx.stat_sections.borrow()[3] as f64 * 100.0).round() / 100.0, "sec_part": (self.gfx.stat_sections.borrow()[4] as f64 * 100.0).round() / 100.0, "sec_fx": (self.gfx.stat_sections.borrow()[5] as f64 * 100.0).round() / 100.0, "sec_ui": (self.gfx.stat_sections.borrow()[6] as f64 * 100.0).round() / 100.0, "frames": self.prof_n},
            "level": self.sim.level,
            "level_name": LEVEL_NAMES[self.sim.level as usize],
            "flakes": self.sim.flakes.len(),
            "target_flakes": self.sim.target_count(),
            "chunks": self.sim.chunks.len(),
            "puffs": self.sim.puffs.len(),
            "wind": round2(self.sim.wind),
            "paused_fullscreen": self.paused_fullscreen,
            "overlay": {
                "hwnd": self.gfx.hwnd.0 as isize,
                "visible": self.gfx.visible,
                "exstyle": format!("0x{:08X}", exstyle),
                "transparent": (exstyle & WS_EX_TRANSPARENT.0) != 0,
                "layered": (exstyle & WS_EX_LAYERED.0) != 0,
                "noactivate": (exstyle & WS_EX_NOACTIVATE.0) != 0,
                "toolwindow": (exstyle & WS_EX_TOOLWINDOW.0) != 0,
                "topmost": (exstyle & WS_EX_TOPMOST.0) != 0,
            },
            "tray_hwnd": self.tray_hwnd.0 as isize,
            "tray_added": self.tray_added,
            "foreground_hwnd": fg,
            "foreground_title": fg_title,
            "foreground_class": fg_class,
            "vs": rect_j(vs),
            "cursor": [round2(self.sim.cursor.0), round2(self.sim.cursor.1)],
            "cursor_actual": [win::cursor_pos().0, win::cursor_pos().1],
            "card": self.ui.card.as_ref().map(|c| json!({"title": c.surprise.title, "eyebrow": c.eyebrow, "age": round2(c.age), "dur": c.dur, "ornament": format!("{:?}", c.surprise.ornament), "is_advent": c.surprise.is_advent})),
            "toast": self.ui.toast.as_ref().map(|t| json!({"text": t.text, "age": round2(t.age), "dur": t.dur})),
            "fx": {
                "on": self.sim.fx_on,
                "age": round2(self.sim.fx_age),
                "env": round2(self.sim.fx_env()),
                "duration": self.sim.fx.duration,
                "aurora": self.sim.fx.aurora, "meteors": self.sim.fx.meteors, "fireflies": self.sim.fx.fireflies,
                "lanterns": self.sim.fx.lanterns, "stars": self.sim.fx.stars, "fairy_lights": self.sim.fx.fairy_lights,
                "santa": self.sim.fx.santa, "fireworks": self.sim.fx.fireworks,
                "tint": format!("{:?}", self.sim.fx.tint), "tint_mix": self.sim.fx.tint_mix,
                "sparkle": self.sim.fx.sparkle, "crystal": self.sim.fx.crystal,
                "big_flakes": self.sim.fx.big_flakes, "flake_scale": round2(self.sim.flake_scale),
            },
            "roofs": roofs,
            "puff_sample": self.sim.puffs.iter().filter(|p| p.kind == PuffKind::Dust).take(8).map(|p| json!([round2(p.x), round2(p.y), round2(p.r), round2(p.age), round2(p.life)])).collect::<Vec<_>>(),
            "counters": {
                "shakes_total": self.sim.shakes_total,
                "closes_total": self.sim.closes_total,
                "plowed_cols_total": self.sim.plowed_cols_total,
                "flakes_landed_total": self.sim.flakes_landed_total,
                "chunks_landed_total": self.sim.chunks_landed_total,
                "chunks_created_total": self.sim.chunks_created_total,
            },
            "events": events,
            "date": {"key": date.key, "month": date.month, "day": date.day, "year": date.year},
            "surprise": {"title": sur.title, "is_advent": sur.is_advent, "day": sur.day, "ornament": format!("{:?}", sur.ornament)},
            "opts": {"day_override": self.opts.day, "no_card": self.opts.no_card, "level_override": self.opts.level},
            "autostart": win::autostart_enabled(),
            "config": {"level": self.cfg.level, "last_advent": self.cfg.last_advent, "data_dir": self.data_dir.display().to_string()},
        });
        j.to_string()
    }

    fn handle_debug_cmd(&mut self, cmd: &str, resp: Sender<String>) {
        let parts: Vec<&str> = cmd.split_whitespace().collect();
        if parts.is_empty() {
            let _ = resp.send("ERR empty".into());
            return;
        }
        match parts[0].to_ascii_uppercase().as_str() {
            "PING" => {
                let _ = resp.send("PONG".into());
            }
            "STATE" => {
                let _ = resp.send(self.state_json());
            }
            "MORE" => {
                self.more_snow();
                let _ = resp.send(format!("OK level={} name={} flakes={}", self.sim.level, LEVEL_NAMES[self.sim.level as usize], self.sim.flakes.len()));
            }
            "LESS" => {
                self.less_snow();
                let _ = resp.send(format!("OK level={} name={} flakes={}", self.sim.level, LEVEL_NAMES[self.sim.level as usize], self.sim.flakes.len()));
            }
            "LEVEL" => {
                if let Some(n) = parts.get(1).and_then(|s| s.parse::<i32>().ok()) {
                    let old = self.sim.level;
                    let new = n.clamp(MIN_LEVEL, MAX_LEVEL);
                    if new != old {
                        self.change_level(new - old, "Snow level");
                    }
                    let _ = resp.send(format!("OK level={} name={}", self.sim.level, LEVEL_NAMES[self.sim.level as usize]));
                } else {
                    let _ = resp.send("ERR usage: LEVEL n".into());
                }
            }
            "SURPRISE" => {
                self.play_surprise(true);
                let s = current_surprise(&self.opts, &self.date);
                let _ = resp.send(format!("OK title={} fx_on={} card={}", s.title, self.sim.fx_on, self.ui.card_visible()));
            }
            "MENU" => {
                let mut pos = win::cursor_pos();
                if parts.len() >= 3 {
                    if let (Ok(x), Ok(y)) = (parts[1].parse::<i32>(), parts[2].parse::<i32>()) {
                        unsafe {
                            let _ = SetCursorPos(x, y);
                        }
                        pos = (x, y);
                    }
                }
                unsafe {
                    let _ = PostMessageW(Some(self.tray_hwnd), WM_TRAYICON, WPARAM(1), LPARAM(WM_RBUTTONUP as isize));
                }
                log(&format!("debug MENU at {:?}", pos));
                let _ = resp.send(format!("OK posted at {},{}", pos.0, pos.1));
            }
            "TRAYCLICK" => {
                unsafe {
                    let _ = PostMessageW(Some(self.tray_hwnd), WM_TRAYICON, WPARAM(1), LPARAM(WM_LBUTTONUP as isize));
                }
                let _ = resp.send("OK posted".into());
            }
            "AUTOSTART" => {
                match parts.get(1).map(|s| s.to_ascii_lowercase()).as_deref() {
                    Some("ON") => {
                        let ok = win::set_autostart(true);
                        let _ = resp.send(format!("OK autostart={}", ok && win::autostart_enabled()));
                    }
                    Some("OFF") => {
                        let ok = win::set_autostart(false);
                        let _ = resp.send(format!("OK autostart={}", !ok || win::autostart_enabled()));
                    }
                    _ => {
                        self.toggle_autostart();
                        let _ = resp.send(format!("OK autostart={}", win::autostart_enabled()));
                    }
                }
            }
            "QUIT" => {
                let _ = resp.send("OK bye".into());
                self.quit = true;
            }
            _ => {
                let _ = resp.send(format!("ERR unknown command: {}", parts[0]));
            }
        }
    }

    fn shutdown(&mut self) {
        save_config(&self.data_dir, &self.cfg);
        self.remove_tray();
        log("shutdown");
    }
}

fn round2(v: f32) -> f64 {
    ((v * 100.0).round() / 100.0) as f64
}

fn main() {
    win::set_dpi_awareness();
    let opts = parse_args();
    let data_dir = resolve_data_dir(&opts);
    if std::env::var("SNOWFALL_LOG").is_ok() {
        log_init(&data_dir);
    }

    let _mutex = if !opts.no_single {
        unsafe {
            match CreateMutexW(None, true, w!("Local\\SnowfallDecemberEdition")) {
                Ok(h) => {
                    if GetLastError() == ERROR_ALREADY_EXISTS {
                        log("another instance is already running");
                        return;
                    }
                    Some(h)
                }
                Err(_) => None,
            }
        }
    } else {
        None
    };

    let hinst: HINSTANCE = match unsafe { GetModuleHandleW(None) } {
        Ok(h) => h.into(),
        Err(_) => return,
    };
    log(&format!("Snowfall starting; data_dir={:?}", data_dir));

    let debug_rx = opts.debug_port.and_then(debug::start_debug_server);
    if let Some(p) = opts.debug_port {
        log(&format!("debug server on 127.0.0.1:{} active={}", p, debug_rx.is_some()));
    }

    let mut app = match App::new(opts.clone(), data_dir, hinst, debug_rx) {
        Ok(a) => a,
        Err(e) => {
            log(&format!("startup failed: {e}"));
            return;
        }
    };

    let mut msg = MSG::default();
    let mut last = Instant::now();
    let mut next_frame = Instant::now();
    let frame = Duration::from_secs_f64(1.0 / 60.0);

    while !app.quit {
        unsafe {
            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                if msg.message == WM_QUIT {
                    app.quit = true;
                    break;
                }
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }
        if app.quit {
            break;
        }
        app.handle_pending();
        if app.quit {
            break;
        }
        // Debug socket requests.
        loop {
            let req = app.debug_rx.as_ref().and_then(|rx| rx.try_recv().ok());
            match req {
                Some((cmd, resp)) => app.handle_debug_cmd(&cmd, resp),
                None => break,
            }
        }
        if app.quit {
            break;
        }
        let now = Instant::now();
        let dt = (now - last).as_secs_f32().clamp(0.0, 0.05);
        last = now;
        app.frame(dt);

        // 60 fps while something is moving quickly (cursor, avalanche, surprise);
        // a calm 30 fps drift otherwise keeps the desktop light.
        let step_dur = if app.needs_high_fps() { frame } else { Duration::from_secs_f64(1.0 / 30.0) };
        next_frame += step_dur;
        let now2 = Instant::now();
        if next_frame > now2 {
            std::thread::sleep(next_frame - now2);
        } else if (now2 - next_frame) > Duration::from_millis(150) {
            next_frame = now2;
        }
    }
    app.shutdown();
}

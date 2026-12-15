//! Snow simulation: roofs (window tops + taskbars), drifts, flakes, avalanches,
//! cursor plowing, powder, effects.

use crate::advent::{Fx, Tint};
use crate::win::{Rect, WinInfo};
use std::collections::{HashMap, VecDeque};

pub const CELL: f32 = 4.0;
pub const MIN_LEVEL: i32 = 0;
pub const MAX_LEVEL: i32 = 10;
pub const DEFAULT_LEVEL: i32 = 5;

pub const LEVEL_NAMES: [&str; 11] = [
    "First flakes",
    "Light dusting",
    "Gentle flurries",
    "Flurries",
    "Soft snowfall",
    "Steady snowfall",
    "Heavy snow",
    "Thick snow",
    "Snowstorm",
    "Blizzard",
    "Whiteout",
];
pub const LEVEL_COUNTS: [usize; 11] = [45, 70, 95, 125, 155, 190, 230, 275, 330, 400, 480];
pub const LEVEL_DEPTH: [f32; 11] = [8.0, 10.0, 12.0, 14.0, 17.0, 20.0, 24.0, 28.0, 32.0, 37.0, 42.0];
pub const LEVEL_DEPOSIT: [f32; 11] = [0.20, 0.28, 0.38, 0.50, 0.64, 0.80, 0.98, 1.18, 1.40, 1.65, 1.95];

/// Local equilibrium depth of a drift: catch texture shapes the dunes so even
/// a saturated roof keeps rolling peaks and shallow valleys instead of a flat slab.
#[inline]
pub fn soft_limit(cap: f32, catch: f32) -> f32 {
    let k = ((catch - 0.66) / 0.68).clamp(0.0, 1.0);
    cap * (0.30 + 0.70 * k.powf(1.15))
}
pub const LEVEL_WIND: [f32; 11] = [3.0, 5.0, 7.0, 9.0, 11.0, 14.0, 17.0, 20.0, 24.0, 28.0, 32.0];
pub const LEVEL_GUST: [f32; 11] = [8.0, 11.0, 14.0, 17.0, 21.0, 26.0, 32.0, 38.0, 46.0, 55.0, 64.0];

pub const PACK_TIME: f32 = 2.7;
const REPOSE: f32 = 3.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum RoofKey {
    Window(isize),
    Taskbar(isize),
}

#[derive(Clone, Copy, Debug)]
pub struct Rng {
    pub state: u64,
}
impl Rng {
    pub fn new(seed: u64) -> Self {
        Self { state: if seed == 0 { 0x9E3779B97F4A7C15 } else { seed } }
    }
    #[inline]
    pub fn next_u32(&mut self) -> u32 {
        let mut x = self.state;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.state = x;
        (x.wrapping_mul(0x2545F4914F6CDD1D) >> 32) as u32
    }
    #[inline]
    pub fn f32(&mut self) -> f32 {
        (self.next_u32() >> 8) as f32 / 16777216.0
    }
    #[inline]
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.f32()
    }
}

#[derive(Clone, Debug)]
pub struct Sparkle {
    pub x_off: f32,
    pub age: f32,
    pub life: f32,
    pub phase: f32,
    pub gold: bool,
}

#[derive(Clone, Debug)]
pub struct ShakeTracker {
    pub last_left: i32,
    pub last_dir: i32,
    pub swing: f32,
    pub reversals: VecDeque<(f64, f32)>,
    pub cooldown_until: f64,
}

impl ShakeTracker {
    pub fn new(left: i32) -> Self {
        Self { last_left: left, last_dir: 0, swing: 0.0, reversals: VecDeque::new(), cooldown_until: 0.0 }
    }
    pub fn reset(&mut self, left: i32) {
        self.last_left = left;
        self.last_dir = 0;
        self.swing = 0.0;
        self.reversals.clear();
    }
    /// Feed a new window left coordinate. Returns true on a detected shake.
    pub fn feed(&mut self, left: i32, now: f64) -> bool {
        let dx = left - self.last_left;
        self.last_left = left;
        if dx == 0 {
            return false;
        }
        let dir = dx.signum();
        let ad = dx.abs() as f32;
        if self.last_dir == 0 {
            self.last_dir = dir;
            self.swing = ad;
        } else if dir == self.last_dir {
            self.swing += ad;
        } else {
            if self.swing >= 11.0 {
                self.reversals.push_back((now, self.swing));
            }
            self.last_dir = dir;
            self.swing = ad;
        }
        while let Some(&(t, _)) = self.reversals.front() {
            if now - t > 0.72 {
                self.reversals.pop_front();
            } else {
                break;
            }
        }
        if now >= self.cooldown_until && self.reversals.len() >= 3 {
            let total: f32 = self.reversals.iter().map(|x| x.1).sum::<f32>() + self.swing;
            if total >= 72.0 {
                self.reversals.clear();
                self.swing = 0.0;
                self.last_dir = 0;
                self.cooldown_until = now + 0.7;
                return true;
            }
        }
        false
    }
}

pub struct Roof {
    pub key: RoofKey,
    pub hwnd: isize,
    pub is_taskbar: bool,
    pub title: String,
    pub class: String,
    pub rect: Rect,
    pub open_left: bool,
    pub open_right: bool,
    pub heights: Vec<f32>,
    pub packed: Vec<f32>,
    pub catch: Vec<f32>,
    pub caps: Vec<f32>,
    pub sparkles: Vec<Sparkle>,
    pub shake: ShakeTracker,
    pub seed: u32,
    pub age: f32,
    pub ever_exposed: bool,
}

impl Roof {
    pub fn ncols(&self) -> usize {
        self.heights.len()
    }
    #[allow(dead_code)]
    pub fn col_at(&self, x: f32) -> Option<usize> {
        let i = ((x - self.rect.left as f32) / CELL).floor();
        if i < 0.0 {
            return None;
        }
        let i = i as usize;
        if i < self.heights.len() {
            Some(i)
        } else {
            None
        }
    }
    /// Smoothly sampled snow height at world x (0 outside the roof).
    pub fn height_at(&self, x: f32) -> f32 {
        let n = self.heights.len();
        if n == 0 || x < self.rect.left as f32 || x >= self.rect.right as f32 {
            return 0.0;
        }
        let fx = (x - self.rect.left as f32) / CELL - 0.5;
        let i0 = fx.floor() as isize;
        let t = fx - i0 as f32;
        let a = if i0 >= 0 && (i0 as usize) < n { self.heights[i0 as usize] } else { 0.0 };
        let b = if i0 + 1 >= 0 && ((i0 + 1) as usize) < n { self.heights[(i0 + 1) as usize] } else { 0.0 };
        a + (b - a) * t.clamp(0.0, 1.0)
    }
    pub fn max_height(&self) -> f32 {
        self.heights.iter().cloned().fold(0.0f32, f32::max)
    }
    pub fn avg_height(&self) -> f32 {
        if self.heights.is_empty() {
            0.0
        } else {
            self.heights.iter().sum::<f32>() / self.heights.len() as f32
        }
    }

    fn update_snow(&mut self, dt: f32, now: f64, deposit: f32, sparkle_rate: f32, gold_chance: f32, rng: &mut Rng) {
        let t = now as f32;
        let n = self.heights.len();
        if n == 0 {
            return;
        }
        // Fresh snowfall settles softly, slowing as the drift nears its capacity.
        for j in 0..n {
            let cap = self.caps[j];
            if cap > 0.25 && t >= self.packed[j] {
                let h = self.heights[j];
                let lim = soft_limit(cap, self.catch[j]).max(0.25);
                let ratio = (h / lim).clamp(0.0, 1.0);
                let gain = deposit * self.catch[j] * dt * (1.0 - ratio.powi(3)).max(0.0);
                self.heights[j] = (h + gain).min(cap);
            }
        }
        // Angle-of-repose relaxation (two staggered passes for smooth dunes).
        let k = 1.0 - (-dt * 4.8f32).exp();
        for pass in 0..2 {
            let mut j = pass;
            while j + 1 < n {
                let a = self.heights[j];
                let b = self.heights[j + 1];
                let diff = a - b;
                if diff > REPOSE {
                    let mut m = (diff - REPOSE) * k;
                    if t < self.packed[j + 1] {
                        m = 0.0;
                    }
                    let room = (self.caps[j + 1] - b).max(0.0);
                    m = m.min(room).min(a);
                    if m > 0.0 {
                        self.heights[j] -= m;
                        self.heights[j + 1] += m;
                    }
                } else if -diff > REPOSE {
                    let mut m = (-diff - REPOSE) * k;
                    if t < self.packed[j] {
                        m = 0.0;
                    }
                    let room = (self.caps[j] - a).max(0.0);
                    m = m.min(room).min(b);
                    if m > 0.0 {
                        self.heights[j + 1] -= m;
                        self.heights[j] += m;
                    }
                }
                j += 2;
            }
        }
        // At a real window edge the slope simply lets snow slip off.
        let ke = k * 1.15;
        if self.open_left && self.heights[0] > REPOSE && t >= self.packed[0] {
            let m = ((self.heights[0] - REPOSE) * ke).min(self.heights[0]);
            self.heights[0] -= m;
        }
        if self.open_right {
            let j = n - 1;
            if self.heights[j] > REPOSE && t >= self.packed[j] {
                let m = ((self.heights[j] - REPOSE) * ke).min(self.heights[j]);
                self.heights[j] -= m;
            }
        }
        // Twinkling glints living on the snow surface.
        for s in &mut self.sparkles {
            s.age += dt;
        }
        let w = self.rect.width() as f32;
        self.sparkles.retain(|s| s.age < s.life && s.x_off >= 0.0 && s.x_off < w && ((s.x_off / CELL) as usize) < n);
        let max_sparkles = ((w / 190.0) as usize + 2).min(24);
        if self.sparkles.len() < max_sparkles && rng.f32() < dt * (w / 320.0) * sparkle_rate {
            let col = (rng.f32() * n as f32) as usize;
            if self.heights[col.min(n - 1)] > 1.4 {
                self.sparkles.push(Sparkle {
                    x_off: col as f32 * CELL + rng.range(0.0, CELL),
                    age: 0.0,
                    life: rng.range(0.7, 1.9),
                    phase: rng.range(0.0, 6.283),
                    gold: rng.f32() < gold_chance,
                });
            }
        }
    }

    fn relax(&mut self, passes: usize) {
        let n = self.heights.len();
        for pass in 0..passes {
            let mut j = pass % 2;
            while j + 1 < n {
                let a = self.heights[j];
                let b = self.heights[j + 1];
                let diff = a - b;
                if diff > REPOSE {
                    let m = (diff - REPOSE) * 0.075;
                    self.heights[j] -= m;
                    self.heights[j + 1] += m;
                } else if -diff > REPOSE {
                    let m = (-diff - REPOSE) * 0.075;
                    self.heights[j + 1] -= m;
                    self.heights[j] += m;
                }
                j += 2;
            }
        }
    }

    fn prefill_taskbar(&mut self, max_depth: f32, rng: &mut Rng) {
        let p1 = rng.range(0.0, 6.28);
        let p2 = rng.range(0.0, 6.28);
        let p3 = rng.range(0.0, 6.28);
        let left = self.rect.left as f32;
        let n = self.heights.len();
        for j in 0..n {
            let x = left + (j as f32 + 0.5) * CELL;
            let dune = 0.5 + 0.28 * (x * 0.0058 + p1).sin() + 0.19 * (x * 0.0163 + p2).sin() + 0.11 * (x * 0.041 + p3).sin();
            let env = 0.42 + 0.34 * dune.clamp(0.0, 1.0);
            let micro = 0.95 + rng.range(-0.06, 0.06);
            let lim = soft_limit(max_depth, self.catch[j]);
            self.heights[j] = (lim * env * micro).clamp(0.8, max_depth * 0.82);
        }
        self.relax(24);
    }

    fn prefill_window(&mut self, max_depth: f32, rng: &mut Rng) {
        let p1 = rng.range(0.0, 6.28);
        let p2 = rng.range(0.0, 6.28);
        let left = self.rect.left as f32;
        let n = self.heights.len();
        let width = self.rect.width() as f32;
        for j in 0..n {
            let x = left + (j as f32 + 0.5) * CELL;
            let wave = 0.55 + 0.30 * (x * 0.012 + p1).sin() + 0.15 * (x * 0.036 + p2).sin();
            let mut taper = 1.0f32;
            if self.open_left {
                taper = taper.min((j as f32 * CELL / 16.0).clamp(0.2, 1.0));
            }
            if self.open_right {
                taper = taper.min((((n - 1 - j) as f32) * CELL / 16.0).clamp(0.2, 1.0));
            }
            let _ = width;
            let lim = soft_limit(max_depth, self.catch[j]);
            let h = lim * (0.14 + 0.30 * wave.clamp(0.0, 1.0)) * taper + 0.35;
            self.heights[j] = h.clamp(0.4, max_depth * 0.30);
        }
        self.relax(16);
    }
}

#[inline]
pub fn layer_base_r(layer: u8, rng: &mut Rng) -> f32 {
    match layer {
        0 => rng.range(0.65, 1.25),
        1 => rng.range(1.4, 2.5),
        _ => rng.range(2.8, 4.8),
    }
}

#[derive(Clone, Debug)]
pub struct Flake {
    pub layer: u8,
    pub x: f32,
    pub y: f32,
    pub r: f32,
    pub vy: f32,
    pub alpha: f32,
    pub kind: u8, // 0 dot, 2 crystal
    pub phase: f32,
    pub sway_amp: f32,
    pub sway_freq: f32,
    pub wind_factor: f32,
    pub rot: f32,
    pub vrot: f32,
    pub variant: u8,
}

#[derive(Clone, Debug)]
pub struct Chunk {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub w: f32,
    pub h: f32,
    pub rot: f32,
    pub vr: f32,
    pub age: f32,
    pub emit_timer: f32,
    pub seed: u32,
    pub dead: bool,
    pub ignore_hwnd: isize,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PuffKind {
    Powder,
    Glint,
    Dust,
}

#[derive(Clone, Debug)]
pub struct Puff {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub r: f32,
    pub age: f32,
    pub life: f32,
    pub kind: PuffKind,
    pub color: [f32; 3],
    pub seed: u32,
}

#[derive(Clone, Debug)]
pub struct Meteor {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub age: f32,
    pub life: f32,
    pub len: f32,
    pub hue: u8,
}

#[derive(Clone, Debug)]
pub struct FwPart {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub age: f32,
    pub life: f32,
    pub color: [f32; 3],
    pub size: f32,
}

#[derive(Clone, Debug)]
pub struct Event {
    pub t: f64,
    pub kind: String,
    pub detail: String,
}

pub fn catch_noise(seed: u32, world_x: f32) -> f32 {
    let s = seed as f32;
    let p1 = (s * 0.00073).fract() * 6.283;
    let p2 = (s * 0.00037).fract() * 6.283;
    let p3 = (s * 0.00091).fract() * 6.283;
    let v = 0.5 + 0.27 * (world_x * 0.0121 + p1).sin() + 0.16 * (world_x * 0.0337 + p2).sin() + 0.09 * (world_x * 0.081 + p3).sin();
    (0.68 + 0.64 * v.clamp(0.0, 1.0)).clamp(0.66, 1.34)
}

pub struct Sim {
    pub vs: Rect,
    pub time: f64,
    pub rng: Rng,
    pub level: i32,
    pub wind: f32,
    pub flakes: Vec<Flake>,
    pub roofs: Vec<Roof>,
    pub chunks: Vec<Chunk>,
    pub puffs: Vec<Puff>,
    pub cursor: (f32, f32),
    pub prev_cursor: (f32, f32),
    pub cursor_ready: bool,
    pub wake_accum: f32,
    pub trails: VecDeque<(f32, f32, f32)>, // x, y, age

    pub fx: Fx,
    pub fx_on: bool,
    pub fx_age: f32,
    pub flake_scale: f32,
    pub meteors: Vec<Meteor>,
    pub meteor_timer: f32,
    pub fw_parts: Vec<FwPart>,
    pub firework_timer: f32,

    pub events: VecDeque<Event>,
    pub shakes_total: u32,
    pub closes_total: u32,
    pub plowed_cols_total: u32,
    pub flakes_landed_total: u32,
    pub chunks_landed_total: u32,
    pub chunks_created_total: u32,
}

impl Sim {
    pub fn new(vs: Rect, level: i32, seed: u64) -> Self {
        let level = level.clamp(MIN_LEVEL, MAX_LEVEL);
        let mut sim = Self {
            vs,
            time: 0.0,
            rng: Rng::new(seed),
            level,
            wind: 0.0,
            flakes: Vec::new(),
            roofs: Vec::new(),
            chunks: Vec::new(),
            puffs: Vec::new(),
            cursor: (0.0, 0.0),
            prev_cursor: (0.0, 0.0),
            cursor_ready: false,
            wake_accum: 0.0,
            trails: VecDeque::new(),
            fx: Fx::default(),
            fx_on: false,
            fx_age: 0.0,
            flake_scale: 1.0,
            meteors: Vec::new(),
            meteor_timer: 0.0,
            fw_parts: Vec::new(),
            firework_timer: 0.0,
            events: VecDeque::new(),
            shakes_total: 0,
            closes_total: 0,
            plowed_cols_total: 0,
            flakes_landed_total: 0,
            chunks_landed_total: 0,
            chunks_created_total: 0,
        };
        sim.fill_flakes_to_target(true);
        sim
    }

    pub fn event(&mut self, kind: &str, detail: impl Into<String>) {
        self.events.push_back(Event { t: self.time, kind: kind.to_string(), detail: detail.into() });
        while self.events.len() > 60 {
            self.events.pop_front();
        }
    }

    pub fn set_level(&mut self, level: i32) {
        let level = level.clamp(MIN_LEVEL, MAX_LEVEL);
        if level == self.level {
            return;
        }
        let grew = level > self.level;
        self.level = level;
        self.fill_flakes_to_target(grew);
    }

    fn make_flake(&mut self, layer: u8, anywhere: bool) -> Flake {
        let vs = self.vs;
        let fx = self.fx;
        let x = vs.left as f32 + self.rng.range(0.0, vs.width() as f32);
        let y = if anywhere {
            vs.top as f32 + self.rng.range(0.0, vs.height() as f32)
        } else {
            vs.top as f32 - self.rng.range(8.0, 110.0)
        };
        let mut f = Flake {
            layer,
            x,
            y,
            r: 1.0,
            vy: 50.0,
            alpha: 0.8,
            kind: 0,
            phase: self.rng.range(0.0, 6.283),
            sway_amp: self.rng.range(8.0, 26.0),
            sway_freq: self.rng.range(0.55, 1.55),
            wind_factor: self.rng.range(0.55, 1.08),
            rot: self.rng.range(0.0, 6.283),
            vrot: self.rng.range(-0.8, 0.8),
            variant: (self.rng.next_u32() % 4) as u8,
        };
        self.randomize_flake(&mut f, fx, 0.025);
        f
    }

    fn randomize_flake(&mut self, f: &mut Flake, fx: Fx, base_crystal: f32) {
        let layer = f.layer;
        let is_crystal = layer >= 1 && self.rng.f32() < base_crystal.max(fx.crystal);
        if is_crystal {
            f.kind = 2;
            f.r = if layer == 2 { self.rng.range(3.0, 4.8) } else { self.rng.range(2.2, 3.5) };
            f.vy = match layer {
                0 => self.rng.range(22.0, 38.0),
                1 => self.rng.range(34.0, 55.0),
                _ => self.rng.range(52.0, 80.0),
            };
            f.alpha = self.rng.range(0.72, 0.92);
            f.vrot = self.rng.range(-0.9, 0.9);
        } else {
            f.kind = 0;
            match layer {
                0 => {
                    f.r = self.rng.range(0.65, 1.25);
                    f.vy = self.rng.range(22.0, 42.0);
                    f.alpha = self.rng.range(0.34, 0.58);
                }
                1 => {
                    f.r = self.rng.range(1.4, 2.5);
                    f.vy = self.rng.range(38.0, 68.0);
                    f.alpha = self.rng.range(0.64, 0.85);
                }
                _ => {
                    f.r = self.rng.range(2.8, 4.8);
                    f.vy = self.rng.range(60.0, 105.0);
                    f.alpha = self.rng.range(0.84, 0.97);
                }
            }
        }
        f.phase = self.rng.range(0.0, 6.283);
        f.sway_amp = self.rng.range(8.0, 26.0);
        f.sway_freq = self.rng.range(0.55, 1.55);
        f.wind_factor = self.rng.range(0.55, 1.08);
        f.variant = (self.rng.next_u32() % 4) as u8;
    }

    pub fn target_count(&self) -> usize {
        let area = (self.vs.width() as f32 * self.vs.height() as f32) / (1920.0 * 1080.0);
        let factor = area.clamp(0.55, 2.0);
        ((LEVEL_COUNTS[self.level.clamp(MIN_LEVEL, MAX_LEVEL) as usize] as f32) * factor).round() as usize
    }

    fn fill_flakes_to_target(&mut self, anywhere: bool) {
        let target = self.target_count();
        while self.flakes.len() < target {
            let i = self.flakes.len();
            let layer = match i % 10 {
                0..=3 => 0,
                4..=7 => 1,
                _ => 2,
            };
            let f = self.make_flake(layer, anywhere);
            self.flakes.push(f);
        }
        if self.flakes.len() > target {
            self.flakes.truncate(target);
        }
    }

    fn respawn_flake_top(&mut self, idx: usize, rng: &mut Rng) {
        let vs = self.vs;
        let fx = self.fx;
        let f = &mut self.flakes[idx];
        f.x = vs.left as f32 + rng.range(-0.04, 1.04) * vs.width() as f32;
        f.y = vs.top as f32 - rng.range(6.0, 90.0);
        let layer = f.layer;
        let is_crystal = layer >= 1 && rng.f32() < fx.crystal;
        if is_crystal {
            f.kind = 2;
            f.r = if layer == 2 { rng.range(3.0, 4.8) } else { rng.range(2.2, 3.5) };
            f.vy = match layer {
                0 => rng.range(22.0, 38.0),
                1 => rng.range(34.0, 55.0),
                _ => rng.range(52.0, 80.0),
            };
            f.alpha = rng.range(0.72, 0.92);
            f.vrot = rng.range(-0.9, 0.9);
        } else {
            f.kind = 0;
            match layer {
                0 => {
                    f.r = rng.range(0.65, 1.25);
                    f.vy = rng.range(22.0, 42.0);
                    f.alpha = rng.range(0.34, 0.58);
                }
                1 => {
                    f.r = rng.range(1.4, 2.5);
                    f.vy = rng.range(38.0, 68.0);
                    f.alpha = rng.range(0.64, 0.85);
                }
                _ => {
                    f.r = rng.range(2.8, 4.8);
                    f.vy = rng.range(60.0, 105.0);
                    f.alpha = rng.range(0.84, 0.97);
                }
            }
        }
        f.phase = rng.range(0.0, 6.283);
        f.sway_amp = rng.range(8.0, 26.0);
        f.sway_freq = rng.range(0.55, 1.55);
        f.wind_factor = rng.range(0.55, 1.08);
        f.variant = (rng.next_u32() % 4) as u8;
        f.rot = rng.range(0.0, 6.283);
    }

    // ---------------------------------------------------------------------
    // Geometry: windows + taskbars become roofs.
    // ---------------------------------------------------------------------

    fn new_roof(&mut self, key: RoofKey, hwnd: isize, is_taskbar: bool, title: String, class: String, rect: Rect, open_left: bool, open_right: bool) -> Roof {
        let n = ((rect.width() as f32) / CELL).ceil().max(1.0) as usize;
        let seed = self.rng.next_u32() | 1;
        let catch = (0..n)
            .map(|i| catch_noise(seed, rect.left as f32 + (i as f32 + 0.5) * CELL))
            .collect();
        Roof {
            key,
            hwnd,
            is_taskbar,
            title,
            class,
            rect,
            open_left,
            open_right,
            heights: vec![0.0; n],
            packed: vec![0.0; n],
            catch,
            caps: vec![0.0; n],
            sparkles: Vec::new(),
            shake: ShakeTracker::new(rect.left),
            seed,
            age: 0.0,
            ever_exposed: false,
        }
    }

    /// Reconcile roofs with the live desktop. `initial` prefills existing surfaces.
    pub fn sync_geometry(&mut self, taskbars: &[(isize, Rect)], windows: &[WinInfo], now: f64, initial: bool) {
        struct Desired {
            key: RoofKey,
            hwnd: isize,
            is_taskbar: bool,
            title: String,
            class: String,
            rect: Rect,
            open_left: bool,
            open_right: bool,
        }
        let vs = self.vs;
        let mut desired: Vec<Desired> = Vec::new();
        for (h, r) in taskbars {
            desired.push(Desired {
                key: RoofKey::Taskbar(*h),
                hwnd: *h,
                is_taskbar: true,
                title: "Taskbar".into(),
                class: "Shell_TrayWnd".into(),
                rect: *r,
                open_left: r.left > vs.left,
                open_right: r.right < vs.right,
            });
        }
        for w in windows {
            desired.push(Desired {
                key: RoofKey::Window(w.hwnd),
                hwnd: w.hwnd,
                is_taskbar: false,
                title: w.title.clone(),
                class: w.class.clone(),
                rect: w.rect,
                open_left: w.raw.left >= vs.left,
                open_right: w.raw.right <= vs.right,
            });
        }
        let wanted: Vec<RoofKey> = desired.iter().map(|d| d.key).collect();
        let mut rng = self.rng;
        let mut puffs = std::mem::take(&mut self.puffs);
        let mut new_chunks: Vec<Chunk> = Vec::new();

        // 1. Closed / hidden windows: their snow drops.
        let mut i = 0;
        while i < self.roofs.len() {
            if !wanted.contains(&self.roofs[i].key) {
                let r = self.roofs.remove(i);
                let snow: f32 = r.heights.iter().sum::<f32>() * CELL;
                let cols = r.heights.iter().filter(|&&h| h > 0.5).count();
                if !r.is_taskbar {
                    self.closes_total += 1;
                    self.event("close", format!("{} | snow={:.0}px cols={}", r.title, snow, cols));
                }
                chunks_from_excess(&mut rng, r.rect.top as f32, r.rect.left as f32, &vec![0.0; r.heights.len()], &r.heights, &mut new_chunks, 0.0, r.hwnd);
            } else {
                i += 1;
            }
        }

        // 2. Existing roofs: move / resize.
        let mut avalanche: Vec<RoofKey> = Vec::new();
        for d in &desired {
            if let Some(r) = self.roofs.iter_mut().find(|r| r.key == d.key) {
                let old = r.rect;
                let width_changed = d.rect.width() != old.width();
                if width_changed {
                    remap_roof(r, d.rect, d.open_left, d.open_right, &mut rng, &mut new_chunks);
                    r.shake.reset(d.rect.left);
                } else if old != d.rect && !d.is_taskbar {
                    // Same width, new position: the drift rides along. Feed motion to
                    // the shake detector only for horizontal movement.
                    if d.rect.left != old.left {
                        if r.shake.feed(d.rect.left, now) {
                            avalanche.push(d.key);
                        }
                    }
                }
                r.rect = d.rect;
                r.open_left = d.open_left;
                r.open_right = d.open_right;
                r.title = d.title.clone();
                r.class = d.class.clone();
            }
        }

        // 3. New roofs start bare (except at startup, where surfaces get a head start).
        let mut fresh: Vec<Roof> = Vec::new();
        for d in &desired {
            if !self.roofs.iter().any(|r| r.key == d.key) {
                let r = self.new_roof(d.key, d.hwnd, d.is_taskbar, d.title.clone(), d.class.clone(), d.rect, d.open_left, d.open_right);
                if !initial && !d.is_taskbar {
                    self.event("open", format!("{} [{}x{}]", d.title, d.rect.width(), d.rect.height()));
                }
                fresh.push(r);
            }
        }
        self.roofs.extend(fresh);

        // 4. Order: taskbars first (topmost), then windows in z-order.
        let rank: HashMap<RoofKey, usize> = desired.iter().enumerate().map(|(i, d)| (d.key, i)).collect();
        self.roofs.sort_by_key(|r| *rank.get(&r.key).unwrap_or(&usize::MAX));

        let max_depth = LEVEL_DEPTH[self.level as usize];
        if initial {
            for r in &mut self.roofs {
                if r.is_taskbar {
                    r.prefill_taskbar(max_depth + 2.0, &mut rng);
                } else {
                    r.prefill_window(max_depth, &mut rng);
                }
                r.ever_exposed = true;
            }
        }

        // 5. Avalanches from shaking.
        let mut shaken_events: Vec<(String, f32, usize)> = Vec::new();
        for key in avalanche {
            if let Some(idx) = self.roofs.iter().position(|r| r.key == key) {
                let r = &mut self.roofs[idx];
                let snow: f32 = r.heights.iter().sum::<f32>() * CELL;
                let cols = r.heights.iter().filter(|&&h| h > 0.5).count();
                let zeros = vec![0.0f32; r.heights.len()];
                let heights = std::mem::take(&mut r.heights);
                chunks_from_excess(&mut rng, r.rect.top as f32, r.rect.left as f32, &zeros, &heights, &mut new_chunks, 1.1, r.hwnd);
                r.heights = vec![0.0; heights.len()];
                r.sparkles.clear();
                // Plowed/packed memory is cleared too: fresh snow can settle at once.
                for p in &mut r.packed {
                    *p = 0.0;
                }
                let sx = r.rect.left as f32 + r.rect.width() as f32 * 0.5;
                let sy = r.rect.top as f32 - 8.0;
                spawn_splash(&mut puffs, &mut rng, sx, sy, 4);
                shaken_events.push((r.title.clone(), snow, cols));
            }
        }
        for (title, snow, cols) in shaken_events {
            self.shakes_total += 1;
            self.event("shake", format!("{} | snow={:.0}px cols={}", title, snow, cols));
        }

        self.rng = rng;
        self.puffs = puffs;
        self.chunks_created_total += new_chunks.len() as u32;
        self.chunks.extend(new_chunks);
        if self.chunks.len() > 360 {
            let extra = self.chunks.len() - 360;
            self.chunks.drain(0..extra);
        }
    }

    fn refresh_caps_and_shed(&mut self) {
        let mut rng = self.rng;
        let n = self.roofs.len();
        let mut shed: Vec<Chunk> = Vec::new();
        let level = self.level as usize;
        for i in 0..n {
            let (higher, rest) = self.roofs.split_at_mut(i);
            let r = &mut rest[0];
            let max_depth = LEVEL_DEPTH[level] + if r.is_taskbar { 2.0 } else { 0.0 };
            let ncols = r.heights.len();
            if r.caps.len() != ncols {
                r.caps = vec![0.0; ncols];
            }
            let mut excess = vec![0.0f32; ncols];
            let mut any = false;
            let edge = r.rect.top as f32;
            for j in 0..ncols {
                let x = r.rect.left as f32 + (j as f32 + 0.5) * CELL;
                let mut covered = false;
                let mut gap = f32::INFINITY;
                for occ in higher.iter() {
                    if x >= occ.rect.left as f32 && x < occ.rect.right as f32 {
                        let ob = occ.rect.bottom as f32;
                        let ot = occ.rect.top as f32;
                        if ob > edge - 1.0 && ot < edge + 2.5 {
                            covered = true;
                            break;
                        }
                        if ob <= edge - 1.0 {
                            gap = gap.min(edge - ob - 0.4);
                        }
                    }
                }
                let cap = if covered { 0.0 } else { max_depth.min(gap.max(0.0)) };
                r.caps[j] = cap;
                // If hidden by a window above, snow is swept off the covered edge.
                let h = r.heights[j];
                if h > cap + 0.02 {
                    excess[j] = h - cap;
                    r.heights[j] = if cap <= 0.02 { 0.0 } else { cap };
                    any = true;
                }
            }
            if any {
                chunks_from_excess(&mut rng, edge, r.rect.left as f32, &r.heights, &excess, &mut shed, 0.0, r.hwnd);
            }
        }
        self.rng = rng;
        self.chunks_created_total += shed.len() as u32;
        self.chunks.extend(shed);
    }

    // ---------------------------------------------------------------------
    // Cursor: plow trenches through drifts + a fine snow-dust wake.
    // ---------------------------------------------------------------------

    fn cursor_plow(&mut self, from: (f32, f32), to: (f32, f32), now: f64) {
        let dx = to.0 - from.0;
        let dy = to.1 - from.1;
        let dist = (dx * dx + dy * dy).sqrt();
        // Sweep the arrow along this frame's cursor path so fast strokes leave a
        // continuous groove. Huge jumps (teleports) only affect the landing point.
        let mut samples: Vec<(f32, f32)> = Vec::with_capacity(8);
        if dist > 0.05 && dist <= 90.0 {
            let n = ((dist / 3.0).ceil() as usize).clamp(1, 30);
            for k in 1..=n {
                let t = k as f32 / n as f32;
                samples.push((from.0 + dx * t, from.1 + dy * t));
            }
        } else {
            samples.push(to);
        }
        let mut rng = self.rng;
        let mut puffs = std::mem::take(&mut self.puffs);
        let mut plowed_now = 0u32;
        for r in &mut self.roofs {
            let top = r.rect.top as f32;
            let left = r.rect.left as f32;
            let right = r.rect.right as f32;
            let mut min_x = f32::INFINITY;
            let mut max_x = f32::NEG_INFINITY;
            let mut min_y = f32::INFINITY;
            let mut max_y = f32::NEG_INFINITY;
            for &(sx, sy) in &samples {
                min_x = min_x.min(sx);
                max_x = max_x.max(sx);
                min_y = min_y.min(sy);
                max_y = max_y.max(sy);
            }
            if max_x < left - 10.0 || min_x > right + 10.0 {
                continue;
            }
            let deep = r.max_height().max(LEVEL_DEPTH[self.level as usize].min(50.0));
            if min_y - 2.0 > top + 3.5 || max_y + 12.0 < top - deep - 4.0 {
                continue;
            }
            let n = r.heights.len();
            if n == 0 {
                continue;
            }
            let mut pushed = vec![false; n];
            let mut cleaned: Vec<(usize, f32, f32)> = Vec::new(); // col, col_cx, surface
            for &(sx, sy) in &samples {
                let lo = (((sx - 6.4 - left) / CELL).floor().max(0.0) as usize).min(n - 1);
                let hi = ((((sx + 6.4 - left) / CELL).ceil() as isize).max(0) as usize).min(n - 1);
                for j in lo..=hi {
                    let col_cx = left + (j as f32 + 0.5) * CELL;
                    let cdist = (col_cx - sx).abs();
                    if cdist > 6.4 {
                        continue;
                    }
                    if r.caps[j] <= 0.0 {
                        continue;
                    }
                    let h = r.heights[j];
                    if h < 0.4 {
                        continue;
                    }
                    let surface = top - h;
                    // The arrow occupies roughly [sy-2, sy+12] and touches snow
                    // whose body spans [surface, top+3].
                    if sy + 12.0 < surface || sy - 2.0 > top + 3.0 {
                        continue;
                    }
                    r.heights[j] = 0.0;
                    r.packed[j] = (now as f32) + PACK_TIME;
                    // A little displaced snow feathers the outer rim once.
                    if cdist > 4.4 {
                        let nj = if col_cx < sx { j.checked_sub(1) } else { Some(j + 1) };
                        if let Some(nj) = nj {
                            if nj < n && !pushed[j] && !pushed[nj] && (now as f32) >= r.packed[nj] {
                                let ncx = left + (nj as f32 + 0.5) * CELL;
                                if (ncx - sx).abs() > 7.0 {
                                    pushed[nj] = true;
                                    let room = (r.caps[nj] - r.heights[nj]).max(0.0);
                                    r.heights[nj] = (r.heights[nj] + (0.5 + 0.06 * h).min(room)).min(r.caps[nj]);
                                }
                            }
                        }
                    }
                    cleaned.push((j, col_cx, surface));
                    plowed_now += 1;
                }
            }
            if !cleaned.is_empty() {
                // Powder only for a few of the cleared columns to keep it airy.
                let mut i = 0;
                while i < cleaned.len() {
                    let (_, col_cx, surface) = cleaned[i];
                    if rng.f32() < 0.5 {
                        let side = if col_cx >= to.0 { 1.0 } else { -1.0 };
                        spawn_powder(&mut puffs, &mut rng, col_cx + side * 3.0, surface + 1.0, side);
                    }
                    i += 3;
                }
            }
        }
        if plowed_now > 0 {
            self.plowed_cols_total += plowed_now;
        }
        self.rng = rng;
        self.puffs = puffs;
    }

    fn update_cursor_wake(&mut self, from: (f32, f32), cursor: (f32, f32), dt: f32) {
        let dx = cursor.0 - from.0;
        let dy = cursor.1 - from.1;
        let dist = (dx * dx + dy * dy).sqrt();
        if dist > 90.0 {
            // Teleport: do not draw a streak across the desktop.
            self.wake_accum = 0.0;
            self.prev_cursor = from;
            self.cursor = cursor;
            return;
        }
        if dist > 0.25 && dt > 0.0 {
            let speed = dist / dt;
            if speed > 35.0 {
                // Distribute dust evenly along this frame's path.
                let spacing = 6.2f32;
                let mut n = (dist / spacing).floor() as usize;
                if n == 0 {
                    self.wake_accum += dist;
                    if self.wake_accum >= spacing {
                        self.wake_accum = 0.0;
                        n = 1;
                    }
                } else {
                    self.wake_accum = 0.0;
                }
                let n = n.min(18);
                let mut rng = self.rng;
                let boost = (speed / 520.0).clamp(0.55, 1.75);
                for k in 1..=n {
                    let t = k as f32 / n as f32;
                    let bx = from.0 + dx * t;
                    let by = from.1 + dy * t;
                    let x = bx + rng.range(-2.4, 2.4);
                    let y = by + rng.range(-2.4, 5.2) + 5.0;
                    if self.puffs.len() >= 1050 {
                        break;
                    }
                    if rng.f32() < 0.15 {
                        self.puffs.push(Puff {
                            x,
                            y,
                            vx: -dx * 0.06 + rng.range(-10.0, 10.0),
                            vy: -rng.range(8.0, 24.0),
                            r: rng.range(1.4, 2.4) * boost.min(1.35),
                            age: 0.0,
                            life: rng.range(0.55, 1.05),
                            kind: PuffKind::Glint,
                            color: [1.0, 0.97, 0.88],
                            seed: rng.next_u32(),
                        });
                    } else {
                        self.puffs.push(Puff {
                            x,
                            y,
                            vx: -dx * 0.05 + rng.range(-14.0, 14.0),
                            vy: rng.range(-20.0, 6.0),
                            r: rng.range(1.0, 2.1) * boost.min(1.4),
                            age: 0.0,
                            life: rng.range(0.55, 1.05),
                            kind: PuffKind::Dust,
                            color: [0.90, 0.96, 1.0],
                            seed: rng.next_u32(),
                        });
                    }
                }
                self.rng = rng;
            }
        }
        self.trails.push_back((cursor.0, cursor.1, 0.0));
        while self.trails.len() > 28 {
            self.trails.pop_front();
        }
        for tr in &mut self.trails {
            tr.2 += dt;
        }
        while self.trails.front().map_or(false, |t| t.2 > 0.7) {
            self.trails.pop_front();
        }
        self.prev_cursor = from;
        self.cursor = cursor;
    }

    fn update_puffs(&mut self, dt: f32) {
        let t = self.time as f32;
        for p in &mut self.puffs {
            p.age += dt;
            match p.kind {
                PuffKind::Powder => {
                    p.vx *= (-1.6 * dt).exp();
                    p.vy = p.vy * (-1.4 * dt).exp() + 110.0 * dt;
                    p.x += p.vx * dt + self.wind * 0.12 * dt;
                    p.y += p.vy * dt;
                }
                PuffKind::Glint => {
                    p.vx *= (-3.0 * dt).exp();
                    p.vy = p.vy * (-2.4 * dt).exp() + 18.0 * dt;
                    p.x += p.vx * dt;
                    p.y += p.vy * dt;
                }
                PuffKind::Dust => {
                    p.vx *= (-2.2 * dt).exp();
                    p.vy = p.vy * (-2.0 * dt).exp() + 26.0 * dt;
                    p.x += p.vx * dt + self.wind * 0.08 * dt;
                    p.y += p.vy * dt;
                }
            }
            let _ = t;
        }
        self.puffs.retain(|p| p.age < p.life);
        if self.puffs.len() > 1250 {
            let extra = self.puffs.len() - 1250;
            self.puffs.drain(0..extra);
        }
    }

    // ---------------------------------------------------------------------
    // Flakes.
    // ---------------------------------------------------------------------

    fn update_flakes(&mut self, dt: f32) {
        let vs = self.vs;
        let now = self.time;
        let t = now as f32;
        let wind = self.wind;
        let mut rng = self.rng;
        let mut deposits: Vec<(usize, usize, f32)> = Vec::new();
        let mut local_puffs: Vec<Puff> = Vec::new();
        let mut respawns: Vec<usize> = Vec::new();
        let span_w = vs.width() as f32;
        let left = vs.left as f32;
        let bottom = vs.bottom as f32;
        let right = vs.right as f32;

        for (idx, f) in self.flakes.iter_mut().enumerate() {
            let old_y = f.y;
            f.phase += f.sway_freq * dt;
            let sway = f.sway_amp * f.sway_freq * f.phase.cos();
            f.x += (wind * f.wind_factor + sway) * dt;
            f.y += f.vy * dt * (1.0 + 0.10 * (f.phase * 0.7 + f.rot).sin());
            f.rot += f.vrot * dt;
            // Horizontal wrap keeps the sky evenly populated in strong wind.
            if f.x < left - 70.0 {
                f.x += span_w + 140.0;
            } else if f.x > right + 70.0 {
                f.x -= span_w + 140.0;
            }
            if f.y > bottom + 12.0 {
                respawns.push(idx);
                continue;
            }
            // Roof landing test.
            let mut hit = false;
            for (ri, r) in self.roofs.iter().enumerate() {
                if f.x < r.rect.left as f32 || f.x >= r.rect.right as f32 {
                    continue;
                }
                let ci = ((f.x - r.rect.left as f32) / CELL).floor();
                if ci < 0.0 {
                    continue;
                }
                let ci = ci as usize;
                if ci >= r.heights.len() {
                    continue;
                }
                if r.caps[ci] <= 0.15 || (t as f64) < r.packed[ci] as f64 {
                    continue;
                }
                let surf = r.rect.top as f32 - r.heights[ci];
                if old_y < surf && f.y >= surf {
                    let g = match f.layer {
                        0 => 0.22,
                        1 => 0.42,
                        _ => 0.72,
                    };
                    deposits.push((ri, ci, g * (0.75 + 0.25 * f.r / 4.0)));
                    if rng.f32() < 0.22 {
                        let gold = rng.f32() < 0.22;
                        let color = if gold { [1.0, 0.86, 0.56] } else { [0.92, 0.97, 1.0] };
                        local_puffs.push(Puff {
                            x: f.x,
                            y: surf - 0.5,
                            vx: rng.range(-26.0, 26.0),
                            vy: rng.range(-42.0, -12.0),
                            r: rng.range(0.9, 1.8),
                            age: 0.0,
                            life: rng.range(0.25, 0.55),
                            kind: PuffKind::Glint,
                            color,
                            seed: rng.next_u32(),
                        });
                    }
                    hit = true;
                    break;
                }
            }
            if hit {
                respawns.push(idx);
            }
        }
        for (ri, ci, g) in deposits {
            let r = &mut self.roofs[ri];
            if ci < r.heights.len() {
                let cap = r.caps[ci];
                r.heights[ci] = (r.heights[ci] + g).min(cap);
            }
            self.flakes_landed_total += 1;
        }
        respawns.sort_unstable();
        respawns.dedup();
        for idx in respawns {
            self.respawn_flake_top(idx, &mut rng);
        }
        self.rng = rng;
        self.puffs.extend(local_puffs);
    }

    // ---------------------------------------------------------------------
    // Chunks (falling slabs of snow).
    // ---------------------------------------------------------------------

    fn update_chunks(&mut self, dt: f32) {
        let mut rng = self.rng;
        let mut puffs = std::mem::take(&mut self.puffs);
        let now = self.time;
        let vs = self.vs;
        let mut landed = 0u32;
        for c in &mut self.chunks {
            if c.dead {
                continue;
            }
            c.age += dt;
            let prev_bottom = c.y + c.h * 0.30;
            c.vy = (c.vy + 1150.0 * dt).min(1250.0);
            c.x += c.vx * dt;
            c.y += c.vy * dt;
            c.rot += c.vr * dt;
            let bottom = c.y + c.h * 0.30;
            // Crumbs shake loose as the slab falls.
            c.emit_timer -= dt;
            if c.emit_timer <= 0.0 {
                c.emit_timer = rng.range(0.035, 0.07);
                if puffs.len() < 1150 {
                    let sd = Rng::new(c.seed as u64 + (c.age * 1000.0) as u64);
                    let mut sd = sd;
                    puffs.push(Puff {
                        x: c.x + sd.range(-c.w * 0.45, c.w * 0.45),
                        y: c.y + sd.range(-c.h * 0.3, c.h * 0.4),
                        vx: c.vx * 0.4 + sd.range(-18.0, 18.0),
                        vy: c.vy * 0.25 + sd.range(-15.0, 25.0),
                        r: sd.range(0.9, 2.3),
                        age: 0.0,
                        life: sd.range(0.35, 0.75),
                        kind: PuffKind::Powder,
                        color: [0.94, 0.975, 1.0],
                        seed: sd.next_u32(),
                    });
                }
            }
            if c.age > 2.6 {
                for _ in 0..4 {
                    let px = c.x + rng.range(-c.w * 0.4, c.w * 0.4);
                    spawn_powder(&mut puffs, &mut rng, px, c.y, 0.0);
                }
                c.dead = true;
                continue;
            }
            // Landing on a roof below.
            let mut best: Option<(usize, usize, f32)> = None;
            for (ri, r) in self.roofs.iter().enumerate() {
                if r.hwnd == c.ignore_hwnd {
                    continue;
                }
                if c.x + c.w * 0.3 < r.rect.left as f32 || c.x - c.w * 0.3 > r.rect.right as f32 {
                    continue;
                }
                let n = r.heights.len();
                if n == 0 {
                    continue;
                }
                let ci = (((c.x - r.rect.left as f32) / CELL).floor() as isize).clamp(0, n as isize - 1) as usize;
                let surf = r.rect.top as f32 - r.heights[ci];
                if prev_bottom <= surf + 2.0 && bottom >= surf {
                    if best.map_or(true, |b| surf < b.2) {
                        best = Some((ri, ci, surf));
                    }
                }
            }
            if let Some((ri, ci, surf)) = best {
                let ncols_span = ((c.w / CELL).ceil() as usize).max(1);
                // Center the footprint on the chunk's x.
                let center_f = (c.x - self.roofs[ri].rect.left as f32) / CELL;
                let mut lo = (center_f - ncols_span as f32 * 0.5).round() as isize;
                if lo < 0 {
                    lo = 0;
                }
                let r = &mut self.roofs[ri];
                let n = r.heights.len();
                let hi = ((lo as usize) + ncols_span).min(n);
                if (lo as usize) < hi {
                    let cnt = (hi - lo as usize) as f32;
                    let vol = c.w * c.h * 0.52;
                    let add = (vol / (cnt * CELL)).min(9.0);
                    for j in (lo as usize)..hi {
                        if now >= r.packed[j] as f64 && r.caps[j] > 0.3 {
                            r.heights[j] = (r.heights[j] + add).min(r.caps[j]);
                        }
                    }
                }
                let _ = ci;
                for _ in 0..5 {
                    let px = c.x + rng.range(-c.w * 0.45, c.w * 0.45);
                    let dir = if rng.f32() < 0.5 { -1.0 } else { 1.0 };
                    spawn_powder(&mut puffs, &mut rng, px, surf - 0.5, dir);
                }
                if rng.f32() < 0.5 && puffs.len() < 1120 {
                    puffs.push(Puff {
                        x: c.x,
                        y: surf - 1.0,
                        vx: 0.0,
                        vy: -14.0,
                        r: 1.5,
                        age: 0.0,
                        life: 0.5,
                        kind: PuffKind::Glint,
                        color: [0.95, 0.98, 1.0],
                        seed: rng.next_u32(),
                    });
                }
                landed += 1;
                c.dead = true;
                continue;
            }
            if c.x < vs.left as f32 - 160.0 || c.x > vs.right as f32 + 160.0 || c.y > vs.bottom as f32 + 80.0 {
                c.dead = true;
            }
        }
        self.chunks.retain(|c| !c.dead);
        self.chunks_landed_total += landed;
        self.puffs = puffs;
        self.rng = rng;
    }

    // ---------------------------------------------------------------------
    // Seasonal surprise effects.
    // ---------------------------------------------------------------------

    pub fn fx_env(&self) -> f32 {
        if !self.fx_on {
            return 0.0;
        }
        let a = smoothstep(0.0, 0.75, self.fx_age);
        let b = smoothstep(0.0, 1.3, self.fx.duration - self.fx_age);
        a * b
    }

    pub fn trigger_fx(&mut self, fx: Fx) {
        self.fx = fx;
        self.fx_on = true;
        self.fx_age = 0.0;
        self.meteor_timer = 0.45;
        self.firework_timer = 0.12;
        self.meteors.clear();
        self.fw_parts.clear();
        let mut rng = self.rng;
        let target = fx.crystal;
        for f in &mut self.flakes {
            if f.layer == 0 {
                if f.kind == 2 {
                    f.kind = 0;
                    f.r = rng.range(0.65, 1.25);
                }
                continue;
            }
            let p = if f.layer == 2 { target } else { target * 0.55 };
            if f.kind == 2 {
                if rng.f32() > target.max(0.025) {
                    f.kind = 0;
                    f.r = layer_base_r(f.layer, &mut rng);
                    f.vrot = rng.range(-0.9, 0.9);
                }
            } else if rng.f32() < p {
                f.kind = 2;
                f.r = if f.layer == 2 { rng.range(3.0, 4.8) } else { rng.range(2.2, 3.5) };
                f.vy *= 0.82;
                f.alpha = f.alpha.max(0.68);
            }
        }
        self.rng = rng;
    }

    fn update_fx(&mut self, dt: f32) {
        if self.fx_on {
            self.fx_age += dt;
            if self.fx_age >= self.fx.duration {
                self.fx_on = false;
                self.fx = Fx::default();
            }
        }
        let target_scale = if self.fx_on { self.fx.big_flakes } else { 1.0 };
        self.flake_scale += (target_scale - self.flake_scale) * (1.0 - (-dt * 2.4).exp());

        let env = self.fx_env();
        let vs = self.vs;
        let mut rng = self.rng;
        if self.fx_on && self.fx.meteors && env > 0.3 {
            self.meteor_timer -= dt;
            if self.meteor_timer <= 0.0 {
                let w = vs.width() as f32;
                let h = vs.height() as f32;
                let count = if rng.f32() < 0.3 { 2 } else { 1 };
                for _ in 0..count {
                    let sx = vs.left as f32 + rng.range(0.05, 0.82) * w;
                    let sy = vs.top as f32 + rng.range(0.06, 0.32) * h;
                    let ang = rng.range(0.38, 0.62);
                    let sp = rng.range(760.0, 1250.0);
                    self.meteors.push(Meteor {
                        x: sx,
                        y: sy,
                        vx: ang.cos() * sp,
                        vy: ang.sin() * sp,
                        age: 0.0,
                        life: rng.range(0.75, 1.25),
                        len: rng.range(90.0, 180.0),
                        hue: (rng.next_u32() % 3) as u8,
                    });
                }
                self.meteor_timer = rng.range(0.55, 1.55);
            }
        }
        for m in &mut self.meteors {
            m.age += dt;
            m.x += m.vx * dt;
            m.y += m.vy * dt;
        }
        self.meteors.retain(|m| m.age < m.life);

        if self.fx_on && self.fx.fireworks && env > 0.12 {
            self.firework_timer -= dt;
            if self.firework_timer <= 0.0 {
                spawn_firework_burst(&mut self.fw_parts, &mut rng, vs);
                self.firework_timer = rng.range(0.26, 0.62);
            }
        }
        for p in &mut self.fw_parts {
            p.age += dt;
            let drag = (-0.95 * dt).exp();
            p.vx *= drag;
            p.vy = p.vy * drag + 105.0 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
        self.fw_parts.retain(|p| p.age < p.life);
        self.rng = rng;
    }

    // ---------------------------------------------------------------------
    // Frame step.
    // ---------------------------------------------------------------------

    pub fn step(&mut self, dt: f32, cursor: (i32, i32)) {
        let dt = dt.clamp(0.0, 0.05);
        if dt <= 0.0 {
            return;
        }
        self.time += dt as f64;
        let t = self.time as f32;
        let level = self.level.clamp(MIN_LEVEL, MAX_LEVEL) as usize;
        self.wind = LEVEL_WIND[level]
            * (1.0 + 0.45 * (t * 0.11 + 0.4).sin())
            + LEVEL_GUST[level] * (0.55 * (t * 0.37 + 1.3).sin() + 0.30 * (t * 0.93 + 0.4).sin() + 0.15 * (t * 1.81 + 2.2).sin());

        // Make sure new roofs have caps before anything interacts with them.
        for r in &mut self.roofs {
            let need = r.heights.len();
            if r.caps.len() != need {
                r.caps = vec![LEVEL_DEPTH[level]; need];
            }
        }
        self.refresh_caps_and_shed();

        let deposit = LEVEL_DEPOSIT[level];
        let sparkle_rate = if self.fx_on { self.fx.sparkle } else { 1.0 };
        let gold_chance = if self.fx_on && self.fx.tint == Tint::Gold { 0.75 } else { 0.12 };
        let mut rng = self.rng;
        let now = self.time;
        for r in &mut self.roofs {
            r.age += dt;
            r.update_snow(dt, now, deposit, sparkle_rate, gold_chance, &mut rng);
        }
        self.rng = rng;

        let cur = (cursor.0 as f32, cursor.1 as f32);
        let from = if self.cursor_ready { self.cursor } else { self.cursor_ready = true; cur };
        self.cursor_plow(from, cur, now);
        self.update_flakes(dt);
        self.update_chunks(dt);
        self.update_puffs(dt);
        self.update_cursor_wake(from, cur, dt);
        self.update_fx(dt);
    }
}

// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------

pub fn smoothstep(a: f32, b: f32, x: f32) -> f32 {
    if (b - a).abs() < 1e-6 {
        return if x >= b { 1.0 } else { 0.0 };
    }
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn remap_roof(r: &mut Roof, new_rect: Rect, open_left: bool, open_right: bool, rng: &mut Rng, new_chunks: &mut Vec<Chunk>) {
    let old_rect = r.rect;
    let old_n = r.heights.len();
    let new_n = ((new_rect.width() as f32) / CELL).ceil().max(1.0) as usize;
    let old_left = old_rect.left as f32;
    let new_left = new_rect.left as f32;
    let mut nh = vec![0.0f32; new_n];
    let mut np = vec![0.0f32; new_n];
    let mut used_old = vec![false; old_n];
    for i in 0..new_n {
        let cx = new_left + (i as f32 + 0.5) * CELL;
        let j = ((cx - old_left) / CELL).floor();
        if j >= 0.0 && (j as usize) < old_n {
            let j = j as usize;
            used_old[j] = true;
            nh[i] = r.heights[j];
            np[i] = r.packed[j];
        }
    }
    // Anything that no longer sits on the window falls away.
    let mut excess = vec![0.0f32; old_n];
    let mut any = false;
    for j in 0..old_n {
        if !used_old[j] && r.heights[j] > 0.35 {
            excess[j] = r.heights[j];
            any = true;
        }
    }
    if any {
        chunks_from_excess(rng, old_rect.top as f32, old_left, &vec![0.0; old_n], &excess, new_chunks, 0.0, r.hwnd);
    }
    let new_catch: Vec<f32> = (0..new_n)
        .map(|i| catch_noise(r.seed, new_left + (i as f32 + 0.5) * CELL))
        .collect();
    let mut new_sparkles = Vec::new();
    let new_w = new_rect.width() as f32;
    for s in &r.sparkles {
        let wx = old_left + s.x_off;
        let nx = wx - new_left;
        if nx >= 0.0 && nx < new_w {
            let mut s2 = s.clone();
            s2.x_off = nx;
            new_sparkles.push(s2);
        }
    }
    r.heights = nh;
    r.packed = np;
    r.catch = new_catch;
    r.caps = vec![0.0; new_n];
    r.sparkles = new_sparkles;
    r.open_left = open_left;
    r.open_right = open_right;
}

pub fn chunks_from_excess(rng: &mut Rng, top: f32, left: f32, after_heights: &[f32], excess: &[f32], out: &mut Vec<Chunk>, upward_boost: f32, ignore_hwnd: isize) {
    let n = excess.len();
    let mut j = 0;
    while j < n {
        if excess[j] <= 0.55 {
            j += 1;
            continue;
        }
        let start = j;
        while j < n && excess[j] > 0.55 {
            j += 1;
        }
        let end = j; // exclusive
        let mut a = start;
        while a < end {
            let take = ((rng.next_u32() % 5) + 4) as usize; // 4..8 columns ~ 16-32px
            let b = (a + take).min(end);
            let mut sum_e = 0.0f32;
            let mut max_e = 0.0f32;
            let mut sum_after = 0.0f32;
            for k in a..b {
                let e = excess[k];
                sum_e += e;
                max_e = max_e.max(e);
                sum_after += after_heights.get(k).copied().unwrap_or(0.0);
            }
            let cnt = (b - a) as f32;
            let avg_e = sum_e / cnt;
            let avg_after = sum_after / cnt;
            let w = ((b - a) as f32) * CELL * rng.range(0.78, 0.95);
            let h = (avg_e * rng.range(0.75, 0.98)).clamp(1.8, 17.0);
            let cx = left + ((a + b) as f32 * 0.5) * CELL + rng.range(-2.0, 2.0);
            let cy = top - avg_after - max_e * 0.5 + 1.0;
            out.push(Chunk {
                x: cx,
                y: cy,
                vx: rng.range(-42.0, 42.0),
                vy: rng.range(-36.0, 18.0) - upward_boost * rng.range(10.0, 65.0),
                w,
                h,
                rot: rng.range(-0.22, 0.22),
                vr: rng.range(-2.9, 2.9),
                age: 0.0,
                emit_timer: rng.range(0.0, 0.04),
                seed: rng.next_u32() | 1,
                dead: false,
                ignore_hwnd,
            });
            a = b;
        }
    }
}

fn spawn_powder(puffs: &mut Vec<Puff>, rng: &mut Rng, x: f32, y: f32, dir: f32) {
    if puffs.len() >= 1150 {
        return;
    }
    let count = 1 + (rng.next_u32() % 2) as usize;
    for _ in 0..count {
        puffs.push(Puff {
            x: x + rng.range(-2.0, 2.0),
            y: y + rng.range(-1.5, 1.5),
            vx: dir * rng.range(10.0, 55.0) + rng.range(-22.0, 22.0),
            vy: rng.range(-68.0, -16.0),
            r: rng.range(1.1, 2.9),
            age: 0.0,
            life: rng.range(0.35, 0.85),
            kind: PuffKind::Powder,
            color: [0.94, 0.975, 1.0],
            seed: rng.next_u32(),
        });
    }
}

fn spawn_splash(puffs: &mut Vec<Puff>, rng: &mut Rng, x: f32, y: f32, count: usize) {
    for _ in 0..count {
        if puffs.len() >= 1150 {
            break;
        }
        puffs.push(Puff {
            x: x + rng.range(-40.0, 40.0),
            y: y + rng.range(-6.0, 6.0),
            vx: rng.range(-80.0, 80.0),
            vy: rng.range(-95.0, -25.0),
            r: rng.range(1.2, 3.0),
            age: 0.0,
            life: rng.range(0.4, 0.9),
            kind: PuffKind::Powder,
            color: [0.945, 0.975, 1.0],
            seed: rng.next_u32(),
        });
    }
}

const FW_COLORS: [[f32; 3]; 7] = [
    [1.0, 0.84, 0.48],
    [1.0, 0.96, 0.86],
    [1.0, 0.58, 0.74],
    [0.62, 0.92, 1.0],
    [0.58, 1.0, 0.8],
    [0.78, 0.66, 1.0],
    [1.0, 0.66, 0.42],
];

fn spawn_firework_burst(parts: &mut Vec<FwPart>, rng: &mut Rng, vs: Rect) {
    if parts.len() > 860 {
        return;
    }
    let cx = vs.left as f32 + rng.range(0.13, 0.87) * vs.width() as f32;
    let cy = vs.top as f32 + rng.range(0.14, 0.50) * vs.height() as f32;
    let c1 = FW_COLORS[(rng.next_u32() as usize) % FW_COLORS.len()];
    let c2 = FW_COLORS[(rng.next_u32() as usize) % FW_COLORS.len()];
    let n = 56 + (rng.next_u32() % 22) as usize;
    let base_speed = rng.range(235.0, 410.0);
    for i in 0..n {
        let a = (i as f32 / n as f32) * std::f32::consts::TAU + rng.range(-0.09, 0.09);
        let ring = if i % 3 == 0 { 0.56 } else { 1.0 };
        let sp = base_speed * ring * rng.range(0.82, 1.14);
        let color = if rng.f32() < 0.30 { c2 } else { c1 };
        parts.push(FwPart {
            x: cx,
            y: cy,
            vx: a.cos() * sp,
            vy: a.sin() * sp,
            age: 0.0,
            life: rng.range(1.35, 2.30),
            color,
            size: rng.range(1.5, 2.8),
        });
    }
    // Bright heart of the burst.
    for _ in 0..12 {
        let a = rng.range(0.0, std::f32::consts::TAU);
        let sp = rng.range(25.0, 120.0);
        parts.push(FwPart {
            x: cx,
            y: cy,
            vx: a.cos() * sp,
            vy: a.sin() * sp,
            age: 0.0,
            life: rng.range(0.55, 1.0),
            color: [1.0, 0.98, 0.92],
            size: rng.range(1.6, 2.5),
        });
    }
}

//! All painting: snow drifts, flakes, avalanches, cursor dust, seasonal effects, card and toasts.

use crate::advent::{Fx, Ornament, Surprise, Tint};
use crate::gfx::{v2, Gfx};
use crate::sim::*;
use std::f32::consts::{PI, TAU};
use windows_numerics::{Matrix3x2, Vector2};

pub const WHITE: [f32; 3] = [1.0, 1.0, 1.0];
pub const ICE: [f32; 3] = [0.85, 0.93, 1.0];
pub const SHADOW: [f32; 3] = [0.24, 0.35, 0.56];
pub const GOLD: [f32; 3] = [1.0, 0.84, 0.55];
pub const INK: [f32; 3] = [0.055, 0.095, 0.19];
pub const A_GREEN: [f32; 3] = [0.32, 0.96, 0.67];
pub const A_TEAL: [f32; 3] = [0.27, 0.84, 0.92];
pub const A_VIOLET: [f32; 3] = [0.70, 0.50, 1.0];
pub const A_ROSE: [f32; 3] = [1.0, 0.48, 0.72];

// ---------------------------------------------------------------------------
// UI overlays (advent card + small notices)
// ---------------------------------------------------------------------------

pub struct Card {
    pub surprise: Surprise,
    pub eyebrow: String,
    pub age: f32,
    pub dur: f32,
}

pub struct Toast {
    pub text: String,
    pub age: f32,
    pub dur: f32,
}

#[derive(Default)]
pub struct Ui {
    pub card: Option<Card>,
    pub toast: Option<Toast>,
}

impl Ui {
    pub fn show_card(&mut self, surprise: Surprise, eyebrow: String, dur: f32) {
        self.card = Some(Card { surprise, eyebrow, age: 0.0, dur });
    }
    pub fn show_toast(&mut self, text: impl Into<String>) {
        self.toast = Some(Toast { text: text.into(), age: 0.0, dur: 2.3 });
    }
    pub fn update(&mut self, dt: f32) {
        if let Some(c) = &mut self.card {
            c.age += dt;
            if c.age >= c.dur {
                self.card = None;
            }
        }
        if let Some(t) = &mut self.toast {
            t.age += dt;
            if t.age >= t.dur {
                self.toast = None;
            }
        }
    }
    pub fn card_visible(&self) -> bool {
        self.card.is_some()
    }
}

#[inline]
fn hash01(mut n: u32) -> f32 {
    n = n.wrapping_mul(0x9E3779B1);
    n ^= n >> 16;
    n = n.wrapping_mul(0x85EBCA6B);
    n ^= n >> 13;
    n = n.wrapping_mul(0xC2B2AE35);
    n ^= n >> 16;
    (n & 0xFFFFFF) as f32 / 16777215.0
}

#[inline]
fn lerp3(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] {
    [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

#[inline]
fn ease_out(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    1.0 - (1.0 - t).powi(3)
}

fn tint_color(tint: Tint, variant: u8) -> [f32; 3] {
    match tint {
        Tint::White => WHITE,
        Tint::Gold => [1.0, 0.86, 0.56],
        Tint::Warm => [1.0, 0.80, 0.56],
        #[allow(unreachable_patterns)]
        Tint::Ice => [0.76, 0.90, 1.0],
        Tint::Pastel => match variant % 4 {
            0 => [1.0, 0.72, 0.86],
            1 => [0.80, 0.72, 1.0],
            2 => [0.64, 0.90, 1.0],
            _ => [1.0, 0.86, 0.70],
        },
    }
}

fn flake_color(f: &Flake, fx: &Fx) -> [f32; 3] {
    if fx.tint_mix <= 0.001 {
        return WHITE;
    }
    let base = if f.kind == 2 { [0.86, 0.94, 1.0] } else { WHITE };
    let tc = tint_color(fx.tint, f.variant);
    let m = fx.tint_mix * (0.62 + 0.38 * (f.variant as f32) / 3.0);
    lerp3(base, tc, m.clamp(0.0, 1.0))
}

// ---------------------------------------------------------------------------
// Top-level render
// ---------------------------------------------------------------------------

pub fn render(gfx: &Gfx, sim: &Sim, ui: &Ui) {
    gfx.begin();
    let mut t = std::time::Instant::now();
    draw_aurora(gfx, sim);
    draw_starfield(gfx, sim);
    gfx.prof_mark(0, &mut t);
    draw_flakes(gfx, sim, 0);
    gfx.prof_mark(1, &mut t);
    for r in sim.roofs.iter().rev() {
        draw_roof(gfx, r, sim.time as f32);
    }
    gfx.prof_mark(2, &mut t);
    draw_flakes(gfx, sim, 1);
    gfx.prof_mark(3, &mut t);
    draw_chunks(gfx, sim);
    draw_puffs(gfx, sim);
    gfx.prof_mark(4, &mut t);
    draw_meteors(gfx, sim);
    draw_fireflies(gfx, sim);
    draw_lanterns(gfx, sim);
    draw_fireworks(gfx, sim);
    draw_fairy_lights(gfx, sim);
    draw_santa(gfx, sim);
    gfx.prof_mark(5, &mut t);
    draw_ui(gfx, sim, ui);
    gfx.prof_mark(6, &mut t);
    gfx.end();
}

// ---------------------------------------------------------------------------
// Flakes
// ---------------------------------------------------------------------------

fn draw_flakes(gfx: &Gfx, sim: &Sim, group: u8) {
    let fx = &sim.fx;
    let scale = sim.flake_scale;
    let t = sim.fx_age + sim.time as f32;
    for f in &sim.flakes {
        if group == 0 {
            if f.layer != 0 {
                continue;
            }
        } else if f.layer == 0 {
            continue;
        }
        let col = flake_color(f, fx);
        let r = f.r * if f.layer == 0 { 1.0 } else { scale };
        let tw = 0.93 + 0.07 * (t * 1.6 + f.phase * 3.7).sin();
        let a = (f.alpha * tw).clamp(0.0, 1.0);
        if f.kind == 2 {
            draw_crystal(gfx, f.x, f.y, r * 1.15, f.rot, col, a);
        } else if f.layer == 0 {
            gfx.fill_ellipse(f.x, f.y, r, r, col, a);
        } else if f.layer == 1 {
            gfx.fill_ellipse(f.x, f.y, r, r, col, a);
        } else {
            gfx.fill_ellipse(f.x, f.y, r * 1.85, r * 1.85, col, a * 0.15);
            gfx.fill_ellipse(f.x, f.y, r, r, col, a);
        }
    }
}

fn draw_crystal(gfx: &Gfx, cx: f32, cy: f32, r: f32, rot: f32, c: [f32; 3], a: f32) {
    let arm = r * 1.3;
    let sw = (r * 0.16).clamp(0.9, 1.7);
    gfx.fill_ellipse(cx, cy, arm * 1.02, arm * 1.02, c, a * 0.07);
    // three full axes give six arms; one pair of branches per arm keeps it light.
    for k in 0..3 {
        let ang = rot + k as f32 * PI / 3.0;
        let (s, co) = (ang.sin(), ang.cos());
        gfx.line(cx - co * arm, cy - s * arm, cx + co * arm, cy + s * arm, c, a, sw);
    }
    for k in 0..6 {
        let ang = rot + k as f32 * PI / 3.0;
        let (s, co) = (ang.sin(), ang.cos());
        let bx = cx + co * arm * 0.62;
        let by = cy + s * arm * 0.62;
        for side in [-1.0f32, 1.0] {
            let a2 = ang + side * 0.92;
            gfx.line(bx, by, bx + a2.cos() * arm * 0.34, by + a2.sin() * arm * 0.34, c, a, sw * 0.84);
        }
    }
    gfx.fill_ellipse(cx, cy, sw * 1.3, sw * 1.3, WHITE, a);
}

// ---------------------------------------------------------------------------
// Drifts
// ---------------------------------------------------------------------------

fn draw_roof(gfx: &Gfx, r: &Roof, time: f32) {
    if r.heights.is_empty() || r.max_height() < 0.22 {
        // Sparkles can still linger on re-formed snow later; nothing to draw now.
        return;
    }
    let n = r.heights.len();
    let left = r.rect.left as f32;
    let right = r.rect.right as f32;
    let top = r.rect.top as f32;
    let mut main_figs: Vec<Vec<Vector2>> = Vec::new();
    let mut shadow_figs: Vec<Vec<Vector2>> = Vec::new();

    let mut j = 0;
    while j < n {
        if r.heights[j] <= 0.22 {
            j += 1;
            continue;
        }
        let a = j;
        while j < n && r.heights[j] > 0.22 {
            j += 1;
        }
        let b = j - 1;
        let xl = (left + a as f32 * CELL).max(r.rect.left as f32);
        let xr = (left + (b + 1) as f32 * CELL).min(right);
        if xr <= xl {
            continue;
        }
        let hs = (r.heights[a] * 0.55).min(r.heights[a]);
        let he = (r.heights[b] * 0.55).min(r.heights[b]);
        let bl = top + 1.35 + (hs * 0.13).min(1.5);
        let br = top + 1.35 + (he * 0.13).min(1.5);
        let mut pts: Vec<Vector2> = Vec::with_capacity(b - a + 6);
        pts.push(v2(xl, bl));
        pts.push(v2(xl, top - hs));
        let mut last_x = xl;
        for k in a..=b {
            let xc = (left + (k as f32 + 0.5) * CELL).min(xr - 0.05).max(xl + 0.05);
            if xc > last_x + 0.03 {
                pts.push(v2(xc, top - r.heights[k]));
                last_x = xc;
            }
        }
        if xr > last_x + 0.25 {
            pts.push(v2(xr, top - he));
        }
        pts.push(v2(xr, br));
        let mut sh: Vec<Vector2> = pts.iter().map(|p| v2(p.X, p.Y + 2.1)).collect();
        // keep shadow slightly inside the x-range
        if let Some(first) = sh.first_mut() {
            first.X += 0.6;
        }
        if let Some(last) = sh.last_mut() {
            last.X -= 0.6;
        }
        shadow_figs.push(sh);
        main_figs.push(pts);
    }
    if main_figs.is_empty() {
        return;
    }
    if let Some(g) = gfx.make_geometry(&shadow_figs) {
        gfx.fill_geometry(&g, SHADOW, 0.40);
    }
    if let Some(g) = gfx.make_geometry(&main_figs) {
        gfx.fill_snow_geometry(&g, top);
        gfx.stroke_geometry(&g, [0.30, 0.45, 0.68], 0.26, 0.8);
    }
    // Sparkles sitting on the surface.
    if !r.sparkles.is_empty() {
        for s in &r.sparkles {
            let wx = left + s.x_off;
            let h = r.height_at(wx);
            if h < 1.0 {
                continue;
            }
            let u = (s.age / s.life).clamp(0.0, 1.0);
            let env = (u * PI).sin();
            let tw = 0.45 + 0.55 * (time * 6.5 + s.phase).sin().powi(2);
            let a = env * tw;
            if a < 0.06 {
                continue;
            }
            let c = if s.gold { GOLD } else { [0.96, 0.985, 1.0] };
            let y = top - h + 1.4;
            draw_glint(gfx, wx, y, 1.2 + 1.5 * env, c, a * 0.95);
        }
    }
}

fn draw_glint(gfx: &Gfx, x: f32, y: f32, size: f32, c: [f32; 3], a: f32) {
    gfx.fill_ellipse(x, y, size * 1.6, size * 1.6, c, a * 0.13);
    gfx.line(x - size, y, x + size, y, c, a, 0.85);
    gfx.line(x, y - size, x, y + size, c, a, 0.85);
    if size > 2.1 {
        gfx.fill_ellipse(x, y, size * 0.38, size * 0.38, WHITE, a);
    }
}

// ---------------------------------------------------------------------------
// Chunks (falling slabs) and puffs
// ---------------------------------------------------------------------------

fn draw_chunks(gfx: &Gfx, sim: &Sim) {
    for c in &sim.chunks {
        let life_fade = if c.age > 1.9 { ((2.6 - c.age) / 0.7).clamp(0.0, 1.0) } else { 1.0 };
        if life_fade <= 0.01 {
            continue;
        }
        let m = Matrix3x2::rotation(c.rot) * Matrix3x2::translation(c.x, c.y) * gfx.base_transform();
        gfx.set_transform(&m);
        let rad = (c.h * 0.5).min(c.w * 0.34).max(1.2);
        let x = -c.w * 0.5;
        let y = -c.h * 0.5;
        gfx.fill_round_rect(x + 0.6, y + 1.6, c.w - 1.2, c.h, rad, rad, SHADOW, 0.20 * life_fade);
        gfx.fill_round_rect(x, y, c.w, c.h, rad, rad, [0.86, 0.925, 0.995], 0.95 * life_fade);
        gfx.fill_round_rect(x + 0.9, y + 0.6, (c.w - 1.8).max(1.0), (c.h * 0.56).max(1.0), rad * 0.8, rad * 0.8, WHITE, 0.96 * life_fade);
        gfx.reset_transform();
    }
}

fn draw_puffs(gfx: &Gfx, sim: &Sim) {
    for p in &sim.puffs {
        let u = (p.age / p.life).clamp(0.0, 1.0);
        let fade = (1.0 - u).powi(1) * (u * 10.0).min(1.0);
        if fade <= 0.01 {
            continue;
        }
        match p.kind {
            PuffKind::Powder => {
                gfx.fill_ellipse(p.x, p.y, p.r * 2.0, p.r * 2.0, p.color, fade * 0.20);
                gfx.fill_ellipse(p.x, p.y, p.r, p.r, p.color, fade * 0.86);
            }
            PuffKind::Dust => {
                let tw = 0.68 + 0.32 * (p.age * 21.0 + (p.seed & 0xFF) as f32 * 0.07).sin();
                gfx.fill_ellipse(p.x, p.y, p.r * 1.25 * tw, p.r * 1.25 * tw, [0.95, 0.98, 1.0], fade * 0.90);
                if p.seed % 5 == 0 {
                    let s = p.r * 2.0 * tw;
                    gfx.line(p.x - s, p.y, p.x + s, p.y, p.color, fade * 0.75, 0.75);
                    gfx.line(p.x, p.y - s, p.x, p.y + s, p.color, fade * 0.75, 0.75);
                }
            }
            PuffKind::Glint => {
                let tw = (u * PI).sin().max(0.0);
                if tw > 0.05 {
                    draw_glint(gfx, p.x, p.y, p.r * (0.6 + 0.8 * tw), p.color, fade * tw);
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Aurora
// ---------------------------------------------------------------------------

fn draw_aurora(gfx: &Gfx, sim: &Sim) {
    if !(sim.fx_on && sim.fx.aurora) {
        return;
    }
    let env = sim.fx_env();
    if env <= 0.004 {
        return;
    }
    let vs = sim.vs;
    let left = vs.left as f32;
    let top = vs.top as f32;
    let w = vs.width() as f32;
    let h = vs.height() as f32;
    let t = sim.fx_age;

    struct Rib {
        by: f32,
        amp: f32,
        hfrac: f32,
        c1: [f32; 3],
        c2: [f32; 3],
        ph: f32,
        sp: f32,
        a: f32,
    }
    let ribs = [
        Rib { by: 0.085, amp: 0.032, hfrac: 0.30, c1: A_GREEN, c2: A_TEAL, ph: 0.3, sp: 0.55, a: 0.80 },
        Rib { by: 0.140, amp: 0.042, hfrac: 0.24, c1: [0.42, 0.96, 0.72], c2: [0.35, 0.62, 0.98], ph: 2.1, sp: 0.42, a: 0.60 },
        Rib { by: 0.052, amp: 0.026, hfrac: 0.20, c1: [0.50, 0.86, 0.85], c2: A_VIOLET, ph: 4.0, sp: 0.33, a: 0.50 },
        Rib { by: 0.182, amp: 0.045, hfrac: 0.15, c1: A_VIOLET, c2: A_ROSE, ph: 5.3, sp: 0.28, a: 0.36 },
    ];
    for (ri, rb) in ribs.iter().enumerate() {
        let f_top = |xr: f32| -> f32 {
            let xn = xr / w;
            top + h
                * (rb.by
                    + rb.amp
                        * ((xn * 1.3 + rb.ph + t * rb.sp * 0.13).sin() * 0.62
                            + (xn * 3.1 + rb.ph * 1.9 - t * rb.sp * 0.09).sin() * 0.26
                            + (xn * 6.7 + rb.ph * 0.7 + t * rb.sp * 0.21).sin() * 0.10))
        };
        let height_at = |xr: f32| -> f32 {
            let xn = xr / w;
            h * rb.hfrac
                * (0.72
                    + 0.22 * (xn * 1.7 + rb.ph + t * 0.15).sin()
                    + 0.10 * (xn * 5.3 + rb.ph * 2.0 - t * 0.22).sin())
        };
        let steps = 54;
        let mut top_pts: Vec<Vector2> = Vec::with_capacity(steps + 1);
        let mut bot_pts: Vec<Vector2> = Vec::with_capacity(steps + 1);
        for i in 0..=steps {
            let xr = -36.0 + (w + 72.0) * i as f32 / steps as f32;
            let yt = f_top(xr);
            let hb = height_at(xr).max(34.0);
            let yb = yt + hb * (0.88 + 0.12 * (xr * 0.004 + t * 0.5 + rb.ph).sin());
            top_pts.push(v2(left + xr, yt));
            bot_pts.push(v2(left + xr, yb));
        }
        let mut poly = top_pts;
        poly.extend(bot_pts.iter().rev().cloned());
        if let Some(geo) = gfx.make_geometry(&[poly]) {
            let y0 = top + h * rb.by - h * 0.07;
            let y1 = top + h * (rb.by + rb.hfrac + rb.amp + 0.05);
            let stops = [
                (0.0, [rb.c1[0], rb.c1[1], rb.c1[2], 0.0]),
                (0.30, [rb.c1[0], rb.c1[1], rb.c1[2], 0.50 * rb.a]),
                (0.64, [rb.c2[0], rb.c2[1], rb.c2[2], 0.37 * rb.a]),
                (1.0, [rb.c2[0], rb.c2[1], rb.c2[2], 0.0]),
            ];
            if let Some(br) = gfx.linear_gradient((0.0, y0), (0.0, y1), &stops) {
                gfx.fill_geometry_brush(&geo, &br, env);
            }
        }
        // Curtain rays: thin shimmering shafts.
        let nrays = 58usize;
        let mut figs: Vec<Vec<Vector2>> = Vec::with_capacity(nrays);
        for k in 0..nrays {
            let h1 = hash01((ri as u32) * 977 + (k as u32) * 131 + 7);
            let xr = (k as f32 + 0.2 + 0.6 * h1) / nrays as f32 * w;
            let wd = 1.3 + 4.2 * hash01((k as u32) * 17 + (ri as u32) * 53 + 3);
            let yt = f_top(xr);
            let len = height_at(xr) * (0.32 + 0.60 * hash01((k as u32) * 29 + (ri as u32) * 11 + 1));
            let sway = (xr * 0.011 + t * 0.45 + rb.ph).sin() * 9.0;
            figs.push(vec![
                v2(left + xr - wd * 0.5, yt + 3.0),
                v2(left + xr + wd * 0.5, yt + 3.0),
                v2(left + xr + wd * 1.5 + sway, yt + len),
                v2(left + xr - wd * 0.3 + sway, yt + len),
            ]);
        }
        if let Some(g2) = gfx.make_geometry(&figs) {
            gfx.fill_geometry(&g2, rb.c1, 0.065 * env);
        }
    }
}

fn draw_starfield(gfx: &Gfx, sim: &Sim) {
    if !(sim.fx_on && sim.fx.stars) {
        return;
    }
    let env = sim.fx_env();
    if env <= 0.004 {
        return;
    }
    let vs = sim.vs;
    let w = vs.width() as f32;
    let h = vs.height() as f32;
    let t = sim.fx_age + sim.time as f32 * 0.3;
    let left = vs.left as f32;
    let top = vs.top as f32;
    for i in 0..78u32 {
        let x = left + hash01(i * 2 + 1) * w;
        let y = top + hash01(i * 2 + 2) * h * 0.70;
        let r = 0.55 + 1.15 * hash01(i * 7 + 3);
        let tw = 0.30 + 0.70 * (t * (0.7 + hash01(i * 5) * 1.2) + i as f32 * 2.37).sin().powi(2);
        let a = env * tw;
        let warm = hash01(i * 11 + 5) < 0.25;
        let c = if warm { [1.0, 0.90, 0.72] } else { [0.86, 0.94, 1.0] };
        gfx.fill_ellipse(x, y, r * 2.6, r * 2.6, c, a * 0.13);
        gfx.fill_ellipse(x, y, r, r, c, a * 0.9);
        if i % 9 == 0 && tw > 0.55 {
            let s = 2.2 + 2.4 * tw;
            gfx.line(x - s, y, x + s, y, c, a * 0.7, 0.75);
            gfx.line(x, y - s, x, y + s, c, a * 0.7, 0.75);
        }
    }
}

fn draw_meteors(gfx: &Gfx, sim: &Sim) {
    if sim.meteors.is_empty() {
        return;
    }
    let env = sim.fx_env();
    for m in &sim.meteors {
        let p = (m.age / m.life).clamp(0.0, 1.0);
        let fade = (1.0 - p).powf(0.85) * (p * 14.0).min(1.0) * env;
        if fade <= 0.01 {
            continue;
        }
        let sp = (m.vx * m.vx + m.vy * m.vy).sqrt().max(1.0);
        let (ux, uy) = (m.vx / sp, m.vy / sp);
        let c = match m.hue {
            0 => [1.0, 0.92, 0.76],
            1 => [0.78, 0.92, 1.0],
            _ => GOLD,
        };
        let len = m.len * (0.55 + 0.45 * (p * PI).sin());
        let segs = 7;
        for s in 0..segs {
            let f0 = s as f32 / segs as f32;
            let f1 = (s + 1) as f32 / segs as f32;
            let x0 = m.x - ux * len * f0;
            let y0 = m.y - uy * len * f0;
            let x1 = m.x - ux * len * f1;
            let y1 = m.y - uy * len * f1;
            gfx.line(x0, y0, x1, y1, c, fade * (1.0 - f1).powf(1.4) * 0.85, 2.2 * (1.0 - f1 * 0.6));
        }
        gfx.fill_ellipse(m.x, m.y, 8.0, 8.0, c, fade * 0.18);
        gfx.fill_ellipse(m.x, m.y, 2.6, 2.6, WHITE, fade * 0.95);
    }
}

fn draw_fireflies(gfx: &Gfx, sim: &Sim) {
    if !(sim.fx_on && sim.fx.fireflies) {
        return;
    }
    let env = sim.fx_env();
    if env <= 0.004 {
        return;
    }
    let vs = sim.vs;
    let w = vs.width() as f32;
    let h = vs.height() as f32;
    let left = vs.left as f32;
    let top = vs.top as f32;
    let t = sim.fx_age;
    let c = [1.0, 0.80, 0.40];
    for i in 0..26u32 {
        let seed = i * 37 + 5;
        let bx = left + (0.04 + 0.92 * hash01(seed)) * w;
        let cycle = 7.0 + 5.0 * hash01(seed + 1);
        let ph = (t / cycle + hash01(seed + 2)).fract();
        let span = h * 0.55;
        let by = top + h * 0.98 - ph * span;
        let x = bx + (t * (0.35 + 0.3 * hash01(seed + 3)) + i as f32).sin() * 46.0 + (t * 1.1 + i as f32 * 2.0).sin() * 9.0;
        let y = by + (t * 0.8 + i as f32 * 1.7).sin() * 14.0;
        let fade = (ph * 9.0).min(1.0) * ((1.0 - ph) * 6.0).min(1.0);
        let pulse = 0.35 + 0.65 * (t * (1.6 + hash01(seed + 4)) + i as f32 * 2.1).sin().powi(2);
        let a = env * fade * pulse;
        if a < 0.02 {
            continue;
        }
        let r = 1.6 + 1.2 * hash01(seed + 5);
        gfx.fill_ellipse(x, y, r * 5.5, r * 5.5, c, a * 0.09);
        gfx.fill_ellipse(x, y, r * 2.8, r * 2.8, c, a * 0.20);
        gfx.fill_ellipse(x, y, r, r, [1.0, 0.94, 0.74], a * 0.95);
    }
}

fn draw_lanterns(gfx: &Gfx, sim: &Sim) {
    if !(sim.fx_on && sim.fx.lanterns) {
        return;
    }
    let env = sim.fx_env();
    if env <= 0.004 {
        return;
    }
    let vs = sim.vs;
    let w = vs.width() as f32;
    let h = vs.height() as f32;
    let left = vs.left as f32;
    let bottom = vs.bottom as f32;
    let t = sim.fx_age;
    for i in 0..7u32 {
        let seed = i * 53 + 11;
        let speed = 0.042 + 0.022 * hash01(seed);
        let ph = (t * speed + hash01(seed + 1)).fract();
        let bx = left + (0.07 + 0.86 * hash01(seed + 2)) * w + (t * 0.45 + i as f32 * 1.3).sin() * 38.0;
        let y = bottom + 70.0 - ph * (h + 160.0);
        let fade = (ph * 8.0).min(1.0) * ((1.0 - ph) * 5.0).min(1.0);
        let a = env * fade;
        if a < 0.02 {
            continue;
        }
        let size = 15.0 + 9.0 * hash01(seed + 3);
        let sw = (t * 0.9 + i as f32 * 1.7).sin() * 0.10;
        let m = Matrix3x2::rotation(sw) * Matrix3x2::translation(bx, y) * gfx.base_transform();
        gfx.set_transform(&m);
        // halo
        gfx.fill_ellipse(0.0, 0.0, size * 4.0, size * 4.0, [1.0, 0.58, 0.22], a * 0.055);
        gfx.fill_ellipse(0.0, 0.0, size * 2.3, size * 2.3, [1.0, 0.64, 0.26], a * 0.12);
        // body
        let bw = size * 0.86;
        let bh = size * 1.12;
        gfx.fill_round_rect(-bw * 0.5, -bh * 0.5, bw, bh, bw * 0.34, bw * 0.34, [0.98, 0.64, 0.30], a * 0.92);
        gfx.fill_round_rect(-bw * 0.32, -bh * 0.28, bw * 0.64, bh * 0.56, bw * 0.26, bw * 0.26, [1.0, 0.86, 0.54], a * 0.82);
        gfx.fill_ellipse(0.0, bh * 0.06, bw * 0.17, bh * 0.2, [1.0, 0.96, 0.82], a * 0.85);
        // caps
        gfx.fill_round_rect(-bw * 0.34, -bh * 0.5 - 2.0, bw * 0.68, 3.2, 1.4, 1.4, [0.42, 0.22, 0.10], a * 0.85);
        gfx.fill_round_rect(-bw * 0.34, bh * 0.5 - 1.2, bw * 0.68, 3.2, 1.4, 1.4, [0.42, 0.22, 0.10], a * 0.85);
        gfx.line(0.0, bh * 0.5 + 2.0, 0.0, bh * 0.5 + 12.0, [0.42, 0.22, 0.10], a * 0.7, 1.1);
        gfx.reset_transform();
    }
}

fn draw_fairy_lights(gfx: &Gfx, sim: &Sim) {
    if !(sim.fx_on && sim.fx.fairy_lights) {
        return;
    }
    let env = sim.fx_env();
    if env <= 0.004 {
        return;
    }
    let vs = sim.vs;
    let left = vs.left as f32;
    let top = vs.top as f32;
    let w = vs.width() as f32;
    let h = vs.height() as f32;
    let t = sim.fx_age;
    let swags = ((w / 460.0).round() as i32).clamp(2, 7) as f32;
    let sag = (h * 0.050).clamp(34.0, 62.0);
    let curve = |frac: f32| -> (f32, f32) {
        let x = left + w * frac;
        let s = (frac * swags * PI).sin(); // 0 at anchors, 1 at swag middle
        let y = top + 14.0 + sag * s.abs().powf(0.9) + (frac * 17.0 + t * 0.25).sin() * 1.5;
        (x, y)
    };
    // wire
    let mut wire: Vec<Vector2> = Vec::with_capacity(121);
    for i in 0..=120 {
        let (x, y) = curve(i as f32 / 120.0);
        wire.push(v2(x, y));
    }
    gfx.fill_polyline(&wire, [0.07, 0.11, 0.16], 0.40 * env, 2.2);
    gfx.fill_polyline(&wire, [0.80, 0.86, 0.94], 0.35 * env, 1.0);
    // bulbs
    let palette = [
        [1.0, 0.82, 0.45],
        [1.0, 0.42, 0.40],
        [0.45, 0.96, 0.68],
        [0.50, 0.82, 1.0],
        [1.0, 0.55, 0.78],
    ];
    let total_swags = swags as i32;
    let per = 7;
    let mut idx = 0usize;
    for s in 0..total_swags {
        for k in 1..=per {
            let f = k as f32 / (per as f32 + 1.0);
            let frac = (s as f32 + f) / swags;
            if frac >= 1.0 {
                continue;
            }
            let (x, y) = curve(frac);
            let c = palette[(idx + s as usize) % palette.len()];
            let pulse = 0.55 + 0.45 * (t * 2.1 + idx as f32 * 1.37).sin().powi(2);
            let a = env * (0.55 + 0.45 * pulse);
            gfx.line(x, y - 1.0, x, y + 4.0, [0.10, 0.13, 0.18], env * 0.8, 2.2);
            gfx.fill_ellipse(x, y + 9.0, 14.0, 14.0, c, a * 0.10);
            gfx.fill_ellipse(x, y + 9.0, 7.5, 7.5, c, a * 0.20);
            gfx.fill_ellipse(x, y + 9.0, 4.0, 5.2, c, a * 0.95);
            gfx.fill_ellipse(x - 1.0, y + 7.5, 1.5, 1.8, [1.0, 1.0, 1.0], a * 0.7);
            idx += 1;
        }
    }
}

fn draw_fireworks(gfx: &Gfx, sim: &Sim) {
    if sim.fw_parts.is_empty() {
        return;
    }
    let env = sim.fx_env();
    for p in &sim.fw_parts {
        let q = (p.age / p.life).clamp(0.0, 1.0);
        let fade = (1.0 - q).powf(1.35) * (q * 16.0).min(1.0) * env;
        if fade <= 0.01 {
            continue;
        }
        let tw = 0.76 + 0.24 * (p.age * 34.0 + p.vx * 0.05).sin();
        let a = (fade * tw * 1.15).clamp(0.0, 1.0);
        gfx.line(p.x - p.vx * 0.062, p.y - p.vy * 0.062, p.x, p.y, p.color, a * 0.72, p.size * 1.15);
        gfx.fill_ellipse(p.x, p.y, p.size * 3.1, p.size * 3.1, p.color, a * 0.13);
        gfx.fill_ellipse(p.x, p.y, p.size * (1.0 - 0.22 * q), p.size * (1.0 - 0.22 * q), [1.0, 0.99, 0.96], a * 0.62);
        gfx.fill_ellipse(p.x, p.y, p.size * (1.0 - 0.22 * q) * 0.7, p.size * (1.0 - 0.22 * q) * 0.7, p.color, a);
    }
}

// ---------------------------------------------------------------------------
// Santa's sleigh (Christmas Eve / Christmas Day)
// ---------------------------------------------------------------------------

fn ellipse_poly(cx: f32, cy: f32, rx: f32, ry: f32, rot: f32, n: usize) -> Vec<Vector2> {
    let (s, c) = (rot.sin(), rot.cos());
    (0..n)
        .map(|i| {
            let a = i as f32 / n as f32 * TAU;
            let x = rx * a.cos();
            let y = ry * a.sin();
            v2(cx + x * c - y * s, cy + x * s + y * c)
        })
        .collect()
}

fn draw_santa(gfx: &Gfx, sim: &Sim) {
    if !(sim.fx_on && sim.fx.santa) {
        return;
    }
    let env = sim.fx_env();
    if env <= 0.004 {
        return;
    }
    let vs = sim.vs;
    let w = vs.width() as f32;
    let h = vs.height() as f32;
    let start = 1.6f32;
    let end = (sim.fx.duration - 3.6).max(start + 6.0);
    if sim.fx_age < start || sim.fx_age > end {
        return;
    }
    let p = ((sim.fx_age - start) / (end - start)).clamp(0.0, 1.0);
    let alpha = env * smoothstep(0.0, 0.045, p) * smoothstep(1.0, 0.955, p);
    if alpha <= 0.01 {
        return;
    }
    let s = (h / 1080.0).clamp(0.72, 1.45) * 0.92;
    let ox = vs.left as f32 - 360.0 * s + p * (w + 740.0 * s);
    let oy = vs.top as f32 + h * 0.235 + (p * PI).sin() * h * 0.075 + (sim.fx_age * 1.7).sin() * 7.0;
    let run = sim.fx_age * 7.5;
    let tf = |lx: f32, ly: f32| -> Vector2 { v2(ox + lx * s, oy + ly * s) };

    let mut fills: Vec<Vec<Vector2>> = Vec::new();
    let mut lines: Vec<Vec<Vector2>> = Vec::new();

    // --- Glow halo behind the whole team ---
    let glow = vec![ellipse_poly(ox + 20.0 * s, oy + 8.0 * s, 150.0 * s, 60.0 * s, 0.0, 18)];
    if let Some(g) = gfx.make_geometry(&glow) {
        gfx.fill_geometry(&g, [1.0, 0.78, 0.42], 0.13 * alpha);
    }

    // --- Star dust trailing the sleigh ---
    for k in 0..22u32 {
        let hy = hash01(k * 29 + 7);
        let lag = 96.0 + k as f32 * 13.5 + (run * 2.2 + k as f32).sin() * 4.0;
        let tx = ox - lag * s;
        let ty = oy + (hy - 0.45) * 52.0 * s + (run * 1.4 + k as f32 * 1.3).sin() * 9.0 * s;
        let tw = 0.35 + 0.65 * (sim.fx_age * 4.6 + k as f32 * 1.9).sin().powi(2);
        let c = if k % 3 == 0 { GOLD } else { [0.95, 0.98, 1.0] };
        draw_glint(gfx, tx, ty, (1.4 + 1.8 * hash01(k * 7 + 1)) * tw, c, alpha * (0.45 + 0.5 * tw));
    }

    // --- Reindeer ---
    let deer: [(f32, f32); 4] = [(118.0, 0.0), (184.0, 1.1), (250.0, 2.2), (316.0, 3.3)];
    for (i, &(dx, phase)) in deer.iter().enumerate() {
        let bob = (run * 0.92 + phase).sin() * 8.0;
        let dx0 = ox + dx * s;
        let dy0 = oy - 14.0 * s + bob * s;
        let rd = |lx: f32, ly: f32| -> Vector2 { v2(dx0 + lx * s, dy0 + ly * s) };
        // bodies
        let body = ellipse_poly(dx0 - 4.0 * s, dy0, 24.0 * s, 9.5 * s, -0.06, 16);
        fills.push(body);
        let neck = vec![rd(12.0, -3.0), rd(19.0, -21.0), rd(27.0, -25.0), rd(33.0, -20.0), rd(27.0, -3.0)];
        fills.push(neck);
        let head = ellipse_poly(dx0 + 31.0 * s, dy0 - 21.0 * s, 10.5 * s, 5.4 * s, -0.18, 12);
        fills.push(head);
        let ear = vec![rd(24.0, -26.0), rd(25.5, -34.0), rd(30.0, -26.5)];
        fills.push(ear);
        let tail = ellipse_poly(dx0 - 27.0 * s, dy0 - 3.0 * s, 6.5 * s, 4.0 * s, 0.5, 8);
        fills.push(tail);
        // legs (galloping)
        for (li, (hip_x, hip_y, ph_off, front)) in [
            (12.0f32, 4.0f32, 0.0f32, true),
            (7.0f32, 5.0f32, PI, true),
            (-16.0f32, 4.0f32, PI + 0.5, false),
            (-10.0f32, 5.0f32, 0.5, false),
        ]
        .iter()
        .enumerate()
        {
            let sw = (run * 1.55 + phase + ph_off).sin();
            let lift = (run * 1.55 + phase + ph_off).cos();
            let kx = hip_x + if *front { sw * 11.0 } else { sw * 9.0 } - 2.0;
            let ky = hip_y + 10.0 - lift * 2.5;
            let fx = kx + sw * 7.0 + 2.0;
            let fy = ky + 10.0 + lift * 3.0;
            let w0 = if li % 2 == 0 { 3.4 } else { 2.8 };
            lines.push(vec![rd(*hip_x, *hip_y), rd(kx, ky)]);
            lines.push(vec![rd(kx, ky), rd(fx, fy)]);
            let _ = w0;
        }
        // antlers
        let antler_a = vec![rd(27.0, -25.0), rd(24.0, -35.0), rd(20.0, -44.0)];
        let antler_b = vec![rd(31.0, -25.5), rd(30.5, -35.0), rd(34.0, -44.0)];
        let twig1 = vec![rd(24.5, -34.0), rd(31.0, -41.0)];
        let twig2 = vec![rd(22.0, -40.0), rd(16.0, -42.0)];
        let twig3 = vec![rd(31.0, -35.0), rd(38.0, -39.0)];
        lines.extend([antler_a, antler_b, twig1, twig2, twig3]);
        // harness collar
        let collar = vec![rd(16.0, -17.0), rd(22.0, -7.0)];
        lines.push(collar);
        // Rudolph's nose
        if i == 3 {
            let nx = dx0 + 41.5 * s;
            let ny = dy0 - 19.5 * s;
            gfx.fill_ellipse(nx, ny, 13.0 * s, 13.0 * s, [1.0, 0.30, 0.22], 0.14 * alpha);
            gfx.fill_ellipse(nx, ny, 3.4 * s, 3.4 * s, [1.0, 0.42, 0.30], 0.95 * alpha);
            gfx.fill_ellipse(nx - 0.8 * s, ny - 0.8 * s, 1.2 * s, 1.2 * s, [1.0, 0.86, 0.76], alpha);
        }
        // rein line to the next deer / sleigh
        let from = if i == 0 { tf(48.0, -16.0) } else {
            let (pdx, pph) = deer[i - 1];
            let pbob = (run * 0.92 + pph).sin() * 8.0;
            v2(ox + (pdx + 39.0) * s, oy - 14.0 * s + pbob * s - 21.0 * s)
        };
        let sag = 14.0 * s + ((run * 2.0 + phase).sin() * 5.0 * s);
        lines.push(vec![from, v2((from.X + dx0 + 27.0 * s) * 0.5, (from.Y + dy0 - 22.0 * s) * 0.5 + sag), v2(dx0 + 27.0 * s, dy0 - 22.0 * s)]);
    }

    // --- Sleigh and Santa ---
    let rx = |lx: f32, ly: f32| -> Vector2 { tf(lx, ly) };
    // main curled sleigh body
    let body = vec![
        rx(46.0, -14.0), rx(28.0, -17.0), rx(6.0, -9.0), rx(-26.0, -13.0), rx(-40.0, -30.0),
        rx(-55.0, -48.0), rx(-72.0, -47.0), rx(-77.0, -24.0), rx(-70.0, -4.0), rx(-56.0, 12.0),
        rx(28.0, 14.0), rx(46.0, 2.0),
    ];
    fills.push(body);
    // cargo sack
    fills.push(ellipse_poly(ox + (-16.0) * s, oy + (-25.0) * s, 20.0 * s, 15.5 * s, 0.1, 14));
    fills.push(ellipse_poly(ox + (-6.0) * s, oy + (-39.0) * s, 8.0 * s, 6.5 * s, -0.3, 10));
    // little gift box
    fills.push(vec![rx(-2.0, -20.0), rx(12.0, -24.0), rx(15.0, -10.0), rx(0.0, -8.0)]);
    // Santa: coat, head, hat
    fills.push(ellipse_poly(ox + (-38.0) * s, oy + (-37.0) * s, 12.0 * s, 13.0 * s, 0.15, 12));
    fills.push(ellipse_poly(ox + (-35.0) * s, oy + (-52.0) * s, 7.5 * s, 7.5 * s, 0.0, 12));
    fills.push(vec![rx(-43.0, -56.0), rx(-28.0, -57.0), rx(-25.0, -72.0), rx(-42.0, -66.0)]);
    fills.push(ellipse_poly(ox + (-24.5) * s, oy + (-72.0) * s, 3.4 * s, 3.4 * s, 0.0, 8));
    // runner + struts
    let runner = vec![rx(-90.0, 30.0), rx(-74.0, 36.0), rx(46.0, 36.0), rx(66.0, 31.0), rx(78.0, 21.0), rx(82.0, 12.0), rx(78.0, 10.0)];
    let strut_a = vec![rx(-52.0, 13.0), rx(-54.0, 34.0)];
    let strut_b = vec![rx(24.0, 14.0), rx(24.0, 34.0)];

    // Render: ink shadow/outline then warm gold fill.
    let ink = INK;
    if let Some(g) = gfx.make_lines(&lines) {
        gfx.stroke_lines(&g, ink, 0.62 * alpha, 5.0 * s);
    }
    let mut all_lines = lines;
    all_lines.push(runner);
    all_lines.push(strut_a);
    all_lines.push(strut_b);
    if let Some(g) = gfx.make_lines(&all_lines) {
        gfx.stroke_lines(&g, [1.0, 0.88, 0.64], 0.96 * alpha, 2.6 * s);
    }
    if let Some(g) = gfx.make_geometry(&fills) {
        gfx.stroke_geometry(&g, ink, 0.60 * alpha, 4.0 * s);
        gfx.fill_geometry(&g, [1.0, 0.89, 0.68], 0.97 * alpha);
    }
    // subtle inner glow highlights on the sleigh
    gfx.fill_ellipse(ox + (-54.0) * s, oy + (-33.0) * s, 12.0 * s, 7.0 * s, [1.0, 0.98, 0.90], 0.35 * alpha);
    // harness bells
    for k in 0..4 {
        let bx = ox + (84.0 + k as f32 * 66.0) * s;
        let by = oy + (2.0 + (run * 0.92 + k as f32 * 1.1).sin() * 8.0) * s;
        gfx.fill_ellipse(bx, by, 3.0 * s, 3.0 * s, GOLD, 0.9 * alpha);
    }
}

// ---------------------------------------------------------------------------
// Card + toast
// ---------------------------------------------------------------------------

fn draw_ui(gfx: &Gfx, sim: &Sim, ui: &Ui) {
    let vs = sim.vs;
    let work = crate::win::primary_work_area();
    let work = if work.intersect(&vs).is_empty() { vs } else { work };
    let card_w = 424.0f32;
    let card_h = 138.0f32;
    let card_x = (work.right as f32) - card_w - 18.0;
    let card_y = (work.bottom as f32) - card_h - 16.0;

    if let Some(c) = &ui.card {
        let a_in = smoothstep(0.0, 0.32, c.age);
        let a_out = smoothstep(0.0, 0.65, c.dur - c.age);
        let alpha = a_in * a_out;
        if alpha > 0.004 {
            let slide = (1.0 - ease_out((c.age / 0.55).clamp(0.0, 1.0))) * 28.0 + (1.0 - smoothstep(0.0, 0.65, c.dur - c.age)) * 16.0;
            draw_card(gfx, c, card_x, card_y + slide, card_w, card_h, alpha, sim.time as f32);
        }
    }
    if let Some(t) = &ui.toast {
        let a_in = smoothstep(0.0, 0.22, t.age);
        let a_out = smoothstep(0.0, 0.45, t.dur - t.age);
        let alpha = a_in * a_out;
        if alpha > 0.004 {
            let slide = (1.0 - ease_out((t.age / 0.32).clamp(0.0, 1.0))) * 14.0;
            let tw = 356.0f32;
            let th = 42.0f32;
            let tx = (work.right as f32) - tw - 18.0;
            let base_y = if ui.card_visible() { card_y - th - 10.0 } else { (work.bottom as f32) - th - 14.0 };
            let ty = base_y + slide;
            // soft shadow, then the glass pill itself (drawn with controllable alpha)
            gfx.fill_round_rect(tx - 1.0, ty - 2.0 + 2.0, tw + 2.0, th + 4.0, th * 0.5 + 1.0, th * 0.5 + 1.0, INK, 0.26 * alpha);
            draw_toast_inner(gfx, t, tx, ty, tw, th, alpha);
        }
    }
}

fn draw_toast_inner(gfx: &Gfx, t: &Toast, tx: f32, ty: f32, tw: f32, th: f32, alpha: f32) {
    // Because gradient brushes can't fade, the toast uses solid rounded layers with alpha.
    gfx.fill_round_rect(tx, ty, tw, th, th * 0.5, th * 0.5, [0.085, 0.145, 0.275], 0.95 * alpha);
    gfx.fill_round_rect(tx + 1.0, ty + 1.0, tw - 2.0, th * 0.5, th * 0.25, th * 0.25, [0.25, 0.38, 0.62], 0.20 * alpha);
    gfx.stroke_round_rect(tx + 0.5, ty + 0.5, tw - 1.0, th - 1.0, th * 0.5, th * 0.5, WHITE, 0.16 * alpha, 1.0);
    // small snowflake glyph
    let cx = tx + 24.0;
    let cy = ty + th * 0.5;
    draw_mini_flake(gfx, cx, cy, 7.2, GOLD, 0.95 * alpha);
    gfx.draw_text(&t.text, &gfx.tf_toast, tx + 42.0, ty + 11.0, tw - 56.0, 22.0, [0.93, 0.96, 1.0], 0.97 * alpha);
}

fn draw_mini_flake(gfx: &Gfx, cx: f32, cy: f32, r: f32, c: [f32; 3], a: f32) {
    for k in 0..6 {
        let ang = k as f32 * PI / 3.0 + PI / 6.0;
        let (s, co) = (ang.sin(), ang.cos());
        gfx.line(cx, cy, cx + co * r, cy + s * r, c, a, 1.25);
        let bx = cx + co * r * 0.62;
        let by = cy + s * r * 0.62;
        for side in [-1.0f32, 1.0] {
            let a2 = ang + side * 0.95;
            gfx.line(bx, by, bx + a2.cos() * r * 0.34, by + a2.sin() * r * 0.34, c, a, 1.05);
        }
    }
    gfx.fill_ellipse(cx, cy, 1.6, 1.6, WHITE, a);
}

fn draw_card(gfx: &Gfx, c: &Card, x: f32, y: f32, w: f32, h: f32, alpha: f32, _time: f32) {
    // soft layered shadow
    gfx.fill_round_rect(x - 3.0, y + 2.0, w + 6.0, h + 8.0, 28.0, 28.0, [0.02, 0.04, 0.09], 0.16 * alpha);
    gfx.fill_round_rect(x - 1.0, y + 4.0, w + 2.0, h + 3.0, 24.0, 24.0, [0.02, 0.04, 0.09], 0.30 * alpha);
    // deep-winter glass body
    if let Some(br) = gfx.linear_gradient((x, y), (x + w * 0.25, y + h), &[
        (0.0, [0.125, 0.215, 0.40, 0.97]),
        (0.48, [0.075, 0.14, 0.285, 0.96]),
        (1.0, [0.042, 0.080, 0.175, 0.965]),
    ]) {
        unsafe { br.SetOpacity(alpha); }
        gfx.fill_round_rect_brush(x, y, w, h, 24.0, 24.0, &br);
    }
    // top sheen
    if let Some(br) = gfx.linear_gradient((x, y), (x, y + h * 0.55), &[
        (0.0, [0.55, 0.72, 1.0, 0.16]),
        (1.0, [0.55, 0.72, 1.0, 0.0]),
    ]) {
        unsafe { br.SetOpacity(alpha); }
        gfx.fill_round_rect_brush(x + 1.5, y + 1.5, w - 3.0, h * 0.5, 22.0, 22.0, &br);
    }
    // rim
    gfx.stroke_round_rect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, 23.5, 23.5, [0.78, 0.87, 1.0], 0.24 * alpha, 1.2);
    gfx.stroke_round_rect(x + 1.9, y + 1.9, w - 3.8, h - 3.8, 22.3, 22.3, WHITE, 0.05 * alpha, 1.0);

    // fine gold rule + medallion
    let mx = x + 66.0;
    let my = y + h * 0.5 + 1.0;
    let mr = 37.0;
    gfx.fill_ellipse(mx, my, mr + 7.0, mr + 7.0, [0.45, 0.68, 1.0], 0.08 * alpha);
    if let Some(br) = gfx.linear_gradient((mx, my - mr), (mx, my + mr), &[
        (0.0, [0.20, 0.35, 0.62, 0.92]),
        (0.55, [0.10, 0.20, 0.40, 0.92]),
        (1.0, [0.055, 0.11, 0.24, 0.94]),
    ]) {
        // round "medallion" clipped via a small rounded-rect fill
        // D2D can't fill ellipse with linear brush directly, so build an ellipse geometry.
        if let Some(geo) = gfx.make_geometry(&[ellipse_poly(mx, my, mr, mr, 0.0, 44)]) {
            gfx.fill_geometry_brush(&geo, &br, alpha);
        }
    }
    gfx.stroke_ellipse(mx, my, mr, mr, GOLD, 0.55 * alpha, 1.3);
    gfx.stroke_ellipse(mx, my, mr - 3.5, mr - 3.5, [0.78, 0.90, 1.0], 0.16 * alpha, 0.9);
    draw_ornament(gfx, c.surprise.ornament, mx, my, mr - 4.0, alpha);

    // text block
    let tx = x + 118.0;
    gfx.draw_text(&c.eyebrow, &gfx.tf_label, tx, y + 19.0, w - 136.0, 16.0, [1.0, 0.84, 0.56], 0.96 * alpha);
    gfx.draw_text(c.surprise.title, &gfx.tf_title, tx - 1.0, y + 35.0, w - 136.0, 36.0, WHITE, 0.98 * alpha);
    gfx.draw_text(c.surprise.wish, &gfx.tf_wish, tx, y + 79.0, w - 138.0, 40.0, [0.80, 0.875, 0.965], 0.94 * alpha);
    // tiny corner sparkle
    draw_glint(gfx, x + w - 24.0, y + 24.0, 3.0, GOLD, 0.55 * alpha);
    gfx.fill_ellipse(x + w - 39.0, y + 15.0, 1.1, 1.1, WHITE, 0.55 * alpha);
}

fn draw_ornament(gfx: &Gfx, ornament: Ornament, cx: f32, cy: f32, r: f32, alpha: f32) {
    let a = alpha;
    match ornament {
        Ornament::Snowflake => {
            draw_mini_flake(gfx, cx, cy, r * 0.74, [0.93, 0.97, 1.0], a);
            gfx.fill_ellipse(cx, cy, 3.6, 3.6, GOLD, a);
            draw_glint(gfx, cx + r * 0.62, cy - r * 0.62, 3.2, GOLD, 0.8 * a);
        }
        Ornament::Star => {
            // five-point star
            let mut pts = Vec::new();
            for i in 0..10 {
                let ang = -PI / 2.0 + i as f32 * PI / 5.0;
                let rr = if i % 2 == 0 { r * 0.74 } else { r * 0.32 };
                pts.push(v2(cx + ang.cos() * rr, cy + ang.sin() * rr));
            }
            gfx.fill_ellipse(cx, cy, r * 0.85, r * 0.85, GOLD, 0.14 * a);
            gfx.fill_polygon(&pts, GOLD, 0.96 * a);
            gfx.fill_ellipse(cx - r * 0.12, cy - r * 0.14, r * 0.16, r * 0.16, [1.0, 0.98, 0.88], 0.8 * a);
            draw_glint(gfx, cx + r * 0.66, cy - r * 0.56, 3.4, WHITE, 0.8 * a);
            draw_glint(gfx, cx - r * 0.68, cy + r * 0.42, 2.2, WHITE, 0.55 * a);
        }
        Ornament::Aurora => {
            let waves = [
                (A_GREEN, 0.15, -0.22, 3.4, 0.95),
                (A_TEAL, -0.05, 0.03, 3.0, 0.85),
                (A_VIOLET, -0.32, 0.28, 2.8, 0.85),
                (A_ROSE, -0.5, 0.45, 2.2, 0.65),
            ];
            for (ci, (col, y0, amp, sw, al)) in waves.iter().enumerate() {
                let mut pts = Vec::new();
                for i in 0..=18 {
                    let u = i as f32 / 18.0;
                    let px = cx - r * 0.78 + u * r * 1.56;
                    let py = cy + r * (*y0) + (u * PI * 2.1 + ci as f32 * 1.2).sin() * r * amp;
                    pts.push(v2(px, py));
                }
                gfx.fill_polyline(&pts, *col, 0.22 * al * a, sw * 2.6);
                gfx.fill_polyline(&pts, *col, 0.95 * al * a, sw * 0.62);
            }
            draw_glint(gfx, cx + r * 0.42, cy - r * 0.48, 3.0, WHITE, 0.85 * a);
            gfx.fill_ellipse(cx - r * 0.46, cy - r * 0.36, 1.3, 1.3, WHITE, 0.7 * a);
        }
        Ornament::Lantern => {
            gfx.fill_ellipse(cx, cy + 2.0, r * 0.85, r * 0.85, [1.0, 0.58, 0.22], 0.16 * a);
            let bw = r * 0.56;
            let bh = r * 0.80;
            gfx.fill_round_rect(cx - bw * 0.5, cy - bh * 0.5 + 2.0, bw, bh, bw * 0.34, bw * 0.34, [0.98, 0.64, 0.30], 0.95 * a);
            gfx.fill_round_rect(cx - bw * 0.31, cy - bh * 0.28 + 2.0, bw * 0.62, bh * 0.56, bw * 0.25, bw * 0.25, [1.0, 0.86, 0.54], 0.86 * a);
            gfx.fill_ellipse(cx, cy + bh * 0.08, bw * 0.16, bh * 0.2, [1.0, 0.97, 0.84], 0.9 * a);
            gfx.fill_round_rect(cx - bw * 0.34, cy - bh * 0.5, bw * 0.68, 3.0, 1.2, 1.2, [0.42, 0.22, 0.10], 0.9 * a);
            gfx.fill_round_rect(cx - bw * 0.34, cy + bh * 0.5, bw * 0.68, 3.0, 1.2, 1.2, [0.42, 0.22, 0.10], 0.9 * a);
            gfx.line(cx, cy + bh * 0.5 + 3.0, cx, cy + bh * 0.5 + 11.0, [0.42, 0.22, 0.10], 0.8 * a, 1.2);
            draw_glint(gfx, cx - r * 0.52, cy - r * 0.42, 2.3, GOLD, 0.7 * a);
        }
        Ornament::Crystal => {
            // faceted ice crystal / gem
            let pts_outer = [v2(cx, cy - r * 0.78), v2(cx + r * 0.56, cy - r * 0.08), v2(cx, cy + r * 0.78), v2(cx - r * 0.56, cy - r * 0.08)];
            gfx.fill_ellipse(cx, cy, r * 0.86, r * 0.86, ICE, 0.12 * a);
            gfx.fill_polygon(&pts_outer, [0.72, 0.88, 1.0], 0.94 * a);
            gfx.fill_polygon(&[v2(cx, cy - r * 0.78), v2(cx, cy - r * 0.08), v2(cx - r * 0.56, cy - r * 0.08)], WHITE, 0.9 * a);
            gfx.fill_polygon(&[v2(cx, cy - r * 0.08), v2(cx + r * 0.56, cy - r * 0.08), v2(cx, cy + r * 0.78)], [0.58, 0.78, 0.98], 0.9 * a);
            gfx.fill_polygon(&[v2(cx, cy - r * 0.08), v2(cx - r * 0.56, cy - r * 0.08), v2(cx, cy + r * 0.78)], [0.84, 0.94, 1.0], 0.9 * a);
            draw_glint(gfx, cx + r * 0.48, cy - r * 0.56, 3.4, WHITE, 0.95 * a);
            draw_glint(gfx, cx - r * 0.58, cy + r * 0.38, 2.2, GOLD, 0.8 * a);
        }
        Ornament::Lights => {
            let mut pts = Vec::new();
            for i in 0..=16 {
                let u = i as f32 / 16.0;
                let px = cx - r * 0.78 + u * r * 1.56;
                let py = cy - r * 0.28 + (u * PI).sin() * r * 0.62;
                pts.push(v2(px, py));
            }
            gfx.fill_polyline(&pts, [0.78, 0.86, 0.96], 0.65 * a, 1.5);
            let cols = [[1.0, 0.82, 0.45], [1.0, 0.45, 0.42], [0.48, 0.96, 0.68], [0.52, 0.84, 1.0]];
            for (k, u) in [0.16f32, 0.38, 0.62, 0.84].iter().enumerate() {
                let px = cx - r * 0.78 + u * r * 1.56;
                let py = cy - r * 0.28 + (u * PI).sin() * r * 0.62 + 5.5;
                let col = cols[k % cols.len()];
                gfx.fill_ellipse(px, py, 12.0, 12.0, col, 0.18 * a);
                gfx.fill_ellipse(px, py, 4.6, 5.6, col, 0.96 * a);
                gfx.fill_ellipse(px - 1.2, py - 1.5, 1.5, 1.7, WHITE, 0.75 * a);
            }
        }
        Ornament::Sleigh => {
            // tiny golden sleigh with star trail
            let m = Matrix3x2::scale(1.05, 1.05) * Matrix3x2::translation(cx - r * 0.08, cy + r * 0.04) * gfx.base_transform();
            gfx.set_transform(&m);
            let s = r * 0.62;
            let mut body = vec![
                v2(0.86 * s, -0.10 * s), v2(0.46 * s, -0.30 * s), v2(0.05 * s, -0.10 * s), v2(-0.55 * s, -0.34 * s),
                v2(-0.86 * s, -0.92 * s), v2(-1.12 * s, -0.54 * s), v2(-0.96 * s, 0.20 * s), v2(0.56 * s, 0.22 * s),
            ];
            body.push(v2(0.88 * s, 0.04 * s));
            gfx.fill_polygon(&body, GOLD, 0.97 * a);
            let runner = vec![v2(-1.18 * s, 0.58 * s), v2(-0.88 * s, 0.72 * s), v2(0.72 * s, 0.72 * s), v2(1.06 * s, 0.52 * s), v2(1.12 * s, 0.30 * s)];
            gfx.fill_polyline(&runner, GOLD, 0.96 * a, 2.3);
            gfx.line(-0.72 * s, 0.24 * s, -0.76 * s, 0.68 * s, GOLD, 0.95 * a, 2.0);
            gfx.line(0.42 * s, 0.22 * s, 0.42 * s, 0.68 * s, GOLD, 0.95 * a, 2.0);
            gfx.fill_ellipse(-0.28 * s, -0.48 * s, 0.36 * s, 0.28 * s, [1.0, 0.92, 0.74], 0.96 * a);
            gfx.reset_transform();
            gfx.fill_ellipse(cx + r * 0.54, cy - r * 0.54, 12.0, 12.0, GOLD, 0.2 * a);
            draw_glint(gfx, cx + r * 0.54, cy - r * 0.54, 4.0, GOLD, 0.95 * a);
            draw_glint(gfx, cx - r * 0.62, cy - r * 0.62, 2.4, WHITE, 0.8 * a);
        }
        Ornament::Fireworks => {
            let cols = [GOLD, [1.0, 0.58, 0.74], [0.62, 0.92, 1.0], [0.58, 1.0, 0.8]];
            let centers = [
                (cx - r * 0.22, cy - r * 0.12, r * 0.44, 0usize),
                (cx + r * 0.38, cy + r * 0.22, r * 0.30, 1usize),
                (cx + r * 0.36, cy - r * 0.36, r * 0.20, 2usize),
            ];
            for (bx, by, rad, ci) in centers {
                let col = cols[ci % cols.len()];
                gfx.fill_ellipse(bx, by, rad * 1.25, rad * 1.25, col, 0.10 * a);
                for k in 0..10 {
                    let ang = k as f32 / 10.0 * TAU + ci as f32 * 0.3;
                    let r0 = rad * 0.30;
                    let r1 = rad * (0.88 + 0.12 * (k % 3) as f32 / 2.0);
                    let x0 = bx + ang.cos() * r0;
                    let y0 = by + ang.sin() * r0;
                    let x1 = bx + ang.cos() * r1;
                    let y1 = by + ang.sin() * r1;
                    gfx.line(x0, y0, x1, y1, col, 0.9 * a, 1.5);
                    gfx.fill_ellipse(x1, y1, 1.9, 1.9, WHITE, 0.9 * a);
                }
            }
            draw_glint(gfx, cx - r * 0.56, cy + r * 0.46, 2.6, GOLD, 0.8 * a);
        }
        Ornament::Gift => {
            let s = r * 0.62;
            gfx.fill_round_rect(cx - s * 0.74, cy - s * 0.52, s * 1.48, s * 1.34, 4.0, 4.0, [0.94, 0.48, 0.44], 0.95 * a);
            gfx.fill_round_rect(cx - s * 0.86, cy - s * 0.72, s * 1.72, s * 0.42, 4.0, 4.0, [1.0, 0.58, 0.52], 0.96 * a);
            gfx.fill_rect(cx - s * 0.14, cy - s * 0.72, s * 0.28, s * 1.52, GOLD, 0.96 * a);
            // bow
            gfx.stroke_ellipse(cx - s * 0.34, cy - s * 0.90, s * 0.32, s * 0.20, GOLD, 0.95 * a, 2.2);
            gfx.stroke_ellipse(cx + s * 0.34, cy - s * 0.90, s * 0.32, s * 0.20, GOLD, 0.95 * a, 2.2);
            gfx.fill_ellipse(cx, cy - s * 0.84, s * 0.14, s * 0.14, GOLD, 0.98 * a);
            draw_glint(gfx, cx + r * 0.58, cy - r * 0.56, 2.8, WHITE, 0.8 * a);
        }
        Ornament::Firefly => {
            for (dx, dy, rr) in [(-r * 0.32, -r * 0.18, 4.6f32), (r * 0.30, r * 0.08, 5.8), (r * 0.06, r * 0.46, 3.6), (-r * 0.44, r * 0.34, 2.8)] {
                let px = cx + dx;
                let py = cy + dy;
                gfx.fill_ellipse(px, py, rr * 3.2, rr * 3.2, [1.0, 0.72, 0.30], 0.11 * a);
                gfx.fill_ellipse(px, py, rr * 1.8, rr * 1.8, [1.0, 0.76, 0.36], 0.22 * a);
                gfx.fill_ellipse(px, py, rr, rr, [1.0, 0.93, 0.70], 0.96 * a);
            }
            draw_glint(gfx, cx + r * 0.48, cy - r * 0.44, 2.6, GOLD, 0.75 * a);
        }
        Ornament::Moon => {
            gfx.fill_ellipse(cx - r * 0.08, cy, r * 0.82, r * 0.82, [1.0, 0.86, 0.58], 0.14 * a);
            gfx.fill_ellipse(cx - r * 0.08, cy, r * 0.56, r * 0.56, [1.0, 0.90, 0.66], 0.96 * a);
            gfx.fill_ellipse(cx + r * 0.14, cy - r * 0.12, r * 0.46, r * 0.46, [0.095, 0.175, 0.345], 0.96 * a);
            draw_glint(gfx, cx + r * 0.46, cy - r * 0.42, 3.2, GOLD, 0.9 * a);
            draw_glint(gfx, cx - r * 0.50, cy + r * 0.36, 2.2, WHITE, 0.7 * a);
            gfx.fill_ellipse(cx + r * 0.56, cy + r * 0.14, 1.4, 1.4, WHITE, 0.8 * a);
        }
    }
}

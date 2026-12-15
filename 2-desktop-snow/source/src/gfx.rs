//! Direct2D renderer bound to a click-through, never-activating layered window.

use crate::win::Rect;
use windows::core::*;
use windows::Win32::Foundation::*;
use windows::Win32::Graphics::Direct2D::Common::*;
use windows::Win32::Graphics::Direct2D::*;
use windows::Win32::Graphics::DirectWrite::*;
use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::*;
use windows_numerics::{Matrix3x2, Vector2};
use std::cell::Cell;
use std::time::Instant;

pub const CLASS_NAME: PCWSTR = w!("SnowfallOverlayWnd");

unsafe extern "system" fn overlay_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    match msg {
        WM_NCHITTEST => LRESULT(HTTRANSPARENT as isize),
        WM_MOUSEACTIVATE => LRESULT(MA_NOACTIVATE as isize),
        WM_ERASEBKGND => LRESULT(1),
        WM_DPICHANGED => LRESULT(0),
        _ => DefWindowProcW(hwnd, msg, wp, lp),
    }
}

pub struct Gfx {
    pub hwnd: HWND,
    pub vs: Rect,
    pub w: i32,
    pub h: i32,
    screen_dc: HDC,
    mem_dc: HDC,
    dib: HBITMAP,
    old_obj: HGDIOBJ,
    factory: ID2D1Factory1,
    rt: ID2D1DCRenderTarget,
    mono: ID2D1SolidColorBrush,
    pub tf_label: IDWriteTextFormat,
    pub tf_title: IDWriteTextFormat,
    pub tf_wish: IDWriteTextFormat,
    pub tf_toast: IDWriteTextFormat,
    snow_grad: ID2D1LinearGradientBrush,
    pub visible: bool,
    t_begin: Cell<Option<Instant>>,
    pub stat_draw_ms: Cell<f32>,
    pub stat_update_ms: Cell<f32>,
    pub stat_sections: std::cell::RefCell<[f32; 7]>,
}

impl Gfx {
    pub fn new(vs: Rect, hinst: HINSTANCE) -> Result<Self> {
        unsafe {
            let wc = WNDCLASSEXW {
                cbSize: core::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(overlay_proc),
                hInstance: hinst,
                lpszClassName: CLASS_NAME,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);
            let ex = WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST;
            let hwnd = CreateWindowExW(
                ex,
                CLASS_NAME,
                w!("Snowfall"),
                WS_POPUP,
                vs.left,
                vs.top,
                vs.width(),
                vs.height(),
                None,
                None,
                Some(hinst),
                None,
            )?;

            let factory: ID2D1Factory1 = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;

            let screen_dc = GetDC(None);
            let mem_dc = CreateCompatibleDC(Some(screen_dc));
            let w = vs.width();
            let h = vs.height();
            let bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: core::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: w,
                    biHeight: -h,
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB.0,
                    ..Default::default()
                },
                ..Default::default()
            };
            let mut bits = core::ptr::null_mut();
            let dib = CreateDIBSection(Some(mem_dc), &bmi, DIB_RGB_COLORS, &mut bits, None, 0)?;
            let old_obj = SelectObject(mem_dc, HGDIOBJ(dib.0));

            let props = D2D1_RENDER_TARGET_PROPERTIES {
                r#type: D2D1_RENDER_TARGET_TYPE_DEFAULT,
                pixelFormat: D2D1_PIXEL_FORMAT {
                    format: DXGI_FORMAT_B8G8R8A8_UNORM,
                    alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED,
                },
                dpiX: 96.0,
                dpiY: 96.0,
                usage: D2D1_RENDER_TARGET_USAGE_NONE,
                minLevel: D2D1_FEATURE_LEVEL_DEFAULT,
            };
            let rt = factory.CreateDCRenderTarget(&props)?;
            rt.BindDC(mem_dc, &RECT { left: 0, top: 0, right: w, bottom: h })?;
            rt.SetDpi(96.0, 96.0);
            rt.SetAntialiasMode(D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
            rt.SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);

            let mono = rt.CreateSolidColorBrush(
                &D2D1_COLOR_F { r: 1.0, g: 1.0, b: 1.0, a: 1.0 },
                None,
            )?;

            let dwrite: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)?;

            let mk = |family: PCWSTR, weight: DWRITE_FONT_WEIGHT, style: DWRITE_FONT_STYLE, size: f32, wrap: bool| -> Result<IDWriteTextFormat> {
                let tf = dwrite.CreateTextFormat(family, None, weight, style, DWRITE_FONT_STRETCH_NORMAL, size, w!("en-us"))?;
                let _ = tf.SetTextAlignment(DWRITE_TEXT_ALIGNMENT_LEADING);
                let _ = tf.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_NEAR);
                let _ = tf.SetWordWrapping(if wrap { DWRITE_WORD_WRAPPING_WRAP } else { DWRITE_WORD_WRAPPING_NO_WRAP });
                Ok(tf)
            };
            let tf_label = mk(w!("Segoe UI"), DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_FONT_STYLE_NORMAL, 10.5, false)?;
            let tf_title = mk(w!("Segoe UI Variable Display"), DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_FONT_STYLE_NORMAL, 25.0, false)?;
            let tf_wish = mk(w!("Georgia"), DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_STYLE_ITALIC, 12.5, true)?;
            let tf_toast = mk(w!("Segoe UI"), DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_FONT_STYLE_NORMAL, 12.5, false)?;

            let snow_stops = [
                D2D1_GRADIENT_STOP { position: 0.0, color: col(1.0, 1.0, 1.0, 1.0) },
                D2D1_GRADIENT_STOP { position: 0.50, color: col(0.965, 0.982, 1.0, 1.0) },
                D2D1_GRADIENT_STOP { position: 0.83, color: col(0.835, 0.898, 0.985, 1.0) },
                D2D1_GRADIENT_STOP { position: 1.0, color: col(0.655, 0.765, 0.92, 1.0) },
            ];
            let snow_col = rt.CreateGradientStopCollection(&snow_stops, D2D1_GAMMA_2_2, D2D1_EXTEND_MODE_CLAMP)?;
            let snow_grad = rt.CreateLinearGradientBrush(
                &D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                    startPoint: Vector2 { X: 0.0, Y: -34.0 },
                    endPoint: Vector2 { X: 0.0, Y: 3.5 },
                },
                None,
                &snow_col,
            )?;

            let mut g = Self {
                hwnd,
                vs,
                w,
                h,
                screen_dc,
                mem_dc,
                dib,
                old_obj,
                factory,
                rt,
                mono,
                tf_label,
                tf_title,
                tf_wish,
                tf_toast,
                snow_grad,
                visible: false,
                t_begin: Cell::new(None),
                stat_draw_ms: Cell::new(0.0),
                stat_update_ms: Cell::new(0.0),
                stat_sections: std::cell::RefCell::new([0.0; 7]),
            };
            g.show_no_activate();
            Ok(g)
        }
    }

    pub fn show_no_activate(&mut self) {
        unsafe {
            let _ = ShowWindow(self.hwnd, SW_SHOWNOACTIVATE);
            let _ = SetWindowPos(
                self.hwnd,
                Some(HWND_TOPMOST),
                self.vs.left,
                self.vs.top,
                self.w,
                self.h,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
        self.visible = true;
    }

    pub fn hide(&mut self) {
        unsafe {
            let _ = ShowWindow(self.hwnd, SW_HIDE);
        }
        self.visible = false;
    }

    pub fn prof_mark(&self, idx: usize, t: &mut Instant) {
        let now = Instant::now();
        if let Ok(mut g) = self.stat_sections.try_borrow_mut() {
            g[idx] = (now - *t).as_secs_f32() * 1000.0;
        }
        *t = now;
    }

    pub fn begin(&self) {
        self.t_begin.set(Some(Instant::now()));
        unsafe {
            self.rt.BeginDraw();
            self.rt.SetTransform(&Matrix3x2::translation(-self.vs.left as f32, -self.vs.top as f32));
            self.rt.Clear(Some(&D2D1_COLOR_F { r: 0.0, g: 0.0, b: 0.0, a: 0.0 }));
        }
    }

    pub fn end(&self) {
        unsafe {
            self.rt.SetTransform(&Matrix3x2::identity());
            if self.rt.EndDraw(None, None).is_err() {
                return;
            }
            let t_mid = Instant::now();
            if let Some(tb) = self.t_begin.get() {
                self.stat_draw_ms.set((t_mid - tb).as_secs_f32() * 1000.0);
            }
            let blend = BLENDFUNCTION {
                BlendOp: AC_SRC_OVER as u8,
                BlendFlags: 0,
                SourceConstantAlpha: 255,
                AlphaFormat: AC_SRC_ALPHA as u8,
            };
            let _ = UpdateLayeredWindow(
                self.hwnd,
                Some(self.screen_dc),
                Some(&POINT { x: self.vs.left, y: self.vs.top }),
                Some(&SIZE { cx: self.w, cy: self.h }),
                Some(self.mem_dc),
                Some(&POINT { x: 0, y: 0 }),
                COLORREF(0),
                Some(&blend),
                ULW_ALPHA,
            );
            self.stat_update_ms.set((Instant::now() - t_mid).as_secs_f32() * 1000.0);
        }
    }

    #[inline]
    pub fn set_color(&self, c: [f32; 3], alpha: f32) {
        unsafe {
            self.mono.SetColor(&D2D1_COLOR_F { r: c[0], g: c[1], b: c[2], a: 1.0 });
            self.mono.SetOpacity(alpha.clamp(0.0, 1.0));
        }
    }

    #[inline]
    pub fn base_transform(&self) -> Matrix3x2 {
        Matrix3x2::translation(-self.vs.left as f32, -self.vs.top as f32)
    }

    #[inline]
    pub fn set_transform(&self, m: &Matrix3x2) {
        unsafe { self.rt.SetTransform(m) };
    }

    #[inline]
    pub fn reset_transform(&self) {
        unsafe { self.rt.SetTransform(&self.base_transform()) };
    }

    #[allow(dead_code)]
    pub fn push_clip(&self, x0: f32, y0: f32, x1: f32, y1: f32) {
        unsafe {
            self.rt.PushAxisAlignedClip(
                &D2D_RECT_F { left: x0, top: y0, right: x1, bottom: y1 },
                D2D1_ANTIALIAS_MODE_PER_PRIMITIVE,
            );
        }
    }

    #[allow(dead_code)]
    pub fn pop_clip(&self) {
        unsafe { self.rt.PopAxisAlignedClip() };
    }

    pub fn fill_rect(&self, x: f32, y: f32, w: f32, h: f32, c: [f32; 3], a: f32) {
        self.set_color(c, a);
        unsafe {
            self.rt.FillRectangle(
                &D2D_RECT_F { left: x, top: y, right: x + w, bottom: y + h },
                &self.mono,
            );
        }
    }

    pub fn fill_round_rect(&self, x: f32, y: f32, w: f32, h: f32, rx: f32, ry: f32, c: [f32; 3], a: f32) {
        self.set_color(c, a);
        unsafe {
            self.rt.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: D2D_RECT_F { left: x, top: y, right: x + w, bottom: y + h },
                    radiusX: rx,
                    radiusY: ry,
                },
                &self.mono,
            );
        }
    }

    pub fn stroke_round_rect(&self, x: f32, y: f32, w: f32, h: f32, rx: f32, ry: f32, c: [f32; 3], a: f32, sw: f32) {
        self.set_color(c, a);
        unsafe {
            let _ = self.rt.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: D2D_RECT_F { left: x, top: y, right: x + w, bottom: y + h },
                    radiusX: rx,
                    radiusY: ry,
                },
                &self.mono,
                sw,
                None,
            );
        }
    }

    pub fn fill_ellipse(&self, cx: f32, cy: f32, rx: f32, ry: f32, c: [f32; 3], a: f32) {
        self.set_color(c, a);
        unsafe {
            self.rt.FillEllipse(
                &D2D1_ELLIPSE { point: Vector2 { X: cx, Y: cy }, radiusX: rx.max(0.0), radiusY: ry.max(0.0) },
                &self.mono,
            );
        }
    }

    pub fn stroke_ellipse(&self, cx: f32, cy: f32, rx: f32, ry: f32, c: [f32; 3], a: f32, sw: f32) {
        self.set_color(c, a);
        unsafe {
            let _ = self.rt.DrawEllipse(
                &D2D1_ELLIPSE { point: Vector2 { X: cx, Y: cy }, radiusX: rx.max(0.0), radiusY: ry.max(0.0) },
                &self.mono,
                sw,
                None,
            );
        }
    }

    pub fn line(&self, x1: f32, y1: f32, x2: f32, y2: f32, c: [f32; 3], a: f32, sw: f32) {
        self.set_color(c, a);
        unsafe {
            let _ = self.rt.DrawLine(Vector2 { X: x1, Y: y1 }, Vector2 { X: x2, Y: y2 }, &self.mono, sw, None);
        }
    }

    pub fn make_geometry(&self, figures: &[Vec<Vector2>]) -> Option<ID2D1PathGeometry> {
        unsafe {
            let fac: &ID2D1Factory = &self.factory;
            let geo = fac.CreatePathGeometry().ok()?;
            let sink = geo.Open().ok()?;
            for pts in figures {
                if pts.len() < 2 {
                    continue;
                }
                sink.BeginFigure(pts[0], D2D1_FIGURE_BEGIN_FILLED);
                sink.AddLines(&pts[1..]);
                sink.EndFigure(D2D1_FIGURE_END_CLOSED);
            }
            sink.Close().ok()?;
            Some(geo)
        }
    }

    pub fn make_polyline(&self, pts: &[Vector2]) -> Option<ID2D1PathGeometry> {
        unsafe {
            let fac: &ID2D1Factory = &self.factory;
            let geo = fac.CreatePathGeometry().ok()?;
            let sink = geo.Open().ok()?;
            if pts.len() >= 2 {
                sink.BeginFigure(pts[0], D2D1_FIGURE_BEGIN_HOLLOW);
                sink.AddLines(&pts[1..]);
                sink.EndFigure(D2D1_FIGURE_END_OPEN);
            }
            sink.Close().ok()?;
            Some(geo)
        }
    }

    pub fn fill_geometry(&self, geo: &ID2D1PathGeometry, c: [f32; 3], a: f32) {
        self.set_color(c, a);
        unsafe {
            let _ = self.rt.FillGeometry(geo, &self.mono, None);
        }
    }

    pub fn stroke_geometry(&self, geo: &ID2D1PathGeometry, c: [f32; 3], a: f32, sw: f32) {
        self.set_color(c, a);
        unsafe {
            let _ = self.rt.DrawGeometry(geo, &self.mono, sw, None);
        }
    }

    pub fn fill_polygon(&self, pts: &[Vector2], c: [f32; 3], a: f32) {
        if let Some(g) = self.make_geometry(&[pts.to_vec()]) {
            self.fill_geometry(&g, c, a);
        }
    }

    pub fn fill_polyline(&self, pts: &[Vector2], c: [f32; 3], a: f32, sw: f32) {
        if let Some(g) = self.make_polyline(pts) {
            self.stroke_geometry(&g, c, a, sw);
        }
    }


    pub fn make_lines(&self, lines: &[Vec<Vector2>]) -> Option<ID2D1PathGeometry> {
        unsafe {
            let fac: &ID2D1Factory = &self.factory;
            let geo = fac.CreatePathGeometry().ok()?;
            let sink = geo.Open().ok()?;
            for pts in lines {
                if pts.len() < 2 {
                    continue;
                }
                sink.BeginFigure(pts[0], D2D1_FIGURE_BEGIN_HOLLOW);
                sink.AddLines(&pts[1..]);
                sink.EndFigure(D2D1_FIGURE_END_OPEN);
            }
            sink.Close().ok()?;
            Some(geo)
        }
    }

    pub fn stroke_lines(&self, geo: &ID2D1PathGeometry, c: [f32; 3], a: f32, sw: f32) {
        self.set_color(c, a);
        unsafe {
            let _ = self.rt.DrawGeometry(geo, &self.mono, sw, None);
        }
    }

    /// Vertical snow gradient: bright white crown, cool blue underside.
    pub fn fill_snow_geometry(&self, geo: &ID2D1PathGeometry, roof_top: f32) {
        unsafe {
            self.snow_grad.SetStartPoint(Vector2 { X: 0.0, Y: roof_top - 36.0 });
            self.snow_grad.SetEndPoint(Vector2 { X: 0.0, Y: roof_top + 4.0 });
            let _ = self.rt.FillGeometry(geo, &self.snow_grad, None);
        }
    }

    pub fn linear_gradient(&self, start: (f32, f32), end: (f32, f32), stops: &[(f32, [f32; 4])]) -> Option<ID2D1LinearGradientBrush> {
        unsafe {
            let gs: Vec<D2D1_GRADIENT_STOP> = stops
                .iter()
                .map(|(p, c)| D2D1_GRADIENT_STOP {
                    position: *p,
                    color: D2D1_COLOR_F { r: c[0], g: c[1], b: c[2], a: c[3] },
                })
                .collect();
            let col = self.rt.CreateGradientStopCollection(&gs, D2D1_GAMMA_2_2, D2D1_EXTEND_MODE_CLAMP).ok()?;
            self.rt
                .CreateLinearGradientBrush(
                    &D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                        startPoint: Vector2 { X: start.0, Y: start.1 },
                        endPoint: Vector2 { X: end.0, Y: end.1 },
                    },
                    None,
                    &col,
                )
                .ok()
        }
    }

    #[allow(dead_code)]
    pub fn fill_rect_brush(&self, x: f32, y: f32, w: f32, h: f32, brush: &ID2D1LinearGradientBrush) {
        unsafe {
            self.rt.FillRectangle(&D2D_RECT_F { left: x, top: y, right: x + w, bottom: y + h }, brush);
        }
    }

    pub fn fill_round_rect_brush(&self, x: f32, y: f32, w: f32, h: f32, rx: f32, ry: f32, brush: &ID2D1LinearGradientBrush) {
        unsafe {
            self.rt.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: D2D_RECT_F { left: x, top: y, right: x + w, bottom: y + h },
                    radiusX: rx,
                    radiusY: ry,
                },
                brush,
            );
        }
    }

    pub fn fill_geometry_brush(&self, geo: &ID2D1PathGeometry, brush: &ID2D1LinearGradientBrush, opacity: f32) {
        unsafe {
            brush.SetOpacity(opacity.clamp(0.0, 1.0));
            let _ = self.rt.FillGeometry(geo, brush, None);
        }
    }

    pub fn draw_text(&self, text: &str, tf: &IDWriteTextFormat, x: f32, y: f32, w: f32, h: f32, c: [f32; 3], a: f32) {
        let mut u: Vec<u16> = text.encode_utf16().collect();
        if u.is_empty() {
            return;
        }
        self.set_color(c, a);
        unsafe {
            self.rt.DrawText(
                &mut u,
                tf,
                &D2D_RECT_F { left: x, top: y, right: x + w, bottom: y + h },
                &self.mono,
                D2D1_DRAW_TEXT_OPTIONS_CLIP,
                DWRITE_MEASURING_MODE_NATURAL,
            );
        }
    }
}

impl Drop for Gfx {
    fn drop(&mut self) {
        unsafe {
            let _ = ShowWindow(self.hwnd, SW_HIDE);
            let _ = DestroyWindow(self.hwnd);
            SelectObject(self.mem_dc, self.old_obj);
            let _ = DeleteObject(HGDIOBJ(self.dib.0));
            let _ = DeleteDC(self.mem_dc);
            ReleaseDC(None, self.screen_dc);
        }
    }
}

#[inline]
pub fn col(r: f32, g: f32, b: f32, a: f32) -> D2D1_COLOR_F {
    D2D1_COLOR_F { r, g, b, a }
}

#[inline]
pub fn v2(x: f32, y: f32) -> Vector2 {
    Vector2 { X: x, Y: y }
}

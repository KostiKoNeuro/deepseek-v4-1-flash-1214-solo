//! The December calendar: one small winter surprise for every day of the month.

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Ornament {
    Snowflake,
    Star,
    Aurora,
    Lantern,
    Crystal,
    Lights,
    Sleigh,
    Fireworks,
    Gift,
    Firefly,
    Moon,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tint {
    White,
    Gold,
    Pastel,
    Warm,
    #[allow(dead_code)]
    Ice,
}

#[derive(Clone, Copy, Debug)]
pub struct Fx {
    pub aurora: bool,
    pub meteors: bool,
    pub fireflies: bool,
    pub lanterns: bool,
    pub stars: bool,
    pub fairy_lights: bool,
    pub santa: bool,
    pub fireworks: bool,
    pub big_flakes: f32,
    pub tint: Tint,
    pub tint_mix: f32,
    pub sparkle: f32,
    pub crystal: f32,
    pub duration: f32,
}

impl Default for Fx {
    fn default() -> Self {
        Self {
            aurora: false,
            meteors: false,
            fireflies: false,
            lanterns: false,
            stars: false,
            fairy_lights: false,
            santa: false,
            fireworks: false,
            big_flakes: 1.0,
            tint: Tint::White,
            tint_mix: 0.0,
            sparkle: 1.0,
            crystal: 0.025,
            duration: 14.0,
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub struct Surprise {
    pub day: u32,
    pub month_label: &'static str,
    pub title: &'static str,
    pub wish: &'static str,
    pub ornament: Ornament,
    pub fx: Fx,
    pub is_advent: bool,
}

const fn fx_base() -> Fx {
    Fx {
        aurora: false,
        meteors: false,
        fireflies: false,
        lanterns: false,
        stars: false,
        fairy_lights: false,
        santa: false,
        fireworks: false,
        big_flakes: 1.0,
        tint: Tint::White,
        tint_mix: 0.0,
        sparkle: 1.0,
        crystal: 0.025,
        duration: 14.0,
    }
}

const fn fx_aurora(duration: f32, stars: bool) -> Fx {
    let mut f = fx_base();
    f.aurora = true;
    f.stars = stars;
    f.sparkle = 1.25;
    f.duration = duration;
    f
}

// (title, wish, ornament, fx)
const DAYS: [(&str, &str, Ornament, Fx); 31] = [
    // 1
    (
        "First Snow",
        "The season opens with one slow, unhurried flurry.",
        Ornament::Snowflake,
        Fx { big_flakes: 1.55, crystal: 0.16, sparkle: 1.1, duration: 16.0, ..fx_base() },
    ),
    // 2
    (
        "Diamond Dust",
        "Every flake catches the light like a tiny jewel.",
        Ornament::Crystal,
        Fx { sparkle: 2.2, crystal: 0.5, duration: 16.0, ..fx_base() },
    ),
    // 3
    (
        "Golden Flurries",
        "A little warmth sneaks into the cold.",
        Ornament::Star,
        Fx { tint: Tint::Gold, tint_mix: 0.75, sparkle: 1.5, duration: 16.0, ..fx_base() },
    ),
    // 4
    (
        "Starfall",
        "Make a wish — the sky is listening.",
        Ornament::Star,
        Fx { meteors: true, stars: true, sparkle: 1.3, duration: 18.0, ..fx_base() },
    ),
    // 5
    (
        "Cinnamon Snow",
        "Smells like cinnamon, tastes like December.",
        Ornament::Gift,
        Fx { tint: Tint::Warm, tint_mix: 0.7, fireflies: true, sparkle: 1.2, duration: 15.0, ..fx_base() },
    ),
    // 6
    (
        "St. Nicholas Night",
        "Something sweet is tucked into the snow.",
        Ornament::Gift,
        Fx { tint: Tint::Gold, tint_mix: 0.55, sparkle: 1.8, lanterns: true, duration: 15.0, ..fx_base() },
    ),
    // 7
    (
        "Northern Lights",
        "The night sky pulls on its dancing ribbons.",
        Ornament::Aurora,
        fx_aurora(16.0, false),
    ),
    // 8
    (
        "Snow Lanterns",
        "Paper lanterns rise where the snow is deep.",
        Ornament::Lantern,
        Fx { lanterns: true, sparkle: 1.3, duration: 16.0, ..fx_base() },
    ),
    // 9
    (
        "Sugarplum",
        "The world looks sweeter in violet and rose.",
        Ornament::Star,
        Fx { tint: Tint::Pastel, tint_mix: 0.8, sparkle: 1.7, duration: 16.0, ..fx_base() },
    ),
    // 10
    (
        "Firefly Blizzard",
        "A few sparks refuse to be cold.",
        Ornament::Firefly,
        Fx { fireflies: true, sparkle: 1.5, crystal: 0.12, duration: 16.0, ..fx_base() },
    ),
    // 11
    (
        "Crystal Ball",
        "Look closely: the future is full of snow.",
        Ornament::Crystal,
        Fx { crystal: 0.66, sparkle: 1.7, stars: true, duration: 16.0, ..fx_base() },
    ),
    // 12
    (
        "Icicle Lights",
        "A string of lights for your desktop eaves.",
        Ornament::Lights,
        Fx { fairy_lights: true, sparkle: 1.1, duration: 17.0, ..fx_base() },
    ),
    // 13
    (
        "Cocoa Night",
        "Wrap your hands around something warm.",
        Ornament::Lantern,
        Fx { tint: Tint::Warm, tint_mix: 0.6, lanterns: true, big_flakes: 1.15, duration: 16.0, ..fx_base() },
    ),
    // 14  (today in the original December Edition)
    (
        "Aurora Veil",
        "Look up — the sky is dancing tonight.",
        Ornament::Aurora,
        fx_aurora(17.0, true),
    ),
    // 15
    (
        "Starry Veil",
        "A quiet sky, studded with silver.",
        Ornament::Star,
        Fx { stars: true, meteors: true, sparkle: 1.4, duration: 18.0, ..fx_base() },
    ),
    // 16
    (
        "Golden Hour",
        "Low sun, long shadows, bright snow.",
        Ornament::Star,
        Fx { tint: Tint::Gold, tint_mix: 0.8, fireflies: true, big_flakes: 1.1, duration: 16.0, ..fx_base() },
    ),
    // 17
    (
        "Paper Moon",
        "A lantern for every wish you send up.",
        Ornament::Moon,
        Fx { lanterns: true, stars: true, sparkle: 1.3, duration: 17.0, ..fx_base() },
    ),
    // 18
    (
        "Sugar Snow",
        "Soft pastel flakes, like sugared almonds.",
        Ornament::Crystal,
        Fx { tint: Tint::Pastel, tint_mix: 0.85, sparkle: 1.9, big_flakes: 1.15, duration: 16.0, ..fx_base() },
    ),
    // 19
    (
        "Winter Whirl",
        "Let the wind write its signature in white.",
        Ornament::Snowflake,
        Fx { big_flakes: 1.25, crystal: 0.4, sparkle: 2.0, duration: 16.0, ..fx_base() },
    ),
    // 20
    (
        "Fireside Glow",
        "Warm light, cold window, nowhere to be.",
        Ornament::Firefly,
        Fx { tint: Tint::Warm, tint_mix: 0.7, fireflies: true, lanterns: true, duration: 16.0, ..fx_base() },
    ),
    // 21
    (
        "Longest Night",
        "The dark is long; the sky is generous.",
        Ornament::Aurora,
        Fx { aurora: true, stars: true, crystal: 0.45, sparkle: 1.5, duration: 19.0, ..fx_base() },
    ),
    // 22
    (
        "Solstice Stars",
        "From tonight, the light comes back.",
        Ornament::Star,
        Fx { stars: true, meteors: true, sparkle: 1.6, duration: 18.0, ..fx_base() },
    ),
    // 23
    (
        "Twinkling Eve",
        "Tomorrow is almost here. Hang the last lights.",
        Ornament::Lights,
        Fx { fairy_lights: true, aurora: true, sparkle: 1.9, duration: 18.0, ..fx_base() },
    ),
    // 24
    (
        "Christmas Eve",
        "The sleigh is on its way. Listen.",
        Ornament::Sleigh,
        Fx { santa: true, stars: true, aurora: true, sparkle: 1.6, crystal: 0.2, duration: 23.0, ..fx_base() },
    ),
    // 25
    (
        "Christmas Day",
        "Merry Christmas — may your day be warm and bright.",
        Ornament::Sleigh,
        Fx {
            santa: true,
            fireworks: true,
            tint: Tint::Gold,
            tint_mix: 0.7,
            sparkle: 1.7,
            duration: 24.0,
            ..fx_base()
        },
    ),
    // 26
    (
        "Boxing Day",
        "Rest, leftovers, and a gentle fall of snow.",
        Ornament::Gift,
        Fx { big_flakes: 1.3, sparkle: 1.2, duration: 15.0, ..fx_base() },
    ),
    // 27
    (
        "Between the Years",
        "Time goes soft between Christmas and New Year.",
        Ornament::Firefly,
        Fx { fireflies: true, big_flakes: 1.15, lanterns: true, duration: 16.0, ..fx_base() },
    ),
    // 28
    (
        "Frosted Windows",
        "The glass is blooming with fern-like frost.",
        Ornament::Crystal,
        Fx { crystal: 0.62, sparkle: 1.8, stars: true, duration: 16.0, ..fx_base() },
    ),
    // 29
    (
        "Best Wishes",
        "A sky full of wishes for the year ahead.",
        Ornament::Lantern,
        Fx { lanterns: true, stars: true, sparkle: 1.5, duration: 17.0, ..fx_base() },
    ),
    // 30
    (
        "Almost Midnight",
        "One more night; make it count.",
        Ornament::Fireworks,
        Fx { fireworks: true, stars: true, sparkle: 1.3, duration: 20.0, ..fx_base() },
    ),
    // 31
    (
        "New Year's Eve",
        "Count down, look up, and let the sky applaud.",
        Ornament::Fireworks,
        Fx {
            fireworks: true,
            tint: Tint::Gold,
            tint_mix: 0.65,
            sparkle: 1.5,
            duration: 26.0,
            ..fx_base()
        },
    ),
];

pub const MONTH_NAMES: [&str; 12] = [
    "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER",
    "NOVEMBER", "DECEMBER",
];

pub fn month_label(month: u32, _day: u32) -> &'static str {
    if !(1..=12).contains(&month) {
        return "WINTER";
    }
    MONTH_NAMES[(month - 1) as usize]
}

fn day_surprise(day: u32, month: u32, is_advent: bool) -> Surprise {
    let idx = (day.clamp(1, 31) - 1) as usize;
    let (title, wish, ornament, fx) = DAYS[idx];
    Surprise {
        day,
        month_label: month_label(month, day),
        title,
        wish,
        ornament,
        fx,
        is_advent,
    }
}

/// Pick the surprise for a date. `override_day` lets tests and the tray replay
/// any December day regardless of today's date.
pub fn surprise_for(month: u32, day: u32, day_of_year: u32, override_day: Option<u32>) -> Surprise {
    if let Some(d) = override_day {
        let d = d.clamp(1, 31);
        return day_surprise(d, 12, true);
    }
    if month == 12 {
        return day_surprise(day.clamp(1, 31), 12, true);
    }
    if month == 1 && day == 1 {
        return Surprise {
            day: 1,
            month_label: "JANUARY",
            title: "New Year's Day",
            wish: "A fresh year, a clean page, a bright sky.",
            ornament: Ornament::Fireworks,
            fx: Fx { fireworks: true, stars: true, tint: Tint::Gold, tint_mix: 0.5, sparkle: 1.5, duration: 22.0, ..fx_base() },
            is_advent: false,
        };
    }
    // Outside December: a rotating "winter surprise" so the magic never fully sleeps.
    let idx = (day_of_year.max(1) - 1) % 24 + 1;
    let mut s = day_surprise(idx, month, false);
    s.title = DAYS[(idx - 1) as usize].0;
    s
}

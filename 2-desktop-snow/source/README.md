# Snowfall — December Edition

A little winter for your Windows 11 desktop. Snow falls across every monitor, settles into rolling drifts on the top edges of your windows and on the taskbars, and reacts to the way you use your desktop.

One portable `Snowfall.exe` (about 600 KB, no runtime or installer required).

## Start it

```powershell
.\Snowfall.exe
```

or double-click `Snowfall.exe`. The tray snowflake appears in the notification area (Windows 11 may tuck it into the hidden-icons chevron first).

## What it does

- **Snow falls** across the whole virtual desktop, with three depths of flakes, gentle wind gusts, occasional six-armed crystals, and soft bokeh on the near flakes.
- **Drifts pile up** on the top edge of every visible window and on each monitor's taskbar. Drifts build live into undulating dunes (white crown, cool blue underside, twinkling glints); a taskbar ends up thick and rolling.
- **Shake a window and its drift falls off.** Grab a title bar and shake left-right a few times: the whole drift breaks into snow slabs and dust that tumble down and land on whatever is below (feeding that window's or the taskbar's drift).
- **Close, minimize, or hide a window and its snow drops down**, again landing on roofs beneath it. Resizing a window narrower lets the cut-off snow fall. Overlapping windows knock the hidden snow off lower edges so drifts never draw over a window that covers them.
- **The cursor leaves a trail in the snow.** Glide along a drift and the arrow plows a clean groove through it (packed for a couple of seconds before fresh snow gradually fills it back in). Every moving cursor also leaves a brief wake of sparkling snow dust.
- **Clicks pass straight through** the snow to whatever is underneath. The overlay is a layered, transparent, topmost tool window with `WS_EX_NOACTIVATE`; it never takes focus — not at launch, not when snow lands, not on click — and it stays out of Alt+Tab and the taskbar.
- **Fullscreen apps pause it.** When a real fullscreen window (game, F11 video) is in front, the overlay hides and the simulation waits until you come back to the desktop.
- **Tray menu**: `More snow`, `Less snow`, `Exit` — plus `Today's December surprise: …` and `Start with Windows`. Left-clicking the tray icon replays today's surprise.

### Snow levels

`More snow` and `Less snow` step through 11 levels, remembered between runs:

| Level | Name | Flakes on a 1080p screen | Max drift* | Behaviour |
|---|---|---|---|---|
| 0 | First flakes | 45 | 8 px | a quiet, slow dusting |
| 1 | Light dusting | 70 | 10 px | |
| 2 | Gentle flurries | 95 | 12 px | |
| 3 | Flurries | 125 | 14 px | |
| 4 | Soft snowfall | 155 | 17 px | |
| 5 | Steady snowfall (default) | 190 | 20 px | |
| 6 | Heavy snow | 230 | 24 px | |
| 7 | Thick snow | 275 | 28 px | |
| 8 | Snowstorm | 330 | 32 px | |
| 9 | Blizzard | 400 | 37 px | stronger gusts, bigger drifts |
| 10 | Whiteout | 480 | 42 px | |

*Taskbars hold an extra 2 px. Flake counts scale with the total area of your virtual desktop (up to 2× on multi-monitor setups). Clicking More/Less shows a short toast with the new level; at 0 and 10 the corresponding menu item is grayed out.

## The December surprise

Snowfall is built as an advent calendar for your desktop. Every day of December has its own small surprise: a frosted card slides in above the taskbar once a day (or whenever you pick it from the tray), and a themed effect plays over the snow for 15–26 seconds.

Today (December 14) is **Aurora Veil** — green, teal and violet ribbons of northern lights dance across the sky while the stars come out.

| Day | Surprise | What happens |
|---|---|---|
| 1 | First Snow | giant slow flakes |
| 2 | Diamond Dust | crystal flakes and extra glints |
| 3 | Golden Flurries | warm golden flakes |
| 4 | Starfall | shooting stars and a starfield |
| 5 | Cinnamon Snow | amber flakes and fireflies |
| 6 | St. Nicholas Night | golden lanterns and sparkle |
| 7 | Northern Lights | aurora ribbons |
| 8 | Snow Lanterns | paper lanterns float up the screen |
| 9 | Sugarplum | pastel pink, lilac and cyan snow |
| 10 | Firefly Blizzard | warm fireflies in the snow |
| 11 | Crystal Ball | dense crystal flakes and stars |
| 12 | Icicle Lights | a string of glowing bulbs across the top |
| 13 | Cocoa Night | warm-tinted snow with lanterns |
| **14** | **Aurora Veil** | **aurora curtains and a starry sky** |
| 15 | Starry Veil | starfield and shooting stars |
| 16 | Golden Hour | golden snow and fireflies |
| 17 | Paper Moon | lanterns under the stars |
| 18 | Sugar Snow | soft pastel flakes |
| 19 | Winter Whirl | big crystals and lots of sparkle |
| 20 | Fireside Glow | amber light, fireflies, lanterns |
| 21 | Longest Night | aurora, stars and crystals |
| 22 | Solstice Stars | shooting stars and sparkles |
| 23 | Twinkling Eve | fairy lights plus a faint aurora |
| 24 | Christmas Eve | Santa's sleigh and four reindeer fly across the sky (with Rudolph's red nose) |
| 25 | Christmas Day | Santa plus gold-tinted fireworks and snow |
| 26–30 | Boxing Day … Almost Midnight | gentle flakes, fireflies, frost crystals, lanterns, fireworks |
| 31 | New Year's Eve | big coloured fireworks and gold-tinted snow |

On January 1 it plays a New Year's fireworks surprise; during the rest of the year a "winter surprise" rotates from the same collection. The surprise card is shown automatically once per day, and `Today's December surprise: …` (or a left-click on the tray icon) replays it at any time.

## Installing (optional)

`Snowfall.exe` is portable. If you would like it on the Start Menu and starting with Windows:

1. Double-click `Install-Snowfall.cmd` (or run `Install-Snowfall.ps1`).
2. It copies Snowfall to `%LOCALAPPDATA%\Programs\Snowfall`, creates a Start Menu shortcut, turns on autostart (you can switch that off any time from the tray menu) and launches it.
3. `Uninstall-Snowfall.ps1` removes the program, shortcut, autostart entry and saved settings.

Settings live in `%APPDATA%\Snowfall\settings.cfg` (snow level and the last date the daily surprise was shown).

## How it is built

Pure Rust + Win32, no external runtime:

- **Rendering**: Direct2D + DirectWrite drawing into a 32-bit premultiplied DIB, presented through `UpdateLayeredWindow` on a `WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST` popup that spans the virtual screen. Per-monitor-v2 DPI aware, so coordinates are physical pixels on every monitor.
- **Window tracking**: `EnumWindows` in Z-order plus `DwmGetWindowAttribute(DWMWA_EXTENDED_FRAME_BOUNDS)` for visible frame bounds; taskbars come from `Shell_TrayWnd` / `Shell_SecondaryTrayWnd`. Covered edges are detected against higher windows every frame.
- **Snow model**: each roof is a heightfield in 4 px columns. Fresh snow settles toward a per-column equilibrium shaped by a catch texture, angle-of-repose relaxation turns it into dunes, open window edges shed snow, packing keeps cursor grooves open briefly. Avalanches/close/resizes become falling chunks that land on the next roof and add snow there. Shake detection watches for 3+ horizontal direction reversals (≥ 11 px swings) within 0.72 s.
- **Performance**: rendering is paced at 60 fps while the cursor or an avalanche is active and a calm 30 fps otherwise; the release binary uses LTO and no runtime.

## Command-line flags (for testing and development)

| Flag | Effect |
|---|---|
| `--debug <port>` | opens a localhost control socket (`STATE`, `MORE`, `LESS`, `LEVEL n`, `SURPRISE`, `MENU x y`, `QUIT`, …) for automated checks |
| `--day <1..31>` | preview that December day's surprise today |
| `--surprise-now` | play today's surprise immediately at launch |
| `--no-card` | never show the daily card automatically |
| `--level <0..10>` | start at a specific snow level (not saved unless changed) |
| `--data-dir <path>` | use a separate settings folder |
| `--no-single` | allow more than one instance |

`tools/` contains the real-Win32-window test harness and socket helper scripts used to verify drifting, shaking, closing, cursor grooves, click-through, focus neutrality, the tray menu and the December effects.

Requirements: Windows 11 x64. No network access, no telemetry, no audio.

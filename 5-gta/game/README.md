# MIRAGE BAY: OVERDRIVE

**A neon-soaked, GTA-style 3D crime demo that runs entirely in your browser.**
Steal the city. Outrun the law. Flip the switch.

![Title screen](docs/screenshots/01-title.png)

---

## ▶ Play it now

**Double-click `index.html`** — that's it. No server, no install, no network connection required.

* Best in a desktop Chromium browser (Chrome / Edge) at **1280×720 or larger**, with sound on and keyboard + mouse.
* All code, models, textures, music and sound effects are bundled or generated at runtime. `index.html` only loads `assets/style.css`, `assets/fonts/*` and the single bundled `assets/game.js`.
* A WebGL2-capable GPU is recommended. If the frame rate drops, the game automatically drops its render resolution.

### Controls

| Action | Keys |
|---|---|
| Move / Drive | `W A S D` or arrows |
| Look around | Mouse (click the game to capture it, or drag) |
| Steal a car / Carjack / Enter / Exit | `F` |
| Handbrake (car) / Jump (on foot) | `Space` |
| Sprint (on foot) | `Shift` |
| **Mirage Overdrive** (EMP pulse + boost, in a car) | `Q` |
| Horn | `H` |
| Radio station (Mirage FM → Calle 88 → K-BUST News → Mirage FM) | `R` |
| City map | `M` |
| Pause / Field notes | `Esc` or `P` |
| Skip cutscene | `Space` or `Enter` |

Title screen: `Enter` starts the story mission, `F` drops you straight into Free Roam with Overdrive unlocked.

---

## What's in the demo

### Your own small city — Mirage Bay
A hand-built, fully procedural coastal city: a 7×7 road grid with 36 city blocks, ~120 lit-window buildings in Art-Deco / pastel / brick / glass styles, and landmarks you'll actually use:

* **Pier 9 Marina** — wooden pier, ticket kiosk, bobbing boats and the scene of the handoff.
* **Mirage Tower** — a 175 m glass tower with rotating neon halo rings, spire beacon and massive `MIRAGE` sign.
* **Sun Wheel** — a working 35 m neon Ferris wheel on Marina Beach.
* **Old Lighthouse** — striped lighthouse with a sweeping night beam, rocky headland and a gold compass apron.
* **Parque del Sol**, Hotel Mirage with pool courtyard, El Sol Casino, Funland Arcade, Taco Loco, Mirage Bay Police HQ, K-BUST radio mast, lifeguard towers, beach umbrellas, palms, street lamps, benches, ads and neon signs everywhere.
* **Golden hour → blackout night**: a real-time lit-window city with bloom, neon, street-lamp glow pools, lit pools of light, stars, sea shader, animated gulls and a day→night sky transition that happens *during* the story.

### Your own hero — Rico Vega
A teal-bomber-jacket courier with aviators, a gold chain and a sun-and-`VEGA` emblem on his back. Fully procedural: walk/run cycle, jumping, idle, talking, staggering, a carjack into any seat, and getting blown out of cars that explode. The supporting cast — **Chief Vex** (white suit, mirrored shades) and **Mika Chen** — are built from the same rig.

### Steal *any* car
Eleven vehicle types with distinct silhouettes, handling and engine notes: Pico hatchback, Sol sedan, Sol Taxi, Mirage GT coupe, Vega V8 muscle car, Burro van, **Taco Loco** food truck, Sierra SUV, The Stretch limo, **Mirage Bay PD** cruisers and Interceptor SUVs, and the six-wheeled **VEX-1** armored truck.

* **Parked cars** (≈40, including an orange Pico right outside Rico's apartment, plus two cruisers at Police HQ).
* **Moving traffic** — pull the driver out and carjack them; they flee on foot in panic.
* Hit a car hard enough and it smokes, catches fire, and eventually explodes.
* Steal a Taco Loco truck and the radio will absolutely talk about it.

### Wanted levels & police that really chase you
1. **Witnesses matter.** Pedestrians who see a crime shout, raise a `!` bubble, phone the police, then flee. Cops or patrol units with line of sight skip the phone call. If nobody saw it, no stars — but the city is usually watching.
2. **1–5 stars, escalating response.** Dispatch sends 2–6 real physics-driven police cars (cruisers, later Interceptor SUVs) that A* pathfind through the road grid, switch to direct pursuit & ramming when close, and **shoot** at 3★+. At 1★ they tail you politely; at higher heat they PIT, box you in and call out your car, colour and street over the police scanner.
3. **Break line of sight to lose them.** When no cop can see you, the outer ring of the radar fills and the stars blink. Fill it and your heat drops a star at a time. Lose all stars and dispatch clears.
4. **Busted / Wasted / Vex got away** screens with rank, checkpoints and retry. Checkpoint restarts put you back at the pier lockdown (in Mika's spare Mirage GT) or at the Vex-1 chase.
5. **Idle patrols** roam the city in Free Roam and will absolutely witness your next grand theft auto.

### Mirage Overdrive — the twist that changes how the game plays
Halfway through the story, Mika jailbreaks your current ride through the city's traffic grid. Every car you drive from then on gets **Mirage Overdrive**:

* **`Q` fires a 32 m EMP shockwave** — an expanding cyan/magenta ring, pillar, sparks and a bass drop that fries every police cruiser in range for 5 seconds (plus traffic and Vex-1).
* It also gives a **3.4-second Overdrive boost**: more top speed, harder acceleration, cyan underglow, exhaust flames, speed lines and a wider FOV.
* **Charge it** by drifting, near-missing traffic (+18% each), wrecking police cars, or simply while wanted (+3.2%/s). One pulse costs 50%.
* It's not just a toy: by the numbers, Vex-1's armor is designed to fall to **EMP pulses + high-speed rams**.

### Radio that talks about *you*
Three fully procedural WebAudio stations, each synthesized note by note in the browser:

* **MIRAGE FM 98.6 — "Neon Coast"** (synthwave, 100 BPM, Am–F–C–G pads/arp/bass/drums/lead with reverb & delay).
* **CALLE 88.3 — "Sol Caliente"** (dembow groove, marimba melody, bass, shaker & stabs).
* **K-BUST 104.7 — News radio** (walking-bass news bed + dynamic bulletins that change with your wanted level and the mission).
* Dynamic DJ lines react to thefts, carjacks, stolen police cars, the Taco Loco truck, near-misses, Overdrive, wrecked cruisers and more — plus a live **police scanner** that reads out your vehicle and street.
* The car radio is diegetic: station & ticker live in the vehicle HUD; on foot you get a small radio strip. Engine pitch/gears, tyre screech, boost wind, horn, V8-less thumps, crashes, explosions, phone rings, dispatch chirps, radio chatter, and a full synthesized **Mission Passed** fanfare are all procedural WebAudio too.

### HUD, map & UX
Mission card, 5-star wanted display + LOCKDOWN tag, money counter, clock & district, rotating radar with roads/blocks/pier/landmarks, traffic dots, cops, Vex-1, objective marker and an evasion ring; speedometer, gear, condition, Overdrive gauge, radio block; context prompts (`STEAL / CARJACK / EXIT`, `Q — EMP n targets in range`); radio ticker; typewriter subtitles; toasts; district & checkpoint banners; full city map (`M`); pause screen with controls & field notes; results screen with rank, eight stats, payout and a teaser for the sequel.

---

## The mission — “Special Delivery” *(spoilers ahead)*

1. **7:42 PM, Old Town.** Rico Vega, broke courier, gets a call from Mika: *five grand, ten minutes, steal any car, bring it to Pier 9.* Steal anything on four wheels and drive south to the Marina. (The nosy neighbour outside Casa Rico will probably call the cops — that's your first wanted star and your first taste of a 1★ tail.)
2. **The Handoff.** At the end of Pier 9, the contact is **Police Chief Vex** in a white suit, flanked by two uniforms and two cruisers. He takes the "Mirage Core", declares Rico the thief who stole it, and orders his arrest.
3. **Lockdown.** The pier cruisers light up, wanted jumps to 3★ — and Mika calls back: the briefcase was bait. Vex is staging *Operation Blackout*. She injects **Mirage Overdrive** into your car: `Q` fires an EMP that fries cruisers within 30 m and boosts your ride. Smash out of the pier and race north to Mirage Tower in Downtown.
4. **Operation Blackout.** In the tower forecourt the sky turns to night in real time, neon ignites, and Vex declares martial law over the loudspeaker while his armored truck **VEX-1** peels away east.
5. **Stop VEX-1.** A full night chase across Downtown and down Lighthouse Way: 4★ lockdown, three interceptors, civilian traffic, tight corners and a 6.3 m armored truck that must be destroyed with EMP pulses and rams before it reaches the Old Lighthouse. Let it arrive and the city goes dark.
6. **The Last Light.** At Lighthouse Point, Vex crawls out of the wreck… and Mika steps out of a police cruiser. *She's the real Chief of Police.* The whole "delivery" was a sting to get the Core out of Vex's reach using the one courier he couldn't buy. The five grand is real. *Special Projects is hiring — mostly driving very fast. You'll have to steal your own company car.*
7. **Mission Passed.** Rank, stats (time, vehicles stolen, cop cars wrecked, Overdrive pulses, top speed, drift time, near misses, max heat), `+$5,000`, and a "Rico Vega will return in *Mirage Bay: Coastline Justice*" card. Press `Enter` to keep cruising: **Free Roam** unlocks at night with your money, Overdrive, and 1–5★ chaos.

**Free Roam** from the title skips the story, unlocks Overdrive immediately and gives you $500 — the sandbox for testing the wanted system.

---

## Screenshots

| | |
|---|---|
| ![On foot](docs/screenshots/03-on-foot-steal.png) On foot — steal any car | ![First wheels](docs/screenshots/04-first-wheels.png) First theft: 1★ and a witness |
| ![Handoff](docs/screenshots/07-handoff.png) Pier 9 — the handoff | ![Escape](docs/screenshots/06-escape-overdrive.png) Lockdown + Overdrive EMP under the Pier 9 arch |
| ![Blackout](docs/screenshots/08-blackout-tower.png) Operation Blackout | ![Night chase](docs/screenshots/09-night-chase.png) VEX-1 night chase |
| ![Overdrive](docs/screenshots/10-overdrive-emp.png) EMP pulse hits VEX-1 | ![Finale](docs/screenshots/11-finale-mika.png) The real Chief of Police |
| ![Results](docs/screenshots/13-mission-passed.png) Mission Passed | ![Map](docs/screenshots/15-city-map.png) City map (`M`) |
| ![Showroom](docs/screenshots/16-showroom-street.png) Traffic & specials | ![Armored](docs/screenshots/18-showroom-armored.png) Police & VEX-1 |

More in [`docs/screenshots/`](docs/screenshots).

---

## Under the hood

* **Three.js r0.180** with `EffectComposer` → `UnrealBloomPass` → `OutputPass` (ACES tone mapping, PCF soft shadows, MSAA-ish resolution cap & adaptive pixel ratio).
* **Zero external models/textures/sounds.** Buildings are merged per-facade-style from procedurally drawn 4×4-bay canvas textures with separate emissive maps; every sign/billboard/decal is a canvas texture; hero, cast, cars, Ferris wheel, lighthouse, pier, palms, props and FX are built from code; particles are custom shaders; water and sky are GLSL.
* **Arcade vehicle physics**: forward/lateral decomposition, grip & handbrake drift, speed-dependent steering, two-circle collision hulls vs. AABB buildings and each other, restitution, damage, smoke/fire, wreck explosions.
* **AI**: A* on the 7×7 road graph, direct-pursuit mode, pure-pursuit steering, stuck detection + reversing, 1★ shadowing behavior, truck waypoint route, traffic lane graph with obstacle probes & safe re-spawning.
* **Audio**: 100% WebAudio synthesis — no audio files. Synth, noise, convolution reverb from generated impulse, delay, FM-free subtractive voices, engine/siren/tyre loops, throttled spatial audio.
* **Saves nothing, needs nothing**: no cookies, no accounts, no network calls at runtime.

### Project layout

```
index.html              markup for title, HUD, screens, menus
assets/
  style.css             full interface styling & animations
  fonts/                Bebas Neue, Barlow Condensed, JetBrains Mono (WOFF2, OFL)
  game.js               single bundled IIFE (three + game code) – works from file://
src/                    readable ES-module source (bundled into assets/game.js)
  main.js               Game class, loop, glue, callbacks
  world.js              procedural city, facades, landmarks, road graph, LOS
  environment.js        sky/sea shaders, sun, day→night transition, lights
  vehicles.js           car mesh builders, physics, traffic, collisions, player HUD data
  ai.js                 traffic/patrol/police/truck drivers
  characters.js         Rico/Vex/Mika rigs & procedural animation
  player.js             on-foot controls, carjacking, camera, Overdrive
  police.js             wanted system, dispatch, shooting, busted, evasion
  peds.js               instanced pedestrians, witnesses, panic, knockdowns
  mission.js            story state machine, cutscenes, Vex-1, checkpoints, results
  audio.js              WebAudio engine + 3 stations + all SFX
  radio.js              dynamic DJ/scanner/news lines
  fx.js                 particles, shockwaves, tracers, skid marks, shake
  ui.js                 HUD, radar, big map, dialogue, toasts, menus
  config.js, utils.js, input.js, characters.js
docs/screenshots/       captured from the running game (1280×720)
tools/                  Playwright helpers/scripts used to bot-play the mission
```

### Build (only if you edit `src/`)

```bash
npm install
npm run build     # bundles src/main.js -> assets/game.js (esbuild, ~100 ms)
npm run serve     # optional: python -m http.server 8080, then open http://localhost:8080
```

The checked-in `assets/game.js` is already up to date; `index.html` works directly from disk.

---

## Playtesting

The mission was played end-to-end by an automated Playwright bot using **real keyboard input** (no teleports inside the mission): walk to the car, steal it, drive across town to Pier 9, escape the lockdown using `Q` EMPs, reach the tower, chase and destroy VEX-1, watch the finale, press `Enter`, and keep cruising in Free Roam.

Final verification run:

* `intro → pickup → handoff → escape → tower → chase → finale → results → free roam` — all reached.
* Zero page errors during the final run; all three radio stations verified to produce audio (analyser RMS > 0) and switch cleanly.
* 60 fps at 1280×720 with bloom on the test machine (night city with full lights and Overdrive FX).
* Separately verified: busted on foot, wanted decay (2★ → 1★ → 0★), Wasted, “VEX GOT AWAY”, checkpoint 1 & 2 restarts, pause, city map, radio cycling, big-map rendering.

---

## Credits, licenses & sources

Everything in the box is either original procedural work or listed below.

| Asset / library | Source | License |
|---|---|---|
| **Three.js** r0.180.0 (+ addons: `RoundedBoxGeometry`, `BufferGeometryUtils`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`) | https://threejs.org / npm `three` | MIT License — © 2010-2025 three.js authors |
| **esbuild** (build-time bundler only) | https://esbuild.github.io | MIT License |
| **Bebas Neue** (display, 400) | Dharma Type, via Google Fonts (https://fonts.google.com/specimen/Bebas+Neue) | SIL Open Font License 1.1 |
| **Barlow Condensed** (500/600/700/800) | Jeremy Tribby, via Google Fonts (https://fonts.google.com/specimen/Barlow+Condensed) | SIL Open Font License 1.1 |
| **JetBrains Mono** (500/700) | JetBrains, via Google Fonts (https://fonts.google.com/specimen/JetBrains+Mono) | SIL Open Font License 1.1 |
| 3D models, textures, sky/water shaders, UI, mission & writing | Original, generated in code in `src/` | © the project author |
| Music, jingles, radio voices (text), engine, sirens, all SFX | Original, synthesized at runtime with WebAudio in `src/audio.js` | © the project author |

No third-party 3D models, textures or audio recordings are used. Font files live in `assets/fonts/` with their original names; Three.js is bundled into `assets/game.js` under its MIT license.

*The city of Mirage Bay, Rico Vega, Mirage Overdrive, VEX-1, Mirage FM, Calle 88 and K-BUST are original fictional creations. Any resemblance to real municipalities, mayors or food trucks is purely coincidental.*

---

## Ideas the full game is clearly hiding

More chapters (the teaser is not a joke), boat/swim traversal, a day/night selector in free roam, stunt jumps and ramps, weapon-free "heat" side jobs (getaway driver, courier), rival couriers, customizable rides, a dynamic DJ that reads actual rampages in real time, a 2-player split-screen "cops vs courier" mode, and seaplanes out of Pier 9.

---

## One line

**MIRAGE BAY: OVERDRIVE is a complete neon-soaked crime demo — steal any car in a living procedural city, outrun a wanted system that watches, phones, chases and shoots, then flip the switch with a grid-hacking EMP superpower through a triple-crossing story whose first twist is a superpower and whose last twist is who was really on the radio.**

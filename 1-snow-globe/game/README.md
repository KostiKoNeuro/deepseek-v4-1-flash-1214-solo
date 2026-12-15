# The Yeti's Snow Globe

A hand-blown glass snow globe on a polished mahogany table, holding a tiny alpine village of gnomes that live around a giant Christmas tree — built on top of a sleeping snowdrift that is **actually a yeti**.

**One line:** Inside is a gnome village around a Christmas tree built over a sleeping yeti's snowdrift — shake it hard and the yeti bursts out, the villagers panic and tumble, props topple, and when the snow settles the houses, tree palette and aurora have rearranged around a new yeti wonder (waving with a gift, holding the tree aloft, juggling glowing orbs, or applauding a giant snowman).

## Run it

Open `index.html` in a modern desktop browser (Chrome, Edge, Firefox, Safari). No build step or server is required — everything is inlined; the only remote dependency is Three.js from a CDN, so an internet connection is needed on first load. If you prefer a local server: `python -m http.server 8000` and open `http://localhost:8000/`.

## Controls

- **Grab the glass dome (or base) with the mouse / touch and shake** — the globe follows your cursor on a spring, tilts, and returns with a wobble when released.
- **Shake gently** — the snow sloshes, the wind-up key spins, the music box ducks, and the gnomes yelp and scatter, but nothing permanent changes.
- **Shake hard** — the jewel on the brass medallion and the ring around it charge up and glow. Release (or pause) when it is full: the snow swirls, the old tableau vanishes in a puff, and a new wonder is assembled while the snow settles.
- **Space / Enter** — triggers the same shake automatically (keyboard-friendly). **Top-right button** — mute / unmute.
- The first strong shake always wakes the yeti. After that, strong shakes draw from a shuffled bag of wonders (no immediate repeats), cycle four light/aurora palettes, shuffle the cottages and gifts, and change the snowman's hat.

## What changes after a shake

1. **Hello, Yeti!** — the snowdrift bursts open, a huge yeti in a Santa hat rises, waves and cradles a giant present; the snowman gets a golden crown; aurora curtains appear in the dome.
2. **Tree on High** — the yeti hops to the plaza centre and holds the whole Christmas tree overhead; gnomes join hands and dance in a ring around him; the snowman gets a top hat.
3. **Juggling Orbs** — the yeti sits back and juggles three glowing orbs with sparkle trails while gnomes watch in awe; the snowman gets a party hat.
4. **The Giant Snowman** — the little snowman becomes a towering snowman with a top hat, scarf, gold buttons and a lantern; the yeti applauds; gnomes celebrate around them.

Every strong shake also: rearranges all five cottages to new slots (they hop, twirl and land with snow puffs), scatters the gift boxes, changes the tree lights/baubles, star tint, glass tint, aurora colours and lamp glow, and resets any toppled props.

## How it is made

- **Rendering:** Three.js r160 via ES-module import map; `EffectComposer` + subtle `UnrealBloomPass` + `OutputPass`; real-time planar reflection table with a custom shader that fades into the backdrop; 1024² shadow map; WebGL2.
- **Glass:** custom additive fresnel/rim shader with curved studio-window reflections, chromatic fringe and a glint.
- **World:** every mesh is procedural (lathe-turned mahogany base with gold beading, medallion, wind-up key, sculpted snow terrain, 5 different storybook cottages, layered Christmas tree with instanced snow/fairy lights, reindeer, snowmen, gnomes, yeti, sleeping mound with snooze bubble, juggling orbs, aurora shell, particles).
- **Snow:** 1,700 GPU point-sprite flakes simulated on the CPU inside the dome: inertial slosh opposite the globe's acceleration, vortices while shaking, bouncing off the glass and settling on the ground, roofs, tree, yeti and snowman; they re-launch when the snow is disturbed.
- **Interaction:** the whole toy is a spring body driven by pointer drags (or the auto-shake motion). Its acceleration powers snow turbulence, prop torque/topple rolls, gnome panic and the charge meter. Props that topple are constrained to stay inside the glass.
- **Villagers:** eight gnomes with idle wandering, a panic state (wide eyes, open mouths, raised arms, floppy hats, running, jumping, tumbling), and post-reveal formation behaviours (cheering to camera, orbiting the yeti, watching in awe, celebrating the giant snowman).
- **Audio (all synthesized with WebAudio, no files):** an original procedural music-box arrangement of *Jingle Bells* with soft bass accompaniment and tempo/detune wobble, continuous filtered-noise slosh and low rumble that follow the shake, tiny gnome squeaks, creaks, thuds, clinks, charge-ready chimes and reveal chord flourishes. Audio starts on the first click/grab (browser autoplay rules) and can be muted.
- **Debug API:** `window.__globe` exposes state and helpers (`shake()`, `reveal()`, `forceAct(n)`, `simulate(seconds)`).

## Files

- `index.html` — the complete, self-contained toy (styles + scripts inlined).
- `src/` — readable source chunks (`style.css`, `shell_head.html`, `01_boot.js` … `14_main.js`).
- `build.mjs` — optional zero-dependency script (`node build.mjs`) that concatenates `src/` into `index.html`.

## Sources & licenses

- **Three.js 0.160.0** — MIT License — https://threejs.org / https://github.com/mrdoob/three.js (loaded from `https://cdn.jsdelivr.net/npm/three@0.160.0/`). Addons used: `RoomEnvironment`, `RoundedBoxGeometry`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`, `Reflector` (same MIT license).
- **“Jingle Bells”** — melody by James Lord Pierpont (1857), public domain — performed here by a procedural WebAudio music box; no recording or sample is used.
- **Models, textures, fonts, sound effects:** none downloaded. All geometry, canvas textures (wood, background, smoke, glow, windows), shaders, particles and synthesized audio are generated at runtime in `index.html`.
- System fonts only (Georgia / Segoe UI / system-ui).

## Notes

- Tested in Chromium via Playwright at 1280×720 and 600×720 with GPU acceleration: steady ~60 fps, zero console errors.
- If the CDN is unreachable, the loading veil shows a friendly error after 12 seconds.
- A desktop GPU is recommended; the composer, planar reflection and bloom are tuned for a smooth 60 fps at 720p–1080p.

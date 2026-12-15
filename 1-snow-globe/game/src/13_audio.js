/* ═══════════════════════════ procedural sound: a tiny music box, sloshing snow, squeaks & sparkles ═══════════════════════════ */
const AUDIO = {
  ctx: null, master: null, comp: null, musicGain: null, fxGain: null, wetGain: null, delay: null,
  started: false, muted: false, noiseBuf: null,
  sloshGain: null, sloshFilter: null, slosh2Gain: null, slosh2Filter: null, rumbleGain: null,
  music: { nextTime: 0, idx: 0, step: 0, unit: 0.262 },
};
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
let _lastSqueakAt = -10, _lastThudAt = -10, _lastPickAt = -10;

const MELODY = [
  [64, 1], [64, 1], [64, 2],
  [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1], [62, 1], [64, 4],
  [65, 1], [65, 1], [65, 1], [65, 1],
  [65, 1], [64, 1], [64, 1], [64, 1],
  [64, 1], [62, 1], [62, 1], [64, 1],
  [62, 2], [67, 2],
];
const BASS_ROOTS = [48, 48, 53, 48, 48, 51, 55, 48];

function initAudioOnGesture() {
  if (AUDIO.started) {
    if (AUDIO.ctx && AUDIO.ctx.state === 'suspended') { try { AUDIO.ctx.resume(); } catch (e) {} }
    return;
  }
  AUDIO.started = true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    AUDIO.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0.92;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    master.connect(comp); comp.connect(ctx.destination);
    AUDIO.master = master; AUDIO.comp = comp;

    const musicGain = ctx.createGain(); musicGain.gain.value = 0.9; musicGain.connect(master);
    const fxGain = ctx.createGain(); fxGain.gain.value = 1.0; fxGain.connect(master);
    AUDIO.musicGain = musicGain; AUDIO.fxGain = fxGain;
    // dreamy little feedback delay shared by bells and sparkles
    const delay = ctx.createDelay(0.6); delay.delayTime.value = 0.255;
    const fb = ctx.createGain(); fb.gain.value = 0.26;
    const wet = ctx.createGain(); wet.gain.value = 0.2;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
    AUDIO.delay = delay; AUDIO.wetGain = wet;

    // noise buffer
    const len = Math.floor(ctx.sampleRate * 2.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.985 * b0 + 0.015 * w;
      data[i] = w * 0.72 + b0 * 2.2;
    }
    AUDIO.noiseBuf = buf;

    // continuous slosh layer
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 380; f1.Q.value = 0.8;
    const g1 = ctx.createGain(); g1.gain.value = 0;
    src.connect(f1); f1.connect(g1); g1.connect(fxGain);
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1250; f2.Q.value = 1.4;
    const g2 = ctx.createGain(); g2.gain.value = 0;
    src.connect(f2); f2.connect(g2); g2.connect(fxGain);
    const rum = ctx.createOscillator(); rum.type = 'sine'; rum.frequency.value = 58;
    const rg = ctx.createGain(); rg.gain.value = 0;
    rum.connect(rg); rg.connect(fxGain);
    try { src.start(); rum.start(); } catch (e) {}
    AUDIO.sloshFilter = f1; AUDIO.sloshGain = g1; AUDIO.slosh2Filter = f2; AUDIO.slosh2Gain = g2; AUDIO.rumbleGain = rg;
    AUDIO.rumbleOsc = rum;

    AUDIO.music.nextTime = ctx.currentTime + 0.35;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    applyMuteGain();
  } catch (err) {
    console.warn('Audio unavailable', err);
  }
}

function applyMuteGain() {
  if (!AUDIO.ctx || !AUDIO.master) return;
  const target = AUDIO.muted ? 0.0001 : 0.92;
  try { AUDIO.master.gain.setTargetAtTime(target, AUDIO.ctx.currentTime, 0.04); } catch (e) {}
}

/* ─────────────── primitives ─────────────── */
function _bell(freq, when, dur, vol, pan = 0, bus = null, bright = 1) {
  const ctx = AUDIO.ctx; if (!ctx) return;
  try {
    const out = bus || AUDIO.musicGain;
    let panner = null;
    if (ctx.createStereoPanner) {
      panner = ctx.createStereoPanner(); panner.pan.value = pan; panner.connect(out);
    }
    const dst = panner || out;
    // fundamental
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = freq;
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, when);
    g1.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + 0.006);
    g1.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o1.connect(g1); g1.connect(dst);
    // music-box tine shimmer partials
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2.005;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, when);
    g2.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.32 * bright), when + 0.004);
    g2.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.45);
    o2.connect(g2); g2.connect(dst);
    const o3 = ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = freq * 4.18;
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, when);
    g3.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.1 * bright), when + 0.002);
    g3.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.13);
    o3.connect(g3); g3.connect(dst);
    o1.start(when); o2.start(when); o3.start(when);
    o1.stop(when + dur + 0.05); o2.stop(when + dur * 0.5 + 0.05); o3.stop(when + dur * 0.2 + 0.05);
    if (AUDIO.delay && bus !== AUDIO.fxGain) {
      const send = ctx.createGain(); send.gain.value = 0.35; dst.connect(send); send.connect(AUDIO.delay);
    }
  } catch (e) {}
}

function _noiseBurst(when, dur, filterType, f0, f1, q, vol) {
  const ctx = AUDIO.ctx; if (!ctx || !AUDIO.noiseBuf) return;
  try {
    const src = ctx.createBufferSource(); src.buffer = AUDIO.noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = filterType; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, when);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol), when + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(flt); flt.connect(g); g.connect(AUDIO.fxGain);
    src.start(when, Math.random() * 1.5); src.stop(when + dur + 0.05);
  } catch (e) {}
}

function _tone(type, f0, f1, when, dur, vol, pan = 0) {
  const ctx = AUDIO.ctx; if (!ctx) return;
  try {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, when);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol), when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    let dst = AUDIO.fxGain;
    if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(dst); dst = p; }
    o.connect(g); g.connect(dst);
    o.start(when); o.stop(when + dur + 0.04);
  } catch (e) {}
}

/* ─────────────── public sound effects ─────────────── */
const SFX = {
  pickup() {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    if (t - _lastPickAt < 0.08) return; _lastPickAt = t;
    _tone('sine', 250, 150, t, 0.07, 0.07);
    _noiseBurst(t, 0.05, 'bandpass', 900, 500, 1.2, 0.04);
  },
  drop() {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    _tone('sine', 150, 78, t, 0.14, 0.09);
    _noiseBurst(t, 0.08, 'lowpass', 420, 180, 0.7, 0.05);
  },
  squeak(index = 0, tumble = false) {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    if (t - _lastSqueakAt < 0.085) return;
    _lastSqueakAt = t;
    const base = 980 + (index % 5) * 85 + Math.random() * 120;
    const pan = ((index % 8) / 7 - 0.5) * 0.8;
    try {
      const mk = (delay, f0, f1, dur, vol) => {
        const o = ctx.createOscillator(); o.type = 'triangle';
        const o2 = ctx.createOscillator(); o2.type = 'sine';
        const when = t + delay;
        o.frequency.setValueAtTime(f0, when);
        o.frequency.exponentialRampToValueAtTime(f1, when + dur * 0.55);
        o2.frequency.setValueAtTime(f0 * 2.01, when);
        o2.frequency.exponentialRampToValueAtTime(f1 * 2.0, when + dur * 0.55);
        // tiny vibrato
        const lfo = ctx.createOscillator(); lfo.frequency.value = 28 + (index % 3) * 6;
        const lg = ctx.createGain(); lg.gain.value = f1 * 0.035;
        lfo.connect(lg); lg.connect(o.frequency);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(vol, when + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        const g2 = ctx.createGain(); g2.gain.value = 0.22;
        let dst = AUDIO.fxGain;
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(dst); dst = p; }
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(dst);
        o.start(when); o2.start(when); lfo.start(when);
        o.stop(when + dur + 0.03); o2.stop(when + dur + 0.03); lfo.stop(when + dur + 0.03);
      };
      if (tumble) {
        mk(0, base * 1.25, base * 0.72, 0.09, 0.075);
        mk(0.11, base * 0.95, base * 0.62, 0.13, 0.06);
      } else {
        mk(0, base, base * (1.45 + Math.random() * 0.35), 0.11, 0.07);
        if (Math.random() < 0.4) mk(0.13, base * 1.1, base * 0.82, 0.09, 0.05);
      }
    } catch (e) {}
  },
  wobble(kind) {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'lamp') { _tone('triangle', 880 + Math.random() * 200, 640, t, 0.14, 0.045); _tone('sine', 1760, 1500, t, 0.1, 0.025); }
    else _noiseBurst(t, 0.06, 'bandpass', 700, 380, 2.0, 0.045);
  },
  thud(kind, force = 2) {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    if (t - _lastThudAt < 0.06) return; _lastThudAt = t;
    const v = clamp(force / 3.2, 0.35, 1.1);
    _tone('sine', 125, 48, t, 0.16, 0.14 * v);
    _noiseBurst(t, 0.11, 'lowpass', 520, 160, 0.7, 0.08 * v);
    if (kind === 'lamp') { _tone('sine', 2100, 1900, t, 0.22, 0.03 * v); _tone('triangle', 1420, 1380, t, 0.16, 0.025 * v); }
    if (kind === 'pine') _noiseBurst(t, 0.16, 'highpass', 1800, 900, 0.7, 0.035 * v);
  },
  chargeReady() {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    _bell(midiToFreq(88), t, 0.55, 0.11, -0.2, AUDIO.fxGain, 1.4);
    _bell(midiToFreq(95), t + 0.085, 0.7, 0.11, 0.2, AUDIO.fxGain, 1.4);
    _noiseBurst(t, 0.22, 'highpass', 3200, 5200, 0.6, 0.025);
  },
  chimeCluster() {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    [88, 92, 95, 100].forEach((m, i) => _bell(midiToFreq(m), t + i * 0.045, 0.6, 0.085, -0.3 + i * 0.2, AUDIO.fxGain, 1.3));
  },
  pop(act) {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    _tone('sine', 170, 62, t, 0.26, 0.26);
    _tone('sine', 340, 180, t, 0.12, 0.1);
    _noiseBurst(t, 0.18, 'lowpass', 1100, 240, 0.8, 0.11);
    [72, 76, 79, 84, 88].forEach((m, i) => _bell(midiToFreq(m), t + 0.05 + i * 0.055, 0.7, 0.085, -0.4 + i * 0.2, AUDIO.fxGain, 1.3));
  },
  treeWhoosh() {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    _noiseBurst(t, 0.3, 'bandpass', 320, 1600, 0.9, 0.06);
    _bell(midiToFreq(84), t + 0.03, 0.8, 0.09, 0.1, AUDIO.fxGain, 1.2);
    _bell(midiToFreq(91), t + 0.1, 0.8, 0.08, -0.1, AUDIO.fxGain, 1.2);
  },
  revealStart(fromAct, toAct) {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    // quick rising magic swell
    _noiseBurst(t, 0.42, 'bandpass', 260, 2600, 1.6, 0.085);
    _tone('sine', 140, 320, t, 0.34, 0.08);
    for (let i = 0; i < 4; i++) _bell(midiToFreq(76 + [0, 4, 7, 12][i]), t + i * 0.055, 0.35, 0.055, (i - 1.5) * 0.25, AUDIO.fxGain, 1.2);
  },
  revealSwitch(toAct, fromAct, pal) {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    // deep, cosy yeti-whoomp
    _tone('sine', 155, 58, t, 0.34, 0.28);
    _tone('triangle', 230, 116, t, 0.2, 0.1);
    _noiseBurst(t, 0.34, 'lowpass', 1500, 260, 0.8, 0.15);
    _noiseBurst(t, 0.5, 'highpass', 3600, 6800, 0.7, 0.035);
    // chandelier of bells in the new palette's key
    const chords = [[72, 76, 79, 84, 88], [69, 72, 76, 81, 84], [74, 77, 81, 86, 89], [67, 71, 74, 79, 83]][toAct % 4];
    chords.forEach((m, i) => _bell(midiToFreq(m), t + 0.06 + i * 0.07, 1.1, 0.085, -0.45 + i * 0.22, AUDIO.fxGain, 1.3));
    // happy yeti "hmm-hm" low hum
    _tone('sine', 98, 110, t + 0.42, 0.16, 0.09);
    _tone('sine', 124, 147, t + 0.58, 0.22, 0.085);
  },
  revealEnd(act) {
    const ctx = AUDIO.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const notes = [84, 88, 91, 96, 100];
    notes.forEach((m, i) => _bell(midiToFreq(m), t + i * 0.065, 0.9, 0.07, -0.3 + i * 0.15, AUDIO.fxGain, 1.2));
    _noiseBurst(t, 0.5, 'highpass', 5200, 7200, 0.6, 0.02);
  },
};

/* ─────────────── continuous update: music scheduler, slosh layer ─────────────── */
function updateAudio(dt) {
  const ctx = AUDIO.ctx;
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;

  // --- music box scheduler ---
  if (!AUDIO.music.nextTime || AUDIO.music.nextTime < t - 0.6) {
    AUDIO.music.nextTime = t + 0.12;
  }
  const m = AUDIO.music;
  let guard = 0;
  while (m.nextTime < t + 0.16 && guard++ < 8) {
    const [midi, units] = MELODY[m.idx];
    const when = m.nextTime;
    const unitDur = m.unit * (1 - 0.035 * clamp(sim.power, 0, 1));
    if (midi > 0) {
      const detune = (Math.random() - 0.5) * 0.008 + sim.power * 0.006 * Math.sin(t * 20 + m.idx);
      _bell(midiToFreq(midi) * (1 + detune), when, Math.max(0.75, units * unitDur * 2.5), 0.175, ((m.idx % 4) - 1.5) * 0.14, AUDIO.musicGain, 1.0);
      if (units >= 2) _bell(midiToFreq(midi + 12) * (1 + detune), when + 0.012, 0.9, 0.05, 0.15, AUDIO.musicGain, 1.1);
    }
    // simple oom-pah accompaniment on quarter-note pulses
    const stepBefore = m.step;
    if (stepBefore % 4 === 0) {
      const bar = Math.floor(stepBefore / 8) % BASS_ROOTS.length;
      const root = BASS_ROOTS[bar];
      const onBeat = stepBefore % 8 === 0;
      _bell(midiToFreq(onBeat ? root : root + 7), when, 0.95, onBeat ? 0.088 : 0.056, onBeat ? 0 : 0.12, AUDIO.musicGain, 0.6);
      if (onBeat) {
        _bell(midiToFreq(root + 12), when + 0.01, 0.8, 0.044, -0.1, AUDIO.musicGain, 0.6);
        _bell(midiToFreq(root + 16), when + 0.01, 0.8, 0.042, 0.1, AUDIO.musicGain, 0.6);
      }
    }
    m.step = (m.step + units) % 64;
    m.nextTime += units * unitDur;
    m.idx = (m.idx + 1) % MELODY.length;
  }

  // --- continuous slosh / rumble layer follows the shaking ---
  const p = clamp(sim.power * 0.85 + sim.agitate * 0.35, 0, 1);
  const target1 = p * 0.25 + sim.charge * 0.03;
  if (AUDIO.sloshGain) {
    AUDIO.sloshGain.gain.setTargetAtTime(target1, t, 0.05);
    AUDIO.sloshFilter.frequency.setTargetAtTime(320 + p * 620 + 120 * Math.sin(sim.time * 7), t, 0.06);
    AUDIO.slosh2Gain.gain.setTargetAtTime(p * p * 0.09, t, 0.05);
    AUDIO.slosh2Filter.frequency.setTargetAtTime(1000 + p * 1500, t, 0.06);
    AUDIO.rumbleGain.gain.setTargetAtTime(p * 0.1, t, 0.05);
    AUDIO.rumbleOsc.frequency.setTargetAtTime(52 + p * 26, t, 0.08);
  }
  // duck the music while the globe is being shaken hard / during the big poof
  if (AUDIO.musicGain) {
    const duck = 1 - 0.55 * smoothstep(0.15, 0.8, p) - (sim.transition ? 0.2 * Math.sin(saturate(sim.transition.t / sim.transition.dur) * Math.PI) : 0);
    AUDIO.musicGain.gain.setTargetAtTime(duck, t, 0.12);
  }
}

/* ─────────────── sound button ─────────────── */
function setupSoundButton() {
  const btn = document.getElementById('soundBtn');
  if (!btn) return;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    initAudioOnGesture();
    AUDIO.muted = !AUDIO.muted;
    btn.classList.toggle('muted', AUDIO.muted);
    btn.setAttribute('aria-label', AUDIO.muted ? 'Unmute sound' : 'Mute sound');
    applyMuteGain();
  });
  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
}

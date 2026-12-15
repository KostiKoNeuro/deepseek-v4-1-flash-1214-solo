/* ==========================================================================
   Sound: generated score (assets/music.mp3) + live Web Audio sound effects.
   Every effect is scheduled on the shared film timeline; no audio files
   besides the music are needed.
   ========================================================================== */

let actx = null, dryBus = null, wetInput = null, noiseBuf = null, sfxInited = false;
let humRef = null;

function makeNoiseBuffer() {
  const len = Math.floor(actx.sampleRate * 2.2);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  let seed = 1234567;
  for (let i = 0; i < len; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = (seed / 4294967296) * 2 - 1; }
  return buf;
}
function makeImpulse(dur = 1.9, decay = 2.6) {
  const len = Math.floor(actx.sampleRate * dur);
  const buf = actx.createBuffer(2, len, actx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function initAudio() {
  if (sfxInited) { if (actx && actx.state === 'suspended') actx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = new AC();
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 20; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    const master = actx.createGain(); master.gain.value = 0.62;
    master.connect(comp);
    /* silent tap for diagnostics (does not alter the sound) */
    const tap = actx.createAnalyser(); tap.fftSize = 2048;
    comp.connect(tap); tap.connect(actx.destination);
    window.__sfxAnalyser = tap;
    dryBus = actx.createGain(); dryBus.gain.value = 1; dryBus.connect(master);
    const conv = actx.createConvolver(); conv.buffer = makeImpulse();
    const wetGain = actx.createGain(); wetGain.gain.value = 0.8;
    wetInput = actx.createGain(); wetInput.gain.value = 1;
    wetInput.connect(conv); conv.connect(wetGain); wetGain.connect(master);
    noiseBuf = makeNoiseBuffer();
    sfxInited = true;
  } catch (e) { actx = null; }
}

function route(node, pan = 0, wet = 0) {
  let n = node;
  if (pan) { const p = actx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); n = p; }
  n.connect(dryBus);
  if (wet > 0) { const s = actx.createGain(); s.gain.value = wet; n.connect(s); s.connect(wetInput); }
}

function tone(f, o = {}) {
  if (!actx) return;
  const t0 = actx.currentTime + (o.t || 0), dur = o.dur ?? 0.3, vol = o.vol ?? 0.2, a = o.a ?? 0.006;
  const osc = actx.createOscillator(); osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(Math.max(20, f), t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + (o.slideDur ?? dur));
  if (o.detune) osc.detune.value = o.detune;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let n = osc;
  if (o.filter) { const flt = actx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = o.filter; flt.Q.value = 0.7; osc.connect(flt); n = flt; }
  n.connect(g); route(g, o.pan || 0, o.wet || 0);
  osc.start(t0); osc.stop(t0 + dur + 0.06);
}

function noise(o = {}) {
  if (!actx) return;
  const t0 = actx.currentTime + (o.t || 0), dur = o.dur ?? 0.25, vol = o.vol ?? 0.18, a = o.a ?? 0.005;
  const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const flt = actx.createBiquadFilter(); flt.type = o.type || 'bandpass';
  flt.frequency.setValueAtTime(o.f || 1200, t0);
  if (o.f2) flt.frequency.exponentialRampToValueAtTime(Math.max(40, o.f2), t0 + dur);
  flt.Q.value = o.q ?? 1;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt); flt.connect(g); route(g, o.pan || 0, o.wet || 0);
  src.start(t0, Math.random() * 1.2); src.stop(t0 + dur + 0.06);
}

/* slowly swelling noise (breath, steam, wind, portal) */
function noiseSwell(o = {}) {
  if (!actx) return;
  const t0 = actx.currentTime + (o.t || 0), dur = o.dur ?? 1, vol = o.vol ?? 0.15, peak = o.peak ?? 0.62;
  const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const flt = actx.createBiquadFilter(); flt.type = o.type || 'bandpass';
  flt.frequency.setValueAtTime(o.f || 500, t0);
  if (o.f2) flt.frequency.exponentialRampToValueAtTime(Math.max(40, o.f2), t0 + dur);
  flt.Q.value = o.q ?? 0.9;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t0 + dur * peak);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt); flt.connect(g); route(g, o.pan || 0, o.wet ?? 0.15);
  src.start(t0, Math.random() * 1.2); src.stop(t0 + dur + 0.08);
}
function noiseBed(dur, f, vol, type = 'bandpass', q = 0.5, wet = 0.1, f2 = null) {
  if (!actx) return;
  const t0 = actx.currentTime, src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const flt = actx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t0);
  if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  flt.Q.value = q;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + Math.min(1.1, dur * 0.25));
  g.gain.setValueAtTime(vol, t0 + dur - Math.min(1.3, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt); flt.connect(g); route(g, 0, wet);
  src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
}

function celesta(f, o = {}) {
  if (!actx) return;
  const t = o.t || 0, vol = o.vol ?? 0.12, pan = o.pan || 0, wet = o.wet ?? 0.35;
  tone(f, { t, dur: o.dur ?? 1.1, vol, a: 0.004, pan, wet, type: 'sine' });
  tone(f * 2.01, { t, dur: 0.5, vol: vol * 0.24, a: 0.003, pan, wet, type: 'sine' });
  tone(f * 4.07, { t, dur: 0.18, vol: vol * 0.1, a: 0.002, pan, wet, type: 'sine' });
}
function chimeRun(t, freqs, step = 0.08, vol = 0.1, wet = 0.4, pan = 0) {
  freqs.forEach((f, i) => celesta(f, { t: t + i * step, vol, wet, pan: pan + (i % 2 ? 0.12 : -0.12) }));
}

function bell(freq, o = {}) {
  if (!actx) return;
  const t0 = actx.currentTime + (o.t || 0), vol = o.vol ?? 0.3, pan = o.pan || 0, wet = o.wet ?? 0.45;
  const parts = [[0.5, 0.24, 3.4], [1, 0.52, 2.9], [1.19, 0.3, 2.3], [1.5, 0.2, 1.8], [2.0, 0.2, 1.5], [2.51, 0.12, 1.15], [3.01, 0.09, 0.9], [4.17, 0.07, 0.65], [5.43, 0.04, 0.45]];
  for (const [ratio, amp, dec] of parts) {
    const f = freq * ratio;
    for (const det of [-3, 4]) {
      const osc = actx.createOscillator(); osc.type = 'sine'; osc.frequency.value = f; osc.detune.value = det;
      const g = actx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol * amp * 0.55), t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
      osc.connect(g); route(g, pan, wet);
      osc.start(t0); osc.stop(t0 + dec + 0.05);
    }
  }
  noise({ t: o.t || 0, dur: 0.07, vol: vol * 0.25, f: 2600, type: 'bandpass', q: 1.4, pan, wet });
}

/* ------------------------- individual effects */
function sPop(f = 420, vol = 0.2, pan = 0) {
  tone(f, { to: f * 2.15, dur: 0.11, vol, a: 0.004, pan, wet: 0.15 });
  noise({ dur: 0.05, vol: vol * 0.35, f: f * 3, type: 'bandpass', q: 2, pan });
}
function sBubbleIn() {
  tone(330, { to: 760, dur: 0.24, vol: 0.13, a: 0.02, wet: 0.3 });
  tone(495, { to: 1140, dur: 0.2, vol: 0.07, a: 0.02, wet: 0.3 });
  celesta(1318.5, { t: 0.1, vol: 0.1 }); celesta(1975.5, { t: 0.17, vol: 0.08 });
}
function sBubbleBurst() {
  noise({ dur: 0.3, vol: 0.22, f: 1200, f2: 4800, type: 'bandpass', q: 0.8, wet: 0.2 });
  tone(700, { to: 190, dur: 0.18, vol: 0.12, type: 'triangle' });
  chimeRun(0.02, [1568, 2093, 2637], 0.045, 0.07);
}
function sHeart() { celesta(1568, { vol: 0.07, dur: 0.8 }); celesta(2093, { t: 0.07, vol: 0.06, dur: 0.8 }); }
function sSwish(vol = 0.16) { noise({ dur: 0.26, vol, f: 600, f2: 3000, type: 'bandpass', q: 1.2, wet: 0.15 }); }
function sPoof(vol = 0.25, f = 520, pan = 0) {
  noise({ dur: 0.32, vol, f: f * 2.2, f2: f * 0.45, type: 'lowpass', q: 0.5, pan, wet: 0.15 });
  tone(105, { to: 52, dur: 0.2, vol: vol * 0.75, type: 'sine', pan });
}
function sClick() { noise({ dur: 0.035, vol: 0.14, f: 2800, type: 'highpass', q: 0.8 }); tone(1250, { dur: 0.035, vol: 0.09, type: 'square', filter: 2500 }); }
function sDrip(f = 880, vol = 0.2, pan = 0) {
  tone(f, { to: f * 0.42, dur: 0.09, vol, type: 'sine', a: 0.003, pan, wet: 0.3 });
  tone(f * 1.5, { to: f * 0.8, dur: 0.045, vol: vol * 0.28, type: 'sine', a: 0.002, pan });
  noise({ dur: 0.025, vol: vol * 0.2, f: 3200, type: 'bandpass', q: 2, pan });
}
function sIdea() { chimeRun(0, [1046.5, 1318.5, 1568, 2093, 2639], 0.055, 0.11, 0.45); }
function sStep() { tone(88, { to: 55, dur: 0.11, vol: 0.11, type: 'sine' }); noise({ dur: 0.08, vol: 0.06, f: 480, f2: 260, type: 'lowpass' }); }
function sThud() { tone(74, { to: 42, dur: 0.22, vol: 0.24, type: 'sine' }); noise({ dur: 0.18, vol: 0.16, f: 360, f2: 160, type: 'lowpass' }); }
function sTick() { tone(1180, { dur: 0.035, vol: 0.11, type: 'triangle', filter: 3600 }); noise({ dur: 0.018, vol: 0.06, f: 2300, type: 'bandpass', q: 3 }); }
function sFirework(vol = 0.26, pan = 0, dist = 0) {
  tone(120, { to: 42, dur: 0.32, vol: vol * 0.9, type: 'sine', pan });
  noise({ dur: 0.22, vol: vol * 0.9, f: 1800, f2: 700, type: 'bandpass', q: 0.6, pan, wet: 0.3 });
  for (let i = 0; i < 14; i++) {
    const tt = 0.08 + rnd(401 + dist, i) * 0.9;
    noise({ t: tt, dur: 0.03 + 0.03 * rnd(403 + dist, i), vol: vol * (0.28 + 0.3 * rnd(405 + dist, i)), f: 3200 + 2600 * rnd(407 + dist, i), type: 'bandpass', q: 2.2, pan: pan + (rnd(409 + dist, i) - 0.5) * 0.6, wet: 0.3 });
    if (i % 4 === 0) tone(2200 + 1800 * rnd(411 + dist, i), { t: tt, dur: 0.09, vol: vol * 0.1, type: 'sine', pan });
  }
}
function sMagicRise() {
  noiseSwell({ dur: 3.1, f: 200, f2: 4200, vol: 0.2, q: 0.8, peak: 0.84, wet: 0.3 });
  noiseSwell({ dur: 1.75, t: 1.35, f: 900, f2: 6000, vol: 0.16, q: 1.2, peak: 0.86, wet: 0.3 });
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093, 2637, 3135.96];
  notes.forEach((f, i) => celesta(f, { t: 0.35 + i * 0.14, vol: 0.085, wet: 0.5, pan: (i % 2 ? 0.2 : -0.2) }));
  noiseSwell({ dur: 0.55, t: 2.6, f: 1500, f2: 6500, vol: 0.22, type: 'highpass', q: 0.6, peak: 0.8, wet: 0.25 });
  celesta(2093, { t: 3.02, vol: 0.16, dur: 1.8, wet: 0.55 });
  bell(1046.5, { t: 3.03, vol: 0.16, wet: 0.55 });
}
function sLampHumOn() {
  if (!actx) return;
  stopLampHum();
  const osc = actx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 58;
  const osc2 = actx.createOscillator(); osc2.type = 'sine'; osc2.frequency.value = 117;
  const flt = actx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 340;
  const g = actx.createGain(); const t0 = actx.currentTime;
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.035, t0 + 0.12);
  const g2 = actx.createGain(); g2.gain.value = 0.012;
  osc.connect(flt); osc2.connect(g2); g2.connect(flt); flt.connect(g);
  g.connect(dryBus);
  osc.start(); osc2.start();
  humRef = { osc, osc2, g };
}
function stopLampHum() {
  if (!humRef) return;
  try { const t = actx.currentTime; humRef.g.gain.cancelScheduledValues(t); humRef.g.gain.setValueAtTime(humRef.g.gain.value, t); humRef.g.gain.linearRampToValueAtTime(0.0001, t + 0.08); humRef.osc.stop(t + 0.12); humRef.osc2.stop(t + 0.12); } catch (e) { }
  humRef = null;
}
function sSleighShake(dur = 0.82) {
  if (!actx) return;
  const t0 = actx.currentTime, n = 28;
  for (let i = 0; i < n; i++) {
    const tt = i * (dur / n) + 0.008 * Math.sin(i * 2.7);
    const sw = Math.pow(Math.sin(Math.PI * clamp((tt + 0.03) / (dur + 0.03))), 0.55);
    const accent = i % 4 === 0 ? 1.35 : 1;
    const vol = 0.075 * sw * accent;
    const base = t0 + tt;
    const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const flt = actx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 5200 + 1800 * rnd(421, i); flt.Q.value = 1.4;
    const g = actx.createGain(); g.gain.setValueAtTime(0.0001, base); g.gain.linearRampToValueAtTime(vol, base + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, base + 0.065);
    src.connect(flt); flt.connect(g); route(g, (rnd(423, i) - 0.5) * 0.7, 0.25);
    src.start(base, rnd(425, i)); src.stop(base + 0.09);
    tone(3100 + 1500 * rnd(427, i), { t: tt, dur: 0.09, vol: vol * 0.35, type: 'triangle', filter: 7000, pan: (rnd(429, i) - 0.5) * 0.6, wet: 0.25 });
  }
}

/* ------------------------- the event list (time in seconds) */
const SFX = [
  [T.blink1, () => tone(880, { dur: 0.05, vol: 0.04, type: 'sine' })],
  [T.bubbleIn, sBubbleIn],
  [3.15, sHeart], [4.0, sHeart], [4.85, sHeart],
  [T.bubbleOut, sBubbleBurst],
  [T.towel, () => sSwish(0.17)],
  [T.popLounge, () => { sPoof(0.26, 560); sPop(360, 0.18); }],
  [T.lampSlide + 0.3, () => sThud()],
  [T.lampOn, () => { sClick(); sLampHumOn(); tone(220, { to: 440, dur: 0.18, vol: 0.06, type: 'triangle' }); }],
  [8.06, () => sDrip(960, 0.2, 0.15)],
  [8.34, () => sDrip(840, 0.19, 0.05)],
  [8.58, () => sDrip(1020, 0.18, 0.15)],
  [T.wobble + 0.04, () => { tone(300, { to: 520, dur: 0.1, vol: 0.09, type: 'triangle' }); }],
  [8.74, () => sDrip(760, 0.19, -0.1)],
  [T.panic, () => { sPop(300, 0.24); sPoof(0.28, 500); }],
  [8.9, () => sDrip(900, 0.17, 0.05)],
  [T.leap, () => sSwish(0.18)],
  [T.land, () => sPoof(0.22, 420, -0.2)],
  [T.pat1, () => sPoof(0.2, 620, -0.2)],
  [T.pat2, () => sPoof(0.22, 700, -0.2)],
  [T.restore, () => { sPoof(0.3, 600, -0.2); chimeRun(0.02, [1046.5, 1568], 0.05, 0.07); }],
  [T.inhale, () => noiseSwell({ dur: 0.16, f: 500, f2: 1500, vol: 0.07, q: 1.2, peak: 0.9 })],
  [T.breath, () => { noiseSwell({ dur: 0.48, f: 850, f2: 2600, vol: 0.19, q: 0.9, peak: 0.55, wet: 0.2 }); noise({ dur: 0.4, vol: 0.05, f: 5200, type: 'highpass', q: 0.7 }); }],
  [9.94, () => { noise({ dur: 0.3, vol: 0.12, f: 2600, f2: 900, type: 'bandpass', q: 0.7 }); celesta(2637, { vol: 0.06 }); }],
  [T.lampOff, () => { stopLampHum(); sClick(); sPoof(0.18, 380, 0.35); }],
  [10.14, () => tone(150, { to: 70, dur: 0.16, vol: 0.1, type: 'triangle', pan: 0.3 })],
  [10.26, () => { tone(520, { to: 290, dur: 0.55, vol: 0.055, type: 'sine', filter: 1300, a: 0.08, wet: 0.2 }); noiseSwell({ dur: 0.6, f: 700, f2: 380, vol: 0.055, q: 0.8, peak: 0.4 }); }],
  [10.56, () => celesta(1568, { vol: 0.055 })],
  [T.idea, sIdea],
  [T.casePop, () => { sPop(380, 0.2); sPoof(0.17, 520); }],
  [T.caseGrab, () => sPop(560, 0.13)],
  [11.33, sStep], [11.6, sStep], [11.86, sStep], [12.12, sStep], [12.38, sStep], [12.64, sStep],
  [T.arrive + 0.05, () => sThud()],
  [TICKS[0], sTick], [TICKS[1], sTick], [TICKS[2], sTick], [TICKS[3], sTick], [TICKS[4], sTick],
  [T.wish - 0.08, () => { chimeRun(0, [1046.5, 1318.5, 1568, 2093, 2637], 0.085, 0.075, 0.5); bell(523.25, { vol: 0.11, wet: 0.5 }); }],
  [T.midnight, () => { bell(261.63, { vol: 0.42, wet: 0.45 }); bell(523.25, { vol: 0.2, wet: 0.45 }); sFirework(0.24, -0.35, 1); }],
  [T.chime2, () => { bell(329.63, { vol: 0.34, wet: 0.45 }); sFirework(0.2, 0.3, 2); }],
  [T.chime3, () => { bell(392.0, { vol: 0.34, wet: 0.45 }); sFirework(0.2, 0.65, 3); }],
  [15.56, () => sFirework(0.17, -0.5, 4)],
  [T.swirl, sMagicRise],
  [T.portal + 0.02, () => noiseSwell({ dur: 1.7, f: 700, f2: 5200, vol: 0.2, q: 0.9, peak: 0.86, wet: 0.25 })],
  [T.summer, () => { celesta(1046.5, { vol: 0.15, dur: 1.6, wet: 0.5 }); celesta(1568, { t: 0.05, vol: 0.12, dur: 1.4, wet: 0.5 }); chimeRun(0.08, [2093, 2637, 3136], 0.07, 0.07); }],
  [T.summer, () => noiseBed(13.9, 480, 0.035, 'lowpass', 0.4, 0.12, 720)],
  [18.12, () => sPoof(0.22, 500)],
  [18.7, () => tone(240, { to: 460, dur: 0.18, vol: 0.11, type: 'triangle', wet: 0.2 })],
  [18.72, () => chimeRun(0, [1318.5, 1568, 2093], 0.06, 0.08)],
  [19.02, () => { sPoof(0.17, 520); }],
  [19.45, () => celesta(1568, { vol: 0.07 })], [19.75, () => celesta(2093, { vol: 0.065 })], [20.02, () => celesta(1760, { vol: 0.07 })],
  [20.44, () => { sSwish(0.07); celesta(2637, { vol: 0.065 }); }],
  [T.butterflyOff + 0.02, () => { sSwish(0.06); celesta(2093, { vol: 0.05 }); }],
  [T.summerDrip, () => { sDrip(720, 0.24, -0.2); tone(300, { to: 220, dur: 0.25, vol: 0.05, type: 'sine' }); }],
  [21.92, () => sDrip(640, 0.21, 0.2)],
  [22.3, () => sDrip(780, 0.2, 0.05)],
  [22.62, () => sDrip(600, 0.2, 0.1)],
  [22.92, () => sDrip(700, 0.19, -0.2)],
  [23.18, () => sDrip(580, 0.18, 0.15)],
  [T.loungeSum, () => { sPoof(0.25, 520); sPop(420, 0.16); chimeRun(0.05, [659.25, 783.99, 1046.5], 0.09, 0.075, 0.45); }],
  [23.96, () => sDrip(640, 0.16, 0.2)], [24.4, () => sDrip(720, 0.15, 0)],
  [24.82, () => sDrip(560, 0.16, 0.25)], [25.2, () => sDrip(670, 0.15, 0.15)],
  [25.12, () => { celesta(1318.5, { vol: 0.06, wet: 0.5 }); celesta(1975.5, { t: 0.12, vol: 0.055, wet: 0.5 }); }],
  [25.58, () => sDrip(600, 0.15, 0)], [25.9, () => sDrip(520, 0.15, -0.15)],
  [T.vanish - 0.05, () => { sPop(260, 0.16); noiseSwell({ dur: 0.35, f: 500, f2: 1800, vol: 0.1, q: 0.9, peak: 0.7 }); }],
  [T.steam, () => {
    noiseSwell({ dur: 1.45, f: 460, f2: 2800, vol: 0.19, q: 0.85, peak: 0.72, wet: 0.25 });
    chimeRun(0.05, [783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32], 0.12, 0.085, 0.5);
  }],
  [T.cloudFull, () => {
    bell(523.25, { vol: 0.3, wet: 0.5 }); bell(783.99, { vol: 0.17, wet: 0.5 });
    chimeRun(0.03, [1046.5, 1318.5, 1568, 2093, 2637, 3136], 0.065, 0.09, 0.5);
    noiseSwell({ dur: 0.8, f: 2200, f2: 6000, vol: 0.1, type: 'highpass', q: 0.7, peak: 0.3, wet: 0.3 });
  }],
  [T.flip, () => noiseSwell({ dur: 0.62, f: 420, f2: 2400, vol: 0.16, q: 1.0, peak: 0.55, wet: 0.2 })],
  [T.flipEnd + 0.02, () => { celesta(1568, { vol: 0.1 }); celesta(2093, { t: 0.07, vol: 0.08 }); }],
  [29.1, () => chimeRun(0, [1318.5, 1568, 1975.5], 0.09, 0.06)],
  [T.thought, () => { sPop(520, 0.14); chimeRun(0.04, [523.25, 659.25, 783.99, 1046.5], 0.11, 0.085, 0.45); }],
  [30.62, () => tone(620, { to: 660, dur: 0.12, vol: 0.05, type: 'sine' })],
  [30.82, () => tone(660, { to: 700, dur: 0.12, vol: 0.05, type: 'sine' })],
  [T.thoughtPop, () => { sPop(640, 0.15); sSwish(0.18); noiseSwell({ dur: 0.5, f: 700, f2: 3200, vol: 0.18, q: 1.2, peak: 0.45, wet: 0.25 }); }],
  [31.5, () => noiseSwell({ dur: 0.55, f: 2400, f2: 500, vol: 0.12, q: 1.0, peak: 0.35 })],
  [T.cutHome, () => { noiseSwell({ dur: 0.45, f: 1800, f2: 6500, vol: 0.2, type: 'highpass', q: 0.6, peak: 0.25, wet: 0.25 }); chimeRun(0, [1046.5, 1568, 2093, 2637], 0.055, 0.08, 0.5); }],
  [T.homeArrive, () => { celesta(784, { vol: 0.1, wet: 0.5 }); celesta(1046.5, { t: 0.08, vol: 0.09, wet: 0.5 }); sPoof(0.16, 500); }],
  [32.95, () => sFirework(0.2, -0.45, 11)],
  [33.06, () => noiseSwell({ dur: 0.18, f: 300, f2: 650, vol: 0.12, q: 0.9, peak: 0.7 })],
  [33.24, () => noiseSwell({ dur: 0.18, f: 340, f2: 720, vol: 0.13, q: 0.9, peak: 0.7 })],
  [T.shake, () => sSleighShake(0.84)],
  [T.shake + 0.04, () => { sPoof(0.2, 450); noiseBed(5.2, 420, 0.05, 'bandpass', 0.4, 0.15, 620); }],
  [T.snowStart + 0.02, () => { sPoof(0.3, 380); noiseSwell({ dur: 0.9, f: 600, f2: 200, vol: 0.16, type: 'lowpass', q: 0.5, peak: 0.35, wet: 0.15 }); }],
  [33.7, () => chimeRun(0, [1318.5, 1568, 2093], 0.07, 0.06)],
  [33.6, () => sFirework(0.25, 0.35, 12)],
  [34.72, () => sFirework(0.23, -0.4, 13)],
  [34.9, () => chimeRun(0, [1568, 1975.5, 2637], 0.07, 0.055)],
  [35.08, () => { celesta(2637, { vol: 0.14, wet: 0.5 }); celesta(3136, { t: 0.06, vol: 0.1, wet: 0.5 }); celesta(2093, { t: 0.12, vol: 0.08, wet: 0.5 }); }],
  [35.45, () => sFirework(0.2, 0.4, 17)],
  [35.55, () => chimeRun(0, [1046.5, 1318.5, 1568], 0.08, 0.06)],
  [36.15, () => sFirework(0.19, 0.7, 14)],
  [36.6, () => chimeRun(0, [1568, 2093, 2637, 3136], 0.06, 0.055)],
  [37.15, () => sFirework(0.25, -0.35, 15)],
  [37.55, () => chimeRun(0, [1046.5, 1318.5, 1568, 2093], 0.1, 0.06, 0.5)],
  [38.0, () => sFirework(0.16, 0.3, 16)]
].sort((a, b) => a[0] - b[0]);

function triggerSounds(t0, t1) {
  if (!actx || actx.state !== 'running') return;
  for (const [et, fn] of SFX) {
    if (et > t0 + 1e-6 && et <= t1 + 1e-6) {
      try { fn(); } catch (e) { (window.__sfxErrors = window.__sfxErrors || []).push(et + ': ' + e.message); }
    }
  }
}

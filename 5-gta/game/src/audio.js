// ============================================================================
// MIRAGE BAY — procedural WebAudio: synthwave / latin / news radio, engine,
// sirens, tires, horns, crashes and all sound effects. No audio files needed.
// ============================================================================
import { clamp, lerp, TAU } from './utils.js';

export const STATIONS = [
  { id: 'mirage', name: 'MIRAGE FM 98.6', short: 'MIRAGE FM 98.6', tag: 'SYNTHWAVE', genre: 'Neon Coast — synthwave for the criminally inclined', host: 'MIRAGE FM', bpm: 100 },
  { id: 'calle', name: 'CALLE 88.3', short: 'CALLE 88.3', tag: 'LATIN POP', genre: 'Sol Caliente — reggaetón para la calle', host: 'CALLE 88', bpm: 95 },
  { id: 'kbust', name: 'K-BUST 104.7', short: 'K-BUST 104.7', tag: 'NEWS RADIO', genre: 'Traffic, weather and whatever Rico just did', host: 'K-BUST NEWS', bpm: 88 },
  { id: 'off', name: 'RADIO OFF', short: 'RADIO OFF', tag: '', genre: 'Silence. Just you and the engine.', host: '', bpm: 100 },
];

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Synthwave: Am – F – C – G (4 bars)
const SW_CHORDS = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
const SW_ROOTS = [33, 29, 36, 31];
const SW_ARP_IDX = [0, 1, 2, 1, 3, 2, 1, 2, 0, 1, 2, 1, 3, 2, 3, 2];
const SW_BASS_PAT = [0, 0, 12, 0, 7, 0, 12, 7];
const SW_LEAD = { 0: 76, 4: 76, 6: 74, 8: 72, 12: 69, 16: 72, 20: 72, 22: 69, 24: 67, 28: 65, 32: 67, 36: 72, 38: 74, 40: 76, 44: 79, 48: 74, 52: 71, 54: 74, 56: 76, 60: 72 };

// Latin pop: C – Am – F – G
const LT_CHORDS = [[60, 64, 67, 72], [57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67]];
const LT_ROOTS = [36, 33, 29, 31];
const LT_MELODY = [
  { 0: 76, 2: 79, 4: 81, 6: 79, 8: 76, 10: 74, 12: 72, 14: 74 },
  { 0: 72, 2: 76, 4: 74, 6: 72, 8: 69, 10: 72, 12: 74, 14: 76 },
  { 0: 77, 2: 81, 4: 79, 6: 77, 8: 76, 10: 74, 12: 72, 14: 74 },
  { 0: 74, 2: 79, 4: 76, 6: 74, 8: 71, 10: 74, 12: 76, 14: 79 },
];

export class AudioEngine {
  constructor(game) {
    this.game = game;
    this.ctx = null; this.ready = false;
    this.stationIndex = 0;
    this.stationStep = 0;
    this.nextNoteTime = 0;
    this.musicLevel = 0.0; this.musicLevelTarget = 0.55;
    this.muted = false;
    this._sirenAcc = 0;
    this._lastHit = 0;
    this.radioOn = true;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain(); this.master.gain.value = 0.85;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 22; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(ctx.destination);
      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.82; this.sfxBus.connect(this.master);
      this.ambientBus = ctx.createGain(); this.ambientBus.gain.value = 0.55; this.ambientBus.connect(this.master);
      this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.0001; this.musicBus.connect(this.master);

      // reverb
      const len = Math.floor(ctx.sampleRate * 1.9);
      const imp = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = imp.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      this.reverb = ctx.createConvolver(); this.reverb.buffer = imp;
      this.reverbOut = ctx.createGain(); this.reverbOut.gain.value = 0.42;
      this.reverb.connect(this.reverbOut); this.reverbOut.connect(this.musicBus);
      // echo / delay
      this.delay = ctx.createDelay(1.0); this.delay.delayTime.value = 0.33;
      const fb = ctx.createGain(); fb.gain.value = 0.3;
      const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2400;
      this.delay.connect(dlp); dlp.connect(fb); fb.connect(this.delay);
      this.delayOut = ctx.createGain(); this.delayOut.gain.value = 0.5; this.delay.connect(this.delayOut); this.delayOut.connect(this.musicBus);
      // noise buffer
      const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;

      this._initEngine();
      this._initLoops();
      this.ready = true;
      this.nextNoteTime = ctx.currentTime + 0.1;
      this.timer = setInterval(() => this._scheduler(), 25);
    } catch (e) { console.warn('Audio init failed', e); this.ready = false; }
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }

  // ------------------------------------------------------------- primitives
  _gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  _noiseSrc(loop = false) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; return s; }

  _route(node, dest, pan = 0, sends = null) {
    let out = node;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); out.connect(p); out = p; }
    out.connect(dest);
    if (sends) {
      if (sends.rev) { const g = this._gain(sends.rev); out.connect(g); g.connect(this.reverb); }
      if (sends.dly) { const g = this._gain(sends.dly); out.connect(g); g.connect(this.delay); }
    }
  }

  _tone({ freq, type = 'sine', t, dur = 0.2, vol = 0.1, a = 0.005, r = 0.05, sustain = 0.0001, dur2 = null, dest = null, filt = null, q = 0.8, pan = 0, detune = 0, slideTo = null, sends = null, bus = 'music' }) {
    const ctx = this.ctx; t = t ?? ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(10, slideTo), t + dur);
    if (detune) osc.detune.value = detune;
    let node = osc;
    if (filt) {
      const f = ctx.createBiquadFilter(); f.type = filt.type || 'lowpass'; f.Q.value = q;
      f.frequency.setValueAtTime(Math.max(20, filt.freq), t);
      if (filt.to) f.frequency.exponentialRampToValueAtTime(Math.max(20, filt.to), t + (filt.time || dur));
      node.connect(f); node = f;
    }
    const g = ctx.createGain();
    const peak = Math.max(vol, 0.0002);
    const total = dur + r;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(a, total * 0.5));
    if (sustain > 0.0002) {
      const sPeak = Math.max(sustain, 0.0002);
      g.gain.exponentialRampToValueAtTime(sPeak, t + Math.min(dur * 0.7, a + 0.16));
      g.gain.setValueAtTime(sPeak, t + Math.max(dur, a + 0.02));
      g.gain.exponentialRampToValueAtTime(0.0001, t + total);
    } else {
      g.gain.exponentialRampToValueAtTime(0.0001, t + total);
    }
    node.connect(g);
    const outBus = dest || (bus === 'sfx' ? this.sfxBus : bus === 'amb' ? this.ambientBus : this.musicBus);
    this._route(g, outBus, pan, sends);
    osc.start(t); osc.stop(t + total + 0.04);
    return { osc, g };
  }

  _noise({ t, dur = 0.2, vol = 0.2, type = 'lowpass', freq = 1200, q = 0.8, a = 0.003, r = 0.05, freqTo = null, dest = null, pan = 0, sends = null, bus = 'music', sustain = 0.0001 }) {
    const ctx = this.ctx; t = t ?? ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const off = Math.random() * 1.5;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(Math.max(20, freq), t);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t + dur);
    const g = ctx.createGain();
    const peak = Math.max(vol, 0.0002);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(a, dur * 0.5 + 0.001));
    if (sustain > 0.0002) {
      g.gain.setValueAtTime(peak * sustain / vol, t + dur);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    } else g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    src.connect(f); f.connect(g);
    const outBus = dest || (bus === 'sfx' ? this.sfxBus : bus === 'amb' ? this.ambientBus : this.musicBus);
    this._route(g, outBus, pan, sends);
    src.start(t, off); src.stop(t + dur + r + 0.05);
  }

  // ------------------------------------------------------------- drum voices
  _kick(t, vol = 0.5, dest = null) {
    this._tone({ freq: 155, type: 'sine', t, dur: 0.11, vol, r: 0.16, slideTo: 44, bus: 'music', dest });
    this._noise({ t, dur: 0.018, vol: vol * 0.22, type: 'highpass', freq: 1800, r: 0.02, bus: 'music', dest });
  }
  _snare(t, vol = 0.2, dest = null, rev = 0.5) {
    this._noise({ t, dur: 0.13, vol, type: 'bandpass', freq: 1900, q: 0.55, r: 0.07, bus: 'music', dest, sends: { rev } });
    this._tone({ freq: 195, type: 'triangle', t, dur: 0.07, vol: vol * 0.55, slideTo: 130, r: 0.05, bus: 'music', dest });
  }
  _hat(t, vol = 0.04, open = false, dest = null, pan = 0.12) {
    this._noise({ t, dur: open ? 0.16 : 0.035, vol, type: 'highpass', freq: 7600, q: 0.5, r: open ? 0.08 : 0.02, bus: 'music', dest, pan });
  }
  _clap(t, vol = 0.12, dest = null) {
    for (let i = 0; i < 3; i++) this._noise({ t: t + i * 0.014, dur: 0.03, vol: vol * (i === 2 ? 1 : 0.6), type: 'bandpass', freq: 1400, q: 0.7, r: 0.04, bus: 'music', dest });
    this._noise({ t: t + 0.028, dur: 0.13, vol: vol * 0.7, type: 'bandpass', freq: 1250, q: 0.6, r: 0.08, bus: 'music', dest, sends: { rev: 0.4 } });
  }
  _shaker(t, vol = 0.035, dest = null, pan = -0.2) {
    this._noise({ t, dur: 0.035, vol, type: 'highpass', freq: 5200, q: 0.7, r: 0.025, bus: 'music', dest, pan });
  }

  // ------------------------------------------------------------- radio scheduler
  _scheduler() {
    if (!this.ready || !this.radioOn) return;
    const ctx = this.ctx; if (ctx.state !== 'running') return;
    const st = STATIONS[this.stationIndex];
    if (st.id === 'off') { this.nextNoteTime = ctx.currentTime + 0.06; return; }
    if (this._schedStation !== this.stationIndex) { this._schedStation = this.stationIndex; this.stationStep = 0; this.nextNoteTime = ctx.currentTime + 0.08; }
    const stepDur = 60 / st.bpm / 4;
    if (this.nextNoteTime < ctx.currentTime - 0.4) this.nextNoteTime = ctx.currentTime + 0.05;
    let guard = 0;
    while (this.nextNoteTime < ctx.currentTime + 0.16 && guard++ < 16) {
      const t = this.nextNoteTime, step = this.stationStep;
      try {
        if (st.id === 'mirage') this._stepMirage(step, t, stepDur);
        else if (st.id === 'calle') this._stepCalle(step, t, stepDur);
        else if (st.id === 'kbust') this._stepNews(step, t, stepDur);
      } catch (e) { /* never break the scheduler */ }
      this.stationStep++;
      this.nextNoteTime += stepDur;
    }
  }

  // ---- Station 1: MIRAGE FM — synthwave
  _stepMirage(step, t, sd) {
    const bar = Math.floor(step / 16) % 4, s = step % 16;
    const chord = SW_CHORDS[bar], root = SW_ROOTS[bar];
    const barDur = sd * 16;
    if (s === 0) {
      // pad
      for (const n of chord) {
        const f = midi(n);
        this._tone({ freq: f, type: 'sawtooth', t, dur: barDur * 0.96, vol: 0.028, a: 0.32, r: 0.5, sustain: 0.021, detune: -7, filt: { freq: 1150 }, sends: { rev: 0.45 }, pan: -0.25 });
        this._tone({ freq: f, type: 'sawtooth', t, dur: barDur * 0.96, vol: 0.028, a: 0.34, r: 0.5, sustain: 0.021, detune: 7, filt: { freq: 1250 }, sends: { rev: 0.45 }, pan: 0.25 });
      }
      // sub swell
      this._tone({ freq: midi(root), type: 'sine', t, dur: barDur * 0.95, vol: 0.11, a: 0.05, r: 0.3, sustain: 0.07 });
    }
    // bass (8th notes)
    if (s % 2 === 0) {
      const idx = s / 2;
      const note = root + SW_BASS_PAT[idx] + (bar === 3 && idx === 7 ? 5 : 0);
      const f = midi(note);
      this._tone({ freq: f, type: 'sawtooth', t, dur: sd * 1.55, vol: 0.145, a: 0.004, r: 0.05, filt: { type: 'lowpass', freq: 620, to: 180, time: sd }, q: 2.2 });
      this._tone({ freq: f, type: 'square', t, dur: sd * 1.4, vol: 0.055, a: 0.004, r: 0.05, filt: { type: 'lowpass', freq: 420 } });
    }
    // arp (16ths)
    {
      const tones = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24];
      const note = tones[SW_ARP_IDX[s]];
      const f = midi(note);
      this._tone({ freq: f, type: 'sawtooth', t, dur: 0.13, vol: 0.05, a: 0.003, r: 0.09, filt: { type: 'lowpass', freq: 2300, to: 600, time: 0.14 }, q: 3, pan: s % 2 ? 0.28 : -0.28, sends: { dly: 0.34, rev: 0.12 } });
      this._tone({ freq: f * 2, type: 'triangle', t, dur: 0.07, vol: 0.02, a: 0.002, r: 0.05, pan: s % 2 ? 0.28 : -0.28, sends: { dly: 0.2 } });
    }
    // drums
    if (s === 0 || s === 4 || s === 8 || s === 12) this._kick(t, 0.5);
    if ((s === 14) && (bar === 1 || bar === 3)) this._kick(t, 0.3);
    if (s === 4 || s === 12) this._snare(t, 0.2, null, 0.55);
    if (s === 12 && bar % 2 === 1) this._clap(t, 0.09);
    if (s % 2 === 0) this._hat(t, 0.045, false, null, 0.15);
    if (s % 4 === 2) this._hat(t, 0.055, true, null, 0.2);
    if (s % 2 === 1) this._hat(t, 0.018, false, null, -0.15);
    // lead
    if (SW_LEAD[step % 64] !== undefined) {
      const f = midi(SW_LEAD[step % 64]);
      this._tone({ freq: f, type: 'sawtooth', t, dur: 0.3, vol: 0.048, a: 0.012, r: 0.18, sustain: 0.03, filt: { type: 'lowpass', freq: 2400, to: 1300, time: 0.3 }, q: 1.2, pan: -0.1, sends: { dly: 0.32, rev: 0.32 } });
      this._tone({ freq: f, type: 'triangle', t, dur: 0.3, vol: 0.035, a: 0.012, r: 0.15, sustain: 0.02, pan: 0.1, sends: { rev: 0.3 } });
    }
  }

  // ---- Station 2: CALLE 88 — latin pop
  _stepCalle(step, t, sd) {
    const bar = Math.floor(step / 16) % 4, s = step % 16;
    const chord = LT_CHORDS[bar], root = LT_ROOTS[bar];
    // dembow groove
    if (s === 0 || s === 4 || s === 8 || s === 12) this._kick(t, 0.44);
    if (bar === 3 && s === 14) this._kick(t, 0.26);
    if (s === 3 || s === 6 || s === 11 || s === 14) {
      // snare / dembow rim
      this._noise({ t, dur: 0.085, vol: 0.16, type: 'bandpass', freq: 2100, q: 0.7, r: 0.05, sends: { rev: 0.25 } });
      this._tone({ freq: 240, type: 'triangle', t, dur: 0.05, vol: 0.075, slideTo: 170, r: 0.04 });
    }
    if (s === 6 || s === 14) this._clap(t, 0.085);
    for (let k = 0; k < 1; k++) this._shaker(t, s % 2 === 0 ? 0.05 : 0.028, null, s % 2 ? 0.25 : -0.25);
    if (s === 10) this._hat(t, 0.04, true, null, 0.1);
    // bass
    const bassSteps = { 0: 0, 3: 0, 6: 7, 8: 0, 11: 0, 14: 12 };
    if (bassSteps[s] !== undefined) {
      const f = midi(root + bassSteps[s] + (s === 14 && bar === 3 ? 12 : 0));
      this._tone({ freq: f, type: 'triangle', t, dur: sd * 1.9, vol: 0.2, a: 0.006, r: 0.07, filt: { type: 'lowpass', freq: 520, to: 240, time: sd * 1.5 }, q: 1.5 });
      this._tone({ freq: f, type: 'square', t, dur: sd * 1.6, vol: 0.045, a: 0.006, r: 0.06, filt: { type: 'lowpass', freq: 380 } });
    }
    // marimba melody
    const mel = LT_MELODY[bar][s];
    if (mel !== undefined) {
      const f = midi(mel);
      this._tone({ freq: f, type: 'sine', t, dur: 0.28, vol: 0.115, a: 0.003, r: 0.12, pan: 0.18, sends: { rev: 0.22, dly: 0.12 } });
      this._tone({ freq: f * 4, type: 'sine', t, dur: 0.045, vol: 0.045, a: 0.002, r: 0.03, pan: 0.18 });
      this._tone({ freq: f * 2, type: 'triangle', t, dur: 0.1, vol: 0.035, a: 0.002, r: 0.06, pan: 0.18 });
    }
    // chord stabs (guitar-like pluck)
    if (s === 2 || s === 7 || s === 10 || s === 15) {
      for (const n of chord) {
        this._tone({ freq: midi(n), type: 'sawtooth', t, dur: 0.12, vol: 0.026, a: 0.004, r: 0.08, filt: { type: 'lowpass', freq: 1450, to: 500, time: 0.12 }, q: 1.4, pan: -0.22, sends: { rev: 0.2 } });
      }
    }
    // horn-ish swell on bar 3
    if (bar === 3 && (s === 0 || s === 8)) {
      for (const n of [chord[1], chord[2]]) this._tone({ freq: midi(n), type: 'sawtooth', t, dur: 0.45, vol: 0.032, a: 0.04, r: 0.15, sustain: 0.02, filt: { type: 'lowpass', freq: 1250 }, q: 1.1, sends: { rev: 0.3 } });
    }
  }

  // ---- Station 3: K-BUST NEWS — walking bass news bed
  _stepNews(step, t, sd) {
    const s = step % 16;
    const bassSeq = [36, 43, 39, 41, 36, 43, 41, 39, 36, 43, 39, 41, 38, 41, 43, 43];
    if (s % 4 === 0) {
      const idx = (Math.floor(step / 4)) % bassSeq.length;
      this._tone({ freq: midi(bassSeq[idx]), type: 'triangle', t, dur: 0.34, vol: 0.12, a: 0.01, r: 0.1, filt: { type: 'lowpass', freq: 600 } });
    }
    if (s === 0 || s === 8) this._kick(t, 0.24);
    if (s === 4 || s === 12) this._noise({ t, dur: 0.05, vol: 0.05, type: 'bandpass', freq: 2400, q: 0.8, r: 0.05 });
    if (s % 2 === 0) this._hat(t, 0.02, false, null, 0.0);
    if (s % 4 === 0) this._tone({ freq: s % 8 === 0 ? 1318 : 1568, type: 'sine', t, dur: 0.05, vol: 0.022, a: 0.002, r: 0.03, pan: -0.2 });
    if (s === 0) {
      for (const n of [48, 52, 55]) this._tone({ freq: midi(n), type: 'triangle', t, dur: sd * 15, vol: 0.022, a: 0.5, r: 0.5, sustain: 0.016, sends: { rev: 0.3 } });
    }
  }

  // ------------------------------------------------------------- continuous loops
  _initEngine() {
    const ctx = this.ctx;
    this.eng = {};
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 27.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 1.4;
    const g = this._gain(0);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxBus);
    o1.start(); o2.start();
    this.eng = { o1, o2, f, g };
  }

  _initLoops() {
    const ctx = this.ctx;
    // tire screech
    this.tire = {};
    { const src = this._noiseSrc(true); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.4; const g = this._gain(0); src.connect(f); f.connect(g); g.connect(this.sfxBus); src.start();
      this.tire = { f, g }; }
    // wind
    { const src = this._noiseSrc(true); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 750; const g = this._gain(0); src.connect(f); f.connect(g); g.connect(this.sfxBus); src.start();
      this.wind = { f, g }; }
    // ocean
    { const src = this._noiseSrc(true); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 430; const g = this._gain(0.06); src.connect(f); f.connect(g); g.connect(this.ambientBus); src.start();
      this.ocean = { f, g }; }
    // city hum
    { const src = this._noiseSrc(true); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 130; const g = this._gain(0.04); src.connect(f); f.connect(g); g.connect(this.ambientBus); src.start();
      this.hum = { f, g }; }
    // siren voices
    this.sirens = [];
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 800;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.6;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380;
      const g = this._gain(0);
      let pan = null;
      if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); osc.connect(hp); hp.connect(lp); lp.connect(g); g.connect(pan); pan.connect(this.sfxBus); }
      else { osc.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.sfxBus); }
      osc.start();
      this.sirens.push({ osc, g, pan, phase: i * 1.3 });
    }
    // horn
    { const o1 = ctx.createOscillator(); o1.type = 'square'; o1.frequency.value = 392;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 494;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1600;
      const g = this._gain(0); o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxBus); o1.start(); o2.start();
      this.horn = { g, o1, o2 }; }
  }

  setHorn(on) {
    if (!this.ready) return;
    if (this._hornOn === on) return; this._hornOn = on;
    this.horn.g.gain.setTargetAtTime(on ? 0.12 : 0.0, this.ctx.currentTime, 0.015);
  }

  // Called every frame by main with driving/game state
  update(dt, time, s) {
    if (!this.ready) return;
    const ctx = this.ctx, now = ctx.currentTime;
    // music volume
    this.musicBus.gain.setTargetAtTime(Math.min(0.85, this.musicLevelTarget * 1.25), now, 0.25);
    // engine
    const inCar = !!s.inCar;
    const ratio = clamp((s.speed || 0) / Math.max(1, s.maxSpeed || 30), 0, 1.3);
    const gearFloat = clamp(ratio, 0, 1) * 5;
    const gear = Math.min(5, Math.floor(gearFloat));
    let rpm = inCar ? 0.18 + (gearFloat - gear) * 0.72 + 0.16 * Math.abs(s.throttle || 0) + (ratio > 1 ? 0.15 : 0) : 0.12;
    if (inCar && (s.speed || 0) < 1.2) rpm = 0.14 + 0.16 * Math.abs(s.throttle || 0);
    const base = (s.engineBase || 85) / 86;
    const boost = s.boost ? 1 : 0;
    const f1 = (46 + rpm * 118) * base + boost * 22;
    this.eng.o1.frequency.setTargetAtTime(f1, now, 0.04);
    this.eng.o2.frequency.setTargetAtTime(f1 * 0.5, now, 0.04);
    this.eng.f.frequency.setTargetAtTime(260 + rpm * 1500 + boost * 700, now, 0.06);
    const eg = inCar ? (0.032 + 0.03 * Math.abs(s.throttle || 0) + 0.026 * ratio + boost * 0.03) : 0.0;
    this.eng.g.gain.setTargetAtTime(eg, now, 0.07);
    // tire screech
    const drift = inCar ? clamp(s.drift || 0, 0, 1) : 0;
    this.tire.g.gain.setTargetAtTime(drift * 0.12, now, 0.05);
    this.tire.f.frequency.setTargetAtTime(1200 + drift * 800, now, 0.08);
    // wind / boost rush
    const wv = inCar ? clamp(ratio * ratio * 0.065 + boost * 0.12, 0, 0.25) : 0;
    this.wind.g.gain.setTargetAtTime(wv, now, 0.1);
    // horn
    this.setHorn(!!(inCar && s.horn));
    // ocean & ambient by proximity to shore
    const shore = clamp(((s.z ?? 0) - 140) / 72, 0, 1);
    const swell = 0.55 + 0.45 * Math.sin(time * 0.55);
    this.ocean.g.gain.setTargetAtTime(0.03 + shore * 0.2 * swell, now, 0.4);
    this.hum.g.gain.setTargetAtTime(0.035, now, 0.4);

    // sirens (throttled to ~20 Hz)
    this._sirenAcc += dt;
    if (this._sirenAcc > 0.05) {
      const adt = this._sirenAcc; this._sirenAcc = 0;
      const cops = s.cops || [];
      const cp = s.camPos || { x: 0, z: 0 };
      const fwdx = Math.sin(s.camYaw || 0), fwdz = Math.cos(s.camYaw || 0);
      const rx = -fwdz, rz = fwdx;
      const act = [];
      for (const c of cops) {
        if (c.destroyed || !c.sirenOn) continue;
        const d = Math.hypot(c.pos.x - cp.x, c.pos.y - cp.z);
        if (d < 135 && d > 3) act.push({ c, d });
      }
      act.sort((a, b) => a.d - b.d);
      for (let i = 0; i < this.sirens.length; i++) {
        const v = this.sirens[i];
        if (i < act.length) {
          const { c, d } = act[i];
          v.phase += adt * 2 * Math.PI * 0.62;
          const wail = Math.sin(v.phase) > 0 ? 1 : 0; // two-tone
          const freq = (wail ? 590 + (c.disabledTimer > 0 ? -180 : 0) : 880 + (c.disabledTimer > 0 ? -260 : 0));
          const dx = c.pos.x - cp.x, dz = c.pos.y - cp.z;
          const pan = clamp((dx * rx + dz * rz) / Math.max(9, d * 0.55), -1, 1) * 0.82;
          const vol = 0.15 * (1 / (1 + d / 20)) * (1 - d / 150) * (c.disabledTimer > 0 ? 0.25 : 1);
          v.osc.frequency.setTargetAtTime(freq, now, 0.025);
          v.g.gain.setTargetAtTime(vol, now, 0.06);
          if (v.pan) v.pan.pan.setTargetAtTime(pan, now, 0.05);
        } else {
          v.g.gain.setTargetAtTime(0, now, 0.08);
        }
      }
    }
  }

  // ------------------------------------------------------------- SFX
  _ok() { return this.ready && this.ctx && this.ctx.state !== 'closed'; }
  playUi(vol = 0.12) { if (!this._ok()) return; this._tone({ freq: 880, type: 'triangle', dur: 0.05, vol, a: 0.002, r: 0.04, bus: 'sfx', slideTo: 1320 }); }
  playHover() { if (!this._ok()) return; this._tone({ freq: 660, type: 'sine', dur: 0.03, vol: 0.05, a: 0.002, r: 0.03, bus: 'sfx' }); }
  playThump(vol = 0.4) {
    if (!this._ok()) return;
    this._tone({ freq: 110, type: 'sine', dur: 0.16, vol, r: 0.14, slideTo: 42, bus: 'sfx' });
    this._noise({ dur: 0.12, vol: vol * 0.5, type: 'lowpass', freq: 900, r: 0.08, bus: 'sfx' });
  }
  playCrash(intensity = 0.6) {
    if (!this._ok()) return; const now = this.ctx.currentTime;
    if (now - this._lastHit < 0.07) return; this._lastHit = now;
    const v = clamp(intensity, 0.15, 1);
    this._noise({ dur: 0.22 + v * 0.16, vol: 0.42 * v, type: 'lowpass', freq: 1500 + v * 800, freqTo: 260, q: 0.8, r: 0.14, bus: 'sfx' });
    this._tone({ freq: 95 + v * 40, type: 'sine', dur: 0.18, vol: 0.5 * v, slideTo: 38, r: 0.14, bus: 'sfx' });
    this._noise({ dur: 0.08, vol: 0.16 * v, type: 'bandpass', freq: 3200, q: 0.7, r: 0.06, bus: 'sfx' });
  }
  playScrape(v = 0.5) {
    if (!this._ok()) return; const now = this.ctx.currentTime; if (now - this._lastHit < 0.12) return; this._lastHit = now;
    this._noise({ dur: 0.16, vol: 0.16 * v, type: 'bandpass', freq: 2400, q: 2.2, r: 0.08, bus: 'sfx' });
  }
  playExplosion(vol = 1) {
    if (!this._ok()) return; const v = clamp(vol, 0.2, 1.2);
    this._noise({ dur: 0.9, vol: 0.6 * v, type: 'lowpass', freq: 1800, freqTo: 90, q: 0.7, r: 0.6, bus: 'sfx', sends: { rev: 0.3 } });
    this._tone({ freq: 72, type: 'sine', dur: 0.5, vol: 0.7 * v, slideTo: 24, r: 0.5, bus: 'sfx' });
    this._noise({ dur: 0.2, vol: 0.34 * v, type: 'bandpass', freq: 4200, q: 0.6, r: 0.2, bus: 'sfx' });
    for (let i = 0; i < 4; i++) this._noise({ t: this.ctx.currentTime + 0.12 + i * 0.07, dur: 0.06, vol: 0.12 * v, type: 'highpass', freq: 3000, r: 0.05, bus: 'sfx' });
  }
  playYelp(vol = 0.7) {
    if (!this._ok()) return;
    const f = 520 + Math.random() * 260;
    this._tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.11 * vol, a: 0.01, r: 0.08, slideTo: f * 1.9, bus: 'sfx', pan: Math.random() * 0.6 - 0.3 });
  }
  playDoor() { if (!this._ok()) return; this._tone({ freq: 120, type: 'sine', dur: 0.09, vol: 0.32, slideTo: 55, r: 0.08, bus: 'sfx' }); this._noise({ dur: 0.05, vol: 0.14, type: 'lowpass', freq: 700, r: 0.04, bus: 'sfx' }); }
  playAlarm() {
    if (!this._ok()) return; const ctx = this.ctx, t0 = ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      this._tone({ t: t0 + i * 0.17, freq: i % 2 ? 760 : 990, type: 'square', dur: 0.09, vol: 0.055, a: 0.004, r: 0.04, bus: 'sfx', filt: { type: 'lowpass', freq: 2200 }, pan: 0.2 });
    }
  }
  playGunshot(vol = 0.5) {
    if (!this._ok()) return; const now = this.ctx.currentTime; if (now - this._lastShot < 0.035) return; this._lastShot = now;
    this._noise({ dur: 0.08, vol: 0.34 * vol, type: 'bandpass', freq: 1700, q: 0.7, r: 0.08, bus: 'sfx', pan: Math.random() * 0.8 - 0.4 });
    this._tone({ freq: 170, type: 'square', dur: 0.045, vol: 0.16 * vol, slideTo: 60, r: 0.04, bus: 'sfx', filt: { type: 'lowpass', freq: 900 } });
  }
  playNearMiss() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._noise({ t, dur: 0.3, vol: 0.12, type: 'bandpass', freq: 500, freqTo: 2400, q: 1.2, a: 0.08, r: 0.12, bus: 'sfx', pan: 0.25 });
    this._tone({ t: t + 0.02, freq: 1320, type: 'sine', dur: 0.09, vol: 0.05, r: 0.12, bus: 'sfx' });
  }
  playStar(n = 1) {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._tone({ t, freq: 520 + n * 60, type: 'sawtooth', dur: 0.12, vol: 0.07, filt: { type: 'lowpass', freq: 1900 }, r: 0.08, bus: 'sfx' });
    this._tone({ t: t + 0.09, freq: 660 + n * 70, type: 'sawtooth', dur: 0.16, vol: 0.06, filt: { type: 'lowpass', freq: 1900 }, r: 0.12, bus: 'sfx' });
  }
  playEvade() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._tone({ t, freq: 880, type: 'sine', dur: 0.12, vol: 0.07, r: 0.14, bus: 'sfx' });
    this._tone({ t: t + 0.1, freq: 660, type: 'sine', dur: 0.2, vol: 0.06, r: 0.2, bus: 'sfx' });
  }
  playDispatch() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._noise({ t, dur: 0.08, vol: 0.07, type: 'bandpass', freq: 1800, q: 1.2, r: 0.05, bus: 'sfx' });
    this._tone({ t: t + 0.08, freq: 1040, type: 'square', dur: 0.06, vol: 0.035, filt: { type: 'lowpass', freq: 2200 }, r: 0.04, bus: 'sfx' });
    this._tone({ t: t + 0.15, freq: 780, type: 'square', dur: 0.07, vol: 0.035, filt: { type: 'lowpass', freq: 2200 }, r: 0.04, bus: 'sfx' });
  }
  playChatter() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._noise({ t, dur: 0.1, vol: 0.075, type: 'bandpass', freq: 2100, q: 1.4, r: 0.05, bus: 'sfx', sustain: 0.6 });
    this._tone({ t: t + 0.1, freq: 980, type: 'sine', dur: 0.07, vol: 0.05, r: 0.05, bus: 'sfx' });
    this._tone({ t: t + 0.18, freq: 1240, type: 'sine', dur: 0.08, vol: 0.045, r: 0.06, bus: 'sfx' });
  }
  playPhone() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) {
      this._tone({ t: t + r * 0.62 + i * 0.22, freq: 1480, type: 'sine', dur: 0.16, vol: 0.045, a: 0.004, r: 0.03, bus: 'sfx', pan: -0.2 });
      this._tone({ t: t + r * 0.62 + i * 0.22, freq: 1760, type: 'sine', dur: 0.16, vol: 0.03, a: 0.004, r: 0.03, bus: 'sfx', pan: 0.2 });
    }
  }
  playOverdrive() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    // charge-up sweep
    this._tone({ t, freq: 140, type: 'sawtooth', dur: 0.38, vol: 0.16, a: 0.02, r: 0.05, slideTo: 1900, filt: { type: 'lowpass', freq: 500, to: 4200, time: 0.38 }, q: 3, bus: 'sfx', sends: { rev: 0.2 } });
    // boom
    this._tone({ t: t + 0.34, freq: 88, type: 'sine', dur: 0.45, vol: 0.85, slideTo: 28, r: 0.5, bus: 'sfx' });
    this._noise({ t: t + 0.34, dur: 0.55, vol: 0.5, type: 'lowpass', freq: 2600, freqTo: 180, q: 0.8, r: 0.5, bus: 'sfx', sends: { rev: 0.3 } });
    // electric crackle
    for (let i = 0; i < 7; i++) this._noise({ t: t + 0.36 + Math.random() * 0.4, dur: 0.035, vol: 0.2, type: 'highpass', freq: 3200, r: 0.03, bus: 'sfx', pan: Math.random() * 1.2 - 0.6 });
    // whoosh boost!
    this._noise({ t: t + 0.42, dur: 0.7, vol: 0.2, type: 'bandpass', freq: 700, freqTo: 3200, q: 1.0, a: 0.15, r: 0.3, bus: 'sfx' });
    this._tone({ t: t + 0.36, freq: 1900, type: 'triangle', dur: 0.25, vol: 0.05, slideTo: 2900, r: 0.2, bus: 'sfx' });
  }
  playEmpTick() {
    if (!this._ok()) return; this._tone({ freq: 180, type: 'square', dur: 0.04, vol: 0.04, filt: { type: 'lowpass', freq: 700 }, r: 0.03, bus: 'sfx' });
  }
  playCash() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    [1318, 1661, 1976, 2637].forEach((f, i) => this._tone({ t: t + i * 0.07, freq: f, type: 'triangle', dur: 0.2, vol: 0.085, r: 0.2, bus: 'sfx', sends: { rev: 0.2 } }));
  }
  playPickup() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._tone({ t, freq: 740, type: 'sine', dur: 0.1, vol: 0.08, r: 0.1, bus: 'sfx' });
    this._tone({ t: t + 0.08, freq: 1110, type: 'sine', dur: 0.18, vol: 0.08, r: 0.16, bus: 'sfx' });
  }
  playFootstep(sand = false) {
    if (!this._ok()) return;
    this._noise({ dur: 0.045, vol: sand ? 0.05 : 0.075, type: 'lowpass', freq: sand ? 700 : 1500 + Math.random() * 500, q: 0.7, r: 0.04, bus: 'sfx', pan: Math.random() * 0.3 - 0.15 });
  }
  playJump() { if (!this._ok()) return; this._tone({ freq: 210, type: 'triangle', dur: 0.12, vol: 0.07, slideTo: 360, r: 0.05, bus: 'sfx' }); }
  playLand() { if (!this._ok()) return; this._noise({ dur: 0.08, vol: 0.12, type: 'lowpass', freq: 500, r: 0.06, bus: 'sfx' }); this._tone({ freq: 95, type: 'sine', dur: 0.08, vol: 0.14, slideTo: 50, r: 0.06, bus: 'sfx' }); }
  playBoostFail() { if (!this._ok()) return; this._tone({ freq: 170, type: 'square', dur: 0.09, vol: 0.05, filt: { type: 'lowpass', freq: 700 }, r: 0.05, bus: 'sfx' }); }
  playMissionPassed() {
    if (!this._ok()) return; const t = this.ctx.currentTime + 0.05;
    const notes = [62, 66, 69, 74, 78, 81, 86];
    notes.forEach((n, i) => {
      const tt = t + i * 0.13;
      this._tone({ t: tt, freq: midi(n), type: 'sawtooth', dur: 0.35, vol: 0.085, a: 0.008, r: 0.25, sustain: 0.045, filt: { type: 'lowpass', freq: 2600, to: 1400, time: 0.4 }, q: 1.2, bus: 'sfx', sends: { rev: 0.3 }, pan: (i - 3) * 0.12 });
      this._tone({ t: tt, freq: midi(n - 12), type: 'triangle', dur: 0.3, vol: 0.07, a: 0.008, r: 0.2, sustain: 0.03, bus: 'sfx' });
    });
    const tf = t + notes.length * 0.13;
    for (const n of [50, 62, 66, 69, 74]) this._tone({ t: tf, freq: midi(n), type: 'sawtooth', dur: 1.5, vol: 0.05, a: 0.02, r: 0.8, sustain: 0.032, filt: { type: 'lowpass', freq: 1700 }, bus: 'sfx', sends: { rev: 0.45 } });
    this._tone({ t: tf, freq: 96, type: 'sine', dur: 0.3, vol: 0.4, slideTo: 40, r: 0.3, bus: 'sfx' });
  }
  playMissionFailed() {
    if (!this._ok()) return; const t = this.ctx.currentTime + 0.02;
    [62, 58, 55, 50].forEach((n, i) => this._tone({ t: t + i * 0.22, freq: midi(n), type: 'sawtooth', dur: 0.4, vol: 0.09, a: 0.01, r: 0.3, sustain: 0.05, filt: { type: 'lowpass', freq: 1100 }, bus: 'sfx', sends: { rev: 0.35 } }));
    this._tone({ t: t + 0.66, freq: 55, type: 'sine', dur: 0.6, vol: 0.3, slideTo: 32, r: 0.4, bus: 'sfx' });
  }
  playBustedSting() {
    if (!this._ok()) return; const t = this.ctx.currentTime + 0.02;
    [69, 65, 62, 57].forEach((n, i) => this._tone({ t: t + i * 0.16, freq: midi(n), type: 'square', dur: 0.2, vol: 0.06, filt: { type: 'lowpass', freq: 1200 }, r: 0.15, bus: 'sfx' }));
  }

  // ------------------------------------------------------------- radio station control
  setMusicTarget(level) { this.musicLevelTarget = clamp(level, 0, 1); }
  setStation(i) {
    const n = STATIONS.length;
    this.stationIndex = ((i % n) + n) % n;
    this._schedStation = -1;
    return STATIONS[this.stationIndex];
  }
  nextStation() {
    let idx = this.stationIndex;
    for (let k = 0; k < 4; k++) { idx = (idx + 1) % STATIONS.length; if (STATIONS[idx].id !== 'off') break; }
    return this.setStation(idx);
  }
  currentStation() { return STATIONS[this.stationIndex]; }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.05); return this.muted; }
}

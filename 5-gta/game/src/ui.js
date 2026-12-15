// ============================================================================
// MIRAGE BAY — HUD, radar, map, dialogue, toasts, banners, menus
// ============================================================================
import {
  ROADS, BLOCKS, BLOCK_HALF, ROAD_HALF, LAND, PIER, TOWER_POS, LIGHTHOUSE, FERRIS, START, CAR_TYPES,
} from './config.js';
import { clamp, lerp, damp, formatMoney, TAU, makeCanvas, angNorm } from './utils.js';
import { STATIONS } from './audio.js';

const $ = (id) => document.getElementById(id);
const STAR_SVG = '<svg viewBox="0 0 24 24"><path d="M12 1.9l3.05 6.32 6.95.86-5.12 4.8 1.33 6.87L12 17.4l-6.21 3.35 1.33-6.87L2 9.08l6.95-.86z"/></svg>';

// static map projection: 2 px per metre, world x∈[-205,205], z∈[-205,217]
const MAP = { S: 2, ox: 205, oz: 205, w: 820, h: 844 };
const wx2px = (x) => (x + MAP.ox) * MAP.S;
const wz2px = (z) => (z + MAP.oz) * MAP.S;

export class UI {
  constructor(game) {
    this.game = game;
    this.el = {
      hud: $('hud'), title: $('title-screen'), loading: $('loading-screen'), loadFill: $('load-fill'), loadText: $('load-text'),
      missionCard: $('hud-mission'), mChapter: $('mission-chapter'), mTitle: $('mission-title'), mDesc: $('mission-desc'), mDist: $('mission-dist-val'), mTimer: $('mission-timer'),
      stars: $('wanted-stars'), lockdown: $('lockdown-tag'), money: $('money-val'), moneyWrap: $('hud-money'), clock: $('hud-clock'), district: $('hud-district'), radarDistrict: $('radar-district'),
      radarWrap: $('radar-wrap'), radar: $('radar'), radarNorth: $('radar-north'),
      vehHud: $('hud-vehicle'), vehName: $('veh-name'), vehClass: $('veh-class'), vehSpeed: $('veh-speed'), vehGear: $('veh-gear'), vehHealth: $('veh-health'), odFill: $('od-fill'), odBar: $('od-fill')?.parentElement,
      radioStation: $('radio-station'), radioTicker: $('radio-ticker'),
      onfootHud: $('hud-onfoot'), heroHealth: $('hero-health'), odOnfoot: $('od-onfoot'),
      prompt: $('hud-prompt'), dialogue: $('dialogue'), dlgSpeaker: $('dlg-speaker'), dlgText: $('dlg-text'),
      toasts: $('toasts'), banner: $('banner'), bSmall: $('banner-small'), bBig: $('banner-big'), bSub: $('banner-sub'),
      cinema: $('cinema'), cineKicker: $('cine-kicker'), cineLine: $('cine-line'),
      radioMini: $('radio-mini'), radioMiniStation: $('radio-mini-station'), radioMiniText: $('radio-mini-text'),
      results: $('results-screen'), resStats: $('res-stats'), resRank: $('res-rank'), resPayout: $('res-payout'), resTeaser: $('res-teaser'), resNext: $('res-next'),
      fail: $('fail-screen'), failKicker: $('fail-kicker'), failTitle: $('fail-title'), failSub: $('fail-sub'), btnRetrySub: $('btn-retry-sub'),
      pause: $('pause-screen'), mapScreen: $('map-screen'), bigMap: $('big-map'), mapPos: $('map-pos'),
      fxVignette: $('fx-vignette'), fxSpeed: $('fx-speed'), fxFlash: $('fx-flash'), titleStation: $('title-station'),
    };
    // stars
    this.el.stars.innerHTML = '';
    this.starEls = [];
    for (let i = 0; i < 5; i++) { const s = document.createElement('span'); s.className = 'star'; s.innerHTML = STAR_SVG; this.el.stars.appendChild(s); this.starEls.push(s); }
    this._wantedShown = 0; this._lockShown = false; this._evadeClass = false;
    this._missionKey = ''; this._promptHtml = '';
    this._moneyShown = 0; this._moneyTarget = 0; this._moneyBump = false;
    this._vignetteTimer = null; this._vignetteCls = '';
    this._bannerTimer = null; this._radioMiniT = 0;
    this._speedFx = 0; this._boostFx = 0;
    this._promptPending = null;
    this._lastDistrict = '';

    // dialogue
    this.dlg = { queue: [], cur: null, shown: 0, holdT: 0, active: false };
    this._onDlgIdle = [];

    // radar static map
    this.mapCanvas = this._buildStaticMap();
    this._radarCtx = this.el.radar.getContext('2d');
    this._bigCtx = this.el.bigMap.getContext('2d');
    this._minimapOpen = false;
  }

  // ------------------------------------------------------------------ loading / screens
  loading(pct, text) {
    if (this.el.loadFill) this.el.loadFill.style.width = `${pct}%`;
    if (text && this.el.loadText) this.el.loadText.textContent = text;
  }
  hideLoading() { this.el.loading.classList.add('done'); }
  showTitle() { this.el.title.classList.remove('leaving'); this.el.title.style.display = ''; }
  hideTitle() { this.el.title.classList.add('leaving'); }
  showHud(show) { this.el.hud.classList.toggle('hidden', !show); }
  setCinema(on) {
    this.el.cinema.classList.toggle('hidden', !on);
    this.el.hud.classList.toggle('cinema', on);
    if (on) { this.el.prompt.innerHTML = ''; this._promptHtml = ''; }
  }
  setCinemaCaption(kicker, line) {
    if (this.el.cineKicker.textContent !== kicker) this.el.cineKicker.textContent = kicker || '';
    if (line !== undefined) this.el.cineLine.innerHTML = line || '';
  }

  // ------------------------------------------------------------------ wanted / money / meta
  setWanted(n, { lockdown = false, searching = false } = {}) {
    for (let i = 0; i < 5; i++) {
      const s = this.starEls[i];
      const on = i < n;
      s.classList.toggle('on', on);
      if (on && i >= this._wantedShown) { s.classList.remove('on'); void s.offsetWidth; s.classList.add('on'); }
      s.classList.toggle('searching', on && searching && this._evadeClass);
    }
    this._wantedShown = n;
    this.el.lockdown.classList.toggle('hidden', !lockdown);
  }
  setEvade(ratio, wanted, searching, seen) {
    this.el.radarWrap.style.setProperty('--evade', `${Math.round(clamp(ratio, 0, 1) * 100)}%`);
    const heat = wanted > 0;
    if (this._evadeClass !== heat) {
      this._evadeClass = heat;
      this.el.radarWrap.classList.toggle('heat', heat);
      this.starEls.forEach((s, i) => s.classList.toggle('searching', i < wanted && searching));
    } else {
      this.starEls.forEach((s, i) => { const want = i < wanted && searching; if (s.classList.contains('searching') !== want) s.classList.toggle('searching', want); });
    }
  }
  setMoney(amount, bump = false) {
    this._moneyTarget = amount;
    if (bump) { this.el.moneyWrap.classList.remove('bump'); void this.el.moneyWrap.offsetWidth; this.el.moneyWrap.classList.add('bump'); }
  }
  setMoneyInstant(amount) { this._moneyTarget = amount; this._moneyShown = amount; this.el.money.textContent = formatMoney(amount); }
  setMeta(districtName, clock) {
    if (districtName) {
      if (this.el.district.textContent !== districtName) { this.el.district.textContent = districtName; this.el.radarDistrict.textContent = districtName; }
    }
    if (clock) this.el.clock.textContent = clock;
  }

  // ------------------------------------------------------------------ mission card / prompt
  setMission({ chapter, title, desc, dist, timer }) {
    if (chapter !== undefined) { if (this.el.mChapter.textContent !== chapter) this.el.mChapter.textContent = chapter; }
    if (title !== undefined) {
      const key = chapter + '|' + title + '|' + desc;
      if (key !== this._missionKey) {
        this._missionKey = key;
        this.el.mTitle.textContent = title; this.el.mDesc.textContent = desc || '';
        this.el.missionCard.classList.remove('flash'); void this.el.missionCard.offsetWidth; this.el.missionCard.classList.add('flash');
      }
    }
    if (dist !== undefined) this.el.mDist.textContent = dist === null ? '—' : (dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.max(0, Math.round(dist)) + ' m');
    if (timer !== undefined) this.el.mTimer.textContent = timer || '';
  }
  setPrompt(p) {
    const html = p ? `<div class="prompt-pill ${p.cls || ''}">${p.html}</div>` : '';
    if (html !== this._promptHtml) { this._promptHtml = html; this.el.prompt.innerHTML = html; }
  }

  // ------------------------------------------------------------------ vehicle HUD
  setVehicleHud(v, player) {
    const inCar = !!v;
    this.el.vehHud.classList.toggle('hidden', !inCar);
    this.el.onfootHud.classList.toggle('hidden', inCar);
    if (!inCar) {
      const hp = clamp(player.health / player.maxHealth, 0, 1);
      this._bar(this.el.heroHealth, hp);
      this.el.odOnfoot.classList.toggle('hidden', !player.overdriveUnlocked);
      return;
    }
    this.el.vehName.textContent = v.spec.name.toUpperCase();
    this.el.vehClass.textContent = v.kind === 'stolen' && v.driver === 'player' ? (v.spec.cls.toUpperCase() + ' · STOLEN') : v.spec.cls.toUpperCase();
    const kmh = Math.round(v.absSpeed() * 3.6);
    this.el.vehSpeed.textContent = String(kmh);
    const ratio = Math.abs(v.speed) / v.spec.maxSpeed;
    let gear = 'N';
    if (v.speed < -0.6) gear = 'R';
    else if (kmh > 2) gear = String(clamp(1 + Math.floor(ratio * 5), 1, 5));
    this.el.vehGear.textContent = gear;
    this._bar(this.el.vehHealth, clamp(v.health / v.maxHealth, 0, 1));
    const unlocked = player.overdriveUnlocked;
    this.el.vehHud.classList.toggle('overdrive-on', unlocked);
    this.el.vehHud.classList.toggle('locked-od', !unlocked);
    this.el.vehHud.classList.toggle('boosting', !!v.boostActive);
    const charge = unlocked ? clamp(player.odCharge / 100, 0, 1) : 0;
    this.el.odFill.style.width = `${(unlocked ? charge : 0) * 100}%`;
    this.el.odBar.parentElement.classList.toggle('ready', unlocked && player.odCharge >= 50 && !v.boostActive);
    this.el.odBar.parentElement.classList.toggle('boost', !!v.boostActive);
  }
  _bar(el, ratio) {
    el.style.width = `${clamp(ratio, 0, 1) * 100}%`;
    el.classList.toggle('mid', ratio <= 0.55 && ratio > 0.25);
    el.classList.toggle('low', ratio <= 0.25);
  }

  // ------------------------------------------------------------------ radio UI
  setRadio(station, ticker, live = false) {
    const name = station.id === 'off' ? 'RADIO OFF' : station.name;
    this.el.radioStation.textContent = name;
    if (ticker !== undefined) { this.el.radioTicker.textContent = ticker; this.el.radioTicker.classList.toggle('live', !!live); }
    if (this.el.titleStation) this.el.titleStation.textContent = station.id === 'off' ? 'RADIO OFF — silence is golden' : `${station.name} — “${station.genre.split('—')[0].trim()}”`;
    if (live) {
      this.el.radioMiniStation.textContent = station.id === 'mirage' ? 'DJ SOL · MIRAGE FM' : station.id === 'calle' ? 'LA DOÑA · CALLE 88' : 'K-BUST NEWS';
      this.el.radioMiniText.textContent = ticker;
      this._radioMiniT = 6.0;
    }
  }

  // ------------------------------------------------------------------ dialogue
  dialogue(speaker, text, cls = 'mika', opts = {}) {
    if (!text) return;
    const q = this.dlg.queue;
    if (q.length >= 6) { if (!opts.radio) return; q.splice(Math.max(0, q.length - 2), 1); }
    q.push({ speaker, text, cls, radio: !!opts.radio });
  }
  canQueueDialogue() { return this.dlg.queue.length < 2 && !(this.dlg.cur && this.dlg.cur.radio === false && this.dlg.holdT > 0.4); }
  clearDialogue() { this.dlg.queue.length = 0; this.dlg.cur = null; this.dlg.active = false; this.el.dialogue.classList.add('hidden'); this._flushDlgIdle(); }
  dialogueActive() { return !!(this.dlg.cur || this.dlg.queue.length); }
  whenDialogueIdle(fn) { this._onDlgIdle.push(fn); }
  _flushDlgIdle() { const cbs = this._onDlgIdle.splice(0); for (const cb of cbs) { try { cb(); } catch (e) { console.error(e); } } }
  _updateDialogue(dt) {
    const d = this.dlg;
    if (!d.cur) {
      if (!d.queue.length) { if (d.active) { d.active = false; this.el.dialogue.classList.add('hidden'); } return; }
      d.cur = d.queue.shift(); d.shown = 0; d.active = true;
      const spMap = { mika: 'sp-mika', rico: 'sp-rico', vex: 'sp-vex', cop: 'sp-cop', radio: 'sp-radio', officer: 'sp-cop', system: 'sp-radio' };
      this.el.dialogue.className = spMap[d.cur.cls] || 'sp-mika';
      this.el.dialogue.classList.remove('hidden');
      this.el.dlgSpeaker.textContent = d.cur.speaker;
      this.el.dlgText.textContent = '';
      d.holdT = 0;
      return;
    }
    const cur = d.cur;
    if (d.shown < cur.text.length) {
      d.shown = Math.min(cur.text.length, d.shown + dt * 62);
      this.el.dlgText.textContent = cur.text.slice(0, Math.floor(d.shown));
    } else if (d.holdT === 0) {
      d.holdT = 1.55 + cur.text.length * 0.026;
    } else {
      d.holdT -= dt;
      if (d.holdT <= 0) {
        d.cur = null;
        if (!d.queue.length) { d.active = false; this.el.dialogue.classList.add('hidden'); this._flushDlgIdle(); }
      }
    }
  }

  // ------------------------------------------------------------------ toasts & banners
  toast(text, cls = '', icon = '', dur = 2400) {
    const el = document.createElement('div');
    el.className = 'toast ' + cls;
    el.innerHTML = (icon ? `<span class="t-ico">${icon}</span>` : '') + `<span>${text}</span>`;
    this.el.toasts.appendChild(el);
    while (this.el.toasts.children.length > 3) this.el.toasts.removeChild(this.el.toasts.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 380); }, dur);
  }
  banner({ small = '', big = '', sub = '', cls = '', duration = 3200 }) {
    const b = this.el.banner;
    this.el.bSmall.textContent = small; this.el.bBig.textContent = big; this.el.bSub.textContent = sub;
    b.className = 'show ' + cls;
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => { b.className = cls; }, duration);
  }
  hideBanner() { clearTimeout(this._bannerTimer); this.el.banner.className = ''; }

  // ------------------------------------------------------------------ screen FX overlays
  flashVignette(cls, duration = 0.8) {
    const v = this.el.fxVignette;
    if (this._vignetteCls) v.classList.remove(this._vignetteCls);
    this._vignetteCls = cls; v.classList.add(cls);
    clearTimeout(this._vignetteTimer);
    this._vignetteTimer = setTimeout(() => { v.classList.remove(cls); if (this._vignetteCls === cls) this._vignetteCls = ''; }, duration * 1000);
  }
  damagePulse() { this.flashVignette('hit', 0.5); }
  clearSpeedFx() { this._speedFx = 0; if (this.el.fxSpeed) { this.el.fxSpeed.style.opacity = '0'; this.el.fxSpeed.classList.remove('boost'); } }
  updateOverlayFx(dt, { speedRatio = 0, boost = false, wanted = 0 } = {}) {
    const target = boost ? 0.82 : clamp((speedRatio - 0.62) / 0.45, 0, 0.36);
    this._speedFx = damp(this._speedFx, target, 6, dt);
    const el = this.el.fxSpeed;
    const op = clamp(this._speedFx, 0, 1);
    if (op > 0.02) {
      el.style.opacity = op.toFixed(3);
      el.classList.toggle('boost', boost);
      const sc = 1.02 + 0.03 * Math.sin(this.game.time * 31);
      el.style.transform = `scale(${sc})`;
    } else if (el.style.opacity !== '0') el.style.opacity = '0';
    // persistent heat/danger vignette
    const p = this.game.player;
    const danger = p && p.currentVehicle && p.currentVehicle.health / p.currentVehicle.maxHealth < 0.24;
    if (!this._vignetteCls) {
      const want = danger ? 'danger' : (wanted > 0 ? '' : '');
      if (want === 'danger') { this.el.fxVignette.classList.add('danger'); this._vignetteCls = 'danger'; }
    } else if (this._vignetteCls === 'danger') {
      if (!danger) { this.el.fxVignette.classList.remove('danger'); this._vignetteCls = ''; clearTimeout(this._vignetteTimer); }
    }
  }

  // ------------------------------------------------------------------ results / fail / pause / map
  showResults(data) {
    const cells = data.stats.map(s => `<div class="res-cell"><div class="rc-label">${s.label}</div><div class="rc-val">${s.value}${s.unit ? `<small>${s.unit}</small>` : ''}</div>${s.sub ? `<div class="rc-sub">${s.sub}</div>` : ''}</div>`).join('');
    this.el.resStats.innerHTML = cells;
    this.el.resRank.textContent = `RANK ${data.rank}`;
    this.el.resPayout.textContent = `+$${formatMoney(data.payout)}`;
    this.el.resTeaser.textContent = data.teaser || '';
    this.el.resNext.textContent = data.next || '';
    this.el.results.classList.remove('hidden');
  }
  hideResults() { this.el.results.classList.add('hidden'); }
  showFail({ kicker, title, sub, cls = '', retrySub = 'Restart from checkpoint' }) {
    this.el.failKicker.textContent = kicker; this.el.failTitle.textContent = title; this.el.failSub.textContent = sub; this.el.btnRetrySub.textContent = retrySub;
    this.el.fail.className = cls;
    this.el.fail.classList.remove('hidden');
  }
  hideFail() { this.el.fail.classList.add('hidden'); }
  showPause() { this.el.pause.classList.remove('hidden'); }
  hidePause() { this.el.pause.classList.add('hidden'); }
  showMap() { this._minimapOpen = true; this.el.mapScreen.classList.remove('hidden'); this.drawBigMap(); }
  hideMap() { this._minimapOpen = false; this.el.mapScreen.classList.add('hidden'); }

  // ------------------------------------------------------------------ static map
  _buildStaticMap() {
    const cv = makeCanvas(MAP.w, MAP.h), g = cv.getContext('2d');
    const px = wx2px, pz = wz2px, S = MAP.S;
    g.fillStyle = '#0a2a42'; g.fillRect(0, 0, MAP.w, MAP.h);
    // subtle wave lines
    g.strokeStyle = 'rgba(80,170,210,.12)'; g.lineWidth = 2;
    for (let y = 20; y < MAP.h; y += 46) { g.beginPath(); for (let x = 0; x <= MAP.w; x += 20) { const yy = y + Math.sin(x * 0.03 + y) * 5; if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy); } g.stroke(); }
    // land
    g.fillStyle = '#17233c'; g.fillRect(px(LAND.x1), pz(LAND.z1), (LAND.x2 - LAND.x1) * S, (LAND.z2 - LAND.z1) * S);
    // promenade ring
    g.fillStyle = '#1d2c4a'; g.fillRect(px(-196), pz(188), 392 * S, 8 * S); g.fillRect(px(-196), pz(-196), 392 * S, 8 * S); g.fillRect(px(-196), pz(-196), 8 * S, 384 * S); g.fillRect(px(188), pz(-196), 8 * S, 384 * S);
    // beach
    g.fillStyle = '#7d6a4c'; g.fillRect(px(-196), pz(196), 392 * S, 18 * S);
    g.fillStyle = 'rgba(255,220,150,.14)'; g.fillRect(px(-196), pz(196), 392 * S, 3 * S);
    // blocks
    for (let ix = 0; ix < 6; ix++) for (let iz = 0; iz < 6; iz++) {
      const cx = BLOCKS[ix], cz = BLOCKS[iz];
      let col = '#243352';
      if (ix === 2 && iz === 3) col = '#1e5a46';
      if (ix === 3 && iz === 1) col = '#2b4473';
      g.fillStyle = col;
      const x = px(cx - BLOCK_HALF), z = pz(cz - BLOCK_HALF), w = BLOCK_HALF * 2 * S, h = BLOCK_HALF * 2 * S;
      g.beginPath(); g.roundRect(x, z, w, h, 6); g.fill();
      // little building footprints
      if (!(ix === 2 && iz === 3)) {
        g.fillStyle = 'rgba(255,255,255,.055)';
        g.fillRect(x + 12, z + 12, w - 24, h - 24);
      }
    }
    // roads
    g.lineCap = 'round';
    for (const r of ROADS) {
      g.strokeStyle = '#475a80'; g.lineWidth = ROAD_HALF * 2 * S;
      g.beginPath(); g.moveTo(px(r), pz(-188)); g.lineTo(px(r), pz(188)); g.stroke();
      g.beginPath(); g.moveTo(px(-188), pz(r)); g.lineTo(px(188), pz(r)); g.stroke();
    }
    // centre lines
    g.strokeStyle = 'rgba(255,205,100,.55)'; g.lineWidth = 2; g.setLineDash([9, 9]);
    for (const r of ROADS) {
      g.beginPath(); g.moveTo(px(r), pz(-186)); g.lineTo(px(r), pz(186)); g.stroke();
      g.beginPath(); g.moveTo(px(-186), pz(r)); g.lineTo(px(186), pz(r)); g.stroke();
    }
    g.setLineDash([]);
    // pier
    g.fillStyle = '#6c4d35'; g.fillRect(px(PIER.x1), pz(PIER.z1), (PIER.x2 - PIER.x1) * S, (PIER.z2 - PIER.z1) * S);
    g.fillStyle = 'rgba(0,0,0,.25)'; for (let z = PIER.z1 + 6; z < PIER.z2; z += 8) g.fillRect(px(PIER.x1), pz(z), (PIER.x2 - PIER.x1) * S, 2);
    // landmarks
    g.fillStyle = '#27e6ff'; g.fillRect(px(TOWER_POS.x) - 12, pz(TOWER_POS.z) - 12, 24, 24);
    g.fillStyle = '#0c1628'; g.fillRect(px(TOWER_POS.x) - 5, pz(TOWER_POS.z) - 5, 10, 10);
    g.strokeStyle = '#ffc24b'; g.lineWidth = 5; g.beginPath(); g.arc(px(LIGHTHOUSE.x), pz(LIGHTHOUSE.z), 13, 0, TAU); g.stroke();
    g.fillStyle = '#ffc24b'; g.beginPath(); g.arc(px(LIGHTHOUSE.x), pz(LIGHTHOUSE.z), 5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,63,144,.85)'; g.lineWidth = 4; g.beginPath(); g.arc(px(FERRIS.x), pz(FERRIS.z), 22, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,63,144,.5)'; g.lineWidth = 2; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(px(FERRIS.x), pz(FERRIS.z)); g.lineTo(px(FERRIS.x) + Math.cos(a) * 22, pz(FERRIS.z) + Math.sin(a) * 22); g.stroke(); }
    // fountain
    g.fillStyle = '#27c6e6'; g.beginPath(); g.arc(px(-30), pz(30), 10, 0, TAU); g.fill();
    // border
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 2; g.strokeRect(px(LAND.x1), pz(LAND.z1), 392 * S, 410 * S);
    return cv;
  }

  _radarTransform(head) {
    const fx = Math.sin(head), fz = Math.cos(head);
    return { a: -fz, b: -fx, c: fx, d: -fz, fx, fz };
  }
  _blip(tr, x, z, originX, originZ, ppm, cx, cy, radius) {
    const dx = x - originX, dz = z - originZ;
    let rx = (tr.a * dx + tr.c * dz) * ppm, ry = (tr.b * dx + tr.d * dz) * ppm;
    const d = Math.hypot(rx, ry);
    let clamped = false;
    if (d > radius) { rx = rx / d * radius; ry = ry / d * radius; clamped = true; }
    return { x: cx + rx, y: cy + ry, clamped, angle: Math.atan2(ry, rx) };
  }

  drawRadar(game) {
    const ctx = this._radarCtx; if (!ctx) return;
    const W = 380, C = 190, R = 186, ppm = 2.28; // pixels per metre
    const p = game.player; if (!p) return;
    const pp = p.getPos();
    const head = p.currentVehicle ? p.currentVehicle.yaw : p.yaw;
    const tr = this._radarTransform(head);
    const k = ppm / MAP.S; // map px -> radar px
    const Ppx = wx2px(pp.x), Ppz = wz2px(pp.z);
    ctx.save();
    ctx.clearRect(0, 0, W, W);
    ctx.beginPath(); ctx.arc(C, C, R, 0, TAU); ctx.clip();
    ctx.fillStyle = '#0a2a42'; ctx.fillRect(0, 0, W, W);
    ctx.setTransform(k * tr.a, k * tr.b, k * tr.c, k * tr.d, C - k * (tr.a * Ppx + tr.c * Ppz), C - k * (tr.b * Ppx + tr.d * Ppz));
    ctx.drawImage(this.mapCanvas, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // darken edge vignette
    const vg = ctx.createRadialGradient(C, C, R * 0.55, C, C, R);
    vg.addColorStop(0, 'rgba(4,8,18,0)'); vg.addColorStop(1, 'rgba(4,8,18,.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, W);
    // traffic dots
    ctx.fillStyle = 'rgba(200,215,240,.42)';
    for (const v of game.vehicles.vehicles) {
      if (v.destroyed) continue;
      const dx = v.pos.x - pp.x, dz = v.pos.y - pp.z;
      if (dx * dx + dz * dz > 105 * 105) continue;
      if (v.isCop || v.kind === 'police' || v.kind === 'patrol' || v.kind === 'truck') continue;
      const rx = (tr.a * dx + tr.c * dz) * ppm, ry = (tr.b * dx + tr.d * dz) * ppm;
      if (rx * rx + ry * ry > (R - 8) * (R - 8)) continue;
      ctx.beginPath(); ctx.arc(C + rx, C + ry, 3, 0, TAU); ctx.fill();
    }
    // cops
    const blink = Math.floor(game.time * 5) % 2 === 0;
    for (const c of game.police.cops) {
      if (c.destroyed) continue;
      const b = this._blip(tr, c.pos.x, c.pos.y, pp.x, pp.z, ppm, C, C, R - 14);
      const isPatrol = c.kind === 'patrol';
      ctx.beginPath(); ctx.arc(b.x, b.y, isPatrol ? 5.5 : 7.5, 0, TAU);
      ctx.fillStyle = c.disabledTimer > 0 ? '#5c6a88' : (isPatrol ? '#7db4ff' : (blink ? '#ff3b4f' : '#3d86ff'));
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // Vex truck
    const truck = game.mission.truck;
    if (truck && !truck.destroyed && (game.mission.phase === 'chase' || game.mission.truckActive)) {
      const b = this._blip(tr, truck.pos.x, truck.pos.y, pp.x, pp.z, ppm, C, C, R - 16);
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.PI / 4 + 0);
      ctx.fillStyle = '#ff9a3d'; ctx.shadowColor = '#ff9a3d'; ctx.shadowBlur = 12; ctx.fillRect(-7, -7, 14, 14); ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(-7, -7, 14, 14); ctx.restore();
    }
    // objective marker
    const mk = game.mission.getMarker();
    if (mk) {
      const b = this._blip(tr, mk.x, mk.z, pp.x, pp.z, ppm, C, C, R - 18);
      ctx.save(); ctx.translate(b.x, b.y);
      if (b.clamped) {
        ctx.rotate(b.angle);
        ctx.fillStyle = '#ffc24b'; ctx.shadowColor = '#ffc24b'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-3, -8); ctx.lineTo(1, 0); ctx.lineTo(-3, 8); ctx.closePath(); ctx.fill();
      } else {
        ctx.rotate(Math.PI / 4 + Math.sin(game.time * 3) * 0.15);
        ctx.fillStyle = mk.color || '#ffc24b'; ctx.shadowColor = mk.color || '#ffc24b'; ctx.shadowBlur = 14;
        ctx.fillRect(-8, -8, 16, 16); ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.strokeRect(-8, -8, 16, 16);
      }
      ctx.restore();
    }
    // player arrow
    ctx.save(); ctx.translate(C, C);
    ctx.shadowColor = 'rgba(39,230,255,.9)'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#eafcff'; ctx.strokeStyle = '#0b1a2c'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 13); ctx.lineTo(0, 7); ctx.lineTo(-12, 13); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    ctx.restore();
    // north marker position
    const nx = 99 - tr.fx * 99, ny = 99 + tr.fz * 99;
    this.el.radarNorth.style.left = `${nx}px`; this.el.radarNorth.style.top = `${ny}px`;
  }

  drawBigMap() {
    const g = this._bigCtx, game = this.game; if (!g) return;
    const W = 1040, sx = W / MAP.w, sz = W / MAP.h;
    g.clearRect(0, 0, W, W);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.mapCanvas, 0, 0, W, W);
    // map px helper: world → big map px
    const mx = (x) => (x + MAP.ox) * MAP.S * sx, mz = (z) => (z + MAP.oz) * MAP.S * sz;
    // district labels
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const label = (txt, x, z, size, color, weight = 700, spacing = 3) => {
      g.font = `${weight} ${size}px "Barlow Condensed"`; g.fillStyle = color;
      g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 6;
      g.fillText(txt, mx(x), mz(z));
      g.shadowBlur = 0;
    };
    label('DOWNTOWN MIRAGE', 0, -122, 26, 'rgba(255,255,255,.42)');
    label('MIDTOWN', 60, 2, 24, 'rgba(255,255,255,.36)');
    label('OLD TOWN', -102, 90, 24, 'rgba(255,255,255,.36)');
    label('MARINA BEACH', -100, 207, 22, 'rgba(255,225,170,.85)');
    label('MIRAGE TOWER', TOWER_POS.x + 36, TOWER_POS.z - 6, 18, '#8ff3ff', 700);
    label('PIER 9', 20, 244, 19, '#ffd9a0', 700);
    label('SUN WHEEL', FERRIS.x, FERRIS.z - 12, 17, '#ff9bd0', 700);
    label('OLD LIGHTHOUSE', LIGHTHOUSE.x - 10, LIGHTHOUSE.z - 12, 17, '#ffd27a', 700);
    label('CASA RICO', -150, 134, 16, 'rgba(255,255,255,.6)');
    label('POLICE HQ', 150, 76, 16, '#9cc4ff');
    label('OCEAN DRIVE', 0, 192.2, 13, 'rgba(255,255,255,.35)', 600);
    label('MIRAGE BLVD', 0 + 11, -30, 13, 'rgba(255,255,255,.32)', 600);
    // compass
    g.fillStyle = 'rgba(8,14,28,.8)'; g.beginPath(); g.arc(965, 70, 42, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#ffc24b'; g.beginPath(); g.moveTo(965, 34); g.lineTo(977, 70); g.lineTo(965, 62); g.lineTo(953, 70); g.closePath(); g.fill();
    label('N', 965, 86, 22, '#fff');
    // blips
    const p = game.player; if (!p) return;
    const pp = p.getPos();
    const mk = game.mission.getMarker();
    if (mk) {
      g.save(); g.translate(mx(mk.x), mz(mk.z)); g.rotate(Math.PI / 4);
      g.fillStyle = mk.color || '#ffc24b'; g.shadowColor = mk.color || '#ffc24b'; g.shadowBlur = 16; g.fillRect(-12, -12, 24, 24); g.shadowBlur = 0;
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(-12, -12, 24, 24); g.restore();
    }
    for (const c of game.police.cops) {
      if (c.destroyed) continue;
      g.fillStyle = c.kind === 'patrol' ? '#7db4ff' : '#ff3b4f'; g.shadowColor = g.fillStyle; g.shadowBlur = 10;
      g.beginPath(); g.arc(mx(c.pos.x), mz(c.pos.y), 7, 0, TAU); g.fill(); g.shadowBlur = 0;
    }
    const tr = game.mission.truck;
    if (tr && !tr.destroyed && game.mission.truckActive) {
      g.fillStyle = '#ff9a3d'; g.shadowColor = '#ff9a3d'; g.shadowBlur = 14; g.fillRect(mx(tr.pos.x) - 10, mz(tr.pos.y) - 10, 20, 20); g.shadowBlur = 0;
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(mx(tr.pos.x) - 10, mz(tr.pos.y) - 10, 20, 20);
    }
    // player arrow
    const yaw = p.currentVehicle ? p.currentVehicle.yaw : p.yaw;
    g.save(); g.translate(mx(pp.x), mz(pp.z));
    // build arrow polygon pointing along world yaw: forward vector (sin yaw, cos yaw) in (x,z)
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    g.beginPath();
    g.moveTo(fx * 22, fz * 22);
    g.lineTo(-fx * 14 + rx * 12, -fz * 14 + rz * 12);
    g.lineTo(-fx * 6, -fz * 6);
    g.lineTo(-fx * 14 - rx * 12, -fz * 14 - rz * 12);
    g.closePath();
    g.fillStyle = '#eafcff'; g.strokeStyle = '#0b1a2c'; g.lineWidth = 5; g.lineJoin = 'round'; g.shadowColor = 'rgba(39,230,255,.9)'; g.shadowBlur = 16;
    g.stroke(); g.fill(); g.shadowBlur = 0;
    g.restore();
    const info = game.world.nearestRoadName(pp.x, pp.z);
    const dist = game.world.districtAt(pp.x, pp.z).name;
    this.el.mapPos.textContent = `${dist} · near ${info.name}`;
  }

  // ------------------------------------------------------------------ per-frame update
  update(dt) {
    this._updateDialogue(dt);
    // money count-up
    if (Math.abs(this._moneyShown - this._moneyTarget) > 0.4) {
      this._moneyShown = Math.abs(this._moneyTarget - this._moneyShown) < 2 ? this._moneyTarget : lerp(this._moneyShown, this._moneyTarget, 1 - Math.exp(-7 * dt));
      this.el.money.textContent = formatMoney(this._moneyShown);
    } else if (this._moneyShown !== this._moneyTarget) { this._moneyShown = this._moneyTarget; this.el.money.textContent = formatMoney(this._moneyTarget); }
    // radio mini strip
    if (this._radioMiniT > 0) {
      this._radioMiniT -= dt;
      const showMini = this._radioMiniT > 0 && !this.game.player.currentVehicle && this.game.mode === 'play' && !this.game.mission.inCutscene;
      this.el.radioMini.classList.toggle('hidden', !showMini);
    } else if (!this.el.radioMini.classList.contains('hidden')) this.el.radioMini.classList.add('hidden');
  }
}

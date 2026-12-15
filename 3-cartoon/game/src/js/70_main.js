/* ==========================================================================
   Playback, UI wiring and debug hooks.
   ========================================================================== */

const $id = id => document.getElementById(id);
const startOverlay = $id('startOverlay'), endOverlay = $id('endOverlay');
const watchBtn = $id('watchBtn'), againBtn = $id('againBtn'), plotBtn = $id('plotBtn');
const plotCard = $id('plotCard'), plotLine = $id('plotLine'), loadHint = $id('loadHint');
const musicEl = $id('music');
$id('plotLine').textContent = PLOT_LINE;

let appState = 'loading';          // loading | ready | playing | ended | debug
let filmT = 0, lastTriggerT = 0;
let useAudioClock = false, audioFailed = false, playStartMs = 0, rafId = 0;

try { musicEl.volume = 0.86; } catch (e) { }
musicEl.addEventListener('error', () => { audioFailed = true; });

function currentFilmTime() {
  if (useAudioClock && !audioFailed && !musicEl.paused && !musicEl.ended && musicEl.readyState >= 2) {
    return musicEl.currentTime;
  }
  return (performance.now() - playStartMs) / 1000;
}

function hideEndUI() {
  endOverlay.classList.add('hidden'); endOverlay.setAttribute('aria-hidden', 'true');
  plotCard.hidden = true; plotBtn.setAttribute('aria-expanded', 'false');
}

function startPlayback() {
  if (!assetsReady) return;
  cancelAnimationFrame(rafId);
  startOverlay.classList.add('hidden'); startOverlay.setAttribute('aria-hidden', 'true');
  hideEndUI();
  /* unlock audio on the user's click */
  initAudio();
  if (actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) { } }
  stopLampHum();
  filmT = 0; lastTriggerT = 0; useAudioClock = false; audioFailed = false;
  playStartMs = performance.now();
  try { musicEl.pause(); musicEl.currentTime = 0; musicEl.volume = 0.86; } catch (e) { }
  try {
    const pr = musicEl.play();
    if (pr && pr.then) {
      pr.then(() => {
        if (appState === 'playing') {
          useAudioClock = true;
          playStartMs = performance.now() - musicEl.currentTime * 1000;
        }
      }).catch(() => { audioFailed = true; useAudioClock = false; });
    }
  } catch (e) { audioFailed = true; }
  appState = 'playing';
  render(0);
  rafId = requestAnimationFrame(playLoop);
}

function playLoop() {
  if (appState !== 'playing') return;
  let nt = currentFilmTime();
  if (nt < filmT) nt = filmT;                    // never run backwards
  if (nt > DUR) nt = DUR;
  /* if the tab was asleep, don't fire a huge backlog of effects at once */
  const from = (nt - lastTriggerT > 1.2) ? Math.max(lastTriggerT, nt - 0.45) : lastTriggerT;
  triggerSounds(from, nt);
  render(nt);
  filmT = nt; lastTriggerT = nt;
  if (nt >= DUR - 0.001) { finishFilm(); return; }
  rafId = requestAnimationFrame(playLoop);
}

function finishFilm() {
  appState = 'ended';
  cancelAnimationFrame(rafId);
  try { musicEl.pause(); } catch (e) { }
  stopLampHum();
  render(DUR);
  lastTriggerT = DUR;
  endOverlay.classList.remove('hidden'); endOverlay.setAttribute('aria-hidden', 'false');
}

watchBtn.addEventListener('click', startPlayback);
againBtn.addEventListener('click', () => {
  if (appState === 'playing') return;
  startPlayback();
});
plotBtn.addEventListener('click', () => {
  const open = plotCard.hidden;
  plotCard.hidden = !open;
  plotBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && appState === 'ended' && !plotCard.hidden) {
    plotCard.hidden = true; plotBtn.setAttribute('aria-expanded', 'false');
  }
});

/* ------------------------- debug / inspection hooks (harmless in production) */
window.__toon = {
  duration: DUR,
  sfxCount: SFX.length,
  render(t) { render(t); },
  seek(t) { filmT = t; render(t); },
  start: startPlayback,
  get t() { return appState === 'ended' ? DUR : filmT; },
  get state() { return appState; },
  get audio() {
    return {
      ctx: actx ? actx.state : 'none', musicPaused: musicEl.paused, musicTime: musicEl.currentTime,
      musicReady: musicEl.readyState, audioFailed, useAudioClock
    };
  }
};

/* ------------------------- boot */
async function boot() {
  const qs = new URLSearchParams(location.search);
  try {
    await loadPromise;
  } catch (err) {
    loadHint.textContent = 'Could not load the cartoon images.';
    return;
  }
  render(1.02);
  if (qs.has('t')) {
    /* freeze-frame debug mode: index.html?t=12.3 */
    startOverlay.classList.add('hidden'); hideEndUI();
    appState = 'debug';
    const t = clamp(parseFloat(qs.get('t')) || 0, 0, DUR);
    filmT = t; render(t);
    return;
  }
  appState = 'ready';
  watchBtn.disabled = false;
  loadHint.classList.add('gone');
  /* make sure music is decodable before enabling playback (with a safety timeout) */
  let done = false;
  const ready = () => { if (done) return; done = true; };
  musicEl.addEventListener('canplaythrough', ready, { once: true });
  musicEl.addEventListener('error', () => { audioFailed = true; ready(); }, { once: true });
  if (musicEl.readyState < 3) { try { musicEl.load(); } catch (e) { } }
  setTimeout(ready, 2500);
}

boot();

/* ═══════════════════════════ boot, resize, animation loop & a small debug handle ═══════════════════════════ */
let _lastFrameT = 0;
let _frameCount = 0;
let _fpsAccum = 0, _fpsFrames = 0;

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  if (post.composer) {
    post.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    post.composer.setSize(w, h);
  }
  if (post.bloom) post.bloom.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
  frameCamera();
  updateWorldPerPixel();
  if (snowField) snowField.setViewport(h);
  if (world.particles) world.particles.mat.uniforms.uPix.value = renderer.getPixelRatio();
  if (world.frostPoints) world.frostPoints.material.uniforms.uPix.value = renderer.getPixelRatio();
}

function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = _lastFrameT ? (now - _lastFrameT) / 1000 : 0.016;
  _lastFrameT = now;
  const dt = clamp(rawDt, 0.001, 0.034);
  sim.dt = dt;
  sim.time += dt;
  _fpsAccum += rawDt; _fpsFrames++;
  if (_fpsAccum > 0.5) { sim.fps = _fpsFrames / _fpsAccum; _fpsAccum = 0; _fpsFrames = 0; }

  updateGlobePhysics(dt);
  updateLayout(dt);
  updateGnomes(dt);
  updateReindeer(dt);
  updatePropsPhysics(dt);
  if (snowField) snowField.update(dt);
  if (smokeSystem) smokeSystem.update(dt);
  if (world.particles) world.particles.update(dt);
  updateTerrain(dt);
  updateStage(sim.time, dt);
  updateGlobeFrame(dt);
  updateAudio(dt);

  if (post.composer) post.composer.render(dt);
  else renderer.render(scene, camera);

  _frameCount++;
}

function init() {
  buildTextures();
  setupEnvironment();
  initMaterials();
  setupPost();
  buildStage();
  buildGlobeFrame();
  buildVillage();
  buildSmoke();
  buildSnow();
  frameCamera();
  updateWorldPerPixel();
  if (snowField) snowField.setViewport(window.innerHeight);
  snapAct(0, 0);
  setupSoundButton();
  initInput();
  window.addEventListener('resize', onResize);

  // mark ready before the first frame so the loader knows the module arrived
  window.__globeBooted = true;
  if (window.__globeBootTimer) clearTimeout(window.__globeBootTimer);

  // small API for inspection / automated tests
  window.__globe = {
    sim, PH, world, L, ACTS, PALETTES, groundY, SnowField, THREE, scene, camera, renderer, post, AUDIO, glassCtl: () => glassMat,
    get state() {
      return {
        act: sim.act, palette: sim.palette, power: +sim.power.toFixed(3), agitate: +sim.agitate.toFixed(3),
        charge: +sim.charge.toFixed(3), held: sim.held, pendingReveal: +sim.pendingReveal.toFixed(2),
        transition: sim.transition ? { t: +sim.transition.t.toFixed(2), dur: sim.transition.dur, toAct: sim.transition.toAct, switched: sim.transition.switched } : null,
        yetiScale: +L.yetiScale.toFixed(2), yetiPos: [L.yetiX, L.yetiZ], treePos: L.treePos.toArray().map((v) => +v.toFixed(2)),
        giantScale: +L.giantScale.toFixed(2), balls: +world.balls.amount.toFixed(2),
        houseSlots: world.houses.map((h) => h.prop.slot),
        fallen: world.props.filter((p) => p.state === 'down').map((p) => p.kind),
        gnomes: world.gnomes.map((g) => ({ x: +g.x.toFixed(2), z: +g.z.toFixed(2), panic: +g.panic.toFixed(2), atSpot: !!g.atSpot, orbiting: !!g.orbiting, mode: GN.mode })),
        snowSettled: snowField ? Array.from(snowField.settled).reduce((a, b) => a + b, 0) : 0,
        fps: +sim.fps.toFixed(1), strongCount: sim.strongCount, time: +sim.time.toFixed(2),
      };
    },
    forceAct(n) {
      shuffleHouseSlots(false);
      snapAct(n, n === 0 ? 0 : n % 4);
      return this.state.act;
    },
    reveal() { beginReveal(); },
    shake() { startAutoShake(); },
    snapTo(x, y) { PH.x = x; PH.y = y; PH.vx = PH.vy = 0; PH.posTX = x; PH.posTY = y; },
    simulate(seconds, step = 1 / 60) {
      // advance the whole simulation without waiting for real time (for automated checks)
      const n = Math.round(seconds / step);
      for (let i = 0; i < n; i++) {
        sim.dt = step; sim.time += step;
        updateGlobePhysics(step); updateLayout(step); updateGnomes(step); updateReindeer(step); updatePropsPhysics(step);
        if (snowField) snowField.update(step);
        if (smokeSystem) smokeSystem.update(step);
        if (world.particles) world.particles.update(step);
        updateTerrain(step);
        updateStage(sim.time, step);
        updateGlobeFrame(step);
      }
      return this.state;
    },
    topViewDebug(on = true) {
      // debug helper: look straight down at the village to inspect layouts
      if (on) { camera.position.set(0, 9.5, 0.01); camera.lookAt(0, 0, 0); }
      else { frameCamera(); }
    },
  };

  requestAnimationFrame((t) => {
    _lastFrameT = t;
    requestAnimationFrame((t2) => {
      _lastFrameT = t2;
      const veil = document.getElementById('veil');
      if (veil) veil.classList.add('lifted');
    });
    // start the loop
    requestAnimationFrame(loop);
  });
}

try {
  init();
} catch (err) {
  console.error('Snow globe failed to initialise', err);
  window.__globeInitError = String(err && err.stack || err);
  if (window.__globeBootTimer) clearTimeout(window.__globeBootTimer);
  const veil = document.getElementById('veil');
  if (veil) veil.classList.add('failed');
}

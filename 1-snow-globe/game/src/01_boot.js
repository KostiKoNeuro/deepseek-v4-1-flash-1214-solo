import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

/* ═══════════════════════════ tiny math kit ═══════════════════════════ */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const saturate = (v) => clamp(v, 0, 1);
const smoothstep = (a, b, x) => { const t = saturate((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const easeOutElastic = (t) => {
  if (t <= 0) return 0; if (t >= 1) return 1;
  return Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1;
};
const angleDelta = (from, to) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(0x5eed1225);
const rr = (a, b) => a + (b - a) * rng();
const pick = (arr, r = rng) => arr[Math.floor(r() * arr.length)];
function shuffle(arr, r = rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

/* ═══════════════════════════ renderer / scene / camera ═══════════════════════════ */
const canvasEl = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 120);

const R_GLOBE = 2.0;
const R_IN = 1.915;
const TABLE_Y = -2.72;

const post = {
  bloom: null,
  composer: null,
};

function setupPost() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.34, 0.55, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  post.composer = composer;
  post.bloom = bloom;
}

/* ═══════════════════════════ lighting ═══════════════════════════ */
const hemi = new THREE.HemisphereLight(0x8fb0ff, 0x2b1c26, 0.44);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffe8cc, 2.05);
keyLight.position.set(-4.2, 6.6, 7.8);
keyLight.target.position.set(0, -0.35, 0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.left = -3.3;
keyLight.shadow.camera.right = 3.3;
keyLight.shadow.camera.top = 3.5;
keyLight.shadow.camera.bottom = -3.5;
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 24;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.028;
keyLight.shadow.radius = 3.5;
scene.add(keyLight, keyLight.target);

const fillLight = new THREE.DirectionalLight(0x7fa6ff, 0.58);
fillLight.position.set(5.4, 2.4, 4.6);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xa383ff, 1.25);
rimLight.position.set(-3.2, 3.6, -6.4);
scene.add(rimLight);

const frontGlow = new THREE.DirectionalLight(0xffd9b0, 0.22);
frontGlow.position.set(1.5, 0.5, 8);
scene.add(frontGlow);

/* ═══════════════════════════ environment (reflections only) ═══════════════════════════ */
let envMap = null;
function setupEnvironment() {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new RoomEnvironment();
    const rt = pmrem.fromScene(envScene, 0.035);
    envMap = rt.texture;
    envScene.traverse((o) => {
      if (o.isMesh) { o.geometry.dispose(); if (o.material) o.material.dispose(); }
    });
    pmrem.dispose();
  } catch (err) {
    console.warn('Environment map unavailable', err);
  }
}

/* ═══════════════════════════ camera framing ═══════════════════════════ */
const CAM_LOOK = new THREE.Vector3(0, -0.62, 0);
function frameCamera() {
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / h;
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const tanV = Math.tan(vFov / 2);
  const fitH = w < 700 ? 6.15 : 6.04;
  const fitW = 5.35;
  const distH = (fitH / 2) / tanV;
  const distW = (fitW / 2) / (tanV * aspect);
  const dist = Math.max(distH, distW);
  camera.aspect = aspect;
  camera.position.set(0, CAM_LOOK.y + dist * 0.105, dist * 0.994);
  camera.lookAt(CAM_LOOK);
  camera.updateProjectionMatrix();
}

/* ═══════════════════════════ shared sim state ═══════════════════════════ */
const sim = {
  time: 0,
  dt: 0.016,
  held: false,
  autoShake: null,
  power: 0,          // smoothed 0..1 shake intensity
  agitate: 0,        // smoothed 0..1 for snow turbulence
  charge: 0,         // 0..1 strong-shake charge
  act: 0,            // 0 calm, 1..4 wonder tableaux
  palette: 0,
  shakeCount: 0,
  strongCount: 0,
  transition: null,
  pendingReveal: 0,
  hintDone: false,
  settledOnce: false,
  frameMs: 16,
  fps: 60,
};

// Globe motion (driven by pointer / auto-shake in the interaction chunk)
const PH = {
  x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0,
  posTX: 0, posTY: 0,
  rotX: 0, rotZ: 0, rotVX: 0, rotVZ: 0,
  accSm: new THREE.Vector2(),
  prevVx: 0, prevVy: 0,
  lastInputT: -10,
  chargeCooldown: 0,
  snowKick: 0,
};

// Shared register of tippable objects / snow catchers, filled while building the world.
const world = {
  toy: null,           // the whole globe+base root
  interior: null,      // everything inside the glass
  glass: null,
  snow: null,
  props: [],
  houses: [],
  gnomes: [],
  pines: [],
  gifts: [],
  lamps: [],
  particles: null,
  houseSlots: [],
  anchors: {},
  // filled by builders
  tree: null, yeti: null, mound: null, snowman: null, giantSnowman: null, reindeer: null, sled: null,
  balls: null, aurora: null, baseGlow: null, key: null, medallion: null,
  glowSprites: [],
};

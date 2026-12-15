/* ═══════════════════════════ procedural canvas textures ═══════════════════════════ */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function canvasTex(c, { srgb = true, repeat = null, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.needsUpdate = true;
  return t;
}

const TEX = {};

function buildTextures() {
  /* ---- soft radial glow ---- */
  {
    const [c, g] = makeCanvas(128, 128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.22, 'rgba(255,255,255,0.72)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    TEX.glow = canvasTex(c);
  }
  /* ---- four-point sparkle ---- */
  {
    const [c, g] = makeCanvas(96, 96);
    const gr = g.createRadialGradient(48, 48, 0, 48, 48, 46);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
    g.globalCompositeOperation = 'lighter';
    g.translate(48, 48);
    for (let i = 0; i < 2; i++) {
      g.rotate(Math.PI / 2 * i);
      const lg = g.createLinearGradient(-46, 0, 46, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(-46, 0); g.quadraticCurveTo(0, -3.4, 46, 0); g.quadraticCurveTo(0, 3.4, -46, 0); g.fill();
    }
    TEX.spark = canvasTex(c);
  }
  /* ---- smoke puff ---- */
  {
    const [c, g] = makeCanvas(128, 128);
    const blobs = [[64, 66, 44], [44, 58, 30], [84, 56, 30], [60, 46, 30], [76, 78, 28]];
    for (const [x, y, r] of blobs) {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.42)');
      gr.addColorStop(0.55, 'rgba(255,255,255,0.18)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    TEX.smoke = canvasTex(c);
  }
  /* ---- snow bokeh ---- */
  {
    const [c, g] = makeCanvas(64, 64);
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.92)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.34)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    TEX.snowDot = canvasTex(c);
  }
  /* ---- turned mahogany for the base (u = around, v = up the profile) ---- */
  {
    const [c, g] = makeCanvas(1024, 512);
    const base = g.createLinearGradient(0, 0, 0, 512);
    base.addColorStop(0, '#4b2113');
    base.addColorStop(0.45, '#6a311b');
    base.addColorStop(0.78, '#562514');
    base.addColorStop(1, '#3a180d');
    g.fillStyle = base; g.fillRect(0, 0, 1024, 512);
    const r = mulberry32(77);
    // wavy horizontal grain lines
    for (let i = 0; i < 260; i++) {
      const y0 = r() * 512, amp = 3 + r() * 12, freq = 1 + r() * 2.2, ph = r() * 6.28;
      const light = r() > 0.45;
      g.strokeStyle = light ? `rgba(196,116,62,${0.035 + r() * 0.09})` : `rgba(24,9,4,${0.06 + r() * 0.13})`;
      g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath();
      for (let x = -10; x <= 1034; x += 16) {
        const y = y0 + Math.sin(x * 0.012 * freq + ph) * amp + Math.sin(x * 0.031 + ph * 2) * amp * 0.25;
        if (x === -10) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // broad soft bands
    for (let i = 0; i < 7; i++) {
      const y = r() * 512;
      const gr = g.createLinearGradient(0, y - 22, 0, y + 22);
      gr.addColorStop(0, 'rgba(255,170,100,0)');
      gr.addColorStop(0.5, `rgba(255,170,100,${0.04 + r() * 0.05})`);
      gr.addColorStop(1, 'rgba(255,170,100,0)');
      g.fillStyle = gr; g.fillRect(0, y - 24, 1024, 48);
    }
    TEX.woodBase = canvasTex(c, { repeat: [1, 1], aniso: 8 });
  }
  /* ---- dark polished table inlay (used as translucent overlay on the mirror) ---- */
  {
    const [c, g] = makeCanvas(1024, 1024);
    g.fillStyle = '#170d0b'; g.fillRect(0, 0, 1024, 1024);
    const r = mulberry32(303);
    // planks running left-right
    for (let p = 0; p < 6; p++) {
      const y = p * 171;
      const tone = 18 + Math.floor(r() * 12);
      g.fillStyle = `rgb(${tone + 10},${Math.floor(tone * 0.6)},${Math.floor(tone * 0.45)})`;
      g.fillRect(0, y, 1024, 170);
      for (let i = 0; i < 46; i++) {
        const yy = y + r() * 170, amp = 2 + r() * 7, ph = r() * 6.28;
        g.strokeStyle = r() > 0.5 ? `rgba(110,64,40,${0.05 + r() * 0.12})` : `rgba(0,0,0,${0.08 + r() * 0.16})`;
        g.lineWidth = 0.6 + r() * 2.2;
        g.beginPath();
        for (let x = -10; x <= 1034; x += 24) {
          const v = yy + Math.sin(x * 0.008 + ph) * amp;
          if (x === -10) g.moveTo(x, v); else g.lineTo(x, v);
        }
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, y, 1024, 2.5);
      g.fillStyle = 'rgba(150,92,60,0.08)'; g.fillRect(0, y + 3, 1024, 1.5);
    }
    // soft sheen pool in the middle
    const sheen = g.createRadialGradient(512, 512, 20, 512, 512, 520);
    sheen.addColorStop(0, 'rgba(120,70,50,0.16)');
    sheen.addColorStop(0.55, 'rgba(60,32,26,0.05)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.0)');
    g.fillStyle = sheen; g.fillRect(0, 0, 1024, 1024);
    TEX.woodTable = canvasTex(c, { repeat: [2.2, 2.2], aniso: 8 });
  }
  /* ---- night-time backdrop with bokeh ---- */
  {
    const S = 1024;
    const [c, g] = makeCanvas(S, S);
    const bg = g.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#03060f');
    bg.addColorStop(0.2, '#061027');
    bg.addColorStop(0.36, '#09162d');
    bg.addColorStop(0.46, '#09162d');
    bg.addColorStop(0.62, '#0a1528');
    bg.addColorStop(1, '#080f1f');
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    // cool halo behind the globe
    let gr = g.createRadialGradient(S * 0.5, S * 0.46, 20, S * 0.5, S * 0.46, S * 0.55);
    gr.addColorStop(0, 'rgba(70,108,195,0.42)');
    gr.addColorStop(0.42, 'rgba(38,62,128,0.24)');
    gr.addColorStop(1, 'rgba(10,18,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // warm hearth glow low behind the base
    gr = g.createRadialGradient(S * 0.5, S * 0.82, 10, S * 0.5, S * 0.82, S * 0.5);
    gr.addColorStop(0, 'rgba(150,84,52,0.34)');
    gr.addColorStop(0.45, 'rgba(90,42,42,0.16)');
    gr.addColorStop(1, 'rgba(30,14,22,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    // distant tiny stars
    const r = mulberry32(9001);
    for (let i = 0; i < 170; i++) {
      const x = r() * S, y = r() * S * 0.72, rad = 0.6 + r() * 1.7;
      g.fillStyle = `rgba(${190 + r() * 50},${205 + r() * 40},255,${0.12 + r() * 0.5})`;
      g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    }
    // bokeh discs — warm fairy lights & cold blue glints
    const cols = ['255,186,98', '255,214,150', '255,140,96', '112,170,255', '168,128,255', '255,228,196'];
    for (let i = 0; i < 46; i++) {
      const x = r() * S;
      const y = S * (0.06 + r() * 0.78);
      const rad = 10 + Math.pow(r(), 1.6) * 74;
      const col = cols[Math.floor(r() * cols.length)];
      const a = 0.05 + r() * 0.16;
      const d = Math.hypot(x - S * 0.5, y - S * 0.46) / (S * 0.5);
      const fade = clamp(1.15 - d, 0.25, 1);
      const bgr = g.createRadialGradient(x, y, 0, x, y, rad);
      bgr.addColorStop(0, `rgba(${col},${a * 0.55 * fade})`);
      bgr.addColorStop(0.72, `rgba(${col},${a * fade})`);
      bgr.addColorStop(0.9, `rgba(${col},${a * 0.85 * fade})`);
      bgr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = bgr; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
    }
    // vignette
    gr = g.createRadialGradient(S * 0.5, S * 0.5, S * 0.3, S * 0.5, S * 0.5, S * 0.78);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.75, 'rgba(2,4,12,0.42)');
    gr.addColorStop(1, 'rgba(1,2,8,0.8)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    TEX.background = canvasTex(c, { aniso: 2 });
  }
  /* ---- milk-ish frost stripe for glass reflections ---- */
  {
    const [c, g] = makeCanvas(256, 64);
    const gr = g.createLinearGradient(0, 0, 256, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
    g.globalCompositeOperation = 'destination-in';
    const gv = g.createLinearGradient(0, 0, 0, 64);
    gv.addColorStop(0, 'rgba(0,0,0,0)');
    gv.addColorStop(0.5, 'rgba(0,0,0,1)');
    gv.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gv; g.fillRect(0, 0, 256, 64);
    TEX.glassStreak = canvasTex(c);
  }
}

/* ═══════════════════════════ shared materials ═══════════════════════════ */
const MAT = {};

function initMaterials() {
  const em = envMap;
  MAT.snow = new THREE.MeshStandardMaterial({ color: 0xe6eefb, roughness: 0.86, metalness: 0.0 });
  MAT.snowBright = new THREE.MeshStandardMaterial({ color: 0xf1f6ff, roughness: 0.78, metalness: 0.0 });
  MAT.snowShade = new THREE.MeshStandardMaterial({ color: 0xc9dcf3, roughness: 0.86, metalness: 0.0 });
  MAT.ice = new THREE.MeshPhysicalMaterial({ color: 0x9fd6f5, roughness: 0.12, metalness: 0.0, transparent: true, opacity: 0.86, envMap: em, envMapIntensity: 1.2, clearcoat: 1.0, clearcoatRoughness: 0.08 });
  MAT.fur = new THREE.MeshStandardMaterial({ color: 0xecf3ff, roughness: 0.9, metalness: 0.0 });
  MAT.furTuft = new THREE.MeshStandardMaterial({ color: 0xf6f9ff, roughness: 0.88, metalness: 0.0 });
  MAT.yetiSkin = new THREE.MeshStandardMaterial({ color: 0x9fc1da, roughness: 0.72, metalness: 0.0 });
  MAT.yetiBelly = new THREE.MeshStandardMaterial({ color: 0xb9d7ea, roughness: 0.78, metalness: 0.0 });
  MAT.yetiNose = new THREE.MeshStandardMaterial({ color: 0xdb8795, roughness: 0.45, metalness: 0.0 });
  MAT.yetiEyeWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.0 });
  MAT.eyeDark = new THREE.MeshPhysicalMaterial({ color: 0x0c0d14, roughness: 0.08, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.05, envMap: em, envMapIntensity: 1.6 });
  MAT.horn = new THREE.MeshStandardMaterial({ color: 0xe8d9bd, roughness: 0.55, metalness: 0.0 });
  MAT.mouth = new THREE.MeshStandardMaterial({ color: 0x471f2b, roughness: 0.6, metalness: 0.0 });
  MAT.woodDark = new THREE.MeshStandardMaterial({ color: 0x4a2a1b, roughness: 0.78, metalness: 0.0 });
  MAT.woodWarm = new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.72, metalness: 0.0 });
  MAT.bark = new THREE.MeshStandardMaterial({ color: 0x5c3a25, roughness: 0.86, metalness: 0.0 });
  MAT.stone = new THREE.MeshStandardMaterial({ color: 0x7e8ba0, roughness: 0.88, metalness: 0.0 });
  MAT.stoneDark = new THREE.MeshStandardMaterial({ color: 0x586379, roughness: 0.9, metalness: 0.0 });
  MAT.stoneWarm = new THREE.MeshStandardMaterial({ color: 0x9b8f8a, roughness: 0.9, metalness: 0.0 });
  MAT.pine = new THREE.MeshStandardMaterial({ color: 0x165340, roughness: 0.8, metalness: 0.0 });
  MAT.pineDark = new THREE.MeshStandardMaterial({ color: 0x0f3f33, roughness: 0.82, metalness: 0.0 });
  MAT.trunk = new THREE.MeshStandardMaterial({ color: 0x5a3823, roughness: 0.9, metalness: 0.0 });
  MAT.red = new THREE.MeshStandardMaterial({ color: 0xb3252b, roughness: 0.55, metalness: 0.0 });
  MAT.redBright = new THREE.MeshStandardMaterial({ color: 0xd8353a, roughness: 0.5, metalness: 0.0 });
  MAT.holly = new THREE.MeshStandardMaterial({ color: 0x1d6a46, roughness: 0.7, metalness: 0.0 });
  MAT.gold = new THREE.MeshStandardMaterial({ color: 0xdfa64c, roughness: 0.28, metalness: 1.0, envMap: em, envMapIntensity: 1.25 });
  MAT.goldBright = new THREE.MeshStandardMaterial({ color: 0xf2c569, roughness: 0.22, metalness: 1.0, envMap: em, envMapIntensity: 1.4 });
  MAT.brass = new THREE.MeshStandardMaterial({ color: 0xb9883e, roughness: 0.34, metalness: 1.0, envMap: em, envMapIntensity: 1.1 });
  MAT.coal = new THREE.MeshStandardMaterial({ color: 0x14151b, roughness: 0.65, metalness: 0.1 });
  MAT.carrot = new THREE.MeshStandardMaterial({ color: 0xe87924, roughness: 0.6, metalness: 0.0 });
  MAT.twigs = new THREE.MeshStandardMaterial({ color: 0x4f3222, roughness: 0.9, metalness: 0.0 });
  MAT.furBrown = new THREE.MeshStandardMaterial({ color: 0x9a633c, roughness: 0.86, metalness: 0.0 });
  MAT.furCream = new THREE.MeshStandardMaterial({ color: 0xe9d4b4, roughness: 0.86, metalness: 0.0 });
  MAT.hoof = new THREE.MeshStandardMaterial({ color: 0x3c2a22, roughness: 0.7, metalness: 0.0 });
  MAT.antler = new THREE.MeshStandardMaterial({ color: 0xd9c39a, roughness: 0.62, metalness: 0.0 });
  MAT.noseRed = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2a1a, emissiveIntensity: 1.8, roughness: 0.35 });
  MAT.skin = new THREE.MeshStandardMaterial({ color: 0xf1c2a0, roughness: 0.7, metalness: 0.0 });
  MAT.skinNose = new THREE.MeshStandardMaterial({ color: 0xe58b73, roughness: 0.55, metalness: 0.0 });
  MAT.beard = new THREE.MeshStandardMaterial({ color: 0xf7f7fb, roughness: 0.88, metalness: 0.0 });
  MAT.belt = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.6, metalness: 0.0 });
  MAT.black = new THREE.MeshStandardMaterial({ color: 0x17181f, roughness: 0.55, metalness: 0.0 });
  MAT.giftGold = new THREE.MeshStandardMaterial({ color: 0xf0bc55, roughness: 0.35, metalness: 0.55, envMap: em, envMapIntensity: 0.9 });
  MAT.wreath = new THREE.MeshStandardMaterial({ color: 0x1f7046, roughness: 0.72, metalness: 0.0 });
  MAT.candyRed = new THREE.MeshStandardMaterial({ color: 0xd6353c, roughness: 0.45, metalness: 0.0 });
  MAT.candyWhite = new THREE.MeshStandardMaterial({ color: 0xf8f4ee, roughness: 0.5, metalness: 0.0 });
  MAT.berry = new THREE.MeshStandardMaterial({ color: 0xe23b47, roughness: 0.4, metalness: 0.0 });
  MAT.steel = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.35, metalness: 0.9, envMap: em, envMapIntensity: 1.0 });
  MAT.ruby = new THREE.MeshPhysicalMaterial({ color: 0x9e1424, roughness: 0.08, metalness: 0.0, clearcoat: 1, envMap: em, envMapIntensity: 1.5 });
  MAT.enamel = new THREE.MeshPhysicalMaterial({ color: 0x27121a, roughness: 0.22, metalness: 0.25, clearcoat: 1.0, clearcoatRoughness: 0.12, envMap: em, envMapIntensity: 0.9 });
}

function glowStandard(color, intensity = 2.4) {
  return new THREE.MeshStandardMaterial({ color: 0x1c140c, emissive: color, emissiveIntensity: intensity, roughness: 0.45, metalness: 0.0 });
}
function basicGlow(color, mult = 1.4) {
  const c = new THREE.Color(color).multiplyScalar(mult);
  return new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
}
function mesh(geo, mat, { cast = true, receive = false, pos = null, rot = null, scale = null, parent = null } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (cast) m.castShadow = true;
  if (receive) m.receiveShadow = true;
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) { if (typeof scale === 'number') m.scale.setScalar(scale); else m.scale.set(scale[0], scale[1], scale[2]); }
  if (parent) parent.add(m);
  return m;
}
const sphereGeo = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const rbox = (w, h, d, r = 0.03, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);
const cyl = (rt, rb, h, seg = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
const capsule = (r, len, capSeg = 5, radSeg = 10) => new THREE.CapsuleGeometry(r, len, capSeg, radSeg);

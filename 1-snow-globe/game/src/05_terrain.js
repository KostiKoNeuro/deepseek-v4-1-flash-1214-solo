/* ═══════════════════════════ snow terrain, path, aurora ═══════════════════════════ */
const TERRAIN_R = 1.225;

function groundY(x, z) {
  const r = Math.hypot(x, z);
  const dome = Math.exp(-(r * r) / (2 * 0.42 * 0.42));
  const und = (0.02 * Math.sin(x * 4.3 + 0.5) * Math.cos(z * 3.9 - 0.3) + 0.012 * Math.sin((x - z) * 5.1 + 1.0)) * (1 - smoothstep(0.72, 1.08, r));
  return -1.478 + 0.17 * dome + und + 0.014 * smoothstep(1.0, TERRAIN_R, r);
}
// height including things snow can rest on (used by the snow simulation)
function surfaceHeight(x, z) {
  let h = groundY(x, z);
  const s = world.snowCatchers;
  if (s) {
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (!c.active) continue;
      const dx = x - c.x, dz = z - c.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < c.r * c.r) {
        const top = c.y + (c.flat === false ? (1 - Math.sqrt(d2) / c.r) * c.rise : 0);
        if (top > h) h = top;
      }
    }
  }
  return h;
}

function buildTerrain() {
  const interior = new THREE.Group();
  interior.name = 'interior';
  world.interior = interior;
  world.toy.add(interior);
  world.snowCatchers = [];

  /* ---------- sculpted snow island ---------- */
  const rings = 40, segs = 112;
  const pos = [], uv = [], col = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const f = i / rings;
    const rBase = TERRAIN_R * Math.pow(f, 0.92);
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * TAU;
      const edgeWob = 1 + f * f * (0.012 * Math.sin(3 * a + 0.7) + 0.008 * Math.sin(5 * a + 2.2));
      const r = rBase * edgeWob;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      let y = groundY(x, z);
      if (i === rings) y -= 0.006;
      pos.push(x, y, z);
      uv.push(x * 0.45 + 0.5, z * 0.45 + 0.5);
      const n = 0.5 + 0.5 * Math.sin(x * 6.3 + Math.cos(z * 4.1) * 1.5) * Math.cos(z * 5.7 + Math.sin(x * 3.3));
      const shade = 0.93 + 0.07 * n;
      const blue = 1.0 - 0.035 * (1 - n);
      col.push(shade, shade * 0.99, Math.min(1, blue));
    }
  }
  const row = segs + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * row + j, b = a + row, c = a + 1, d = b + 1;
      idx.push(a, b, c, c, b, d);
    }
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82, metalness: 0.0 });
  const terrain = new THREE.Mesh(geo, snowMat);
  terrain.receiveShadow = true;
  terrain.castShadow = false;
  interior.add(terrain);
  world.terrain = terrain;

  // gentle foot drift where the glass meets the snow at the front so the seam isn't a hard line
  const driftGeo = new THREE.TorusGeometry(1.16, 0.075, 10, 96);
  const driftMat = new THREE.MeshStandardMaterial({ color: 0xeaf2ff, roughness: 0.88 });
  const drift = new THREE.Mesh(driftGeo, driftMat);
  drift.rotation.x = Math.PI / 2;
  drift.position.y = -1.475;
  drift.scale.set(1, 1, 0.55);
  drift.receiveShadow = true;
  interior.add(drift);

  /* ---------- winding cobble path from the front rim up toward the tree ---------- */
  const pathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 0, 1.16), new THREE.Vector3(-0.29, 0, 0.99),
    new THREE.Vector3(-0.04, 0, 0.93), new THREE.Vector3(0.10, 0, 0.80),
    new THREE.Vector3(0.03, 0, 0.63), new THREE.Vector3(0.15, 0, 0.48),
    new THREE.Vector3(0.26, 0, 0.36),
  ]);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d9db5, roughness: 0.86, metalness: 0.02 });
  const stoneMat2 = new THREE.MeshStandardMaterial({ color: 0xa9b6c9, roughness: 0.84, metalness: 0.02 });
  const stoneGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.22);
  const numStones = 14;
  for (let i = 0; i < numStones; i++) {
    const t = (i + 0.5) / numStones;
    const p = pathCurve.getPoint(t);
    const side = (i % 2 === 0 ? 1 : -1) * rr(0.015, 0.04);
    const x = p.x + side, z = p.z + rr(-0.02, 0.02);
    const st = new THREE.Mesh(stoneGeo, i % 3 === 0 ? stoneMat2 : stoneMat);
    st.scale.set(rr(0.085, 0.14), 0.028, rr(0.07, 0.105));
    st.position.set(x, groundY(x, z) + 0.012, z);
    st.rotation.y = rr(0, TAU);
    st.receiveShadow = true;
    st.castShadow = false;
    interior.add(st);
    // little snow cap on each stone
    const cap = new THREE.Mesh(stoneGeo, new THREE.MeshStandardMaterial({ color: 0xf3f8ff, roughness: 0.85 }));
    cap.scale.set(st.scale.x * 0.62, 0.022, st.scale.z * 0.56);
    cap.position.set(x + rr(-0.01, 0.01), st.position.y + 0.017, z + rr(-0.01, 0.01));
    cap.rotation.y = st.rotation.y + 0.4;
    interior.add(cap);
  }

  /* ---------- twinkling ground frost ---------- */
  {
    const n = 240;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
    const r = mulberry32(1717);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, rad = Math.sqrt(r()) * 1.15;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      p[i * 3] = x; p[i * 3 + 1] = groundY(x, z) + 0.026; p[i * 3 + 2] = z;
      sz[i] = 0.032 + r() * 0.05;
      ph[i] = r() * TAU;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPix: { value: renderer.getPixelRatio() } },
      vertexShader: /* glsl */`
        attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uPix;
        varying float vTw;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = pow(max(0.0, sin(uTime * (1.2 + fract(aPhase) * 1.4) + aPhase * 7.0)), 6.0);
          vTw = 0.15 + tw;
          gl_PointSize = aSize * (0.75 + 0.8 * tw) * (560.0 / max(1.0, -mv.z)) * uPix;
        }
      `,
      fragmentShader: /* glsl */`
        varying float vTw;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float d = length(q);
          float cross = max(0.0, 1.0 - abs(q.x) * 14.0) * max(0.0, 1.0 - abs(q.y) * 2.2) + max(0.0, 1.0 - abs(q.y) * 14.0) * max(0.0, 1.0 - abs(q.x) * 2.2);
          float dot_ = smoothstep(0.2, 0.0, d);
          float a = clamp(dot_ * 0.9 + cross * 0.6, 0.0, 1.0);
          gl_FragColor = vec4(vec3(0.82, 0.92, 1.0) * 1.4, a * vTw);
        }
      `,
    });
    const pts = new THREE.Points(g, m);
    pts.renderOrder = 4;
    pts.frustumCulled = false;
    interior.add(pts);
    world.frostPoints = pts;
  }

  /* ---------- interior lights ---------- */
  const warmLight = new THREE.PointLight(0xffb25e, 0.72, 4.4, 2.0);
  warmLight.position.set(0.15, -0.72, 0.78);
  interior.add(warmLight);
  world.warmLight = warmLight;
  const coolLight = new THREE.PointLight(0x59d6ff, 0.0, 4.5, 2.0);
  coolLight.position.set(-0.45, 0.55, -0.55);
  interior.add(coolLight);
  world.coolLight = coolLight;

  /* ---------- aurora curtain painted on the far inside of the dome ---------- */
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending, side: THREE.BackSide,
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 },
      uColA: { value: new THREE.Color(0x38ffc0) },
      uColB: { value: new THREE.Color(0x7d7bff) },
      uColC: { value: new THREE.Color(0xffc76a) },
    },
    vertexShader: /* glsl */`
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uStrength;
      uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC;
      varying vec3 vPos;
      void main() {
        vec3 p = normalize(vPos);
        float az = atan(p.x, -p.z);           // 0 at back centre
        float el = p.y;                        // elevation
        float backMask = smoothstep(-0.05, -0.52, p.z);
        float sideFade = 1.0 - smoothstep(0.95, 1.45, abs(az));
        float upper = smoothstep(-0.16, 0.2, el) * (1.0 - 0.55 * smoothstep(0.76, 0.985, el));
        float rays = 0.0;
        float x = az * 2.6;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          float wob = sin(x * (1.4 + fi * 0.3) + fi * 2.1 + uTime * (0.28 + fi * 0.07) + el * 4.6) * 1.15;
          float band = sin(x * (3.0 + fi * 1.1) + wob + fi * 1.9 - uTime * (0.24 + fi * 0.1));
          float sharp = pow(max(0.0, band), 3.0);
          float fold = 0.55 + 0.45 * sin(uTime * (0.5 + fi * 0.17) + fi * 2.4 + az * 2.0);
          rays += sharp * fold * (0.9 - fi * 0.2);
        }
        float curtain = rays * smoothstep(-0.08, 0.16, el + 0.1 * sin(az * 4.0 + uTime * 0.4)) * (1.0 - smoothstep(0.42, 0.92, el));
        float foot = smoothstep(-0.14, 0.06, el) * (1.0 - smoothstep(0.1, 0.48, el)) * (0.55 + 0.45 * sin(az * 5.0 + uTime * 0.6));
        float mixv = smoothstep(-0.05, 0.62, el + 0.12 * sin(az * 3.0 + uTime * 0.25));
        vec3 col = mix(uColA, uColB, mixv);
        col = mix(col, uColC, foot * 0.7);
        float a = (curtain * 0.8 + foot * 0.22) * backMask * sideFade * upper * uStrength;
        gl_FragColor = vec4(col * a * 2.45, a);
      }
    `,
  });
  const aurora = new THREE.Mesh(new THREE.SphereGeometry(1.83, 64, 40), auroraMat);
  aurora.renderOrder = 2;
  aurora.frustumCulled = false;
  interior.add(aurora);
  world.aurora = { mesh: aurora, mat: auroraMat };
}

/* soft snow sparkle halo inside the top of the dome, slowly orbiting (helps the upper globe feel alive) */
function updateTerrain(dt) {
  if (world.frostPoints) world.frostPoints.material.uniforms.uTime.value = sim.time;
  if (world.aurora) {
    const mat = world.aurora.mat;
    mat.uniforms.uTime.value = sim.time;
    const target = sim.act > 0 ? 1.05 : 0.0;
    mat.uniforms.uStrength.value = damp(mat.uniforms.uStrength.value, target, 2.2, dt);
    if (world.coolLight) {
      world.coolLight.intensity = damp(world.coolLight.intensity, sim.act > 0 ? 0.75 : 0.0, 2.2, dt);
      world.coolLight.color.copy(mat.uniforms.uColA.value);
    }
  }
}

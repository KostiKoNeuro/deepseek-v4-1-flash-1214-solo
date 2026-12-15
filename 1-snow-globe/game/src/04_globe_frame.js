/* ═══════════════════════════ the snow globe itself: base, glass, key ═══════════════════════════ */
let glassMat = null;

function buildGlobeFrame() {
  const toy = new THREE.Group();
  toy.name = 'toy';
  world.toy = toy;
  scene.add(toy);

  /* ---------- turned mahogany base ---------- */
  const baseMat = new THREE.MeshPhysicalMaterial({
    map: TEX.woodBase,
    color: 0xffffff,
    roughness: 0.3,
    metalness: 0.0,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    envMap: envMap,
    envMapIntensity: 0.85,
  });
  const profile = [
    [0.02, -2.72], [1.62, -2.72], [1.71, -2.70], [1.73, -2.66], [1.71, -2.62],
    [1.64, -2.585], [1.53, -2.545], [1.39, -2.475], [1.25, -2.385], [1.15, -2.285],
    [1.095, -2.19], [1.075, -2.09], [1.085, -1.99], [1.12, -1.91], [1.185, -1.84],
    [1.235, -1.77], [1.235, -1.715], [1.20, -1.675], [1.145, -1.655],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const baseGeo = new THREE.LatheGeometry(profile, 96);
  // swap UVs so the wood texture's long grain follows the turned rings
  {
    const uv = baseGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      uv.setXY(i, v * 1.0, u * 1.6);
    }
    uv.needsUpdate = true;
  }
  const base = mesh(baseGeo, baseMat, { cast: true, receive: true, parent: toy });

  // gold rings & beading
  const ring = (R, tube, y, mat = MAT.gold, seg = 96, rseg = 10) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, rseg, seg), mat);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    m.castShadow = false;
    toy.add(m);
    return m;
  };
  ring(1.723, 0.032, -2.64, MAT.gold);
  ring(1.085, 0.03, -2.09, MAT.gold);
  ring(1.155, 0.032, -1.905, MAT.gold);
  ring(1.24, 0.022, -1.81, MAT.gold);
  // beaded row just below the collar
  {
    const beadGeo = new THREE.SphereGeometry(0.036, 10, 8);
    const beads = new THREE.InstancedMesh(beadGeo, MAT.goldBright, 56);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * TAU;
      dummy.position.set(Math.cos(a) * 1.232, -1.79, Math.sin(a) * 1.232);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      beads.setMatrixAt(i, dummy.matrix);
    }
    beads.castShadow = false;
    toy.add(beads);
  }
  // thick rolled collar hugging the glass
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.155, 0.072, 18, 110), MAT.gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -1.655;
  collar.castShadow = true;
  toy.add(collar);
  // thin dark lip right under the collar to hide the seam
  ring(1.14, 0.028, -1.60, MAT.brass);

  /* ---------- front medallion with a snowflake crest & charge jewel ---------- */
  const med = new THREE.Group();
  med.position.set(0.0, -2.205, 1.075);
  med.rotation.x = -0.105;
  toy.add(med);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.04, 48), MAT.enamel);
  disc.rotation.x = Math.PI / 2;
  disc.position.z = 0.0;
  med.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.03, 14, 56), MAT.goldBright);
  rim.position.z = 0.022;
  med.add(rim);
  const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.012, 8, 48), MAT.gold);
  innerRim.position.z = 0.028;
  med.add(innerRim);
  // embossed snowflake: six arms with tiny side twigs
  const armGeo = new THREE.BoxGeometry(0.018, 0.3, 0.018);
  const twigGeo = new THREE.BoxGeometry(0.014, 0.07, 0.014);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const arm = new THREE.Group();
    arm.rotation.z = a;
    arm.position.z = 0.034;
    const main = new THREE.Mesh(armGeo, MAT.goldBright);
    arm.add(main);
    for (const s of [-1, 1]) {
      const tw = new THREE.Mesh(twigGeo, MAT.gold);
      tw.position.set(s * 0.022, 0.075, 0);
      tw.rotation.z = -s * 0.9;
      arm.add(tw);
    }
    arm.position.z = 0.03;
    med.add(arm);
  }
  const chargeRingMat = new THREE.MeshBasicMaterial({ color: 0x5a3a1a, toneMapped: false });
  const chargeRing = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.014, 8, 40), chargeRingMat);
  chargeRing.position.z = 0.038;
  med.add(chargeRing);
  const gemMat = new THREE.MeshStandardMaterial({ color: 0x7a5a2a, emissive: 0xffb347, emissiveIntensity: 0.25, roughness: 0.15, metalness: 0.2, envMap: envMap, envMapIntensity: 1.5 });
  const gem = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 16), gemMat);
  gem.scale.set(1, 1, 0.62);
  gem.position.z = 0.045;
  med.add(gem);
  world.medallion = med;
  world.chargeRingMat = chargeRingMat;
  world.chargeGemMat = gemMat;
  world.baseGlow = gem;

  /* ---------- wind-up key on the right flank ---------- */
  const key = new THREE.Group();
  key.position.set(1.045, -2.145, 0.16);
  toy.add(key);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.36, 14), MAT.brass);
  shaft.rotation.z = -Math.PI / 2;
  shaft.position.x = 0.18;
  shaft.castShadow = true;
  key.add(shaft);
  const collar2 = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.055, 18), MAT.gold);
  collar2.rotation.z = -Math.PI / 2;
  collar2.position.x = 0.025;
  key.add(collar2);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), MAT.goldBright);
  hub.position.x = 0.375;
  hub.scale.set(1.25, 1, 1);
  key.add(hub);
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.032, 12, 28), MAT.goldBright);
    loop.rotation.y = Math.PI / 2;
    loop.position.set(0.39, s * 0.155, 0);
    loop.castShadow = true;
    key.add(loop);
  }
  world.key = key;

  /* ---------- glass dome ---------- */
  glassMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPower: { value: 0 },
      uTint: { value: new THREE.Color(0x9fd0ff) },
      uReveal: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec3 vNv;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vNv = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uPower;
      uniform float uReveal;
      uniform vec3 uTint;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec3 vNv;

      float sdRoundBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }
      float softBox(vec2 p, vec2 c, vec2 hs, float rot, float soft) {
        vec2 q = p - c;
        float s = sin(rot), co = cos(rot);
        q = vec2(co * q.x + s * q.y, -s * q.x + co * q.y);
        float d = sdRoundBox(q, hs, 0.1);
        return smoothstep(soft, -soft * 0.45, d);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 2.9);
        float fresSoft = pow(1.0 - ndv, 1.6);
        vec3 R = reflect(-V, N);

        // view-independent studio softboxes mirrored in the dome
        vec2 uv = R.xy / max(R.z, 0.16);
        float facing = smoothstep(-0.02, 0.28, R.z);
        float boxB  = softBox(uv, vec2(1.22, -0.46), vec2(0.06, 0.34), 0.4, 0.12) * 0.14;
        float slab  = softBox(uv, vec2(-0.26, -1.30), vec2(0.34, 0.028), 0.06, 0.08) * 0.10;
        float win = (boxB + slab) * facing;

        // classic curved studio-window reflection hugging the upper-left of the dome
        vec2 np = normalize(vNv).xy;
        float nr = length(np);
        float na = atan(np.y, np.x);
        float arcA = smoothstep(1.92, 2.14, na) * (1.0 - smoothstep(2.58, 2.86, na))
                   * smoothstep(0.60, 0.68, nr) * (1.0 - smoothstep(0.75, 0.83, nr));
        float arcB = smoothstep(1.58, 1.74, na) * (1.0 - smoothstep(2.04, 2.20, na))
                   * smoothstep(0.40, 0.46, nr) * (1.0 - smoothstep(0.50, 0.56, nr)) * 0.62;
        float arcC = smoothstep(2.10, 2.20, na) * (1.0 - smoothstep(2.36, 2.48, na))
                   * smoothstep(0.30, 0.36, nr) * (1.0 - smoothstep(0.39, 0.45, nr)) * 0.35;
        float crescent = (arcA + arcB + arcC) * smoothstep(0.02, 0.28, vNv.z);

        // tiny sharp sun glint + slow breathing shimmer
        vec3 glintDir = normalize(vec3(-0.62, 0.66, 0.52));
        float glint = pow(max(dot(R, glintDir), 0.0), 260.0) * 2.6;
        float shimmer = 0.88 + 0.12 * sin(uTime * 0.8 + uv.y * 3.0);

        // crisp coloured rim
        vec3 rimCol = mix(vec3(0.42, 0.66, 1.0), vec3(0.86, 0.95, 1.0), pow(ndv, 0.6));
        vec3 col = rimCol * fresSoft * 0.30;
        col += uTint * fres * 0.38;
        col += vec3(0.80, 0.91, 1.0) * win * 0.66 * shimmer;
        col += vec3(0.84, 0.93, 1.0) * crescent * (0.58 + 0.06 * sin(uTime * 0.6)) * shimmer;
        col += vec3(1.0, 0.96, 0.9) * glint;

        // faint chromatic fringe just inside the silhouette
        float fringe = smoothstep(0.3, 0.62, fres) * (1.0 - smoothstep(0.62, 0.95, fres));
        col += vec3(0.55, 0.72, 1.0) * fringe * 0.16;
        col += vec3(0.85, 0.55, 1.0) * pow(fres, 4.5) * 0.22;
        col += mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.82, 0.55), uReveal) * uReveal * fresSoft * 0.22;
        col += vec3(0.4, 0.55, 0.7) * uPower * fresSoft * 0.16;

        float alpha = clamp(fres * 0.58 + win * 0.85 + crescent * 0.62 + glint + fringe * 0.28 + 0.035, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(R_GLOBE, 96, 64), glassMat);
  glass.renderOrder = 30;
  glass.frustumCulled = false;
  toy.add(glass);
  world.glass = glass;

  // hair-thin inner shell to catch a second, crisper bounce of rim light
  const innerGlassMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vWorldPos; varying vec3 vNormalW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz; vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec3 vWorldPos; varying vec3 vNormalW;
      void main() {
        vec3 N = normalize(-vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float edge = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.5);
        float topGlow = smoothstep(-0.2, 1.6, vWorldPos.y) * 0.05;
        vec3 col = vec3(0.55, 0.76, 1.0) * (edge * 0.5 + topGlow);
        gl_FragColor = vec4(col, edge * 0.45 + 0.02);
      }
    `,
  });
  const innerGlass = new THREE.Mesh(new THREE.SphereGeometry(R_GLOBE - 0.035, 64, 48), innerGlassMat);
  innerGlass.renderOrder = 25;
  innerGlass.frustumCulled = false;
  toy.add(innerGlass);
  world.innerGlassMat = innerGlassMat;
}

function updateGlobeFrame(dt) {
  if (glassMat) {
    glassMat.uniforms.uTime.value = sim.time;
    glassMat.uniforms.uPower.value = sim.power;
    const rv = sim.transition ? Math.sin(saturate(sim.transition.t / sim.transition.dur) * Math.PI) : 0;
    glassMat.uniforms.uReveal.value = damp(glassMat.uniforms.uReveal.value, rv * 0.9 + (sim.act > 0 ? 0.15 : 0), 5, dt);
    if (world.innerGlassMat) world.innerGlassMat.uniforms.uTime.value = sim.time;
  }
  // wind-up key: lazily turns with the music box, spins furiously when shaken
  if (world.key) {
    const spin = 0.55 + sim.power * 26 + (sim.charge > 0.15 ? sim.charge * 6 : 0);
    world.key.rotation.x += spin * dt;
  }
  // charge crest glows from ember to bright gold as the shake builds
  if (world.chargeGemMat) {
    const c = saturate(sim.charge);
    const pulse = 0.85 + 0.15 * Math.sin(sim.time * (5 + c * 9));
    world.chargeGemMat.emissiveIntensity = (0.22 + c * c * 4.2) * pulse + sim.power * 0.5;
    world.chargeGemMat.color.setRGB(0.48 + c * 0.25, 0.34 + c * 0.15, 0.16);
    if (world.chargeRingMat) {
      if (c > 0.02) {
        world.chargeRingMat.color.setRGB(0.35 + c * 2.6, 0.27 + c * 1.75, 0.1 + c * 0.55).multiplyScalar(pulse);
      } else {
        world.chargeRingMat.color.setRGB(0.35, 0.23, 0.1);
      }
    }
  }
}

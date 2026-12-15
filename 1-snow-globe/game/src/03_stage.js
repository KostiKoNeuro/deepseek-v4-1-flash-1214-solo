/* ═══════════════════════════ stage: backdrop, table, bokeh ═══════════════════════════ */
const bgSprites = [];
let tableMirror = null;

function buildStage() {
  scene.background = TEX.background;

  /* polished dark table: real planar reflection blended with wood and softly faded into the night */
  {
    const TableShader = {
      name: 'PolishedTableShader',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        tWood: { value: null },
        uGlowColor: { value: new THREE.Color(0xffa85c) },
      },
      vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        varying vec4 vUv;
        varying vec2 vWoodUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = textureMatrix * vec4(position, 1.0);
          vWoodUv = uv * vec2(11.0, 11.0);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform sampler2D tWood;
        uniform vec3 color;
        uniform vec3 uGlowColor;
        varying vec4 vUv;
        varying vec2 vWoodUv;
        varying vec3 vWorldPos;
        void main() {
          vec3 refl = texture2DProj(tDiffuse, vUv).rgb;
          vec3 wood = texture2D(tWood, vWoodUv).rgb;
          // deep mahogany grain with a glassy reflection floating over it
          vec3 base = wood * vec3(1.30, 1.18, 1.12) * 1.15 + refl * color * 0.86;
          // warm pool of light spilling from the globe onto the polish
          float dl = length(vWorldPos.xz - vec2(0.0, 0.15));
          float pool = exp(-dl * dl / 9.5);
          base += uGlowColor * pool * 0.085;
          // gentle blue sheen from the night behind
          base += vec3(0.015, 0.028, 0.06) * smoothstep(2.0, 7.0, dl) * 0.6;
          // melt softly into the backdrop long before the horizon
          float d = length(vWorldPos.xz - vec2(0.0, 0.35));
          float jag = 0.18 * sin(vWorldPos.x * 0.9 + vWorldPos.z * 0.6) + 0.14 * sin(vWorldPos.z * 1.3 - vWorldPos.x * 0.4);
          float fade = 1.0 - smoothstep(3.6, 9.2, d + jag);
          if (fade < 0.004) discard;
          gl_FragColor = vec4(base, fade);
        }
      `,
    };
    const mirrorGeo = new THREE.PlaneGeometry(70, 70);
    tableMirror = new Reflector(mirrorGeo, {
      clipBias: 0.004,
      textureWidth: 1024,
      textureHeight: 1024,
      color: 0xcfd4dc,
      shader: TableShader,
      multisample: 2,
    });
    tableMirror.rotation.x = -Math.PI / 2;
    tableMirror.position.y = TABLE_Y;
    tableMirror.material.transparent = true;
    tableMirror.material.depthWrite = false;
    tableMirror.material.uniforms.tWood.value = TEX.woodTable;
    tableMirror.renderOrder = 0;
    scene.add(tableMirror);
  }

  /* warm pool of light thrown onto the tabletop by the globe */
  const poolMat = new THREE.MeshBasicMaterial({
    map: TEX.glow, color: 0xff9c55, transparent: true, opacity: 0.26,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(11, 6.2), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, TABLE_Y + 0.02, -0.15);
  pool.renderOrder = 3;
  scene.add(pool);

  /* contact shadow blob under the foot of the base */
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256; shadowCanvas.height = 256;
  const sg = shadowCanvas.getContext('2d');
  const sgr = sg.createRadialGradient(128, 128, 10, 128, 128, 126);
  sgr.addColorStop(0, 'rgba(0,0,0,0.82)');
  sgr.addColorStop(0.52, 'rgba(0,0,0,0.64)');
  sgr.addColorStop(0.8, 'rgba(0,0,0,0.24)');
  sgr.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = sgr; sg.fillRect(0, 0, 256, 256);
  const shTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.85, depthWrite: false });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4.6), shadowMat);
  blob.rotation.x = -Math.PI / 2;
  blob.position.set(0, TABLE_Y + 0.03, 0.05);
  blob.renderOrder = 4;
  scene.add(blob);

  /* floating out-of-focus fairy lights in the dark behind the globe */
  const cols = [0xffc372, 0xffdcae, 0xff9b6b, 0x7fb6ff, 0xb392ff, 0xffe6c2];
  const r = mulberry32(4242);
  for (let i = 0; i < 30; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.glow,
      color: cols[Math.floor(r() * cols.length)],
      transparent: true,
      opacity: 0.1 + r() * 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const sp = new THREE.Sprite(mat);
    const s = 0.35 + Math.pow(r(), 1.8) * 1.5;
    sp.scale.setScalar(s);
    sp.position.set((r() - 0.5) * 12.5, -0.6 + r() * 4.8, -4.2 - r() * 7.5);
    sp.userData = { baseX: sp.position.x, baseY: sp.position.y, phase: r() * TAU, speed: 0.25 + r() * 0.45, baseOp: mat.opacity, amp: 0.08 + r() * 0.2 };
    scene.add(sp);
    bgSprites.push(sp);
  }
}

function updateStage(t, dt) {
  for (const sp of bgSprites) {
    const u = sp.userData;
    sp.position.x = u.baseX + Math.sin(t * u.speed + u.phase) * u.amp * 2.2;
    sp.position.y = u.baseY + Math.cos(t * u.speed * 0.7 + u.phase * 1.7) * u.amp;
    sp.material.opacity = u.baseOp * (0.78 + 0.22 * Math.sin(t * (0.6 + u.speed) + u.phase * 3.1));
  }
  if (post.bloom) {
    // slightly stronger bloom while the globe is charged, to make the lights feel alive
    const target = 0.34 + sim.power * 0.10 + sim.charge * 0.07;
    post.bloom.strength = damp(post.bloom.strength, target, 5, dt);
  }
}

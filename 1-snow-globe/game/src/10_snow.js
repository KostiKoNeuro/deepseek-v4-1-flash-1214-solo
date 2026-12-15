/* ═══════════════════════════ snow: 1700 flakes swirling inside the glass ═══════════════════════════ */
class SnowField {
  constructor(n = 1700) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.baseAlpha = new Float32Array(n);
    this.phase = new Float32Array(n);
    this.settled = new Uint8Array(n);
    this.settleTimer = new Float32Array(n);
    this.rand = new Float32Array(n);
    this.Rs = R_IN - 0.115;
    const r = mulberry32(0x51f0a);
    for (let i = 0; i < n; i++) {
      this.rand[i] = r();
      this.phase[i] = r() * TAU;
      this.size[i] = 0.030 + Math.pow(r(), 1.8) * 0.058;
      this.baseAlpha[i] = 0.72 + r() * 0.28;
      this.spawn(i, true, r);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(this.phase, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPix: { value: renderer.getPixelRatio() },
        uScale: { value: 1000 },
      },
      vertexShader: /* glsl */`
        attribute float aSize; attribute float aAlpha; attribute float aPhase;
        uniform float uTime; uniform float uPix; uniform float uScale;
        varying float vAlpha; varying float vPhase;
        void main() {
          vAlpha = aAlpha; vPhase = aPhase;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.86 + 0.14 * sin(uTime * 2.7 + aPhase * 11.0);
          gl_PointSize = aSize * tw * uScale / max(1.0, -mv.z) * uPix;
        }
      `,
      fragmentShader: /* glsl */`
        varying float vAlpha; varying float vPhase;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float d = length(q);
          float a = smoothstep(0.5, 0.07, d);
          a = a * a * (3.0 - 2.0 * a);
          float core = smoothstep(0.2, 0.0, d);
          vec3 col = mix(vec3(0.78, 0.89, 1.0), vec3(1.0, 1.0, 1.0), core);
          // a tiny four-point glimmer on the brightest flakes
          float glint = max(0.0, 1.0 - abs(q.x) * 13.0) * max(0.0, 1.0 - abs(q.y) * 2.1) + max(0.0, 1.0 - abs(q.y) * 13.0) * max(0.0, 1.0 - abs(q.x) * 2.1);
          a = clamp(a + glint * 0.35 * smoothstep(0.3, 0.0, d), 0.0, 1.0);
          if (a * vAlpha < 0.008) discard;
          gl_FragColor = vec4(col, a * vAlpha);
        }
      `,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 14;
  }

  spawn(i, initial = false, r = Math.random) {
    const Rs = this.Rs;
    let y, radMax, rad, ang;
    if (initial) {
      y = lerp(-0.75, Rs * 0.95, r());
      radMax = Math.sqrt(Math.max(0.01, Rs * Rs - y * y)) * 0.96;
      rad = radMax * Math.sqrt(r());
      // put a few flakes already settled on the ground for a freshly-snowed look
      if (r() < 0.12) {
        ang = r() * TAU; rad = 1.02 * Math.sqrt(r());
        const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
        this.pos[i * 3] = x; this.pos[i * 3 + 1] = groundY(x, z) + 0.02; this.pos[i * 3 + 2] = z;
        this.vel[i * 3] = 0; this.vel[i * 3 + 1] = 0; this.vel[i * 3 + 2] = 0;
        this.settled[i] = 1; this.settleTimer[i] = 1 + r() * 5;
        return;
      }
    } else {
      // respawn through the "sky" at the top of the dome
      y = lerp(Rs * 0.02, Rs * 0.90, Math.pow(r(), 0.8));
      radMax = Math.sqrt(Math.max(0.01, Rs * Rs - y * y)) * 0.94;
      rad = radMax * Math.sqrt(r());
    }
    ang = r() * TAU;
    this.pos[i * 3] = Math.cos(ang) * rad;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = Math.sin(ang) * rad;
    this.vel[i * 3] = (r() - 0.5) * 0.12;
    this.vel[i * 3 + 1] = -(0.08 + r() * 0.1);
    this.vel[i * 3 + 2] = (r() - 0.5) * 0.12;
    this.settled[i] = 0;
    this.settleTimer[i] = 0;
  }

  update(dt) {
    const n = this.n, pos = this.pos, vel = this.vel, settled = this.settled;
    const phase = this.phase, rand = this.rand, alpha = this.alpha, baseAlpha = this.baseAlpha;
    const t = sim.time;
    const turb = sim.agitate;
    const calmK = 1 - smoothstep(0.05, 0.75, turb);
    const gravity = lerp(0.17, 0.88, calmK);
    const drag = lerp(0.58, 1.22, calmK);
    const dr = Math.exp(-drag * dt);
    const ax = PH.accSm.x, ay = PH.accSm.y;
    const inertia = 0.032;
    const Rs = this.Rs, Rs2 = Rs * Rs;
    const timeScale = sim.time * 1.0;

    // small pre-computed noise constants
    const swirlPower = turb * 1.0;
    const gust = 0.5 + turb * 0.6;

    for (let i = 0; i < n; i++) {
      const i3 = i * 3;
      const ph = phase[i];
      if (settled[i]) {
        if (turb > 0.045) {
          // the blizzard picks resting snow back up
          settled[i] = 0;
          const lift = 0.5 + rand[i] * 1.1;
          vel[i3] = (rand[i] - 0.5) * 0.9 - ax * 0.01;
          vel[i3 + 1] = lift * (0.45 + turb * 0.75);
          vel[i3 + 2] = (rand[i] - 0.5) * 0.9;
          pos[i3 + 1] += 0.035;
        } else {
          this.settleTimer[i] -= dt;
          if (this.settleTimer[i] <= 0) {
            this.spawn(i, false, Math.random);
          } else {
            // a settled flake stays put and sparkles faintly; surface may have changed under it
            alpha[i] = baseAlpha[i] * 0.86;
            continue;
          }
        }
      }
      let px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];
      let vx = vel[i3], vy = vel[i3 + 1], vz = vel[i3 + 2];

      vy -= gravity * dt;
      vx *= dr; vy *= dr; vz *= dr;

      if (turb > 0.012) {
        // inertial slosh opposite the globe's acceleration (screen x/y → globe local)
        vx -= ax * inertia * dt * gust;
        vy -= ay * inertia * 0.5 * dt * gust;
        // big slow vortex around the vertical axis + vertical boiling
        const rxz = Math.sqrt(px * px + pz * pz) + 0.15;
        const dir = Math.sin(t * 0.8 + ph * 0.5) > 0 ? 1 : 0.85;
        vx += (-pz / rxz * 2.4 * dir + Math.sin(t * 2.1 + py * 4.2 + ph * 5.0) * 1.7) * swirlPower * dt * 2.2;
        vz += (px / rxz * 2.4 * dir + Math.cos(t * 1.9 + py * 3.4 + ph * 4.0) * 1.7) * swirlPower * dt * 2.2;
        vy += (Math.sin(t * 2.6 + px * 5.0 + ph * 6.0) * 1.5 + 0.45) * swirlPower * dt * 2.2;
      } else {
        // lazy drifting fall
        vx += Math.sin(t * 1.15 + ph * 3.7 + py * 1.5) * 0.16 * dt;
        vz += Math.cos(t * 0.9 + ph * 4.3 + px * 1.3) * 0.13 * dt;
      }

      px += vx * dt; py += vy * dt; pz += vz * dt;

      // stay inside the glass
      const d2 = px * px + py * py + pz * pz;
      if (d2 > Rs2) {
        const d = Math.sqrt(d2);
        const nx = px / d, ny = py / d, nz = pz / d;
        px = nx * Rs; py = ny * Rs; pz = nz * Rs;
        const vn = vx * nx + vy * ny + vz * nz;
        if (vn > 0) {
          const bounce = 0.32;
          vx -= (1 + bounce) * vn * nx;
          vy -= (1 + bounce) * vn * ny;
          vz -= (1 + bounce) * vn * nz;
          // slide along the curved wall with the swirl
          if (turb > 0.05) {
            vx += (-nz) * turb * 0.9 * dt * 8;
            vz += (nx) * turb * 0.9 * dt * 8;
          }
        }
      }

      // collide with snow surface / roofs / tree / yeti
      const surf = surfaceHeight(px, pz) + 0.018;
      if (py < surf) {
        if (turb > 0.30) {
          // too windy to rest: skip along the surface
          py = surf;
          if (vy < 0) vy = -vy * 0.3 + turb * 0.35;
          vx += Math.cos(t * 3.1 + ph) * turb * 2.2 * dt;
          vz += Math.sin(t * 2.7 + ph * 2.0) * turb * 2.2 * dt;
        } else if (vy < 0.32) {
          py = surf;
          vx = 0; vy = 0; vz = 0;
          settled[i] = 1;
          this.settleTimer[i] = 1.8 + rand[i] * 3.4;
        } else {
          py = surf;
          vy = -vy * 0.22;
        }
      }

      // overall containment in the lower half too
      if (py < -1.95) { this.spawn(i, false, Math.random); continue; }

      pos[i3] = px; pos[i3 + 1] = py; pos[i3 + 2] = pz;
      vel[i3] = vx; vel[i3 + 1] = vy; vel[i3 + 2] = vz;

      // twinkle
      const tw = 0.86 + 0.14 * Math.sin(timeScale * 3.0 + ph * 7.0);
      alpha[i] = baseAlpha[i] * tw;
    }

    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.mat.uniforms.uTime.value = sim.time;
  }

  setViewport(heightCss) {
    this.mat.uniforms.uScale.value = heightCss * 0.5 * camera.projectionMatrix.elements[5];
    this.mat.uniforms.uPix.value = renderer.getPixelRatio();
  }
}

let snowField = null;
function buildSnow() {
  snowField = new SnowField(1700);
  snowField.setViewport(window.innerHeight);
  world.interior.add(snowField.points);
  world.snow = snowField;
}

/* ═══════════════════════════ chimney smoke ═══════════════════════════ */
class SmokeSystem {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'smoke';
    this.puffs = [];
    this.timers = [];
    this.material = new THREE.SpriteMaterial({
      map: TEX.smoke, color: 0xdfe8fb, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false,
    });
    for (let i = 0; i < 32; i++) {
      const sp = new THREE.Sprite(this.material.clone());
      sp.material.opacity = 0;
      sp.visible = false;
      sp.userData = { life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, s0: 0.1, seed: i * 1.7 };
      this.group.add(sp);
      this.puffs.push(sp);
    }
  }
  update(dt) {
    const t = sim.time;
    // emit a puff from each chimney at a gentle cadence (stops in a gale)
    if (!this._acc) this._acc = 0;
    this._acc += dt;
    const calm = 1 - clamp(sim.agitate * 3, 0, 1);
    if (this._acc > 0.34 && calm > 0.25 && world.houses.length) {
      this._acc = 0;
      for (let h = 0; h < world.houses.length; h++) {
        if (Math.random() > calm * 0.62) continue;
        const house = world.houses[h];
        // find a free puff
        const sp = this.puffs.find((p) => p.userData.life <= 0);
        if (!sp) break;
        house.group.updateMatrix();
        _v1.copy(house.chimneyLocal).applyMatrix4(house.group.matrix);
        sp.position.copy(_v1);
        sp.userData.life = sp.userData.maxLife = 1.6 + Math.random() * 0.8;
        sp.userData.vx = 0.07 + Math.random() * 0.05;
        sp.userData.vy = 0.2 + Math.random() * 0.06;
        sp.userData.vz = -0.02 + Math.random() * 0.04;
        sp.userData.s0 = 0.075 + Math.random() * 0.03;
        sp.visible = true;
      }
    }
    for (const sp of this.puffs) {
      const u = sp.userData;
      if (u.life <= 0) { sp.visible = false; continue; }
      u.life -= dt;
      const age = 1 - u.life / u.maxLife;
      sp.position.x += (u.vx + Math.sin(t * 1.3 + u.seed) * 0.03) * dt;
      sp.position.y += u.vy * dt;
      sp.position.z += u.vz * dt;
      const sc = u.s0 + age * 0.22;
      sp.scale.set(sc * 1.1, sc, 1);
      sp.material.opacity = Math.sin(Math.PI * Math.min(1, age * 1.05)) * 0.42 * calm;
      sp.material.rotation += dt * 0.25;
      if (u.life <= 0) sp.visible = false;
    }
  }
}
let smokeSystem = null;
function buildSmoke() {
  smokeSystem = new SmokeSystem();
  world.interior.add(smokeSystem.group);
}

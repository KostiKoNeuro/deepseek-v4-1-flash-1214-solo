// ============================================================================
// FX — particles, shockwaves, tracers, skid marks, screen flashes & shake
// ============================================================================
import * as THREE from 'three';
import { dotTexture, glowTexture, clamp, lerp } from './utils.js';

const PARTICLE_VERT = /* glsl */`
attribute float size;
attribute float alpha;
attribute vec3 pcolor;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = pcolor; vAlpha = alpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * (340.0 / max(0.15, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;
const PARTICLE_FRAG = /* glsl */`
uniform sampler2D map;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 t = texture2D(map, gl_PointCoord);
  if (t.a < 0.012) discard;
  gl_FragColor = vec4(vColor, t.a * vAlpha);
}`;

class ParticlePool {
  constructor(scene, max, blending) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: dotTexture() } },
      vertexShader: PARTICLE_VERT, fragmentShader: PARTICLE_FRAG,
      transparent: true, depthWrite: false, blending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 6;
    scene.add(this.points);
    this.list = [];
  }
  spawn(p) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push(p);
  }
  update(dt) {
    const L = this.list;
    let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= (p.grav || 0) * dt;
      const dr = Math.exp(-(p.drag || 0) * dt);
      p.vx *= dr; p.vz *= dr; if (p.grav) p.vy *= 1; // air drag on vertical optional
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < (p.floor ?? -999)) { p.y = p.floor; p.vy = Math.abs(p.vy) * 0.3; p.vx *= 0.7; p.vz *= 0.7; }
      L[w++] = p;
    }
    L.length = w;
    const n = Math.min(w, this.max);
    for (let i = 0; i < n; i++) {
      const p = L[i], t = p.age / p.life;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 3] = p.r; this.col[i * 3 + 1] = p.g; this.col[i * 3 + 2] = p.b;
      this.size[i] = lerp(p.size0, p.size1, t);
      // fade in quickly, fade out
      let a = p.alpha * (1 - t * t);
      if (t < 0.08) a *= t / 0.08;
      this.alpha[i] = a;
    }
    this.geo.setDrawRange(0, n);
    for (const name of ['position', 'pcolor', 'size', 'alpha']) this.geo.attributes[name].needsUpdate = true;
  }
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.sparks = new ParticlePool(scene, 700, THREE.AdditiveBlending);
    this.smokePool = new ParticlePool(scene, 460, THREE.NormalBlending);
    this.rings = [];
    this.tracers = [];
    this.flashes = [];
    this.time = 0;
    this.shake = 0;
    this._tmpColor = new THREE.Color();

    // screen flash element
    this.flashEl = document.getElementById('fx-flash');
    this._flash = 0; this._flashColor = '#ffffff';

    // skid marks (instanced quads, ring buffer)
    this.skidMax = 520;
    const sg = new THREE.PlaneGeometry(0.26, 0.74); sg.rotateX(-Math.PI / 2);
    this.skidMesh = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0x06070a, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), this.skidMax);
    this.skidMesh.frustumCulled = false; this.skidMesh.renderOrder = 1;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.skidMax; i++) this.skidMesh.setMatrixAt(i, zero);
    this.skidIdx = 0; this._skidDummy = new THREE.Object3D();
    scene.add(this.skidMesh);
    // emp pillar geometry/material template
    this.ringGeo = new THREE.RingGeometry(0.86, 1.0, 72);
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  // ------------------------------------------------------------- particles
  _toRGB(hex) {
    this._tmpColor.set(hex);
    return [this._tmpColor.r, this._tmpColor.g, this._tmpColor.b];
  }
  spark(x, y, z, vx, vy, vz, { life = 0.5, size = 0.26, size1 = 0.05, color = 0xffc24b, alpha = 1, grav = 14, drag = 0.6, floor = 0.08 } = {}) {
    const [r, g, b] = this._toRGB(color);
    this.sparks.spawn({ x, y, z, vx, vy, vz, age: 0, life, size0: size, size1, r, g, b, alpha, grav, drag, floor });
  }
  smoke(x, y, z, vx, vy, vz, { life = 1.4, size = 0.7, size1 = 2.6, color = 0x9aa0aa, alpha = 0.45, drag = 0.8, grav = -0.6, floor = -99 } = {}) {
    const [r, g, b] = this._toRGB(color);
    this.smokePool.spawn({ x, y, z, vx, vy, vz, age: 0, life, size0: size, size1, r, g, b, alpha, drag, grav, floor });
  }

  sparkBurst(pos, { count = 14, speed = 8, color = 0xffc24b, life = 0.45, size = 0.28, up = 0.55, y = 0.5 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.35 + Math.random() * 0.8);
      this.spark(pos.x + (Math.random() - 0.5) * 0.5, y + Math.random() * 0.3, pos.z + (Math.random() - 0.5) * 0.5,
        Math.cos(a) * s, up * speed * (0.4 + Math.random()) + Math.random() * 2.5, Math.sin(a) * s,
        { life: life * (0.6 + Math.random() * 0.8), size: size * (0.7 + Math.random() * 0.7), color: Math.random() < 0.3 ? 0xffffff : color });
    }
  }

  tireSmoke(x, z, strength = 1, color = 0xcfd3da) {
    this.smoke(x + (Math.random() - 0.5) * 0.4, 0.25 + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.4,
      (Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 1.0, (Math.random() - 0.5) * 1.4,
      { life: 0.8 + Math.random() * 0.5, size: 0.55 * strength, size1: 2.2 * strength, color, alpha: 0.28 + 0.16 * Math.random(), drag: 1.1 });
  }
  dust(x, z, color = 0xd9c08e) {
    this.smoke(x + (Math.random() - 0.5) * 0.6, 0.25, z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6,
      { life: 0.9, size: 0.5, size1: 2.0, color, alpha: 0.3, drag: 1.4 });
  }
  waterSplash(x, z) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5;
      this.spark(x, 0.2, z, Math.cos(a) * s, 3 + Math.random() * 5, Math.sin(a) * s, { life: 0.8, size: 0.35, color: 0xbfe9ff, grav: 16, floor: -0.3 });
    }
    for (let i = 0; i < 6; i++) this.smoke(x + (Math.random() - 0.5) * 2, 0.1, z + (Math.random() - 0.5) * 2, 0, 1.2, 0, { life: 1.0, size: 0.8, size1: 3.0, color: 0xe8f7ff, alpha: 0.35 });
  }

  // ------------------------------------------------------------- rings / pulses
  addRing(x, y, z, { r0 = 1, r1 = 10, life = 0.6, delay = 0, color = 0x27e6ff, opacity = 0.9, thickness = 1 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(x, y, z); mesh.scale.setScalar(r0);
    mesh.renderOrder = 5; mesh.visible = false;
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, age: -delay, life, r0, r1, opacity, thickness, delay });
  }
  addPillar(x, z, { radius = 2, height = 14, life = 0.5, color = 0x27e6ff, delay = 0 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.75, radius, height, 24, 1, true), mat);
    mesh.position.set(x, height / 2, z); mesh.visible = false; mesh.renderOrder = 5;
    this.scene.add(mesh);
    this.rings.push({ mesh, mat, age: -delay, life, r0: 1, r1: 1, opacity: 0.55, pillar: true, height });
  }
  empPulse(pos, radius = 32) {
    const x = pos.x, z = pos.z;
    this.addRing(x, 0.09, z, { r0: 1.5, r1: radius * 1.05, life: 0.62, color: 0x27e6ff, opacity: 0.95 });
    this.addRing(x, 0.1, z, { r0: 0.6, r1: radius * 0.72, life: 0.45, delay: 0.07, color: 0xbffaff, opacity: 0.8 });
    this.addRing(x, 0.11, z, { r0: 1.0, r1: radius * 0.5, life: 0.42, delay: 0.13, color: 0xff3f90, opacity: 0.55 });
    this.addPillar(x, z, { radius: 2.6, height: 26, life: 0.45, color: 0x27e6ff });
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, rr = Math.random() * radius * 0.85, s = 4 + Math.random() * 9;
      this.spark(x + Math.cos(a) * rr, 0.25 + Math.random() * 0.8, z + Math.sin(a) * rr, Math.cos(a) * s * 0.3, 1 + Math.random() * 8, Math.sin(a) * s * 0.3,
        { life: 0.5 + Math.random() * 0.5, size: 0.3, color: Math.random() < 0.5 ? 0x27e6ff : 0xd6fdff, grav: 8 });
    }
    this.flashScreen(0.34, '#8ff3ff');
  }
  explosion(pos, scale = 1) {
    const x = pos.x, z = pos.z, y = 0.9;
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2, s = (3 + Math.random() * 11) * scale;
      this.smoke(x + (Math.random() - 0.5) * 1.5, y + Math.random(), z + (Math.random() - 0.5) * 1.5, Math.cos(a) * s * 0.5, 2 + Math.random() * 5, Math.sin(a) * s * 0.5,
        { life: 1.4 + Math.random() * 1.3, size: 1.6 * scale, size1: 6.5 * scale, color: Math.random() < 0.4 ? 0x2c2c30 : 0x6d6a68, alpha: 0.62, drag: 1.6 });
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 6;
      this.smoke(x, y + 0.5, z, Math.cos(a) * s * 0.5, 3 + Math.random() * 3, Math.sin(a) * s * 0.5, { life: 0.45, size: 2.4 * scale, size1: 4.4 * scale, color: Math.random() < 0.5 ? 0xffb03a : 0xff6a2a, alpha: 0.85, drag: 2 });
    }
    this.sparkBurst(pos, { count: 48, speed: 17 * scale, color: 0xffb03a, life: 0.85, size: 0.38, y: 1.0 });
    this.addRing(x, 0.12, z, { r0: 1, r1: 13 * scale, life: 0.5, color: 0xffb03a, opacity: 0.85 });
    this.addRing(x, 0.13, z, { r0: 0.6, r1: 8 * scale, life: 0.4, delay: 0.07, color: 0xfff0c0, opacity: 0.7 });
    this.flashScreen(0.28 * scale, '#ffd9a0');
    this.addShake(0.85 * scale);
  }
  sparksAt(pos, count = 10, color = 0xffc24b) { this.sparkBurst(pos, { count, speed: 9, color, life: 0.45 }); }

  tracer(from, to, color = 0xffe6a0) {
    const fx = from.x, fy = from.y ?? 1.0, fz = from.z, tx = to.x, ty = to.y ?? 1.0, tz = to.z;
    const dx = tx - fx, dy = ty - fy, dz = tz - fz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.5) return;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 4), mat);
    // cylinder along +Y; orient to direction
    mesh.position.set((fx + tx) / 2, (fy + ty) / 2, (fz + tz) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    mesh.renderOrder = 5; this.scene.add(mesh);
    this.tracers.push({ mesh, mat, age: 0, life: 0.09 });
  }

  flashScreen(strength, color = '#ffffff') {
    this._flash = Math.max(this._flash, strength);
    this._flashColor = color;
    if (this.flashEl) { this.flashEl.style.background = color; this.flashEl.style.opacity = String(clamp(this._flash, 0, 1)); }
  }
  addShake(amount) { this.shake = Math.min(1.5, this.shake + amount); }

  addSkid(x, z, y, yaw, strength = 1) {
    const d = this._skidDummy;
    d.position.set(x, y, z); d.rotation.set(0, yaw, 0); d.scale.set(1, 1, 0.85 + 0.3 * strength);
    d.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidIdx, d.matrix);
    this.skidIdx = (this.skidIdx + 1) % this.skidMax;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    this.time += dt;
    this.sparks.update(dt);
    this.smokePool.update(dt);
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age < 0) continue;
      if (r.age >= r.life) {
        this.scene.remove(r.mesh); r.mat.dispose(); if (r.pillar) r.mesh.geometry.dispose();
        this.rings.splice(i, 1); continue;
      }
      const t = r.age / r.life;
      r.mesh.visible = true;
      if (r.pillar) {
        const s = 0.6 + t * 1.6;
        r.mesh.scale.set(s, 0.5 + (1 - t) * 0.8, s);
        r.mat.opacity = r.opacity * (1 - t) * (1 - t);
      } else {
        const rad = lerp(r.r0, r.r1, 1 - Math.pow(1 - t, 2.2));
        r.mesh.scale.set(rad, 1, rad);
        r.mat.opacity = r.opacity * (1 - t) * (1 - t * 0.5);
      }
    }
    // tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.age += dt;
      if (t.age >= t.life) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mat.dispose(); this.tracers.splice(i, 1); }
      else t.mat.opacity = 0.9 * (1 - t.age / t.life);
    }
    // screen flash
    if (this._flash > 0.001) {
      this._flash = Math.max(0, this._flash - dt * 2.6);
      if (this.flashEl) this.flashEl.style.opacity = String(clamp(this._flash, 0, 1));
    }
    // camera shake decay
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.2);
  }

  getShakeOffset() {
    if (this.shake <= 0) return { x: 0, y: 0 };
    const t = this.time * 62;
    return { x: Math.sin(t * 1.1) * this.shake * 0.22, y: Math.cos(t * 1.37) * this.shake * 0.16 };
  }
}

// ============================================================================
// MIRAGE BAY — sky, sun, sea, lights and day→night transition
// ============================================================================
import * as THREE from 'three';
import { WATER_Y } from './config.js';
import { clamp, lerp, damp } from './utils.js';

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const SKY_FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith, uHorizon, uGround, uSunCol, uSunDir;
uniform vec3 uCloudDayA, uCloudDayB, uCloudNightA, uCloudNightB;
uniform float uNight, uTime;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.04 + vec2(13.1, 7.7); a *= 0.5; }
  return v;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float t = pow(clamp(h, 0.0, 1.0), 0.5);
  vec3 sky = mix(uHorizon, uZenith, t);
  sky = mix(sky, uGround, smoothstep(0.0, -0.18, h));
  vec3 sd3 = normalize(uSunDir);
  float sd = max(dot(d, sd3), 0.0);
  float sunPhase = smoothstep(-0.10, 0.05, sd3.y) * (1.0 - smoothstep(0.5, 0.88, uNight));
  // sun disc + glow
  vec3 sun = uSunCol * (pow(sd, 2200.0) * 14.0 + pow(sd, 120.0) * 0.9 + pow(sd, 10.0) * 0.32) * sunPhase;
  sky += sun;
  // warm horizon band toward the sun
  vec2 dh = normalize(d.xz + vec2(1e-5));
  vec2 sh = normalize(sd3.xz + vec2(1e-5));
  float band = exp(-abs(h) * 8.5) * pow(max(dot(dh, sh), 0.0), 3.0);
  sky += uSunCol * band * 0.42 * sunPhase;
  // stylised clouds
  if (h > 0.005) {
    vec2 uv = d.xz / (h + 0.2) * 1.15;
    float c = fbm(uv * 0.85 + vec2(uTime * 0.007, 0.0));
    float c2 = fbm(uv * 2.1 + vec2(-uTime * 0.012, 3.1));
    float cloud = smoothstep(0.55, 0.82, c * 0.74 + c2 * 0.34);
    cloud *= smoothstep(0.006, 0.12, h) * (1.0 - smoothstep(0.45, 0.95, h) * 0.65);
    vec3 cd = mix(uCloudDayA, uCloudDayB, smoothstep(0.0, 0.42, h));
    vec3 cn = mix(uCloudNightA, uCloudNightB, smoothstep(0.0, 0.4, h));
    vec3 cc = mix(cd, cn, uNight);
    cc += uSunCol * pow(sd, 5.0) * 0.5 * (1.0 - uNight);
    sky = mix(sky, cc, cloud * 0.78);
  }
  // stars
  if (uNight > 0.01 && h > 0.01) {
    vec2 suv = d.xz / (h + 0.5) * 128.0;
    vec2 cell = floor(suv); vec2 f = fract(suv) - 0.5;
    float rnd = hash(cell);
    float star = step(0.987, rnd) * smoothstep(0.3, 0.02, length(f)) * (0.55 + 0.45 * sin(uTime * 2.2 + rnd * 90.0));
    star *= smoothstep(0.02, 0.22, h) * uNight;
    sky += vec3(0.85, 0.92, 1.0) * star * 1.15;
    // faint milky band
    float bandN = fbm(d.xz * 3.0 + d.y * 2.0) * smoothstep(0.1, 0.5, h);
    sky += vec3(0.16, 0.14, 0.38) * bandN * 0.35 * uNight;
  }
  gl_FragColor = vec4(sky, 1.0);
}`;

const WATER_VERT = /* glsl */`
varying vec3 vWorld;
uniform float uTime;
void main() {
  vec3 p = position;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  wp.y += sin(wp.x * 0.045 + uTime * 0.8) * 0.10 + sin(wp.z * 0.06 - uTime * 0.6) * 0.08;
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATER_FRAG = /* glsl */`
precision highp float;
varying vec3 vWorld;
uniform float uTime, uNight;
uniform vec3 uDeepDay, uShallowDay, uDeepNight, uShallowNight, uSunDir, uSunCol, uFogCol, uSkyCol;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float heightField(vec2 p) {
  float t = uTime;
  float h = 0.0;
  h += sin(p.x * 0.11 + t * 0.9 + sin(p.y * 0.07 + t * 0.4) * 1.8) * 0.5;
  h += sin(p.y * 0.16 - t * 1.15 + sin(p.x * 0.09 - t * 0.3) * 1.4) * 0.32;
  h += noise(p * 0.28 + vec2(t * 0.35, -t * 0.22)) * 0.75;
  h += noise(p * 0.85 + vec2(-t * 0.5, t * 0.4)) * 0.28;
  return h;
}
void main() {
  vec2 p = vWorld.xz;
  float e = 0.9;
  float h0 = heightField(p);
  float hx = heightField(p + vec2(e, 0.0));
  float hz = heightField(p + vec2(0.0, e));
  vec3 n = normalize(vec3((h0 - hx) * 1.15, 1.0, (h0 - hz) * 1.15));
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
  vec3 deep = mix(uDeepDay, uDeepNight, uNight);
  vec3 shallow = mix(uShallowDay, uShallowNight, uNight);
  float mixv = clamp((h0 + 0.6) * 0.36 + fres * 0.55, 0.0, 1.0);
  vec3 col = mix(deep, shallow, mixv);
  col = mix(col, uSkyCol, fres * 0.42);
  // sun / moon glitter path
  vec3 refl = reflect(-viewDir, n);
  vec3 sd = normalize(uSunDir);
  float spec = pow(max(dot(refl, sd), 0.0), 180.0) * 3.2 + pow(max(dot(refl, sd), 0.0), 16.0) * 0.32;
  float sparkle = step(0.82, noise(p * 1.7 + vec2(uTime * 0.5, 0.0))) * pow(max(dot(refl, sd), 0.0), 6.0) * 1.4;
  col += uSunCol * (spec + sparkle) * mix(1.0, 0.55, uNight) * smoothstep(-0.1, 0.1, sd.y);
  // foam crests
  float crest = smoothstep(0.82, 0.98, h0) * 0.16;
  col += vec3(0.9, 0.97, 1.0) * crest * mix(1.0, 0.35, uNight);
  // distance fog
  float dist = length(vWorld.xz - cameraPosition.xz);
  float fogF = smoothstep(220.0, 1100.0, dist);
  col = mix(col, uFogCol, fogF);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.night = 0;
    this.targetNight = 0;
    this.speed = 0.4;
    this.time = 0;

    // Palette endpoints (linear via THREE.Color)
    this.col = {
      zenithDay: new THREE.Color('#2a74e0'), zenithNight: new THREE.Color('#040716'),
      horizonDay: new THREE.Color('#ffc58f'), horizonNight: new THREE.Color('#2a1a58'),
      groundDay: new THREE.Color('#f2ae84'), groundNight: new THREE.Color('#0d1230'),
      sunDay: new THREE.Color('#ffe2b0'), moon: new THREE.Color('#8fa8ff'),
      fogDay: new THREE.Color('#f7cba4'), fogNight: new THREE.Color('#141338'),
      hemiSkyDay: new THREE.Color('#9cc4ff'), hemiSkyNight: new THREE.Color('#3d4f9c'),
      hemiGroundDay: new THREE.Color('#ffb47c'), hemiGroundNight: new THREE.Color('#1b1838'),
    };
    this.sunDirDay = new THREE.Vector3(-0.52, 0.34, 0.58).normalize();
    this.sunDirNight = new THREE.Vector3(0.38, 0.82, -0.32).normalize();
    this.sunDir = this.sunDirDay.clone();
    this.sunCol = new THREE.Color();
    this.zenith = new THREE.Color();
    this.horizon = new THREE.Color();
    this.ground = new THREE.Color();
    this.fogCol = new THREE.Color();
    this.skyColForWater = new THREE.Color();

    // Sky dome
    this.skyUniforms = {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uSunCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() },
      uCloudDayA: { value: new THREE.Color('#fff1df') }, uCloudDayB: { value: new THREE.Color('#ff9d7e') },
      uCloudNightA: { value: new THREE.Color('#1a1638') }, uCloudNightB: { value: new THREE.Color('#3a2652') },
      uNight: { value: 0 }, uTime: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({ uniforms: this.skyUniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 36, 20), skyMat);
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    scene.add(this.sky);

    // Water
    this.waterUniforms = {
      uTime: { value: 0 }, uNight: { value: 0 },
      uDeepDay: { value: new THREE.Color('#0c4f86') }, uShallowDay: { value: new THREE.Color('#22b3c9') },
      uDeepNight: { value: new THREE.Color('#040d28') }, uShallowNight: { value: new THREE.Color('#103a72') },
      uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() },
      uFogCol: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() },
    };
    const waterMat = new THREE.ShaderMaterial({ uniforms: this.waterUniforms, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG });
    const wg = new THREE.PlaneGeometry(3600, 3600, 110, 110);
    wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, waterMat);
    this.water.position.set(0, WATER_Y, 0);
    this.water.frustumCulled = false;
    scene.add(this.water);
    // Deep backing plane so no sky shows through gaps at shoreline
    const back = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshBasicMaterial({ color: 0x0b4a7a }));
    back.rotation.x = -Math.PI / 2; back.position.y = WATER_Y - 1.2; scene.add(back);
    this.waterBack = back;

    // Lights
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.9);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 10; sc.far = 420;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    scene.add(this.sun);
    scene.add(this.sun.target);
    this.fill = new THREE.DirectionalLight(0xff9a6a, 0.35);
    scene.add(this.fill);
    this.focus = new THREE.Vector3(0, 0, 0);

    scene.fog = new THREE.Fog(0xf1b78f, 150, 720);

    this._apply(0);
  }

  setNight(n, instant = false) {
    this.targetNight = clamp(n, 0, 1);
    if (instant) { this.night = this.targetNight; this._apply(this.night); }
  }
  setNightSpeed(s) { this.speed = s; }

  _apply(n) {
    const c = this.col;
    this.zenith.copy(c.zenithDay).lerp(c.zenithNight, n);
    this.horizon.copy(c.horizonDay).lerp(c.horizonNight, n);
    // sunset dips through warm orange before going dark? keep simple blend
    this.ground.copy(c.groundDay).lerp(c.groundNight, n);
    this.fogCol.copy(c.fogDay).lerp(c.fogNight, n);
    // Sun/moon light direction and colour
    this.sunDir.copy(this.sunDirDay).lerp(this.sunDirNight, n).normalize();
    const d = this.sunDir;
    const sunCol = this.sunCol.copy(c.sunDay).lerp(c.moon, n);
    // Light intensity: sun sets, then cool moon rises
    const dayI = 3.25 * (1 - n * 0.8);
    const nightI = 0.86 * n;
    const intensity = lerp(dayI, nightI, Math.pow(n, 0.8));
    this.sun.color.copy(sunCol);
    this.sun.intensity = intensity;
    this.hemi.color.copy(c.hemiSkyDay).lerp(c.hemiSkyNight, n);
    this.hemi.groundColor.copy(c.hemiGroundDay).lerp(c.hemiGroundNight, n);
    this.hemi.intensity = lerp(1.3, 0.8, n);
    this.fill.color.copy(c.sunDay).lerp(new THREE.Color('#5a6bd0'), n);
    this.fill.intensity = lerp(0.55, 0.18, n);
    this.scene.fog.color.copy(this.fogCol);
    this.scene.fog.near = lerp(150, 120, n);
    this.scene.fog.far = lerp(760, 620, n);

    // uniforms
    const su = this.skyUniforms;
    su.uZenith.value.copy(this.zenith); su.uHorizon.value.copy(this.horizon); su.uGround.value.copy(this.ground);
    su.uSunCol.value.copy(sunCol); su.uSunDir.value.copy(d); su.uNight.value = n;
    const wu = this.waterUniforms;
    wu.uNight.value = n; wu.uSunDir.value.copy(d); wu.uSunCol.value.copy(sunCol); wu.uFogCol.value.copy(this.fogCol);
    wu.uSkyCol.value.copy(this.horizon).lerp(this.zenith, 0.35);
    this.waterBack.material.color.set(n > 0.5 ? 0x071a3d : 0x0d4a78);
    this.skyColForWater.copy(this.fogCol);
  }

  update(dt, time, camera, focus) {
    if (focus) this.focus.copy(focus);
    if (Math.abs(this.night - this.targetNight) > 0.0005) {
      const dir = Math.sign(this.targetNight - this.night);
      this.night = clamp(this.night + dir * this.speed * dt, 0, 1);
      if ((dir > 0 && this.night > this.targetNight) || (dir < 0 && this.night < this.targetNight)) this.night = this.targetNight;
      this._apply(this.night);
    }
    this.time = time;
    this.skyUniforms.uTime.value = time;
    this.waterUniforms.uTime.value = time;
    // sky & water follow camera
    if (camera) {
      this.sky.position.copy(camera.position);
      this.water.position.x = 0; this.water.position.z = 0;
    }
    // shadow camera follows focus
    const f = this.focus;
    this.sun.position.set(f.x + this.sunDir.x * 170, this.sunDir.y * 170, f.z + this.sunDir.z * 170);
    this.sun.target.position.set(f.x, 0, f.z);
    this.sun.target.updateMatrixWorld();
    this.fill.position.set(f.x - 60, 50, f.z - 30);
    this.fill.target.position.set(f.x, 0, f.z); this.fill.target.updateMatrixWorld();
  }
}

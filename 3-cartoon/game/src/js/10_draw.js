/* ==========================================================================
   Drawing primitives & particle-style effects. All deterministic in t.
   ========================================================================== */

function rr(x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function ellipseShadow(x, y, rx, ry, alpha = 0.38, color = '6,12,36') {
  if (rx <= 0 || ry <= 0 || alpha <= 0.003) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(0.55, `rgba(${color},${alpha * 0.72})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
  ctx.restore();
}

function softGlow(x, y, r, rgb, alpha = 1) {
  if (alpha <= 0.003 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

function drawStar4(x, y, r, rot = 0, color = '#fff3c0', alpha = 1, blend = false, inner = 0.24) {
  if (alpha <= 0.008 || r <= 0.05) return;
  ctx.save();
  if (blend) ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, rr2 = (i & 1) ? r * inner : r;
    const px = Math.cos(a) * rr2, py = Math.sin(a) * rr2;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawHeart(x, y, s, rot = 0, color = '#ff6f7f', alpha = 1) {
  if (alpha <= 0.008) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= alpha;
  ctx.translate(0, -s * 0.15);
  ctx.beginPath();
  ctx.moveTo(0, s);
  ctx.bezierCurveTo(-s * 1.55, -s * 0.02, -s * 1.02, -s * 1.12, 0, -s * 0.42);
  ctx.bezierCurveTo(s * 1.02, -s * 1.12, s * 1.55, -s * 0.02, 0, s);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s * 0.8, s);
  g.addColorStop(0, '#ff9aa6'); g.addColorStop(0.45, color); g.addColorStop(1, '#e23f58');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,225,.55)'; ctx.lineWidth = Math.max(1, s * 0.09); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath(); ctx.ellipse(-s * 0.42, -s * 0.42, s * 0.2, s * 0.12, -0.6, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawDroplet(x, y, s, alpha = 1, tint = 0) {
  if (alpha <= 0.008) return;
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.65);
  ctx.bezierCurveTo(s * 0.28, -s * 0.9, s * 0.86, -s * 0.1, s * 0.78, s * 0.45);
  ctx.bezierCurveTo(s * 0.7, s * 1.02, -s * 0.7, s * 1.02, -s * 0.78, s * 0.45);
  ctx.bezierCurveTo(-s * 0.86, -s * 0.1, -s * 0.28, -s * 0.9, 0, -s * 1.65);
  ctx.closePath();
  const g = ctx.createLinearGradient(-s * 0.7, -s, s * 0.7, s);
  if (tint > 0.5) { g.addColorStop(0, '#f2fbff'); g.addColorStop(0.5, '#a9dcfb'); g.addColorStop(1, '#5fa8e6'); }
  else { g.addColorStop(0, '#f6fcff'); g.addColorStop(0.5, '#b6e3fb'); g.addColorStop(1, '#74b9ea'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(50,110,170,.38)'; ctx.lineWidth = Math.max(0.8, s * 0.13); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.ellipse(-s * 0.24, s * 0.05, s * 0.16, s * 0.3, 0.35, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawSnowflake(x, y, r, alpha = 1, color = '242,250,255', rot = 0, lw = 1.5, blend = false) {
  if (alpha <= 0.008 || r <= 0.2) return;
  ctx.save();
  if (blend) ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.strokeStyle = `rgb(${color})`; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let k = 0; k < 6; k++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.58); ctx.lineTo(r * 0.26, -r * 0.82);
    ctx.moveTo(0, -r * 0.58); ctx.lineTo(-r * 0.26, -r * 0.82);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRipple(x, y, rx, ry, p, alpha = 0.55, color = '226,246,255', lw = 2) {
  if (p <= 0 || p >= 1) return;
  ctx.save();
  ctx.globalAlpha *= alpha * (1 - p) * smooth(clamp(p * 8));
  ctx.strokeStyle = `rgb(${color})`; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.ellipse(x, y, rx * (0.25 + 0.75 * eOut(p)), ry * (0.25 + 0.75 * eOut(p)), 0, 0, TAU); ctx.stroke();
  ctx.restore();
}

/* soft stylised puddle on snow/sand, used for growing drips */
function drawWaterPuddle(x, y, rx, ry, alpha = 0.7, t = 0) {
  if (rx <= 1 || alpha <= 0.004) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(-0.15, -0.2, 0.05, 0, 0, 1);
  g.addColorStop(0, `rgba(232,249,255,${0.88 * alpha})`);
  g.addColorStop(0.55, `rgba(122,198,244,${0.78 * alpha})`);
  g.addColorStop(0.9, `rgba(58,136,212,${0.6 * alpha})`);
  g.addColorStop(1, 'rgba(50,125,200,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(255,250,235,${0.42 * alpha})`; ctx.lineWidth = 0.045;
  ctx.beginPath(); ctx.ellipse(-0.15, -0.22, 0.55, 0.42, -0.15, Math.PI * 1.05, Math.PI * 1.8); ctx.stroke();
  ctx.strokeStyle = `rgba(40,100,170,${0.25 * alpha})`; ctx.lineWidth = 0.035;
  ctx.beginPath(); ctx.ellipse(0.05, 0.08, 0.8, 0.62, 0, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  ctx.restore();
  /* glints */
  const g1 = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.6 + 0.8));
  drawStar4(x - rx * 0.25, y - ry * 0.12, Math.max(2, rx * 0.085) * g1, t * 0.6, '#fff8e4', alpha * 0.8, true);
  drawStar4(x + rx * 0.32, y + ry * 0.08, Math.max(1.5, rx * 0.05) * (1.2 - g1), -t * 0.4, '#ffffff', alpha * 0.65, true);
}

function drawPoof(t, t0, x, y, size, n = 9, seed = 1, color = '240,247,255', dur = 0.62) {
  const dt = t - t0;
  if (dt < 0 || dt > dur) return;
  const p = dt / dur;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const a = rnd(seed + 0.3, i) * TAU, d = size * (0.25 + 0.85 * rnd(seed + 1.1, i)) * eOut(p);
    const r = size * (0.2 + 0.28 * rnd(seed + 2.4, i)) * (0.55 + 0.6 * p);
    const px = x + Math.cos(a) * d * 1.25, py = y + Math.sin(a) * d * 0.72 - size * 0.12 * p;
    const al = (1 - p) * (0.82 - 0.35 * rnd(seed + 3.7, i));
    const g = ctx.createRadialGradient(px - r * 0.2, py - r * 0.25, r * 0.1, px, py, r);
    g.addColorStop(0, `rgba(${color},${al})`);
    g.addColorStop(0.65, `rgba(${color},${al * 0.62})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawSparkBurst(t, t0, x, y, n, rMax, colors, dur = 0.85, seed = 1, gravity = 0, blend = true) {
  const dt = t - t0;
  if (dt < 0 || dt > dur) return;
  const p = dt / dur;
  ctx.save();
  if (blend) ctx.globalCompositeOperation = 'lighter';
  const flash = clamp(1 - dt / 0.22);
  if (flash > 0) softGlow(x, y, rMax * 0.55, '255,236,180', 0.55 * flash);
  for (let i = 0; i < n; i++) {
    const a = rnd(seed + 0.7, i) * TAU + 0.4 * (rnd(seed + 1.3, i) - 0.5);
    const d = rMax * (0.25 + 0.75 * rnd(seed + 2.1, i)) * eOut(p);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d + gravity * dt * dt * 22;
    const tw = 0.55 + 0.45 * Math.sin(dt * 26 + i * 2.1);
    const size = (2.5 + 6 * rnd(seed + 3.3, i)) * (1 - 0.55 * p) * (0.75 + 0.25 * tw);
    const col = colors[i % colors.length];
    drawStar4(px, py, size, a + dt * 2.2, col, (1 - p) * (0.55 + 0.45 * tw), true);
  }
  ctx.restore();
}

/* gently falling ambient snow in screen space */
function drawSnowfall(t, o = {}) {
  const t0 = o.t0 ?? -100;
  if (t < t0) return;
  const count = o.count ?? 70, seed = o.seed ?? 1;
  const top = o.top ?? -30, bot = o.bottom ?? H + 30, span = bot - top;
  const vmin = o.vmin ?? 34, vmax = o.vmax ?? 88;
  const smin = o.smin ?? 1.2, smax = o.smax ?? 3.3;
  const alphaMul = (o.alpha ?? 1) * smooth(clamp((t - t0) / (o.fadeIn ?? 0.8)));
  if (alphaMul <= 0.004) return;
  const wind = o.wind ?? -14, sway = o.sway ?? 12;
  const col = o.color ?? '234,244,255';
  ctx.save();
  if (o.blend) ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const r1 = rnd(seed, i), r2 = rnd(seed + 1.7, i), r3 = rnd(seed + 3.3, i), r4 = rnd(seed + 5.1, i), r5 = rnd(seed + 6.9, i);
    const v = lerp(vmin, vmax, r2);
    const range = span + 40;
    let yy = ((r1 * range + (t - t0) * v) % range + range) % range + top;
    if (yy > H + 12 || yy < top - 4) continue;
    let xx = lerp(-20, W + 20, r3) + wind * (t - t0) * (0.5 + r4 * 0.8) + Math.sin((t - t0) * (0.5 + r4) + r5 * TAU) * sway;
    xx = ((xx + 60) % (W + 120) + W + 120) % (W + 120) - 60;
    const size = lerp(smin, smax, r4 * r4) * (0.85 + 0.25 * r5);
    const edge = smooth(clamp((yy - top) / 50)) * (1 - smooth(clamp((yy - (H - 70)) / 80)));
    const a = alphaMul * (0.38 + 0.54 * r5) * edge;
    if (a <= 0.01) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = `rgb(${col})`;
    if (size > 2.4) {
      const g = ctx.createRadialGradient(xx, yy, 0, xx, yy, size * 2.6);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.4, `rgba(${col},${a * 0.55})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(xx, yy, size * 2.6, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(xx, yy, size, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

/* big soft out-of-focus flakes close to camera */
function drawBokehSnow(t, count = 10, alpha = 0.22, seed = 5) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const r1 = rnd(seed, i), r2 = rnd(seed + 1.9, i), r3 = rnd(seed + 3.7, i);
    const v = 30 + 34 * r3, r = 8 + 13 * r2;
    let yy = ((r1 * (H + 160) + t * v) % (H + 160)) - 60;
    let xx = ((r2 * (W + 200) + Math.sin(t * 0.5 + r1 * 6) * 26 - t * 11) % (W + 200) + W + 200) % (W + 200) - 100;
    const g = ctx.createRadialGradient(xx, yy, 0, xx, yy, r);
    g.addColorStop(0, `rgba(240,247,255,${alpha})`); g.addColorStop(0.6, `rgba(240,247,255,${alpha * 0.5})`); g.addColorStop(1, 'rgba(240,247,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(xx, yy, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* snow shaken out of the cloud: a dense first wave under the cloud plus a
   steady trickle, fanning out and drifting left over the whole square */
function drawEmitSnow(t, t0, cx, cy, n = 230, alphaMul = 1) {
  if (t < t0) return;
  const tm = t - t0;
  const cycle = 2.9;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const a1 = rnd(41, i), a2 = rnd(43, i), a3 = rnd(47, i), a4 = rnd(53, i), a5 = rnd(59, i), a6 = rnd(61, i), a7 = rnd(67, i);
    const delay = a1 * 0.42 + a6 * a6 * 0.8;
    let age = tm - delay;
    if (age < 0) continue;
    const cyc = Math.floor(age / cycle);
    age -= cyc * cycle;
    const sd = cyc * 19.7 + i * 3.17;
    const b1 = rnd(71, sd), b2 = rnd(73, sd), b3 = rnd(79, sd), b4 = rnd(83, sd);
    const spread = a2 * 2 - 1;
    const startX = cx + spread * (66 + 112 * a5);
    const startY = cy + 14 + (a3 - 0.5) * 40;
    const vx = spread * 74 + (a4 * 2 - 1) * 36 - 20;
    const vy = 96 + b2 * 112;
    const x = startX + vx * age + Math.sin(age * 2.2 + b1 * TAU) * (10 + 13 * a4);
    const y = startY + vy * age + 12 * age * age;
    if (y > H + 22 || x < -26 || x > W + 26) continue;
    const life = smooth(clamp(age / 0.2)) * (1 - smooth(clamp((age - (cycle - 0.65)) / 0.65)));
    if (life <= 0.01) continue;
    const size = 2.0 + 3.9 * a4 + (a5 > 0.82 ? 2.4 : 0) + cyc * 0.3;
    const al = clamp(life * alphaMul * (0.62 + 0.4 * b3));
    if (a3 > 0.5 && size > 2.4) {
      /* little six-armed crystal with a bright heart */
      drawSnowflake(x, y, size * 2.05, al * 0.95, '246,252,255', age * (0.5 + b4) + i, Math.max(0.9, size * 0.36));
      drawStar4(x, y, size * 1.45, age * 0.7 + i, '#ffffff', al * 0.9, true);
    } else {
      const g = ctx.createRadialGradient(x, y, 0, x, y, size * 2.9);
      g.addColorStop(0, `rgba(252,254,255,${al})`);
      g.addColorStop(0.36, `rgba(236,246,255,${al * 0.82})`);
      g.addColorStop(1, 'rgba(220,238,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, size * 2.9, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

function drawFirework(t, t0, x, y, size, c1, c2, seed = 1, vol = 1) {
  const dt = t - t0;
  if (dt < 0 || dt > 2.05) return;
  const dur = 1.95, p = clamp(dt / dur);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  /* soft bloom on the sky */
  softGlow(x, y, size * (0.7 + 0.8 * p), '255,208,130', 0.34 * (1 - p) * vol);
  /* core flash */
  const fl = clamp(1 - dt / 0.24);
  if (fl > 0) {
    softGlow(x, y, size * 0.62, '255,242,210', 0.9 * fl * vol);
    drawStar4(x, y, size * 0.3 * (0.45 + fl), dt * 2, '#fffbe8', fl * vol, true);
  }
  if (dt > 0.04) {
    const ringFade = smooth(clamp((dt - 0.04) / 0.1));
    const N = 58;
    for (let i = 0; i < N; i++) {
      const a1 = rnd(seed, i), a2 = rnd(seed + 1.3, i), a3 = rnd(seed + 2.7, i);
      const ang = i * TAU / N + (a1 - 0.5) * 0.22;
      const sp = 0.44 + 0.56 * a2;
      const ring = i % 4 === 0 ? 0.56 : 1;
      const pos = u => {
        const d = size * sp * ring * (0.14 + 0.86 * eOut(u));
        return [x + Math.cos(ang) * d, y + Math.sin(ang) * d * 0.92 + 30 * u * u * (0.4 + a3)];
      };
      const [px, py] = pos(p);
      const [qx, qy] = pos(Math.max(0, p - 0.11));
      const fade = Math.pow(1 - p, 0.55) * ringFade;
      const tw = 0.72 + 0.28 * Math.sin(dt * 24 + i * 2.3);
      const col = (i % 2 === 0) ? c1 : c2;
      ctx.globalAlpha = clamp(fade * tw * vol);
      ctx.strokeStyle = col; ctx.lineWidth = (2.2 + 2.5 * a3) * (1 - p * 0.3); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = (i % 2 === 0) ? '#fff6dc' : col;
      ctx.beginPath(); ctx.arc(px, py, (2.3 + 2.7 * a3) * (1 - p * 0.45), 0, TAU); ctx.fill();
      if (i % 4 === 0) drawStar4(px, py, 10 * (1 - p * 0.5), dt * 2.6 + i, '#fff6da', fade * 1.15 * vol, true);
    }
    /* glitter dust drifting outward */
    for (let i = 0; i < 30; i++) {
      const a1 = rnd(seed + 11, i), a2 = rnd(seed + 13, i), a3 = rnd(seed + 17, i);
      const ang = a1 * TAU, d = size * (0.25 + 0.9 * a2) * (0.25 + 0.75 * eOut(p));
      const px = x + Math.cos(ang) * d, py = y + Math.sin(ang) * d * 0.92 + 34 * p * p * (0.3 + a3);
      const tw = 0.5 + 0.5 * Math.sin(dt * 30 + i * 2.1);
      const fade = Math.pow(1 - p, 1.1) * tw * ringFade;
      if (fade > 0.03) drawStar4(px, py, 3.5 + 4.5 * a3, dt * 1.5 + i, i % 3 ? c1 : '#fff6dc', fade * vol, true);
    }
  }
  ctx.restore();
}

function drawSunRays(t, cx, cy, intensity = 0.6, radius = 660) {
  if (intensity <= 0.004) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  softGlow(cx, cy, radius * 0.55, '255,238,178', 0.42 * intensity);
  const N = 16;
  for (let i = 0; i < N; i++) {
    const base = i * TAU / N + t * 0.035 + 0.11 * Math.sin(i * 4.1);
    const len = radius * (0.72 + 0.3 * rnd(13, i));
    const half = 0.026 + 0.034 * rnd(17, i);
    const pulse = 0.62 + 0.38 * Math.sin(t * 0.9 + i * 1.7);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(base);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `rgba(255,244,196,${0.24 * intensity * pulse})`);
    g.addColorStop(0.5, `rgba(255,232,164,${0.12 * intensity * pulse})`);
    g.addColorStop(1, 'rgba(255,232,164,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, -Math.tan(half) * len); ctx.lineTo(len, Math.tan(half) * len); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawSeaGlints(t, alpha = 1) {
  if (alpha <= 0.004) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 30; i++) {
    const x = 430 + 620 * rnd(21, i), y = 367 + 92 * Math.pow(rnd(23, i), 1.25);
    const sp = 1.1 + 1.9 * rnd(25, i), ph = rnd(27, i) * TAU;
    const tw = smooth(clamp((Math.sin(t * sp + ph) + 0.15) / 0.75));
    if (tw <= 0.02) continue;
    const yy = y + 2.5 * Math.sin(t * 1.6 + i);
    const r = (2.2 + 4.6 * rnd(29, i)) * (0.5 + 0.5 * tw);
    ctx.globalAlpha = 0.72 * tw * alpha;
    ctx.strokeStyle = '#fff4c8'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - r * 1.5, yy); ctx.lineTo(x + r * 1.5, yy); ctx.stroke();
    drawStar4(x, yy, r, 0, '#fff8e0', tw * alpha, true);
  }
  ctx.restore();
}

function drawFloatingPetals(t, alpha = 1) {
  if (alpha <= 0.004) return;
  ctx.save();
  for (let i = 0; i < 16; i++) {
    const r1 = rnd(81, i), r2 = rnd(83, i), r3 = rnd(87, i), r4 = rnd(89, i);
    const v = 38 + 46 * r2;
    let y = ((r1 * (H + 80) + t * v) % (H + 80)) - 40;
    let x = ((r2 * (W + 200) + Math.sin(t * (0.5 + r3) + r1 * 9) * 58 - t * (16 + 22 * r4)) % (W + 200) + W + 200) % (W + 200) - 100;
    if (y < -10 || y > H + 10) continue;
    const s = 4 + 4 * r3;
    const col = i % 3 === 0 ? '#fff1d6' : (i % 3 === 1 ? '#ffc3d0' : '#ffe08a');
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * (0.8 + r4) + i); ctx.scale(1, 0.55 + 0.45 * Math.sin(t * 2 + i));
    ctx.globalAlpha = alpha * (0.45 + 0.4 * r4);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(0, 0, s * 1.45, s * 0.62, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* a 4-point starry twinkle + soft dot, used above hats when an idea strikes */
function drawIdeaSpark(t, t0, x, y, scale = 1) {
  const dt = t - t0;
  if (dt < 0 || dt > 1.3) return;
  const p = dt / 1.3;
  const pop = eBack(clamp(dt / 0.18));
  const a = 1 - smooth(clamp((p - 0.55) / 0.45));
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(x, y, 52 * scale * pop, '255,224,140', 0.5 * a);
  drawStar4(x, y, 26 * scale * pop, dt * 1.6, '#fff4c4', a, true);
  drawStar4(x, y, 11 * scale * pop, -dt * 2 + 0.6, '#ffffff', a, true);
  for (let i = 0; i < 6; i++) {
    const ang = i * TAU / 6 + 0.3;
    const d = (24 + 30 * eOut(p)) * scale;
    drawStar4(x + Math.cos(ang) * d, y + Math.sin(ang) * d, 5.5 * scale * (1 - p * 0.6), ang, '#ffe8a3', a * 0.9, true);
  }
  ctx.restore();
}

/* teardrop drip event helper: a drop falls from (x,y0) to y1 then splashes */
function drawDripEvent(t, t0, x, y0, y1, size = 6, tint = 0) {
  const dt = t - t0;
  if (dt < 0 || dt > 0.95) return;
  if (dt < 0.42) {
    const p = dt / 0.42;
    const y = lerp(y0, y1, p * p);
    drawDroplet(x, y, size * (0.72 + 0.35 * p), 1, tint);
  } else {
    const p = (dt - 0.42) / 0.5;
    drawRipple(x, y1, size * 3.4, size * 1.05, p, 0.65, tint > 0.5 ? '255,250,230' : '222,246,255', 2);
    drawDripSplash(t, t0 + 0.42, x, y1, size, tint);
  }
}
function drawDripSplash(t, t0, x, y, size, tint = 0) {
  const dt = t - t0;
  if (dt < 0 || dt > 0.36) return;
  const p = dt / 0.36;
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const dir = i < 2 ? -1 : 1, sp = 0.6 + 0.5 * (i % 2);
    const px = x + dir * size * 2.1 * sp * eOut(p);
    const py = y - size * 1.9 * Math.sin(Math.PI * p) * (0.7 + 0.3 * (i % 2));
    ctx.globalAlpha = (1 - p) * 0.9;
    ctx.fillStyle = tint > 0.5 ? '#fff8e8' : '#e4f6ff';
    ctx.beginPath(); ctx.arc(px, py, size * 0.24 * (1 - p * 0.4), 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* cartoon butterfly */
function drawButterfly(x, y, size, ang, t, phase = 0, c1 = '#ffb52e', c2 = '#e2662a') {
  const flap = Math.sin(t * 16 + phase);
  const open = 0.22 + 0.78 * Math.abs(Math.cos(t * 15 + phase));
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side * open, 1);
    /* wings relative to body pointing right */
    let g = ctx.createLinearGradient(0, 0, size * 1.1, -size * 0.8);
    g.addColorStop(0, c2); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.strokeStyle = 'rgba(45,28,20,.8)'; ctx.lineWidth = Math.max(1, size * 0.075);
    ctx.beginPath(); ctx.ellipse(size * 0.52, -size * 0.42, size * 0.62, size * 0.42, -0.45, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(size * 0.42, size * 0.36, size * 0.42, size * 0.33, 0.45, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(35,24,20,.85)';
    ctx.beginPath(); ctx.arc(size * 0.82, -size * 0.56, size * 0.14, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,235,.9)';
    ctx.beginPath(); ctx.arc(size * 0.52, -size * 0.35, size * 0.08, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(size * 0.38, size * 0.35, size * 0.065, 0, TAU); ctx.fill();
    ctx.restore();
  }
  /* body & antennae */
  ctx.fillStyle = '#33231c';
  ctx.beginPath(); ctx.ellipse(0, 0, size * 0.46, size * 0.13, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#33231c'; ctx.lineWidth = Math.max(0.9, size * 0.055); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(size * 0.36, 0); ctx.quadraticCurveTo(size * 0.62, -size * 0.25 + flap * 2, size * 0.78, -size * 0.42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(size * 0.36, 0); ctx.quadraticCurveTo(size * 0.68, -size * 0.06 + flap * 2, size * 0.88, -size * 0.18); ctx.stroke();
  ctx.restore();
}

/* ==========================================================================
   Dream bubble (summer longing) and thought bubble (home at New Year).
   ========================================================================== */

function scallopPath(cx, cy, rx, ry, t, amp = 1, n1 = 7, n2 = 11) {
  ctx.beginPath();
  const N = 96;
  for (let i = 0; i <= N; i++) {
    const a = i / N * TAU;
    const f = 1 + amp * (0.05 * Math.sin(n1 * a + 0.5 + Math.sin(t * 0.7) * 0.3) + 0.032 * Math.sin(n2 * a + 1.3 + t * 0.35));
    const x = cx + Math.cos(a) * rx * f, y = cy + Math.sin(a) * ry * f;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

function ovSunglasses(w, h, face) {
  const e = face.eyes;
  const L = [e[0][0] * w, (e[0][1] + 0.012) * h], R = [e[1][0] * w, (e[1][1] + 0.012) * h];
  const ang = Math.atan2(R[1] - L[1], R[0] - L[0]);
  const rx = 0.058 * w, ry = 0.047 * h;
  ctx.save();
  const drawLens = (cx, cy) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    rr(-rx, -ry, rx * 2, ry * 2, ry * 0.78);
    const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
    g.addColorStop(0, '#2c3a4e'); g.addColorStop(0.45, '#131a26'); g.addColorStop(1, '#0a0d13');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#0a0c10'; ctx.lineWidth = Math.max(2.4, h * 0.012); ctx.stroke();
    /* sunset reflection in the glass */
    const rg = ctx.createLinearGradient(-rx, ry, rx * 0.3, -ry);
    rg.addColorStop(0, 'rgba(255,150,80,.55)'); rg.addColorStop(0.45, 'rgba(255,205,120,.22)'); rg.addColorStop(1, 'rgba(120,210,255,.0)');
    rr(-rx + 2, -ry + 2, rx * 2 - 4, ry * 2 - 4, ry * 0.7); ctx.fillStyle = rg; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.ellipse(-rx * 0.35, -ry * 0.3, rx * 0.34, ry * 0.2, -0.5, 0, TAU); ctx.fill();
    ctx.restore();
  };
  drawLens(L[0], L[1]); drawLens(R[0], R[1]);
  /* bridge */
  ctx.strokeStyle = '#0d1118'; ctx.lineWidth = Math.max(3, h * 0.015); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(L[0] + Math.cos(ang) * rx * 0.92, L[1] + Math.sin(ang) * rx * 0.92 - ry * 0.3);
  ctx.quadraticCurveTo((L[0] + R[0]) / 2, (L[1] + R[1]) / 2 - ry * 0.85, R[0] - Math.cos(ang) * rx * 0.92, R[1] - Math.sin(ang) * rx * 0.92 - ry * 0.3);
  ctx.stroke();
  /* temple arms */
  ctx.lineWidth = Math.max(2.2, h * 0.011);
  ctx.beginPath(); ctx.moveTo(L[0] - Math.cos(ang) * rx, L[1] - Math.sin(ang) * rx - ry * 0.1); ctx.lineTo(L[0] - rx * 1.35, L[1] - ry * 0.35); ctx.stroke();
  ctx.restore();
}

/* pop-in scale with elastic-ish overshoot */
function popScale(t, t0, dur = 0.38, from = 0.25) {
  const p = seg(t, t0, t0 + dur);
  if (p <= 0) return 0;
  return lerp(from, 1, eBack(p));
}

/* The dream bubble: a little summer world with the snowman himself in it */
function drawDreamBubble(t, cx, cy, rx, ry, scale, alpha, trailTo, miniSunglasses = true) {
  if (alpha <= 0.004 || scale <= 0.01) return;
  const bob = Math.sin(t * 1.7) * 4;
  cy += bob;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-cx, -cy);

  /* trailing thought puffs from the snowman's head up to the bubble */
  if (trailTo) {
    const sx = cx + rx * 0.80, sy = cy + ry * 0.42;
    for (const [k, r] of [[0.16, 21], [0.44, 15], [0.68, 10]]) {
      const dx = lerp(sx, trailTo[0], k), dy = lerp(sy, trailTo[1], k) + Math.sin(t * 2.1 + k * 5) * 3;
      const g = ctx.createRadialGradient(dx - r * 0.3, dy - r * 0.3, 1, dx, dy, r);
      g.addColorStop(0, 'rgba(255,255,255,.97)'); g.addColorStop(0.68, 'rgba(214,233,253,.93)'); g.addColorStop(1, 'rgba(182,210,246,.88)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(dx, dy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  }

  /* soft outer aura */
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(cx, cy, rx * 1.55, '150,200,255', 0.28);
  ctx.restore();

  /* white cloud-bubble shell */
  scallopPath(cx, cy, rx, ry, t, 1.15);
  const sg = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  sg.addColorStop(0, 'rgba(255,255,255,.98)'); sg.addColorStop(0.55, 'rgba(228,240,255,.96)'); sg.addColorStop(1, 'rgba(186,214,248,.96)');
  ctx.fillStyle = sg;
  ctx.shadowColor = 'rgba(190,220,255,.85)'; ctx.shadowBlur = 26;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.stroke();

  /* inner summer scene */
  const ix = cx - rx + 14, iy = cy - ry + 13, iw = rx * 2 - 28, ih = ry * 2 - 26;
  ctx.save();
  rr(ix, iy, iw, ih, Math.min(iw, ih) * 0.42); ctx.clip();
  const sw = IMG.summer.width, sh2 = IMG.summer.height;
  /* crop 1000x632 of the 1280x720 summer painting: sun, sea, sailboat, sand, flowers */
  ctx.drawImage(IMG.summer, 100 / 1280 * sw, 0, 1010 / 1280 * sw, 638 / 720 * sh2, ix, iy, iw, ih);
  /* mini sun glow */
  const sunX = ix + (312 - 100) / 1010 * iw, sunY = iy + 50 / 638 * ih;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(sunX, sunY, 58, '255,244,180', 0.55 + 0.15 * Math.sin(t * 3));
  ctx.restore();
  /* shimmering sea glints inside the bubble */
  for (let i = 0; i < 9; i++) {
    const gx = ix + iw * (0.36 + 0.55 * rnd(131, i)), gy = iy + ih * (0.5 + 0.13 * rnd(133, i));
    const tw = 0.5 + 0.5 * Math.sin(t * (2.2 + rnd(135, i) * 2) + i * 1.8);
    if (tw > 0.25) drawStar4(gx, gy, 4 + 5 * tw, 0, '#fff8dc', tw * 0.85, true);
  }
  /* dream snowman: himself, cool in sunglasses, bobbing in the summer scene */
  const dxm = ix + iw * 0.665, dym = iy + ih * 0.985 + Math.sin(t * 2.8) * 3.5;
  const dh = ih * 0.485;
  drawSprite('base', dxm, dym, dh, { ax: 0.5, ay: 1, rot: -0.04 + 0.045 * Math.sin(t * 2.2) }, (w, h) => {
    if (miniSunglasses) ovSunglasses(w, h, FACE_BASE);
    ovSparkleEyes(w, h, FACE_BASE, 0.0, t);
  });
  /* glossy bubble highlight */
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(cx - rx * 0.28, cy - ry * 0.58, rx * 0.34, ry * 0.16, -0.28, Math.PI * 1.05, Math.PI * 1.82); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/* Thought bubble with home: the winter window, tree and a little girl waving */
function drawThoughtBubble(t, cx, cy, rx, ry, scale, alpha, trailTo) {
  if (alpha <= 0.004 || scale <= 0.01) return;
  const bob = Math.sin(t * 2.0) * 3;
  cy += bob;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.translate(-cx, -cy);
  /* trail puffs toward cloud */
  if (trailTo) {
    for (const [k, r] of [[0.82, 10], [0.62, 14], [0.4, 19]]) {
      const dx = lerp(cx + rx * 0.78, trailTo[0], k), dy = lerp(cy + ry * 0.15, trailTo[1], k) + Math.sin(t * 2 + k * 5) * 2;
      const g = ctx.createRadialGradient(dx - r * 0.3, dy - r * 0.3, 1, dx, dy, r);
      g.addColorStop(0, 'rgba(255,255,255,.97)'); g.addColorStop(0.7, 'rgba(224,238,255,.92)'); g.addColorStop(1, 'rgba(190,214,246,.86)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(dx, dy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(cx, cy, rx * 1.5, '255,214,150', 0.24);
  ctx.restore();
  scallopPath(cx, cy, rx, ry, t + 3, 1.1, 6, 10);
  const sg = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  sg.addColorStop(0, 'rgba(255,252,244,.98)'); sg.addColorStop(0.55, 'rgba(236,240,252,.97)'); sg.addColorStop(1, 'rgba(203,220,246,.97)');
  ctx.fillStyle = sg;
  ctx.shadowColor = 'rgba(255,226,170,.75)'; ctx.shadowBlur = 24; ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 3; ctx.stroke();

  const ix = cx - rx + 14, iy = cy - ry + 13, iw = rx * 2 - 28, ih = ry * 2 - 26;
  ctx.save();
  rr(ix, iy, iw, ih, Math.min(iw, ih) * 0.42); ctx.clip();
  const sw = IMG.winter.width, sh2 = IMG.winter.height;
  /* crop of the winter painting: cottage window, square and tree */
  ctx.drawImage(IMG.winter, 140 / 1280 * sw, 130 / 720 * sh2, 800 / 1280 * sw, 506 / 720 * sh2, ix, iy, iw, ih);
  /* dreamy warm glaze */
  const glaze = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
  glaze.addColorStop(0, 'rgba(255,206,130,.24)'); glaze.addColorStop(0.5, 'rgba(255,220,160,.05)'); glaze.addColorStop(1, 'rgba(30,50,110,.22)');
  ctx.fillStyle = glaze; ctx.fillRect(ix, iy, iw, ih);
  /* tiny snowfall inside the bubble */
  for (let i = 0; i < 12; i++) {
    const fx = ix + iw * rnd(141, i), sp = 0.16 + 0.14 * rnd(143, i);
    const fy = iy + ((rnd(145, i) + t * sp) % 1) * ih;
    ctx.fillStyle = `rgba(255,255,255,${0.55 + 0.3 * rnd(147, i)})`;
    ctx.beginPath(); ctx.arc(fx + 5 * Math.sin(t * 1.5 + i), fy, 1.4 + 1.5 * rnd(149, i), 0, TAU); ctx.fill();
  }
  /* little girl in a yellow coat, waving up at the sky */
  const gx = ix + iw * 0.34, gy = iy + ih * 1.015;
  ctx.save();
  ctx.translate(gx, gy); ctx.scale(0.64, 0.64);
  const miniK = { id: 'mini', x: 0, y: 0, s: 1, phase: 0.9, coat: '#e6ac3c', hat: '#f6ead6', pom: '#d84f47', hair: '#5a3523', mitten: '#d84f47', kind: 'girl' };
  drawKid(miniK, 2, t * 0.65 + 8.0);
  ctx.restore();
  /* pulsing heart */
  const hp = 1 + 0.12 * Math.sin(t * 5.2);
  softGlow(ix + iw * 0.2, iy + ih * 0.24, 28, '255,150,150', 0.4);
  drawHeart(ix + iw * 0.2, iy + ih * 0.24, 14 * hp, -0.12, '#ff6f7f', 1);
  /* highlight */
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(cx - rx * 0.26, cy - ry * 0.58, rx * 0.32, ry * 0.15, -0.25, Math.PI * 1.05, Math.PI * 1.82); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

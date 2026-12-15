/* ==========================================================================
   Summer act (18.1 - 32.1s): joy on the beach, melting into a puddle, the
   steam-twist into a cloud snowman, his joyful flight and the decision to
   fly home for New Year.
   ========================================================================== */

function drawSummerBackdropWorld(t, cam, simple = false) {
  ctx.drawImage(IMG.summer, 0, 0, W, H);
  drawSunRays(t, 310, 48, simple ? 0.68 : 0.58, 700);
  drawSeaGlints(t, 1);
}

function bez(p0, p1, p2, p3, p) {
  const q = 1 - p;
  return [
    q * q * q * p0[0] + 3 * q * q * p * p1[0] + 3 * q * p * p * p2[0] + p * p * p * p3[0],
    q * q * q * p0[1] + 3 * q * q * p * p1[1] + 3 * q * p * p * p2[1] + p * p * p * p3[1]
  ];
}

/* soft rising vapour column: the puddle gives itself back to the sky */
function drawSteamColumn(t, t0, x0, y0, y1, power = 1) {
  if (power <= 0.01 || t < t0) return;
  ctx.save();
  /* spiralling ribbons of warm air */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    for (let j = 0; j <= 22; j++) {
      const u = j / 22, yy = lerp(y0, y1, u);
      const xx = x0 + Math.sin(u * 7.2 - (t - t0) * 4.6 + k * 1.9) * (66 - 34 * u) + (k - 1.5) * 8;
      if (j) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy);
    }
    ctx.strokeStyle = `rgba(255,246,214,${0.28 * power})`; ctx.lineWidth = 8.5; ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 56; i++) {
    const delay = rnd(181, i) * 0.6;
    const age = (t - t0) - delay;
    const life = 0.95 + 0.45 * rnd(183, i);
    if (age < 0 || age > life) continue;
    const p = age / life;
    const rise = eOut(p);
    const swirl = Math.sin(age * 3.3 + i * 1.3) * (22 + 86 * (1 - p)) * (0.55 + 0.6 * rnd(187, i));
    const x = x0 + swirl + (rnd(189, i) - 0.5) * 112 * (1 - p * 0.6);
    const y = lerp(y0, y1, rise) + (rnd(191, i) - 0.5) * 24;
    const r = (16 + 40 * p) * (0.68 + 0.66 * rnd(185, i));
    const a = Math.min(1, Math.sin(Math.PI * clamp(p * 1.02)) * 1.05) * 0.78 * power * (0.62 + 0.38 * rnd(193, i));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,253,245,${a})`);
    g.addColorStop(0.5, `rgba(255,242,214,${a * 0.78})`);
    g.addColorStop(1, 'rgba(255,234,192,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (i % 4 === 0) drawStar4(x, y, 6 + 8 * p, age * 2 + i, '#fff3cf', a * 1.25, true);
  }
  ctx.restore();
}

/* ------------------------- summer base-snowman acting (18.1 - 23.45) */
function drawSummerBase(t) {
  const x0 = 655, y0 = 672, h = 388;
  let x = x0, yb = y0, rot = 0, sx = 1, sy = 1, dx = 0, dy = 0, sparkle = 0, brows = null, browsS = 0, closed = 0;

  /* touchdown squash */
  sy = 1 - 0.15 * pulse(t, 18.08, 18.44); sx = 1 + 0.085 * pulse(t, 18.08, 18.44);
  sparkle = 0.95 * smooth(seg(t, 18.2, 18.45));

  /* looking around in wonder */
  const law = smooth(seg(t, 18.25, 18.38)) * (1 - smooth(seg(t, 18.55, 18.68)));
  rot += 0.075 * law * Math.sin((t - 18.28) * 15);
  sy += 0.014 * law * Math.sin(t * 8);

  /* big jump for joy */
  const j1 = seg(t, 18.68, 19.04);
  if (j1 > 0 && j1 < 1) {
    const s = Math.sin(Math.PI * j1);
    yb -= 88 * s; sy += 0.085 * s; sx -= 0.035 * s; rot += 0.06 * Math.sin(TAU * j1);
  }
  if (t >= 19.0) { sy = 1 - 0.12 * pulse(t, 19.0, 19.26); sx = 1 + 0.085 * pulse(t, 19.0, 19.26); }

  /* happy dance to the beat */
  if (t >= 19.2 && t < 20.22) {
    const f = smooth(seg(t, 19.2, 19.34)) * (1 - smooth(seg(t, 20.02, 20.2)));
    const ph = (t - 19.2) * TAU / 1.132;
    x = x0 + 54 * f * Math.sin(ph);
    yb = y0 - 23 * f * Math.abs(Math.sin(ph * 2));
    rot += 0.115 * f * Math.sin(ph);
    sy += 0.03 * f * Math.cos(ph * 2);
    sparkle = Math.max(sparkle, 0.95 * f);
  }

  /* butterfly lands on his carrot nose */
  const bf = smooth(seg(t, 20.48, 20.6)) * (1 - smooth(seg(t, 21.18, 21.3)));
  if (bf > 0) {
    rot += -0.022 * bf;
    sy += 0.022 * bf * Math.abs(Math.sin((t - 20.5) * 11));
    sparkle = Math.max(sparkle, 0.55 * bf);
  }

  /* first drip, realisation */
  const d1 = smooth(seg(t, T.summerDrip, T.summerDrip + 0.2));
  const down = smooth(seg(t, 21.62, 21.9)) * (1 - smooth(seg(t, 22.0, 22.14)));
  const up = smooth(seg(t, 22.02, 22.15)) * (1 - smooth(seg(t, 22.32, 22.46)));
  const down2 = smooth(seg(t, 22.34, 22.5));
  const meltP = smooth(seg(t, 21.9, T.loungeSum));
  if (t >= T.summerDrip) {
    rot += -0.012 * d1 + 0.065 * down - 0.075 * up + 0.06 * down2;
    sy -= 0.058 * meltP; yb += 8 * meltP;
    sparkle *= 1 - smooth(seg(t, T.summerDrip, T.summerDrip + 0.2));
    brows = 'sad';
    browsS = 0.85 * smooth(seg(t, 21.85, 22.15)) * (1 - 0.35 * smooth(seg(t, 22.45, 22.8))) * (1 - smooth(seg(t, 23.1, 23.4)));
  }
  /* tiny panic tremble, then softening */
  const al = smooth(seg(t, 22.25, 22.45)) * (1 - smooth(seg(t, 22.95, 23.2)));
  dx += 2.3 * al * Math.sin(t * 52); rot += 0.018 * al * Math.sin(t * 43);
  const soft = smooth(seg(t, 23.08, 23.32));
  closed = soft * (1 - smooth(seg(t, 23.4, 23.45)));
  rot += -0.025 * soft; sparkle *= 1 - soft;

  const opts = { rot, dx, dy, sx, sy, closed, sparkle, brows, browsS };
  ellipseShadow(x + dx * 0.6, y0 + 2, 104 * sx, 19, 0.34);
  drawBaseAt(t, x, yb, h, opts);

  /* drips from the base pose */
  const ptHandL = sprPt('base', x0, y0, h, {}, 0.20, 0.42);
  const ptHandL2 = sprPt('base', x0, y0, h, {}, 0.055, 0.27);
  const ptHandR = sprPt('base', x0, y0, h, {}, 0.93, 0.58);
  const ptHat = sprPt('base', x0, y0, h, {}, 0.69, 0.04);
  const ptScarf = sprPt('base', x0, y0, h, {}, 0.81, 0.72);
  drawDripEvent(t, 21.55, 522, 430, 682, 10.4);
  drawDripEvent(t, 21.92, 810, 516, 682, 9.6);
  drawDripEvent(t, 22.3, 726, 320, 681, 9.0);
  drawDripEvent(t, 22.62, 760, 566, 682, 9.8);
  drawDripEvent(t, 22.92, 506, 402, 682, 9.2);
  drawDripEvent(t, 23.18, 811, 520, 682, 9.6);
  /* shimmering heat waves rising off the hot sand around him */
  const heatA = smooth(seg(t, 21.85, 22.3)) * (1 - smooth(seg(t, 23.2, 23.45)));
  if (heatA > 0.02) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,244,214,${0.32 * heatA})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const bx = 520 + k * 74, by = 300 - (k % 2) * 24;
      ctx.beginPath();
      for (let j = 0; j <= 10; j++) { const u = j / 10, x = bx + Math.sin(u * 7 + t * 4 + k * 1.8) * 7, y = by - u * 62 - ((t * 26 + k * 17) % 24); if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
    }
    ctx.restore();
  }
  /* a bead of sweat on his brow during the alarm */
  if (al > 0.05) {
    const hp = sprPt('base', x0, y0, h, { rot: 0.03 }, 0.70, 0.13);
    drawDroplet(hp[0], hp[1] + 5 * Math.sin(t * 34), 9 * al, 0.95, 0);
  }
  /* slow contented heart as he accepts it */
  if (t > 23.05 && t < 23.7) {
    const dt = t - 23.05;
    drawHeart(760 + 14 * Math.sin(dt * 3), 440 - 44 * eOut(dt / 0.65), 14, 0.12 * Math.sin(dt * 4), '#ff8292', smooth(dt / 0.16) * (1 - smooth((dt - 0.42) / 0.23)));
  }
}

/* ------------------------- lounging & melting (23.45 - 26.22) */
function drawSummerLounge(t) {
  const app = popScale(t, T.loungeSum, 0.44, 0.4);
  const sink = smooth(seg(t, T.meltSink, T.vanish));
  const bob = 1 + 0.012 * Math.sin((t - 23.8) * 2.7);
  const rot = 0.015 * Math.sin((t - 23.8) * 2.0) * (1 - sink) - 0.02 * sink;
  const dx = 4 * Math.sin((t - 23.8) * 1.4) * (1 - sink), dy = 3 * Math.sin((t - 23.8) * 2.7) + 18 * sink;
  const alpha = 1 - smooth(seg(t, T.vanish - 0.26, T.vanish));
  const sy = app * bob * (1 - 0.10 * sink);
  const sx = app * (1 + 0.018 * sink) * (1 + 0.01 * Math.sin((t - 23.8) * 2.7));
  ellipseShadow(655, 667, 128, 20, 0.3 * alpha);
  drawSprite('lounge', 655, 664, 378, { rot, sx, sy, dx, dy, alpha });
  drawPoof(t, T.loungeSum, 655, 574, 122, 10, 44, '255,248,238', 0.5);

  /* slow, gentle drips */
  drawDripEvent(t, 23.96, 800, 552, 680, 7.6, 0.6);
  drawDripEvent(t, 24.4, 690, 308, 680, 6.6, 0.6);
  drawDripEvent(t, 24.82, 830, 430, 681, 7.4, 0.6);
  drawDripEvent(t, 25.2, 802, 560, 680, 7.0, 0.6);
  drawDripEvent(t, 25.58, 688, 318, 680, 7.6, 0.6);
  drawDripEvent(t, 25.9, 530, 636, 680, 7.2, 0.6);

  /* a little heart drifting up with a wisp of steam */
  if (t > 25.05 && t < 25.98) {
    const dt = t - 25.05, p = dt / 0.93;
    const hx = 738 + 20 * p + 16 * Math.sin(dt * 2.6), hy = 332 - 82 * eOut(p);
    softGlow(hx, hy, 32, '255,214,160', 0.4 * Math.sin(Math.PI * p));
    drawHeart(hx, hy, 15, 0.16 * Math.sin(dt * 4), '#ff7f90', smooth(dt / 0.18) * (1 - smooth((p - 0.62) / 0.38)));
  }
}

/* puddle sprite + glints (25.6 - 27.6) */
function drawPuddleSprite(t) {
  if (t < 25.6 || t > 27.6) return;
  const pin = smooth(seg(t, 25.6, 26.22)), pout = 1 - smooth(seg(t, 26.86, 27.46));
  const a = pin * pout; if (a <= 0.004) return;
  const h = 200 * lerp(0.82, 1, pin) * (1 - 0.05 * smooth(seg(t, 26.8, 27.46)));
  ellipseShadow(655, 698, 262, 40, 0.3 * a, '60,40,20');
  drawSprite('puddle', 655, 704, h, { ax: 0.5, ay: 1, alpha: a, sy: 1 + 0.012 * Math.sin(t * 5.5), rot: 0.006 * Math.sin(t * 3.1) });
  /* twinkling surface glints */
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const gx = 655 + (rnd(201, i) * 2 - 1) * 205, gy = 556 + rnd(203, i) * 66;
    const tw = smooth(clamp(Math.sin(t * (2.2 + rnd(205, i) * 1.8) + i * 1.9) * 0.5 + 0.5));
    drawStar4(gx, gy, 4.5 + 6.5 * tw, 0.2 * i, '#fff7dc', a * tw * 0.85, true);
  }
  ctx.restore();
  /* little ripple rings of steam waking up */
  if (t > 26.3) {
    for (let i = 0; i < 3; i++) {
      const dt = t - (26.3 + i * 0.16);
      if (dt > 0) drawRipple(655 + (i - 1) * 44, 592 + i * 6, 46, 12, dt / 0.75, 0.6 * pout, '255,246,225', 2);
    }
  }
}

/* ------------------------- cloud state & drawing */
function cloudState(t) {
  let cx = 655, cy = 392, h = 372, rot = 0, sx = 1, sy = 1, alpha = 1;
  if (t < T.cloudFull) {
    const p = eOut(seg(t, T.cloudIn, T.cloudFull));
    cx = 655; cy = lerp(592, 392, p); h = lerp(160, 372, p);
    alpha = smooth(seg(t, T.cloudIn, T.cloudIn + 0.38));
    rot = 0.05 * Math.sin((t - T.cloudIn) * 11) * (1 - seg(t, 27.2, 27.55));
  } else if (t < T.flip) {
    const b = t - T.cloudFull;
    cx = 655; cy = 392 + 8 * Math.sin(b * 7); rot = 0.055 * Math.sin(b * 7.5); h = 372;
  } else if (t < T.flipEnd) {
    const p = eInOut(seg(t, T.flip, T.flipEnd));
    cx = lerp(655, 738, p); cy = lerp(392, 332, p) - 16 * Math.sin(Math.PI * p);
    rot = -TAU * p; h = lerp(372, 345, p);
    sx = 1 + 0.045 * Math.sin(Math.PI * p); sy = 1 - 0.035 * Math.sin(Math.PI * p);
  } else if (t < T.thought) {
    const b = t - T.flipEnd, p = eInOut(seg(t, 29.15, T.thought));
    cx = lerp(738 + 18 * Math.sin(b * 2.5), 770, p);
    cy = 332 + 9 * Math.sin(b * 3.2) * (1 - p) + lerp(0, -10, p);
    rot = 0.055 * Math.sin(b * 3.1) * (1 - p); h = 345;
    sy = 1 - 0.06 * pulse(t, T.flipEnd, T.flipEnd + 0.22); sx = 1 + 0.05 * pulse(t, T.flipEnd, T.flipEnd + 0.22);
  } else if (t < T.thoughtPop) {
    const nod = pulse(t, 30.58, 30.86);
    cx = 770; cy = 322 + 7 * Math.sin((t - 30) * 2.6) + 9 * nod; h = 345;
    rot = -0.045 * smooth(seg(t, 30.05, 30.4)) + 0.07 * Math.sin((t - 30.58) * TAU / 0.15) * nod;
  } else {
    const p = seg(t, T.flyOff, 31.5), e = eIn2(p);
    cx = 770 + 780 * e; cy = 322 - 150 * e + 16 * Math.sin(p * 7); rot = -0.06 + 0.2 * p; h = 345;
    sx = 1 + 0.08 * pulse(t, 30.98, 31.16) * (1 - p); sy = 1 - 0.08 * pulse(t, 30.98, 31.16) * (1 - p);
    alpha = 1 - smooth(seg(p, 0.8, 1.0));
  }
  return { cx, cy, h, rot, sx, sy, alpha };
}

function cloudPost(t, w, h) {
  // subtle sparkle in the eyes when he is excited
  const ex = Math.max(win(t, T.cloudFull, T.flip + 0.1, 0.12), win(t, T.flipEnd, T.thought, 0.2));
  if (ex > 0.02) ovSparkleEyes(w, h, FACE_CLOUD, 0.85 * ex, t);
}

function drawSummerCloud(t) {
  const c = cloudState(t);
  if (c.alpha <= 0.004) return;
  /* soft cloud shadow on the sea? no, he's in the sky; add a faint halo */
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  softGlow(c.cx, c.cy, c.h * 0.72, '255,250,230', 0.18 * c.alpha);
  ctx.restore();
  drawSprite('cloud', c.cx, c.cy, c.h, { ax: 0.5, ay: 0.5, rot: c.rot, sx: c.sx, sy: c.sy, alpha: c.alpha }, (w, hh) => cloudPost(t, w, hh));
  /* formation and celebration sparkles */
  drawPoof(t, T.cloudIn + 0.2, 655, 520, 150, 10, 46, '255,250,236', 0.7);
  drawSparkBurst(t, T.cloudFull, 655, 392, 34, 270, ['#fff3c4', '#ffd27a', '#ffffff', '#ffc2d2'], 1.0, 11);
  drawSparkBurst(t, T.flipEnd, 738, 332, 18, 180, ['#ffffff', '#bfe8ff', '#ffe7a4'], 0.8, 13);
  /* floating joy sparkles around him (28.7 - 30.0) */
  if (t > 28.6 && t < T.thought + 0.2) {
    const fade = smooth(seg(t, 28.6, 28.9)) * (1 - smooth(seg(t, 29.9, 30.15)));
    for (let i = 0; i < 11; i++) {
      const ang = t * (0.9 + 0.35 * rnd(211, i)) + i * 0.9, r = 150 + 55 * rnd(213, i) + 12 * Math.sin(t * 3 + i);
      const px = c.cx + Math.cos(ang) * r, py = c.cy + Math.sin(ang) * r * 0.62;
      const tw = 0.5 + 0.5 * Math.sin(t * 5.5 + i * 1.7);
      drawStar4(px, py, 5 + 6 * rnd(215, i) * tw, ang, i % 3 ? '#fff0be' : '#ffffff', fade * tw * 0.9, true);
    }
    for (let i = 0; i < 2; i++) {
      const dt = t - (28.95 + i * 0.5);
      if (dt > 0 && dt < 1.15) drawHeart(c.cx - 110 + i * 200 + 14 * Math.sin(dt * 3 + i), c.cy - 120 - 44 * dt, 12 + 2 * i, 0.2 * Math.sin(dt * 4), i ? '#ffd27a' : '#ff8b98', smooth(dt / 0.15) * (1 - smooth((dt - 0.75) / 0.4)));
    }
  }
  /* snow-sparkle trail while he zips away */
  if (t >= T.flyOff) {
    for (let i = 0; i < 26; i++) {
      const tb = T.flyOff + (i / 26) * 0.48, age = t - tb;
      if (age < 0 || age > 0.95) continue;
      const cc = cloudState(tb);
      const a = (1 - age / 0.95) * 0.9;
      const px = cc.cx - 90 * rnd(221, i) - age * 40, py = cc.cy + (rnd(223, i) * 2 - 1) * 95 + age * 26;
      if (i % 3 === 0) drawSnowflake(px, py, 7 + 6 * rnd(225, i), a, '250,252,255', age * 3 + i, 1.8);
      else drawStar4(px, py, 5 + 7 * rnd(227, i), age * 2 + i, i % 2 ? '#fff2c8' : '#ffffff', a, true);
    }
  }
}

/* ------------------------- butterflies */
function b2State(t) {
  const nose = sprPt('base', 655, 672, 388, { rot: -0.02 }, 0.592, 0.31);
  const hatL = sprPt('lounge', 655, 664, 378, { rot: 0 }, 0.60, 0.035);
  if (t < 19.8 || t > 26.98) return null;
  if (t < 20.5) {
    const p = eInOut(seg(t, 19.8, 20.5));
    const [x, y] = bez([282, 302], [430, 232], [642, 300], nose, p);
    return { x, y, ang: 0.22, alpha: smooth(seg(t, 19.8, 19.96)), size: 11 };
  }
  if (t < T.butterflyOff) {
    return { x: nose[0] + 2, y: nose[1] - 8 + 1.2 * Math.sin(t * 9), ang: -0.32, alpha: 1, size: 10.5, sit: true };
  }
  if (t < 21.95) {
    const p = eInOut(seg(t, T.butterflyOff, 21.95));
    const [x, y] = bez(nose, [640, 262], [548, 250], [470, 330], p);
    return { x, y, ang: -0.55, alpha: 1, size: 10.5 };
  }
  if (t < 23.62) {
    return { x: 474 + 46 * Math.sin(t * 1.9), y: 342 + 28 * Math.cos(t * 2.4), ang: -0.4 + 0.5 * Math.cos(t * 2.4), alpha: 1, size: 11 };
  }
  if (t < 24.55) {
    const p = eInOut(seg(t, 23.62, 24.55));
    const [x, y] = bez([474, 342], [556, 224], [656, 250], [hatL[0], hatL[1] - 10], p);
    return { x, y, ang: -0.2, alpha: 1, size: 11 };
  }
  if (t < 26.12) {
    return { x: hatL[0], y: hatL[1] - 10 + 1.2 * Math.sin(t * 7), ang: -0.25, alpha: 1, size: 10.5, sit: true };
  }
  const p = eInOut(seg(t, 26.12, 26.98));
  const [x, y] = bez([hatL[0], hatL[1] - 10], [636, 236], [716, 196], [786, 168], p);
  return { x, y, ang: -0.5, alpha: 1 - smooth(seg(p, 0.55, 1)), size: 10.5 };
}

function drawSummerButterflies(t) {
  /* lazy companion butterfly circling our hero */
  let fx = 655, fy = 408;
  if (t >= T.loungeSum && t < T.vanish) { fx = 655; fy = 426; }
  else if (t >= T.vanish && t < T.cloudFull) { fx = 655; fy = lerp(470, 430, seg(t, T.vanish, T.cloudFull)); }
  else if (t >= T.cloudFull) { const c = cloudState(t); fx = c.cx; fy = c.cy + 26; }
  const a = (t - 18.1) * 1.55 + 0.5;
  const px = fx + 190 * Math.cos(a) + 38 * Math.cos(2.2 * a + 0.3);
  const py = fy - 62 + 84 * Math.sin(a) + 24 * Math.sin(1.7 * a);
  const a2 = a + 0.05;
  const px2 = fx + 190 * Math.cos(a2) + 38 * Math.cos(2.2 * a2 + 0.3);
  const py2 = fy - 62 + 84 * Math.sin(a2) + 24 * Math.sin(1.7 * a2);
  const ang1 = Math.atan2(py2 - py, px2 - px);
  const al1 = smooth(seg(t, 18.1, 18.4)) * (1 - smooth(seg(t, 31.5, 31.9)));
  if (al1 > 0.02) {
    ctx.save(); ctx.globalAlpha *= al1 * (t > 31.0 ? 0.6 : 1);
    drawButterfly(px, py, 11, ang1, t, 0.4, '#ffc247', '#e77b2c');
    ctx.restore();
  }
  /* the curious butterfly who lands on his nose, then on his hat */
  const b2 = b2State(t);
  if (b2 && b2.alpha > 0.01) {
    ctx.save(); ctx.globalAlpha *= b2.alpha;
    if (b2.sit) {
      /* perched: slow, gentle wing fanning */
      const open = Math.abs(Math.cos(t * 5.5));
      drawButterfly(b2.x, b2.y, b2.size, b2.ang, t * 0.36, 0.8, '#ffb93a', '#e2632a');
    } else {
      drawButterfly(b2.x, b2.y, b2.size, b2.ang, t, 1.2, '#ffb93a', '#e2632a');
    }
    ctx.restore();
  }
}

/* ------------------------- the full summer act */
function drawSummerAct(t) {
  const cam = camSummer(t);
  ctx.save(); applyCam(cam);
  drawSummerBackdropWorld(t, cam);

  /* wet sand + water rings */
  if (t >= T.summerDrip && t < T.loungeSum) {
    const g = smooth(seg(t, T.summerDrip, 22.95));
    drawWaterPuddle(655, 680, 16 + 124 * g, 7 + 25 * g, 0.94, t);
  }
  /* the striped towel, now on the sand, slowly soaking as he melts */
  if (t >= T.loungeSum && t < 27.5) {
    const p = smooth(seg(t, T.loungeSum, T.loungeSum + 0.34));
    const fade = 1 - smooth(seg(t, 26.86, 27.42));
    drawTowel(655, 558, 430, 114, { p, alpha: fade * (1 - 0.3 * smooth(seg(t, 25.8, 26.2))), warm: 0.4 });
    const g = smooth(seg(t, T.loungeSum, T.vanish)), f = 1 - smooth(seg(t, 26.5, 27.1));
    ctx.save(); ctx.globalAlpha *= fade;
    drawWaterPuddle(655, 678, 100 + 150 * g, 15 + 15 * g, 0.94 * f, t);
    ctx.restore();
  }
  drawPuddleSprite(t);

  /* characters */
  if (t < T.loungeSum) drawSummerBase(t);
  else if (t < T.vanish + 0.03) drawSummerLounge(t);

  /* steam rising out of the puddle */
  if (t >= T.steam) {
    const pw = smooth(seg(t, T.steam, T.steam + 0.24)) * (1 - smooth(seg(t, 27.52, 28.05)));
    drawSteamColumn(t, T.steam, 655, 590, 268, pw);
    drawSparklesRise(t, T.steam - 0.05, 655, 590, 420, 1.0);
  }
  /* cloud snowman */
  if (t >= T.cloudIn) drawSummerCloud(t);
  drawSummerButterflies(t);

  /* thought bubble: home at New Year */
  if (t >= T.thought && t <= T.thoughtPop + 0.16) {
    const sc = popScale(t, T.thought, 0.36, 0.3) * (1 + 0.1 * seg(t, T.thoughtPop, T.thoughtPop + 0.14));
    const al = 1 - smooth(seg(t, T.thoughtPop, T.thoughtPop + 0.14));
    drawThoughtBubble(t, 442, 196, 158, 104, sc, al, [672, 298]);
    if (t >= T.thoughtPop) drawSparkBurst(t, T.thoughtPop, 442, 196, 22, 210, ['#fff3c4', '#ffd27a', '#ffffff', '#bde6ff'], 0.8, 51);
  }
  ctx.restore();

  /* screen-space summer atmosphere */
  drawFloatingPetals(t, 0.95);
  /* sun bloom + maybe faint lens flare */
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const [sx, sy] = w2s(cam, 310, 48);
  softGlow(sx, sy, 240, '255,244,190', 0.2);
  ctx.restore();
  /* soft flash out of the portal and into the finale */
  if (t < 18.36) writeFade(0.82 * (1 - smooth(seg(t, 18.1, 18.34))), '255,244,214');
  const fl = smooth(seg(t, 31.96, 32.08)) * (1 - smooth(seg(t, 32.1, 32.24)));
  if (fl > 0.01) writeFade(0.86 * fl, '236,246,255');
}

/* sparkles that rise with the steam around the forming cloud */
function drawSparklesRise(t, t0, x0, y0, y1, power = 1) {
  if (t < t0) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const delay = rnd(231, i) * 0.85, life = 0.9 + 0.5 * rnd(233, i);
    const age = (t - t0) - delay; if (age < 0 || age > life) continue;
    const p = age / life;
    const sw = Math.sin(age * 3.6 + i * 1.4) * (34 + 60 * (1 - p));
    const x = x0 + sw + (rnd(235, i) - 0.5) * 90, y = lerp(y0, y1, eOut(p));
    const tw = 0.55 + 0.45 * Math.sin(t * 12 + i * 2.2);
    drawStar4(x, y, (5 + 8 * rnd(237, i)) * tw * (1 - 0.3 * p), age * 2 + i, i % 3 ? '#fff1c2' : '#ffffff', Math.sin(Math.PI * p) * 0.95 * power, true);
  }
  ctx.restore();
}

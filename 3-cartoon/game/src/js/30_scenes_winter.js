/* ==========================================================================
   Winter act (0 - 18.1s): the yard, the dream, the sunlamp gag, the march to
   the town tree, the wish and the New Year portal.
   ========================================================================== */

function camWinter(t) {
  if (t < 6.2) {
    const p = smooth(seg(t, 0, 6.2));
    return clampCam({ z: lerp(1.05, 1.0, p), x: lerp(662, 640, p), y: lerp(372, 360, p) });
  }
  if (t < 10.3) {
    const e = smooth(seg(t, 6.2, 7.0)) * (1 - smooth(seg(t, 10.0, 10.3)));
    return clampCam({ z: 1 + 0.085 * e, x: 640 + 28 * e, y: 360 + 10 * e });
  }
  if (t < 11.3) {
    const p = smooth(seg(t, 10.3, 11.3));
    return clampCam({ z: lerp(1.085, 1.06, p), x: lerp(668, 660, p), y: lerp(370, 366, p) });
  }
  if (t < 13.2) {
    const p = smooth(seg(t, 11.3, 12.9));
    return clampCam({ z: lerp(1.06, 1.12, p), x: lerp(660, 696, p), y: lerp(366, 372, p) });
  }
  const q = smooth(seg(t, 13.2, T.portal));
  return clampCam({ z: 1.12 + 0.012 * q, x: 696, y: 372 });
}
function camSummer(t) {
  if (t < 22.4) {
    const p = eOut(seg(t, 18.1, 19.7));
    return clampCam({ z: lerp(1.055, 1.0, p), x: lerp(650, 640, p), y: lerp(367, 360, p) });
  }
  if (t < 26.4) {
    const q = smooth(seg(t, 22.4, 25.8));
    return clampCam({ z: 1 + 0.045 * q, x: 640 + 8 * q, y: 360 + 5 * q });
  }
  if (t < 28.6) {
    const r = smooth(seg(t, 26.4, 28.3));
    return clampCam({ z: lerp(1.045, 1.0, r), x: lerp(648, 640, r), y: lerp(365, 360, r) });
  }
  const s = smooth(seg(t, 28.6, 31.0));
  return clampCam({ z: 1 + 0.03 * s, x: 640 + 10 * s, y: 360 + 2 * s });
}
function camFinal(t) {
  const p = smooth(seg(t, 32.1, DUR - 0.1));
  return clampCam({ z: lerp(1.0, 1.065, p), x: lerp(640, 668, p), y: lerp(360, 366, p) });
}

/* backdrop shared by all winter scenes (world transform already applied) */
function drawWinterBackdropWorld(t, opts = {}) {
  ctx.drawImage(IMG.winter, 0, 0, W, H);
  drawWindowTV(t, 1);
  drawTreeTwinkles(t, opts.twinkle ?? 1);
  drawClockFace(t, 1);
  const rings = [{ t: T.idea, max: 95, dur: 0.9, a: 0.5, lw: 5 }];
  if (t >= T.midnight) {
    rings.push({ t: T.midnight, max: 275, dur: 1.15, a: 0.8, lw: 8 });
    rings.push({ t: T.chime2, max: 225, dur: 1.0, a: 0.62, lw: 7 });
    rings.push({ t: T.chime3, max: 185, dur: 0.9, a: 0.5, lw: 6 });
  }
  if (opts.rings) rings.push(...opts.rings);
  drawClockRings(t, rings);
}

/* sprite-local panic marks: alarm ticks + flying sweat drops */
function ovPanicMarks(w, h, t, strength = 1) {
  if (strength <= 0.02) return;
  ctx.save();
  ctx.globalAlpha *= clamp(strength);
  ctx.globalCompositeOperation = 'lighter';
  const cx = w * 0.57, cy = h * 0.11;
  ctx.strokeStyle = '#ffe49a'; ctx.lineWidth = Math.max(3, h * 0.015); ctx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const a = -2.35 + k * 0.5 + 0.08 * Math.sin(t * 30 + k);
    const r1 = h * 0.075, r2 = h * (0.115 + 0.022 * Math.sin(t * 24 + k));
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  const hw = sprW('base', h);
  const drops = [
    [hw * 0.82, h * 0.12 + 5 * Math.sin(t * 28)],
    [hw * 0.18, h * 0.15 + 5 * Math.cos(t * 25)],
    [hw * 0.78, h * 0.34 + 4 * Math.sin(t * 33 + 1)],
    [hw * 0.22, h * 0.38 + 4 * Math.cos(t * 31 + 2)]
  ];
  for (const [dx, dy] of drops) drawDroplet(dx, dy, h * 0.016, 0.95, 0);
  ctx.restore();
}

/* draw base snowman with any overlays; t is the current film time */
function drawBaseAt(t, x, y, h, o = {}) {
  drawSprite('base', x, y, h, o, (w, hh) => {
    if ((o.closed || 0) > 0.015) { ctx.save(); ctx.globalAlpha *= clamp(o.closed); ovClosedEyes(w, hh, FACE_BASE, {}); ctx.restore(); }
    if ((o.sparkle || 0) > 0.015) ovSparkleEyes(w, hh, FACE_BASE, o.sparkle, t);
    if (o.brows && (o.browsS || 0) > 0.015) ovBrows(w, hh, FACE_BASE, o.brows, o.browsS);
    if ((o.panic || 0) > 0.015) ovPanicMarks(w, hh, t, o.panic);
    if (o.suitcase) ovHangingSuitcase(w, hh, o.swing || 0);
    if (o.post) o.post(w, hh);
  });
}

function drawLampSmoke(t, x, y) {
  const t0 = T.lampOff;
  if (t < t0) return;
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const dt = (t - t0) - i * 0.13;
    if (dt < 0 || dt > 1.7) continue;
    const p = dt / 1.7;
    const px = x + Math.sin(dt * 2.4 + i * 1.7) * 16 + dt * 6 - i * 3;
    const py = y - 8 - dt * 62 + i * 4;
    const r = 9 + 22 * p + 4 * i;
    const a = 0.42 * (1 - p) * smooth(clamp(dt / 0.12));
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(160,170,190,${a})`); g.addColorStop(0.6, `rgba(140,152,176,${a * 0.5})`); g.addColorStop(1, 'rgba(140,152,176,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* ground props for the winter yard; returns lamp state */
function drawOpeningProps(t) {
  /* little wet trail left while marching */
  if (t >= T.march && t < T.portal + 0.2) {
    const curX = t < T.arrive ? lerp(600, 688, seg(t, T.march, T.arrive)) : 688;
    for (let k = 0; k < 7; k++) {
      const px = lerp(600, 688, (k + 0.15) / 7.1);
      if (px < curX - 44) {
        const a = smooth(seg(curX, px + 44, px + 74));
        drawWaterPuddle(px - 10, 678, 11 + 4 * rnd(171, k), 3.4, 0.7 * a, t + k);
      }
    }
  }
  /* gag props fade away behind him as he marches off to the town tree */
  const gf = 1 - smooth(seg(t, 11.35, 12.1));
  /* striped towel rolls out */
  if (t >= T.towel && gf > 0.004) {
    const p = seg(t, T.towel, T.towel + 0.42);
    ctx.save(); ctx.globalAlpha *= gf;
    drawTowel(790, 598, 428, 92, { p, alpha: 1, warm: (t >= T.lampOn && t < T.lampOff) ? 0.55 : 0 });
    ctx.restore();
  }
  /* melting puddle under the lounger / during panic */
  if (t >= T.firstDrip && t < 10.9 && gf > 0.004) {
    const grow = seg(t, T.firstDrip, 9.2);
    const fade = 1 - smooth(seg(t, 9.95, 10.8));
    ctx.save(); ctx.globalAlpha *= gf;
    drawWaterPuddle(776, 670, 18 + 130 * grow, 7 + 24 * grow, 0.86 * fade, t);
    ctx.restore();
  }
  /* sunlamp */
  let lampInfo = { x: 1042, groundY: 664, on: 0, frost: 0, wob: 0, slide: 0 };
  if (t >= T.lampSlide && t < T.portal + 0.2 && gf > 0.004) {
    const slide = (1 - eOut(seg(t, T.lampSlide, T.lampSlide + 0.34))) * 215;
    let on = 0;
    if (t >= T.lampOn) {
      on = smooth(seg(t, T.lampOn, T.lampOn + 0.14));
      if (t < T.lampOn + 0.26) on *= 0.4 + 0.6 * (Math.sin((t - T.lampOn) * 80) > -0.1 ? 1 : 0.25);
      if (t >= T.breath) {
        const f = seg(t, 9.88, T.lampOff);
        on *= (1 - smooth(f)) * (f > 0.02 ? (0.55 + 0.45 * (Math.sin(t * 96) > -0.25 ? 1 : 0.15)) : 1);
      }
      if (t >= T.lampOff) on = 0;
    }
    on *= gf;
    const frost = smooth(seg(t, 9.9, T.lampOff));
    let wob = 0;
    if (t >= 9.92 && t <= T.lampOff + 0.12) wob = 0.045 * Math.sin((t - 9.92) * 64) * (1 - seg(t, 10.02, 10.12));
    lampInfo = { x: 1042 + slide, groundY: 664, on, frost, wob, slide };
    /* contact shadow */
    ctx.save(); ctx.globalAlpha *= gf;
    ellipseShadow(1042 + slide, 667, 52, 11, 0.3, '8,14,38');
    drawSunlamp(t, 1042 + slide, 664, on, frost, { wob });
    ctx.restore();
  }
  /* suitcase pops out of the snow, then waits after arrival */
  if (t >= T.casePop && t < T.caseGrab) {
    const a = popScale(t, T.casePop, 0.17, 0.2);
    ellipseShadow(756, 678, 36 * a, 8 * a, 0.32);
    drawSuitcase(756, 650, 68 * a, 48 * a, -0.06 + 0.04 * Math.sin(t * 18), {});
  }
  if (t >= 12.95 && t < T.portal + 0.2) {
    const u = eOut(seg(t, 12.95, 13.12));
    const y = lerp(622, 654, u);
    ellipseShadow(762, 680, 36, 7.5, 0.32 * u);
    drawSuitcase(762, y, 68, 48, -0.24 * (1 - u), {});
  }
  return lampInfo;
}

/* the acting snowman in the yard (t < portal) */
function drawOpeningCharacter(t) {
  if (t < T.popLounge - 0.02) {
    /* --- 0 - 6.86s: standing in the snow, noticing the window, dreaming --- */
    let rot = 0, dx = 0, dy = 0, sx = 1, sy = 1, closed = 0, sparkle = 0, brows = null, browsS = 0;
    const n = smooth(seg(t, T.notice, 2.0));
    rot = -0.055 * n; dx = -16 * n;
    const tr = smooth(seg(t, 2.45, 2.9)) * (1 - smooth(seg(t, T.bubbleOut, T.bubbleOut + 0.25)));
    if (tr > 0) {
      rot = lerp(rot, -0.03 + 0.034 * Math.sin((t - 2.7) * 1.9), tr);
      dx = lerp(dx, -8, tr);
      sy = 1 + 0.015 * tr * Math.sin(t * 2.6);
    }
    closed = Math.max(win(t, T.blink1, T.blink1 + 0.17, 0.055), win(t, T.blink2, T.blink2 + 0.16, 0.05));
    sparkle = tr * (0.78 + 0.22 * smooth(seg(t, 2.8, 3.3))) + n * 0.35 * (1 - tr);
    if (t > T.bubbleOut) sparkle *= 1 - smooth(seg(t, T.bubbleOut, T.bubbleOut + 0.3));
    /* a tiny sneeze-shiver when the bubble bursts */
    const jolt = pulse(t, T.bubbleOut, T.bubbleOut + 0.28);
    sy -= 0.025 * jolt; rot += 0.02 * jolt;
    const det = smooth(seg(t, 6.26, 6.48));
    if (det > 0) {
      rot = lerp(rot, 0.035, det); dx = lerp(dx, 0, det); sy = lerp(sy, 0.985, det);
      brows = 'determined'; browsS = det; dy = 3 * det; sy -= 0.03 * pulse(t, 6.55, 6.78);
    }
    ellipseShadow(820 + dx * 0.6, 675, 104, 19, 0.37);
    drawBaseAt(t, 820, 676, 370, { rot, dx, dy, sx, sy, closed, sparkle, brows, browsS });

    /* dream bubble */
    if (t >= T.bubbleIn && t < T.bubbleOut + 0.24) {
      const pop = eOut(seg(t, T.bubbleOut, T.bubbleOut + 0.24));
      const sc = popScale(t, T.bubbleIn, 0.45, 0.2) * (1 + 0.16 * pop);
      const al = 1 - smooth(seg(t, T.bubbleOut, T.bubbleOut + 0.2));
      drawDreamBubble(t, 452, 218, 166, 112, sc, al, [794, 374]);
      if (t >= T.bubbleOut) drawSparkBurst(t, T.bubbleOut, 452, 218, 26, 255, ['#fff3c4', '#ffd27a', '#ffc2d2', '#bfe8ff'], 0.85, 7);
    }
    for (let i = 0; i < 4; i++) {
      const t0 = 3.1 + i * 0.62, dt = t - t0; if (dt < 0 || dt > 1.5) continue;
      const hx = 520 + i * 23 + 20 * Math.sin(dt * 2.2 + i * 1.7), hy = 318 - 62 * dt - 10 * i;
      const a = smooth(dt / 0.2) * (1 - smooth((dt - 1.0) / 0.5));
      drawHeart(hx, hy, 12 + 2.4 * i, 0.18 * Math.sin(dt * 3 + i), i % 2 ? '#ff8a96' : '#ff6f7f', a * 0.95);
    }
  } else if (t < T.panic) {
    /* --- 6.86 - 8.82s: beach towel, sunlamp, bliss ... then drips start --- */
    const app = popScale(t, T.popLounge, 0.42, 0.35);
    const wob = smooth(seg(t, T.wobble, T.wobble + 0.18));
    let rot = 0.012 * Math.sin(t * 2.2) + 0.032 * wob * Math.sin(t * 38);
    let sy = 1 + 0.012 * Math.sin(t * 2.7), dx = 2.4 * wob * Math.sin(t * 52), dy = 2 * Math.sin(t * 2.2);
    sy *= 1 - 0.02 * wob;
    ellipseShadow(790, 667, 126, 19, 0.34);
    drawSprite('lounge', 790, 664, 364, { rot, sy: sy * app, sx: app, dx, dy });
    if (wob > 0.05) {
      const hw = sprW('lounge', 364);
      drawDroplet(790 + 0.60 * hw, 664 - 364 + 0.13 * 364 + 7 * Math.sin(t * 30), 10 * wob, 0.95, 0);
    }
    drawDripEvent(t, 8.06, 888, 520, 668, 6.4);
    drawDripEvent(t, 8.34, 846, 566, 670, 5.8);
    drawDripEvent(t, 8.58, 908, 560, 664, 5.2);
    drawDripEvent(t, 8.74, 764, 590, 672, 5.5);
  } else if (t < T.leap) {
    /* --- 8.82 - 9.20s: pop! standing up in a panic --- */
    const dx = Math.sin(t * 74) * 4.6, rot = 0.04 * Math.sin(t * 57), sy = 0.98 + 0.014 * Math.sin(t * 42);
    ellipseShadow(790, 673, 102, 19, 0.35);
    drawBaseAt(t, 790, 674, 367, { dx, rot, sy, panic: 1 });
    drawPoof(t, T.panic, 790, 540, 138, 10, 12, '242,248,255', 0.5);
    drawDripEvent(t, 8.9, 872, 630, 671, 5.4);
  } else if (t < T.land) {
    /* --- 9.20 - 9.38s: leap out of the heat --- */
    const p = seg(t, T.leap, T.land);
    const x = lerp(790, 600, eInOut(p)), yb = 674 - 64 * Math.sin(Math.PI * p), rot = -0.28 * Math.sin(Math.PI * p);
    ellipseShadow(x, 673, 100, 18, 0.3 * (1 - 0.4 * Math.sin(Math.PI * p)));
    drawBaseAt(t, x, yb, 367, { rot, panic: 1 });
  } else if (t < T.restore) {
    /* --- 9.38 - 9.64s: scooping snow and patting himself back together --- */
    const sq = pulse(t, T.pat1 - 0.02, T.pat1 + 0.1) + pulse(t, T.pat2 - 0.02, T.pat2 + 0.1);
    ellipseShadow(600, 673, 102, 19, 0.35);
    drawBaseAt(t, 600, 674, 367, { sy: 1 - 0.055 * sq, rot: 0.018 * Math.sin(t * 45), panic: 0.7, brows: 'determined', browsS: 0.8 });
    drawPoof(t, T.land, 600, 672, 62, 7, 18, '244,250,255', 0.4);
    drawPoof(t, T.pat1, 600, 548, 62, 7, 14, '244,250,255', 0.42);
    drawPoof(t, T.pat2, 604, 532, 74, 7, 16, '244,250,255', 0.42);
    drawPoof(t, T.restore - 0.02, 600, 548, 164, 12, 21, '246,251,255', 0.46);
  } else if (t < 10.15) {
    /* --- 9.64 - 10.15s: restored, shivers, blows frost at the sunlamp --- */
    const sh = 1 - smooth(seg(t, 9.84, 10.04));
    const inh = Math.sin(Math.PI * seg(t, T.inhale, T.breath));
    const blow = smooth(seg(t, T.breath, T.breath + 0.1)) * (1 - smooth(seg(t, T.lampOff - 0.03, T.lampOff + 0.06)));
    const dx = 1.9 * Math.sin(t * 57) * sh + 7 * blow;
    const rot = 0.014 * Math.sin(t * 49) * sh + 0.02 * smooth(seg(t, 9.68, 9.8)) + 0.055 * blow;
    const sx = 1 + 0.045 * inh, sy = 1 + 0.045 * inh - 0.03 * blow;
    ellipseShadow(600, 673, 102, 19, 0.35);
    drawBaseAt(t, 600, 674, 370, {
      dx, rot, sx, sy, brows: 'determined',
      browsS: smooth(seg(t, 9.68, 9.8)) * (1 - smooth(seg(t, T.lampOff - 0.02, T.lampOff + 0.1)))
    });
    for (let i = 0; i < 5; i++) {
      const a = win(t, T.restore + i * 0.04, T.restore + 0.45 + i * 0.05, 0.08);
      if (a > 0.02) drawStar4(540 + 30 * i, 520 - 40 * Math.sin(i * 2.2) + i * 14, 8 * a, t * 2 + i, '#eaf8ff', a, true);
    }
    drawFrostBreath(t, T.breath, 656, 418, 966, 404, 0.4);
    drawPoof(t, T.restore, 600, 548, 64, 9, 21, '246,251,255', 0.4);
  } else if (t < T.march) {
    /* --- 10.15 - 11.3s: sad, clock look, idea, grabs the suitcase --- */
    const sad = smooth(seg(t, 10.15, 10.34)), look = smooth(seg(t, 10.55, 10.74)), idea = smooth(seg(t, 10.84, 10.92));
    const droop = sad * (1 - look) * (1 - idea);
    let rot = -0.05 * droop + 0.02 * Math.sin(t * 5) * droop + 0.055 * look * (1 - idea) + 0.012 * idea;
    let dy = 9 * droop, sy = 1 - 0.055 * droop, dx = -4 * droop + 2 * look * (1 - idea);
    if (look > 0 && idea <= 0.05) sy *= 1 + 0.008 * Math.sin(t * 6);
    const hop = 26 * pulse(t, 10.9, 11.12) + 7 * pulse(t, 11.2, 11.32);
    const yb = 674 - hop;
    const closed = win(t, 10.25, 10.47, 0.06) * (1 - look);
    const carry = t >= T.caseGrab;
    ellipseShadow(600, 673, 102 - 54 * hop / 26, 19, 0.35 - 0.07 * hop / 26);
    drawBaseAt(t, 600, yb, 370, {
      rot, dx, dy, sx: 1, sy, closed, sparkle: 0.3 * look * (1 - idea),
      brows: idea > 0.1 ? 'determined' : null, browsS: idea,
      suitcase: carry, swing: 0.1 * Math.sin(t * 14)
    });
    drawIdeaSpark(t, T.idea, 628, 298, 1.0);
    drawPoof(t, 10.26, 642, 508, 44, 6, 24, '234,244,255', 0.75);
    drawPoof(t, T.casePop, 756, 652, 56, 7, 26, '242,248,255', 0.4);
    if (carry) drawPoof(t, T.caseGrab, 756, 600, 32, 5, 28, '242,248,255', 0.32);
  } else if (t < T.arrive) {
    /* --- 11.3 - 12.9s: march to the New Year tree with his suitcase --- */
    const p = seg(t, T.march, T.arrive);
    const x = lerp(600, 688, p), stepPhase = (t - T.march) * TAU * 2.15;
    const hop = Math.abs(Math.sin(stepPhase)) * 11;
    const yb = 674 - hop, rot = Math.sin(stepPhase) * 0.062, sy = 1 + 0.024 * Math.sin(stepPhase * 2);
    ellipseShadow(x, 673, 100 - 15 * hop / 11, 18, 0.35 - 0.05 * hop / 11);
    drawBaseAt(t, x, yb, 370, {
      rot, sy, brows: 'determined', browsS: 0.75 * smooth(seg(t, T.march, T.march + 0.2)),
      suitcase: t >= T.caseGrab, swing: 0.24 * Math.sin(stepPhase + 0.7)
    });
    const lp = stepPhase / Math.PI, frac = lp - Math.floor(lp);
    if (frac < 0.32) drawPoof(t, t - frac / 2.15, x - 26, 674, 25, 4, 31, '244,250,255', 0.35);
  } else {
    /* --- 12.9 - 16.35s: under the clock: look up, wish, midnight, magic --- */
    const x = 688, un = 370, y = 674;
    let yb = y, rot = 0, dx = 0, sy = 1 - 0.05 * pulse(t, T.arrive, T.arrive + 0.16), sx = 1, closed = 0, sparkle = 0;
    const look = smooth(seg(t, 13.05, 13.28));
    rot = 0.055 * look; dx = 4 * look; sparkle = 0.28 * look;
    const wish = smooth(seg(t, T.wish - 0.06, T.wish + 0.12));
    if (wish > 0) {
      rot = lerp(rot, 0.016 * Math.sin((t - T.wish) * 5.4), wish);
      dx = lerp(dx, 0, wish); sy = lerp(sy, 1 - 0.03 * wish, wish);
      sparkle *= (1 - wish);
      closed = wish * (1 - smooth(seg(t, T.midnight - 0.06, T.midnight)));
    }
    if (t >= T.midnight) {
      closed = 0; sparkle = 0.92 * smooth(seg(t, T.midnight, T.midnight + 0.1));
      const hop = 32 * pulse(t, T.midnight, T.midnight + 0.32) + 22 * pulse(t, 14.72, 14.98) + 10 * pulse(t, T.chime3 - 0.02, T.chime3 + 0.2);
      yb = y - hop;
      rot = 0.03 * Math.sin((t - T.midnight) * 7.5) * (1 - smooth(seg(t, T.swirl, T.swirl + 0.4)));
    }
    const lift = eInOut(seg(t, T.swirl + 0.35, T.portal - 0.05));
    if (lift > 0) {
      yb -= 70 * lift; dx += 12 * lift;
      rot += 0.045 * Math.sin((t - T.swirl) * 4.6) * lift + 0.06 * lift * Math.sin((t - 15.5) * 6.2);
      sy *= 1 + 0.02 * Math.sin(t * 7.2); sparkle = 1;
    }
    ellipseShadow(x + dx * 0.6, 673, 104 - 22 * lift, 19, 0.35 * (1 - 0.55 * lift));
    drawBaseAt(t, x + dx, yb, un, { rot, sy, sx, closed, sparkle });

    /* wishing sparkles spiral up around him */
    if (t >= T.wish - 0.08 && t < T.midnight) {
      const a = smooth(seg(t, T.wish - 0.08, T.wish + 0.1));
      for (let i = 0; i < 10; i++) {
        const ang = t * (1.8 + 0.3 * (i % 3)) + i * 0.7, r = 64 + 28 * Math.sin(t * 2 + i);
        const px = 702 + Math.cos(ang) * r;
        const py = 652 - 140 * (((t - T.wish) * 0.55 + i * 0.13) % 1);
        drawStar4(px, py, 7 + 3 * Math.sin(t * 5 + i), ang, '#ffe7a4', 0.85 * a, true);
      }
    }
    /* little hearts of midnight joy */
    for (let i = 0; i < 3; i++) {
      const dt = t - (T.midnight + 0.1 + i * 0.28);
      if (dt > 0 && dt < 1.2) drawHeart(660 + i * 34 + 16 * Math.sin(dt * 3 + i), 330 - 48 * dt, 11 + 2 * i, 0.2 * Math.sin(dt * 4 + i), i ? '#ffd27a' : '#ff8192', smooth(dt / 0.15) * (1 - smooth((dt - 0.8) / 0.4)));
    }
  }
}

/* full winter opening scene, screen-space layers included */
function drawWinterOpening(t) {
  const cam = camWinter(t);
  ctx.save(); applyCam(cam);
  drawWinterBackdropWorld(t);
  const lampInfo = drawOpeningProps(t);
  drawOpeningCharacter(t);
  if (lampInfo.on > 0.01) drawSunlampBeam(t, lampInfo.x - 80, lampInfo.groundY - 258, lampInfo.on * 0.95);
  if (t >= T.lampOff) drawLampSmoke(t, lampInfo.x - 72, lampInfo.groundY - 258);
  drawSparkBurst(t, 10.02, lampInfo.x - 72, lampInfo.groundY - 258, 14, 74, ['#dff4ff', '#ffffff', '#bfe4ff'], 0.7, 33);
  ctx.restore();

  /* screen-space: window rays, fireworks, snow, gold swirl */
  drawWindowRays(t, cam, 0.9 * (1 - 0.45 * smooth(seg(t, 6.3, 7.0))));
  const fw = [
    [14.3, 492, 132, 156, '#ffd45e', '#ff8a5c', 1],
    [14.76, 742, 126, 150, '#7fe6ff', '#ffd45e', 2],
    [15.2, 1182, 172, 140, '#ff9cc4', '#ffd45e', 3],
    [15.56, 462, 168, 136, '#ffd45e', '#9af0c8', 4]
  ];
  for (const [t0, x, y, sz, c1, c2, sd] of fw) drawFirework(t, t0, x, y, sz, c1, c2, sd, 1.05);
  drawSnowfall(t, { count: 64, seed: 3, t0: 0, vmin: 30, vmax: 74, smin: 1.1, smax: 3.0, alpha: 0.95, wind: -14, sway: 12 });
  drawBokehSnow(t, 7, 0.13, 5);
  if (t >= T.swirl) {
    const pw = smooth(seg(t, T.swirl, T.swirl + 1.05)) * (0.84 + 0.16 * smooth(seg(t, 16.0, T.portal)));
    const [sx, sy] = w2s(cam, 700, 545);
    drawGoldSwirl(t, sx, sy, pw, T.swirl);
  }
  if (t < T.fadeIn) writeFade(1 - smooth(seg(t, 0, T.fadeIn)), '4,8,20');
}

/* 16.35 - 18.1s: midnight magic opens a portal into summer */
function drawWinterPortal(t) {
  const cam = camWinter(t);
  ctx.save(); applyCam(cam);
  drawWinterBackdropWorld(t);
  /* his little suitcase waits by the tree while the magic takes him */
  ellipseShadow(762, 680, 36, 7.5, 0.32);
  drawSuitcase(762, 654, 68, 48, 0);
  ctx.restore();

  drawSnowfall(t, { count: 46, seed: 3, t0: 0, vmin: 30, vmax: 74, smin: 1.1, smax: 3.0, alpha: 0.95, wind: -14, sway: 12 });
  ctx.fillStyle = 'rgba(8,12,42,.17)'; ctx.fillRect(0, 0, W, H);

  const p = clamp((t - T.portal) / (T.summer - T.portal));
  const pe = eInOut(p);
  const cx = lerp(642, 645, pe), cy = lerp(413, 477, pe);
  const R = 24 + 1150 * Math.pow(p, 0.9);
  drawPortalOpening(t, cx, cy, R, camSummer(T.summer));
  const pw = 0.95 + 0.2 * Math.pow(Math.abs(Math.sin(t * 5.2)), 2);
  drawGoldSwirl(t, cx, cy, pw, T.swirl);
  /* the snowman spins inside the magic, carried to summer */
  const spin = eInOut(p) * TAU * 2;
  const sh = lerp(370, 388, pe) * (1 - 0.07 * Math.sin(Math.PI * p));
  drawBaseAt(t, cx, cy, sh, { ax: 0.5, ay: 0.5, rot: spin + 0.08 * Math.sin(t * 7), sparkle: 1 });
  drawSeasonOrbit(t, cx, cy, R, p);
  const fl = smooth(seg(p, 0.82, 0.95)) * (1 - smooth(seg(p, 0.955, 1.0)));
  if (fl > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,244,214,${0.82 * fl})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}

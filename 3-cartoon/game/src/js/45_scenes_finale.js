/* ==========================================================================
   Finale (32.1 - 38.6s): the cloud snowman flies home and shakes a white
   New Year down onto the town, the tree and the children.
   ========================================================================== */

/* screen-space firework bursts for the finale: [t0, x, y, size, c1, c2, seed] */
const FINAL_FW = [
  [32.95, 262, 160, 140, '#ffd45e', '#ff8a5c', 31],
  [33.6, 1010, 148, 150, '#7fe6ff', '#ffd45e', 32],
  [34.72, 286, 150, 140, '#ff9cc4', '#ffd45e', 33],
  [35.45, 1006, 158, 150, '#ffd45e', '#9af0c8', 34],
  [36.15, 1216, 194, 130, '#7fe6ff', '#ff9cc4', 35],
  [37.15, 292, 156, 152, '#ffd45e', '#ff7fa0', 36],
  [38.0, 998, 146, 142, '#ffd45e', '#7fe6ff', 37]
];

function finalCloudState(t) {
  let cx = 690, cy = 158, h = 266, rot = 0, sx = 1, sy = 1, alpha = 1;
  if (t < T.homeArrive) {
    const p = eOut(seg(t, 32.1, T.homeArrive));
    cx = lerp(-170, 690, p); cy = lerp(104, 158, p) - 26 * Math.sin(Math.PI * p);
    rot = lerp(-0.22, 0.0, p); alpha = smooth(seg(t, 32.1, 32.24));
  } else {
    const b = t - T.homeArrive;
    cx = 690 + 10 * Math.sin(b * 1.15); cy = 158 + 6 * Math.sin(b * 1.8); rot = 0.03 * Math.sin(b * 1.4);
    /* anticipation puff-up before the shake */
    const puff = smooth(seg(t, 33.05, 33.22)) * (1 - smooth(seg(t, 33.3, 33.42)));
    sx = 1 + 0.075 * puff; sy = 1 - 0.07 * puff;
    /* the big shake */
    const sh = smooth(seg(t, T.shake, 33.47)) * (1 - smooth(seg(t, 33.82, 34.08)));
    const w = (t - T.shake) * TAU * 6.6;
    rot += 0.09 * sh * Math.sin(w);
    sx *= 1 + 0.06 * sh * Math.sin(w);
    sy *= 1 - 0.05 * sh * Math.sin(w + 0.6);
    cx += 7 * sh * Math.sin(w);
    cy += 3 * sh * Math.sin(w * 2);
    /* reaction to the waving girl */
    const wave = win(t, 35.05, 35.9, 0.2);
    cx += 14 * wave; cy += 9 * wave + 6 * wave * Math.sin((t - 35.05) * TAU * 2.2);
    rot += 0.07 * wave;
    const late = win(t, 36.3, 38.7, 0.5);
    rot += 0.026 * late * Math.sin((t - 36.3) * 3.2); cy += 3 * late * Math.sin((t - 36.3) * 4.1);
  }
  return { cx, cy, h, rot, sx, sy, alpha };
}

function drawFinale(t) {
  const cam = camFinal(t);
  ctx.save(); applyCam(cam);
  drawWinterBackdropWorld(t, { twinkle: 1.3, rings: [{ t: T.homeArrive, max: 150, dur: 1.0, a: 0.45, lw: 5 }] });

  /* fresh snow glow spreading over the square */
  const acc = smooth(seg(t, 34.1, 37.4));
  ctx.save();
  ctx.translate(655, 676); ctx.scale(1, 0.27);
  const gg = ctx.createRadialGradient(0, 0, 10, 0, 0, 520);
  gg.addColorStop(0, `rgba(226,242,255,${0.34 * acc})`);
  gg.addColorStop(0.55, `rgba(205,228,255,${0.17 * acc})`);
  gg.addColorStop(1, 'rgba(205,228,255,0)');
  ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 520, 0, TAU); ctx.fill();
  ctx.restore();

  /* cloud snowman overhead */
  const c = finalCloudState(t);
  if (c.alpha > 0.004) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    softGlow(c.cx, c.cy, c.h * 0.9, '210,232,255', 0.2 * c.alpha);
    ctx.restore();
    const spark = Math.max(
      0.9 * win(t, 33.35, 34.05, 0.12),
      0.8 * win(t, 35.1, 35.85, 0.16),
      0.45 * smooth(seg(t, 32.58, 32.8))
    );
    drawSprite('cloud', c.cx, c.cy, c.h, { ax: 0.5, ay: 0.5, rot: c.rot, sx: c.sx, sy: c.sy, alpha: c.alpha }, (w, hh) => {
      if (spark > 0.02) ovSparkleEyes(w, hh, FACE_CLOUD, spark, t);
    });
    drawSparkBurst(t, T.homeArrive, 690, 158, 20, 160, ['#fff3c4', '#ffe0a0', '#ffffff'], 0.85, 71);
    drawPoof(t, 33.06, c.cx, c.cy, 70, 6, 73, '238,246,255', 0.4);
    drawPoof(t, 33.24, c.cx, c.cy, 78, 6, 75, '238,246,255', 0.4);
    drawSparkBurst(t, T.shake, c.cx, c.cy + 20, 16, 150, ['#ffffff', '#ffe9b0', '#cfeaff'], 0.75, 77);
    /* warm little hearts drifting from the cloud to the kids */
    for (let i = 0; i < 3; i++) {
      const dt = t - (35.12 + i * 0.3);
      if (dt > 0 && dt < 1.35) {
        const p = dt / 1.35;
        drawHeart(lerp(668 + i * 26, 640 + i * 30, p), 330 + 44 * p, 11 - 1.5 * i, 0.2 * Math.sin(dt * 4 + i), i === 1 ? '#ffd27a' : '#ff8b98', smooth(dt / 0.18) * (1 - smooth((p - 0.65) / 0.35)));
      }
    }
  }

  /* children under the tree */
  drawKids(t);
  /* snow catching on the kids' shoulders and drifting into little glints */
  ctx.restore();

  /* screen-space fireworks over the town */
  if (t >= 32.6) for (const [t0, x, y, sz, c1, c2, sd] of FINAL_FW) drawFirework(t, t0, x, y, sz, c1, c2, sd, 1.0);

  /* screen-space snow released from the cloud */
  const [ex, ey] = w2s(cam, c.cx, c.cy + c.h * 0.34);
  if (t >= T.snowStart) {
    drawEmitSnow(t, T.snowStart, ex, ey, 220, 1.0);
    drawSnowfall(t, { count: 44, seed: 9, t0: T.snowStart, vmin: 70, vmax: 150, smin: 1.5, smax: 3.6, alpha: 0.86, wind: -32, sway: 18, fadeIn: 0.8 });
    drawBokehSnow(t, 9, 0.17 * smooth(seg(t, T.snowStart, 34.4)), 12);
  }
  /* finishing the flash from the sky-crossing, then a gentle golden-white close */
  if (t < 32.3) writeFade(0.86 * (1 - smooth(seg(t, 32.1, 32.28))), '236,246,255');
  writeFade(smooth(seg(t, 38.05, 38.6)) * 0.2, '255,240,208');
}

/* ==========================================================================
   New Year midnight magic: golden swirl, season-portal and its orbiting
   snowflakes, petals, leaves and suns.
   ========================================================================== */

function drawGoldSwirl(t, cx, cy, power, t0) {
  if (power <= 0.01) return;
  const tt = t - t0;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  softGlow(cx, cy, 350 * power, '255,200,104', 0.2 * power);
  /* spiral ribbons, drawn segment by segment so they taper */
  const arms = 5;
  for (let k = 0; k < arms; k++) {
    let px = 0, py = 0;
    for (let j = 0; j <= 26; j++) {
      const u = j / 26;
      const r = (30 + 340 * u) * power;
      const ang = k * TAU / arms + tt * (1.5 + 0.7 * power) + u * 4.5;
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r * 0.88;
      if (j > 0) {
        ctx.strokeStyle = `rgba(255,214,122,${0.34 * power * (1 - 0.7 * u)})`;
        ctx.lineWidth = lerp(7, 1.4, u);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
      }
      px = x; py = y;
    }
  }
  /* orbiting pieces */
  for (let i = 0; i < 58; i++) {
    const base = rnd(151, i) * TAU, rf = 0.22 + 0.86 * rnd(153, i), sp = 1.7 + 2.3 * rnd(155, i);
    const ang = base + tt * sp;
    const r = rf * 342 * power;
    const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r * 0.86;
    const pop = smooth(clamp((power - rf * 0.35) * 2.2));
    if (pop <= 0.02) continue;
    const tw = 0.68 + 0.32 * Math.sin(tt * 7 + i * 1.9);
    const size = (4.5 + 7.5 * rnd(157, i)) * pop;
    const al = power * tw;
    switch (i % 5) {
      case 0: drawStar4(x, y, size * 1.5, tt * 1.2 + i, '#ffe9a6', al, true); break;
      case 1: drawSnowflake(x, y, size * 1.1, al * 0.9, '240,250,255', ang + tt, 1.5); break;
      case 2: {
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang * 1.4 + i); ctx.globalAlpha = al * 0.9;
        ctx.fillStyle = i % 3 ? '#ffc2cf' : '#ffd98e';
        ctx.beginPath(); ctx.ellipse(0, 0, size * 1.35, size * 0.58, 0, 0, TAU); ctx.fill(); ctx.restore();
        break;
      }
      case 3: softGlow(x, y, size * 2.1, '255,232,160', al * 0.8); break;
      default: {
        softGlow(x, y, size * 2.6, '255,180,90', al * 0.6);
        ctx.fillStyle = `rgba(255,228,152,${al})`; ctx.beginPath(); ctx.arc(x, y, size * 0.55, 0, TAU); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function wavePortalPath(cx, cy, R, t) {
  ctx.beginPath();
  const N = 150;
  for (let i = 0; i <= N; i++) {
    const a = i / N * TAU;
    const rr = R * (1 + 0.034 * Math.sin(9 * a + t * 2.6) + 0.016 * Math.sin(15 * a - t * 3.4));
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

function drawPortalOpening(t, cx, cy, R, camIn) {
  if (R <= 1) return;
  /* the magic hole: inside it, summer is already waiting */
  ctx.save();
  wavePortalPath(cx, cy, R, t);
  ctx.clip();
  ctx.save();
  applyCam(camIn);
  drawSummerBackdropWorld(t, camIn, true);
  ctx.restore();
  ctx.restore();
  /* glowing rim */
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  wavePortalPath(cx, cy, R, t);
  ctx.strokeStyle = 'rgba(255,206,110,.34)'; ctx.lineWidth = 26; ctx.lineJoin = 'round'; ctx.stroke();
  wavePortalPath(cx, cy, R, t);
  ctx.strokeStyle = 'rgba(255,248,224,.96)'; ctx.lineWidth = 6.5; ctx.lineJoin = 'round'; ctx.stroke();
  const inner = 0.945 + 0.012 * Math.sin(t * 5);
  wavePortalPath(cx, cy, R * inner, t + 0.7);
  ctx.strokeStyle = 'rgba(255,226,150,.55)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}

function drawSeasonOrbit(t, cx, cy, R, p) {
  ctx.save();
  const N = 64;
  for (let i = 0; i < N; i++) {
    const base = rnd(161, i) * TAU, rf = 0.52 + 0.62 * rnd(163, i), sp = 1.3 + 2.5 * rnd(165, i);
    const vis = clamp((p * 1.35 - (rf - 0.52) / 0.62) * 3.2);
    if (vis <= 0.02) continue;
    const ang = base + t * sp * 1.7;
    const rad = R * rf;
    const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad * 0.9;
    const fade = vis * (0.72 + 0.28 * Math.sin(t * 8 + i * 1.3));
    const size = (7 + 10 * rnd(167, i)) * (0.55 + 0.55 * Math.sin(Math.PI * clamp(p)));
    /* short motion tail */
    const a2 = ang - 0.11;
    ctx.strokeStyle = `rgba(255,240,205,${0.22 * fade})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a2) * rad, cy + Math.sin(a2) * rad * 0.9); ctx.lineTo(x, y); ctx.stroke();
    switch (i % 6) {
      case 0: drawSnowflake(x, y, size * 1.15, fade, '242,250,255', ang + t, 1.8); break;
      case 1: drawSnowflake(x, y, size * 0.9, fade * 0.9, '255,236,190', -ang + t, 1.6); break;
      case 2: {
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang * 1.3 + t * 2); ctx.globalAlpha = fade * 0.95;
        ctx.fillStyle = i % 2 ? '#ffc0cf' : '#ffd3dd';
        ctx.beginPath(); ctx.ellipse(0, 0, size * 1.5, size * 0.64, 0, 0, TAU); ctx.fill(); ctx.restore();
        break;
      }
      case 3: {
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang + Math.sin(t * 3 + i) * 0.5); ctx.globalAlpha = fade * 0.95;
        ctx.fillStyle = i % 2 ? '#8fd36a' : '#ffd166';
        ctx.beginPath(); ctx.moveTo(-size, 0); ctx.quadraticCurveTo(0, -size * 0.9, size, 0); ctx.quadraticCurveTo(0, size * 0.9, -size, 0); ctx.fill(); ctx.restore();
        break;
      }
      case 4: drawStar4(x, y, size * 1.55, ang + t * 2, '#ffe9a4', fade, true); break;
      default: {
        /* tiny sun */
        softGlow(x, y, size * 3.0, '255,196,92', fade * 0.75);
        ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2.2 + i); ctx.globalAlpha = fade;
        ctx.fillStyle = '#ffd66e'; ctx.beginPath(); ctx.arc(0, 0, size * 0.72, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ffd66e'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        for (let k = 0; k < 8; k++) { const a = k * TAU / 8; ctx.beginPath(); ctx.moveTo(Math.cos(a) * size * 1.05, Math.sin(a) * size * 1.05); ctx.lineTo(Math.cos(a) * size * 1.55, Math.sin(a) * size * 1.55); ctx.stroke(); }
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

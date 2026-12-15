/* ==========================================================================
   The children who gather under the New Year tree in the finale.
   Stylised back-view storybook kids drawn with gradients and warm rim light.
   ========================================================================== */

const KID_CREAM = '#f6ead2';
const KIDS = [
  { id: 'blue',   x: 512, y: 688, s: 0.95, phase: 0.2, coat: '#3a6f92', hat: '#e7b24a', pom: '#fff2dc', hair: '#3a2a26', mitten: '#f0c04e', kind: 'beanie' },
  { id: 'red',    x: 586, y: 683, s: 1.02, phase: 1.25, coat: '#b2423a', hat: '#2f7d68', pom: '#f7e7c1', hair: '#4a2f22', mitten: '#f4d35e', kind: 'beanie' },
  { id: 'yellow', x: 664, y: 692, s: 1.04, phase: 2.15, coat: '#e6ac3c', hat: '#f6ead6', pom: '#d84f47', hair: '#5a3523', mitten: '#d84f47', kind: 'girl' },
  { id: 'teal',   x: 738, y: 696, s: 0.90, phase: 3.05, coat: '#2f8a7a', hat: '#e27944', pom: '#fff2dc', hair: '#2e2422', mitten: '#f6c65a', kind: 'beanie' }
];

function kidArmTargets(mode, wave) {
  if (mode === 'catch') {
    return {
      L: { h: [-10 + 2 * Math.sin(wave * 2), -151 + 3 * Math.sin(wave * 2.3)], b: [-17, 3] },
      R: { h: [10 - 2 * Math.sin(wave * 2), -151 + 3 * Math.cos(wave * 2.1)], b: [17, 3] }
    };
  }
  if (mode === 'oneUp') {
    return {
      L: { h: [-34 + 5 * Math.sin(wave), -115 + 4 * Math.cos(wave * 1.3)], b: [-9, 8] },
      R: { h: [33 + 10 * Math.sin(wave * 2.0), -152 + 5 * Math.sin(wave * 2.0 + 0.4)], b: [11, 4] }
    };
  }
  return {
    L: { h: [-38 + 6 * Math.sin(wave), -132 + 4 * Math.sin(wave * 1.3)], b: [-7, 5] },
    R: { h: [38 + 6 * Math.sin(wave + 1.6), -132 + 4 * Math.cos(wave * 1.2)], b: [7, 5] }
  };
}

function calcKidPose(k, i, t) {
  const pose = { jump: 0, rot: 0, sx: 1, cap: 0, snowflake: 0, wave: 0, waveB: 0, wB: 0, modeB: 'cheer' };
  const start = T.shake + 0.12;
  const active = smooth(seg(t, start, start + 0.32));
  const ph = (t - start) * TAU / 1.132 + k.phase;
  pose.jump = active * (7 + 13 * Math.abs(Math.sin(ph)));
  pose.rot = active * 0.05 * Math.sin(ph);
  pose.wave = (t - start) * 9.5 + k.phase;
  if (k.id === 'blue') {
    pose.jump += 12 * pulse(t, 33.8, 34.25) + 16 * pulse(t, 36.2, 36.8) + 11 * pulse(t, 37.3, 37.75);
  }
  if (k.id === 'red') {
    pose.wB = smooth(seg(t, 34.0, 34.25)) * (1 - smooth(seg(t, 35.55, 35.85)));
    pose.modeB = 'catch';
    pose.jump *= (1 - 0.45 * pose.wB);
    pose.rot += 0.055 * pose.wB * Math.sin((t - 34) * 4.2);
  }
  if (k.id === 'yellow') {
    pose.wB = smooth(seg(t, 34.72, 34.98)) * (1 - smooth(seg(t, 35.82, 36.1)));
    pose.modeB = 'oneUp';
    pose.jump += 24 * pulse(t, 35.04, 35.46) + 10 * pulse(t, 35.9, 36.25) + 12 * pulse(t, 37.0, 37.4);
    pose.rot += 0.045 * pose.wB * Math.sin((t - 34.8) * 6);
    pose.snowflake = pose.wB;
  }
  if (k.id === 'teal') {
    const p = seg(t, 34.42, 35.02);
    if (p > 0 && p < 1) { pose.sx = Math.cos(p * TAU); pose.rot += 0.1 * Math.sin(p * TAU); pose.jump += 13 * Math.sin(p * Math.PI); }
  }
  pose.waveB = pose.wave + 3.4 * Math.sin(t * 8.5) * pose.wB;
  pose.cap = smooth(seg(t, 35.0 + i * 0.32, 36.5 + i * 0.32));
  return pose;
}

function drawKidArm(k, sh, target, side) {
  const hand = target.h, bias = target.b;
  const mx = (sh[0] + hand[0]) / 2 + bias[0], my = (sh[1] + hand[1]) / 2 + bias[1];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = darken(k.coat, 0.34); ctx.lineWidth = 14.5;
  ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.quadraticCurveTo(mx, my, hand[0], hand[1]); ctx.stroke();
  const ag = ctx.createLinearGradient(sh[0], sh[1], hand[0], hand[1]);
  ag.addColorStop(0, darken(k.coat, 0.05)); ag.addColorStop(1, lighten(k.coat, 0.24));
  ctx.strokeStyle = ag; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.quadraticCurveTo(mx, my, hand[0], hand[1]); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,236,200,.34)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(sh[0] - side * 1.5, sh[1] - 4); ctx.quadraticCurveTo(mx - side * 1.5, my - 4, hand[0], hand[1] - 4); ctx.stroke();
  /* cuff */
  const dx = hand[0] - mx, dy = hand[1] - my, dl = Math.hypot(dx, dy) || 1;
  const nx = dx / dl, ny = dy / dl;
  ctx.fillStyle = KID_CREAM; ctx.beginPath(); ctx.arc(hand[0] - nx * 7, hand[1] - ny * 7, 6.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,60,.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  /* mitten */
  const mg = ctx.createRadialGradient(hand[0] - 2, hand[1] - 3, 1, hand[0], hand[1], 10);
  mg.addColorStop(0, lighten(k.mitten, 0.35)); mg.addColorStop(0.6, k.mitten); mg.addColorStop(1, darken(k.mitten, 0.22));
  ctx.fillStyle = mg; ctx.strokeStyle = darken(k.mitten, 0.42); ctx.lineWidth = 1.8;
  const ma = Math.atan2(ny, nx) + Math.PI / 2;
  ctx.beginPath(); ctx.ellipse(hand[0], hand[1], 9.2, 8.3, ma, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(hand[0] + side * 5.2 - nx * 1.5, hand[1] + 2.2, 4.2, 3.5, 0.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.3)';
  ctx.beginPath(); ctx.ellipse(hand[0] - 2.5, hand[1] - 3, 3.4, 2.1, -0.5, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawKid(k, i, t) {
  const p = calcKidPose(k, i, t);
  const s = k.s;
  ellipseShadow(k.x, k.y + 2, 36 * s, 9.5 * s, Math.max(0.14, 0.4 - p.jump * 0.004), '8,14,38');
  ctx.save();
  ctx.translate(k.x, k.y - p.jump);
  ctx.rotate(p.rot);
  ctx.scale(s * p.sx, s);
  const coat = k.coat, hat = k.hat;

  /* legs + boots */
  ctx.fillStyle = '#2d2c40';
  rr(-16, -32, 12, 22, 4); ctx.fill(); rr(4, -32, 12, 22, 4); ctx.fill();
  for (const bx of [-18, 1]) {
    rr(bx, -11, 17, 13, 5.5);
    const bgr = ctx.createLinearGradient(0, -11, 0, 2);
    bgr.addColorStop(0, '#4a3f58'); bgr.addColorStop(1, '#231f31');
    ctx.fillStyle = bgr; ctx.fill();
    ctx.strokeStyle = 'rgba(8,10,24,.5)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(255,220,170,.2)'; rr(bx + 2, -10, 13, 3, 1.5); ctx.fill();
  }

  /* coat */
  ctx.beginPath();
  ctx.moveTo(-23, -89);
  ctx.bezierCurveTo(-28, -85, -30, -72, -31, -56);
  ctx.lineTo(-34, -23);
  ctx.bezierCurveTo(-34.5, -16, -29, -12, -23, -12);
  ctx.lineTo(23, -12);
  ctx.bezierCurveTo(29, -12, 34.5, -16, 34, -23);
  ctx.lineTo(31, -56);
  ctx.bezierCurveTo(30, -72, 28, -85, 23, -89);
  ctx.closePath();
  const cg = ctx.createLinearGradient(26, -92, -24, -8);
  cg.addColorStop(0, lighten(coat, 0.42));
  cg.addColorStop(0.42, lighten(coat, 0.08));
  cg.addColorStop(0.78, coat);
  cg.addColorStop(1, darken(coat, 0.38));
  ctx.fillStyle = cg; ctx.fill();
  ctx.strokeStyle = darken(coat, 0.58); ctx.lineWidth = 2; ctx.globalAlpha = 0.55; ctx.stroke(); ctx.globalAlpha = 1;
  /* warm rim light along the right side */
  ctx.strokeStyle = 'rgba(255,232,180,.5)'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(25, -82); ctx.quadraticCurveTo(31, -60, 33.5, -26); ctx.stroke();
  /* back seam + little pocket fold */
  ctx.strokeStyle = 'rgba(20,20,40,.22)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -82); ctx.lineTo(0, -24); ctx.stroke();
  /* fur hem */
  rr(-34.5, -24, 69, 11.5, 5.5);
  const fg = ctx.createLinearGradient(0, -24, 0, -12);
  fg.addColorStop(0, '#fff8e8'); fg.addColorStop(1, '#e2cfae');
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(110,80,50,.38)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = 'rgba(150,110,70,.18)';
  for (let j = 0; j < 7; j++) { ctx.beginPath(); ctx.arc(-27 + j * 9, -17 + 1.2 * Math.sin(j * 2), 1.5, 0, TAU); ctx.fill(); }

  /* braids for the girl, lying over the back of her coat */
  if (k.kind === 'girl') {
    for (const side of [-1, 1]) {
      const sw = 5 * Math.sin(t * 5.2 + side * 1.3 + i);
      const pts = [[side * 20, -100], [side * 24, -88 + sw * 0.25], [side * 26 + sw * 0.4, -77], [side * 25 + sw * 0.7, -67], [side * 22 + sw, -58]];
      for (let j = 0; j < pts.length; j++) {
        const [bx, by] = pts[j], br = 7.6 - j * 0.85;
        const bg = ctx.createRadialGradient(bx - 2, by - 2, 0.5, bx, by, br + 1);
        bg.addColorStop(0, lighten(k.hair, 0.42)); bg.addColorStop(1, k.hair);
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(30,18,12,.45)'; ctx.lineWidth = 1.3; ctx.stroke();
      }
      ctx.fillStyle = k.mitten;
      ctx.strokeStyle = 'rgba(70,20,24,.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(side * 21 + sw, -53, 6.2, 4, side * 0.5, 0, TAU); ctx.fill(); ctx.stroke();
    }
  }

  /* arms */
  const A = kidArmTargets('cheer', p.wave), B = kidArmTargets(p.modeB, p.waveB);
  const Lh = [lerp(A.L.h[0], B.L.h[0], p.wB), lerp(A.L.h[1], B.L.h[1], p.wB)];
  const Rh = [lerp(A.R.h[0], B.R.h[0], p.wB), lerp(A.R.h[1], B.R.h[1], p.wB)];
  const Lb = [lerp(A.L.b[0], B.L.b[0], p.wB), lerp(A.L.b[1], B.L.b[1], p.wB)];
  const Rb = [lerp(A.R.b[0], B.R.b[0], p.wB), lerp(A.R.b[1], B.R.b[1], p.wB)];
  drawKidArm(k, [-23, -80], { h: Lh, b: Lb }, -1);
  drawKidArm(k, [23, -80], { h: Rh, b: Rb }, 1);
  /* snowflake resting on the girl's upraised mitten */
  if (p.snowflake > 0.02) {
    const fx = Rh[0] + 1, fy = Rh[1] - 12;
    softGlow(fx, fy, 30, '255,244,200', 0.45 * p.snowflake);
    drawSnowflake(fx, fy, 13.5, p.snowflake, '250,253,255', t * 1.4 + 0.2, 2.4, true);
    drawStar4(fx, fy, 8.5 * (0.85 + 0.15 * Math.sin(t * 8)), t * 0.8, '#fff6d6', p.snowflake, true);
  }

  /* scarf band peeking under the head */
  rr(-19, -95, 38, 10, 5); ctx.fillStyle = darken(k.mitten, 0.08); ctx.fill();
  ctx.strokeStyle = 'rgba(30,16,20,.35)'; ctx.lineWidth = 1.3; ctx.stroke();

  /* head / hair */
  const hg = ctx.createRadialGradient(8, -124, 2, -2, -110, 27);
  hg.addColorStop(0, lighten(k.hair, 0.5)); hg.addColorStop(0.55, k.hair); hg.addColorStop(1, darken(k.hair, 0.3));
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, -111, 23.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(16,12,16,.55)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,226,170,.35)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(0, -111, 21.5, -1.25, 0.15); ctx.stroke();

  /* knitted beanie */
  ctx.beginPath();
  ctx.moveTo(-24, -117);
  ctx.bezierCurveTo(-24, -134, -13, -144, 0, -144);
  ctx.bezierCurveTo(13, -144, 24, -134, 24, -117);
  ctx.closePath();
  const hg2 = ctx.createLinearGradient(22, -144, -20, -114);
  hg2.addColorStop(0, lighten(hat, 0.42)); hg2.addColorStop(0.5, hat); hg2.addColorStop(1, darken(hat, 0.28));
  ctx.fillStyle = hg2; ctx.fill();
  ctx.strokeStyle = darken(hat, 0.5); ctx.lineWidth = 1.9; ctx.stroke();
  /* knit ribs */
  ctx.strokeStyle = 'rgba(40,26,20,.18)'; ctx.lineWidth = 1.4;
  for (const rx of [-11, 0, 11]) { ctx.beginPath(); ctx.moveTo(rx * 0.7, -142); ctx.quadraticCurveTo(rx * 1.15, -132, rx, -121); ctx.stroke(); }
  /* brim */
  rr(-25.5, -123, 51, 11.5, 5.5);
  const bg2 = ctx.createLinearGradient(0, -123, 0, -111);
  if (k.kind === 'girl') { bg2.addColorStop(0, '#fff8ea'); bg2.addColorStop(1, '#e9d4b4'); }
  else { bg2.addColorStop(0, lighten(hat, 0.25)); bg2.addColorStop(1, darken(hat, 0.16)); }
  ctx.fillStyle = bg2; ctx.fill();
  ctx.strokeStyle = darken(hat, 0.5); ctx.lineWidth = 1.8; ctx.stroke();
  if (k.kind === 'girl') { ctx.strokeStyle = k.mitten; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-22, -116.5); ctx.quadraticCurveTo(0, -114.5, 22, -116.5); ctx.stroke(); }
  /* pom-pom */
  const pg = ctx.createRadialGradient(-3, -149, 1, 0, -146, 10);
  pg.addColorStop(0, lighten(k.pom, 0.55)); pg.addColorStop(0.55, k.pom); pg.addColorStop(1, darken(k.pom, 0.25));
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, -146, 8.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(40,24,24,.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  for (const [ax, ay] of [[-6, -149], [6, -149], [0, -153], [-8, -142], [8, -142]]) { ctx.beginPath(); ctx.arc(ax, ay * 1, 3.6, 0, TAU); ctx.fill(); }
  /* snow settling on top */
  if (p.cap > 0.02) {
    ctx.fillStyle = `rgba(244,250,255,${0.94 * p.cap})`;
    ctx.beginPath(); ctx.ellipse(0, -152, 12.5 * p.cap, 4.8 * p.cap, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-10, -148, 6 * p.cap, 3.4 * p.cap, -0.2, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawKids(t) {
  if (t < T.cutHome - 0.2) return;
  for (let i = 0; i < KIDS.length; i++) drawKid(KIDS[i], i, t);
}

/* ==========================================================================
   Face overlays for the painted snowman sprites, plus vector props.
   ========================================================================== */

const FACE_BASE = {
  eyes: [[0.430, 0.223], [0.573, 0.257]], erx: 0.026, ery: 0.0245,
  brows: [[[0.376, 0.164], [0.466, 0.190]], [[0.532, 0.224], [0.630, 0.200]]]
};
const FACE_CLOUD = {
  eyes: [[0.452, 0.226], [0.603, 0.269]], erx: 0.029, ery: 0.0265,
  brows: [[[0.400, 0.164], [0.492, 0.190]], [[0.558, 0.232], [0.660, 0.208]]]
};

/* soft snow-coloured patch over a facial feature, then a content closed-eye arc */
function ovClosedEyes(w, h, face, opts = {}) {
  const which = opts.which ?? 'both';           // 'both' | 0 | 1
  const color = opts.color ?? '#2b1f17';
  const lw = Math.max(2.4, h * (opts.lw ?? 0.0105));
  const lift = opts.lift ?? 0.85;
  for (let k = 0; k < 2; k++) {
    if (which !== 'both' && which !== k) continue;
    const [u, v] = face.eyes[k];
    const cx = u * w, cy = v * h;
    const pw = 0.088 * w, ph = 0.082 * h;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(pw, ph);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(250,246,241,1)');
    g.addColorStop(0.58, 'rgba(249,245,240,.98)');
    g.addColorStop(0.86, 'rgba(248,243,237,.55)');
    g.addColorStop(1, 'rgba(248,243,237,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
    const rx = face.erx * w, ry = face.ery * h;
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - rx * lift, cy + ry * 0.02);
    ctx.quadraticCurveTo(cx, cy + ry * 1.55, cx + rx * lift, cy + ry * 0.02);
    ctx.stroke();
    /* little lash flick */
    ctx.lineWidth = lw * 0.72;
    ctx.beginPath(); ctx.moveTo(cx + rx * (k === 0 ? -1 : 1) * lift, cy + ry * 0.04);
    ctx.lineTo(cx + rx * (k === 0 ? -1 : 1) * (lift + 0.28), cy - ry * 0.1); ctx.stroke();
    ctx.restore();
  }
}

/* expressive brows: mood = 'determined' | 'sad' | 'cross' */
function ovBrows(w, h, face, mood, strength = 1) {
  if (strength <= 0.01) return;
  const lw = Math.max(2.8, h * 0.0125);
  const b = face.brows, e = face.eyes;
  const slopes = {
    determined: [1, 1],
    cross: [1.25, 1.25],
    sad: [-1, -1]
  };
  const sl = slopes[mood] ? slopes[mood][0] : 1;
  ctx.save();
  for (let k = 0; k < 2; k++) {
    const [u, v] = e[k];
    const innerX = (k === 0 ? u + 0.042 : u - 0.042) * w;
    const outerX = (k === 0 ? u - 0.062 : u + 0.062) * w;
    const baseY = (v - 0.05) * h;
    const inner = [innerX, baseY + 0.017 * h * sl];
    const outer = [outerX, baseY - 0.017 * h * sl];
    /* hide the painted brow under a soft snow patch */
    const pcx = (inner[0] + outer[0]) / 2, pcy = (inner[1] + outer[1]) / 2 - 0.004 * h;
    ctx.save(); ctx.translate(pcx, pcy); ctx.scale(0.095 * w, 0.056 * h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(250,246,241,1)'); g.addColorStop(0.55, 'rgba(249,245,240,.96)');
    g.addColorStop(1, 'rgba(248,243,237,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.globalAlpha *= strength;
    ctx.strokeStyle = '#2a1d15'; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath();
    const mx = (inner[0] + outer[0]) / 2, my = (inner[1] + outer[1]) / 2;
    ctx.moveTo(outer[0], outer[1]);
    ctx.quadraticCurveTo(mx + (k === 0 ? -2 : 2), my - 0.012 * h * (mood === 'sad' ? 0.5 : 1) - 0.006 * h, inner[0], inner[1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function ovSparkleEyes(w, h, face, strength, t) {
  if (strength <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 2; k++) {
    const [u, v] = face.eyes[k];
    const cx = u * w + 0.008 * w, cy = v * h - 0.004 * h;
    const tw = 0.72 + 0.28 * Math.sin(t * 7 + k * 2.1);
    const r = h * 0.034 * strength * tw;
    drawStar4(cx, cy, r, t * 0.9 + k, '#fff8d8', 0.98 * strength, true);
    drawStar4(cx + 0.006 * w, cy - 0.006 * h, r * 0.45, -t * 1.3, '#ffffff', 0.95 * strength, true);
    softGlow(cx, cy, r * 2.1, '255,236,170', 0.35 * strength);
  }
  ctx.restore();
}

/* suitcase drawn around a centre point (cx, cy) */
function drawSuitcase(cx, cy, w, h, rot = 0, opts = {}) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(rot);
  const a = opts.alpha ?? 1; ctx.globalAlpha *= a;
  const r = h * 0.2;
  /* handle */
  ctx.strokeStyle = '#5a3526'; ctx.lineWidth = Math.max(3, h * 0.11); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.17, -h * 0.46); ctx.bezierCurveTo(-w * 0.17, -h * 0.94, w * 0.17, -h * 0.94, w * 0.17, -h * 0.46); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,205,150,.35)'; ctx.lineWidth = Math.max(1, h * 0.035);
  ctx.beginPath(); ctx.moveTo(-w * 0.09, -h * 0.58); ctx.bezierCurveTo(-w * 0.04, -h * 0.8, w * 0.04, -h * 0.8, w * 0.09, -h * 0.58); ctx.stroke();
  /* wheels */
  ctx.fillStyle = '#2c2630';
  ctx.beginPath(); ctx.arc(-w * 0.29, h * 0.52, h * 0.075, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(w * 0.29, h * 0.52, h * 0.075, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e9b458';
  ctx.beginPath(); ctx.arc(-w * 0.29, h * 0.52, h * 0.03, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(w * 0.29, h * 0.52, h * 0.03, 0, TAU); ctx.fill();
  /* body */
  rr(-w / 2, -h / 2, w, h, r);
  const g = ctx.createLinearGradient(-w * 0.4, -h * 0.5, w * 0.4, h * 0.5);
  g.addColorStop(0, '#ff8a6a'); g.addColorStop(0.45, '#e8574c'); g.addColorStop(1, '#b3343a');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(86,24,28,.62)'; ctx.lineWidth = Math.max(2, h * 0.045); ctx.stroke();
  /* straps */
  ctx.fillStyle = 'rgba(255,236,200,.82)';
  rr(-w * 0.31, -h * 0.5, w * 0.08, h, 2); ctx.fill();
  rr(w * 0.23, -h * 0.5, w * 0.08, h, 2); ctx.fill();
  /* clasps */
  ctx.fillStyle = '#ffd36b';
  rr(-w * 0.33, -h * 0.16, w * 0.12, h * 0.12, 2.5); ctx.fill();
  rr(w * 0.21, -h * 0.16, w * 0.12, h * 0.12, 2.5); ctx.fill();
  /* sun sticker */
  const sx = -w * 0.04, sy = -h * 0.08, sr = h * 0.155;
  ctx.fillStyle = '#ffe07a';
  for (let i = 0; i < 8; i++) {
    const a2 = i * TAU / 8 + 0.2;
    ctx.beginPath(); ctx.ellipse(sx + Math.cos(a2) * sr * 1.55, sy + Math.sin(a2) * sr * 1.55, sr * 0.22, sr * 0.5, a2 - Math.PI / 2, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#ffc44d'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(160,86,24,.65)'; ctx.lineWidth = Math.max(1, h * 0.025); ctx.stroke();
  /* wave sticker */
  ctx.fillStyle = '#6fc7e8';
  rr(w * 0.03, h * 0.16, w * 0.15, h * 0.2, 4); ctx.fill();
  ctx.strokeStyle = '#f4fbff'; ctx.lineWidth = Math.max(1.4, h * 0.04); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(w * 0.05, h * 0.27); ctx.quadraticCurveTo(w * 0.08, h * 0.21, w * 0.105, h * 0.27); ctx.quadraticCurveTo(w * 0.13, h * 0.33, w * 0.16, h * 0.27); ctx.stroke();
  /* sheen */
  ctx.fillStyle = 'rgba(255,255,255,.2)';
  ctx.beginPath(); ctx.ellipse(-w * 0.23, -h * 0.34, w * 0.2, h * 0.07, -0.35, 0, TAU); ctx.fill();
  ctx.restore();
}

/* hanging suitcase overlay drawn in sprite-local pixel coordinates */
function ovHangingSuitcase(w, h, swing = 0) {
  const hx = w * 0.925, hy = h * 0.585;
  const sw = w * 0.205, sh = h * 0.152;
  ctx.save();
  /* leather loop over twig */
  ctx.strokeStyle = '#5a3526'; ctx.lineWidth = Math.max(3, h * 0.014); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx - w * 0.01, hy - h * 0.022); ctx.quadraticCurveTo(hx + w * 0.03, hy + h * 0.01, hx + w * 0.025, hy + h * 0.06); ctx.stroke();
  ctx.translate(hx + w * 0.025, hy + h * 0.06); ctx.rotate(swing);
  /* handle top joins the loop */
  drawSuitcase(sw * 0.08, sh * 0.92, sw, sh, 0);
  ctx.restore();
}

/* striped beach towel, top-centre anchored */
function drawTowel(cx, topY, w, h, o = {}) {
  const p = o.p ?? 1, alpha = o.alpha ?? 1, warm = o.warm ?? 0;
  if (p <= 0.001 || alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, topY);
  const wob = (1 - p) * 0.12 * Math.sin(p * 9);
  ctx.rotate(wob);
  ctx.scale(lerp(0.18, 1, eOut(p)), lerp(0.75, 1, eOut(p)));
  /* soft contact shadow */
  ctx.save(); ctx.scale(1, 0.34); ctx.translate(0, h * 2.2);
  const shg = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.55);
  shg.addColorStop(0, 'rgba(8,16,44,.34)'); shg.addColorStop(1, 'rgba(8,16,44,0)');
  ctx.fillStyle = shg; ctx.beginPath(); ctx.arc(0, 0, w * 0.55, 0, TAU); ctx.fill();
  ctx.restore();
  const quad = () => {
    ctx.beginPath();
    ctx.moveTo(-w * 0.39, 0);
    ctx.quadraticCurveTo(0, -h * 0.05, w * 0.39, h * 0.02);
    ctx.quadraticCurveTo(w * 0.5, h * 0.5, w * 0.49, h * 0.97);
    ctx.quadraticCurveTo(0, h * 1.03, -w * 0.49, h * 0.95);
    ctx.quadraticCurveTo(-w * 0.52, h * 0.45, -w * 0.39, 0);
    ctx.closePath();
  };
  ctx.save(); quad(); ctx.clip();
  ctx.fillStyle = '#f8ecd2'; ctx.fillRect(-w, -h, w * 2, h * 3);
  /* coral stripes */
  const stripeCols = ['#ee6a5a', '#f4d9a8', '#2f8e96'];
  const n = 13;
  for (let i = 0; i < n; i++) {
    const x0 = -w * 0.56 + i * (w * 1.12 / n);
    if (i % 3 === 0) { ctx.fillStyle = stripeCols[0]; ctx.fillRect(x0, -h, w * 1.12 / n * 0.66, h * 3); }
    else if (i % 3 === 1) { ctx.fillStyle = 'rgba(244,217,168,.9)'; ctx.fillRect(x0, -h, w * 1.12 / n * 0.66, h * 3); }
    else { ctx.fillStyle = stripeCols[2]; ctx.fillRect(x0 + w * 0.012, -h, w * 0.018, h * 3); }
  }
  /* shading, folds and warm light */
  const g = ctx.createLinearGradient(0, -h * 0.05, 0, h);
  g.addColorStop(0, `rgba(255,240,205,${0.22 + warm * 0.25})`);
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(16,26,64,.34)');
  ctx.fillStyle = g; ctx.fillRect(-w, -h, w * 2, h * 3);
  ctx.strokeStyle = 'rgba(90,40,50,.16)'; ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    const fx = -w * 0.24 + i * w * 0.24;
    ctx.beginPath(); ctx.moveTo(fx, 0); ctx.quadraticCurveTo(fx + 10, h * 0.5, fx - 6, h); ctx.stroke();
  }
  ctx.restore();
  /* fringed lower edge */
  ctx.strokeStyle = '#f6e6c8'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const u = i / 21, x = lerp(-w * 0.47, w * 0.47, u), y = h * 0.955 + h * 0.07 * Math.sin(u * Math.PI);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3 + 6 * u, y + h * 0.09); ctx.stroke();
  }
  ctx.restore();
}

/* sunlamp: pole at x, feet on groundY; faces left */
function drawSunlamp(t, x, groundY, on, frost, o = {}) {
  ctx.save();
  ctx.translate(x, groundY);
  if (o.wob) ctx.rotate(o.wob);
  /* tripod */
  ctx.lineCap = 'round';
  const legs = [[-38, 2], [34, 3], [4, 10]];
  for (const [lx, ly] of legs) {
    ctx.strokeStyle = '#232c3d'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(lx, ly); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,188,226,.55)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-1, -56); ctx.lineTo(lx - 1, ly - 2); ctx.stroke();
  }
  ctx.fillStyle = '#1c2333';
  ctx.beginPath(); ctx.arc(-38, 3, 6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(34, 4, 6, 0, TAU); ctx.fill();
  /* pole */
  const pg = ctx.createLinearGradient(-5, 0, 5, 0);
  pg.addColorStop(0, '#38465c'); pg.addColorStop(0.45, '#8ea6c8'); pg.addColorStop(1, '#2b3649');
  ctx.strokeStyle = pg; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, -258 + 44); ctx.stroke();
  ctx.fillStyle = '#2a3447'; rr(-13, -76, 26, 16, 5); ctx.fill();
  ctx.translate(0, -258);
  /* warm halo behind the head */
  if (on > 0.01) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    softGlow(-56, 0, 150, '255,156,64', 0.68 * on);
    ctx.restore();
  }
  /* back motor + carry handle */
  ctx.strokeStyle = '#34475f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(10, -28); ctx.quadraticCurveTo(38, -34, 38, -6); ctx.stroke();
  ctx.fillStyle = '#2a384d'; rr(4, -22, 28, 44, 10); ctx.fill();
  ctx.fillStyle = 'rgba(255,214,150,.35)'; rr(9, -16, 5, 32, 2.5); ctx.fill();
  /* bowl-shaped reflector facing left */
  ctx.beginPath();
  ctx.moveTo(4, -56);
  ctx.bezierCurveTo(-24, -60, -56, -54, -64, -51);
  ctx.lineTo(-64, 51);
  ctx.bezierCurveTo(-56, 54, -24, 60, 4, 56);
  ctx.bezierCurveTo(28, 42, 28, -42, 4, -56);
  ctx.closePath();
  const dg = ctx.createLinearGradient(-64, -44, 24, 42);
  dg.addColorStop(0, '#4a7399'); dg.addColorStop(0.42, '#7faacb'); dg.addColorStop(1, '#243e59');
  ctx.fillStyle = dg; ctx.fill();
  ctx.strokeStyle = 'rgba(222,240,255,.55)'; ctx.lineWidth = 4; ctx.stroke();
  /* tin sheen */
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-38, -40); ctx.quadraticCurveTo(-12, -47, 10, -36); ctx.stroke();
  ctx.strokeStyle = 'rgba(10,20,36,.3)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-30, -20); ctx.quadraticCurveTo(-4, -26, 16, -16); ctx.stroke();
  /* heating face in the rim of the bowl */
  const rimX = -62;
  ctx.save(); ctx.translate(rimX, 0);
  ctx.beginPath(); ctx.ellipse(0, 0, 18, 51, 0, 0, TAU);
  if (on > 0.01) {
    const hot = clamp(on * (0.88 + 0.12 * Math.sin(t * 31)));
    const cg = ctx.createRadialGradient(-4, -2, 2, 0, 0, 52);
    cg.addColorStop(0, `rgba(255,246,206,${hot})`);
    cg.addColorStop(0.34, `rgba(255,196,82,${hot})`);
    cg.addColorStop(0.7, `rgba(242,104,40,${hot})`);
    cg.addColorStop(1, `rgba(116,36,22,${hot})`);
    ctx.fillStyle = cg; ctx.fill();
    /* glowing elements */
    for (let k = -1; k <= 1; k++) {
      ctx.strokeStyle = `rgba(255,146,54,${0.95 * hot})`; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(0, k * 25 + 5, 11, 6.5, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = `rgba(255,252,226,${0.95 * hot})`; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.ellipse(0, k * 25, 11, 6.5, 0, 0, TAU); ctx.stroke();
    }
  } else {
    const fr = clamp(frost);
    const cg = ctx.createRadialGradient(-4, -2, 2, 0, 0, 52);
    cg.addColorStop(0, `rgba(${lerp(52, 208, fr) | 0},${lerp(60, 234, fr) | 0},${lerp(80, 252, fr) | 0},.96)`);
    cg.addColorStop(0.68, `rgba(${lerp(34, 122, fr) | 0},${lerp(46, 176, fr) | 0},${lerp(68, 224, fr) | 0},.96)`);
    cg.addColorStop(1, 'rgba(22,32,50,.97)');
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = `rgba(224,244,255,${0.25 + 0.55 * fr})`; ctx.lineWidth = 3;
    for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(0, k * 25, 11, 6.5, 0, 0, TAU); ctx.stroke(); }
  }
  ctx.restore();
  /* dark rim + bright lip */
  ctx.strokeStyle = 'rgba(22,34,52,.92)'; ctx.lineWidth = 6.5; ctx.beginPath(); ctx.ellipse(rimX, 0, 18, 51, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(206,232,255,.55)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(rimX, 0, 21.5, 54.5, 0, 0, TAU); ctx.stroke();
  /* frost cap, icicles and snowflakes once frozen */
  if (frost > 0.02) {
    ctx.save(); ctx.globalAlpha *= clamp(frost * 1.4);
    ctx.fillStyle = '#e9f5ff';
    ctx.beginPath(); ctx.ellipse(-18, -56, 38, 11, -0.06, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-46, -51, 17, 8, -0.04, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(216,240,255,.94)';
    for (let i = 0; i < 4; i++) {
      const ix = -62 + i * 16, il = 14 + 12 * rnd(31, i);
      ctx.beginPath(); ctx.moveTo(ix - 4, -50 + i * 1.5); ctx.lineTo(ix + 4, -50 + i * 1.5); ctx.lineTo(ix, -50 + i * 1.5 + il); ctx.closePath(); ctx.fill();
    }
    drawSnowflake(-86, -6, 12, 0.9 * frost, '228,246,255', t * 0.2, 1.8);
    drawSnowflake(-34, 56, 10, 0.85 * frost, '228,246,255', -t * 0.2, 1.6);
    ctx.restore();
  }
  ctx.restore();
}

/* warm heater beam (world coords; additive) */
function drawSunlampBeam(t, lx, ly, on) {
  if (on <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const f = on * (0.86 + 0.14 * Math.sin(t * 17));
  const g = ctx.createLinearGradient(lx, ly, lx - 470, ly + 30);
  g.addColorStop(0, `rgba(255,166,82,${0.42 * f})`);
  g.addColorStop(0.45, `rgba(255,142,70,${0.28 * f})`);
  g.addColorStop(1, 'rgba(255,126,58,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 34);
  ctx.lineTo(lx - 520, ly - 190);
  ctx.lineTo(lx - 560, ly + 255);
  ctx.lineTo(lx, ly + 34);
  ctx.closePath(); ctx.fill();
  const g2 = ctx.createLinearGradient(lx, ly, lx - 330, ly + 10);
  g2.addColorStop(0, `rgba(255,214,140,${0.36 * f})`);
  g2.addColorStop(1, 'rgba(255,186,108,0)');
  ctx.fillStyle = g2;
  ctx.beginPath();
  ctx.moveTo(lx, ly - 24);
  ctx.lineTo(lx - 380, ly - 74);
  ctx.lineTo(lx - 410, ly + 116);
  ctx.lineTo(lx, ly + 24);
  ctx.closePath(); ctx.fill();
  softGlow(lx - 250, ly + 58, 235, '255,182,92', 0.24 * f);
  /* hot motes dancing in the beam */
  for (let i = 0; i < 16; i++) {
    const u = (rnd(35, i) + t * (0.06 + 0.05 * rnd(37, i))) % 1;
    const v = rnd(39, i) * 2 - 1;
    const px = lerp(lx - 14, lx - 430, u), py = ly + v * (22 + 120 * u) + 12 * Math.sin(t * 2 + i);
    const a = (1 - u) * on * (0.45 + 0.4 * Math.sin(t * 3 + i));
    if (a > 0.02) { ctx.fillStyle = `rgba(255,228,164,${a})`; ctx.beginPath(); ctx.arc(px, py, 1.8 + 1.8 * rnd(41, i), 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}

/* frosty breath stream from the snowman to the lamp */
function drawFrostBreath(t, t0, x0, y0, x1, y1, dur = 0.42) {
  const dt = t - t0;
  if (dt < 0 || dt > dur + 0.55) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  /* icy cone */
  const env = smooth(clamp(dt / 0.07)) * (1 - smooth(clamp((dt - (dur + 0.05)) / 0.38)));
  if (env > 0.01) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(228,247,255,${0.5 * env})`);
    g.addColorStop(0.5, `rgba(176,228,255,${0.3 * env})`);
    g.addColorStop(1, `rgba(150,214,255,${0.16 * env})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0 - 8, y0 - 14);
    ctx.lineTo(x1 + 12, y1 - 62);
    ctx.lineTo(x1 + 12, y1 + 64);
    ctx.lineTo(x0 - 8, y0 + 18);
    ctx.closePath(); ctx.fill();
    /* curly wind streaks */
    ctx.strokeStyle = `rgba(232,248,255,${0.6 * env})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      for (let j = 0; j <= 16; j++) {
        const u = j / 16, x = lerp(x0 + 12, x1, u), y = lerp(y0 + (k - 1.5) * 7, y1 + (k - 1.5) * 23, u) + Math.sin(u * 11 - dt * 16 + k * 1.7) * (7 + 9 * u);
        if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
  for (let i = 0; i < 40; i++) {
    const delay = rnd(51, i) * dur * 0.8;
    const age = dt - delay; if (age < 0) continue;
    const life = 0.46 + 0.24 * rnd(53, i); if (age > life) continue;
    const p = age / life;
    const u = eOut(p) * (0.72 + 0.28 * rnd(55, i));
    const spread = (rnd(57, i) - 0.5) * (26 + 86 * Math.pow(p, 0.75));
    const x = lerp(x0, x1, u) + Math.cos(i * 2.4) * 10, y = lerp(y0, y1, u) + spread + 11 * Math.sin(p * 6 + i);
    const r = (11 + 26 * p) * (0.65 + 0.6 * rnd(59, i));
    const a = Math.sin(Math.PI * p) * 0.62;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(240,250,255,${a})`); g.addColorStop(0.55, `rgba(178,226,255,${a * 0.55})`); g.addColorStop(1, 'rgba(150,210,250,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (i % 2 === 0) drawSnowflake(x, y, r * 0.6, a * 1.5, '244,252,255', p * 4 + i, 1.8);
    else if (i % 5 === 0) drawStar4(x, y, r * 0.5, p * 3 + i, '#fff6da', a * 1.3, true);
  }
  ctx.restore();
}

/* little retro TV glowing inside the cottage window, showing a sunny beach */
function drawWindowTV(t, alpha = 1) {
  if (alpha <= 0.004) return;
  const cx = 307, cy = 404, w = 96, h = 64;
  ctx.save();
  ctx.globalAlpha *= alpha;
  /* warm halo + light rays spilling toward the yard */
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.82 + 0.18 * Math.sin(t * 3.4);
  softGlow(cx, cy, 120, '255,214,130', 0.32 * pulse);
  ctx.restore();
  /* antennas */
  ctx.strokeStyle = '#5d3a24'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 6, cy - h / 2 - 2); ctx.lineTo(cx - 26, cy - h / 2 - 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 6, cy - h / 2 - 2); ctx.lineTo(cx + 24, cy - h / 2 - 28); ctx.stroke();
  ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(cx - 26, cy - h / 2 - 26, 3.2, 0, TAU); ctx.fill();
  /* wooden cabinet */
  rr(cx - w / 2 - 5, cy - h / 2 - 5, w + 10, h + 10, 10);
  ctx.fillStyle = '#6a4329'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,140,.45)'; ctx.lineWidth = 2; ctx.stroke();
  /* little feet */
  ctx.fillStyle = '#4a2d1c'; rr(cx - w / 2 + 2, cy + h / 2 + 3, 14, 7, 3); ctx.fill(); rr(cx + w / 2 - 16, cy + h / 2 + 3, 14, 7, 3); ctx.fill();
  /* screen */
  rr(cx - w / 2, cy - h / 2, w, h, 7); ctx.save(); ctx.clip();
  const sky = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 6);
  sky.addColorStop(0, '#65c9ff'); sky.addColorStop(1, '#c8f1ff');
  ctx.fillStyle = sky; ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  /* sun */
  const sx = cx - 24, sy = cy - 14;
  softGlow(sx, sy, 26, '255,240,170', 0.9);
  ctx.fillStyle = '#ffe071'; ctx.beginPath(); ctx.arc(sx, sy, 8.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffe071'; ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + t * 0.6; ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * 11, sy + Math.sin(a) * 11); ctx.lineTo(sx + Math.cos(a) * 15, sy + Math.sin(a) * 15); ctx.stroke(); }
  /* sea */
  const sea = ctx.createLinearGradient(0, cy - 2, 0, cy + 20);
  sea.addColorStop(0, '#22a7e0'); sea.addColorStop(1, '#67e0e6');
  ctx.fillStyle = sea; ctx.fillRect(cx - w / 2, cy - 3, w, 24);
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const wy = cy + 3 + k * 7, off = Math.sin(t * 2.3 + k * 1.7) * 8;
    ctx.beginPath(); ctx.moveTo(cx - 34 + off + k * 6, wy); ctx.quadraticCurveTo(cx - 22 + off, wy - 3.5, cx - 10 + off + k * 6, wy); ctx.stroke();
  }
  /* sand */
  ctx.fillStyle = '#ffd36f'; ctx.beginPath(); ctx.moveTo(cx - w / 2, cy + 19); ctx.quadraticCurveTo(cx, cy + 12, cx + w / 2, cy + 20); ctx.lineTo(cx + w / 2, cy + h / 2); ctx.lineTo(cx - w / 2, cy + h / 2); ctx.closePath(); ctx.fill();
  /* palm */
  ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx + 25, cy + 19); ctx.quadraticCurveTo(cx + 22, cy + 3, cx + 29, cy - 10); ctx.stroke();
  ctx.strokeStyle = '#2e9d4f'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const a = -2.6 + k * 0.62 + 0.06 * Math.sin(t * 2 + k);
    ctx.beginPath(); ctx.moveTo(cx + 29, cy - 10); ctx.quadraticCurveTo(cx + 29 + Math.cos(a) * 12, cy - 10 + Math.sin(a) * 8 - 4, cx + 29 + Math.cos(a) * 20, cy - 10 + Math.sin(a) * 12 + 4); ctx.stroke();
  }
  /* scanlines/gloss */
  ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.beginPath(); ctx.ellipse(cx - 14, cy - h / 2 + 10, 34, 6, -0.12, 0, TAU); ctx.fill();
  ctx.restore();
  /* glass sheen */
  rr(cx - w / 2, cy - h / 2, w, h, 7); ctx.strokeStyle = 'rgba(40,20,10,.7)'; ctx.lineWidth = 4; ctx.stroke();
  rr(cx - w / 2 + 2, cy - h / 2 + 2, w - 4, h - 4, 6); ctx.strokeStyle = 'rgba(180,235,255,.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  /* knobs */
  ctx.fillStyle = '#e8b45c'; ctx.beginPath(); ctx.arc(cx - w / 2 - 12, cy - 8, 3.5, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(cx - w / 2 - 12, cy + 4, 3.5, 0, TAU); ctx.fill();
  ctx.restore();
}

/* clock face painted over the tower's face: clean tick marks only, no numerals */
const CLOCK = { x: 1054, y: 184, r: 58 };
function clockState(t) {
  /* angle 0 = 12 o'clock, clockwise */
  let hour = 11, minute = 59, second = 45, ring = 0, glow = 0;
  if (t < T.arrive) {
    second = 45 + Math.floor(t / 0.45);
  } else if (t < T.midnight) {
    const k = Math.min(4, Math.floor((t - T.arrive + 1e-4) / 0.28));
    second = 55 + k;
  } else {
    hour = 12; minute = 0; second = 0;
    glow = 1;
  }
  let ah = ((hour % 12) + minute / 60 + second / 3600) / 12 * TAU;
  let am = (minute + second / 60) / 60 * TAU;
  let as = (second % 60) / 60 * TAU;
  if (t >= T.midnight && t < T.portal + 0.3) {
    as = ((t - T.midnight) % 1) * TAU;
  }
  if (t >= 15.55 && t < T.portal + 0.3) {
    const p = eIn(seg(t, 15.55, T.portal));
    ah += p * TAU * 2.0; am += p * TAU * 3.0; as += p * TAU * 5.0;
  }
  /* tension during the wish */
  if (t > T.wish && t < T.midnight) glow = 0.35 + 0.25 * Math.sin(t * 6);
  if (t >= T.cutHome) { ah = 0; am = 0; as = ((t - T.cutHome) * 0.5) % TAU; glow = 0.7 + 0.3 * Math.sin(t * 2.4); }
  return { ah, am, as, glow };
}
function drawClockFace(t, alpha = 1) {
  if (alpha <= 0.004) return;
  const { x, y, r } = CLOCK, st = clockState(t);
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (st.glow > 0.01) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    softGlow(x, y, r * (2.1 + 0.25 * Math.sin(t * 5)), '255,214,120', 0.42 * st.glow);
    ctx.restore();
  }
  /* bezel */
  ctx.fillStyle = '#5a3a1f'; ctx.beginPath(); ctx.arc(x, y, r + 4, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,160,.55)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y, r + 2, 0, TAU); ctx.stroke();
  /* face */
  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#fff9e3'); g.addColorStop(0.62, '#fbe8b4'); g.addColorStop(1, '#e8c377');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(130,84,34,.38)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, r - 4, 0, TAU); ctx.stroke();
  /* ticks (no numbers) */
  ctx.save(); ctx.translate(x, y);
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60, major = i % 5 === 0;
    ctx.strokeStyle = major ? 'rgba(74,45,20,.9)' : 'rgba(96,62,30,.42)';
    ctx.lineWidth = major ? 3.4 : 1.3; ctx.lineCap = 'round';
    const r1 = major ? r - 15.5 : r - 9.5, r2 = r - 5.6;
    ctx.beginPath(); ctx.moveTo(Math.sin(a) * r1, -Math.cos(a) * r1); ctx.lineTo(Math.sin(a) * r2, -Math.cos(a) * r2); ctx.stroke();
  }
  /* hands */
  const hand = (ang, len, tail, wdt, col) => {
    ctx.save(); ctx.rotate(ang);
    ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, tail); ctx.lineTo(0, -len); ctx.stroke();
    ctx.restore();
  };
  hand(st.ah, r * 0.46, r * 0.08, 5.2, '#3a2718');
  hand(st.am, r * 0.70, r * 0.1, 3.8, '#3a2718');
  hand(st.as, r * 0.78, r * 0.15, 1.8, '#d6493b');
  ctx.fillStyle = '#c8933c'; ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5a3a1f'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, TAU); ctx.fill();
  ctx.restore();
  /* glass highlight */
  ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r * 0.82, -2.55, -1.85); ctx.stroke();
  ctx.restore();
}

function drawClockRings(t, events, scale = 1) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const ev of events) {
    const dt = t - ev.t; if (dt < 0 || dt > (ev.dur ?? 1.15)) continue;
    const p = dt / (ev.dur ?? 1.15);
    const rr2 = CLOCK.r + (ev.max ?? 250) * scale * eOut(p);
    ctx.globalAlpha = (1 - p) * (ev.a ?? 0.7);
    ctx.strokeStyle = ev.color ?? '#ffd77e'; ctx.lineWidth = (1 - p) * (ev.lw ?? 7) + 1.2;
    ctx.beginPath(); ctx.arc(CLOCK.x, CLOCK.y, rr2, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

/* twinkling lights over the painted tree + drifting snow-light in the town */
const TREE_LIGHTS = (() => {
  const a = [];
  for (let i = 0; i < 26; i++) {
    const v = rnd(101, i), y = 175 + v * 345;
    const half = 26 + (y - 150) * 0.46;
    const x = 868 + (rnd(103, i) * 2 - 1) * half * 0.92;
    a.push([x, y, rnd(105, i), rnd(107, i)]);
  }
  return a;
})();
function drawTreeTwinkles(t, strength = 1) {
  if (strength <= 0.01) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < TREE_LIGHTS.length; i++) {
    const [x, y, ph, sz] = TREE_LIGHTS[i];
    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * (1.3 + sz * 1.7) + ph * TAU), 3);
    if (tw < 0.03) continue;
    const col = i % 4 === 0 ? '#fff6d8' : (i % 4 === 1 ? '#ffd77e' : '#ffb46e');
    drawStar4(x, y, (3.2 + 6.5 * sz) * (0.5 + 0.5 * tw), t * 0.4 + i, col, tw * 0.85 * strength, true);
    softGlow(x, y, 13 + 12 * sz, '255,214,130', tw * 0.28 * strength);
  }
  ctx.restore();
}

/* window's warm rays sweeping across the yard */
function drawWindowRays(t, cam, strength = 1) {
  const [wx, wy] = w2s(cam, 300, 410);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.74 + 0.26 * Math.sin(t * 1.7);
  for (let i = 0; i < 4; i++) {
    const ang = 0.12 + i * 0.085 + 0.02 * Math.sin(t * 0.8 + i);
    const len = 520 + 60 * rnd(111, i);
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `rgba(255,206,116,${0.2 * strength * pulse})`);
    g.addColorStop(0.5, `rgba(255,190,96,${0.08 * strength * pulse})`);
    g.addColorStop(1, 'rgba(255,190,96,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, -len * 0.055); ctx.lineTo(len, len * 0.055); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

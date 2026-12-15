/* ==========================================================================
   Master frame renderer: scene dispatch, vignette, film grain.
   ========================================================================== */

function writeFade(alpha, rgb = '4,8,20') {
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.fillStyle = `rgba(${rgb},${clamp(alpha)})`;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawFinish(t) {
  /* cinematic vignette: cooler in winter, warmer/lighter in summer */
  const summer = (t >= T.summer && t < T.cutHome);
  const vg = ctx.createRadialGradient(640, 350, 250, 640, 360, 820);
  if (summer) {
    vg.addColorStop(0, 'rgba(20,40,70,0)');
    vg.addColorStop(0.62, 'rgba(20,40,70,0)');
    vg.addColorStop(1, 'rgba(14,30,64,.36)');
  } else {
    vg.addColorStop(0, 'rgba(3,7,20,0)');
    vg.addColorStop(0.6, 'rgba(3,7,20,.06)');
    vg.addColorStop(1, 'rgba(3,7,20,.5)');
  }
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  /* very light animated film grain to tie painted and vector layers together */
  const f = Math.floor(t * 24);
  const ox = Math.floor(rnd(301, f % 97) * 160), oy = Math.floor(rnd(303, f % 89) * 160);
  ctx.save();
  ctx.globalAlpha = 0.52;
  ctx.translate(-ox, -oy);
  ctx.fillStyle = grainPattern;
  ctx.fillRect(ox, oy, W, H);
  ctx.restore();
}

function render(t) {
  t = clamp(t, 0, DUR);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (t < T.portal) drawWinterOpening(t);
  else if (t < T.summer) drawWinterPortal(t);
  else if (t < T.cutHome) drawSummerAct(t);
  else drawFinale(t);
  ctx.restore();
  drawFinish(t);
}

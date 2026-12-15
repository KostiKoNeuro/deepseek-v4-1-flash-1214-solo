// "Permafrost" — a snowball duel bot.
// Tactics:
//  * Formation: our three snowmen take a tight 3-man fan (+-61 deg, ~162 px) around the enemy our whole team
//    can hit cleanly, sliding the ring along field edges so nobody camps in a corner.
//  * Attack: synchronized team volleys only. Aim points are found by forward-simulating the opponent's own
//    movement policy (its anchor fan, juke, spacing, zone/edge costs and analytic ball dodging) tick by tick,
//    refining the aim towards where the target really ends up when the volley arrives. At this range a
//    three-ball fan leaves the target no collision-free direction; shots are held briefly for such a trap
//    instead of being wasted.
//  * Defence: 65-direction dodging with a wall-aware effective velocity, a margin-maximising cost and a
//    different tie-breaking rule than the opponent's model of us, plus a repulsion field that keeps us out
//    of point-blank snap-shot range of non-targets, gift races, and blizzard discipline.
registerBot({
  name: 'Permafrost',
  plan: 'Ring the nearest enemy in a 3-man fan and volley at the dodge it will actually choose.',
  think(s, mem) {
    const R = s.rules, W = s.field.w, H = s.field.h;
    const UR = R.unitRadius, BR = R.ballRadius, BIGR = R.bigBallRadius;
    const SPEED = R.speed, DT = R.tick, HS = W / 2;
    const TAU = Math.PI * 2;
    const msq = Math.sqrt, mabs = Math.abs, matan2 = Math.atan2, mcos = Math.cos, msin = Math.sin, mhyp = Math.hypot, mmin = Math.min, mmx = Math.max;

    // ------------------------------------------------------------------ pure helpers
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const dist = (ax, ay, bx, by) => mhyp(ax - bx, ay - by);
    const len2 = (dx, dy) => msq(dx * dx + dy * dy);
    function segRect(ax, ay, bx, by, rx, ry, rw, rh) {
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dy = by - ay;
      if (dx === 0) { if (ax < rx || ax > rx + rw) return false; }
      else {
        let ta = (rx - ax) / dx, tb = (rx + rw - ax) / dx;
        if (ta > tb) { const q = ta; ta = tb; tb = q; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return false;
      }
      if (dy === 0) { if (ay < ry || ay > ry + rh) return false; }
      else {
        let ta = (ry - ay) / dy, tb = (ry + rh - ay) / dy;
        if (ta > tb) { const q = ta; ta = tb; tb = q; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) return false;
      }
      return true;
    }
    function angDiff(a, b) {
      let d = a - b;
      if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
      if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
      return d;
    }
    function zoneAt(t) {
      if (t <= R.stormStart) return { x0: 0, x1: W };
      const k = mmin(1, (t - R.stormStart) / (R.stormEnd - R.stormStart));
      const half = HS - (HS - R.stormMinHalf) * k;
      return { x0: HS - half, x1: HS + half };
    }
    function meltK(t) {
      if (t <= R.meltStart) return 1;
      return mmx(0, 1 - (t - R.meltStart) / (R.meltEnd - R.meltStart));
    }
    function rayWallT(walls, bx, by, vx, vy, r) {
      let best = Infinity;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const x0 = w.x - r, x1 = w.x + w.w + r, y0 = w.y - r, y1 = w.y + w.h + r;
        let t0 = 0, t1 = Infinity;
        if (mabs(vx) < 1e-9) { if (bx < x0 || bx > x1) continue; }
        else { let ta = (x0 - bx) / vx, tb = (x1 - bx) / vx; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
        if (mabs(vy) < 1e-9) { if (by < y0 || by > y1) continue; }
        else { let ta = (y0 - by) / vy, tb = (y1 - by) / vy; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
        if (t1 >= t0 && t0 < best) best = t0;
      }
      let bt = Infinity;
      if (vx > 1e-9) bt = mmin(bt, (W + 20 - bx) / vx);
      else if (vx < -1e-9) bt = mmin(bt, (-20 - bx) / vx);
      if (vy > 1e-9) bt = mmin(bt, (H + 20 - by) / vy);
      else if (vy < -1e-9) bt = mmin(bt, (-20 - by) / vy);
      if (bt >= 0 && bt < best) best = bt;
      return best;
    }
    // circle-vs-rect pushout; result in PUSH.x/PUSH.y; returns true when overlapping
    const PUSH = { x: 0, y: 0 };
    function circlePush(cx, cy, r, w) {
      if (cx < w.x - r || cx > w.x + w.w + r || cy < w.y - r || cy > w.y + w.h + r) return false;
      const nx = cx < w.x ? w.x : (cx > w.x + w.w ? w.x + w.w : cx);
      const ny = cy < w.y ? w.y : (cy > w.y + w.h ? w.y + w.h : cy);
      let dx = cx - nx, dy = cy - ny; const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) return false;
      if (d2 > 1e-9) { const f = (r * msq(d2) - d2) / d2; PUSH.x = dx * f; PUSH.y = dy * f; return true; }
      const l = cx - w.x, rr = w.x + w.w - cx, tp = cy - w.y, b = w.y + w.h - cy;
      const m = mmin(l, rr, tp, b);
      if (m === l) { PUSH.x = -(l + r); PUSH.y = 0; }
      else if (m === rr) { PUSH.x = rr + r; PUSH.y = 0; }
      else if (m === tp) { PUSH.x = 0; PUSH.y = -(tp + r); }
      else { PUSH.x = 0; PUSH.y = b + r; }
      return true;
    }
    function wallBlocks(walls, ax, ay, bx, by, pad) {
      const xlo = mmin(ax, bx) - pad, xhi = mmx(ax, bx) + pad;
      const ylo = mmin(ay, by) - pad, yhi = mmx(ay, by) + pad;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (w.x > xhi || w.x + w.w < xlo || w.y > yhi || w.y + w.h < ylo) continue;
        if (segRect(ax, ay, bx, by, w.x - pad, w.y - pad, w.w + 2 * pad, w.h + 2 * pad)) return true;
      }
      return false;
    }
    function distToSeg(px, py, ax, ay, bx, by) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const k = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
      return mhyp(ax + dx * k - px, ay + dy * k - py);
    }

    // 33 movement directions for the opponent model
    const CDIR = [[0, 0]];
    for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; CDIR.push([mcos(a), msin(a)]); }
    const CDX = CDIR.map(d => d[0]), CDY = CDIR.map(d => d[1]);
    const CDUX = CDX.map(v => v * SPEED), CDUY = CDY.map(v => v * SPEED);

    // ------------------------------------------------------------------ opponent policy model (opponent frame)
    // st: { t, walls:[{x,y,w,h,hp,cx,cy,ow,oh}], units:[{team,id,x,y,hp,alive,big,reload}], balls:[{x,y,vx,vy,big}], gift }
    // team 0 = opponent, team 1 = us. cw = { focusId }. Output dirs land in oMx/oMy.
    const oMx = [0, 0, 0], oMy = [0, 0, 0];
    const oWx = [], oWy = [], oWr = [], oWb = [];
    const oBX = [], oBY = [], oBVX = [], oBVY = [], oBR = [], oBD = [], oBTE = [];
    const oMn = [], oFn = [];
    const oSlot = [0, 0, 0];

    function focusUpdate(units, cw) {
      let cx = 0, cy = 0, n = 0;
      for (let i = 0; i < units.length; i++) { const u = units[i]; if (u.team === 0 && u.alive) { cx += u.x; cy += u.y; n++; } }
      if (!n) return;
      cx /= n; cy /= n;
      let focus = null;
      if (cw.focusId != null) for (let i = 0; i < units.length; i++) { const e = units[i]; if (e.team === 1 && e.alive && e.id === cw.focusId) focus = e; }
      let weakest = null, ws = Infinity;
      for (let i = 0; i < units.length; i++) {
        const e = units[i]; if (e.team !== 1 || !e.alive) continue;
        const sc = e.hp * 300 - (e.big ? 100 : 0) + mhyp(e.x - cx, e.y - cy) * 0.5;
        if (sc < ws) { ws = sc; weakest = e; }
      }
      if (!weakest) return;
      if (!focus || weakest.hp < focus.hp || (weakest.hp === focus.hp && mhyp(weakest.x - cx, weakest.y - cy) < mhyp(focus.x - cx, focus.y - cy) - 220)) focus = weakest;
      cw.focusId = focus.id;
    }

    function segHitB(ax, ay, bx, by, pad, w0, w1, w2, w3, nw) {
      const dx = bx - ax, dy = by - ay;
      const loX = (ax < bx ? ax : bx) - pad, hiX = (ax > bx ? ax : bx) + pad;
      const loY = (ay < by ? ay : by) - pad, hiY = (ay > by ? ay : by) + pad;
      for (let wi = 0; wi < nw; wi++) {
        const x0 = w0[wi], x1 = w2[wi], y0 = w1[wi], y1 = w3[wi];
        if (x0 > hiX || x1 < loX || y0 > hiY || y1 < loY) continue;
        // segment vs expanded rect [x0-pad, x1+pad] x [y0-pad, y1+pad]
        let t0 = 0, t1 = 1;
        const rx0 = x0 - pad, rx1 = x1 + pad, ry0 = y0 - pad, ry1 = y1 + pad;
        if (dx === 0) { if (ax < rx0 || ax > rx1) continue; }
        else {
          let ta = (rx0 - ax) / dx, tb = (rx1 - ax) / dx;
          if (ta > tb) { const q = ta; ta = tb; tb = q; }
          if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) continue;
        }
        if (dy === 0) { if (ay < ry0 || ay > ry1) continue; }
        else {
          let ta = (ry0 - ay) / dy, tb = (ry1 - ay) / dy;
          if (ta > tb) { const q = ta; ta = tb; tb = q; }
          if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) continue;
        }
        return true;
      }
      return false;
    }
    function oppCommands(st, cw) {
      const t = st.t, walls = st.walls, nw = walls.length;
      oMn.length = 0; oFn.length = 0;
      let myHP = 0, enHP = 0, cxAll = 0, cyAll = 0;
      for (let i = 0; i < st.units.length; i++) {
        const u = st.units[i];
        if (!u.alive) continue;
        if (u.team === 0) { oMn.push(u); myHP += u.hp; cxAll += u.x; cyAll += u.y; } else { oFn.push(u); enHP += u.hp; }
      }
      const nm = oMn.length, nf = oFn.length;
      for (let i = 0; i < 3; i++) { oMx[i] = 0; oMy[i] = 0; }
      if (!nm || !nf) return;
      cxAll /= nm; cyAll /= nm;
      let focus = null;
      if (cw.focusId != null) for (let i = 0; i < nf; i++) if (oFn[i].id === cw.focusId) focus = oFn[i];
      let weakest = oFn[0], ws = Infinity;
      for (let i = 0; i < nf; i++) {
        const e = oFn[i];
        const sc = e.hp * 300 - (e.big ? 100 : 0) + len2(e.x - cxAll, e.y - cyAll) * 0.5;
        if (sc < ws) { ws = sc; weakest = e; }
      }
      if (!focus || weakest.hp < focus.hp || (weakest.hp === focus.hp && len2(weakest.x - cxAll, weakest.y - cyAll) < len2(focus.x - cxAll, focus.y - cyAll) - 220)) focus = weakest;
      cw.focusId = focus.id;
      const fx = focus.x, fy = focus.y;
      const late = t > 46;
      const ahead = nm > nf || (nm === nf && myHP > enHP);
      const baseAng = matan2(cyAll - fy, cxAll - fx);
      // sort own units by angular difference around focus (insertion sort, tiny array)
      for (let i = 1; i < nm; i++) {
        const u = oMn[i];
        const au = angDiff(matan2(u.y - fy, u.x - fx), baseAng);
        let k = i;
        while (k > 0 && angDiff(matan2(oMn[k - 1].y - fy, oMn[k - 1].x - fx), baseAng) > au) { oMn[k] = oMn[k - 1]; k--; }
        oMn[k] = u;
      }
      if (nm === 3) { oSlot[0] = -0.85; oSlot[1] = 0; oSlot[2] = 0.85; }
      else if (nm === 2) { oSlot[0] = -0.85; oSlot[1] = 0; }
      else oSlot[0] = -0.85;
      // gift runner
      let giftRunner = -1, gx = 0, gy = 0, hasGiftPt = false;
      const gift = st.gift;
      if (gift) {
        gx = gift.x; gy = gift.y; hasGiftPt = true;
        let best = Infinity;
        for (let i = 0; i < nm; i++) { const d = len2(oMn[i].x - gx, oMn[i].y - gy); if (d < best) { best = d; giftRunner = oMn[i].id; } }
        let eb = Infinity;
        for (let i = 0; i < nf; i++) { const d = len2(oFn[i].x - gx, oFn[i].y - gy); if (d < eb) eb = d; }
        if (best > eb * 1.15) giftRunner = -1;
      } else if (R.giftTimes) {
        for (let gi = 0; gi < R.giftTimes.length; gi++) {
          const gt = R.giftTimes[gi];
          if (t > gt - 2.4 && t < gt) {
            gx = W / 2; gy = H / 2;
            for (let wi = 0; wi < nw; wi++) {
              const w = walls[wi];
              const nx = clamp(gx, w.x, w.x + w.w), ny = clamp(gy, w.y, w.y + w.h);
              if ((gx - nx) * (gx - nx) + (gy - ny) * (gy - ny) < R.giftRadius * R.giftRadius) { gy = 40; break; }
            }
            let best = Infinity, bi = -1;
            for (let i = 0; i < nm; i++) { const d = len2(oMn[i].x - gx, oMn[i].y - gy); if (d < best) { best = d; bi = oMn[i].id; } }
            let eb = Infinity;
            for (let i = 0; i < nf; i++) { const d = len2(oFn[i].x - gx, oFn[i].y - gy); if (d < eb) eb = d; }
            if (best / SPEED <= (gt - t) + 0.7 && eb / SPEED > best / SPEED + 0.15) { giftRunner = bi; hasGiftPt = true; }
            break;
          }
        }
      }
      // wall bounds
      oWx.length = nw; oWy.length = nw; oWr.length = nw; oWb.length = nw;
      for (let wi = 0; wi < nw; wi++) { const w = walls[wi]; oWx[wi] = w.x; oWy[wi] = w.y; oWr[wi] = w.x + w.w; oWb[wi] = w.y + w.h; }
      // ball info
      const balls = st.balls, nb = balls.length;
      oBX.length = nb; oBY.length = nb; oBVX.length = nb; oBVY.length = nb; oBR.length = nb; oBD.length = nb; oBTE.length = nb;
      for (let bi = 0; bi < nb; bi++) {
        const b = balls[bi], r = b.big ? BIGR : BR;
        oBX[bi] = b.x; oBY[bi] = b.y; oBVX[bi] = b.vx; oBVY[bi] = b.vy; oBR[bi] = UR + r; oBD[bi] = b.big ? 2 : 1;
        let tEnd = 1.25;
        for (let k = 0.05; k <= 1.25 + 1e-9; k += 0.05) {
          const x = b.x + b.vx * k, y = b.y + b.vy * k;
          let stop = false;
          if (x < -20 || x > W + 20 || y < -20 || y > H + 20) stop = true;
          else for (let wi = 0; wi < nw; wi++) {
            if (x >= oWx[wi] - r && x <= oWr[wi] + r && y >= oWy[wi] - r && y <= oWb[wi] + r) { stop = true; break; }
          }
          if (stop) { tEnd = k; break; }
        }
        oBTE[bi] = tEnd;
      }
      const zNow = zoneAt(t), zSoon = zoneAt(t + 1.2);
      const dodgeMul = (late && ahead) ? 1.3 : 1.0;
      const EM = 82;
      for (let ui = 0; ui < nm; ui++) {
        const u = oMn[ui];
        const ux0 = u.x, uy0 = u.y;
        const sAng = baseAng + oSlot[ui];
        let iDist = u.hp >= 3 ? 172 : u.hp === 2 ? 196 : 245;
        if (focus.hp <= 1) iDist -= 15;
        if (u.big && focus.hp <= 2) iDist -= 12;
        if (late && ahead) iDist += 45;
        if (nm < nf) iDist -= 18;
        let axp = fx + mcos(sAng) * iDist, ayp = fy + msin(sAng) * iDist;
        let nx = axp, ny = ayp, isAnchor = true;
        if (giftRunner === u.id && hasGiftPt) { nx = gx; ny = gy; isAnchor = false; }
        else if (wallBlocks(walls, ux0, uy0, axp, ayp, UR * 0.6)) {
          let bx = 0, by = 0, btot = Infinity;
          for (let wi = 0; wi < nw; wi++) {
            if (!segRect(ux0, uy0, axp, ayp, oWx[wi] - UR * 0.6, oWy[wi] - UR * 0.6, oWr[wi] - oWx[wi] + UR * 1.2, oWb[wi] - oWy[wi] + UR * 1.2)) continue;
            const cs = [[oWx[wi] - 34, oWy[wi] - 34], [oWr[wi] + 34, oWy[wi] - 34], [oWx[wi] - 34, oWb[wi] + 34], [oWr[wi] + 34, oWb[wi] + 34]];
            for (let ci = 0; ci < 4; ci++) {
              const cxp = clamp(cs[ci][0], UR + 2, W - UR - 2), cyp = clamp(cs[ci][1], UR + 2, H - UR - 2);
              const tot = len2(ux0 - cxp, uy0 - cyp) + len2(axp - cxp, ayp - cyp);
              if (tot < btot) { btot = tot; bx = cxp; by = cyp; }
            }
          }
          if (btot < Infinity) { nx = bx; ny = by; isAnchor = false; }
        }
        axp = clamp(axp, UR + 2, W - UR - 2); ayp = clamp(ayp, UR + 2, H - UR - 2);
        if (isAnchor) { nx = axp; ny = ayp; }
        // per-unit hoisted values
        const fdx0 = fx - ux0, fdy0 = fy - uy0, fl0 = msq(fdx0 * fdx0 + fdy0 * fdy0) || 1;
        const jsin = msin(t * 10.0 + u.id * 2.3);
        const jkx = (-fdy0 / fl0) * 3.4 * jsin, jky = (fdx0 / fl0) * 3.4 * jsin;
        const mateAng = [0, 0, 0];
        for (let fi = 0; fi < nm; fi++) mateAng[fi] = matan2(oMn[fi].y - fy, oMn[fi].x - fx);
        let nearWall = false;
        for (let wi = 0; wi < nw; wi++) {
          const qx = ux0 < oWx[wi] ? oWx[wi] : (ux0 > oWr[wi] ? oWr[wi] : ux0);
          const qy = uy0 < oWy[wi] ? oWy[wi] : (uy0 > oWb[wi] ? oWb[wi] : uy0);
          const qdx = ux0 - qx, qdy = uy0 - qy;
          if (qdx * qdx + qdy * qdy < 84 * 84) { nearWall = true; break; }
        }
        const doOpen = u.reload > 0.5;
        const zA0 = zNow.x0 + UR + 4, zA1 = zNow.x1 - UR - 4, zB0 = zSoon.x0 + UR + 8, zB1 = zSoon.x1 - UR - 8;
        const giftHere = giftRunner === u.id && hasGiftPt;
        // filter to balls that could possibly matter for this unit
        const actB = [];
        for (let bi = 0; bi < nb; bi++) {
          const rx = ux0 - oBX[bi], ry = uy0 - oBY[bi];
          const vv = oBVX[bi] * oBVX[bi] + oBVY[bi] * oBVY[bi];
          let tt = vv > 1e-9 ? -(rx * oBVX[bi] + ry * oBVY[bi]) / vv : 0;
          const tmax = oBTE[bi] < 1.25 ? oBTE[bi] : 1.25;
          if (tt < 0) tt = 0; else if (tt > tmax) tt = tmax;
          const ddx = rx + oBVX[bi] * tt, ddy = ry + oBVY[bi] * tt;
          const dd0 = msq(ddx * ddx + ddy * ddy);
          if (dd0 < oBR[bi] + 26 + 155) actB.push(bi);
        }
        const nAct = actB.length;
        let bestC = Infinity, bestI = 0;
        for (let di = 0; di < 33; di++) {
          const mx = CDX[di], my = CDY[di];
          const uvx = CDUX[di], uvy = CDUY[di];
          let c = 0;
          for (let ai = 0; ai < nAct; ai++) {
            const bi = actB[ai];
            const rx = ux0 - oBX[bi], ry = uy0 - oBY[bi];
            const rvx = uvx - oBVX[bi], rvy = uvy - oBVY[bi];
            const vv = rvx * rvx + rvy * rvy;
            let tt = vv > 1e-9 ? -(rx * rvx + ry * rvy) / vv : 0;
            const tmax = oBTE[bi] < 1.25 ? oBTE[bi] : 1.25;
            if (tt < 0) tt = 0; else if (tt > tmax) tt = tmax;
            const ddx = rx + rvx * tt, ddy = ry + rvy * tt;
            const dd = msq(ddx * ddx + ddy * ddy);
            const rr = oBR[bi];
            if (dd < rr + 3) c += dodgeMul * (4600 * oBD[bi] + 220 * (1 - tt / 1.25));
            else if (dd < rr + 26) { const q = rr + 26 - dd; c += dodgeMul * q * q * 0.35 * oBD[bi]; }
          }
          let x1 = ux0 + uvx * 0.6, y1 = uy0 + uvy * 0.6;
          if (nearWall) {
            for (let k = 0; k < 3; k++) {
              for (let wi = 0; wi < nw; wi++) {
                const w = walls[wi];
                if (x1 < oWx[wi] - UR || x1 > oWr[wi] + UR || y1 < oWy[wi] - UR || y1 > oWb[wi] + UR) continue;
                if (circlePush(x1, y1, UR, w)) { x1 += PUSH.x; y1 += PUSH.y; }
              }
            }
            if (segHitB(ux0, uy0, x1, y1, UR * 0.5, oWx, oWy, oWr, oWb, nw)) c += 10;
          }
          if (x1 < UR) x1 = UR; else if (x1 > W - UR) x1 = W - UR;
          if (y1 < UR) y1 = UR; else if (y1 > H - UR) y1 = H - UR;
          if (x1 < zA0 || x1 > zA1) c += 3000;
          if (x1 < zB0 || x1 > zB1) c += 420;
          if (x1 < EM && !(fx < x1 - 20)) c += (EM - x1) * 1.35;
          if (x1 > W - EM && !(fx > x1 + 20)) c += (x1 - (W - EM)) * 1.35;
          if (y1 < EM && !(fy < y1 - 20)) c += (EM - y1) * 1.35;
          if (y1 > H - EM && !(fy > y1 + 20)) c += (y1 - (H - EM)) * 1.35;
          {
            const dnx = x1 - nx, dny = y1 - ny;
            const dn = msq(dnx * dnx + dny * dny);
            if (isAnchor) c += mmx(0, dn - 30) * 0.85; else c += dn * 1.15;
            if (giftHere && dn < UR + R.giftRadius + 6) c -= 250;
            if (isAnchor) {
              const dFx = x1 - fx, dFy = y1 - fy;
              const dF = msq(dFx * dFx + dFy * dFy);
              if (dF < 72) c += (72 - dF) * 2.0;
              if (nearWall && segHitB(x1, y1, fx, fy, 2, oWx, oWy, oWr, oWb, nw)) c += 95;
              const myAng = matan2(dFy, dFx);
              for (let fi = 0; fi < nm; fi++) {
                if (fi === ui) continue;
                let ad = myAng - mateAng[fi];
                if (ad > Math.PI) ad -= TAU; else if (ad < -Math.PI) ad += TAU;
                if (ad < 0) ad = -ad;
                if (ad < 0.85) c += (0.85 - ad) * 170;
              }
              if (doOpen) {
                let open = 0;
                for (let ei = 0; ei < nf; ei++) { const e = oFn[ei]; if (!wallBlocks(walls, e.x, e.y, x1, y1, 2)) open++; }
                c += open * 4;
              }
            }
          }
          for (let fi = 0; fi < nm; fi++) {
            if (fi === ui) continue;
            const f = oMn[fi];
            const ddx2 = x1 - f.x, ddy2 = y1 - f.y; const dd2 = msq(ddx2 * ddx2 + ddy2 * ddy2);
            if (dd2 < 85) c += (85 - dd2) * 1.3;
          }
          {
            const dCx = x1 - cxAll, dCy = y1 - cyAll;
            const dC = msq(dCx * dCx + dCy * dCy);
            if (dC > 205) c += (dC - 205) * 0.95;
          }
          c -= mx * jkx + my * jky;
          if (di === 0) c += 0.01;
          if (c < bestC - 1e-9) { bestC = c; bestI = di; }
        }
        oMx[u.id] = CDX[bestI]; oMy[u.id] = CDY[bestI];
      }
    }

    // ------------------------------------------------------------------ state tracking
    if (!mem.origWalls) mem.origWalls = s.walls.map(w => ({ cx: w.x + w.w / 2, cy: w.y + w.h / 2, ow: w.w, oh: w.h }));
    if (mem.ballTrack == null) mem.ballTrack = [];
    {
      const prev = mem.ballTrack;
      for (let i = 0; i < prev.length; i++) { const b = prev[i]; b.x += b.vx * DT; b.y += b.vy * DT; b.dist += b.sp * DT; }
      const used = new Array(prev.length).fill(false);
      const nt = [];
      for (const b of s.balls) {
        let bi = -1, bd = 12;
        for (let i = 0; i < prev.length; i++) {
          if (used[i]) continue;
          const d = mhyp(prev[i].x - b.x, prev[i].y - b.y);
          if (d < bd && prev[i].mine === b.mine && prev[i].big === b.big) { bd = d; bi = i; }
        }
        const r = b.big ? BIGR : BR, sp = b.big ? R.bigBallSpeed : R.ballSpeed;
        if (bi >= 0) { used[bi] = true; nt.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, mine: b.mine, big: b.big, dist: mmin(R.range, prev[bi].dist), r, sp, dmg: b.big ? 2 : 1 }); }
        else nt.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, mine: b.mine, big: b.big, dist: sp * DT, r, sp, dmg: b.big ? 2 : 1 });
      }
      mem.ballTrack = nt;
    }
    const tracked = mem.ballTrack;

    mem.ePos = mem.ePos || {}; mem.eVel = mem.eVel || {};
    for (const e of s.enemies) {
      const p = mem.ePos[e.id];
      let vx = p ? (e.x - p.x) / DT : 0, vy = p ? (e.y - p.y) / DT : 0;
      const vl = mhyp(vx, vy);
      if (vl > SPEED) { vx = vx / vl * SPEED; vy = vy / vl * SPEED; }
      const old = mem.eVel[e.id] || { x: 0, y: 0 };
      mem.eVel[e.id] = { x: 0.6 * vx + 0.4 * old.x, y: 0.6 * vy + 0.4 * old.y };
    }
    mem.ePos = {};
    for (const e of s.enemies) mem.ePos[e.id] = { x: e.x, y: e.y };
    const eVel = mem.eVel;

    const E = s.enemies.filter(e => e.alive);
    const ours = s.me.filter(u => u.alive);
    if (!E.length || !ours.length) return s.me.map(() => ({}));

    const mirrorWalls = (walls) => walls.map(w => ({ x: W - w.x - w.w, y: w.y, w: w.w, h: w.h, hp: w.hp }));

    // keep the opponent's focus shadow in sync on the real state
    mem.oppCw = mem.oppCw || { focusId: null };
    {
      const units = [];
      for (const e of s.enemies) units.push({ team: 0, id: e.id, x: W - e.x, y: e.y, hp: e.hp, alive: e.alive, big: e.big, reload: 0 });
      for (const u of s.me) units.push({ team: 1, id: u.id, x: W - u.x, y: u.y, hp: u.hp, alive: u.alive, big: u.big, reload: u.reload });
      focusUpdate(units, mem.oppCw);
    }

    // ------------------------------------------------------------------ shared movement policy (frame-agnostic)
    const FAN = 1.06, RAD = 162, EM = 72;
    const MOVEDIRS = [[0, 0]];
    for (let i = 0; i < 64; i++) { const a = i * Math.PI / 32; MOVEDIRS.push([mcos(a), msin(a)]); }

    function safeGiftPoint(g) {
      const dx = W / 2 - g.x, dy = H / 2 - g.y, dl = msq(dx * dx + dy * dy);
      if (dl < 40) return g;
      return { x: g.x + dx / dl * 24, y: g.y + dy / dl * 24 };
    }
    function giftRunInfo(tNow, mineU, foeU, gift, walls) {
      let run = -1, pt = null;
      if (gift) {
        pt = safeGiftPoint(gift);
        let best = Infinity;
        for (const u of mineU) { const d = dist(u.x, u.y, gift.x, gift.y); if (d < best) { best = d; run = u.id; } }
        let eb = Infinity;
        for (const e of foeU) { const d = dist(e.x, e.y, gift.x, gift.y); if (d < eb) eb = d; }
        if (best > eb * 1.25) run = -1;
      } else {
        for (const gt of R.giftTimes) {
          if (tNow > gt - 3.0 && tNow < gt) {
            let gp = { x: W / 2, y: H / 2 };
            for (const w of walls) if (circlePush(gp.x, gp.y, R.giftRadius, w)) { gp = { x: W / 2, y: 40 }; break; }
            let best = Infinity, bi = -1;
            for (const u of mineU) { const d = dist(u.x, u.y, gp.x, gp.y); if (d < best) { best = d; bi = u.id; } }
            let eb = Infinity;
            for (const e of foeU) { const d = dist(e.x, e.y, gp.x, gp.y); if (d < eb) eb = d; }
            if (best / SPEED <= (gt - tNow) + 0.35 && eb / SPEED > best / SPEED - 0.1) { run = bi; pt = safeGiftPoint(gp); }
            break;
          }
        }
      }
      return { run, pt };
    }

    // ours: alive unit objects with id,x,y,hp,big; foes: alive enemies id,x,y; tgtU: {id,x,y};
    // ballL: {x,y,vx,vy,r,dmg,sp,dist}. Returns {id: [mx,my]}.
    function ourMovesWorld(tNow, walls, mineU, foeU, ballL, tgtU, giftRun, giftPt) {
      const out = {};
      if (!mineU.length || !tgtU) return out;
      let cx = 0, cy = 0;
      for (const u of mineU) { cx += u.x; cy += u.y; }
      cx /= mineU.length; cy /= mineU.length;
      const baseAng = matan2(cy - tgtU.y, cx - tgtU.x);
      const sorted = mineU.slice().sort((p, q) => angDiff(matan2(p.y - tgtU.y, p.x - tgtU.x), baseAng) - angDiff(matan2(q.y - tgtU.y, q.x - tgtU.x), baseAng));
      const slot = {};
      const nAlive = sorted.length;
      const FAN2 = 0.66, RAD2 = 135;
      if (nAlive === 3) { slot[sorted[0].id] = baseAng - FAN; slot[sorted[1].id] = baseAng; slot[sorted[2].id] = baseAng + FAN; }
      else if (nAlive === 2) { slot[sorted[0].id] = baseAng - FAN2; slot[sorted[1].id] = baseAng + FAN2; }
      else slot[sorted[0].id] = baseAng;
      const leadX = tgtU.x + (tgtU.vx || 0) * 0.2, leadY = tgtU.y + (tgtU.vy || 0) * 0.2;
      const zN = zoneAt(tNow), zS = zoneAt(tNow + 1.4);
      const nWalls = walls.length;
      const qXA = [], qYA = [], qXB = [], qYB = [];
      for (let wi = 0; wi < nWalls; wi++) { const w = walls[wi]; qXA.push(w.x); qYA.push(w.y); qXB.push(w.x + w.w); qYB.push(w.y + w.h); }
      const bI = [];
      for (let bi = 0; bi < ballL.length; bi++) {
        const b = ballL[bi];
        const remainT = mmx(0, (R.range - b.dist) / b.sp);
        const tEnd = mmin(rayWallT(walls, b.x, b.y, b.vx, b.vy, b.r), remainT, 1.35);
        bI.push({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r, dmg: b.dmg != null ? b.dmg : (b.big ? 2 : 1), tEnd });
      }
      for (let ui = 0; ui < mineU.length; ui++) {
        const u = mineU[ui];
        const isGift = giftRun === u.id && !!giftPt;
        let ax, ay, isAnchor = true;
        if (isGift) { ax = giftPt.x; ay = giftPt.y; isAnchor = false; }
        else {
          const a = slot[u.id], R0 = (nAlive === 2 ? RAD2 : RAD) + (u.hp <= 1 ? 16 : u.hp === 2 ? 8 : 0);
          let vx = mcos(a) * R0, vy = msin(a) * R0;
          const MG = 82;
          for (let it = 0; it < 2; it++) {
            if (leadY + vy < MG) { const dy = clamp(MG - leadY, -R0, R0); const s2 = msq(mmx(0, R0 * R0 - dy * dy)); vx = (vx >= 0 ? 1 : -1) * s2; vy = dy; }
            else if (leadY + vy > H - MG) { const dy = clamp(H - MG - leadY, -R0, R0); const s2 = msq(mmx(0, R0 * R0 - dy * dy)); vx = (vx >= 0 ? 1 : -1) * s2; vy = dy; }
            if (leadX + vx < MG) { const dx = clamp(MG - leadX, -R0, R0); const s2 = msq(mmx(0, R0 * R0 - dx * dx)); vy = (vy >= 0 ? 1 : -1) * s2; vx = dx; }
            else if (leadX + vx > W - MG) { const dx = clamp(W - MG - leadX, -R0, R0); const s2 = msq(mmx(0, R0 * R0 - dx * dx)); vy = (vy >= 0 ? 1 : -1) * s2; vx = dx; }
          }
          ax = clamp(leadX + vx, UR + 6, W - UR - 6);
          ay = clamp(leadY + vy, UR + 6, H - UR - 6);
        }
        let nx = ax, ny = ay;
        if (!isGift && wallBlocks(walls, u.x, u.y, ax, ay, UR * 0.6)) {
          let btot = Infinity, bx = 0, by = 0;
          for (let wi = 0; wi < walls.length; wi++) {
            const w = walls[wi];
            if (!segRect(u.x, u.y, ax, ay, w.x - UR * 0.6, w.y - UR * 0.6, w.w + UR * 1.2, w.h + UR * 1.2)) continue;
            const c0 = [[w.x - 32, w.y - 32], [w.x + w.w + 32, w.y - 32], [w.x - 32, w.y + w.h + 32], [w.x + w.w + 32, w.y + w.h + 32]];
            for (let ci = 0; ci < 4; ci++) {
              const cxp = clamp(c0[ci][0], UR + 4, W - UR - 4), cyp = clamp(c0[ci][1], UR + 4, H - UR - 4);
              const tot = mhyp(u.x - cxp, u.y - cyp) + mhyp(ax - cxp, ay - cyp);
              if (tot < btot) { btot = tot; bx = cxp; by = cyp; }
            }
          }
          if (btot < Infinity) { nx = bx; ny = by; isAnchor = false; }
        }
        const ux0 = u.x, uy0 = u.y, uid = u.id;
        let nearW = false;
        for (let wi = 0; wi < walls.length; wi++) {
          const w = walls[wi];
          const qx = ux0 < w.x ? w.x : (ux0 > w.x + w.w ? w.x + w.w : ux0);
          const qy = uy0 < w.y ? w.y : (uy0 > w.y + w.h ? w.y + w.h : uy0);
          const qdx = ux0 - qx, qdy = uy0 - qy;
          if (qdx * qdx + qdy * qdy < 88 * 88) { nearW = true; break; }
        }
        const zA0 = zN.x0 + UR + 5, zA1 = zN.x1 - UR - 5, zB0 = zS.x0 + UR + 10, zB1 = zS.x1 - UR - 10;
        const nM = mineU.length, nF = foeU.length;
        const actB = [];
        for (let bi = 0; bi < bI.length; bi++) {
          const b = bI[bi];
          const rx = ux0 - b.x, ry = uy0 - b.y;
          const vv = b.vx * b.vx + b.vy * b.vy;
          let tt = vv > 1e-9 ? -(rx * b.vx + ry * b.vy) / vv : 0;
          if (tt < 0) tt = 0; else if (tt > b.tEnd) tt = b.tEnd;
          const ddx = rx + b.vx * tt, ddy = ry + b.vy * tt;
          const dd0 = msq(ddx * ddx + ddy * ddy);
          if (dd0 < UR + b.r + 26 + 155) actB.push(b);
        }
        const nB = actB.length;
        let bestMove = MOVEDIRS[0], bestCost = Infinity;
        for (let di = 0; di < 65; di++) {
          const d0 = MOVEDIRS[di];
          const mx = d0[0], my = d0[1];
          let uvx = mx * SPEED, uvy = my * SPEED;
          let blockedCost = 0, x1, y1;
          if (nearW) {
            // effective velocity after this tick's wall push-out & field clamp
            let tx = ux0 + uvx * DT, ty = uy0 + uvy * DT;
            for (let wi = 0; wi < walls.length; wi++) { const w = walls[wi]; if (circlePush(tx, ty, UR, w)) { tx += PUSH.x; ty += PUSH.y; } }
            if (tx < UR) tx = UR; else if (tx > W - UR) tx = W - UR;
            if (ty < UR) ty = UR; else if (ty > H - UR) ty = H - UR;
            const effX = (tx - ux0) / DT, effY = (ty - uy0) / DT;
            if (effX * effX + effY * effY < (SPEED - 15) * (SPEED - 15)) blockedCost = 8;
            uvx = effX; uvy = effY;
            x1 = ux0 + uvx * 0.6; y1 = uy0 + uvy * 0.6;
            for (let wi = 0; wi < walls.length; wi++) { const w = walls[wi]; if (circlePush(x1, y1, UR, w)) { x1 += PUSH.x; y1 += PUSH.y; } }
          } else {
            x1 = ux0 + uvx * 0.6; y1 = uy0 + uvy * 0.6;
          }
          let c = blockedCost;
          if (nearW && segHitB(ux0, uy0, x1, y1, UR * 0.5, qXA, qYA, qXB, qYB, nWalls)) c += 12;
          for (let bi = 0; bi < nB; bi++) {
            const b = actB[bi];
            const rx = ux0 - b.x, ry = uy0 - b.y;
            const rvx = uvx - b.vx, rvy = uvy - b.vy;
            const vv = rvx * rvx + rvy * rvy;
            let tt = vv > 1e-9 ? -(rx * rvx + ry * rvy) / vv : 0;
            if (tt < 0) tt = 0; else if (tt > b.tEnd) tt = b.tEnd;
            const ddx = rx + rvx * tt, ddy = ry + rvy * tt;
            const dd = msq(ddx * ddx + ddy * ddy);
            const mm = dd - (UR + b.r);
            if (mm < 4) c += 9000 * b.dmg + (4 - mm) * 1400 * b.dmg + 300 * (1 - tt / 1.35);
            else if (mm < 26) { const q = 26 - mm; c += q * q * 0.5 * b.dmg; }
          }
          if (x1 < UR) x1 = UR; else if (x1 > W - UR) x1 = W - UR;
          if (y1 < UR) y1 = UR; else if (y1 > H - UR) y1 = H - UR;
          if (x1 < zA0 || x1 > zA1) c += 4200;
          if (x1 < zB0 || x1 > zB1) c += 520;
          if (x1 < EM && !(tgtU.x < x1 - 20)) c += (EM - x1) * 1.7;
          if (x1 > W - EM && !(tgtU.x > x1 + 20)) c += (x1 - (W - EM)) * 1.7;
          if (y1 < EM && !(tgtU.y < y1 - 20)) c += (EM - y1) * 1.7;
          if (y1 > H - EM && !(tgtU.y > y1 + 20)) c += (y1 - (H - EM)) * 1.7;
          {
            const dnx = x1 - nx, dny = y1 - ny;
            const dn = msq(dnx * dnx + dny * dny);
            if (isAnchor) c += mmx(0, dn - 22) * 0.95; else c += dn * 1.1;
            if (isGift && dn < UR + R.giftRadius + 6) c -= 300;
          }
          for (let fi = 0; fi < nM; fi++) {
            const f = mineU[fi];
            if (f.id === uid) continue;
            const ddx2 = x1 - f.x, ddy2 = y1 - f.y; const dd2 = msq(ddx2 * ddx2 + ddy2 * ddy2);
            if (dd2 < 80) c += (80 - dd2) * 1.4;
          }
          for (let ei = 0; ei < nF; ei++) {
            const e = foeU[ei];
            const ddx = x1 - e.x, ddy = y1 - e.y; const de = msq(ddx * ddx + ddy * ddy);
            const minD = e.id === tgtU.id ? 125 : 150;
            if (de < minD) c += (minD - de) * 1.6;
          }
          if (di === 0) c += 0.02;
          if (c < bestCost - 1e-9) { bestCost = c; bestMove = d0; }
        }
        out[u.id] = bestMove;
      }
      return out;
    }

    // ------------------------------------------------------------------ volley prediction (opponent frame)
    function buildBase() {
      const walls = [];
      for (const w of s.walls) {
        const cxw = w.x + w.w / 2, cyw = w.y + w.h / 2;
        let ow = w.w, oh = w.h;
        for (const o of mem.origWalls) if (mabs(o.cx - cxw) < 1 && mabs(o.cy - cyw) < 1) { ow = o.ow; oh = o.oh; break; }
        walls.push({ x: W - w.x - w.w, y: w.y, w: w.w, h: w.h, hp: w.hp, cx: W - cxw, cy: cyw, ow, oh });
      }
      const units = [];
      for (const e of s.enemies) {
        const pe = mem.ePosPrev && mem.ePosPrev[e.id] ? mem.ePosPrev[e.id] : null;
        const ev = eVel[e.id] || { x: 0, y: 0 };
        units.push({ team: 0, id: e.id, x: W - e.x, y: e.y, hp: e.hp, alive: e.alive, big: e.big, reload: 0, lvx: -ev.x, lvy: ev.y });
      }
      for (const u of s.me) {
        units.push({ team: 1, id: u.id, x: W - u.x, y: u.y, hp: u.hp, alive: u.alive, big: u.big, reload: u.reload, lvx: 0, lvy: 0 });
      }
      const balls = tracked.map(b => ({ x: W - b.x, y: b.y, vx: -b.vx, vy: b.vy, big: b.big, team: b.mine ? 1 : 0, owner: -1, dist: b.dist, extra: -1, r: b.r, dmg: b.big ? 2 : 1, sp: b.sp }));
      let giftIdx = 0;
      for (const gt of R.giftTimes) if (s.t >= gt) giftIdx++;
      return { t: s.t, walls, units, balls, gift: s.gift ? { x: W - s.gift.x, y: s.gift.y } : null, giftIdx, focusId: mem.oppCw.focusId };
    }

    function runSim(base, shots, targetId, maxT) {
      const st = {
        t: base.t,
        walls: base.walls.map(w => ({ x: w.x, y: w.y, w: w.w, h: w.h, hp: w.hp, cx: w.cx, cy: w.cy, ow: w.ow, oh: w.oh })),
        units: base.units.map(u => ({ team: u.team, id: u.id, x: u.x, y: u.y, hp: u.hp, alive: u.alive, big: u.big, reload: u.reload, lvx: u.lvx || 0, lvy: u.lvy || 0 })),
        balls: base.balls.map(b => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, big: b.big, team: b.team, owner: b.owner, dist: b.dist, extra: -1, r: b.r, dmg: b.dmg })),
        gift: base.gift ? { x: base.gift.x, y: base.gift.y } : null, giftIdx: base.giftIdx
      };
      const cw = { focusId: base.focusId };
      const info = shots.map((sh, i) => ({ idx: i, owner: sh.owner, big: sh.big, r: sh.r, dmg: sh.dmg, sp: sh.sp, hit: null, minD: Infinity, xAtMin: 0, yAtMin: 0 }));
      let target = null;
      for (const u of st.units) if (u.team === 0 && u.id === targetId) target = u;
      for (let step = 0; step < 42; step++) {
        const tau = st.t;
        if (tau - base.t > maxT) break;
        // 1. both sides decide on the pre-tick state
        oppCommands(st, cw);
        for (const u of st.units) { if (u.team === 0) { u.cmx = oMx[u.id]; u.cmy = oMy[u.id]; } }
        {
          const mine = [], foes = [];
          for (let i = 0; i < st.units.length; i++) { const u = st.units[i]; if (u.alive) (u.team === 1 ? mine : foes).push(u); }
          const tg = (target && target.alive) ? target : (foes.length ? foes[0] : null);
          if (mine.length && tg) {
            const gi = giftRunInfo(tau, mine, foes, st.gift, st.walls);
            tg.vx = tg.lvx || 0; tg.vy = tg.lvy || 0;
            const gm = ourMovesWorld(tau, st.walls, mine, foes, st.balls, tg, gi.run, gi.pt);
            for (const u of mine) { const mv = gm[u.id] || [0, 0]; u.cmx = mv[0]; u.cmy = mv[1]; }
          }
        }
        // 2. throws
        if (step === 0) {
          for (let i = 0; i < shots.length; i++) {
            const sh = shots[i];
            let su = null;
            for (const u of st.units) if (u.team === 1 && u.id === sh.owner) su = u;
            if (!su || !su.alive) continue;
            const dx = sh.tx - su.x, dy = sh.ty - su.y, dl = msq(dx * dx + dy * dy) || 1;
            const ux = dx / dl, uy = dy / dl, off = UR + 4;
            st.balls.push({ x: su.x + ux * off, y: su.y + uy * off, vx: ux * sh.sp, vy: uy * sh.sp, big: sh.big, team: 1, owner: sh.owner, dist: 0, extra: i, r: sh.r, dmg: sh.dmg, sp: sh.sp });
          }
        }
        // 3a. thaw
        const mk = meltK(tau);
        if (mk < 1) {
          for (let wi = st.walls.length - 1; wi >= 0; wi--) {
            const w = st.walls[wi];
            w.w = w.ow * mk; w.h = w.oh * mk; w.x = w.cx - w.w / 2; w.y = w.cy - w.h / 2;
            if (mmin(w.w, w.h) < 6) st.walls.splice(wi, 1);
          }
        }
        // 3. move units
        for (const u of st.units) { u.ox = u.x; u.oy = u.y; }
        for (const u of st.units) {
          if (!u.alive) continue;
          u.x += u.cmx * SPEED * DT; u.y += u.cmy * SPEED * DT;
          for (let wi = 0; wi < st.walls.length; wi++) { const w = st.walls[wi]; if (circlePush(u.x, u.y, UR, w)) { u.x += PUSH.x; u.y += PUSH.y; } }
          if (u.x < UR) u.x = UR; else if (u.x > W - UR) u.x = W - UR;
          if (u.y < UR) u.y = UR; else if (u.y > H - UR) u.y = H - UR;
        }
        for (let i = 0; i < st.units.length; i++) for (let j = i + 1; j < st.units.length; j++) {
          const a = st.units[i], b = st.units[j];
          if (!a.alive || !b.alive) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = msq(dx * dx + dy * dy);
          if (d < 2 * UR && d > 1e-6) { const p = (2 * UR - d) / (2 * d); a.x -= dx * p; a.y -= dy * p; b.x += dx * p; b.y += dy * p; }
        }
        // 4. gift
        if (st.giftIdx < R.giftTimes.length && tau >= R.giftTimes[st.giftIdx]) {
          st.gift = { x: W / 2, y: H / 2 }; st.giftIdx++;
          for (const w of st.walls) { const nx = clamp(st.gift.x, w.x, w.x + w.w), ny = clamp(st.gift.y, w.y, w.y + w.h); if ((st.gift.x - nx) * (st.gift.x - nx) + (st.gift.y - ny) * (st.gift.y - ny) < R.giftRadius * R.giftRadius) { st.gift.y = 40; break; } }
        }
        if (st.gift) for (const u of st.units) {
          if (u.alive && len2(u.x - st.gift.x, u.y - st.gift.y) < UR + R.giftRadius) { u.big = true; st.gift = null; break; }
        }
        // 5. balls
        const keep = [];
        for (const b of st.balls) {
          let dead = false;
          const sp = b.sp || msq(b.vx * b.vx + b.vy * b.vy);
          for (let k = 0; k < 2 && !dead; k++) {
            b.x += b.vx * DT / 2; b.y += b.vy * DT / 2; b.dist += sp * DT / 2;
            for (const u of st.units) {
              if (!u.alive || (u.team === b.team && u.id === b.owner && b.dist < 30)) continue;
              const ddx = u.x - b.x, ddy = u.y - b.y, rr = UR + b.r;
              if (ddx * ddx + ddy * ddy < rr * rr) {
                u.hp -= b.dmg; dead = true;
                if (u.hp <= 0) { u.hp = 0; u.alive = false; }
                if (b.extra >= 0) { info[b.extra].hit = { team: u.team, id: u.id, t: tau + (k + 1) * DT / 2 }; info[b.extra].done = true; }
                break;
              }
            }
            if (dead) break;
            for (let wi = 0; wi < st.walls.length; wi++) {
              const w = st.walls[wi];
              if (circlePush(b.x, b.y, b.r, w)) {
                w.hp -= b.dmg; dead = true;
                if (w.hp <= 0) st.walls.splice(wi, 1);
                break;
              }
            }
            if (!dead && (b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20 || b.dist > R.range)) dead = true;
          }
          if (!dead) keep.push(b);
          if (b.extra >= 0) {
            if (dead) info[b.extra].done = true;
            else if (target && target.alive) {
              const inf = info[b.extra];
              const d = len2(target.x - b.x, target.y - b.y);
              if (d < inf.minD) { inf.minD = d; inf.xAtMin = target.x; inf.yAtMin = target.y; }
              else if (d > inf.minD + 80) inf.done = true;
            }
          }
        }
        st.balls = keep;
        {
          let pend = 0;
          for (let i = 0; i < shots.length; i++) if (!info[i].done) pend++;
          if (!pend) break;
        }
        // 7. timers
        for (const u of st.units) {
          u.reload -= DT;
          const dxm = u.x - (u.ox != null ? u.ox : u.x), dym = u.y - (u.oy != null ? u.oy : u.y);
          u.lvx = dxm / DT; u.lvy = dym / DT;
        }
        st.t += DT;
      }
      return info;
    }

    // ------------------------------------------------------------------ targeting & formation
    let ocx = 0, ocy = 0;
    for (const u of ours) { ocx += u.x; ocy += u.y; }
    ocx /= ours.length; ocy /= ours.length;

    // choose the enemy that the most of our alive units can hit cleanly (prefer triples), then low hp, then close
    function canShootUnit(u, e, r2) {
      const ddx = e.x - u.x, ddy = e.y - u.y;
      if (ddx * ddx + ddy * ddy > (R.range - 12) * (R.range - 12)) return false;
      if (wallBlocks(s.walls, u.x, u.y, e.x, e.y, r2 || BR)) return false;
      return true;
    }
    let tgt = E[0], tgtSc = -Infinity;
    for (const e of E) {
      let k = 0;
      for (const u of ours) if (canShootUnit(u, e, u.big ? BIGR : BR)) k++;
      let sc = k * 340 - e.hp * 300 - dist(e.x, e.y, ocx, ocy) * 0.55 + (e.big ? 25 : 0);
      if (e.id === mem.targetId) sc += 120;
      if (sc > tgtSc) { tgtSc = sc; tgt = e; }
    }
    mem.targetId = tgt.id;

    const giftInfo = giftRunInfo(s.t, ours, E, s.gift, s.walls);
    const giftRunner = giftInfo.run, giftPt = giftInfo.pt;

    // ------------------------------------------------------------------ volley plan & throw decisions
    const cmdByUnit = {};
    for (const u of s.me) cmdByUnit[u.id] = {};

    const readyAlive = ours.filter(u => u.reload <= 0);
    const allReady = readyAlive.length === ours.length;
    if (!allReady) mem.readySince = null;
    else if (mem.readySince == null) mem.readySince = s.t;

    if (allReady && s.t >= (mem.nextPlanT || 0)) {
      let firedThisTick = false;
      const txC = W - tgt.x, tyC = tgt.y;
      const wallC = mirrorWalls(s.walls);
      const shooters = readyAlive.map(u => ({ id: u.id, x: W - u.x, y: u.y, big: u.big, sp: u.big ? R.bigBallSpeed : R.ballSpeed, r: u.big ? BIGR : BR, dmg: u.big ? 2 : 1 }));
      const usable = shooters.filter(sh => {
        const d = dist(sh.x, sh.y, txC, tyC);
        if (d > R.range - 12) return false;
        if (wallBlocks(wallC, sh.x, sh.y, txC, tyC, sh.r)) return false;
        for (const o of shooters) {
          if (o.id === sh.id) continue;
          if (distToSeg(o.x, o.y, sh.x, sh.y, txC, tyC) < UR + sh.r + 4) return false;
        }
        return true;
      });
      if (usable.length >= 1) {
        const base = buildBase();
        const tv = eVel[tgt.id] || { x: 0, y: 0 };
        let aims = usable.map(sh => {
          const d = dist(sh.x, sh.y, txC, tyC);
          const tt = d / sh.sp;
          return { x: clamp(txC - tv.x * tt, 10, W - 10), y: clamp(tyC + tv.y * tt, 10, H - 10) };
        });
        let bestAims = null, bestScore = -Infinity, bestHits = 0;
        const maxIt = usable.length >= 2 ? 2 : 1;
        for (let it = 0; it < maxIt; it++) {
          const shots = usable.map((sh, i) => ({ team: 1, owner: sh.id, x0: sh.x, y0: sh.y, tx: aims[i].x, ty: aims[i].y, big: sh.big, sp: sh.sp, r: sh.r, dmg: sh.dmg }));
          let maxT = 0.25;
          for (const sh of shots) { const arr = dist(sh.x0, sh.y0, sh.tx, sh.ty) / sh.sp + 0.22; if (arr > maxT) maxT = arr; }
          if (maxT > 0.85) maxT = 0.85;
          const res = runSim(base, shots, tgt.id, maxT);
          let score = 0, hits = 0;
          for (const inf of res) {
            if (inf.hit) {
              if (inf.hit.team === 0 && inf.hit.id === tgt.id) { score += 10 * inf.dmg; hits++; }
              else if (inf.hit.team === 0) score += 3 * inf.dmg;
              else score -= 12 * inf.dmg;
            } else {
              score -= mmx(0, inf.minD - (UR + inf.r)) * 0.02;
            }
          }
          if (score > bestScore) { bestScore = score; bestHits = hits; bestAims = aims.map(a => ({ x: a.x, y: a.y })); }
          if (hits === res.length) break;
          let moved = false;
          aims = aims.map((a, i) => {
            const inf = res[i];
            if (isFinite(inf.minD)) {
              const nx = a.x + 0.7 * (inf.xAtMin - a.x), ny = a.y + 0.7 * (inf.yAtMin - a.y);
              if (mabs(nx - a.x) + mabs(ny - a.y) > 0.5) moved = true;
              return { x: clamp(nx, 4, W - 4), y: clamp(ny, 4, H - 4) };
            }
            return a;
          });
          if (!moved) break;
        }
        const holdMax = usable.length >= 3 ? 1.6 : 0.9;
        const heldLong = mem.readySince != null && s.t - mem.readySince >= holdMax - 1e-6;
        const wantFire = bestHits >= 1 || heldLong;
        if (wantFire && bestAims) {
          firedThisTick = true;
          for (let i = 0; i < usable.length; i++) {
            cmdByUnit[usable[i].id].throw = [W - bestAims[i].x, bestAims[i].y];
          }
        }
      }
      if (firedThisTick) mem.readySince = null;
      mem.nextPlanT = firedThisTick ? 0 : s.t + 0.24;
    }

    // ------------------------------------------------------------------ issue commands
    const tvr = eVel[tgt.id] || { x: 0, y: 0 };
    const realMoves = ourMovesWorld(s.t, s.walls, ours, E, tracked, { id: tgt.id, x: tgt.x, y: tgt.y, vx: tvr.x, vy: tvr.y }, giftRunner, giftPt);
    return s.me.map(u => {
      if (!u.alive) return {};
      const cmd = cmdByUnit[u.id] || {};
      const mv = realMoves[u.id] || [0, 0];
      cmd.move = [mv[0], mv[1]];
      return cmd;
    });
  }
});

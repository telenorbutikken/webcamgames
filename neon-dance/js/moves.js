// Bevegelser og positurer.
// En positur er gitt som retninger (grader) for hvert kroppssegment, i skjermkoordinater:
// 0 = høyre, 90 = ned, 180/-180 = venstre, -90 = opp.
// la = armen på venstre side av skjermen (spillerens venstre arm i speilbildet), ra = høyre side.
// Hver arm: [overarm, underarm]. Hvert bein: [lår, legg].

const LEGS = { ll: [97, 92], rl: [83, 88] };
const DOWN = { la: [100, 95], ra: [80, 85] };

function P(o) { return { ...DOWN, ...LEGS, ...o }; }

export const MOVES = {
  hender_opp: { name: 'Hendene opp!', level: 1, frames: [P({ la: [-118, -112], ra: [-62, -68] })] },
  t_positur:  { name: 'T-positur', level: 1, frames: [P({ la: [180, 180], ra: [0, 0] })] },
  disko:      { name: 'Disko-pek', level: 1, frames: [P({ ra: [-45, -45], la: [128, 128] })] },
  disko2:     { name: 'Disko til venstre', level: 1, frames: [P({ la: [-135, -135], ra: [52, 52] })] },
  muskler:    { name: 'Vis musklene', level: 1, frames: [P({ la: [180, -90], ra: [0, -90] })] },
  hofta:      { name: 'Hender på hofta', level: 1, frames: [P({ la: [122, 40], ra: [58, 140] })] },
  pek_opp:    { name: 'Pek mot taket', level: 1, frames: [P({ ra: [-88, -88] })] },
  pek_opp2:   { name: 'Pek opp – venstre', level: 1, frames: [P({ la: [-92, -92] })] },
  vink:       { name: 'Vink!', level: 1, rate: 2, frames: [P({ ra: [-10, -55] }), P({ ra: [-10, -115] })] },
  robot:      { name: 'Robot', level: 2, rate: 1, frames: [P({ la: [180, -90], ra: [0, 90] }), P({ la: [180, 90], ra: [0, -90] })] },
  kylling:    { name: 'Kyllingdans', level: 2, rate: 2, frames: [P({ la: [135, -40], ra: [45, -140] }), P({ la: [178, -5], ra: [2, -175] })] },
  cowboy:     { name: 'Cowboy-lasso', level: 2, rate: 1, frames: [P({ la: [122, 40], ra: [-60, -125] }), P({ la: [122, 40], ra: [-60, -60] })] },
  floss:      { name: 'Floss', level: 2, rate: 1, frames: [P({ la: [118, 118], ra: [115, 115] }), P({ la: [65, 65], ra: [62, 62] })] },
  bueskytter: { name: 'Bueskytter', level: 2, frames: [P({ la: [180, 180], ra: [178, 2] })] },
  stjerne:    { name: 'Stjernehopp', level: 3, legs: true, rate: 1,
                frames: [P({ la: [-140, -140], ra: [-40, -40], ll: [118, 118], rl: [62, 62] }), P({ la: [105, 100], ra: [75, 80] })] },
  utfall:     { name: 'Utfall', level: 3, legs: true, frames: [P({ la: [180, 180], ra: [0, 0], ll: [128, 95], rl: [84, 90] })] },
  sving:      { name: 'Hoftesving', level: 3, rate: 1, frames: [P({ la: [-130, -130], ra: [60, 140] }), P({ la: [120, 40], ra: [-50, -50] })] },
  finale:     { name: 'Diskokule-finale!', level: 1, legs: true, finale: true,
                frames: [P({ la: [-135, -135], ra: [-45, -45], ll: [112, 104], rl: [68, 76] })] },
};

for (const [id, m] of Object.entries(MOVES)) { m.id = id; m.rate = m.rate || 1; }

export const NEUTRAL = P({});

// ---------- vinkler ----------
export function angDiff(a, b) {
  let d = ((a - b) % 360 + 540) % 360 - 180;
  return Math.abs(d);
}
function lerpAng(a, b, t) {
  let d = ((b - a) % 360 + 540) % 360 - 180;
  return a + d * t;
}
export function lerpPose(a, b, t) {
  const o = {};
  for (const k of ['la', 'ra', 'll', 'rl']) o[k] = [lerpAng(a[k][0], b[k][0], t), lerpAng(a[k][1], b[k][1], t)];
  return o;
}

// Lag segmentvinkler fra MediaPipe-landemerker (speilet, i skjermpiksler).
// Returnerer {la,ra,ll,rl, vis:{la,ra,ll,rl}} eller null.
export function poseFromLandmarks(lm, w, h) {
  if (!lm) return null;
  const p = i => ({ x: (1 - lm[i].x) * w, y: lm[i].y * h, v: lm[i].visibility ?? 1 });
  const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  const seg = (i, j, k) => {
    const A = p(i), B = p(j), C = p(k);
    return { a: [ang(A, B), ang(B, C)], v: Math.min(A.v, B.v, C.v) };
  };
  const la = seg(11, 13, 15), ra = seg(12, 14, 16), ll = seg(23, 25, 27), rl = seg(24, 26, 28);
  return { la: la.a, ra: ra.a, ll: ll.a, rl: rl.a, vis: { la: la.v, ra: ra.v, ll: ll.v, rl: rl.v } };
}

// Sammenlign spillerens positur med målet. tol = grader med full score.
// Returnerer {score 0..1, parts:{la:[s,s],ra:[..],ll:[..],rl:[..]}}
export function comparePose(player, target, useLegs, tol = 20, fall = 50) {
  const parts = {};
  let sum = 0, wsum = 0;
  const segScore = (a, b) => { const d = angDiff(a, b); return Math.max(0, Math.min(1, 1 - (d - tol) / fall)); };
  for (const k of ['la', 'ra', 'll', 'rl']) {
    const isLeg = k === 'll' || k === 'rl';
    const visible = player.vis[k] > 0.45;
    const s0 = visible ? segScore(player[k][0], target[k][0]) : 0;
    const s1 = visible ? segScore(player[k][1], target[k][1]) : 0;
    parts[k] = [s0, s1];
    if (isLeg && (!useLegs || !visible)) continue; // bein teller bare når bevegelsen bruker dem og de synes
    const w = isLeg ? 0.6 : 1;
    sum += (s0 * 1.1 + s1 * 0.9) * w; wsum += 2 * w;
  }
  return { score: wsum ? sum / wsum : 0, parts };
}

// ---------- tegning av neonfigur ----------
// pose: positur, cx/cy: hoftemidten, s: skala (torso-lengde i px)
export function drawFigure(ctx, pose, cx, cy, s, opts = {}) {
  const color = opts.color || '#ff3df2';
  const glow = opts.glow ?? 18;
  const lw = opts.lineWidth || Math.max(3, s * 0.11);
  const rad = d => d * Math.PI / 180;
  const pt = (o, deg, len) => ({ x: o.x + Math.cos(rad(deg)) * len, y: o.y + Math.sin(rad(deg)) * len });
  const torso = s, upper = s * 0.58, fore = s * 0.55, thigh = s * 0.72, shin = s * 0.7;
  const tilt = opts.tilt || 0;
  const hip = { x: cx, y: cy };
  const neck = pt(hip, -90 + tilt, torso);
  const shL = pt(neck, 180 + tilt, s * 0.24), shR = pt(neck, 0 + tilt, s * 0.24);
  const hipL = pt(hip, 180, s * 0.15), hipR = pt(hip, 0, s * 0.15);
  const eL = pt(shL, pose.la[0], upper), wL = pt(eL, pose.la[1], fore);
  const eR = pt(shR, pose.ra[0], upper), wR = pt(eR, pose.ra[1], fore);
  const kL = pt(hipL, pose.ll[0], thigh), aL = pt(kL, pose.ll[1], shin);
  const kR = pt(hipR, pose.rl[0], thigh), aR = pt(kR, pose.rl[1], shin);
  const head = pt(neck, -90 + tilt, s * 0.3);

  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const pass = (c, w, blur) => {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.shadowColor = color; ctx.shadowBlur = blur;
    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y); ctx.lineTo(neck.x, neck.y);
    ctx.moveTo(shL.x, shL.y); ctx.lineTo(shR.x, shR.y);
    ctx.moveTo(hipL.x, hipL.y); ctx.lineTo(hipR.x, hipR.y);
    ctx.moveTo(shL.x, shL.y); ctx.lineTo(eL.x, eL.y); ctx.lineTo(wL.x, wL.y);
    ctx.moveTo(shR.x, shR.y); ctx.lineTo(eR.x, eR.y); ctx.lineTo(wR.x, wR.y);
    ctx.moveTo(hipL.x, hipL.y); ctx.lineTo(kL.x, kL.y); ctx.lineTo(aL.x, aL.y);
    ctx.moveTo(hipR.x, hipR.y); ctx.lineTo(kR.x, kR.y); ctx.lineTo(aR.x, aR.y);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(head.x, head.y, s * 0.2, 0, Math.PI * 2); ctx.stroke();
  };
  pass(color, lw, glow);
  if (glow > 0) pass('rgba(255,255,255,0.85)', lw * 0.35, 0);
  if (opts.hands) {
    ctx.fillStyle = '#fff'; ctx.shadowBlur = glow;
    for (const q of [wL, wR]) { ctx.beginPath(); ctx.arc(q.x, q.y, lw * 0.75, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

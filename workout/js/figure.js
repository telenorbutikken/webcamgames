const P = o => ({ torso: -90, la: [100, 95], ra: [80, 85], ll: [96, 92], rl: [84, 88], ...o });
const S = o => ({ side: true, torso: -90, la: [95, 90], ra: [85, 90], ll: [92, 90], rl: [88, 90], ...o });

export const DEMOS = {
  knebooy: { period: 2.4, frames: [S({ la: [5, 0], ra: [0, 0] }), S({ torso: -60, la: [-15, -10], ra: [-10, -5], ll: [15, 112], rl: [10, 110] })] },
  jacks: { period: 1.0, frames: [P({}), P({ la: [-130, -125], ra: [-50, -55], ll: [114, 112], rl: [66, 68] })] },
  utfall: { period: 2.8, frames: [S({ la: [115, 60], ra: [110, 55] }), S({ la: [115, 60], ra: [110, 55], rl: [10, 90], ll: [120, 178] })] },
  armhevinger: { period: 2.2, frames: [S({ torso: -12, la: [92, 90], ra: [88, 90], ll: [170, 170], rl: [168, 168] }),
    S({ torso: -2, la: [150, 40], ra: [148, 42], ll: [177, 177], rl: [176, 176] })] },
  hoye_knaer: { period: 0.9, frames: [S({ rl: [-5, 88], ll: [95, 92], ra: [120, 60], la: [55, -60] }), S({ ll: [-5, 88], rl: [95, 92], la: [120, 60], ra: [55, -60] })] },
  sideboy: { period: 2.4, frames: [P({ torso: -70, la: [-50, -20], ra: [100, 95] }), P({ torso: -110, ra: [-130, -160], la: [80, 85] })] },
  skulderpress: { period: 2.0, frames: [P({ la: [165, -90], ra: [15, -90] }), P({ la: [-105, -95], ra: [-75, -85] })] },
  planke: { period: 3.0, hold: true, frames: [S({ torso: -4, la: [90, 0], ra: [90, 0], ll: [178, 178], rl: [177, 177] }), S({ torso: -5, la: [90, 0], ra: [90, 0], ll: [178, 178], rl: [177, 177] })] },
  hvile: { period: 4, frames: [P({ la: [105, 100], ra: [75, 80] }), P({ la: [108, 104], ra: [72, 76] })] },
};

const rad = d => d * Math.PI / 180;
function lerpA(a, b, t) { const d = ((b - a) % 360 + 540) % 360 - 180; return a + d * t; }
export function poseAt(demo, time) {
  const ph = (time % demo.period) / demo.period;
  const t = (1 - Math.cos(ph * Math.PI * 2)) / 2; // 0 -> 1 -> 0
  const [A, B] = demo.frames, o = { side: A.side, torso: lerpA(A.torso, B.torso, t) };
  for (const k of ['la', 'ra', 'll', 'rl']) o[k] = [lerpA(A[k][0], B[k][0], t), lerpA(A[k][1], B[k][1], t)];
  return o;
}

export function drawFigure(ctx, pose, cx, floorY, s, opts = {}) {
  const color = opts.color || '#3dff9a', glow = opts.glow ?? 18, lw = opts.lineWidth || Math.max(3, s * 0.11);
  const pt = (o, deg, len) => ({ x: o.x + Math.cos(rad(deg)) * len, y: o.y + Math.sin(rad(deg)) * len });
  const side = !!pose.side, hip = { x: 0, y: 0 };
  const neck = pt(hip, pose.torso, s);
  const perp = pose.torso + 90;
  const shW = side ? 0.04 : 0.24, hpW = side ? 0.03 : 0.15;
  const shL = pt(neck, perp, s * shW), shR = pt(neck, perp + 180, s * shW);
  const hipL = pt(hip, perp, s * hpW), hipR = pt(hip, perp + 180, s * hpW);
  const [sL, sR, hL, hR] = side ? [shL, shR, hipL, hipR] : [shL.x < shR.x ? shL : shR, shL.x < shR.x ? shR : shL, hipL.x < hipR.x ? hipL : hipR, hipL.x < hipR.x ? hipR : hipL];
  const eL = pt(sL, pose.la[0], s * 0.58), wL = pt(eL, pose.la[1], s * 0.55);
  const eR = pt(sR, pose.ra[0], s * 0.58), wR = pt(eR, pose.ra[1], s * 0.55);
  const kL = pt(hL, pose.ll[0], s * 0.72), aL = pt(kL, pose.ll[1], s * 0.7);
  const kR = pt(hR, pose.rl[0], s * 0.72), aR = pt(kR, pose.rl[1], s * 0.7);
  const head = pt(neck, pose.torso + (side ? 10 : 0), s * 0.3);
  const all = [hip, neck, eL, wL, eR, wR, kL, aL, kR, aR];
  const low = Math.max(...all.map(p => p.y)), minX = Math.min(...all.map(p => p.x), head.x - s * 0.2), maxX = Math.max(...all.map(p => p.x), head.x + s * 0.2);
  const ox = cx - (minX + maxX) / 2, oy = floorY - low - lw;
  ctx.save(); ctx.translate(ox, oy); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const line = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y); ctx.stroke(); };
  const pass = (c, w, blur, far) => {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.shadowColor = color; ctx.shadowBlur = blur;
    if (far !== false) { line([sL, eL, wL]); line([hL, kL, aL]); }
    if (far !== true) {
      line([hip, neck]); line([sL, sR]); line([hL, hR]); line([sR, eR, wR]); line([hR, kR, aR]);
      ctx.beginPath(); ctx.arc(head.x, head.y, s * 0.2, 0, Math.PI * 2); ctx.stroke();
    }
  };
  if (side) { ctx.globalAlpha = 0.45; pass(color, lw, glow, true); ctx.globalAlpha = 1; pass(color, lw, glow, false); pass('rgba(255,255,255,.85)', lw * 0.35, 0, false); }
  else { pass(color, lw, glow); pass('rgba(255,255,255,.85)', lw * 0.35, 0); }
  ctx.restore();
}

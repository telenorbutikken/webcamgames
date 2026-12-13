// Canvas rendering: backdrop (live mirrored webcam or neon stadium), goals, ball, power-ups, neon player hitboxes.
import { W, H } from './body.js';
import { FLOOR, TOP2, GD, POWER } from './game.js';
import { videoRect } from './tracker.js';
export const COL = ['#ff3df2', '#3df7ff'];
const TAU = Math.PI * 2;

function glowLine(ctx, x1, y1, x2, y2, color, w, blur = 16) { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); }

let bgCache = null;
function backdrop(ctx) {
  if (!bgCache) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, FLOOR); sky.addColorStop(0, '#0a0620'); sky.addColorStop(0.55, '#2a0d55'); sky.addColorStop(1, '#6a1b7a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // sun
    const sun = g.createLinearGradient(0, 150, 0, 400); sun.addColorStop(0, '#ffd23d'); sun.addColorStop(1, '#ff3d8a'); g.fillStyle = sun; g.beginPath(); g.arc(W / 2, 330, 150, 0, TAU); g.fill();
    g.fillStyle = '#2a0d55'; for (let i = 0; i < 7; i++) g.fillRect(W / 2 - 160, 300 + i * 22, 320, 3 + i * 1.5);
    // stands
    g.fillStyle = '#0d0726'; g.beginPath(); g.moveTo(0, 470); g.lineTo(W, 470); g.lineTo(W, FLOOR); g.lineTo(0, FLOOR); g.fill();
    for (let row = 0; row < 7; row++) { const y = 480 + row * 23; g.fillStyle = row % 2 ? '#150b35' : '#1b0f45'; g.fillRect(0, y, W, 12);
      for (let x = (row % 2) * 12; x < W; x += 24) { const hue = Math.random() < 0.5 ? 300 : 185, a = 0.25 + Math.random() * 0.5; g.fillStyle = 'hsla(' + hue + ',90%,' + (55 + Math.random() * 20) + '%,' + a + ')'; g.beginPath(); g.arc(x + 6 + Math.random() * 6, y - 4, 5, 0, TAU); g.fill(); } }
    // flood lights
    for (const x of [90, W - 90]) { g.fillStyle = '#251456'; g.fillRect(x - 4, 150, 8, 330); const l = g.createRadialGradient(x, 150, 0, x, 150, 120); l.addColorStop(0, 'rgba(255,255,255,.9)'); l.addColorStop(0.2, 'rgba(255,230,255,.4)'); l.addColorStop(1, 'rgba(255,200,255,0)'); g.fillStyle = l; g.fillRect(x - 120, 30, 240, 240); }
    bgCache = c;
  }
  ctx.drawImage(bgCache, 0, 0);
}

function floorStrip(ctx, cam, game) {
  const fl = game.flip;
  const g = ctx.createLinearGradient(0, FLOOR, 0, H); g.addColorStop(0, cam ? 'rgba(14,8,44,.55)' : '#14082e'); g.addColorStop(1, cam ? 'rgba(8,4,28,.8)' : '#0a0420'); ctx.fillStyle = g; ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.save(); ctx.globalAlpha = 0.18; ctx.strokeStyle = '#ff3df2'; ctx.lineWidth = 1;
  for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 30, FLOOR); ctx.lineTo(W / 2 + i * 180, H); ctx.stroke(); }
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, FLOOR + i * i * 5); ctx.lineTo(W, FLOOR + i * i * 5); ctx.stroke(); }
  ctx.restore();
  const lg = ctx.createLinearGradient(0, 0, W, 0); lg.addColorStop(0, COL[0]); lg.addColorStop(0.5, '#ffffff'); lg.addColorStop(1, COL[1]);
  ctx.save(); ctx.strokeStyle = lg; ctx.lineWidth = 4; ctx.shadowColor = '#b46bff'; ctx.shadowBlur = 18; ctx.globalAlpha = fl ? 0.35 : 1; ctx.beginPath(); ctx.moveTo(0, FLOOR); ctx.lineTo(W, FLOOR); ctx.stroke(); ctx.restore();
  if (fl) { const gg = ctx.createLinearGradient(0, 0, 0, TOP2); gg.addColorStop(0, 'rgba(8,4,28,.85)'); gg.addColorStop(1, 'rgba(14,8,44,.5)'); ctx.fillStyle = gg; ctx.fillRect(0, 0, W, TOP2);
    ctx.save(); ctx.strokeStyle = lg; ctx.lineWidth = 4; ctx.shadowColor = '#b46bff'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.moveTo(0, TOP2); ctx.lineTo(W, TOP2); ctx.stroke(); ctx.restore(); }
  // halfway line
  ctx.save(); ctx.setLineDash([14, 14]); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2, fl ? TOP2 : 0); ctx.lineTo(W / 2, fl ? H : FLOOR); ctx.stroke(); ctx.restore();
}

function goal(ctx, side, game, t) {
  const gh = game.goalH[side], flip = game.flip, c = COL[side], top = flip ? TOP2 : FLOOR - gh, bot = flip ? TOP2 + gh : FLOOR, flash = game.goalFlash[side];
  ctx.save(); if (side === 1) { ctx.translate(W, 0); ctx.scale(-1, 1); }
  const grad = ctx.createLinearGradient(0, 0, GD, 0); grad.addColorStop(0, 'rgba(0,0,0,.55)'); grad.addColorStop(1, c + '44'); ctx.fillStyle = grad; ctx.fillRect(0, top, GD, bot - top);
  if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.55) + ')'; ctx.fillRect(0, top, GD, bot - top); }
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, GD, bot - top); ctx.clip(); ctx.strokeStyle = c; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.5;
  for (let y = top - (top % 16); y < bot + 16; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(GD, y); ctx.stroke(); }
  for (let x = 0; x <= GD; x += 16) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bot); ctx.stroke(); } ctx.restore();
  glowLine(ctx, 0, top, GD, top, c, 7, 20); glowLine(ctx, GD, top, GD, bot, c, 7, 20); glowLine(ctx, 0, bot, GD, bot, c, 3, 8);
  ctx.restore();
  // label
  ctx.save(); ctx.font = '800 15px "Avenir Next",system-ui,sans-serif'; ctx.textAlign = side ? 'right' : 'left'; ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 10;
  const ly = flip ? bot + 22 : top - 12; ctx.fillText('P' + (side + 1) + ' GOAL', side ? W - 10 : 10, ly); ctx.restore();
}

function pent(ctx, cx, cy, r, rot) { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = rot + i * TAU / 5 - Math.PI / 2; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); }
function drawBall(ctx, b, color, boost) {
  const r = b.r;
  // trail
  for (let i = 0; i < b.trail.length; i += 2) { const k = i / b.trail.length; ctx.fillStyle = color; ctx.globalAlpha = k * 0.22; ctx.beginPath(); ctx.arc(b.trail[i], b.trail[i + 1], r * (0.35 + k * 0.5), 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(b.x, b.y); ctx.shadowColor = color; ctx.shadowBlur = 26 + boost * 20;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r - 0.5, 0, TAU); ctx.clip(); ctx.rotate(b.rot);
  ctx.fillStyle = '#1a1030'; pent(ctx, 0, 0, r * 0.36, 0); ctx.fill();
  ctx.strokeStyle = '#1a1030'; ctx.lineWidth = Math.max(1.5, r * 0.05);
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5 - Math.PI / 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36); ctx.lineTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66); ctx.stroke();
    pent(ctx, Math.cos(a + TAU / 10) * r * 0.98, Math.sin(a + TAU / 10) * r * 0.98, r * 0.34, a + TAU / 10 + Math.PI / 5); ctx.fill(); }
  ctx.restore();
  const sh = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r); sh.addColorStop(0, 'rgba(255,255,255,.55)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(40,10,90,.45)'); ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawOrb(ctx, o, game) {
  const P = POWER[o.type], age = game.t - o.born, pulse = 1 + Math.sin(game.anim * 6) * 0.06, fade = Math.min(1, (o.life - age) * 1.2, age * 3 + 0.2);
  ctx.save(); ctx.globalAlpha = fade; ctx.translate(o.x, o.y);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, o.r * 1.8); g.addColorStop(0, P.color + 'aa'); g.addColorStop(1, P.color + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, o.r * 1.8 * pulse, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(14,8,40,.85)'; ctx.strokeStyle = P.color; ctx.lineWidth = 5; ctx.shadowColor = P.color; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(0, 0, o.r * pulse, 0, TAU); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.lineWidth = 4; ctx.globalAlpha = fade * 0.9; ctx.beginPath(); ctx.arc(0, 0, o.r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - age / o.life)); ctx.stroke(); ctx.globalAlpha = fade;
  ctx.font = '42px "Apple Color Emoji","Segoe UI Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(P.icon, 0, 3);
  ctx.font = '800 14px "Avenir Next",system-ui,sans-serif'; ctx.fillStyle = P.color; ctx.shadowColor = '#000'; ctx.shadowBlur = 6; ctx.fillText(P.label, 0, o.r + 28);
  ctx.restore();
}

function crown(ctx, x, y, w, c, label) {
  ctx.save(); ctx.translate(x, y); ctx.shadowColor = c; ctx.shadowBlur = 18; ctx.fillStyle = c; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2, -w * 0.38); ctx.lineTo(-w / 4, -w * 0.18); ctx.lineTo(0, -w * 0.5); ctx.lineTo(w / 4, -w * 0.18); ctx.lineTo(w / 2, -w * 0.38); ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff'; for (const px of [-w / 2, 0, w / 2]) { ctx.beginPath(); ctx.arc(px, px === 0 ? -w * 0.5 : -w * 0.38, 5, 0, TAU); ctx.fill(); }
  ctx.font = '900 ' + Math.max(15, w * 0.3) + 'px "Avenir Next",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#10062a'; ctx.fillText(label, 0, -w * 0.16); ctx.restore();
}

function drawBody(ctx, bd, game, cam, t, lobby) {
  const c = COL[bd.idx], p = bd.p, sc = bd.grow, boost = game.fx.speed && game.fx.speed.owner === bd.idx;
  const alpha = bd.active ? 1 : 0; if (!alpha) return;
  ctx.save();
  // avatar body (demo mode): torso, hips, legs
  if (bd.avatar) {
    const a = bd.avatar, hipY = FLOOR - 85 - a.jy, x = a.x; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const legs = Math.sin(t * 14) * 14 * Math.min(1, Math.abs(a.moving));
    glowLine(ctx, x - 22, hipY, x - 28 + legs, FLOOR - Math.max(0, a.jy * 0.2), c, 12, 6); glowLine(ctx, x + 22, hipY, x + 28 - legs, FLOOR - Math.max(0, a.jy * 0.2), c, 12, 6);
    ctx.fillStyle = c + '55'; ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.shadowColor = c; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(p.shL.x, p.shL.y); ctx.lineTo(p.shR.x, p.shR.y); ctx.lineTo(x + 34, hipY); ctx.lineTo(x - 34, hipY); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe1c4'; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(p.head.x, p.head.y, p.head.r * 0.82, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#10062a'; for (const ex of [-16, 16]) { ctx.beginPath(); ctx.arc(p.head.x + ex + a.moving * 4, p.head.y - 6, 5, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = '#10062a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.head.x + a.moving * 4, p.head.y + 8, 14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  // arms / skeleton
  ctx.globalAlpha = cam ? 0.75 : 1;
  glowLine(ctx, p.shL.x, p.shL.y, p.elL.x, p.elL.y, c, 7, 8); glowLine(ctx, p.elL.x, p.elL.y, p.hL.x, p.hL.y, c, 7, 8);
  glowLine(ctx, p.shR.x, p.shR.y, p.elR.x, p.elR.y, c, 7, 8); glowLine(ctx, p.elR.x, p.elR.y, p.hR.x, p.hR.y, c, 7, 8);
  ctx.globalAlpha = 1;
  // shoulder capsule hitbox
  const sr = bd.shRad * sc; ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = c; ctx.shadowColor = c; ctx.shadowBlur = boost ? 30 : 16; ctx.globalAlpha = 0.18 + bd.flash.sh * 0.6; ctx.lineWidth = sr * 2; ctx.beginPath(); ctx.moveTo(p.shL.x, p.shL.y); ctx.lineTo(p.shR.x, p.shR.y); ctx.stroke();
  ctx.globalAlpha = 1; ctx.lineWidth = 3.5; const dx = p.shR.x - p.shL.x, dy = p.shR.y - p.shL.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L * sr, ny = dx / L * sr;
  ctx.beginPath(); ctx.moveTo(p.shL.x + nx, p.shL.y + ny); ctx.lineTo(p.shR.x + nx, p.shR.y + ny); ctx.arc(p.shR.x, p.shR.y, sr, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true); ctx.lineTo(p.shL.x - nx, p.shL.y - ny); ctx.arc(p.shL.x, p.shL.y, sr, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true); ctx.stroke(); ctx.restore();
  // hands
  for (const n of ['hL', 'hR']) { const h = p[n]; if (!h.on) continue; const r = h.r * sc, f = bd.flash[n];
    ctx.save(); ctx.fillStyle = c; ctx.globalAlpha = 0.2 + f * 0.6; ctx.shadowColor = c; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(h.x, h.y, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(h.x, h.y, r, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.font = (r * 0.9) + 'px "Apple Color Emoji","Segoe UI Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = 0.9; ctx.fillText('✋', h.x, h.y + 2); ctx.restore(); }
  // head
  const hd = p.head, hr = hd.r * sc, f = bd.flash.head;
  ctx.save(); ctx.fillStyle = c; ctx.globalAlpha = 0.14 + f * 0.6; ctx.shadowColor = c; ctx.shadowBlur = boost ? 36 : 22; ctx.beginPath(); ctx.arc(hd.x, hd.y, hr, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = c; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(hd.x, hd.y, hr, 0, TAU); ctx.stroke(); ctx.shadowBlur = 0; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.strokeStyle = '#fff'; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(hd.x, hd.y, hr + 9, t * 0.8, t * 0.8 + TAU); ctx.stroke(); ctx.restore();
  crown(ctx, hd.x, hd.y - hr - 6, Math.max(44, hr * 1.0), c, 'P' + (bd.idx + 1));
  if (boost) { ctx.save(); ctx.font = '28px "Apple Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚡', hd.x, hd.y - hr - 62); ctx.restore(); }
  ctx.restore();
}

export function drawFrame(ctx, S) {
  const { game, bodies, video, cam, t } = S;
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  if (cam && video && video.readyState >= 2 && video.videoWidth) {
    const vr = videoRect(video.videoWidth, video.videoHeight); ctx.fillStyle = '#05030f'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(vr.x + vr.w, vr.y); ctx.scale(-1, 1); ctx.drawImage(video, 0, 0, vr.w, vr.h); ctx.restore();
    ctx.fillStyle = 'rgba(12,6,38,.34)'; ctx.fillRect(0, 0, W, H);
    const v = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.35, W / 2, H * 0.5, W * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(6,2,22,.6)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  } else if (cam) { ctx.fillStyle = '#0b0820'; ctx.fillRect(0, 0, W, H); }
  else backdrop(ctx);
  if (game.flip) { ctx.fillStyle = 'rgba(120,40,200,.18)'; ctx.fillRect(0, 0, W, H); }
  floorStrip(ctx, cam, game);
  if (S.showGoals) { goal(ctx, 0, game, t); goal(ctx, 1, game, t); }
  // ball shadows
  if (S.showGoals) for (const b of game.balls) { const gy = game.flip ? TOP2 : FLOOR, d = Math.abs(gy - b.y), k = Math.max(0.15, 1 - d / 600); ctx.fillStyle = 'rgba(0,0,0,' + 0.35 * k + ')'; ctx.beginPath(); ctx.ellipse(b.x, gy + (game.flip ? -3 : 6), b.r * k * 1.1, 7 * k, 0, 0, TAU); ctx.fill(); }
  for (const o of game.orbs) drawOrb(ctx, o, game);
  bodies.forEach(bd => drawBody(ctx, bd, game, cam, t));
  for (const b of game.balls) { const col = b.last >= 0 ? COL[b.last] : '#ffffff', sp = Math.hypot(b.vx, b.vy); drawBall(ctx, b, col, Math.min(1, sp / 1400)); }
  // particles
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of game.parts) { const k = 1 - p.life / p.max;
    if (p.kind === 'ring') { ctx.globalAlpha = k; ctx.strokeStyle = p.color; ctx.lineWidth = 4 * k + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - k) + 10, 0, TAU); ctx.stroke(); }
    else if (p.kind === 'confetti') { ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, k * 2); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore(); }
    else { ctx.globalAlpha = k; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * k + 1, 0, TAU); ctx.fill(); } }
  ctx.restore();
  // missing-player prompts
  if (S.prompts) bodies.forEach(bd => { if (!bd.active) { ctx.save(); ctx.font = '800 26px "Avenir Next",system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = COL[bd.idx]; ctx.shadowColor = COL[bd.idx]; ctx.shadowBlur = 14; ctx.globalAlpha = 0.65 + Math.sin(t * 5) * 0.3;
      ctx.fillText('PLAYER ' + (bd.idx + 1) + ': STEP INTO VIEW', bd.idx ? W * 0.75 : W * 0.25, 360); ctx.font = '700 18px "Avenir Next",system-ui,sans-serif'; ctx.fillText(bd.idx ? 'on the right side' : 'on the left side', bd.idx ? W * 0.75 : W * 0.25, 392); ctx.restore(); } });
  ctx.restore();
}

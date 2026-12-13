// Game rules & physics: ball(s), goals, power-ups, match flow. Rendering and input live elsewhere.
import { W, H } from './body.js';
export const FLOOR = 640, TOP2 = 80, GD = 74, BASE_R = 46, GRAV = 1150, MAXV = 1700;
export const POWER = {
  giant: { label: 'GIANT BALL', icon: '🎈', color: '#ffd23d', dur: 9, desc: 'The ball swells to monster size' },
  tiny: { label: 'TINY GOAL', icon: '🥅', color: '#3dff8f', dur: 10, desc: 'Your own goal shrinks. Defend!' },
  bounce: { label: 'SUPER BOUNCE', icon: '🦘', color: '#ff9a3d', dur: 9, desc: 'The ball never loses energy' },
  multi: { label: 'MULTI-BALL', icon: '🎱', color: '#ff5c8a', dur: 12, desc: 'Two extra balls join the party' },
  gravity: { label: 'REVERSE GRAVITY', icon: '🙃', color: '#a66bff', dur: 7, desc: 'Up is down. Goals flip too!' },
  speed: { label: 'SPEED BOOST', icon: '⚡', color: '#3df7ff', dur: 9, desc: 'Your hits are 1.6× stronger' },
};
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Game {
  constructor(emit) { this.emit = emit; this.cfg = { mode: 'time60', fast: false }; this.reset(); }
  reset() {
    this.score = [0, 0]; this.t = 0; this.anim = 0; this.clock = 60; this.elapsed = 0; this.target = 0; this.sudden = false; this.said10 = false;
    this.balls = []; this.orbs = []; this.fx = {}; this.parts = []; this.state = 'idle'; this.stateT = 0; this.lastCount = 99;
    this.orbTimer = 10; this.flip = false; this.goalH = [250, 250]; this.goalFlash = [0, 0]; this.shake = 0; this.winner = null; this.paused = false;
    this.stats = { hits: [0, 0], power: [0, 0], maxSpeed: 0 }; this.lastScorer = null; this.ballSeq = 0; this.banner = null;
  }
  get timed() { return this.cfg.mode.startsWith('time'); }
  start(cfg) {
    Object.assign(this.cfg, cfg); this.reset(); const m = this.cfg.mode;
    this.clock = m === 'time90' ? 90 : 60; this.target = m.startsWith('first') ? +m.slice(5) : 0;
    this.orbTimer = this.cfg.fast ? 2.5 : rnd(9, 13); this.state = 'countdown'; this.stateT = 0; this.emit('state', 'countdown');
  }
  baseR() { return BASE_R * (this.fx.giant ? 1.9 : 1); }
  spawnBall(extra = false, x = W / 2 + rnd(-60, 60), y = 150, vx = rnd(-140, 140), vy = 0) {
    const b = { id: ++this.ballSeq, x, y, vx, vy, r: extra ? this.baseR() * 0.7 : this.baseR(), rot: 0, trail: [], extra, last: -1, rest: 0, hitT: 0 };
    this.balls.push(b); return b;
  }
  band(side) { const gh = this.goalH[side]; return this.flip ? [TOP2, TOP2 + gh] : [FLOOR - gh, FLOOR]; }
  burst(x, y, color, n = 14, speed = 420, kind = 'spark') {
    for (let i = 0; i < n && this.parts.length < 500; i++) { const a = rnd(0, Math.PI * 2), s = rnd(0.25, 1) * speed; this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rnd(0.35, 0.8), color, size: rnd(2, 5), kind }); }
  }
  ring(x, y, color, size = 60) { this.parts.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.35, color, size, kind: 'ring' }); }
  confetti(side, n = 110) {
    const cols = side === 0 ? ['#ff3df2', '#ff8ae8', '#ffffff', '#ffd23d'] : ['#3df7ff', '#8afbff', '#ffffff', '#ffd23d'];
    for (let i = 0; i < n && this.parts.length < 520; i++) this.parts.push({ x: rnd(0, W), y: rnd(-120, 0), vx: rnd(-90, 90), vy: rnd(120, 380), life: 0, max: rnd(1.8, 3.2), color: cols[i % cols.length], size: rnd(6, 11), kind: 'confetti', rot: rnd(0, 6), vr: rnd(-8, 8) });
  }

  update(dt, bodies) {
    this.anim += dt; this.shake = Math.max(0, this.shake - dt * 30);
    for (let i = 0; i < 2; i++) this.goalFlash[i] = Math.max(0, this.goalFlash[i] - dt * 1.6);
    for (const p of this.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'spark') { p.vy += 500 * dt; p.vx *= 0.99; } else if (p.kind === 'confetti') { p.vy += 40 * dt; p.vx += Math.sin(this.anim * 4 + p.y * 0.02) * 40 * dt; p.rot += p.vr * dt; } }
    this.parts = this.parts.filter(p => p.life < p.max);
    if (this.paused) return;
    this.stateT += dt;
    // goal sizes follow power-ups smoothly
    for (let i = 0; i < 2; i++) { const t = this.fx.tiny && this.fx.tiny.owner === i ? 95 : 250; this.goalH[i] += (t - this.goalH[i]) * Math.min(1, dt * 5); }
    if (this.state === 'countdown') {
      const n = 3 - Math.floor(this.stateT);
      if (n !== this.lastCount && n >= 1) { this.lastCount = n; this.emit('count', { n }); }
      if (this.stateT >= 3 && this.lastCount !== 0) { this.lastCount = 0; this.emit('kickoff', {}); this.state = 'play'; this.stateT = 0; this.spawnBall(); this.emit('state', 'play'); }
    } else if (this.state === 'serve') {
      if (this.stateT >= 1.2) { this.state = 'play'; this.stateT = 0; this.spawnBall(); this.emit('serve', {}); this.emit('state', 'play'); }
    } else if (this.state === 'goal') {
      if (this.stateT >= 2.6) { if (this.winner != null) this.finish(); else { this.state = 'serve'; this.stateT = 0; this.emit('state', 'serve'); } }
    } else if (this.state === 'play') this.play(dt, bodies);
  }

  play(dt, bodies) {
    this.t += dt;
    if (this.timed && !this.sudden) {
      this.clock -= dt;
      if (this.clock <= 10 && !this.said10) { this.said10 = true; this.emit('tensec', {}); }
      if (this.clock <= 0) { this.clock = 0; this.emit('timeup', {}); if (this.score[0] === this.score[1]) { this.sudden = true; this.emit('sudden', {}); } else { this.winner = this.score[0] > this.score[1] ? 0 : 1; this.balls = []; this.orbs = []; this.finish(); return; } }
    } else if (!this.timed) this.elapsed += dt;
    for (const k of Object.keys(this.fx)) if (this.t >= this.fx[k].until) { delete this.fx[k]; this.emit('fxend', { type: k }); if (k === 'multi') { for (const b of this.balls) if (b.extra) { this.burst(b.x, b.y, '#ff5c8a', 12); } this.balls = this.balls.filter(b => !b.extra); } }
    this.flip = !!this.fx.gravity;
    // power-up orbs
    this.orbTimer -= dt;
    if (this.orbTimer <= 0 && this.orbs.length === 0) {
      const types = Object.keys(POWER), type = types[Math.floor(Math.random() * types.length)];
      this.orbs.push({ type, x: W / 2 + rnd(-70, 70), y: rnd(230, 400), born: this.t, life: 12, r: 44 }); this.orbTimer = this.cfg.fast ? rnd(3, 5) : rnd(10, 15); this.emit('orbspawn', { type });
    }
    for (const o of this.orbs) o.y += Math.sin(this.anim * 2.4 + o.x) * 0.35;
    this.orbs = this.orbs.filter(o => this.t - o.born < o.life);
    // physics
    const n = 3, h = dt / n;
    for (let s = 1; s <= n; s++) { const f = s / n; for (const b of this.balls.slice()) { if (this.state !== 'play') break; this.stepBall(b, h, f, bodies, dt); } }
    if (this.state !== 'play') return;
    for (const b of this.balls) { b.trail.push(b.x, b.y); if (b.trail.length > 24) b.trail.splice(0, 2); b.rot += (b.vx / b.r) * dt * 0.9; this.stats.maxSpeed = Math.max(this.stats.maxSpeed, Math.hypot(b.vx, b.vy)); }
    this.checkOrbs(bodies);
    for (let i = 0; i < 2; i++) { const bd = bodies[i]; if (bd) bd.growT = this.fx.speed && this.fx.speed.owner === i ? 1.3 : 1; }
    if (!this.balls.length) this.spawnBall();
  }

  stepBall(b, h, f, bodies, frameDt) {
    const g = GRAV * (this.flip ? -1 : 1), bounce = !!this.fx.bounce, e = bounce ? 1.0 : 0.76, ew = bounce ? 1.0 : 0.82;
    b.r += ((b.extra ? this.baseR() * 0.7 : this.baseR()) - b.r) * Math.min(1, h * 8);
    b.vy += g * h; b.x += b.vx * h; b.y += b.vy * h; const dr = 1 - 0.1 * h; b.vx *= dr; b.vy *= dr;
    const lo = this.flip ? TOP2 : 0, hi = this.flip ? H : FLOOR, floorIsTop = this.flip;
    if (b.y + b.r > hi) { b.y = hi - b.r; if (b.vy > 0) { const v = b.vy; b.vy = -b.vy * (floorIsTop ? 0.7 : e); b.vx *= 0.99; if (v > 220) this.emit('bounce', { v: v / 1200, x: b.x, y: b.y, floor: !floorIsTop }); } }
    if (b.y - b.r < lo) { b.y = lo + b.r; if (b.vy < 0) { const v = -b.vy; b.vy = -b.vy * (floorIsTop ? e : 0.7); b.vx *= 0.99; if (v > 220) this.emit('bounce', { v: v / 1200, x: b.x, y: b.y }); } }
    // side walls with goal openings
    for (let side = 0; side < 2; side++) {
      const out = side === 0 ? b.x - b.r < 0 : b.x + b.r > W; if (!out) continue;
      const [t, bt] = this.band(side), inBand = this.flip ? (b.y > t - b.r && b.y < bt - 6) : (b.y > t + 6 && b.y < bt + b.r);
      if (inBand) { const depth = side === 0 ? b.x : W - b.x; if (depth < GD * 0.45) { this.scored(1 - side, b); return; } }
      else { const v = Math.abs(b.vx); b.x = side === 0 ? b.r : W - b.r; if ((side === 0 && b.vx < 0) || (side === 1 && b.vx > 0)) { b.vx = -b.vx * ew; if (v > 220) this.emit('bounce', { v: v / 1200, x: b.x, y: b.y }); } }
    }
    // players
    for (let i = 0; i < 2; i++) { const bd = bodies[i]; if (bd && bd.active) this.collideBody(b, bd, i, f); }
    const sp = Math.hypot(b.vx, b.vy); if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
    // dead-ball hiccup
    const onGround = this.flip ? b.y - b.r <= lo + 2 : b.y + b.r >= hi - 2;
    if (onGround && Math.abs(b.vx) < 45 && Math.abs(b.vy) < 90) { b.rest += h; if (b.rest > 1.3) { b.rest = 0; b.vy = (this.flip ? 1 : -1) * 720; b.vx = rnd(-260, 260); this.emit('pop', { x: b.x, y: b.y }); } } else b.rest = 0;
  }

  collideBody(b, bd, idx, f) {
    const sc = bd.grow, mult = this.fx.speed && this.fx.speed.owner === idx ? 1.6 : 1, at = (p) => ({ x: p.px + (p.x - p.px) * f, y: p.py + (p.y - p.py) * f });
    const tests = [];
    const hd = bd.p.head; tests.push(['head', at(hd), at(hd), hd.vx, hd.vy, hd.vx, hd.vy, hd.r * sc, 0.95]);
    for (const n of ['hL', 'hR']) { const p = bd.p[n]; if (p.on) tests.push(['hand', at(p), at(p), p.vx, p.vy, p.vx, p.vy, p.r * sc, 0.88, n]); }
    const a = bd.p.shL, c = bd.p.shR; tests.push(['sh', at(a), at(c), a.vx, a.vy, c.vx, c.vy, bd.shRad * sc, 0.7]);
    for (const [part, A, B, avx, avy, bvx, bvy, R, e, nm] of tests) {
      // closest point on segment A-B
      const abx = B.x - A.x, aby = B.y - A.y, l2 = abx * abx + aby * aby; let t = l2 > 1 ? ((b.x - A.x) * abx + (b.y - A.y) * aby) / l2 : 0; t = clamp(t, 0, 1);
      const cx = A.x + abx * t, cy = A.y + aby * t, dx = b.x - cx, dy = b.y - cy, rr = b.r + R, d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2); let nx, ny; if (d < 0.001) { nx = 0; ny = this.flip ? 1 : -1; } else { nx = dx / d; ny = dy / d; }
      b.x = cx + nx * rr; b.y = cy + ny * rr;
      const pvx = avx + (bvx - avx) * t, pvy = avy + (bvy - avy) * t, rn = (b.vx - pvx) * nx + (b.vy - pvy) * ny;
      if (rn < 0) {
        const j = -(1 + e) * rn * mult; b.vx += j * nx; b.vy += j * ny;
        const sp = Math.hypot(b.vx, b.vy), minSp = (part === 'sh' ? 260 : 420) * (mult > 1 ? 1.3 : 1); if (sp < minSp && -rn > 60) { b.vx *= minSp / sp; b.vy *= minSp / sp; }
        if (this.t - b.hitT > 0.07 && -rn > 70) {
          b.hitT = this.t; b.last = idx; this.stats.hits[idx]++; bd.flash[part === 'sh' ? 'sh' : part === 'head' ? 'head' : nm] = 1;
          const power = clamp(-rn / 1500, 0, 1); this.emit('hit', { body: idx, part, power, x: b.x - nx * b.r, y: b.y - ny * b.r });
          this.burst(b.x - nx * b.r, b.y - ny * b.r, idx ? '#3df7ff' : '#ff3df2', 6 + Math.round(power * 12), 250 + power * 500); this.ring(b.x - nx * b.r, b.y - ny * b.r, idx ? '#3df7ff' : '#ff3df2', 30 + power * 50);
          if (power > 0.55) this.shake = Math.max(this.shake, 5 + power * 6);
        }
      }
    }
  }

  checkOrbs(bodies) {
    for (const o of this.orbs.slice()) {
      let by = -1;
      for (const b of this.balls) if (Math.hypot(b.x - o.x, b.y - o.y) < b.r + o.r) { by = b.last >= 0 ? b.last : (b.x < W / 2 ? 0 : 1); break; }
      if (by < 0) for (let i = 0; i < 2 && by < 0; i++) {
        const bd = bodies[i]; if (!bd || !bd.active) continue; const sc = bd.grow;
        const circles = [[bd.p.head, bd.p.head.r * sc], [bd.p.shL, bd.shRad * sc], [bd.p.shR, bd.shRad * sc]];
        for (const n of ['hL', 'hR']) if (bd.p[n].on) circles.push([bd.p[n], bd.p[n].r * sc]);
        if (circles.some(([p, r]) => Math.hypot(p.x - o.x, p.y - o.y) < r + o.r)) by = i;
      }
      if (by >= 0) { this.orbs = this.orbs.filter(x => x !== o); this.activate(o.type, by, o); }
    }
  }
  activate(type, owner, o) {
    const P = POWER[type]; this.fx[type] = { until: this.t + P.dur, owner, dur: P.dur }; this.stats.power[owner]++;
    if (type === 'multi') { const n = this.balls.filter(b => b.extra).length; for (let i = n; i < 2; i++) this.spawnBall(true, W / 2 + (i ? 150 : -150), o ? o.y : 250, (i ? 1 : -1) * rnd(200, 350), rnd(-300, -50)); }
    this.burst(o ? o.x : W / 2, o ? o.y : 300, P.color, 40, 600); this.ring(o ? o.x : W / 2, o ? o.y : 300, P.color, 140);
    this.emit('power', { type, owner });
  }
  scored(scorer, b) {
    if (this.state !== 'play') return;
    const defender = 1 - scorer, own = b.last === defender, x = scorer === 0 ? W - 60 : 60;
    this.score[scorer]++; this.lastScorer = scorer; this.goalFlash[defender] = 1; this.shake = 16; this.burst(x, b.y, scorer ? '#3df7ff' : '#ff3df2', 60, 700); this.confetti(scorer);
    for (const k of Object.keys(this.fx)) this.emit('fxend', { type: k, silent: true });
    this.fx = {}; this.flip = false; this.balls = []; this.orbs = []; this.state = 'goal'; this.stateT = 0;
    if (this.sudden || (this.target && this.score[scorer] >= this.target)) this.winner = scorer;
    this.emit('goal', { scorer, score: this.score.slice(), own, winner: this.winner, speed: Math.hypot(b.vx, b.vy) });
  }
  finish() { this.state = 'over'; this.balls = []; this.orbs = []; this.emit('over', { winner: this.winner, score: this.score.slice(), stats: this.stats }); this.emit('state', 'over'); }
}

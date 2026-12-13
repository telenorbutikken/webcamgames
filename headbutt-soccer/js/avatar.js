// Keyboard / CPU controlled avatars for demo mode (no webcam). They produce the same hitbox targets as the camera tracker.
import { W } from './body.js';
export const FLOOR = 640;
const rnd = (a, b) => a + Math.random() * (b - a);

export class Avatar {
  constructor(idx) { this.idx = idx; this.x = idx ? W * 0.75 : W * 0.25; this.jy = 0; this.vy = 0; this.arms = 0; this.dir = idx ? -1 : 1; this.moving = 0; this.in = { l: false, r: false, jump: false, smash: false }; this.bot = null; this.botT = 0; this.botErr = 0; }
  update(dt) {
    const i = this.in, sp = 560;
    const mx = (i.r ? 1 : 0) - (i.l ? 1 : 0); this.x = Math.max(70, Math.min(W - 70, this.x + mx * sp * dt)); this.moving = mx;
    if (i.jump && this.jy <= 0.5) { this.vy = 950; }
    if (this.jy > 0 || this.vy > 0) { this.vy -= 2500 * dt; this.jy += this.vy * dt; if (this.jy <= 0) { this.jy = 0; this.vy = 0; } }
    const target = i.smash ? 1 : 0; this.arms += (target - this.arms) * Math.min(1, dt * (target ? 16 : 7));
    const x = this.x, j = this.jy, a = this.arms, lean = this.moving * 16;
    const hx = 98 - a * 22, hy = -105 - a * 245;
    return {
      head: { x: x + lean, y: FLOOR - 255 - j, r: 56 }, shL: { x: x - 72 + lean * 0.6, y: FLOOR - 178 - j }, shR: { x: x + 72 + lean * 0.6, y: FLOOR - 178 - j },
      hL: { x: x - hx, y: FLOOR + hy - j, r: 40, on: true }, hR: { x: x + hx, y: FLOOR + hy - j, r: 40, on: true },
      elL: { x: x - 100 - a * 6, y: FLOOR - 140 - a * 120 - j }, elR: { x: x + 100 + a * 6, y: FLOOR - 140 - a * 120 - j }, shW: 144, shRad: 30,
    };
  }
  // simple CPU player: chase the ball from behind, jump for it, swing when close
  think(dt, balls, level = 0.8) {
    this.botT -= dt; const i = this.in;
    if (this.botT > 0) return; this.botT = rnd(0.04, 0.09) / level + 0.02;
    let b = null, best = 1e9;
    for (const c of balls) { const d = Math.abs(c.x - this.x) + (c.vx * (this.dir) < -200 ? -150 : 0); if (d < best) { best = d; b = c; } }
    if (!b) { i.l = i.r = i.jump = i.smash = false; return; }
    this.botErr = this.botErr * 0.8 + rnd(-30, 30) * 0.2;
    const home = this.idx ? W * 0.66 : W * 0.34, behind = b.x - this.dir * 70 + this.botErr;
    const far = (b.x - W / 2) * this.dir > 280; // ball deep in the opponent half
    const tx = far ? home : behind;
    i.l = this.x > tx + 14; i.r = this.x < tx - 14;
    const dx = Math.abs(b.x - this.x), headY = FLOOR - 255 - this.jy;
    i.jump = dx < 150 && b.y < FLOOR - 230 && b.y > FLOOR - 520 && b.vy > -200 && Math.random() < 0.8 * level;
    i.smash = dx < 190 && b.y < FLOOR - 40 && b.y > FLOOR - 430 && (Math.random() < 0.7 * level || this.arms > 0.4 && Math.random() < 0.5);
  }
}

// keyboard maps: P1 = A/D move, W jump, S swing arms. P2 = arrows (Up jump, Down swing arms)
export const KEYMAP = [
  { KeyA: 'l', KeyD: 'r', KeyW: 'jump', KeyS: 'smash' },
  { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'jump', ArrowDown: 'smash' },
];

// Fruit merge game logic with Matter.js physics.
import { FRUITS, DROPPABLE, drawFruit } from './fruits.js';

export const BOX = { w: 400, h: 600, line: 96, spawnY: 48 };
const WALL = 60;

export class Game {
  constructor({ onMerge, onDrop, onGameOver, onWarn, onBump } = {}) {
    this.cb = { onMerge, onDrop, onGameOver, onWarn, onBump };
    this.best = +localStorage.getItem('fruitmerge.best') || 0;
    this.reset();
  }
  rand() { return Math.floor(Math.random() * DROPPABLE); }
  reset() {
    const M = window.Matter;
    if (this.engine) { M.World.clear(this.engine.world, false); M.Engine.clear(this.engine); }
    this.engine = M.Engine.create({ gravity: { x: 0, y: 1, scale: 0.0012 }, positionIterations: 8, velocityIterations: 6 });
    const W = BOX.w, H = BOX.h, opt = { isStatic: true, friction: 0.3, restitution: 0.1, label: 'wall' };
    M.Composite.add(this.engine.world, [
      M.Bodies.rectangle(W / 2, H + WALL / 2, W + WALL * 2, WALL, opt),
      M.Bodies.rectangle(-WALL / 2, H / 2 - 200, WALL, H + 400, opt),
      M.Bodies.rectangle(W + WALL / 2, H / 2 - 200, WALL, H + 400, opt),
    ]);
    this.fruits = new Set(); this.pending = []; this.effects = []; this.popups = [];
    this.score = 0; this.over = false; this.dangerT = 0; this.t = 0; this.lastDrop = -9; this.merges = 0;
    this.current = this.rand(); this.next = this.rand(); this.dropX = W / 2; this.targetX = W / 2;
    this.newBest = false;
    M.Events.on(this.engine, 'collisionStart', e => this.onCollide(e, true));
    M.Events.on(this.engine, 'collisionActive', e => this.onCollide(e, false));
  }
  onCollide(e, start) {
    for (const p of e.pairs) {
      const a = p.bodyA, b = p.bodyB;
      if (a.fruit != null && b.fruit != null && a.fruit === b.fruit && !a.merged && !b.merged) {
        a.merged = b.merged = true; this.pending.push([a, b]);
      } else if (start && (a.fruit != null || b.fruit != null)) {
        const s = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
        if (s > 3 && this.cb.onBump) this.cb.onBump(s);
      }
    }
  }
  addFruit(type, x, y, vel) {
    const M = window.Matter, f = FRUITS[type];
    const b = M.Bodies.circle(x, y, f.r, { restitution: 0.15, friction: 0.08, frictionStatic: 0.4, frictionAir: 0.004, density: 0.0012, label: 'fruit' });
    b.fruit = type; b.born = this.t; b.scaleIn = 0;
    if (vel) M.Body.setVelocity(b, vel);
    M.Composite.add(this.engine.world, b); this.fruits.add(b);
    return b;
  }
  canDrop() { return !this.over && this.t - this.lastDrop > 0.55; }
  setTarget(x01) { const r = FRUITS[this.current].r; this.targetX = r + 1 + x01 * (BOX.w - 2 * r - 2); }
  nudge(dx) { const r = FRUITS[this.current].r; this.targetX = Math.max(r + 1, Math.min(BOX.w - r - 1, this.targetX + dx)); }
  drop() {
    if (!this.canDrop()) return false;
    const r = FRUITS[this.current].r;
    const x = Math.max(r + 1, Math.min(BOX.w - r - 1, this.dropX));
    this.addFruit(this.current, x, BOX.spawnY);
    this.lastDrop = this.t; this.current = this.next; this.next = this.rand();
    this.cb.onDrop && this.cb.onDrop();
    return true;
  }
  step(dt) {
    if (this.over) { this.updateFx(dt); return; }
    const M = window.Matter;
    this.t += dt;
    const r = FRUITS[this.current].r;
    this.targetX = Math.max(r + 1, Math.min(BOX.w - r - 1, this.targetX));
    this.dropX += (this.targetX - this.dropX) * Math.min(1, dt * 18);
    // fixed physics steps
    this.acc = (this.acc || 0) + dt;
    const h = 1000 / 120;
    while (this.acc >= h / 1000) { M.Engine.update(this.engine, h); this.acc -= h / 1000; this.processMerges(); }
    for (const b of this.fruits) b.scaleIn = Math.min(1, b.scaleIn + dt * 8);
    // game over check: settled fruit above the line for a while
    let danger = false, near = false;
    for (const b of this.fruits) {
      if (this.t - b.born < 1.2) continue;
      const top = b.position.y - FRUITS[b.fruit].r;
      if (top < BOX.line + 40) near = true;
      if (top < BOX.line && Math.abs(b.velocity.y) < 1.5) danger = true;
    }
    this.near = near;
    if (danger) {
      const prev = this.dangerT; this.dangerT += dt;
      if (Math.floor(prev * 2) !== Math.floor(this.dangerT * 2) && this.cb.onWarn) this.cb.onWarn();
      if (this.dangerT > 2.5) this.endGame();
    } else this.dangerT = Math.max(0, this.dangerT - dt * 2);
    this.updateFx(dt);
  }
  processMerges() {
    const M = window.Matter;
    while (this.pending.length) {
      const [a, b] = this.pending.shift();
      if (!this.fruits.has(a) || !this.fruits.has(b)) continue;
      const type = a.fruit, x = (a.position.x + b.position.x) / 2, y = (a.position.y + b.position.y) / 2;
      M.Composite.remove(this.engine.world, a); M.Composite.remove(this.engine.world, b);
      this.fruits.delete(a); this.fruits.delete(b);
      const nt = type + 1;
      const pts = nt < FRUITS.length ? FRUITS[nt].points : FRUITS[type].points * 2;
      this.score += pts; this.merges++;
      if (nt < FRUITS.length) {
        const r = FRUITS[nt].r;
        const nx = Math.max(r, Math.min(BOX.w - r, x));
        const nb = this.addFruit(nt, nx, y, { x: (a.velocity.x + b.velocity.x) / 2, y: Math.min(0, (a.velocity.y + b.velocity.y) / 2) });
        nb.born = this.t - 1; nb.scaleIn = 0.4;
      }
      this.burst(x, y, nt < FRUITS.length ? FRUITS[nt].color : '#ffeb3b', FRUITS[type].r, nt >= FRUITS.length);
      this.popups.push({ x, y, text: '+' + pts, t: 0 });
      this.cb.onMerge && this.cb.onMerge(nt, pts);
    }
  }
  burst(x, y, color, r, big) {
    const n = big ? 40 : 10 + Math.round(r / 6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (big ? 4 : 1.5) + Math.random() * (big ? 6 : 3);
      this.effects.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 0.6 + Math.random() * 0.4, t: 0, color, size: 2 + Math.random() * (big ? 6 : 4) });
    }
    this.effects.push({ ring: true, x, y, r: r * 0.8, t: 0, life: 0.35, color });
  }
  updateFx(dt) {
    for (const e of this.effects) { e.t += dt; if (!e.ring) { e.x += e.vx; e.y += e.vy; e.vy += 0.15; } }
    this.effects = this.effects.filter(e => e.t < e.life);
    for (const p of this.popups) p.t += dt;
    this.popups = this.popups.filter(p => p.t < 1);
  }
  endGame() {
    if (this.over) return;
    this.over = true;
    if (this.score > this.best) { this.best = this.score; this.newBest = true; try { localStorage.setItem('fruitmerge.best', String(this.best)); } catch (e) { } }
    this.cb.onGameOver && this.cb.onGameOver();
  }

  // ---------- rendering ----------
  render(c, scale, ox, oy, opts = {}) {
    const W = BOX.w, H = BOX.h;
    c.save(); c.translate(ox, oy); c.scale(scale, scale);
    // container
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fff7e0'); g.addColorStop(1, '#ffe2b8');
    c.fillStyle = g; roundRect(c, -8, BOX.line - 30, W + 16, H - BOX.line + 38, 18); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; for (let y = BOX.line; y < H; y += 40) c.fillRect(0, y, W, 2);
    c.lineWidth = 8; c.strokeStyle = '#c98b4a'; roundRect(c, -8, BOX.line - 30, W + 16, H - BOX.line + 38, 18); c.stroke();
    // game over line
    const flash = this.dangerT > 0 && Math.floor(this.t * 6) % 2 === 0;
    c.setLineDash([10, 8]); c.lineWidth = 3;
    c.strokeStyle = this.dangerT > 0 ? (flash ? '#ff1744' : '#ff8a80') : this.near ? 'rgba(255,82,82,.6)' : 'rgba(201,139,74,.45)';
    c.beginPath(); c.moveTo(0, BOX.line); c.lineTo(W, BOX.line); c.stroke(); c.setLineDash([]);
    // dropper guide + current fruit
    if (!this.over) {
      const r = FRUITS[this.current].r, ready = this.canDrop();
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; c.setLineDash([4, 6]);
      c.beginPath(); c.moveTo(this.dropX, BOX.spawnY + r); c.lineTo(this.dropX, H); c.stroke(); c.setLineDash([]);
      // little cloud dropper
      c.fillStyle = opts.armed ? '#ffffff' : '#e3f2fd';
      for (const [dx, dy, rr] of [[-18, -32, 14], [0, -38, 17], [18, -32, 14]]) { c.beginPath(); c.arc(this.dropX + dx, BOX.spawnY - r + dy + 20, rr, 0, Math.PI * 2); c.fill(); }
      if (ready) drawFruit(c, this.current, this.dropX, BOX.spawnY, r, 0, 1, scale);
    }
    // fruits
    for (const b of this.fruits) {
      drawFruit(c, b.fruit, b.position.x, b.position.y, FRUITS[b.fruit].r, b.angle, 1, scale, 0.6 + 0.4 * easeOutBack(b.scaleIn));
    }
    // effects
    for (const e of this.effects) {
      const k = 1 - e.t / e.life;
      if (e.ring) { c.strokeStyle = e.color; c.globalAlpha = k; c.lineWidth = 4; c.beginPath(); c.arc(e.x, e.y, e.r * (1 + e.t * 4), 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; }
      else { c.fillStyle = e.color; c.globalAlpha = k; c.beginPath(); c.arc(e.x, e.y, e.size * k, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
    }
    c.font = '900 22px system-ui, sans-serif'; c.textAlign = 'center';
    for (const p of this.popups) { c.globalAlpha = 1 - p.t; c.fillStyle = '#fff'; c.strokeStyle = '#c2185b'; c.lineWidth = 4; c.strokeText(p.text, p.x, p.y - p.t * 40); c.fillText(p.text, p.x, p.y - p.t * 40); }
    c.globalAlpha = 1;
    c.restore();
  }
}
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }

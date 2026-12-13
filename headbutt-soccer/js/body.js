// A player's hitbox set (head, two hands, shoulder capsule) with smoothing and velocity estimation.
export const W = 1280, H = 720;
const NAMES = ['head', 'shL', 'shR', 'hL', 'hR', 'elL', 'elR'];
export class Body {
  constructor(idx) {
    this.idx = idx; this.p = {};
    for (const n of NAMES) this.p[n] = { x: idx ? W * 0.75 : W * 0.25, y: 360, px: 0, py: 0, tx: 0, ty: 0, vx: 0, vy: 0, r: 30, tr: 30, on: false };
    this.active = false; this.seenAt = -99; this.snap = true; this.grow = 1; this.growT = 1; this.shRad = 26; this.shRt = 26; this.avatar = null; this.flash = { head: 0, hL: 0, hR: 0, sh: 0 };
  }
  setTargets(t, now) {
    if (t) {
      for (const n of NAMES) {
        const tg = t[n], pt = this.p[n]; if (!tg) { pt.on = false; continue; }
        pt.tx = tg.x; pt.ty = tg.y; if (tg.r) pt.tr = tg.r; pt.on = tg.on !== false;
        if (this.snap) { pt.x = pt.px = tg.x; pt.y = pt.py = tg.y; pt.vx = pt.vy = 0; if (tg.r) pt.r = tg.r; }
      }
      if (t.shRad) this.shRt = t.shRad; if (this.snap) this.shRad = this.shRt;
      this.shW = t.shW || 200; this.active = true; this.seenAt = now; this.snap = false;
    } else if (now - this.seenAt > 0.45) { this.active = false; this.snap = true; }
  }
  step(dt, smooth = 26) {
    const k = smooth ? 1 - Math.exp(-dt * smooth) : 1, kr = Math.min(1, dt * 12);
    this.grow += (this.growT - this.grow) * Math.min(1, dt * 6); this.shRad += (this.shRt - this.shRad) * kr;
    for (const n of NAMES) {
      const p = this.p[n]; p.px = p.x; p.py = p.y; p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.r += (p.tr - p.r) * kr;
      if (dt > 0) {
        const rx = (p.x - p.px) / dt, ry = (p.y - p.py) / dt; p.vx = p.vx * 0.45 + rx * 0.55; p.vy = p.vy * 0.45 + ry * 0.55;
        const s = Math.hypot(p.vx, p.vy); if (s > 3200) { p.vx *= 3200 / s; p.vy *= 3200 / s; }
      }
    }
    for (const k2 in this.flash) this.flash[k2] = Math.max(0, this.flash[k2] - dt * 3.5);
  }
}

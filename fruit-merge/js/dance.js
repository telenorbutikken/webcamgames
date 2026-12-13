// Dance energy from MediaPipe Pose landmarks: smoothed body-landmark speed, normalized by shoulder width.
export const DANCE_POINTS = [11, 12, 13, 14, 23, 24, 25, 26]; // shoulders, elbows, hips, knees
export const DANCE_LEVELS = {
  easy:   { start: 0.45, stop: 0.30 },
  normal: { start: 0.75, stop: 0.50 },
  hard:   { start: 1.15, stop: 0.80 },
};
export class DanceMeter {
  constructor({ level = 'normal', window = 1.5, grace = 1.5, resume = 0.4 } = {}) {
    this.setLevel(level); this.win = window; this.grace = grace; this.resumeT = resume; this.reset();
  }
  setLevel(l) { this.lv = DANCE_LEVELS[l] || DANCE_LEVELS.normal; }
  reset() { this.prev = null; this.samples = []; this.energy = 0; this.lastT = null; this.lowFor = 0; this.highFor = 0; this.dancing = true; this.seen = false; this.lostFor = 0; }
  // lm: 33 pose landmarks (normalized, with visibility) or null. Returns { energy (shoulder widths / s), dancing, seen, level }
  update(lm, t, aspect = 16 / 9) {
    const dt = this.lastT == null ? 1 / 15 : Math.min(0.5, Math.max(1e-3, t - this.lastT));
    this.lastT = t;
    let v = 0;
    if (lm && lm[11] && lm[12]) {
      this.lostFor = 0; this.seen = true;
      const sw = Math.max(0.04, Math.hypot((lm[11].x - lm[12].x) * aspect, lm[11].y - lm[12].y));
      const a = 1 - Math.pow(0.5, dt * 15); // smooth positions to suppress landmark jitter
      const cur = DANCE_POINTS.map(i => ({ x: lm[i].x * aspect, y: lm[i].y, ok: (lm[i].visibility ?? 1) > 0.5 }));
      if (!this.prev) this.prev = cur.map(p => ({ ...p }));
      let s = 0, n = 0;
      cur.forEach((p, k) => {
        const q = this.prev[k], nx = q.x + (p.x - q.x) * a, ny = q.y + (p.y - q.y) * a;
        if (p.ok && q.ok) { s += Math.hypot(nx - q.x, ny - q.y); n++; }
        this.prev[k] = { x: nx, y: ny, ok: p.ok };
      });
      v = n >= 3 ? s / n / dt / sw : 0;
    } else { this.lostFor += dt; if (this.lostFor > 0.5) { this.seen = false; this.prev = null; } }
    this.samples.push({ t, v });
    while (this.samples.length && this.samples[0].t < t - this.win) this.samples.shift();
    this.energy = this.samples.reduce((s, x) => s + x.v, 0) / this.samples.length;
    if (this.energy >= this.lv.start) { this.highFor += dt; this.lowFor = 0; if (this.highFor >= this.resumeT) this.dancing = true; }
    else if (this.energy < this.lv.stop) { this.lowFor += dt; this.highFor = 0; if (this.lowFor >= this.grace) this.dancing = false; }
    else { this.highFor = 0; this.lowFor = Math.max(0, this.lowFor - dt); }
    return { energy: this.energy, dancing: this.dancing, seen: this.seen, level: this.lv };
  }
}

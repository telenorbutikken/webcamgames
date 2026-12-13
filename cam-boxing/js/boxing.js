// Boxing gesture logic: player assignment for two people in one camera, punches, block and dodge.
// Distances are in shoulder widths, so it works at any distance and with only the upper body in view.
export const SENS = {
  low:    { reach: 1.40, rise: 0.60, up: 0.85, dodge: 0.32 },
  medium: { reach: 1.20, rise: 0.45, up: 0.65, dodge: 0.22 },
  high:   { reach: 1.05, rise: 0.33, up: 0.50, dodge: 0.15 },
};
const vis = p => p && (p.visibility ?? 1) > 0.5;
const ARMS = [{ side: 'L', s: 11, e: 13, w: 15 }, { side: 'R', s: 12, e: 14, w: 16 }];
const WIN = 0.35;           // seconds of history used for "how much did the fist move just now"
const COOLDOWN = 0.22;      // per arm
export const midX = lm => 1 - (lm[11].x + lm[12].x) / 2; // mirrored shoulder center (0 = left of the screen)

// ---------- who is who ----------
export class PlayerAssigner {
  constructor() { this.prev = [null, null]; this.single = false; }
  reset() { this.prev = [null, null]; }
  // poses: [{lm, wl}] in any order -> [poseP1|null, poseP2|null]
  assign(poses, t) {
    const ok = poses.filter(p => p && p.lm && vis(p.lm[11]) && vis(p.lm[12]));
    const xs = ok.map(p => midX(p.lm));
    const fresh = i => this.prev[i] && t - this.prev[i].t < 1.0;
    let out = [null, null];
    if (this.single) { // one human (P1) – take the pose closest to where P1 was, else the biggest/centered one
      if (ok.length) { let k = 0; if (fresh(0)) k = xs.reduce((b, x, i) => Math.abs(x - this.prev[0].x) < Math.abs(xs[b] - this.prev[0].x) ? i : b, 0); out[0] = ok[k]; }
    } else if (ok.length >= 2) {
      const [a, b] = [0, 1];
      let swap;
      if (fresh(0) && fresh(1)) {
        const c1 = Math.abs(xs[a] - this.prev[0].x) + Math.abs(xs[b] - this.prev[1].x);
        const c2 = Math.abs(xs[b] - this.prev[0].x) + Math.abs(xs[a] - this.prev[1].x);
        swap = c2 < c1;
      } else swap = xs[a] > xs[b]; // left of the screen = Player 1
      out = swap ? [ok[b], ok[a]] : [ok[a], ok[b]];
    } else if (ok.length === 1) {
      const x = xs[0]; let who;
      const d = i => fresh(i) ? Math.abs(x - this.prev[i].x) : 9;
      if (Math.min(d(0), d(1)) < 0.3) who = d(0) <= d(1) ? 0 : 1; else who = x < 0.5 ? 0 : 1;
      out[who] = ok[0];
    }
    out.forEach((p, i) => { if (p) this.prev[i] = { x: midX(p.lm), t }; });
    return out;
  }
}

// ---------- one boxer ----------
export class BoxerControl {
  constructor({ sensitivity = 'medium' } = {}) { this.setSensitivity(sensitivity); this.reset(); }
  setSensitivity(s) { this.S = SENS[s] || SENS.medium; }
  reset() {
    this.base = null; this.lastT = null; this.present = false; this.lostFor = 9; this.ready = 0;
    this.arms = ARMS.map(() => ({ hist: [], armed: true, last: -9, peak: 0, w: null }));
    this.block = false; this.blockOn = 0; this.blockOff = 0; this.dodge = 0; this.dodgeT = -9; this.dodgeArmed = true; this.lean = 0;
  }
  // 3D-ish point in shoulder-width-friendly units: world landmarks if present, else image coords with aspect
  pt(pose, i, aspect) {
    if (pose.wl) { const p = pose.wl[i]; return { x: p.x, y: p.y, z: p.z }; }
    const p = pose.lm[i]; return { x: p.x * aspect, y: p.y, z: p.z * aspect };
  }
  // returns { present, punches: [{arm:'L'|'R', type:'jab'|'hook'|'uppercut', power}], block, dodge (-1|0|1), dodgeActive, handsUp, readyProgress, lean }
  update(pose, t, aspect = 16 / 9) {
    const dt = this.lastT == null ? 1 / 30 : Math.min(0.25, Math.max(1e-3, t - this.lastT)); this.lastT = t;
    const out = { present: false, punches: [], block: this.block, dodge: this.dodge, dodgeActive: false, handsUp: false, readyProgress: 0, lean: this.lean, reach: [0, 0] };
    const lm = pose && pose.lm;
    if (!lm || !vis(lm[11]) || !vis(lm[12])) { this.lostFor += dt; this.present = this.lostFor < 0.5 && this.present; out.present = this.present; return out; }
    this.lostFor = 0; this.present = out.present = true;
    const P = i => this.pt(pose, i, aspect);
    const sh = [P(11), P(12)];
    const swNow = Math.max(1e-3, Math.hypot(sh[0].x - sh[1].x, sh[0].y - sh[1].y, sh[0].z - sh[1].z));
    // image-space measures for block / dodge / hands-up
    const ax = p => p.x * aspect, sw2 = Math.max(0.02, Math.hypot(ax(lm[11]) - ax(lm[12]), lm[11].y - lm[12].y));
    const shY = (lm[11].y + lm[12].y) / 2, cX = (ax(lm[11]) + ax(lm[12])) / 2, nose = vis(lm[0]) ? lm[0] : { x: (lm[11].x + lm[12].x) / 2, y: shY - sw2 * 0.6 };
    const wr = [lm[15], lm[16]];

    // hands above the head (used for the ready check)
    out.handsUp = wr.every(w => vis(w) && w.y < nose.y - sw2 * 0.15);
    if (!this.base) { this.ready = out.handsUp ? this.ready + dt : 0; out.readyProgress = Math.min(1, this.ready / 0.8); if (this.ready >= 0.8) this.calibrate(swNow, sw2, cX, ax(nose)); return out; }
    const sw = this.base.sw * 0.7 + swNow * 0.3; // mostly the calibrated shoulder width (stable), a bit of the live one

    // ---- punches ----
    ARMS.forEach((A, k) => {
      const st = this.arms[k];
      if (!vis(lm[A.w])) { st.hist = []; return; }
      const s = P(A.s), w0 = P(A.w);
      st.w = st.w ? { x: st.w.x + (w0.x - st.w.x) * 0.7, y: st.w.y + (w0.y - st.w.y) * 0.7, z: st.w.z + (w0.z - st.w.z) * 0.7 } : w0; // very light smoothing
      const w = st.w, r = { x: w.x - s.x, y: w.y - s.y, z: w.z - s.z };
      const reach = Math.hypot(r.x, r.z, Math.min(0, r.y)) / sw; // ignore hanging down: resting arms are not punches
      out.reach[k] = reach;
      st.hist.push({ t, reach, w: { ...w }, ry: r.y / sw }); while (st.hist.length && st.hist[0].t < t - WIN) st.hist.shift();
      const minH = st.hist.reduce((m, h) => h.reach < m.reach ? h : m, st.hist[0]);
      const lowest = st.hist.reduce((m, h) => h.w.y > m.w.y ? h : m, st.hist[0]);
      const S = this.S, ready = st.armed && t - st.last > COOLDOWN;
      let type = null;
      const rose = reach - minH.reach, upMove = (lowest.w.y - w.y) / sw;
      const straight = reach > S.reach && rose > S.rise;
      const upper = upMove > S.up && r.y / sw < 0 && reach > S.reach * 0.85;
      if (ready && (straight || upper)) {
        const from = upper && !straight ? lowest : minH;
        const d = { x: Math.abs(w.x - from.w.x) / sw, z: Math.abs(w.z - from.w.z) / sw, up: (from.w.y - w.y) / sw };
        type = d.up > Math.max(d.x, d.z) && r.y / sw < 0 ? 'uppercut' : d.x > d.z * 1.1 && d.x > 0.5 ? 'hook' : 'jab';
      }
      if (type) {
        out.punches.push({ arm: A.side, type, power: Math.min(1.5, Math.max(0.6, Math.max(rose, upMove) / (S.rise * 2))) });
        st.armed = false; st.last = t; st.peak = reach;
        if (this.block) { this.block = false; this.blockOn = 0; }
      } else if (!st.armed) {
        st.peak = Math.max(st.peak, reach);
        if (reach < st.peak - 0.4 || reach < S.reach * 0.7) st.armed = true; // pulled back = ready again (quick double jabs work)
      }
    });

    if (out.punches.length === 2 && out.punches.every(p => p.type === 'uppercut')) out.punches = [];
    // ---- block: both fists up near the face (held) ----
    // (a normal guard at chin height is NOT a block – fists must come up to the face)
    const near = (w, yTol, xTol) => vis(w) && w.y < nose.y + yTol * sw2 && Math.abs(ax(w) - ax(nose)) < xTol * sw2;
    const guardIn = near(wr[0], 0.1, 0.55) && near(wr[1], 0.1, 0.55) && out.punches.length === 0 && Math.max(...out.reach) < this.S.reach;
    const guardHold = near(wr[0], 0.25, 0.8) && near(wr[1], 0.25, 0.8);
    if (!this.block) { this.blockOn = guardIn ? this.blockOn + 1 : 0; if (this.blockOn >= 2) this.block = true; }
    else { this.blockOff = guardHold ? 0 : this.blockOff + 1; if (this.blockOff >= 2) { this.block = false; this.blockOff = 0; } }
    out.block = this.block;

    // ---- dodge: lean the head/upper body sideways (mirrored, + = to the right of the screen) ----
    const lean = -((ax(nose) - this.base.nose) * 0.8 + (cX - this.base.cx) * 0.2) / this.base.sw2;
    this.lean = out.lean = lean;
    const D = this.S.dodge;
    if (this.dodge === 0) { if (Math.abs(lean) > D && this.dodgeArmed) { this.dodge = Math.sign(lean); this.dodgeT = t; this.dodgeArmed = false; } }
    else if (Math.abs(lean) < D * 0.55) this.dodge = 0;
    if (this.dodge === 0 && Math.abs(lean) < D * 0.55) this.dodgeArmed = true;
    out.dodge = this.dodge; out.dodgeActive = this.dodge !== 0 && t - this.dodgeT < 0.9; // a dodge only protects briefly
    // slow re-centering of the lean baseline while standing in the middle (players drift)
    if (this.dodge === 0 && Math.abs(lean) < D * 0.4) { const k = dt / 5; this.base.nose += (ax(nose) - this.base.nose) * k; this.base.cx += (cX - this.base.cx) * k; }
    return out;
  }
  calibrate(sw, sw2, cx, nose) { this.base = { sw, sw2, cx, nose }; this.ready = 0; }
  get calibrated() { return !!this.base; }
}

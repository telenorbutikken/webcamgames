// Hand gesture detector: horizontal position + "close your hand into a fist to drop".
// Works on MediaPipe Hand Landmarker output (21 landmarks, normalized image coords, optional world landmarks in meters).
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// close = closure needed to count as a fist, open = closure the hand must return below before the next drop
export const SENSITIVITY = {
  low:    { close: 0.80, open: 0.35, hold: 0.10 },
  medium: { close: 0.68, open: 0.40, hold: 0.07 },
  high:   { close: 0.56, open: 0.36, hold: 0.05 },
};
const TIPS = [8, 12, 16, 20], MCPS = [5, 9, 13, 17];
const OPEN_R = 1.75, FIST_R = 1.05; // tip-to-wrist / MCP-to-wrist ratio for an open hand vs. a fist

// Scale-invariant ratio of fingertip distance to knuckle distance (from the wrist), averaged over index..pinky.
export function fingerRatio(lm, wl, aspect = 16 / 9) {
  const P = wl ? i => wl[i] : i => ({ x: lm[i].x * aspect, y: lm[i].y, z: lm[i].z * aspect });
  const w = P(0), d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, wl ? a.z - b.z : 0);
  let s = 0;
  for (let k = 0; k < 4; k++) s += d(P(TIPS[k]), w) / Math.max(1e-6, d(P(MCPS[k]), w));
  return s / 4;
}
// 0 = fully open hand, 1 = tight fist
export function handClosure(lm, wl, aspect) { return clamp((OPEN_R - fingerRatio(lm, wl, aspect)) / (OPEN_R - FIST_R)); }
// Mirrored horizontal palm position in 0..1 (0 = left of the screen as the player sees it). Wrist + index/pinky knuckles barely move when making a fist.
export function palmX(lm) { return 1 - (lm[0].x + lm[5].x + lm[17].x) / 3; }

export class GestureDetector {
  constructor(opts = {}) {
    this.setSensitivity(opts.sensitivity || 'medium');
    this.range = opts.range || { min: 0.2, max: 0.8 };
    this.smoothing = opts.smoothing ?? 0.35;   // EMA factor per frame at 30 fps
    this.reset();
  }
  setSensitivity(s) { this.sens = SENSITIVITY[s] || SENSITIVITY.medium; this.sensName = SENSITIVITY[s] ? s : 'medium'; }
  reset() {
    this.state = 'none'; // none | waiting (hand seen, not open yet) | armed (open, ready) | fired (fist made; must open again)
    this.x = 0.5; this.rawX = 0.5; this.closure = 0; this.lastT = null;
    this.openFor = 0; this.closedFor = 0; this.lastDrop = -99; this.lostFor = 0; this.present = false;
  }
  // t in seconds. Returns { present, x (0..1 in game), rawX, closure, state, drop }
  update(lm, wl, t, aspect) {
    const dt = this.lastT == null ? 1 / 30 : clamp(t - this.lastT, 1e-3, 0.25);
    this.lastT = t;
    let drop = false;
    if (!lm) {
      this.lostFor += dt;
      if (this.lostFor > 0.3) { this.present = false; this.state = 'none'; this.openFor = this.closedFor = 0; }
      return this.out(false);
    }
    this.lostFor = 0; this.present = true;
    const raw = handClosure(lm, wl, aspect);
    this.closure += (raw - this.closure) * (1 - Math.pow(0.4, dt * 30)); // light smoothing
    const c = this.closure, S = this.sens;

    // position: follow only while the hand is (mostly) open, so closing it doesn't shift the aim
    const px = palmX(lm);
    this.rawX = px;
    const target = clamp((px - this.range.min) / Math.max(0.05, this.range.max - this.range.min));
    if (c < S.open + 0.08 || this.state === 'none') {
      const a = 1 - Math.pow(1 - this.smoothing, dt * 30);
      this.x += (target - this.x) * a;
    }

    if (this.state === 'none') this.state = 'waiting';
    if (this.state === 'waiting' || this.state === 'fired') {
      if (c <= S.open) { this.openFor += dt; if (this.openFor >= 0.12 && t - this.lastDrop > 0.35) { this.state = 'armed'; this.closedFor = 0; } }
      else this.openFor = 0;
    } else if (this.state === 'armed') {
      if (raw >= S.close && c >= S.close - 0.1) {
        this.closedFor += dt;
        if (this.closedFor >= S.hold) { drop = true; this.lastDrop = t; this.state = 'fired'; this.openFor = 0; this.closedFor = 0; }
      } else this.closedFor = 0;
    }
    return this.out(drop);
  }
  out(drop) { return { present: this.present, x: this.x, rawX: this.rawX, closure: this.closure, state: this.state, drop }; }
}

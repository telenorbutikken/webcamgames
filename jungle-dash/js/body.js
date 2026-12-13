// Body controls from MediaPipe Pose landmarks: lane (step/lean left-right), jump, duck.
// Everything is measured in shoulder widths, so it works at any distance from the camera.
// jump = rise in shoulder widths, jumpVel = upward speed (shoulder widths / s) that also counts as a jump
export const SENS = {
  low:    { lane: 0.75, jump: 0.11, jumpVel: 0.8, duck: 0.55 },
  medium: { lane: 0.58, jump: 0.065, jumpVel: 0.45, duck: 0.42 },
  high:   { lane: 0.45, jump: 0.04, jumpVel: 0.3, duck: 0.32 },
};
const vis = p => p && (p.visibility ?? 1) > 0.5;

export class BodyControl {
  constructor({ sensitivity = 'medium', handsJump = true } = {}) { this.setSensitivity(sensitivity); this.handsJump = handsJump; this.base = null; this.reset(); }
  setSensitivity(s) { this.s = SENS[s] || SENS.medium; }
  reset() {
    this.lane = 0; this.ducking = false; this.jumpArmed = true; this.lastJump = -9; this.lastT = null;
    this.present = false; this.lostFor = 0; this.calib = null; this.off = 0; this.dy = 0; this.quietFor = 0;
    this.vy = 0; this.prevDy = null; this.duckFrames = 0; this.handsUp = false; this.handsArmed = true; this.raisedFor = 0; this.jumpSrc = '';
  }
  startCalibration() { this.calib = { samples: [], still: 0 }; }
  get calibrating() { return !!this.calib; }
  // raw measurements: mirrored shoulder center x, shoulder y, shoulder width (in y-units)
  measure(lm, aspect) {
    if (!lm || !vis(lm[11]) || !vis(lm[12])) return null;
    const a = lm[11], b = lm[12];
    return { cx: 1 - (a.x + b.x) / 2, sy: (a.y + b.y) / 2, sw: Math.max(0.03, Math.hypot((a.x - b.x) * aspect, a.y - b.y)) };
  }
  // returns { present, lane, jump (edge), duck (held), duckStart (edge), laneChanged, off, dy, calibrated (edge), calibProgress }
  update(lm, t, aspect = 16 / 9) {
    const dt = this.lastT == null ? 1 / 30 : Math.min(0.25, Math.max(1e-3, t - this.lastT)); this.lastT = t;
    const out = { vy: 0, handsUp: false, present: false, lane: this.lane, jump: false, duck: this.ducking, duckStart: false, laneChanged: false, off: this.off, dy: this.dy, calibrated: false, calibProgress: 0 };
    const m = this.measure(lm, aspect);
    if (!m) { this.lostFor += dt; this.present = this.lostFor < 0.4 && this.present; out.present = this.present; return out; }
    this.lostFor = 0; this.present = out.present = true;

    if (this.calib) { // stand still in a neutral pose
      const c = this.calib; c.samples.push({ ...m, t }); while (c.samples.length > 90) c.samples.shift();
      // "still" = moved less than 0.2 shoulder widths over the last ~0.3 s (robust to landmark jitter and frame rate)
      const prev = c.samples.find(x => x.t >= t - 0.3);
      const moving = prev && (Math.abs(m.cx - prev.cx) * aspect + Math.abs(m.sy - prev.sy)) / m.sw > 0.2;
      c.still = moving ? 0 : c.still + dt;
      out.calibProgress = Math.min(1, c.still / 1.2);
      if (c.still >= 1.2) {
        const sl = c.samples.filter(x => x.t >= t - 0.8), n = sl.length, avg = k => sl.reduce((s, x) => s + x[k], 0) / n;
        this.base = { cx: avg('cx'), sy: avg('sy'), sw: avg('sw') };
        this.calib = null; this.lane = 0; this.ducking = false; this.jumpArmed = true; out.calibrated = true;
      }
      return out;
    }
    if (!this.base) this.base = { ...m }; // uncalibrated: take the first frame
    const B = this.base, S = this.s;
    const off = (m.cx - B.cx) * aspect / B.sw, dy = (B.sy - m.sy) / B.sw;
    this.off = out.off = off; this.dy = out.dy = dy;

    // vertical speed (shoulder widths / s), lightly smoothed
    const v = this.prevDy == null ? 0 : (dy - this.prevDy) / dt; this.prevDy = dy;
    this.vy = this.vy * 0.4 + v * 0.6; out.vy = this.vy;
    const sinceJump = t - this.lastJump;

    // JUMP (priority over everything else): a quick upward spike OR enough rise above the neutral height.
    // Works with only the upper body in view, at 10–30 fps.
    let jump = false;
    if (this.jumpArmed && sinceJump > 0.3) {
      if (dy > S.jump) { jump = true; this.jumpSrc = 'rise'; }
      else if (this.vy > S.jumpVel && dy > S.jump * 0.45) { jump = true; this.jumpSrc = 'speed'; }
    }
    if (!jump && !this.jumpArmed) {
      // re-arm when back near the neutral height
      if (dy < S.jump * 0.5) this.jumpArmed = true;
      // still "up" a second later without moving (on toes / moved closer): quickly adopt this as the new neutral height
      else if (sinceJump > 1 && Math.abs(this.vy) < 0.3) B.sy += (m.sy - B.sy) * Math.min(1, dt * 2);
    }
    // alternative jump: raise both hands above your head
    if (this.handsJump && lm) {
      const lw = lm[15], rw = lm[16], up = vis(lw) && vis(rw) && lw.y < m.sy - m.sw * 0.6 && rw.y < m.sy - m.sw * 0.6;
      const down = !vis(lw) || !vis(rw) || lw.y > m.sy - m.sw * 0.15 || rw.y > m.sy - m.sw * 0.15;
      this.raisedFor = up ? this.raisedFor + dt : 0;
      if (up && this.handsArmed && this.raisedFor >= 0.05 && sinceJump > 0.3) { jump = true; this.handsArmed = false; this.jumpSrc = 'hands'; }
      else if (down) this.handsArmed = true;
      out.handsUp = up;
    }
    if (jump) { out.jump = true; this.jumpArmed = false; this.lastJump = t; this.ducking = false; this.duckFrames = 0; }
    const vertical = Math.abs(this.vy) > 1.2 || t - this.lastJump < 0.45;

    // lanes with hysteresis (frozen while jumping / landing so a jump never changes lane by accident)
    const old = this.lane;
    if (!vertical) {
      if (off < -S.lane) this.lane = -1; else if (off > S.lane) this.lane = 1;
      else if (Math.abs(off) < S.lane * 0.55) this.lane = 0;
    }
    out.lane = this.lane; out.laneChanged = this.lane !== old;

    // DUCK: shoulders clearly below neutral for 2 frames; ignored right after a jump (landing knee bend)
    if (!this.ducking) {
      this.duckFrames = dy < -S.duck && t - this.lastJump > 0.5 ? this.duckFrames + 1 : 0;
      if (this.duckFrames >= 2) { this.ducking = true; out.duckStart = true; }
    } else if (dy > -S.duck * 0.55) this.ducking = false;
    out.duck = this.ducking;

    // slow baseline drift correction while standing neutral (player shifts a bit closer/further)
    if (Math.abs(off) < 0.3 && Math.abs(dy) < S.jump * 0.6 && Math.abs(this.vy) < 0.3 && !this.ducking && t - this.lastJump > 1) this.quietFor += dt; else this.quietFor = 0;
    if (this.quietFor > 1) { const k = dt / 4; B.sy += (m.sy - B.sy) * k; B.sw += (m.sw - B.sw) * k; B.cx += (m.cx - B.cx) * k * 0.5; }
    return out;
  }
}

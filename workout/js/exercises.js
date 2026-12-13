
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const DEG = 180 / Math.PI;
const L = { sh: 11, el: 13, wr: 15, hip: 23, kn: 25, an: 27 };
const R = { sh: 12, el: 14, wr: 16, hip: 24, kn: 26, an: 28 };

export function px(F, i) { const p = F.lm[i]; return { x: p.x * F.W, y: p.y * F.H, v: p.visibility ?? 1 }; }
function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
export function ang2(a, b, c) { // vinkel ved b (grader) i 2D
  const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  const d = (v1.x * v2.x + v1.y * v2.y) / ((Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y)) || 1);
  return Math.acos(clamp(d, -1, 1)) * DEG;
}
function ang3(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y, a.z - b.z], v2 = [c.x - b.x, c.y - b.y, c.z - b.z];
  const d = (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / ((Math.hypot(...v1) * Math.hypot(...v2)) || 1);
  return Math.acos(clamp(d, -1, 1)) * DEG;
}
// leddvinkel: 3D hvis tilgjengelig (uavhengig av kameravinkel), ellers 2D
export function joint(F, a, b, c) { return F.wl ? ang3(F.wl[a], F.wl[b], F.wl[c]) : ang2(px(F, a), px(F, b), px(F, c)); }
function torsoLen(F) { return dist(mid(px(F, 11), px(F, 12)), mid(px(F, 23), px(F, 24))) || 1; }
function shoulderW(F) { return dist(px(F, 11), px(F, 12)) || 1; }
function torsoLean3D(F) { // overkroppens vinkel fra loddrett (grader)
  if (!F.wl) return 0;
  const w = F.wl, s = { x: (w[11].x + w[12].x) / 2, y: (w[11].y + w[12].y) / 2, z: (w[11].z + w[12].z) / 2 };
  const h = { x: (w[23].x + w[24].x) / 2, y: (w[23].y + w[24].y) / 2, z: (w[23].z + w[24].z) / 2 };
  const v = [s.x - h.x, s.y - h.y, s.z - h.z];
  return Math.acos(clamp(-v[1] / (Math.hypot(...v) || 1), -1, 1)) * DEG;
}
export function bestSide(F) {
  const score = S => [S.sh, S.el, S.wr, S.hip, S.kn, S.an].reduce((a, i) => a + (F.lm[i].visibility ?? 1), 0);
  return score(L) >= score(R) ? L : R;
}
function bodyLine(F, S) { // vinkel fra vannrett for linjen skulder->ankel, og hoftevinkel
  const sh = px(F, S.sh), hip = px(F, S.hip);
  const footIdx = (F.lm[S.an].visibility ?? 1) > 0.4 ? S.an : S.kn;
  const ft = px(F, footIdx);
  const tilt = Math.abs(Math.atan2(ft.y - sh.y, Math.abs(ft.x - sh.x) || 1e-6)) * DEG;
  const hipAng = ang2(sh, hip, ft);
  const lineY = sh.y + (ft.y - sh.y) * ((hip.x - sh.x) / ((ft.x - sh.x) || 1e-6));
  const hipOff = (lineY - hip.y) / (dist(sh, ft) || 1);
  return { tilt, hipAng, hipOff };
}

// ---------- hysterese-teller ----------
// value v in 0..1 (0 = start position, 1 = full movement). Counts when v rises above "enter" and falls back below "exit".
export class RepGate {
  constructor({ enter = 0.7, exit = 0.3, partial = 0.45, minTime = 0.45 } = {}) {
    Object.assign(this, { enter, exit, partial, minTime }); this.state = 'rest'; this.exc = 0; this.lastRep = -99; this.lastPartial = -99;
  }
  update(v, t) {
    if (this.state === 'rest') {
      this.exc = Math.max(this.exc, v);
      if (v >= this.enter) { this.state = 'active'; return 'enter'; }
      if (v <= this.exit) {
        const ex = this.exc; this.exc = 0;
        if (ex >= this.partial && ex < this.enter && t - this.lastPartial > 1.2) { this.lastPartial = t; return 'partial'; }
      }
    } else if (v <= this.exit) {
      this.state = 'rest'; this.exc = 0;
      if (t - this.lastRep >= this.minTime) { this.lastRep = t; return 'rep'; }
    }
    return null;
  }
}

// need: 'full' (hele kroppen forfra), 'upper' (overkropp), 'side' (sidelengs, én side holder)
export const EXERCISES = {
  knebooy: {
    name: 'Squats', type: 'reps', need: 'full', view: 'front', met: 5.0, secPerRep: 2.6, unit: 'reps',
    cue: 'Feet shoulder-width apart. Sit down as if onto a chair, then stand back up.',
    create() {
      const g = new RepGate({ enter: 0.62, exit: 0.25, partial: 0.36, minTime: 0.7 });
      let maxLean = 0;
      return { update(F) {
        const k = (joint(F, 23, 25, 27) + joint(F, 24, 26, 28)) / 2;
        const ratio = side => { const h = px(F, side.hip), kn = px(F, side.kn), a = px(F, side.an); return (kn.y - h.y) / Math.max(1, a.y - kn.y); };
        const r = (ratio(L) + ratio(R)) / 2;
        const dB = clamp((1.0 - r) / 0.65);
        const v = F.wl ? (clamp((168 - k) / 75) + dB) / 2 : dB;
        const ev = [];
        if (v > 0.4) maxLean = Math.max(maxLean, torsoLean3D(F));
        const s = g.update(v, F.t);
        if (s === 'rep') { ev.push({ type: 'rep' }); if (maxLean > 55) ev.push({ type: 'tip', text: 'Keep your chest up and your back straight' }); maxLean = 0; }
        if (s === 'partial') { ev.push({ type: 'partial', text: 'Go deeper' }); maxLean = 0; }
        return { progress: v, events: ev, target: g.enter };
      } };
    },
  },
  jacks: {
    name: 'Jumping Jacks', type: 'reps', need: 'full', view: 'front', met: 8.0, secPerRep: 1.1, unit: 'reps',
    cue: 'Jump your feet out and raise your arms overhead, then jump back together.',
    create() {
      const g = new RepGate({ enter: 0.7, exit: 0.3, partial: 0.45, minTime: 0.4 });
      let armPk = 0, legPk = 0;
      return { update(F) {
        const tl = torsoLen(F), sw = shoulderW(F);
        const a = side => (px(F, side.sh).y - px(F, side.wr).y) / tl;
        const arm = clamp(((a(L) + a(R)) / 2 + 0.2) / 0.8);
        const spread = dist(px(F, 27), px(F, 28)) / sw;
        const leg = clamp((spread - 0.9) / 0.8);
        const v = 0.5 * arm + 0.5 * leg;
        armPk = Math.max(armPk, arm); legPk = Math.max(legPk, leg);
        const ev = [], s = g.update(v, F.t);
        if (s === 'rep') { ev.push({ type: 'rep' }); armPk = legPk = 0; }
        if (s === 'partial') ev.push({ type: 'partial', text: armPk < legPk ? 'Arms all the way up overhead' : 'Jump your feet wider' });
        if (v <= g.exit) armPk = legPk = 0;
        return { progress: v, events: ev, target: g.enter };
      } };
    },
  },
  utfall: {
    name: 'Lunges', type: 'reps', need: 'full', view: 'front', met: 4.5, secPerRep: 2.8, unit: 'reps',
    cue: 'Take a long step forward, lower your back knee toward the floor, and push back up. Switch legs each time.',
    create() {
      const g = new RepGate({ enter: 0.58, exit: 0.22, partial: 0.34, minTime: 0.8 });
      let maxLean = 0;
      return { update(F) {
        const kL = joint(F, 23, 25, 27), kR = joint(F, 24, 26, 28);
        const front = kL < kR ? L : R;
        const h = px(F, front.hip), kn = px(F, front.kn), a = px(F, front.an);
        const r = (kn.y - h.y) / Math.max(1, a.y - kn.y);
        const dB = clamp((1.0 - r) / 0.6);
        const v = F.wl ? (clamp((165 - Math.min(kL, kR)) / 65) + dB) / 2 : dB;
        if (v > 0.4) maxLean = Math.max(maxLean, torsoLean3D(F));
        const ev = [], s = g.update(v, F.t);
        if (s === 'rep') { ev.push({ type: 'rep' }); if (maxLean > 35) ev.push({ type: 'tip', text: 'Keep your upper body upright' }); maxLean = 0; }
        if (s === 'partial') { ev.push({ type: 'partial', text: 'Go lower in the lunge' }); maxLean = 0; }
        return { progress: v, events: ev, target: g.enter };
      } };
    },
  },
  armhevinger: {
    name: 'Push-ups', type: 'reps', need: 'side', view: 'side', met: 8.0, secPerRep: 2.2, unit: 'reps',
    cue: 'Get down with your side facing the camera. Lower your chest to the floor and press back up. Keep your body straight like a plank.',
    create() {
      const g = new RepGate({ enter: 0.62, exit: 0.2, partial: 0.33, minTime: 0.6 });
      let minHip = 180;
      return { update(F) {
        const S = bestSide(F), bl = bodyLine(F, S);
        if (bl.tilt > 40) return { progress: 0, events: [], prompt: 'Get into push-up position with your side to the camera', target: g.enter };
        const e = joint(F, S.sh, S.el, S.wr);
        const v = clamp((160 - e) / 70);
        minHip = Math.min(minHip, bl.hipAng);
        const ev = [], s = g.update(v, F.t);
        if (s === 'rep') { ev.push({ type: 'rep' }); if (minHip < 158) ev.push({ type: 'tip', text: 'Keep your body straight like a plank' }); minHip = 180; }
        if (s === 'partial') { ev.push({ type: 'partial', text: 'Lower your chest further' }); minHip = 180; }
        return { progress: v, events: ev, target: g.enter };
      } };
    },
  },
  hoye_knaer: {
    name: 'High Knees', type: 'reps', need: 'full', view: 'front', met: 8.0, secPerRep: 0.55, unit: 'knees',
    cue: 'Jog in place and lift your knees to hip height. Every knee counts.',
    create() {
      const gs = [new RepGate({ enter: 0.6, exit: 0.25, partial: 0.38, minTime: 0.25 }), new RepGate({ enter: 0.6, exit: 0.25, partial: 0.38, minTime: 0.25 })];
      return { update(F) {
        const tl = torsoLen(F), ev = [];
        let prog = 0;
        [L, R].forEach((S, k) => {
          const hipA = joint(F, S.sh, S.hip, S.kn);
          const rel = (px(F, S.hip).y - px(F, S.kn).y) / tl;
          const b = clamp((rel + 0.75) / 0.6);
          const v = F.wl ? (clamp((165 - hipA) / 65) + b) / 2 : b;
          prog = Math.max(prog, v);
          const s = gs[k].update(v, F.t);
          if (s === 'rep') ev.push({ type: 'rep' });
          if (s === 'partial') ev.push({ type: 'partial', text: 'Lift your knees higher' });
        });
        return { progress: prog, events: ev, target: 0.6 };
      } };
    },
  },
  sideboy: {
    name: 'Side Bends', type: 'reps', need: 'upper', view: 'front', met: 2.8, secPerRep: 2.0, unit: 'reps',
    cue: 'Stand tall, bend your upper body slowly to the side and back. Switch sides each time.',
    create() {
      const g = new RepGate({ enter: 0.8, exit: 0.3, partial: 0.5, minTime: 0.6 });
      return { update(F) {
        const s = mid(px(F, 11), px(F, 12)), h = mid(px(F, 23), px(F, 24));
        const tilt = Math.atan2(s.x - h.x, h.y - s.y) * DEG;
        const v = clamp(Math.abs(tilt) / 20);
        const ev = [], st = g.update(v, F.t);
        if (st === 'rep') ev.push({ type: 'rep' });
        if (st === 'partial') ev.push({ type: 'partial', text: 'Bend further to the side' });
        return { progress: v, events: ev, target: g.enter };
      } };
    },
  },
  skulderpress: {
    name: 'Shoulder Press', type: 'reps', need: 'upper', view: 'front', met: 3.5, secPerRep: 2.0, unit: 'reps',
    cue: 'Hands by your shoulders, elbows out. Press your arms straight up overhead and lower them back.',
    create() {
      const g = new RepGate({ enter: 0.8, exit: 0.3, partial: 0.55, minTime: 0.6 });
      return { update(F) {
        const tl = torsoLen(F);
        const arm = S => {
          const a = (px(F, S.sh).y - px(F, S.wr).y) / tl;
          const e = joint(F, S.sh, S.el, S.wr);                 // albuevinkel
          return clamp((e - 90) / 70) * clamp((a + 0.1) / 0.5);
        };
        const v = (arm(L) + arm(R)) / 2;
        const ev = [], s = g.update(v, F.t);
        if (s === 'rep') ev.push({ type: 'rep' });
        if (s === 'partial') ev.push({ type: 'partial', text: 'Straighten your arms all the way up' });
        return { progress: v, events: ev, target: g.enter };
      } };
    },
  },
  planke: {
    name: 'Plank', type: 'hold', need: 'side', view: 'side', met: 3.8, unit: 'sec',
    cue: 'Forearms on the floor, side to the camera. Keep your body perfectly straight from head to heels.',
    create() {
      return { update(F) {
        const S = bestSide(F), bl = bodyLine(F, S);
        if (bl.tilt > 35) return { progress: 0, valid: false, events: [], prompt: 'Get into a plank with your side to the camera' };
        const valid = bl.hipAng >= 160;
        const tip = valid ? null : bl.hipOff > 0 ? 'Lower your hips a little' : 'Lift your hips – keep your body straight';
        return { progress: clamp((bl.hipAng - 120) / 50), valid, tip, events: [] };
      } };
    },
  },
};
for (const [id, e] of Object.entries(EXERCISES)) e.id = id;

// ---------- synlighetskontroll ----------
const NEED = {
  full: [11, 12, 23, 24, 25, 26, 27, 28],
  upper: [11, 12, 13, 14, 15, 16, 23, 24],
};
export function checkVisibility(lm, need) {
  if (!lm) return { ok: false, prompt: 'I can\'t see you – stand in front of the camera' };
  const ok = i => (lm[i].visibility ?? 1) >= 0.5 && lm[i].x > -0.03 && lm[i].x < 1.03 && lm[i].y > -0.03 && lm[i].y < 1.03;
  if (need === 'side') {
    const sides = [[11, 13, 23, 25], [12, 14, 24, 26]];
    if (sides.some(s => s.every(ok))) return { ok: true };
    return { ok: false, prompt: 'Step back so your whole body is visible from the side' };
  }
  const ids = NEED[need] || NEED.full;
  if (ids.every(ok)) return { ok: true };
  const lowMissing = [25, 26, 27, 28].some(i => ids.includes(i) && !ok(i));
  return { ok: false, prompt: lowMissing ? 'Step back so your whole body is visible' : 'Stand in the middle of the picture so your upper body is visible' };
}

// ---------- programmer ----------
export const PROGRAMS = [
  { id: 'kort5', name: 'Quick 5 min', desc: 'A fast full-body round', rest: 15,
    items: [{ ex: 'jacks', amount: 20, sets: 1 }, { ex: 'knebooy', amount: 12, sets: 1 }, { ex: 'hoye_knaer', amount: 24, sets: 1 },
      { ex: 'skulderpress', amount: 12, sets: 1 }, { ex: 'sideboy', amount: 12, sets: 1 }, { ex: 'planke', amount: 30, sets: 1 }] },
  { id: 'full15', name: 'Full Body 15 min', desc: 'Every exercise, two rounds of most', rest: 20,
    items: [{ ex: 'jacks', amount: 30, sets: 2 }, { ex: 'knebooy', amount: 15, sets: 2 }, { ex: 'armhevinger', amount: 10, sets: 2 },
      { ex: 'utfall', amount: 14, sets: 2 }, { ex: 'skulderpress', amount: 15, sets: 2 }, { ex: 'hoye_knaer', amount: 40, sets: 1 },
      { ex: 'sideboy', amount: 16, sets: 1 }, { ex: 'planke', amount: 40, sets: 2 }] },
  { id: 'bein', name: 'Leg Day', desc: 'Squats, lunges and cardio for your legs', rest: 20,
    items: [{ ex: 'jacks', amount: 20, sets: 1 }, { ex: 'knebooy', amount: 15, sets: 3 }, { ex: 'utfall', amount: 16, sets: 2 },
      { ex: 'hoye_knaer', amount: 40, sets: 2 }] },
  { id: 'kjerne', name: 'Upper Body & Core', desc: 'Push-ups, presses, side bends and plank', rest: 20,
    items: [{ ex: 'armhevinger', amount: 10, sets: 3 }, { ex: 'skulderpress', amount: 15, sets: 2 }, { ex: 'sideboy', amount: 16, sets: 2 },
      { ex: 'planke', amount: 45, sets: 2 }] },
];

export const GET_READY = 7;
export function expandProgram(p) {
  const blocks = [];
  p.items.forEach(it => {
    const ex = EXERCISES[it.ex]; if (!ex) return;
    for (let s = 1; s <= Math.max(1, it.sets || 1); s++) blocks.push({ ex, amount: Math.max(1, it.amount | 0), set: s, sets: Math.max(1, it.sets || 1) });
  });
  return blocks;
}
export function estimateSeconds(p) {
  const blocks = expandProgram(p);
  let s = 0;
  blocks.forEach((b, i) => {
    s += GET_READY + (b.ex.view === 'side' ? 3 : 0);
    s += b.ex.type === 'hold' ? b.amount * 1.15 : b.amount * b.ex.secPerRep;
    if (i < blocks.length - 1) s += p.rest;
  });
  return s;
}

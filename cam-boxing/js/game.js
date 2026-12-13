// Match rules: rounds, health, damage, block/dodge resolution, KO, and a simple computer opponent.
export const DMG = { jab: 5, hook: 8, uppercut: 11 };
export const IMPACT = 0.14; // seconds from throwing a punch to the glove landing (gives the defender a moment to react)

export class Match {
  constructor({ rounds = 3, roundTime = 60 } = {}) { this.rounds = rounds; this.roundTime = roundTime; this.reset(); }
  reset() {
    this.round = 1; this.wins = [0, 0]; this.state = 'intro'; this.events = []; this.stats = [0, 1].map(() => ({ thrown: 0, landed: 0, blocked: 0, dodged: 0, dmg: 0 }));
    this.newRound();
  }
  newRound() { this.health = [100, 100]; this.time = this.roundTime; this.pending = []; this.combo = [{ n: 0, t: -9 }, { n: 0, t: -9 }]; this.lastWinner = null; }
  get needed() { return Math.floor(this.rounds / 2) + 1; }
  start() { this.state = 'fight'; }
  punch(p, type, power = 1, t = 0) {
    if (this.state !== 'fight') return false;
    this.pending.push({ p, type, power: Math.min(1.3, Math.max(0.7, power)), at: t + IMPACT }); this.stats[p].thrown++; return true;
  }
  incoming(p, t) { return this.pending.some(x => x.p !== p && x.at > t); } // is a punch flying toward player p?
  // def: [{ block, dodgeActive }, { … }]
  step(dt, t, def) {
    if (this.state !== 'fight') return;
    this.time = Math.max(0, this.time - dt);
    const due = this.pending.filter(x => x.at <= t); this.pending = this.pending.filter(x => x.at > t);
    for (const h of due) {
      const d = 1 - h.p, D = def[d] || {};
      if (D.dodgeActive) { this.stats[d].dodged++; this.combo[h.p].n = 0; this.events.push({ kind: 'dodge', p: h.p, type: h.type }); continue; }
      let dmg = DMG[h.type] * h.power;
      if (D.block) { dmg *= h.type === 'uppercut' ? 0.3 : 0.15; this.stats[d].blocked++; this.combo[h.p].n = 0; this.events.push({ kind: 'block', p: h.p, type: h.type, dmg }); }
      else {
        const c = this.combo[h.p]; c.n = t - c.t < 1.3 ? c.n + 1 : 1; c.t = t;
        dmg += Math.min(4, c.n - 1); this.stats[h.p].landed++;
        this.events.push({ kind: 'hit', p: h.p, type: h.type, dmg, combo: c.n });
      }
      dmg = Math.round(dmg * 10) / 10; this.health[d] = Math.max(0, this.health[d] - dmg); this.stats[h.p].dmg += dmg;
      if (this.health[d] <= 0) { this.endRound(h.p, 'ko'); return; }
    }
    if (this.time <= 0) {
      const [a, b] = this.health; this.endRound(Math.abs(a - b) < 1 ? null : a > b ? 0 : 1, 'time');
    }
  }
  endRound(winner, how) {
    this.pending = []; this.lastWinner = winner;
    if (winner != null) this.wins[winner]++;
    const over = this.wins.some(w => w >= this.needed) || this.round >= this.rounds;
    this.state = over ? 'matchOver' : 'roundEnd';
    this.events.push({ kind: how === 'ko' ? 'ko' : 'time', winner });
    if (over) this.events.push({ kind: 'matchOver', winner: this.matchWinner });
  }
  get matchWinner() { const [a, b] = this.wins; return a === b ? null : a > b ? 0 : 1; }
  nextRound() { if (this.state !== 'roundEnd') return; this.round++; this.newRound(); this.state = 'intro'; }
}

// Computer opponent
export const AI_LEVELS = { easy: { rate: [1.2, 2.4], defend: 0.2, combo: 0.15 }, normal: { rate: [0.7, 1.6], defend: 0.38, combo: 0.3 }, hard: { rate: [0.45, 1.0], defend: 0.55, combo: 0.45 } };
export class Bot {
  constructor(level = 'normal') { this.L = AI_LEVELS[level] || AI_LEVELS.normal; this.reset(); }
  reset() { this.next = 1.2; this.block = false; this.blockUntil = 0; this.dodgeT = -9; this.dodge = 0; this.queue = []; this.reacted = new Set(); }
  update(dt, t, match, me) {
    const out = { punches: [], block: false, dodge: 0, dodgeActive: false };
    if (match.state !== 'fight') { this.block = false; return out; }
    // defend against incoming punches (once per punch)
    for (const x of match.pending) if (x.p !== me && !this.reacted.has(x)) {
      this.reacted.add(x);
      if (Math.random() < this.L.defend) { if (Math.random() < 0.6) { this.blockUntil = t + 0.7; } else { this.dodgeT = t; this.dodge = Math.random() < 0.5 ? -1 : 1; } }
    }
    this.block = t < this.blockUntil;
    if (t - this.dodgeT > 0.6) this.dodge = 0;
    // attack
    this.next -= dt;
    if (this.next <= 0 && !this.block) {
      const r = Math.random(), type = r < 0.55 ? 'jab' : r < 0.82 ? 'hook' : 'uppercut';
      this.queue.push({ type, arm: Math.random() < 0.5 ? 'L' : 'R', at: t });
      if (Math.random() < this.L.combo) this.queue.push({ type: 'jab', arm: 'L', at: t + 0.28 }, { type: Math.random() < 0.5 ? 'hook' : 'jab', arm: 'R', at: t + 0.56 });
      const [a, b] = this.L.rate; this.next = a + Math.random() * (b - a);
    }
    out.punches = this.queue.filter(q => q.at <= t).map(q => ({ ...q, power: 0.9 + Math.random() * 0.25 })); this.queue = this.queue.filter(q => q.at > t);
    out.block = this.block; out.dodge = this.dodge; out.dodgeActive = this.dodge !== 0;
    return out;
  }
}

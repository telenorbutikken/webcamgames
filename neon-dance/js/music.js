// Egengenerert musikk med Web Audio API – ingen lisensproblemer.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export const SONGS = [
  {
    id: 'neonfest', name: 'Neonfest', bpm: 100, difficulty: 1, diffName: 'Lett', beatsPerMove: 4, totalBeats: 152,
    tol: 22, color: '#21f3ff',
    desc: 'Rolig synthpop – perfekt for å komme i gang',
    // A-moll: Am F C G
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    bassRoots: [45, 41, 48, 43],
    drums: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: '..x...x...x...x.', clap: '................', open: '................' },
    bass: 'x..x..x.x..x..x.', bassWave: 'triangle',
    arp: 'x.x.x.x.x.x.x.x.', arpWave: 'triangle', arpOct: 12, pad: true, lead: 'square',
    melody: [76, null, 72, null, 74, null, 76, 79, null, 76, null, 74, 72, null, null, null],
  },
  {
    id: 'diskofeber', name: 'Diskofeber', bpm: 118, difficulty: 2, diffName: 'Middels', beatsPerMove: 4, totalBeats: 184,
    tol: 20, color: '#ff3df2',
    desc: 'Funky disko med oktavbass og hi-hat',
    // D-moll disko: Dm7 G7 Cmaj7 Am7
    chords: [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]],
    bassRoots: [38, 43, 36, 45],
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', clap: '................', open: '..x...x...x...x.' },
    bass: 'xoxoxoxoxoxoxoxo', bassWave: 'sawtooth',
    arp: '..x...x...x...x.', arpWave: 'sawtooth', arpOct: 0, stab: true, lead: 'sawtooth',
    melody: [74, null, 77, 74, null, 72, 74, null, 81, null, 79, 77, null, 74, null, null],
  },
  {
    id: 'turbonatt', name: 'Turbonatt', bpm: 128, difficulty: 3, diffName: 'Vanskelig', beatsPerMove: 2, totalBeats: 200,
    tol: 20, color: '#ffe94a',
    desc: 'Rask elektro – raske skifter og beinbevegelser',
    // E-moll: Em C G D
    chords: [[64, 67, 71], [60, 64, 67], [55, 59, 62], [62, 66, 69]],
    bassRoots: [40, 36, 43, 38],
    drums: { kick: 'x...x...x...x...', snare: '................', hat: 'xxxxxxxxxxxxxxxx', clap: '....x.......x...', open: '..x...x...x...x.' },
    bass: '.xxx.xxx.xxx.xxx', bassWave: 'sawtooth',
    arp: 'xxxxxxxxxxxxxxxx', arpWave: 'square', arpOct: 12, pad: true, lead: 'square',
    melody: [79, null, 78, 76, null, 74, 76, null, 71, null, 74, 76, 78, null, 76, null],
  },
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      // støybuffer
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // ekko for lead
      this.delay = this.ctx.createDelay(1);
      this.delayFb = this.ctx.createGain(); this.delayFb.gain.value = 0.3;
      this.delayOut = this.ctx.createGain(); this.delayOut.gain.value = 0.35;
      this.delay.connect(this.delayFb).connect(this.delay);
      this.delay.connect(this.delayOut).connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
}

// ---------- instrumenter ----------
function env(g, t, a, peak, dec, sus = 0.0001) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + dec);
}
function kick(E, t, out) {
  const c = E.ctx, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  env(g, t, 0.002, 1.0, 0.35);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.4);
}
function noiseHit(E, t, out, { type = 'highpass', freq = 7000, dur = 0.05, vol = 0.3, q = 0.7 }) {
  const c = E.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = E.noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  env(g, t, 0.001, vol, dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
function snare(E, t, out) {
  noiseHit(E, t, out, { type: 'bandpass', freq: 1800, dur: 0.18, vol: 0.5, q: 0.6 });
  const c = E.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  env(g, t, 0.001, 0.35, 0.1); o.connect(g).connect(out); o.start(t); o.stop(t + 0.2);
}
function clap(E, t, out) {
  for (let i = 0; i < 3; i++) noiseHit(E, t + i * 0.012, out, { type: 'bandpass', freq: 1400, dur: 0.12, vol: 0.35, q: 1.2 });
}
function tone(E, t, out, { freq, wave = 'sawtooth', dur = 0.2, vol = 0.2, cutoff = 2000, res = 4, attack = 0.005, detune = 0, sendDelay = false, filterEnv = true }) {
  const c = E.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = wave; o.frequency.value = freq; o.detune.value = detune;
  f.type = 'lowpass'; f.Q.value = res;
  if (filterEnv) { f.frequency.setValueAtTime(cutoff * 2.5, t); f.frequency.exponentialRampToValueAtTime(cutoff * 0.5, t + dur); }
  else f.frequency.value = cutoff;
  env(g, t, attack, vol, dur);
  o.connect(f).connect(g).connect(out);
  if (sendDelay) g.connect(E.delay);
  o.start(t); o.stop(t + attack + dur + 0.1);
}

// ---------- sekvenser ----------
export class SynthSong {
  constructor(engine, song) {
    this.E = engine; this.song = song;
    this.beatDur = 60 / song.bpm;
    this.out = engine.ctx.createGain(); this.out.gain.value = 0.9; this.out.connect(engine.master);
    this.nextStep = 0; this.timer = null; this.silent = () => false; this.totalBeats = song.totalBeats;
  }
  // silentFn(beat) => true hvis musikken skal være stille (frys)
  start(t0, totalBeats, silentFn, introBeats = 8) {
    this.t0 = t0; this.totalBeats = totalBeats; this.silent = silentFn || (() => false); this.introBeats = introBeats;
    this.nextStep = 0;
    this.E.delay.delayTime.value = this.beatDur * 0.75;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }
  stop() {
    clearInterval(this.timer); this.timer = null;
    const g = this.out.gain, t = this.E.now;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.15);
    setTimeout(() => this.out.disconnect(), 400);
  }
  tick() {
    if (!this.timer) return;
    const E = this.E, ctx = E.ctx;
    if (ctx.state !== 'running') return;
    const stepDur = this.beatDur / 4;
    const horizon = ctx.currentTime + 0.15;
    while (this.t0 + this.nextStep * stepDur < horizon) {
      const step = this.nextStep++;
      const t = this.t0 + step * stepDur;
      if (t < ctx.currentTime - 0.05) continue; // hopp over gamle steg (f.eks. etter pause)
      this.playStep(step, t);
    }
  }
  playStep(step, t) {
    const S = this.song, out = this.out, E = this.E;
    const beat = step / 4;
    const totalSteps = this.totalBeats * 4;
    if (step === totalSteps) { // avslutningsakkord
      kick(E, t, out); noiseHit(E, t, out, { freq: 5000, dur: 1.2, vol: 0.25 });
      const ch = S.chords[0];
      for (const n of ch) tone(E, t, out, { freq: mtof(n), wave: 'sawtooth', dur: 2.2, vol: 0.06, cutoff: 1500, attack: 0.01 });
      tone(E, t, out, { freq: mtof(S.bassRoots[0]), wave: S.bassWave, dur: 2, vol: 0.3, cutoff: 500 });
      return;
    }
    if (step > totalSteps) return;
    if (this.silent(beat)) return;

    const i = step % 16;
    const bar = Math.floor(step / 16);
    const chordIdx = bar % 4;
    const intro = beat < this.introBeats;
    const d = S.drums;
    const nextSilent = this.silent(beat + 0.25) && !this.silent(beat);

    if (d.kick[i] === 'x') kick(E, t, out);
    if (intro) {
      if (i % 4 === 2) noiseHit(E, t, out, { freq: 8000, dur: 0.04, vol: 0.18 });
      if (step >= (this.introBeats - 1) * 4 && i % 2 === 0) snare(E, t, out); // fill før start
      if (i === 0) for (const n of S.chords[chordIdx]) tone(E, t, out, { freq: mtof(n), wave: 'triangle', dur: this.beatDur * 3.5, vol: 0.05, cutoff: 1200, attack: 0.2, filterEnv: false });
      return;
    }
    if (d.snare[i] === 'x') snare(E, t, out);
    if (d.clap[i] === 'x') clap(E, t, out);
    if (d.hat[i] === 'x') noiseHit(E, t, out, { freq: 8500, dur: 0.03, vol: i % 4 === 0 ? 0.16 : 0.1 });
    if (d.open[i] === 'x') noiseHit(E, t, out, { freq: 7000, dur: 0.16, vol: 0.13 });
    if (i === 0 && bar % 8 === 0) noiseHit(E, t, out, { freq: 4500, dur: 1.0, vol: 0.18 }); // crash
    if (nextSilent) noiseHit(E, t, out, { freq: 3000, dur: 0.4, vol: 0.25 });

    // bass
    const root = S.bassRoots[chordIdx];
    const bc = S.bass[i];
    if (bc === 'x' || bc === 'o') {
      const n = bc === 'o' ? root + 12 : root;
      tone(E, t, out, { freq: mtof(n), wave: S.bassWave, dur: this.beatDur * 0.4, vol: 0.28, cutoff: 420, res: 6 });
    }
    // pad / stab
    const chord = S.chords[chordIdx];
    if (S.pad && i === 0) {
      for (const n of chord) for (const dt of [-8, 8])
        tone(E, t, out, { freq: mtof(n), wave: 'sawtooth', dur: this.beatDur * 4, vol: 0.025, cutoff: 1400, attack: 0.15, detune: dt, filterEnv: false });
    }
    if (S.stab && (i === 2 || i === 6 || i === 10 || i === 14)) {
      for (const n of chord) tone(E, t, out, { freq: mtof(n), wave: 'square', dur: 0.12, vol: 0.035, cutoff: 2500 });
    }
    // arpeggio
    if (S.arp[i] === 'x' && !S.stab) {
      const n = chord[(step >> (S.arp === 'xxxxxxxxxxxxxxxx' ? 0 : 1)) % chord.length] + S.arpOct;
      tone(E, t, out, { freq: mtof(n), wave: S.arpWave, dur: 0.12, vol: 0.05, cutoff: 3000, sendDelay: true });
    }
    // melodi annenhver 4-takters periode
    if (Math.floor(bar / 4) % 2 === 1 && i % 1 === 0) {
      const mi = (bar % 2) * 8 + Math.floor(i / 2);
      if (i % 2 === 0 && S.melody[mi] != null) {
        tone(E, t, out, { freq: mtof(S.melody[mi]), wave: S.lead, dur: this.beatDur * 0.45, vol: 0.06, cutoff: 3500, sendDelay: true });
      }
    }
  }
}

// ---------- egen lydfil ----------
export class FileSong {
  constructor(engine, buffer, bpm, offset = 0) {
    this.E = engine; this.buffer = buffer; this.bpm = bpm; this.beatDur = 60 / bpm; this.offset = offset;
    this.out = engine.ctx.createGain(); this.out.connect(engine.master);
  }
  start(t0, totalBeats, silentFn, introBeats, freezes = []) {
    // t0 er tidspunktet for slag 0. Lydfilens første slag ligger på 'offset' sekunder.
    this.t0 = t0;
    this.src = this.E.ctx.createBufferSource();
    this.src.buffer = this.buffer;
    this.src.connect(this.out);
    const startAt = t0 - this.offset;
    const now = this.E.now;
    if (startAt >= now) this.src.start(startAt);
    else this.src.start(now, now - startAt);
    const g = this.out.gain;
    g.setValueAtTime(1, now);
    for (const f of freezes) { // demp musikken under frys
      const a = t0 + f.start * this.beatDur, b = t0 + (f.start + f.beats) * this.beatDur;
      g.setValueAtTime(1, a - 0.05); g.linearRampToValueAtTime(0.0001, a);
      g.setValueAtTime(0.0001, b - 0.05); g.linearRampToValueAtTime(1, b);
    }
  }
  stop() {
    try { const t = this.E.now; this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(this.out.gain.value, t); this.out.gain.linearRampToValueAtTime(0, t + 0.2); this.src.stop(t + 0.25); } catch (e) { }
  }
}

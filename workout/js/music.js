// Egengenerert treningsmusikk og lydeffekter med Web Audio API.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export const TRACKS = [
  { id: 'pulslooft', name: 'Pulse Lift', style: 'House', bpm: 126,
    chords: [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]], roots: [45, 41, 43, 40],
    drums: { kick: 'x...x...x...x...', snare: '................', clap: '....x.......x...', hat: '..x...x...x...x.', closed: 'x.x.x.x.x.x.x.x.' },
    bass: 'oxo.oxo.oxo.oxo.', bassWave: 'sawtooth', stab: '..x...x...x..x..', arp: null, pad: true, lead: 'square',
    melody: [76, null, 74, 72, null, 72, 74, null, 76, null, 79, 76, null, 74, 72, null] },
  { id: 'neonlop', name: 'Neon Run', style: 'Electro', bpm: 140,
    chords: [[64, 67, 71], [60, 64, 67], [62, 66, 69], [59, 62, 66]], roots: [40, 36, 38, 35],
    drums: { kick: 'x...x...x...x..x', snare: '....x.......x...', clap: '................', hat: 'xxxxxxxxxxxxxxxx', closed: '................' },
    bass: '.xxx.xxx.xxx.xxx', bassWave: 'sawtooth', stab: null, arp: 'xxxxxxxxxxxxxxxx', pad: true, lead: 'sawtooth',
    melody: [79, null, 78, 76, null, 74, 76, null, 83, null, 81, 79, null, 78, 76, null] },
  { id: 'gatekraft', name: 'Street Power', style: 'Hip-hop', bpm: 92,
    chords: [[62, 65, 69], [58, 62, 65], [60, 64, 67], [57, 61, 64]], roots: [38, 34, 36, 33],
    drums: { kick: 'x.....x...x..x..', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.xxx.', closed: '................' },
    bass: 'x.....x...x.....', bassWave: 'sine', sub: true, stab: null, arp: null, pad: true, lead: 'triangle', keys: true,
    melody: [74, null, null, 72, 74, null, 77, null, 76, null, null, 74, 72, null, 69, null] },
  { id: 'synthbolge', name: 'Synth Wave', style: 'Synthwave', bpm: 110,
    chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], roots: [45, 41, 36, 43],
    drums: { kick: 'x.......x.......', snare: '....x.......x...', clap: '................', hat: 'x.x.x.x.x.x.x.x.', closed: '................' },
    bass: 'xxxxxxxxxxxxxxxx', bassWave: 'sawtooth', stab: null, arp: 'x.x.x.x.x.x.x.x.', pad: true, lead: 'square', bigSnare: true,
    melody: [76, null, 79, null, 81, null, 79, 76, 74, null, 72, null, 74, null, null, null] },
];

export class AudioEngine {
  constructor() { this.ctx = null; this.musicVol = 0.7; this.duckLevel = 1; this.sfxOn = true; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      const c = this.ctx = new AC({ latencyHint: 'interactive' });
      this.out = c.createDynamicsCompressor(); this.out.threshold.value = -12; this.out.ratio.value = 4;
      this.out.connect(c.destination);
      // musikkbuss: volum -> demping (ducking) -> filter (pause) -> ut
      this.musicFilter = c.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 18000; this.musicFilter.Q.value = 1;
      this.duck = c.createGain(); this.duck.gain.value = 1;
      this.musicGain = c.createGain(); this.musicGain.gain.value = this.musicVol;
      this.musicBus = c.createGain();
      this.musicBus.connect(this.musicGain).connect(this.duck).connect(this.musicFilter).connect(this.out);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(this.out);
      const len = c.sampleRate; this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.delay = c.createDelay(1); const fb = c.createGain(); fb.gain.value = 0.3; const dOut = c.createGain(); dOut.gain.value = 0.3;
      this.delay.connect(fb).connect(this.delay); this.delay.connect(dOut).connect(this.musicBus);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  setMusicVolume(v) { this.musicVol = v; if (this.ctx) this.musicGain.gain.setTargetAtTime(v, this.now, 0.05); }
  setDuck(on) { if (!this.ctx) return; this.duck.gain.setTargetAtTime(on ? 0.3 : 1, this.now, on ? 0.05 : 0.3); }
  setIntensity(work) { if (!this.ctx) return; this.musicFilter.frequency.setTargetAtTime(work ? 18000 : 900, this.now, 0.4); }
}

// ---------- instrumenter ----------
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function kick(E, t, out, big) {
  const c = E.ctx, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(big ? 140 : 165, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.13);
  env(g, t, 0.002, 1, big ? 0.6 : 0.35); o.connect(g).connect(out); o.start(t); o.stop(t + 0.7);
}
function noiseHit(E, t, out, { type = 'highpass', freq = 7000, dur = 0.05, vol = 0.3, q = 0.7 }) {
  const c = E.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = E.noise; f.type = type; f.frequency.value = freq; f.Q.value = q; env(g, t, 0.001, vol, dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}
function snare(E, t, out, big) {
  noiseHit(E, t, out, { type: 'bandpass', freq: 1800, dur: big ? 0.35 : 0.18, vol: 0.5, q: 0.6 });
  const c = E.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  env(g, t, 0.001, 0.35, 0.1); o.connect(g).connect(out); o.start(t); o.stop(t + 0.2);
}
function clap(E, t, out) { for (let i = 0; i < 3; i++) noiseHit(E, t + i * 0.012, out, { type: 'bandpass', freq: 1400, dur: 0.12, vol: 0.35, q: 1.2 }); }
function tone(E, t, out, { freq, wave = 'sawtooth', dur = 0.2, vol = 0.2, cutoff = 2000, res = 4, attack = 0.005, detune = 0, delay = false, fenv = true }) {
  const c = E.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = wave; o.frequency.value = freq; o.detune.value = detune; f.type = 'lowpass'; f.Q.value = res;
  if (fenv) { f.frequency.setValueAtTime(cutoff * 2.5, t); f.frequency.exponentialRampToValueAtTime(cutoff * 0.5, t + dur); } else f.frequency.value = cutoff;
  env(g, t, attack, vol, dur); o.connect(f).connect(g).connect(out); if (delay) g.connect(E.delay);
  o.start(t); o.stop(t + attack + dur + 0.1);
}

export class SynthLoop {
  constructor(E, track) { this.E = E; this.T = track; this.beatDur = 60 / track.bpm; this.out = E.ctx.createGain(); this.out.connect(E.musicBus); }
  start() {
    this.t0 = this.E.now + 0.1; this.step = 0; this.E.delay.delayTime.value = this.beatDur * 0.75;
    this.timer = setInterval(() => this.tick(), 25); this.tick();
  }
  stop() {
    clearInterval(this.timer); this.timer = null;
    const g = this.out.gain, t = this.E.now; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.3);
    setTimeout(() => this.out.disconnect(), 600);
  }
  tick() {
    if (!this.timer || this.E.ctx.state !== 'running') return;
    const sd = this.beatDur / 4, now = this.E.now, horizon = now + 0.15;
    if (this.t0 + this.step * sd < now - 0.2) this.step = Math.ceil((now - this.t0) / sd); // etter pause
    while (this.t0 + this.step * sd < horizon) { const s = this.step++; this.play(s, this.t0 + s * sd); }
  }
  play(step, t) {
    const T = this.T, E = this.E, out = this.out, i = step % 16, bar = Math.floor(step / 16);
    const ci = bar % 4, chord = T.chords[ci], root = T.roots[ci], d = T.drums;
    const section = Math.floor(bar / 8) % 4;      // 0 intro/lett, 1 full, 2 full+melodi, 3 full+melodi
    const breakBar = bar % 16 === 15;
    if (breakBar) {
      if (i === 0) noiseHit(E, t, out, { type: 'bandpass', freq: 3000, dur: this.beatDur * 3.8, vol: 0.12, q: 0.5 });
      if (i >= 8 && i % 2 === 0) snare(E, t, out);
      if (i === 0) for (const n of chord) tone(E, t, out, { freq: mtof(n), wave: 'sawtooth', dur: this.beatDur * 4, vol: 0.03, cutoff: 1500, attack: 0.3, fenv: false });
      return;
    }
    if (d.kick[i] === 'x') kick(E, t, out, T.sub);
    if (d.snare[i] === 'x' && (section > 0 || bar > 1)) snare(E, t, out, T.bigSnare);
    if (d.clap[i] === 'x' && (section > 0 || bar > 1)) clap(E, t, out);
    if (d.hat[i] === 'x') noiseHit(E, t, out, { freq: d.closed[i] === 'x' ? 9000 : 7000, dur: d.closed[i] === 'x' ? 0.03 : 0.14, vol: 0.11 });
    else if (d.closed[i] === 'x') noiseHit(E, t, out, { freq: 9000, dur: 0.03, vol: 0.08 });
    if (i === 0 && bar % 8 === 0) noiseHit(E, t, out, { freq: 4500, dur: 1.0, vol: 0.16 });
    const bc = T.bass[i];
    if (bc === 'x' || bc === 'o') {
      const n = bc === 'o' ? root : (T.bass === 'oxo.oxo.oxo.oxo.' ? root + 12 : root);
      tone(E, t, out, { freq: mtof(n), wave: T.bassWave, dur: T.sub ? this.beatDur * 1.4 : this.beatDur * 0.35, vol: T.sub ? 0.4 : 0.26, cutoff: T.sub ? 300 : 450, res: 5 });
    }
    if (T.pad && i === 0 && section !== 0) for (const n of chord) for (const dt of [-9, 9])
      tone(E, t, out, { freq: mtof(n), wave: 'sawtooth', dur: this.beatDur * 4, vol: 0.022, cutoff: 1300, attack: 0.2, detune: dt, fenv: false });
    if (T.keys && (i === 0 || i === 7 || i === 10)) for (const n of chord) tone(E, t, out, { freq: mtof(n + 12), wave: 'triangle', dur: 0.35, vol: 0.045, cutoff: 2500 });
    if (T.stab && T.stab[i] === 'x') for (const n of chord) tone(E, t, out, { freq: mtof(n + 12), wave: 'square', dur: 0.1, vol: 0.03, cutoff: 2600 });
    if (T.arp && T.arp[i] === 'x' && section > 0) {
      const n = chord[(T.arp === 'xxxxxxxxxxxxxxxx' ? step : step >> 1) % chord.length] + 12;
      tone(E, t, out, { freq: mtof(n), wave: 'square', dur: 0.1, vol: 0.04, cutoff: 3000, delay: true });
    }
    if (section >= 2 && i % 2 === 0) {
      const m = T.melody[(bar % 2) * 8 + i / 2];
      if (m != null) tone(E, t, out, { freq: mtof(m), wave: T.lead, dur: this.beatDur * 0.45, vol: 0.05, cutoff: 3500, delay: true });
    }
  }
}

export class FileLoop {
  constructor(E, buffer) { this.E = E; this.buffer = buffer; this.out = E.ctx.createGain(); this.out.connect(E.musicBus); }
  start() { this.src = this.E.ctx.createBufferSource(); this.src.buffer = this.buffer; this.src.loop = true; this.src.connect(this.out); this.src.start(); }
  stop() { try { const t = this.E.now; this.out.gain.setValueAtTime(this.out.gain.value, t); this.out.gain.linearRampToValueAtTime(0, t + 0.3); this.src.stop(t + 0.35); } catch (e) { } }
}

// ---------- lydeffekter ----------
export const SFX = {
  rep(E, frac = 0) {
    if (!E.ctx || !E.sfxOn) return; const t = E.now, base = 72 + Math.round(frac * 12);
    tone(E, t, E.sfx, { freq: mtof(base), wave: 'square', dur: 0.08, vol: 0.12, cutoff: 4000 });
    tone(E, t + 0.06, E.sfx, { freq: mtof(base + 7), wave: 'square', dur: 0.12, vol: 0.1, cutoff: 4000 });
  },
  partial(E) { if (!E.ctx || !E.sfxOn) return; tone(E, E.now, E.sfx, { freq: mtof(45), wave: 'triangle', dur: 0.2, vol: 0.25, cutoff: 600 }); },
  beep(E, high) { if (!E.ctx || !E.sfxOn) return; tone(E, E.now, E.sfx, { freq: high ? 1320 : 880, wave: 'sine', dur: high ? 0.45 : 0.15, vol: 0.25, cutoff: 6000, fenv: false }); },
  done(E) {
    if (!E.ctx || !E.sfxOn) return; const t = E.now;
    [72, 76, 79, 84].forEach((n, k) => tone(E, t + k * 0.09, E.sfx, { freq: mtof(n), wave: 'square', dur: k === 3 ? 0.6 : 0.12, vol: 0.12, cutoff: 5000 }));
    noiseHit(E, t + 0.27, E.sfx, { freq: 5000, dur: 0.8, vol: 0.15 });
  },
  whistle(E) {
    if (!E.ctx || !E.sfxOn) return; const c = E.ctx, t = E.now, o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain();
    o.frequency.value = 2400; lfo.frequency.value = 28; lg.gain.value = 120; lfo.connect(lg).connect(o.frequency);
    env(g, t, 0.01, 0.12, 0.5); o.connect(g).connect(E.sfx); o.start(t); lfo.start(t); o.stop(t + 0.6); lfo.stop(t + 0.6);
  },
  finish(E) {
    if (!E.ctx || !E.sfxOn) return; const t = E.now;
    [60, 64, 67, 72, 67, 72, 76, 79].forEach((n, k) => tone(E, t + k * 0.12, E.sfx, { freq: mtof(n + 12), wave: 'sawtooth', dur: k === 7 ? 1.0 : 0.14, vol: 0.09, cutoff: 3500 }));
  },
};

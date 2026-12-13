// Arena sounds (crowd, bell, punches) and sound effects, generated with the Web Audio API.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export class Sound {
  constructor() { this.ctx = null; this.musicOn = true; this.sfxOn = true; this.musicVol = 0.5; this.timer = null; }
  ensure() {
    if (!this.ctx) {
      const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.out = c.createDynamicsCompressor(); this.out.connect(c.destination);
      this.music = c.createGain(); this.music.gain.value = this.musicOn ? this.musicVol : 0; this.music.connect(this.out);
      this.fx = c.createGain(); this.fx.gain.value = 0.7; this.fx.connect(this.out);
      const len = c.sampleRate * 0.5; this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  get now() { return this.ctx.currentTime; }
  setMusic(on, vol = this.musicVol) { this.musicOn = on; this.musicVol = vol; if (this.ctx) this.music.gain.setTargetAtTime(on ? vol : 0, this.now, 0.1); }
  note(dest, t, { f, type = 'triangle', dur = 0.2, vol = 0.2, attack = 0.005, glide = 0, cutoff = 6000 }) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + dur);
    fl.type = 'lowpass'; fl.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    o.connect(fl).connect(g).connect(dest); o.start(t); o.stop(t + attack + dur + 0.05);
  }
  hit(dest, t, { freq = 6000, dur = 0.05, vol = 0.15, type = 'highpass' }) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest); s.start(t); s.stop(t + dur + 0.02);
  }


  // ---- crowd ambience: looping filtered noise with slow swells ----
  startCrowd() {
    this.ensure(); if (this.crowd) return;
    const c = this.ctx, len = c.sampleRate * 2, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let b = 0; for (let i = 0; i < len; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6 + (Math.random() * 2 - 1) * 0.05; } }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    const g = this.crowdGain = c.createGain(); g.gain.value = 0.0001;
    src.connect(bp).connect(g).connect(this.music); src.start();
    this.crowd = src; this.crowdBase = 0.25; g.gain.setTargetAtTime(this.crowdBase, this.now, 0.8);
  }
  stopCrowd() { if (this.crowd) { try { this.crowd.stop(); } catch (e) { } this.crowd = null; } }
  cheer(amount = 1) { if (!this.crowdGain) return; const t = this.now, g = this.crowdGain.gain; g.cancelScheduledValues(t); g.setTargetAtTime(this.crowdBase * (1 + amount * 2.2), t, 0.08); g.setTargetAtTime(this.crowdBase, t + 0.6 + amount * 0.6, 0.6); }
  fxOk() { return this.ctx && this.sfxOn; }
  bell(times = 1) {
    if (!this.fxOk()) return; const t0 = this.now;
    for (let k = 0; k < times; k++) { const t = t0 + k * 0.45; [1, 2.76, 5.4, 8.9].forEach((m, i) => this.note(this.fx, t, { f: 520 * m, type: 'sine', dur: 1.4 / (i + 1), vol: 0.22 / (i + 1), attack: 0.002 })); }
  }
  punch(strength = 1) { if (!this.fxOk()) return; const t = this.now; this.hit(this.fx, t, { freq: 900, dur: 0.12, vol: 0.45 * strength, type: 'lowpass' }); this.note(this.fx, t, { f: 95, type: 'sine', dur: 0.14, vol: 0.5 * strength, glide: 0.5 }); }
  block() { if (!this.fxOk()) return; const t = this.now; this.hit(this.fx, t, { freq: 2200, dur: 0.07, vol: 0.25, type: 'bandpass' }); this.note(this.fx, t, { f: 180, type: 'triangle', dur: 0.08, vol: 0.2 }); }
  whoosh() { if (!this.fxOk()) return; const c = this.ctx, t = this.now, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2500, t + 0.15);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    s.connect(f).connect(g).connect(this.fx); s.start(t); s.stop(t + 0.25); }
  ko() { if (!this.fxOk()) return; this.punch(1.4); this.cheer(2.5); setTimeout(() => this.bell(3), 400); }
  beep(hi) { if (!this.fxOk()) return; this.note(this.fx, this.now, { f: hi ? 1320 : 660, type: 'sine', dur: 0.15, vol: 0.18 }); }
  click() { if (!this.fxOk()) return; this.note(this.fx, this.now, { f: 900, type: 'sine', dur: 0.05, vol: 0.12 }); }
}

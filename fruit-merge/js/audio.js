// Cheerful background music and sound effects, generated with the Web Audio API.
import { TRACKS, mtof } from './music.js';
export { TRACKS };

export class Sound {
  constructor() { this.ctx = null; this.musicOn = true; this.sfxOn = true; this.musicVol = 0.5; this.timer = null; }
  ensure() {
    if (!this.ctx) {
      const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const master = c.createGain(); master.gain.value = 0.85; master.connect(c.destination);
      this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.knee.value = 8; this.out.ratio.value = 8; this.out.attack.value = 0.003; this.out.release.value = 0.2; this.out.connect(master);
      this.music = c.createGain(); this.music.gain.value = this.musicOn ? this.musicVol * 0.8 : 0; this.music.connect(this.out);
      this.fx = c.createGain(); this.fx.gain.value = 0.7; this.fx.connect(this.out);
      const len = c.sampleRate * 0.5; this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  get now() { return this.ctx.currentTime; }
  setMusic(on, vol = this.musicVol) { this.musicOn = on; this.musicVol = vol; if (this.ctx) this.music.gain.setTargetAtTime(on ? vol * 0.8 : 0, this.now, 0.1); }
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

  // ---- background music: several generated tracks with crossfade ----
  playTrack(id, fade = 1.2) {
    const tr = TRACKS.find(x => x.id === id) || TRACKS[0]; this.ensure();
    if (this.cur && this.cur.tr === tr) return;
    this.fadeOut(this.cur, fade);
    const bus = this.ctx.createGain(), now = this.now; bus.gain.setValueAtTime(0.0001, now); bus.gain.setTargetAtTime(1, now, fade / 4); bus.connect(this.music);
    const sd = 60 / tr.bpm / 4, cur = { tr, bus, t0: now + 0.1, step: 0 };
    cur.timer = setInterval(() => {
      if (this.ctx.state !== 'running') return;
      const n = this.now;
      if (cur.t0 + cur.step * sd < n - 0.2) cur.step = Math.ceil((n - cur.t0) / sd);
      while (cur.t0 + cur.step * sd < n + 0.15) {
        const s = cur.step++; let t = cur.t0 + s * sd; if (tr.swing && s % 2) t += tr.swing * sd;
        try { tr.step(this, bus, s, t); } catch (e) { console.warn(e); }
      }
    }, 25);
    this.cur = cur; this.bpm = tr.bpm; this.musicT0 = cur.t0; this.timer = cur.timer;
  }
  fadeOut(cur, fade) {
    if (!cur) return; cur.bus.gain.cancelScheduledValues(this.now); cur.bus.gain.setTargetAtTime(0.0001, this.now, fade / 5);
    setTimeout(() => { clearInterval(cur.timer); try { cur.bus.disconnect(); } catch (e) { } }, fade * 1000 + 300);
  }
  get trackId() { return this.cur ? this.cur.tr.id : null; }
  startMusic(id = this.lastId || 'classic', fade = 1.2) { this.lastId = id; this.playTrack(id, fade); }
  beatPhase() { return this.cur && this.ctx ? (((this.now - this.musicT0) * this.bpm / 60) % 1 + 1) % 1 : -1; }
  stopMusic(fade = 0.4) { if (!this.ctx) return; this.fadeOut(this.cur, fade); this.cur = null; this.timer = null; }

  // ---- sound effects ----
  drop() { if (!this.ctx || !this.sfxOn) return; const t = this.now; this.note(this.fx, t, { f: 520, type: 'sine', dur: 0.12, vol: 0.25, glide: 0.5 }); }
  bump(strength) { if (!this.ctx || !this.sfxOn) return; this.note(this.fx, this.now, { f: 140, type: 'sine', dur: 0.08, vol: Math.min(0.25, 0.05 + strength * 0.03), glide: 0.6 }); }
  merge(level) {
    if (!this.ctx || !this.sfxOn) return; const t = this.now, base = 60 + level * 2;
    this.note(this.fx, t, { f: mtof(base + 12), type: 'sine', dur: 0.08, vol: 0.25, glide: 1.6 });
    this.note(this.fx, t + 0.05, { f: mtof(base + 19), type: 'triangle', dur: 0.15, vol: 0.18 });
    this.hit(this.fx, t, { freq: 3000, dur: 0.06, vol: 0.12, type: 'bandpass' });
  }
  watermelon() {
    if (!this.ctx || !this.sfxOn) return; const t = this.now;
    [72, 76, 79, 84, 88, 91, 96].forEach((n, k) => this.note(this.fx, t + k * 0.07, { f: mtof(n), type: 'square', dur: k === 6 ? 0.6 : 0.1, vol: 0.08, cutoff: 5000 }));
  }
  warn() { if (!this.ctx || !this.sfxOn) return; this.note(this.fx, this.now, { f: 880, type: 'square', dur: 0.08, vol: 0.06, cutoff: 3000 }); }
  gameOver() {
    if (!this.ctx || !this.sfxOn) return; const t = this.now;
    [72, 67, 64, 60, 55].forEach((n, k) => this.note(this.fx, t + k * 0.16, { f: mtof(n), type: 'triangle', dur: 0.25, vol: 0.2 }));
  }
  click() { if (!this.ctx || !this.sfxOn) return; this.note(this.fx, this.now, { f: 900, type: 'sine', dur: 0.05, vol: 0.12 }); }
}

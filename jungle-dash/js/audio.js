// Adventure jungle music and sound effects, generated with the Web Audio API.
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


  // ---- background music: driving jungle-adventure loop (tribal drums, marimba riff, bass) ----
  startMusic() {
    this.ensure(); this.stopMusic();
    const bpm = 132, sd = 60 / bpm / 4;
    const bass = [45, 45, 41, 43]; // A A F G
    const riff = [
      [69, null, 72, null, 74, 72, 69, null, 76, null, 74, 72, 74, null, 72, null],
      [69, null, 72, null, 74, 72, 69, null, 67, null, 69, null, 72, null, null, null],
      [65, null, 69, null, 72, 69, 65, null, 74, null, 72, 69, 72, null, 69, null],
      [67, null, 71, null, 74, 71, 67, null, 76, 74, 72, 71, 74, null, 76, null],
    ];
    let step = 0, t0 = this.now + 0.1;
    this.timer = setInterval(() => {
      if (this.ctx.state !== 'running') return;
      const now = this.now;
      if (t0 + step * sd < now - 0.2) step = Math.ceil((now - t0) / sd);
      while (t0 + step * sd < now + 0.15) {
        const s = step++, t = t0 + s * sd, i = s % 16, bar = Math.floor(s / 16) % 4, sec = Math.floor(s / 64) % 2, m = this.music;
        if (i % 4 === 0 || i === 10) this.note(m, t, { f: 90, type: 'sine', dur: 0.16, vol: 0.4, glide: 0.45 });       // kick / big drum
        if (i === 4 || i === 12) this.hit(m, t, { freq: 1800, dur: 0.1, vol: 0.14, type: 'bandpass' });                 // snare
        if (i % 2 === 1) this.note(m, t, { f: i % 4 === 3 ? 330 : 260, type: 'sine', dur: 0.06, vol: 0.09, glide: 0.7 }); // bongos
        this.hit(m, t, { freq: 9000, dur: 0.02, vol: i % 4 === 2 ? 0.05 : 0.025 });                                     // shaker
        if (i % 4 === 0 || i === 7 || i === 14) this.note(m, t, { f: mtof(bass[bar]), type: 'sawtooth', dur: 0.16, vol: 0.13, cutoff: 600 });
        const n = riff[bar][i];
        if (n && (sec === 1 || i % 2 === 0)) { this.note(m, t, { f: mtof(n), type: 'triangle', dur: 0.14, vol: 0.12, cutoff: 3500 }); this.note(m, t, { f: mtof(n + 12), type: 'sine', dur: 0.05, vol: 0.04 }); }
      }
    }, 25);
  }
  stopMusic() { clearInterval(this.timer); this.timer = null; }

  // ---- sound effects ----
  fxOk() { return this.ctx && this.sfxOn; }
  coin() { if (!this.fxOk()) return; const t = this.now; this.note(this.fx, t, { f: 1318, type: 'square', dur: 0.05, vol: 0.06, cutoff: 5000 }); this.note(this.fx, t + 0.05, { f: 1975, type: 'square', dur: 0.12, vol: 0.06, cutoff: 5000 }); }
  jump() { if (!this.fxOk()) return; this.note(this.fx, this.now, { f: 300, type: 'triangle', dur: 0.2, vol: 0.2, glide: 2.2 }); }
  slide() { if (!this.fxOk()) return; this.hit(this.fx, this.now, { freq: 1200, dur: 0.35, vol: 0.18, type: 'lowpass' }); }
  lane() { if (!this.fxOk()) return; this.hit(this.fx, this.now, { freq: 3000, dur: 0.08, vol: 0.12, type: 'bandpass' }); }
  crash() { if (!this.fxOk()) return; const t = this.now; this.hit(this.fx, t, { freq: 400, dur: 0.6, vol: 0.5, type: 'lowpass' }); this.note(this.fx, t, { f: 160, type: 'sawtooth', dur: 0.5, vol: 0.25, glide: 0.3, cutoff: 1200 }); }
  speedUp() { if (!this.fxOk()) return; const t = this.now; [0, 4, 7, 12].forEach((d, k) => this.note(this.fx, t + k * 0.07, { f: mtof(72 + d), type: 'triangle', dur: 0.12, vol: 0.1 })); }
  beep(hi) { if (!this.fxOk()) return; this.note(this.fx, this.now, { f: hi ? 1320 : 660, type: 'sine', dur: 0.15, vol: 0.18 }); }
  click() { if (!this.fxOk()) return; this.note(this.fx, this.now, { f: 900, type: 'sine', dur: 0.05, vol: 0.12 }); }
}

// Web Audio sound effects, all synthesised (no audio files): boings, thumps, crowd, horn, chimes.
export class Sfx {
  constructor() { this.ctx = null; this.master = null; this.enabled = true; this.vol = 0.7; this.last = {}; this.amb = null; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.enabled ? this.vol : 0;
      const comp = this.ctx.createDynamicsCompressor(); this.master.connect(comp); comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
      let b0 = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.97 * b0 + 0.03 * w; d[i] = w * 0.6 + b0 * 4; }
      this.noiseBuf = buf;
    } catch (e) { console.warn('Audio unavailable', e); this.ctx = null; }
  }
  setEnabled(v) { this.enabled = v; if (this.master) this.master.gain.setTargetAtTime(v ? this.vol : 0, this.ctx.currentTime, 0.02); }
  ok(name, gap = 0) { if (!this.ctx || !this.enabled) return false; const n = performance.now(); if (gap && this.last[name] && n - this.last[name] < gap) return false; this.last[name] = n; return true; }
  tone({ type = 'sine', f0 = 440, f1 = null, t0 = 0, dur = 0.2, vol = 0.3, attack = 0.005, f2 = null, vib = 0 }) {
    const c = this.ctx, t = c.currentTime + t0, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur * (f2 ? 0.45 : 1));
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * 0.04; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05); return { o, g };
  }
  noise({ t0 = 0, dur = 0.2, vol = 0.3, type = 'lowpass', f = 800, f1 = null, q = 1, attack = 0.004 }) {
    const c = this.ctx, t = c.currentTime + t0, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05); return { s, g, fl };
  }
  // ball hits a body part: head = thump + boing, hand = slap, shoulder = thud
  hit(part, power = 0.5) {
    if (!this.ok('hit' + part, 60)) return; const v = Math.min(1, 0.25 + power);
    if (part === 'head') { this.noise({ dur: 0.12, vol: 0.5 * v, f: 420, f1: 90 }); this.tone({ f0: 150, f1: 55, dur: 0.16, vol: 0.55 * v });
      this.tone({ type: 'triangle', f0: 260, f1: 520, f2: 330, dur: 0.32, vol: 0.28 * v, vib: 14 }); }
    else if (part === 'hand') { this.noise({ dur: 0.09, vol: 0.5 * v, type: 'highpass', f: 1800, f1: 900 }); this.tone({ type: 'square', f0: 520, f1: 260, dur: 0.1, vol: 0.12 * v }); }
    else { this.noise({ dur: 0.14, vol: 0.55 * v, f: 300, f1: 70 }); this.tone({ f0: 110, f1: 50, dur: 0.18, vol: 0.5 * v }); }
  }
  boing(power = 0.5) {
    if (!this.ok('boing', 70)) return; const v = Math.min(1, 0.2 + power * 0.8);
    this.tone({ type: 'triangle', f0: 180, f1: 480, f2: 240, dur: 0.38, vol: 0.32 * v, vib: 18 }); this.tone({ f0: 110, f1: 60, dur: 0.1, vol: 0.3 * v });
  }
  beep(final) { if (!this.ok('beep')) return; this.tone({ type: 'square', f0: final ? 990 : 520, dur: final ? 0.5 : 0.16, vol: 0.22 }); }
  whistle() {
    if (!this.ok('whistle')) return; const c = this.ctx;
    const a = this.tone({ type: 'sine', f0: 2650, dur: 0.55, vol: 0.2, vib: 38 }), b = this.tone({ type: 'sine', f0: 2900, dur: 0.55, vol: 0.12, vib: 31 });
    return [a, b];
  }
  horn() {
    if (!this.ok('horn')) return;
    for (const [f, v] of [[196, 0.22], [247, 0.18], [294, 0.16]]) {
      const x = this.tone({ type: 'sawtooth', f0: f, f1: f * 0.97, dur: 1.5, vol: v, attack: 0.04 });
      const y = this.tone({ type: 'square', f0: f * 1.005, f1: f * 0.975, dur: 1.5, vol: v * 0.45, attack: 0.04 });
    }
  }
  cheer(strength = 1) {
    if (!this.ok('cheer')) return; const c = this.ctx, t = c.currentTime, dur = 2.2 + strength;
    const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.setValueAtTime(700, t); bp.frequency.linearRampToValueAtTime(1500, t + 0.7); bp.frequency.linearRampToValueAtTime(900, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * strength, t + 0.35); g.gain.setValueAtTime(0.5 * strength, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    lfo.frequency.value = 7.5; lg.gain.value = 0.18; lfo.connect(lg); lg.connect(g.gain);
    s.connect(bp); bp.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.1); lfo.start(t); lfo.stop(t + dur + 0.1);
    this.noise({ dur: dur * 0.9, vol: 0.18 * strength, type: 'highpass', f: 2400, q: 0.5, attack: 0.5 });
    for (let i = 0; i < 4; i++) this.tone({ type: 'triangle', f0: 600 + Math.random() * 500, f1: 900 + Math.random() * 600, t0: 0.15 + i * 0.28, dur: 0.5, vol: 0.05, vib: 6 });
  }
  aww() { if (!this.ok('aww', 800)) return; this.tone({ type: 'sawtooth', f0: 420, f1: 190, dur: 0.9, vol: 0.07, attack: 0.1, vib: 5 }); this.noise({ dur: 0.9, vol: 0.12, type: 'bandpass', f: 800, f1: 400, q: 0.8, attack: 0.2 }); }
  chime() {
    if (!this.ok('chime')) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { this.tone({ type: 'triangle', f0: f, t0: i * 0.07, dur: 0.55, vol: 0.22 }); this.tone({ type: 'sine', f0: f * 2, t0: i * 0.07, dur: 0.35, vol: 0.06 }); });
  }
  fxEnd() { if (!this.ok('fxend', 300)) return; this.tone({ type: 'triangle', f0: 600, f1: 300, dur: 0.25, vol: 0.14 }); }
  fanfare() { if (!this.ok('fanfare')) return; [392, 392, 392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone({ type: 'square', f0: f, t0: i * 0.14, dur: i === 5 ? 0.8 : 0.16, vol: 0.12 })); }
  startAmbience() {
    if (!this.ctx || this.amb) return; const c = this.ctx, s = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; lp.type = 'lowpass'; lp.frequency.value = 650; g.gain.value = 0.0001; s.connect(lp); lp.connect(g); g.connect(this.master); s.start();
    this.amb = { s, g };
  }
  ambience(level) { if (this.amb) this.amb.g.gain.setTargetAtTime(Math.max(0.0001, level * 0.07), this.ctx.currentTime, 0.4); }
}

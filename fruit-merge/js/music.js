// Generated background music tracks (Web Audio). Each track schedules one 16th-note step at a time.
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const P = (a, s) => a[s % a.length];

// drum helpers (a = Sound instance, m = destination)
const kick = (a, m, t, v = 0.35, f = 120) => a.note(m, t, { f, type: 'sine', dur: 0.14, vol: v, glide: 0.35 });
const snare = (a, m, t, v = 0.12, f = 2000, d = 0.12) => a.hit(m, t, { freq: f, dur: d, vol: v, type: 'bandpass' });
const hat = (a, m, t, v = 0.05, d = 0.03) => a.hit(m, t, { freq: 8000, dur: d, vol: v });
const chord = (a, m, t, ns, o) => ns.forEach(n => a.note(m, t, { ...o, f: mtof(n) }));

export const TRACKS = [
  { id: 'classic', name: 'Fruit Pop', emoji: '🍓', bpm: 112,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4, sec = Math.floor(s / 64) % 2;
      const chords = [[60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74]], bass = [36, 33, 41, 43];
      const mel = [[76, 0, 79, 0, 81, 79, 76, 0, 74, 0, 76, 79, 76, 0, 72, 0], [72, 0, 76, 0, 79, 76, 72, 0, 74, 76, 74, 0, 72, 0, 0, 0],
        [77, 0, 81, 0, 84, 81, 77, 0, 76, 0, 77, 81, 79, 0, 77, 0], [79, 0, 83, 81, 79, 0, 74, 0, 77, 76, 74, 0, 71, 0, 74, 0]];
      if (i % 4 === 0) kick(a, m, t);
      if (i % 8 === 4) snare(a, m, t);
      if (i % 2 === 1) hat(a, m, t);
      if (i % 4 === 0 || i % 4 === 3 && i > 8) a.note(m, t, { f: mtof(bass[bar] + (i === 8 ? 7 : 0)), type: 'triangle', dur: 0.18, vol: 0.28, cutoff: 900 });
      if (i % 4 === 2) chord(a, m, t, chords[bar], { type: 'square', dur: 0.07, vol: 0.025, cutoff: 2500 });
      const mn = mel[bar][i];
      if (mn && (sec === 1 || i % 4 === 0)) { a.note(m, t, { f: mtof(mn), type: 'sine', dur: 0.22, vol: 0.12 }); a.note(m, t, { f: mtof(mn + 12), type: 'sine', dur: 0.06, vol: 0.04 }); }
    } },
  { id: 'lofi', name: 'Chill Lo-Fi', emoji: '☕', bpm: 78, swing: 0.18,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4;
      const ch = [[62, 65, 69, 72, 76], [55, 59, 62, 65, 69], [60, 64, 67, 71, 74], [57, 60, 64, 67, 71]], bass = [38, 31, 36, 33];
      if (i === 0 || i === 10) kick(a, m, t, 0.3, 90);
      if (i === 4 || i === 12) snare(a, m, t, 0.08, 1400, 0.16);
      if (i % 2 === 0) hat(a, m, t, 0.025, 0.04);
      if (Math.random() < 0.25) a.hit(m, t, { freq: 3000, dur: 0.01, vol: 0.015, type: 'highpass' }); // vinyl crackle
      if (i === 0) chord(a, m, t, ch[bar], { type: 'sine', dur: 1.6, vol: 0.035, attack: 0.03, cutoff: 1200 });
      if (i === 7 && bar % 2) chord(a, m, t, ch[bar].slice(2), { type: 'sine', dur: 0.5, vol: 0.025, attack: 0.02, cutoff: 1200 });
      if (i === 0 || i === 6 || i === 11) a.note(m, t, { f: mtof(bass[bar] + (i === 11 ? 7 : 0)), type: 'sine', dur: 0.35, vol: 0.25, cutoff: 500 });
      const mel = [74, 0, 0, 72, 0, 69, 0, 0, 67, 0, 69, 0, 0, 0, 64, 0];
      if (bar >= 2 && mel[i]) a.note(m, t, { f: mtof(mel[i] + (bar === 3 ? -2 : 0)), type: 'triangle', dur: 0.4, vol: 0.05, cutoff: 1800 });
    } },
  { id: 'chip', name: 'Pixel Party', emoji: '👾', bpm: 140,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4, sec = Math.floor(s / 64) % 2;
      const roots = [57, 53, 60, 55], arp = [0, 3, 7, 12, 7, 3], maj = [0, 4, 7, 12, 7, 4], q = bar === 0 ? arp : maj;
      if (i % 4 === 0) a.hit(m, t, { freq: 150, dur: 0.08, vol: 0.3, type: 'lowpass' });
      if (i % 8 === 4) a.hit(m, t, { freq: 1500, dur: 0.07, vol: 0.12, type: 'bandpass' });
      if (i % 2 === 1) hat(a, m, t, 0.03, 0.02);
      a.note(m, t, { f: mtof(roots[bar] + 12 + P(q, s)), type: 'square', dur: 0.05, vol: 0.03, cutoff: 4000 });
      if (i % 2 === 0) a.note(m, t, { f: mtof(roots[bar] - 12 + (i % 4 ? 12 : 0)), type: 'triangle', dur: 0.1, vol: 0.22 });
      const mel = [[81, 0, 84, 0, 88, 0, 86, 84, 0, 81, 0, 0, 79, 0, 81, 0], [77, 0, 81, 0, 84, 0, 81, 0, 79, 0, 77, 0, 76, 0, 0, 0],
        [79, 0, 84, 0, 88, 0, 91, 0, 88, 86, 84, 0, 86, 0, 0, 0], [83, 0, 86, 0, 83, 0, 79, 0, 81, 0, 83, 0, 84, 0, 86, 0]];
      if (sec && mel[bar][i]) a.note(m, t, { f: mtof(mel[bar][i] - 12), type: 'square', dur: 0.1, vol: 0.04, cutoff: 3500 });
    } },
  { id: 'synthwave', name: 'Neon Drive', emoji: '🌆', bpm: 100,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4;
      const roots = [45, 41, 36, 43], ch = [[69, 72, 76], [65, 69, 72], [67, 72, 76], [67, 71, 74]];
      if (i % 4 === 0) kick(a, m, t, 0.35, 100);
      if (i % 8 === 4) { snare(a, m, t, 0.14, 1800, 0.25); a.hit(m, t, { freq: 5000, dur: 0.3, vol: 0.03 }); }
      if (i % 2 === 0) hat(a, m, t, 0.035, 0.05);
      if (i % 2 === 0) a.note(m, t, { f: mtof(roots[bar] - 12 + (i % 4 ? 12 : 0)), type: 'sawtooth', dur: 0.14, vol: 0.12, cutoff: 700 });
      if (i === 0) chord(a, m, t, ch[bar], { type: 'sawtooth', dur: 1.9, vol: 0.02, attack: 0.25, cutoff: 1600 });
      const mel = [76, 0, 0, 0, 79, 0, 76, 0, 74, 0, 0, 0, 72, 0, 74, 0];
      if (Math.floor(s / 64) % 2 && mel[i]) a.note(m, t, { f: mtof(mel[i] + (bar === 1 ? -3 : bar === 2 ? -4 : 0)), type: 'square', dur: 0.35, vol: 0.035, attack: 0.02, cutoff: 2200 });
    } },
  { id: 'tropical', name: 'Island Marimba', emoji: '🏝️', bpm: 104,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4;
      const roots = [53, 48, 50, 55], ch = [[65, 69, 72], [64, 67, 72], [62, 65, 69], [62, 67, 71]];
      const mar = (n, v = 0.1) => { a.note(m, t, { f: mtof(n), type: 'sine', dur: 0.18, vol: v }); a.note(m, t, { f: mtof(n) * 4, type: 'sine', dur: 0.03, vol: v * 0.3 }); };
      if (i === 0 || i === 6 || i === 8 || i === 14) kick(a, m, t, 0.28, 110);
      if (i === 4 || i === 12) a.hit(m, t, { freq: 2500, dur: 0.06, vol: 0.08, type: 'bandpass' });
      a.hit(m, t, { freq: 9000, dur: 0.025, vol: i % 2 ? 0.035 : 0.018 }); // shaker
      if (i === 0 || i === 3 || i === 8 || i === 11) a.note(m, t, { f: mtof(roots[bar] - 12), type: 'sine', dur: 0.25, vol: 0.22, cutoff: 600 });
      if (i % 4 === 2) chord(a, m, t, ch[bar], { type: 'triangle', dur: 0.08, vol: 0.03 });
      const pat = [0, 2, 1, 2, 0, 1, 2, 1];
      if (i % 2 === 0) mar(ch[bar][pat[(i / 2) % 8]] + 12, 0.07);
      const mel = [84, 0, 81, 0, 0, 79, 0, 77, 0, 0, 79, 0, 81, 0, 0, 0];
      if (Math.floor(s / 64) % 2 && mel[i]) mar(mel[i] - (bar === 1 ? 2 : bar === 3 ? -2 : 0), 0.1);
    } },
  { id: 'jazz', name: 'Fruit Jazz Café', emoji: '🎷', bpm: 116, swing: 0.33,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4;
      const ch = [[62, 65, 69, 72], [55, 59, 65, 69], [60, 64, 67, 71], [57, 61, 64, 67]], walk = [[38, 41, 45, 44], [43, 47, 50, 49], [36, 40, 43, 42], [45, 44, 43, 40]];
      if (i % 4 === 0) a.note(m, t, { f: mtof(walk[bar][i / 4]), type: 'triangle', dur: 0.32, vol: 0.28, cutoff: 700 });
      if (i % 4 === 0 || i % 8 === 6) a.hit(m, t, { freq: 7000, dur: 0.12, vol: 0.03 }); // ride
      if (i % 8 === 4) a.hit(m, t, { freq: 6000, dur: 0.02, vol: 0.03 });
      if (i === 0) kick(a, m, t, 0.12, 90);
      if (i === 6 || i === 14 && bar % 2) chord(a, m, t, ch[bar], { type: 'sine', dur: 0.25, vol: 0.035, cutoff: 2500 });
      const mel = [[74, 0, 77, 0, 81, 0, 79, 77, 76, 0, 0, 0, 74, 0, 72, 0], [71, 0, 74, 0, 77, 0, 76, 0, 74, 0, 0, 0, 71, 0, 0, 0],
        [76, 0, 79, 0, 83, 0, 81, 79, 76, 0, 74, 0, 72, 0, 0, 0], [73, 0, 76, 0, 79, 0, 77, 76, 73, 0, 0, 0, 69, 0, 0, 0]];
      const n = mel[bar][i];
      if (Math.floor(s / 64) % 2 && n) a.note(m, t, { f: mtof(n), type: 'triangle', dur: 0.22, vol: 0.07, attack: 0.02, cutoff: 2000 });
    } },
  { id: 'ambient', name: 'Zen Garden', emoji: '🍃', bpm: 66,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4;
      const ch = [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]], pent = [74, 76, 78, 81, 83, 86];
      if (i === 0) { chord(a, m, t, ch[bar], { type: 'sine', dur: 3.4, vol: 0.04, attack: 0.9, cutoff: 900 }); a.note(m, t, { f: mtof(ch[bar][0] - 12), type: 'sine', dur: 3.4, vol: 0.12, attack: 0.6 }); }
      if (i % 3 === 0 && Math.random() < 0.45) { const n = pent[Math.floor(Math.random() * pent.length)]; a.note(m, t, { f: mtof(n), type: 'sine', dur: 1.2, vol: 0.05 }); a.note(m, t, { f: mtof(n) * 2.76, type: 'sine', dur: 0.3, vol: 0.01 }); }
      if (i === 8) a.hit(m, t, { freq: 400, dur: 1.5, vol: 0.012, type: 'lowpass' });
    } },
  { id: 'house', name: 'Dance Floor', emoji: '🪩', bpm: 124,
    step(a, m, s, t) {
      const i = s % 16, bar = Math.floor(s / 16) % 4, sec = Math.floor(s / 64) % 2;
      const roots = [45, 45, 41, 43], ch = [[69, 72, 76], [69, 72, 76], [65, 69, 72], [67, 71, 74]];
      if (i % 4 === 0) kick(a, m, t, 0.38, 130);
      if (i % 8 === 4) { a.hit(m, t, { freq: 1200, dur: 0.1, vol: 0.1, type: 'bandpass' }); a.hit(m, t + 0.012, { freq: 1500, dur: 0.1, vol: 0.06, type: 'bandpass' }); }
      if (i % 4 === 2) hat(a, m, t, 0.07, 0.06); else if (i % 2) hat(a, m, t, 0.02);
      if (i % 4 === 2 || i === 15) a.note(m, t, { f: mtof(roots[bar] - 12), type: 'sawtooth', dur: 0.12, vol: 0.14, cutoff: 500 });
      if (i === 3 || i === 6 || i === 10 || i === 14 && sec) chord(a, m, t, ch[bar], { type: 'square', dur: 0.12, vol: 0.022, cutoff: 1500 + 1000 * sec });
      if (sec && i % 2 === 0) a.note(m, t, { f: mtof(ch[bar][P([0, 1, 2, 1], i / 2)] + 12), type: 'triangle', dur: 0.07, vol: 0.03 });
    } },
];

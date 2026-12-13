// Spoken feedback with the Web Speech API (speechSynthesis), English voice preferred.
export class Voice {
  constructor() {
    this.supported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    this.enabled = true; this.voiceURI = ''; this.volume = 1; this.rate = 1.08;
    this.voices = []; this.queue = []; this.current = null; this.onBusy = () => { };
    if (this.supported) {
      this.load();
      speechSynthesis.addEventListener?.('voiceschanged', () => this.load());
      // Chrome kan "henge" etter lange pauser – hold motoren i gang
      setInterval(() => { if (speechSynthesis.paused) speechSynthesis.resume(); }, 5000);
    }
  }
  load() {
    this.voices = speechSynthesis.getVoices();
    if (this.onVoices) this.onVoices();
  }
  english() {
    const en = this.voices.filter(v => /^en([-_]|$)/i.test(v.lang));
    const rank = v => (/^en[-_]US/i.test(v.lang) ? 0 : /^en[-_]GB/i.test(v.lang) ? 1 : 2) * 10 +
      (/samantha|daniel|google us english|google uk english|alex|karen|moira|serena|ava|zoe/i.test(v.name) ? 0 : 5);
    return en.sort((x, y) => rank(x) - rank(y));
  }
  pick() {
    if (this.voiceURI) { const v = this.voices.find(v => v.voiceURI === this.voiceURI); if (v) return v; }
    return this.english()[0] || null;
  }
  hasEnglish() { return this.english().length > 0; }
  say(text, prio = 2) {
    if (!this.supported || !this.enabled || !text) return;
    if (prio === 0 && (this.current || this.queue.length)) return;
    if (prio === 1) {
      this.queue = this.queue.filter(q => q.prio >= 2);
      if (this.current && this.current.prio <= 1) { this.queue.unshift({ text, prio }); this._cancelCurrent(); return; }
    }
    if (prio >= 2) this.queue = this.queue.filter(q => q.prio !== 0);
    this.queue.push({ text, prio });
    if (!this.current) this._next();
  }
  _cancelCurrent() { this._skip = true; speechSynthesis.cancel(); this.current = null; setTimeout(() => { this._skip = false; this._next(); }, 30); }
  _next() {
    if (this.current || this._skip) return;
    const item = this.queue.shift();
    if (!item) { this.onBusy(false); return; }
    const u = new SpeechSynthesisUtterance(item.text);
    const v = this.pick();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
    u.volume = this.volume; u.rate = this.rate; u.pitch = 1.05;
    this.current = { ...item, u };
    this.onBusy(true);
    const done = () => { if (this.current && this.current.u === u) { this.current = null; this._next(); } };
    u.onend = done; u.onerror = done;
    // sikkerhetsnett hvis 'end' aldri kommer
    setTimeout(done, 1500 + item.text.length * 110);
    speechSynthesis.speak(u);
  }
  stop() { this.queue = []; if (this.supported) speechSynthesis.cancel(); this.current = null; this.onBusy(false); }
}

const pick = a => a[Math.floor(Math.random() * a.length)];
export const PHRASES = {
  cheer: () => pick(['Nice!', 'Strong!', 'Keep it up!', 'You got this!', 'Great form!', 'Good pace!', 'Push it!', 'Awesome!']),
  done: () => pick(['Exercise complete! Great work!', 'Exercise complete! Well done!', 'Done! That was awesome!', 'Exercise complete! Nice job!']),
  half: () => pick(['Halfway there! Nice work!', 'Halfway! Keep going!', 'You are halfway!']),
  rest: () => pick(['Breathe slowly.', 'Shake it out.', 'Grab some water if you need it.', 'Take a deep breath in and out.']),
  noRep: () => 'I am not seeing any reps. Check that your whole body is visible, or press skip.',
};

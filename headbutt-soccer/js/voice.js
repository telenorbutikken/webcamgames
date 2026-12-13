// English-only hype announcer using the Web Speech API (speechSynthesis).
export class Announcer {
  constructor() {
    this.supported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    this.enabled = true; this.voices = []; this.queue = []; this.current = null; this.volume = 1;
    if (this.supported) {
      this.load(); speechSynthesis.addEventListener?.('voiceschanged', () => this.load());
      setInterval(() => { if (speechSynthesis.paused) speechSynthesis.resume(); }, 5000);
    }
  }
  load() { this.voices = speechSynthesis.getVoices(); }
  pick() {
    const en = this.voices.filter(v => /^en([-_]|$)/i.test(v.lang));
    const rank = v => (/^en[-_]US/i.test(v.lang) ? 0 : /^en[-_]GB/i.test(v.lang) ? 1 : 2) * 10 + (/daniel|alex|google us english|google uk english|samantha|fred|aaron/i.test(v.name) ? 0 : 5);
    return en.sort((a, b) => rank(a) - rank(b))[0] || null;
  }
  // prio 0 = filler (dropped if busy), 1 = important (interrupts), 2 = queued
  say(text, prio = 2) {
    if (!this.supported || !this.enabled || !text) return;
    if (prio === 0 && (this.current || this.queue.length)) return;
    if (prio === 1) { this.queue = []; if (this.current) { this.cancelCurrent(); } }
    this.queue.push(text); if (!this.current) this.next();
  }
  cancelCurrent() { this.skip = true; try { speechSynthesis.cancel(); } catch (e) { } this.current = null; setTimeout(() => { this.skip = false; this.next(); }, 40); }
  next() {
    if (this.skip || this.current) return; const text = this.queue.shift(); if (!text) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 1.12; u.pitch = 1.15; u.volume = this.volume;
    const v = this.pick(); if (v) u.voice = v;
    const done = () => { if (this.current === u) { this.current = null; this.next(); } };
    u.onend = done; u.onerror = done; this.current = u;
    try { speechSynthesis.speak(u); } catch (e) { this.current = null; }
    setTimeout(() => { if (this.current === u && !speechSynthesis.speaking) done(); }, 4000);
  }
  stop() { this.queue = []; if (this.supported) { try { speechSynthesis.cancel(); } catch (e) { } } this.current = null; }
  setEnabled(v) { this.enabled = v; if (!v) this.stop(); }
}

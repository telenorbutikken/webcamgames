// Fruit chain and cute, original canvas-drawn fruit graphics.
export const FRUITS = [
  { name: 'Cherry',     r: 14,  color: '#e8213b', light: '#ff7a8a', points: 1 },
  { name: 'Strawberry', r: 19,  color: '#ff3b55', light: '#ff8a98', points: 3 },
  { name: 'Grape',      r: 26,  color: '#8e4fd6', light: '#c39bf2', points: 6 },
  { name: 'Dekopon',    r: 31,  color: '#ff9f1a', light: '#ffd27a', points: 10 },
  { name: 'Persimmon',  r: 38,  color: '#ff6a1a', light: '#ffab6e', points: 15 },
  { name: 'Apple',      r: 47,  color: '#e53935', light: '#ff8a80', points: 21 },
  { name: 'Pear',       r: 55,  color: '#d6df4f', light: '#f4f8a8', points: 28 },
  { name: 'Peach',      r: 64,  color: '#ff9c8f', light: '#ffe0c2', points: 36 },
  { name: 'Pineapple',  r: 74,  color: '#f5c518', light: '#ffe98a', points: 45 },
  { name: 'Melon',      r: 87,  color: '#8fdc5a', light: '#d4f7a8', points: 55 },
  { name: 'Watermelon', r: 102, color: '#2e9e4a', light: '#7fd68f', points: 66 },
];
export const DROPPABLE = 5; // the five smallest fruits can appear in the dropper

const TAU = Math.PI * 2;
function leaf(c, x, y, len, ang, color = '#4caf50') {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.fillStyle = color; c.beginPath(); c.moveTo(0, 0);
  c.quadraticCurveTo(len * 0.5, -len * 0.45, len, 0); c.quadraticCurveTo(len * 0.5, len * 0.45, 0, 0); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.15)'; c.lineWidth = Math.max(1, len * 0.06); c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.85, 0); c.stroke();
  c.restore();
}
function stem(c, x1, y1, x2, y2, w, color = '#7a4a24') {
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2 + w * 2, (y1 + y2) / 2, x2, y2); c.stroke();
}
function face(c, r, mood = 0) {
  const ex = r * 0.3, ey = -r * 0.02, er = Math.max(1.4, r * 0.1);
  c.fillStyle = '#2b1a1a';
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * ex, ey, er * 0.85, er, 0, 0, TAU); c.fill(); }
  c.fillStyle = '#fff';
  for (const s of [-1, 1]) { c.beginPath(); c.arc(s * ex - er * 0.25, ey - er * 0.35, er * 0.35, 0, TAU); c.fill(); }
  c.strokeStyle = '#2b1a1a'; c.lineWidth = Math.max(1.2, r * 0.06); c.lineCap = 'round';
  c.beginPath(); c.arc(0, ey + r * 0.12, r * 0.13, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.fillStyle = 'rgba(255,110,140,.45)';
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * r * 0.52, ey + r * 0.16, r * 0.13, r * 0.08, 0, 0, TAU); c.fill(); }
}
function body(c, r, f, outline = true) {
  const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, f.light); g.addColorStop(0.55, f.color); g.addColorStop(1, shade(f.color, -0.25));
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  if (outline) { c.strokeStyle = shade(f.color, -0.45); c.lineWidth = Math.max(1.5, r * 0.05); c.stroke(); }
}
function shine(c, r) {
  c.fillStyle = 'rgba(255,255,255,.55)';
  c.beginPath(); c.ellipse(-r * 0.42, -r * 0.48, r * 0.22, r * 0.12, -0.6, 0, TAU); c.fill();
}
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
// seeded pseudo random so textures are stable per fruit type
function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// Draw fruit centered at (0,0) with radius r (pixels).
export function paintFruit(c, type, r) {
  const f = FRUITS[type];
  c.save();
  const clipBody = (fn) => { c.save(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.clip(); fn(); c.restore(); };
  switch (type) {
    case 0: // cherry
      body(c, r, f); stem(c, 0, -r * 0.85, r * 0.35, -r * 1.75, Math.max(1.5, r * 0.12)); leaf(c, r * 0.3, -r * 1.6, r * 0.75, -0.3); break;
    case 1: { // strawberry
      body(c, r, f);
      clipBody(() => { const R = rnd(7); c.fillStyle = '#ffe37a'; for (let i = 0; i < 26; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * 0.92; c.beginPath(); c.ellipse(Math.cos(a) * d, Math.sin(a) * d + r * 0.1, r * 0.045, r * 0.07, 0, 0, TAU); c.fill(); } });
      for (let i = 0; i < 5; i++) leaf(c, 0, -r * 0.85, r * 0.55, -Math.PI / 2 + (i - 2) * 0.55, '#3fae4a');
      break; }
    case 2: { // grape
      body(c, r, f);
      clipBody(() => { c.fillStyle = 'rgba(255,255,255,.12)'; const R = rnd(3); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, d = r * 0.62; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.3, 0, TAU); c.fill(); } });
      stem(c, 0, -r * 0.9, r * 0.15, -r * 1.3, Math.max(1.5, r * 0.1)); leaf(c, r * 0.1, -r * 1.15, r * 0.6, -0.5, '#58b85a'); break; }
    case 3: // dekopon (with its signature knob)
      c.fillStyle = f.color; c.beginPath(); c.ellipse(0, -r * 0.9, r * 0.38, r * 0.28, 0, 0, TAU); c.fill();
      body(c, r, f);
      clipBody(() => { const R = rnd(11); c.fillStyle = 'rgba(180,90,0,.18)'; for (let i = 0; i < 60; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.025, 0, TAU); c.fill(); } });
      leaf(c, 0, -r * 1.05, r * 0.6, -0.4, '#43a047'); break;
    case 4: // persimmon
      body(c, r, f);
      c.fillStyle = '#4e8a2e'; for (let i = 0; i < 4; i++) { c.save(); c.translate(0, -r * 0.82); c.rotate(i * Math.PI / 2 + Math.PI / 4); c.beginPath(); c.ellipse(r * 0.2, 0, r * 0.24, r * 0.1, 0, 0, TAU); c.fill(); c.restore(); }
      c.fillStyle = '#5b3a1e'; c.beginPath(); c.arc(0, -r * 0.84, r * 0.07, 0, TAU); c.fill(); break;
    case 5: // apple
      body(c, r, f);
      c.strokeStyle = 'rgba(120,0,0,.35)'; c.lineWidth = r * 0.05; c.beginPath(); c.arc(0, -r * 1.05, r * 0.3, 0.3 * Math.PI, 0.7 * Math.PI); c.stroke();
      stem(c, 0, -r * 0.75, r * 0.12, -r * 1.2, r * 0.08); leaf(c, r * 0.1, -r * 1.05, r * 0.5, -0.35, '#4caf50'); break;
    case 6: { // pear
      body(c, r, f);
      clipBody(() => { const R = rnd(5); c.fillStyle = 'rgba(140,110,30,.3)'; for (let i = 0; i < 30; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.02, 0, TAU); c.fill(); } });
      stem(c, 0, -r * 0.85, -r * 0.08, -r * 1.25, r * 0.07); leaf(c, -r * 0.05, -r * 1.1, r * 0.45, -2.6, '#7cb342'); break; }
    case 7: // peach
      body(c, r, f);
      c.strokeStyle = 'rgba(200,80,80,.35)'; c.lineWidth = r * 0.05; c.beginPath(); c.moveTo(r * 0.1, -r * 0.95); c.quadraticCurveTo(r * 0.45, -r * 0.2, r * 0.15, r * 0.6); c.stroke();
      leaf(c, r * 0.05, -r * 0.92, r * 0.5, -0.6, '#66bb6a'); leaf(c, 0, -r * 0.92, r * 0.42, -2.5, '#43a047'); break;
    case 8: // pineapple
      for (let i = -2; i <= 2; i++) leaf(c, i * r * 0.08, -r * 0.82, r * (0.75 - Math.abs(i) * 0.12), -Math.PI / 2 + i * 0.32, i % 2 ? '#2e7d32' : '#43a047');
      body(c, r, f);
      clipBody(() => { c.strokeStyle = 'rgba(160,100,0,.45)'; c.lineWidth = r * 0.035; for (let k = -6; k <= 6; k++) { c.beginPath(); c.moveTo(k * r * 0.32 - r, -r); c.lineTo(k * r * 0.32 + r, r); c.stroke(); c.beginPath(); c.moveTo(k * r * 0.32 + r, -r); c.lineTo(k * r * 0.32 - r, r); c.stroke(); } });
      break;
    case 9: { // melon
      body(c, r, f);
      clipBody(() => { const R = rnd(13); c.strokeStyle = 'rgba(245,255,230,.7)'; c.lineWidth = Math.max(1, r * 0.025); for (let i = 0; i < 18; i++) { c.beginPath(); let x = (R() - 0.5) * 2 * r, y = (R() - 0.5) * 2 * r; c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (R() - 0.5) * r * 0.7; y += (R() - 0.5) * r * 0.7; c.lineTo(x, y); } c.stroke(); } });
      c.strokeStyle = '#6d8f2e'; c.lineWidth = r * 0.06; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -r * 0.92); c.lineTo(0, -r * 1.12); c.moveTo(-r * 0.12, -r * 1.12); c.lineTo(r * 0.12, -r * 1.12); c.stroke(); break; }
    case 10: // watermelon
      body(c, r, f);
      clipBody(() => { c.fillStyle = '#165c2a'; for (let k = -3; k <= 3; k++) { c.beginPath(); const x0 = k * r * 0.33; c.moveTo(x0, -r); for (let y = -r; y <= r; y += r * 0.2) c.lineTo(x0 + (Math.round((y + r) / (r * 0.2)) % 2 ? r * 0.06 : -r * 0.06), y); for (let y = r; y >= -r; y -= r * 0.2) c.lineTo(x0 + r * 0.1 + (Math.round((y + r) / (r * 0.2)) % 2 ? r * 0.06 : -r * 0.06), y); c.fill(); } });
      c.strokeStyle = shade(f.color, -0.45); c.lineWidth = r * 0.04; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); break;
  }
  shine(c, r);
  face(c, r);
  c.restore();
}

const cache = new Map();
// Cached sprite (canvas) for a fruit at a pixel radius
export function fruitSprite(type, rPx) {
  const key = type + ':' + Math.round(rPx * 2);
  let s = cache.get(key);
  if (!s) {
    const pad = 1.9, size = Math.ceil(rPx * 2 * pad);
    s = document.createElement('canvas'); s.width = s.height = size;
    const c = s.getContext('2d'); c.translate(size / 2, size / 2); paintFruit(c, type, rPx);
    cache.set(key, s);
    if (cache.size > 200) cache.delete(cache.keys().next().value);
  }
  return s;
}
// Draw a fruit at world position; r = world radius, scale = world->pixel scale of the context, k = extra size factor
export function drawFruit(c, type, x, y, r, angle = 0, alpha = 1, scale = 1, k = 1) {
  const s = fruitSprite(type, r * scale);
  const w = s.width / scale * k;
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(angle); c.drawImage(s, -w / 2, -w / 2, w, w); c.restore();
}

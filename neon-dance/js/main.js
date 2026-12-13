import { MOVES, NEUTRAL, lerpPose, poseFromLandmarks, comparePose, drawFigure } from './moves.js';
import { SONGS, AudioEngine, SynthSong, FileSong } from './music.js';
import { PoseTracker, startCamera, cameraErrorInfo } from './pose.js';

const $ = s => document.querySelector(s);
const LS_SET = 'neondans.settings', LS_SCORES = 'neondans.scores';
const RATINGS = {
  perfekt: { label: 'PERFEKT!', cls: 'c-perfekt', color: '#ffe94a' },
  bra: { label: 'BRA!', cls: 'c-bra', color: '#4dff8a' },
  ok: { label: 'OK', cls: 'c-ok', color: '#21f3ff' },
  bom: { label: 'BOM', cls: 'c-bom', color: '#ff4d6d' },
};

// ---------- innstillinger ----------
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const settings = Object.assign({ mode: 'camera', songId: SONGS[0].id, skeleton: true, flash: !reduceMotion, model: 'lite', name: '' },
  safeJSON(localStorage.getItem(LS_SET)) || {});
function safeJSON(s) { try { return JSON.parse(s); } catch (e) { return null; } }
function saveSettings() { try { localStorage.setItem(LS_SET, JSON.stringify(settings)); } catch (e) { } }

// ---------- rekorder ----------
function loadScores() { return safeJSON(localStorage.getItem(LS_SCORES)) || {}; }
function bestFor(id) { const l = loadScores()[id]; return l && l.length ? l[0].score : 0; }
function addScore(id, entry) {
  const all = loadScores();
  const list = (all[id] || []).concat(entry).sort((a, b) => b.score - a.score).slice(0, 10);
  all[id] = list;
  try { localStorage.setItem(LS_SCORES, JSON.stringify(all)); } catch (e) { }
  return list;
}

// ---------- skjermer ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) if (!s.classList.contains('overlay-screen')) s.classList.toggle('active', s.id === id);
}
function overlay(id, on) { $('#' + id).classList.toggle('active', on); }

// ---------- globale objekter ----------
const audio = new AudioEngine();
const tracker = new PoseTracker();
const video = $('#video');
let cameraStream = null;
let fileSong = null; // {buffer, name}

// ---------- meny ----------
function renderSongs() {
  const list = $('#songList');
  list.innerHTML = '';
  const items = SONGS.map(s => ({ id: s.id, name: s.name, meta: `${s.bpm} BPM · ${s.diffName}`, desc: s.desc, stars: '★'.repeat(s.difficulty) + '☆'.repeat(3 - s.difficulty), best: bestFor(s.id) }));
  items.push({ id: 'egen', name: 'Egen musikk', meta: 'Last inn din egen lydfil', desc: 'Velg MP3 og tempo', stars: '🎵', best: 0 });
  for (const it of items) {
    const b = document.createElement('button');
    b.className = 'song' + (settings.songId === it.id ? ' selected' : '');
    b.innerHTML = `<span class="stars">${it.stars}</span><b>${it.name}</b><div class="meta">${it.meta}</div><div class="meta">${it.desc}</div>` +
      (it.best ? `<div class="best">🏆 Rekord: ${it.best.toLocaleString('nb-NO')}</div>` : '');
    b.onclick = () => { settings.songId = it.id; saveSettings(); renderSongs(); };
    list.appendChild(b);
  }
  $('#mp3Box').classList.toggle('hidden', settings.songId !== 'egen');
}
function initMenu() {
  for (const b of document.querySelectorAll('#modeChoices .choice')) {
    b.classList.toggle('selected', b.dataset.mode === settings.mode);
    b.onclick = () => { settings.mode = b.dataset.mode; saveSettings(); initMenu(); };
  }
  $('#optSkeleton').checked = settings.skeleton;
  $('#optFlash').checked = settings.flash;
  $('#optModel').value = settings.model;
  $('#playerName').value = settings.name;
  renderSongs();
}
$('#optSkeleton').onchange = e => { settings.skeleton = e.target.checked; saveSettings(); updateSkelBtn(); };
$('#optFlash').onchange = e => { settings.flash = e.target.checked; saveSettings(); };
$('#optModel').onchange = e => { settings.model = e.target.value; saveSettings(); };
$('#playerName').oninput = e => { settings.name = e.target.value.trim(); saveSettings(); };
$('#showHelp').onclick = () => $('#helpModal').classList.remove('hidden');
$('#showScores').onclick = () => { renderAllScores(); $('#scoresModal').classList.remove('hidden'); };
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('.modal').classList.add('hidden');
$('#clearScores').onclick = () => {
  if (confirm('Vil du slette alle rekorder?')) { localStorage.removeItem(LS_SCORES); renderAllScores(); renderSongs(); }
};
function renderAllScores() {
  const all = loadScores();
  const box = $('#allScores');
  const ids = Object.keys(all);
  if (!ids.length) { box.innerHTML = '<p class="muted">Ingen rekorder ennå – sett i gang og dans!</p>'; return; }
  box.innerHTML = ids.map(id => {
    const name = (SONGS.find(s => s.id === id) || {}).name || id.replace(/^egen:/, '🎵 ');
    return `<h3>${esc(name)}</h3><ol class="score-table">${all[id].map(e => `<li>${esc(e.name)} <small class="muted">(${esc(e.grade)}, ${esc(e.date)})</small><span class="s">${e.score.toLocaleString('nb-NO')}</span></li>`).join('')}</ol>`;
  }).join('');
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// egen lydfil
$('#mp3File').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  $('#mp3Name').textContent = 'Leser inn ' + f.name + ' …';
  try {
    const ctx = audio.ensure();
    const buf = await ctx.decodeAudioData(await f.arrayBuffer());
    fileSong = { buffer: buf, name: f.name.replace(/\.[^.]+$/, '') };
    $('#mp3Name').textContent = `✅ ${f.name} (${Math.floor(buf.duration / 60)}:${String(Math.floor(buf.duration % 60)).padStart(2, '0')})`;
  } catch (err) {
    fileSong = null;
    $('#mp3Name').textContent = '❌ Klarte ikke å lese lydfilen. Prøv en MP3-, M4A- eller WAV-fil.';
  }
};
// tapp takten
let taps = [], tapPreview = null, tapTimer = null;
$('#tapBtn').onclick = () => {
  const ctx = audio.ensure();
  if (fileSong && !tapPreview) {
    tapPreview = ctx.createBufferSource(); tapPreview.buffer = fileSong.buffer; tapPreview.connect(audio.master);
    tapPreview.start(ctx.currentTime, Math.min(30, fileSong.buffer.duration * 0.25));
  }
  const now = performance.now();
  if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
  taps.push(now);
  if (taps.length >= 4) {
    const iv = []; for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
    iv.sort((a, b) => a - b);
    const med = iv[Math.floor(iv.length / 2)];
    $('#mp3Bpm').value = Math.round(60000 / med);
  }
  $('#tapBtn').textContent = `Tapp takten (${taps.length})`;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => { if (tapPreview) { try { tapPreview.stop(); } catch (e) { } tapPreview = null; } taps = []; $('#tapBtn').textContent = 'Tapp takten'; }, 2500);
};

// ---------- koreografi ----------
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function buildTimeline(song) {
  const beatDur = 60 / song.bpm;
  const intro = 8;
  const finaleBeats = 8;
  const freezeBeats = Math.max(4, Math.round(3 / beatDur / 4) * 4);
  const total = song.totalBeats;
  const rand = rng(Math.floor(Math.random() * 1e9));
  const pool = Object.values(MOVES).filter(m => !m.finale && m.level <= song.difficulty);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let bag = [];
  const nextMove = (avoid) => {
    if (!bag.length) bag = shuffle(pool.slice());
    let m = bag.pop();
    if (avoid && m === avoid && bag.length) { const n = bag.pop(); bag.unshift(m); m = n; }
    return m;
  };
  const events = [];
  const freezeAt = [Math.floor(total * 0.36), Math.floor(total * 0.7)];
  let b = intro, phrase = [], phraseUses = 0, last = null;
  const endMoves = total - finaleBeats;
  let guard = 0;
  while (b + song.beatsPerMove <= endMoves && guard++ < 2000) {
    if (freezeAt.length && b >= freezeAt[0] && b + freezeBeats <= endMoves) {
      freezeAt.shift();
      events.push({ type: 'freeze', start: b, beats: freezeBeats });
      b += freezeBeats; continue;
    }
    if (!phrase.length || phraseUses >= 2) { phrase = []; for (let i = 0; i < 4; i++) { const m = nextMove(last); phrase.push(m); last = m; } phraseUses = 0; }
    let added = 0;
    for (const m of phrase) {
      let beats = song.beatsPerMove;
      if (m.legs && beats < 4) beats = 4;
      if (b + beats > endMoves) break;
      added++;
      events.push({ type: 'move', move: m, start: b, beats });
      b += beats;
      if (freezeAt.length && b >= freezeAt[0]) break;
    }
    phraseUses++;
    if (!added) phraseUses = 99; // ingenting passet – lag en ny frase neste runde
  }
  events.push({ type: 'move', move: MOVES.finale, start: b, beats: finaleBeats });
  b += finaleBeats;
  return { events, intro, totalBeats: b, beatDur, freezes: events.filter(e => e.type === 'freeze') };
}

// ---------- spilltilstand ----------
let G = null; // aktivt spill
let phase = 'menu';
let currentSong = null;

function songFromSettings() {
  if (settings.songId === 'egen') {
    if (!fileSong) return null;
    const bpm = Math.max(60, Math.min(200, Number($('#mp3Bpm').value) || 120));
    const bpmv = Number($('#mp3Diff').value) || 4;
    const beatDur = 60 / bpm;
    const totalBeats = Math.max(40, Math.floor(Math.min(fileSong.buffer.duration, 300) / beatDur) - 4);
    return { id: 'egen:' + fileSong.name, name: fileSong.name, bpm, difficulty: bpmv === 2 ? 3 : 2, beatsPerMove: bpmv, totalBeats, tol: 21, file: true };
  }
  return SONGS.find(s => s.id === settings.songId) || SONGS[0];
}

$('#startBtn').onclick = () => startFlow();
async function startFlow() {
  audio.ensure(); // må skje i klikk-hendelsen
  currentSong = songFromSettings();
  if (!currentSong) { alert('Velg en lydfil først (eller velg en av de innebygde sangene).'); return; }
  const cam = settings.mode === 'camera';
  $('#game').classList.toggle('no-cam', !cam);
  if (cam) {
    try {
      if (!cameraStream || !cameraStream.active) {
        show('loading'); $('#loadingText').textContent = 'Starter kameraet …';
        $('#loadingSub').textContent = 'Trykk «Tillat» hvis nettleseren spør om kameratilgang.';
        cameraStream = await startCamera(video);
      }
    } catch (err) { return showError(cameraErrorInfo(err)); }
    try {
      show('loading'); $('#loadingSub').textContent = 'Første gang kan dette ta noen sekunder.';
      await tracker.init(settings.model, t => $('#loadingText').textContent = t);
    } catch (err) {
      console.error(err);
      return showError({ title: 'Kroppssporingen kunne ikke lastes', text: 'Klarte ikke å laste MediaPipe fra nettet. Sjekk internettforbindelsen.', tips: ['Last siden på nytt og prøv igjen.', 'Har du en annonseblokker eller streng brannmur, prøv å slå den av for denne siden.', 'Du kan spille Frisang uten kamera i mellomtiden.'] });
    }
    show('game'); resizeAll();
    startCalibration();
  } else {
    show('game'); resizeAll();
    startGame();
  }
}
function showError(info) {
  $('#errTitle').textContent = info.title; $('#errText').textContent = info.text;
  $('#errTips').innerHTML = (info.tips || []).map(t => `<li>${esc(t)}</li>`).join('');
  show('errorScreen'); phase = 'menu';
}
$('#errRetry').onclick = () => startFlow();
$('#errFree').onclick = () => { settings.mode = 'free'; saveSettings(); initMenu(); startFlow(); };
$('#errMenu').onclick = () => { show('menu'); initMenu(); };

// ---------- kalibrering ----------
let calib = { progress: 0 };
function startCalibration() {
  phase = 'calib'; calib.progress = 0;
  $('#calib').classList.remove('hidden');
  $('#hudSong').textContent = currentSong.name;
  $('#hudScore').textContent = '0'; $('#hudCombo').textContent = '0'; $('#progBar').style.width = '0';
  $('#moveName').textContent = 'Gjør deg klar!'; $('#nextMove').textContent = '';
  G = null;
}
$('#calibSkip').onclick = () => { if (phase === 'calib') { $('#calib').classList.add('hidden'); startGame(); } };
function updateCalib(lm, dt) {
  let status = 'Leter etter deg …';
  let up = false;
  if (lm) {
    const nose = lm[0], lw = lm[15], rw = lm[16];
    const kneesVisible = (lm[25].visibility > 0.5 || lm[26].visibility > 0.5) && lm[25].y < 1 && lm[26].y < 1;
    up = lw.visibility > 0.5 && rw.visibility > 0.5 && lw.y < nose.y - 0.03 && rw.y < nose.y - 0.03;
    status = up ? 'Hold hendene oppe …' : kneesVisible ? 'Fant deg! 👍 Løft begge hendene' : 'Fant deg! Gå litt bakover så knærne synes';
  }
  calib.progress = up ? calib.progress + dt : Math.max(0, calib.progress - dt * 2);
  $('#calibStatus').textContent = status;
  const frac = Math.min(1, calib.progress / 1.0);
  $('#ringFg').style.strokeDashoffset = String(276.5 * (1 - frac));
  if (frac >= 1) { $('#calib').classList.add('hidden'); startGame(); }
}

// ---------- spill ----------
function startGame() {
  const ctx = audio.ensure();
  const tl = buildTimeline(currentSong);
  const cam = settings.mode === 'camera';
  const silent = beat => tl.freezes.some(f => beat >= f.start && beat < f.start + f.beats);
  const t0 = ctx.currentTime + 0.25;
  let player;
  if (currentSong.file) {
    player = new FileSong(audio, fileSong.buffer, currentSong.bpm, 0);
    player.start(t0, tl.totalBeats, silent, tl.intro, tl.freezes);
  } else {
    player = new SynthSong(audio, currentSong);
    player.start(t0, tl.totalBeats, silent, tl.intro);
  }
  G = {
    tl, t0, player, cam, beatDur: tl.beatDur, idx: -1, ev: null, stats: null,
    score: 0, combo: 0, maxCombo: 0, counts: { perfekt: 0, bra: 0, ok: 0, bom: 0 }, qualitySum: 0, moveCount: 0, freezePts: 0,
    displayPose: { ...NEUTRAL }, lastBeatInt: -1, countdownShown: -1, noPersonT: 0, prevPts: null, results: [],
  };
  phase = 'play';
  $('#hudSong').textContent = currentSong.name;
  $('#hudScore').textContent = '0'; $('#hudCombo').textContent = '0';
  $('#moveName').textContent = 'Gjør deg klar!';
  const first = tl.events[0];
  $('#nextMove').textContent = first ? 'Først: ' + (first.type === 'freeze' ? 'FRYS' : first.move.name) : '';
  setBig('', '');
}
function stopMusic() { if (G && G.player) { G.player.stop(); G.player = null; } }

function setBig(text, cls) {
  const el = $('#bigText');
  el.className = 'big-overlay';
  el.textContent = text;
  if (text) { void el.offsetWidth; el.classList.add(cls || 'pop'); }
}
function showFeedback(rKey, pts, customLabel, customCls) {
  const el = $('#feedback');
  const r = RATINGS[rKey];
  el.innerHTML = `<span class="r ${customCls || r.cls}">${customLabel || r.label}</span>` + (pts ? `<span class="p">+${pts.toLocaleString('nb-NO')}</span>` : '');
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

function finishEvent(ev, st) {
  if (!G || !G.cam) return;
  const dur = ev.beats * G.beatDur;
  if (ev.type === 'freeze') {
    const frac = st.samples ? st.still / st.samples : 0;
    const pts = st.samples ? Math.round(frac * 1500 / 10) * 10 : 0;
    G.freezePts += pts; G.score += pts;
    ev.result = frac > 0.75 ? 'perfekt' : frac > 0.45 ? 'ok' : 'bom';
    showFeedback('perfekt', pts, !st.samples ? 'FANT DEG IKKE' : frac > 0.75 ? 'ISKALD!' : frac > 0.45 ? 'LITT SKJELVEN' : 'DU RØRTE DEG!', frac > 0.45 ? 'c-frys' : 'c-bom');
    return;
  }
  const peak = st.peak;
  const holdFrac = Math.min(1, st.hold / (dur * (ev.beats <= 2 ? 0.55 : 0.7)));
  const speed = st.firstHit == null ? 0 : Math.max(0, 1 - st.firstHit / (dur * 0.7));
  const q = st.samples ? 0.45 * peak + 0.38 * holdFrac + 0.17 * speed : 0;
  const rKey = q >= 0.8 ? 'perfekt' : q >= 0.62 ? 'bra' : q >= 0.42 ? 'ok' : 'bom';
  G.counts[rKey]++; G.moveCount++; G.qualitySum += q;
  if (rKey === 'bom') G.combo = 0; else G.combo++;
  G.maxCombo = Math.max(G.maxCombo, G.combo);
  const mult = 1 + Math.min(3, Math.floor(G.combo / 4));
  const base = rKey === 'bom' ? 0 : Math.round(q * 1000 / 10) * 10 * (ev.move.finale ? 2 : 1);
  const pts = base * mult;
  G.score += pts;
  ev.result = rKey;
  showFeedback(rKey, pts, !st.samples ? 'BOM' : null);
}

function tickGame(now, dt, lm, vw, vh) {
  const g = G;
  const beat = (now - g.t0) / g.beatDur;
  const tl = g.tl;
  // beat-effekter
  const bi = Math.floor(beat);
  if (bi !== g.lastBeatInt && beat >= 0) {
    g.lastBeatInt = bi;
    if (settings.flash && !inFreeze(beat) && bi < tl.totalBeats) { document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash'); }
    // nedtelling
    if (bi >= tl.intro - 4 && bi < tl.intro && g.countdownShown !== bi) {
      g.countdownShown = bi;
      setBig(['3', '2', '1', 'DANS!'][bi - (tl.intro - 4)]);
    }
  }
  // finn aktiv hendelse
  let idx = g.idx;
  while (idx + 1 < tl.events.length && beat >= tl.events[idx + 1].start) idx++;
  if (idx !== g.idx) {
    if (g.ev && g.stats) finishEvent(g.ev, g.stats);
    if (g.ev && g.ev.type === 'freeze') setBig('', '');
    g.idx = idx; g.ev = tl.events[idx];
    g.stats = { samples: 0, peak: 0, hold: 0, firstHit: null, still: 0 };
    const ev = g.ev, nm = $('#moveName');
    if (ev.type === 'freeze') { nm.textContent = '❄ FRYS! ❄'; setBig('FRYS!', 'frys'); }
    else nm.textContent = ev.move.name;
    nm.classList.remove('pop'); void nm.offsetWidth; nm.classList.add('pop');
    const nx = tl.events[idx + 1];
    $('#nextMove').textContent = nx ? 'Neste: ' + (nx.type === 'freeze' ? '???' : nx.move.name) : 'Siste bevegelse!';
    g.prevPts = null;
  }
  const ev = g.ev;
  const active = ev && beat < ev.start + ev.beats;
  if (ev && !active && g.stats) { finishEvent(ev, g.stats); g.stats = null; if (ev.type === 'freeze') setBig('', ''); $('#moveName').textContent = 'Bra jobba!'; }

  // målpositur
  let target = NEUTRAL;
  if (active && ev.type === 'move') {
    const lb = beat - ev.start;
    const fi = Math.floor(lb * ev.move.rate) % ev.move.frames.length;
    target = ev.move.frames[fi];
  } else if (active && ev.type === 'freeze') target = g.displayPose;
  else if (beat < tl.intro) { const first = tl.events[0]; target = beat > tl.intro - 2 && first.move ? first.move.frames[0] : NEUTRAL; }

  // poengberegning
  let partScores = null, matchVal = 0;
  if (g.cam && active && g.stats) {
    const st = g.stats;
    const tIn = (beat - ev.start) * g.beatDur;
    if (lm) {
      if (ev.type === 'move') {
        const pp = poseFromLandmarks(lm, vw, vh);
        const frames = ev.move.frames;
        const lb = beat - ev.start;
        const fi = Math.floor(lb * ev.move.rate) % frames.length;
        const cands = frames.length > 1 ? [frames[fi], frames[(fi + frames.length - 1) % frames.length]] : [frames[0]];
        let best = null;
        for (const f of cands) { const c = comparePose(pp, f, ev.move.legs, currentSong.tol || 20, 40); if (!best || c.score > best.score) best = c; }
        partScores = best.parts; matchVal = best.score;
        st.samples++;
        st.peak = Math.max(st.peak, best.score);
        if (best.score >= 0.7) { st.hold += dt; if (st.firstHit == null) st.firstHit = tIn; }
      } else if (ev.type === 'freeze') {
        const ids = [0, 11, 12, 13, 14, 15, 16, 23, 24];
        const pts = ids.map(i => ({ x: lm[i].x * vw, y: lm[i].y * vh }));
        const sw = Math.hypot(pts[1].x - pts[2].x, pts[1].y - pts[2].y) || 1;
        if (g.prevPts && tIn > 0.45 && dt > 0) {
          let d = 0; for (let i = 0; i < pts.length; i++) d += Math.hypot(pts[i].x - g.prevPts[i].x, pts[i].y - g.prevPts[i].y);
          const speed = d / pts.length / sw / dt;
          st.samples++; if (speed < 0.32) st.still++;
          matchVal = Math.max(0, 1 - speed / 0.6);
        }
        g.prevPts = pts;
      }
    }
  }
  g.noPersonT = g.cam && !lm ? g.noPersonT + dt : 0;
  $('#camHint').classList.toggle('hidden', g.noPersonT < 1.2);
  $('#matchFill').style.width = (matchVal * 100).toFixed(0) + '%';

  // HUD
  const mult = 1 + Math.min(3, Math.floor(g.combo / 4));
  $('#hudScore').textContent = g.score.toLocaleString('nb-NO');
  $('#hudCombo').textContent = g.cam ? (g.combo + (mult > 1 ? ` ×${mult}` : '')) : '–';
  $('#progBar').style.width = Math.max(0, Math.min(100, beat / tl.totalBeats * 100)).toFixed(1) + '%';
  renderBeatDots(active ? ev : null, beat);

  // dansefigur
  const k = 1 - Math.exp(-dt * (ev && ev.type === 'freeze' && active ? 0 : 16));
  g.displayPose = lerpPose(g.displayPose, target, k);
  drawDancer(beat, active && ev.type === 'freeze', ev && ev.move && ev.move.finale && active);
  drawLane(beat);

  if (beat >= tl.totalBeats + 2) endGame();
  return partScores;
}
function inFreeze(beat) { return G && G.tl.freezes.some(f => beat >= f.start && beat < f.start + f.beats); }

let lastDots = '';
function renderBeatDots(ev, beat) {
  let html = '';
  if (ev) {
    const n = Math.min(8, ev.beats), cur = Math.floor(beat - ev.start);
    for (let i = 0; i < n; i++) html += `<i class="${i <= cur ? 'on' : ''}"></i>`;
  }
  if (html !== lastDots) { $('#beatDots').innerHTML = html; lastDots = html; }
}

function endGame() {
  if (!G) return;
  phase = 'results';
  stopMusic();
  document.body.classList.remove('flash');
  const g = G;
  if (!g.cam) { show('menu'); initMenu(); G = null; return; }
  const acc = g.moveCount ? g.qualitySum / g.moveCount : 0;
  const grade = acc >= 0.88 ? 'S' : acc >= 0.76 ? 'A' : acc >= 0.62 ? 'B' : acc >= 0.45 ? 'C' : 'D';
  const titles = { S: 'Dansedronning/-konge! 👑', A: 'Råtøft dansa! 🔥', B: 'Bra dansa! 💃', C: 'Godt i gang! 🙂', D: 'Øvelse gjør mester! 💪' };
  const prevBest = bestFor(currentSong.id);
  const date = new Date().toLocaleDateString('nb-NO');
  const entry = { name: settings.name || 'Danser', score: g.score, grade, date, t: Date.now() };
  const list = addScore(currentSong.id, entry);
  $('#resGrade').textContent = grade;
  $('#resTitle').textContent = titles[grade];
  $('#resScore').textContent = g.score.toLocaleString('nb-NO');
  $('#resRecord').classList.toggle('hidden', !(g.score > prevBest && g.score > 0));
  $('#resPerfekt').textContent = g.counts.perfekt; $('#resBra').textContent = g.counts.bra;
  $('#resOk').textContent = g.counts.ok; $('#resBom').textContent = g.counts.bom;
  $('#resCombo').textContent = g.maxCombo; $('#resAcc').textContent = Math.round(acc * 100) + ' %';
  $('#resFreeze').textContent = g.freezePts.toLocaleString('nb-NO');
  $('#resSongName').textContent = currentSong.name;
  $('#resTable').innerHTML = list.map(e => `<li class="${e.t === entry.t ? 'me' : ''}">${esc(e.name)} <small class="muted">(${esc(e.grade)}, ${esc(e.date)})</small><span class="s">${e.score.toLocaleString('nb-NO')}</span></li>`).join('');
  show('results');
  G = null;
}
$('#againBtn').onclick = () => startFlow();
$('#menuBtn').onclick = () => { show('menu'); initMenu(); phase = 'menu'; };

// ---------- pause ----------
function pause() {
  if (phase !== 'play' || !G) return;
  phase = 'paused'; audio.ctx.suspend(); overlay('pauseScreen', true);
}
function resume() {
  if (phase !== 'paused') return;
  overlay('pauseScreen', false); audio.ctx.resume(); phase = 'play';
}
$('#pauseBtn').onclick = () => phase === 'calib' ? quit() : pause();
$('#resumeBtn').onclick = resume;
$('#restartBtn').onclick = () => { overlay('pauseScreen', false); stopMusic(); audio.ctx.resume(); G = null; if (settings.mode === 'camera') startCalibration(); else startGame(); };
$('#quitBtn').onclick = quit;
function quit() { overlay('pauseScreen', false); stopMusic(); if (audio.ctx) audio.ctx.resume(); G = null; phase = 'menu'; $('#calib').classList.add('hidden'); document.body.classList.remove('flash'); show('menu'); initMenu(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
function updateSkelBtn() { $('#skelBtn').classList.toggle('off', !settings.skeleton); }
$('#skelBtn').onclick = () => { settings.skeleton = !settings.skeleton; saveSettings(); updateSkelBtn(); $('#optSkeleton').checked = settings.skeleton; };
$('#fsBtn').onclick = toggleFs;
function toggleFs() { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => { }); else document.exitFullscreen?.(); }
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { if (phase === 'play') pause(); else if (phase === 'paused') resume(); }
  else if (e.key === 's' || e.key === 'S') { if (phase !== 'menu') $('#skelBtn').click(); }
  else if (e.key === 'f' || e.key === 'F') toggleFs();
});

// ---------- tegning ----------
const overlayC = $('#overlay'), dancerC = $('#dancer'), laneC = $('#lane');
const octx = overlayC.getContext('2d'), dctx = dancerC.getContext('2d'), lctx = laneC.getContext('2d');
function fit(c) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return dpr;
}
function resizeAll() { fit(overlayC); fit(dancerC); fit(laneC); }
window.addEventListener('resize', resizeAll);

const CONN = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [15, 17], [16, 18], [27, 31], [28, 32]];
const PART_OF = { '11-13': ['la', 0], '13-15': ['la', 1], '12-14': ['ra', 0], '14-16': ['ra', 1], '23-25': ['ll', 0], '25-27': ['ll', 1], '24-26': ['rl', 0], '26-28': ['rl', 1] };
function scoreColor(s) { return s > 0.75 ? '#4dff8a' : s > 0.4 ? '#ffe94a' : '#ff4d6d'; }
function drawOverlay(lm, parts) {
  fit(overlayC);
  const W = overlayC.width, H = overlayC.height;
  octx.clearRect(0, 0, W, H);
  if (!lm || !settings.skeleton || !video.videoWidth) return;
  const vw = video.videoWidth, vh = video.videoHeight;
  const sc = Math.max(W / vw, H / vh), ox = (W - vw * sc) / 2, oy = (H - vh * sc) / 2;
  const P = p => ({ x: ox + (1 - p.x) * vw * sc, y: oy + p.y * vh * sc });
  octx.lineCap = 'round';
  const lw = Math.max(4, W / 160);
  for (const [a, b] of CONN) {
    if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
    const part = PART_OF[a + '-' + b];
    const col = parts && part ? scoreColor(parts[part[0]][part[1]]) : '#21f3ff';
    const A = P(lm[a]), B = P(lm[b]);
    octx.strokeStyle = col; octx.lineWidth = lw; octx.shadowColor = col; octx.shadowBlur = 12;
    octx.beginPath(); octx.moveTo(A.x, A.y); octx.lineTo(B.x, B.y); octx.stroke();
  }
  octx.shadowBlur = 0; octx.fillStyle = '#fff';
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    if ((lm[i].visibility ?? 1) < 0.4) continue;
    const p = P(lm[i]); octx.beginPath(); octx.arc(p.x, p.y, lw * (i === 0 ? 1.6 : 0.8), 0, Math.PI * 2); octx.fill();
  }
}

function drawDancer(beat, frozen, finale) {
  fit(dancerC);
  const W = dancerC.width, H = dancerC.height, c = dctx;
  c.clearRect(0, 0, W, H);
  const t = performance.now() / 1000;
  // lyskjegler
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const a = Math.sin(t * 0.7 + i * 2.1) * 0.5;
    const col = ['rgba(255,61,242,0.10)', 'rgba(33,243,255,0.10)', 'rgba(255,233,74,0.07)'][i];
    c.fillStyle = frozen ? 'rgba(120,200,255,0.07)' : col;
    c.beginPath(); const x0 = W * (0.2 + i * 0.3);
    c.moveTo(x0, 0); c.lineTo(x0 + Math.sin(a) * H - W * 0.18, H); c.lineTo(x0 + Math.sin(a) * H + W * 0.18, H); c.fill();
  }
  c.restore();
  if (finale) { // diskokule
    const r = Math.min(W, H) * 0.07, x = W / 2, y = H * 0.2;
    c.save(); c.translate(x, y); c.rotate(t * 2);
    for (let i = 0; i < 12; i++) { c.fillStyle = `hsl(${(i * 30 + t * 120) % 360},90%,70%)`; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, i * Math.PI / 6, (i + 1) * Math.PI / 6); c.fill(); }
    c.restore();
  }
  // gulv
  const fy = H * 0.86;
  const grd = c.createRadialGradient(W / 2, fy, 0, W / 2, fy, W * 0.4);
  const pulse = frozen ? 0.2 : 0.35 + 0.25 * Math.max(0, Math.cos((beat % 1) * Math.PI * 2));
  grd.addColorStop(0, `rgba(255,61,242,${pulse})`); grd.addColorStop(1, 'rgba(255,61,242,0)');
  c.fillStyle = grd; c.beginPath(); c.ellipse(W / 2, fy, W * 0.4, H * 0.05, 0, 0, Math.PI * 2); c.fill();
  const s = Math.min(H * 0.21, W * 0.28);
  const bob = frozen || beat < 0 ? 0 : -Math.abs(Math.sin(Math.PI * beat)) * s * 0.07;
  const tilt = frozen || beat < 0 ? 0 : Math.sin(Math.PI * beat) * 4;
  const color = frozen ? '#9fe6ff' : finale ? `hsl(${(t * 140) % 360},100%,65%)` : '#ff3df2';
  drawFigure(c, G ? G.displayPose : NEUTRAL, W / 2, fy - s * 1.42 + bob, s, { color, glow: 22 * (window.devicePixelRatio || 1), hands: true, tilt });
  if (frozen) { c.fillStyle = 'rgba(180,235,255,0.08)'; c.fillRect(0, 0, W, H); }
}

function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function drawLane(beat) {
  const dpr = fit(laneC);
  const W = laneC.width, H = laneC.height, c = lctx;
  c.clearRect(0, 0, W, H);
  if (!G) return;
  const ppb = Math.max(40 * dpr, W / (currentSong && currentSong.beatsPerMove <= 2 ? 13 : 22));
  const hitX = W * 0.12;
  // taktstreker
  c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1 * dpr;
  for (let b = Math.ceil(beat - hitX / ppb); b < beat + (W - hitX) / ppb; b++) {
    const x = hitX + (b - beat) * ppb; c.beginPath(); c.moveTo(x, H * 0.15); c.lineTo(x, H * 0.85); c.stroke();
  }
  const pad = 4 * dpr;
  for (const ev of G.tl.events) {
    const x = hitX + (ev.start - beat) * ppb, w = ev.beats * ppb - pad * 2;
    if (x + w < -10 || x > W + 10) continue;
    const y = H * 0.1, h = H * 0.8;
    const isF = ev.type === 'freeze', fin = ev.move && ev.move.finale;
    const col = isF ? '#6fd8ff' : fin ? '#ffe94a' : '#ff3df2';
    const activeNow = beat >= ev.start && beat < ev.start + ev.beats;
    c.save();
    roundRect(c, x + pad, y, w, h, 12 * dpr);
    c.fillStyle = ev.result ? RATINGS[ev.result].color + '33' : activeNow ? col + '40' : 'rgba(20,6,40,0.85)';
    c.fill();
    c.strokeStyle = ev.result ? RATINGS[ev.result].color : col; c.lineWidth = (activeNow ? 3 : 2) * dpr;
    c.shadowColor = col; c.shadowBlur = activeNow ? 16 : 6; c.stroke();
    c.restore();
    c.save(); roundRect(c, x + pad, y, w, h, 12 * dpr); c.clip();
    const fs = s => Math.round(s * dpr) + 'px system-ui, sans-serif';
    if (isF) {
      c.fillStyle = '#cff4ff'; c.font = '800 ' + fs(18); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('❄ FRYS ❄', x + pad + w / 2, y + h / 2);
    } else {
      const s = h * 0.24;
      const figX = x + pad + Math.min(w * 0.5, h * 0.45);
      drawFigure(c, ev.move.frames[0], figX, y + h * 0.58, s, { color: col, glow: 6 * dpr, lineWidth: Math.max(2, s * 0.13) });
      const tx = x + pad + Math.min(w * 0.5, h * 0.45) * 2 - 4 * dpr;
      const room = x + pad + w - tx - 6 * dpr;
      let hasText = false;
      c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle';
      for (const size of [14, 12, 10.5]) {
        c.font = '700 ' + fs(size);
        if (c.measureText(ev.move.name).width <= room) { c.fillText(ev.move.name, tx, y + h * 0.4); hasText = true; break; }
      }
      if (ev.result) {
        c.fillStyle = RATINGS[ev.result].color; c.font = '900 ' + fs(13);
        if (hasText) c.fillText(RATINGS[ev.result].label, tx, y + h * 0.72);
        else { c.textAlign = 'center'; c.fillText(RATINGS[ev.result].label, x + pad + w / 2, y + h * 0.88); }
      }
    }
    c.restore();
  }
  // treffstrek
  c.save();
  c.strokeStyle = '#fff'; c.lineWidth = 4 * dpr; c.shadowColor = '#21f3ff'; c.shadowBlur = 18;
  c.beginPath(); c.moveTo(hitX + pad, 2 * dpr); c.lineTo(hitX + pad, H - 2 * dpr); c.stroke();
  c.restore();
  const f = c.createLinearGradient(0, 0, hitX, 0); f.addColorStop(0, 'rgba(11,2,24,0.9)'); f.addColorStop(1, 'rgba(11,2,24,0)');
  c.fillStyle = f; c.fillRect(0, 0, hitX, H);
}

// ---------- hovedløkke ----------
let lastFrame = performance.now();
function loop() {
  requestAnimationFrame(loop);
  const nowMs = performance.now();
  const dt = Math.min(0.1, (nowMs - lastFrame) / 1000); lastFrame = nowMs;
  if (phase !== 'calib' && phase !== 'play') return;
  let lm = null;
  const camOn = settings.mode === 'camera' && cameraStream;
  if (camOn) lm = tracker.detect(video).lm;
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
  let parts = null;
  if (phase === 'calib') { updateCalib(lm, dt); drawDancer(-1, false, false); drawLane(0); }
  else if (phase === 'play' && G) parts = tickGame(audio.now, dt, lm, vw, vh);
  if (camOn) drawOverlay(lm, parts);
}

initMenu(); updateSkelBtn();
requestAnimationFrame(loop);
window.__neonDans = { buildTimeline, SONGS, MOVES };

// Fruit Merge Cam – app controller
import { FRUITS, drawFruit } from './fruits.js';
import { Game, BOX } from './game.js';
import { GestureDetector } from './gesture.js';
import { DanceMeter } from './dance.js';
import { HandTracker, PoseTracker, startCamera, cameraErrorInfo } from './hands.js';
import { Sound, TRACKS } from './audio.js';

const $ = id => document.getElementById(id);
const KEY = 'fruitmerge.settings';
const settings = Object.assign({ music: true, vol: 0.45, sfx: true, sens: 'medium', overlay: true, range: null, dance: false, danceLevel: 'normal' },
  JSON.parse(localStorage.getItem(KEY) || '{}'));
if (!settings.track) settings.track = settings.music === false ? 'off' : 'classic';
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { } };

const sound = new Sound();
const tracker = new HandTracker();
const poseTracker = new PoseTracker();
const dance = new DanceMeter({ level: settings.danceLevel });
let danceOn = false, danceState = { energy: 0, dancing: true, seen: true }, dancePaused = false, resumeAt = 0, lastPoseAt = 0, lastPose = null;
const gesture = new GestureDetector({ sensitivity: settings.sens, range: settings.range || undefined });
const video = $('video');
let game = null, mode = 'mouse', camOn = false, paused = false, calib = null, lastHand = { lm: null }, overAt = 0;
let lastFrame = performance.now();
window.__speed = 1;

// ---------- screens ----------
function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }

// ---------- menu ----------
function fillMenu() {
  const chain = $('menuChain'); chain.innerHTML = '';
  FRUITS.forEach((f, i) => {
    const r = 8 + i * 2.6, cv = document.createElement('canvas'), dpr = devicePixelRatio || 1;
    cv.width = cv.height = Math.ceil((r * 2 + 6) * dpr); cv.style.width = cv.style.height = (r * 2 + 6) + 'px'; cv.title = f.name;
    const c = cv.getContext('2d'); c.scale(dpr, dpr); drawFruit(c, i, r + 3, r + 3, r, 0, 1, dpr);
    chain.appendChild(cv);
  });
  $('menuBest').textContent = +localStorage.getItem('fruitmerge.best') || 0;
  $('optTrack').value = settings.track; $('optVol').value = settings.vol; $('optSfx').checked = settings.sfx;
  $('optSens').value = settings.sens; $('optOverlay').checked = settings.overlay;
  $('optDance').checked = settings.dance; $('optDanceLevel').value = settings.danceLevel;
}
// ---------- music ----------
$('optTrack').innerHTML = '<option value="off">🔇 Off</option><option value="random">🔀 Random (shuffle)</option>' + TRACKS.map(t => `<option value="${t.id}">${t.emoji} ${t.name}</option>`).join('');
function updateMusicBtn() {
  const t = TRACKS.find(x => x.id === sound.trackId) || TRACKS.find(x => x.id === settings.track);
  $('musicBtn').textContent = settings.track === 'off' || !t ? '🔇 Music off (M)' : `${settings.track === 'random' ? '🔀' : t.emoji} ${t.name} ⏭`;
  $('musicBtn').title = 'Next track (M) · Shift+M = music on/off';
}
function applySound() { settings.music = settings.track !== 'off'; sound.sfxOn = settings.sfx; sound.setMusic(settings.music, settings.vol); updateMusicBtn(); }
let trackSince = 0, toastTimer = 0;
function pickTrack() {
  if (settings.track !== 'random') return settings.track;
  const pool = TRACKS.filter(t => t.id !== sound.trackId && t.id !== sound.lastId); return pool[Math.floor(Math.random() * pool.length)].id;
}
function musicOn(toast = false) {
  if (settings.track === 'off') { sound.stopMusic(); updateMusicBtn(); return; }
  const id = settings.track === 'random' && sound.trackId ? sound.trackId : pickTrack();
  sound.startMusic(id); trackSince = performance.now(); updateMusicBtn(); if (toast) showToast();
}
function showToast() {
  const t = TRACKS.find(x => x.id === sound.trackId), el = $('trackToast');
  el.textContent = t ? `${t.emoji} Now playing: ${t.name}` : '🔇 Music off'; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}
function nextTrack() {
  sound.ensure(); applySound();
  if (settings.track === 'off') settings.track = sound.lastId || 'classic';
  else if (settings.track === 'random') { sound.startMusic(pickTrack()); trackSince = performance.now(); save(); updateMusicBtn(); return showToast(); }
  else { const i = TRACKS.findIndex(t => t.id === settings.track); settings.track = TRACKS[(i + 1) % TRACKS.length].id; }
  save(); applySound(); musicOn(true);
}
function toggleMusic() {
  if (settings.track === 'off') settings.track = settings.lastTrack || 'classic'; else { settings.lastTrack = settings.track; settings.track = 'off'; }
  save(); applySound(); musicOn(true);
}
setInterval(() => { // shuffle: new track every ~2.5 minutes of play
  if (settings.track === 'random' && sound.trackId && performance.now() - trackSince > 150000) { sound.startMusic(pickTrack(), 2.5); trackSince = performance.now(); updateMusicBtn(); showToast(); }
}, 2000);
$('optTrack').onchange = e => { settings.track = e.target.value; save(); sound.ensure(); applySound(); if (settings.track === 'off') sound.stopMusic(); else { sound.lastId = null; musicOn(); previewT = setTimeout(previewStop, 6000); } };
let previewT = 0; const previewStop = () => { if ($('menu').classList.contains('active')) sound.stopMusic(1); };
$('optVol').oninput = e => { settings.vol = +e.target.value; save(); applySound(); };
$('optSfx').onchange = e => { settings.sfx = e.target.checked; save(); applySound(); };
$('optSens').onchange = e => { settings.sens = e.target.value; gesture.setSensitivity(settings.sens); save(); updateTiltMarks(); };
$('optOverlay').onchange = e => { settings.overlay = e.target.checked; save(); };
$('optDance').onchange = e => { settings.dance = e.target.checked; save(); };
$('optDanceLevel').onchange = e => { settings.danceLevel = e.target.value; dance.setLevel(settings.danceLevel); save(); };

$('playCam').onclick = () => startWithCamera();
$('playMouse').onclick = () => startGame('mouse');
$('errRetry').onclick = () => startWithCamera();
$('errMouse').onclick = () => startGame('mouse');

async function startWithCamera() {
  sound.ensure(); applySound(); sound.click();
  show('loading'); $('loadingText').textContent = 'Starting camera …'; $('loadingSub').textContent = 'Allow camera access when the browser asks.';
  try {
    if (!camOn) { await startCamera(video); camOn = true; }
    if (!window.__handOverride) await tracker.init(s => { $('loadingText').textContent = s; $('loadingSub').textContent = 'First start downloads the hand model (~8 MB).'; });
    if (settings.dance) await initPose();
  } catch (e) {
    console.error(e);
    if (camOn && !tracker.landmarker && !window.__handOverride) {
      showError('Hand tracking could not start', 'The hand tracking model failed to load. Check your internet connection and try again.', ['Reload the page', 'Try Chrome, Edge or Safari (latest version)']);
    } else {
      const info = cameraErrorInfo(e); showError(info.title, info.text, info.tips || []);
    }
    return;
  }
  startGame('cam');
}
async function initPose() {
  if (window.__poseOverride || poseTracker.task) return true;
  try { await poseTracker.init(s => { $('loadingText').textContent = s.replace('hand tracking …', 'body tracking …'); $('loadingSub').textContent = 'Dance Mode downloads a small body model (~6 MB).'; }); return true; }
  catch (e) { console.warn('Pose tracking failed', e); settings.dance = false; alert('Dance Mode could not start body tracking, so it has been turned off. You can still play with your hand.'); return false; }
}
function setDance(on) {
  danceOn = on && mode === 'cam'; dance.reset(); dance.setLevel(settings.danceLevel); danceState = { energy: 0, dancing: true, seen: true };
  dancePaused = false; $('dancePause').classList.add('hidden');
  $('danceCard').classList.toggle('hidden', !danceOn);
  $('danceBtn').textContent = danceOn ? '💃 Dance Mode: on' : '💃 Dance Mode: off';
  const pos = Math.min(100, dance.lv.start / 2.5 * 100) + '%'; $('dMark').style.left = pos; $('dMark2').style.left = pos;
}
function showError(title, text, tips) {
  $('errTitle').textContent = title; $('errText').textContent = text;
  $('errTips').innerHTML = tips.map(t => `<li>${t}</li>`).join(''); show('errorScreen');
}

function startGame(m) {
  sound.ensure(); applySound();
  mode = m === 'cam' && (camOn || window.__handOverride) ? 'cam' : 'mouse';
  $('noCam').classList.toggle('hidden', mode === 'cam');
  document.querySelector('.live').classList.toggle('hidden', mode !== 'cam');
  $('recalBtn').textContent = mode === 'cam' ? '🎯 Recalibrate' : '✋ Switch to webcam';
  if (!game) game = new Game({
    onMerge: (t, pts) => { if (t >= FRUITS.length) sound.watermelon(); else sound.merge(t); bumpScore(); },
    onDrop: () => sound.drop(),
    onBump: s => sound.bump(s),
    onWarn: () => sound.warn(),
    onGameOver: () => { sound.gameOver(); showOver(); },
  });
  else game.reset();
  show('game'); resize();
  $('over').classList.add('hidden'); $('paused').classList.add('hidden'); paused = false;
  gesture.reset(); updateTiltMarks(); setDance(settings.dance);
  clearTimeout(previewT); musicOn();
  if (mode === 'cam' && (!settings.range || calibRequested)) startCalib(); else endCalib();
  calibRequested = false;
}
let calibRequested = false;
$('menuBtn').onclick = $('overMenu').onclick = () => { sound.click(); sound.stopMusic(); fillMenu(); show('menu'); };
$('againBtn').onclick = () => { sound.click(); startGame(mode); };
$('pauseBtn').onclick = () => togglePause();
$('resumeBtn').onclick = () => togglePause(false);
$('musicBtn').onclick = () => nextTrack();
$('recalBtn').onclick = () => { if (mode !== 'cam') return startWithCamera(); startCalib(); };
$('overlayBtn').onclick = () => { settings.overlay = !settings.overlay; save(); };
$('danceBtn').onclick = async () => {
  settings.dance = !settings.dance; save(); sound.click();
  if (settings.dance && mode !== 'cam') return startWithCamera();
  if (settings.dance) { $('danceBtn').textContent = '💃 Loading …'; if (!(await initPose())) settings.dance = false; }
  setDance(settings.dance);
};
$('calSkip').onclick = () => { settings.range = settings.range || { min: 0.2, max: 0.8 }; gesture.range = settings.range; save(); endCalib(); };

function togglePause(v = !paused) {
  if (!game || game.over || calib || dancePaused) return;
  paused = v; $('paused').classList.toggle('hidden', !paused);
  if (paused) sound.stopMusic(); else musicOn();
}
function bumpScore() { const s = $('score'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }
function showOver() {
  $('finalScore').textContent = game.score; $('finalBest').textContent = game.best; $('finalMerges').textContent = game.merges;
  $('newBest').classList.toggle('hidden', !game.newBest);
  $('againHint').classList.toggle('hidden', mode !== 'cam');
  $('over').classList.remove('hidden'); overAt = performance.now();
}

// ---------- calibration ----------
function startCalib() {
  calib = { step: 1, t: 0, min: 1, max: 0, moveT: 0 };
  $('calib').classList.remove('hidden'); renderCalib();
}
function endCalib() { calib = null; $('calib').classList.add('hidden'); }
function renderCalib() {
  const s = calib.step;
  $('calStep').textContent = `Step ${Math.min(s, 3)} of 3`;
  $('calBar').classList.toggle('hidden', s !== 2);
  if (s === 1) { $('calTitle').textContent = 'Raise one hand'; $('calText').textContent = 'Hold one hand up, palm facing the camera, with your fingers open.'; $('calIcon').textContent = '✋'; }
  if (s === 2) { $('calTitle').textContent = 'Move left and right'; $('calText').textContent = 'Move your hand all the way to the left and all the way to the right – as far as feels comfortable.'; $('calIcon').textContent = '↔️'; }
  if (s === 3) { $('calTitle').textContent = 'Make a fist to drop'; $('calText').textContent = 'Now close your hand into a fist to drop your first fruit. Then open it again for the next one.'; $('calIcon').textContent = '✊'; }
}
function updateCalib(g, dt) {
  if (!calib) return;
  if (calib.step === 1) {
    calib.t = g.present && g.state === 'armed' ? calib.t + dt : 0;
    if (calib.t > 0.6) { calib.step = 2; calib.t = 0; renderCalib(); }
  } else if (calib.step === 2) {
    if (g.present) { calib.min = Math.min(calib.min, g.rawX); calib.max = Math.max(calib.max, g.rawX); calib.t += dt; }
    const span = calib.max - calib.min;
    const L = Math.max(0, calib.min) * 100, R = Math.min(1, calib.max) * 100;
    $('calFill').style.left = L + '%'; $('calFill').style.width = Math.max(0, R - L) + '%';
    $('calMarkL').style.left = `calc(${L}% - 3px)`; $('calMarkR').style.left = `calc(${R}% - 3px)`;
    if (calib.t > 4 && span > 0.15) {
      const pad = span * 0.06;
      settings.range = { min: Math.max(0, calib.min + pad), max: Math.min(1, calib.max - pad) };
      gesture.range = settings.range; save(); calib.step = 3; renderCalib();
    } else if (calib.t > 4) $('calText').textContent = 'Move a bit further – all the way left and all the way right.';
  } else if (calib.step === 3) {
    if (g.drop) { endCalib(); return true; }
  }
  return false;
}

// ---------- input: mouse & keyboard ----------
const board = $('board'), bc = board.getContext('2d');
let view = { scale: 1, ox: 0, oy: 0 };
const keys = {};
board.addEventListener('pointermove', e => {
  if (!game || calib) return;
  const r = board.getBoundingClientRect();
  const x = (e.clientX - r.left - view.ox / devicePixelRatio) / (view.scale / devicePixelRatio);
  game.targetX = x; mouseActive = performance.now();
});
let mouseActive = 0;
board.addEventListener('pointerdown', e => { sound.ensure(); if (!game || calib || paused) return; if (game.over) return; board.dispatchEvent(new PointerEvent('pointermove', e)); game.drop(); });
addEventListener('keydown', e => {
  if (!$('game').classList.contains('active')) return;
  keys[e.key] = true;
  if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); if (game?.over) { if (performance.now() - overAt > 800) startGame(mode); } else if (!calib && !paused) game.drop(); }
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') togglePause();
  if (e.key === 'm' || e.key === 'M') { if (e.shiftKey) toggleMusic(); else nextTrack(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); mouseActive = performance.now(); }
});
addEventListener('keyup', e => { keys[e.key] = false; });

// ---------- layout ----------
function resize() {
  const dpr = devicePixelRatio || 1, r = board.getBoundingClientRect();
  board.width = Math.round(r.width * dpr); board.height = Math.round(r.height * dpr);
  const worldW = BOX.w + 30, worldH = BOX.h + 30; // world spans y = -20 (dropper cloud) .. 610
  const s = Math.min(board.width / worldW, board.height / worldH);
  view = { scale: s, ox: (board.width - BOX.w * s) / 2, oy: (board.height - worldH * s) / 2 + 20 * s };
  const cw = $('camWrap').getBoundingClientRect(), co = $('camOverlay');
  co.width = Math.round(cw.width * dpr); co.height = Math.round(cw.height * dpr);
}
addEventListener('resize', resize);

// ---------- HUD ----------
function updateTiltMarks() {
  $('markUp').style.left = gesture.sens.open * 100 + '%'; $('markDown').style.left = gesture.sens.close * 100 + '%';
}
let lastStatus = '';
function setStatus(cls, icon, title, sub) {
  const key = cls + title + sub; if (key === lastStatus) return; lastStatus = key;
  const st = $('status'); st.className = 'card status ' + cls;
  $('stIcon').textContent = icon; $('stTitle').textContent = title; $('stSub').textContent = sub;
}
function hud(g) {
  $('score').textContent = game.score; $('best').textContent = Math.max(game.best, game.score);
  if (mode !== 'cam') { setStatus('none', '🖱️', 'Mouse / keyboard', 'Move & click, or ← → and Space'); $('tiltFill').style.left = '50%'; return; }
  $('tiltFill').style.left = Math.max(0, Math.min(100, (g.closure || 0) * 100)) + '%';
  if (!g.present) setStatus('none', '✋', 'No hand detected', 'Hold one hand up in view of the camera');
  else if (g.state === 'armed') setStatus('armed', '✋', 'Hand open – ready', dancePaused ? 'Keep dancing to continue' : game.over ? 'Make a fist to play again' : game.canDrop() ? 'Make a fist to drop' : 'Wait …');
  else if (g.state === 'fired') setStatus('fired', '✊', 'Dropped!', 'Open your hand for the next fruit');
  else setStatus('waiting', '🤚', 'Hand detected', 'Open your hand (spread your fingers) to get ready');
}
const nc = $('nextC').getContext('2d'), cc = $('chainC').getContext('2d');
let lastNext = -1;
function drawSide() {
  if (game.next !== lastNext) {
    lastNext = game.next; nc.clearRect(0, 0, 120, 120);
    const r = Math.min(46, FRUITS[game.next].r * 1.15); drawFruit(nc, game.next, 60, 60, r, 0, 1, 1);
  }
  if (!drawSide.chainDone) {
    drawSide.chainDone = true; cc.clearRect(0, 0, 220, 220);
    FRUITS.forEach((f, i) => { const a = -Math.PI / 2 + i / FRUITS.length * Math.PI * 2; drawFruit(cc, i, 110 + Math.cos(a) * 82, 110 + Math.sin(a) * 82, 8 + i * 1.6, 0, 1, 1); });
    cc.font = '800 15px system-ui'; cc.fillStyle = '#8a6a60'; cc.textAlign = 'center'; cc.fillText('merge', 110, 106); cc.fillText('two to grow', 110, 124);
  }
}
const LINKS = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
function drawCamOverlay(lm, g) {
  const co = $('camOverlay'), c = co.getContext('2d'), W = co.width, H = co.height;
  c.clearRect(0, 0, W, H);
  // map normalized video coords to object-fit:cover box, mirrored
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480, s = Math.max(W / vw, H / vh);
  const dx = (W - vw * s) / 2, dy = (H - vh * s) / 2;
  const P = p => [W - (dx + p.x * vw * s), dy + p.y * vh * s];
  if (mode === 'cam' && settings.range) { // calibrated range guides
    const a = W - (dx + (1 - settings.range.min) * vw * s), b = W - (dx + (1 - settings.range.max) * vw * s);
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(Math.min(a, b), 0, Math.abs(b - a), H);
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([6, 6]); c.lineWidth = 2 * devicePixelRatio;
    c.beginPath(); c.moveTo(a, 0); c.lineTo(a, H); c.moveTo(b, 0); c.lineTo(b, H); c.stroke(); c.setLineDash([]);
  }
  if (danceOn && lastPose && settings.overlay) {
    c.strokeStyle = 'rgba(176,77,255,.85)'; c.lineWidth = 4 * devicePixelRatio; c.lineCap = 'round'; c.beginPath();
    for (const [i, j] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26]]) {
      if (!lastPose[i] || !lastPose[j] || (lastPose[i].visibility ?? 1) < 0.5 || (lastPose[j].visibility ?? 1) < 0.5) continue;
      const a = P(lastPose[i]), b = P(lastPose[j]); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]);
    }
    c.stroke();
  }
  if (!lm || !settings.overlay) return;
  const col = g.state === 'armed' ? '#5fd39a' : g.state === 'fired' ? '#ffc35a' : '#ff7aa2';
  c.strokeStyle = col; c.lineWidth = 3 * devicePixelRatio; c.lineCap = 'round';
  c.beginPath(); for (const [i, j] of LINKS) { const a = P(lm[i]), b = P(lm[j]); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); } c.stroke();
  c.fillStyle = '#fff'; for (const p of lm) { const [x, y] = P(p); c.beginPath(); c.arc(x, y, 3.2 * devicePixelRatio, 0, Math.PI * 2); c.fill(); }
}

// ---------- main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
  if (!game || !$('game').classList.contains('active')) return;
  const dt = rdt * (window.__speed || 1);
  // hand input
  let g = { present: false, x: 0.5, rawX: 0.5, closure: 0, state: 'none', drop: false };
  if (mode === 'cam') {
    let res;
    const aspect = (video.videoWidth || 16) / (video.videoHeight || 9);
    // Dance Mode body tracking runs at ~15 fps and takes the place of a hand update on that tick,
    // so only one model runs per frame (keeps a MacBook Air M1 smooth).
    const poseTurn = danceOn && now - lastPoseAt > 66;
    if (poseTurn) {
      const pr = window.__poseOverride ? { lm: window.__poseOverride(now / 1000), fresh: true } : poseTracker.detect(video);
      if (pr.fresh) { lastPoseAt = now; lastPose = pr.lm; danceState = dance.update(pr.lm, now / 1000, aspect); }
      else if (now - lastPoseAt > 1000) { lastPoseAt = now; lastPose = null; danceState = dance.update(null, now / 1000, aspect); }
    }
    if (window.__handOverride) { const h = window.__handOverride(now / 1000); res = { lm: h && h.lm, wl: h && h.wl, fresh: true }; }
    else if (poseTurn && !window.__poseOverride) res = { ...tracker.result, fresh: false };
    else res = tracker.detect(video);
    if (res.fresh) { g = gesture.update(res.lm, res.wl, now / 1000, aspect); lastHand = { lm: res.lm }; frame.g = g; }
    else if (frame.g) g = { ...frame.g, drop: false };
  }
  // calibration consumes gestures
  let calibDrop = false;
  if (calib) calibDrop = updateCalib(g, rdt);
  // Dance Mode auto-pause (never during calibration or game over)
  const shouldPause = danceOn && !calib && !game.over && !paused && !danceState.dancing;
  if (shouldPause !== dancePaused) {
    dancePaused = shouldPause; $('dancePause').classList.toggle('hidden', !dancePaused);
    if (!dancePaused) resumeAt = now + 500; else sound.warn();
  }
  if (dancePaused) $('dpText').textContent = danceState.seen ? 'The game is paused. Dance to the music to keep playing!' : 'The game is paused. Step back so the camera can see your upper body, then dance!';
  if (danceOn) danceHud(now);
  if (dancePaused || now < resumeAt) g = { ...g, drop: false }; // pausing must never cause a drop
  if (!paused && !dancePaused && !calib || calibDrop) {
    if (mode === 'cam' && g.present && now - mouseActive > 1500) game.setTarget(g.x);
    if (keys.ArrowLeft) game.nudge(-420 * rdt);
    if (keys.ArrowRight) game.nudge(420 * rdt);
    if (game.over) { if (mode === 'cam' && g.drop && now - overAt > 1500) startGame(mode); }
    else if (g.drop || calibDrop) game.drop();
  }
  if (!paused && !dancePaused) game.step(dt);
  // render
  bc.clearRect(0, 0, board.width, board.height);
  game.render(bc, view.scale, view.ox, view.oy, { armed: g.state === 'armed' });
  drawSide(); hud(g); drawCamOverlay(lastHand.lm, g);
}
function danceHud(now) {
  const w = Math.min(100, danceState.energy / 2.5 * 100) + '%';
  $('dFill').style.width = w; $('dFill2').style.width = w;
  const card = $('danceCard'), ph = sound.beatPhase();
  card.classList.toggle('beat', ph >= 0 && ph < 0.15);
  const low = danceState.energy < dance.lv.start;
  card.classList.toggle('low', low && !calib);
  $('dText').textContent = calib ? 'Starts after calibration' : !danceState.seen ? 'Can’t see your body – step back' : low ? 'Move more – keep dancing!' : 'Great moves! 🔥';
}

// test hooks
window.__fm = { sound, get game() { return game; }, get gesture() { return gesture; }, get dance() { return danceState; }, get dancePaused() { return dancePaused; }, startGame, startWithCamera, settings };

fillMenu(); applySound(); updateTiltMarks();
requestAnimationFrame(frame);

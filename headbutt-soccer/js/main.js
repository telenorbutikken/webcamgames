// Headbutt Soccer: UI wiring, input sources (webcam or keyboard demo), main loop, announcer & sound hooks.
import { W, H, Body } from './body.js';
import { Game, POWER } from './game.js';
import { PoseTracker, startCamera, cameraErrorInfo, makeMapper, poseToTargets, Slots } from './tracker.js';
import { Avatar, KEYMAP } from './avatar.js';
import { Sfx } from './audio.js';
import { Announcer } from './voice.js';
import { drawFrame, COL } from './render.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const KEY = 'headbuttsoccer.settings';
const settings = Object.assign({ mode: 'time60', sfx: true, voice: true, cpu: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { } };
if (params.get('mode')) settings.mode = params.get('mode');

const canvas = $('c'), ctx = canvas.getContext('2d'), video = $('video');
const sfx = new Sfx(), voice = new Announcer(), tracker = new PoseTracker(), slots = new Slots();
sfx.enabled = settings.sfx; voice.enabled = settings.voice;
const bodies = [new Body(0), new Body(1)];
let mode = 'menu', stream = null, avatars = [new Avatar(0), new Avatar(1)], camTargets = [null, null], botMode = 'none';

const name = i => 'Player ' + (i + 1);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/* ---------- canvas sizing ---------- */
function resize() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (w && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
}
addEventListener('resize', resize);

/* ---------- screens ---------- */
const SCREENS = ['menu', 'loading', 'error', 'pause', 'over'];
function show(id) { for (const s of SCREENS) $(s).classList.toggle('active', s === id); }
function banner(text, color = '#ffd23d', small = false, dur = 1.3) {
  const b = $('banner'); b.textContent = text; b.style.color = color; b.style.setProperty('--d', dur + 's'); b.classList.toggle('sm', small);
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function setHud(on) { $('hud').classList.toggle('hidden', !on); $('bPause').classList.toggle('hidden', !on); $('hint').classList.toggle('hidden', !on); }
function refreshToggles() { $('bSfx').classList.toggle('off', !settings.sfx); $('bVoice').classList.toggle('off', !settings.voice); $('bSfx').textContent = settings.sfx ? '🔊' : '🔇'; }
function refreshMode() { document.querySelectorAll('#modeSeg button').forEach(b => { const on = b.dataset.mode === settings.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }

$('powerList').innerHTML = Object.values(POWER).map(p => '<div style="--c:' + p.color + '"><b>' + p.icon + '</b><span><i>' + p.label + '</i>' + p.desc + '</span></div>').join('');
$('cpuP2').checked = settings.cpu; refreshToggles(); refreshMode();
document.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => { settings.mode = b.dataset.mode; save(); refreshMode(); });
$('cpuP2').onchange = e => { settings.cpu = e.target.checked; save(); };
$('bSfx').onclick = () => { settings.sfx = !settings.sfx; sfx.init(); sfx.setEnabled(settings.sfx); save(); refreshToggles(); };
$('bVoice').onclick = () => { settings.voice = !settings.voice; voice.setEnabled(settings.voice); save(); refreshToggles(); if (settings.voice) voice.say('Announcer on!', 1); };

/* ---------- game events ---------- */
const game = new Game((type, d) => onEvent(type, d));
function onEvent(type, d) {
  switch (type) {
    case 'count': sfx.beep(false); banner(String(d.n), '#ffd23d', false, 0.9); voice.say(String(d.n), 1); break;
    case 'kickoff': sfx.whistle(); sfx.beep(true); banner('KICKOFF!', '#3dff8f', false, 1.1); voice.say('Kickoff!', 1); break;
    case 'serve': sfx.whistle(); break;
    case 'hit': sfx.hit(d.part === 'sh' ? 'shoulder' : d.part, d.power); break;
    case 'bounce': sfx.boing(d.v); break;
    case 'pop': sfx.boing(0.6); break;
    case 'orbspawn': sfx.chime(); toast('⭐ Power-up in the middle! Hit it with the ball or your body.'); voice.say('Power up!', 0); break;
    case 'power': {
      const P = POWER[d.type]; sfx.chime(); banner(P.label + '!', P.color, false, 1.5); popChips();
      voice.say(P.label.toLowerCase().replace('multi-ball', 'multi ball') + '! ' + name(d.owner) + '!', 1); break;
    }
    case 'fxend': if (!d.silent) sfx.fxEnd(); break;
    case 'tensec': voice.say('Ten seconds left!', 2); sfx.beep(false); break;
    case 'timeup': sfx.whistle(); break;
    case 'sudden': banner('SUDDEN DEATH!', '#ff4d63', false, 2); voice.say('It is tied! Sudden death! Next goal wins!', 1); break;
    case 'goal': {
      sfx.horn(); sfx.cheer(1); banner('GOAL!', COL[d.scorer], false, 2.2); pop(d.scorer);
      const s = d.score, lead = s[d.scorer] - s[1 - d.scorer];
      voice.say(d.own ? 'Own goal! ' + name(d.scorer) + ' says thank you!' : pick(['GOAL! ' + name(d.scorer) + ' scores!', 'What a headbutt! ' + name(d.scorer) + ' scores!', 'GOAL! Unbelievable from ' + name(d.scorer) + '!']), 1);
      if (!d.winner && d.winner !== 0) { if (lead === 0) voice.say('All tied up!', 2); else if (lead === 1 && s[d.scorer] > 0) voice.say(name(d.scorer) + ' takes the lead!', 2); }
      break; }
    case 'over': {
      sfx.fanfare(); sfx.cheer(1.3); sfx.ambience(0); const w = d.winner;
      $('overWinner').textContent = name(w) + ' wins!'; $('overWinner').style.color = COL[w];
      $('overScore').innerHTML = '<span class="x">' + d.score[0] + '</span> : <span class="y">' + d.score[1] + '</span>';
      $('overBadge').textContent = game.sudden ? 'SUDDEN DEATH WINNER' : 'FULL TIME';
      const st = d.stats; $('overStats').textContent = 'Touches: P1 ' + st.hits[0] + ' · P2 ' + st.hits[1] + '   |   Power-ups: P1 ' + st.power[0] + ' · P2 ' + st.power[1] + '   |   Fastest ball: ' + Math.round(st.maxSpeed / 20) + ' km/h';
      voice.say(name(w) + ' wins the match! ' + d.score[0] + ' to ' + d.score[1] + '!', 1);
      setTimeout(() => { if (game.state === 'over') show('over'); }, 900); break; }
    case 'state': if (d === 'play') sfx.ambience(0.6); if (d === 'serve') { banner('GET READY', '#ffffff', true, 1.2); } break;
  }
}
function pop(i) { const el = $(i ? 's2' : 's1'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
let toastT = 0;
function toast(t) { $('hint').textContent = t; toastT = performance.now() + 3200; }

/* ---------- match flow ---------- */
function updateHint() {
  if (performance.now() < toastT) return;
  const h = mode === 'kb' ? 'P1: A / D move · W jump · S swing arms   |   P2: ← / → move · ↑ jump · ↓ swing arms' : 'Headbutt, bump and swat the ball into the OTHER player\'s goal. Hit glowing power-up orbs for chaos!';
  if ($('hint').textContent !== h) $('hint').textContent = h;
}
function beginMatch() {
  sfx.init(); sfx.startAmbience(); sfx.ambience(0.4); sfx.setEnabled(settings.sfx);
  show(null); $('lobby').classList.add('hidden'); setHud(true); $('s1').textContent = '0'; $('s2').textContent = '0';
  game.paused = false; game.start({ mode: settings.mode, fast: params.has('fast') });
  $('modeLbl').textContent = settings.mode === 'time60' ? '60 SECOND MATCH' : settings.mode === 'time90' ? '90 SECOND MATCH' : 'FIRST TO 5';
  toastT = 0; updateHint();
}
function stopCamera() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } video.srcObject = null; }
function toMenu() {
  game.reset(); game.paused = false; setHud(false); $('lobby').classList.add('hidden'); mode = 'menu'; bodies.forEach(b => { b.active = false; b.snap = true; b.avatar = null; }); stopCamera(); voice.stop(); sfx.ambience(0); show('menu');
}
async function playCam() {
  sfx.init(); show('loading'); $('loadTitle').textContent = 'Starting camera …'; $('loadMsg').textContent = 'Click "Allow" when your browser asks for the camera.';
  try {
    stopCamera(); stream = await startCamera(video);
    $('loadTitle').textContent = 'Loading body tracking …'; $('loadMsg').textContent = 'Downloading the tracking model (only the first time).';
    await tracker.init(m => { $('loadMsg').textContent = m; });
  } catch (e) {
    console.warn(e); const i = cameraErrorInfo(e); $('errTitle').textContent = i.title; $('errText').textContent = i.text; $('errTips').innerHTML = i.tips.map(t => '<li>' + t + '</li>').join(''); stopCamera(); show('error'); return;
  }
  mode = 'cam'; slots.reset(); camTargets = [null, null]; bodies.forEach(b => { b.avatar = null; b.active = false; b.snap = true; }); game.reset();
  show(null); $('lobby').classList.remove('hidden'); setHud(false); $('bPause').classList.add('hidden');
}
function playKeys() {
  sfx.init(); stopCamera(); mode = 'kb'; avatars = [new Avatar(0), new Avatar(1)]; bodies.forEach((b, i) => { b.avatar = avatars[i]; b.snap = true; b.active = true; });
  botMode = params.get('bot') || (settings.cpu ? '2' : 'none'); avatars[0].bot = botMode === 'both' || botMode === '1'; avatars[1].bot = botMode === 'both' || botMode === '2';
  beginMatch();
}
$('playCam').onclick = playCam; $('playKeys').onclick = playKeys; $('errRetry').onclick = playCam; $('errKeys').onclick = playKeys; $('errBack').onclick = toMenu;
$('lobbyStart').onclick = beginMatch; $('lobbyBack').onclick = toMenu;
$('rematch').onclick = () => { if (mode === 'menu') return; beginMatch(); }; $('overMenu').onclick = toMenu;
function pause(on) { if (game.state === 'idle' || game.state === 'over') return; game.paused = on; show(on ? 'pause' : null); if (on) voice.stop(); }
$('bPause').onclick = () => pause(true); $('resume').onclick = () => pause(false); $('pauseRematch').onclick = beginMatch; $('pauseMenu').onclick = toMenu;
document.addEventListener('visibilitychange', () => { if (document.hidden && (game.state === 'play' || game.state === 'countdown')) pause(true); });

/* ---------- keyboard ---------- */
addEventListener('keydown', e => {
  if (e.repeat && !['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { if (mode === 'kb') e.preventDefault(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') { if (game.paused) pause(false); else pause(true); return; }
  if (e.code === 'KeyR' && game.state === 'over') { beginMatch(); return; }
  if ((e.code === 'Enter' || e.code === 'Space') && !$('lobby').classList.contains('hidden')) { e.preventDefault(); beginMatch(); return; }
  if (mode !== 'kb') return;
  for (let i = 0; i < 2; i++) { const k = KEYMAP[i][e.code]; if (k) { avatars[i].in[k] = true; e.preventDefault(); } }
});
addEventListener('keyup', e => { if (mode !== 'kb') return; for (let i = 0; i < 2; i++) { const k = KEYMAP[i][e.code]; if (k) { avatars[i].in[k] = false; e.preventDefault(); } } });
addEventListener('blur', () => avatars.forEach(a => { a.in.l = a.in.r = a.in.jump = a.in.smash = false; }));

/* ---------- HUD ---------- */
let hudKey = '', chipKey = '';
function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function popChips() { chipKey = ''; }
function updateHud() {
  const s1 = String(game.score[0]), s2 = String(game.score[1]); if ($('s1').textContent !== s1) $('s1').textContent = s1; if ($('s2').textContent !== s2) $('s2').textContent = s2;
  const t = $('timer'); let txt, cls = 'timer';
  if (game.sudden) { txt = 'SUDDEN DEATH'; cls += ' sudden'; } else if (game.timed) { txt = fmt(game.clock); if (game.clock <= 10 && game.state === 'play') cls += ' low'; } else { txt = fmt(game.elapsed || 0).replace(/^(\d+):(\d+)$/, '$1:$2'); if (!game.elapsed) txt = '0:00'; else txt = Math.floor(game.elapsed / 60) + ':' + String(Math.floor(game.elapsed % 60)).padStart(2, '0'); }
  if (t.textContent !== txt) t.textContent = txt; if (t.className !== cls) t.className = cls;
  const parts = Object.keys(game.fx).map(k => k + game.fx[k].owner + Math.ceil(game.fx[k].until - game.t)).join('|');
  if (parts !== chipKey) {
    chipKey = parts;
    $('chips').innerHTML = Object.keys(game.fx).map(k => { const P = POWER[k], f = game.fx[k]; return '<div class="chip" style="--c:' + P.color + ';--o:' + COL[f.owner] + '"><i></i>' + P.icon + ' ' + P.label + ' <b>' + Math.ceil(f.until - game.t) + '</b></div>'; }).join('');
  }
}
function updateLobby() {
  for (let i = 0; i < 2; i++) { const el = $('who' + (i + 1)), on = bodies[i].active; el.classList.toggle('ok', on); const txt = 'P' + (i + 1) + (on ? ' ✓ ready' : ' – step into view'); if (el.textContent !== txt) el.textContent = txt; }
}

/* ---------- main loop ---------- */
let last = performance.now(), clock = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.0005, (ts - last) / 1000)); last = ts; clock += dt; const now = ts / 1000;
  resize();
  if (mode === 'cam') {
    let list = null, fresh = false;
    if (window.__poseOverride) { list = window.__poseOverride(now); fresh = true; } else { const r = tracker.detect(video); list = r.poses; fresh = r.fresh; }
    if (fresh) {
      const map = makeMapper(video.videoWidth || 1280, video.videoHeight || 720);
      camTargets = slots.assign((list || []).map(lm => poseToTargets(lm, map)).filter(Boolean), now);
    }
    bodies.forEach((b, i) => b.setTargets(camTargets[i], now)); bodies.forEach(b => b.step(dt, 28));
    if (!$('lobby').classList.contains('hidden')) updateLobby();
  } else if (mode === 'kb') {
    avatars.forEach((a, i) => { if (a.bot && game.state === 'play') a.think(dt, game.balls, 0.85); else if (a.bot) a.in.l = a.in.r = a.in.jump = a.in.smash = false; bodies[i].setTargets(a.update(dt), now); bodies[i].step(dt, 0); });
  } else bodies.forEach(b => { b.active = false; });
  game.update(dt, bodies);
  if (game.state !== 'idle') { updateHud(); updateHint(); }
  drawFrame(ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0) || ctx, { game, bodies, video, cam: mode === 'cam', t: clock, showGoals: true, prompts: mode === 'cam' && game.state !== 'idle' && game.state !== 'over' });
}
requestAnimationFrame(frame);
window.__hs = { game, bodies, get mode() { return mode; }, sfx, voice, settings };

// test / deep-link helper: ?demo=1 starts the keyboard demo straight away
if (params.has('demo')) playKeys();

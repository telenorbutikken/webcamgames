// Jungle Dash Cam – app controller
import { World } from './world.js';
import { BodyControl } from './body.js';
import { PoseTracker, startCamera, cameraErrorInfo } from './pose.js';
import { Sound } from './audio.js';
import { Voice, pick } from './voice.js';

const $ = id => document.getElementById(id);
const KEY = 'jungledash.settings', BEST = 'jungledash.best';
const settings = Object.assign({ music: true, sfx: true, voice: true, skel: true, sens: 'medium', vol: 0.45, hands: true, meter: false }, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { } };
let best = +localStorage.getItem(BEST) || 0;

const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
const world = new World($('scene'), { lowPower: isMobile });
const body = new BodyControl({ sensitivity: settings.sens, handsJump: settings.hands });
const tracker = new PoseTracker();
const sound = new Sound(), voice = new Voice();
const video = $('video');
let mode = 'keys', camOn = false, state = 'menu', o = null, lastLm = null;
let lostFor = 0, backFor = 0, autoPaused = false, overAt = 0, saidBest = false, practice = null, countT = 0, coinsSaid = 0;
window.__speed = 1;

// ---------- menu & settings ----------
function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
function fillMenu() {
  $('mBest').textContent = best;
  $('oMusic').checked = settings.music; $('oSfx').checked = settings.sfx; $('oVoice').checked = settings.voice;
  $('oSkel').checked = settings.skel; $('oHands').checked = settings.hands; $('oMeter').checked = settings.meter; $('oSens').value = settings.sens; $('oVol').value = settings.vol;
}
function applySound() { sound.sfxOn = settings.sfx; sound.setMusic(settings.music, settings.vol); voice.enabled = settings.voice; }
$('oMusic').onchange = e => { settings.music = e.target.checked; save(); applySound(); };
$('oSfx').onchange = e => { settings.sfx = e.target.checked; save(); applySound(); };
$('oVoice').onchange = e => { settings.voice = e.target.checked; save(); applySound(); };
$('oSkel').onchange = e => { settings.skel = e.target.checked; save(); };
$('oHands').onchange = e => { settings.hands = body.handsJump = e.target.checked; save(); };
$('oMeter').onchange = e => { settings.meter = e.target.checked; save(); };
$('oSens').onchange = e => { settings.sens = e.target.value; body.setSensitivity(settings.sens); save(); };
$('oVol').oninput = e => { settings.vol = +e.target.value; save(); applySound(); };
const say = (t, p = 2) => voice.say(t, p);

$('playCam').onclick = () => startCam();
$('playKeys').onclick = () => startRun('keys');
$('eRetry').onclick = () => startCam();
$('eKeys').onclick = () => startRun('keys');
$('pMenu').onclick = $('oMenu').onclick = () => toMenu();
$('again').onclick = () => restart();
$('resume').onclick = () => resume();
$('pauseBtn').onclick = () => pause('manual');
$('cSkip').onclick = () => { if (practice) { practice = null; beginCountdown(); } };

function unlockAudio() { sound.ensure(); applySound(); sound.click(); }
async function startCam() {
  unlockAudio(); say('Get ready!', 1);
  show('loading'); $('ldText').textContent = 'Starting camera …'; $('ldSub').textContent = 'Allow camera access when the browser asks.';
  try {
    if (!camOn) { await startCamera(video); camOn = true; }
    if (!window.__poseOverride) await tracker.init('lite', s => { $('ldText').textContent = s; $('ldSub').textContent = 'The first start downloads the body model (~6 MB).'; });
  } catch (e) {
    console.error(e);
    const info = camOn ? { title: 'Body tracking could not start', text: 'The body tracking model failed to load. Check your internet connection and try again.', tips: ['Reload the page', 'Use the latest Chrome or Safari'] } : cameraErrorInfo(e);
    $('eTitle').textContent = info.title; $('eText').textContent = info.text; $('eTips').innerHTML = (info.tips || []).map(t => `<li>${t}</li>`).join('');
    show('error'); return;
  }
  mode = 'cam'; show(null); $('cam').classList.remove('hidden'); startCalibration();
}
function startCalibration() {
  state = 'calib'; world.reset(); hideOv(); $('calib').classList.remove('hidden'); $('hud').classList.remove('hidden');
  body.reset(); body.startCalibration(); practice = null;
  $('cStep').textContent = 'Calibration'; $('cTitle').textContent = 'Stand still in the middle'; $('cIcon').textContent = '🧍'; $('cSkip').classList.add('hidden');
  $('cText').textContent = 'Stand about 2 metres from the camera, so it sees you from your head down to your waist. Arms relaxed – hold still …';
  say('Stand in the middle, about two meters from the camera, and hold still.');
  if (settings.music) sound.startMusic();
}
const PRACTICE = [
  { title: 'Step LEFT', icon: '⬅️', text: 'Take one step to your left.', speak: 'Step left!', ok: o => o.lane === -1 },
  { title: 'Step RIGHT', icon: '➡️', text: 'Now one step to your right – past the middle.', speak: 'Step right!', ok: o => o.lane === 1 },
  { title: 'Back to the MIDDLE', icon: '⏺️', text: 'Step back to the middle.', speak: 'Back to the middle.', ok: o => o.lane === 0 },
  { title: 'JUMP!', icon: '⬆️', text: 'Do a little hop to clear logs – or raise both hands above your head.', speak: 'Jump!', ok: o => o.jump },
  { title: 'DUCK!', icon: '⬇️', text: 'Squat down quickly to slide under beams – then stand up again.', speak: 'Now duck!', ok: o => o.duckStart },
];
function setPractice(i) {
  practice = { i, doneAt: 0 }; const p = PRACTICE[i];
  $('cStep').textContent = `Practice ${i + 1} of ${PRACTICE.length}`; $('cTitle').textContent = p.title; $('cText').textContent = p.text; $('cIcon').textContent = p.icon;
  $('cSkip').classList.remove('hidden'); $('cRing').style.strokeDashoffset = 276.5; say(p.speak, 1);
}
function updateCalib(dt, now) {
  if (body.calibrating) {
    $('cRing').style.strokeDashoffset = 276.5 * (1 - (o.calibProgress || 0));
    if (!o.present) $('cText').textContent = 'We can’t see you yet – step back so your head, shoulders and waist are in the picture.';
    else $('cText').textContent = 'Great – now hold still for a moment …';
    return;
  }
  if (o.calibrated) { sound.beep(true); say('Calibrated! Let\'s practice the moves.'); setPractice(0); return; }
  if (!practice) return;
  if (practice.doneAt) { if (now - practice.doneAt > 600) { if (practice.i + 1 < PRACTICE.length) setPractice(practice.i + 1); else { practice = null; say(pick(['Perfect!', 'Great job!']), 1); beginCountdown(); } } return; }
  if (PRACTICE[practice.i].ok(o)) { practice.doneAt = now; sound.beep(true); $('cRing').style.strokeDashoffset = 0; $('cIcon').textContent = '✅'; }
}

function startRun(m) {
  unlockAudio(); mode = m;
  if (m === 'keys') { show(null); $('cam').classList.toggle('hidden', !camOn); $('hud').classList.remove('hidden'); world.reset(); if (settings.music) sound.startMusic(); beginCountdown(); }
}
function beginCountdown() {
  hideOv(); state = 'count'; countT = 3.0; $('count').classList.remove('hidden'); $('countN').textContent = '3'; sound.beep(false); lastCountShown = 3;
  if (o && mode === 'cam') world.setLane(o.lane);
}
let lastCountShown = 3;
function updateCount(dt) {
  countT -= dt; const n = Math.ceil(countT);
  if (n !== lastCountShown && n > 0) { lastCountShown = n; const el = $('countN'); el.textContent = n; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; sound.beep(false); }
  if (countT <= 0) { $('count').classList.add('hidden'); sound.beep(true); state = 'run'; autoPaused = false; if (world.dist < 1) say(pick(['Run!', 'Go go go!', 'Let\'s run!']), 1); else say('Go!', 1); }
}
function hideOv() { ['calib', 'count', 'paused', 'over'].forEach(id => $(id).classList.add('hidden')); }
function pause(why) {
  if (state !== 'run' && state !== 'count') return;
  state = 'paused'; autoPaused = why === 'lost'; hideOv(); $('paused').classList.remove('hidden');
  $('pTitle').textContent = autoPaused ? '👀 Come back into view!' : '⏸ Paused';
  $('pText').textContent = autoPaused ? 'The game paused because the camera can’t see you. Step back in front of the camera to continue.' : 'Take a breather.';
  $('resume').classList.toggle('hidden', autoPaused && mode === 'cam');
  if (autoPaused) say('Come back into view!', 1);
}
function resume() { if (state === 'paused') beginCountdown(); }
function restart() { world.reset(); saidBest = false; coinsSaid = 0; hideOv(); beginCountdown(); }
function toMenu() { state = 'menu'; hideOv(); sound.stopMusic(); voice.stop(); world.reset(); $('hud').classList.add('hidden'); $('cam').classList.add('hidden'); fillMenu(); show('menu'); }
function gameOver() {
  state = 'over'; overAt = performance.now();
  const score = scoreOf(); const nb = score > best;
  if (nb) { best = score; try { localStorage.setItem(BEST, String(best)); } catch (e) { } }
  setTimeout(() => {
    if (state !== 'over') return;
    $('oScore').textContent = score; $('oDist').textContent = Math.floor(world.dist); $('oCoins').textContent = world.coinsN; $('oBest').textContent = best;
    $('oNew').classList.toggle('hidden', !nb); $('oHint').classList.toggle('hidden', mode !== 'cam'); $('over').classList.remove('hidden');
  }, 900);
  say(`Game over! You ran ${Math.floor(world.dist)} meters${nb ? '. New record!' : '.'}`, 1);
}
const scoreOf = () => Math.floor(world.dist) + world.coinsN * 10;

// ---------- keyboard & touch ----------
addEventListener('keydown', e => {
  if (state === 'menu') return;
  const k = e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
  if (k === 'p' || k === 'P' || k === 'Escape') { if (state === 'paused') resume(); else pause('manual'); return; }
  if (state === 'over') { if ((k === ' ' || k === 'Enter') && performance.now() - overAt > 900) restart(); return; }
  if (state !== 'run') return;
  if (k === 'ArrowLeft' || k === 'a') world.moveLane(-1);
  if (k === 'ArrowRight' || k === 'd') world.moveLane(1);
  if (k === 'ArrowUp' || k === ' ' || k === 'w') world.jump();
  if (k === 'ArrowDown' || k === 's') world.slide();
});
let touch = null;
addEventListener('pointerdown', e => { if (e.target.closest('button,.card')) return; touch = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', e => {
  if (!touch || state !== 'run') { touch = null; return; }
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y; touch = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
  if (Math.abs(dx) > Math.abs(dy)) world.moveLane(dx > 0 ? 1 : -1); else if (dy < 0) world.jump(); else world.slide();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause('manual'); });
addEventListener('resize', () => { world.resize(); sizeCamOv(); });

// ---------- webcam overlay ----------
const camOv = $('camOv'), cc = camOv.getContext('2d');
function sizeCamOv() { const r = $('cam').getBoundingClientRect(); camOv.width = Math.round(r.width * devicePixelRatio); camOv.height = Math.round(r.height * devicePixelRatio); }
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawCam() {
  const W = camOv.width, H = camOv.height; cc.clearRect(0, 0, W, H);
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480, s = Math.max(W / vw, H / vh), dx = (W - vw * s) / 2, dy = (H - vh * s) / 2;
  const P = p => [W - (dx + p.x * vw * s), dy + p.y * vh * s];
  const B = body.base;
  if (B && !body.calibrating) { // neutral baseline guides
    const x = W - (dx + (1 - B.cx) * vw * s), y = dy + B.sy * vh * s; cc.strokeStyle = 'rgba(255,255,255,.4)'; cc.setLineDash([6, 6]); cc.lineWidth = 2 * devicePixelRatio;
    cc.beginPath(); cc.moveTo(x, 0); cc.lineTo(x, H); cc.moveTo(0, y); cc.lineTo(W, y); cc.stroke(); cc.setLineDash([]);
  }
  if (settings.meter && o && B) drawMeter(W, H);
  if (!lastLm || !settings.skel) return;
  cc.strokeStyle = o && o.duck ? '#4fc3ff' : '#ffcc22'; cc.lineWidth = 4 * devicePixelRatio; cc.lineCap = 'round'; cc.beginPath();
  for (const [i, j] of BONES) { const a = lastLm[i], b = lastLm[j]; if (!a || !b || (a.visibility ?? 1) < 0.5 || (b.visibility ?? 1) < 0.5) continue; const p = P(a), q = P(b); cc.moveTo(p[0], p[1]); cc.lineTo(q[0], q[1]); }
  cc.stroke();
  if (lastLm[0] && (lastLm[0].visibility ?? 1) > 0.5) { const [x, y] = P(lastLm[0]); cc.fillStyle = '#fff'; cc.beginPath(); cc.arc(x, y, 6 * devicePixelRatio, 0, 7); cc.fill(); }
}
// debug: vertical jump signal (rise above neutral) with the jump / re-arm thresholds
let jumpFlash = 0;
function drawMeter(W, H) {
  const S = body.s, d = devicePixelRatio, x = 10 * d, w = 14 * d, top = 32 * d, h = H - top - 24 * d, range = 0.5;
  const yOf = v => top + h / 2 - Math.max(-range, Math.min(range, v)) / range * (h / 2);
  cc.fillStyle = 'rgba(0,0,0,.45)'; cc.fillRect(x, top, w, h);
  cc.fillStyle = performance.now() < jumpFlash ? '#4cff7a' : o.dy > 0 ? '#ffcc22' : '#4fc3ff';
  const y0 = yOf(0), y1 = yOf(o.dy); cc.fillRect(x, Math.min(y0, y1), w, Math.abs(y1 - y0) || 1);
  cc.fillStyle = '#fff'; cc.fillRect(x - 3 * d, yOf(S.jump), w + 6 * d, 2 * d); cc.fillRect(x - 3 * d, yOf(-S.duck), w + 6 * d, 2 * d);
  cc.fillStyle = 'rgba(255,255,255,.5)'; cc.fillRect(x, y0, w, 1 * d);
  cc.font = `${10 * d}px sans-serif`; cc.fillStyle = '#fff';
  cc.fillText(`rise ${(o.dy * 100).toFixed(0)}%  speed ${(o.vy || 0).toFixed(1)}${body.jumpSrc ? '  last: ' + body.jumpSrc : ''}${o.handsUp ? '  🙌' : ''}`, x + w + 6 * d, top + 10 * d);
}
let actUntil = 0;
function flashAct(icon) { $('camAct').textContent = icon; $('camAct').style.opacity = 1; actUntil = performance.now() + 500; }

// ---------- main loop ----------
let last = performance.now(), hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, (now - last) / 1000); last = now;
  // body tracking
  if (mode === 'cam' && state !== 'menu') {
    let lm = null, fresh = false;
    if (window.__poseOverride) { lm = window.__poseOverride(now / 1000); fresh = true; }
    else { const r = tracker.detect(video); lm = r.lm; fresh = r.fresh; }
    if (fresh) {
      lastLm = lm; o = body.update(lm, now / 1000, (video.videoWidth || 4) / (video.videoHeight || 3));
      document.querySelectorAll('.cam-lanes i').forEach(el => el.classList.toggle('on', +el.dataset.l === o.lane));
      if (o.jump) { flashAct(body.jumpSrc === 'hands' ? '🙌' : '⬆️'); jumpFlash = performance.now() + 300; } if (o.duckStart) flashAct('⬇️');
    } else if (o) o = { ...o, jump: false, duckStart: false, laneChanged: false, calibrated: false };
    if (o) {
      if (state === 'calib') updateCalib(rdt, now);
      else if (state === 'run') {
        if (o.laneChanged) world.setLane(o.lane);
        if (o.jump) world.jump();
        world.setDuck(o.duck);
        lostFor = o.present ? 0 : lostFor + rdt; if (lostFor > 0.6) pause('lost');
      } else if (state === 'paused' && autoPaused) { backFor = o.present ? backFor + rdt : 0; if (backFor > 0.6) { backFor = 0; say('Welcome back!', 1); beginCountdown(); } }
      else if (state === 'over' && o.jump && now - overAt > 1500) restart();
    }
    if (now > actUntil) $('camAct').style.opacity = 0;
    drawCam();
  }
  if (state === 'count') updateCount(rdt);
  if (state === 'run' || state === 'over') world.step(rdt * (window.__speed || 1));
  // world events
  for (const ev of world.events.splice(0)) {
    if (ev === 'lane') sound.lane(); else if (ev === 'jump') sound.jump(); else if (ev === 'slide') sound.slide();
    else if (ev === 'coin') { sound.coin(); if (world.coinsN >= coinsSaid + 50) { coinsSaid += 50; say(`${coinsSaid} coins!`, 0); } }
    else if (ev.startsWith('milestone:')) { sound.speedUp(); say(`${ev.split(':')[1]} meters! ${pick(['Faster!', 'Keep going!', 'Speed up!', 'Nice run!'])}`, 0); }
    else if (ev === 'crash') { sound.crash(); gameOver(); }
  }
  if (state === 'run' && !saidBest && best > 0 && scoreOf() > best) { saidBest = true; say('New record!', 1); }
  if (now - hudT > 100) { hudT = now; $('hScore').textContent = scoreOf(); $('hDist').textContent = Math.floor(world.dist); $('hCoins').textContent = world.coinsN; $('hBest').textContent = Math.max(best, state === 'over' ? 0 : scoreOf()); }
  world.render();
}

window.__jd = { world, body, get state() { return state; }, get o() { return o; }, startRun, startCam, settings };
fillMenu(); applySound(); sizeCamOv(); requestAnimationFrame(frame);
new ResizeObserver(sizeCamOv).observe($('cam'));

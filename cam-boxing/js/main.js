// Cam Boxing – app controller
import { Arena } from './arena.js';
import { BoxerControl, PlayerAssigner } from './boxing.js';
import { Match, Bot } from './game.js';
import { PoseTracker, startCamera, cameraErrorInfo } from './pose.js';
import { Sound } from './audio.js';
import { Voice, pick } from './voice.js';

const $ = id => document.getElementById(id);
const KEY = 'camboxing.settings';
const settings = Object.assign({ p2: 'human', ai: 'normal', sens: 'medium', rounds: 3, time: 60, vol: 0.5, sfx: true, voice: true, skel: true }, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { } };
const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
const arena = new Arena($('scene'), { lowPower: isMobile });
const tracker = new PoseTracker(), assigner = new PlayerAssigner();
const boxers = [new BoxerControl({ sensitivity: settings.sens }), new BoxerControl({ sensitivity: settings.sens })];
const sound = new Sound(), voice = new Voice(), video = $('video');
let match = null, bot = null, mode = 'keys', camOn = false, state = 'menu', paused = false, autoPaused = false;
let ctl = [blank(), blank()], poses = [null, null], phaseT = 0, lost = [0, 0], back = 0, said10 = false, rematchT = 0;
function blank() { return { present: false, punches: [], block: false, dodge: 0, dodgeActive: false, handsUp: false, readyProgress: 0 }; }
const humans = () => settings.p2 === 'cpu' ? [0] : [0, 1];
const say = (t, p = 1) => voice.say(t, p);
const nameOf = i => i === 1 && settings.p2 === 'cpu' ? 'COMPUTER' : `PLAYER ${i + 1}`;
const spoken = i => i === 1 && settings.p2 === 'cpu' ? 'the computer' : `player ${i + 1}`;

// ---------- menu ----------
function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
function fillMenu() {
  $('oP2').value = settings.p2; $('oAI').value = settings.ai; $('oSens').value = settings.sens; $('oRounds').value = settings.rounds; $('oTime').value = settings.time;
  $('oVol').value = settings.vol; $('oSfx').checked = settings.sfx; $('oVoice').checked = settings.voice; $('oSkel').checked = settings.skel;
}
function applySound() { sound.sfxOn = settings.sfx; sound.setMusic(true, settings.vol); voice.enabled = settings.voice; }
const bind = (id, k, f = v => v, prop = 'value') => $(id).addEventListener(prop === 'checked' ? 'change' : 'input', e => { settings[k] = f(e.target[prop]); save(); applySound(); boxers.forEach(b => b.setSensitivity(settings.sens)); });
bind('oP2', 'p2'); bind('oAI', 'ai'); bind('oSens', 'sens'); bind('oRounds', 'rounds', Number); bind('oTime', 'time', Number); bind('oVol', 'vol', Number);
bind('oSfx', 'sfx', v => v, 'checked'); bind('oVoice', 'voice', v => v, 'checked'); bind('oSkel', 'skel', v => v, 'checked');
$('playCam').onclick = () => startCam(); $('playKeys').onclick = () => startKeys();
$('eRetry').onclick = () => startCam(); $('eKeys').onclick = () => startKeys();
$('pMenu').onclick = $('oMenu').onclick = $('rdBack').onclick = () => toMenu();
$('again').onclick = () => newMatch(); $('resume').onclick = () => resume(); $('pauseBtn').onclick = () => pause(false);

function unlock() { sound.ensure(); applySound(); sound.click(); sound.startCrowd(); }
async function startCam() {
  unlock(); say('Welcome to Cam Boxing!');
  show('loading'); $('ldText').textContent = 'Starting camera …'; $('ldSub').textContent = 'Allow camera access when the browser asks.';
  try {
    if (!camOn) { await startCamera(video); camOn = true; }
    if (!window.__poseOverride) await tracker.init(s => { $('ldText').textContent = s; $('ldSub').textContent = 'The first start downloads the body model (~6 MB).'; });
  } catch (e) {
    console.error(e);
    const info = camOn ? { title: 'Body tracking could not start', text: 'The body tracking model failed to load. Check your internet connection and try again.', tips: ['Reload the page', 'Use the latest Chrome'] } : cameraErrorInfo(e);
    $('eTitle').textContent = info.title; $('eText').textContent = info.text; $('eTips').innerHTML = (info.tips || []).map(t => `<li>${t}</li>`).join(''); show('error'); return;
  }
  mode = 'cam'; show(null); assigner.reset(); assigner.single = settings.p2 === 'cpu'; boxers.forEach(b => b.reset());
  $('cam').classList.remove('hidden'); $('cam').classList.add('big'); sizeCamOv();
  state = 'ready'; $('ready').classList.remove('hidden'); $('rd2').classList.toggle('hidden', settings.p2 === 'cpu');
  say(settings.p2 === 'cpu' ? 'Raise both hands to get ready.' : 'Both players, raise both hands to get ready.');
}
function startKeys() { unlock(); mode = 'keys'; show(null); $('cam').classList.toggle('hidden', !camOn); newMatch(); }
function newMatch() {
  match = new Match({ rounds: settings.rounds, roundTime: settings.time }); bot = settings.p2 === 'cpu' ? new Bot(settings.ai) : null;
  ['over', 'ready', 'paused'].forEach(id => $(id).classList.add('hidden')); $('cam').classList.remove('big'); sizeCamOv();
  $('hud').classList.remove('hidden'); $('n1').textContent = nameOf(0); $('n2').textContent = nameOf(1);
  arena.boxers.forEach(b => b.setKO(false)); paused = false; startIntro();
}
function startIntro() { state = 'intro'; phaseT = 0; said10 = false; arena.boxers.forEach(b => b.setKO(false)); announce(`ROUND ${match.round}`); say(match.round === match.rounds && match.rounds > 1 ? 'Final round!' : `Round ${match.round}!`); }
function toMenu() { state = 'menu'; paused = false; ['over', 'ready', 'paused'].forEach(id => $(id).classList.add('hidden')); $('hud').classList.add('hidden'); $('cam').classList.add('hidden'); voice.stop(); fillMenu(); show('menu'); }
function pause(auto, who) {
  if (!['intro', 'fight'].includes(state) || paused) return;
  paused = true; autoPaused = auto; $('paused').classList.remove('hidden');
  $('pTitle').textContent = auto ? `👀 ${nameOf(who)}, come back!` : '⏸ Paused';
  $('pText').textContent = auto ? 'The camera can’t see you. Step back into view to continue the fight.' : 'Take a breather.';
  $('resume').classList.toggle('hidden', auto);
  if (auto) say(`${spoken(who)}, step back into view!`);
}
function resume() { if (!paused) return; paused = false; autoPaused = false; $('paused').classList.add('hidden'); if (state === 'fight') { announce('FIGHT!'); sound.bell(1); } }
let annTimer = 0;
function announce(text, small = false) { const a = $('announce'); a.textContent = text; a.classList.toggle('small', small); a.classList.remove('show'); void a.offsetWidth; a.classList.add('show'); }

// ---------- keyboard (both players) ----------
const KB = [
  { jabL: 'a', jabR: 's', hook: 'd', upper: 'w', block: 'e', dl: 'z', dr: 'x' },
  { jabL: 'j', jabR: 'k', hook: 'l', upper: 'i', block: 'o', dl: 'n', dr: 'm' },
];
const held = {}, kbQueue = [[], []], kbDodge = [{ d: 0, t: -9 }, { d: 0, t: -9 }];
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'p' || k === 'escape') { if (paused) resume(); else pause(false); return; }
  if (state === 'matchOver' && k === 'enter') { newMatch(); return; }
  if (held[k]) return; held[k] = true;
  KB.forEach((m, i) => {
    if (i === 1 && settings.p2 === 'cpu') return;
    if (k === m.jabL) kbQueue[i].push({ arm: 'L', type: 'jab' }); if (k === m.jabR) kbQueue[i].push({ arm: 'R', type: 'jab' });
    if (k === m.hook) kbQueue[i].push({ arm: 'R', type: 'hook' }); if (k === m.upper) kbQueue[i].push({ arm: 'L', type: 'uppercut' });
    if (k === m.dl || k === m.dr) kbDodge[i] = { d: k === m.dl ? -1 : 1, t: performance.now() / 1000 };
  });
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); held[k] = false; KB.forEach((m, i) => { if ((k === m.dl && kbDodge[i].d === -1) || (k === m.dr && kbDodge[i].d === 1)) kbDodge[i].d = 0; }); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(false); });
addEventListener('resize', () => { arena.resize(); sizeCamOv(); });

// ---------- camera overlay ----------
const camOv = $('camOv'), cc = camOv.getContext('2d');
function sizeCamOv() { requestAnimationFrame(() => { const r = $('cam').getBoundingClientRect(); camOv.width = Math.round(r.width * devicePixelRatio); camOv.height = Math.round(r.height * devicePixelRatio); }); }
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [0, 11], [0, 12]];
const COLORS = ['#ff4d63', '#4d8dff'];
function drawCam() {
  const W = camOv.width, H = camOv.height, d = devicePixelRatio; cc.clearRect(0, 0, W, H);
  const vw = video.videoWidth || 1280, vh = video.videoHeight || 720, s = Math.max(W / vw, H / vh), dx = (W - vw * s) / 2, dy = (H - vh * s) / 2;
  const P = p => [W - (dx + p.x * vw * s), dy + p.y * vh * s];
  if (settings.p2 !== 'cpu') { cc.strokeStyle = 'rgba(255,255,255,.35)'; cc.setLineDash([6 * d, 6 * d]); cc.lineWidth = 2 * d; cc.beginPath(); cc.moveTo(W / 2, 0); cc.lineTo(W / 2, H); cc.stroke(); cc.setLineDash([]); }
  poses.forEach((p, i) => {
    if (!p) return; const lm = p.lm, c = ctl[i];
    if (settings.skel) {
      cc.strokeStyle = COLORS[i]; cc.lineWidth = 4 * d; cc.lineCap = 'round'; cc.beginPath();
      for (const [a, b] of BONES) { if ((lm[a].visibility ?? 1) < 0.5 || (lm[b].visibility ?? 1) < 0.5) continue; const A = P(lm[a]), B = P(lm[b]); cc.moveTo(A[0], A[1]); cc.lineTo(B[0], B[1]); }
      cc.stroke();
      for (const w of [15, 16]) if ((lm[w].visibility ?? 1) > 0.5) { const [x, y] = P(lm[w]); cc.fillStyle = COLORS[i]; cc.beginPath(); cc.arc(x, y, 9 * d, 0, 7); cc.fill(); cc.strokeStyle = '#fff'; cc.lineWidth = 2 * d; cc.stroke(); }
    }
    const [hx, hy] = P(lm[0]); cc.font = `900 ${13 * d}px sans-serif`; cc.textAlign = 'center'; cc.fillStyle = COLORS[i];
    cc.fillText(`P${i + 1}${c.block ? ' 🛡️' : ''}${c.dodgeActive ? ' ↔️' : ''}`, hx, Math.max(16 * d, hy - 30 * d));
  });
}

// ---------- HUD ----------
const chain = [{ t: 0, text: '' }, { t: 0, text: '' }];
function tag(i, text) { chain[i] = { t: performance.now() + 900, text }; }
function hud() {
  if (!match) return;
  for (const i of [0, 1]) {
    $('hp' + (i + 1)).style.width = match.health[i] + '%'; $('hpd' + (i + 1)).style.width = match.health[i] + '%';
    $('w' + (i + 1)).textContent = '🥊'.repeat(match.wins[i]) || ' ';
    const c = ctl[i]; $('t' + (i + 1)).textContent = performance.now() < chain[i].t ? chain[i].text : c.block ? '🛡️ BLOCK' : c.dodgeActive ? '↔️ DODGE' : '';
  }
  $('hRound').textContent = `ROUND ${match.round} / ${match.rounds}`; const tl = Math.ceil(match.time); $('hTime').textContent = tl; $('hTime').classList.toggle('low', tl <= 10);
}
function showOver() {
  const w = match.matchWinner;
  $('oTitle').textContent = w == null ? 'It’s a draw!' : `${nameOf(w).replace(/^./, c => c)} wins!`;
  $('oSub').textContent = `Rounds won: ${match.wins[0]} – ${match.wins[1]}`;
  const S = match.stats, row = (l, k) => `<tr><td>${l}</td><td>${S[0][k]}</td><td>${S[1][k]}</td></tr>`;
  $('oStats').innerHTML = row('Punches thrown', 'thrown') + row('Punches landed', 'landed') + row('Punches blocked', 'blocked') + row('Punches dodged', 'dodged') + `<tr><td>Damage dealt</td><td>${Math.round(S[0].dmg)}</td><td>${Math.round(S[1].dmg)}</td></tr>`;
  $('oHint').classList.toggle('hidden', mode !== 'cam'); $('over').classList.remove('hidden'); rematchT = 0;
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
  // 1) inputs
  const next = [blank(), blank()];
  if (mode === 'cam' && state !== 'menu') {
    let list = null, fresh = false;
    if (window.__poseOverride) { list = window.__poseOverride(t); fresh = true; } else { const r = tracker.detect(video); list = r.poses; fresh = r.fresh; }
    if (fresh) {
      assigner.single = settings.p2 === 'cpu';
      poses = assigner.assign(list || [], t);
      for (const i of humans()) next[i] = boxers[i].update(poses[i], t, (video.videoWidth || 16) / (video.videoHeight || 9));
    } else for (const i of humans()) next[i] = { ...ctl[i], punches: [] };
    drawCam();
  }
  for (const i of [0, 1]) {
    if (kbQueue[i].length) next[i].punches.push(...kbQueue[i].splice(0).map(p => ({ ...p, power: 1 })));
    if (held[KB[i].block]) next[i].block = true;
    if (kbDodge[i].d) { next[i].dodge = kbDodge[i].d; next[i].dodgeActive = t - kbDodge[i].t < 0.9; }
  }
  if (bot && match) { const b = bot.update(dt, t, match, 1); next[1] = { ...next[1], ...b, present: true }; }
  ctl = next;

  // 2) states
  if (state === 'ready') {
    let all = true;
    for (const i of humans()) {
      const b = boxers[i], el = $('rd' + (i + 1)), c = ctl[i];
      $('rp' + (i + 1)).style.width = (b.calibrated ? 100 : (c.readyProgress || 0) * 100) + '%';
      $('rs' + (i + 1)).textContent = b.calibrated ? '✓ Ready!' : !c.present ? (i === 0 ? 'Step in on the left' : 'Step in on the right') : c.handsUp ? 'Hold it …' : 'Raise both hands!';
      if (b.calibrated && !el.classList.contains('ok')) { el.classList.add('ok'); sound.beep(true); say(`${spoken(i)} ready!`, 0); }
      all = all && b.calibrated;
    }
    if (all) { document.querySelectorAll('.rd').forEach(e => e.classList.remove('ok')); newMatch(); }
  }
  const fighting = state === 'intro' || state === 'fight';
  if (fighting && mode === 'cam') { // pause if a camera player leaves the picture
    for (const i of humans()) { lost[i] = ctl[i].present ? 0 : lost[i] + dt; if (!paused && lost[i] > 0.7) pause(true, i); }
    if (paused && autoPaused) { back = humans().every(i => ctl[i].present) ? back + dt : 0; if (back > 0.6) { back = 0; say('Fight!'); resume(); } }
  }
  if (!paused && match) {
    if (state === 'intro') { phaseT += dt; if (phaseT > 1.8) { state = 'fight'; match.start(); announce('FIGHT!'); sound.bell(1); sound.cheer(1); say('Fight!'); } }
    if (state === 'fight') {
      for (const i of [0, 1]) for (const p of ctl[i].punches) if (match.punch(i, p.type, p.power, t)) { arena.boxers[i].throw(p.arm, p.type); sound.whoosh(); }
      match.step(dt, t, ctl);
      if (!said10 && match.time <= 10 && match.state === 'fight') { said10 = true; say('Ten seconds left!', 0); }
    }
    if (state === 'roundEnd' || state === 'matchOver') phaseT += dt;
    if (state === 'roundEnd' && phaseT > 3.5) { match.nextRound(); startIntro(); }
    if (state === 'matchOver' && phaseT > 2.5 && $('over').classList.contains('hidden')) showOver();
  }
  // rematch: both camera players raise their hands
  if (state === 'matchOver' && mode === 'cam' && !$('over').classList.contains('hidden')) { rematchT = humans().every(i => ctl[i].handsUp) ? rematchT + dt : 0; if (rematchT > 0.8) newMatch(); }

  // 3) match events → arena, sound, voice
  if (match) for (const ev of match.events.splice(0)) {
    const d = 1 - (ev.p ?? 0);
    if (ev.kind === 'hit') {
      arena.boxers[d].hit(ev.type === 'uppercut' ? 1.4 : ev.type === 'hook' ? 1.15 : 0.8); arena.spark(d, '#ffd23d'); arena.shake = ev.type === 'jab' ? 0.3 : 0.7;
      sound.punch(ev.type === 'jab' ? 0.8 : 1.15); sound.cheer(ev.type === 'jab' ? 0.2 : 0.6); arena.cheer(ev.type === 'jab' ? 0.2 : 0.6);
      tag(ev.p, ev.type === 'jab' ? '👊 JAB' : ev.type === 'hook' ? '💥 HOOK' : '🚀 UPPERCUT');
      if (ev.combo >= 3) { announce(`${ev.combo} HIT COMBO!`, true); if (ev.combo === 3 || ev.combo === 5) say(pick(['What a combo!', 'Combo!', 'Unstoppable!']), 0); }
      else if (ev.type === 'uppercut' && Math.random() < 0.4) say(pick(['What an uppercut!', 'Huge uppercut!']), 0);
    }
    if (ev.kind === 'block') { sound.block(); tag(d, '🛡️ BLOCKED'); if (Math.random() < 0.15) say('Blocked!', 0); }
    if (ev.kind === 'dodge') { sound.whoosh(); tag(d, '↔️ DODGED'); arena.cheer(0.3); if (Math.random() < 0.25) say(pick(['Nice dodge!', 'Missed!']), 0); }
    if (ev.kind === 'ko') { state = match.state; phaseT = 0; arena.boxers[1 - ev.winner].setKO(true); sound.ko(); arena.cheer(2); announce('K.O.!'); say(`Knockout! ${spoken(ev.winner)} wins the round!`); }
    if (ev.kind === 'time') { state = match.state; phaseT = 0; sound.bell(2); announce(ev.winner == null ? 'DRAW' : 'TIME!'); say(ev.winner == null ? 'Time! This round is a draw.' : `Time! ${spoken(ev.winner)} wins the round.`); }
    if (ev.kind === 'matchOver') { setTimeout(() => say(ev.winner == null ? 'The match is a draw!' : `${spoken(ev.winner)} is the champion!`), 2200); }
  }
  // 4) avatars mirror the controls
  for (const i of [0, 1]) { arena.boxers[i].state.block = ctl[i].block; arena.boxers[i].state.dodge = ctl[i].dodgeActive ? (i === 0 ? -1 : 1) * ctl[i].dodge : 0; }
  hud(); arena.update(dt);
}

window.__cb = { get match() { return match; }, get state() { return state; }, get ctl() { return ctl; }, get paused() { return paused; }, boxers, arena, settings, startCam, startKeys };
fillMenu(); applySound(); requestAnimationFrame(frame);

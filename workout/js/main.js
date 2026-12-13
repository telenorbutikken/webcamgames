import { EXERCISES, PROGRAMS, expandProgram, estimateSeconds, checkVisibility, GET_READY } from './exercises.js';
import { TRACKS, AudioEngine, SynthLoop, FileLoop, SFX } from './music.js';
import { Voice, PHRASES } from './voice.js';
import { PoseTracker, startCamera, cameraErrorInfo } from './pose.js';
import { DEMOS, poseAt, drawFigure } from './figure.js';

const $ = s => document.querySelector(s);
const LS = { set: 'workout.settings', custom: 'trening.custom', hist: 'trening.history', rec: 'trening.records' };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const settings = Object.assign({ program: 'kort5', track: 'pulslooft', musicVol: 0.6, voice: true, voiceURI: '', voiceVol: 1, sfx: true, skeleton: true, weight: 75, model: 'full' }, load(LS.set, {}));
const saveSettings = () => save(LS.set, settings);
let custom = load(LS.custom, { rest: 20, items: [{ ex: 'knebooy', amount: 12, sets: 2 }, { ex: 'jacks', amount: 20, sets: 2 }, { ex: 'planke', amount: 30, sets: 1 }] });

const audio = new AudioEngine();
const voice = new Voice();
const tracker = new PoseTracker();
const video = $('#video');
let cameraStream = null, music = null, mp3 = null;
voice.onBusy = busy => audio.setDuck(busy);

function applyAudioSettings() {
  audio.sfxOn = settings.sfx; voice.enabled = settings.voice; voice.voiceURI = settings.voiceURI; voice.volume = settings.voiceVol;
  if (audio.ctx) audio.setMusicVolume(musicMuted ? 0 : settings.musicVol);
}
let musicMuted = false;

// ---------- meny ----------
function currentProgram() {
  if (settings.program === 'custom') return { id: 'custom', name: 'Custom Workout', rest: Math.max(5, custom.rest | 0), items: custom.items };
  return PROGRAMS.find(p => p.id === settings.program) || PROGRAMS[0];
}
function renderPrograms() {
  const list = $('#programList'); list.innerHTML = '';
  const progs = [...PROGRAMS, { id: 'custom', name: 'Custom Workout', desc: 'Pick your own exercises, reps, sets and rest', items: custom.items, rest: custom.rest }];
  for (const p of progs) {
    const b = document.createElement('button');
    b.className = 'prog' + (settings.program === p.id ? ' selected' : '');
    const min = Math.round(estimateSeconds(p) / 60);
    b.innerHTML = `<b>${p.id === 'custom' ? '🛠 ' : ''}${esc(p.name)}</b><div class="meta">${esc(p.desc)}</div><div class="dur">⏱ approx. ${min} min · ${expandProgram(p).length} sets</div>`;
    b.onclick = () => { settings.program = p.id; saveSettings(); renderPrograms(); };
    list.appendChild(b);
  }
  $('#customBox').classList.toggle('hidden', settings.program !== 'custom');
  const p = currentProgram();
  $('#exPreview').innerHTML = p.items.map(it => { const e = EXERCISES[it.ex]; return e ? `<span class="chip">${esc(e.name)} ${it.amount}${e.type === 'hold' ? ' sec' : ''}${it.sets > 1 ? ' × ' + it.sets : ''}</span>` : ''; }).join('');
  if (settings.program === 'custom') renderCustom();
}
function renderCustom() {
  const tb = $('#customRows'); tb.innerHTML = '';
  $('#customRest').value = custom.rest;
  custom.items.forEach((it, i) => {
    const tr = document.createElement('tr');
    const opts = Object.values(EXERCISES).map(e => `<option value="${e.id}" ${e.id === it.ex ? 'selected' : ''}>${e.name}${e.view === 'side' ? ' (side view)' : ''}</option>`).join('');
    const unit = EXERCISES[it.ex].type === 'hold' ? 'sec' : EXERCISES[it.ex].unit;
    tr.innerHTML = `<td><select data-k="ex">${opts}</select></td><td><input type="number" data-k="amount" min="1" max="300" value="${it.amount}"> <small class="muted">${unit}</small></td>
      <td><input type="number" data-k="sets" min="1" max="10" value="${it.sets}"></td>
      <td><button class="mini" data-a="up" title="Move up">↑</button> <button class="mini" data-a="down" title="Move down">↓</button> <button class="mini" data-a="del" title="Remove">✕</button></td>`;
    tr.querySelectorAll('[data-k]').forEach(el => el.onchange = () => {
      const k = el.dataset.k; it[k] = k === 'ex' ? el.value : Math.max(1, parseInt(el.value) || 1);
      if (k === 'ex') it.amount = EXERCISES[it.ex].type === 'hold' ? 30 : 12;
      save(LS.custom, custom); renderPrograms();
    });
    tr.querySelectorAll('[data-a]').forEach(el => el.onclick = () => {
      const a = el.dataset.a;
      if (a === 'del' && custom.items.length > 1) custom.items.splice(i, 1);
      if (a === 'up' && i > 0) [custom.items[i - 1], custom.items[i]] = [custom.items[i], custom.items[i - 1]];
      if (a === 'down' && i < custom.items.length - 1) [custom.items[i + 1], custom.items[i]] = [custom.items[i], custom.items[i + 1]];
      save(LS.custom, custom); renderPrograms();
    });
    tb.appendChild(tr);
  });
  { const m = Math.max(1, Math.round(estimateSeconds(currentProgram()) / 60)); $("#customEst").textContent = `About ${m} ${m === 1 ? "minute" : "minutes"}`; }
}
$('#addRow').onclick = () => { custom.items.push({ ex: 'knebooy', amount: 12, sets: 1 }); save(LS.custom, custom); renderPrograms(); };
$('#customRest').onchange = e => { custom.rest = Math.max(5, Math.min(120, parseInt(e.target.value) || 20)); save(LS.custom, custom); renderPrograms(); };

function renderSettings() {
  const ts = $('#optTrack');
  ts.innerHTML = TRACKS.map(t => `<option value="${t.id}">${t.name} – ${t.style} (${t.bpm} BPM)</option>`).join('') +
    `<option value="mp3">🎵 Your own audio file (MP3 …)</option><option value="none">No music</option>`;
  ts.value = settings.track;
  $('#mp3Row').classList.toggle('hidden', settings.track !== 'mp3');
  $('#optMusicVol').value = settings.musicVol; $('#optVoice').checked = settings.voice; $('#optVoiceVol').value = settings.voiceVol;
  $('#optSfx').checked = settings.sfx; $('#optSkeleton').checked = settings.skeleton; $('#optWeight').value = settings.weight; $('#optModel').value = settings.model;
  renderVoices();
}
function renderVoices() {
  const sel = $('#optVoiceSel');
  if (!voice.supported) { sel.innerHTML = '<option>Speech is not supported in this browser</option>'; sel.disabled = true; $('#voiceNote').textContent = 'This browser does not support speech.'; return; }
  const en = voice.english(), others = voice.voices.filter(v => !en.includes(v));
  const opt = v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${esc(v.lang)})</option>`;
  sel.innerHTML = `<option value="">Automatic (best English voice)</option>` +
    (en.length ? `<optgroup label="English voices">${en.map(opt).join('')}</optgroup>` : '') +
    (others.length ? `<optgroup label="Other voices">${others.map(opt).join('')}</optgroup>` : '');
  sel.value = settings.voiceURI && voice.voices.some(v => v.voiceURI === settings.voiceURI) ? settings.voiceURI : '';
  const auto = voice.pick();
  $('#voiceNote').innerHTML = en.length ? `✅ English voice: ${esc(auto ? auto.name : en[0].name)}` :
    (voice.voices.length ? '⚠️ No English voice found – the browser default voice is used.' : 'Loading voices …');
}
voice.onVoices = () => { if ($('#menu').classList.contains('active')) renderVoices(); };
$('#optTrack').onchange = e => { settings.track = e.target.value; saveSettings(); renderSettings(); };
$('#optMusicVol').oninput = e => { settings.musicVol = +e.target.value; saveSettings(); applyAudioSettings(); };
$('#optVoice').onchange = e => { settings.voice = e.target.checked; saveSettings(); applyAudioSettings(); updateHudBtns(); };
$('#optVoiceSel').onchange = e => { settings.voiceURI = e.target.value; saveSettings(); applyAudioSettings(); renderVoices(); };
$('#optVoiceVol').oninput = e => { settings.voiceVol = +e.target.value; saveSettings(); applyAudioSettings(); };
$('#optSfx').onchange = e => { settings.sfx = e.target.checked; saveSettings(); applyAudioSettings(); };
$('#optSkeleton').onchange = e => { settings.skeleton = e.target.checked; saveSettings(); updateHudBtns(); };
$('#optWeight').onchange = e => { settings.weight = Math.max(30, Math.min(200, +e.target.value || 75)); saveSettings(); };
$('#optModel').onchange = e => { settings.model = e.target.value; saveSettings(); };
$('#testVoice').onclick = () => { applyAudioSettings(); const was = voice.enabled; voice.enabled = true; voice.say('Hi! I am your workout coach. Are you ready? Three, two, one, go!', 2); voice.enabled = was; };
$('#mp3File').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  $('#mp3Name').textContent = 'Loading …';
  try { const buf = await audio.ensure().decodeAudioData(await f.arrayBuffer()); mp3 = buf; $('#mp3Name').textContent = '✅ ' + f.name; }
  catch (err) { mp3 = null; $('#mp3Name').textContent = '❌ Could not read the file (try MP3, M4A or WAV)'; }
};
$('#showHelp').onclick = () => $('#helpModal').classList.remove('hidden');
$('#showHistory').onclick = () => { renderHistory(); $('#historyModal').classList.remove('hidden'); };
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('.modal').classList.add('hidden');
$('#clearHistory').onclick = () => { if (confirm('Delete all history and records?')) { localStorage.removeItem(LS.hist); localStorage.removeItem(LS.rec); renderHistory(); } };

function renderHistory() {
  const hist = load(LS.hist, []), rec = load(LS.rec, {});
  const totReps = hist.reduce((a, h) => a + (h.reps || 0), 0), totKcal = hist.reduce((a, h) => a + (h.kcal || 0), 0), totTime = hist.reduce((a, h) => a + (h.seconds || 0), 0);
  let html = `<div class="sum-stats"><div class="stat"><b>${hist.length}</b><span>Workouts</span></div><div class="stat"><b>${totReps}</b><span>Total reps</span></div><div class="stat"><b>${Math.round(totKcal)}</b><span>Total kcal</span></div><div class="stat"><b>${fmtTime(totTime)}</b><span>Training time</span></div></div>`;
  const recIds = Object.keys(rec).filter(id => EXERCISES[id]);
  html += '<h3>🏅 Personal records</h3>' + (recIds.length ? `<table class="hist-table"><thead><tr><th>Exercise</th><th>Best set</th><th>Most in one workout</th><th>Total</th></tr></thead><tbody>${recIds.map(id => { const e = EXERCISES[id], r = rec[id], u = e.type === 'hold' ? ' sec' : ''; return `<tr><td>${e.name}</td><td>${r.bestSet}${u}</td><td>${r.bestSession}${u}</td><td>${r.total}${u}</td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">No records yet.</p>');
  html += '<h3>🗓 Recent workouts</h3>' + (hist.length ? `<table class="hist-table"><thead><tr><th>Date</th><th>Workout</th><th>Time</th><th>Reps</th><th>Kcal</th></tr></thead><tbody>${hist.slice(0, 25).map(h => `<tr><td>${esc(h.date)}</td><td>${esc(h.program)}${h.complete ? '' : ' <small class="muted">(stopped)</small>'}</td><td>${fmtTime(h.seconds)}</td><td>${h.reps}</td><td>${Math.round(h.kcal)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No workouts yet – get going! 💪</p>');
  $('#historyBody').innerHTML = html;
}

function show(id) { for (const s of document.querySelectorAll('.screen')) if (!s.classList.contains('overlay-screen')) s.classList.toggle('active', s.id === id); }
function showError(info) {
  $('#errTitle').textContent = info.title; $('#errText').textContent = info.text;
  $('#errTips').innerHTML = (info.tips || []).map(t => `<li>${esc(t)}</li>`).join(''); show('errorScreen'); phase = 'menu';
}
$('#errRetry').onclick = () => startFlow();
$('#errMenu').onclick = () => toMenu();

// ---------- oppstart ----------
let phase = 'menu'; // menu | calib | workout | paused | summary
let W = null;
$('#startBtn').onclick = () => startFlow();
$('#againBtn').onclick = () => startFlow();
$('#sumMenu').onclick = () => toMenu();

async function startFlow() {
  audio.ensure(); applyAudioSettings();
  if (settings.track === 'mp3' && !mp3) { alert('Choose an audio file first, or pick one of the built-in tracks.'); return; }
  if (voice.supported && settings.voice) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
  try {
    if (!cameraStream || !cameraStream.active) {
      show('loading'); $('#loadingText').textContent = 'Starting the camera …'; $('#loadingSub').textContent = 'Click "Allow" if the browser asks for camera access.';
      cameraStream = await startCamera(video);
    }
  } catch (err) { return showError(cameraErrorInfo(err)); }
  try {
    show('loading'); $('#loadingSub').textContent = 'The first time this can take a few seconds.';
    await tracker.init(settings.model, t => $('#loadingText').textContent = t);
  } catch (err) {
    console.error(err);
    return showError({ title: 'Body tracking could not be loaded', text: 'Could not load MediaPipe from the internet. Check your connection.', tips: ['Reload the page and try again.', 'If you use an ad blocker or a strict firewall, try turning it off for this site.'] });
  }
  show('workout'); resize();
  startMusic();
  startCalibration();
}
function startMusic() {
  stopMusic();
  if (settings.track === 'none') return;
  if (settings.track === 'mp3' && mp3) music = new FileLoop(audio, mp3);
  else music = new SynthLoop(audio, TRACKS.find(t => t.id === settings.track) || TRACKS[0]);
  audio.setIntensity(false); music.start();
}
function stopMusic() { if (music) { music.stop(); music = null; } }

// ---------- kalibrering ----------
const calib = { p: 0 };
function startCalibration() {
  phase = 'calib'; calib.p = 0; W = null;
  const prog = currentProgram(), blocks = expandProgram(prog);
  $('#calib').classList.remove('hidden');
  $('#hudProgram').textContent = prog.name; $('#hudTime').textContent = '0:00'; $('#hudKcal').textContent = '0'; $('#hudReps').textContent = '0';
  buildProgress(blocks); setCounter(0, blocks[0], false);
  $('#phase').textContent = 'GET READY'; $('#phase').className = 'phase';
  $('#exName').textContent = blocks[0].ex.name; $('#exSet').textContent = 'First exercise'; $('#cue').textContent = blocks[0].ex.cue; $('#nextUp').textContent = '';
  $('#restRing').classList.add('hidden');
  demoId = blocks[0].ex.id;
  voice.say('Hi! Stand so your whole body is visible, and raise both hands above your head when you are ready.', 2);
}
$('#calibSkip').onclick = () => { if (phase === 'calib') startWorkout(); };
function updateCalib(lm, dt) {
  let status = 'Looking for you …', up = false;
  if (lm) {
    const n = lm[0], l = lm[15], r = lm[16];
    up = l.visibility > 0.5 && r.visibility > 0.5 && l.y < n.y - 0.03 && r.y < n.y - 0.03;
    const vis = checkVisibility(lm, 'full');
    status = up ? 'Keep your hands up …' : vis.ok ? 'Found you! 👍 Raise both hands' : vis.prompt;
  }
  calib.p = up ? calib.p + dt : Math.max(0, calib.p - dt * 2);
  $('#calibStatus').textContent = status;
  const f = Math.min(1, calib.p / 1.0);
  $('#ringFg').style.strokeDashoffset = String(276.5 * (1 - f));
  if (f >= 1) startWorkout();
}

function startWorkout() {
  $('#calib').classList.add('hidden');
  const prog = currentProgram();
  W = { prog, blocks: expandProgram(prog), idx: 0, phase: 'prep', t: 0, dur: 0, elapsed: 0, kcal: 0, reps: 0, results: [], counter: null,
    count: 0, holdT: 0, lastRepT: 0, said: {}, visBad: 0, lastPromptSpeak: -99, lastTipSpeak: -99, invalidT: 0, workT: 0, stuckSaid: false, lastBeep: null };
  phase = 'workout';
  enterPrep(true);
}
function blockLabel(b) { return b.sets > 1 ? `Set ${b.set} of ${b.sets}` : ''; }
function amountText(b) { return b.ex.type === 'hold' ? `${b.amount} seconds` : `${b.amount} ${b.ex.unit === 'knees' ? 'knees' : 'reps'}`; }

function enterPrep(first) {
  const b = W.blocks[W.idx], prev = W.blocks[W.idx - 1];
  const sideSwitch = b.ex.view === 'side' && (!prev || prev.ex.view !== 'side');
  W.phase = 'prep'; W.t = 0; W.said = {};
  W.isRest = !first;
  W.dur = (first ? GET_READY : Math.max(8, W.prog.rest)) + (sideSwitch ? 4 : 0);
  audio.setIntensity(first); document.body.classList.toggle('resting', !first);
  $('#phase').textContent = first ? 'GET READY' : 'REST'; $('#phase').className = 'phase' + (first ? '' : ' rest');
  $('#exName').textContent = first ? b.ex.name : 'Breathe';
  $('#exSet').textContent = first ? blockLabel(b) : '';
  $('#cue').textContent = b.ex.cue;
  $('#nextUp').innerHTML = `${first ? 'First' : 'Next'}: <b>${esc(b.ex.name)}</b> – ${amountText(b)}${b.sets > 1 ? ' (' + blockLabel(b).toLowerCase() + ')' : ''}`;
  $('#restRing').classList.remove('hidden');
  demoId = b.ex.id;
  setCounter(0, b, false); showPrompt(null);
  updateProgress();
  const setTxt = b.sets > 1 ? ` Set ${b.set} of ${b.sets}.` : '';
  const sideTxt = sideSwitch ? ' Get down with your side to the camera.' : '';
  if (first) voice.say(`First exercise: ${b.ex.name}. ${amountText(b)}.${setTxt}${sideTxt}`, 2);
  else voice.say(`Rest for ${Math.round(W.dur)} seconds. ${PHRASES.rest()} Next up: ${b.ex.name}, ${amountText(b)}.${setTxt}${sideTxt}`, 2);
}
function enterWork() {
  const b = W.blocks[W.idx];
  W.phase = 'work'; W.t = 0; W.count = 0; W.holdT = 0; W.lastRepT = 0; W.said = {}; W.stuckSaid = false; W.invalidT = 0;
  W.counter = b.ex.create();
  audio.setIntensity(true); document.body.classList.remove('resting');
  $('#phase').textContent = `EXERCISE ${W.idx + 1} OF ${W.blocks.length}`; $('#phase').className = 'phase';
  $('#exName').textContent = b.ex.name; $('#exSet').textContent = blockLabel(b);
  const nb = W.blocks[W.idx + 1];
  $('#nextUp').innerHTML = nb ? `After this: <b>${esc(nb.ex.name)}</b>` : 'Last exercise – give it everything! 🔥';
  $('#restRing').classList.add('hidden');
  pop('GO!'); SFX.beep(audio, true);
  voice.say(b.ex.type === 'hold' ? 'Go! Hold the position.' : 'Go!', 1);
}
function finishBlock(skipped) {
  const b = W.blocks[W.idx];
  const done = b.ex.type === 'hold' ? Math.round(W.holdT) : W.count;
  W.results.push({ ex: b.ex.id, target: b.amount, done, seconds: W.t, skipped: !!skipped });
  if (!skipped) { SFX.done(audio); pop('✔'); }
  if (W.idx >= W.blocks.length - 1) { W.phase = 'finishing'; W.t = 0; if (!skipped) voice.say(PHRASES.done(), 2); return; }
  if (!skipped) voice.say(PHRASES.done(), 2); else voice.say('Skipping.', 1);
  W.idx++; enterPrep(false);
}

function speakRep(b) {
  const n = W.count, rem = b.amount - n, fast = b.ex.secPerRep < 1;
  if (rem <= 0) return;
  let txt = null, prio = 1;
  if (b.amount >= 8 && n === Math.floor(b.amount / 2)) { txt = `${n}. ${PHRASES.half()}`; prio = 2; }
  else if (rem === 3 && b.amount >= 6) { txt = `${n}. Three to go!`; prio = 2; }
  else if (rem === 1) { txt = `${n}. Last one!`; prio = 2; }
  else if (n % 5 === 0) txt = `${n}. ${PHRASES.cheer()}`;
  else if (!fast) txt = String(n);
  if (txt) voice.say(txt, prio);
}

function tickWorkout(dt, lm, wl) {
  const b = W.blocks[W.idx];
  W.t += dt; W.elapsed += dt;
  if (W.phase === 'prep') {
    const rem = W.dur - W.t, ri = Math.ceil(rem);
    $('#restNum').textContent = Math.max(0, ri);
    $('#restFg').style.strokeDashoffset = String(276.5 * (1 - Math.max(0, rem) / W.dur));
    if (W.isRest && rem <= 10.5 && W.dur >= 15 && !W.said.ten) { W.said.ten = true; voice.say('Ten seconds left. Get ready.', 2); }
    if (rem <= 3 && ri >= 1 && ri <= 3 && W.lastBeep !== ri) { W.lastBeep = ri; SFX.beep(audio, false); voice.say(['one', 'two', 'three'][ri - 1], 1); }
    const pv = checkVisibility(lm, b.ex.need === 'side' ? 'upper' : b.ex.need);
    showPrompt(pv.ok ? null : pv.prompt); meter(0, null);
    if (rem <= 0) { W.lastBeep = null; showPrompt(null); enterWork(); }
  } else if (W.phase === 'work') {
    W.kcal += b.ex.met * settings.weight * dt / 3600;
    const vis = checkVisibility(lm, b.ex.need);
    let prompt = null;
    if (!vis.ok) { W.visBad += dt; if (W.visBad > 0.8) prompt = vis.prompt; }
    else {
      W.visBad = 0;
      const F = { lm, wl, W: video.videoWidth || 1280, H: video.videoHeight || 720, t: W.t };
      const r = W.counter.update(F);
      meter(r.progress, r.target);
      if (r.prompt) prompt = r.prompt;
      for (const e of r.events) {
        if (e.type === 'rep' && b.ex.type === 'reps') {
          W.count++; W.reps++; W.lastRepT = W.t;
          SFX.rep(audio, W.count / b.amount); setCounter(W.count, b, true);
          speakRep(b);
          if (W.count >= b.amount) return finishBlock(false);
        } else if (e.type === 'partial') { SFX.partial(audio); showTip(e.text, true); }
        else if (e.type === 'tip') showTip(e.text, true);
      }
      if (b.ex.type === 'hold') {
        if (r.valid) {
          W.holdT += dt; W.invalidT = 0;
          const left = b.amount - W.holdT, li = Math.ceil(left);
          setCounter(Math.floor(W.holdT), b, false);
          if (!W.said.half && W.holdT >= b.amount / 2 && b.amount >= 20) { W.said.half = true; voice.say(PHRASES.half(), 2); }
          for (const m of [30, 20, 10]) if (b.amount > m + 5 && left <= m && !W.said['s' + m]) { W.said['s' + m] = true; voice.say(`${m} seconds left!`, 2); }
          if (left <= 5 && li >= 1 && W.said.cd !== li) { W.said.cd = li; voice.say(String(li), 1); SFX.beep(audio, false); }
          if (W.holdT >= b.amount) return finishBlock(false);
        } else if (!r.prompt) {
          W.invalidT += dt;
          if (W.invalidT > 1.2 && r.tip) showTip(r.tip, W.invalidT > 1.2);
        }
      }
    }
    showPrompt(prompt);
    if (prompt && W.t - W.lastPromptSpeak > 7) { W.lastPromptSpeak = W.t; voice.say(prompt, 2); }
    if (!vis.ok) meter(0, null);
    if (b.ex.type === 'reps' && !W.stuckSaid && W.t - W.lastRepT > 25) { W.stuckSaid = true; voice.say(PHRASES.noRep(), 2); }
  } else if (W.phase === 'finishing') {
    if (W.t > 2.2) return endWorkout(true);
  }
  $('#hudTime').textContent = fmtTime(W.elapsed);
  $('#hudKcal').textContent = Math.round(W.kcal);
  $('#hudReps').textContent = W.reps;
  updateProgress();
}

function endWorkout(complete) {
  if (!W) return;
  const w = W; W = null; phase = 'summary';
  document.body.classList.remove('resting');
  if (complete) SFX.finish(audio);
  audio.setIntensity(false);
  setTimeout(() => { if (phase === 'summary') stopMusic(); }, 6000);
  // rekorder
  const rec = load(LS.rec, {}), newRecs = [];
  const perEx = {};
  for (const r of w.results) { const p = perEx[r.ex] || (perEx[r.ex] = { best: 0, sum: 0 }); p.best = Math.max(p.best, r.done); p.sum += r.done; }
  for (const [id, p] of Object.entries(perEx)) {
    if (!p.sum) continue;
    const r = rec[id] || { bestSet: 0, bestSession: 0, total: 0 }, u = EXERCISES[id].type === 'hold' ? ' sec' : '';
    if (p.best > r.bestSet && r.bestSet > 0) newRecs.push(`🎉 New record in ${EXERCISES[id].name}: ${p.best}${u} in one set!`);
    else if (p.sum > r.bestSession && r.bestSession > 0) newRecs.push(`🎉 New record in ${EXERCISES[id].name}: ${p.sum}${u} in one workout!`);
    r.bestSet = Math.max(r.bestSet, p.best); r.bestSession = Math.max(r.bestSession, p.sum); r.total += p.sum; rec[id] = r;
  }
  save(LS.rec, rec);
  const hist = load(LS.hist, []);
  hist.unshift({ date: new Date().toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' }), program: w.prog.name, seconds: Math.round(w.elapsed), reps: w.reps, kcal: w.kcal, complete, results: w.results });
  save(LS.hist, hist.slice(0, 100));
  // vis
  const doneCount = w.results.filter(r => !r.skipped && r.done >= r.target).length;
  $('#sumTitle').textContent = complete ? 'Workout complete! 💪' : 'Workout stopped';
  $('#sumTime').textContent = fmtTime(w.elapsed); $('#sumReps').textContent = w.reps; $('#sumKcal').textContent = Math.round(w.kcal);
  $('#sumDone').textContent = `${doneCount}/${w.blocks.length}`;
  $('#sumRecords').innerHTML = newRecs.map(t => `<div>${esc(t)}</div>`).join('');
  $('#sumRows').innerHTML = w.results.map((r, i) => {
    const e = EXERCISES[r.ex], b = w.blocks[i], u = e.type === 'hold' ? ' sec' : '';
    return `<tr><td>${e.name}${b.sets > 1 ? ` <small class="muted">(set ${b.set})</small>` : ''}</td><td>${r.target}${u}</td><td class="${r.done >= r.target ? 'ok-c' : 'part-c'}">${r.done}${u}${r.skipped ? ' (skipped)' : ''}</td><td>${fmtTime(r.seconds)}</td></tr>`;
  }).join('');
  show('summary');
  voice.say(complete ? `Workout complete! You did ${w.reps} reps in ${durWords(w.elapsed)} and burned about ${Math.max(1, Math.round(w.kcal))} ${Math.max(1, Math.round(w.kcal)) === 1 ? 'calorie' : 'calories'}. ${newRecs.length ? 'And you set a new record! ' : ''}Awesome job!` : 'Workout saved. Great job so far!', 2);
}

function durWords(sec) {
  const m = Math.round(sec / 60);
  if (sec < 90) return `${Math.round(sec)} seconds`;
  return m === 1 ? '1 minute' : `${m} minutes`;
}

// ---------- UI-hjelpere ----------
function buildProgress(blocks) {
  $('#progSegs').innerHTML = blocks.map((b, i) => (i ? '<i class="rest"><b></b></i>' : '') + '<i title="' + esc(b.ex.name) + '"><b></b></i>').join('');
}
function updateProgress() {
  if (!W) return;
  const segs = $('#progSegs').children;
  let k = 0;
  W.blocks.forEach((b, i) => {
    if (i) { const s = segs[k++]; const f = i < W.idx ? 1 : i === W.idx ? (W.phase === 'prep' && W.isRest ? Math.min(1, W.t / W.dur) : 1) : 0; s.firstChild.style.width = f * 100 + '%'; }
    const s = segs[k++];
    let f = i < W.idx ? 1 : 0;
    if (i === W.idx && (W.phase === 'work' || W.phase === 'finishing')) f = W.phase === 'finishing' ? 1 : b.ex.type === 'hold' ? W.holdT / b.amount : W.count / b.amount;
    s.firstChild.style.width = Math.min(100, f * 100) + '%';
  });
  const b = W.blocks[W.idx];
  $('#hudStep').textContent = `Exercise ${W.idx + 1} of ${W.blocks.length} · ${b.ex.name}`;
}
function setCounter(n, b, bump) {
  $('#cntNow').textContent = n;
  $('#cntTarget').textContent = '/ ' + b.amount;
  $('#cntUnit').textContent = b.ex.type === 'hold' ? 'seconds' : b.ex.unit === 'knees' ? 'knees' : 'reps';
  const c = $('#counter'); c.classList.toggle('hold', b.ex.type === 'hold');
  if (bump) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
}
function meter(v, target) {
  $('#meterFill').style.height = Math.round((v || 0) * 100) + '%';
  $('#meterFill').classList.toggle('hit', target != null && v >= target);
  $('#meterTarget').style.display = target == null ? 'none' : '';
  if (target != null) $('#meterTarget').style.bottom = Math.round(target * 100) + '%';
}
let tipTimer = null, lastTipText = '', lastTipAt = -99;
function showTip(text, speak) {
  const el = $('#tip'); el.textContent = text; el.classList.add('show');
  clearTimeout(tipTimer); tipTimer = setTimeout(() => el.classList.remove('show'), 2200);
  const now = performance.now() / 1000;
  if (speak && (now - lastTipAt > 3.5) && (text !== lastTipText || now - lastTipAt > 8)) { lastTipAt = now; lastTipText = text; voice.say(text, 2); }
}
function showPrompt(text) { const el = $('#prompt'); el.classList.toggle('hidden', !text); if (text) el.textContent = text; }
function pop(text) { const el = $('#pop'); el.textContent = text; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); }

// ---------- pause / taster ----------
function pause() { if (phase !== 'workout' && phase !== 'calib') return; W && (W.pausedFrom = phase); phase = 'paused'; audio.ctx && audio.ctx.suspend(); voice.stop(); $('#pauseScreen').classList.add('active'); }
function resume() { if (phase !== 'paused') return; $('#pauseScreen').classList.remove('active'); audio.ctx && audio.ctx.resume(); phase = W ? 'workout' : 'calib'; }
function skip() {
  if (!W || phase !== 'workout') return;
  if (W.phase === 'prep') { if (W.dur - W.t > 3.5) W.t = W.dur - 3.5; }
  else if (W.phase === 'work') finishBlock(true);
}
function toMenu() {
  $('#pauseScreen').classList.remove('active'); stopMusic(); voice.stop(); audio.ctx && audio.ctx.resume();
  W = null; phase = 'menu'; document.body.classList.remove('resting'); $('#calib').classList.add('hidden');
  show('menu'); renderPrograms(); renderSettings();
}
$('#pauseBtn').onclick = pause; $('#resumeBtn').onclick = resume; $('#quitBtn').onclick = toMenu;
$('#pauseSkip').onclick = () => { resume(); skip(); };
$('#finishBtn').onclick = () => { $('#pauseScreen').classList.remove('active'); audio.ctx && audio.ctx.resume(); if (W) { phase = 'workout'; endWorkout(false); } else toMenu(); };
$('#skipBtn').onclick = skip;
function updateHudBtns() {
  $('#musicBtn').classList.toggle('off', musicMuted); $('#voiceBtn').classList.toggle('off', !settings.voice); $('#skelBtn').classList.toggle('off', !settings.skeleton);
}
$('#musicBtn').onclick = () => { musicMuted = !musicMuted; applyAudioSettings(); updateHudBtns(); };
$('#voiceBtn').onclick = () => { settings.voice = !settings.voice; saveSettings(); if (!settings.voice) voice.stop(); applyAudioSettings(); updateHudBtns(); };
$('#skelBtn').onclick = () => { settings.skeleton = !settings.skeleton; saveSettings(); updateHudBtns(); };
$('#fsBtn').onclick = toggleFs;
function toggleFs() { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => { }); else document.exitFullscreen?.(); }
window.addEventListener('keydown', e => {
  if (/INPUT|SELECT/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') phase === 'paused' ? resume() : pause();
  else if (phase === 'menu') return;
  else if (k === 'n') skip();
  else if (k === 'm') $('#musicBtn').click();
  else if (k === 'v') $('#voiceBtn').click();
  else if (k === 's') $('#skelBtn').click();
  else if (k === 'f') toggleFs();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ---------- tegning ----------
const ov = $('#overlay'), octx = ov.getContext('2d'), demoC = $('#demo'), dctx = demoC.getContext('2d');
let demoId = 'hvile';
function fit(c) { const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return dpr; }
function resize() { fit(ov); fit(demoC); }
window.addEventListener('resize', resize);
const CONN = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32], [15, 19], [16, 20]];
function drawOverlay(lm, hit) {
  fit(ov); const Wd = ov.width, Hd = ov.height; octx.clearRect(0, 0, Wd, Hd);
  if (!lm || !settings.skeleton || !video.videoWidth) return;
  const vw = video.videoWidth, vh = video.videoHeight, sc = Math.max(Wd / vw, Hd / vh), ox = (Wd - vw * sc) / 2, oy = (Hd - vh * sc) / 2;
  const P = p => ({ x: ox + (1 - p.x) * vw * sc, y: oy + p.y * vh * sc });
  const col = hit ? '#ffe94a' : '#3dff9a', lw = Math.max(4, Wd / 170);
  octx.lineCap = 'round'; octx.strokeStyle = col; octx.lineWidth = lw; octx.shadowColor = col; octx.shadowBlur = 12;
  for (const [a, b] of CONN) {
    if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
    const A = P(lm[a]), B = P(lm[b]); octx.beginPath(); octx.moveTo(A.x, A.y); octx.lineTo(B.x, B.y); octx.stroke();
  }
  octx.shadowBlur = 0; octx.fillStyle = '#fff';
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { if ((lm[i].visibility ?? 1) < 0.4) continue; const p = P(lm[i]); octx.beginPath(); octx.arc(p.x, p.y, lw * (i === 0 ? 1.6 : 0.8), 0, Math.PI * 2); octx.fill(); }
}
function drawDemo(time) {
  const dpr = fit(demoC), Wd = demoC.width, Hd = demoC.height, c = dctx;
  c.clearRect(0, 0, Wd, Hd);
  const resting = W && W.phase === 'prep' && W.isRest;
  const demo = DEMOS[demoId] || DEMOS.hvile;
  const floor = Hd * 0.9;
  const g = c.createRadialGradient(Wd / 2, floor, 0, Wd / 2, floor, Wd * 0.45);
  g.addColorStop(0, resting ? 'rgba(33,243,255,.35)' : 'rgba(61,255,154,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.beginPath(); c.ellipse(Wd / 2, floor, Wd * 0.45, Hd * 0.05, 0, 0, Math.PI * 2); c.fill();
  const horizontal = demoId === 'armhevinger' || demoId === 'planke';
  const s = horizontal ? Math.min(Wd * 0.2, Hd * 0.3) : Math.min(Hd * 0.2, Wd * 0.25);
  drawFigure(c, poseAt(demo, time), Wd / 2, floor, s, { color: resting ? '#21f3ff' : '#3dff9a', glow: 20 * dpr });
}

let last = performance.now();
function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (phase !== 'calib' && phase !== 'workout') return;
  const { lm, wl } = window.__poseOverride ? window.__poseOverride(now / 1000) : cameraStream ? tracker.detect(video) : { lm: null, wl: null }; // __poseOverride brukes kun i tester
  if (phase === 'calib') updateCalib(lm, dt);
  else if (W) tickWorkout(dt, lm, wl);
  drawOverlay(lm, $('#meterFill').classList.contains('hit'));
  drawDemo(now / 1000);
}

renderPrograms(); renderSettings(); applyAudioSettings(); updateHudBtns();
requestAnimationFrame(loop);
window.__trening = { EXERCISES, PROGRAMS, expandProgram, estimateSeconds, get W() { return W; }, voice, skip };

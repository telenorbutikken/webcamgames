// Webcam + two-person body tracking (MediaPipe Pose Landmarker, runs locally in the browser).
// Converts landmarks into world-space hitboxes for the two players (screen is mirrored, P1 = left, P2 = right).
import { W, H } from './body.js';
const VERSIONS = ['0.10.35', '1.2.3'];
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class PoseTracker {
  constructor() { this.landmarker = null; this.lastVideoTime = -1; this.lastTs = 0; this.result = []; }
  async init(onStatus = () => { }) {
    if (this.landmarker) return; let lastErr;
    for (const v of VERSIONS) {
      try {
        onStatus('Loading body tracking …');
        const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + v;
        const vision = await import(base + '/vision_bundle.mjs');
        const fileset = await vision.FilesetResolver.forVisionTasks(base + '/wasm');
        for (const delegate of ['GPU', 'CPU']) {
          try {
            onStatus('Starting body tracking (' + delegate + ') …');
            this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 2,
              minPoseDetectionConfidence: 0.45, minPosePresenceConfidence: 0.45, minTrackingConfidence: 0.45,
            });
            this.delegate = delegate; console.info('[Headbutt Soccer] MediaPipe ' + v + ', ' + delegate); return;
          } catch (e) { lastErr = e; console.warn('Pose ' + delegate + ' failed', e); }
        }
      } catch (e) { lastErr = e; console.warn('MediaPipe ' + v + ' failed', e); }
    }
    throw lastErr || new Error('Could not load body tracking');
  }
  // returns { poses: [landmarks[]], fresh }
  detect(video) {
    if (!this.landmarker || video.readyState < 2 || video.currentTime === this.lastVideoTime) return { poses: this.result, fresh: false };
    this.lastVideoTime = video.currentTime;
    let ts = performance.now(); if (ts <= this.lastTs) ts = this.lastTs + 1; this.lastTs = ts;
    try { this.result = (this.landmarker.detectForVideo(video, ts).landmarks) || []; } catch (e) { console.warn(e); }
    return { poses: this.result, fresh: true };
  }
}

export async function startCamera(video) {
  if (!window.isSecureContext) { const e = new Error('insecure'); e.name = 'InsecureContext'; throw e; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { const e = new Error('nomedia'); e.name = 'NoMediaDevices'; throw e; }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  video.srcObject = stream;
  await new Promise((res, rej) => { if (video.readyState >= 2) return res(); video.onloadeddata = () => res(); setTimeout(() => rej(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), 10000); });
  await video.play().catch(() => { });
  return stream;
}

export function cameraErrorInfo(err) {
  const name = err && err.name, mac = /Mac/i.test(navigator.platform || navigator.userAgent);
  switch (name) {
    case 'InsecureContext': return { title: 'The camera needs a secure connection', text: 'Browsers only allow camera access on HTTPS pages (or localhost).', tips: ['Open the game through its https:// address.', 'Locally: run a small server and open http://localhost:8000 instead of opening the file directly.'] };
    case 'NotAllowedError': case 'PermissionDeniedError': case 'SecurityError':
      return { title: 'Camera access was not allowed', text: 'The game needs your camera to see your head and hands. The video never leaves your computer.',
        tips: ['Click the camera/padlock icon on the left of the address bar, choose "Allow", and reload the page.', ...(mac ? ['On a Mac: System Settings → Privacy & Security → Camera → turn on Google Chrome, then restart Chrome.'] : [])] };
    case 'NotFoundError': case 'DevicesNotFoundError': case 'OverconstrainedError': return { title: 'No camera found', text: 'This computer does not seem to have an available webcam.', tips: ['Check that a camera is connected and enabled.'] };
    case 'NotReadableError': case 'TrackStartError': case 'AbortError': return { title: 'The camera is busy', text: 'Another app may be using the camera right now.', tips: ['Close FaceTime, Zoom, Teams, Photo Booth or other tabs that use the camera, then try again.'] };
    case 'TimeoutError': return { title: 'The camera did not respond', text: 'Starting the camera took too long.', tips: ['Try again, or reload the page.'] };
    case 'NoMediaDevices': return { title: 'This browser cannot use a camera', text: 'Webcam access is not available here.', tips: ['Use an up-to-date Chrome, Edge, Firefox or Safari.'] };
    default: return { title: 'Could not start the camera or body tracking', text: (err && err.message) || 'Unknown error.', tips: ['Check your internet connection (the tracking model is downloaded once), reload and try again.'] };
  }
}

// map a normalised landmark to world coordinates (mirrored, cover-fit like the drawn video)
export function makeMapper(vw, vh) {
  const s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
  return l => ({ x: ox + (1 - l.x) * dw, y: oy + l.y * dh });
}
export function videoRect(vw, vh) { const s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s; return { x: (W - dw) / 2, y: (H - dh) / 2, w: dw, h: dh }; }

const vis = l => (l && l.visibility != null ? l.visibility : 1);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// landmarks -> hitbox targets (or null if the person is not clearly visible)
export function poseToTargets(lm, map) {
  if (!lm || lm.length < 17 || vis(lm[11]) < 0.3 || vis(lm[12]) < 0.3) return null;
  const sL = map(lm[11]), sR = map(lm[12]), shW = Math.hypot(sL.x - sR.x, sL.y - sR.y), nose = map(lm[0]);
  if (shW < 25) return null;
  let head = nose, earD = 0;
  if (vis(lm[7]) > 0.3 && vis(lm[8]) > 0.3) { const a = map(lm[7]), b = map(lm[8]); earD = Math.hypot(a.x - b.x, a.y - b.y); const m = mid(a, b); head = { x: (m.x + nose.x) / 2, y: (m.y + nose.y) / 2 - earD * 0.05 }; }
  else head = { x: nose.x, y: nose.y - shW * 0.04 };
  const hr = clamp(Math.max(shW * 0.3, earD * 0.85), 40, 82), handR = clamp(shW * 0.13 + 18, 32, 56);
  const hand = (wi, ii, side) => {
    if (vis(lm[wi]) < 0.3) return { x: (side ? sR : sL).x, y: (side ? sR : sL).y + shW * 0.8, r: handR, on: false };
    const w = map(lm[wi]); const c = vis(lm[ii]) > 0.3 ? mid(w, map(lm[ii])) : w; return { x: c.x, y: c.y, r: handR, on: true };
  };
  const elbow = (ei, s, h) => vis(lm[ei]) > 0.3 ? map(lm[ei]) : mid(s, h);
  const hL = hand(15, 19, 0), hR = hand(16, 20, 1);
  return { head: { x: head.x, y: head.y, r: hr }, shL: sL, shR: sR, hL, hR, elL: elbow(13, sL, hL), elR: elbow(14, sR, hR), shW, shRad: clamp(shW * 0.1, 22, 38), cx: (sL.x + sR.x) / 2 };
}

// decides which detected person is Player 1 (left) and Player 2 (right)
export class Slots {
  constructor() { this.reset(); }
  reset() { this.last = [null, null]; this.lastT = [-99, -99]; }
  assign(list, now) {
    const res = [null, null]; if (!list.length) return res;
    const L = list.slice().sort((a, b) => b.shW - a.shW).slice(0, 2).sort((a, b) => a.cx - b.cx);
    if (L.length >= 2) { res[0] = L[0]; res[1] = L[1]; }
    else {
      const c = L[0].cx, r0 = now - this.lastT[0] < 1.5, r1 = now - this.lastT[1] < 1.5; let s;
      if (r0 && r1) s = Math.abs(c - this.last[0]) <= Math.abs(c - this.last[1]) ? 0 : 1;
      else if (r0) s = Math.abs(c - this.last[0]) < 260 ? 0 : 1;
      else if (r1) s = Math.abs(c - this.last[1]) < 260 ? 1 : 0;
      else s = c < W / 2 ? 0 : 1;
      res[s] = L[0];
    }
    res.forEach((t, i) => { if (t) { this.last[i] = t.cx; this.lastT[i] = now; } });
    return res;
  }
}

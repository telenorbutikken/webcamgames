// Hand tracking with MediaPipe Hand Landmarker (runs locally in the browser).
const VERSIONS = ['0.10.35', '1.2.3'];
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task';

const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
let visionP = null;
// Load the MediaPipe vision bundle once (tries versions in order) and share it between the hand and pose trackers.
async function loadVision(onStatus) {
  if (!visionP) visionP = (async () => {
    let lastErr;
    for (const v of VERSIONS) {
      try {
        onStatus('Loading hand tracking …');
        const base = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${v}`;
        const vision = await import(`${base}/vision_bundle.mjs`);
        const fileset = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
        return { vision, fileset, v };
      } catch (e) { lastErr = e; console.warn(`MediaPipe ${v} failed`, e); }
    }
    visionP = null; throw lastErr || new Error('Could not load MediaPipe');
  })();
  return visionP;
}
async function createTask(kind, options, onStatus) {
  const { vision, fileset, v } = await loadVision(onStatus);
  let lastErr;
  for (const delegate of ['GPU', 'CPU']) {
    try {
      onStatus(`Starting ${kind === 'HandLandmarker' ? 'hand' : 'body'} tracking (${delegate}) …`);
      const task = await vision[kind].createFromOptions(fileset, { ...options, baseOptions: { ...options.baseOptions, delegate } });
      console.info(`[Fruit Merge Cam] ${kind} MediaPipe ${v}, ${delegate}`);
      return task;
    } catch (e) { lastErr = e; console.warn(`${kind} ${delegate} failed`, e); }
  }
  throw lastErr;
}

class Tracker {
  constructor() { this.task = null; this.lastVideoTime = -1; this.lastTs = 0; }
  run(video, fn) {
    if (!this.task || video.readyState < 2 || video.currentTime === this.lastVideoTime) return false;
    this.lastVideoTime = video.currentTime;
    let ts = performance.now(); if (ts <= this.lastTs) ts = this.lastTs + 1; this.lastTs = ts;
    try { fn(this.task.detectForVideo(video, ts)); } catch (e) { console.warn(e); }
    return true;
  }
}
export class HandTracker extends Tracker {
  constructor() { super(); this.result = { lm: null, wl: null }; }
  get landmarker() { return this.task; }
  async init(onStatus = () => { }) {
    if (this.task) return;
    this.task = await createTask('HandLandmarker', {
      baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', numHands: 1,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    }, onStatus);
  }
  // returns { lm, wl, fresh }
  detect(video) {
    const fresh = this.run(video, r => { this.result = { lm: r.landmarks && r.landmarks[0] || null, wl: r.worldLandmarks && r.worldLandmarks[0] || null }; });
    return { ...this.result, fresh };
  }
}
export class PoseTracker extends Tracker {
  constructor() { super(); this.lm = null; }
  async init(onStatus = () => { }) {
    if (this.task) return;
    this.task = await createTask('PoseLandmarker', {
      baseOptions: { modelAssetPath: POSE_MODEL }, runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    }, onStatus);
  }
  // returns { lm, fresh }
  detect(video) {
    const fresh = this.run(video, r => { this.lm = r.landmarks && r.landmarks[0] || null; });
    return { lm: this.lm, fresh };
  }
}

export async function startCamera(video) {
  if (!window.isSecureContext) { const e = new Error('insecure'); e.name = 'InsecureContext'; throw e; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { const e = new Error('nomedia'); e.name = 'NoMediaDevices'; throw e; }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  });
  video.srcObject = stream;
  await new Promise((res, rej) => {
    if (video.readyState >= 2) return res();
    video.onloadeddata = () => res();
    setTimeout(() => rej(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), 10000);
  });
  await video.play().catch(() => { });
  return stream;
}

export function cameraErrorInfo(err) {
  const name = err && err.name;
  const mac = /Mac/i.test(navigator.platform || navigator.userAgent);
  switch (name) {
    case 'InsecureContext':
      return { title: 'The camera requires a secure connection', text: 'Browsers only allow camera access on pages served over HTTPS (or localhost).',
        tips: ['Open the game via its https:// address.', 'Locally: start a server and open http://localhost:8000 instead of opening the file directly.'] };
    case 'NotAllowedError': case 'PermissionDeniedError': case 'SecurityError':
      return { title: 'Camera access was not allowed', text: 'The game needs your camera to follow your hand. The video never leaves your computer.',
        tips: ['Click the camera/padlock icon on the left of the address bar, choose "Allow" for the camera, and reload the page.',
          ...(mac ? ['On Mac: open System Settings → Privacy & Security → Camera and turn on Google Chrome (or the browser you use). Restart the browser afterwards.'] : [])] };
    case 'NotFoundError': case 'DevicesNotFoundError': case 'OverconstrainedError':
      return { title: 'No camera found', text: 'This computer does not seem to have an available webcam.',
        tips: ['Check that the camera is connected and not disabled.', 'You can still play with the mouse or keyboard.'] };
    case 'NotReadableError': case 'TrackStartError': case 'AbortError':
      return { title: 'The camera is busy', text: 'Another app may be using the camera right now.',
        tips: ['Close FaceTime, Zoom, Teams, Photo Booth or other tabs using the camera, and try again.'] };
    case 'TimeoutError':
      return { title: 'The camera did not respond', text: 'Starting the camera took too long.', tips: ['Try again, or reload the page.'] };
    case 'NoMediaDevices':
      return { title: 'This browser does not support the camera', text: 'This browser does not provide webcam access.', tips: ['Use an up-to-date version of Chrome, Edge, Firefox or Safari.'] };
    default:
      return { title: 'Could not start the camera', text: (err && err.message) || 'Unknown error.', tips: ['Reload the page and try again.'] };
  }
}

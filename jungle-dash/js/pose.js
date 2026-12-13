const VERSIONS = ['0.10.35', '1.2.3'];
const MODELS = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
};

export class PoseTracker {
  constructor() { this.landmarker = null; this.modelKey = null; this.lastVideoTime = -1; this.smoothed = null; this.smoothedW = null; this.lastTs = 0; this.delegate = null; }

  async init(modelKey = 'lite', onStatus = () => { }) {
    if (this.landmarker && this.modelKey === modelKey) return;
    if (this.landmarker) { try { this.landmarker.close(); } catch (e) { } this.landmarker = null; }
    let lastErr;
    for (const v of VERSIONS) {
      try {
        onStatus('Loading body tracking …');
        const base = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${v}`;
        const vision = await import(`${base}/vision_bundle.mjs`);
        const fileset = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
        for (const delegate of ['GPU', 'CPU']) {
          try {
            onStatus(delegate === 'GPU' ? 'Starting body tracking (GPU) …' : 'Starting body tracking (CPU) …');
            this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: MODELS[modelKey] || MODELS.lite, delegate },
              runningMode: 'VIDEO', numPoses: 1,
              minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
            });
            this.delegate = delegate; this.modelKey = modelKey; this.version = v;
            console.info(`[Jungle Dash Cam] MediaPipe ${v}, ${delegate}, model ${modelKey}`);
            return;
          } catch (e) { lastErr = e; console.warn(`Pose ${delegate} failed`, e); }
        }
      } catch (e) { lastErr = e; console.warn(`MediaPipe ${v} failed`, e); }
    }
    throw lastErr || new Error('Could not load body tracking');
  }

  // Returns smoothed 2D landmarks (lm) and 3D world landmarks (wl)
  detect(video) {
    const cur = { lm: this.smoothed, wl: this.smoothedW, fresh: false };
    if (!this.landmarker || video.readyState < 2) return cur;
    if (video.currentTime === this.lastVideoTime) return cur;
    this.lastVideoTime = video.currentTime;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    let res;
    try { res = this.landmarker.detectForVideo(video, ts); } catch (e) { console.warn(e); return cur; }
    const lm = res && res.landmarks && res.landmarks[0];
    const wl = res && res.worldLandmarks && res.worldLandmarks[0];
    if (!lm) { this.smoothed = null; this.smoothedW = null; return { lm: null, wl: null, fresh: true }; }
    this.smoothed = smooth(this.smoothed, lm, 0.8); // light smoothing = low latency for jumps
    this.smoothedW = wl ? smooth(this.smoothedW, wl, 0.6) : null;
    return { lm: this.smoothed, wl: this.smoothedW, fresh: true };
  }
}

function smooth(prev, cur, a) {
  if (!prev) return cur.map(p => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 1 }));
  for (let i = 0; i < cur.length; i++) {
    const s = prev[i], p = cur[i];
    s.x += (p.x - s.x) * a; s.y += (p.y - s.y) * a; s.z += (p.z - s.z) * a;
    s.visibility = p.visibility ?? 1;
  }
  return prev;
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
        tips: ['Open the game via its Netlify address (https://…).', 'Locally: start a server and open http://localhost:8000 instead of opening the file directly.'] };
    case 'NotAllowedError': case 'PermissionDeniedError': case 'SecurityError':
      return { title: 'Camera access was not allowed', text: 'The app needs your camera to count your reps. The video never leaves your computer.',
        tips: ['Click the camera/padlock icon on the left of the address bar, choose "Allow" for the camera, and reload the page.',
          ...(mac ? ['On Mac: open System Settings → Privacy & Security → Camera and turn on Google Chrome (or the browser you use). Restart the browser afterwards.'] : [])] };
    case 'NotFoundError': case 'DevicesNotFoundError': case 'OverconstrainedError':
      return { title: 'No camera found', text: 'This computer does not seem to have an available webcam.',
        tips: ['Check that the camera is connected and not disabled.', 'Connect a webcam and try again.'] };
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

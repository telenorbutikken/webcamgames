// Kroppssporing med MediaPipe Pose Landmarker (kjører lokalt i nettleseren).
const VERSIONS = ['0.10.35', '1.2.3'];
const MODELS = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
};

export class PoseTracker {
  constructor() { this.landmarker = null; this.modelKey = null; this.lastVideoTime = -1; this.smoothed = null; this.lastTs = 0; this.delegate = null; }

  async init(modelKey = 'lite', onStatus = () => { }) {
    if (this.landmarker && this.modelKey === modelKey) return;
    if (this.landmarker) { try { this.landmarker.close(); } catch (e) { } this.landmarker = null; }
    let lastErr;
    for (const v of VERSIONS) {
      try {
        onStatus('Laster kroppssporing …');
        const base = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${v}`;
        const vision = await import(`${base}/vision_bundle.mjs`);
        const fileset = await vision.FilesetResolver.forVisionTasks(`${base}/wasm`);
        for (const delegate of ['GPU', 'CPU']) {
          try {
            onStatus(delegate === 'GPU' ? 'Starter kroppssporing (GPU) …' : 'Starter kroppssporing (CPU) …');
            this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetPath: MODELS[modelKey] || MODELS.lite, delegate },
              runningMode: 'VIDEO', numPoses: 1,
              minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
            });
            this.delegate = delegate; this.modelKey = modelKey; this.version = v;
            console.info(`[Neon Dans] MediaPipe ${v}, ${delegate}, modell ${modelKey}`);
            return;
          } catch (e) { lastErr = e; console.warn(`Pose ${delegate} feilet`, e); }
        }
      } catch (e) { lastErr = e; console.warn(`MediaPipe ${v} feilet`, e); }
    }
    throw lastErr || new Error('Kunne ikke laste kroppssporing');
  }

  // Returnerer glattede landemerker (33 punkter) eller null hvis ingen person
  detect(video) {
    if (!this.landmarker || video.readyState < 2) return { lm: this.smoothed, fresh: false };
    if (video.currentTime === this.lastVideoTime) return { lm: this.smoothed, fresh: false };
    this.lastVideoTime = video.currentTime;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    let res;
    try { res = this.landmarker.detectForVideo(video, ts); } catch (e) { console.warn(e); return { lm: this.smoothed, fresh: false }; }
    const lm = res && res.landmarks && res.landmarks[0];
    if (!lm) { this.smoothed = null; return { lm: null, fresh: true }; }
    if (!this.smoothed) this.smoothed = lm.map(p => ({ ...p }));
    else {
      const a = 0.55;
      for (let i = 0; i < lm.length; i++) {
        const s = this.smoothed[i], p = lm[i];
        s.x += (p.x - s.x) * a; s.y += (p.y - s.y) * a; s.z += (p.z - s.z) * a;
        s.visibility = p.visibility;
      }
    }
    return { lm: this.smoothed, fresh: true };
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
      return { title: 'Kameraet krever en sikker tilkobling', text: 'Nettleseren gir bare tilgang til kameraet på sider som bruker HTTPS (eller localhost).',
        tips: ['Åpne spillet via Netlify-adressen (https://…).', 'Lokalt: start en server og åpne http://localhost:8000 i stedet for å åpne filen direkte.'] };
    case 'NotAllowedError': case 'PermissionDeniedError': case 'SecurityError':
      return { title: 'Du har ikke gitt tilgang til kameraet', text: 'Spillet trenger kameraet for å se dansebevegelsene dine. Bildet forlater aldri maskinen din.',
        tips: ['Klikk på kamera-/hengelåsikonet til venstre i adressefeltet og velg «Tillat» for kamera, og last siden på nytt.',
          ...(mac ? ['På Mac: Åpne Systeminnstillinger → Personvern og sikkerhet → Kamera, og slå på Google Chrome (eller nettleseren du bruker). Start nettleseren på nytt etterpå.'] : [])] };
    case 'NotFoundError': case 'DevicesNotFoundError': case 'OverconstrainedError':
      return { title: 'Fant ikke noe kamera', text: 'Det ser ikke ut til at maskinen har et tilgjengelig webkamera.',
        tips: ['Sjekk at kameraet er koblet til / ikke er deaktivert.', 'Du kan fortsatt spille Frisang uten kamera.'] };
    case 'NotReadableError': case 'TrackStartError': case 'AbortError':
      return { title: 'Kameraet er opptatt', text: 'Et annet program bruker kanskje kameraet akkurat nå.',
        tips: ['Lukk FaceTime, Zoom, Teams, Photo Booth eller andre faner som bruker kameraet, og prøv igjen.'] };
    case 'TimeoutError':
      return { title: 'Kameraet svarte ikke', text: 'Det tok for lang tid å starte kameraet.', tips: ['Prøv igjen, eller last siden på nytt.'] };
    case 'NoMediaDevices':
      return { title: 'Nettleseren støtter ikke kamera', text: 'Denne nettleseren gir ikke tilgang til webkamera.', tips: ['Bruk en oppdatert versjon av Chrome, Edge, Firefox eller Safari.'] };
    default:
      return { title: 'Kunne ikke starte kameraet', text: (err && err.message) || 'Ukjent feil.', tips: ['Last siden på nytt og prøv igjen.'] };
  }
}

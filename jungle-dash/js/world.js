// 3D jungle world + runner game logic (Three.js). Objects move toward the camera; the runner stays at z = 0.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

export const LANE_W = 2.2;
const SPAWN_Z = -130, KILL_Z = 12, GRAV = -27, JUMP_V = 11; // ~0.8 s airtime

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);

export class World {
  constructor(canvas, { lowPower = false } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, lowPower ? 1 : 1.5));
    r.outputColorSpace = THREE.SRGBColorSpace;
    const scene = this.scene = new THREE.Scene();
    const sky = new THREE.Color('#9fd8c7'); scene.background = sky; scene.fog = new THREE.Fog(sky, 35, 125);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
    this.camera.position.set(0, 3.4, 6.2); this.camera.lookAt(0, 1.2, -8);
    scene.add(new THREE.HemisphereLight('#fff6dd', '#2d5a27', 1.6));
    const sun = new THREE.DirectionalLight('#fff1c9', 1.6); sun.position.set(-4, 10, 6); scene.add(sun);
    this.buildGround(); this.buildTrees(); this.buildRunner(); this.buildPools();
    this.resize(); this.reset();
  }
  buildGround() {
    // stone path
    this.pathTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#8a7a63'; c.fillRect(0, 0, w, h);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
        const x = col * 86 + (row % 2) * 43 - 43, y = row * 64;
        c.fillStyle = `hsl(${32 + Math.random() * 8},${18 + Math.random() * 10}%,${46 + Math.random() * 12}%)`;
        c.fillRect(x + 3, y + 3, 80, 58); c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(x + 3, y + 52, 80, 9);
        c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x + 3, y + 3, 80, 6);
      }
      c.fillStyle = 'rgba(60,120,40,.5)'; for (let i = 0; i < 40; i++) c.fillRect(Math.random() * w, Math.random() * h, 3, 2);
    }, 1, 40);
    const path = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W * 3 + 0.6, 160), new THREE.MeshLambertMaterial({ map: this.pathTex }));
    path.rotation.x = -Math.PI / 2; path.position.z = -70; this.scene.add(path);
    this.grassTex = canvasTex(128, 128, (c, w, h) => {
      c.fillStyle = '#3f8a3a'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) { c.fillStyle = `hsl(${100 + Math.random() * 30},${40 + Math.random() * 20}%,${25 + Math.random() * 20}%)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 4); }
    }, 20, 80);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(120, 160), new THREE.MeshLambertMaterial({ map: this.grassTex }));
    grass.rotation.x = -Math.PI / 2; grass.position.set(0, -0.02, -70); this.scene.add(grass);
    // side walls (mossy stone edges)
    this.wallTex = canvasTex(128, 64, (c, w, h) => {
      c.fillStyle = '#6b6a55'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) { c.fillStyle = `hsl(60,${8 + i * 3}%,${36 + i * 4}%)`; c.fillRect(i * 32 + 2, 2, 28, 28); c.fillRect(i * 32 + 18, 34, 28, 28); }
      c.fillStyle = 'rgba(70,140,50,.75)'; c.fillRect(0, 0, w, 8);
    }, 60, 1);
    this.wallTexes = [];
    for (const s of [-1, 1]) {
      const tex = s < 0 ? this.wallTex : this.wallTex.clone(); tex.needsUpdate = true; tex.dir = -s; this.wallTexes.push(tex);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 160), new THREE.MeshLambertMaterial({ map: tex }));
      wall.position.set(s * (LANE_W * 1.5 + 0.6), 0.3, -70); this.scene.add(wall);
    }
  }
  buildTrees() {
    const N = 44; this.treeN = N;
    this.trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.4, 5, 6), new THREE.MeshLambertMaterial({ color: '#6b4a2b' }), N);
    this.leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.2, 0), new THREE.MeshLambertMaterial({ color: '#2f7d32', flatShading: true }), N);
    this.leaves2 = new THREE.InstancedMesh(new THREE.ConeGeometry(1.8, 3, 6), new THREE.MeshLambertMaterial({ color: '#3d9a3a', flatShading: true }), N);
    this.trees = [];
    for (let i = 0; i < N; i++) this.trees.push({ side: i % 2 ? 1 : -1, x: 0, z: -i * (140 / N) * 2 % 140, s: 1, rot: 0 });
    this.trees.forEach(t => this.placeTree(t, t.z));
    this.scene.add(this.trunks, this.leaves, this.leaves2);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3();
  }
  placeTree(t, z) { t.z = z; t.x = t.side * rnd(5.5, 16); t.s = rnd(0.8, 1.5); t.rot = rnd(0, 6); }
  buildRunner() {
    const g = this.runner = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: '#f1c29b' }), shirt = new THREE.MeshLambertMaterial({ color: '#e0662c' }),
      pants = new THREE.MeshLambertMaterial({ color: '#5b4632' }), hat = new THREE.MeshLambertMaterial({ color: '#c9a35a' });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.75, 0.36), shirt); body.position.y = 1.18;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin); head.position.y = 1.78;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16), hat); brim.position.y = 1.92;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.2, 12), hat); crown.position.y = 2.02;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.22), pants); pack.position.set(0, 1.2, 0.28);
    const limb = (w, h, mat, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat); m.position.y = -h / 2; p.add(m); g.add(p); return p; };
    this.armL = limb(0.16, 0.65, skin, -0.42, 1.5); this.armR = limb(0.16, 0.65, skin, 0.42, 1.5);
    this.legL = limb(0.22, 0.8, pants, -0.17, 0.82); this.legR = limb(0.22, 0.8, pants, 0.17, 0.82);
    g.add(body, head, brim, crown, pack);
    const shadow = this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02;
    this.scene.add(g, shadow);
  }
  buildPools() {
    const wood = new THREE.MeshLambertMaterial({ color: '#7a4e2a' }), stone = new THREE.MeshLambertMaterial({ color: '#8b8d7a', flatShading: true }),
      moss = new THREE.MeshLambertMaterial({ color: '#4f8f3a', flatShading: true }), vine = new THREE.MeshLambertMaterial({ color: '#2e6b2a' });
    this.mats = { wood, stone, moss, vine };
    this.geo = {
      log: new THREE.CylinderGeometry(0.32, 0.32, LANE_W * 0.95, 10).rotateZ(Math.PI / 2),
      beam: new THREE.BoxGeometry(LANE_W, 0.45, 0.5), post: new THREE.BoxGeometry(0.3, 2.6, 0.3),
      block: new THREE.DodecahedronGeometry(1.05, 0), blockTop: new THREE.DodecahedronGeometry(0.6, 0),
      vine: new THREE.BoxGeometry(LANE_W * 0.9, 0.12, 0.1),
      coin: new THREE.CylinderGeometry(0.34, 0.34, 0.08, 16).rotateX(Math.PI / 2),
    };
    this.coinMat = new THREE.MeshLambertMaterial({ color: '#ffcc22', emissive: '#7a5200' });
    this.obstacles = []; this.coins = [];
  }
  makeObstacle(type, lane) {
    const g = new THREE.Group(), x = lane * LANE_W;
    if (type === 'low') { const m = new THREE.Mesh(this.geo.log, this.mats.wood); m.position.y = 0.34; g.add(m); }
    if (type === 'high') {
      const b = new THREE.Mesh(this.geo.beam, this.mats.wood); b.position.y = 1.55; g.add(b);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(this.geo.post, this.mats.wood); p.position.set(s * (LANE_W / 2 - 0.15), 1.3, 0); g.add(p); }
      const v = new THREE.Mesh(this.geo.vine, this.mats.vine); v.position.y = 1.25; g.add(v);
    }
    if (type === 'block') {
      const b = new THREE.Mesh(this.geo.block, this.mats.stone); b.position.y = 1.0; b.scale.set(1, 1.2, 0.8); b.rotation.y = rnd(0, 3); g.add(b);
      const t = new THREE.Mesh(this.geo.blockTop, this.mats.moss); t.position.y = 2.1; g.add(t);
    }
    g.position.set(x, 0, SPAWN_Z); this.scene.add(g);
    const o = { type, lane, mesh: g, z: SPAWN_Z, depth: type === 'block' ? 1.4 : 0.6 };
    this.obstacles.push(o); return o;
  }
  makeCoin(lane, z, y = 1.0) {
    const m = new THREE.Mesh(this.geo.coin, this.coinMat); m.position.set(lane * LANE_W, y, z); this.scene.add(m);
    this.coins.push({ lane, z, y, mesh: m });
  }
  reset() {
    for (const o of this.obstacles) this.scene.remove(o.mesh);
    for (const c of this.coins) this.scene.remove(c.mesh);
    this.obstacles = []; this.coins = [];
    this.dist = 0; this.coinsN = 0; this.speed = 11; this.over = false; this.t = 0;
    this.lane = 0; this.x = 0; this.y = 0; this.vy = 0; this.slideT = 0; this.ducking = false;
    this.nextGap = 40; this.jumpBuffer = 0; this.sinceSpawn = 0; this.pattern = 0; this.crash = null; this.runPhase = 0;
    this.events = [];
  }
  // ---- input ----
  setLane(l) { l = Math.max(-1, Math.min(1, l)); if (l !== this.lane) { this.lane = l; this.events.push('lane'); } }
  moveLane(d) { this.setLane(this.lane + d); }
  jump() {
    if (this.over) return false;
    if (this.y <= 0.001) { this.vy = JUMP_V; this.slideT = 0; this.ducking = false; this.events.push('jump'); return true; }
    this.jumpBuffer = 0.25; return false; // pressed slightly early: jump again as soon as we land
  }
  slide(hold = false) { if (this.over) return; if (this.slideT <= 0) this.events.push('slide'); this.slideT = Math.max(this.slideT, 0.75); if (this.y > 0) this.vy = Math.min(this.vy, -14); this.holdDuck = hold; }
  // body-controlled duck: held while squatting; never slams a running jump down
  setDuck(d) {
    if (d && !this.ducking && this.y <= 0.001) { this.events.push('slide'); this.slideT = Math.max(this.slideT, 0.5); }
    this.ducking = d;
  }
  get sliding() { return this.y <= 0.05 && (this.slideT > 0 || this.ducking); }
  // ---- spawning (always leaves a way through) ----
  spawn() {
    const d = this.dist, lanes = [-1, 0, 1], pick = a => a[Math.floor(Math.random() * a.length)];
    const pool = ['block1', 'block1', 'low3', 'high3', 'low1'];
    if (d > 150) pool.push('block2', 'mix');
    if (d > 400) pool.push('block2', 'high3', 'low3');
    const p = pick(pool);
    let free = pick(lanes);
    if (p === 'block1') { const b = pick(lanes); this.makeObstacle('block', b); free = pick(lanes.filter(l => l !== b)); this.coinRow(free, 0); }
    if (p === 'block2') { lanes.filter(l => l !== free).forEach(l => this.makeObstacle('block', l)); this.coinRow(free, 0); }
    if (p === 'low3') { lanes.forEach(l => this.makeObstacle('low', l)); this.coinArc(free); }
    if (p === 'high3') { lanes.forEach(l => this.makeObstacle('high', l)); this.coinRow(free, 0, 0.75); }
    if (p === 'low1') { const l = pick(lanes); this.makeObstacle('low', l); this.coinArc(l); }
    if (p === 'mix') { const [a, b] = lanes.filter(l => l !== free); this.makeObstacle('block', a); this.makeObstacle(Math.random() < 0.5 ? 'low' : 'high', b); this.makeObstacle(Math.random() < 0.5 ? 'low' : 'high', free); this.coinRow(free, 0); }
  }
  coinRow(lane, dz = 0, y = 1.0) { for (let i = 1; i <= 5; i++) this.makeCoin(lane, SPAWN_Z + dz + i * 2.6, y); }
  coinArc(lane) { for (let i = -3; i <= 3; i++) this.makeCoin(lane, SPAWN_Z + i * 1.4, 1.0 + 1.6 * (1 - (i / 3.4) ** 2)); }

  // ---- simulation ----
  step(dt) {
    if (this.over) { this.animateCrash(dt); return; }
    this.t += dt;
    this.speed = Math.min(27, 11 + this.dist * 0.011);
    const dz = this.speed * dt; this.dist += dz;
    const prevMilestone = Math.floor((this.dist - dz) / 250), m = Math.floor(this.dist / 250);
    if (m > prevMilestone) this.events.push('milestone:' + m * 250);
    // spawn based on distance travelled
    this.sinceSpawn += dz;
    if (this.sinceSpawn >= this.nextGap) { this.sinceSpawn = 0; this.nextGap = Math.max(16, this.speed * 1.25) + rnd(0, this.speed * 0.7); this.spawn(); }
    // runner physics
    this.x += (this.lane * LANE_W - this.x) * Math.min(1, dt * 14);
    if (this.y > 0 || this.vy > 0) { this.vy += GRAV * dt; this.y = Math.max(0, this.y + this.vy * dt); if (this.y === 0) { this.vy = 0; if (this.jumpBuffer > 0) { this.jumpBuffer = 0; this.jump(); } } }
    if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
    if (this.slideT > 0 && !this.ducking) this.slideT -= dt;
    if (this.ducking) this.slideT = Math.max(this.slideT, 0.15);
    // obstacles
    for (const o of this.obstacles) {
      o.z += dz; o.mesh.position.z = o.z;
      if (Math.abs(o.z) < o.depth / 2 + 0.35 && Math.abs(this.x - o.lane * LANE_W) < 1.0) {
        const hit = o.type === 'block' || (o.type === 'low' && this.y < 0.45) || (o.type === 'high' && !this.sliding);
        if (hit) { this.crash = { type: o.type, t: 0 }; this.over = true; this.events.push('crash'); break; }
      }
    }
    this.obstacles = this.obstacles.filter(o => { if (o.z > KILL_Z) { this.scene.remove(o.mesh); return false; } return true; });
    // coins
    const py = this.y + (this.sliding ? 0.5 : 1.0);
    for (const c of this.coins) {
      c.z += dz; c.mesh.position.z = c.z; c.mesh.rotation.y += dt * 4;
      if (!c.taken && Math.abs(c.z) < 0.9 && Math.abs(this.x - c.lane * LANE_W) < 0.95 && Math.abs(py - c.y) < 1.0) { c.taken = true; c.mesh.visible = false; this.coinsN++; this.events.push('coin'); }
    }
    this.coins = this.coins.filter(c => { if (c.z > KILL_Z || c.taken) { this.scene.remove(c.mesh); return false; } return true; });
    // scenery
    for (const t of this.trees) { t.z += dz; if (t.z > KILL_Z) this.placeTree(t, t.z - 150); }
    const k = dz / 1; this.pathTex.offset.y += k / 4; this.grassTex.offset.y += k / 2; for (const w of this.wallTexes) w.offset.x += w.dir * k / (160 / 60);
    this.animateRunner(dt);
  }
  animateRunner(dt) {
    const g = this.runner; this.runPhase += dt * this.speed * 0.9;
    const s = Math.sin(this.runPhase), air = this.y > 0.01, sl = this.sliding;
    g.position.set(this.x, this.y + (air || sl ? 0 : Math.abs(s) * 0.08), 0);
    g.rotation.x += ((sl ? -1.15 : 0.12) - g.rotation.x) * Math.min(1, dt * 18);
    g.position.y += sl ? 0.0 : 0;
    g.rotation.z = (this.lane * LANE_W - this.x) * -0.08;
    const a = air ? 0.6 : sl ? 0.2 : 0.9;
    this.legL.rotation.x = s * a; this.legR.rotation.x = -s * a;
    this.armL.rotation.x = -s * a * 0.9 + (air ? -2.4 : 0); this.armR.rotation.x = s * a * 0.9 + (air ? -2.4 : 0);
    this.shadow.position.set(this.x, 0.02, 0); const sc = 1 / (1 + this.y * 0.5); this.shadow.scale.set(sc, sc, sc);
  }
  animateCrash(dt) {
    if (!this.crash) return; const c = this.crash; c.t += dt;
    const g = this.runner; g.rotation.x += (Math.PI / 2.1 - g.rotation.x) * Math.min(1, dt * 6); g.position.z = Math.min(1.2, c.t * 3);
    g.position.y = Math.max(0, this.y + Math.sin(Math.min(c.t * 5, Math.PI)) * 0.4 - c.t);
    this.camera.position.x = Math.sin(c.t * 60) * Math.max(0, 0.25 - c.t * 0.4);
  }
  render() {
    // trees instancing
    this.trees.forEach((t, i) => {
      this.v.set(t.x, 2.5 * t.s, t.z); this.q.setFromAxisAngle(this.yAxis || (this.yAxis = new THREE.Vector3(0, 1, 0)), t.rot); this.sc.set(t.s, t.s, t.s);
      this.m4.compose(this.v, this.q, this.sc); this.trunks.setMatrixAt(i, this.m4);
      this.v.set(t.x, 5.6 * t.s, t.z); this.m4.compose(this.v, this.q, this.sc); this.leaves.setMatrixAt(i, this.m4);
      this.v.set(t.x, 7.4 * t.s, t.z); this.m4.compose(this.v, this.q, this.sc); this.leaves2.setMatrixAt(i, this.m4);
    });
    this.trunks.instanceMatrix.needsUpdate = this.leaves.instanceMatrix.needsUpdate = this.leaves2.instanceMatrix.needsUpdate = true;
    if (!this.over) { this.camera.position.x += (this.x * 0.45 - this.camera.position.x) * 0.1; }
    this.camera.lookAt(this.camera.position.x * 0.6, 1.2, -8);
    this.renderer.render(this.scene, this.camera);
  }
  resize() {
    const c = this.renderer.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 78 : 62; this.camera.updateProjectionMatrix();
  }
}

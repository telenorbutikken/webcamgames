// 3D boxing ring with two stylized, animated boxers (Three.js).
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

const UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = k => 1 - Math.pow(1 - k, 3);
// glove targets in boxer-local space (boxer faces +z). s = +1 for the 'L' arm side
const POSE = {
  guard: s => V(s * 0.2, 1.52, 0.32), block: s => V(s * 0.1, 1.74, 0.26),
  jab: s => V(s * 0.08, 1.56, 0.95), hookA: s => V(s * 0.62, 1.5, 0.45), hook: s => V(-s * 0.05, 1.58, 0.8),
  upA: s => V(s * 0.16, 1.08, 0.42), upper: s => V(s * 0.08, 1.82, 0.72),
};
const PUNCH_T = { out: 0.14, back: 0.2 };

class Boxer {
  constructor(color, trim) {
    const g = this.root = new THREE.Group(); this.body = new THREE.Group(); g.add(this.body);
    const m = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.05 });
    this.skin = m('#e0a77f'); const shorts = m(color), glove = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1, emissive: color, emissiveIntensity: 0.15 }), shoe = m('#222');
    const add = (geo, mat, x, y, z, parent = this.body) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); parent.add(o); return o; };
    // legs + shorts
    this.legs = [-1, 1].map(s => { const leg = new THREE.Group(); leg.position.set(s * 0.15, 0.95, 0); this.body.add(leg);
      add(new THREE.CylinderGeometry(0.085, 0.07, 0.85, 10), this.skin, 0, -0.45, 0, leg); add(new THREE.BoxGeometry(0.16, 0.1, 0.3), shoe, 0, -0.88, 0.06, leg); return leg; });
    add(new THREE.CylinderGeometry(0.26, 0.29, 0.34, 14), shorts, 0, 0.98, 0);
    add(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 14), m(trim), 0, 1.14, 0);
    // torso, head
    this.torso = new THREE.Group(); this.torso.position.y = 1.15; this.body.add(this.torso);
    add(new THREE.CylinderGeometry(0.3, 0.24, 0.5, 14), this.skin, 0, 0.24, 0, this.torso).scale.z = 0.7;
    add(new THREE.SphereGeometry(0.3, 16, 12), this.skin, 0, 0.42, 0, this.torso).scale.set(1, 0.45, 0.7);
    this.head = new THREE.Group(); this.head.position.y = 0.66; this.torso.add(this.head);
    add(new THREE.SphereGeometry(0.17, 18, 14), this.skin, 0, 0.06, 0, this.head);
    add(new THREE.SphereGeometry(0.185, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), m(color), 0, 0.08, -0.01, this.head); // headgear
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.025, 8, 8), m('#111'), s * 0.06, 0.08, 0.155, this.head);
    // arms: upper arm + forearm cylinders re-oriented each frame, big gloves
    this.armGeo = new THREE.CylinderGeometry(0.06, 0.055, 1, 8); this.armGeo.translate(0, 0.5, 0);
    this.arms = [1, -1].map(s => ({ s, upper: add(this.armGeo, this.skin, 0, 0, 0, this.body), fore: add(this.armGeo, this.skin, 0, 0, 0, this.body),
      glove: add(new THREE.SphereGeometry(0.12, 16, 12), glove, 0, 0, 0, this.body), pos: POSE.guard(s), anim: null }));
    this.gloveMat = glove; this.t = 0; this.hitT = -9; this.ko = 0; this.lean = 0; this.blockK = 0;
    this.state = { block: false, dodge: 0 };
  }
  throw(arm, type) { const a = this.arms[arm === 'L' ? 0 : 1]; a.anim = { type, t: 0 }; }
  hit(strength = 1) { this.hitT = 0; this.hitS = strength; }
  setKO(on) { this.ko = on ? Math.max(this.ko, 0.0001) : 0; }
  limb(mesh, a, b) { const d = b.clone().sub(a), len = d.length(); mesh.position.copy(a); mesh.scale.set(1, len, 1); mesh.quaternion.setFromUnitVectors(UP, d.normalize()); }
  update(dt) {
    this.t += dt;
    const bob = Math.sin(this.t * 7) * 0.03, sway = Math.sin(this.t * 3.5) * 0.03;
    this.blockK += ((this.state.block ? 1 : 0) - this.blockK) * Math.min(1, dt * 16);
    this.lean += ((this.state.dodge || 0) - this.lean) * Math.min(1, dt * 14);
    // hit reaction
    this.hitT += dt; const hk = this.hitT < 0.35 ? Math.sin(this.hitT / 0.35 * Math.PI) * (this.hitS || 1) : 0;
    this.gloveMat.emissiveIntensity = 0.15 + (this.hitT < 0.15 ? 0.5 : 0);
    this.body.position.set(this.lean * 0.28 + sway, bob, -hk * 0.12);
    this.torso.rotation.set(-hk * 0.25, 0, -this.lean * 0.35);
    this.head.rotation.set(-hk * 0.5, 0, -this.lean * 0.2);
    this.legs[0].rotation.x = Math.sin(this.t * 7) * 0.12; this.legs[1].rotation.x = -Math.sin(this.t * 7) * 0.12;
    // knock-out: fall backwards
    if (this.ko > 0) { this.ko = Math.min(1, this.ko + dt * 1.4); const k = ease(this.ko); this.body.rotation.x = -k * 1.45; this.body.position.y = -k * 0.15; this.body.position.z -= k * 0.4; }
    else this.body.rotation.x = 0;
    // arms
    const tq = new THREE.Matrix4().makeRotationFromEuler(this.torso.rotation);
    for (const a of this.arms) {
      let target = POSE.guard(a.s).lerp(POSE.block(a.s), this.blockK);
      if (a.anim) {
        a.anim.t += dt; const T = a.anim.t, ty = a.anim.type;
        const [from, to] = ty === 'jab' ? [POSE.guard(a.s), POSE.jab(a.s)] : ty === 'hook' ? [POSE.hookA(a.s), POSE.hook(a.s)] : [POSE.upA(a.s), POSE.upper(a.s)];
        if (T < PUNCH_T.out) target = from.clone().lerp(to, ease(T / PUNCH_T.out));
        else if (T < PUNCH_T.out + PUNCH_T.back) target = to.clone().lerp(POSE.guard(a.s), ease((T - PUNCH_T.out) / PUNCH_T.back));
        else a.anim = null;
      }
      if (this.ko > 0) target = V(a.s * 0.45, 1.0, 0.1);
      a.pos.lerp(target, a.anim ? 1 : Math.min(1, dt * 18));
      const sh = V(a.s * 0.3, 1.58, 0).sub(V(0, 1.15, 0)).applyMatrix4(tq).add(V(0, 1.15, 0));
      const g = a.pos.clone(); g.x += this.lean * 0.1;
      const mid = sh.clone().lerp(g, 0.5).add(V(a.s * 0.14, -0.14, -0.05));
      this.limb(a.upper, sh, mid); this.limb(a.fore, mid, g); a.glove.position.copy(g);
    }
  }
}

export class Arena {
  constructor(canvas, { lowPower = false } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, lowPower ? 1 : 1.5)); r.outputColorSpace = THREE.SRGBColorSpace;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color('#0c0a1c'); s.fog = new THREE.Fog('#0c0a1c', 9, 22);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    s.add(new THREE.HemisphereLight('#bcb6ff', '#20142e', 0.9));
    const spot = new THREE.SpotLight('#fff3dd', 60, 18, 0.7, 0.5, 1.3); spot.position.set(0, 7, 1.5); spot.target.position.set(0, 1, 0); s.add(spot, spot.target);
    const rim1 = new THREE.PointLight('#ff3d6e', 8, 8); rim1.position.set(-3, 3, -1.5); const rim2 = new THREE.PointLight('#3d9bff', 8, 8); rim2.position.set(3, 3, -1.5); s.add(rim1, rim2);
    this.buildRing(); this.buildCrowd();
    this.boxers = [new Boxer('#e8213b', '#ffd23d'), new Boxer('#1f6fff', '#ffffff')];
    this.boxers[0].root.position.set(-0.62, 0.5, 0); this.boxers[0].root.rotation.y = Math.PI / 2;
    this.boxers[1].root.position.set(0.62, 0.5, 0); this.boxers[1].root.rotation.y = -Math.PI / 2;
    this.boxers.forEach(b => s.add(b.root));
    this.sparks = []; this.sparkGeo = new THREE.SphereGeometry(0.03, 6, 6);
    this.shake = 0; this.t = 0; this.resize();
  }
  buildRing() {
    const s = this.scene, m = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, emissive: c, emissiveIntensity: e });
    const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
      g.fillStyle = '#2a3f9e'; g.fillRect(0, 0, 512, 512); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 3; g.strokeRect(30, 30, 452, 452);
      g.font = '900 64px sans-serif'; g.fillStyle = 'rgba(255,255,255,.18)'; g.textAlign = 'center'; g.fillText('CAM BOXING', 256, 280);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 6), [m('#1a1a2e'), m('#1a1a2e'), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), m('#1a1a2e'), m('#d11f3a'), m('#1a1a2e')]);
    floor.position.y = 0.25; s.add(floor);
    const post = new THREE.CylinderGeometry(0.07, 0.07, 1.7, 10), cols = ['#e8213b', '#1f6fff', '#e8213b', '#1f6fff'];
    const corners = [[-2.8, -2.8], [2.8, -2.8], [2.8, 2.8], [-2.8, 2.8]];
    corners.forEach(([x, z], i) => { const p = new THREE.Mesh(post, m(cols[i], 0.3)); p.position.set(x, 1.35, z); s.add(p); });
    const ropeCols = ['#ffffff', '#e8213b', '#1f6fff'];
    for (let i = 0; i < 4; i++) { const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4], len = Math.hypot(bx - ax, bz - az);
      for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), m(ropeCols[k], 0.35)); r.position.set((ax + bx) / 2, 0.95 + k * 0.38, (az + bz) / 2); r.rotation.z = Math.PI / 2; r.rotation.y = -Math.atan2(bz - az, bx - ax); s.add(r); } }
  }
  buildCrowd() {
    const N = 260, geo = new THREE.CapsuleGeometry(0.22, 0.5, 3, 6), mat = new THREE.MeshLambertMaterial();
    const mesh = this.crowd = new THREE.InstancedMesh(geo, mat, N); this.fans = [];
    const col = new THREE.Color(), m4 = new THREE.Matrix4();
    for (let i = 0; i < N; i++) {
      const side = i % 3, row = Math.floor(i / 60) % 4; let x, z;
      if (side === 0) { x = -8 + Math.random() * 16; z = -4.5 - row * 1.1 - Math.random() * 0.3; } else { x = (side === 1 ? -1 : 1) * (4.5 + row * 1.1 + Math.random() * 0.3); z = -4 + Math.random() * 8; }
      const f = { x, z, y: 0.6 + row * 0.45, ph: Math.random() * 6, amp: 0 }; this.fans.push(f);
      col.setHSL(Math.random(), 0.35, 0.18 + Math.random() * 0.12); mesh.setColorAt(i, col);
      m4.makeTranslation(x, f.y, z); mesh.setMatrixAt(i, m4);
    }
    this.scene.add(mesh); this.m4 = m4; this.excite = 0;
  }
  spark(p, color) { // little burst at the impact point (p = boxer index that got hit)
    const b = this.boxers[p], head = new THREE.Vector3(); b.head.getWorldPosition(head);
    for (let i = 0; i < 14; i++) { const s = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      s.position.copy(head); s.v = V((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3); s.life = 0.45; this.scene.add(s); this.sparks.push(s); }
  }
  cheer(a = 1) { this.excite = Math.min(2, this.excite + a); }
  update(dt) {
    this.t += dt;
    this.boxers.forEach(b => b.update(dt));
    for (const s of this.sparks) { s.life -= dt; s.position.addScaledVector(s.v, dt); s.v.y -= 6 * dt; s.material.opacity = Math.max(0, s.life / 0.45); }
    this.sparks = this.sparks.filter(s => { if (s.life <= 0) { this.scene.remove(s); s.material.dispose(); return false; } return true; });
    this.excite = Math.max(0, this.excite - dt * 0.8);
    const e = 0.04 + this.excite * 0.12;
    this.fans.forEach((f, i) => { this.m4.makeTranslation(f.x, f.y + Math.abs(Math.sin(this.t * 6 + f.ph)) * e, f.z); this.crowd.setMatrixAt(i, this.m4); });
    this.crowd.instanceMatrix.needsUpdate = true;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sx = (Math.random() - 0.5) * this.shake * 0.12, sy = (Math.random() - 0.5) * this.shake * 0.12;
    const portrait = this.camera.aspect < 1;
    this.camera.position.set(Math.sin(this.t * 0.25) * 0.4 + sx, 2.15 + sy, portrait ? 6.4 : 4.3);
    this.camera.lookAt(0, 1.55, 0);
    this.renderer.render(this.scene, this.camera);
  }
  resize() { const c = this.renderer.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
}

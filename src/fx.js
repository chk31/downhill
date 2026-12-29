// 車・コーン・スライド痕・煙・流れる風の粒
import * as THREE from '../lib/three.module.min.js';
import { Builder, vmat } from './world.js';
import { toWorld, track } from './track.js';
import { glowMat } from './ribbon.js';

const T4 = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), COL = c => new THREE.Color(c);
function car(b, i) {
  const truck = i % 3 !== 1, col = ['#f3efe4', '#5b93a8', '#d9d4c5', '#e2b04a'][i % 4];
  if (truck) { b.box(1.5, 0.75, 1.1, 0, 0.75, 1.05, col); b.box(1.4, 0.6, 0.95, 0, 1.4, 0.95, '#3d5263'); b.box(1.5, 0.1, 1.05, 0, 1.75, 0.95, col); b.box(1.5, 0.5, 2.1, 0, 0.75, -0.6, col); b.box(1.2, 0.5, 1.6, 0, 1.2, -0.6, '#b98a54'); }
  else { b.box(1.55, 0.7, 3.4, 0, 0.7, 0, col); b.box(1.4, 0.6, 1.9, 0, 1.3, -0.2, '#3d5263'); b.box(1.4, 0.08, 1.8, 0, 1.62, -0.2, col); }
  for (const x of [-0.7, 0.7]) for (const z of [-1.05, 1.05]) b.box(0.18, 0.55, 0.55, x, 0.28, z, '#2b2c33'); for (const x of [-0.55, 0.55]) { b.box(0.25, 0.16, 0.06, x, 0.8, truck ? 1.62 : 1.72, '#fff2c4'); b.box(0.25, 0.16, 0.06, x, 0.75, truck ? -1.68 : -1.72, '#d8402f'); }
}
function tuktuk(b, i) {
  const col = ['#2b7fb8', '#d8493a', '#2f9a78', '#f0b433'][i % 4];
  b.box(1.35, 0.5, 2.3, 0, 0.6, -0.2, col); b.box(0.75, 0.6, 0.6, 0, 0.7, 1.1, col); b.box(1.3, 0.55, 0.12, 0, 1.05, -1.25, col); b.box(1.1, 0.15, 0.6, 0, 0.9, -0.8, '#7a2f38'); b.box(0.9, 0.55, 0.05, 0, 1.4, 1.05, '#8fb6c8'); b.box(1.5, 0.12, 2.7, 0, 1.9, -0.1, '#f3b43a'); b.box(1.52, 0.1, 0.5, 0, 1.9, -0.1, col);
  for (const x of [-0.65, 0.65]) { b.box(0.07, 0.95, 0.07, x, 1.4, -1.2, '#e8e2d2'); b.box(0.07, 0.95, 0.07, x, 1.4, 1, '#e8e2d2'); b.box(0.16, 0.5, 0.5, x, 0.25, -0.8, '#2b2833'); b.box(0.2, 0.14, 0.05, x, 0.7, -1.36, '#ff5a3c'); } b.box(0.14, 0.5, 0.5, 0, 0.25, 1.25, '#2b2833'); b.box(0.25, 0.22, 0.06, 0, 0.8, 1.42, '#fff0b8'); b.box(0.4, 0.55, 0.3, 0, 1.2, 0.4, '#e9ddc6'); b.box(0.26, 0.28, 0.26, 0, 1.62, 0.4, '#8a5a3c');
}
function scooter(b, i) {
  const col = ['#2f9a9a', '#d8493a', '#f0b433'][i % 3]; b.box(0.34, 0.35, 1.05, 0, 0.55, -0.15, col); b.box(0.3, 0.12, 0.7, 0, 0.8, -0.3, '#2f2c36'); b.box(0.14, 0.7, 0.12, 0, 0.75, 0.55, col); b.box(0.66, 0.06, 0.08, 0, 1.08, 0.5, '#2f2c36'); b.box(0.2, 0.18, 0.06, 0, 0.98, 0.62, '#fff0b8'); b.box(0.2, 0.1, 0.05, 0, 0.68, -0.7, '#ff5a3c'); for (const z of [-0.5, 0.62]) b.box(0.12, 0.48, 0.48, 0, 0.24, z, '#2b2833');
  b.box(0.42, 0.6, 0.3, 0, 1.2, -0.15, ['#f5ead2', '#4a78b0', '#e88aa0'][i % 3]); b.box(0.28, 0.28, 0.3, 0, 1.66, -0.1, ['#e2503c', '#f5ead2'][i % 2]); for (const x of [-0.24, 0.24]) { b.box(0.13, 0.13, 0.55, x, 1.2, 0.2, '#c98f68'); b.box(0.15, 0.5, 0.18, x * 0.9, 0.6, 0.12, '#3b4c6b'); }
}
function packet(b, i) {
  const c = ['#ffb02e', '#ff4fa3', '#9dff5c'][i % 3]; b.geo(new THREE.ConeGeometry(0.85, 2.4, 4), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.95, 0.7), COL(c)); b.box(1.3, 0.75, 1.2, 0, 0.95, -0.9, '#3a3f9c'); b.box(1.5, 0.12, 1.4, 0, 0.95, -0.9, c); b.box(0.9, 0.35, 0.08, 0, 0.95, -1.55, '#fff'); b.box(0.3, 0.1, 2.6, 0, 0.35, -0.2, c);
}
function cone(b) { b.box(0.42, 0.05, 0.42, 0, 0.03, 0, '#e2562c'); for (const [r1, r2, h, y, c] of [[0.12, 0.17, 0.25, 0.17, '#ef6430'], [0.085, 0.12, 0.16, 0.37, '#fdf8ea'], [0.03, 0.085, 0.25, 0.57, '#ef6430']]) b.geo(new THREE.CylinderGeometry(r1, r2, h, 8), T4(0, y, 0), COL(c)); }
function crate(b, i) {
  if (i % 3 === 2) { b.geo(new THREE.CylinderGeometry(0.27, 0.2, 0.32, 8), T4(0, 0.16, 0), COL('#c98a4a')); for (const [x, z, c] of [[0.1, 0, '#e34b3a'], [-0.1, 0.08, '#f08a3c'], [0, -0.12, '#9dc04a']]) b.geo(new THREE.IcosahedronGeometry(0.13, 0), T4(x, 0.36, z), COL(c)); return; }
  const c = ['#b5783f', '#3a78c0'][i % 2]; b.box(0.55, 0.42, 0.55, 0, 0.21, 0, c); for (const y of [0.08, 0.34]) b.box(0.59, 0.06, 0.59, 0, y, 0, i % 2 ? '#5f9ad8' : '#d39a58'); b.box(0.45, 0.06, 0.45, 0, 0.43, 0, '#e8b04a');
}
function bug(b, i) { const c = ['#ff3d5a', '#ffd23e'][i % 2]; b.geo(new THREE.OctahedronGeometry(0.36, 0), T4(0, 0.45, 0), COL(c)); b.box(0.7, 0.07, 0.07, 0, 0.45, 0, '#fff'); b.box(0.07, 0.07, 0.7, 0, 0.45, 0, '#fff'); b.box(0.5, 0.04, 0.5, 0, 0.03, 0, c); }

/** 名画回廊: 車輪のついた絵の具のチューブと、絵の具バケツ */
const PAINT = ['#d9291c', '#f3cc1e', '#1d4fa3', '#3f9a6a', '#8a5fc0'];
function tube(b, i) {
  const c = PAINT[i % 5], X = (r1, r2, l, z, col, n = 10) => b.geo(new THREE.CylinderGeometry(r1, r2, l, n), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 1, z), COL(col)); X(0.72, 0.72, 2.2, -0.2, '#e9e6dc'); X(0.74, 0.74, 0.9, -0.1, c); X(0.34, 0.72, 0.4, 1.1, '#cfccc2'); X(0.36, 0.36, 0.45, 1.5, '#2b2833', 8); b.box(1.7, 0.7, 0.16, 0, 1, -1.35, '#cfccc2');
  for (const x of [-0.6, 0.6]) for (const z of [-0.9, 0.8]) b.box(0.18, 0.5, 0.5, x, 0.25, z, '#2b2833');
}
function bucket(b, i) { const c = PAINT[(i * 2) % 5]; b.geo(new THREE.CylinderGeometry(0.27, 0.23, 0.46, 9), T4(0, 0.23, 0), COL('#d8d6d0')); b.geo(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 9), T4(0, 0.47, 0), COL(c)); for (const [x, z, h] of [[0.25, 0.05, 0.28], [-0.14, -0.21, 0.36], [0.05, -0.25, 0.2]]) b.box(0.1, h, 0.07, x, 0.47 - h / 2, z, c); }

export class Fx {
  constructor(scene) {
    this.scene = scene; this.cars = []; this.cones = [];
    // 煙
    this.smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#fff6ea', transparent: true, opacity: 0.42, depthWrite: false, flatShading: true }), 70); this.smoke.frustumCulled = false; scene.add(this.smoke);
    this.puffs = Array.from({ length: 70 }, () => ({ l: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 })); this.pi = 0; this.acc = 0;
    // スライド痕
    this.N = 900; this.mark = new THREE.BufferGeometry(); this.mp = new Float32Array(this.N * 18); this.mark.setAttribute('position', new THREE.BufferAttribute(this.mp, 3).setUsage(THREE.DynamicDrawUsage)); const mm = new THREE.Mesh(this.mark, this.markMat = new THREE.MeshBasicMaterial({ color: '#23242c', transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); mm.frustumCulled = false; scene.add(mm); this.mi = 0; this.last = null;
    // 風: 世界に固定された粒を速度方向に伸ばす
    this.M = 260; this.mote = Array.from({ length: this.M }, () => new THREE.Vector3((Math.random() - 0.5) * 60, Math.random() * 12, (Math.random() - 0.5) * 60)); this.lg = new THREE.BufferGeometry(); this.lp = new Float32Array(this.M * 6); this.lg.setAttribute('position', new THREE.BufferAttribute(this.lp, 3).setUsage(THREE.DynamicDrawUsage));
    this.lm = new THREE.LineBasicMaterial({ color: '#fffaf0', transparent: true, depthWrite: false }); const ls = new THREE.LineSegments(this.lg, this.lm); ls.frustumCulled = false; scene.add(ls);
    this.petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.1), new THREE.MeshLambertMaterial({ color: '#ffc4d4', side: THREE.DoubleSide, emissive: '#7a3a48' }), 220); this.petals.frustumCulled = false; scene.add(this.petals); this.pp = Array.from({ length: 220 }, () => [Math.random() * 50, Math.random() * 14, Math.random() * 50, Math.random() * 9]); this.pk = 0;
    this.t = 0; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
  }
  /** コースの車・障害物・粒の色を用意する */
  setCourse(r) {
    for (const m of [...this.cars, ...this.cones]) { this.scene.remove(m); m.geometry.dispose(); }
    const id = track.course.id, cyber = id === 'cyber', mesh = (b, mat = vmat) => { const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = m.receiveShadow = true; m.visible = false; this.scene.add(m); return m; };
    this.cars = r.cars.map((c, i) => { const b = new Builder(); (id === 'art' ? tube : cyber ? packet : id === 'soi' ? (c.small ? scooter : tuktuk) : car)(b, i); const m = mesh(b, cyber ? glowMat : vmat); m.scale.setScalar(1.05); return m; });
    this.cones = r.cones.map((c, i) => { const b = new Builder(); (id === 'art' ? bucket : cyber ? bug : id === 'soi' ? crate : cone)(b, i); const m = mesh(b, cyber ? glowMat : vmat); m.scale.setScalar(1.25); return m; });
    this.petals.material.color.set(cyber ? '#7df6ff' : id === 'soi' ? '#ffb27a' : id === 'toge2' ? '#f08a3c' : '#ffc4d4'); this.petals.material.emissive.set(cyber ? '#37b8d8' : id === 'soi' ? '#a8522a' : id === 'toge2' ? '#8a3a1c' : '#7a3a48'); this.base = cyber ? 0.7 : id === 'soi' ? 0.15 : id === 'toge2' ? 0.6 : 0.12;
    this.smoke.material.color.set(cyber ? '#8ff4ff' : '#fff6ea'); this.markMat.color.set(cyber ? '#5ff6ff' : '#23242c'); this.markMat.opacity = cyber ? 0.75 : 0.38; this.reset();
  }
  reset() { this.mp.fill(0); this.mark.attributes.position.needsUpdate = true; this.last = null; this.puffs.forEach(p => p.l = 0); }
  update(r, pos, fwd, dt, P, still) {
    this.t += dt; const o = {};
    this.cars.forEach((m, i) => { const c = r.cars[i]; m.visible = !!(P.traffic && c?.on); if (!m.visible) return; toWorld(c.s, c.lat, o); m.position.set(o.x, o.y, o.z); m.rotation.order = 'YXZ'; m.rotation.set(Math.atan(o.f.grade) * Math.sign(c.v), o.h + (c.v < 0 ? Math.PI : 0), 0); });
    this.cones.forEach((m, i) => { const c = r.cones[i]; m.visible = !!(P.obstacles && c && Math.abs(c.s - r.p) < 260); if (!m.visible) return; toWorld(c.s, c.lat, o); m.position.set(o.x, o.y, o.z); m.rotation.set(0, 0, 0);
      if (c.hit) { c.t = (c.t || 0) + dt; const q = c.t; if (q > 1.6) m.visible = false; m.position.x += fwd.x * q * 14; m.position.z += fwd.z * q * 14; m.position.y += 5 * q - 5 * q * q - o.f.grade * 14 * q; m.rotation.set(q * 9, 0, q * 7); } });
    // 煙と痕
    const sl = r.mode === 'ride' && Math.abs(r.beta) > 0.35 && r.v > 5 && r.air === 0, hd = r.dir - r.beta, fx = Math.sin(hd), fz = Math.cos(hd);
    if (sl || (r.mode === 'bail' && r.bail < 0.6)) { this.acc += dt * r.v * 1.7; while (this.acc > 1) { this.acc--; const p = this.puffs[this.pi++ % 70], e = Math.random() < 0.5 ? 0.42 : -0.42; p.l = 1; p.s = 0.1 + Math.random() * 0.12; p.p.set(pos.x + fx * e, pos.y + 0.08, pos.z + fz * e); p.v.copy(fwd).multiplyScalar(r.v * 0.25).add(new THREE.Vector3(Math.random() - 0.5, 0.6 + Math.random() * 0.7, Math.random() - 0.5)); } }
    if (r.land > 0.93 && !this.landed) for (let k = 0; k < 12; k++) { const p = this.puffs[this.pi++ % 70], a = k * 0.52; p.l = 1; p.s = 0.12; p.p.set(pos.x, pos.y + 0.08, pos.z); p.v.copy(fwd).multiplyScalar(r.v * 0.5).add(new THREE.Vector3(Math.sin(a) * 2.4, 0.5, Math.cos(a) * 2.4)); } this.landed = r.land > 0;
    this.puffs.forEach((p, i) => { p.l = Math.max(0, p.l - dt * 1.5); p.p.addScaledVector(p.v, dt); const s = p.l > 0 ? p.s * (1 + (1 - p.l) * 2.4) * Math.min(1, p.l * 2.5) : 0; this.m4.makeScale(s, s, s).setPosition(p.p); this.smoke.setMatrixAt(i, this.m4); }); this.smoke.instanceMatrix.needsUpdate = true;
    if (sl) { const now = [0.42, -0.42].map(e => [pos.x + fx * e, pos.y + 0.03 - r.f.grade * e * Math.cos(r.beta), pos.z + fz * e]); if (this.last && Math.hypot(now[0][0] - this.last[0][0], now[0][2] - this.last[0][2]) < 4) { const w = 0.05, ax = -fwd.z * w, az = fwd.x * w; now.forEach((n, k) => { const l = this.last[k], b = (this.mi++ % this.N) * 18; this.mp.set([l[0] - ax, l[1], l[2] - az, l[0] + ax, l[1], l[2] + az, n[0] + ax, n[1], n[2] + az, l[0] - ax, l[1], l[2] - az, n[0] + ax, n[1], n[2] + az, n[0] - ax, n[1], n[2] - az], b); }); this.mark.attributes.position.needsUpdate = true; } this.last = now; } else this.last = null;
    // 風の粒
    const wrap = (v, c, h) => c + ((((v - c + h) % (2 * h)) + 2 * h) % (2 * h)) - h, sp = Math.max(0, r.v - 8) / 30, len = still ? 0 : 0.028 * r.v, vy = -r.f.grade; this.lm.opacity = Math.min(0.6, sp * 0.42 * (1 + r.flow * 0.6)) * P.streaks;
    this.mote.forEach((q, i) => { q.x = wrap(q.x, pos.x + fwd.x * 14, 26); q.z = wrap(q.z, pos.z + fwd.z * 14, 26); q.y = wrap(q.y, pos.y + 5, 6); this.lp.set([q.x, q.y, q.z, q.x + fwd.x * len, q.y + vy * len, q.z + fwd.z * len], i * 6); }); this.lg.attributes.position.needsUpdate = true;
    this.pk += ((track.zone[r.idx] === 'sakura' ? 1 : track.zone[r.idx] === 'shed' ? 0 : this.base) - this.pk) * Math.min(1, dt * 1.5);
    this.pp.forEach((q, i) => { q[0] = wrap(q[0] + dt * 0.9, pos.x + fwd.x * 12, 25); q[2] = wrap(q[2] + dt * 0.4, pos.z + fwd.z * 12, 25); q[1] = wrap(q[1] - dt * 0.8, pos.y + 5, 7); const s = i / 220 < this.pk ? 1 : 0; this.m4.compose(new THREE.Vector3(...q), this.q.setFromEuler(this.e.set(this.t * 2 + q[3], this.t * 1.4 + q[3] * 2, q[3])), new THREE.Vector3(s, s, s)); this.petals.setMatrixAt(i, this.m4); }); this.petals.instanceMatrix.needsUpdate = true;
  }
}

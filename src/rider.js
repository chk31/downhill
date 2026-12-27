// 板と乗り手。姿勢（関節位置）を混ぜて、手足は2関節IKで曲げる
import * as THREE from '../lib/three.module.min.js';
import { Builder, vmat } from './world.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 板ローカル: +z 進行方向, +x 左。レギュラースタンスで体は右(-x)を向く
const POSE = {
  stand: { hip: [0.06, 0.84, -0.04], chest: [-0.02, 1.26, 0.05], head: [-0.05, 1.56, 0.12], hf: [-0.2, 0.98, 0.5], hb: [-0.12, 1, -0.45] },
  tuck: { hip: [0.12, 0.62, -0.3], chest: [-0.02, 0.8, 0.14], head: [-0.05, 0.92, 0.44], hf: [0.2, 0.72, -0.28], hb: [0.16, 0.7, -0.34] },
  toe: { hip: [-0.24, 0.56, -0.08], chest: [-0.52, 0.86, 0.06], head: [-0.68, 1.12, 0.14], hf: [-0.98, 0.1, 0.22], hb: [-0.1, 1.25, -0.42] },
  heel: { hip: [0.4, 0.5, -0.06], chest: [0.46, 0.92, 0.08], head: [0.42, 1.24, 0.14], hf: [-0.1, 1.05, 0.55], hb: [0.95, 0.1, -0.22] },
  push: { hip: [-0.02, 0.88, 0.14], chest: [-0.05, 1.24, 0.36], head: [-0.06, 1.5, 0.52], hf: [-0.35, 0.95, 0.5], hb: [0.3, 0.95, 0.1] },
};
const NAMES = ['hip', 'chest', 'head', 'hf', 'hb'];

export class Rider {
  constructor(scene) {
    this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.board = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.board, this.body); scene.add(this.root);
    const mesh = (f, parent) => { const b = new Builder(); f(b); const m = new THREE.Mesh(b.geometry(), vmat); m.castShadow = true; parent.add(m); return m; };
    mesh(b => {
      const o = [[0, -0.62], [0.09, -0.56], [0.13, -0.3], [0.13, 0.3], [0.08, 0.56], [0, 0.64]], top = new THREE.Color('#e9b872'), side = new THREE.Color('#a8643a'), grip = new THREE.Color('#33343c');
      for (let i = 0; i < 5; i++) { const [a, z] = o[i], [c, w] = o[i + 1]; b.quad(V(-a, .125, z), V(a, .125, z), V(c, .125, w), V(-c, .125, w), i === 2 ? grip : top); b.quad(V(-a, .1, z), V(a, .1, z), V(c, .1, w), V(-c, .1, w), side); for (const s of [-1, 1]) b.quad(V(s * a, .1, z), V(s * a, .125, z), V(s * c, .125, w), V(s * c, .1, w), side); }
      for (const z of [-0.42, 0.42]) b.box(0.24, 0.035, 0.06, 0, 0.06, z, '#aab0b5');
    }, this.board);
    this.wheels = []; for (const z of [-0.42, 0.42]) for (const x of [-0.14, 0.14]) { const m = mesh(b => { b.geo(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8), new THREE.Matrix4().makeRotationZ(Math.PI / 2), new THREE.Color('#ef6a3a')); b.box(0.065, 0.02, 0.02, 0, 0.025, 0, '#fff3da'); }, this.board); m.position.set(x, 0.045, z); this.wheels.push(m); }
    const limb = (w, c, t = w) => mesh(b => b.geo(new THREE.CylinderGeometry(t / 2, w / 2, 1, 6), null, new THREE.Color(c)), this.body);
    this.thF = limb(0.15, '#3b4c6b', 0.19); this.shF = limb(0.12, '#34435f', 0.15); this.thB = limb(0.15, '#3b4c6b', 0.19); this.shB = limb(0.12, '#34435f', 0.15);
    this.torso = limb(0.26, '#f4a52c', 0.4); this.torso.scale.z = 0.7; this.pelvis = mesh(b => b.box(0.27, 0.2, 0.25, 0, 0, 0, '#3b4c6b'), this.body);
    this.uaF = limb(0.11, '#f4a52c', 0.13); this.faF = limb(0.08, '#e8963a', 0.1); this.uaB = limb(0.11, '#f4a52c', 0.13); this.faB = limb(0.08, '#e8963a', 0.1);
    const glove = b => b.box(0.11, 0.09, 0.12, 0, 0, 0, '#f7f1e3'), shoe = b => { b.box(0.27, 0.09, 0.12, -0.04, 0.045, 0, '#f7f1e3'); b.box(0.28, 0.03, 0.13, -0.04, 0.01, 0, '#d8492f'); };
    this.gF = mesh(glove, this.body); this.gB = mesh(glove, this.body); this.fF = mesh(shoe, this.body); this.fB = mesh(shoe, this.body);
    this.head = mesh(b => { b.geo(new THREE.IcosahedronGeometry(0.175, 1), new THREE.Matrix4().makeScale(1, 0.98, 1.12), new THREE.Color('#e4573a')); b.box(0.26, 0.1, 0.09, 0, -0.01, 0.155, '#26303f'); b.box(0.07, 0.03, 0.34, 0, 0.165, -0.02, '#fff3da'); b.box(0.2, 0.09, 0.15, 0, -0.14, 0.06, '#f0c29c'); }, this.body);
    this.scarf = Array.from({ length: 5 }, (_, i) => limb(0.13 - i * 0.012, i % 2 ? '#fff3da' : '#1f8a8c', 0.13)); this.scarf.forEach(s => s.castShadow = false);
    this.w = { stand: 1, tuck: 0, toe: 0, heel: 0, push: 0 }; this.J = Object.fromEntries(NAMES.map(n => [n, V()])); this.t = 0; this.lean = 0;
  }
  seg(m, a, b, sx = 1) { const d = V().subVectors(b, a), l = d.length() || 1e-3; m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)); m.scale.y = l; }
  ik(up, lo, a, b, l1, l2, pole) {
    const d = V().subVectors(b, a); let l = d.length(); if (l > l1 + l2 - 0.01) { l = l1 + l2 - 0.01; b = a.clone().add(d.setLength(l)); } d.setLength(1);
    const c = (l1 * l1 + l * l - l2 * l2) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - c * c)), p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), k = a.clone().addScaledVector(d, c).addScaledVector(p, h);
    this.seg(up, a, k); this.seg(lo, k, b); return b;
  }
  update(r, dt, m) {
    this.t += dt; const t = this.t, w = this.w, sl = Math.min(1, Math.abs(r.beta) / 0.7), e = 1 - Math.exp(-14 * dt);
    const pushing = r.push * (1 - sl), tk = r.tuck * (1 - sl) * (1 - pushing), T = { toe: r.beta > 0 ? sl : 0, heel: r.beta < 0 ? sl : 0, tuck: tk, push: pushing }; T.stand = Math.max(0, 1 - sl - tk - pushing);
    for (const k in w) w[k] += (T[k] - w[k]) * e;
    const J = this.J; for (const n of NAMES) { J[n].set(0, 0, 0); for (const k in w) { const p = POSE[k][n]; J[n].x += p[0] * w[k]; J[n].y += p[1] * w[k]; J[n].z += p[2] * w[k]; } }
    const fly = Math.min(1, r.air * 3), crouch = 0.16 * fly + 0.34 * r.land + (r.stair ? 0.08 : 0) + 0.13 * Math.abs(r.lean) * w.stand + r.wobble * 0.1, sh = r.wobble * 0.09, bob = Math.sin(t * 31) * 0.006 * Math.min(1, r.v / 25);
    for (const n of ['hip', 'chest', 'head']) { J[n].y += bob - crouch; J[n].x += Math.sin(t * 19) * sh * (n === 'hip' ? 0.4 : 1); }
    for (const n of ['hf', 'hb']) { J[n].y += 0.32 * fly * (1 - w.tuck); J[n].z *= 1 + 0.35 * fly * (1 - w.tuck); }
    J.hf.y += Math.sin(t * 17) * sh * 2 + 0.25 * w.stand * Math.abs(r.lean); J.hb.y += Math.cos(t * 15) * sh * 2 + 0.2 * w.stand * Math.abs(r.lean);
    const F = V(0, 0.125, 0.25), B = V(0, 0.125, -0.26), ph = t * 7;
    if (w.push > 0.02) { F.z -= 0.05 * w.push; B.lerp(V(-0.26, Math.max(0.02, Math.sin(ph) * 0.3 + 0.1), 0.05 + Math.cos(ph) * 0.5), Math.min(1, w.push * 1.3)); }
    if (r.brake > 0.02) { B.lerp(V(-0.28, 0.02, 0.08), r.brake); J.hip.y -= 0.09 * r.brake; }
    // 傾き: カーブの内側へ体ごと倒す
    this.lean += (r.lean * Math.min(1, r.v / 12) * (1 - sl * 0.6) - this.lean) * e; const wob = Math.sin(t * 23) * r.wobble * 0.13;
    this.body.rotation.z = this.lean * 0.42 + wob; this.board.rotation.z = this.lean * 0.16 + wob * 0.5; this.board.rotation.y = wob;
    const pF = V(-0.8, 0.2, 0.7), pB = V(-0.7, 0.2, -0.25); if (w.push > 0.5 || r.brake > 0.5) pB.set(-0.4, 0, 1);
    const hip = J.hip, hF = hip.clone().add(V(0, -0.03, 0.1)), hB = hip.clone().add(V(0, -0.03, -0.1));
    const f = this.ik(this.thF, this.shF, hF, F.clone().setY(F.y + 0.06), 0.42, 0.42, pF), b = this.ik(this.thB, this.shB, hB, B.clone().setY(B.y + 0.06), 0.42, 0.42, pB);
    this.fF.position.copy(f).y -= 0.06; this.fB.position.copy(b).y -= 0.06; this.pelvis.position.copy(hip); this.seg(this.torso, hip, J.chest.clone().lerp(J.head, 0.2));
    const ax = V(0.05, 0, 0.19); this.gF.position.copy(this.ik(this.uaF, this.faF, J.chest.clone().add(ax), J.hf, 0.32, 0.31, V(0.5, -0.6, 0.3))); this.gB.position.copy(this.ik(this.uaB, this.faB, J.chest.clone().sub(ax), J.hb, 0.32, 0.31, V(0.5, -0.6, -0.4)));
    this.head.position.copy(J.head); this.head.rotation.set(0.1, -r.beta * -0.75 - 0.12 - r.lean * 0.35, -this.body.rotation.z * 0.6);
    // マフラーは進行方向の逆へなびく（板が横を向いても風下へ）
    const wind = V(Math.sin(r.beta) * -1, 0.05, -Math.cos(r.beta)).normalize(), sp = Math.min(1, r.v / 22); let p = J.chest.clone().lerp(J.head, 0.42).addScaledVector(wind, 0.1);
    this.scarf.forEach((s, i) => { const q = p.clone().addScaledVector(wind, 0.17 * (0.25 + 0.75 * sp)); q.y += -0.13 * (1 - sp) + Math.sin(t * (9 + 14 * sp) - i * 1.1) * 0.035 * (i + 1) * 0.6; q.x += Math.cos(t * (8 + 12 * sp) - i * 0.9) * 0.02 * i; this.seg(s, p, q); s.scale.z = 0.35; p = q; });
    this.wheels.forEach(q => q.rotation.x += r.v * dt * 6 * Math.cos(r.beta));
    if (r.mode === 'bail') {                                 // 転倒: 体は転がり、板は脇へ飛ぶ
      const q = r.bail, a = Math.min(1, q * 5); this.body.position.set(0, 0.35 * a + Math.abs(Math.sin(q * 6)) * 0.5 * Math.exp(-q * 2.5), 0); this.body.rotation.set(q * 9 * Math.exp(-q * 0.7), 0, 1.2 * a);
      this.board.position.set(-q * 1.8, Math.abs(Math.sin(q * 5)) * 0.8 * Math.exp(-q * 1.6), q * 2.5); this.board.rotation.set(q * 4, q * 9, q * 7);
    } else { this.body.position.set(0, 0, 0); this.body.rotation.x = 0; this.board.position.set(0, 0, 0); this.board.rotation.x = 0; }
    this.root.matrix.copy(m); this.root.matrixWorldNeedsUpdate = true;
  }
}

// ゴースト: いちばん速かった走りを録っておき、半透明で並走させる。当たり判定はない
import * as THREE from '../lib/three.module.min.js';
import { Rider } from './rider.js';
export const HZ = 8;
// 1コマの中身。前半は前のコマとの差、後半はそのままの値を 16bit 整数で持つ
const DIFF = [['x', 100], ['y', 100], ['z', 100], ['p', 100], ['dir', 1000]], RAW = [['beta', 1000], ['lean', 1000], ['tuck', 1000], ['air', 1000], ['gr', 1000], ['bk', 1000]], KEYS = [...DIFF, ...RAW].map(q => q[0]), N = KEYS.length;
const i16 = v => Math.max(-32768, Math.min(32767, Math.round(v))), lerp = (a, b, u) => a + (b - a) * u;

export function pack(rows) {
  const d = new Int16Array(rows.length * N), was = DIFF.map(() => 0), base = DIFF.map(([k]) => rows[0][k]);      // 丸めの誤差がたまらないよう、丸めたあとの値との差をとる
  rows.forEach((f, i) => { DIFF.forEach(([k, q], j) => { was[j] += d[i * N + j] = i16((f[k] - base[j]) * q - was[j]); }); RAW.forEach(([k, q], j) => { d[i * N + DIFF.length + j] = i16(f[k] * q); }); });
  const b = new Uint8Array(d.buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { base, data: btoa(s) };
}
export function unpack({ base, data }) {
  const s = atob(data), b = Uint8Array.from(s, c => c.charCodeAt(0)), d = new Int16Array(b.buffer, 0, b.length >> 1), was = DIFF.map(() => 0), out = [];
  for (let i = 0; i + N <= d.length; i += N) { const f = {}; DIFF.forEach(([k, q], j) => { was[j] += d[i + j]; f[k] = base[j] + was[j] / q; }); RAW.forEach(([k, q], j) => { f[k] = d[i + DIFF.length + j] / q; }); out.push(f); }
  return out;
}
/** 走りを録る。描画の間隔に関係なく、きっちり 1/HZ 秒ごとの姿にそろえる */
export class Recorder {
  reset() { this.rows = []; this.was = null; }
  add(t, f) {
    if (!this.was) { this.rows = [f]; this.was = [t, f]; return; }
    const [t0, a] = this.was; if (t <= t0) return;
    for (let q = this.rows.length / HZ; q <= t; q = this.rows.length / HZ) { const u = Math.max(0, Math.min(1, (q - t0) / (t - t0))), o = {}; for (const k of KEYS) o[k] = lerp(a[k], f[k], u); if (a.air < 0 || f.air < 0) o.air = f.air; this.rows.push(o); }
    this.was = [t, f];
  }
  done(time) { if (this.was) this.rows.push(this.was[1]); return { v: 1, time, ...pack(this.rows) }; }
}
export class Ghost {
  constructor(scene) { this.scene = scene; this.rows = null; this.time = 0; this.rider = null; this.m = new THREE.Matrix4(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3(); }
  load(g, board = 'standard') {
    if (g && this.rider && this.board !== board) { this.rider.deck.set(board); this.dress(); } this.board = board;
    this.rows = null; this.hide(); try { if (g) { this.rows = unpack(g); this.time = g.time; if (this.rows.length < 3) this.rows = null; } } catch { this.rows = null; }
    if (this.rows) { let top = -1e9; this.far = this.rows.map(f => top = Math.max(top, f.p)); }
  }
  hide() { if (this.rider) this.rider.root.visible = false; }
  /** 進み p にゴーストが着いた時刻 */
  at(p) { const f = this.far; let a = 0, b = f.length - 1; if (p <= f[0]) return 0; if (p >= f[b]) return this.time; while (b - a > 1) { const m = (a + b) >> 1; if (f[m] < p) a = m; else b = m; } return Math.min(this.time, (a + (p - f[a]) / Math.max(1e-6, f[b] - f[a])) / HZ); }
  gap(r) { return this.rows && r.started && !r.done ? r.time - this.at(r.p) : null; }
  make() {
    this.rider = new Rider(this.scene, this.board); this.mat = new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    this.dress();
  }
  dress() {
    this.rider.root.traverse(o => { if (o.isMesh) { o.material = this.mat; o.castShadow = o.receiveShadow = false; o.renderOrder = 3; } });
  }
  update(t, dt, me, cam, on) {
    if (!on || !this.rows || t <= 0 || t >= this.time) { this.hide(); return; } if (!this.rider) this.make();
    const i = Math.min(this.rows.length - 2, t * HZ | 0), a = this.rows[i], b = this.rows[i + 1], u = Math.min(1, t * HZ - i), f = {}; for (const k of KEYS) f[k] = lerp(a[k], b[k], u);
    const down = a.air < 0, { a: left, b: up, c: fwd } = this, h = f.dir - f.beta, d = Math.hypot(f.x - me.x, f.z - me.z), dc = Math.hypot(f.x - cam.x, f.y + 1 - cam.y, f.z - cam.z);
    // 重なるときと、カメラの目の前では薄くして、前を隠さない
    const see = 0.42 * Math.min(1, 0.25 + Math.max(0, d - 1.2) / 6) * Math.max(0, Math.min(1, (dc - 2) / 2.5)) * (down ? 0.4 : 1); this.rider.root.visible = see > 0.01 && d < 260; if (!this.rider.root.visible) return; this.mat.opacity = see;
    const slope = q => { const w = -(q - f.dir); return -f.gr * Math.cos(w) - f.bk * Math.sin(w); };
    fwd.set(Math.sin(h), slope(h), Math.cos(h)).normalize(); left.set(Math.cos(h), slope(h + Math.PI / 2), -Math.sin(h)).normalize(); up.crossVectors(fwd, left).normalize(); left.crossVectors(up, fwd);
    this.m.makeBasis(left, up, fwd).scale(new THREE.Vector3(1.12, 1.12, 1.12)).setPosition(f.x, f.y, f.z);
    this.rider.update({ mode: 'ride', v: Math.hypot(b.x - a.x, b.z - a.z) * HZ, beta: f.beta, lean: f.lean, tuck: f.tuck, air: Math.max(0, f.air), push: 0, brake: 0, land: 0, wobble: 0, tilt: 0, vy: 0 }, dt, this.m);
  }
}

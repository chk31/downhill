// 景色の共通部品。すべて手続き生成する
import * as THREE from '../lib/three.module.min.js';
import { track as T, HALF, frame } from './track.js';

let seed = 7; export const reseed = v => { seed = v; };
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
export const rr = (a, b) => a + rnd() * (b - a);
export const smooth = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
export const C = h => new THREE.Color(h);
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function hash(x, z) { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); }
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}

/** 面ごとに色を持つ三角形をためて1メッシュにする */
class Builder {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  geo(g, m, col) {
    g = g.index ? g.toNonIndexed() : g; const a = g.attributes.position, v = V();
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b); }
    return this;
  }
  box(w, h, d, x, y, z, col, m) { const t = new THREE.Matrix4().makeTranslation(x, y, z); if (m) t.premultiply(m); return this.geo(new THREE.BoxGeometry(w, h, d), t, C(col)); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
}
export { Builder };
export const vmat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

// ---------------------------------------------------------------- 地形
const CELL = 6, PAD = 330;
export const G = { x0: 0, z0: 0, nx: 0, nz: 0, h: null, d: null, side: null, near: null };
/** opt.sea: 海側へ落とす / opt.hill: 山側の高さ / opt.rough: 起伏 */
export function makeTerrain(opt = { sea: true, hill: 105, rough: 1 }) {
  G.x0 = Math.min(...T.x) - PAD; G.z0 = Math.min(...T.z) - 170;
  G.nx = Math.ceil((Math.max(...T.x) + PAD - G.x0) / CELL) + 1; G.nz = Math.ceil((Math.max(...T.z) + 260 - G.z0) / CELL) + 1;
  const N = G.nx * G.nz; G.h = new Float32Array(N); G.d = new Float32Array(N); G.near = new Int32Array(N); G.lat = new Float32Array(N);
  // z ごとの道の平均的な x（海側/山側の判定用）
  const cx = new Float64Array(G.nz), cw = new Float64Array(G.nz);
  for (let i = 0; i < T.n; i++) { const j = Math.round((T.z[i] - G.z0) / CELL); for (let q = -25; q <= 25; q++) if (j + q >= 0 && j + q < G.nz) { cx[j + q] += T.x[i]; cw[j + q]++; } }
  for (let j = 0; j < G.nz; j++) cx[j] = cw[j] ? cx[j] / cw[j] : j ? cx[j - 1] : 0;
  const isBridge = T.zone.map(z => z === 'bridge' ? 1 : 0), br = new Float64Array(T.n);
  for (let i = 0; i < T.n; i++) if (isBridge[i]) { let e = 0; while (e < 14 && isBridge[i - e] && isBridge[i + e]) e++; br[i] = smooth(2, 14, e); }
  const W = HALF;
  for (let j = 0; j < G.nz; j++) {
    const z = G.z0 + j * CELL; const cand = []; for (const [a, b] of T.paths) for (let i = a; i < b; i += 2) if (Math.abs(T.z[i] - z) < 420) cand.push(i);
    for (let g = 0; g < G.nx; g++) {
      const x = G.x0 + g * CELL, id = j * G.nx + g; let bd = 1e18, bi = 0, floor = Infinity, sw = 0, sh = 0, sb = 0;
      for (let q = 0; q < cand.length; q++) {
        const i = cand[q], dx = x - T.x[i], dz = z - T.z[i], d2 = dx * dx + dz * dz; if (d2 < bd) { bd = d2; bi = i; }
        if (opt.narrow && d2 < 196 && d2 < (T.half[i] + T.edge[i] + 9) ** 2) floor = Math.min(floor, T.y[i] - 1.15);
        if (q % 4 === 0) { const w = 1 / (d2 * Math.sqrt(d2) + 60); sw += w; sh += w * T.y[i]; }
      }
      const h = T.h[bi], dx = x - T.x[bi], dz = z - T.z[bi], along = dx * Math.sin(h) + dz * Math.cos(h);
      const d = Math.sqrt(bd), lat = -dx * Math.cos(h) + dz * Math.sin(h), side = lat > 0 ? T.right[bi] : T.left[bi];
      const u = Math.max(-1, Math.min(1, (x - cx[j] + 20) / 300)), end = smooth(T.z[T.n - 1] - 330, T.z[T.n - 1] - 60, z);
      let nat = sw ? sh / sw : 0;
      nat += u > 0 ? opt.hill * smooth(0, 1, u) * (1 - end * 0.6) : 0;
      if (u < 0 && opt.sea) nat += (Math.max(-26, Math.min(nat - 26, nat * 0.45 - 60)) - nat) * smooth(0.05, 1, -u);
      nat += ((noise(x / 70, z / 70) - 0.45) * 30 + (noise(x / 24, z / 24) - 0.5) * 9) * opt.rough * (1 - end * 0.8);
      nat += (-14 - nat) * smooth(T.z[T.n - 1] - 25, T.z[T.n - 1] + 45, z);      // コース終端の先は海
      const roadY = T.y[bi] - along * T.grade[bi] - Math.max(-W - 2, Math.min(W + 2, lat)) * T.bank[bi] - 0.95;
      const w0 = opt.narrow ? T.half[bi] + T.edge[bi] : W, near = roadY + (side === 'w' && opt.sea ? (opt.narrow ? 4 : 5.6) * smooth(w0 + 7, w0 + 12, d) : 0);
      let y = near + (nat - near) * smooth(w0 + 11, w0 + 62, d);
      if (opt.narrow) y = Math.min(y, floor);
      y -= (br[bi] || 0) * 30 * (1 - smooth(50, 150, d));
      G.h[id] = y; G.d[id] = d; G.near[id] = bi; G.lat[id] = lat;
    }
  }
}
export function groundY(x, z) {
  const u = (x - G.x0) / CELL, v = (z - G.z0) / CELL, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= G.nx - 1 || j >= G.nz - 1) return -30;
  const a = u - i, b = v - j, q = j * G.nx + i, h = G.h, h0 = h[q], h2 = h[q + G.nx + 1];
  return b > a ? h0 + b * (h[q + G.nx] - h0) + a * (h2 - h[q + G.nx]) : h0 + a * (h[q + 1] - h0) + b * (h2 - h[q + 1]);
}
export const roadDist = (x, z) => { const i = Math.round((x - G.x0) / CELL), j = Math.round((z - G.z0) / CELL); return i < 0 || j < 0 || i >= G.nx || j >= G.nz ? 999 : G.d[j * G.nx + i]; };

export function terrainMeshes(scene, cols = {}) {
  const grass = (cols.grass || ['#7fa650', '#93b657', '#6f9a4c', '#a5bd60']).map(C), rock = [C('#a88f78'), C('#96806d'), C('#b59c82')], sand = [C('#e9d3a0'), C('#dfc693')], forest = (cols.forest || ['#5c8a48', '#527f45']).map(C);
  const S = 48;
  for (let J = 0; J < G.nz - 1; J += S) for (let I = 0; I < G.nx - 1; I += S) {
    const b = new Builder(), at = (i, j) => V(G.x0 + i * CELL, G.h[j * G.nx + i], G.z0 + j * CELL);
    for (let j = J; j < Math.min(J + S, G.nz - 1); j++) for (let i = I; i < Math.min(I + S, G.nx - 1); i++) {
      const a = at(i, j), p = at(i, j + 1), q = at(i + 1, j + 1), r = at(i + 1, j); if (Math.max(a.y, p.y, q.y, r.y) < -3) continue;
      for (const [m, n, o] of [[a, p, q], [a, q, r]]) {
        const ny = V().subVectors(n, m).cross(V().subVectors(o, m)).normalize().y, y = (m.y + n.y + o.y) / 3, e = hash(m.x + n.x, o.z + n.z);
        const pal = y < 3.2 ? sand : ny < 0.72 + e * 0.05 ? rock : G.d[j * G.nx + i] > 45 && noise(m.x / 60, m.z / 60) > 0.4 ? forest : grass;
        b.tri(m, n, o, pal[Math.floor(e * pal.length)]);
      }
    }
    if (!b.p.length) continue;
    const m = new THREE.Mesh(b.geometry(), vmat); m.receiveShadow = true; scene.add(m);
  }
}

// ---------------------------------------------------------------- 置きもの
let IM = {};
export function place(kind, x, y, z, s = 1, ry = rnd() * 6.28, sy = s) {
  const c = Math.floor(z / 220); (IM[kind + '|' + c] ??= []).push([x, y, z, s, ry, sy]);
}
export function blob(b, r, x, y, z, cols, sq = 0.85, detail = 1, turn = 0) {      // turn: 近くに並べる玉の向きをばらし、面どうしがかみ合ってギザギザに見えるのを防ぐ
  const g = new THREE.IcosahedronGeometry(r, detail); if (turn) g.rotateX(turn * 5).rotateY(turn * 11); const a = g.attributes.position, v = V();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = 0.82 + 0.36 * hash(Math.round(v.x * 40), Math.round(v.y * 40 + v.z * 90)); a.setXYZ(i, v.x * k + x, v.y * k * sq + y, v.z * k + z); }
  for (let i = 0; i < a.count; i += 3) { const p = [0, 1, 2].map(q => V().fromBufferAttribute(a, i + q)); b.tri(...p, C(cols[(hash(i, r) * cols.length) | 0])); }
}
export function kinds() {
  const K = {}, mk = f => { const b = new Builder(); f(b); return b.geometry(); };
  const trunk = (b, h, r, c = '#7a5a42') => b.geo(new THREE.CylinderGeometry(r * 0.7, r, h, 5), new THREE.Matrix4().makeTranslation(0, h / 2 - 0.4, 0), C(c));
  const cedar = cols => mk(b => { trunk(b, 3, 0.28); [[2.3, 4.6, 3.6], [1.85, 4.2, 6], [1.3, 3.8, 8.3]].forEach(([r, h, y], i) => b.geo(new THREE.ConeGeometry(r, h, 6), new THREE.Matrix4().makeRotationY(i).setPosition(0, y, 0), C(cols[i]))); });
  K.cedar = cedar(['#33684c', '#3b7552', '#478459']); K.cedar2 = cedar(['#3f7347', '#4b814b', '#5b9152']);
  K.broad = mk(b => { trunk(b, 3, 0.26); blob(b, 2.1, 0, 4.2, 0, ['#77a845', '#86b54c', '#6a9c42']); blob(b, 1.4, 1.2, 5.2, 0.5, ['#8fbd52', '#7fae48']); });
  K.sakura = mk(b => { trunk(b, 3, 0.3, '#5d4640'); blob(b, 2.3, 0, 4.3, 0, ['#fcc6d3', '#ffd7df', '#f9b5c7'], 0.75); blob(b, 1.6, 1.8, 4, 0.4, ['#ffe0e6', '#fcc9d5'], 0.75); blob(b, 1.5, -1.5, 4.8, -0.5, ['#fdd0da', '#f9bccb'], 0.8); });
  K.bush = mk(b => blob(b, 0.8, 0, 0.35, 0, ['#6f9d48', '#7eac50', '#5f8f45'], 0.7));
  K.rock = mk(b => blob(b, 0.9, 0, 0.2, 0, ['#a4917d', '#8f7e6d', '#b5a28c'], 0.7));
  K.delin = mk(b => { b.box(0.1, 1, 0.1, 0, 0.5, 0, '#faf7ee'); b.box(0.13, 0.2, 0.13, 0, 0.85, 0, '#f0702a'); });
  K.chev = mk(b => { b.box(0.08, 1.7, 0.08, 0, 0.6, 0, '#8d9296'); b.box(1.1, 0.75, 0.06, 0, 1.55, 0, '#f6c544'); for (const y of [-1, 1]) b.geo(new THREE.BoxGeometry(0.46, 0.14, 0.05), new THREE.Matrix4().makeRotationZ(y * 0.75).setPosition(0, 1.55 + y * 0.15, -0.04), C('#22252b')); });
  K.pole = mk(b => { b.geo(new THREE.CylinderGeometry(0.12, 0.18, 9, 6), new THREE.Matrix4().makeTranslation(0, 4, 0), C('#a39a8e')); b.box(2, 0.12, 0.12, 0, 7.8, 0, '#77706a'); b.box(1.4, 0.12, 0.12, 0, 7.1, 0, '#77706a'); b.box(0.45, 0.8, 0.45, 0.3, 6.2, 0, '#8d9296'); });
  ['#e8e0d0', '#f0d9b5', '#d9e2e0', '#e9c7b4'].forEach((w, i) => K['house' + i] = mk(b => {
    b.box(8, 5.5, 7, 0, 1.6, 0, w); const r = C(['#3f5a78', '#7b4a3c', '#465a55', '#a8553c'][i]), p = [V(-4.6, 4.2, -4.1), V(4.6, 4.2, -4.1), V(4.6, 4.2, 4.1), V(-4.6, 4.2, 4.1), V(-3.6, 6.8, 0), V(3.6, 6.8, 0)];
    b.quad(p[0], p[1], p[5], p[4], r); b.quad(p[3], p[2], p[5], p[4], r); b.tri(p[0], p[3], p[4], r); b.tri(p[1], p[2], p[5], r);
    for (const x of [-2.4, 2.4]) for (const z of [-3.52, 3.52]) b.box(1.6, 1.3, 0.1, x, 2.5, z, '#5f7f93'); b.box(0.1, 2.2, 1.4, -4.03, 1.2, 0, '#6c4b39'); b.box(0.1, 1.3, 1.8, 4.03, 2.4, 0, '#5f7f93');
  }));
  return K;
}
/** place() でためた置きものを InstancedMesh にする */
export function flushInstances(scene, K, noReceive = /cedar/) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  for (const key in IM) {
    const [k] = key.split('|'), L = IM[key], im = new THREE.InstancedMesh(K[k], vmat, L.length);
    L.forEach((o, i) => im.setMatrixAt(i, m.compose(V(o[0], o[1], o[2]), q.setFromAxisAngle(up, o[4]), V(o[3], o[5], o[3])))); im.castShadow = true; im.receiveShadow = !noReceive.test(k); im.computeBoundingSphere(); scene.add(im);
  }
  IM = {};
}
// ---------------------------------------------------------------- 門・橋脚・海辺
export function banner(scene, s, text, bg, wood = '#8a5f43', glow = 0.35) {
  const f = frame(s), g = new THREE.Group(), b = new Builder();
  for (const x of [-1, 1]) { b.box(0.5, 6.4, 0.5, x * 6.7, 2.7, 0, wood); b.box(0.9, 0.7, 0.9, x * 6.7, 0, 0, '#6f665e'); } b.box(14.6, 0.35, 0.45, 0, 5.9, 0, wood);
  const m = new THREE.Mesh(b.geometry(), vmat); m.castShadow = true; g.add(m);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff8e8'; x.font = '900 88px "Dela Gothic One", "Hiragino Sans", "Noto Sans CJK JP", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.5), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: '#fff', emissiveMap: t, emissiveIntensity: glow })); p.position.set(0, 4.95, -0.1); p.rotation.y = Math.PI; g.add(p);
  g.position.set(f.x, f.y, f.z); g.rotation.y = f.h; scene.add(g);
}
export function farHills(scene, tint = ['#7fa3a3', '#8badaa', '#97b8b2']) {
  // 遠景の山並みと島。霧の色を混ぜて距離を出す
  const far = new Builder(), cone = (x, z, r, h, c) => { const g = new THREE.ConeGeometry(r, h, 7, 2), a = g.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) < h / 2 - 1) { const k = 0.8 + 0.4 * hash(Math.round(a.getX(i)), Math.round(a.getZ(i))); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); } far.geo(g, new THREE.Matrix4().makeTranslation(x, h / 2 - 20, z), C(c)); };
  for (let i = 0; i < 26; i++) cone(rr(520, 1500), rr(-900, 4700), rr(260, 480), rr(260, 620), tint[i % 3]);
  for (let i = 0; i < 9; i++) cone(rr(-700, 700), rr(-1500, -700), rr(300, 500), rr(450, 760), tint[1]);
  for (const [x, z, r, h] of [[-1500, 2600, 300, 170], [-1900, 900, 420, 260], [-1100, 5200, 260, 150], [700, 6200, 420, 230], [-2300, 4300, 500, 300], [-100, 6900, 300, 120]]) cone(x, z, r, h, tint[0]);
  scene.add(new THREE.Mesh(far.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })));
}
/** 空・霧・光。o で配色を変える */
export function atmosphere(root, o) {
  const v3 = h => { const c = new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace); return V(c.r, c.g, c.b); }, sunDir = V(...o.sunDir).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(6500, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: sunDir }, a: { value: v3(o.low) }, b: { value: v3(o.mid) }, c: { value: v3(o.high) }, g: { value: v3(o.glow) }, disc: { value: o.disc ?? 1 }, stars: { value: o.stars ?? 0 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sun,a,b,c,g;uniform float disc,stars;void main(){vec3 n=normalize(d);float h=n.y;vec3 q=mix(a,b,smoothstep(-.02,.2,h));q=mix(q,c,smoothstep(.12,.75,h));float s=max(dot(n,sun),0.);q+=g*(pow(s,7.)*.22+pow(s,60.)*.25);q=mix(q,vec3(1.,.97,.85),smoothstep(.9975,.998,s)*disc);
vec3 p=floor(n*150.);float r=fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);q+=stars*step(.996,r)*smoothstep(.05,.35,h)*.8;gl_FragColor=vec4(pow(min(q,1.),vec3(2.2)),1.);
#include <colorspace_fragment>
}` }));
  sky.renderOrder = -1; root.add(sky); root.add(new THREE.HemisphereLight(o.hemi[0], o.hemi[1], o.hemi[2]));
  const sun = new THREE.DirectionalLight(o.sun[0], o.sun[1]); sun.castShadow = true; const c = sun.shadow.camera; c.left = c.bottom = -65; c.right = c.top = 65; c.near = 10; c.far = 420; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; root.add(sun, sun.target);
  const dir = V(...o.light).normalize(), X = V().crossVectors(V(0, 1, 0), dir).normalize(), Y = V().crossVectors(dir, X);
  return { sun, fog: new THREE.Fog(o.fog[0], o.fog[1], o.fog[2]), update(p, fwd) {
    sky.position.copy(p); const t = p.clone().addScaledVector(fwd, 42), px = 130 / sun.shadow.mapSize.x;      // 影のちらつき防止にテクセル単位で動かす
    const a = Math.round(t.dot(X) / px) * px, b = Math.round(t.dot(Y) / px) * px, d = t.dot(dir); t.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(dir, d);
    sun.target.position.copy(t); sun.position.copy(t).addScaledVector(dir, 220);
  } };
}
export function clouds(scene, cols = ['#fff6e8', '#fdeedd', '#f5e6dc']) {
  const cb = new Builder(), z0 = T.z[T.n >> 1]; for (let i = 0; i < 22; i++) { const a = rnd() * 6.28, r = rr(1800, 3600), x = Math.sin(a) * r, z = z0 + Math.cos(a) * r * 1.2, y = rr(620, 1000) + Math.max(0, T.y[0] - 500); for (let k = 0; k < 4; k++) blob(cb, rr(60, 130), x + (k - 1.5) * 110, y + rr(-10, 20), z + rr(-50, 50), cols, 0.38); }
  scene.add(new THREE.Mesh(cb.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.9 })));
}
export function water(scene, cols, y = 0) {
  const sg = new THREE.PlaneGeometry(14000, 14000, 90, 90).rotateX(-Math.PI / 2).toNonIndexed(), sc = [], pal = cols.map(C); for (let i = 0; i < sg.attributes.position.count / 3; i++) { const c = pal[(rnd() * pal.length) | 0]; for (let q = 0; q < 3; q++) sc.push(c.r, c.g, c.b); } sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  const sea = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ vertexColors: true })); sea.position.set(-1000, y, 2500); scene.add(sea);
}

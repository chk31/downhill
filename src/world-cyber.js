// 電脳回廊: 宙に浮いた光の道、データの塔、六角チューブ、螺旋、核
import * as THREE from '../lib/three.module.min.js';
import { track as T, START } from './track.js';
import { Builder, vmat, reseed, rnd, rr, C, V, hash, noise, atmosphere } from './world.js';
import { at, basis, yaw, Strip, clear, glowMat, hazeMat } from './ribbon.js';

const HUE = { grid: ['#2ff3ff', '#ff4fa3'], tower: ['#ffb02e', '#2ff3ff'], tube: ['#ff4fa3', '#9d6bff'], void: ['#ff5a3c', '#ffd23e'], helix: ['#9dff5c', '#2ff3ff'], core: ['#fff2c8', '#ff4fa3'] };
const hue = i => HUE[T.zone[i]].map(C);

function road(root) {
  const st = new Strip(root), plate = ['#1d2352', '#212860', '#1a1f4a'].map(C), under = C('#11143a'), dim = C('#3d49a8');
  for (let i = 0; i < T.n - 1; i++) {
    const w = T.half[i], w2 = T.half[i + 1], e = T.edge[i], [a, b] = hue(i), j = i + 1, z = T.zone[i];
    st.r(st.road, i, j, -w - e, 0, 0, 0, plate[(hash(i >> 2, 1) * 3) | 0]); st.r(st.road, i, j, 0, 0, w + e, 0, plate[(hash(i >> 2, 2) * 3) | 0]);
    st.r(st.lit, i, j, -w - e, 0, -w * 0.5, -1.3, under); st.r(st.lit, i, j, w + e, 0, w * 0.5, -1.3, under); st.r(st.lit, i, j, -w * 0.5, -1.3, w * 0.5, -1.3, under);
    for (const s of [-1, 1]) {
      st.r(st.lglow, i, j, s * (w - 0.05), 0.02, s * (w + 0.13), 0.02, a); st.r(st.haze, i, j, s * (w - 0.9), 0.03, s * (w + 0.9), 0.03, a);
      const t = s > 0 ? T.right[i] : T.left[i];
      if (t === 'r') { st.r(st.glow, i, j, s * (w + e), 0.72, s * (w + e), 0.82, b); st.r(st.haze, i, j, s * (w + e), 0, s * (w + e), 0.75, b); if (i % 4 === 0) st.lit.box(0.12, 0.8, 0.12, 0, 0.4, 0, '#4a54a8', basis(i, s * (w + e), 0)); }
      else if (i % 4 < 2) st.r(st.lglow, i, j, s * (w + 0.35), 0.02, s * (w + e), 0.02, b);           // 奈落の縁は警告の縞
      st.r(st.mark, i, j, s * w / 2 - 0.03, 0.02, s * w / 2 + 0.03, 0.02, dim);
    }
    if (i % 5 < 3) st.r(st.lglow, i, j, -0.07, 0.02, 0.07, 0.02, z === 'void' ? b : C('#c9f8ff'));
    if (i % 5 === 0) st.r(st.mark, i, i + 0.06, -w, 0.02, w, 0.02, dim);
    if (Math.abs(T.k[i]) > 0.0085 && i % 6 === 0) for (const q of [0, 0.35, 0.7]) { const d = Math.sign(T.k[i]), o = -d * (w + e + 0.6);      // 曲がる向きを示す光の矢印
      for (const u of [-1, 1]) { const m = basis(i + q * 2, o, 1.7); st.glow.geo(new THREE.BoxGeometry(0.62, 0.15, 0.06), new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeRotationZ(u * d * 0.75).setPosition(-d * q * 1.1, u * 0.2, 0)), b); } }
    if (z === 'tube') { if (i % 5 === 0) ring(st, i, 7.6, 6, i % 10 ? a : b, 0.22); hexLines(st, i, 7.6, dim); }
    else if (i % 34 === 17) ring(st, i, z === 'core' ? 10 : 9, z === 'helix' ? 3 : z === 'tower' ? 4 : 6, a, 0.32);
    if (i % 100 === 99 || i === T.n - 2) st.close();
  }
}
const corner = (n, k, R) => { const a = Math.PI * 2 * (k + (n === 4 ? 0.5 : n === 3 ? 0.75 : 0)) / n; return [Math.cos(a) * R * (n === 3 ? 1.55 : 1), Math.sin(a) * R * (n === 3 ? 1.35 : 0.86) + 1.6]; };
function ring(st, i, R, n, col, w) {
  for (let k = 0; k < n; k++) { const [x, y] = corner(n, k, R), [x2, y2] = corner(n, k + 1, R), g = 1 - w / 5;
    st.r(st.glow, i, i + 0.12, x, y, x2, y2, col); st.glow.quad(at(i, x, y), at(i, x2, y2), at(i, x2 * g, (y2 - 1.6) * g + 1.6), at(i, x * g, (y - 1.6) * g + 1.6), col); st.haze.quad(at(i, x * 1.06, (y - 1.6) * 1.06 + 1.6), at(i, x2 * 1.06, (y2 - 1.6) * 1.06 + 1.6), at(i, x2 * 0.88, (y2 - 1.6) * 0.88 + 1.6), at(i, x * 0.88, (y - 1.6) * 0.88 + 1.6), col); }
}
function hexLines(st, i, R, col) { for (let k = 0; k < 6; k++) { const [x, y] = corner(6, k, R); st.r(st.glow, i, i + 1, x, y, x * 0.99, y + 0.09, col); if (k % 2 === (Math.floor(i / 5) % 2)) { const [x2, y2] = corner(6, k + 1, R); if ((i % 5) < 4) st.r(st.haze, i, i + 1, x, y, x2, y2, col); } } }

function ground(root) {              // はるか下の格子の谷
  const c = 30, x0 = Math.min(...T.x) - 600, z0 = Math.min(...T.z) - 600, nx = Math.ceil((Math.max(...T.x) + 600 - x0) / c), nz = Math.ceil((Math.max(...T.z) + 900 - z0) / c), H = new Float32Array((nx + 1) * (nz + 1)), b = new Builder(), L = [], cols = ['#141846', '#171c50', '#11143c'].map(C);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * c, z = z0 + j * c; let lo = Infinity, sw = 0, sh = 0, bd = 1e9; for (let q = 0; q < T.n; q += 6) { const d = (T.x[q] - x) ** 2 + (T.z[q] - z) ** 2, w = 1 / (d * d + 4e5); sw += w; sh += w * T.y[q]; bd = Math.min(bd, d); if (d < 8100) lo = Math.min(lo, T.y[q]); } const far = Math.min(1, Math.sqrt(bd) / 420); H[j * (nx + 1) + i] = Math.min(lo - 34, sh / sw - 46 + far * noise(x / 130, z / 130) * 230); }
  const p = (i, j) => V(x0 + i * c, H[j * (nx + 1) + i], z0 + j * c);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = p(i, j), d = p(i, j + 1), e = p(i + 1, j + 1), f = p(i + 1, j), q = cols[(hash(i, j) * 3) | 0]; b.tri(a, d, e, q); b.tri(a, e, f, q); for (const o of [d, f]) L.push(a.x, a.y + 0.4, a.z, o.x, o.y + 0.4, o.z); }
  root.add(new THREE.Mesh(b.geometry(), vmat)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#7a4dff', transparent: true, opacity: 0.75 })));
  return (x, z) => H[Math.max(0, Math.min(nz, Math.round((z - z0) / c))) * (nx + 1) + Math.max(0, Math.min(nx, Math.round((x - x0) / c)))];
}
function towers(root, gy) {
  const lit = {}, B = z => lit[Math.floor(z / 260)] ??= [new Builder(), new Builder()];
  for (let i = 6; i < T.n - 40; i += 1) {
    const z = T.zone[i], dens = z === 'tower' ? 0.55 : z === 'void' || z === 'tube' ? 0.03 : 0.13; if (rnd() > dens) continue;
    const s = rnd() < 0.5 ? -1 : 1, w = rr(5, 13), d = rr(5, 13), off = (z === 'tower' ? 14 : 24) + rnd() ** 2 * 90 + w, p = at(i, s * off, 0), top = p.y + (z === 'tower' ? rr(4, 48) : rr(-18, 26)); if (!clear(p.x, p.z, Math.hypot(w, d) / 2 + 2.5, top)) continue;
    const y0 = gy(p.x, p.z) - 8, [L, Gl] = B(p.z), m = new THREE.Matrix4().makeRotationY(T.h[i]).setPosition(p.x, 0, p.z), [a, b] = hue(i); L.box(w, top - y0, d, 0, (top + y0) / 2, 0, ['#262c6b', '#2d2f78', '#1f2660'][(rnd() * 3) | 0], m);
    const col = '#' + (rnd() < 0.6 ? a : b).getHexString(); Gl.box(w + 0.2, 0.25, d + 0.2, 0, top, 0, col, m);
    for (let y = top - rr(2, 5); y > Math.max(y0 + 6, top - 60); y -= rr(2.5, 8)) { const l = rr(0.2, 0.9), k = rnd() < 0.8 ? '#5f74ff' : col; for (const u of [-1, 1]) { Gl.box(w * l, 0.3, 0.06, 0, y, u * (d / 2 + 0.05), k, m); Gl.box(0.06, 0.3, d * l, u * (w / 2 + 0.05), y, 0, k, m); } }
  }
  for (const k in lit) lit[k].forEach((b, i) => { if (b.p.length) root.add(new THREE.Mesh(b.geometry(), i ? glowMat : vmat)); });
}
function streams(root) {            // 空へ昇るデータの線と、漂う立方体
  const p = [], c = [], b = new Builder();
  for (let i = 0; i < T.n; i += 1) { const [a, d] = hue(i), q = at(i, (rnd() < 0.5 ? -1 : 1) * rr(18, 150), 0), col = rnd() < 0.5 ? a : d, y = q.y + rr(-30, 50), l = rr(6, 40); p.push(q.x, y, q.z, q.x, y + l, q.z); c.push(0.04, 0.05, 0.2, col.r, col.g, col.b);
    if (i % 5 === 0) { const s = rr(0.6, 3.4), o = at(i, (rnd() < 0.5 ? -1 : 1) * rr(15, 60), rr(-6, 26)); if (clear(o.x, o.z, s + 3, o.y + s)) { b.geo(new THREE.OctahedronGeometry(s, 0), new THREE.Matrix4().makeRotationY(rnd() * 3).setPosition(o), rnd() < 0.5 ? a.clone().multiplyScalar(0.7) : C('#4c57c9')); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true }))); root.add(new THREE.Mesh(b.geometry(), glowMat));
}
function sign(root, s, text, col) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#0d1036'; x.fillRect(0, 0, 1024, 160); x.strokeStyle = col; x.lineWidth = 10; x.strokeRect(8, 8, 1008, 144); x.fillStyle = col; x.font = '900 92px "Dela Gothic One", "Hiragino Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 2), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })), i = s / 2; m.position.copy(at(i, 0, 6.2)); m.rotation.y = yaw(i) + Math.PI; root.add(m);
  const b = new Builder(); for (const l of [-6.6, 6.6]) b.box(0.4, 8, 0.4, 0, 3.4, 0, col, basis(i, l, 0)); root.add(new THREE.Mesh(b.geometry(), glowMat));
}
export function buildCyber(root) {
  reseed(21); road(root); const gy = ground(root); towers(root, gy); streams(root); sign(root, START + 6, T.course.start, '#2ff3ff'); sign(root, T.finish, T.course.goal, '#ff4fa3');
  // 核: コースの終わりで待つ巨大な球と輪
  const end = at(T.n - 1, 0, 0), h = yaw(T.n - 2), P = V(end.x + Math.sin(h) * 260, end.y + 70, end.z + Math.cos(h) * 260), core = new THREE.Group(); core.position.copy(P);
  const ico = new THREE.IcosahedronGeometry(62, 1); core.add(new THREE.Mesh(ico, new THREE.MeshLambertMaterial({ color: '#ff4fa3', emissive: '#a81f6a', flatShading: true, fog: false }))); core.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(76, 1)), new THREE.LineBasicMaterial({ color: '#ffe9b8', fog: false })));
  const rings = [100, 122, 148].map((r, i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 1.6, 4, 40), new THREE.MeshBasicMaterial({ color: ['#2ff3ff', '#ffb02e', '#9d6bff'][i], fog: false })); m.rotation.set(1.2 + i * 0.4, i, 0); core.add(m); return m; }); root.add(core);
  const A = atmosphere(root, { low: '#c2407f', mid: '#432a86', high: '#0f1240', glow: '#ff5fa0', disc: 0, stars: 1, sunDir: [Math.sin(h), 0.1, Math.cos(h)], hemi: ['#b9c4ff', '#6a3f9a', 2.6], sun: ['#ffc7e6', 1.9], light: [-0.4, 0.8, 0.3], fog: ['#3a2470', 90, 1500] });
  return { ...A, tick(dt) { core.children[0].rotation.y += dt * 0.15; core.children[1].rotation.y -= dt * 0.1; rings.forEach((m, i) => { m.rotation.z += dt * (0.2 + i * 0.1); m.rotation.x += dt * 0.07; }); } };
}

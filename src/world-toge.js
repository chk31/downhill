// 汐見峠: 杉林 → 竹林 → 茶畑 → 桜 → 洞門 → 滝の谷 → 紫陽花 → 橋 → 菜の花 → 牧場 → 鯉のぼりの谷 → 海の町
// 水平なもの（擁壁の目地・段々畑・柵）を段々に下げて、坂の傾きを見せる
import * as THREE from '../lib/three.module.min.js';
import { track as T, DS, HALF, EDGE, OPEN, START } from './track.js';
import { Builder, vmat, rnd, rr, C, V, hash, makeTerrain, terrainMeshes, groundY, place, blob, flushInstances, banner, atmosphere, clouds, water, kinds, farHills } from './world.js';
import { at, basis, yaw, Strip, clear } from './ribbon.js';
import { wall, path, gore, cutSigns, steepSigns, ledge, terraces } from './world-toge2.js';

const cs = a => a.map(C), pick = (a, i, s) => a[(hash(i, s) * a.length) | 0], E = HALF + EDGE;
const GRASS = cs(['#8bab52', '#7fa24e', '#97b45a']), CONC = cs(['#c9c1b2', '#bfb7a8', '#d1c9ba']);
const LOOK = {
  base: { stone: CONC, seam: '#9b9386', cap: '#e2dbcd', grass: GRASS, bush: ['#6f9d48', '#7eac50'] },
  sakura: { stone: CONC, seam: '#9b9386', cap: '#efe6da', grass: GRASS, bush: ['#fcc6d3', '#ffd7df'] },
  gorge: { stone: cs(['#a59c94', '#b3aaa0', '#988f88', '#bdb4a8']), seam: '#736b66', cap: '#8f9a6a', grass: cs(['#5f8f4c', '#6c9c55']), bush: ['#4f8a55', '#6aa060'] },
  ajisai: { stone: cs(['#a39a8c', '#958c80', '#b0a798']), seam: '#6b645e', cap: '#cfc6b6', grass: cs(['#5f9358', '#6fa25f']), bush: ['#6f86d6', '#9a7fd0', '#5fa3dd'] },
  koi: { stone: CONC, seam: '#9b9386', cap: '#e2dbcd', grass: cs(['#93bd52', '#86b14c', '#a0c65e']), bush: ['#e0457b', '#f078a0', '#c93a8c'] },
};
const ROAD = { base: cs(['#5b5f6b', '#5f636e', '#575b67', '#62656f']), gorge: cs(['#4d535e', '#525863', '#484e59']), town: cs(['#6b6a70', '#73727a', '#656469']) };
let chev = [], poles = [];

function road(root) {
  const st = new Strip(root), jumps = new Set(T.jumps.map(j => j[0] / DS)), white = C('#f4efe3'), yellow = C('#f2b53a'), shoulder = cs(['#b3a27c', '#a89873']), rail = C('#f3f1ea'), railD = C('#cfd2d2'), red = C('#c8452e'), dark = C('#8b857c');
  const post = (i, lat, w, h, col, y0 = -0.6) => { const p = at(i, lat, 0); st.lit.geo(new THREE.BoxGeometry(w, h - y0, w), new THREE.Matrix4().makeRotationY(T.h[i]).setPosition(p.x, p.y + (h + y0) / 2, p.z), col); };
  for (let i = 0; i < T.n - 1; i++) {
    const zone = T.zone[i], hi = st.lit, b = st.road, l = st.mark, asph = ROAD[zone] || ROAD.base, R = (bb, a1, y1, a2, y2, col) => st.r(bb, i, i + 1, a1, y1, a2, y2, col);
    R(b, -HALF, 0, 0, 0, pick(asph, i >> 1, 1)); R(b, 0, 0, HALF, 0, pick(asph, i >> 1, 2));
    R(l, -HALF + 0.3, 0.02, -HALF + 0.46, 0.02, white); R(l, HALF - 0.46, 0.02, HALF - 0.3, 0.02, white);
    if (Math.abs(T.k[i]) > 0.012) R(l, -0.08, 0.02, 0.08, 0.02, yellow); else if (i % 5 < 3) R(l, -0.08, 0.02, 0.08, 0.02, white);
    if (Math.abs(T.k[i]) > 0.018 && i % 4 === 0 && zone !== 'bridge') for (const q of [-1, 1]) R(l, q * 0.5, 0.02, q * 1.5, 0.02, white);
    if (T.grade[i] > 0.2 && i % 7 === 0) for (const q of [-1, 1]) R(l, q * 2.3 - 1.5, 0.018, q * 2.3 + 1.5, 0.018, C('#8a4238'));      // 急坂のすべり止め
    if (jumps.has(i)) ledge(st, i, E);
    for (const s of [-1, 1]) {
      const type = (s > 0 ? T.right : T.left)[i];
      if (zone === 'bridge') {
        R(b, s * HALF, 0, s * E, 0, CONC[0]); R(b, s * E, 0.18, s * (E + 0.5), 0.18, CONC[1]); R(b, s * E, 0, s * E, 0.18, CONC[2]); R(b, s * (E + 0.5), 0.18, s * (E + 0.5), -1.9, red);
        for (const y of [0.5, 0.85, 1.2]) R(hi, s * (E + 0.2), y, s * (E + 0.2), y + 0.09, red); if (i % 2 === 0) post(i, s * (E + 0.2), 0.12, 1.3, red); continue;
      }
      R(b, s * HALF, 0, s * E, 0, zone === 'town' ? CONC[i % 3] : pick(shoulder, i, 3));
      if (type === 'f' || type === 'g') continue;                  // 分かれ目は gore() で埋める
      if (type === 'w') {
        if (zone === 'shed') { R(hi, s * E, -0.2, s * (E + 0.25), 5.6, CONC[(i >> 1) % 3]); R(b, s * (E + 0.9), 5.5, s * (HALF + 13), 4.4, pick(GRASS, i, 3)); }
        else if (i % 3 === 0) wall(st, i, s, E, zone === 'gorge' ? 5 : 2.9, LOOK[zone] || LOOK.base);
        continue;
      }
      R(b, s * E, 0, s * (HALF + OPEN), -0.53, pick(GRASS, i, 3)); R(b, s * (HALF + OPEN), -0.53, s * (HALF + OPEN + 5), -3.5, pick(GRASS, i, 4));
      if (type === 'r') { R(hi, s * E, 0.42, s * (E - 0.06), 0.57, rail); R(hi, s * (E - 0.06), 0.57, s * E, 0.72, railD); if (i % 2 === 0) post(i, s * (E + 0.1), 0.13, 0.78, railD); }
    }
    if (zone === 'shed') {                                         // 洞門: 海側だけ柱で開いている
      const a = -E - 0.3, z = E + 0.9; R(hi, a, 5.6, z, 5.3, dark); R(hi, a - 6, 7.6, z + 0.4, 6.2, pick(GRASS, i, 5)); R(hi, z, 4.7, z, 6.2, CONC[1]); R(hi, z - 0.7, 4.7, z - 0.7, 5.4, CONC[0]);
      if (i % 3 === 0) post(i, z - 0.35, 0.7, 5.4, CONC[2], -1.5); if (i % 6 === 2) st.glow.box(1.6, 0.12, 0.3, 0, 0, 0, '#ffd890', basis(i, -2.5, 5.2));
    }
    if (i % 100 === 99) st.close();
  }
  st.close(); return st;
}
// 区間ごとの植え方。[種類, 出やすさ]、dens = 1サンプルあたりの本数、near = 道から何mまで寄せるか
const PLANT = {
  cedar: { dens: 1.7, near: 8, mix: [['cedar', 5], ['cedar2', 3], ['broad', 1]] }, bamboo: { dens: 1.7, near: 7.5, mix: [['bamboo', 9], ['broad', 1]], fall: 45 }, tea: { dens: 0.35, near: 30, mix: [['broad', 3], ['cedar2', 1]] },
  sakura: { dens: 1.6, near: 8, mix: [['sakura', 6], ['broad', 2], ['cedar2', 1]] }, shed: { dens: 1.2, near: 9, mix: [['cedar', 3], ['broad', 2]] }, gorge: { dens: 1.5, near: 9, mix: [['broad', 4], ['cedar', 3], ['crag', 2]] },
  ajisai: { dens: 1.5, near: 12, mix: [['broad', 4], ['cedar2', 2]] }, bridge: { dens: 2, near: 14, mix: [['cedar', 3], ['cedar2', 3], ['broad', 2]] }, nanohana: { dens: 0.12, near: 34, mix: [['broad', 3], ['sakura', 1]] },
  ranch: { dens: 0.3, near: 14, mix: [['broad', 2], ['cow', 3], ['hay', 2]], fall: 45 }, koi: { dens: 0.45, near: 24, mix: [['broad', 4], ['azalea', 5]] }, town: { dens: 0.5, near: 10, mix: [['broad', 4], ['bush', 4], ['sakura', 1]] }, trail: { dens: 0.8, near: 5.5, mix: [['bush', 4], ['broad', 2]], fall: 14 },
};
function scenery(root, st) {
  const used = new Set();
  for (const [a, b] of T.paths) for (let i = a; i < b; i++) for (const s of [-1, 1]) {
    const p = PLANT[T.zone[i]] || PLANT.cedar, tot = p.mix.reduce((t, m) => t + m[1], 0);
    for (let q = p.dens / 2 + rnd(); q >= 1; q--) {
      const off = T.half[i] + T.edge[i] + p.near - 6 + rnd() ** 2 * (p.fall || 90), g = at(i, s * off, 0); if ((s > 0 ? T.right : T.left)[i] === 'w' && off < E + 1.5) continue;
      let r = rnd() * tot, k = p.mix[0][0]; for (const m of p.mix) if ((r -= m[1]) <= 0) { k = m[0]; break; }
      if (!clear(g.x, g.z, k === 'bush' ? 1.4 : k === 'bamboo' ? 2 : 3.2)) continue; const key = Math.round(g.x / 3.4) + ',' + Math.round(g.z / 3.4); if (used.has(key)) continue; used.add(key);
      const y = groundY(g.x, g.z); if (y < 3.5) continue; const z = k === 'cow' || k === 'hay' ? 1.25 : rr(0.8, 1.45); place(k, g.x, y - 0.1, g.z, z, undefined, k === 'cow' || k === 'hay' ? z : z * rr(0.9, 1.25));
    }
  }
  for (let i = 0; i < T.n; i++) {
    const zone = T.zone[i], h = T.h[i]; if (zone === 'bridge' || zone === 'shed') continue;
    for (const s of [-1, 1]) {                                     // 道のすぐ脇。流れる速さの手がかり
      const type = (s > 0 ? T.right : T.left)[i], put = (k, lat, dy, z, ry) => { const p = at(i, lat, dy); if (clear(p.x, p.z, 0.8)) place(k, p.x, p.y, p.z, z, ry); }; if (type === 'f' || type === 'g') continue;
      const open = type !== 'w', out = HALF + OPEN;
      if (type === 'o') { if (i % 6 === 0) put('delin', s * (HALF + 1.2 + 0.6), 0, 1, h); if (rnd() < 0.25) put(rnd() < 0.7 ? 'bush' : 'rock', s * (out + rr(0.5, 1.5)), -0.7, rr(0.6, 1.3)); }
      if (zone === 'sakura' && open && i % 5 === (s > 0 ? 0 : 2)) put('sakura', s * (out + 1.6), -1, rr(1.15, 1.5));
      if (zone === 'bamboo' && open && i % 2 === 0) put('bamboo', s * (out + rr(0, 1.5)), -0.8, rr(0.95, 1.25));
      if (zone === 'ajisai' && open) { put('ajisai' + (((i / 9) | 0) % 3), s * (out + rr(-0.2, 0.8)), -0.55, rr(0.9, 1.3)); if (i % 12 === 5) put('toro', s * (E + 0.7), -0.1, 1, h); }
      if (zone === 'koi' && open) put('azalea', s * (out + rr(-0.2, 1)), -0.6, rr(0.9, 1.4));
      if (zone === 'ranch' && open && i % 3 === 0) {               // 白い柵。1枠ずつ水平にして段々に下げる
        const L = s * (out + 0.6), y0 = (at(i, L, 0).y + at(i + 3, L, 0).y) / 2 - 0.9, F = (q, y) => { const p = at(q, L, 0); p.y = y0 + y; return p; }; if (clear(at(i + 1.5, L, 0).x, at(i + 1.5, L, 0).z, 1)) { for (const y of [0.55, 1.05]) st.lit.quad(F(i, y), F(i + 3, y), F(i + 3, y + 0.17), F(i, y + 0.17), C('#f7f3e8')); const p = F(i, 0); st.lit.box(0.17, 2.4, 0.17, p.x, p.y + 0.2, p.z, '#f7f3e8'); }
      }
      if (Math.abs(T.k[i]) > 0.011 && i % 5 === 0 && Math.sign(T.k[i]) === -s && open) chev.push([at(i, s * (E + 0.5), 0.2), h, Math.sign(T.k[i])]);
    }
    if (i % 21 === 8 && !['bamboo', 'gorge', 'nanohana', 'koi'].includes(zone) && !/[wfg]/.test(T.left[i])) { const p = at(i, -HALF - OPEN - 0.6, -0.8); if (clear(p.x, p.z, 1)) { place('pole', p.x, p.y, p.z, 1, h); poles.push([p, h, i]); } }
    if ((zone === 'town' ? i % 8 === 0 : zone === 'tea' && i % 24 === 0) && i * DS < T.finish + 80) for (const s of [-1, 1]) for (const o of zone === 'town' ? [15, 29] : [17]) { const p = at(i, s * (o + rr(0, 3)), 0), y = groundY(p.x, p.z); if (y > 1 && clear(p.x, p.z, 6.2) && rnd() < 0.85) place('house' + ((rnd() * 4) | 0), p.x, Math.max(y, zone === 'town' ? T.y[i] - 3 : -9) + 0.4, p.z, rr(0.9, 1.1), h + Math.PI / 2 * s); }
  }
  terraces(st, 'tea', ['#5f9a45', '#6ca94b', '#558a40'], { n: 9, from: 6.8 }); terraces(st, 'nanohana', ['#f3cf3a', '#f7dc55', '#eabf2e'], { n: 10, from: 6.6, wall: '#8a9a52' });
  st.close(); falls(root); return turbines(root);
}
/** 滝: 谷の区間の山側に、岩壁と一緒に置く */
function falls(root) {
  const b = new Builder(), g = new Builder(); let last = -99;
  for (let i = 0; i < T.n; i++) { if (T.zone[i] !== 'gorge' || i - last < 26) continue;
    for (const s of [-1, 1]) { const wallSide = (s > 0 ? T.right : T.left)[i] === 'w', p = at(i, s * 19, 0); if (!wallSide || !clear(p.x, p.z, 11)) continue; last = i; const m = new THREE.Matrix4().makeRotationY(T.h[i] + (s > 0 ? Math.PI / 2 : -Math.PI / 2)).setPosition(p.x, T.y[i] + 1.5, p.z);
      const R = ['#a59c94', '#b3aaa0', '#958b84', '#beb4a8'], top = ['#6c9c55', '#7fae5f', '#5f8f4c'];      // 滝の両脇に、積み重なった岩を高く盛る
      for (let k = -4; k <= 4; k++) if (k) { const a = Math.abs(k), H = 17 - a * 2.6 + hash(i + k, 1) * 3; for (let y = 0; y < H; y += 4.2) { const q = V(k * 2.7 + (hash(k, y) - 0.5) + Math.sign(k) * 0.7, y, -2 - y * 0.12); blob(b, 3.1 - y * 0.05, ...q.applyMatrix4(m).toArray(), R, 1.05); } blob(b, 2.5, ...V(k * 2.7 + Math.sign(k), H + 0.6, -2.6).applyMatrix4(m).toArray(), top, 0.6); }
      b.box(7, 17, 4, 0, 7, -2.6, '#8a817b', m);
      const Q = (x0, x1, y0, y1, z, c) => g.quad(V(x0, y0, z).applyMatrix4(m), V(x1, y0, z).applyMatrix4(m), V(x1, y1, z).applyMatrix4(m), V(x0, y1, z).applyMatrix4(m), C(c)); for (let y = 0; y < 6; y++) for (let k = 0; k < 4; k++) Q(-1.8 + k * 0.9, -0.9 + k * 0.9, y * 2.8 - 1, y * 2.8 + 1.8, 0.3 + (5 - y) * 0.25, ['#eef8fa', '#cfe9f0', '#ffffff', '#b8dde8'][(hash(k, y + i) * 4) | 0]);
      for (let k = 0; k < 6; k++) blob(b, rr(0.8, 1.5), ...V((k - 2.5) * 1.5, 0, 3.4).applyMatrix4(m).toArray(), ['#ffffff', '#dff2f6'], 0.6); break; } }
  const a = new THREE.Mesh(b.geometry(), vmat); a.castShadow = a.receiveShadow = true; root.add(a, new THREE.Mesh(g.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}
/** 菜の花畑の風車。羽根は回る */
function turbines(root) {
  const spin = [], b = new Builder(); const blade = new Builder(); for (let k = 0; k < 3; k++) blade.geo(new THREE.BoxGeometry(1, 15, 0.25), new THREE.Matrix4().makeTranslation(0, 8, 0).premultiply(new THREE.Matrix4().makeRotationZ(k * 2.094)), C('#fbf8f0')); const g = blade.geometry();
  const first = T.zone.indexOf('nanohana'), end = T.zone.lastIndexOf('nanohana'); for (let i = first + 12, n = 0; i < end + 60 && i < T.n; i += 34, n++) { const p = at(i, (n % 2 ? 1 : -1) * rr(50, 75), 0); if (!clear(p.x, p.z, 16)) continue; const y = groundY(p.x, p.z);
    b.geo(new THREE.CylinderGeometry(0.7, 1.4, 34, 7), new THREE.Matrix4().makeTranslation(p.x, y + 15, p.z), C('#f7f3e8')); const h = new THREE.Mesh(g, vmat); h.position.set(p.x, y + 32, p.z); h.rotation.y = T.h[i]; h.position.x -= Math.sin(T.h[i]) * 1.4; h.position.z -= Math.cos(T.h[i]) * 1.4; h.castShadow = true; root.add(h); spin.push(h); }
  const m = new THREE.Mesh(b.geometry(), vmat); m.castShadow = true; root.add(m); return spin;
}
/** 鯉のぼりの谷: 道をまたぐ綱と、沿道の竿。布は頂点シェーダで波打たせる */
function koinobori(root) {
  const time = { value: 0 }, mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), b = new Builder(), rope = [], kinds = [['#2b3350', '#49557c'], ['#d8402f', '#f0705a'], ['#2f7fc4', '#62abe2'], ['#ef8a2c', '#f8b45c'], ['#3f9e62', '#74c48c']], fish = kinds.map(() => []), flag = [];
  mat.onBeforeCompile = o => { o.uniforms.time = time; o.vertexShader = 'uniform float time;\n' + o.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * .7, away = -position.z; transformed.x += sin(time * 6. - away * 5. + ph) * .13 * away; transformed.y += (sin(time * 3.7 - away * 4. + ph * 1.7) * .09 - .1) * away;'); };
  // 1匹の長さは1。口が原点で、尾は -z
  const body = ([dark, light]) => { const g = new Builder(), Z = [0, 0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.8], W = [0.11, 0.135, 0.14, 0.135, 0.12, 0.1, 0.075, 0.05], P = (k, a) => V(Math.cos(a) * W[k] * 0.8, Math.sin(a) * W[k], -Z[k]);
    for (let k = 0; k < 7; k++) for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, low = q >= 5 && q <= 6; g.quad(P(k, a), P(k + 1, a), P(k + 1, a + Math.PI / 4), P(k, a + Math.PI / 4), C(k === 0 ? '#fffaf0' : low ? '#fff1dc' : (k + q) % 2 ? dark : light)); }
    for (const s of [-1, 1]) { g.quad(V(0, 0, -0.78), V(0, s * 0.05, -0.8), V(0, s * 0.17, -1), V(0, s * 0.03, -0.92), C(dark)); g.box(0.02, 0.07, 0.07, s * 0.1, 0.04, -0.1, '#fffaf0'); g.box(0.03, 0.035, 0.035, s * 0.105, 0.04, -0.1, '#23222c'); g.quad(V(s * 0.09, -0.04, -0.26), V(s * 0.1, -0.02, -0.36), V(s * 0.2, -0.12, -0.42), V(s * 0.17, -0.12, -0.32), C(light)); }
    g.quad(V(0, 0.13, -0.24), V(0, 0.11, -0.5), V(0, 0.17, -0.48), V(0, 0.21, -0.32), C(light)); return g.geometry(); };
  const M = (p, ry, z) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), V(z, z, z)), line = (a, c) => rope.push(a.x, a.y, a.z, c.x, c.y, c.z);
  const wallAt = (i, s) => (s > 0 ? T.right : T.left)[i] === 'w', foot = (i, s, o) => wallAt(i, s) ? at(i, s * (E + 1.4), 2.6) : at(i, s * (HALF + OPEN + o), -1), top = (i, s, h) => { const p = foot(i, s, 1.2), y = at(i, 0, h).y; b.geo(new THREE.CylinderGeometry(0.1, 0.17, y - p.y + 1, 6), new THREE.Matrix4().makeTranslation(p.x, (y + p.y - 1) / 2, p.z), C('#f3ead8')); p.y = y; return p; };
  const a0 = T.zone.indexOf('koi'), a1 = T.zone.lastIndexOf('koi');
  for (let i = a0 + 3, n = 0; i < a1 - 2; i += 7, n++) {
    if (n % 2 === 0) {                                              // 綱: 左右の柱のあいだに5匹
      const l = top(i, -1, 9.6), r = top(i, 1, 9.6), Q = t => V().lerpVectors(l, r, t).add(V(0, -4 * t * (1 - t) * 1.3, 0)); for (let t = 0; t < 10; t++) line(Q(t / 10), Q((t + 1) / 10));
      for (let k = 0; k < 5; k++) { const p = Q((k + 0.9) / 5.8), z = 3 + hash(i, k) * 0.9; line(p.clone(), p.clone().add(V(0, -0.45, 0))); p.y -= 0.55; fish[(k + n) % 5].push(M(p, T.h[i] + Math.PI + 0.75 + (hash(k, i) - 0.5) * 0.3, z)); }
    } else {                                                        // 竿: 吹き流しと、大きい順に3匹
      const s = n % 4 === 1 ? 1 : -1, p = foot(i, s, 2.4), H = 13; if (!clear(p.x, p.z, 0.6)) continue; b.geo(new THREE.CylinderGeometry(0.1, 0.2, H + 1, 6), new THREE.Matrix4().makeTranslation(p.x, p.y + H / 2 - 0.5, p.z), C('#f3ead8')); b.geo(new THREE.IcosahedronGeometry(0.42, 0), new THREE.Matrix4().makeTranslation(p.x, p.y + H + 0.3, p.z), C('#f2b53a'));
      const ry = T.h[i] - s * 1.9 + Math.PI; [[0.6, 3.4, -1], [2.5, 5, 0], [4.6, 4.3, 1], [6.4, 3.5, 2 + n % 3]].forEach(([d, z, k]) => (k < 0 ? flag : fish[k]).push(M(V(p.x, p.y + H - d, p.z), ry, z)));
    }
  }
  const streamer = new Builder(); ['#d8402f', '#fff6e4', '#f2b53a', '#2f7fc4', '#3f9e62'].forEach((c, k) => { const u = a => V(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0), x = k * 1.257, p = u(x), q = u(x + 1.257), z = V(0, 0, -1); streamer.quad(p, p.clone().add(z), q.clone().add(z), q, C(c)); });
  [...kinds.map((c, k) => [body(c), fish[k]]), [streamer.geometry(), flag]].forEach(([g, L]) => { const m = new THREE.InstancedMesh(g, mat, L.length); L.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = true; m.computeBoundingSphere(); root.add(m); });
  const m = new THREE.Mesh(b.geometry(), vmat); m.castShadow = true; const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(rope, 3)); root.add(m, new THREE.LineSegments(w, new THREE.LineBasicMaterial({ color: '#5a5560' }))); return time;
}
function moreKinds() {
  const K = kinds(), mk = f => { const b = new Builder(); f(b); return b.geometry(); }, M = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  K.bamboo = mk(b => { for (let k = 0; k < 4; k++) { const x = Math.cos(k * 1.7) * (0.3 + k * 0.3), z = Math.sin(k * 1.7) * (0.3 + k * 0.3), H = 9 + hash(k, 2) * 4; b.geo(new THREE.CylinderGeometry(0.07, 0.11, H, 5), M(x, H / 2 - 0.5, z), C(['#8fae4a', '#7a9f45', '#a3b957'][k % 3])); blob(b, 0.95, x * 1.8, H - 1.2, z * 1.8, ['#7fb04a', '#93c057', '#6a9f42'], 1.5, 0); } blob(b, 0.8, 0.3, 6.6, -0.5, ['#8aba50', '#74a647'], 1, 0); });
  [['#6f86d6', '#8a9fe6', '#5a70c4'], ['#a583d4', '#bd9ae2', '#8c6cc0'], ['#e08ab4', '#f0a6c8', '#cf749f']].forEach((c, k) => K['ajisai' + k] = mk(b => { blob(b, 0.8, 0, 0.3, 0, ['#4f8a4c', '#5f9a55'], 0.7, 0); for (let q = 0; q < 5; q++) blob(b, 0.34, Math.cos(q * 1.26) * 0.62, 0.62 + (q % 2) * 0.22, Math.sin(q * 1.26) * 0.62, c, 0.85, 0); }));
  K.azalea = mk(b => { blob(b, 0.85, 0, 0.3, 0, ['#4f8a4c', '#5f9a55'], 0.65, 0); for (let q = 0; q < 6; q++) blob(b, 0.4, Math.cos(q * 1.05) * 0.55, 0.55 + (q % 2) * 0.15, Math.sin(q * 1.05) * 0.55, ['#e0457b', '#f078a0', '#c93a8c'], 0.6, 0); });
  K.toro = mk(b => { b.box(0.6, 0.3, 0.6, 0, 0.15, 0, '#a39a8c'); b.box(0.26, 1, 0.26, 0, 0.8, 0, '#b0a798'); b.box(0.4, 0.36, 0.4, 0, 1.46, 0, '#ffe2a0'); b.box(0.8, 0.18, 0.8, 0, 1.73, 0, '#8a8278'); });
  K.crag = mk(b => { blob(b, 2.2, 0, 1.2, 0, ['#a59c94', '#b3aaa0', '#988f88'], 1.2); blob(b, 1.3, 1.6, 0.5, 0.8, ['#b3aaa0', '#beb4a8'], 0.9); });
  K.cow = mk(b => { b.box(0.75, 0.75, 1.5, 0, 1, 0, '#faf6ec'); b.box(0.78, 0.45, 0.5, 0, 1.12, 0.2, '#3a3438'); b.box(0.45, 0.45, 0.5, 0, 1.3, 0.95, '#faf6ec'); b.box(0.36, 0.2, 0.14, 0, 1.2, 1.22, '#e8a8a0'); for (const x of [-0.25, 0.25]) for (const z of [-0.55, 0.55]) b.box(0.16, 0.7, 0.16, x, 0.35, z, '#3a3438'); });
  K.hay = mk(b => b.geo(new THREE.CylinderGeometry(0.85, 0.85, 1.3, 10), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.8, 0), C('#e6c662')));
  return K;
}
function instances(root) {
  const K = moreKinds(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0); flushInstances(root, K, /cedar|bamboo/);
  const ch = new THREE.InstancedMesh(K.chev, vmat, chev.length);
  // 矢羽根: 板は後ろ(-z)から見え、三角の先は +x(左)。右カーブでは裏返す
  chev.forEach(([p, h, dir], i) => ch.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, h), V(dir > 0 ? 1 : -1, 1, 1)))); ch.castShadow = true; ch.computeBoundingSphere(); root.add(ch); const w = [];
  for (let i = 1; i < poles.length; i++) { const [a, ha, ia] = poles[i - 1], [b, hb, ib] = poles[i]; if (ib - ia > 21) continue;
    for (const o of [-0.9, 0.9]) for (let t = 0; t < 6; t++) for (const u of [t / 6, (t + 1) / 6]) { const A = V(a.x + Math.cos(ha) * o, a.y + 7.9, a.z - Math.sin(ha) * o), B = V(b.x + Math.cos(hb) * o, b.y + 7.9, b.z - Math.sin(hb) * o); A.lerp(B, u); w.push(A.x, A.y - 4 * u * (1 - u) * 1.1, A.z); } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); root.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#5a5560' })));
}
function landmarks(root) {
  banner(root, START + 6, T.course.start, '#1f6f78'); banner(root, T.finish, T.course.goal, '#d8492f'); const b = new Builder(), red = C('#c8452e');
  T.zone.forEach((z, i) => { if (z === 'bridge' && i % 12 === 0) for (const l of [-4, 4]) { const p = at(i, l, -1.5), y = groundY(p.x, p.z) - 2; if (p.y - y > 4) b.box(1.3, p.y - y, 1.3, p.x, (p.y + y) / 2, p.z, '#c9c1b2'); } });
  const bi = T.zone.indexOf('bridge'), be = T.zone.lastIndexOf('bridge'), arch = (q, l) => at(Math.round(bi + 6 + (be - bi - 12) * q), l, 15 * 4 * q * (1 - q) * 0.8);
  const beam = (a, c, w) => { const d = V().subVectors(c, a), m = new THREE.Matrix4().compose(V().addVectors(a, c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.clone().normalize()), V(1, 1, 1)); b.geo(new THREE.BoxGeometry(w, w, d.length() + 0.1), m, red); };
  for (let t = 0; t < 16; t++) for (const s of [-1, 1]) { const l = s * (E + 1); beam(arch(t / 16, l), arch((t + 1) / 16, l), 0.7); if (t) beam(arch(t / 16, l), at(Math.round(bi + 6 + (be - bi - 12) * t / 16), l, 0), 0.22); if (s > 0 && t > 3 && t < 13) beam(arch(t / 16, -l), arch(t / 16, l), 0.4); }
  // 海の鳥居・灯台・島
  const e = at(T.n - 1, 0, 0), h = yaw(T.n - 2), tx = e.x + Math.sin(h) * 120, tz = e.z + Math.cos(h) * 120, tm = new THREE.Matrix4().makeRotationY(h).scale(V(2, 2, 2)).setPosition(tx, 0, tz);
  for (const x of [-4, 4]) b.box(0.9, 11, 0.9, x, 4.5, 0, '#d8492f', tm); b.box(12, 0.9, 1.1, 0, 10, 0, '#d8492f', tm); b.box(13, 0.5, 1.4, 0, 10.7, 0, '#3a3437', tm); b.box(9.4, 0.7, 0.7, 0, 7.9, 0, '#d8492f', tm);
  const L = V(tx - 330, 0, tz + 90); b.geo(new THREE.ConeGeometry(60, 34, 7), new THREE.Matrix4().makeTranslation(L.x, 6, L.z), C('#7d9a58')); b.geo(new THREE.CylinderGeometry(3.4, 5, 32, 8), new THREE.Matrix4().makeTranslation(L.x, 36, L.z), C('#faf4e6')); b.geo(new THREE.CylinderGeometry(3, 3, 5, 8), new THREE.Matrix4().makeTranslation(L.x, 54, L.z), C('#d8492f'));
  const m = new THREE.Mesh(b.geometry(), vmat); m.castShadow = true; root.add(m); farHills(root);
}
export function buildToge(root) {
  chev = []; poles = []; makeTerrain({ sea: true, hill: 125, rough: 1, narrow: true }); terrainMeshes(root); const st = road(root), look = { grass: GRASS, skirt: GRASS, leaf: cs(['#c9b06a', '#b7a25e', '#ffd7df']) };
  T.paths.slice(1).forEach(([a, b]) => path(st, a, b, true, look)); gore(root, GRASS); const spin = scenery(root, st); instances(root); landmarks(root); cutSigns(root); const wind = koinobori(root);
  const steep = []; let last = -99; for (let i = 40; i < T.n - 130; i++) if (T.grade[i] > 0.19 && T.grade[i - 6] <= 0.19 && !/[fg]/.test(T.left[i] + T.right[i]) && i - last > 70 && (last = i)) steep.push([i, `急坂 ${Math.round(Math.max(...T.grade.slice(i, i + 25)) * 100)}%`]); steepSigns(root, steep);
  clouds(root); water(root, ['#3a9aa6', '#41a3ad', '#3692a1', '#4badb3']);
  return { ...atmosphere(root, { low: '#fad6a8', mid: '#9ed4db', high: '#3d8fbd', glow: '#ffbf66', sunDir: [-0.45, 0.42, 0.62], hemi: ['#d5ecff', '#b8a67c', 2.15], sun: ['#ffe2b4', 2.7], light: [-0.45, 0.72, 0.32], fog: ['#d9e6dc', 160, 2300] }), tick: dt => { wind.value += dt; for (const h of spin) h.rotation.z += dt * 1.1; } };
}

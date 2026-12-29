// 汐見峠ルート2: 紅葉の旧道。水平な石垣・茶畑・家を段々に置いて、坂の傾きを見せる
import { stairs, tread } from './stairs.js';
import * as THREE from '../lib/three.module.min.js';
import { track as T, START, locate, groundAt } from './track.js';
import { Builder, vmat, reseed, rnd, rr, C, V, hash, makeTerrain, terrainMeshes, groundY, place, blob, flushInstances, banner, atmosphere, clouds, water, kinds, farHills } from './world.js';
import { at, basis, yaw, Strip, clear, markMat } from './ribbon.js';

const pick = (a, i, s) => a[(hash(i, s) * a.length) | 0], cs = a => a.map(C);
const ASPH = cs(['#6a6868', '#625f61', '#706d6b', '#5d5b5e']), DIRT = cs(['#a07a55', '#94704e', '#ab8560']), STONE0 = cs(['#a39a8c', '#958c80', '#b0a798', '#8a8278']), GRASS0 = cs(['#a39a4c', '#8f9447', '#b3a050']), LEAF0 = cs(['#d9622f', '#e8983a', '#c9472c', '#edb84a']);

/** 坂に関係なく水平な高さで点を取る */
const level = (base, q, l, y) => { const p = at(q, l, 0); p.y = base + y; return p; };

export function wall(st, i, s, w, tall, look = {}) {
  const STONE = look.stone || STONE0, seam = C(look.seam || '#635c57'), cap = C(look.cap || '#c4bbab'), bush = look.bush || ['#d9622f', '#b9a54a', '#e8983a'], top = look.grass || GRASS0;          // 石垣。3サンプル(6m)ごとに天端を水平にして段々に下げる
  const e = i + 3, base = (T.y[i] + T.y[e]) / 2, H = tall + hash(i, s + 3) * 0.9, L = (q, l, y) => level(base, q, s * (w + l), y);
  for (let q = i; q < e; q++) {
    for (let k = 0; k < 5; k++) { const y0 = k ? -1 + (H + 1) * k / 5 : -3, y1 = -1 + (H + 1) * (k + 1) / 5; st.lit.quad(L(q, k * 0.07, y0), L(q + 1, k * 0.07, y0), L(q + 1, (k + 1) * 0.07, y1 - 0.05), L(q, (k + 1) * 0.07, y1 - 0.05), pick(STONE, q * 5 + k, s)); st.lit.quad(L(q, (k + 1) * 0.07 + 0.02, y1 - 0.05), L(q + 1, (k + 1) * 0.07 + 0.02, y1 - 0.05), L(q + 1, (k + 1) * 0.07 + 0.02, y1), L(q, (k + 1) * 0.07 + 0.02, y1), seam); }
    st.lit.quad(L(q, 0.3, H), L(q + 1, 0.3, H), L(q + 1, 1.1, H), L(q, 1.1, H), cap); st.lit.quad(L(q, 1.1, H), L(q + 1, 1.1, H), L(q + 1, 9.5, H + 1.6), L(q, 9.5, H + 1.6), pick(top, q, s));
  }
  for (const q of [i, e]) st.lit.quad(L(q, 0, -3), L(q, 6, -3), L(q, 6, H + 0.6), L(q, 0.35, H), C('#857c70'));
  if (hash(i, s + 8) < 0.6) { const p = L(i + 1.5, 1.6, H); blob(st.lit, rr(0.5, 0.9), p.x, p.y, p.z, bush, 0.7); }
}

/** 段差の縁。縞の板を少し張り出す */
export function ledge(st, i, w) {
  const L = (u, l, y) => { const p = at(u, l, 0); p.y = at(i, l, 0).y + y; return p; };
  for (let k = 0; k < 8; k++) { const a = -w + w * k / 4, b = a + w / 4; st.lit.quad(L(i - 0.2, a, 0.03), L(i + 0.25, a, 0.03), L(i + 0.25, b, 0.03), L(i - 0.2, b, 0.03), C(k % 2 ? '#f2b53a' : '#3a3038')); st.lit.quad(L(i + 0.25, a, 0.03), L(i + 0.25, b, 0.03), L(i + 0.25, b, -0.9), L(i + 0.25, a, -0.9), C(k % 2 ? '#a88a74' : '#94775f')); }
}
export function path(st, a, b, cut, look = {}) {
  const GRASS = look.grass || GRASS0, LEAF = look.leaf || LEAF0, STONE = STONE0, SKIRT = look.skirt || STONE, jumps = new Set(T.jumps.map(j => j[0] / 2));
  const wood = C('#8a5f43'), rail = C('#efebe2'), post = '#d8d4ca';
  for (let i = a; i < b - 1; i++) {
    const w = T.half[i], e = T.edge[i], w2 = T.half[i + 1], j = i + 1, near = cut && Math.min(i - a, b - 2 - i) < 28, yo = 0, z = T.zone[i], sp = near && T.sep[i], over = l => sp && Math.abs(l - sp[0]) < T.half[sp[1]] + T.edge[sp[1]] - 0.2;      // 本線と重なる部分は描かない
    if (!cut) {
      for (let k = 0; k < 4; k++) st.r(st.road, i, j, -w + w * k / 2, 0, -w + w * (k + 1) / 2, 0, pick(ASPH, (i >> 1) + k * 17, k));
      for (const s of [-1, 1]) if (hash(i >> 3, s) < 0.72) st.r(st.mark, i, j, s * (w - 0.24), 0.02, s * (w - 0.12), 0.02, C('#ddd6c4'));     // かすれた外側線
      if (hash(i, 51) < 0.12) st.r(st.mark, i, i + 0.8, -1, 0.015, 0.6, 0.015, C('#4f4d51'));
      if (Math.abs(T.k[i]) > 0.02 && i % 4 === 0) for (const s of [-1, 1]) st.r(st.mark, i, i + 0.45, s * 0.6, 0.02, s * 1.7, 0.02, C('#e9e2d0'));
    } else if (T.stair[i]) {              // 踏面は水平、蹴込みは暗く、段鼻は明るく。奥行きと高さは stairs.js と同じ
      const W = w + e + 0.1;
      for (let n = 0, d = stairs.tread / 2; n < 1 / d; n++) {
        const q = i + n * d, u = q + d, y0 = tread(q * 2 + 0.01), lo = tread(u * 2 + 0.01), L = (u, l, y) => { const p = at(u, l, 0); p.y = y; return p; };
        for (let k = 0; k < 3; k++) { const a = -W + 2 * W * k / 3, b = a + 2 * W / 3; st.road.quad(L(q, a, y0), L(u, a, y0), L(u, b, y0), L(q, b, y0), pick(STONE, i + n * 7, k)); }
        st.road.quad(L(u, -W, y0), L(u, W, y0), L(u, W, lo - 0.02), L(u, -W, lo - 0.02), C('#5d564f')); if (!n && !T.stair[i - 1]) st.road.quad(L(i, -W, T.y[i]), L(i, W, T.y[i]), L(i, W, y0), L(i, -W, y0), C('#5d564f'));
        st.nose.quad(L(u - 0.065, -W, y0 + 0.012), L(u, -W, y0 + 0.012), L(u, W, y0 + 0.012), L(u - 0.065, W, y0 + 0.012), C('#e0d8c6'));
      }
    } else {
      const pal = z === 'steps' ? STONE : DIRT; const N = near ? 2 : 1; for (let k = 0; k < 3 * N; k++) st[near ? 'u' : 'r'](st.road, i, j, -w - e + (w + e) * 2 * k / 3 / N, yo, -w - e + (w + e) * 2 * (k + 1) / 3 / N, yo, pick(pal, i + ((k / N) | 0) * 13, (k / N) | 0));
      if (z === 'trail') for (const l of [-0.45, 0.45]) if (!over(l)) st.r(st.mark, i, j, l - 0.13, yo + 0.015, l + 0.13, yo + 0.015, C('#7d5d40'));
    }
    if (jumps.has(i)) ledge(st, i, w + e);
    if (hash(i, 61) < 0.5 && !near) { const l = (hash(i, 62) - 0.5) * 2 * w, q = i + hash(i, 63) * 0.8; st.r(st.mark, q, q + 0.09, l, yo + 0.025, l + 0.2, yo + 0.025, pick(LEAF, i, 4)); }
    for (const s of [-1, 1]) {
      const t = (s > 0 ? T.right : T.left)[i], E = s * (w + e);
      if (!cut) st.r(st.road, i, j, s * w, 0, E, 0, pick(DIRT, i, s));
      if (t === 'f' || t === 'g') continue;                      // 分かれ目の地面は gore() で張る
      if (cut && over(E)) { if (t !== 'w') { st.u(st.lit, i, j, E, yo, E + s * 2.6, -0.4, pick(GRASS, i, s)); if (!over(E + s * 2.6)) st.r(st.lit, i, j, E + s * 2.6, -0.4, E + s * 4.8, -4.2, pick(SKIRT, i, s + 5)); } continue; }
      if (t === 'w') { if ((i - a) % 3 === 0) wall(st, i, s, w + e, 3); continue; }
      const out = t === 'v' ? 0.5 : 2.6, dy = t === 'v' ? -0.25 : -0.4; st[near ? 'u' : 'r'](st.lit, i, j, E, yo, E + s * out, dy, pick(GRASS, i, s)); st.r(st.lit, i, j, E + s * out, dy, E + s * (out + 2.2), -4.2, pick(SKIRT, i, s + 5));
      if (t === 'v') { if (i % 5 === 0) st.lit.box(0.14, 0.75, 0.14, 0, 0.3, 0, i % 10 ? '#c9472c' : '#efe6d2', basis(i, s * (w + e * 0.7), 0)); }
      else if (t === 'r' && cut) { if (i % 2 === 0) st.lit.box(0.16, 1, 0.16, 0, 0.4, 0, '#b8402c', basis(i, E, 0)); st.r(st.lit, i, j, E, 0.7, E, 0.84, C('#c9472c')); }
      else if (t === 'r') { st.r(st.lit, i, j, E, 0.4, E - s * 0.06, 0.55, rail); st.r(st.lit, i, j, E - s * 0.06, 0.55, E, 0.7, C('#cbc7bd')); if (i % 2 === 0) st.lit.box(0.12, 1.3, 0.12, 0, 0.08, 0, post, basis(i, E + s * 0.08, 0)); }
      else if (i % 5 === 0) { const p = at(i, E + s * 1.2, -0.3); if (hash(i, s) < 0.5) blob(st.lit, rr(0.3, 0.6), p.x, p.y + 0.15, p.z, ['#a39a8c', '#8a8278'], 0.7); else place('bush2', p.x, p.y, p.z, rr(0.5, 0.9)); }
      if (Math.abs(T.k[i]) > 0.018 && i % 4 === 0 && Math.sign(T.k[i]) === -s && !cut) place(T.k[i] > 0 ? 'chevR' : 'chevL', ...at(i, E + s * 0.4, 0).toArray(), 1, T.h[i]);
    }
    if (i % 100 === 99) st.close();
  }
  st.close(); void wood;
}
export function gore(root, GRASS = GRASS0) {                        // 本線と近道のあいだの三角地
  const b = new Builder(), K = 8, tmp = {};
  for (const c of T.cuts) for (const [lo, hi] of [[c.a, c.a + 45], [c.b - 45, c.b]]) {      // 裏道のふちから本線のふちまで。高さは走る計算と同じものを使う
    let prev = null; const rows = []; for (let i = lo; i <= hi; i++) {
      const zone = i => T.sep[i] && i >= c.a && i <= c.b ? /[fg]/.test(T.left[i]) ? -1 : /[fg]/.test(T.right[i]) ? 1 : 0 : 0, m = [i, i - 1, i + 1].find(zone), s = m === undefined ? 0 : zone(m), w = T.half[i] + T.edge[i]; if (!s) { prev = null; continue; }      // 前後1つ余分に張って、道の草地とすき間を作らない
      const on = l => { const p = at(i, s * l, 0), f = locate(p.x, p.z, T.sep[m][1], tmp); return Math.abs(f.lat) <= f.half + f.edge; }; let D = 0; while (D < 14 && !on(w + D)) D += 0.2;
      const row = []; for (let k = 0; k <= K; k++) { const p = at(i, s * (w + D * k / K), 0); p.y = groundAt(p.x, p.z, i) - 0.03; row.push(p); }
      if (D >= 14) { const p = row[K].clone(); p.y -= 3; row.push(p); } else row.push(row[K].clone());
      if (prev) for (let k = 0; k <= K; k++) b.quad(prev[k], row[k], row[k + 1], prev[k + 1], pick(GRASS, (i >> 1) + ((D * k / K / 2.5) | 0) * 5, 3)); rows.push(row); prev = row;
    }
    const n = rows.length; if (n > 1) { const inn = lo === c.a, e = inn ? rows[n - 1] : rows[0], q = inn ? rows[n - 2] : rows[1], out = e.map((p, k) => { const d = p.clone().sub(q[k]).setY(0).normalize(); return p.clone().addScaledVector(d, 5).setY(p.y - 4.5); }); for (let k = 0; k <= K; k++) b.quad(e[k], out[k], out[k + 1], e[k + 1], pick(GRASS, k >> 1, 6)); }      // 広い側の端は切り立たせず土手で下ろす
  }
  // 本線のふちの外。裏道がまだ重なっているか、すき間が狭いところの下地と、その外の土手
  for (const c of T.cuts) for (const [lo, hi, j0] of [[c.F - 2, c.F + 40, c.a], [c.M - 40, c.M + 2, c.b]]) {
    let prev = null; for (let i = lo; i <= hi; i++) {
      const s = c.side, zone = i => /[fg]/.test((s > 0 ? T.right : T.left)[i]), w = T.half[i] + T.edge[i]; if (!zone(i) && !zone(i - 1) && !zone(i + 1)) { prev = null; continue; }
      let first = -1, last = w; for (let l = w; l < w + 9; l += 0.25) { const p = at(i, s * l, 0), f = locate(p.x, p.z, T.sep[i] ? T.sep[i][1] : j0, tmp); if (f.i >= T.n && Math.abs(f.lat) <= f.half + f.edge) { if (first < 0) first = l; last = l; } }
      if (first > w + 1.5 || (first < 0 && T.sep[i] && Math.abs(T.sep[i][0]) > w)) { prev = null; continue; }
      const row = []; for (let k = 0; k <= K; k++) { const p = at(i, s * (w - 0.1 + (last - w + 0.1) * k / K), 0); p.y = groundAt(p.x, p.z, i) - 0.12; row.push(p); }
      const e = row[K]; for (const [d, y] of [[2.6, -0.4], [4.8, -4.2]]) { const p = at(i, s * (last + d), 0); p.y = e.y + y; row.push(p); }
      if (prev) for (let k = 0; k < row.length - 1; k++) b.quad(prev[k], row[k], row[k + 1], prev[k + 1], pick(GRASS, i, k < K ? 3 : k)); prev = row;
    }
  }
  const m = new THREE.Mesh(b.geometry(), vmat); m.receiveShadow = true; root.add(m);
}
function board(root, m, w, h, lines, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d'), n = lines.length; x.fillStyle = bg; x.fillRect(0, 0, 512, c.height); x.strokeStyle = fg; x.lineWidth = 12; x.strokeRect(12, 12, 488, c.height - 24); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((t, k) => { let s = c.height / n * 0.68; do x.font = `900 ${s}px "Zen Kaku Gothic New", "Hiragino Sans", "Noto Sans CJK JP", sans-serif`; while (x.measureText(t).width > 440 && (s -= 4) > 20); x.fillText(t, 256, c.height * (k + 0.53) / n); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.25 })); p.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)); p.applyMatrix4(m); root.add(p);
}
export function cutSigns(root) {
  const b = new Builder(), arrows = new Builder();
  for (const c of T.cuts) {                  // 分かれ目の中央に立つ道しるべ
    let i = c.decide / 2 + 7; while (!T.sep[i]) i--; const p = T.sep[i]; const l = Math.sign(p[0]) * (Math.abs(p[0]) + T.half[i] - c.half) / 2, m = basis(i, l, 0), up = basis(i, l, 2.3), k = c.name;
    m.makeRotationY(T.h[c.F]).setPosition(at(i, l, 0)); up.makeRotationY(T.h[c.F]).setPosition(at(i, l, 2.4)); for (const x of [-0.8, 0.8]) b.box(0.14, 3.4, 0.14, x, 1.3, 0.06, '#6f4e3c', m); board(root, up, 2.3, 1.35, [k, '近道・危険'], '#c9472c', '#fff3dc');
    // 路面の矢印と、入口の両脇ののぼり旗
    for (let n = 0; n < 4; n++) { const q0 = c.F + 1 + n * 4, L = u => c.side * T.half[q0] * (0.35 + n * 0.09) + u, Q = (q, u) => at(q0 + q, L(u), 0.03); for (const s of [-1, 1]) arrows.quad(Q(0, s * 1), Q(1, 0), Q(1.7, 0), Q(0.7, s * 1), C('#ffcf3a')); }
    let e = c.a + 8; while (T.sep[e] && Math.abs(T.sep[e][0]) < T.half[c.F] + T.edge[c.F] + c.half + c.edge + 1) e++;
    for (let n = 0; n < 3; n++) for (const s of [-1, 1]) { const q = e + n * 4, lat = s * (c.half + c.edge + 0.35), P = (u, y) => { const g = at(q, lat, 0); g.y += y; g.x -= Math.cos(T.h[q]) * u; g.z += Math.sin(T.h[q]) * u; return g; }; b.box(0.08, 4, 0.08, 0, 1.8, 0, '#f4efe3', basis(q, lat, 0)); b.quad(P(0, 1.3), P(s * 0.75, 1.3), P(s * 0.75, 3.7), P(0, 3.7), C(n % 2 ? '#f2b53a' : '#e2443a')); b.quad(P(s * 0.2, 1.7), P(s * 0.55, 1.7), P(s * 0.55, 3.3), P(s * 0.2, 3.3), C('#fff6e2')); }
    // 手前の予告
    const r = c.F - 16, s = -c.side; const E = s * (T.half[r] + T.edge[r] + 0.7); b.box(0.1, 3, 0.1, 0, 1, 0.05, '#8d8a86', basis(r, E, 0)); board(root, basis(r, E, 2.2), 1.5, 1.1, ['この先', '近道'], '#f2b53a', '#2c2626');
  }
  const m = new THREE.Mesh(b.geometry(), vmat); m.castShadow = true; root.add(m); root.add(new THREE.Mesh(arrows.geometry(), markMat));
}
/** 急坂の標識。勾配は実際の値から */
export function steepSigns(root, list) {
  const b = new Builder();
  for (const [i, t] of list || [[52, '急坂 23%'], [306, '急坂 25%'], [372, '急坂 25%'], [735, '急坂 25%'], [1175, '急坂 25%']]) { const s = T.right[i] === 'w' ? 1 : -1, E = s * (T.half[i] + T.edge[i] + 0.15); b.box(0.1, 2.6, 0.1, 0, 1, 0.05, '#8d8a86', basis(i, E, 0)); board(root, basis(i, E, 2), 1.5, 0.75, [t], '#f2b53a', '#2c2626'); }
  const m = new THREE.Mesh(b.geometry(), vmat); m.castShadow = true; root.add(m);
}
function torii(st) {
  const c = T.cuts.find(c => c.kind === 'steps'); if (!c) return;
  const free = i => !T.sep[i] || Math.abs(T.sep[i][0]) > c.half + c.edge + 5.2; let A = c.a + 12, B = c.b - 12; while (!free(A)) A++; while (!free(B)) B--;      // 本線の路面には立てない
  for (let i = A; i <= B; i += 2) { const w = c.half + c.edge + 0.25, m = basis(i, 0, 0); for (const x of [-w, w]) { st.lit.box(0.26, 4.4, 0.26, x, 1.4, 0, '#d8472c', m); st.lit.box(0.32, 0.5, 0.32, x, -0.1, 0, '#2f2a2e', m); } st.lit.box(w * 2 + 0.9, 0.24, 0.28, 0, 3.1, 0, '#d8472c', m); st.lit.box(w * 2 + 1.5, 0.28, 0.36, 0, 3.72, 0, '#d8472c', m); st.lit.box(w * 2 + 1.7, 0.12, 0.42, 0, 3.9, 0, '#2f2a2e', m); }
  for (const i of [A - 1, B + 1]) for (const x of [-1, 1]) { const m = basis(i, x * (c.half + c.edge + 0.9), -0.2); st.lit.box(0.6, 0.3, 0.6, 0, 0.15, 0, '#a39a8c', m); st.lit.box(0.25, 1, 0.25, 0, 0.8, 0, '#b0a798', m); st.glow.box(0.36, 0.34, 0.36, 0, 1.45, 0, '#ffd98a', m); st.lit.box(0.75, 0.18, 0.75, 0, 1.72, 0, '#8a8278', m); }
  st.close();
}
function scenery(st) {
  const seen = new Set();
  for (const [a, b] of T.paths) for (let i = a; i < b; i++) for (const s of [-1, 1]) for (let n = 0; n < 2; n++) {
    const z = T.zone[i], dens = z === 'tea' ? 0.25 : z === 'ridge' ? 0.45 : z === 'town' ? 0.3 : 0.62; if (rnd() > dens) continue;
    const off = T.half[i] + T.edge[i] + 3.4 + rnd() ** 2 * 85, p = at(i, s * off, 0); if (!clear(p.x, p.z, 3.1)) continue; const key = Math.round(p.x / 3.6) + ',' + Math.round(p.z / 3.6); if (seen.has(key)) continue; seen.add(key);
    if (z === 'ridge' && s > 0 && off < 40 && rnd() < 0.7) continue;                 // 尾根では海を見せる
    const y = groundY(p.x, p.z); if (y < 3) continue; const r = rnd(), k = z === 'cedar' || z === 'steps' ? (r < 0.62 ? 'cedar' : r < 0.85 ? 'cedar2' : 'maple') : r < 0.42 ? 'maple' : r < 0.66 ? 'amber' : r < 0.82 ? 'ginkgo' : 'cedar', q = rr(0.75, 1.3); place(k, p.x, y - 0.2, p.z, q, undefined, q * rr(0.9, 1.3));
  }
  // 茶畑の段々: 水平な畝を斜面に置く
  terraces(st, 'tea', ['#5f8f45', '#6c9c4b', '#557f40']);
  // 家と茶屋
  for (let i = 10; i < T.n - 60; i++) { const z = T.zone[i]; if (z === 'town' ? i % 8 : z === 'tea' ? i % 26 : 1) continue; for (const s of [-1, 1]) { const p = at(i, s * (z === 'town' ? rr(11, 14) : 15), 0); if (!clear(p.x, p.z, 6.2)) continue; const y = Math.max(groundY(p.x, p.z), z === 'town' ? T.y[i] - 2.5 : -99); if (y > 1) place('house' + ((rnd() * 4) | 0), p.x, y + 0.6, p.z, 0.95, T.h[i] + Math.PI / 2 * s); } }
  st.close();
}
/** 水平な畝を斜面に段々に置く。坂の傾きの物差しになる */
export function terraces(st, zone, cols, o = {}) {
  for (let i = 0; i < T.n - 8; i += 6) if (T.zone[i] === zone) for (const s of [-1, 1]) { if ((s > 0 ? T.right : T.left)[i] === 'w') continue; for (let k = 0; k < (o.n || 7); k++) { const p = at(i + 3, s * (T.half[i] + (o.from || 7) + k * 3.1), 0); if (!clear(p.x, p.z, 3.4)) break; const y = groundY(p.x, p.z) + 0.2, m = new THREE.Matrix4().makeRotationY(T.h[i + 3]).setPosition(p.x, y, p.z); st.lit.box(2.7, 2.6, 11, 0, -1.1, 0, o.wall || '#a39a8c', m); st.lit.box(1.7, 0.75, 10.4, 0, 0.5, 0, cols[k % cols.length], m); } }
}
export function buildToge2(root) {
  reseed(52); makeTerrain({ sea: true, hill: 120, rough: 1.1, narrow: true }); terrainMeshes(root, { grass: ['#a39a4c', '#b08f48', '#8f9447', '#bba355'], forest: ['#b5683a', '#8a7f42', '#c4803c'] });
  const st = new Strip(root); T.paths.forEach(([a, b], k) => path(st, a, b, k > 0)); gore(root); torii(st); scenery(st); cutSigns(root); steepSigns(root);
  const K = kinds(), mk = f => { const b = new Builder(); f(b); return b.geometry(); }, tree = (cols, cols2) => mk(b => { b.geo(new THREE.CylinderGeometry(0.17, 0.3, 3, 5), new THREE.Matrix4().makeTranslation(0, 1.1, 0), C('#5d4640')); blob(b, 2, 0, 4, 0, cols, 0.8); blob(b, 1.4, 1.3, 4.7, 0.4, cols2, 0.75); blob(b, 1.2, -1.2, 3.6, -0.6, cols, 0.75); });
  K.maple = tree(['#d2492b', '#e05f33', '#bb3c28'], ['#e8743a', '#d9542e']); K.amber = tree(['#e8983a', '#dd8130', '#f0aa48'], ['#f2b850', '#e8983a']); K.ginkgo = tree(['#f0c440', '#e6b534', '#f6d25c'], ['#f6d25c', '#ecc03c']); K.bush2 = mk(b => blob(b, 0.8, 0, 0.35, 0, ['#c9713a', '#a99545', '#b8582f'], 0.7));
  K.chevR = K.chev.clone().applyMatrix4(new THREE.Matrix4().makeScale(0.75, 0.75, 0.75)); K.chevL = K.chev.clone().applyMatrix4(new THREE.Matrix4().makeScale(-0.75, 0.75, 0.75)); flushInstances(root, K);
  banner(root, START + 6, T.course.start, '#9a3324'); banner(root, T.finish, T.course.goal, '#1f6f78'); farHills(root, ['#b59a92', '#a88f92', '#c0a598']); clouds(root, ['#fff0dc', '#fbdcc4', '#f0c8b8']); water(root, ['#4a8f9c', '#5499a2', '#438593', '#66a5a8']);
  return atmosphere(root, { low: '#ffdca0', mid: '#f2c6a0', high: '#6f9fc0', glow: '#ffb050', sunDir: [-0.4, 0.26, 0.7], hemi: ['#ffeeda', '#b08a68', 2.1], sun: ['#ffd49a', 2.7], light: [-0.5, 0.68, 0.32], fog: ['#efd2b0', 110, 1900] });
}

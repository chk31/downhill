// 宵町ソイ: 丘の寺 → 大通り → 中華街 → 市場 → 青い路地 → 花の路地 → 洋館通り → 壁画の路地 → 水路 → ネオン街 → 川の夜市
// 建物の正面は道に沿った帯として張るので、どんな曲がり角でも壁が途切れない
import { stairs, tread } from './stairs.js';
import * as THREE from '../lib/three.module.min.js';
import { track as T, START, HALF } from './track.js';
import { Builder, vmat, reseed, rnd, rr, C, V, hash, G, makeTerrain, terrainMeshes, groundY, place, blob, flushInstances, banner, atmosphere, clouds, water } from './world.js';
import { gore, cutSigns, ledge } from './world-toge2.js';
import { at, at as at0, basis, basis as basis0, yaw, Strip, clear } from './ribbon.js';

const WALL = { street: ['#f2c879', '#e98f6b', '#8cc0b2', '#f0dcb8', '#d9798a', '#7fa9c4', '#e7b35c'], market: ['#e5a45f', '#5f9f9a', '#d8c39c', '#c9665a', '#9cb37a'], alley: ['#c98a68', '#7d9fa0', '#c9b48e', '#a9685f', '#8f9c78', '#d3a566', '#8a86a5'], canal: ['#e0b27a', '#79a7a6', '#d18a72', '#d9cba8'],
  china: ['#c8402f', '#b0342a', '#e0a53c', '#9a3a30', '#d9774a', '#c9553c'], blue: ['#3f7fc0', '#5b9bd0', '#e2ecf0', '#3a70b0', '#86bedd', '#4a8cc8'], flower: ['#f3e6cf', '#ecd2ae', '#f6eedd', '#e6bf98'], colon: ['#f0c65a', '#ebb948', '#f5d980', '#e8ad42'], mural: ['#d8c8a8', '#c4b59a', '#dccfb6', '#b9ab94'], neon: ['#4f4478', '#40507f', '#643f6b', '#34607a', '#574a86'], back: ['#a8866e', '#8d8a80', '#b99a78', '#96715f'] };
// 見た目だけを変えた区間。形と部品は右の区間と同じ
const BASE = { china: 'street', colon: 'street', blue: 'alley', flower: 'alley', mural: 'alley', back: 'alley', neon: 'market' }, kindOf = z => BASE[z] || z;
const NEON = ['#ff4f9a', '#3fe0ff', '#ffd84a', '#8f7bff', '#5affa0'].map(C), LEAF = ['#5f9a4c', '#79b356', '#4f8746'], PINK = ['#e0408a', '#f06aa8', '#c93078', '#f58ab8'], PAINT = ['#e2503c', '#f3b43a', '#2f8f8c', '#4a78b0', '#e88aa0', '#8fb34f', '#7a5aa8'].map(C);
const CLOTH = ['#e2503c', '#f3b43a', '#2f8f8c', '#f5ead2', '#e88aa0', '#4a78b0', '#8fb34f'].map(C), LAMP = ['#ffd27a', '#ffb65c', '#ffe6a8'].map(C), LANT = ['#ff6a3c', '#ffb02e', '#ff4d5e', '#ffd86b', '#7fe0c0'].map(C);
const pick = (a, i, s) => a[(hash(i, s) * a.length) | 0];

// ---- 看板: 1枚のテクスチャに並べて使い回す
const SIGNS = [['ก๋วยเตี๋ยว', '#c8332b', '#ffe9b0'], ['ตลาด', '#1f7a78', '#fff2d0'], ['กาแฟ', '#5a3524', '#ffd98c'], ['PHỞ', '#f3b43a', '#7a1f18'], ['CÀ PHÊ', '#20405e', '#ffe6b0'], ['BÁNH MÌ', '#f5ead2', '#b8342a'], ['ร้านซ่อม', '#e7e0cf', '#23508a'], ['นวด', '#d6467c', '#fff'], ['24h', '#1c9a6c', '#fff'], ['KOPI', '#b8342a', '#fff2d0'], ['ซอย 9', '#1f4fa0', '#fff'], ['น้ำแข็ง', '#5bb8d6', '#143a5c']];
class SignBuilder {
  constructor() { this.p = []; this.u = []; }
  add(a, b, c, d, k) { const x = (k % 4) / 4, y = 1 - Math.floor(k / 4) / 3, w = 1 / 4, h = 1 / 3, q = [[a, x, y - h], [b, x + w, y - h], [c, x + w, y], [a, x, y - h], [c, x + w, y], [d, x, y]]; for (const [v, s, t] of q) { this.p.push(v.x, v.y, v.z); this.u.push(s, t); } }
  mesh() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
    SIGNS.forEach(([t, bg, fg], i) => { const X = (i % 4) * 256, Y = Math.floor(i / 4) * 128; x.fillStyle = bg; x.fillRect(X, Y, 256, 128); x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(X + 8, Y + 8, 240, 112); x.fillStyle = fg; let s = 66; do x.font = `700 ${s}px "Noto Sans Thai", Thonburi, "Leelawadee UI", "Helvetica Neue", sans-serif`; while (x.measureText(t).width > 210 && (s -= 4) > 20); x.fillText(t, X + 128, Y + 67); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
  }
}
let signs;
/** 壁から突き出す看板。走る向きから正しく読める */
function blade(at, q, s, lat, y, w, h, k) { signs.add(at(q, lat + (s > 0 ? -w : 0), y), at(q, lat + (s > 0 ? 0 : w), y), at(q, lat + (s > 0 ? 0 : w), y + h), at(q, lat + (s > 0 ? -w : 0), y + h), k); }

/** 家の奥行き。別の道（近道や本線）に食い込まない深さにする */
function depth(i, s, wall, end) {
  let D = 13; for (const [a, b] of T.paths) { if (i >= a && i < b) continue; for (let q = i; q <= Math.min(i + 3, end); q++) for (let d = 0; d < D; d += 1) { const p = at0(q, s * (wall + d), 0); let hit = false; for (let k = a; k < b; k++) { const w = T.half[k] + T.edge[k] + 0.5; if ((T.x[k] - p.x) ** 2 + (T.z[k] - p.z) ** 2 < w * w) { hit = true; break; } } if (hit) { D = d - 0.3; break; } } }
  return D;
}
/** 家は坂に合わせて傾けず、水平のまま1軒ずつ段々に下げる。base は家の床の高さ */
function facade(st, i, s, wall, v, end) {
  const z = kindOf(v), D = depth(i, s, wall, end); if (D < 0.8) return;
  const e0 = Math.min(i + 3, end), base = (T.y[i] + T.y[e0]) / 2, at = (q, l, y) => { const p = at0(q, l, 0); p.y = base + y; return p; }, basis = (q, l, y) => new THREE.Matrix4().makeRotationY(yaw(q)).setPosition(at(q, l, y));
  // i は3サンプル(6m)単位の先頭。s 側の壁 lat に家1軒ぶんの正面を張る
  const u = i / 3, e = e0, rd = D * 0.54, col = C(pick(WALL[v] || WALL.alley, u, s)), H = z === 'street' ? 8 + Math.floor(hash(u, s + 5) * 3) * 3 : z === 'market' ? 5.6 + hash(u, s) * 3.5 : 4.6 + hash(u, s + 2) * 5.5, dark = col.clone().multiplyScalar(0.62), trim = col.clone().lerp(C('#fff3dc'), 0.55), W = l => s * (wall + l), F = st.lit;
  const R = (q0, q1, l1, y1, l2, y2, c, b = F) => b.quad(at(i + q0, W(l1), y1), at(i + q1, W(l1), y1), at(i + q1, W(l2), y2), at(i + q0, W(l2), y2), c), roof = C(pick(['#a8523a', '#7d8a8c', '#8f4a3c', '#5f7f86', '#b87a4a'], u, s + 7)), n = e - i;
  for (let q = 0; q < n; q++) { R(q, q + 1, 0, -3, 0, H, col); R(q, q + 1, -0.03, -3, -0.03, 0.3, dark); R(q, q + 1, -0.7, H - 0.25, rd, H + 2.2, roof); R(q, q + 1, rd, H + 2.2, D, H - 1, roof); if (D < 13) R(q, q + 1, D, -3, D, H - 1, dark); }
  for (const q of [i, e]) { F.quad(at(q, W(0), -3), at(q, W(rd), -3), at(q, W(rd), H + 2.2), at(q, W(0), H), dark); F.quad(at(q, W(rd), -3), at(q, W(D), -3), at(q, W(D), H - 1), at(q, W(rd), H + 2.2), dark); }
  const lamp = pick(LAMP, u, s), rs = hash(u, s + 9), shop = z === 'street' || z === 'market';
  if (shop) {                                                    // 間口の広い店先
    R(0.2, n - 0.2, -0.05, 0.1, -0.05, 2.5, C('#4a3128')); R(0.3, n - 0.3, -0.07, 1.5, -0.07, 2.4, lamp, st.glow); R(0.3, n - 0.3, -0.09, 0.15, -0.45, 0.8, pick(CLOTH, u, s + 3)); for (let k = 0; k < 5; k++) R(0.35 + k * n / 6, 0.35 + k * n / 6 + 0.32, -0.1, 0.8, -0.42, 1.05, pick([C('#f08a3c'), C('#e34b3a'), C('#9dc04a'), C('#f6cf4a')], u * 7 + k, s));
    const aw = pick(CLOTH, u, s + 4), aw2 = C('#f5ead2'); for (let k = 0; k < 6; k++) R(k * n / 6, (k + 1) * n / 6, 0, 3.1, z === 'street' ? -1.6 : -0.75, 2.55, k % 2 ? aw : aw2);
    if (rs < 0.75) blade(at, i + 0.4 + rs, s, W(z === 'street' ? -0.05 : -0.03), 3.5, z === 'street' ? 2 : 1.15, z === 'street' ? 1 : 0.6, (hash(u, s + 11) * 12) | 0);
  } else if (rs < 0.3) { R(0.8, 1.35, -0.05, 0, -0.05, 2.1, C(pick(['#2f6f73', '#8a3f34', '#d9b25f'], u, s))); R(0.8, 1.35, -0.06, 2.2, -0.06, 2.45, lamp, st.glow); }
  else if (rs < 0.5) { R(0.4, 1.7, -0.05, 0.1, -0.05, 2.2, C('#8d8f8f')); for (let k = 0; k < 5; k++) R(0.4, 1.7, -0.06, 0.4 + k * 0.4, -0.06, 0.45 + k * 0.4, C('#6d7072')); }
  for (let y = shop ? 4 : 3; y < H - 1.4; y += 3) for (let k = 0; k < 2; k++) { const a = 0.45 + k * 1.35, on = hash(u * 3 + k, y + s) < 0.42; R(a - 0.08, a + 0.83, -0.04, y - 0.12, -0.04, y + 1.52, trim); R(a, a + 0.75, -0.07, y, -0.07, y + 1.4, on ? lamp : C('#44506a'), on ? st.glow : F); R(a - 0.32, a - 0.1, -0.08, y, -0.08, y + 1.4, dark); R(a + 0.85, a + 1.07, -0.08, y, -0.08, y + 1.4, dark);
    if (hash(u + k, y * 2 + s) < 0.3) F.box(0.42, 0.55, 0.8, 0, 0, 0, '#d9d8d0', basis(i + a + 0.4, W(-0.22), y - 0.55)); }
  if (z !== 'street' && hash(u, s + 21) < 0.5) F.box(0.12, H, 0.12, 0, H / 2, 0, '#6f7f80', basis(i + 0.15, W(-0.08), 0));
  // ---- 区間ごとの飾り
  const P = (q, l, y) => at(i + q, W(l), y), bloom = (q, y, k, g) => { const p = P(q, -k * 0.35, y); blob(F, k, p.x, p.y, p.z, g ? LEAF : PINK, 0.85, 0, 0.1 + hash(q * 7 + u, y * 3 + s)); };
  if (v === 'china') { for (const q of [0.04, n - 0.14]) R(q, q + 0.1, -0.12, -3, -0.12, H, C('#8f1f1c')); for (const y of [3.15, H - 0.75]) R(0, n, -0.14, y, -0.14, y + 0.3, C('#f0b83c')); R(0, n, -1.5, H - 0.1, 0.1, H + 0.55, C('#3f7a63')); for (const q of [0.5, 1.5, 2.5]) st.glow.geo(new THREE.OctahedronGeometry(0.34, 0), new THREE.Matrix4().makeScale(1, 1.2, 1).setPosition(P(q, -1.15, H - 0.75)), C('#ff5a3c')); }
  if (v === 'blue') { R(0, n, -0.045, -3, -0.045, 1.15, C('#2a5c9c')); R(0, n, -0.055, 1.15, -0.055, 1.27, C('#f4f8f8')); if (rs < 0.5) for (let k = 0; k < 3; k++) { const p = P(0.5 + k * 0.45, -0.16, 1.9 + (k % 2) * 0.5); blob(F, 0.2, p.x, p.y, p.z, ['#e2503c', '#f3b43a', '#e88aa0'], 0.9, 0); F.box(0.2, 0.2, 0.2, p.x, p.y - 0.2, p.z, '#b5623c'); } }
  if (v === 'flower') { const k = 0.35 + rs * 0.5; if (rs < 0.8) for (let j = 0; j < 6; j++) {      // 軒から枝垂れる花。房どうしが重なり、先へ行くほど細い
    const len = (0.25 + hash(u * 5 + j, s + 3) ** 2 * 0.65) * (H - 1) * (0.7 + k * 0.5); let q = (0.25 + j * 0.5 + hash(u + j, s) * 0.2) * n / 3, y = H - 0.75;
    for (let d = 0, m = 0; d < len; m++) { const r = (0.5 - 0.3 * d / len) * (0.85 + 0.3 * hash(j + m, u)); bloom(q, y - d, r, hash(m * 3 + j, u + s) < 0.27); d += r * 0.95; q += (hash(m + j, u * 3) - 0.5) * 0.14; }
  } }
  if (v === 'colon') { for (const y of [3.35, 6.6]) if (y < H) R(0, n, -0.13, y, -0.13, y + 0.26, C('#fff6e2')); for (const q of [0.03, n - 0.15]) R(q, q + 0.12, -0.1, -3, -0.1, H, C('#fff6e2')); }
  if (v === 'mural') { const a = C('#fff6e2'); for (let k = 0; k < 6; k++) { const q = hash(u + k, 31) * (n - 1.2), y = hash(u + k, 32) * (H - 2.4), w = 0.5 + hash(u + k, 33) * 0.7, h = 1 + hash(u + k, 34) * 1.6; F.tri(P(q, -0.036 - k * 0.0006, y), P(q + w, -0.036 - k * 0.0006, y + hash(k, u) * h), P(q + w * hash(k + 4, u), -0.036 - k * 0.0006, y + h), pick(PAINT, u + k * 3, s)); } if (rs < 0.4) R(0, n, -0.035, 0.2, -0.035, 0.5, a); }
  if (v === 'neon') { const c = pick(NEON, u, s), d = pick(NEON, u + 2, s + 1); R(0.05, n - 0.05, -0.1, 3.3, -0.1, 3.42, c, st.glow); R(0.05, n - 0.05, -0.1, H - 0.5, -0.1, H - 0.4, d, st.glow); for (const q of [0.1, n - 0.14]) R(q, q + 0.04, -0.1, 3.4, -0.1, H - 0.45, rs < 0.5 ? c : d, st.glow); if (rs > 0.35) blade(at, i + 1.6, s, W(-0.03), 4.3, 1.35, 0.7, (hash(u, s + 17) * 12) | 0); }
  if (z === 'alley' || z === 'canal') { if (rs > 0.55) { const p = at0(i + 2.3, W(-0.18), 0); F.box(0.3, 0.32, 0.3, 0, 0.16, 0, '#b5623c', basis0(i + 2.3, W(-0.18), 0)); blob(F, 0.34, p.x, p.y + 0.6, p.z, ['#5f9a4c', '#79b356']); } if (rs > 0.8) blade(at, i + 1.9, s, W(-0.02), 2.7, 0.75, 0.42, (hash(u, s + 12) * 12) | 0); }
}

function road(root) {
  const st = new Strip(root); signs = new SignBuilder(); const jumps = new Set(T.jumps.map(j => j[0] / 2));
  const pal = { temple: ['#8d7f70', '#978875'], street: ['#62606c', '#5b5a67', '#686672'], market: ['#9a7c66', '#a58770', '#8f735f'], alley: ['#8a8078', '#7f766f', '#948a80'], canal: ['#a08c72', '#94816a', '#aa9679'], river: ['#a48a70', '#99806a', '#ad957b'], china: ['#6c5a5c', '#645356', '#745f60'], blue: ['#8fa9bd', '#9db5c6', '#86a0b5'], flower: ['#b39c84', '#a8917a', '#bda78f'], colon: ['#837a74', '#7b726d', '#8c827b'], mural: ['#8d8078', '#847870', '#978a80'], neon: ['#4b4664', '#443f5c', '#534d6e'], back: ['#8f8378', '#857a70', '#998c80'], pier: ['#a87a50', '#9a6e47', '#b5865a'] }; for (const k in pal) pal[k] = pal[k].map(C);
  const curb = C('#cfc4b0'), curb2 = C('#d8493a'), walk = ['#b29c86', '#a6917c'].map(C), wire = C('#2b2733'), grass = ['#7f9a4a', '#8ca653'].map(C), white = C('#f4ead6'), rail = C('#e8d9b8'), railD = C('#b8513c');
  for (const [A, B] of T.paths) for (let i = A; i < B - 1; i++) {
    const w = T.half[i], e = T.edge[i], v = T.zone[i], z = kindOf(v), cut = A > 0, near = cut && Math.min(i - A, B - 2 - i) < 28, sp = near && T.sep[i], over_ = l => sp && Math.abs(l - sp[0]) < T.half[sp[1]] + T.edge[sp[1]] - 0.2, yo = 0, tot = w + e, w2 = T.half[i + 1] + T.edge[i + 1], tile = z === 'market' || z === 'alley' || z === 'river' ? 4 : 2, j = i + 1;
    // 幅が変わる所でも隙間が出ないよう、外側は広いほうに合わせる
    const wide = Math.max(tot, w2) + 0.3; if (z === 'pier') pier(st, i, near, over_, yo); else if (!T.stair[i]) for (let k = 0; k < tile; k++) { const a = -wide + 2 * wide * k / tile, b = -wide + 2 * wide * (k + 1) / tile; st[near ? 'u' : 'r'](st.road, i, j, a, yo, b, yo, pal[v][(hash(i + k * 31, k) * pal[v].length) | 0]); }
    if (T.stair[i]) {              // 踏面は水平、蹴込みは暗く、段鼻は明るく。奥行きと高さは stairs.js と同じ
      const pc = ['#a3968a', '#988b80', '#aea195', '#93877c'];
      for (let n = 0, d = stairs.tread / 2; n < 1 / d; n++) {
        const q = i + n * d, u = q + d, y0 = tread(q * 2 + 0.01), lo = tread(u * 2 + 0.01), L = (u, l, y) => { const p = at(u, l, 0); p.y = y; return p; };
        for (let k = 0; k < 3; k++) { const a = -wide + 2 * wide * k / 3, b = a + 2 * wide / 3; st.road.quad(L(q, a, y0), L(u, a, y0), L(u, b, y0), L(q, b, y0), C(pc[(hash(i + n / 2, k) * 4) | 0])); }
        st.road.quad(L(u, -wide, y0), L(u, wide, y0), L(u, wide, lo - 0.02), L(u, -wide, lo - 0.02), C('#5a504c')); if (!n && !T.stair[i - 1]) st.road.quad(L(i, -wide, T.y[i]), L(i, wide, T.y[i]), L(i, wide, y0), L(i, -wide, y0), C('#5a504c'));
        st.nose.quad(L(u - 0.065, -wide, y0 + 0.012), L(u, -wide, y0 + 0.012), L(u, wide, y0 + 0.012), L(u - 0.065, wide, y0 + 0.012), C('#ecd9a8'));
      }
    }
    if (jumps.has(i)) ledge(st, i, wide);
    if (z === 'street' || z === 'temple') { for (const s of [-1, 1]) st.r(st.mark, i, j, s * (w - 0.3), 0.02, s * (w - 0.18), 0.02, white); if (i % 5 < 3) st.r(st.mark, i, j, -0.07, 0.02, 0.07, 0.02, white); if (z === 'street' && i % 60 === 30) for (let k = -4; k <= 4; k++) st.r(st.mark, i, i + 1.3, k * 0.95 - 0.27, 0.02, k * 0.95 + 0.27, 0.02, white); }
    if (z === 'alley' && !T.stair[i] && !near) { st.r(st.mark, i, j, -0.13, 0.015, 0.13, 0.015, C('#5f5852')); if (hash(i, 77) < 0.12) st.r(st.mark, i, i + 0.7, 0.5, 0.012, 1.5, 0.012, C('#6e7f94')); }
    for (const s of [-1, 1]) {
      const t = s > 0 ? T.right[i] : T.left[i], E = s * tot; if (t === 'g' || (cut && over_(E)) || z === 'pier') continue;
      if (t === 'f') { const o = T.sep[i], q = T.sep[Math.min(i + 3, B - 1)]; if (i % 3 === 0 && o && q && Math.abs(q[0]) + T.half[q[1]] + T.edge[q[1]] < tot + 0.6) facade(st, i, s, tot + 0.04, v, B - 1); continue; }
      const wall = Math.max(T.half[i] + T.edge[i], w2);
      if (t === 'c') { st.r(st.lit, i, j, E, 0, E, 0.2, i % 2 ? curb : curb2); st.r(st.lit, i, j, E, 0.2, s * (tot + 2.6), 0.2, walk[i % 2]); }
      if (t === 'w' || t === 'c') { if (i % 3 === 0) { let W = 0; for (let q = i; q <= Math.min(B - 1, i + 3); q++) W = Math.max(W, T.half[q] + T.edge[q]); facade(st, i, s, t === 'c' || kindOf(T.zone[Math.min(i + 3, B - 1)]) === 'street' ? W + 2.4 : W + 0.04, v, B - 1); } }
      if (t === 'r') { for (const y of [0.35, 0.8]) st.r(st.lit, i, j, E, y, E, y + 0.12, rail); if (i % 2 === 0) st.lit.box(0.16, 1.1, 0.16, 0, 0.5, 0, i % 4 ? '#e8d9b8' : '#b8513c', basis(i, E, 0)); st.r(st.lit, i, j, E, 0, s * (tot + 0.25), -2.6, C('#9a8468')); if (z === 'temple') st.r(st.lit, i, j, E, -0.05, s * (HALF + 9), -2.2, grass[i % 2]); }
      if (t === 'o') { st.r(st.lit, i, j, E, 0, s * (w + 5), -0.55, grass[i % 2]); st.r(st.lit, i, j, s * (w + 5), -0.55, s * (w + 10), -3.5, grass[(i + 1) % 2]); }
      if (z === 'street') {                                  // 歩道の置きもの
        const h = hash(i, s + 40), L = s * (tot + 1.2); if (v === 'colon' && i % 9 === 4) place('tree', ...xyz(i, s * (tot + 1.3), 0), 0.95); if (i % 3 === 1) { if (h < 0.3) place('scooter', ...xyz(i, L, 0.2), 1, T.h[i] + 1.2 * s + (h - 0.15)); else if (h < 0.5) place('stall', ...xyz(i, s * (tot + 1.5), 0.2), 1, T.h[i] + (s > 0 ? 0 : Math.PI)); else if (h < 0.62) place('pot', ...xyz(i, L, 0.2), 1.2); else if (h < 0.75) place('stool', ...xyz(i, L, 0.2), 1); }
        if (i % 14 === 6) { st.lit.box(0.16, 6.4, 0.16, 0, 3.2, 0, '#4b4f5e', basis(i, s * (tot + 0.5), 0.2)); st.glow.box(0.5, 0.2, 0.5, 0, 0, 0, '#ffe2a0', basis(i, s * (tot + 0.1), 6.3)); }
      }
    }
    // 頭上: 旗、電線、洗濯物、日よけ、提灯
    const over = (q, y, c, n, sag, f) => { const A = Math.max(tot, w2) + (z === 'street' ? 2.3 : 0); let prev = null; for (let k = 0; k <= n; k++) { const x = -1 + 2 * k / n, p = at(q, x * A, y - sag * (1 - x * x)); if (prev) st.lit.quad(prev, p, p.clone().add(V(0, 0.035, 0)), prev.clone().add(V(0, 0.035, 0)), wire); prev = p; if (f && k && k < n) f(q, x * A, y - sag * (1 - x * x), k); } };
    const lantern = (q, l, y, k) => { const c = pick(LANT, i + k * 7, 3); st.glow.geo(new THREE.OctahedronGeometry(0.24, 0), new THREE.Matrix4().makeScale(1, 1.25, 1).setPosition(at(q, l, y - 0.3)), c); };
    if (v === 'china' && i % 26 === 13) gate(st, i, tot + 0.6); if (z === 'street' && v !== 'colon') { if (i % (v === 'china' ? 5 : 9) === 0) over(i, 7.4, wire, 10, 1.1, v === 'china' ? (q, l, y) => st.glow.geo(new THREE.OctahedronGeometry(0.33, 0), new THREE.Matrix4().makeScale(1, 1.15, 1).setPosition(at(q, l, y - 0.35)), C('#ff4a34')) : lantern); if (v === 'street' && i % 9 === 4) over(i, 6.6, wire, 6, 0.8, (q, l, y, k) => st.r(st.lit, q, q + 0.02, l - 0.3, y, l + 0.3, y - 0.55, pick(CLOTH, i + k, 8))); }
    if (v === 'neon' && i % 6 === 0) arch(st, i, tot, NEON[(i / 6 | 0) % 5]);
    if (v === 'market') { if (i % 7 < 4) { const c = pick(CLOTH, (i / 7) | 0, 5), y = 4.5 + hash((i / 7) | 0, 6) * 0.5; st.r(st.lit, i, j, -tot, y + 0.3, 0, y - 0.35, c); st.r(st.lit, i, j, 0, y - 0.35, tot, y + 0.3, c); } if (i % 4 === 1) over(i, 3.95, wire, 6, 0.35, lantern); }
    if (v === 'flower' && i % 3 === 0 && !T.stair[i]) { for (let k = 0; k < 6; k++) { const x = -1 + 2 * (k + hash(i, k)) / 6, p = at(i + hash(k, i), x * tot, 3.9 + 0.9 * (1 - x * x) + hash(i + k, 2) * 0.3); if (hash((i / 21) | 0, 9) < 0.6) blob(st.lit, 0.62, p.x, p.y, p.z, k % 3 ? PINK : LEAF, 0.55, 0, 0.1 + hash(k, i)); } }
    if (v === 'blue' && i % 7 === 0) over(i, 4.6, wire, 6, 0.3, (q, l, y, k) => st.r(st.lit, q, q + 0.02, l - 0.24, y, l + 0.24, y - 0.42, k % 2 ? white : C('#2f68a8')));
    if (z === 'alley' && !near) { if ((v === 'mural' || v === 'back' || v === 'alley') && i % 5 === 0) over(i, 4.8 + hash(i, 4) * 2, wire, 5, 0.35, (q, l, y, k) => { if (hash(i + k, 5) < 0.85) st.r(st.lit, q, q + 0.02, l - 0.33, y, l + 0.33, y - 0.6 - hash(i, k) * 0.5, pick(CLOTH, i + k, 9)); }); for (const s of [-1, 1]) for (const y of [3.3, 3.45, 3.7]) st.r(st.lit, i, j, s * (tot - 0.02), y, s * (tot - 0.02), y + 0.04, wire); if (i % 12 === 7) { const s = hash(i, 1) < 0.5 ? -1 : 1; st.glow.box(0.26, 0.26, 0.26, 0, 0, 0, '#ffd890', basis(i, s * (tot - 0.18), 2.9)); } }
    if ((z === 'canal' || z === 'river') && i % 8 === 0) over(i, z === 'river' ? 5.4 : 4.6, wire, 8, 0.7, lantern);
    if (z === 'river' && i * 2 < T.finish + 90 && i % 5 === 0) for (const s of [-1, 1]) place('stall', ...xyz(i, s * (tot + 2.3), -0.1), 1.25, T.h[i] + (s > 0 ? 0 : Math.PI));
    if (z === 'canal' && i % 9 === 0) { const p = wet(i, tot + 5.5); place('boat', p.x, p.y + 0.2, p.z, 1, T.h[i]); }
    if (z === 'canal') for (let k = 0; k < 4; k++) { const a = tot + 0.2 + 3.2 * k, b = a + 3.2; st.road.quad(wet(i, a), wet(j, a), wet(j, b), wet(i, b), C(i % 2 ? '#3f7f86' : '#46898f')); }
    if (i % 100 === 99 || i === B - 2) st.close();
  }
  root.add(signs.mesh());
}
/** 中華街の門 */
function gate(st, i, w) {
  const m = basis(i, 0, 0), red = '#b8281f', gold = '#f0b83c', green = '#2f7a5f'; for (const x of [-w, w]) { st.lit.box(0.6, 8.4, 0.6, x, 3.6, 0, red, m); st.lit.box(0.85, 0.9, 0.85, x, 0.2, 0, '#d9cdb8', m); }
  st.lit.box(w * 2, 0.6, 0.5, 0, 6.3, 0, red, m); st.lit.box(w * 2, 0.18, 0.56, 0, 6.75, 0, gold, m); st.lit.box(w * 1.1, 1.1, 0.3, 0, 7.4, 0, '#20405e', m); st.glow.box(w * 0.95, 0.5, 0.34, 0, 7.4, 0, '#ffd15c', m);
  for (const [y, k] of [[8.1, 1.15], [9.2, 0.7]]) { const W = w * k, q = (x, h, z) => new THREE.Vector3(x, h, z).applyMatrix4(m); for (const z of [-1, 1]) for (const s of [-1, 1]) { st.lit.quad(q(0, y + 1, 0), q(s * W * 0.8, y + 0.9, 0), q(s * W * 0.8, y, z * 1.3), q(0, y, z * 1.3), C(green)); st.lit.quad(q(s * W * 0.8, y + 0.9, 0), q(s * W, y + 0.95, 0), q(s * W, y + 0.45, z * 1.5), q(s * W * 0.8, y, z * 1.3), C(gold)); } }
}
/** ネオンのアーチ */
function arch(st, i, w, c) { let prev = null; for (let k = 0; k <= 10; k++) { const a = Math.PI * k / 10, l = Math.cos(a) * (w - 0.05), y = 3.2 + Math.sin(a) * 2.4, p = at(i, l, y), o = at(i, l * 0.96, y - 0.14), p2 = at(i + 0.08, l, y); if (prev) { st.glow.quad(prev[0], p, o, prev[1], c); st.glow.quad(prev[0], p, p2, prev[2], c); } prev = [p, o, p2]; } }
/** 桟橋: 板と杭。下は水面 */
/** 水路の水面。桟橋のそばでは桟橋の下の水面まで下げて、道にかぶらないようにする */
function wet(i, l) {
  const p = at(i, l, -2.5); let y = p.y; for (const c of T.cuts) if (i > c.F - 8 && i < c.M + 8) for (let q = c.a; q < c.b; q++) if (T.zone[q] === 'pier' && (T.x[q] - p.x) ** 2 + (T.z[q] - p.z) ** 2 < 100) y = Math.min(y, T.y[q] - 3);
  p.y = y; return p;
}
function pier(st, i, near, over, yo) {
  const w = T.half[i] + T.edge[i], wood = ['#a87a50', '#9a6e47', '#b5865a', '#8f6540'].map(C); for (let k = 0; k < 3; k++) st[near ? 'u' : 'r'](st.road, i + k / 3, i + (k + 0.9) / 3, -w, yo, w, yo, wood[(hash(i, k) * 4) | 0]);
  if (over(0)) return; st.r(st.lit, i, i + 1, -w, yo, -w, -0.35, C('#6f4e36')); st.r(st.lit, i, i + 1, w, yo, w, -0.35, C('#6f4e36'));
  if (i % 3 === 0) for (const s of [-1, 1]) if (!over(s * w)) st.lit.box(0.22, 5, 0.22, 0, -2.1, 0, '#6f4e36', basis(i, s * w, 0)); if (i % 9 === 4 && !near) for (const s of [-1, 1]) { st.lit.box(0.1, 1.6, 0.1, 0, 0.8, 0, '#6f4e36', basis(i, s * (w + 0.05), 0)); st.glow.box(0.3, 0.36, 0.3, 0, 1.7, 0, '#ffc35c', basis(i, s * (w + 0.05), 0)); }
  if (!near) for (const s of [-1, 1]) { st.r(st.road, i, i + 1, s * 0.1, -3, s * 11, -3, C(i % 2 ? '#3f7f86' : '#46898f')); if (i % 11 === 5) place('boat', ...xyz(i, s * 5, -2.8), 1, T.h[i]); }
}
const xyz = (i, l, y) => { const p = at(i, l, y); return [p.x, p.y, p.z]; };

function kinds() {
  const mk = f => { const b = new Builder(); f(b); return b.geometry(); }, K = {}, M = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  K.palm = mk(b => { let x = 0; for (let k = 0; k < 5; k++) { b.geo(new THREE.CylinderGeometry(0.17 - k * 0.015, 0.21 - k * 0.015, 1.6, 5), M(x, 0.4 + k * 1.5, 0), C('#8a6a4c')); x += 0.09 * k; } for (let k = 0; k < 8; k++) { const a = k * 0.785, c = Math.cos(a), s = Math.sin(a), p = V(x, 7.4, 0), q = V(x + c * 1.6, 7.9, s * 1.6), r = V(x + c * 3, 6.7, s * 3), o = V(-s * 0.42, 0, c * 0.42), g = C(k % 2 ? '#4f8a48' : '#62a052'); b.tri(p, q.clone().add(o), q.clone().sub(o), g); b.tri(r, q.clone().add(o), q.clone().sub(o), g); } });
  K.tree = mk(b => { b.geo(new THREE.CylinderGeometry(0.2, 0.32, 3, 5), M(0, 1, 0), C('#6f4e3c')); blob(b, 2.3, 0, 3.9, 0, ['#5c8f47', '#6a9f4e', '#4f8244'], 0.7); blob(b, 1.5, 1.5, 4.6, 0.6, ['#73a955', '#639a4b'], 0.7); });
  K.scooter = mk(b => { b.box(0.3, 0.35, 1, 0, 0.55, -0.1, '#d8493a'); b.box(0.26, 0.12, 0.6, 0, 0.8, -0.25, '#2f2c36'); b.box(0.12, 0.7, 0.12, 0, 0.75, 0.55, '#d8493a'); b.box(0.6, 0.06, 0.08, 0, 1.08, 0.5, '#2f2c36'); for (const z of [-0.5, 0.62]) b.box(0.1, 0.46, 0.46, 0, 0.23, z, '#2b2833'); });
  K.stall = mk(b => { b.box(0.9, 0.85, 1.9, 0, 0.42, 0, '#a56a42'); b.box(0.8, 0.2, 1.7, 0, 0.95, 0, '#f0953c'); b.box(0.5, 0.16, 0.6, 0, 1.1, 0.5, '#e2503c'); b.box(0.5, 0.16, 0.6, 0, 1.1, -0.4, '#9dc04a'); for (const z of [-0.9, 0.9]) b.box(0.07, 2.2, 0.07, 0.35, 1.1, z, '#6f4e3c'); b.quad(V(-1, 2, -1.2), V(-1, 2, 1.2), V(0.6, 2.5, 1.2), V(0.6, 2.5, -1.2), C('#e2503c')); b.quad(V(-1.01, 2, -0.5), V(-1.01, 2.01, 0.5), V(0.6, 2.52, 0.5), V(0.6, 2.52, -0.5), C('#f5ead2')); });
  K.pot = mk(b => { b.geo(new THREE.CylinderGeometry(0.25, 0.18, 0.4, 6), M(0, 0.2, 0), C('#b5623c')); blob(b, 0.45, 0, 0.75, 0, ['#5f9a4c', '#79b356']); });
  K.stool = mk(b => { for (const [x, z, c] of [[0, 0, '#e2503c'], [0.55, 0.4, '#3a78c0'], [0.1, 0.75, '#e2503c']]) b.geo(new THREE.CylinderGeometry(0.15, 0.2, 0.42, 6), M(x, 0.21, z), C(c)); });
  K.boat = mk(b => { b.quad(V(-0.7, 0.3, -2), V(0.7, 0.3, -2), V(0.7, 0.3, 2), V(-0.7, 0.3, 2), C('#8a5a38')); for (const s of [-1, 1]) { b.quad(V(s * 0.7, 0, -2), V(s * 0.8, 0.6, -2), V(s * 0.8, 0.6, 2), V(s * 0.7, 0, 2), C('#a8713f')); b.tri(V(s * 0.8, 0.6, 2), V(0, 0.95, 3.4), V(s * 0.7, 0, 2), C('#c98a4a')); b.tri(V(s * 0.8, 0.6, -2), V(0, 0.95, -3.4), V(s * 0.7, 0, -2), C('#c98a4a')); } b.box(1.2, 0.3, 1.4, 0, 0.5, 0.3, '#f0953c'); b.box(1.5, 0.08, 2, 0, 1.8, -0.4, '#2f8f8c'); for (const z of [-1.3, 0.5]) b.box(0.06, 1.5, 0.06, 0.6, 1.1, z, '#6f4e3c'); });
  K.stupa = mk(b => { [[5, 1.4, 0], [4, 1.2, 1.4], [3.1, 1.2, 2.6]].forEach(([r, h, y], k) => b.geo(new THREE.CylinderGeometry(r * 0.94, r, h, 8), M(0, y + h / 2, 0), C(k ? '#f1c04a' : '#f3ead6'))); b.geo(new THREE.CylinderGeometry(0.9, 2.7, 4, 8), M(0, 5.8, 0), C('#eeb23a')); b.geo(new THREE.ConeGeometry(0.85, 8, 8), M(0, 11.8, 0), C('#ffd15c')); });
  WALL.street.forEach((c, k) => K['block' + k] = mk(b => { b.box(9, 16, 9, 0, 0, 0, c); b.quad(V(-5, 8, -5), V(5, 8, -5), V(5, 9.8, 0), V(-5, 9.8, 0), C(['#a8523a', '#7d8a8c'][k % 2])); b.quad(V(-5, 8, 5), V(5, 8, 5), V(5, 9.8, 0), V(-5, 9.8, 0), C(['#a8523a', '#7d8a8c'][k % 2])); for (const y of [-1, 2.2, 5.4]) for (const q of [-2.8, 0, 2.8]) for (const s of [-1, 1]) { const on = hash(q * 3 + k, y + s) < 0.45 ? '#ffd27a' : '#4a5570'; const c = C(on), p = s * 4.53, v = 0.65, h = 0.75; b.quad(V(q - v, y - h, p), V(q + v, y - h, p), V(q + v, y + h, p), V(q - v, y + h, p), c); b.quad(V(p, y - h, q - v), V(p, y - h, q + v), V(p, y + h, q + v), V(p, y + h, q - v), c); } }));
  return K;
}
function skyline() {
  const used = new Set();
  for (let i = 0; i < T.n; i++) for (const s of [-1, 1]) {
    const z = kindOf(T.zone[i]), green = z === 'temple', off = 26 + rnd() ** 1.6 * 150, p = at(i, s * off, 0), y = groundY(p.x, p.z); if (y < 1.5) continue;
    const key = Math.round(p.x / 10) + ',' + Math.round(p.z / 10); if (used.has(key) || !clear(p.x, p.z, 14)) continue; used.add(key);
    const r = rnd(); if (green ? r < 0.8 : r < 0.32) place(r < 0.12 ? 'palm' : r < 0.2 ? 'palm' : 'tree', p.x, y - 0.2, p.z, rr(1.1, 1.9)); else if (r < 0.985) { const k = rr(0.8, 1.25); place('block' + ((rnd() * 7) | 0), p.x, y + rr(0.5, 6), p.z, k, T.h[i] + (rnd() < 0.5 ? 0 : 1.57), k * rr(0.8, 1.7)); } else place('stupa', p.x, y - 0.5, p.z, 1.3);
  }
  for (let i = 6; i < 150; i += 5) for (const s of [-1, 1]) { const p = at(i, s * rr(11, 15), 0); if (T.zone[i] === 'temple' && clear(p.x, p.z, 3)) place(hash(i, s) < 0.6 ? 'palm' : 'tree', p.x, groundY(p.x, p.z), p.z, rr(1, 1.4)); }
  for (const [i, l, k] of [[34, -24, 1.5], [44, 26, 1.1], [92, -27, 1.8]]) { const p = at(i, l, 0); place('stupa', p.x, groundY(p.x, p.z) - 0.6, p.z, k, 0); }
}
export function buildCity(root) {
  reseed(33); makeTerrain({ sea: false, hill: 45, rough: 0.45, narrow: true });
  // 道の下に地面がもぐり込まないよう、細い道の周りは少し掘り下げる
  for (let q = 0; q < G.h.length; q++) if (G.d[q] < 17) { const z = T.zone[G.near[q]]; G.h[q] -= z === 'pier' ? 5 : z === 'canal' ? 4 : z === 'temple' ? 0 : 1; }
  terrainMeshes(root, { grass: ['#8f9a55', '#9c8d62', '#83914f', '#a59a68'], forest: ['#6f8a4a', '#64804a'] }); road(root); gore(root, ['#a58a70', '#99806a', '#ad957b'].map(C)); cutSigns(root); skyline(); flushInstances(root, kinds(), /palm/);
  banner(root, START + 6, T.course.start, '#b8342a', '#c9963c', 0.6); banner(root, T.finish, T.course.goal, '#1f7a78', '#c9963c', 0.6); clouds(root, ['#f5b6a4', '#e99aa0', '#c889ae']); water(root, ['#3c6f8a', '#447a92', '#386882', '#5a7f95']);
  // 川向こうの大仏塔と灯籠流し
  const e = at(T.n - 1, 0, 0), h = yaw(T.n - 2), b = new Builder(), g = new Builder(), X = d => e.x + Math.sin(h) * d, Z = d => e.z + Math.cos(h) * d, big = kinds().stupa; b.geo(new THREE.CylinderGeometry(70, 90, 14, 9), new THREE.Matrix4().makeTranslation(X(330), 1, Z(330)), C('#5f7a4a')); b.geo(big, new THREE.Matrix4().makeScale(6, 6, 6).setPosition(X(330), 7, Z(330)), C('#f0b440'));
  for (let k = 0; k < 130; k++) { const d = rr(40, 260), l = rr(-190, 190); g.box(1.1, 0.8, 1.1, X(d) + Math.cos(h) * l, 0.6, Z(d) - Math.sin(h) * l, ['#ffb65c', '#ff8a4c', '#ffd98a'][k % 3]); }
  root.add(new THREE.Mesh(b.geometry(), vmat), new THREE.Mesh(g.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  return atmosphere(root, { low: '#ffb27a', mid: '#e5819a', high: '#54539e', glow: '#ff9a4c', stars: 0.2, sunDir: [-0.35, 0.16, 0.8], hemi: ['#ffd9d6', '#b98a78', 2.35], sun: ['#ffc48c', 2.3], light: [-0.4, 0.75, 0.35], fog: ['#eda58c', 120, 1500] });
}

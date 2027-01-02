// 名画回廊: 美術館 → 睡蓮(モネ) → 神奈川沖浪裏(北斎) → 星月夜(ゴッホ) → 叫び(ムンク) → コンポジション(モンドリアン) → 生命の樹(クリムト)
// 絵ごとに別の世界を同じ場所に重ねて作り、額縁の面で切り替える。額縁の中には、次の世界を同じ視点から描いて貼る
import * as THREE from '../lib/three.module.min.js';
import { track as T, START, OPEN } from './track.js';
import { Builder, vmat, reseed, rnd, rr, C, V, hash, noise, smooth, blob, banner, atmosphere } from './world.js';
import { at, yaw, basis, Strip, clear, glowMat } from './ribbon.js';
import { artSky, rawColors } from './art-sky.js';

// raw: 空の色 [地平線(霧), a, b, c, e]
export const WORKS = {
  hall: { name: '美術館', mode: 0, raw: ['#e8d8c0', '#e8d8c0', '#e8d8c0', '#e8d8c0', '#e8d8c0'], fog: [90, 700], hemi: ['#fff2e0', '#a87f68', 2.4], sun: ['#ffe9c8', 1.2] },
  monet: { name: '睡蓮', by: 'クロード・モネ', en: 'CLAUDE MONET', mode: 1, raw: ['#c4d8d8', '#cfdce0', '#8fb4d6', '#f0c8d0', '#a8c8a4'], fog: [70, 420], hemi: ['#eaf2ff', '#8fae90', 2.3], sun: ['#fff0d0', 2.2] },
  wave: { name: '神奈川沖浪裏', by: '葛飾北斎', en: 'KATSUSHIKA HOKUSAI', mode: 2, raw: ['#d9cfb4', '#d3c7a8', '#eadfc2', '#f4ecd6', '#8c97a0'], fog: [120, 620], hemi: ['#fff6e2', '#a8b4b8', 2.6], sun: ['#fff2d8', 1.9] },
  gogh: { name: '星月夜', by: 'フィンセント・ファン・ゴッホ', en: 'VINCENT VAN GOGH', mode: 3, raw: ['#5f8fc0', '#17356f', '#3f78bd', '#a9cfe0', '#f6d14c'], fog: [60, 480], hemi: ['#a9c8ff', '#3c5a8a', 2.3], sun: ['#ffe9a0', 1.5] },
  munch: { name: '叫び', by: 'エドヴァルド・ムンク', en: 'EDVARD MUNCH', mode: 4, raw: ['#e9a24c', '#c8371e', '#ea6a26', '#f5b13c', '#3d5a80'], fog: [90, 560], hemi: ['#ffd0a0', '#54507a', 2.3], sun: ['#ffb070', 2.2] },
  mondrian: { name: 'コンポジション', by: 'ピート・モンドリアン', en: 'PIET MONDRIAN', mode: 5, raw: ['#f1efe7', '#f6f4ee', '#d9291c', '#f3cc1e', '#1d4fa3'], fog: [110, 520], hemi: ['#ffffff', '#d8d8dc', 2.7], sun: ['#ffffff', 1.6] },
  klimt: { name: '生命の樹', by: 'グスタフ・クリムト', en: 'GUSTAV KLIMT', mode: 6, raw: ['#e2b95a', '#cf9f3c', '#e6c066', '#f7e3a0', '#6b4420'], fog: [80, 480], hemi: ['#fff0c8', '#a8803c', 2.5], sun: ['#ffe6a8', 2] },
};
const cs = a => a.map(C), pick = (a, i, s) => a[(hash(i, s) * a.length) | 0], M4 = () => new THREE.Matrix4(), add = (g, b, mat = vmat, cast = true) => { if (!b.p.length) return; const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = cast && mat === vmat; m.receiveShadow = mat === vmat; g.add(m); return m; };
const beam = (b, a, c, w, col, d = w) => { const v = V().subVectors(c, a), l = v.length(); b.geo(new THREE.BoxGeometry(w, d, l + w * 0.3), M4().compose(V().addVectors(a, c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), v.normalize()), V(1, 1, 1)), col); };

/** 地面。道の高さに沿わせ、離れるほど o.shape で変化をつける。高さを返す関数を返す */
function land(g, [a, b], o) {
  const c = o.cell || 7, sp = o.span || 250, a0 = Math.max(0, a - 20), b0 = Math.min(T.n - 1, b + 70); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = a0; i <= b0; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
  x0 -= sp; z0 -= sp; const nx = Math.ceil((x1 + sp - x0) / c), nz = Math.ceil((z1 + sp - z0) / c), Y = new Float32Array((nx + 1) * (nz + 1)), D = new Float32Array(Y.length);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * c, z = z0 + j * c; let bd = 1e12, bi = a0, sw = 0, sh = 0; for (let q = a0; q <= b0; q += 2) { const d = (T.x[q] - x) ** 2 + (T.z[q] - z) ** 2, w = 1 / (d * d + 1e4); if (d < bd) { bd = d; bi = q; } sw += w; sh += w * T.y[q]; }
    const d = Math.sqrt(bd), y = T.y[bi] + (sh / sw - T.y[bi]) * smooth(25, 130, d); D[j * (nx + 1) + i] = d; Y[j * (nx + 1) + i] = o.shape(x, z, d, y);
  }
  const chunk = {}, P = (i, j) => V(x0 + i * c, Y[j * (nx + 1) + i], z0 + j * c);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const d = D[j * (nx + 1) + i]; if (d > sp) continue; const bb = chunk[(i >> 5) + ',' + (j >> 5)] ??= new Builder(), p = P(i, j), q = P(i, j + 1), r = P(i + 1, j + 1), s = P(i + 1, j), k1 = o.col(i, j, d, (p.y + q.y + r.y) / 3 - T.y[a], 0, p), k2 = o.col(i, j, d, (p.y + s.y + r.y) / 3 - T.y[a], 1, p); bb.tri(p, q, r, k1); bb.tri(p, r, s, k2); if (o.line) o.line(bb, i, j, P, c); }
  for (const k in chunk) add(g, chunk[k], vmat, false);
  return (x, z) => { const u = Math.max(0, Math.min(nx - 1.001, (x - x0) / c)), v = Math.max(0, Math.min(nz - 1.001, (z - z0) / c)), i = u | 0, j = v | 0, f = u - i, k = v - j, h = (p, q) => Y[q * (nx + 1) + p]; return f > k ? h(i, j) + (h(i + 1, j) - h(i, j)) * f + (h(i + 1, j + 1) - h(i + 1, j)) * k : h(i, j) + (h(i, j + 1) - h(i, j)) * k + (h(i + 1, j + 1) - h(i, j + 1)) * f; };
}
const dip = (d, y, h) => y - 2.4 + (h + 2.4) * smooth(15, 46, d);
/** 筆のタッチ。地面に沿わせた細長い板を並べる */
function strokes(g, gy, [a, b], o) {
  const L = [], q = new THREE.Quaternion(), u = V(0, 0, 1), cols = cs(o.cols); for (let k = 0; k < o.n; k++) {
    const i = a + rnd() * (b - a + 12), s = rnd() < 0.5 ? -1 : 1, lat = s * (o.from + rnd() ** (o.pow || 1.8) * (o.to || 70)), p = at(i, lat, 0); if (!clear(p.x, p.z, 6.5)) continue;
    const an = yaw(i) + (o.turn?.(p.x, p.z, lat) || 0), l = rr(...o.len), dx = Math.sin(an) * l / 2, dz = Math.cos(an) * l / 2, y0 = gy(p.x - dx, p.z - dz), y1 = gy(p.x + dx, p.z + dz); q.setFromUnitVectors(u, V(dx * 2, y1 - y0, dz * 2).normalize()); L.push([M4().compose(V(p.x, (y0 + y1) / 2 + (o.up || 0.12), p.z), q, V(o.wid * rr(0.7, 1.4), o.thick || 0.2, l)), cols[(rnd() * cols.length) | 0]]); }
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), L.length); L.forEach(([x, c], i) => { m.setMatrixAt(i, x); m.setColorAt(i, c); }); m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
}
/** 道と路肩。k = 絵ごとの色 */
function road(g, [a, b], k) {
  const st = new Strip(g), R = cs(k.road), S = cs(k.side), jumps = new Set(T.jumps.map(j => j[0] / 2)), post = k.post && C(k.post);
  for (let i = a; i < b; i++) {
    const j = i + 1, w = T.half[i], e = w + T.edge[i], n = k.lanes || 2, r = (bb, a1, y1, a2, y2, c, q0 = i, q1 = j) => st.r(bb, q0, q1, a1, y1, a2, y2, c);
    for (let q = 0; q < n; q++) r(st.road, -w + q * 2 * w / n, 0, -w + (q + 1) * 2 * w / n, 0, pick(R, k.long ? (i >> k.long) + q * 13 : i >> 1, q)); k.mark?.(st, i, w, r);
    if (jumps.has(i)) { st.r(st.lit, i + 0.98, i + 1, -e, 0, e, 0, C('#fff6e0')); const p = [-e, e].map(l => at(i + 1, l, 0)); st.lit.quad(p[0], p[1], p[1].clone().add(V(0, 0.75, 0)), p[0].clone().add(V(0, 0.75, 0)), C(k.lip || '#6b5a50')); for (let q = 0; q < 6; q++) r(st.mark, -w + q * w / 3, 0.02, -w + (q + 1) * w / 3, 0.02, C(q % 2 ? '#fff6e0' : '#c8402c'), i, i + 0.5); }
    for (const s of [-1, 1]) {
      const type = (s > 0 ? T.right : T.left)[i]; r(st.road, s * w, 0, s * e, 0, pick(S, i >> 1, s + 3)); if (k.line) r(st.mark, s * (w - 0.18), 0.02, s * w, 0.02, C(k.line));
      if (k.deck) { r(st.lit, s * e, 0, s * e, -0.9, C(k.deck)); if (s > 0) r(st.lit, -e, -0.9, e, -0.9, C(k.deck)); } else { r(st.road, s * e, 0, s * (w + OPEN), -0.53, pick(S, i >> 1, s + 5)); r(st.road, s * (w + OPEN), -0.53, s * (w + OPEN + 7), -3.6, pick(S, i >> 1, s + 7)); }
      if (type === 'r') { for (const y of k.rails || [0.55, 1.05]) r(st.lit, s * e, y, s * e, y + (k.bar || 0.16), post); if (i % (k.step || 2) === 0) st.lit.box(0.16, k.rails ? Math.max(...k.rails) + 0.9 : 1.7, 0.16, 0, 0.4, 0, k.post, basis(i, s * (e + 0.08), 0)); }
      if (type === 'c') { r(st.lit, s * e, 0, s * e, 0.4, C(k.curb)); r(st.lit, s * e, 0.4, s * (e + 0.5), 0.4, C(k.curb)); r(st.lit, s * (e + 0.5), 0.4, s * (e + 0.5), -1.5, C(k.curb)); }
      if (Math.abs(T.k[i]) > 0.011 && i % 5 === 0 && Math.sign(T.k[i]) === -s) { const m = basis(i, s * (e + 1), 0), t = -s; st.lit.box(1.5, 1.1, 0.1, 0, 1.75, 0, k.sign?.[0] || '#f2c33a', m); for (const v of [-1, 1]) st.lit.geo(new THREE.BoxGeometry(0.75, 0.2, 0.06), m.clone().multiply(M4().makeRotationZ(v * t * 0.75).setPosition(0, 1.75 + v * 0.22, -0.08)), C(k.sign?.[1] || '#2a2530')); st.lit.box(0.12, 1.8, 0.12, 0, 0.5, 0, '#4a3a34', m); }
    }
    if ((i - a) % 90 === 89) st.close();
  }
  st.close();
}

// ---------------------------------------------------------------- 額縁
function label(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const FW = 10.4, FH = 12;      // 額縁の内側の半幅と高さ
function frameAt(g, p, work, canvasMat) {
  const G = new THREE.Group(), b = new Builder(), gold = ['#d9a83a', '#b9842a', '#f0cc66', '#8d5f1e'];
  const ring = (o, w, z, d, col) => { for (const s of [-1, 1]) b.box(w, FH + 1 + o * 2 + w * 2, d, s * (FW + o + w / 2), FH / 2 - 0.5, z, col); b.box((FW + o) * 2 + w * 2, w, d, 0, FH + o + w / 2, z, col); b.box((FW + o) * 2 + w * 2, w, d, 0, -1 - o - w / 2, z, col); };
  ring(0, 0.35, 0, 0.9, gold[2]); ring(0.35, 0.9, 0, 0.6, gold[0]); ring(1.25, 0.4, -0.15, 1.2, gold[1]); ring(1.65, 0.7, 0, 0.9, gold[0]); ring(2.35, 0.25, -0.1, 1.3, gold[2]);
  for (let k = 0; k < 22; k++) for (const s of [-1, 1]) { const x = (k / 21 - 0.5) * 2 * (FW + 1.4); if (s > 0) b.box(0.42, 0.42, 0.4, x, FH + 0.8, -0.45, gold[k % 2 ? 2 : 3]); if (k < 13) b.box(0.42, 0.42, 0.4, s * (FW + 0.8), k * 1.02, -0.45, gold[k % 2 ? 2 : 3]); }
  for (const x of [-1, 1]) for (const y of [FH + 1.3, -1.6]) { blob(b, 1.35, x * (FW + 1.3), y, -0.3, gold, 0.9); blob(b, 0.8, x * (FW + 2.4), y + 0.9, -0.4, gold, 0.8); blob(b, 0.8, x * (FW + 0.1), y + 0.9, -0.4, gold, 0.8); } blob(b, 1.5, 0, FH + 2.6, -0.2, gold, 0.7);
  add(G, b); const t = label(1024, 160, (x, w, h) => { x.fillStyle = '#2a1d14'; x.fillRect(0, 0, w, h); x.strokeStyle = '#e8c25a'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); x.fillStyle = '#ffe9b0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 74px "Dela Gothic One","Hiragino Sans","Noto Sans CJK JP",sans-serif'; x.fillText(work.name, w / 2, 64); x.font = '700 32px "Hiragino Sans","Noto Sans CJK JP",sans-serif'; x.fillText(work.en, w / 2, 126); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.41), new THREE.MeshBasicMaterial({ map: t, fog: false })); sign.position.set(0, FH + 1.35, -0.85); sign.rotation.y = Math.PI; G.add(sign);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(FW * 2, FH + 1), canvasMat); pic.position.y = FH / 2 - 0.5; G.add(pic); const o = at(p, 0, 0); G.position.copy(o); G.rotation.y = T.h[p]; g.add(G);
  const n = V(Math.sin(T.h[p]), 0, Math.cos(T.h[p])); return { p, pic, o, n, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, o.clone().addScaledVector(n, -0.05)) };
}

// ---------------------------------------------------------------- それぞれの世界
const DO = {
  hall(g, R) {
    road(g, R, { road: ['#c98d55', '#b87a45', '#d79c62', '#c1834c'], lanes: 8, side: ['#8a5a38', '#7d5032'], line: '#f0dca8', long: 1 }); const st = new Strip(g), wall = cs(['#8e2f35', '#862b32']), E = i => T.half[i] + T.edge[i], H = 9.5;
    for (let i = R[0]; i < R[1]; i++) for (const s of [-1, 1]) { const e = E(i); st.r(st.road, i, i + 1, s * e, 0, s * e, 1.3, C('#5a3626')); st.r(st.lit, i, i + 1, s * (e - 0.08), 1.3, s * (e - 0.08), 1.5, C('#e0b04a')); st.r(st.road, i, i + 1, s * e, 1.5, s * e, H - 1, wall[(i >> 2) % 2]); st.r(st.lit, i, i + 1, s * (e - 0.35), H - 1, s * (e - 0.35), H, C('#efe2c4')); st.r(st.road, i, i + 1, s * e, H, s * 3.4, H + 2.6, C('#e6d6b8')); st.r(st.glow, i, i + 1, s * 3.4, H + 2.6, 0, H + 3.3, C(i % 3 ? '#86b0c4' : '#c9b48a')); if (i % 14 === 0) { st.lit.box(0.9, H, 0.9, 0, H / 2, 0, '#efe2c4', basis(i, s * (e + 0.1), 0)); st.lit.box(1.3, 0.8, 1.2, 0, H - 1.2, 0, '#e0b04a', basis(i, s * (e + 0.1), 0)); } }
    st.close(); const b = new Builder(), I = [...'012345'].map((_, k) => label(320, 240, (x, w, h) => mini(x, w, h, k)));
    for (let i = R[0] + 7, n = 0; i < R[1] - 3; i += 14, n++) for (const s of [-1, 1]) { const k = (n * 2 + (s > 0 ? 1 : 0)) % 6, y0 = 4.6, m = basis(i, s * (E(i) - 0.12), 0, s * Math.PI / 2); b.box(6.1, 4.7, 0.2, 0, y0, 0, '#b9842a', m); b.box(5.6, 4.2, 0.3, 0, y0, 0, '#e8c25a', m); const p = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 3.7), new THREE.MeshBasicMaterial({ map: I[k] })); p.applyMatrix4(m.clone().multiply(M4().makeTranslation(0, y0, 0.18))); g.add(p); }
    const m = basis(R[0] + 1, 0, 0); b.box(18, 14, 0.4, 0, 5, 0, '#862b32', m); add(g, b); banner(g, START + 6, T.course.start, '#5a2430', '#c9963c', 0.6);
  },
  monet(g, R) {
    road(g, R, { road: ['#cdbfae', '#c4b4ae', '#d8cab4', '#bfb6b8'], lanes: 6, side: ['#7fa866', '#8fb670', '#6f9c68', '#9abf80'], post: '#4f9a78', rails: [0.5, 0.95, 1.4], bar: 0.12, step: 3, line: '#efe6d8', sign: ['#f3dfe6', '#4f7a68'], long: 0 });
    const ponds = [], G1 = cs(['#7fae6a', '#6d9f68', '#93bd7a', '#86a98c', '#a5c48a']), gy = land(g, R, { shape: (x, z, d, y) => dip(d, y, -0.5 + noise(x / 60, z / 60) * 5 + smooth(70, 220, d) * 22), col: (i, j) => pick(G1, i, j) });
    const b = new Builder(), w = new Builder(), wc = ['#7fa8c8', '#8fb8cc', '#9ab0d8', '#86b8b0', '#b8a8d4'];
    for (let i = R[0] + 8, n = 0; i < R[1] + 30; i += 9, n++) { const s = n % 2 ? 1 : -1, r = rr(9, 14), p = at(i, s * (14 + r + rnd() * 6), 0); if (!clear(p.x, p.z, r + 4) || ponds.some(q => q.distanceTo(p) < r + 12)) continue; const y = Math.max(gy(p.x, p.z), T.y[Math.min(i, T.n - 1)] - 2.2) + 0.7; p.y = y; ponds.push(p);
      b.geo(new THREE.CylinderGeometry(r + 0.7, r + 2.5, 6, 11), M4().makeTranslation(p.x, y - 3.1, p.z), C('#6f9a62')); for (let k = 0; k < 11; k++) { const a = k * 0.571, c = a + 0.571; for (let q = 0; q < 3; q++) { const r0 = r * q / 3, r1 = r * (q + 1) / 3, P = (t, l) => V(p.x + Math.cos(t) * l, y, p.z + Math.sin(t) * l); w.quad(P(a, r0), P(a, r1), P(c, r1), P(c, r0), C(wc[(rnd() * 5) | 0])); } }
      for (let k = 0; k < 16; k++) { const a = rnd() * 6.28, l = r * Math.sqrt(rnd()) * 0.88, x = p.x + Math.cos(a) * l, z = p.z + Math.sin(a) * l, R2 = rr(0.6, 1.3); b.geo(new THREE.CylinderGeometry(R2, R2, 0.08, 8), M4().makeTranslation(x, y + 0.07, z), C(['#5f9a5a', '#78ae62', '#4f8a62'][k % 3])); if (k % 2) blob(b, 0.42, x, y + 0.32, z, ['#fbe3ec', '#f3a8c4', '#fff6e8'], 0.7, 0); }
      for (let k = 0; k < 9; k++) { const a = rnd() * 6.28; b.box(0.12, 1.6, 0.12, p.x + Math.cos(a) * (r + 1), y + 0.7, p.z + Math.sin(a) * (r + 1), '#5f9a5a'); b.box(0.3, 0.5, 0.3, p.x + Math.cos(a) * (r + 1), y + 1.6, p.z + Math.sin(a) * (r + 1), ['#7a6fd0', '#a58be0'][k % 2]); }
      if (n % 2) willow(b, p.x + Math.cos(n) * (r + 3), y - 0.6, p.z + Math.sin(n) * (r + 3)); }
    for (let k = 0; k < 90; k++) { const i = R[0] + rnd() * (R[1] - R[0] + 40), p = at(i, (rnd() < 0.5 ? -1 : 1) * rr(17, 110), 0); if (!clear(p.x, p.z, 7) || ponds.some(q => q.distanceTo(p) < 16)) continue; const y = gy(p.x, p.z); if (k % 5 === 0) willow(b, p.x, y - 0.3, p.z); else { const r = rr(2, 4); b.geo(new THREE.CylinderGeometry(0.3, 0.5, 4, 5), M4().makeTranslation(p.x, y + 1.6, p.z), C('#7a6a78')); blob(b, r, p.x, y + 3.5 + r * 0.6, p.z, ['#6f9f72', '#8fb87a', '#a8bfa0', '#7fa8a8'], 1.1); } }
    for (const q of [0.3, 0.62]) archBridge(b, Math.round(R[0] + (R[1] - R[0]) * q), '#4f9a78', '#7cc0a0');
    add(g, b); add(g, w, vmat, false); strokes(g, gy, R, { n: 3600, from: 8, to: 60, len: [0.7, 1.8], wid: 0.7, thick: 0.25, cols: ['#a8cc8a', '#f0b8cc', '#fff0d8', '#8fb8d8', '#6f9f62', '#c8a8dc', '#dfe89a'], turn: () => rnd() * 3 });
  },
  wave(g, R) {
    road(g, R, { road: ['#d8b780', '#cba870', '#e2c48e', '#c49f68'], lanes: 5, side: ['#b08a58', '#a37e50'], deck: '#8a6640', post: '#8a6640', rails: [0.45, 0.95], bar: 0.2, step: 3, sign: ['#f4ecd6', '#1f3d6b'], long: 2, mark: (st, i, w, r) => { if (i % 3 === 0) st.r(st.mark, i, i + 0.07, -w, 0.02, w, 0.02, C('#8a6640')); } });
    const B = cs(['#1f3d6b', '#2b5288', '#3f6d9e', '#7fa3b8']), W = C('#f4efdf'), gy = land(g, R, { cell: 6, shape: (x, z, d, y) => y - 1.9 + smooth(9, 30, d) * (Math.sin(x / 13 + z / 21) * 1.6 + Math.sin(z / 9 - x / 26) * 1.1) * (1 + d / 90) + smooth(40, 130, d) * -4, col: (i, j, d, h, k, p) => { const v = Math.sin(p.x / 13 + p.z / 21) + Math.sin(p.z / 9 - p.x / 26) * 0.7; return v > 1.25 ? W : v > 0.7 ? B[3] : B[v > 0 ? 2 : v > -0.9 ? 1 : 0]; } });
    const b = new Builder(); let k = 0; for (let i = R[0] + 14; i < R[1] - 4; i += 24, k++) bigWave(b, i, k % 2 ? 1 : -1, 11 + hash(k, 3) * 5, 13);
    for (let q = 0; q < 12; q++) { const i = R[0] + 8 + q * 25, s = q % 2 ? -1 : 1, p = at(i, s * rr(38, 80), 0); if (clear(p.x, p.z, 16)) bigWave(b, i, s, rr(13, 20), 14, Math.abs(rr(30, 60))); }
    for (let q = 0; q < 7; q++) { const p = at(R[0] + 20 + q * 42, (q % 2 ? 1 : -1) * rr(17, 24), 0); if (clear(p.x, p.z, 9)) boat(b, p.x, gy(p.x, p.z) + 0.6, p.z, yaw(R[0] + 20 + q * 42) + rr(-0.5, 0.5)); }
    add(g, b); fuji(g, R);
  },
  gogh(g, R) {
    road(g, R, { road: ['#5b78a8', '#4c6a9c', '#6b88b4', '#53709e'], lanes: 6, side: ['#2f5a62', '#3c6a5c', '#26506a', '#4a7858'], post: '#d8a838', rails: [0.5, 1], bar: 0.14, step: 3, line: '#f3d468', sign: ['#f6d14c', '#1b2f5c'], lip: '#1b2f5c', mark: (st, i, w) => { for (let q = 0; q < 5; q++) { const l = (hash(i, q) - 0.5) * 2 * (w - 0.6), a = i + hash(q, i) * 0.5; st.r(st.mark, a, a + 0.55, l, 0.018, l + 0.16, 0.018, C(['#8fb4d8', '#c9dcd8', '#f0d068', '#2f4f8a'][(hash(i + q, 4) * 4) | 0])); } } });
    const G1 = cs(['#23486a', '#2c5a6a', '#2f6458', '#1d3c64', '#3c7464']), Y1 = cs(['#c89a34', '#d8b04a', '#a88a3a']), gy = land(g, R, { shape: (x, z, d, y) => dip(d, y, noise(x / 40, z / 40) * 5 + smooth(60, 230, d) * (26 + 26 * noise(x / 75 + 5, z / 75))), col: (i, j, d, h, k, p) => noise(p.x / 34, p.z / 34) > 0.62 && d < 120 ? pick(Y1, i, j) : G1[Math.floor(Math.abs(d / 11 + noise(p.x / 30, p.z / 30) * 4)) % 5] });
    const b = new Builder(), l = new Builder();
    for (let i = R[0] + 6; i < R[1] + 40; i += 5) { const s = rnd() < 0.5 ? -1 : 1, p = at(i, s * rr(13, 40), 0); if (clear(p.x, p.z, 4)) cypress(b, p.x, gy(p.x, p.z), p.z, rr(8, 17)); }
    const mid = Math.round(R[0] + (R[1] - R[0]) * 0.52); for (let i = mid - 45; i < mid + 60; i += 5) for (const s of [-1, 1]) { const p = at(i, s * rr(16, 48), 0); if (clear(p.x, p.z, 7) && rnd() < 0.8) house(b, l, p.x, gy(p.x, p.z), p.z, T.h[Math.min(i, T.n - 1)] + s * 1.57 + rr(-0.3, 0.3), rr(0.9, 1.4)); }
    for (const [di, s] of [[14, 1], [-30, -1]]) { const p = at(mid + di, s * 30, 0); if (clear(p.x, p.z, 8)) church(b, l, p.x, gy(p.x, p.z), p.z, T.h[mid]); }
    for (let i = R[0] + 5; i < R[1]; i += 9) for (const s of [-1, 1]) { const m = basis(i, s * (T.half[i] + OPEN + 0.7), 0); b.box(0.14, 3.2, 0.14, 0, 0.8, 0, '#1b2f5c', m); l.box(0.5, 0.6, 0.5, 0, 2.6, 0, '#ffdf6a', m); }
    add(g, b); add(g, l, glowMat); strokes(g, gy, R, { n: 5200, from: 8, to: 75, len: [1.8, 4.5], wid: 0.32, cols: ['#5f98c8', '#8fc0d0', '#d8b84a', '#3c8068', '#16305c', '#a8c86a', '#2f5f9c'], turn: (x, z) => Math.sin(x / 17) * 1.1 + Math.cos(z / 14) * 1.1 });
  },
  munch(g, R) {
    road(g, R, { road: ['#a8593a', '#8f4a36', '#bf7044', '#7d4238', '#c98450'], lanes: 9, side: ['#6b3a34', '#7a4238'], deck: '#4a2a30', post: '#6b3430', rails: [0.4, 0.85, 1.3], bar: 0.2, step: 3, long: 2, sign: ['#f5b13c', '#3a2030'], lip: '#3a2030' });
    const F = cs(['#1f3a5c', '#2b4d70', '#17304c', '#3d6480', '#54707c', '#d8883c']), gy = land(g, R, { shape: (x, z, d, y) => y - 17 + smooth(60, 230, d) * (24 + 40 * noise(x / 90, z / 90 + 3)), col: (i, j, d, h, k, p) => F[Math.floor(Math.abs(d / 9 + noise(p.x / 45, p.z / 45) * 7)) % 6] });
    const b = new Builder(); for (let i = R[0] + 4; i < R[1]; i += 12) for (const s of [-1, 1]) { const p = at(i, s * T.half[i] * 0.8, -0.8), y = gy(p.x, p.z) - 1; b.box(0.8, p.y - y, 0.8, p.x, (p.y + y) / 2, p.z, '#4a2a30'); }
    const L = R[1] - R[0], stand = (i, lat, k, f) => { const p = at(i, lat, 0); f(b, p.x, p.y, p.z, T.h[i] + (k || 0)); };
    for (const [q, s] of [[0.16, 1], [0.6, -1], [0.88, 1]]) { const i = Math.round(R[0] + L * q), e = T.half[i] + T.edge[i]; b.box(3, 0.8, 3.4, 0, -0.42, 0, '#6b3a34', basis(i, s * (e + 1.5), 0)); stand(i, s * (e + 1.3), Math.PI - s * 0.3, (...a) => screamer(...a, 1.5)); }
    for (const [q, s] of [[0.27, -1], [0.285, -1]]) { const i = Math.round(R[0] + L * q), e = T.half[i] + T.edge[i]; b.box(3, 0.8, 3.4, 0, -0.42, 0, '#6b3a34', basis(i, s * (e + 1.5), 0)); stand(i, s * (e + 1.3), 0, walker); }
    let c = R[0]; while (Math.abs(T.k[c]) < 0.004 && c < R[1]) c++; const p = at(c, 0, 0), h = T.h[c - 6], P = V(p.x + Math.sin(h) * 95, p.y - 26, p.z + Math.cos(h) * 95); screamer(b, P.x, P.y, P.z, h + Math.PI, 19);      // 長い直線の正面に立つ巨人
    for (let q = 0; q < 6; q++) { const p = at(R[0] + 20 + q * 45, (q % 2 ? 1 : -1) * rr(45, 80), 0), y = gy(p.x, p.z), m = M4().makeRotationY(q).setPosition(p.x, y + 0.6, p.z); b.box(1.6, 1, 6, 0, 0, 0, '#2a2030', m); b.box(0.16, 7, 0.16, 0, 3.5, 0, '#2a2030', m); b.box(0.1, 4.6, 2.8, 0, 4, 1.1, '#f0c070', m); }
    add(g, b); strokes(g, gy, R, { n: 2600, from: 10, to: 110, pow: 1.1, len: [6, 15], wid: 0.7, thick: 0.25, up: 0.2, cols: ['#e8954a', '#7a9aa0', '#142840', '#3f6a8a', '#c8542e'], turn: (x, z) => Math.sin(x / 40) * 0.5 + Math.cos(z / 33) * 0.4 });
  },
  mondrian(g, R) {
    const K = '#17161a', P3 = ['#d9291c', '#f3cc1e', '#1d4fa3']; road(g, R, { road: ['#f4f2ea', '#f4f2ea', '#eceae2'], lanes: 3, side: ['#e2e0d8'], curb: K, line: K, sign: ['#f3cc1e', K], lip: K, long: 3, mark: (st, i, w) => { if (i % 9 === 0) st.r(st.mark, i, i + 0.22, -w, 0.018, w, 0.018, C(K)); const c = (i / 9) | 0, q = hash(c, 8); if (i % 9 && q > 0.45) { const l = Math.floor(hash(c, 2) * 3); st.r(st.mark, i, i + 1, -w + l * 2 * w / 3 + 0.25, 0.017, -w + (l + 1) * 2 * w / 3 - 0.25, 0.017, C(P3[(hash(c, 5) * 3) | 0])); } for (const s of [-1, 1]) st.r(st.mark, i, i + 1, s * w / 3 - 0.07, 0.02, s * w / 3 + 0.07, 0.02, C(K)); } });
    const wh = C('#f1efe7'), gy = land(g, R, { cell: 9, shape: (x, z, d, y) => dip(d, y, -1), col: (i, j) => { const h = hash(i >> 1, j >> 1); return h > 0.94 ? C(P3[(hash(i >> 1, j) * 3) | 0]) : wh; }, line: (bb, i, j, P) => { const u = V(0, 0.12, 0), k = C(K); if (i % 4 === 0) { const a = P(i, j).add(u), b = P(i, j + 1).add(u); bb.quad(a, b, b.clone().add(V(0.9, 0, 0)), a.clone().add(V(0.9, 0, 0)), k); } if (j % 4 === 0) { const a = P(i, j).add(u), b = P(i + 1, j).add(u); bb.quad(a, b, b.clone().add(V(0, 0, 0.9)), a.clone().add(V(0, 0, 0.9)), k); } } });
    const b = new Builder(), used = []; for (let q = 0; q < 260; q++) { const i = Math.round(R[0] + rnd() * (R[1] - R[0] + 45)), s = rnd() < 0.5 ? -1 : 1, w = rr(7, 14), d = rr(7, 14), r = Math.hypot(w, d) / 2, p = at(i, s * (r + 9 + rnd() ** 2 * 75), 0); if (!clear(p.x, p.z, r + 1.2) || used.some(u => Math.hypot(u[0] - p.x, u[1] - p.z) < u[2] + r + 1)) continue; used.push([p.x, p.z, r]); tower(b, p.x, gy(p.x, p.z) - 3, p.z, Math.round(T.h[Math.min(i, T.n - 1)] / 1.5708 * 2) / 2 * 1.5708, w, rr(9, 32), d); }
    add(g, b);
  },
  klimt(g, R) {
    road(g, R, { road: ['#d9ab48', '#cf9c38', '#e6bf62', '#c08c30', '#efd080'], lanes: 8, side: ['#8a9a4a', '#a8a850', '#c8a848', '#7a8a48'], post: '#7a4a20', rails: [0.5, 1], line: '#7a4a20', sign: ['#fff0c0', '#6b3a20'], lip: '#6b3a20', mark: (st, i, w) => { const h = hash(i, 6), l = (hash(i, 7) - 0.5) * 2 * (w - 0.7); if (h > 0.5) st.r(st.mark, i + 0.1, i + 0.45, l, 0.018, l + 0.6, 0.018, C(['#2a2024', '#fff4d0', '#b8462e', '#3f7a6a'][(hash(i, 9) * 4) | 0])); } });
    const G1 = cs(['#b8963c', '#c8a848', '#9a9a48', '#d8b858', '#8a9048']), gy = land(g, R, { shape: (x, z, d, y) => dip(d, y, noise(x / 50, z / 50) * 4 + smooth(60, 220, d) * 26), col: (i, j) => pick(G1, i, j) });
    const b = new Builder(), sp = []; for (let i = R[0] + 8, n = 0; i < T.finish / 2 + 45; i += 6, n++) { const s = n % 2 ? 1 : -1, p = at(i, s * rr(14.5, 21), 0); if (!clear(p.x, p.z, 6)) continue; tree(b, p.x, gy(p.x, p.z) - 0.5, p.z, yaw(i), rr(0.8, 1.25), n); sp.push(p); }
    for (let i = R[0] + 4, n = 0; i < T.finish / 2 + 30; i += 6, n++) { const s = n % 2 ? -1 : 1, p = at(i, s * rr(12.5, 14.5), 0); if (clear(p.x, p.z, 2) && !sp.some(q => q.distanceTo(p) < 4)) robe(b, p.x, gy(p.x, p.z) - 0.4, p.z, yaw(i), rr(3.5, 7), n); }
    const e = at(T.n - 1, 0, 0), h = yaw(T.n - 2), X = V(e.x + Math.sin(h) * 40, e.y - 3, e.z + Math.cos(h) * 40); tree(b, X.x, X.y, X.z, h, 5, 1); add(g, b);
    banner(g, T.finish, T.course.goal, '#6b3a20', '#c9963c', 0.7); strokes(g, gy, R, { n: 3600, from: 8, to: 55, len: [0.4, 0.9], wid: 0.6, thick: 0.4, up: 0.25, cols: ['#d8402f', '#f3c8d8', '#7a5fc0', '#fff4d0', '#3f7a9a', '#f08a3c', '#5f8a3c', '#fff4d0'], turn: () => rnd() * 3 });
  },
};
// ---- 部品
function willow(b, x, y, z) { const H = rr(6, 9); b.geo(new THREE.CylinderGeometry(0.35, 0.7, H, 6), M4().makeTranslation(x, y + H / 2, z), C('#7a6a5c')); blob(b, 3, x, y + H, z, ['#8fb86a', '#a5c878'], 0.6); for (let k = 0; k < 16; k++) { const a = k * 0.393 + rnd() * 0.2, r = rr(2, 4), l = rr(3, H - 1.2); b.box(0.5, l, 0.18, x + Math.cos(a) * r, y + H + 0.4 - l / 2, z + Math.sin(a) * r, ['#8fb86a', '#a5c878', '#76a060', '#bcd48a'][k % 4]); } }
/** 道をまたぐ太鼓橋 */
function archBridge(b, i, c1, c2) { const w = 15, q = t => { const x = (t - 0.5) * 2 * w, y = 6.4 + 3 * (1 - (2 * t - 1) ** 2) - Math.abs(2 * t - 1) ** 6 * 5; return [x, y]; }; const m = basis(i, 0, 0), P = (t, z, up) => { const [x, y] = q(t); return V(x, y + up, z).applyMatrix4(m); };
  for (let k = 0; k < 18; k++) { const a = k / 18, c = (k + 1) / 18; for (const z of [-1.4, 1.4]) { beam(b, P(a, z, 0), P(c, z, 0), 0.4, C(c1)); beam(b, P(a, z, 1.3), P(c, z, 1.3), 0.22, C(c2)); beam(b, P(a, z, 0.7), P(c, z, 0.7), 0.12, C(c2)); beam(b, P(a, z, 0), P(a, z, 1.5), 0.2, C(c1)); } b.quad(P(a, -1.4, 0.1), P(c, -1.4, 0.1), P(c, 1.4, 0.1), P(a, 1.4, 0.1), C(c2)); if (k > 1 && k < 16) blob(b, 0.8, ...P(a, 1.6, 0.4 + (k % 3) * 0.3).toArray(), ['#b8a0e0', '#d0bcf0', '#8fb87a'], 0.8, 0); } }
/** 大波。外側から立ち上がり、道の上へ爪を伸ばす。off を渡すと沖の波 */
function bigWave(b, i, s, H, L, off = 0) {
  const P = [[2.3, -0.12], [1.75, 0.18], [1.35, 0.52], [1, 0.84], [0.62, 1.02], [0.22, 1.05], [-0.08, 0.93], [-0.2, 0.78], [-0.02, 0.84], [0.26, 0.8], [0.5, 0.6], [0.6, 0.34], [0.55, 0.1], [0.42, -0.12]], B = ['#1f3d6b', '#2b5288', '#1a3460', '#e9e2cc', '#3f6d9e'], base = T.half[Math.min(i, T.n - 1)] + 5 + off, n = 14;
  const at2 = (j, k) => { const t = j / n, f = 0.25 + 0.75 * Math.sin(Math.PI * t) ** 0.7, h = H * f, lean = 1 + 0.12 * Math.sin(j * 1.7); return at(i + (t - 0.5) * L, s * (base + H * 0.3 + P[k][0] * h * (k > 4 && k < 9 ? 2 - lean : 1)), -1.6 + P[k][1] * h); };
  for (let j = 0; j < n; j++) for (let k = 0; k < P.length - 1; k++) { const top = k >= 4 && k <= 6; b.quad(at2(j, k), at2(j + 1, k), at2(j + 1, k + 1), at2(j, k + 1), C(top ? (j + k) % 3 ? '#f7f2e4' : '#cfd8d4' : k > 7 ? B[j % 5] : B[(j + (k >> 1)) % 5])); }
  for (let j = 1; j < n; j++) { const p = at2(j, 7), q = at2(j, 6), c = ['#f7f2e4', '#e9e4d4', '#cfd8d4']; blob(b, H * 0.055 * rr(0.8, 1.4), p.x, p.y, p.z, c, 0.9, 0); blob(b, H * 0.07, q.x, q.y + 0.2, q.z, c, 0.8, 0); const d = V().subVectors(p, at2(j, 5)).normalize(); for (let e = 0; e < 3; e++) { const a = p.clone().addScaledVector(d, H * 0.03).add(V(rr(-1, 1), 0, rr(-1, 1))), z = a.clone().addScaledVector(d, H * 0.07).add(V(rr(-0.6, 0.6), -H * 0.07, rr(-0.6, 0.6))); beam(b, a, z, 0.32, C(c[e])); }
    if (j % 2) for (let e = 0; e < 3; e++) blob(b, rr(0.12, 0.35), p.x + rr(-3, 3), p.y + rr(-3, 2), p.z + rr(-3, 3), c, 1, 0); }
}
function boat(b, x, y, z, ry) { const m = M4().makeRotationY(ry).setPosition(x, y, z), c = C('#d8b780'), d = C('#a87e4c'), w = [0.3, 1.1, 1.3, 1.2, 0.8, 0.2], h = [2.6, 1.2, 0.8, 0.8, 1.2, 2.4], P = (k, s, t) => V(s * w[k] * (t ? 1 : 0.6), t ? h[k] : h[k] - 1.3, (k - 2.5) * 2.4).applyMatrix4(m); for (let k = 0; k < 5; k++) { for (const s of [-1, 1]) b.quad(P(k, s, 0), P(k + 1, s, 0), P(k + 1, s, 1), P(k, s, 1), c); b.quad(P(k, -1, 0), P(k + 1, -1, 0), P(k + 1, 1, 0), P(k, 1, 0), d); } for (let k = 0; k < 7; k++) { const p = V(k % 2 ? 0.45 : -0.45, 1, (k - 3) * 1.1).applyMatrix4(m); blob(b, 0.42, p.x, p.y, p.z, ['#2b5288', '#1f3d6b'], 0.9, 0); blob(b, 0.24, p.x, p.y + 0.5, p.z, ['#f0d2b0'], 1, 0); } }
function fuji(g, R) { const i = R[0], p = at(R[1], 0, 0), q = at(i, 0, 0), d = V(p.x - q.x, 0, p.z - q.z).normalize(), X = q.addScaledVector(d, 1150), b = new Builder(), n = 18, r = [560, 330, 170, 92, 42], h = [-160, -20, 110, 205, 275], c = ['#5f7f9c', '#4a6d90', '#3f6088', '#fffdf6']; for (let k = 0; k < 4; k++) for (let a = 0; a < n; a++) { const F = (t, l) => { const z = l === 3 ? (t % 2 ? -26 : 16) : 0; return V(X.x + Math.cos(t / n * 6.283) * r[l], T.y[R[1]] + h[l] + z, X.z + Math.sin(t / n * 6.283) * r[l]); }; b.quad(F(a, k), F(a + 1, k), F(a + 1, k + 1), F(a, k + 1), C(k === 2 && a % 3 === 0 ? '#557a9c' : c[k])); } g.add(new THREE.Mesh(b.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }))); }
function cypress(b, x, y, z, H) { const c = ['#1c3a30', '#26503a', '#14283a', '#35603c'], n = 6; for (let q = 0; q < 3; q++) { const ox = Math.cos(q * 2.1) * H * 0.07, oz = Math.sin(q * 2.1) * H * 0.07, h = H * (1 - q * 0.22); for (let k = 0; k < n; k++) { const t = k / n, r = H * 0.13 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.16)) + 0.12; b.geo(new THREE.IcosahedronGeometry(1, 0), M4().makeRotationY(k + q).scale(V(r * 1.1, h / n * 1.25, r * 1.1)).setPosition(x + ox * (1 - t) + Math.sin(k * 1.4 + q) * 0.35, y + h * (t + 0.12), z + oz * (1 - t) + Math.cos(k * 1.7) * 0.35), C(c[(k + q) % 4])); } } }
function house(b, l, x, y, z, ry, s) { const m = M4().makeRotationY(ry).scale(V(s, s, s)).setPosition(x, y - 0.6, z), c = ['#5f7fa8', '#7a94b0', '#8a9a8a', '#4f6a94'][(rnd() * 4) | 0]; b.box(5, 4, 4, 0, 2, 0, c, m); const R = C(['#a8583c', '#2f4a78', '#7a4a4a'][(rnd() * 3) | 0]), P = (a, h, d) => V(a, h, d).applyMatrix4(m); for (const q of [-1, 1]) { b.quad(P(-2.8, 3.8, q * 2.4), P(2.8, 3.8, q * 2.4), P(2.8, 6, 0), P(-2.8, 6, 0), R); b.tri(P(q * 2.5, 4, -2), P(q * 2.5, 4, 2), P(q * 2.5, 5.9, 0), C(c)); l.box(0.9, 1.1, 0.1, q * 1.3, 2.2, 2.03, '#ffd95a', m); l.box(0.9, 1.1, 0.1, q * 1.3, 2.2, -2.03, '#ffd95a', m); l.box(0.1, 1.1, 0.9, q * 2.53, 2.2, 0, '#ffd95a', m); } }
function church(b, l, x, y, z, ry) { const m = M4().makeRotationY(ry).setPosition(x, y - 1, z), c = '#6f8cb4'; b.box(6, 6, 10, 0, 3, 5, c, m); const P = (a, h, d) => V(a, h, d).applyMatrix4(m), R = C('#2f4a78'); for (const q of [-1, 1]) b.quad(P(q * 3.4, 5.8, 0), P(q * 3.4, 5.8, 10.4), P(0, 9, 10.4), P(0, 9, 0), R); b.box(3.6, 12, 3.6, 0, 6, -1, c, m); b.geo(new THREE.ConeGeometry(2.7, 15, 4), M4().makeRotationY(Math.PI / 4).setPosition(0, 19.5, -1).premultiply(m), R); for (const h of [4, 9]) for (const q of [-1, 1]) { l.box(0.9, 1.6, 0.1, 0, h, -1 + q * 1.83, '#ffd95a', m); l.box(0.1, 1.6, 0.9, q * 1.83, h, -1, '#ffd95a', m); } }
/** 頬に手を当てて口を開けた人 */
function screamer(b, x, y, z, ry, s) {
  const m = M4().makeRotationY(ry).scale(V(s, s, s)).setPosition(x, y, z), E = (r, sx, sy, sz, px, py, pz, c, rz = 0) => b.geo(new THREE.IcosahedronGeometry(r, 1), M4().makeRotationZ(rz).scale(V(sx, sy, sz)).setPosition(px, py, pz).premultiply(m), C(c)), sk = '#e6cf9a', N = 8, w = [[0.42, 0], [0.34, 0.5], [0.26, 1], [0.3, 1.35], [0.12, 1.6]], P = (k, a) => V(Math.cos(a * 6.283 / N) * w[k][0] + Math.sin(k * 1.3) * 0.08, w[k][1], Math.sin(a * 6.283 / N) * w[k][0] * 0.7).applyMatrix4(m);
  for (let k = 0; k < 4; k++) for (let a = 0; a < N; a++) b.quad(P(k, a), P(k, a + 1), P(k + 1, a + 1), P(k + 1, a), C((a + k) % 2 ? '#1c1a28' : '#2c2a40'));
  E(0.25, 0.86, 1.35, 0.9, 0.05, 1.95, 0, sk); E(0.07, 0.8, 1.7, 0.5, 0.05, 1.78, 0.2, '#3a1c1c'); for (const q of [-1, 1]) { E(0.06, 1, 1, 0.5, 0.05 + q * 0.09, 2.02, 0.2, '#fff6dc'); E(0.03, 1, 1, 0.6, 0.05 + q * 0.09, 2.02, 0.235, '#2a1c1c'); E(0.075, 0.8, 1.9, 0.8, 0.05 + q * 0.21, 1.86, 0.12, sk, q * 0.15); const a = V(q * 0.3, 1.28, 0.05).applyMatrix4(m), c = V(q * 0.48, 1.42, 0.2).applyMatrix4(m), d = V(0.05 + q * 0.23, 1.74, 0.14).applyMatrix4(m); beam(b, a, c, 0.15 * s, C('#1c1a28')); beam(b, c, d, 0.11 * s, C('#2c2a40')); }
}
function walker(b, x, y, z, ry) { const m = M4().makeRotationY(ry).setPosition(x, y, z); b.geo(new THREE.CylinderGeometry(0.3, 0.45, 1.5, 7), M4().makeTranslation(0, 0.8, 0).premultiply(m), C('#1a1c30')); b.box(0.3, 0.34, 0.3, 0, 1.75, 0, '#d8b088', m); b.box(0.36, 0.36, 0.36, 0, 2.05, 0, '#141420', m); b.box(0.6, 0.06, 0.6, 0, 1.9, 0, '#141420', m); }
/** 黒い線で区切られた、白と三原色の塔 */
function tower(b, x, y, z, ry, w, h, d) {
  const m = M4().makeRotationY(ry).setPosition(x, y, z), K = '#17161a'; b.box(w, h, d, 0, h / 2, 0, K, m); const c = () => { const r = rnd(); return r > 0.88 ? '#d9291c' : r > 0.78 ? '#f3cc1e' : r > 0.68 ? '#1d4fa3' : r > 0.6 ? '#d8d6ce' : '#f6f4ee'; }, G = 0.42;
  const split = (u0, v0, u1, v1, n, f) => { const du = u1 - u0, dv = v1 - v0; if (n && (du > 5 || dv > 5)) { const t = rr(0.3, 0.7); if (du > dv) { split(u0, v0, u0 + du * t, v1, n - 1, f); split(u0 + du * t, v0, u1, v1, n - 1, f); } else { split(u0, v0, u1, v0 + dv * t, n - 1, f); split(u0, v0 + dv * t, u1, v1, n - 1, f); } } else f((u0 + u1) / 2, (v0 + v1) / 2, du - G, dv - G, c()); };
  for (const s of [-1, 1]) { split(-w / 2, 0, w / 2, h, 4, (u, v, a, e, k) => b.box(a, e, 0.16, u, v, s * d / 2, k, m)); split(-d / 2, 0, d / 2, h, 4, (u, v, a, e, k) => b.box(0.16, e, a, s * w / 2, v, u, k, m)); } b.box(w - G, 0.16, d - G, 0, h, 0, c(), m);
}
/** 渦を巻く枝の木 */
function tree(b, x, y, z, ry, s, n) {
  const m = M4().makeRotationY(ry).scale(V(s, s, s)).setPosition(x, y, z), D = C('#6b4420'), L = C('#8a5a28'), P = (u, v, w = 0) => V(u, v, w).applyMatrix4(m);
  const curl = (x0, y0, x1, y1, r, dir, w) => { beam(b, P(x0, y0), P(x1, y1), w * s, D); const N = 26, a0 = Math.atan2(y0 - y1, x0 - x1) + dir * 1.57, cx = x1 - Math.cos(a0) * r, cy = y1 - Math.sin(a0) * r; let p = P(x1, y1); for (let k = 1; k <= N; k++) { const t = k / N, a = a0 - dir * t * 13, q = r * (1 - t * 0.9), e = P(cx + Math.cos(a) * q, cy + Math.sin(a) * q); beam(b, p, e, w * (1 - t * 0.6) * s, k % 2 ? D : L); p = e; } };
  for (let k = 0; k < 6; k++) { const t = k / 6; b.geo(new THREE.CylinderGeometry(0.34 - t * 0.12, 0.4 - t * 0.1, 1.05, 7), M4().makeTranslation(Math.sin(k * 1.2) * 0.12, 0.5 + k, 0).premultiply(m), C(['#7a4a20', '#8a5a28', '#c89a40'][k % 3])); if (k > 1) b.box(0.42, 0.26, 0.5, 0, 0.6 + k, -0.1, ['#fff4d0', '#2a2024', '#e6c066'][k % 3], m); }
  curl(0, 5.4, 2.4, 6.6, 1.25, 1, 0.3); curl(0, 5.6, -2.5, 7, 1.3, -1, 0.3); curl(0, 5.6, 0.6, 8.6, 1.15, n % 2 ? 1 : -1, 0.28); curl(0, 4.2, 2.6, 4.2, 0.8, -1, 0.22); curl(0, 4, -2.5, 3.9, 0.85, 1, 0.22); curl(1.2, 6.1, 3.4, 8.6, 0.8, 1, 0.2); curl(-1.2, 6.3, -3.3, 9, 0.8, -1, 0.2);
  for (let k = 0; k < 9; k++) { const a = k * 0.7, p = [Math.cos(a) * rr(1.6, 3.4), 6.2 + Math.sin(a) * 2.4]; b.box(0.3, 0.3, 0.14, p[0], p[1], -0.15, ['#3f7a9a', '#fff4d0', '#d8402f'][k % 3], m); b.box(0.14, 0.14, 0.18, p[0], p[1], -0.17, '#2a2024', m); }
}
/** 金の衣の文様を立てた柱 */
function robe(b, x, y, z, ry, h, n) { const m = M4().makeRotationY(ry + (n % 2 ? 0.4 : -0.4)).setPosition(x, y, z), w = 1.7; b.box(w, h, 0.5, 0, h / 2, 0, '#d9ab48', m); for (let v = 0.3; v < h - 0.4; v += 0.62) for (let u = -1; u <= 1; u++) { const q = rnd(), c = ['#2a2024', '#fff4d0', '#efd080', '#b8462e', '#3f7a6a', '#8a5a28'][(rnd() * 6) | 0]; if (n % 2) b.box(q > 0.5 ? 0.22 : 0.42, 0.5, 0.6, u * 0.52, v + 0.2, 0, c, m); else { b.geo(new THREE.CylinderGeometry(0.25, 0.25, 0.6, 8), M4().makeRotationX(Math.PI / 2).setPosition(u * 0.52, v + 0.2, 0).premultiply(m), C(c)); b.geo(new THREE.CylinderGeometry(0.11, 0.11, 0.68, 6), M4().makeRotationX(Math.PI / 2).setPosition(u * 0.52, v + 0.2, 0).premultiply(m), C(q > 0.5 ? '#fff4d0' : '#d9ab48')); } } }
/** 美術館の壁に掛ける小さな絵 */
function mini(x, w, h, k) {
  const R = (c, a, b, d, e) => { x.fillStyle = c; x.fillRect(a * w, b * h, d * w, e * h); }, O = (c, a, b, r, s = 1) => { x.fillStyle = c; x.beginPath(); x.ellipse(a * w, b * h, r * w, r * w * s, 0, 0, 7); x.fill(); }, line = (c, l, pts) => { x.strokeStyle = c; x.lineWidth = l; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a * w, b * h) : x.moveTo(a * w, b * h)); x.stroke(); }, H = i => hash(i, k + 40);
  if (k === 0) { R('#7fa8c0', 0, 0, 1, 1); for (let i = 0; i < 420; i++) O(['#8fb8cc', '#6f9f8a', '#9ab0d8', '#5f8a6a', '#b8a8d4'][i % 5], H(i), H(i + 900), 0.03, 0.4); for (let i = 0; i < 16; i++) { O('#5f9a5a', H(i + 50), 0.4 + H(i + 70) * 0.55, 0.06, 0.4); O('#f3b8cc', H(i + 50), 0.39 + H(i + 70) * 0.55, 0.018); } x.strokeStyle = '#4f8a6a'; x.lineWidth = 12; x.beginPath(); x.arc(w / 2, h * 0.75, w * 0.52, 3.5, 5.92); x.stroke(); }
  if (k === 1) { R('#e2d6b8', 0, 0, 1, 1); x.fillStyle = '#4a6d90'; x.beginPath(); x.moveTo(w * 0.42, h * 0.72); x.lineTo(w * 0.6, h * 0.5); x.lineTo(w * 0.78, h * 0.72); x.fill(); O('#f7f2e4', 0.6, 0.53, 0.03, 0.8); x.fillStyle = '#1f3d6b'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * 0.3); x.quadraticCurveTo(w * 0.2, -h * 0.05, w * 0.5, h * 0.3); x.quadraticCurveTo(w * 0.2, h * 0.3, w * 0.36, h * 0.75); x.quadraticCurveTo(w * 0.7, h * 0.95, w, h * 0.7); x.lineTo(w, h); x.fill(); for (let i = 0; i < 26; i++) O('#f7f2e4', 0.08 + i / 26 * 0.44, 0.18 + Math.abs(i / 26 - 0.35) * 0.2 + H(i) * 0.08, 0.02); line('#7fa3b8', 6, [[0.05, 0.9], [0.15, 0.45], [0.3, 0.2]]); line('#7fa3b8', 6, [[0.15, 0.95], [0.24, 0.55], [0.36, 0.26]]); }
  if (k === 2) { R('#24498a', 0, 0, 1, 1); for (let i = 0; i < 500; i++) { const a = H(i), b = H(i + 600) * 0.75; line(['#3f78bd', '#6fa0d0', '#17356f'][i % 3], 3, [[a, b], [a + 0.05, b + Math.sin(a * 9) * 0.03]]); } for (const [a, b, r] of [[0.85, 0.16, 0.08], [0.15, 0.2, 0.05], [0.35, 0.12, 0.04], [0.55, 0.4, 0.05], [0.65, 0.12, 0.04]]) { O('#a9cfe0', a, b, r * 1.4); O('#f6d14c', a, b, r); } R('#1d3c64', 0, 0.78, 1, 0.22); for (let i = 0; i < 8; i++) R('#f6d14c', 0.35 + i * 0.07, 0.86, 0.02, 0.04); x.fillStyle = '#14283a'; x.beginPath(); x.moveTo(w * 0.1, h); x.quadraticCurveTo(w * 0.1, h * 0.4, w * 0.2, h * 0.1); x.quadraticCurveTo(w * 0.3, h * 0.5, w * 0.32, h); x.fill(); }
  if (k === 3) { for (let i = 0; i < 12; i++) { x.fillStyle = ['#c8371e', '#ea6a26', '#f5b13c', '#d8502a'][i % 4]; x.beginPath(); x.moveTo(0, h * i / 20); for (let q = 0; q <= 10; q++) x.lineTo(w * q / 10, h * (i / 20 + Math.sin(q * 0.8 + i * 0.3) * 0.03)); x.lineTo(w, h); x.lineTo(0, h); x.fill(); } R('#1f3a5c', 0.4, 0.45, 0.6, 0.3); x.fillStyle = '#8f4a36'; x.beginPath(); x.moveTo(0, h * 0.5); x.lineTo(w, h * 0.95); x.lineTo(w, h); x.lineTo(0, h); x.fill(); line('#5a2a28', 8, [[0, 0.42], [1, 0.8]]); O('#1c1a28', 0.52, 1, 0.12, 2); O('#e6cf9a', 0.52, 0.6, 0.06, 1.5); O('#3a1c1c', 0.52, 0.66, 0.016, 1.8); O('#2a1c1c', 0.5, 0.58, 0.01); O('#2a1c1c', 0.545, 0.58, 0.01); }
  if (k === 4) { R('#17161a', 0, 0, 1, 1); for (const [c, ...r] of [['#d9291c', 0.3, 0, 0.7, 0.68], ['#f6f4ee', 0, 0, 0.27, 0.32], ['#f6f4ee', 0, 0.36, 0.27, 0.32], ['#1d4fa3', 0, 0.72, 0.27, 0.28], ['#f6f4ee', 0.3, 0.72, 0.52, 0.28], ['#f6f4ee', 0.85, 0.72, 0.15, 0.12], ['#f3cc1e', 0.85, 0.88, 0.15, 0.12]]) R(c, ...r); }
  if (k === 5) { R('#cf9f3c', 0, 0, 1, 1); for (let i = 0; i < 260; i++) R(['#e6c066', '#f7e3a0', '#b8862c'][i % 3], H(i), H(i + 300), 0.03, 0.04); x.strokeStyle = '#6b4420'; for (const [a, b] of [[0.25, 0.3], [0.5, 0.22], [0.75, 0.3], [0.15, 0.6], [0.85, 0.6]]) { x.lineWidth = 7; x.beginPath(); for (let t = 0; t < 16; t += 0.3) x.lineTo(a * w + Math.cos(t) * (16 - t) * 2.4, b * h + Math.sin(t) * (16 - t) * 2.4); x.stroke(); } R('#6b4420', 0.47, 0.35, 0.06, 0.65); }
}

// ----------------------------------------------------------------
export function buildArt(root) {
  reseed(33); const A = atmosphere(root, { low: '#fff', mid: '#fff', high: '#fff', glow: '#fff', sunDir: [0, 1, 0], hemi: ['#fff', '#fff', 2], sun: ['#fff', 2], light: [-0.45, 0.78, 0.32], fog: ['#ffffff', 90, 500] });
  const old = root.children.find(o => o.isMesh), hemi = root.children.find(o => o.isHemisphereLight), sky = artSky(); root.remove(old); old.geometry.dispose(); old.material.dispose(); root.add(sky.mesh);
  const U = { map: { value: null }, res: { value: new THREE.Vector2(1, 1) }, far: { value: 1 }, t: { value: 0 } };
  const paint = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    // 遠くでは筆のタッチで、近づくと透きとおって向こうの景色になる
    fragmentShader: `uniform sampler2D map;uniform vec2 res;uniform float far,t;varying vec2 u;float H(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
void main(){vec2 s=gl_FragCoord.xy/res;vec2 g=u*vec2(150.,90.);g.x+=.5*floor(mod(g.y,2.));vec2 i=floor(g),o=(vec2(H(i),H(i+3.))-.5)*vec2(.03,.022)*far;s+=o+vec2(sin(u.y*34.+t*3.),cos(u.x*40.+t*2.4))*.0022*far;vec4 q=texture2D(map,clamp(s,.002,.998));q.rgb*=1.+(H(i+7.)-.5)*.3*far;gl_FragColor=vec4(q.rgb,1.);
#include <colorspace_fragment>
}` });
  const zones = []; T.zone.slice(0, T.n).forEach((z, i) => { if (z !== zones.at(-1)?.z) zones.push({ z, a: i, b: i }); zones.at(-1).b = i; }); zones.forEach((o, k) => { o.b = k < zones.length - 1 ? o.b + 1 : T.n - 1; });
  const worlds = zones.map((o, k) => { const g = new THREE.Group(), W = WORKS[o.z]; reseed(100 + k); DO[o.z](g, [o.a, o.b]); const next = zones[k + 1], f = next && frameAt(g, next.a, WORKS[next.z], paint); g.visible = k === 0; root.add(g); return { ...o, g, f, W: { mode: W.mode, raw: rawColors(W.raw), fog: C(W.raw[0]), near: W.fog[0], far: W.fog[1], hemi: [C(W.hemi[0]), C(W.hemi[1]), W.hemi[2]], sun: [C(W.sun[0]), W.sun[1]] }, name: W.by ? `《${W.name}》${W.by}` : W.name }; });
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }); U.map.value = target.texture; target.isDisposable = true; paint.addEventListener('dispose', () => target.dispose());
  const show = k => { const w = worlds[k].W; worlds.forEach((o, i) => { o.g.visible = i === k; }); sky.set(w); A.fog.color.copy(w.fog); A.fog.near = w.near; A.fog.far = w.far; hemi.color.copy(w.hemi[0]); hemi.groundColor.copy(w.hemi[1]); hemi.intensity = w.hemi[2]; A.sun.color.copy(w.sun[0]); A.sun.intensity = w.sun[1]; };
  let cur = 0, size = new THREE.Vector2(), d = V(); const side = (f, cam) => d.subVectors(cam.position, f.o).dot(f.n); show(0);
  return { ...A, bright() { return worlds[cur].z === 'mondrian'; }, update(p, f) { sky.mesh.position.copy(p); A.update(p, f); }, tick(dt) { U.t.value += dt; sky.u.t.value += dt; },
    /** 描画の前に呼ぶ。視点が額縁を越えたら世界を替え、近い額縁には次の世界を描いておく。替わったら絵の題名を返す */
    before(gl, scene, cam, r) {
      let k = worlds.findIndex(o => r.idx >= o.a && r.idx < o.b); if (k < 0) k = worlds.length - 1; if (k > 0 && r.idx - worlds[k].a < 25 && side(worlds[k - 1].f, cam) < 0) k--; else if (worlds[k].f && worlds[k].b - r.idx < 25 && side(worlds[k].f, cam) >= 0) k++;
      const moved = k !== cur ? (cur = k, worlds[k].name) : ''; const f = worlds[k].f, dist = f ? -side(f, cam) : 1e9;
      if (dist < 230 && dist > 0) {
        gl.getDrawingBufferSize(size); if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y); U.res.value.copy(size); U.far.value = smooth(12, 75, dist); show(k + 1);
        const auto = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.clippingPlanes = [f.plane]; gl.setRenderTarget(target); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null); gl.clippingPlanes = []; gl.shadowMap.autoUpdate = auto;
      }
      show(k); return moved;
    } };
}

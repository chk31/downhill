// コース定義。描画に依存しない。
// 座標: heading θ の前方 = (sinθ, cosθ)[x,z]、右 = (-cosθ, sinθ)。lat と曲率 k は右が正。
import { COURSES, RUNOUT } from './courses.js';
export const DS = 2;           // サンプル間隔 (m)
export const HALF = 4.6;       // 基準の半幅。実際の幅は track.half / track.edge
export const EDGE = 1.7;
export const OPEN = 5;         // レールなし区間で走れる路肩の幅
export const START = 24;
const D2R = Math.PI / 180;
const blur = (a, r) => {        // 移動平均2回。クロソイド風に曲率をつなぐ
  for (let p = 0; p < 2; p++) {
    const src = a.slice();
    for (let i = 0; i < a.length; i++) {
      let t = 0; for (let j = -r; j <= r; j++) t += src[Math.min(a.length - 1, Math.max(0, i + j))];
      a[i] = t / (2 * r + 1);
    }
  }
  return a;
};

// ---- 分岐。近道は本線と同じ配列の後ろに置く。番号の並びが違うだけで、物理も描画も同じ関数で扱える
const PAD = 200;
/** 裏道の左右の切り返し。weave = [[割合, 振れ幅m（右+）]…] をなめらかに結ぶ。同じ振れ幅が続く所は直線。両端は合流のため曲げない */
const weave = (c, t) => {
  let a = [0, 0]; for (const b of [...c.weave, [1, 0]]) { if (t < b[0]) { const u = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * (1 - Math.cos(Math.PI * u)) / 2; } a = b; } return 0;
};
function addCuts(T, A, SEG) {
  T.open = T.course.open ?? OPEN; T.cuts = []; T.paths = [[0, T.n]]; T.jumps = [...(T.course.jumps || [])]; T.sep = {};
  const starts = [0]; SEG.forEach(g => starts.push(starts.at(-1) + g[0]));
  for (const c of T.course.cuts || []) {
    const F = Math.round((starts[c.rows[0]] - 10) / DS), M = Math.round((starts[c.rows[1] + 1] + 10) / DS), D = (M - F) * DS;
    const p0 = [A.x[F], A.z[F]], p1 = [A.x[M], A.z[M]], L0 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), m = L0 * 1.0, h0 = A.h[F], h1 = A.h[M], N = 400, P = [];
    for (let j = 0; j <= N; j++) {                     // 両端の向きに接する曲線 + うねり
      const t = j / N, a = 2 * t ** 3 - 3 * t * t + 1, b = t ** 3 - 2 * t * t + t, d = 3 * t * t - 2 * t ** 3, e = t ** 3 - t * t, w = weave(c, t), mh = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
      P.push([a * p0[0] + b * m * Math.sin(h0) + d * p1[0] + e * m * Math.sin(h1) - Math.cos(mh) * w, a * p0[1] + b * m * Math.cos(h0) + d * p1[1] + e * m * Math.cos(h1) + Math.sin(mh) * w]);
    }
    let len = 0; const acc = [0]; for (let j = 1; j <= N; j++) acc.push(len += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]));
    const nb = Math.round(len / DS), base = A.x.length + PAD, q = {}; for (const key in A) q[key] = new Float64Array(nb + 1);
    for (let i = 0, j = 0; i <= nb; i++) { const s = len * i / nb; while (j < N - 1 && acc[j + 1] < s) j++; const f = (s - acc[j]) / (acc[j + 1] - acc[j]); q.x[i] = P[j][0] + (P[j + 1][0] - P[j][0]) * f; q.z[i] = P[j][1] + (P[j + 1][1] - P[j][1]) * f; q.half[i] = c.half; q.edge[i] = c.edge; const u = i / nb; q.stair[i] = c.stair && u >= c.stair[0] && u < c.stair[1] ? 1 : 0; }
    q.h[0] = h0; for (let i = 1; i <= nb; i++) { const a = Math.max(0, i - 1), b = Math.min(nb, i + 1); let g = Math.atan2(q.x[b] - q.x[a], q.z[b] - q.z[a]); while (g - q.h[i - 1] > Math.PI) g -= 2 * Math.PI; while (g - q.h[i - 1] < -Math.PI) g += 2 * Math.PI; q.h[i] = g; }
    q.h[nb] = h1; for (let i = 1; i < nb; i++) q.k[i] = -(q.h[i + 1] - q.h[i - 1]) / (2 * DS); blur(q.k, 1);
    // 高さ: 本線と重なっているあいだは本線の路面の延長に乗せ、すき間ができたら下り始める。境目は rideY の坂でつながる
    const js = c.jumps.map(([u, h]) => [Math.round(u * nb), h]), room = c.half + c.edge + 1;
    const level = (i, lo, hi) => {                     // 本線の路面を横へ延ばした高さと、すき間
      let bd = 1e18, m = lo; for (let j = lo; j <= hi; j++) { const d = (A.x[j] - q.x[i]) ** 2 + (A.z[j] - q.z[i]) ** 2; if (d < bd) { bd = d; m = j; } }
      const dx = q.x[i] - A.x[m], dz = q.z[i] - A.z[m], al = dx * Math.sin(A.h[m]) + dz * Math.cos(A.h[m]), lat = -dx * Math.cos(A.h[m]) + dz * Math.sin(A.h[m]), w = A.half[m] + A.edge[m];
      return { y: A.y[m] - al * A.grade[m] - Math.max(-w, Math.min(w, lat)) * A.bank[m], out: Math.abs(lat) - w };
    };
    const LV = []; let W0 = 8, W1 = 8;
    for (let i = 0; i < 45; i++) { const l = LV[i] = level(i, F, F + 60); if (l.out < room) W0 = Math.max(W0, i); else break; }
    for (let i = 0; i < 45; i++) { const l = LV[nb - i] = level(nb - i, M - 60, M); if (l.out < room) W1 = Math.max(W1, i); else break; }
    const gs = i => i <= W0 ? (LV[i - 1].y - LV[i].y) / DS : i > nb - W1 ? (LV[i - 1].y - LV[i].y) / DS : null, bump = i => { const t = (i - W0) / (nb - W0 - W1); return t <= 0 || t >= 1 ? 0 : Math.min(1, Math.min(t, 1 - t) * 8); }; let known = 0, sum = 0; const g0 = gs(W0), g1 = gs(nb - W1 + 1), W = W1;
    for (let i = 1; i <= nb; i++) { const g = gs(i) ?? g0 + (g1 - g0) * (i - W0) / (nb - W0 - W1); q.grade[i] = g; known += g * DS; sum += bump(i) * DS; }
    const X = (A.y[F] - A.y[M] - known - js.reduce((a, j) => a + j[1], 0)) / sum; q.grade[0] = A.grade[F]; for (let i = 1; i <= nb; i++) q.grade[i] += bump(i) * X;
    for (const [j] of js) for (let i = Math.max(1, j - 3); i <= j; i++) { const cut = q.grade[i] * 0.65, to = Math.min(nb - W, i + 6); q.grade[i] -= cut; q.grade[to] += cut; }      // 踏み切りは平らに
    q.y[0] = A.y[F]; for (let i = 1; i <= nb; i++) { q.y[i] = q.y[i - 1] - q.grade[i] * DS; for (const [j, h] of js) if (i === j + 1) q.y[i] -= h; }
    for (const key in A) { const a = new A[key].constructor(base + nb + 1); a.set(A[key]); a.set(q[key], base); A[key] = a; }
    T.paths.push([base, base + nb + 1]); for (const [j, h] of js) T.jumps.push([(base + j) * DS, h]);
    const cut = { ...c, a: base, b: base + nb, F, M, side: 0, decide: 0, max: Math.max(...q.grade) };
    for (let i = base; i <= base + nb; i++) { T.left[i] = c.left; T.right[i] = c.right; T.zone[i] = c.kind; }
    // 本線の各点から見た近道の横位置。分かれ目の前後は壁をなくす
    const see = (i, from, to, ref) => { let bd = 1e18, l = 0; for (let j = from; j <= to; j++) { const d = (A.x[j] - A.x[i]) ** 2 + (A.z[j] - A.z[i]) ** 2; if (d < bd) { bd = d; l = -(A.x[j] - A.x[i]) * Math.cos(A.h[i]) + (A.z[j] - A.z[i]) * Math.sin(A.h[i]); T.sep[i] = [l, j]; } } T.sep[i][2] = l; T.sep[i][0] = (Math.sign(l) || 1) * (bd < 4 ? Math.abs(l) : Math.sqrt(bd)); return T.sep[i][0]; };      // 本線が曲がっても縮まないよう、離れたら実距離で測る
    // near + 9 m 離れるまでは、2本の道のあいだの草地も走れる（world-toge2 の gore が描く範囲と同じ）
    const set = (i, l, t) => { (l > 0 ? T.right : T.left)[i] = t; }, near = c.half + A.half[F];
    for (let i = F, open = 1; i < F + 40; i++) { const l = see(i, base, base + nb), d = Math.abs(l); if (d > 0.3 && !cut.side) cut.side = Math.sign(l); if (open && d > near + 0.6) { open = 0; cut.decide = i * DS; } if (open) set(i, cut.side || 1, 'f'); else if (d < near + 9) set(i, l, 'g'); else break; }
    for (let i = F - 1; i <= F + 6; i++) if (cut.side) { set(i, cut.side, 'f'); if (T.sep[i] === undefined) T.sep[i] = [0, base]; }
    for (let i = M; i > M - 40; i--) { const l = see(i, base, base + nb), d = Math.abs(l); if (d < near + 9) set(i, d < 0.3 ? cut.side : l, 'g'); else break; }
    for (let i = base; i < base + 40; i++) { const l = see(i, F, F + 60); if (Math.abs(l) < near + 9) set(i, Math.abs(l) < 0.3 ? -cut.side : l, 'g'); else break; }
    for (let i = base + nb; i > base + nb - 40; i--) { const l = see(i, M - 60, M), d = Math.abs(l); if (d < near + 0.6) set(i, d < 0.3 ? -cut.side : l, 'f'); else if (d < near + 9) set(i, l, 'g'); else break; }
    T.cuts.push(cut);
  }
  Object.assign(T, A);
}
/** 近道の番号の範囲外を、前後の本線の位置に読み替える */
export function norm(s) {
  const t = track; if (s <= t.len || !t.cuts.length) return Math.max(0, Math.min(t.len, s));
  for (const c of t.cuts) { if (s < c.a * DS - PAD * DS * 0.5 || s > c.b * DS + PAD * DS * 0.5) continue; if (s < c.a * DS) return c.F * DS - (c.a * DS - s); if (s >= c.b * DS) return c.M * DS + (s - c.b * DS); return s; }
  return t.len;
}
export const cutAt = i => i < track.n ? null : track.cuts.find(c => i >= c.a && i <= c.b);
/** 近道にいるときも、本線に換算した進み具合を返す */
export function progress(s) { const c = cutAt(s / DS | 0); return c ? (c.F + (c.M - c.F) * (s / DS - c.a) / (c.b - c.a)) * DS : s; }

function build(course) {
  const SEG = course.seg;
  const len = SEG.reduce((a, s) => a + s[0], 0), n = Math.floor(len / DS) + 1;
  const T = { course, n, len, finish: len - RUNOUT, zone: [], left: [], right: [] };
  let k = new Float64Array(n), grade = new Float64Array(n), half = new Float64Array(n), edge = new Float64Array(n), stair = new Uint8Array(n), si = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const s = i * DS;
    while (si < SEG.length - 1 && s >= acc + SEG[si][0]) acc += SEG[si++][0];
    const g = SEG[si];
    k[i] = g[1] * D2R / g[0]; grade[i] = g[2] * (g[2] > 1 ? course.steep : 1) / 100 + (si >= SEG.length - 2 ? 0 : course.wave * Math.sin(s / 31)); half[i] = g[6]; edge[i] = g[7]; stair[i] = g[8];
    T.left.push(g[3]); T.right.push(g[4]); T.zone.push(g[5]);
  }
  k = blur(k, course.blur); blur(half, 3); blur(edge, 3); grade = blur(grade, course.gblur || 10);
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), h = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    h[i] = h[i - 1] - (k[i] + k[i - 1]) / 2 * DS;
    const m = (h[i] + h[i - 1]) / 2;
    x[i] = x[i - 1] + Math.sin(m) * DS; z[i] = z[i - 1] + Math.cos(m) * DS;
    y[i] = y[i - 1] - (grade[i] + grade[i - 1]) / 2 * DS;
  }
  for (const [s, h] of course.jumps || []) for (let i = s / DS + 1; i < n; i++) y[i] -= h;      // 段差。grade には含めない
  const lift = 5 - y[n - 1]; for (let i = 0; i < n; i++) y[i] += lift;
  const bank = k.map(v => Math.max(-course.bank, Math.min(course.bank, v * (course.bank > 0.1 ? 20 : 3))));
  addCuts(T, { x, y, z, h, k, grade, bank, half, edge, stair }, SEG);
  return T;
}
/** 現在のコース。setCourse で中身だけ差し替わる */
export const track = build(COURSES[0]);
export function setCourse(id) { const c = COURSES.find(c => c.id === id) || COURSES[0]; Object.assign(track, build(c)); return c; }

const lerp = (a, i, f) => a[i] + (a[i + 1] - a[i]) * f;
/** 距離 s の中心線フレーム */
export function frame(s, o = {}) {
  const t = track, n = norm(s) / DS, q = n < t.n ? Math.min(t.n - 1.001, n) : n, i = q | 0, f = q - i;
  o.i = i; o.s = q * DS;
  for (const a of ['x', 'y', 'z', 'h', 'k', 'grade', 'bank', 'half', 'edge']) o[a] = lerp(t[a], i, f);
  return o;
}
/** ワールド座標 → s, lat。hint 付近だけ探すので、隣のヘアピンへ飛ばない */
export function locate(x, z, hint, o = {}) {
  const t = track; let best = Infinity, bi = hint | 0;
  const c = cutAt(hint | 0), lo = c ? c.a : 0, hi = c ? c.b : t.n - 1;
  for (let i = Math.max(lo, (hint | 0) - 15), e = Math.min(hi, (hint | 0) + 15); i <= e; i++) {
    const d = (x - t.x[i]) ** 2 + (z - t.z[i]) ** 2; if (d < best) { best = d; bi = i; }
  }
  const h = t.h[bi], dx = x - t.x[bi], dz = z - t.z[bi], along = dx * Math.sin(h) + dz * Math.cos(h);
  frame(bi * DS + along / Math.max(0.3, 1 - t.k[bi] * (-dx * Math.cos(h) + dz * Math.sin(h))), o);
  o.lat = -(x - o.x) * Math.cos(o.h) + (z - o.z) * Math.sin(o.h);
  return o;
}
/** 路肩の断面。車道端から外側への落ち込み */
export function drop(f, lat) {
  const e = Math.abs(lat) - f.half, t = sideType(f.i, lat < 0 ? -1 : 1); if (t === 'f' || t === 'g') return 0;
  return e <= f.edge ? 0 : e <= track.open ? -0.16 * (e - f.edge) : -0.16 * (track.open - f.edge) - 0.6 * (e - track.open);
}
export const surfaceY = (f, lat) => f.y - lat * f.bank + drop(f, lat);
export const sideType = (i, side) => (side > 0 ? track.right : track.left)[i];
/** その側で走れる最大の |lat| */
export const limit = (i, side) => { const t = sideType(i, side); return track.half[i] + (t === 'f' || t === 'g' ? track.edge[i] : t === 'o' ? track.open : t === 'v' ? 0.25 : track.edge[i] - 0.35); };
const near = {}, side = { j: 0, lat: 0, own: 0, other: 0, f: near };
/** 分かれ目で自分の道の路面からはみ出しているとき、となりの道との位置関係を返す。own / other は各路面の端からの距離 */
export function beside(r) {
  const o = track.sep[r.idx], own = Math.abs(r.lat) - track.half[r.idx]; if (!o || own <= 0 || !/[fg]/.test(sideType(r.idx, r.lat < 0 ? -1 : 1))) return null;
  locate(r.x, r.z, o[1], near); side.j = near.i; side.lat = near.lat; side.own = own; side.other = Math.max(0, Math.abs(near.lat) - near.half); return side;
}
/** 壁や縁からはみ出した距離 gone と、その縁の種類・向き。分かれ目では、となりの道の向こう端まで地続き */
export function overrun(r) {
  const s = r.lat < 0 ? -1 : 1, t = sideType(r.idx, s);
  if (t !== 'f' && t !== 'g') return { gone: Math.abs(r.lat) - limit(r.idx, s), type: t, h: r.f.h };
  const b = beside(r); return b ? { gone: b.lat * s - limit(b.j, s), type: sideType(b.j, s), h: b.f.h } : { gone: -1, type: t, h: r.f.h };
}
const shoulder = e => e <= 0 ? 0 : -0.16 * e;
/** 足もとの高さ。分かれ目では、裏道の高さの地面を本線のきわまで広げ、本線の路肩の外 3m で坂にしてつなぐ。gore の描画もこれを使う */
export function rideY(r) {
  const b = beside(r); if (!b) return surfaceY(r.f, r.lat);
  const main = r.idx < track.n, mf = main ? r.f : b.f, ml = main ? r.lat : b.lat, cf = main ? b.f : r.f, cl = main ? b.lat : r.lat, wm = mf.half + mf.edge, wc = cf.half + cf.edge, dm = Math.max(0, Math.abs(ml) - wm), dc = Math.max(0, Math.abs(cl) - wc);
  const c = cutAt(cf.i), open = c && (cl > 0 ? c.right : c.left) === 'o', ym = mf.y - Math.max(-wm, Math.min(wm, ml)) * mf.bank, yc = cf.y - cl * cf.bank + (open ? shoulder(Math.min(dc, track.open - cf.edge)) : 0);
  const w = Math.min(1, dm / Math.max(1, Math.min(3, dm + dc))); return ym + (yc - ym) * w * w * (3 - 2 * w);
}
/** 任意の点の地面の高さ。idx は近くの番号 */
export function groundAt(x, z, idx) { const f = locate(x, z, idx, {}); return rideY({ x, z, idx: f.i, lat: f.lat, f }); }

export function toWorld(s, lat, o = {}) {
  const f = frame(s); o.x = f.x - Math.cos(f.h) * lat; o.z = f.z + Math.sin(f.h) * lat; o.y = surfaceY(f, lat); o.h = f.h; o.f = f;
  return o;
}

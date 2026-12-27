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
  return Object.assign(T, { x, y, z, h, k, grade, bank, half, edge, stair });
}
/** 現在のコース。setCourse で中身だけ差し替わる */
export const track = build(COURSES[0]);
export function setCourse(id) { const c = COURSES.find(c => c.id === id) || COURSES[0]; Object.assign(track, build(c)); return c; }

const lerp = (a, i, f) => a[i] + (a[i + 1] - a[i]) * f;
/** 距離 s の中心線フレーム */
export function frame(s, o = {}) {
  const t = track, q = Math.max(0, Math.min(t.n - 1.001, s / DS)), i = q | 0, f = q - i;
  o.i = i; o.s = q * DS;
  for (const a of ['x', 'y', 'z', 'h', 'k', 'grade', 'bank', 'half', 'edge']) o[a] = lerp(t[a], i, f);
  return o;
}
/** ワールド座標 → s, lat。hint 付近だけ探すので、隣のヘアピンへ飛ばない */
export function locate(x, z, hint, o = {}) {
  const t = track; let best = Infinity, bi = hint | 0;
  for (let i = Math.max(0, (hint | 0) - 15), e = Math.min(t.n - 1, (hint | 0) + 15); i <= e; i++) {
    const d = (x - t.x[i]) ** 2 + (z - t.z[i]) ** 2; if (d < best) { best = d; bi = i; }
  }
  const h = t.h[bi], dx = x - t.x[bi], dz = z - t.z[bi], along = dx * Math.sin(h) + dz * Math.cos(h);
  frame(bi * DS + along / Math.max(0.3, 1 - t.k[bi] * (-dx * Math.cos(h) + dz * Math.sin(h))), o);
  o.lat = -(x - o.x) * Math.cos(o.h) + (z - o.z) * Math.sin(o.h);
  return o;
}
/** 路肩の断面。車道端から外側への落ち込み */
export function drop(f, lat) {
  const e = Math.abs(lat) - f.half;
  return e <= f.edge ? 0 : e <= OPEN ? -0.16 * (e - f.edge) : -0.16 * (OPEN - f.edge) - 0.6 * (e - OPEN);
}
export const surfaceY = (f, lat) => f.y - lat * f.bank + drop(f, lat);
export const sideType = (i, side) => (side > 0 ? track.right : track.left)[i];
/** その側で走れる最大の |lat| */
export const limit = (i, side) => { const t = sideType(i, side); return track.half[i] + (t === 'o' ? OPEN : t === 'v' ? 0.25 : track.edge[i] - 0.35); };

export function toWorld(s, lat, o = {}) {
  const f = frame(s); o.x = f.x - Math.cos(f.h) * lat; o.z = f.z + Math.sin(f.h) * lat; o.y = surfaceY(f, lat); o.h = f.h; o.f = f;
  return o;
}

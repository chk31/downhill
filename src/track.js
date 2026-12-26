// コース定義。描画に依存しない。
// 座標: heading θ の前方 = (sinθ, cosθ)[x,z]、右 = (-cosθ, sinθ)。lat と曲率 k は右が正。
export const DS = 2;           // サンプル間隔 (m)
export const HALF = 4.6;       // 車道の半幅
export const EDGE = 1.7;       // 車道端からレール・壁まで
export const OPEN = 5;         // レールなし区間で走れる路肩の幅
export const START = 24, RUNOUT = 190;

// [長さm, 曲がる角度(右+), 勾配%, 左側, 右側, ゾーン]   w=壁 r=レール o=路肩
const SEG = [
  [130, 0, 7, 'o', 'r', 'cedar'], [100, 25, 9, 'w', 'r', 'cedar'], [120, -45, 9, 'w', 'r', 'cedar'],
  [90, 35, 10, 'w', 'o', 'cedar'], [140, 0, 11, 'o', 'o', 'cedar'], [110, -60, 9, 'w', 'r', 'cedar'],
  [60, 0, 9, 'o', 'r', 'cedar'], [120, 80, 9, 'r', 'o', 'cedar'], [80, 0, 10, 'o', 'r', 'cedar'],
  [90, -75, 9, 'w', 'r', 'cedar'], [100, 0, 10, 'w', 'r', 'cedar'],
  [130, 70, 9, 'r', 'o', 'sakura'], [120, -70, 9, 'o', 'r', 'sakura'], [120, 60, 9, 'r', 'o', 'sakura'],
  [60, 0, 9, 'w', 'r', 'sakura'], [230, -30, 9, 'w', 'r', 'shed'], [60, 0, 9, 'w', 'r', 'cedar'],
  [70, 105, 8, 'r', 'o', 'cedar'], [110, 0, 9, 'r', 'o', 'cedar'], [102, -180, 7, 'o', 'r', 'cedar'],
  [130, 0, 9, 'o', 'r', 'sakura'], [98, 170, 7, 'r', 'o', 'sakura'], [90, 0, 9, 'r', 'o', 'sakura'],
  [70, -85, 8, 'o', 'r', 'cedar'], [70, 0, 9, 'r', 'r', 'cedar'],
  [190, 0, 8, 'r', 'r', 'bridge'], [60, 0, 9, 'r', 'r', 'meadow'],
  [200, 40, 10, 'o', 'r', 'meadow'], [200, -60, 10, 'o', 'r', 'meadow'], [220, 45, 11, 'o', 'r', 'meadow'],
  [120, -55, 9, 'w', 'r', 'meadow'], [100, 50, 9, 'r', 'o', 'meadow'],
  [90, -70, 8, 'w', 'r', 'sakura'], [80, 0, 9, 'w', 'r', 'sakura'], [100, 90, 8, 'r', 'o', 'sakura'],
  [140, -40, 8, 'o', 'r', 'town'], [260, 0, 8, 'r', 'r', 'town'], [RUNOUT, 0, 0.5, 'r', 'r', 'town'],
];
const STEEP = 1.35;            // 勾配の強調。見た目の落差が増える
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

function build() {
  const len = SEG.reduce((a, s) => a + s[0], 0), n = Math.floor(len / DS) + 1;
  const T = { n, len, finish: len - RUNOUT, zone: [], left: [], right: [] };
  let k = new Float64Array(n), grade = new Float64Array(n), si = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const s = i * DS;
    while (si < SEG.length - 1 && s >= acc + SEG[si][0]) acc += SEG[si++][0];
    const g = SEG[si];
    k[i] = g[1] * D2R / g[0]; grade[i] = g[2] * (g[2] > 1 ? STEEP : 1) / 100 + (g[5] === 'town' ? 0 : 0.018 * Math.sin(s / 31));
    T.left.push(g[3]); T.right.push(g[4]); T.zone.push(g[5]);
  }
  k = blur(k, 4); grade = blur(grade, 10);
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), h = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    h[i] = h[i - 1] - (k[i] + k[i - 1]) / 2 * DS;
    const m = (h[i] + h[i - 1]) / 2;
    x[i] = x[i - 1] + Math.sin(m) * DS; z[i] = z[i - 1] + Math.cos(m) * DS;
    y[i] = y[i - 1] - (grade[i] + grade[i - 1]) / 2 * DS;
  }
  const lift = 5 - y[n - 1]; for (let i = 0; i < n; i++) y[i] += lift;
  const bank = k.map(v => Math.max(-0.09, Math.min(0.09, v * 3)));
  return Object.assign(T, { x, y, z, h, k, grade, bank });
}
export const track = build();

const lerp = (a, i, f) => a[i] + (a[i + 1] - a[i]) * f;
/** 距離 s の中心線フレーム */
export function frame(s, o = {}) {
  const t = track, q = Math.max(0, Math.min(t.n - 1.001, s / DS)), i = q | 0, f = q - i;
  o.i = i; o.s = q * DS;
  for (const a of ['x', 'y', 'z', 'h', 'k', 'grade', 'bank']) o[a] = lerp(t[a], i, f);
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
export function drop(lat) {
  const e = Math.abs(lat) - HALF;
  return e <= EDGE ? 0 : e <= OPEN ? -0.16 * (e - EDGE) : -0.16 * (OPEN - EDGE) - 0.6 * (e - OPEN);
}
export const surfaceY = (f, lat) => f.y - lat * f.bank + drop(lat);
/** その側で走れる最大の |lat| */
export const limit = (i, side) => HALF + ((side > 0 ? track.right : track.left)[i] === 'o' ? OPEN : EDGE - 0.35);

export function toWorld(s, lat, o = {}) {
  const f = frame(s); o.x = f.x - Math.cos(f.h) * lat; o.z = f.z + Math.sin(f.h) * lat; o.y = surfaceY(f, lat); o.h = f.h; o.f = f;
  return o;
}

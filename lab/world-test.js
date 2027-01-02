// テスト専用の地形。広い芝の斜面に、まっすぐな助走路と階段だけを置く。壁はなく、少し外れても芝の上を走れる
import { track as T, DS } from '../src/track.js';
import { COURSES, RUNOUT } from '../src/courses.js';
import { BUILD } from '../src/scene.js';
import { stairs, tread } from '../src/stairs.js';
import { C, hash, atmosphere, clouds, farHills, water } from '../src/world.js';
import { at, basis, Strip } from '../src/ribbon.js';
// [長さ, 曲がり, 勾配, 左, 右, ゾーン, 半幅, 端, 階段]。階段の前後はいつも直線
const run = w => [70, 0, 4, 'o', 'o', 'run', w, 0.8, 0];
COURSES.push({
  id: 'test', name: 'テスト坂', lead: '', start: '', goal: '', steep: 2.2, pull: 0.59, pitch: 0.45, blur: 3, gblur: 3, bank: 0.03, wave: 0,
  words: { r: '接触', w: '接触', car: '', cone: '' }, spots: [], cars: [], cones: [],
  seg: [[100, 0, 4, 'o', 'o', 'run', 3.6, 0.8, 0], [60, 0, 12, 'o', 'o', 'stair', 3.6, 0.8, 1], run(3.6), [70, 28, 12, 'o', 'o', 'stair', 3.4, 0.8, 1], run(3.4), [140, 0, 12, 'o', 'o', 'stair', 3.4, 0.8, 1], run(2.4), [60, 0, 12, 'o', 'o', 'stair', 2, 0.6, 1], run(3), [RUNOUT, 0, 0.5, 'o', 'o', 'run', 3.6, 0.8, 0]],
});
BUILD.test = root => {
  const st = new Strip(root), ROAD = ['#8d8a92', '#96939b'].map(C), GRASS = ['#86a856', '#93b45f', '#7c9d50'].map(C), STEP = ['#b9ab98', '#c4b6a2', '#ad9f8d'].map(C), RISE = C('#6b5f57'), NOSE = C('#fff0c4'), LINE = C('#f7f0df');
  for (let i = 0; i < T.n - 1; i++) {
    const j = i + 1, w = T.half[i], e = T.edge[i], W = Math.max(w + e, T.half[j] + T.edge[j]), o = w + T.open, dy = -0.16 * (T.open - e);
    for (const s of [-1, 1]) { const g = k => GRASS[(hash(i >> 2, k * s) * 3) | 0]; st.r(st.road, i, j, s * (w + e), 0, s * o, dy, g(1)); st.r(st.road, i, j, s * o, dy, s * (o + 14), dy - 1, g(2)); st.r(st.lit, i, j, s * (o + 14), dy - 1, s * 90, dy - 9, g(3)); }
    if (T.stair[i]) for (let n = 0, d = stairs.tread / 2; n < 1 / d; n++) {
      const q = i + n * d, u = q + d, y0 = tread(q * DS + 0.01), lo = tread(u * DS + 0.01), L = (u, l, y) => { const p = at(u, l, 0); p.y = y; return p; };
      st.road.quad(L(q, -W, y0), L(u, -W, y0), L(u, W, y0), L(q, W, y0), STEP[(hash(i + n / 2, 5) * 3) | 0]); st.road.quad(L(u, -W, y0), L(u, W, y0), L(u, W, lo - 0.02), L(u, -W, lo - 0.02), RISE);
      for (const s of [-1, 1]) st.road.quad(L(q, s * W, y0), L(u, s * W, y0), L(u, s * W, y0 - 0.9), L(q, s * W, y0 - 0.9), RISE); if (!n && !T.stair[i - 1]) st.road.quad(L(i, -W, T.y[i]), L(i, W, T.y[i]), L(i, W, y0), L(i, -W, y0), RISE);
      st.nose.quad(L(u - 0.065, -W, y0 + 0.012), L(u, -W, y0 + 0.012), L(u, W, y0 + 0.012), L(u - 0.065, W, y0 + 0.012), NOSE);
    } else {
      st.r(st.road, i, j, -W, 0, W, 0, ROAD[(i >> 1) & 1]); for (const s of [-1, 1]) st.r(st.mark, i, j, s * (w - 0.12), 0.02, s * w, 0.02, LINE);
      if (i % 4 < 2) st.r(st.mark, i, j, -0.07, 0.02, 0.07, 0.02, LINE);
      if (T.stair[j]) st.r(st.mark, i + 0.6, j, -w, 0.025, w, 0.025, C('#ffb52e'));      // 階段の手前の線
    }
    if (i % 5 === 0) for (const s of [-1, 1]) st.lit.box(0.16, 1.1, 0.16, 0, 0.35, 0, T.stair[i] ? '#ffb52e' : '#fff6e3', basis(i, s * (o + 1), dy));      // 10mおきの杭
    if (i % 100 === 99 || i === T.n - 2) st.close();
  }
  farHills(root); clouds(root); water(root, ['#6f9455', '#7a9e5c', '#668a4f'], -14);
  return atmosphere(root, { low: '#fff0d2', mid: '#bfe2ea', high: '#5aa3cc', glow: '#ffe0a0', sunDir: [-0.4, 0.45, 0.6], hemi: ['#ffffff', '#a8b890', 2.1], sun: ['#fff0d0', 2.5], light: [-0.45, 0.8, 0.3], fog: ['#cfe6e6', 140, 1900] });
};

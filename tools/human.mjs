// 人の操作に似せた比較: キーはオンオフのみ、反応0.2秒遅れ、狙いのぶれあり。
//   node tools/human.mjs [srcディレクトリ] ['{"grip":9}'] [コースid] [ボードid]
import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const dir = pathToFileURL(resolve(process.argv[2] || 'src') + '/').href, get = f => import(dir + f);
const { track: T, frame, setCourse } = await get('track.js'), { DEFAULTS } = await get('params.js'), { newRun, step } = await get('physics.js');
const P0 = { ...DEFAULTS, ...JSON.parse(process.argv[3] || '{}'), traffic: 0, obstacles: 0 }, P = process.argv[5] ? (await get('boards.js')).tune(P0, process.argv[5]) : P0, HZ = 120;
function rider(r, m) {                                   // 目線の先へ向けてキーを押す。限界速度は計算しない
  const c = m.cut && T.cuts.find(c => r.s > c.F * 2 - 45 && r.s < c.decide + (r.lat * c.side > T.half[r.idx] ? 20 : 0)), ahead = d => { const s = r.s + d; return frame(c && s > c.F * 2 ? c.a * 2 + s - c.F * 2 : s); };
  const a = ahead(6 + r.v * 0.6), lat = m.aim, tx = a.x - Math.cos(a.h) * lat, tz = a.z + Math.sin(a.h) * lat;
  let e = r.dir - Math.atan2(tx - r.x, tz - r.z); e = Math.atan2(Math.sin(e), Math.cos(e));
  let k = 0; for (let d = 0; d < r.v * 0.9; d += 4) { const q = ahead(d).k; if (Math.abs(q) > Math.abs(k)) k = q; }
  const tight = Math.abs(k) > 0.0095, slide = m.slide && tight && r.v > m.exit(k), here = Math.abs(r.f.k) > 0.004;
  if (m.pulse && !slide) { if (Math.abs(r.tilt) > P.slideTilt * 0.8) m.rest = true; else if (Math.abs(r.tilt) < P.slideTilt * 0.4) m.rest = false; }      // 滑り出す前に小刻みに戻す
  return { steer: m.rest && !slide ? 0 : slide && here ? Math.sign(k) : Math.abs(e) < 0.05 ? 0 : Math.sign(e), dig: +(slide && here), brake: 0, tuck: m.tuck === 2 || (m.tuck && !tight && Math.abs(r.lat - m.aim) < 0.48 * (r.f.half || 4.6)) ? 1 : 0   /* 流され始めたら立つ */ };
}
setCourse?.(process.argv[4] || 'toge');
let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (const [name, base] of [['傾けっぱなし     ', { slide: false, tuck: 1 }], ['立ち・タックのみ ', { slide: false, tuck: 1, pulse: true }], ['タックしっぱなし', { slide: false, tuck: 2, pulse: true }], ['内側+スライド   ', { slide: true, tuck: 1, pulse: true }], ...(T.cuts?.length ? [['近道をねらう     ', { slide: true, tuck: 1, pulse: true, cut: true }]] : [])]) {
  let bail = 0, scr = 0, slp = 0, time = 0; const N = 8, at = {};
  for (let n = 0; n < N; n++) {
    const f = 0.75 + rnd() * 0.4, m = { ...base, aim: (rnd() * 2 - 1) * (T.half ? 0.6 : 1), exit: k => f * Math.sqrt(8.5 / Math.abs(k)) }, r = newRun(), q = []; let t = 0;
    const lag = Math.round((0.15 + rnd() * 0.1) * HZ);
    while (!r.done && t < 400) { q.push(rider(r, m)); const i = q.length > lag ? q.shift() : { steer: 0, tuck: 1, brake: 0, dig: 0 }; step(r, i, P, 1 / HZ, e => { if (e === 'bail') { bail++; const s = Math.round((r.p ?? r.s) / 50) * 50; at[s] = (at[s] || 0) + 1; } if (e === 'scrape') scr++; if (e === 'slide') slp++; }); t += 1 / HZ; }
    time += r.time;
  }
  console.log(`${name} 転倒 ${(bail / N).toFixed(1)}  接触 ${(scr / N).toFixed(1)}  滑り ${(slp / N).toFixed(1)}  平均 ${(time / N).toFixed(1)}s`, JSON.stringify(at));
}

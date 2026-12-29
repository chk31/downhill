// 階段の手ごたえ: node tools/stairs.mjs ['{"stairSway":0.5}'] [試作のid]。全部の階段を、乱数を変えて走る。「人」は左右のオンオフだけ、反応0.2〜0.3秒遅れ
import { track as T, DS, frame, setCourse } from '../src/track.js'; import { COURSES } from '../src/courses.js'; import { DEFAULTS } from '../src/params.js'; import { BOARD_LIST, tune } from '../src/boards.js'; import { newRun, step } from '../src/physics.js';
import { use, current } from '../src/stairs.js';
const LAB = process.argv[3] && (await import('../lab/systems.js')).SYSTEMS.find(s => s.id === process.argv[3]); use(LAB ? LAB.sys : current);
const N = 40, base = { ...DEFAULTS, ...JSON.parse(process.argv[2] || '{}'), traffic: 0, obstacles: 0 }, off = { steer: 0, tuck: 0, brake: 0, dig: 0 };
const aim = r => { const a = frame(r.s + 5 + r.v * 0.5), e = Math.atan2(a.x - r.x, a.z - r.z) - r.dir; return Math.atan2(Math.sin(e), Math.cos(e)); };
const WAYS = { 放置: () => off, 向きだけ見る: r => { const e = aim(r); return { ...off, steer: Math.abs(e) < 0.06 ? 0 : -Math.sign(e) }; }, 揺れも見る: r => { const w = -aim(r) * 5 - r.sway * 1.8; return { ...off, steer: Math.abs(w) < 0.3 ? 0 : Math.sign(w) }; }, 減速して: r => ({ ...WAYS.揺れも見る(r), brake: r.v > 8 ? 1 : 0 }) };
let sum = {};
for (const C of COURSES) { setCourse(C.id); for (let i = 1; i < T.stair.length; i++) if (T.stair[i] && !T.stair[i - 1]) { let end = i; while (T.stair[end]) end++;
  for (const b of BOARD_LIST) { const P = tune(base, b.id); if (b.id === 'standard') console.log(`== ${C.id} ${i >= T.n ? '裏道' : '本線'} s${i * DS} ${(end - i) * DS}m`);
    for (const w in WAYS) { const why = {}; let bail = 0, hit = 0, wob = 0, dev = 0, time = 0, vs = 0; for (let n = 1; n <= N; n++) { const r = newRun(i * DS - 8, 12), q = [], lag = 24 + n % 13; r.seed = n * 7919; r.x = r.f.x; r.z = r.f.z; let m = 0, t = 0; const l0 = 0;
        for (; t < 15 && r.mode === 'ride' && r.s < end * DS; t += 1 / 120) { q.push(WAYS[w](r)); step(r, q.length > lag ? q.shift() : off, P, 1 / 120, (e, v) => { if (e === 'bail') { bail++; why[v] = (why[v] || 0) + 1; } if (e === 'scrape') hit++; }); m = Math.max(m, r.wobble); dev = Math.max(dev, Math.abs(r.lat)); } wob += dev; time += t; vs += r.v; }
      const k = b.name + ' ' + w; (sum[k] ||= [0, 0, 0]); sum[k][0] += bail; sum[k][1] += hit; sum[k][2] += N;
      if (b.id === 'standard') console.log(`${w} 転倒${(bail / N * 100).toFixed(0)}% 接触${(hit / N).toFixed(1)} 最大の横ずれ${(wob / N).toFixed(2)} 出口${(vs / N * 3.6).toFixed(0)}km/h ${(time / N).toFixed(1)}s`, JSON.stringify(why)); } } } }
console.log('== 板ごと（全部の階段）'); for (const k in sum) console.log(`${k} 転倒${(sum[k][0] / sum[k][2] * 100).toFixed(0)}% 接触${(sum[k][1] / sum[k][2]).toFixed(1)}`);

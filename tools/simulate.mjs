// コース形状の検査と、ボットによる完走シミュレーション:  npm test
import { track as T, DS, setCourse } from '../src/track.js';
import { COURSES } from '../src/courses.js';
import { DEFAULTS } from '../src/params.js';
import { newRun, step } from '../src/physics.js';
import { botInput } from '../src/bot.js';
let bad = 0; const check = (ok, m) => { console.log(ok ? 'ok  ' : 'NG  ', m); if (!ok) bad++; };
for (const C of COURSES.filter(c => !process.argv[2] || c.id === process.argv[2])) {   // npm test -- toge2 で1コースだけ
  setCourse(C.id); console.log(`\n== ${C.name}`);
let sep = 1e9, at; for (let i = 0; i < T.n; i += 3) for (let j = i + 50; j < T.n; j += 3) { const d = Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]); if (Math.abs(T.y[i] - T.y[j]) < 18 && d < sep) { sep = d; at = [i * DS, j * DS]; } }
const mm = a => [Math.min(...a), Math.max(...a)].map(v => v.toFixed(0)).join('..');
console.log(`length ${T.len}m  x ${mm(T.x)}  y ${mm(T.y)}  z ${mm(T.z)}  minR ${(1 / Math.max(...T.k.map(Math.abs))).toFixed(1)}m`);
check(sep > (C.id === 'soi' ? 30 : 38), `道同士の最小間隔 ${sep.toFixed(0)}m (s=${at})`);
check([...T.grade].slice(0, T.n - RUN()).every(g => g > 0.03), '全区間が下り'); function RUN() { return 120; }
function run(P, hz, input = botInput) {
  const r = newRun(), log = {}; let t = 0, sum = 0; const why = [];
  while (!r.done && t < 400) { step(r, input(r, P), P, 1 / hz, (e, v) => { log[e] = (log[e] || 0) + 1; if (e === 'bail' || e === 'scrape') why.push(`${v}@${r.s | 0}`); }); t += 1 / hz; sum += r.v / hz; if (!isFinite(r.x + r.v + r.dir)) break; }
  return { done: r.done, time: +r.time.toFixed(2), top: +(r.top * 3.6).toFixed(0), avg: +(sum / t * 3.6).toFixed(0), misses: r.misses, flow: +r.flow.toFixed(2), log, why };
}
const a = run(DEFAULTS, 120), b = run(DEFAULTS, 240);
console.log(JSON.stringify(a)); 
check(a.done && a.misses === 0, `ボットがノーミス完走 ${a.time}s 最高${a.top}km/h`);
check(Math.abs(a.time - b.time) < 3, `刻み幅に依存しない (120Hz ${a.time}s / 240Hz ${b.time}s)`);
const tuckOnly = run(DEFAULTS, 120, (r, P) => ({ ...botInput(r, P), slide: false, brake: 0, tuck: 1 }));
console.log('常にタック:', JSON.stringify(tuckOnly)); check(tuckOnly.misses > 0, '減速しないと転倒する');
const idle = run(DEFAULTS, 120, () => ({ steer: 0, tuck: 0, brake: 0, slide: false })); console.log('無操作:', idle.done, idle.misses);
if (T.cuts.length) {
  for (const c of T.cuts) console.log(`近道 ${c.F * 2}→${c.M * 2}m: ${(c.M - c.F) * 2}m が ${(c.b - c.a) * 2}m  最大勾配 ${(c.max * 100).toFixed(0)}%  最小半径 ${(1 / Math.max(...T.k.slice(c.a, c.b).map(Math.abs))).toFixed(0)}m  分岐 ${c.decide}`);
  const s = run(DEFAULTS, 120, (r, P) => botInput(r, P, true)); console.log('近道:', JSON.stringify(s));
  check(s.done && s.log.cut === T.cuts.length, `近道をすべて通れる ${s.time}s（本線 ${a.time}s）`);
}
check(Math.max(...[...T.k].slice(0, T.n).map((k, i) => Math.abs(k) * (T.half[i] + T.edge[i]))) < 0.5, 'カーブ内側に余裕がある');
}
process.exit(bad ? 1 : 0);

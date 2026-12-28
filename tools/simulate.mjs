// コース形状の検査と、ボットによる完走シミュレーション:  npm test
import { track as T, DS, setCourse, rideY } from '../src/track.js';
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
const BOT = { ...DEFAULTS, noAssist: 0 };      // ボットは補助つき前提。ゲーム内のデモ走行と同じ条件
const a = run(BOT, 120), b = run(BOT, 240);
console.log(JSON.stringify(a)); 
check(a.done && a.misses === 0, `ボットがノーミス完走 ${a.time}s 最高${a.top}km/h`);
check(Math.abs(a.time - b.time) < 3, `刻み幅に依存しない (120Hz ${a.time}s / 240Hz ${b.time}s)`);
const tuckOnly = run({ ...BOT, slipTime: 5 }, 120, (r, P) => ({ ...botInput(r, P), slide: false, brake: 0, tuck: 1 }));
console.log('常にタック:', JSON.stringify(tuckOnly)); check(tuckOnly.misses > 0, '減速しないと転倒する');
const SLIP = { ...DEFAULTS, traffic: 0, obstacles: 0 };      // 傾け続けて滑る設定
for (const P of [SLIP, { ...SLIP, slipTime: 5 }]) { let t = 0, at = 0; const i = T.k.slice(0, T.n - 100).findIndex((k, i) => i > 60 && k > 0.008), r = newRun(i * DS, 15); for (; t < 1 && !at; t += 1 / 120) step(r, { steer: 1, tuck: 0, brake: 0, slide: false }, P, 1 / 120, e => { if (e === 'slip') at = t; });
  const w = r.wobble; for (t = 0; t < 0.2; t += 1 / 120) step(r, { steer: 0, tuck: 0, brake: 0, slide: false }, P, 1 / 120); if (P === SLIP) check(Math.abs(at - P.slipTime) < 0.05 && w < 0.05 && !r.sliding, `傾け続けると${at.toFixed(2)}秒でスライドに移り、戻すと終わる`); else check(!at, '5にすると傾け続けてもスライドしない'); }
const idle = run(DEFAULTS, 120, () => ({ steer: 0, tuck: 0, brake: 0, slide: false })); console.log('無操作:', idle.done, idle.misses);
{ // 全切りスイッチ: 無入力なら、カーブでもスライド中でも向きが変わらない
  const i = T.k.slice(0, T.n - 100).reduce((b, k, i, a) => i > 60 && Math.abs(k) > Math.abs(a[b]) ? i : b, 61), turn = (P, air, slide) => { const r = newRun(i * DS - 4, 15), d = r.dir; r.slideDir = 1; if (air) { r.air = 3; r.vy = 0; r.y = T.y[i] + 3; } for (let t = 0; t < 0.15; t += 1 / 120) step(r, { steer: 0, tuck: 0, brake: 0, slide }, P, 1 / 120); return Math.abs(r.dir - d); };
  const off = { ...DEFAULTS, noAssist: 1, traffic: 0, obstacles: 0, slideTurn: 0, slideHook: 0 }, on = { ...off, noAssist: 0 };
  check(turn(off) < 1e-9 && turn(off, true) < 1e-9 && turn(off, false, true) < 1e-9 && turn(on) > 1e-4 && turn(on, true) > 1e-3, 'アシスト全切りで道なりに向かない');
}
{ // 同じ時間だけ横を向いたときの減速を比べる
  const i = T.k.slice(0, T.n - 100).findIndex((k, i) => i > 60 && k > 0.008), P = SLIP, lost = slide => { const r = newRun(i * DS, 20); let t0 = 0, v0 = 0; for (let t = 0; t < 1.1; t += 1 / 120) { step(r, { steer: 1, tuck: 0, brake: 0, slide: slide && t > 0.49 }, P, 1 / 120); if (r.sliding && !t0) { t0 = t; v0 = r.v; } if (t0 && t - t0 > 0.4) break; } return v0 - r.v; };
  const a = lost(false), b = lost(true); check(b > 0 && a < b * 0.7, `滑り出しの減速はスライドより小さい (0.4秒で ${(a * 3.6).toFixed(1)} / ${(b * 3.6).toFixed(1)} km/h)`);
}
if (T.jumps.length) { // 空中アクション: 全部の段差で、押しっぱなしは無反応・早く押せば成功・遅いフリップは失敗・着地後は離すまで滑らない
  const P = { ...BOT, traffic: 0, obstacles: 0 }, fly = (js, make) => { const r = newRun(js - 30, 18), ev = []; r.x = r.f.x; r.z = r.f.z; let t = 0, up = 0, slid = false; for (; t < 4 && r.mode === 'ride' && !(up && r.air === 0); t += 1 / 120) { if (r.air > 0) up += 1 / 120; step(r, { ...botInput(r, P, true), slide: false, ...make(up, r) }, P, 1 / 120, (e, v) => /trick|land/.test(e) && ev.push(e === 'trickOk' ? v.kind : e)); }
    if (r.mode === 'ride') { for (t = 0; t < 0.1; t += 1 / 120) step(r, { steer: 0, tuck: 0, brake: 0, slide: true }, P, 1 / 120); slid = r.sliding; } return { ev: ev.join(), r, slid, up }; };
  const js = T.jumps.map(j => j[0]), all = f => js.every(f);
  check(all(j => fly(j, up => up > 0 ? { steer: 0 } : {}).ev === 'land'), '空中で何も押さなければ普通のジャンプ');
  check(all(j => fly(j, up => up > 0 ? { steer: up > 0.1 && up < 0.3 ? 1 : 0 } : {}).ev === 'trick,grab,land'), `つかむ: ${js.length}か所すべて成功`);
  check(all(j => { const q = fly(j, up => up > 0 ? { steer: 0, slide: up > 0.1 } : {}); return q.ev === 'trick,flip,land' && !q.slid; }), '回す: すべて成功。着地後も離すまで滑らない');
  check(all(j => !/flip|grab/.test(fly(j, () => ({ slide: true })).ev)), '踏み切り前から押しっぱなしなら出ない');
  check(js.some(j => /trickMiss/.test(fly(j, (up, r) => ({ ...(up > 0 && { steer: 0 }), slide: r.vy < 0 && r.air > 0 && r.air < 0.1 && up > 0.2 })).ev)), '遅すぎる回転は失敗になる');
  for (const cut of T.cuts.length ? [false, true] : [false]) { const s = run(BOT, 120, (r, P) => { const o = botInput(r, P, cut); return r.air > 0 ? { ...o, slide: r.airT > 0.05 } : o; }); const n = s.log.trickOk || 0; if (s.log.jump) check(s.done && s.misses === 0 && n > 0 && n === s.log.jump, `${cut ? '裏道' : '本線'}の段差すべてで板を回して完走 ${n}/${s.log.jump}回 ${s.time}s`); }
}
if (T.cuts.length) {
  for (const c of T.cuts) console.log(`近道 ${c.F * 2}→${c.M * 2}m: ${(c.M - c.F) * 2}m が ${(c.b - c.a) * 2}m  最大勾配 ${(c.max * 100).toFixed(0)}%  最小半径 ${(1 / Math.max(...T.k.slice(c.a, c.b).map(Math.abs))).toFixed(0)}m  分岐 ${c.decide}`);
  const s = run(BOT, 120, (r, P) => botInput(r, P, true)); console.log('近道:', JSON.stringify(s));
  let dy = 0, dd = 0, n = 0; const P = { ...DEFAULTS, noAssist: 1, traffic: 0, obstacles: 0 };      // 乗り換えの瞬間に、道へ吸い付かない
  for (const c of T.cuts) for (const v of [14, 18, 22]) { const r = newRun(c.F * DS - 6, v); for (let t = 0, on = 0; t < 6 && !on && r.mode === 'ride'; t += 1 / 120) { const y = rideY(r), d = r.dir; step(r, { steer: 0, tuck: 0, brake: 0, slide: false }, P, 1 / 120, e => { if (e === 'cut') on = 1; }); if (on) { n++; dy = Math.max(dy, Math.abs(rideY(r) - y)); dd = Math.max(dd, Math.abs(r.dir - d)); } } }
  check(n > 0 && dy < 0.15 && dd < 0.02, `裏道に乗り換えても高さと向きが飛ばない (${n}回 最大 ${(dy * 100).toFixed(0)}cm ${(dd * 57.3).toFixed(1)}°)`);
  check(s.done && s.misses === 0 && s.log.cut === T.cuts.length, `近道をすべて通れる ${s.time}s（本線 ${a.time}s）`);
}
check(Math.max(...[...T.k].slice(0, T.n).map((k, i) => Math.abs(k) * (T.half[i] + T.edge[i]))) < 0.5, 'カーブ内側に余裕がある');
}
process.exit(bad ? 1 : 0);

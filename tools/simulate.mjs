// コース形状の検査と、ボットによる完走シミュレーション:  npm test
import { track as T, DS, setCourse, rideY, limit } from '../src/track.js';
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
  const r = newRun(), log = {}; r.seed = 1; let t = 0, sum = 0; const why = [];
  while (!r.done && t < 400) { step(r, input(r, P), P, 1 / hz, (e, v) => { log[e] = (log[e] || 0) + 1; if (e === 'bail' || e === 'scrape') why.push(`${v}@${r.s | 0}`); }); t += 1 / hz; sum += r.v / hz; if (!isFinite(r.x + r.v + r.dir)) break; }
  return { done: r.done, time: +r.time.toFixed(2), top: +(r.top * 3.6).toFixed(0), avg: +(sum / t * 3.6).toFixed(0), misses: r.misses, flow: +r.flow.toFixed(2), log, why };
}
const BOT = { ...DEFAULTS, noAssist: 0 };      // ボットは補助つき前提。ゲーム内のデモ走行と同じ条件
const a = run(BOT, 120), b = run(BOT, 240);
console.log(JSON.stringify(a)); 
check(a.done && a.misses === 0, `ボットがノーミス完走 ${a.time}s 最高${a.top}km/h`);
check(Math.abs(a.time - b.time) < 3, `刻み幅に依存しない (120Hz ${a.time}s / 240Hz ${b.time}s)`);
const tuckOnly = run(BOT, 120, (r, P) => ({ ...botInput(r, P), dig: 0, brake: 0, tuck: 1 }));
console.log('常にタック:', JSON.stringify(tuckOnly)); check(tuckOnly.misses > 0 || (tuckOnly.log.scrape || 0) > (a.log.scrape || 0), '減速しないと接触か転倒が増える');
const CLEAN = { ...DEFAULTS, traffic: 0, obstacles: 0, invincible: 1 };
{ // 板の傾き: 遅ければ曲がるだけでは滑らない。踏み込むほど早く滑り、よく曲がる。戻すと終わる
  const i = T.k.slice(0, T.n - 100).findIndex((k, i) => i > 60 && k > 0.008), go = (v, dig, sec = 1.6) => { const r = newRun(i * DS, v); let at = 0, t = 0; for (; t < sec && !at; t += 1 / 120) { r.v = v; step(r, { steer: 1, tuck: 0, brake: 0, dig }, CLEAN, 1 / 120, e => { if (e === 'slide') at = t; }); } return { at, r }; };
  const slow = go(14, 0), fast = go(28, 0), half = go(20, 0.5), full = go(20, 1); check(!slow.at && fast.at > 0.3 && half.at > full.at && full.at > 0.1 && half.at < fast.at, `滑り出すまで: 50km/hで曲がるだけ=滑らない / 101km/hで曲がるだけ=${fast.at.toFixed(2)}秒 / 72km/hで半分踏み込む=${half.at.toFixed(2)}秒 / 全部=${full.at.toFixed(2)}秒`);
  const yaw = dig => { const r = newRun(i * DS, 12), d = r.dir; for (let t = 0; t < 0.15; t += 1 / 120) step(r, { steer: 1, tuck: 0, brake: 0, dig }, { ...CLEAN, slideTilt: 90 }, 1 / 120); return Math.abs(r.dir - d); }; check(yaw(1) > yaw(0) * 1.03, `踏み込むと、滑り出す前でもよく曲がる (${(yaw(1) / yaw(0)).toFixed(2)}倍)`);
  const r = full.r; for (let t = 0; t < 0.2; t += 1 / 120) step(r, { steer: 0, tuck: 0, brake: 0, dig: 0 }, CLEAN, 1 / 120); check(!r.sliding, '戻すと終わる');
}
const idle = run(DEFAULTS, 120, () => ({ steer: 0, tuck: 0, brake: 0, dig: 0 })); console.log('無操作:', idle.done, idle.misses);
{ // 全切りスイッチ: 無入力なら、カーブでもスライド中でも向きが変わらない
  const i = T.k.slice(0, T.n - 100).reduce((b, k, i, a) => i > 60 && Math.abs(k) > Math.abs(a[b]) ? i : b, 61), turn = (P, air, slide) => { const r = newRun(i * DS - 4, 15), d = r.dir; r.slideDir = 1; if (air) { r.air = 3; r.vy = 0; r.y = T.y[i] + 3; } for (let t = 0; t < 0.15; t += 1 / 120) step(r, { steer: 0, tuck: 0, brake: 0, dig: +slide }, P, 1 / 120); return Math.abs(r.dir - d); };
  const off = { ...DEFAULTS, noAssist: 1, traffic: 0, obstacles: 0, slideTurn: 0, slideHook: 0 }, on = { ...off, noAssist: 0 };
  check(turn(off) < 1e-9 && turn(off, true) < 1e-9 && turn(off, false, true) < 1e-9 && turn(on) > 1e-4 && turn(on, true) > 1e-3, 'アシスト全切りで道なりに向かない');
}
{ // 同じ時間だけ横を向いたときの減速を比べる
  const i = T.k.slice(0, T.n - 100).findIndex((k, i) => i > 60 && k > 0.008), lost = dig => { const r = newRun(i * DS, 30); let t0 = 0, v0 = 0; for (let t = 0; t < 2; t += 1 / 120) { step(r, { steer: 1, tuck: 0, brake: 0, dig }, CLEAN, 1 / 120); if (r.sliding && !t0) { t0 = t; v0 = r.v; } if (t0 && t - t0 > 0.4) break; } return v0 - r.v; };
  const a = lost(0), b = lost(1); check(b > 0 && a < b * 0.8, `曲がるだけで滑ったときの減速は、踏み込んだときより小さい (0.4秒で ${(a * 3.6).toFixed(1)} / ${(b * 3.6).toFixed(1)} km/h)`);
}
if (T.jumps.length) { // 空中アクション: 全部の段差で、押しっぱなしは無反応・早く押せば成功・遅いフリップは失敗・着地後は離すまで滑らない
  const P = { ...BOT, traffic: 0, obstacles: 0 }, fly = (js, make) => { const r = newRun(js - 30, 18), ev = []; r.x = r.f.x; r.z = r.f.z; let t = 0, up = 0, slid = false; for (; t < 4 && r.mode === 'ride' && !(up && r.air === 0); t += 1 / 120) { if (r.air > 0) up += 1 / 120; step(r, { ...botInput(r, P, true), dig: 0, ...make(up, r) }, P, 1 / 120, (e, v) => /trick|land/.test(e) && ev.push(e === 'trickOk' ? v.kind : e)); }
    if (r.mode === 'ride') { for (t = 0; t < 0.8; t += 1 / 120) step(r, { steer: 1, tuck: 0, brake: 0, dig: 1 }, P, 1 / 120); slid = r.sliding; } return { ev: ev.join(), r, slid, up }; };
  { // 空中制御と、端の判定。左右に振った着地位置の差・向きの差と、端のすぐ外へ降りたとき
    const j = T.jumps[0][0], land = (st, trick) => { const r = newRun(j - 14, 22); r.x = r.f.x; r.z = r.f.z; let up = 0; for (let t = 0; t < 4 && !(up && r.air === 0); t += 1 / 120) { if (r.air > 0) up += 1 / 120; step(r, { steer: up > 0 ? st : 0, tuck: 0, brake: 0, dig: +(trick && up > 0.05) }, { ...P, noAssist: 1, invincible: 1 }, 1 / 120); } return r; };
    for (const tr of [false, true]) { const L = land(-1, tr), R = land(1, tr); check(R.lat - L.lat > 1.5, `空中で左右に動ける${tr ? '（板を回しながら）' : ''}: 着地の差 ${(R.lat - L.lat).toFixed(1)}m`); }
    for (const c of T.cuts) for (const s of [-1, 1]) { const q = (c.a + c.b) >> 1, type = (s < 0 ? T.left : T.right)[q]; if (type !== 'o' && type !== 'v') continue;
      const drop = out => { const r = newRun(q * DS, 14); const lat = s * (limit(q, s) + out); r.x = r.f.x - Math.cos(r.f.h) * lat; r.z = r.f.z + Math.sin(r.f.h) * lat; r.lat = r.f.lat = lat; r.air = 0.6; r.y = rideY(r) + 0.6; r.vy = -r.f.grade * 14; let ev = '', air = 0; for (let t = 0; t < 1.2 && r.mode === 'ride'; t += 1 / 120) step(r, { steer: 0, tuck: 0, brake: 0, dig: 0 }, { ...P, noAssist: 1 }, 1 / 120, (e, v) => { if (e === 'land') air = 1; if (/save|bail/.test(e)) { ev += e + ' '; if (e === 'bail' && !air) ev += '空中で判定'; } }); return ev; };
      const a = drop(type === 'v' ? 0.6 : 1), b = drop(4); check(/^save/.test(a) && !/空中/.test(a + b) && /^bail/.test(b), `端の判定は着地してから (${type}, ${s < 0 ? '左' : '右'}): 少し外=${a.trim()} 大きく外=${b.trim()}`); }
  }
  const js = T.jumps.map(j => j[0]), all = f => js.every(f);
  check(all(j => fly(j, up => up > 0 ? { steer: 0 } : {}).ev === 'land'), '空中で何も押さなければ普通のジャンプ');
  check(all(j => fly(j, up => up > 0 ? { steer: up > 0.1 && up < 0.3 ? 1 : 0 } : {}).ev === 'trick,grab,land'), `つかむ: ${js.length}か所すべて成功`);
  check(all(j => { const q = fly(j, up => up > 0 ? { steer: 0, dig: +(up > 0.1) } : {}); return q.ev === 'trick,flip,land' && !q.slid; }), '回す: すべて成功。着地後も離すまで滑らない');
  check(all(j => !/flip|grab/.test(fly(j, up => ({ dig: 1, ...(up > 0 && { steer: 0 }) })).ev)), '踏み切り前から押しっぱなしなら出ない');
  check(js.some(j => /trickMiss/.test(fly(j, (up, r) => ({ ...(up > 0 && { steer: 0 }), dig: +(r.vy < 0 && r.air > 0 && r.air < 0.1 && up > 0.2) })).ev)), '遅すぎる回転は失敗になる');
  for (const cut of T.cuts.length ? [false, true] : [false]) { const s = run(BOT, 120, (r, P) => { const o = botInput(r, P, cut); return r.air > 0 ? { ...o, dig: +(r.airT > 0.05) } : o; }); const n = s.log.trickOk || 0; if (s.log.jump) check(s.done && s.misses === 0 && n > 0 && n === s.log.jump, `${cut ? '裏道' : '本線'}の段差すべてで板を回して完走 ${n}/${s.log.jump}回 ${s.time}s`); }
}
if (T.cuts.length) {
  for (const c of T.cuts) console.log(`近道 ${c.F * 2}→${c.M * 2}m: ${(c.M - c.F) * 2}m が ${(c.b - c.a) * 2}m  最大勾配 ${(c.max * 100).toFixed(0)}%  最小半径 ${(1 / Math.max(...T.k.slice(c.a, c.b).map(Math.abs))).toFixed(0)}m  分岐 ${c.decide}`);
  const s = run(BOT, 120, (r, P) => botInput(r, P, true)); console.log('近道:', JSON.stringify(s));
  let dy = 0, dd = 0, n = 0; const P = { ...DEFAULTS, noAssist: 1, traffic: 0, obstacles: 0 };      // 乗り換えの瞬間に、道へ吸い付かない
  for (const c of T.cuts) for (const v of [14, 18, 22]) { const r = newRun(c.F * DS - 6, v); for (let t = 0, on = 0; t < 6 && !on && r.mode === 'ride'; t += 1 / 120) { const y = rideY(r), d = r.dir; step(r, { steer: 0, tuck: 0, brake: 0, dig: 0 }, P, 1 / 120, e => { if (e === 'cut') on = 1; }); if (on) { n++; dy = Math.max(dy, Math.abs(rideY(r) - y)); dd = Math.max(dd, Math.abs(r.dir - d)); } } }
  check(n > 0 && dy < 0.15 && dd < 0.02, `裏道に乗り換えても高さと向きが飛ばない (${n}回 最大 ${(dy * 100).toFixed(0)}cm ${(dd * 57.3).toFixed(1)}°)`);
  check(s.done && s.misses === 0 && s.log.cut === T.cuts.length, `近道をすべて通れる ${s.time}s（本線 ${a.time}s）`);
}
check(Math.max(...[...T.k].slice(0, T.n).map((k, i) => Math.abs(k) * (T.half[i] + T.edge[i]))) < 0.5, 'カーブ内側に余裕がある');
}
process.exit(bad ? 1 : 0);

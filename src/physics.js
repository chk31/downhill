// 走りの本体。描画に依存しないので node でも回せる (tools/simulate.mjs)
import { track, frame, locate, overrun, sideType, beside, rideY, progress, cutAt, START } from './track.js';
import { follow } from './params.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = (r, dt) => 1 - Math.exp(-r * dt);
const G = 9.81;

/** その地点で使えるグリップ。電脳コースの深いバンクは体を支えてくれる */
export const gripAt = (f, P) => P.grip + Math.max(0, Math.abs(f.bank) - 0.09) * G * 3;
const SIZE = { small: [1.5, 0.75], car: [2.1, 1.15] };     // 当たり判定 [前後, 左右]

/** この先のコーナーを今の速度のまま立ち姿勢で曲がれないとき、超過分 (m/s) を返す */
export function overspeed(r, P) {
  let over = 0;
  for (let d = 0; d < 6 + r.v * 1.3; d += 5) { const f = frame(r.s + d); over = Math.max(over, r.v - Math.sqrt(gripAt(f, P) * 0.8 / Math.max(1e-4, Math.abs(f.k) * (1 - follow(P, 'assist'))))); }
  return over;
}

export function newRun(s = START, v = 5) {
  const f = frame(s), lat = -0.35 * f.half, C = track.course;
  return {
    x: f.x - Math.cos(f.h) * lat, z: f.z + Math.sin(f.h) * lat, dir: f.h, v, s, p: progress(s), cuts: 0, lat, idx: f.i, f,
    lean: 0, beta: 0, tuck: 0, brake: 0, push: 0, sliding: false, slip: false, soft: false, hold: 0, holdDir: 1, slideDir: 1, wobble: 0, flow: 0, latAcc: 0, acc: 0,
    trick: null, tricks: 0, tryIn: { slide: true, dir: 0 }, held: false, air: 0, y: 0, vy: 0, airT: 0, land: 0, stair: false, aid: 1,
    mode: 'ride', bail: 0, safe: 0, off: false, time: 0, misses: 0, top: 0, near: 0, dist: 0, splits: [], started: false, done: false,
    cars: C.cars.map(c => ({ trig: c[0], ahead: c[1], v: c[2], on: false, gone: false, s: 0, lat: 0, side: c[2] > 0 ? -1 : 1, passed: false, small: frame(c[0] + c[1]).half < 4 })),
    cones: C.cones.flatMap(([cs, a, b, n]) => Array.from({ length: n }, (_, i) => ({ s: cs + i * 2.2, lat: (a + (b - a) * i / (n - 1)) * frame(cs + i * 2.2).half / 4.6, hit: false, passed: false }))),
  };
}

export function place(r, s, v) {
  const f = frame(s), lat = -0.26 * f.half;
  Object.assign(r, { x: f.x - Math.cos(f.h) * lat, z: f.z + Math.sin(f.h) * lat, dir: f.h, v, s: f.s, p: progress(f.s), lat, idx: f.i, f, lean: 0, beta: 0,
    sliding: false, slip: false, soft: false, hold: 0, wobble: 0, mode: 'ride', bail: 0, fall: false, air: 0, land: 0, safe: 1.5 });
}

/** 1ステップ進める。inp: {steer:-1..1, tuck, brake:0..1, slide:bool}  emit(name, value) */
export function step(r, inp, P, dt, emit = () => {}) {
  const f = r.f;
  if (r.started && !r.done) r.time += dt;
  r.safe = Math.max(0, r.safe - dt); r.land = Math.max(0, r.land - dt * 3);
  traffic(r, P, dt, emit);

  if (r.mode === 'bail') {
    r.bail += dt; r.air = Math.max(0, r.air - 7 * dt); r.v *= Math.exp(-2.6 * dt); r.tuck = r.brake = r.push = 0; r.latAcc = 0;
    move(r, dt); const { gone } = overrun(r); if (!r.fall && gone > 0) shift(r, r.lat - Math.sign(r.lat) * Math.min(gone, 6 * dt));
    if (r.bail >= P.bailTime) {
      for (const c of r.cars) if (c.on && Math.abs(c.s - r.p) < 70) { c.on = false; c.gone = true; }
      for (const c of r.cones) if (Math.abs(c.s - r.p) < 40) c.hit = c.passed = true;
      place(r, r.s, P.respawnSpeed); emit('respawn');
    }
    return;
  }

  // ---- 姿勢 ----
  const steer = clamp(inp.steer, -1, 1);
  const pushing = inp.tuck > 0.3 && r.v < P.pushMax && !inp.slide;
  r.push += ((pushing ? 1 : 0) - r.push) * ease(8, dt);
  r.brake += ((inp.brake || 0) - r.brake) * ease(10, dt);
  r.tuck += ((r.sliding || pushing || inp.brake > 0.3 ? 0 : inp.tuck) - r.tuck) * ease(P.tuckRate, dt);
  r.lean += (steer - r.lean) * ease(Math.abs(steer) > Math.abs(r.lean) || steer * r.lean < 0 ? P.leanRate : P.leanReturn, dt);

  // 裏道へ入るところでは、道なりの補助を本線側にも裏道側にも効かせない
  const alone = P.noAssist || entering(r); r.aid = alone ? 0 : Math.min(1, r.aid + dt * 1.5);      // 入り切ったあとも、じわっと戻す
  const aid = key => P[key] * r.aid;

  // 空中で押したスライドはアクションになる。着地後も、いちど離すまで滑らない
  const wantSlide = trick(r, inp, steer, P, dt, emit);

  // ---- スライド ----
  const v = Math.max(r.v, 0.1), maxB = P.slideAngle * Math.PI / 180;
  // 傾け続けると hold がたまり、1でスライドに移る。戻すと回復し、スライドも終わる
  if (r.slip && (wantSlide || steer * r.slideDir < 0.3 || r.v < P.slideMin)) { r.slip = false; r.hold = 0.3; }
  const press = Math.max(0, Math.abs(steer) - 0.35) / 0.65;
  if (press > 0 && Math.sign(steer) !== r.holdDir) { r.holdDir = Math.sign(steer); r.hold *= 0.4; }      // 切り返せばほぼ仕切り直し
  if (r.sliding || r.air > 0) r.hold = r.slip ? 1 : Math.max(0, r.hold - dt * 4);
  else if (press > 0 && steer * r.lean > 0 && r.v > P.slipMin && P.slipTime < 5) r.hold = Math.min(1, r.hold + press * dt / P.slipTime);
  else r.hold = Math.max(0, r.hold - dt * P.slipRecover / P.slipTime);
  if (r.hold >= 1 && !r.slip && !r.sliding && !wantSlide) {
    r.slip = r.sliding = true; r.slideDir = Math.sign(steer); r.wobble = Math.min(0.8, r.wobble + P.slipWobble); emit('slip');
  }
  if (wantSlide && !r.sliding && r.v > P.slideMin) {
    r.sliding = true; r.slideDir = Math.abs(steer) > 0.15 ? Math.sign(steer) : Math.abs(r.lean) > 0.1 ? Math.sign(r.lean) : alone ? r.slideDir : f.k < 0 ? -1 : 1;
    emit('slide');
  }
  if (r.sliding && (!(wantSlide || r.slip) || r.v < P.slideMin * 0.6)) r.sliding = false;
  let turn = 0;                               // 右向きの旋回速度 rad/s
  if (r.sliding) {
    const s = steer * r.slideDir;             // 進行と逆へ切ると角度が浅くなり、そのまま逆スライドへ振り返せる
    if (s < -0.5 && Math.abs(r.beta) < 0.3) r.slideDir *= -1;
    r.beta += (r.slideDir * maxB * (0.55 + 0.45 * s) - r.beta) * ease(P.slideIn, dt);
  } else {
    const d = r.beta * ease(P.slideOut, dt);
    r.beta -= d; r.dir -= d * P.slideHook;
  }
  const sb = Math.sin(r.beta);
  if (r.slip) r.soft = true; else if (r.sliding || Math.abs(sb) < 0.03) r.soft = false;      // 傾けて入ったスライドは、板が戻りきるまで減速が弱い

  // ---- 旋回 ----
  const flying = r.air > 0; r.stair = !flying && !!track.stair[r.idx];
  const gripA = gripAt(f, P) * (r.stair ? P.stairGrip : 1) * (1 - r.tuck * (1 - P.tuckGrip)) * (r.sliding ? 0.5 : 1);
  const rel = -(r.dir - f.h);                 // 道に対する向き（右+）
  const carve = r.lean * Math.min(P.turnRate * Math.min(1, v / 3), gripA / v);
  const guide = aid('assist') * f.k * r.v * Math.max(0, Math.cos(rel));
  const cap = P.slideTurn * (r.slip ? P.slipTurn : 1) * Math.abs(sb) / Math.max(v, 4);
  if (r.sliding) {
    // 補助: 左右入力を「道に対する向き」として扱う。入力なしなら道なりに流れ、cap を超える速度では外へふくらむ
    const kv = f.k * r.v * Math.max(0, Math.cos(rel)), want = kv + (steer * P.slideSteer * Math.PI / 180 - rel) * 3.5;
    const toward = want * r.beta >= 0 ? cap : cap * 0.4;       // 板の向きと逆へは曲がりにくい
    const auto = clamp(want, -toward, toward), manual = carve + cap * Math.sign(sb) + guide;
    const mix = aid('slideAssist') * (r.slip ? P.slipAssist : 1) * Math.min(1, Math.abs(sb) / 0.5);  // 板が横を向くにつれて補助へ移る
    turn = manual + (auto - manual) * mix;
  } else turn = carve + cap * Math.sign(sb) * (1 - aid('slideAssist')) + guide;
  if (flying) turn = turn * P.airControl + r.aid * f.k * r.v * (1 - P.airControl);      // 空中では道なりに流れる
  r.dir -= turn * dt; r.latAcc = turn * r.v;

  // ---- 加減速 ----
  const drag = (P.dragStand + (P.dragTuck - P.dragStand) * r.tuck) * (1 - r.flow * P.flowCut);
  let a = G * f.grade * Math.cos(rel) * P.slopeMul * (track.course.pull || 1) - P.rolling - drag * r.v * r.v;
  a -= P.slideFriction * (r.soft ? P.slipFriction : 1) * Math.abs(sb) + P.carveScrub * Math.abs(r.lean) * gripA + P.brake * r.brake;
  if (r.stair) a -= P.stairDrag;
  if (flying) a = -drag * r.v * r.v;
  if (pushing && !flying) a += P.pushAccel;
  const by = beside(r), out = by ? Math.min(by.own, by.other) : /[fg]/.test(sideType(r.idx, r.lat < 0 ? -1 : 1)) ? 0 : Math.abs(r.lat) - f.half;
  r.off = !flying && out > 0.35;
  if (r.off) a -= P.offroadDrag * Math.min(1, r.v / 8);
  r.acc = a; r.v = Math.max(0, r.v + a * dt); r.top = Math.max(r.top, r.v);

  const s0 = r.s, g0 = f.grade; move(r, dt); fork(r, emit); jump(r, P, dt, s0, g0, emit);
  if (r.stair && r.wobble < 0.8) r.wobble = Math.min(0.8, r.wobble + dt * P.stairWobble * (r.v / 20) * (0.6 + Math.abs(r.lean)));

  // ---- ふらつき ----
  const over = Math.max(0, r.v - P.wobbleStart) / 10;
  r.wobble += dt * (P.wobbleGain * over * (1 - r.tuck) * (0.4 + Math.abs(r.lean)) + (r.off ? P.offroadWobble * r.v : 0) - P.wobbleDecay * (r.off ? 0 : 1 + r.brake + Math.abs(sb)) * (r.tuck > 0.5 || over === 0 || r.sliding ? 1 : 0.15));
  if (r.slip && P.slipGrow > 0) r.wobble += dt * (P.slipGrow + P.wobbleDecay * (1 + r.brake + Math.abs(sb)));
  r.wobble = clamp(r.wobble, 0, 1);
  if (r.wobble >= 1) return crash(r, P, emit, r.slip ? '傾けすぎて転倒' : r.off ? '路肩でバランスを崩した' : 'スピードウォブル');

  // ---- レール・壁 ----
  const side = Math.sign(r.lat) || 1, { gone, type, h: wh } = overrun(r);
  if (gone > 0) {
    const rl = -(r.dir - wh), vn = r.v * Math.sin(rl) * side, open = type === 'o' || type === 'v', W = track.course.words;
    shift(r, side * (gone > 0.15 ? Math.abs(r.lat) - 4 * dt : Math.abs(r.lat) - gone - 0.03));      // 大きくはみ出していても、瞬間移動はさせない
    if (vn > P.crashSpeed || open || gone > 0.6) { if (crash(r, P, emit, type === 'v' ? '落下' : open ? 'コースアウト' : gone > 0.6 ? '分かれ目に激突' : W[type] || W.r)) { r.fall = type === 'v'; return; } }
    if (vn > 0) {
      r.dir = wh + rl * 0.35 * (Math.abs(rl) < 1.5 ? 1 : 0); r.v *= 1 - P.scrape;
      r.wobble = Math.min(0.8, r.wobble + 0.2); if (r.flow > 0.02 || vn > 1) emit('scrape', side); r.flow = 0;
    }
  }

  // ---- フロー・計測 ----
  if (r.v > P.flowMin && !r.off) r.flow = Math.min(1, r.flow + P.flowGain * (r.v / 25) * dt * (r.sliding ? 1.6 : 1));
  else r.flow = Math.max(0, r.flow - 0.06 * dt);
  if (!r.started && r.p > START + 6) { r.started = true; emit('start'); }
  for (let i = r.splits.length; i < 3 && r.p > START + (track.finish - START) * (i + 1) / 4; i++) { r.splits.push(r.time); emit('split', i); }
  if (!r.done && r.p >= track.finish) { r.done = true; emit('finish'); }
}

/** 裏道へ入る途中か。本線の路面から裏道側へ出てから、2本の道が離れきるまで */
function entering(r) {
  if (r.idx < track.n) return Math.abs(r.lat) > track.half[r.idx] && sideType(r.idx, Math.sign(r.lat) || 1) === 'f';
  const c = cutAt(r.idx); return !!c && r.idx - c.a < 40 && !!track.sep[r.idx];
}
/** 2本の道が離れたら、近い方の路面を基準にする。位置・向き・高さは変えない。終わりまで走った裏道は locate が本線に戻す */
function fork(r, emit) {
  if (sideType(r.idx, r.lat < 0 ? -1 : 1) !== 'g') return; const b = beside(r); if (!b || b.other >= b.own) return;
  const from = r.idx; locate(r.x, r.z, b.j, r.f); r.s = r.f.s; r.lat = r.f.lat; r.idx = r.f.i; r.p = progress(r.s);
  const c = from < track.n && cutAt(r.idx); if (c && r.idx - c.a < 40) { r.cuts++; emit('cut'); }
}
/** 空中アクション。スライド = 板を回す / 画面をタップ・左右キー = 板をつかんで裏を見せる。押した瞬間だけ反応する */
const FLIP = 0.42;
function trick(r, inp, steer, P, dt, emit) {
  const was = r.tryIn, dir = steer > 0.35 ? 1 : steer < -0.35 ? -1 : 0, slide = inp.slide && !was.slide, tap = dir && dir !== was.dir; r.tryIn = { slide: !!inp.slide, dir };
  if (!inp.slide) r.held = false;
  if (r.air > 0) {
    const t = r.trick, d = dir || (r.lean < 0 ? -1 : 1); if (slide) r.held = true;
    if ((slide || tap) && (!t || (t.kind === 'flip' && t.t >= FLIP) || (slide && t.kind === 'grab' && t.t < 0.2))) {      // 指をずらす途中の「つかむ」は「回す」に変えられる
      if (!t) r.vy += P.trickPop; r.trick = { kind: slide ? 'flip' : 'grab', dir: d, t: 0, u: 0, n: t && t.kind === 'flip' ? t.n + 1 : 1 }; emit('trick', r.trick.kind);
    }
    if (r.trick) { r.trick.t += dt; r.trick.u = Math.min(1, r.trick.t / FLIP); }
  }
  return inp.slide && !r.held;
}
function landTrick(r, P, emit) {
  const t = r.trick; r.trick = null; if (!t) return;
  if (t.kind === 'flip' && t.u < 0.65) { r.wobble = Math.min(0.85, r.wobble + P.trickFail); emit('trickMiss'); return; }
  r.tricks++; r.flow = Math.min(1, r.flow + P.trickFlow * t.n); emit('trickOk', t);
}
/** 段差で飛び出し、落ちてくる路面に追いつくまで空中にいる */
function jump(r, P, dt, s0, g0, emit) {
  const ground = rideY(r);
  if (r.air > 0) {
    r.vy -= G * P.jumpGravity * dt; r.y += r.vy * dt; r.airT += dt; r.air = r.y - ground;
    if (r.air <= 0) { r.air = 0; r.land = 1; landTrick(r, P, emit); r.wobble = Math.min(0.85, r.wobble + P.landWobble * (1 + 2 * Math.abs(Math.sin(r.beta)))); emit('land', r.airT); }
    return;
  }
  for (const [s, h] of track.jumps) if (s0 < s && r.s >= s && r.s - s0 < 20 && r.v > 4) {
    r.y = ground + h * Math.min(1, (r.s - s) / 2) + 0.01; r.vy = -g0 * r.v + P.jumpPop; r.airT = 0; r.air = r.y - ground; emit('jump');
  }
}
function move(r, dt) {
  const d = r.v * dt / Math.hypot(1, r.f.grade); r.dist += d;
  r.x += Math.sin(r.dir) * d; r.z += Math.cos(r.dir) * d;
  locate(r.x, r.z, r.idx, r.f); r.s = r.f.s; r.lat = r.f.lat; r.idx = r.f.i; r.p = progress(r.s);
}
function shift(r, lat) {
  r.x = r.f.x - Math.cos(r.f.h) * lat; r.z = r.f.z + Math.sin(r.f.h) * lat; r.lat = r.f.lat = lat;
}
function crash(r, P, emit, why) {
  if (P.invincible || r.safe > 0 || r.done) { r.wobble = Math.min(r.wobble, 0.5); return false; }
  r.mode = 'bail'; r.trick = null; r.bail = 0; r.misses++; r.flow = 0; r.sliding = false; r.wobble = 0; emit('bail', why); return true;
}
function traffic(r, P, dt, emit) {
  if (P.traffic) for (const c of r.cars) {
    if (c.gone) continue;
    if (!c.on) { if (r.p > c.trig && r.p < c.trig + 60) { c.on = true; c.s = c.trig + c.ahead; } else continue; }
    c.s += c.v * dt; c.lat = c.side * 0.5 * track.half[Math.max(0, Math.min(track.n - 1, c.s / 2 | 0))];
    const [hl, hw] = c.small ? SIZE.small : SIZE.car;
    if (c.s < r.p - 60 || c.s > track.len - 60 || c.s < 20) { c.on = false; c.gone = true; continue; }
    if (r.mode !== 'ride' || r.idx >= track.n) continue;
    const ds = c.s - r.p, dl = Math.abs(c.lat - r.lat);
    if (r.air < 1.5 && Math.abs(ds) < hl && dl < hw) crash(r, P, emit, track.course.words.car);
    else if (ds < 0 && !c.passed) { c.passed = true; if (dl < hw + 1.8 && r.v > 12) nearMiss(r, P, emit); }
  }
  if (P.obstacles && r.mode === 'ride' && r.idx < track.n) for (const c of r.cones) {
    if (c.hit || Math.abs(c.s - r.p) > 4) continue;
    const dl = Math.abs(c.lat - r.lat);
    if (Math.abs(c.s - r.p) < 0.6 && dl < 0.5 && r.air < 0.6) { c.hit = c.passed = true; r.v *= 0.85; r.flow *= 0.3; r.wobble = Math.min(0.85, r.wobble + 0.3); emit('cone', c); }
    else if (c.s < r.p && !c.passed) { c.passed = true; if (dl < 1.3 && r.v > 12 && r.p - r.near > 15) { r.near = r.p; nearMiss(r, P, emit); } }
  }
}
function nearMiss(r, P, emit) { r.flow = Math.min(1, r.flow + P.flowNear); emit('near'); }

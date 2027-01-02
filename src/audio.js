// 音はすべてその場で合成する。走りの音は「路面を14m/sで転がしたときの波形」を作っておき、速さに合わせて再生速度を変える
import { track, toWorld, sideType, limit } from './track.js';
const VR = 14, LEN = 3, WHEEL = 0.236;      // 波形の基準の速さ m/s / 長さ 秒（= 42m分） / ウィールの円周 m
let ctx, A = null;

// ---------------------------------------------------------------- 路面
const SURFACE = {      // 場所ごとの路面。書いていない所は base
  toge: { base: 'asphalt', bridge: 'joint', trail: 'dirt' }, toge2: { base: 'asphalt', trail: 'dirt', ridge: 'asphalt', steps: 'stone' },
  soi: { base: 'asphalt', temple: 'stone', market: 'smooth', blue: 'stone', flower: 'stone', mural: 'stone', back: 'stone', pier: 'wood' }, cyber: { base: 'glass' },
  art: { base: 'asphalt', hall: 'wood', monet: 'smooth', wave: 'wood', gogh: 'stone', munch: 'wood', mondrian: 'smooth', klimt: 'stone' }, test: { base: 'asphalt' },
};
// gain: 転がる音の大きさ / squeal: 滑ったときの鳴き / grit: 滑ったときのざらつきの高さ
const KIND = { asphalt: { gain: 1, squeal: 1, grit: 1 }, smooth: { gain: 0.62, squeal: 1.5, grit: 1.15 }, stone: { gain: 1.05, squeal: 0.5, grit: 0.85 }, wood: { gain: 1.05, squeal: 0.6, grit: 0.7 }, joint: { gain: 1, squeal: 1, grit: 1 }, glass: { gain: 0.75, squeal: 0.8, grit: 1.5 }, dirt: { gain: 0.9, squeal: 0, grit: 0.55 }, grass: { gain: 0.8, squeal: 0, grit: 0.4 } };
export function surfaceOf(r) { if (r.off) return 'grass'; const m = SURFACE[track.course.id] || SURFACE.toge; return m[track.zone[r.idx]] || m.base; }
/** 反響の種類。両側が壁なら路地 */
export function roomOf(r) {
  const z = track.zone[r.idx], c = track.course.id; if (c === 'art' && z === 'hall') return 'hall'; if (z === 'shed' || z === 'tube') return 'tunnel';
  return sideType(r.idx, 1) === 'w' && sideType(r.idx, -1) === 'w' ? 'alley' : 'open';
}
function surfaces(sr, want) {
  let seed = 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, n = Math.floor(sr * LEN), out = {};
  const make = (name, f) => {
    if (!want.includes(name)) return;
    const d = new Float32Array(n), add = (at, len, g) => { const i0 = Math.floor(at * sr); for (let i = 0; i < len * sr; i++) d[(i0 + i) % n] += g(i / sr); };
    const noise = (lo, hi, amp) => { const w = new Float32Array(n); let a = 0, b = 0; const ka = 1 - Math.exp(-6.283 * hi / sr), kb = 1 - Math.exp(-6.283 * lo / sr); const src = Float32Array.from({ length: n }, () => rnd() * 2 - 1); for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { a += (src[i] - a) * ka; b += (a - b) * kb; w[i] = a - b; } let s = 0; for (const v of w) s += v * v; const k = amp / Math.sqrt(s / n); for (let i = 0; i < n; i++) d[i] += w[i] * k; };      // 2周させて、終わりと始めをつなぐ
    const every = (m, g, both = true) => { const c = Math.round(LEN * VR / m); for (let k = 0; k < c; k++) { const a = 0.6 + rnd() * 0.6, t = (k + (rnd() - 0.5) * 0.12) * LEN / c + 0.05; g(t, a); if (both) g(t + 0.7 / VR, a * 0.8); } };      // 前輪と後輪は 0.7m ずれて当たる
    const knock = (t, a, fs, dec, click = 0) => { const ph = rnd() * 0.4; add(t, Math.min(LEN, dec * 6), x => a * Math.exp(-x / dec) * fs.reduce((s, f, i) => s + Math.sin(6.283 * f * x + ph) / (i + 1), 0)); if (click) add(t, 0.012, x => a * click * (rnd() * 2 - 1) * Math.exp(-x / 0.003)); };
    f({ noise, every, knock }); let s = 0; for (const v of d) s += v * v; const k = 0.16 / Math.sqrt(s / n); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * k * 1.1); out[name] = d;
  };
  make('asphalt', o => { o.noise(60, 420, 0.5); o.noise(700, 3400, 0.34); o.every(1.6, (t, a) => o.knock(t, a * 0.35, [130], 0.012, 0.6), false); });
  make('smooth', o => { o.noise(50, 260, 0.55); o.noise(1400, 5200, 0.16); o.every(6, (t, a) => o.knock(t, a * 0.7, [150, 340], 0.02, 0.5)); });
  make('stone', o => { o.noise(70, 380, 0.3); o.noise(600, 2600, 0.16); o.every(0.6, (t, a) => o.knock(t, a * 1.1, [105, 235, 510], 0.011, 0.9)); });
  make('wood', o => { o.noise(60, 300, 0.36); o.noise(500, 1500, 0.1); o.every(2, (t, a) => o.knock(t, a * 1.5, [118, 212, 365, 590], 0.032, 0.7)); });
  make('joint', o => { o.noise(60, 420, 0.5); o.noise(700, 3200, 0.3); o.every(14, (t, a) => o.knock(t, a * 3.2, [72, 140, 310], 0.05, 0.8)); });
  make('glass', o => { o.noise(80, 300, 0.24); o.noise(2600, 7000, 0.14); for (const [f, a] of [[220, 0.22], [330, 0.15], [440, 0.12], [660, 0.07], [1320, 0.03]]) o.knock(0, a, [f], 1e6); o.every(4.2, (t, a) => o.knock(t, a * 0.45, [880, 1320], 0.05)); });
  make('dirt', o => { o.noise(50, 300, 0.5); o.noise(400, 1800, 0.3); o.every(0.28, (t, a) => o.knock(t, a * 0.5 * rnd(), [90 + rnd() * 120], 0.012, 1.2), false); });
  make('grass', o => { o.noise(40, 220, 0.6); o.noise(900, 3600, 0.2); o.every(0.8, (t, a) => o.knock(t, a * 0.4, [80], 0.03, 0.4), false); });
  return out;
}

// ---------------------------------------------------------------- 組み立て
function build(c) {
  const sr = c.sampleRate, gain = (v = 0, to_) => { const g = c.createGain(); g.gain.value = v; if (to_) g.connect(to_); return g; }, filt = (type, f, q = 0.7, db = 0) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; }, pan = (v = 0) => { const p = c.createStereoPanner(); p.pan.value = v; return p; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n.at(-1); }, buffer = (...ch) => { const b = c.createBuffer(ch.length, ch[0].length, sr); ch.forEach((d, i) => b.copyToChannel(d, i)); return b; };
  const loop = (b, at = 0) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(0, at); return s; }, osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 10; lim.attack.value = 0.004; lim.release.value = 0.16; const master = gain(0, c.destination); lim.connect(master);
  const pre = gain(0.62, lim), dry = gain(1, pre), send = gain(1), white = buffer(Float32Array.from({ length: sr * 4 }, () => Math.random() * 2 - 1));
  // 反響。長さ・こもり方・最初のはね返りを変えた3つの部屋
  const rooms = {}; for (const [k, sec, damp, taps] of [['alley', 0.5, 5200, [9, 14, 23, 31]], ['tunnel', 1.7, 2600, [16, 27, 41, 60, 83]], ['hall', 2.3, 3800, [22, 37, 52, 71]]]) {
    const ch = [0, 1].map(s => { const n = Math.floor(sec * sr), d = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, a = 1 - Math.exp(-6.283 * damp * (1 - t * 0.75) / sr); y += (Math.random() * 2 - 1 - y) * a; d[i] = y * Math.exp(-6.9 * t) * Math.min(1, i / (sr * 0.012)); } let e = 0; for (const v of d) e += v * v; for (let i = 0; i < n; i++) d[i] *= 0.7 / Math.sqrt(e); taps.forEach((ms, q) => { d[Math.floor((ms + s * 2.3) * sr / 1000)] += 0.32 / (q + 1.4) * (q % 2 ? -1 : 1); }); return d; });
    const v = c.createConvolver(); v.normalize = false; v.buffer = buffer(...ch); const g = gain(0); chain(send, g, v, pre); rooms[k] = g;
  }
  // 転がる音: 路面の波形 → 板の胴鳴り（速さで変わらない）
  const rollBus = gain(0), top = filt('lowpass', 2000, 0.5), rollPan = pan(); chain(rollBus, filt('peaking', 165, 1.2, 6), filt('peaking', 430, 1.6, 4), filt('peaking', 1180, 2, 3), top, rollPan, dry); rollPan.connect(send);
  const tex = {}, prepare = () => { const m = SURFACE[track.course.id] || SURFACE.toge, want = [...new Set([...Object.values(m), 'grass'])].filter(k => !tex[k]); for (const [k, d] of Object.entries(surfaces(sr, want))) { const s = loop(buffer(d)), g = gain(0, rollBus); s.connect(g); tex[k] = { s, g }; } }; prepare();      // コースで使う路面だけ作る
  const hum = osc('triangle', 60), humG = gain(0, rollPan), ball = osc('sine', 400), ballG = gain(0, rollPan); chain(hum, filt('lowpass', 700), humG); ball.connect(ballG);      // ウィールの回転と、ベアリングの玉
  // スライド: ウレタンが削れる音と鳴き
  const sl = gain(0), slPan = pan(), g1 = filt('bandpass', 1000, 1.1), g2 = filt('bandpass', 2600, 1.8), g3 = filt('lowpass', 260, 0.8); const sn = loop(white, 1); for (const [f, v] of [[g1, 1.5], [g2, 0.9], [g3, 1.3]]) chain(sn, f, gain(v), sl); chain(sl, slPan, dry); slPan.connect(send);
  const sq = osc('sawtooth', 700), sqF = filt('bandpass', 900, 5), sqG = gain(0), fm = gain(70, sq.frequency), am = gain(0.45, sqG.gain); chain(loop(white, 2), filt('lowpass', 38), gain(9), fm); sqG.gain.value = 0; chain(sq, sqF, sqG, slPan); am.gain.value = 0; chain(loop(white, 3), filt('lowpass', 55), gain(7), am);
  // 風: 左右で別々に揺れる
  const wind = [-1, 1].map(s => { const f = filt('bandpass', 400, 0.55), low = filt('lowpass', 150, 0.6), g = gain(0), lg = gain(0), p = pan(s * 0.75), n = loop(white, s > 0 ? 0.4 : 2.3); chain(n, f, g, p, dry); chain(n, low, lg, p); return { s, f, g, lg }; }), hiss = filt('bandpass', 2400, 3), hissG = gain(0, dry); chain(loop(white, 1.6), hiss, hissG);
  // 近い壁からのはね返り
  const wall = [-1, 1].map(s => { const d = c.createDelay(0.1), g = gain(0); chain(rollPan, d, filt('bandpass', 1500, 0.5), g, pan(s * 0.95), dry); slPan.connect(d); return { s, d, g }; });
  // すれ違う車
  const cars = [0, 1, 2].map(k => { const o1 = osc('sawtooth', 70), o2 = osc('square', 35), body = filt('lowpass', 520, 1), puff = gain(1), lfo = osc('sawtooth', 24), depth = gain(0), eng = gain(0), n = loop(white, k), nf = filt('bandpass', 760, 0.6), ng = gain(0), air = filt('lowpass', 6000), g = gain(0), p = pan(); chain(o1, gain(0.5), body); chain(o2, gain(0.35), body); chain(lfo, depth, puff.gain); chain(body, puff, eng, air); chain(n, nf, ng, air); chain(air, g, p, dry); p.connect(send); return { o1, o2, body, lfo, depth, eng, nf, ng, air, g, p, d: 0, car: null }; });
  const fx = gain(1, dry); fx.connect(send);
  return { c, prepare, master, dry, send, rooms, rollBus, top, rollPan, tex, hum, humG, ball, ballG, sl, slPan, g1, g2, sq, sqF, sqG, am, wind, hiss, hissG, wall, cars, fx, white, gain, filt, chain, last: 0, wv: 0 };
}
// f: 音の高さ / puff: 吹かす音の速さと深さ / tyre: 走る音
const CAR = { car: { f: 62, cut: 480, puff: [0, 0], eng: 0.55, tyre: 0.5, tf: 760 }, tuktuk: { f: 92, cut: 900, puff: [26, 0.75], eng: 0.75, tyre: 0.22, tf: 600 }, scooter: { f: 128, cut: 1500, puff: [38, 0.5], eng: 0.5, tyre: 0.16, tf: 900 }, packet: { f: 165, cut: 1900, puff: [9, 0.35], eng: 0.5, tyre: 0.25, tf: 2600 }, tube: { f: 44, cut: 240, puff: [5, 0.6], eng: 0.5, tyre: 0.7, tf: 340 } };
const carKind = c => ({ soi: c.small ? 'scooter' : 'tuktuk', cyber: 'packet', art: 'tube' })[track.course.id] || 'car';

export function initAudio() {
  if (ctx) { ctx.resume(); A.prepare(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); A = build(ctx); } catch (e) { console.warn('音を準備できません', e); ctx = A = null; }
}
/** 書き出し・検査用: 渡した context で鳴らす */
export function useContext(c) { ctx = c; A = build(c); return A; }

const wp = {};
export function updateAudio(r, P, on) {
  if (!A) return; const t = ctx.currentTime, to = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k), dt = Math.max(0.001, t - A.last), jumpy = dt > 0.25; A.last = t;
  to(A.master.gain, on ? P.volume * 1.15 : 0, 0.1); if (!on) return;
  const v = Math.max(0, r.v), s = Math.min(1.4, v / 30), ride = r.mode === 'ride' ? 1 : 0.15, ground = r.air > 0 ? 0 : 1, kind = surfaceOf(r), K = KIND[kind], side = -Math.sin(r.beta), beta = Math.abs(Math.sin(r.beta)), carve = Math.min(1, Math.abs(r.lean) * Math.min(1, v / 14));
  // 転がり
  const roll = Math.min(1, v / 14) ** 1.3 * (0.55 + 0.6 * s) * ride * P.volRoll; to(A.rollBus.gain, roll * ground * 0.95 * (1 - beta * 0.45), ground ? 0.025 : 0.012); to(A.top.frequency, 700 + v * 150 + carve * 900, 0.08); to(A.rollPan.pan, Math.max(-0.35, Math.min(0.35, r.lean * 0.3)), 0.1);
  for (const k in A.tex) { const x = A.tex[k]; to(x.g.gain, k === kind ? K.gain : 0, 0.045); to(x.s.playbackRate, Math.max(0.08, (v / VR) ** 0.85), 0.05); }
  const turn = v / WHEEL; to(A.hum.frequency, Math.max(8, turn), 0.05); to(A.humG.gain, 0.16 * roll * (ground ? 1 : 0.35) * (kind === 'grass' || kind === 'dirt' ? 0.3 : 1)); to(A.ball.frequency, Math.max(30, turn * 7), 0.05); to(A.ballG.gain, (ground ? 0.012 : 0.04) * Math.min(1, v / 12) * P.volRoll * ride, 0.05);      // 浮いているあいだは、空回りの音だけが残る
  // スライド。遅くなるほど低く、ざらついて終わる
  const sk = v > 2 ? Math.min(1, Math.max(0, beta - 0.06) * 1.7) * Math.min(1, v / 13) * ride * ground * P.volSlide : 0; to(A.sl.gain, sk * 1.25, sk ? 0.03 : 0.07); to(A.g1.frequency, (520 + v * 34 + beta * 260) * K.grit, 0.05); to(A.g2.frequency, (1500 + v * 62) * K.grit, 0.05); to(A.slPan.pan, Math.max(-0.25, Math.min(0.25, side * 0.35)), 0.08);
  const cry = sk * K.squeal * Math.max(0, beta - 0.3) * Math.min(1, v / 16); to(A.sq.frequency, 430 + v * 17 + beta * 160, 0.05); to(A.sqF.frequency, 700 + v * 26, 0.05); to(A.sqG.gain, cry * 0.55, 0.04); to(A.am.gain, cry * 0.36, 0.04);
  // 風。しゃがむと静かになり、向かう側の耳で強くなる
  const w = s * s * (1 - r.tuck * 0.32) * (ground ? 1 : 1.25) * P.volWind; for (const x of A.wind) { const gust = 1 + 0.22 * Math.sin(t * (x.s > 0 ? 1.7 : 1.3) + x.s) + 0.14 * Math.sin(t * (x.s > 0 ? 4.1 : 5.3)); to(x.g.gain, w * 0.95 * gust * (1 + x.s * r.lean * 0.35), 0.1); to(x.f.frequency, 240 + s * 820 * gust, 0.12); to(x.lg.gain, w * 1.05 * gust, 0.1); }
  to(A.hissG.gain, Math.max(0, s - 0.7) * 0.34 * P.volWind * (1 - r.tuck * 0.4), 0.12); to(A.hiss.frequency, 1700 + s * 1300, 0.12);
  // 空間
  const room = roomOf(r); for (const k in A.rooms) to(A.rooms[k].gain, k === room ? { alley: 0.42, tunnel: 0.6, hall: 0.55 }[k] * P.volRoom : 0, 0.12);
  for (const x of A.wall) { const near = sideType(r.idx, x.s) === 'w' ? Math.max(0.3, limit(r.idx, x.s) - r.lat * x.s) : 99; to(x.g.gain, near < 12 ? 0.85 * Math.exp(-near / 2.6) * P.volRoom : 0, 0.05); to(x.d.delayTime, Math.min(0.09, 0.0015 + near * 2 / 343), 0.05); }
  A.me = [r.x, r.z, r.dir, P.volCar];
  // 車。近い3台だけ
  const L = []; if (P.traffic) for (const c of r.cars) if (c.on && Math.abs(c.s - r.p) < 130) { toWorld(c.s, c.lat, wp); const x = wp.x - r.x, z = wp.z - r.z; L.push([Math.hypot(x, z, 1.6), c, x, z]); } L.sort((a, b) => a[0] - b[0]); L.length = Math.min(3, L.length);
  for (const x of A.cars) if (x.car && !L.some(l => l[1] === x.car)) { x.car = null; to(x.g.gain, 0, 0.08); }
  for (const [d, c, dx, dz] of L) {
    let x = A.cars.find(q => q.car === c); const fresh = !x; if (fresh) { x = A.cars.find(q => !q.car); if (!x) continue; x.car = c; x.rv = 0; const k = CAR[carKind(c)]; x.k = k; for (const [p, q] of [[x.body.frequency, k.cut], [x.lfo.frequency, k.puff[0]], [x.depth.gain, k.puff[1]], [x.eng.gain, k.eng], [x.ng.gain, k.tyre], [x.nf.frequency, k.tf]]) p.setValueAtTime(q, t); }
    if (!fresh && !jumpy) x.rv += (Math.max(-70, Math.min(70, (d - x.d) / dt)) - x.rv) * Math.min(1, dt * 22); x.d = d; const dop = 343 / (343 + x.rv * 1.7), rate = dop * (0.9 + Math.min(0.5, Math.abs(c.v) / 26));      // ドップラーは少し強めに
    to(x.o1.frequency, x.k.f * rate, 0.02); to(x.o2.frequency, x.k.f / 2 * rate, 0.02); to(x.nf.frequency, x.k.tf * dop, 0.03); to(x.air.frequency, 900 + 9000 / (1 + (d / 14) ** 2), 0.04); to(x.g.gain, 2.6 * P.volCar / (1 + (d / 6.5) ** 1.7) * Math.min(1, Math.max(0, (120 - d) / 30)), fresh ? 0.2 : 0.025);
    to(x.p.pan, Math.max(-1, Math.min(1, (-dx * Math.cos(r.dir) + dz * Math.sin(r.dir)) / Math.max(3, d) * 1.1)), 0.03);
  }
}

// ---------------------------------------------------------------- 単発の音
function blip(freq, to_, dur, vol, type = 'sine') { if (!A) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to_, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(A.fx); o.start(t); o.stop(t + dur); }
/** 板やウィールが当たる音。共鳴する高さをいくつか重ね、当たりの雑音を足す */
function knock(fs, dec, vol, click = 0.5, cf = 2200, at = 0) {
  if (!A) return; const t = ctx.currentTime + at, j = 0.95 + Math.random() * 0.1; fs.forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), d = dec / (1 + i * 0.5); o.frequency.setValueAtTime(f * j * 1.15, t); o.frequency.exponentialRampToValueAtTime(f * j, t + 0.02); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol / (i + 1), t + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g).connect(A.fx); o.start(t); o.stop(t + d); });
  const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = A.white; b.type = 'bandpass'; b.frequency.value = cf; b.Q.value = 0.8; g.gain.setValueAtTime(vol * click, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.035); n.connect(b).connect(g).connect(A.fx); n.start(t, Math.random() * 3, 0.05);
}
// クラクション。tone: 重ねる音の高さ / wave: 音色 / cut: こもり方 / at: 鳴らす [開始, 長さ]
const HORN = { car: { tone: [415, 523], wave: 'sawtooth', cut: 2100, at: [[0, 0.16], [0.23, 0.55]] }, tuktuk: { tone: [330, 392], wave: 'square', cut: 1500, at: [[0, 0.1], [0.15, 0.1], [0.3, 0.32]] }, scooter: { tone: [610, 622], wave: 'square', cut: 2600, at: [[0, 0.11], [0.17, 0.26]] }, packet: { tone: [740, 1110], wave: 'square', cut: 3200, at: [[0, 0.07], [0.1, 0.07], [0.2, 0.28]] }, tube: { tone: [185, 233], wave: 'sawtooth', cut: 1100, at: [[0, 0.2], [0.28, 0.5]] } };
/** すれ違った車が、後ろへ遠ざかりながら鳴らす */
function honk(car) {
  if (!A?.me) return; const [x, z, dir, vol] = A.me, k = HORN[carKind(car)], t = ctx.currentTime + 0.03, w = toWorld(car.s, car.lat, {}) || {}, dx = (w.x ?? x) - x, dz = (w.z ?? z) - z, side = (-dx * Math.cos(dir) + dz * Math.sin(dir)) / Math.max(1.5, Math.hypot(dx, dz)), end = k.at.at(-1)[0] + k.at.at(-1)[1];
  const lp = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); lp.type = 'lowpass'; lp.Q.value = 2.2; lp.frequency.setValueAtTime(k.cut * 1.3, t); lp.frequency.exponentialRampToValueAtTime(k.cut * 0.55, t + end); p.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, side)), t); p.pan.linearRampToValueAtTime(side * 0.35, t + end); lp.connect(g).connect(p); p.connect(A.dry); p.connect(A.send); g.gain.setValueAtTime(0, t);
  const loud = 1.5 * vol, fade = q => loud / (1 + q * 1.5); for (const [a, d] of k.at) { g.gain.setValueAtTime(0, t + a); g.gain.linearRampToValueAtTime(fade(a), t + a + 0.012); g.gain.linearRampToValueAtTime(fade(a + d) * 0.85, t + a + d - 0.03); g.gain.linearRampToValueAtTime(0, t + a + d); }
  for (const f of k.tone) { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = k.wave; og.gain.value = 1 / k.tone.length; o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f * 0.9, t + end); o.connect(og).connect(lp); o.start(t); o.stop(t + end + 0.05); }
}
export const sfx = {
  near: car => { if (car) { honk(car); blip(780, 1560, 0.26, 0.09); return; } blip(520, 1040, 0.22, 0.22); blip(780, 1560, 0.3, 0.12); }, scrape: () => { blip(300, 90, 0.25, 0.4, 'sawtooth'); blip(1900, 700, 0.16, 0.14, 'square'); }, cone: () => blip(240, 80, 0.18, 0.5, 'triangle'),
  trick: k => k === 'flip' ? blip(420, 1500, 0.2, 0.2, 'triangle') : blip(300, 760, 0.16, 0.2, 'triangle'), trickOk: () => { blip(660, 1320, 0.2, 0.24); blip(990, 1980, 0.26, 0.12); }, trickMiss: () => blip(260, 110, 0.2, 0.3, 'sawtooth'),
  jump: () => knock([240, 540, 980], 0.09, 0.42, 1, 3000), land: () => { knock([92, 205, 430], 0.2, 0.8, 0.9, 1700); knock([110, 240, 500], 0.14, 0.45, 0.8, 2100, 0.028); }, step: (k = 1) => knock([118, 265, 560], 0.085, 0.2 + 0.4 * k, 0.8, 1900),
  bail: () => { knock([80, 190, 400], 0.3, 0.8, 1, 1200); knock([210, 470, 900], 0.14, 0.5, 1, 2400, 0.13); knock([190, 420, 860], 0.12, 0.35, 1, 2400, 0.29); }, split: () => { blip(660, 662, 0.18, 0.22); setTimeout(() => blip(990, 992, 0.3, 0.22), 110); }, finish: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, f * 1.002, 0.6, 0.25), i * 120)),
};

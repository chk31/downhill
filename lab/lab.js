// 階段テストページ。本編の main.js をそのまま動かし、階段の区間だけをくり返し走らせる
import { track, DS, frame } from '../src/track.js';
import { use } from '../src/stairs.js';
import { SYSTEMS } from './systems.js';
import './world-test.js';
const $ = id => document.getElementById(id), wait = ms => new Promise(f => setTimeout(f, ms));
// [名前, コース, 何番目の階段]
const PLACES = [['テスト坂 直線', 'test', 0], ['テスト坂 ゆるい曲がり', 'test', 1], ['テスト坂 長い', 'test', 2], ['テスト坂 細い', 'test', 3], ['青い路地', 'soi', 0], ['洋館通り側', 'soi', 1], ['壁画の路地', 'soi', 2], ['裏階段（細い）', 'soi', 3], ['石段（山道）', 'toge2', 0]], SWAY = [['なし', 0], ['弱', 0.35], ['中', 0.6], ['強', 0.85]], SPEED = [['30km/h', 8.3], ['45km/h', 12.5], ['60km/h', 16.7], ['90km/h', 25]];
let sys = 0, place = 0, sway = 2, speed = 1, a = 0, b = 0, miss = 0, go = 0, busy = true;
try { const o = JSON.parse(localStorage.getItem('downhill.lab2')); if (o) { sys = Math.min(SYSTEMS.length - 1, o.sys | 0); place = Math.min(PLACES.length - 1, o.place | 0); sway = Math.min(3, o.sway | 0); speed = Math.min(3, o.speed | 0); } } catch { /* 保存なし */ }
const spans = () => { const o = []; for (let i = 1; i < track.stair.length; i++) if (track.stair[i] && !track.stair[i - 1]) { let e = i; while (track.stair[e]) e++; o.push([i * DS, e * DS]); } return o; };
const G = () => window.__game;
/** 階段の入口へまっすぐ向けて置き、少し止めてから走り出す */
function again() {
  const g = G(), v = SPEED[speed][1], from = a - (PLACES[place][1] === 'test' ? 16 + v : 4); g.jump(0.5); g.setRun(from); const r = g.r, f = r.f, to = frame(a + 10);
  r.x = f.x; r.z = f.z; r.lat = 0; r.dir = Math.atan2(to.x - f.x, to.z - f.z); r.v = v; miss = 0; g.P.timeScale = 0.001; clearTimeout(go); go = setTimeout(() => { g.P.timeScale = 1; }, 600);
}
async function load() {
  busy = true; const s = SYSTEMS[sys].sys, [, course, n] = PLACES[place]; use(s); G().P.stairSway = SWAY[sway][1]; Object.assign(G().P, { traffic: 0, obstacles: 0 });
  await G().rebuild(course); [a, b] = spans()[n]; busy = false; again();
}
function group(id, list, get, set) {
  $(id).replaceChildren(...list.map((n, i) => { const q = document.createElement('button'); q.type = 'button'; q.textContent = n; q.onclick = () => { set(i); mark(); q.blur(); }; return q; }));
  marks.push(() => [...$(id).children].forEach((q, i) => q.setAttribute('aria-pressed', i === get())));
}
const marks = [], mark = () => { marks.forEach(f => f()); $('l-note').textContent = SYSTEMS[sys].note; try { localStorage.setItem('downhill.lab2', JSON.stringify({ sys, place, sway, speed })); } catch { /* 保存不可 */ } };
group('l-sys', SYSTEMS.map((s, i) => (i ? 'ABCD'[i - 1] + ' ' : '') + s.name), () => sys, i => { sys = i; load(); });
group('l-place', PLACES.map(p => p[0]), () => place, i => { place = i; load(); });
group('l-sway', SWAY.map(p => p[0]), () => sway, i => { sway = i; G().P.stairSway = SWAY[i][1]; again(); });
group('l-speed', SPEED.map(p => p[0]), () => speed, i => { speed = i; again(); });
$('l-again').onclick = () => { again(); $('l-again').blur(); }; $('l-more').onclick = () => { const on = $('lab').classList.toggle('open'); $('l-more').setAttribute('aria-expanded', on); $('l-more').blur(); };
const last = t => { $('l-last').textContent = t; };
function watch(now) {
  requestAnimationFrame(watch); const g = G(); if (busy || !g) return; const r = g.r;
  if (r.mode === 'ride' && r.s < a && r.brake < 0.1) r.v = Math.max(r.v, SPEED[speed][1]);      // 入口まで選んだ速さを保つ
  if (r.mode === 'bail') {      // ミスしたら、何が起きたか見えるだけ待って最初から
    if (!miss) { miss = now; last(`ミス：${$('msg').textContent}（階段の${Math.max(0, Math.min(100, Math.round((r.s - a) / (b - a) * 100)))}%）`); } else if (now - miss > 800) again();
  } else if (r.s >= b + 20) { last(`クリア：接触 ${r.touches || 0}回・出口 ${Math.round(r.v * 3.6)}km/h`); again(); } else if (r.s < a - 60) again();
}
if (innerWidth < 700 || innerHeight < 500) { $('lab').classList.remove('open'); $('l-more').setAttribute('aria-expanded', false); }
mark(); while (!window.__game) await wait(50); await wait(100); document.body.classList.add('labbing'); await load(); requestAnimationFrame(watch);

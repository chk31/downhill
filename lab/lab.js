// 階段テストページ。本編の main.js をそのまま動かし、階段の区間だけをくり返し走らせる
import { track, DS } from '../src/track.js';
import { use } from '../src/stairs.js';
import { SYSTEMS } from './systems.js';
const $ = id => document.getElementById(id), wait = ms => new Promise(f => setTimeout(f, ms));
const PLACES = [['青い路地', 'soi', 0], ['洋館通り側', 'soi', 1], ['壁画の路地', 'soi', 2], ['裏階段（細い）', 'soi', 3], ['石段（山道）', 'toge2', 0]], SWAY = [['なし', 0], ['弱', 0.35], ['中', 0.6], ['強', 0.85]], SPEED = [['30km/h', 8.3], ['45km/h', 12.5], ['60km/h', 16.7]];
let sys = 0, place = 0, sway = 2, speed = 1, a = 0, b = 0, stat = null, busy = true;
try { const o = JSON.parse(localStorage.getItem('downhill.lab')); if (o) { sys = Math.min(SYSTEMS.length - 1, o.sys | 0); place = Math.min(PLACES.length - 1, o.place | 0); sway = Math.min(3, o.sway | 0); speed = Math.min(2, o.speed | 0); } } catch { /* 保存なし */ }
const spans = () => { const o = []; for (let i = 1; i < track.stair.length; i++) if (track.stair[i] && !track.stair[i - 1]) { let e = i; while (track.stair[e]) e++; o.push([i * DS, e * DS]); } return o; };
const G = () => window.__game;
function again() {
  const g = G(); g.jump(0.5); g.setRun(a - 14); const r = g.r, f = r.f; r.x = f.x; r.z = f.z; r.lat = 0; r.dir = f.h; r.v = SPEED[speed][1]; stat = { miss: 0 };
}
async function load() {
  busy = true; const s = SYSTEMS[sys].sys, [, course, n] = PLACES[place]; use(s); G().P.stairSway = SWAY[sway][1]; Object.assign(G().P, { traffic: 0, obstacles: 0 });
  await G().rebuild(course); [a, b] = spans()[n]; busy = false; again();
}
function group(id, list, get, set) {
  $(id).replaceChildren(...list.map((n, i) => { const q = document.createElement('button'); q.type = 'button'; q.textContent = n; q.onclick = () => { set(i); mark(); q.blur(); }; return q; }));
  marks.push(() => [...$(id).children].forEach((q, i) => q.setAttribute('aria-pressed', i === get())));
}
const marks = [], mark = () => { marks.forEach(f => f()); $('l-note').textContent = SYSTEMS[sys].note; try { localStorage.setItem('downhill.lab', JSON.stringify({ sys, place, sway, speed })); } catch { /* 保存不可 */ } };
group('l-sys', SYSTEMS.map((s, i) => (i ? 'ABCD'[i - 1] + ' ' : '') + s.name), () => sys, i => { sys = i; load(); });
group('l-place', PLACES.map(p => p[0]), () => place, i => { place = i; load(); });
group('l-sway', SWAY.map(p => p[0]), () => sway, i => { sway = i; G().P.stairSway = SWAY[i][1]; again(); });
group('l-speed', SPEED.map(p => p[0]), () => speed, i => { speed = i; again(); });
$('l-again').onclick = () => { again(); $('l-again').blur(); }; $('l-more').onclick = () => { const on = $('lab').classList.toggle('open'); $('l-more').setAttribute('aria-expanded', on); $('l-more').blur(); };
let was = 'ride';
function watch() {
  requestAnimationFrame(watch); const g = G(); if (busy || !stat || !g) return; const r = g.r;
  if (r.mode === 'bail' && was !== 'bail') stat.miss++; was = r.mode;
  const inside = r.s >= a - 40 && r.s < b + 16; if (inside) return;
  $('l-last').textContent = r.s >= b ? `前回：転倒 ${stat.miss}回・接触 ${r.touches || 0}回・出口 ${Math.round(r.v * 3.6)}km/h` : ''; again();
}
if (innerWidth < 700 || innerHeight < 500) { $('lab').classList.remove('open'); $('l-more').setAttribute('aria-expanded', false); }
mark(); while (!window.__game) await wait(50); await wait(100); document.body.classList.add('labbing'); await load(); watch();

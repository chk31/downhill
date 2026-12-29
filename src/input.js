// キーボード / ゲームパッド / タッチをひとつの入力にまとめる
import { P } from './params.js';
const down = new Set();
// タッチ: 画面の左右で重心移動。触れた位置から外へずらすほど板を深く傾け、内へ戻すほど浅くする。両側でブレーキ、離すとタック
const fingers = new Map();       // pointerId → {side, x, from, k}  from: 触れた位置（ふつうの傾き）  k: 画面端が近いときの縮尺
let touchMode = false, bothSince = 0;
/** 0 = まっすぐ / 1 = ふつうに曲がる / 2 = いちばん深い */
const press = f => { const d = (f.x - f.from) * f.side / P.touchTilt; return Math.max(0, Math.min(2, 1 + (d > 0 ? d / f.k : d))); };
function track(f, e, box) {
  f.x = e.clientX; const u = (f.x - box.left) / box.width, side = !f.side || Math.abs(u - 0.5) > 0.03 ? (u < 0.5 ? -1 : 1) : f.side;      // 中央付近では左右がばたつかないようにする
  if (side !== f.side) { f.side = side; f.from = f.x; f.k = Math.max(0.25, Math.min(1, ((side < 0 ? f.x - box.left : box.right - f.x) - 4) / P.touchTilt)); }
  const d = (f.x - f.from) * side, out = P.touchTilt * f.k;      // 振り切ったら基準を引きずり、戻し始めた瞬間から効かせる
  if (d > out) f.from = f.x - side * out; else if (d < -P.touchTilt) f.from = f.x + side * P.touchTilt;
}
function readTouch() {
  if (!touchMode) return { steer: 0, tuck: 0, brake: 0, dig: 0 };
  const all = [...fingers.values()], last = all.at(-1), both = all.some(f => f.side < 0) && all.some(f => f.side > 0);
  if (!both) bothSince = 0; else bothSince ||= performance.now();
  const brake = both && performance.now() - bothSince >= P.touchBoth * 1000, t = brake || !last ? 0 : press(last);
  return { steer: last ? last.side * Math.min(1, t) : 0, tuck: last ? 0 : 1, brake: brake ? 1 : 0, dig: Math.max(0, t - 1) };
}
let shown = '';
function paintTouch(t) {
  const key = Math.sign(t.steer) + ',' + t.brake; if (key === shown) return; shown = key;
  for (const [id, side] of [['L', -1], ['R', 1]]) document.getElementById('lean' + id).classList.toggle('on', t.steer * side > 0 || !!t.brake);
}
const pads = () => { try { return navigator.getGamepads?.() || []; } catch { return []; } };
const typing = e => /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type !== 'range');
export function initInput(onKey) {
  addEventListener('keydown', e => {
    if (typing(e) || (e.target.type === 'range' && /^Arrow/.test(e.code))) return;
    if (/^(Arrow|Space|Tab)/.test(e.code) && !(e.code === 'Space' && e.target.tagName === 'BUTTON' && !document.body.classList.contains('riding'))) e.preventDefault();
    if (!e.repeat) onKey(e.code, e); down.add(e.code); touchMode = false;
  });
  addEventListener('keyup', e => { down.delete(e.code); if (e.code === 'Space' && document.body.classList.contains('riding')) e.preventDefault(); });
  addEventListener('blur', () => { down.clear(); fingers.clear(); });
  const zone = document.getElementById('touch');
  zone.addEventListener('pointerdown', e => { e.preventDefault(); touchMode = true; try { zone.setPointerCapture(e.pointerId); } catch { /* 既に離れた */ } const f = { side: 0, x: 0, from: 0, k: 1 }; fingers.set(e.pointerId, f); track(f, e, zone.getBoundingClientRect()); });
  zone.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (f) track(f, e, zone.getBoundingClientRect()); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, e => fingers.delete(e.pointerId));
  zone.addEventListener('contextmenu', e => e.preventDefault());
  if (matchMedia('(pointer: coarse)').matches) touchMode = true;
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { touchMode = true; document.body.classList.add('touch'); } }, true);
}
const k = (...c) => c.some(q => down.has(q));
let padPrev = false;
export function readInput() {
  const touch = readTouch(); paintTouch(touch);
  let steer = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0) + touch.steer, tuck = Math.max(k('ArrowUp', 'KeyW') ? 1 : 0, touch.tuck), brake = Math.max(k('ArrowDown', 'KeyS') ? 1 : 0, touch.brake), dig = Math.max(k('Space', 'ShiftLeft', 'ShiftRight') ? 1 : 0, touch.dig);
  let start = false;
  for (const g of pads()) if (g && g.mapping === 'standard') { if (g.buttons.some(b => b.pressed)) touchMode = false; const a = g.axes[0]; if (Math.abs(a) > 0.12) steer += Math.sign(a) * ((Math.abs(a) - 0.12) / 0.88) ** 1.3; tuck = Math.max(tuck, g.buttons[7].value); brake = Math.max(brake, g.buttons[6].value); if (g.buttons[0].pressed || g.buttons[2].pressed) dig = 1; start ||= g.buttons[9].pressed; }
  const pressed = start && !padPrev; padPrev = start;
  return { steer: Math.max(-1, Math.min(1, steer)), tuck, brake, dig, start: pressed };
}

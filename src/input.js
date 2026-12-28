// キーボード / ゲームパッド / タッチをひとつの入力にまとめる
import { P } from './params.js';
const down = new Set();
// タッチ: 画面の左右で重心移動、下部または下スワイプでその側のスライド、両側でブレーキ、離すとタック
// スライド中は、指を左右にずらした分だけ傾きが変わる
const fingers = new Map();       // pointerId → {side, slide, top, low, lowX, x, ax}  ax: 傾き0にあたる指の位置。null なら左右いっぱいに傾ける
let touchMode = false, bothSince = 0;
const aim = (f, v) => { f.ax = f.x - v * P.touchTilt; };
/** 指の傾き -1..1。振り切ったら基準点を引きずり、戻し始めた瞬間から効くようにする */
function tilt(f) {
  if (f.ax === null) return f.side;
  f.ax = Math.max(f.x - P.touchTilt, Math.min(f.x + P.touchTilt, f.ax)); return (f.x - f.ax) / P.touchTilt;
}
function track(f, e, box) {
  f.x = e.clientX;
  const x = (e.clientX - box.left) / box.width, y = e.clientY, bottom = (y - box.top) / box.height > 1 - P.touchZone;
  if (Math.abs(x - 0.5) > 0.03 || !f.side) f.side = x < 0.5 ? -1 : 1;      // 中央付近では左右がばたつかないようにする
  if (!f.slide) { f.top = Math.min(f.top, y); if (bottom || y - f.top > P.touchSwipe) { f.slide = true; f.low = y; f.lowX = f.x; if (f.ax === null) aim(f, f.side * P.touchTiltStart); } }
  else { if (y >= f.low) { f.low = y; f.lowX = f.x; } if (!bottom && f.low - y > P.touchSwipe * 0.8 + Math.abs(f.x - f.lowX) * 0.4) { f.slide = false; f.top = y; f.ax = null; } }   // 上へ戻すと重心移動に戻る。横へずらす途中の浮きでは戻らない
  tilt(f);
}
function readTouch(slip) {
  if (!touchMode) return { steer: 0, tuck: 0, brake: 0, slide: false };
  const all = [...fingers.values()], sl = all.filter(f => f.slide).at(-1), last = all.at(-1);
  const both = !sl && all.some(f => f.side < 0) && all.some(f => f.side > 0);
  if (!both) bothSince = 0; else bothSince ||= performance.now();
  if (slip && last && !sl && !both && last.ax === null) aim(last, last.side);      // 傾け続けて滑り出したら、そこから指で加減できる
  const brake = both && performance.now() - bothSince >= P.touchBoth * 1000;
  return { steer: brake || !last ? 0 : tilt(sl || last), tuck: last ? 0 : 1, brake: brake ? 1 : 0, slide: !!sl };
}
let shown = '', lit = 0;
function paintTouch(t) {
  const key = [t.steer.toFixed(2), t.slide, t.brake, P.touchZone].join(); if (key === shown) return; shown = key;
  if (!t.slide || !lit || t.steer * lit < -0.7) lit = Math.sign(t.steer);      // 浅くしただけでは逆スライドにならないので、光る側も変えない
  const z = document.getElementById('touch'); z.style.setProperty('--zone', P.touchZone * 100 + '%'); z.style.setProperty('--tilt', t.steer.toFixed(2)); z.classList.toggle('sliding', t.slide);
  for (const [id, side] of [['L', -1], ['R', 1]]) { const on = lit === side || t.brake; document.getElementById('lean' + id).classList.toggle('on', !!on && !t.slide); document.getElementById('slide' + id).classList.toggle('on', on && t.slide); }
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
  zone.addEventListener('pointerdown', e => { e.preventDefault(); touchMode = true; try { zone.setPointerCapture(e.pointerId); } catch { /* 既に離れた */ } const f = { side: 0, slide: false, top: e.clientY, low: e.clientY, lowX: 0, x: 0, ax: null }; fingers.set(e.pointerId, f); track(f, e, zone.getBoundingClientRect()); });
  zone.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (f) track(f, e, zone.getBoundingClientRect()); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, e => fingers.delete(e.pointerId));
  zone.addEventListener('contextmenu', e => e.preventDefault());
  if (matchMedia('(pointer: coarse)').matches) touchMode = true;
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { touchMode = true; document.body.classList.add('touch'); } }, true);
}
const k = (...c) => c.some(q => down.has(q));
let padPrev = false;
export function readInput(slip = false) {
  const touch = readTouch(slip); paintTouch(touch);
  let steer = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0) + touch.steer, tuck = Math.max(k('ArrowUp', 'KeyW') ? 1 : 0, touch.tuck), brake = Math.max(k('ArrowDown', 'KeyS') ? 1 : 0, touch.brake), slide = k('Space', 'ShiftLeft', 'ShiftRight') || touch.slide;
  let start = false;
  for (const g of pads()) if (g && g.mapping === 'standard') { if (g.buttons.some(b => b.pressed)) touchMode = false; const a = g.axes[0]; if (Math.abs(a) > 0.12) steer += Math.sign(a) * ((Math.abs(a) - 0.12) / 0.88) ** 1.3; tuck = Math.max(tuck, g.buttons[7].value); brake = Math.max(brake, g.buttons[6].value); slide ||= g.buttons[0].pressed || g.buttons[2].pressed; start ||= g.buttons[9].pressed; }
  const pressed = start && !padPrev; padPrev = start;
  return { steer: Math.max(-1, Math.min(1, steer)), tuck, brake, slide, start: pressed };
}

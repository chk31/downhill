// キーボード / ゲームパッド / タッチをひとつの入力にまとめる
import { P } from './params.js';
const down = new Set();
// タッチ: 画面の左右で重心移動、そのまま指を外へずらすとスライド、両側でブレーキ、離すとタック
// スライド中は指の横位置で傾きが変わり、内へ戻しきるとカーブに戻る
// 傾け続けて滑り出したときは、内へ戻すと浅くなって止まり、外へずらすと普通のスライドになる
const fingers = new Map();       // pointerId → {side, slide, x, from, k, out}  out: 滑り出してからいちばん外側の位置  from: いちばん内側の位置。スライド中は傾き0の位置  k: 画面端が近いときの縮尺
let touchMode = false, bothSince = 0;
const tilt = f => f.slide ? Math.min(1, (f.x - f.from) * f.side / (P.touchTilt * f.k)) : f.out === null ? 1 : Math.max(0, 1 - (f.out - f.x) * f.side / P.touchTilt);
function track(f, e, box) {
  f.x = e.clientX; const u = (f.x - box.left) / box.width;
  if (f.slide) { if (tilt(f) > 0) { if ((f.x - f.from) * f.side > P.touchTilt * f.k) f.from = f.x - f.side * P.touchTilt * f.k; return; } f.slide = false; f.from = f.x; }      // 振り切ったら基準を引きずり、戻し始めた瞬間から効かせる
  const side = !f.side || Math.abs(u - 0.5) > 0.03 ? (u < 0.5 ? -1 : 1) : f.side;      // 中央付近では左右がばたつかないようにする
  if (side !== f.side || (f.x - f.from) * side < 0) { if (side !== f.side) f.out = null; f.side = side; f.from = f.x; }
  if (f.out !== null && (f.x - f.out) * side > 0) f.out = f.x;
  const need = P.touchSlide + P.touchTilt * (1 - P.touchTiltStart), room = side < 0 ? f.from - box.left : box.right - f.from;
  f.k = Math.max(0.25, Math.min(1, (room - 4) / need));
  if ((f.x - f.from) * side >= P.touchSlide * f.k) { f.slide = true; f.out = null; f.from = f.x - side * P.touchTiltStart * P.touchTilt * f.k; }
}
function readTouch(slip) {
  if (!touchMode) return { steer: 0, tuck: 0, brake: 0, slide: false };
  const all = [...fingers.values()], sl = all.filter(f => f.slide).at(-1), last = all.at(-1);
  const both = !sl && all.some(f => f.side < 0) && all.some(f => f.side > 0);
  if (!both) bothSince = 0; else bothSince ||= performance.now();
  if (slip && last && !sl && !both && last.out === null) last.out = last.x;
  const brake = both && performance.now() - bothSince >= P.touchBoth * 1000;
  return { steer: brake || !last ? 0 : (sl || last).side * tilt(sl || last), tuck: last ? 0 : 1, brake: brake ? 1 : 0, slide: !!sl };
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
  zone.addEventListener('pointerdown', e => { e.preventDefault(); touchMode = true; try { zone.setPointerCapture(e.pointerId); } catch { /* 既に離れた */ } const f = { side: 0, slide: false, x: 0, from: 0, k: 1, out: null }; fingers.set(e.pointerId, f); track(f, e, zone.getBoundingClientRect()); });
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

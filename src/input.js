// キーボード / ゲームパッド / タッチをひとつの入力にまとめる
const down = new Set();
export const touch = { steer: 0, tuck: 0, brake: 0, slide: false };
const pads = () => { try { return navigator.getGamepads?.() || []; } catch { return []; } };
const typing = e => /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type !== 'range');
export function initInput(onKey) {
  addEventListener('keydown', e => {
    if (typing(e) || (e.target.type === 'range' && /^Arrow/.test(e.code))) return;
    if (/^(Arrow|Space|Tab)/.test(e.code) && !(e.code === 'Space' && e.target.tagName === 'BUTTON' && !document.body.classList.contains('riding'))) e.preventDefault();
    if (!e.repeat) onKey(e.code, e); down.add(e.code);
  });
  addEventListener('keyup', e => { down.delete(e.code); if (e.code === 'Space' && document.body.classList.contains('riding')) e.preventDefault(); });
  addEventListener('blur', () => down.clear());
  // 左半分をドラッグで操舵
  const zone = document.getElementById('steer'), knob = document.getElementById('knob'); let id = null, x0 = 0;
  zone.addEventListener('pointerdown', e => { id = e.pointerId; x0 = e.clientX; zone.setPointerCapture(id); knob.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;opacity:1`; });
  zone.addEventListener('pointermove', e => { if (e.pointerId !== id) return; touch.steer = Math.max(-1, Math.min(1, (e.clientX - x0) / 62)); knob.style.setProperty('--x', touch.steer * 34 + 'px'); });
  const end = e => { if (e.pointerId === id) { id = null; touch.steer = 0; knob.style.opacity = 0; knob.style.setProperty('--x', '0px'); } }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  for (const [n, on, off] of [['tuck', 1, 0], ['brake', 1, 0], ['slide', true, false]]) { const b = document.getElementById('t-' + n); const set = v => e => { e.preventDefault(); touch[n] = v; b.classList.toggle('on', !!v); if (v) b.setPointerCapture(e.pointerId); }; b.addEventListener('pointerdown', set(on)); for (const u of ['pointerup', 'pointercancel']) b.addEventListener(u, set(off)); }
}
const k = (...c) => c.some(q => down.has(q));
let padPrev = false;
export function readInput() {
  let steer = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0) + touch.steer, tuck = Math.max(k('ArrowUp', 'KeyW') ? 1 : 0, touch.tuck), brake = Math.max(k('ArrowDown', 'KeyS') ? 1 : 0, touch.brake), slide = k('Space', 'ShiftLeft', 'ShiftRight') || touch.slide;
  let start = false;
  for (const g of pads()) if (g && g.mapping === 'standard') { const a = g.axes[0]; if (Math.abs(a) > 0.12) steer += Math.sign(a) * ((Math.abs(a) - 0.12) / 0.88) ** 1.3; tuck = Math.max(tuck, g.buttons[7].value); brake = Math.max(brake, g.buttons[6].value); slide ||= g.buttons[0].pressed || g.buttons[2].pressed; start ||= g.buttons[9].pressed; }
  const pressed = start && !padPrev; padPrev = start;
  return { steer: Math.max(-1, Math.min(1, steer)), tuck, brake, slide, start: pressed };
}

// 初めて走る人への操作説明。走りながら「進む → カーブ → スライド」を、実際にできたら次へ進める
import { P } from './params.js';
import { frame } from './track.js';
const KEY = 'downhill.learned', el = id => document.getElementById(id);
const cap = (t, on) => `<kbd class="${on ? 'hit' : ''}">${t}</kbd>`;
let step = -1, hold = 0, seen = [0, 0], shown = '', wait = 0, view = 0, slow = 1;
const save = () => { try { localStorage.setItem(KEY, '1'); } catch { /* 保存不可 */ } };
export const learned = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
export const coaching = () => step >= 0;
export function startCoach() { step = 0; hold = 0; seen = [0, 0]; wait = 0; view = 0; slow = 1; paint(''); }
export function stopCoach(done) { step = -1; slow = 1; paint(''); if (done) save(); }
function next() { step++; hold = 0; view = 0; wait = 0.9; }
function paint(html, dir = 0, bar = 0, ok = false) {
  const key = html + dir + ok; if (key !== shown) { shown = key; el('coach').hidden = !html; el('coach-text').innerHTML = html; el('coach').classList.toggle('ok', ok); const f = el('finger'); f.className = dir ? (dir < 0 ? 'l' : 'r') + (step === 2 ? ' out' : '') : ''; }
  el('coach-bar').style.transform = `scaleX(${bar.toFixed(2)})`;
}
/** 毎フレーム呼ぶ。返り値は時間の速さの倍率。操作を待つあいだだけ、ゆっくりにする */
export function coach(r, inp, raw) {
  if (step < 0) return 1;
  const touch = document.body.classList.contains('touch'), riding = r.mode === 'ride'; let want = 1;
  if (wait > 0) { wait -= raw; paint(step > 2 ? '<b>スライドできた！</b>速いときは、曲がるだけでも滑り出す。傾きを戻すと止まる' : '<b>いいね！</b>', 0, 1, true); if (wait <= 0 && step > 2) stopCoach(true); return slow = Math.min(1, slow + raw * 2); }
  if (!riding) { paint(''); return slow = 1; }
  if (step === 0) {                             // 進む。タッチは何もしなくても進むので、読む時間を取る
    const need = touch ? 2 : 0.8; if (touch) want = 0.7;
    if (inp.tuck > 0.3) hold += raw; paint(touch ? '<b>進む</b>指を離していると、低くかまえて加速する' : `<b>進む</b>${cap('↑', inp.tuck > 0.3)} を押しているあいだ加速する`, 0, hold / need); if (hold >= need && r.v > 7) next();
  } else if (step === 1) {                      // カーブ: 左右どちらも試す
    if (Math.abs(inp.steer) > 0.3 && Math.abs(r.lean) > 0.3) { const k = inp.steer < 0 ? 0 : 1; seen[k] = Math.min(1, seen[k] + raw / 0.35); }
    const L = seen[0] >= 1, R = seen[1] >= 1, dir = !L && (R || r.lat > 0) ? -1 : 1; want = 0.6;      // 道の空いている側から
    paint(touch ? `<b>カーブ</b>画面の${dir < 0 ? '左' : '右'}側をタッチすると${dir < 0 ? '左' : '右'}へ曲がる` : `<b>カーブ</b>${cap('←', L)} ${cap('→', R)} で左右に曲がる。両方ためそう`, touch ? dir : 0, (seen[0] + seen[1]) / 2); if (L && R) next();
  } else {                                      // スライド: 次のカーブの手前で
    let k = 0; for (let d = 0; d < r.v * 1.3 + 8; d += 4) { const f = frame(r.s + d); if (Math.abs(f.k) > Math.abs(k)) k = f.k; }
    const dir = Math.sign(k), on = Math.abs(k) > 0.004 && r.v > P.slideMin + 3;
    if (r.sliding) hold += raw; else if (hold < 0.3) hold = 0;
    if (hold >= 0.45) { next(); wait = 3.4; return slow; }
    if (!on && !r.sliding) { view = 0; paint(''); return slow = Math.min(1, slow + raw * 2); }
    view += raw; if (view < 5) want = 0.45;      // 待ちすぎて流れを止めない
    const n = dir < 0 ? '左' : '右';
    paint(touch ? `<b>スライド</b>${n}側をタッチしたまま、指を外へずらすと板が深く傾き、滑り出す` : `<b>スライド</b>${cap(dir < 0 ? '←' : '→', inp.steer * dir > 0.3)} で曲がりながら ${cap('Space', inp.dig > 0)} を押すと板が深く傾き、滑り出す`, touch ? dir : 0, hold / 0.45);
  }
  return slow += (want - slow) * Math.min(1, raw * 6);
}

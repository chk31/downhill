// 板の絵とステッカー。板の片面を横長の絵として描き、3Dの板に貼る。データはこのブラウザにだけ保存する
export const DW = 1024, DH = 224;                                  // 絵の大きさ。右がノーズ（前）
const KEY = 'downhill.deck.v1', HEART = 'M50 88C8 58 6 30 26 20 38 14 47 22 50 32 53 22 62 14 74 20 94 30 92 58 50 88Z';
const ring = (n, a, b, o = -90) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const r = i % 2 ? b : a, q = (o + i * 180 / n) * Math.PI / 180; return `${(50 + r * Math.cos(q)).toFixed(1)} ${(50 + r * Math.sin(q)).toFixed(1)}`; }).join('L') + 'Z';
const dot = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const petals = Array.from({ length: 5 }, (_, i) => { const q = (i * 72 - 90) * Math.PI / 180; return dot(50 + 24 * Math.cos(q), 50 + 24 * Math.sin(q), 19); }).join('');
// [名前, 標準の色, 外形, [色か 0(選んだ色), 形]…]  100×100 の中に描く
export const KINDS = {
  star: ['星', '#ffc247', ring(5, 46, 20)], bolt: ['いなずま', '#ffd84a', 'M58 4 18 56 44 56 36 96 82 38 54 38Z'], heart: ['ハート', '#e8446a', HEART],
  fire: ['炎', '#f0592b', 'M50 4C56 22 84 38 82 64 80 86 64 96 50 96 34 96 18 84 18 64 18 48 30 44 32 28 40 34 44 40 44 48 52 36 54 20 50 4Z', ['#ffd84a', 'M50 52C54 62 66 68 64 80 62 90 56 92 50 92 42 92 36 88 36 78 36 68 46 64 50 52Z']],
  flower: ['桜', '#f59ab5', petals, ['#fff3da', dot(50, 50, 9)]], wave: ['波', '#2a8fb5', dot(50, 50, 46), ['#fff6e3', 'M8 66C22 66 24 34 48 32 66 30 74 46 66 54 60 46 48 48 50 60 52 74 76 72 92 62 88 84 70 96 50 96 28 96 12 82 8 66Z']],
  hill: ['山', '#3d6f9e', 'M50 10 96 88 4 88Z', ['#fff6e3', 'M50 10 66 37 57 33 50 43 42 33 34 37Z']], smile: ['笑顔', '#ffd84a', dot(50, 50, 45), ['#17363d', dot(35, 40, 6) + dot(65, 40, 6) + 'M26 56C32 78 68 78 74 56 66 66 34 66 26 56Z']],
  cat: ['ねこ', '#3a3a44', 'M14 12 36 28 64 28 86 12 88 60C86 82 68 92 50 92 32 92 14 82 12 60Z', ['#ffd84a', dot(33, 54, 8) + dot(67, 54, 8)], ['#17181d', 'M31 47h4v14h-4zM65 47h4v14h-4z'], ['#f59ab5', 'M45 66 55 66 50 72Z']],
  eye: ['目', '#1f8a8c', 'M2 50C24 18 76 18 98 50 76 82 24 82 2 50Z', ['#fff6e3', 'M12 50C30 26 70 26 88 50 70 74 30 74 12 50Z'], [0, dot(50, 50, 19)], ['#17181d', dot(50, 50, 9)]],
  crown: ['王冠', '#ffc247', 'M8 24 30 46 50 14 70 46 92 24 84 82 16 82Z', ['#e8446a', dot(50, 66, 6) + dot(30, 68, 4) + dot(70, 68, 4)]], burst: ['ばくはつ', '#d8492f', ring(12, 47, 32)],
  arrow: ['矢印', '#4bc08a', 'M4 34 54 34 54 10 96 50 54 90 54 66 4 66Z'], torii: ['鳥居', '#d8472c', 'M4 14 96 14 92 28 80 28 80 40 88 40 88 50 80 50 82 92 68 92 67 50 33 50 32 92 18 92 20 50 12 50 12 40 20 40 20 28 8 28Z'],
};
export const COLORS = ['#fff6e3', '#ffc247', '#f0592b', '#e8446a', '#f59ab5', '#7a55c7', '#2a8fb5', '#1f8a8c', '#4bc08a', '#17181d'];
export const BOARDS = ['#e9b872', '#fff6e3', '#33343c', '#d8492f', '#1f6f78', '#7a55c7', '#ffc247', '#f59ab5'];
const FRESH = () => ({ v: 1, bottom: { base: '#1f6f78', items: [{ k: 'wave', x: 190, y: 112, s: 1.7, r: 0 }, { k: 'text', t: '汐見峠', x: 500, y: 112, s: 1.5, r: 0, c: '#fff6e3' }, { k: 'flower', x: 790, y: 90, s: 1.4, r: 0.3 }, { k: 'star', x: 905, y: 140, s: 0.9, r: -0.2 }] }, top: { base: '#33343c', items: [] } });
export let deck = FRESH();
const pics = new Map();
const pic = src => { let i = pics.get(src); if (!i) { i = new Image(); i.onload = () => onpic?.(); i.src = src; pics.set(src, i); } return i.complete && i.naturalWidth ? i : null; };
let onpic = null; export const whenPictures = f => { onpic = f; };
const num = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d, hex = (c, d) => /^#[0-9a-f]{6}$/i.test(c) ? c : d;
function clean(o) {                                                // 保存データを読むときは、知っている形だけ通す
  const f = FRESH(), face = (q, d) => !q || !Array.isArray(q.items) ? d : { base: hex(q.base, d.base), items: q.items.slice(0, 40).filter(i => i && (KINDS[i.k] || (i.k === 'text' && typeof i.t === 'string') || (i.k === 'pic' && /^data:image\/(png|jpeg|webp);base64,/.test(i.src)))).map(i => ({ k: i.k, x: num(i.x, 0, DW, DW / 2), y: num(i.y, 0, DH, DH / 2), s: num(i.s, 0.3, 6, 1), r: num(i.r, -20, 20, 0), ...(hex(i.c) ? { c: i.c } : {}), ...(i.k === 'text' ? { t: i.t.slice(0, 16) } : {}), ...(i.k === 'pic' ? { src: i.src } : {}) })) };
  return { v: 1, bottom: face(o?.bottom, f.bottom), top: face(o?.top, f.top) };
}
export function loadDeck() { try { const s = localStorage.getItem(KEY); if (s) deck = clean(JSON.parse(s)); } catch { /* 保存なし */ } }
export function saveDeck() { try { localStorage.setItem(KEY, JSON.stringify(deck)); return true; } catch { return false; } }
/** ステッカーの半分の幅・高さ（倍率1のとき） */
const ruler = document.createElement('canvas').getContext('2d'), FONT = '900 64px "Zen Kaku Gothic New","Hiragino Sans","Noto Sans CJK JP",sans-serif';
export function extent(i) { if (i.k === 'text') { ruler.font = FONT; return [ruler.measureText(i.t).width / 2 + 8, 40]; } if (i.k === 'pic') { const p = pic(i.src); if (p) { const m = Math.max(p.naturalWidth, p.naturalHeight); return [50 * p.naturalWidth / m, 50 * p.naturalHeight / m]; } } return [50, 50]; }
export function drawSticker(g, i) {
  g.save(); g.translate(i.x, i.y); g.rotate(i.r); g.scale(i.s, i.s); g.lineJoin = 'round';
  if (i.k === 'text') { g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; const c = i.c || '#fff6e3'; g.lineWidth = 14; g.strokeStyle = c === '#17181d' ? '#fff6e3' : '#17181d'; g.strokeText(i.t, 0, 3); g.fillStyle = c; g.fillText(i.t, 0, 3); }
  else if (i.k === 'pic') { const p = pic(i.src), [w, h] = extent(i); g.fillStyle = '#fff'; g.fillRect(-w - 4, -h - 4, 2 * w + 8, 2 * h + 8); if (p) g.drawImage(p, -w, -h, 2 * w, 2 * h); }
  else { const [, col, out, ...more] = KINDS[i.k], c = i.c || col, p = new Path2D(out); g.translate(-50, -50); g.lineWidth = 11; g.strokeStyle = '#fff'; g.stroke(p); g.fillStyle = c; g.fill(p); for (const [q, d] of more) { g.fillStyle = q || c; g.fill(new Path2D(d)); } }
  g.restore();
}
export function drawFace(g, face, name) {
  g.fillStyle = face.base; g.fillRect(0, 0, DW, DH); g.fillStyle = '#ffffff1c'; for (let k = 0; k < 7; k++) g.fillRect(0, 14 + k * 32, DW, 3);      // 板の木目
  if (name === 'bottom') { g.fillStyle = '#00000018'; g.fillRect(0, 0, DW, 6); g.fillRect(0, DH - 6, DW, 6); }
  for (const i of face.items) drawSticker(g, i);
}

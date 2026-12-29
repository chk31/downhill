// ボードの着せかえ画面。ステッカーを指やマウスで動かし、2本指・角のつまみ・スライダーで大きさと向きを変える
import { BOARD_LIST, boardOf, stats } from './boards.js';
import { DW, DH, KINDS, COLORS, BOARDS, deck, saveDeck, drawFace, drawSticker, extent, whenPictures } from './stickers.js';
const el = id => document.getElementById(id), $ = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const PADX = 40, PADY = 70, W = DW + PADX * 2, H = DH + PADY * 2;      // 板のまわりの余白。はみ出したステッカーのつまみも触れるように
/** 板の輪郭。選んだ板の3Dと同じ形 */
function outline(g, x, y, o) { const z0 = o[0][1], len = o.at(-1)[1] - z0, w = Math.max(...o.map(p => p[0])), at = ([a, z], s) => [x + Math.max(0, Math.min(1, (z - z0) / len)) * DW, y + DH / 2 + s * a / w * DH / 2]; g.beginPath(); o.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...at(p, -1))); [...o].reverse().forEach(p => g.lineTo(...at(p, 1))); g.closePath(); }
export function initDeck({ changed, close, board, choose }) {
  const root = el('deck'), cv = el('deck-view'), g = cv.getContext('2d'), touch = new Map(); let side = 'bottom', sel = null, grip = null, timer = 0;
  cv.width = W; cv.height = H; const face = () => deck[side], say = t => { el('deck-msg').textContent = t; };
  const clampI = i => { i.x = Math.max(0, Math.min(DW, i.x)); i.y = Math.max(0, Math.min(DH, i.y)); i.s = Math.max(0.3, Math.min(6, i.s)); i.r = Math.atan2(Math.sin(i.r), Math.cos(i.r)); };
  const knob = i => { const [w, h] = extent(i), c = Math.cos(i.r), s = Math.sin(i.r), x = (w + 6) * i.s, y = (h + 6) * i.s; return [Math.max(-PADX + 18, Math.min(DW + PADX - 18, i.x + x * c - y * s)), Math.max(-PADY + 18, Math.min(DH + PADY - 18, i.y + x * s + y * c))]; };
  function paint() {
    g.clearRect(0, 0, W, H); g.save(); outline(g, PADX, PADY, boardOf(board()).shape); g.lineJoin = 'round'; g.save(); g.clip(); g.translate(PADX, PADY); drawFace(g, face(), side); g.restore(); g.lineWidth = 6; g.strokeStyle = '#17363d'; g.stroke(); g.restore();
    if (sel) { const [w, h] = extent(sel), [kx, ky] = knob(sel); g.save(); g.translate(PADX, PADY); g.save(); g.translate(sel.x, sel.y); g.rotate(sel.r); g.setLineDash([12, 8]); g.lineWidth = 5; for (const c of ['#17363d', '#ffc247']) { g.strokeStyle = c; g.lineDashOffset = c === '#ffc247' ? 10 : 0; g.strokeRect(-(w + 6) * sel.s, -(h + 6) * sel.s, 2 * (w + 6) * sel.s, 2 * (h + 6) * sel.s); } g.restore(); g.setLineDash([]); g.beginPath(); g.arc(kx, ky, 17, 0, 7); g.fillStyle = '#ffc247'; g.fill(); g.strokeStyle = '#17363d'; g.stroke(); g.restore(); }
    el('deck-tools').classList.toggle('off', !sel); for (const e of el('deck-tools').querySelectorAll('input,button')) e.disabled = !sel; if (sel) { el('deck-size').value = sel.s; el('deck-turn').value = Math.round(sel.r * 180 / Math.PI); }
    for (const b of el('deck-base').children) b.setAttribute('aria-pressed', b.dataset.c === face().base); for (const b of el('deck-color').children) b.setAttribute('aria-pressed', !!sel && b.dataset.c === (sel.c || KINDS[sel.k]?.[1]));
    for (const s of ['bottom', 'top']) el('deck-' + s).setAttribute('aria-pressed', s === side);
  }
  const commit = () => { paint(); changed(); clearTimeout(timer); timer = setTimeout(() => say(saveDeck() ? '' : '保存できる量を超えました。画像を減らしてください'), 250); };
  const put = i => { if (face().items.length >= 40) return say('1つの面に貼れるのは40枚までです'); const n = face().items.length; Object.assign(i, { x: DW / 2 + (n % 5 - 2) * 90, y: DH / 2 + (n % 3 - 1) * 16, s: i.s || 1.5, r: 0 }); face().items.push(i); sel = i; say(''); commit(); };
  // ---- 指とマウス ----
  const at = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * W / b.width - PADX, (e.clientY - b.top) * H / b.height - PADY]; };
  const hit = ([x, y]) => { const slack = 14; return face().items.findLast(i => { const [w, h] = extent(i), c = Math.cos(-i.r), s = Math.sin(-i.r), dx = x - i.x, dy = y - i.y; return Math.abs(dx * c - dy * s) <= w * i.s + slack && Math.abs(dx * s + dy * c) <= h * i.s + slack; }) || null; };
  const two = () => { const [a, b] = [...touch.values()]; return [Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, Math.atan2(b[1] - a[1], b[0] - a[0]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch { /* 既に離れた */ } const p = at(e); touch.set(e.pointerId, p);
    if (touch.size === 2 && sel) { const [d, a, x, y] = two(); grip = { two: 1, d, a, x, y, i: { ...sel } }; return; }
    if (touch.size > 1) return; const unit = W / cv.getBoundingClientRect().width;
    if (sel) { const [x, y] = knob(sel); if (Math.hypot(p[0] - x, p[1] - y) < Math.max(30, 24 * unit)) { grip = { knob: 1, d: Math.hypot(p[0] - sel.x, p[1] - sel.y) || 1, a: Math.atan2(p[1] - sel.y, p[0] - sel.x), i: { ...sel } }; return; } }
    sel = hit(p); grip = sel && { p, i: { ...sel } }; paint();
  });
  cv.addEventListener('pointermove', e => {
    if (!touch.has(e.pointerId)) return; const p = at(e); touch.set(e.pointerId, p); if (!grip || !sel) return; const o = grip.i;
    if (grip.two) { if (touch.size < 2) return; const [d, a, x, y] = two(); sel.s = o.s * d / grip.d; sel.r = o.r + a - grip.a; sel.x = o.x + x - grip.x; sel.y = o.y + y - grip.y; }
    else if (grip.knob) { sel.s = o.s * Math.hypot(p[0] - o.x, p[1] - o.y) / grip.d; sel.r = o.r + Math.atan2(p[1] - o.y, p[0] - o.x) - grip.a; }
    else { sel.x = o.x + p[0] - grip.p[0]; sel.y = o.y + p[1] - grip.p[1]; }
    clampI(sel); commit();
  });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { touch.delete(e.pointerId); if (touch.size === 1 && sel && grip) grip = { p: [...touch.values()][0], i: { ...sel } }; else if (!touch.size) grip = null; });
  cv.addEventListener('wheel', e => { if (!sel) return; e.preventDefault(); if (e.shiftKey) sel.r += (e.deltaY || e.deltaX) * 0.003; else sel.s *= Math.exp(-e.deltaY * 0.0015); clampI(sel); commit(); }, { passive: false });
  const drop = () => { const a = face().items, k = a.indexOf(sel); if (k >= 0) a.splice(k, 1); sel = null; commit(); };
  cv.addEventListener('keydown', e => { const m = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.code]; if (!sel) return; if (m) { e.preventDefault(); sel.x += m[0]; sel.y += m[1]; clampI(sel); commit(); } else if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); drop(); } });
  root.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape') shut(); });      // ゲーム側のキー操作に渡さない
  // ---- 道具 ----
  el('deck-size').oninput = e => { sel.s = +e.target.value; commit(); }; el('deck-turn').oninput = e => { sel.r = e.target.value * Math.PI / 180; commit(); };
  el('deck-up').onclick = () => { const a = face().items; a.splice(a.indexOf(sel), 1); a.push(sel); commit(); }; el('deck-copy').onclick = () => { const o = sel; put({ ...o }); if (sel !== o) { Object.assign(sel, { s: o.s, r: o.r, x: Math.min(DW, o.x + 60), y: Math.min(DH, o.y + 20) }); commit(); } }; el('deck-del').onclick = drop;
  const swatch = (c, f, n) => { const b = $('button', { type: 'button', title: c }); b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', n + c); b.onclick = f; return b; };
  el('deck-color').append(...COLORS.map(c => swatch(c, () => { sel.c = c; commit(); }, 'ステッカーの色 '))); el('deck-base').append(...BOARDS.map(c => swatch(c, () => { face().base = c; commit(); }, '板の色 ')));
  el('deck-list').append(...Object.entries(KINDS).map(([k, [name]]) => { const c = $('canvas', { width: 112, height: 112 }), b = $('button', { type: 'button', title: name }, c); b.setAttribute('aria-label', name + 'を貼る'); drawSticker(c.getContext('2d'), { k, x: 56, y: 56, s: 0.9, r: 0 }); b.onclick = () => put({ k }); return b; }));
  el('deck-text').onsubmit = e => { e.preventDefault(); const t = el('deck-word').value.trim().slice(0, 16); if (t) { put({ k: 'text', t, c: '#fff6e3' }); el('deck-word').value = ''; } };
  el('deck-pic').onclick = () => el('deck-file').click();
  el('deck-file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const b = await createImageBitmap(f), k = Math.min(1, 220 / Math.max(b.width, b.height)), c = $('canvas', { width: Math.max(1, b.width * k | 0), height: Math.max(1, b.height * k | 0) }), q = c.getContext('2d'); q.drawImage(b, 0, 0, c.width, c.height); put({ k: 'pic', src: c.toDataURL('image/webp', 0.85) }); } catch { say('この画像は読み込めませんでした'); } };
  for (const s of ['bottom', 'top']) el('deck-' + s).onclick = () => { side = s; sel = null; paint(); };
  let sure = 0; const clear = el('deck-clear'); clear.onclick = () => { if (!sure) { sure = 1; clear.textContent = 'もう一度押すとはがす'; setTimeout(() => { sure = 0; clear.textContent = '全部はがす'; }, 2500); return; } face().items = []; sel = null; commit(); };
  const shut = () => { sel = null; saveDeck(); root.hidden = true; close(); }; el('deck-done').onclick = shut; whenPictures(() => { paint(); changed(); });
  // ---- 種類を選ぶ ----
  const thumb = (c, o) => { const q = c.getContext('2d'), k = c.width / 1.72; c.height = c.height; q.beginPath(); const at = (s, [a, z]) => [(z + 0.86) * k, c.height / 2 + s * a * k]; o.shape.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...at(-1, p))); [...o.shape].reverse().forEach(p => q.lineTo(...at(1, p))); q.closePath(); q.fillStyle = o.color; q.strokeStyle = '#17363d'; q.lineWidth = 4; q.lineJoin = 'round'; q.fill(); q.stroke(); };
  el('pick-list').append(...BOARD_LIST.map(o => { const c = $('canvas', { width: 220, height: 56 }), b = $('button', { type: 'button' }, c, $('b', { textContent: o.name })); b.dataset.id = o.id; thumb(c, o); b.onclick = () => { choose(o.id); pick(); }; return b; }));
  el('pick-stats').append(...stats('standard').map(([n]) => $('div', {}, $('dt', { textContent: n }), $('dd', {}, $('i', {}, $('em'))))));
  function pick() {
    const o = boardOf(board()); for (const b of el('pick-list').children) b.setAttribute('aria-pressed', b.dataset.id === o.id);
    el('pick-name').textContent = o.name; el('pick-lead').textContent = o.lead; el('pick-good').textContent = o.good; el('pick-bad').textContent = o.bad;
    stats(o.id).forEach(([n, v], i) => { const d = el('pick-stats').children[i], e = d.querySelector('em'); e.style.transform = `scaleX(${v / 10})`; e.className = v > 5.4 ? 'up' : v < 4.6 ? 'down' : ''; d.querySelector('dd').setAttribute('aria-label', `10のうち${v.toFixed(0)}`); });
  }
  const tab = p => { root.classList.toggle('picking', p); el('tab-pick').setAttribute('aria-pressed', p); el('tab-art').setAttribute('aria-pressed', !p); root.scrollTop = 0; if (p) pick(); else paint(); };
  el('tab-pick').onclick = () => tab(true); el('tab-art').onclick = () => tab(false);
  return { get picking() { return !root.hidden && root.classList.contains('picking'); }, open() { root.hidden = false; sel = null; say(''); tab(true); el('deck-done').focus({ preventScroll: true }); }, get shown() { return !root.hidden; } };
}

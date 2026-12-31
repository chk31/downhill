// 自己ベストとゴーストの保存。コースとボードの組み合わせごとに持つ
// ブラウザの中と、公開ページではアカウントごとの非公開の置き場（db）の両方に書く。ブラウザ側は環境によってリロードで消えるので、両方を読み、速いほうを残す
const key = (id, board) => `${id}-${board}`, BKEY = k => 'downhill.best.v4.' + k, GKEY = k => 'downhill.ghost.v3.' + k;
// 性能を変えてボードを分ける前の記録は、もう比べられないので消す
const OLD = /^downhill\.(best\.v[23]|ghost)(\.|$)(?!v3\.)/;
const okB = b => b && typeof b.time === 'number' && isFinite(b.time) && b.time > 0, plain = b => ({ time: b.time, splits: [...(b.splits || [])], misses: b.misses | 0, board: String(b.board || 'standard') });
const okG = g => g && g.v === 1 && g.time > 0 && isFinite(g.time) && typeof g.data === 'string' && Array.isArray(g.base), clean = g => ({ v: 1, time: g.time, base: [...g.base], data: g.data });
const best = {}, tape = {}, synced = {}; let doc = null, far = null, busy = false, again = false, keys = [], local = true;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, drop = k => { try { localStorage.removeItem(k); } catch { /* 保存不可 */ } };
try { for (const k of Object.keys(localStorage)) if (OLD.test(k)) localStorage.removeItem(k); } catch { /* 保存なし */ }
export const saves = () => local || !!doc;

export function loadBest(id, board) {
  const k = key(id, board); if (!best[k]) { const b = read(BKEY(k)); if (okB(b)) best[k] = { ...plain(b), board }; }
  return best[k] || null;
}
export function saveBest(id, board, b) { const k = key(id, board); best[k] = plain(b); if (!write(BKEY(k), best[k])) local = false; push(); }
export function loadGhost(id, board) {
  const k = key(id, board); if (!tape[k]) { const g = read(GKEY(k)); if (okG(g)) tape[k] = clean(g); }
  sync(k); return tape[k] || null;
}
export function saveGhost(id, board, g) { const k = key(id, board); tape[k] = clean(g); write(GKEY(k), tape[k]); if (synced[k] === 2) send(k); else sync(k); }
export function clearBest(id, board) {
  const k = key(id, board);
  delete best[k]; delete tape[k]; drop(BKEY(k)); drop(GKEY(k)); push(); if (far) { synced[k] = 2; (async () => { try { await far(k).delete(); } catch { /* 通信できない */ } })(); }
}
const send = async k => { if (far && tape[k]) try { await far(k).set(tape[k]); } catch { /* ブラウザ側だけ */ } };
/** アカウント側のゴーストと比べ、速いほうを両方に残す。大きいので、使うコースとボードの分だけ読む */
async function sync(k) {
  if (!far || synced[k]) return; synced[k] = 1;
  try { const s = await far(k).get(); if (synced[k] === 2) return; if (s.metadata?.fromCache) { synced[k] = 0; return; } synced[k] = 2; const b = s.exists && okG(s.data()) ? clean(s.data()) : null, a = tape[k]; if (b && (!a || b.time < a.time)) { tape[k] = b; write(GKEY(k), b); } else if (a && (!b || a.time < b.time)) send(k); } catch { synced[k] = 0; }
}
/** 書き込みは1つずつ。途中で変わったら、終わってからもう一度書く */
async function push() {
  if (!doc) return; if (busy) { again = true; return; } busy = true;
  try { await doc.set(Object.fromEntries(keys.filter(k => best[k]).map(k => [k, best[k]]))); } catch { /* 通信できなければブラウザ側だけ */ }
  busy = false; if (again) { again = false; push(); }
}
/** 公開ページなら、アカウント側の記録とつなぐ。changed: 読み終わったとき呼ぶ */
export async function connect(courses, boards, changed) {
  keys = courses.flatMap(c => boards.map(b => { loadBest(c, b); return key(c, b); })); try { localStorage.setItem('downhill.probe', '1'); localStorage.removeItem('downhill.probe'); } catch { local = false; }
  try {
    const use = globalThis.claude?.use; if (!use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return;
    const me = await user.id(); if (!me) return; const at = n => db.doc(`data/users/${me}/${n}`), d = at('best-3'), snap = await d.get(); if (snap.metadata?.fromCache) return;      // 本当の中身が読めないうちは上書きしない
    const old = snap.exists ? snap.data() : {}; let newer = false;
    for (const k of keys) { const a = best[k], b = okB(old[k]) ? plain(old[k]) : null; if (b && (!a || b.time < a.time)) { best[k] = b; write(BKEY(k), b); } else if (a && (!b || a.time < b.time)) newer = true; }
    doc = d; far = k => at('ghost-3-' + k); if (newer) push(); changed(); sweep(at, courses);
  } catch { /* ブラウザ側だけで続ける */ }
}
/** アカウント側に残る、前の記録とゴーストを消す。目印の2つは最後に消し、途中で切れても次に続きから消せるようにする */
async function sweep(at, courses) {
  try { const marks = ['records', 'records-by-board'], have = await Promise.all(marks.map(m => at(m).get())); if (!have.some(s => s.exists)) return; for (const n of [...courses, ...keys]) await at('ghost-' + n).delete(); for (const m of marks) await at(m).delete(); } catch { /* 次に開いたとき、もう一度 */ }
}

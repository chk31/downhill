// 自己ベストの保存。ブラウザの中と、公開ページではアカウントごとの非公開の置き場（db）の両方に書く。
// ブラウザ側は環境によってリロードで消えるので、両方を読み、速いほうを残す
const KEY = id => 'downhill.best.v2' + (id === 'toge' ? '' : '.' + id);      // 汐見峠は以前からのキーのまま
const ok = b => b && typeof b.time === 'number' && isFinite(b.time) && b.time > 0, mem = {};
let doc = null, busy = false, again = false, ids = [], local = true;
const plain = b => ({ time: b.time, splits: [...(b.splits || [])], misses: b.misses | 0, board: String(b.board || 'standard') });
const keep = id => { try { localStorage.setItem(KEY(id), JSON.stringify(mem[id])); } catch { local = false; } };
export const saves = () => local || !!doc;
export function loadBest(id) {
  if (!mem[id]) try { const b = JSON.parse(localStorage.getItem(KEY(id))); if (ok(b)) mem[id] = plain(b); } catch { /* 保存なし */ }
  return mem[id] || null;
}
export function saveBest(id, b) { mem[id] = plain(b); keep(id); push(); }
// ゴースト（いちばん速かった走りの記録）。大きいのでベストとは別に、コースごとに置く
const GKEY = id => 'downhill.ghost.' + id, tape = {}, okG = g => g && g.v === 1 && g.time > 0 && isFinite(g.time) && typeof g.data === 'string' && Array.isArray(g.base), clean = g => ({ v: 1, time: g.time, base: [...g.base], data: g.data });
let far = null; const keepG = id => { try { localStorage.setItem(GKEY(id), JSON.stringify(tape[id])); } catch { /* 保存不可 */ } };
export function loadGhost(id) { if (!tape[id]) try { const g = JSON.parse(localStorage.getItem(GKEY(id))); if (okG(g)) tape[id] = clean(g); } catch { /* 保存なし */ } return tape[id] || null; }
const pushG = id => { if (far) (async () => { try { await far(id).set(clean(tape[id])); } catch { /* ブラウザ側だけ */ } })(); };
export function saveGhost(id, g) { tape[id] = clean(g); keepG(id); pushG(id); }
/** アカウント側のゴーストと比べ、速いほうを両方に残す */
async function syncGhost(id) { try { const snap = await far(id).get(); if (snap.metadata?.fromCache) return; const b = snap.exists && okG(snap.data()) ? clean(snap.data()) : null, a = loadGhost(id); if (b && (!a || b.time < a.time)) { tape[id] = b; keepG(id); } else if (a && (!b || a.time < b.time)) pushG(id); } catch { /* 通信できない */ } }
export function clearBest(id) { delete tape[id]; try { localStorage.removeItem(GKEY(id)); } catch { /* 保存不可 */ } if (far) (async () => { try { await far(id).delete(); } catch { /* 通信できない */ } })(); delete mem[id]; try { localStorage.removeItem(KEY(id)); } catch { /* 保存不可 */ } push(); }
/** 書き込みは1つずつ。途中で変わったら、終わってからもう一度書く */
async function push() {
  if (!doc) return; if (busy) { again = true; return; } busy = true;
  try { await doc.set(Object.fromEntries(ids.filter(loadBest).map(id => [id, loadBest(id)]))); } catch { /* 通信できなければブラウザ側だけ */ }
  busy = false; if (again) { again = false; push(); }
}
/** 公開ページなら、アカウント側の記録とつなぐ。changed: 記録が増えたとき呼ぶ */
export async function connect(courses, changed) {
  ids = courses; ids.forEach(loadBest); try { localStorage.setItem('downhill.probe', '1'); localStorage.removeItem('downhill.probe'); } catch { local = false; }
  try {
    const use = globalThis.claude?.use; if (!use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return;
    const me = await user.id(); if (!me) return; const d = db.doc(`data/users/${me}/records`), snap = await d.get(); if (snap.metadata?.fromCache) return;      // 本当の中身が読めないうちは上書きしない
    const old = snap.exists ? snap.data() : {}; let got = false, newer = false;
    for (const id of ids) { const a = loadBest(id), b = ok(old[id]) ? plain(old[id]) : null; if (b && (!a || b.time < a.time)) { mem[id] = b; keep(id); got = true; } else if (a && (!b || a.time < b.time)) newer = true; }
    doc = d; if (newer) push(); if (got) changed();
    far = id => db.doc(`data/users/${me}/ghost-${id}`); ids.forEach(syncGhost);
  } catch { /* ブラウザ側だけで続ける */ }
}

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
export function clearBest(id) { delete mem[id]; try { localStorage.removeItem(KEY(id)); } catch { /* 保存不可 */ } push(); }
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
    const far = snap.exists ? snap.data() : {}; let got = false, newer = false;
    for (const id of ids) { const a = loadBest(id), b = ok(far[id]) ? plain(far[id]) : null; if (b && (!a || b.time < a.time)) { mem[id] = b; keep(id); got = true; } else if (a && (!b || a.time < b.time)) newer = true; }
    doc = d; if (newer) push(); if (got) changed();
  } catch { /* ブラウザ側だけで続ける */ }
}

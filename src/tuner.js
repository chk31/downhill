// 開発パネル。params.js の定義から自動生成する
import { GROUPS, DEFS, P, DEFAULTS, applyParams, changed, saveParams, exportText, parseText } from './params.js';
const $ = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
export function initTuner(api) {
  const panel = document.getElementById('tuner'), body = document.getElementById('tuner-body'), live = document.getElementById('live'), msg = document.getElementById('tuner-msg'), rows = {};
  const say = t => { msg.textContent = t; clearTimeout(say.t); say.t = setTimeout(() => msg.textContent = '', 3500); };
  const paint = k => { if (rows[k].box) { rows[k].box.checked = !!P[k]; rows[k].row.classList.toggle('mod', !!P[k]); return; } const { d, range, num, row } = rows[k], v = P[k]; range.value = v; if (document.activeElement !== num) num.value = +v.toFixed(5); range.style.setProperty('--p', (v - d[3]) / (d[4] - d[3]) * 100 + '%'); row.classList.toggle('mod', v !== d[2]); };
  const exp = document.getElementById('p-export'), count = () => { exp.textContent = `書き出す（${Object.keys(changed()).length}）`; };
  const all = () => { DEFS.forEach(d => paint(d[0])); count(); };
  const set = (k, v) => { if (v === '' || !isFinite(v)) return; applyParams({ [k]: +v }); paint(k); count(); saveParams(); };
  GROUPS.forEach(([name, defs], gi) => {
    const det = $('details', { open: gi < 4 }, $('summary', { textContent: name }));
    for (const d of defs) {
      if (d[7] === 'switch') {
        const k = d[0], box = $('input', { type: 'checkbox', id: 'r-' + k }), row = $('div', { className: 'row' }, $('label', { className: 'switch', htmlFor: 'r-' + k }, d[1], box), $('small', { textContent: d[6] }));
        box.setAttribute('role', 'switch'); box.onchange = () => { set(k, box.checked ? 1 : 0); box.blur(); }; rows[k] = { box, row }; det.append(row); continue;
      }
      const [k, label, def, min, max, st, help] = d, range = $('input', { type: 'range', id: 'r-' + k, min, max, step: st }), num = $('input', { type: 'number', id: 'n-' + k, min, max, step: st, ariaLabel: label }), reset = $('button', { type: 'button', className: 'reset', textContent: '戻す', title: `初期値 ${def}`, ariaLabel: label + 'を初期値に戻す' });
      const row = $('div', { className: 'row' }, $('label', { htmlFor: 'r-' + k, textContent: label }), num, reset, range, $('small', { textContent: help ? `${help}（${k}）` : k }));
      range.oninput = () => set(k, range.value); range.onpointerup = () => range.blur(); num.onkeydown = e => { if (e.key === 'Enter') num.blur(); }; num.oninput = () => set(k, num.value); num.onblur = () => paint(k); reset.onclick = () => { P[k] = def; paint(k); count(); saveParams(); };
      rows[k] = { d, range, num, row }; det.append(row);
    }
    body.append(det);
  });
  const io = document.getElementById('io');
  const copy = async (t, done) => { io.value = t; io.rows = Math.min(12, Math.max(4, t.split('\n').length + 1)); io.scrollIntoView({ block: 'center' }); try { await navigator.clipboard.writeText(t); say(done); } catch { io.focus(); io.select(); say('下の欄から手動でコピーしてください'); } };
  exp.onclick = () => { const t = exportText(); if (t) copy(t, `変更した${Object.keys(changed()).length}項目をコピーしました`); else { io.scrollIntoView({ block: 'center' }); say('初期値から変えた項目はありません'); } };
  document.getElementById('p-copy').onclick = () => copy(JSON.stringify(P, null, 1), '全定数をコピーしました');
  document.getElementById('p-load').onclick = () => { try { const n = applyParams(parseText(io.value)); all(); saveParams(); say(n ? `${n}項目を読み込みました` : '読み込める項目がありません'); } catch { say('読み込めません。下の欄を確認してください'); } };
  document.getElementById('p-reset').onclick = () => { io.value = JSON.stringify(P, null, 1); Object.assign(P, DEFAULTS); all(); saveParams(); say('初期値に戻しました。直前の値は下の欄にあります'); };
  document.getElementById('p-best').onclick = () => { api.clearBest(); say('このコース・このボードのベストとゴーストを消しました'); };
  const spots = list => document.getElementById('jumps').replaceChildren(...list.map(([name, q]) => { const b = $('button', { type: 'button', textContent: name }); b.dataset.jump = q; b.onclick = () => { api.jump(q); b.blur(); }; return b; }));
  document.getElementById('tuner-close').onclick = () => toggle(false);
  all();
  const toggle = (v = panel.hidden) => { panel.hidden = !v; document.body.classList.toggle('tuning', v); document.getElementById('open-tuner').setAttribute('aria-expanded', v); if (!v) document.activeElement?.blur(); api.resize(); };
  let n = 0;
  return { toggle, spots, update(r) { if (panel.hidden || n++ % 6) return; const f = r.f; live.textContent = `速度 ${r.v.toFixed(1)} m/s　加速 ${r.acc.toFixed(1)}　横 ${r.latAcc.toFixed(1)} m/s²\n角度 ${(r.beta * 57.3).toFixed(0)}°　勾配 ${(f.grade * 100).toFixed(1)}%　半幅 ${f.half.toFixed(1)}m　半径 ${Math.abs(f.k) < 0.001 ? '直線' : (1 / Math.abs(f.k)).toFixed(0) + 'm'}\n位置 ${r.s.toFixed(0)}m　横位置 ${r.lat.toFixed(1)}　ふらつき ${(r.wobble * 100).toFixed(0)}%\n変更中 ${Object.keys(changed()).length}項目`; } };
}

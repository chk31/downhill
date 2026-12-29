// 階段で板が段の角からどれだけ浮くかを、速さごとに測る: node tools/stairhop.mjs
import { track as T, DS, setCourse } from '../src/track.js'; import { stairs, line, tread } from '../src/stairs.js';
setCourse('soi'); const a = T.stair.indexOf(1) * DS; let bad = 0;
for (const hz of [60, 30]) for (const kmh of [30, 45, 60, 90, 110]) { const v = kmh / 3.6, r = { s: a - 6, v }; let max = 0, hits = 0, sum = 0, n = 0, out = 0, row = []; stairs.pose(r, 1 / hz, false, true, 1);
  for (; r.s < a + 64; r.s += v / hz) { const on = !!T.stair[Math.floor(r.s / DS)], o = stairs.pose(r, 1 / hz, on, false, 1); if (!on || r.s < a + 4) continue; const gap = line(r.s) + o.bump - tread(r.s); max = Math.max(max, gap); sum += gap; n++; if (o.hit) hits++; if (row.length < 14) row.push(gap.toFixed(2)); }
  const ok = max < 0.9; if (!ok) bad++; console.log(`${ok ? 'ok' : 'NG'} ${hz}fps ${kmh}km/h 踏面からの高さ 平均${(sum / n).toFixed(2)} 最大${max.toFixed(2)}m 着地${hits}回/30段  ${row.join(' ')}`); }
process.exit(bad ? 1 : 0);

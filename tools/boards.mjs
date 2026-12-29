// 板の種類ごとの完走とタイム: node tools/boards.mjs [コースid]。ボットは補助つき
import { track as T, setCourse } from '../src/track.js'; import { COURSES } from '../src/courses.js'; import { DEFAULTS } from '../src/params.js'; import { BOARD_LIST, tune } from '../src/boards.js'; import { newRun, step } from '../src/physics.js'; import { botInput } from '../src/bot.js';
let bad = 0;
for (const C of COURSES.filter(c => !process.argv[2] || c.id === process.argv[2])) { setCourse(C.id);
  for (const cut of T.cuts.length ? [false, true] : [false]) { let base = 0; console.log(`== ${C.name} ${cut ? '裏道' : '本線'}`);
    for (const b of BOARD_LIST) { const P = tune({ ...DEFAULTS, noAssist: 0 }, b.id), r = newRun(), why = []; let slide = 0, t = 0; r.seed = 1; while (!r.done && t < 400) { const i = botInput(r, P, cut); if (r.air > 0) i.dig = +(r.airT > 0.05); step(r, i, P, 1 / 120, (e, v) => { if (e === 'slide') slide++; if (e === 'bail') why.push(`${v}@${r.s | 0}`); }); t += 1 / 120; }
      base ||= r.time; if (!r.done) bad++; console.log(`${!r.done ? 'NG' : r.misses ? '転倒あり' : 'ok'} ${b.name} ${r.time.toFixed(1)}s (${((r.time / base - 1) * 100).toFixed(1)}%) 最高${(r.top * 3.6).toFixed(0)} スライド${slide} 技${r.tricks} ${why.join(' ')}`); } } }
process.exit(bad ? 1 : 0);

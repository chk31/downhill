// 階段の挙動。shake: 重心のゆれ（走りに効く） drag: 減速 m/s²  pose: 段を降りる見た目  tread: 1段の奥行き m（1 か 2）
// lab/ のテストページは use() で別の案に差し替える
import { track, DS } from './track.js';
const ease = (k, dt) => 1 - Math.exp(-k * dt);
export const rnd = r => (r.seed = r.seed * 16807 % 2147483647) / 2147483647;
/** 段をならした坂の高さ */
export function line(s) { const y = track.y, i = Math.max(0, Math.min(y.length - 2, Math.floor(s / DS))); return y[i] + (y[i + 1] - y[i]) * (s / DS - i); }
/** 踏面の高さ。階段の外では坂と同じ */
export function tread(s, w = stairs.tread) { return track.stair[Math.max(0, Math.floor(s / DS))] ? line((Math.floor(s / w) + 0.5) * w) : line(s); }
const axles = [{ z: 0.47, y: 0, v: 0, o: 0 }, { z: -0.47, y: 0, v: 0, o: 0 }];
export const current = {
  tread: 2,
  shake(r, P, dt) {
    const n = r.stair ? Math.floor(r.s / DS) : -1;
    if (n !== r.step) {      // 段を降りるたびに数え、0.7〜1.5秒ぶん進んだら、次の向きと強さを抽選する
      if (n < 0) r.swayTo = 0; else if (r.step < 0) r.swayN = 1; else if (--r.swayN < 0) { r.swayTo = (rnd(r) < 0.7 ? -Math.sign(r.swayTo) || 1 : Math.sign(r.swayTo) || -1) * (0.5 + 0.5 * rnd(r)); r.swayN = Math.round((0.7 + 0.8 * rnd(r)) * r.v / DS); }
      r.step = n;
    }
    r.swayV += (r.swayTo * P.stairSway * Math.min(1, r.v / 8) - r.swayV) * ease(9, dt); r.sway += (r.swayV - r.sway) * ease(9, dt);      // 2段でならし、なめらかに立ち上げる
  },
  drag: () => 0,
  pose(r, dt, on, snap, k) {      // on: 階段の上  k: 見た目の強さ  → { bump: 板の上下, nod: 体ごとの前後の傾き, hit: 着地の強さ 0..1 }
    // 速いほど落ち方も速め、何km/hでも同じ段数ではねるようにする。重力を一定にすると、速いときに段が先に下がっていき、板が宙に浮いたままになる
    const fast = Math.max(1, r.v / 12.5); let hit = 0;
    for (const w of axles) {      // 前後の車輪は、踏面の端を越えるたびに別々に次の段へ落ちる
      const s = r.s + w.z, base = line(s), floor = on ? tread(s) : base;
      if (!on || snap) { w.y = floor; w.v = 0; w.o *= Math.exp(-12 * dt); continue; }
      w.v -= 30 * fast * fast * dt; w.y += w.v * dt; if (w.y <= floor) { if (w.v < -1.2 * fast) hit = Math.max(hit, -w.v / fast); w.y = floor; w.v = 0; } else if (w.y > floor + 0.9) w.y = floor + 0.9;
      w.o += ((w.y - base) * k - w.o) * ease(45 * fast, dt);
    }
    return { bump: (axles[0].o + axles[1].o) / 2, nod: Math.max(-0.16, Math.min(0.34, 0.7 * (axles[1].o - axles[0].o) / 0.94)), hit: Math.min(1, hit / 5) };      // 前が落ちると前のめり
  },
};
export let stairs = current;
export const use = s => { stairs = s; };

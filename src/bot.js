// 自動走行。タイトル画面のデモ・ゴール後の流し・自動検証に使う
import { frame, track } from './track.js';
import { follow, DEFAULTS } from './params.js';
import { gripAt, carveTilt } from './physics.js';
export function botInput(r, P, useCut = false) {
  // 近道を使うときは、入口の先を近道側の道として読む
  const cut = useCut && r.idx < track.n && track.cuts.find(c => r.s > c.F * 2 - 45 && r.s < c.decide + (r.lat * c.side > track.half[r.idx] ? 20 : 0)), ahead = d => { const s = r.s + d; return frame(cut && s > cut.F * 2 ? cut.a * 2 + s - cut.F * 2 : s); };
  const look = 5 + r.v * 0.55, a = ahead(look);
  const w = a.half / 4.6, m = Math.min(2.6, a.half - 1.5); let lat = Math.max(-m, Math.min(m, a.k * 90 * w));     // カーブの内側へ寄せる
  const gate = useCut && (cut || track.cuts.find(c => r.idx >= c.a && r.idx < c.a + 22)); if (gate && r.s > gate.F * 2 - 20) lat = gate.side * 0.7 * gate.half;      // 分かれ目は外側から入り、2本の道の間へ落ちない
  // 近い順に1つだけ避ける。車は車線の反対側、障害物は開いている側へ
  let hot = 4;
  if (P.obstacles && r.idx < track.n) { const near = r.cones.filter(c => !c.hit && c.s > r.p - 2 && c.s < r.p + r.v * 1.7);
    if (near.length) { const c = near.reduce((t, c) => t + c.lat, 0) / near.length; hot = Math.max(0, near[0].s - r.p) / Math.max(5, r.v); lat = Math.abs(c) < 0.5 * w ? -3 * w : c > 0 ? -1.8 * w : 1.9 * w; } }
  if (P.traffic && r.idx < track.n) for (const c of r.cars) {
    if (!c.on) continue; const d = c.s - r.p, t = Math.max(0, d) / Math.max(2, r.v - c.v);
    if (d > -4 && t < Math.max(hot, 1.3) && t < 4 && Math.abs(lat - c.lat) < 2.5 * w) lat = c.lat > 0 ? -2.2 * w : 1.9 * w;
  }
  const tx = a.x - Math.cos(a.h) * lat, tz = a.z + Math.sin(a.h) * lat;
  let e = Math.atan2(tx - r.x, tz - r.z) - r.dir; e = Math.atan2(Math.sin(e), Math.cos(e));
  // 曲がりきれない速度ならコーナー入口からスライド。手前では立って待つ
  const part = carveTilt(r.v, P), lim = Math.min(1, 0.88 * P.slideTilt / part);      // lim: 滑り出さない範囲で曲がれる強さ
  const early = Math.max(1, Math.sqrt(DEFAULTS.leanRate / P.leanRate));      // 倒しこみの重い板は、早めに滑らせる
  const vmax = f => Math.sqrt(gripAt(f, P) * 0.78 / Math.max(1e-4, Math.abs(f.k) * (1 - follow(P, 'assist'))));
  let over = 0, brake = 0;
  for (let d = 0; d < 6 + r.v * 2.4; d += 4) {
    const f = ahead(d), o = r.v - vmax(f);
    if (d < 4 + r.v * 0.45 * early && o > over) over = o;
    if (r.v - Math.sqrt((vmax(f) + 9 * w) ** 2 + 2 * 2.5 * d) > 0) brake = 1;      // スライドでも足りない速度だけ先に落とす
  }
  if (gate && gate.half < 2 && r.v > 20) brake = 1;                   // 細い裏道へは速度を落として入る
  const slide = over > (r.sliding ? 0 : 1) && Math.abs(r.f.k) > 0.004;
  const kNow = Math.max(Math.abs(r.f.k), Math.abs(ahead(r.v * 0.5).k));
  const drift = Math.abs(e) > 0.13;                                   // 狙いから流されている
  const tight = drift || kNow * r.v * r.v * (1 - follow(P, 'assist')) > gripAt(r.f, P) * P.tuckGrip * 0.75;   // タックでは曲がりきれない
  if (slide && !(r.sliding && e * r.slideDir > 0.12)) {                                                        // 狙いへの向きを、板の傾きの深さに置きかえる
    const dir = r.sliding ? r.slideDir : Math.sign(r.f.k), deep = Math.max(0, Math.min(1, 0.5 - e * 3 * dir)), low = P.slideEnd + 3, T = Math.max(r.sliding ? 0 : P.slideTilt + 6, low + deep * (P.tiltCarve + P.tiltSpeed + P.tiltDig - low));
    return { steer: dir * Math.min(1, T / (part + P.tiltDig)), tuck: 0, brake: 0, dig: 1 };
  }
  const ff = 0.45 * r.f.k * r.v * r.v * (1 - follow(P, 'assist')) / gripAt(r.f, P);   // カーブで外へ流れる分を先に当てる
  return { steer: Math.max(-lim, Math.min(lim, ff - e * 4 - (r.stair ? r.sway * P.stairSway : 0))), tuck: brake || over > 0 || tight ? 0 : 1, brake, dig: 0 };
}

// 自動走行。タイトル画面のデモ・ゴール後の流し・自動検証に使う
import { frame } from './track.js';
export function botInput(r, P) {
  const look = 5 + r.v * 0.55, a = frame(r.s + look);
  let lat = Math.max(-2.6, Math.min(2.6, a.k * 90));     // カーブの内側へ寄せる
  if (P.traffic) for (const c of r.cars) {
    if (!c.on) continue; const d = c.s - r.s, t = d / Math.max(2, r.v - c.v);
    if (d > -4 && t < 2.6 && Math.abs(lat - c.lat) < 2.5) lat = c.lat > 0 ? -2.2 : 1.9;
  }
  if (P.obstacles) { let near = r.cones.filter(c => !c.hit && c.s > r.s - 2 && c.s < r.s + r.v * 1.7);
    if (near.length) { const m = near.reduce((t, c) => t + c.lat, 0) / near.length; lat = near.length && Math.abs(m) < 0.5 ? -3 : m > 0 ? -1.8 : 1.9; } }
  const tx = a.x - Math.cos(a.h) * lat, tz = a.z + Math.sin(a.h) * lat;
  let e = Math.atan2(tx - r.x, tz - r.z) - r.dir; e = Math.atan2(Math.sin(e), Math.cos(e));
  // 曲がりきれない速度ならコーナー入口からスライド。手前では立って待つ
  const vmax = k => Math.sqrt(P.grip * 0.78 / Math.max(1e-4, Math.abs(k) * (1 - P.assist)));
  let over = 0, brake = 0;
  for (let d = 0; d < 6 + r.v * 2.4; d += 4) {
    const k = frame(r.s + d).k, o = r.v - vmax(k);
    if (d < 4 + r.v * 0.45 && o > over) over = o;
    if (r.v - Math.sqrt((vmax(k) + 9) ** 2 + 2 * 2.5 * d) > 0) brake = 1;      // スライドでも足りない速度だけ先に落とす
  }
  const slide = over > (r.sliding ? 0 : 1) && Math.abs(r.f.k) > 0.004;
  const kNow = Math.max(Math.abs(r.f.k), Math.abs(frame(r.s + r.v * 0.5).k));
  const tight = kNow * r.v * r.v * (1 - P.assist) > P.grip * P.tuckGrip * 0.75;   // タックでは曲がりきれない
  if (slide) return { steer: Math.max(-1, Math.min(1, -e * 4)), tuck: 0, brake: 0, slide };
  return { steer: Math.max(-1, Math.min(1, -e * 4)), tuck: brake || over > 0 || tight ? 0 : 1, brake, slide };
}

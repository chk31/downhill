// 階段の試作。形は src/stairs.js の current と同じ。採用した案だけを src/stairs.js へ移す
import { current, line, tread, rnd } from '../src/stairs.js';
const ease = (k, dt) => 1 - Math.exp(-k * dt), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), Z = 0.47;
/** 目標の速さを超えたぶんだけ、段に車輪を取られて減速する */
const hold = (v0, k) => r => Math.min(7, Math.max(0, r.v - v0) * k);      // 速く入っても急停止にはしない
/** 1段ごとに番号が変わったとき true */
const stepped = (r, w) => { const n = r.stair ? Math.floor(r.s / w) : -1, hit = n !== r.step && n >= 0 && r.step >= 0; r.step = n; return hit; };
const settle = (r, dt, k = 5) => { r.sway += (0 - r.sway) * ease(k, dt); };
/** 前後の車輪を踏面につける。fall: 落ちる速さ m/s。体は knee の割合だけひざで吸収し、板だけを段に沿わせる */
function follow(w, fall, knee, tilt, bounce = 0) {
  const o = [0, 0]; let body = 0;
  return (r, dt, on, snap, k) => {
    let hit = 0; [Z, -Z].forEach((z, i) => {
      const s = r.s + z, y = on ? (tread(s, w) - line(s)) * k : 0;
      if (snap) { o[i] = y; return; }
      const drop = line(s) - line(s + 0.01), floor = o[i] + drop / 0.01 * r.v * dt;      // 板の高さは世界で見て止まったまま、坂だけが下がっていく
      if (!on) { o[i] *= 1 - ease(14, dt); return; }
      if (floor <= y + 0.005) { o[i] = y; return; }      // 踏面の上を転がる
      const n = Math.max(y, floor - fall * dt); if (n === y && floor - y > 0.03) { hit = 1; } o[i] = n;
    });
    const bump = (o[0] + o[1]) / 2 + (hit ? bounce : 0); body += (bump * (1 - knee) - body) * ease(16, dt); if (snap) body = 0;
    r.absorb = clamp(body - bump, -0.2, 0.22); r.pitch = clamp((o[1] - o[0]) / (2 * Z), -0.2, 0.45) * tilt;
    return { bump, nod: 0, hit: hit * clamp(r.v / 14, 0.35, 0.8) };
  };
}
const plain = { ...current, pose: (...a) => { a[0].absorb = a[0].pitch = 0; return current.pose(...a); } };

export const SYSTEMS = [
  { id: 'now', name: '今の階段', note: '比べるための現状。車輪が段から放物線で落ちる。', sys: plain },
  {
    id: 'stick', name: '吸いつき', note: '車輪が1段ずつ踏面に落ちて貼りつき、体はひざで受ける。段で速さが抑えられ、ゆれは弱め。',
    sys: { tread: 2, drag: hold(9.5, 1.1), shake(r, P, dt) { current.shake(r, { ...P, stairSway: P.stairSway * 0.6 }, dt); }, pose: follow(2, 7, 0.8, 1) },
  },
  {
    id: 'rattle', name: 'ガタガタ', note: '段は細かめ（奥行き1m）。段の角をなめるように速く下り、板が細かく震える。ゆれは小さく波のように続く。',
    sys: {
      tread: 1, drag: hold(14, 0.5),
      shake(r, P, dt) {
        if (r.stair) { if (r.step < 0) { r.step = 0; r.swayN = rnd(r) * 6.28; r.swayTo = rnd(r) * 6.28; r.swayV = 0; } r.swayV += dt; r.sway = P.stairSway * 0.6 * Math.min(1, r.swayV * 1.2) * Math.min(1, r.v / 8) * (0.62 * Math.sin(r.swayN + r.swayV * 2.1) + 0.38 * Math.sin(r.swayTo + r.swayV * 3.7)); } else { r.step = -1; settle(r, dt); }
      },
      pose: (() => { let n = 0, o = 0, body = 0; return (r, dt, on, snap, k) => {
        const u = r.s % 1, rise = on ? line(r.s) - line(r.s + 1) : 0, want = on ? (rise * 0.32 - rise * 0.5 * u * Math.min(1, 10 / Math.max(4, r.v))) * k : 0; o += (want - o) * (snap ? 1 : ease(60, dt)); const m = Math.floor(r.s), hit = on && m !== n ? 0.3 : 0; n = m;
        body += (o * 0.3 - body) * ease(14, dt); r.absorb = clamp(body - o, -0.15, 0.15); r.pitch = on ? (0.14 * Math.sin(r.s * 6.28) + 0.05 * Math.sin(r.s * 17)) * k : 0; return { bump: o, nod: 0, hit };
      }; })(),
    },
  },
  {
    id: 'thud', name: 'ドスン', note: 'ゆっくり1段ずつ重く落ちる。着地のたびに左右どちらかへ小さくはじかれ、すぐ収まる。',
    sys: {
      tread: 2, drag: hold(6.8, 1.6),
      shake(r, P, dt) {
        if (stepped(r, 2)) r.swayTo = (rnd(r) < 0.6 ? -Math.sign(r.swayTo) || 1 : Math.sign(r.swayTo) || 1) * P.stairSway * (0.7 + 0.7 * rnd(r));      // 落ちた衝撃
        r.swayTo *= Math.exp(-3.2 * dt); if (!r.stair) r.swayTo = 0; r.sway += (r.swayTo - r.sway) * ease(12, dt);
      },
      pose: follow(2, 4.5, 0.55, 1.1),
    },
  },
  {
    id: 'slope', name: '踏み外し', note: 'ふだんはほとんどゆれない。ときどき1段だけ踏み外して、片側へ大きく持っていかれる。すぐ戻せば抜けられる。',
    sys: {
      tread: 2, drag: hold(11, 0.8),
      shake(r, P, dt) {
        const hit = stepped(r, 2); if (!r.stair) { r.swayN = 4; r.swayTo = 0; }
        else if (hit && --r.swayN <= 0) { r.swayTo = (rnd(r) < 0.5 ? -1 : 1) * P.stairSway * 1.35; r.swayV = 0.5; r.swayN = 6 + Math.floor(rnd(r) * 6); }      // 6〜11段に1回、0.5秒
        r.swayV -= dt; if (r.swayV < 0) r.swayTo = 0; r.sway += (r.swayTo - r.sway) * ease(r.swayTo ? 14 : 6, dt);
      },
      pose: follow(2, 7, 0.8, 1),
    },
  },
];

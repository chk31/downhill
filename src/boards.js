// 板の種類。走りの定数（params.js）に、倍率 mul と加算 add をかけるだけ。スタンダードは補正なし
// shape: [半幅, 前後位置] を後ろから前へ。lift: その位置の板の反り上がり。truck: 車軸の前後位置  wheel: 車輪の半径
import { DEFAULTS } from './params.js';
export const BOARD_LIST = [
  { id: 'standard', name: 'スタンダード', lead: 'くせのない1枚。どのコースも同じ手ごたえで走れる。', good: 'なんでもこなす', bad: '飛びぬけた所はない', mul: {}, add: {},
    shape: [[0, -0.62], [0.09, -0.56], [0.13, -0.3], [0.13, 0.3], [0.08, 0.56], [0, 0.64]], lift: () => 0, truck: 0.42, wheel: 0.045, color: '#ef6a3a' },
  { id: 'downhill', name: 'ダウンヒル', lead: '伏せたときの伸びが段違い。重くて曲がり始めが遅く、曲がると速さも落ちやすい。早めに倒しこむ。', good: '最高速と、高速での安定', bad: '曲がる・切り返す・跳ぶ',
    mul: { dragTuck: 0.7, carveScrub: 1.15, slideFriction: 1.15, leanRate: 0.55, leanReturn: 0.7, turnRate: 0.75, grip: 0.9, pushAccel: 0.7, airShift: 0.5, jumpPop: 0.6 }, add: { wobbleStart: 12, slideTilt: 5 },
    shape: [[0, -0.76], [0.07, -0.74], [0.1, -0.64], [0.1, -0.5], [0.135, -0.4], [0.135, 0.4], [0.1, 0.5], [0.1, 0.64], [0.06, 0.75], [0, 0.79]], lift: z => Math.max(0, Math.min(1, (Math.abs(z) - 0.4) / 0.1)) * 0.035, truck: 0.58, wheel: 0.058, color: '#d8492f' },
  { id: 'carver', name: 'カーバー', lead: '吸いつくように曲がる。速いカーブも、速さを落とさず滑らせずに抜けられる。', good: '曲がる力と切り返しの速さ', bad: '直線の伸びと、高速での安定',
    mul: { grip: 1.3, turnRate: 1.3, leanRate: 1.6, leanReturn: 1.4, digTurn: 1.4, carveScrub: 0.4, dragTuck: 1.36, dragStand: 1.05 }, add: { slideTilt: 6, wobbleStart: -5, tuckGrip: 0.12 },
    shape: [[0, -0.48], [0.07, -0.5], [0.115, -0.38], [0.112, -0.12], [0.15, 0.2], [0.13, 0.42], [0.07, 0.56], [0, 0.6]], lift: z => Math.max(0, -z - 0.36) * 0.35, truck: 0.34, wheel: 0.05, color: '#1f9a94' },
  { id: 'freeride', name: 'フリーライド', lead: '触れるだけで滑り出す。スライドしても速さが落ちにくく、FLOWも早くたまる。', good: '入りやすく、速さの残るスライド', bad: '滑らせずに曲がること',
    mul: { slideFriction: 0.45, slideTurn: 1.4, slideIn: 1.5, slideOut: 1.3, flowGain: 1.8, flowCut: 1.2, dragTuck: 0.97, dragStand: 0.9, carveScrub: 1.2, grip: 0.92 }, add: { slideTilt: -6, slideEnd: -4, slideAngle: 8 },
    shape: [[0, -0.6], [0.1, -0.6], [0.128, -0.53], [0.095, -0.47], [0.095, -0.37], [0.135, -0.3], [0.135, 0.3], [0.095, 0.37], [0.095, 0.47], [0.128, 0.53], [0.1, 0.6], [0, 0.6]], lift: () => 0, truck: 0.42, wheel: 0.045, color: '#ffc247' },
  { id: 'trick', name: 'トリック', lead: '高く跳び、空中で大きく動ける。技が決まるたびにFLOWがどっと増える。', good: 'ジャンプ・空中・階段・こぎ出し', bad: '高速での安定と、曲がったときの失速',
    mul: { jumpPop: 2, jumpGravity: 0.78, airShift: 2, airControl: 1.4, trickPop: 1.4, trickFlow: 2.2, landWobble: 0.25, stairSway: 0.5, pushAccel: 1.8, dragTuck: 1.04, dragStand: 0.85, carveScrub: 1.2, slideFriction: 1.1 }, add: { wobbleStart: -3, airEdge: 1 },
    shape: [[0, -0.5], [0.06, -0.49], [0.105, -0.41], [0.112, -0.3], [0.112, 0.3], [0.105, 0.41], [0.06, 0.49], [0, 0.5]], lift: z => Math.max(0, Math.abs(z) - 0.33) * 0.6, truck: 0.27, wheel: 0.034, color: '#fff3da' },
];
export const boardOf = id => BOARD_LIST.find(b => b.id === id) || BOARD_LIST[0];
/** 板の補正をかけた走りの定数。調整画面の値が土台になる */
export function tune(P, id) {
  const { mul, add } = boardOf(id), o = { ...P }; for (const k in mul) o[k] *= mul[k]; for (const k in add) o[k] += add[k];
  o.slideTilt = Math.max(o.slideTilt, 6); o.slideEnd = Math.min(Math.max(o.slideEnd, 3), o.slideTilt - 3); o.tuckGrip = Math.min(1, o.tuckGrip); o.slideAngle = Math.min(90, o.slideAngle); o.airControl = Math.min(1, o.airControl); return o;
}
/** 選ぶ画面の4本の棒（0〜10、スタンダードが5）。近い性能をまとめ、実際の補正値から計算する */
export function stats(id) {
  const D = DEFAULTS, t = tune(D, id), up = k => Math.log2(t[k] / D[k]), bar = v => Math.max(1, Math.min(10, 5 + v));
  return [['スピード', bar((t.wobbleStart - D.wobbleStart) * 0.17 - up('dragTuck') * 5)],      // 最高速と、高速での安定
    ['カーブ', bar(up('grip') * 4 + up('leanRate') * 1.5 - up('carveScrub') * 1.2)],      // 曲がる力、切り返し、曲がったときの速度残り
    ['スライド', bar((D.slideTilt - t.slideTilt) * 0.15 - up('slideFriction') * 2.6)],      // 入りやすさと、滑ったときの速度残り
    ['ジャンプ', bar((up('jumpPop') + up('airShift') - up('jumpGravity')) * 1.8)]];
}
const KEY = 'downhill.board';
export const loadBoard = () => { try { return boardOf(localStorage.getItem(KEY)).id; } catch { return 'standard'; } };
export const saveBoard = id => { try { localStorage.setItem(KEY, id); } catch { /* 保存不可 */ } };

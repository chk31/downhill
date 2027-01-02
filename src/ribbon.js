// 道に沿った面を張る道具。街と電脳で使う
import * as THREE from '../lib/three.module.min.js';
import { track as T, locate } from './track.js';
import { Builder, vmat } from './world.js';
export const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
export const hazeMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
/** 階段の段鼻。細い縞なので、遠くではちらつかないよう薄れて消える */
export const noseMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
noseMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= 1. - smoothstep(14., 48., vViewPosition.z) * .85;\n#include <opaque_fragment>'); };
export const markMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
export const lineGlow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
/** 小数サンプル位置 q の、横 lat・高さ y の点 */
export function at(q, lat, y) {
  q = q < T.n ? Math.max(0, Math.min(T.n - 1.001, q)) : Math.min(T.x.length - 1.001, q); const i = q | 0, f = q - i, l = a => a[i] + (a[i + 1] - a[i]) * f, h = l(T.h);
  return new THREE.Vector3(l(T.x) - Math.cos(h) * lat, l(T.y) - lat * l(T.bank) + y, l(T.z) + Math.sin(h) * lat);
}
const mf = {};
/** 裏道の面の点。本線に重なる点は本線のふちへ寄せるので、境目がふちの線どおりに切れる */
export function under(q, lat, y) {
  const p = at(q, lat, 0), o = T.sep[q | 0] || T.sep[(q | 0) + 1]; if (o) { const f = locate(p.x, p.z, o[1], mf); const w = f.half + f.edge - 0.06, c = T.cuts.find(c => q >= c.a - 1 && q <= c.b), s = c ? c.side : Math.sign(f.lat); if (Math.abs(f.lat) < w) { const h = f.h; p.x = f.x - Math.cos(h) * s * w; p.z = f.z + Math.sin(h) * s * w; p.y = f.y - s * w * f.bank - 0.02; return p; } }
  p.y += y; return p;
}
export const yaw = q => { const i = Math.max(0, q < T.n ? Math.min(T.n - 2, q | 0) : Math.min(T.x.length - 2, q | 0)); return T.h[i] + (T.h[i + 1] - T.h[i]) * (q - i); };
export const basis = (q, lat, y, ry = 0) => new THREE.Matrix4().makeRotationY(yaw(q) + ry).setPosition(at(q, lat, y));
/** 200mごとの束。lit: 光を受ける / glow: 自発光 / haze: 光のにじみ / mark: 路面の線 */
export class Strip {
  constructor(root) { this.root = root; this.open(); }
  open() { this.lit = new Builder(); this.road = new Builder(); this.glow = new Builder(); this.haze = new Builder(); this.mark = new Builder(); this.nose = new Builder(); this.lglow = new Builder(); }
  /** q0→q1 の間に (lat1,y1)-(lat2,y2) の帯を張る */
  r(b, q0, q1, a1, y1, a2, y2, col) { b.quad(at(q0, a1, y1), at(q1, a1, y1), at(q1, a2, y2), at(q0, a2, y2), col); }
  /** r と同じ。本線に重なる裏道用 */
  u(b, q0, q1, a1, y1, a2, y2, col) { b.quad(under(q0, a1, y1), under(q1, a1, y1), under(q1, a2, y2), under(q0, a2, y2), col); }
  close() {
    for (const [b, m, cast, recv] of [[this.lit, vmat, 1, 1], [this.road, vmat, 0, 1], [this.mark, markMat, 0, 1], [this.nose, noseMat, 0, 1], [this.glow, glowMat, 0, 0], [this.lglow, lineGlow, 0, 0], [this.haze, hazeMat, 0, 0]]) if (b.p.length) { const o = new THREE.Mesh(b.geometry(), m); o.castShadow = !!cast; o.receiveShadow = !!recv; if (m === hazeMat) o.renderOrder = 2; this.root.add(o); }
    this.open();
  }
}
/** その場所がどの道からも離れているか。y を渡すと、その高さより上にある道だけは無視しない */
export function clear(x, z, rad, top = Infinity) {
  for (const [a, b] of T.paths) for (let i = a; i < b; i += 2) { const d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2, w = rad + T.half[i] + T.edge[i]; if (d < w * w && top > T.y[i] - 5) return false; }
  return true;
}

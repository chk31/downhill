// 板の3D。種類ごとの輪郭・反り・車輪を組み立て、両面に絵を貼る
import * as THREE from '../lib/three.module.min.js';
import { Builder, vmat } from './world.js';
import { DW, DH, deck, drawFace } from './stickers.js';
import { boardOf } from './boards.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Board {
  constructor(id) {
    this.group = new THREE.Group(); this.faces = {}; this.wheels = []; this.parts = [];
    for (const n of ['top', 'bottom']) { const c = document.createElement('canvas'); c.width = DW; c.height = DH; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.faces[n] = { g: c.getContext('2d'), t, m: new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.28 }) }; }
    this.paint(); this.set(id);
  }
  add(geo, mat) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; this.group.add(m); this.parts.push(m); return m; }
  set(id) {
    for (const m of this.parts) { this.group.remove(m); m.geometry.dispose(); } this.parts = []; this.wheels = [];
    const { shape: o, lift, truck, wheel, color } = boardOf(id), b = new Builder(), side = new THREE.Color('#a8643a');
    for (let i = 0; i < o.length - 1; i++) { const [a, z] = o[i], [c, w] = o[i + 1], y = lift(z), q = lift(w); for (const s of [-1, 1]) b.quad(V(s * a, .1 + y, z), V(s * a, .125 + y, z), V(s * c, .125 + q, w), V(s * c, .1 + q, w), side); }
    for (const z of [-truck, truck]) { const h = 0.1 + lift(z) - wheel; b.box(0.24, 0.03, 0.05, 0, wheel, z, '#aab0b5'); b.box(0.08, h, 0.08, 0, wheel + h / 2, z, '#8d9499'); }
    this.add(b.geometry(), vmat); for (const n in this.faces) this.add(this.face(o, lift, n), this.faces[n].m).castShadow = false;
    for (const z of [-truck, truck]) for (const x of [-0.14, 0.14]) { const q = new Builder(); q.geo(new THREE.CylinderGeometry(wheel, wheel, 0.06, 8), new THREE.Matrix4().makeRotationZ(Math.PI / 2), new THREE.Color(color)); q.box(0.065, 0.02, 0.02, 0, wheel * 0.55, 0, '#26303f'); const m = this.add(q.geometry(), vmat); m.position.set(x, wheel, z); this.wheels.push(m); }
    this.wheel = wheel;
  }
  /** 絵を貼る面。絵の右がノーズ */
  face(o, lift, name) {
    const s = name === 'top' ? 1 : -1, y = name === 'top' ? 0.127 : 0.098, z0 = o[0][1], len = o.at(-1)[1] - z0, wide = Math.max(...o.map(p => p[0])) * 2.03, pos = [], uv = [], idx = [];
    for (const [x, z] of o) for (const k of [-1, 1]) { pos.push(k * x, y + lift(z), z); uv.push(Math.max(0, Math.min(1, (z - z0) / len)), 0.5 + s * k * x / wide); }
    for (let i = 0; i < o.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? s : 0), 3)); return g;
  }
  paint() { for (const n in this.faces) { const f = this.faces[n]; drawFace(f.g, deck[n], n); f.t.needsUpdate = true; } }
}
/** 選ぶ画面用の小さな展示台。ゲームと同じ描画器で隅に描き、2Dの canvas へ写す */
export class Showcase {
  constructor(id) {
    this.board = new Board(id); this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#cfe3df'); this.scene.add(this.board.group, new THREE.HemisphereLight('#ffffff', '#8fb0a8', 2.2)); const l = new THREE.DirectionalLight('#fff2d8', 2); l.position.set(1, 2, 1.5); this.scene.add(l);
    this.cam = new THREE.PerspectiveCamera(26, 2, 0.1, 20); this.t = 0; this.turn = 0;
  }
  draw(gl, cv, dt) {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const r = gl.getPixelRatio(), W = Math.round(w * r), H = Math.round(h * r); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    this.t += dt; const g = this.board.group; g.rotation.set(0, Math.PI / 2 + 0.35 * Math.sin(this.t * 0.7) + this.turn, 0); g.rotateZ(-0.65 - 1.1 * Math.cos(this.t * 0.6)); g.position.y = 0;      // 表と裏が交互に見えるよう、ゆっくり傾ける
    const k = Math.max(1.7, 4 / (w / h)); this.cam.aspect = w / h; this.cam.position.set(0, 0.25 * k, 0.97 * k); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix();
    const S = gl.getSize(new THREE.Vector2()); gl.setScissorTest(true); gl.setScissor(0, 0, w, h); gl.setViewport(0, 0, w, h); gl.render(this.scene, this.cam); cv.getContext('2d').drawImage(gl.domElement, 0, gl.domElement.height - H, W, H, 0, 0, W, H); gl.setScissorTest(false); gl.setViewport(0, 0, S.x, S.y);
  }
}

// コースごとの景色を組み立て、切り替え時に前の景色を片付ける
import * as THREE from '../lib/three.module.min.js';
import { track } from './track.js';
import { reseed, vmat } from './world.js';
import { buildToge } from './world-toge.js';
import { buildToge2 } from './world-toge2.js';
import { buildCity } from './world-city.js';
import { buildCyber } from './world-cyber.js';
import { buildArt } from './world-art.js';
import * as ribbon from './ribbon.js';
export const BUILD = { toge: buildToge, toge2: buildToge2, soi: buildCity, cyber: buildCyber, art: buildArt }, SHARED = new Set([vmat, ribbon.glowMat, ribbon.hazeMat, ribbon.markMat, ribbon.noseMat, ribbon.lineGlow]);
let cur = null;
export function buildScene(scene, shadow) {
  if (cur) { scene.remove(cur.root); cur.root.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); o.shadow?.dispose?.(); if (o.material && !SHARED.has(o.material)) { o.material.map?.dispose(); o.material.dispose(); } }); }
  const root = new THREE.Group(); reseed(7); const w = BUILD[track.course.id](root); w.sun.shadow.mapSize.setScalar(shadow); scene.fog = w.fog; scene.add(root); cur = { ...w, root }; return cur;
}

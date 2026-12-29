import * as THREE from '../lib/three.module.min.js';
import { P, loadParams } from './params.js';
import { track, DS, frame, locate, surfaceY, rideY, sideType, START, setCourse } from './track.js';
import { COURSES } from './courses.js';
import { newRun, step, place, overspeed } from './physics.js';
import { botInput } from './bot.js';
import { buildScene } from './scene.js';
import { Rider } from './rider.js';
import { Fx } from './fx.js';
import { initAudio, updateAudio, sfx } from './audio.js';
import { initInput, readInput } from './input.js';
import { initTuner } from './tuner.js';
import { loadDeck } from './stickers.js';
import { initDeck } from './deck.js';
import { boardOf, tune, loadBoard, saveBoard } from './boards.js';
import { Showcase } from './board3d.js';
import { coach, startCoach, stopCoach, coaching, learned } from './coach.js';

const el = id => document.getElementById(id), body = document.body;
const coarse = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
loadParams(); loadDeck(); body.classList.toggle('touch', coarse);

async function boot() {
  let gl; try { gl = new THREE.WebGLRenderer({ canvas: el('view'), antialias: true, powerPreference: 'high-performance' }); } catch { el('loading').textContent = 'WebGLを使えないため表示できません。別のブラウザで開いてください。'; return; }
  await Promise.race([document.fonts?.load('80px "Dela Gothic One"', '汐見峠').catch(() => {}), new Promise(r => setTimeout(r, 1800))]);
  await new Promise(r => setTimeout(r, 30));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.15, 9000); cam.rotation.order = 'YXZ';
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
  let saved = 'toge'; try { saved = localStorage.getItem('downhill.course') || saved; } catch { /* 保存なし */ }
  let course = setCourse(saved), world = buildScene(scene, 2048);
  let board = loadBoard(), show3d = null; const rider = new Rider(scene, board), fx = new Fx(scene);
  let dpr = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);
  const resize = () => { const w = el('stage').clientWidth, h = el('stage').clientHeight; gl.setPixelRatio(dpr); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(el('stage'));

  let tuner = null, r = newRun(START + 40, 16), state = 'title', paused = false, best = null, practice = false, toast = 0; fx.setCourse(r);
  // 汐見峠の記録は以前からのキーをそのまま使う
  const bestKey = id => 'downhill.best.v2' + (id === 'toge' ? '' : '.' + id), loadBest = id => { try { const b = JSON.parse(localStorage.getItem(bestKey(id))); return typeof b?.time === 'number' ? b : null; } catch { return null; } };
  best = loadBest(course.id);
  const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  const say = (t, kind = '') => { const m = el('msg'); m.textContent = t; m.className = kind; void m.offsetWidth; m.classList.add('show'); toast = 1.5; };
  const show = s => { state = s; body.classList.toggle('riding', s === 'ride'); el('title').hidden = s !== 'title'; el('hud').hidden = s !== 'ride'; el('result').hidden = s !== 'result'; };
  const demo = () => { r = newRun(START + 40, 16); fx.reset(); snap = true; };
  function cards() {
    el('courses').replaceChildren(...COURSES.map(c => { const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('span'), m = c.id === course.id ? best : loadBest(c.id); b.dataset.id = c.id; b.setAttribute('aria-pressed', c.id === course.id); n.textContent = c.name; t.textContent = m ? `${fmt(m.time)} ${boardOf(m.board).name}` : '記録なし'; b.append(n, t); b.onclick = () => select(c.id); return b; }));
    el('lead').textContent = course.lead; el('b-deck').textContent = 'ボード：' + boardOf(board).name; tuner?.spots(track.course.spots);
  }
  let busy = false, deckUI = null;
  function select(id) {
    if (id === course.id || busy) return; busy = true; body.classList.add('loading');
    setTimeout(() => { course = setCourse(id); world = buildScene(scene, 2048); best = loadBest(id); r = newRun(START + 40, 16); fx.setCourse(r); snap = true; busy = false; body.classList.remove('loading'); cards(); document.querySelector(`#courses [data-id="${id}"]`)?.focus({ preventScroll: true }); try { localStorage.setItem('downhill.course', id); } catch { /* 保存不可 */ } }, 60);
  }
  function title() { setPause(false); stopCoach(false); show('title'); demo(); cards(); }
  const setPause = v => { paused = v && state === 'ride'; el('pause').hidden = !paused; if (paused) el('b-resume').focus(); };
  // 初めての人（記録も、説明を終えた印もない）には操作説明を出す。途中でやり直したら最初から
  const novice = () => !learned() && !COURSES.some(c => loadBest(c.id));
  function start(lesson) { if (busy || deckUI?.shown) return; const teach = lesson === true || novice() || (state === 'ride' && coaching()); if (teach) startCoach(); else stopCoach(false); initAudio(); r = newRun(); practice = false; fx.reset(); snap = true; setPause(false); el('split').textContent = best ? `ベスト ${fmt(best.time)}` : ''; show('ride'); document.activeElement?.blur(); }
  function jump(q) { if (state !== 'ride') start(); stopCoach(false); setPause(false); const s = START + (track.finish - START) * q; r = newRun(s, 16); practice = true; r.splits = [0, 0, 0].slice(0, Math.floor(q * 4)); place(r, s, 16); fx.reset(); snap = true; el('split').textContent = '記録なし'; }
  function finish() {
    const rec = !practice && r.started && (!best || r.time < best.time), old = best;
    if (rec) { best = { time: r.time, splits: r.splits, misses: r.misses, board }; try { localStorage.setItem(bestKey(course.id), JSON.stringify(best)); } catch { /* 保存不可 */ } }
    el('r-head').textContent = practice ? '練習おわり' : r.misses === 0 ? 'ノーミス！' : rec ? '自己ベスト' : 'ゴール';
    el('r-time').textContent = practice ? '--:--' : fmt(r.time); el('r-best').textContent = practice ? '途中からの走行は記録されません' : rec ? (old ? `自己ベスト更新 −${(old.time - r.time).toFixed(2)}秒` : '最初の記録です') : `ベストまで +${(r.time - best.time).toFixed(2)}秒（${boardOf(best.board).name}）`; el('r-board').textContent = 'ボード：' + boardOf(board).name;
    el('r-top').textContent = (r.top * 3.6).toFixed(0); el('r-miss').textContent = r.misses; el('r-near').textContent = r.nears || 0;
    setTimeout(() => { if (r.done && state === 'ride') { show('result'); el('b-again').focus({ preventScroll: true }); } }, 3400);
  }
  // 空中アクションは、いちど出すまで段差のたびに知らせる
  let knows = false; try { knows = !!localStorage.getItem('downhill.trick'); } catch { /* 保存なし */ } const known = () => { if (knows) return; knows = true; try { localStorage.setItem('downhill.trick', '1'); } catch { /* 保存不可 */ } };
  let stairTip = false;
  const emit = (e, v) => {
    if (state !== 'ride') return; sfx[e]?.(v);
    if (e === 'save') say('セーフ', 'good'); if (e === 'cut') say('近道', 'good');
    if (e === 'trickOk') say(v.kind === 'flip' ? (v.n > 1 ? `フリップ ×${v.n}` : 'フリップ') : 'グラブ', 'good'); if (e === 'trickMiss') say('回しきれず', 'bad');
    if (e === 'stair' && !stairTip) { stairTip = true; say('階段：揺れたら反対へ', 'good'); }
    if (e === 'trick') known(); if (e === 'jump' && !knows && !coaching()) say(body.classList.contains('touch') ? '空中でタップ' : '空中で Space', 'good');
    if (e === 'near') { r.nears = (r.nears || 0) + 1; say('ニアミス', 'good'); }
    if (e === 'scrape') { say('接触', 'bad'); kick = 0.5; } if (e === 'land') kick = Math.max(kick, 0.4); if (e === 'cone') { say(track.course.words.cone, 'bad'); kick = 0.35; } if (e === 'bail') { say(v, 'bad'); kick = 1; }
    if (e === 'respawn') snap = true;
    if (e === 'split' && !practice) { const d = best?.splits?.[v] != null ? r.time - best.splits[v] : null; el('split').textContent = `区間${v + 1}　${fmt(r.time)}` + (d == null ? '' : `　${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`); el('split').className = d == null ? '' : d < 0 ? 'fast' : 'slow'; }
    if (e === 'finish') finish();
  };
  initInput((c, e) => {
    if (deckUI.shown) return;
    if (c === 'Tab' || c === 'Backquote') { e.preventDefault(); tuner.toggle(); return; }
    if (c === 'KeyR' && state !== 'title') start();
    else if ((c === 'Escape' || c === 'KeyP') && state === 'ride') setPause(!paused);
    else if (c === 'Enter' && state === 'title' && e.target.closest('#courses [aria-pressed=true]')) { e.preventDefault(); start(); }
    else if (c === 'Enter' && state !== 'ride' && e.target.tagName !== 'BUTTON') start();
    else if (state === 'title' && (c === 'ArrowLeft' || c === 'ArrowRight') && !e.target.closest('#tuner')) select(COURSES[(COURSES.indexOf(course) + (c === 'ArrowRight' ? 1 : COURSES.length - 1)) % COURSES.length].id);
  });
  const clearBest = () => { best = null; try { localStorage.removeItem(bestKey(course.id)); } catch { /* 保存不可 */ } cards(); };
  tuner = initTuner({ jump, resize, clearBest }); let snap = true, kick = 0;
  deckUI = initDeck({ board: () => board, choose: id => { board = id; saveBoard(id); rider.deck.set(id); show3d?.board.set(id); cards(); }, changed: () => { rider.deck.paint(); show3d?.board.paint(); }, close: () => { body.classList.remove('decking'); el('b-deck').focus({ preventScroll: true }); } }); document.fonts?.ready.then(() => rider.deck.paint());
  el('b-deck').onclick = () => { body.classList.add('decking'); deckUI.open(); };
  for (const id of ['b-start', 'b-again', 'b-restart']) el(id).onclick = () => start();
  el('b-lesson').onclick = () => start(true); el('coach-skip').onclick = () => { stopCoach(true); el('coach-skip').blur(); };
  for (const id of ['b-title', 'b-select']) el(id).onclick = title;
  el('b-resume').onclick = () => { setPause(false); el('b-resume').blur(); }; el('open-tuner').onclick = () => tuner.toggle(); el('b-pause').onclick = () => setPause(!paused);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });

  // ---------------------------------------------------------------- カメラ
  const V = () => new THREE.Vector3(), pos = V(), fwd = V(), up = V(), left = V(), mat = new THREE.Matrix4(), look = V(), cp = V(), cf = {}, af = {};
  let near = 0, sideX = 0, sideY = 0, yaw = 0, roll = 0, fov = 60, tt = 0, gradeS = 0.08, latS = 0;
  function camera(dt) {
    tt += dt; const e = k => snap ? 1 : 1 - Math.exp(-k * dt), ahead = frame(r.s + 8 + r.v * 0.6, af);
    near += ((r.air > 0 && r.trick?.kind === 'grab' ? 1 : 0) - near) * e(7);      // つかんだときは板へ寄る
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); if (snap) yaw = r.dir;
    const want = r.dir + wrap(ahead.h - r.dir) * P.camLook * (r.mode === 'bail' ? 0 : 1); yaw += wrap(want - yaw) * e(P.camLag);
    const orbit = state === 'title' ? Math.sin(tt * 0.13) * 0.75 : r.pose ? Math.PI * (1 - 0.06 * Math.sin(tt * 0.5)) : 0, y2 = yaw + orbit, sp = Math.min(1, r.v / P.fovSpeed), low = 1 - 0.16 * r.tuck, dist = P.camDist * (state === 'title' ? 1.15 : 1) * (1 - 0.46 * near) * (r.pose ? (cam.aspect < 1 ? 0.98 : 0.8) : 1);
    cp.set(pos.x - Math.sin(y2) * dist, 0, pos.z - Math.cos(y2) * dist); locate(cp.x, cp.z, r.idx, cf);
    const cs = sideType(cf.i, cf.lat), cl = cf.half + (cs === 'w' ? cf.edge - 0.3 : cs === 'c' ? cf.edge + 1.8 : 99), ex = Math.abs(cf.lat) - cl;      // 壁の中に入らない
    if (ex > 0) { const q = Math.sign(cf.lat) * ex; cp.x += Math.cos(cf.h) * q; cp.z -= Math.sin(cf.h) * q; cf.lat -= q; } gradeS += (r.f.grade - gradeS) * e(4);
    const py = pos.y - bump - r.air * 0.45; cp.y = Math.max(py + dist * gradeS * Math.cos(yaw + orbit - r.f.h), Math.abs(cf.lat) < 8 ? surfaceY(cf, cf.lat) : pos.y) + P.camHeight * low;
    cam.position.copy(cp); look.set(pos.x + Math.sin(yaw) * 9, py + 1.05 - gradeS * 9 * P.camPitch * (track.course.pitch ?? 1), pos.z + Math.cos(yaw) * 9); if (orbit) look.lerp(pos.clone().setY(pos.y + 1), Math.min(1, Math.abs(orbit) * 1.4)); cam.up.set(0, 1, 0); cam.lookAt(look);
    latS += (r.lean * Math.min(1, r.v / 15) - latS) * e(5); roll = -latS * P.camRoll * (calm ? 0 : 1); cam.rotateZ(roll);
    kick = Math.max(0, kick - dt * 2.2); const sh = calm ? 0 : (P.shake * sp ** 3 * 0.012 + kick * 0.05 + (r.stair && r.mode === 'ride' ? 0.006 * P.stairShake * Math.min(1, r.v / 14) : 0) + r.wobble * 0.012) * (paused ? 0 : 1); cam.rotateX(Math.sin(tt * 47) * sh); cam.rotateY(Math.sin(tt * 39 + 1) * sh);
    fov += ((state === 'title' ? 62 : P.fovMin + (P.fovMax - P.fovMin) * sp ** 1.3) - fov) * e(4); const v = cam.aspect < 0.8 ? Math.min(105, fov * 1.12) : fov; if (Math.abs(cam.fov - v) > 0.01) { cam.fov = v; cam.updateProjectionMatrix(); }
    // ゴールの札が出たら、札のない側へ人物を寄せる
    const on = state === 'result', w = el('stage').clientWidth, h = el('stage').clientHeight, wide = w > h * 1.05; sideX += ((on && wide ? 0.2 : 0) - sideX) * e(4); sideY += ((on && !wide ? 0.19 : 0) - sideY) * e(4);
    if (sideX + sideY > 0.002) cam.setViewOffset(w, h, w * sideX, h * sideY, w, h); else if (cam.view?.enabled) cam.clearViewOffset();
    snap = false;
  }
  let bump = 0; const axles = [{ z: 0.47, y: 0, v: 0, o: 0 }, { z: -0.47, y: 0, v: 0, o: 0 }];
  let tiltG = 0.08, tiltB = 0;      // 道を乗り換えたときに体が一瞬で傾かないようにならす
  function pose(dt) {
    const q = snap ? 1 : 1 - Math.exp(-14 * dt); tiltG += (r.f.grade - tiltG) * q; tiltB += (r.f.bank - tiltB) * q;
    const st = r.stair && r.mode === 'ride' && r.air <= 0, sm = Math.min(1.2, P.stairShake) * (calm ? 0.3 : 1); let hit = 0;
    for (const w of axles) {      // 前後の車輪は、踏面の端を越えるたびに別々に次の段へ落ちる
      const s = r.s + w.z, i = Math.max(0, Math.min(track.y.length - 2, Math.floor(s / DS))), line = track.y[i] + (track.y[i + 1] - track.y[i]) * (s / DS - i), floor = st && track.stair[i] ? (track.y[i] + track.y[i + 1]) / 2 : line;
      if (!st || snap) { w.y = floor; w.v = 0; w.o *= Math.exp(-12 * dt); continue; }
      w.v -= 30 * dt; w.y += w.v * dt; if (w.y <= floor) { if (w.v < -1.2) hit = Math.max(hit, -w.v); w.y = floor; w.v = 0; } else if (w.y > floor + 1.2) { w.y = floor + 1.2; w.v = 0; }
      w.o += ((w.y - line) * sm - w.o) * (1 - Math.exp(-45 * dt));
    }
    bump = (axles[0].o + axles[1].o) / 2; const nod = Math.max(-0.16, Math.min(0.34, 0.7 * (axles[1].o - axles[0].o) / (axles[0].z - axles[1].z)));      // 前が落ちると前のめり
    if (hit && state === 'ride' && !paused) { sfx.step(Math.min(1, hit / 5)); kick = Math.max(kick, 0.3 * sm * Math.min(1, hit / 5)); }
    const air = Math.min(1, r.air * 2.5), gr = tiltG * (1 - air * 0.75) + nod;
    pos.set(r.x, rideY(r) - (r.fall ? 9 * r.bail * r.bail : 0) + r.air + bump, r.z); const slopeAt = h => { const a = -(h - r.f.h); return -gr * Math.cos(a) - tiltB * Math.sin(a); };
    const h = r.dir - r.beta; fwd.set(Math.sin(h), slopeAt(h), Math.cos(h)).normalize(); left.set(Math.cos(h), slopeAt(h + Math.PI / 2), -Math.sin(h)).normalize(); up.crossVectors(fwd, left).normalize(); left.crossVectors(up, fwd);
    mat.makeBasis(left, up, fwd).scale(new THREE.Vector3(1.12, 1.12, 1.12)).setPosition(pos); fwd.set(Math.sin(r.dir), 0, Math.cos(r.dir));
  }
  const hud = { t: el('time'), s: el('speed'), f: el('flow'), w: el('wob'), p: el('prog'), m: el('miss'), last: '' };
  let airT = 1, last = performance.now(), slow = 0, fast = 0;
  function tick(now) {
    requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; let dt = Math.min(0.05, Math.max(0, raw));
    if (raw < 0.2) { slow = raw > 0.024 ? slow + 1 : Math.max(0, slow - 1); if (slow > 90 && dpr > 0.8) { dpr = Math.max(0.75, dpr * 0.8); slow = 0; resize(); } }      // 重い端末では解像度を下げる
    const inp = readInput(); if (inp.start && !deckUI.shown) state === 'ride' && !r.done ? setPause(!paused) : start(); if (paused) dt = 0;
    dt *= state === 'title' ? 0.85 : P.timeScale; if (state === 'ride' && !paused && !r.done) dt *= coach(r, inp, Math.min(0.2, raw)); else if (r.done) stopCoach(false);
    if (deckUI.shown) { if (deckUI.picking) (show3d ||= new Showcase(board)).draw(gl, el('pick-view'), calm ? 0 : Math.min(0.05, raw)); return; }      // 選ぶ画面では、走りは止めて板だけ描く
    airT += ((state === 'ride' && r.air > 0 && !r.done ? P.airSlow : 1) - airT) * Math.min(1, raw * 14); dt *= airT;
    const TP = tune(P, board); rider.limit = TP.slideTilt;
    const BP = state === 'title' || r.done ? { ...TP, noAssist: 0 } : TP;      // デモ走行は補助つきのまま
    if (dt > 0) { const n = Math.ceil(dt / (1 / 120)); for (let i = 0; i < n; i++) { const auto = state === 'title' || r.done, q = auto ? botInput(r, BP) : inp; if (r.done) { q.tuck = 0; q.brake = r.v > 3 ? 1 : 0; q.dig = 0; if (r.s > track.len - 45) { q.brake = 1; r.v *= Math.exp(-5 * dt / n); } } step(r, q, BP, dt / n, emit); }
      if (state === 'title' && r.done) demo(); }
    if (r.done && state !== 'title' && dt > 0) { r.goal = (r.goal || 0) + dt; if (r.goal > 0.6) r.v *= Math.exp(-2.2 * dt); if (r.goal > 1.8 && !r.air) { r.pose = true; r.v = 0; } }      // ゴールしたら止まり、板を掲げる
    pose(dt); rider.update(r, dt, mat); fx.update(r, pos, fwd, dt, P, calm); camera(dt); world.update(pos, fwd); world.tick?.(dt); updateAudio(r, P, !paused && state !== 'title');
    if (toast > 0 && (toast -= dt) <= 0) el('msg').classList.remove('show');
    if (state !== 'title') { hud.t.textContent = practice ? '練習' : fmt(r.time); hud.s.textContent = Math.round(r.v * 3.6); el('hud').classList.toggle('hot', r.mode === 'ride' && !r.done && overspeed(r, TP) > 0.5); hud.f.style.transform = `scaleX(${r.flow.toFixed(3)})`; hud.f.parentElement.classList.toggle('max', r.flow >= 1); el('hud').classList.toggle('wobble', r.wobble > 0.25); hud.w.style.transform = `scaleX(${r.wobble.toFixed(3)})`; hud.p.style.setProperty('--q', Math.min(1, Math.max(0, (r.p - START) / (track.finish - START)))); hud.m.textContent = r.misses ? `ミス ${r.misses}` : 'ノーミス'; }
    tuner.update(r); gl.render(scene, cam);
  }
  resize(); show('title'); cards(); el('loading').remove();
  window.__game = { get board() { return board; }, get r() { return r; }, start, jump, P, gl, botInput, select, title, setRun: s => { r = newRun(s, 20); snap = true; }, info: () => gl.info.render };
  requestAnimationFrame(t => { last = t; tick(t); });
}
boot().catch(e => { console.error(e); const l = el('loading'); if (l) l.textContent = '読み込みに失敗しました。ページを開き直してください。'; });

import * as THREE from '../lib/three.module.min.js';
import { P, loadParams } from './params.js';
import { stairs } from './stairs.js';
import { loadBest, saveBest, clearBest, saves, connect, loadGhost, saveGhost } from './store.js';
import { track, frame, locate, surfaceY, rideY, sideType, START, setCourse } from './track.js';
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
import { BOARD_LIST, boardOf, tune, loadBoard, saveBoard } from './boards.js';
import { Showcase } from './board3d.js';
import { Ghost, Recorder } from './ghost.js';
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
  let board = loadBoard(), show3d = null; const rider = new Rider(scene, board), fx = new Fx(scene), ghost = new Ghost(scene), rec = new Recorder();
  let dpr = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);
  const resize = () => { const w = el('stage').clientWidth, h = el('stage').clientHeight; gl.setPixelRatio(dpr); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(el('stage'));

  let tuner = null, r = newRun(START + 40, 16), state = 'title', paused = false, best = null, practice = false, toast = 0; fx.setCourse(r);
  // 競う相手。ふだんは全ボードでいちばん速い記録、切り替えると今のボードの記録。best にはその相手の記録を入れる
  let all = true; try { all = localStorage.getItem('downhill.rival') !== 'same'; } catch { /* 保存なし */ }
  const records = id => BOARD_LIST.map(b => loadBest(id, b.id)).filter(Boolean).sort((a, b) => a.time - b.time), rival = id => all ? records(id)[0] || null : loadBest(id, board);
  /** 相手のゴースト。録画が残っていなければ、次に速いボードのものを使う */
  const rivalGhost = id => { for (const b of all ? records(id).map(q => q.board) : [board]) { const g = loadGhost(id, b); if (g) return [g, b]; } return [null, board]; };
  const face = () => { best = rival(course.id); rivalGhost(course.id); };
  face(); let taped = false, note = 0, hudAt = 0;      // taped: この走りを保存したか  note: 区間タイムを出しておく残り秒
  const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
  const say = (t, kind = '') => { const m = el('msg'); m.textContent = t; m.className = kind; void m.offsetWidth; m.classList.add('show'); toast = 1.5; };
  const show = s => { state = s; body.classList.toggle('riding', s === 'ride'); el('title').hidden = s !== 'title'; el('hud').hidden = s !== 'ride'; el('result').hidden = s !== 'result'; };
  const demo = () => { r = newRun(START + 40, 16); fx.reset(); snap = true; };
  function cards() {
    el('courses').replaceChildren(...COURSES.map(c => { const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('span'), m = rival(c.id); b.dataset.id = c.id; b.setAttribute('aria-pressed', c.id === course.id); n.textContent = c.name; t.textContent = m ? `${fmt(m.time)} ${boardOf(m.board).name}` : '記録なし'; b.append(n, t); b.onclick = () => select(c.id); return b; }));
    el('lead').textContent = course.lead; el('b-rival').textContent = '相手：' + (all ? '全ボード' : '同じボード'); el('b-deck').textContent = 'ボード：' + boardOf(board).name; tuner?.spots(track.course.spots);
  }
  let busy = false, deckUI = null;
  function select(id) {
    if (id === course.id || busy) return; busy = true; body.classList.add('loading');
    setTimeout(() => { course = setCourse(id); world = buildScene(scene, 2048); face(); r = newRun(START + 40, 16); fx.setCourse(r); snap = true; busy = false; body.classList.remove('loading'); cards(); document.querySelector(`#courses [data-id="${id}"]`)?.focus({ preventScroll: true }); try { localStorage.setItem('downhill.course', id); } catch { /* 保存不可 */ } }, 60);
  }
  function title() { setPause(false); stopCoach(false); show('title'); demo(); cards(); }
  const setPause = v => { paused = v && state === 'ride'; el('pause').hidden = !paused; if (paused) el('b-resume').focus(); };
  // 初めての人（記録も、説明を終えた印もない）には操作説明を出す。途中でやり直したら最初から
  const novice = () => !learned() && !COURSES.some(c => BOARD_LIST.some(b => loadBest(c.id, b.id)));
  function start(lesson) { if (busy || deckUI?.shown) return; const teach = lesson === true || novice() || (state === 'ride' && coaching()); if (teach) startCoach(); else stopCoach(false); initAudio(); r = newRun(); practice = false; face(); ghost.load(...rivalGhost(course.id)); rec.reset(); taped = false; note = 0; fx.reset(); snap = true; setPause(false); el('split').className = ''; el('split').textContent = best ? `ベスト ${fmt(best.time)}` : ''; show('ride'); document.activeElement?.blur(); }
  function jump(q) { if (state !== 'ride') start(); stopCoach(false); setPause(false); const s = START + (track.finish - START) * q; r = newRun(s, 16); practice = true; ghost.load(null); r.splits = [0, 0, 0].slice(0, Math.floor(q * 4)); place(r, s, 16); fx.reset(); snap = true; el('split').textContent = '記録なし'; }
  function finish() {
    const own = loadBest(course.id, board), top = records(course.id)[0], rec = !practice && r.started && (!own || r.time < own.time), run = r, d = b => `${r.time < b.time ? '−' : '+'}${Math.abs(r.time - b.time).toFixed(2)}秒`, name = b => boardOf(b.board).name;
    if (rec) saveBest(course.id, board, { time: r.time, splits: r.splits, misses: r.misses, board });
    const versus = !top ? '最初の記録です' : rec && r.time < top.time ? `全ボードで最速！ 前の最速（${name(top)}）より ${d(top)}` : rec ? `${boardOf(board).name}のベスト！ 最速まで ${d(top)}（${name(top)}）` : `${best.board === board && top.board !== board ? 'このボードのベスト' : '最速'}まで ${d(best)}（${name(best)}）`;
    el('r-head').textContent = practice ? '練習おわり' : r.misses === 0 ? 'ノーミス！' : rec ? '自己ベスト' : 'ゴール';
    el('r-time').textContent = practice ? '--:--' : fmt(r.time); el('r-best').textContent = practice ? '途中からの走行は記録されません' : versus; el('r-board').textContent = 'ボード：' + boardOf(board).name + (rec && !saves() ? '　※この画面では記録を保存できません' : '');
    el('r-top').textContent = (r.top * 3.6).toFixed(0); el('r-miss').textContent = r.misses; el('r-near').textContent = r.nears || 0;
    doneAt = performance.now(); setTimeout(() => { if (r === run) result(); }, 3400);
  }
  let doneAt = 0; const result = () => { if (r.done && state === 'ride') { show('result'); el('b-again').focus({ preventScroll: true }); } };
  /** ゴール演出を飛ばす。ゴールの瞬間に押していた指やキーでは飛ばさない */
  function skip() { if (state !== 'ride' || !r.done || paused || performance.now() - doneAt < 400) return false; r.goal = Math.max(r.goal || 0, 1.81); result(); return true; }
  el('stage').addEventListener('pointerdown', e => { if (!e.target.closest('button')) skip(); });
  // 空中アクションは、いちど出すまで段差のたびに知らせる
  let knows = false; try { knows = !!localStorage.getItem('downhill.trick'); } catch { /* 保存なし */ } const known = () => { if (knows) return; knows = true; try { localStorage.setItem('downhill.trick', '1'); } catch { /* 保存不可 */ } };
  const emit = (e, v) => {
    if (state !== 'ride') return; sfx[e]?.(v);
    if (e === 'save') say('セーフ', 'good'); if (e === 'cut') say('近道', 'good');
    if (e === 'trickOk') say(v.kind === 'flip' ? (v.n > 1 ? `フリップ ×${v.n}` : 'フリップ') : 'グラブ', 'good'); if (e === 'trickMiss') say('回しきれず', 'bad');
    if (e === 'trick') known(); if (e === 'jump' && !knows && !coaching()) say(body.classList.contains('touch') ? '空中でタップ' : '空中で Space', 'good');
    if (e === 'near') { r.nears = (r.nears || 0) + 1; say('ニアミス', 'good'); }
    if (e === 'scrape') { r.touches = (r.touches || 0) + 1; say('接触', 'bad'); kick = 0.5; } if (e === 'land') kick = Math.max(kick, 0.4); if (e === 'cone') { say(track.course.words.cone, 'bad'); kick = 0.35; } if (e === 'bail') { say(v, 'bad'); kick = 1; }
    if (e === 'respawn') snap = true;
    if (e === 'split' && !practice) { note = 3; const d = best?.splits?.[v] != null ? r.time - best.splits[v] : null; el('split').textContent = `区間${v + 1}　${fmt(r.time)}` + (d == null ? '' : `　${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`); el('split').className = d == null ? '' : d < 0 ? 'fast' : 'slow'; }
    if (e === 'finish') finish();
  };
  initInput((c, e) => {
    if (deckUI.shown) return;
    if (c === 'Tab' || c === 'Backquote') { e.preventDefault(); tuner.toggle(); return; }
    if (/^(Enter|Space|Arrow\w+)$/.test(c) && skip()) return;
    if (c === 'KeyR' && state !== 'title') start();
    else if ((c === 'Escape' || c === 'KeyP') && state === 'ride') setPause(!paused);
    else if (c === 'Enter' && state === 'title' && e.target.closest('#courses [aria-pressed=true]')) { e.preventDefault(); start(); }
    else if (c === 'Enter' && state !== 'ride' && e.target.tagName !== 'BUTTON') start();
    else if (state === 'title' && (c === 'ArrowLeft' || c === 'ArrowRight') && !e.target.closest('#tuner')) select(COURSES[(COURSES.indexOf(course) + (c === 'ArrowRight' ? 1 : COURSES.length - 1)) % COURSES.length].id);
  });
  tuner = initTuner({ jump, resize, clearBest: () => { clearBest(course.id, board); face(); cards(); } }); let snap = true, kick = 0;
  deckUI = initDeck({ board: () => board, choose: id => { board = id; saveBoard(id); rider.deck.set(id); face(); show3d?.board.set(id); cards(); }, changed: () => { rider.deck.paint(); show3d?.board.paint(); }, close: () => { body.classList.remove('decking'); el('b-deck').focus({ preventScroll: true }); } }); document.fonts?.ready.then(() => rider.deck.paint());
  el('b-rival').onclick = () => { all = !all; try { localStorage.setItem('downhill.rival', all ? 'all' : 'same'); } catch { /* 保存不可 */ } face(); cards(); };
  el('b-deck').onclick = () => { body.classList.add('decking'); deckUI.open(); };
  for (const id of ['b-start', 'b-again', 'b-restart', 'b-retry']) el(id).onclick = () => start();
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
  let bump = 0;
  let tiltG = 0.08, tiltB = 0;      // 道を乗り換えたときに体が一瞬で傾かないようにならす
  function pose(dt) {
    const q = snap ? 1 : 1 - Math.exp(-14 * dt); tiltG += (r.f.grade - tiltG) * q; tiltB += (r.f.bank - tiltB) * q;
    const sm = Math.min(1.2, P.stairShake) * (calm ? 0.3 : 1), o = stairs.pose(r, dt, r.stair && r.mode === 'ride' && r.air <= 0, snap, sm), { nod, hit } = o; bump = o.bump;
    if (hit && state === 'ride' && !paused) { sfx.step(hit); kick = Math.max(kick, 0.3 * sm * hit); }
    const air = Math.min(1, r.air * 2.5), gr = tiltG * (1 - air * 0.75) + nod;
    pos.set(r.x, rideY(r) - (r.fall ? 9 * r.bail * r.bail : 0) + r.air + bump, r.z); const slopeAt = h => { const a = -(h - r.f.h); return -gr * Math.cos(a) - tiltB * Math.sin(a); };
    const h = r.dir - r.beta; fwd.set(Math.sin(h), slopeAt(h), Math.cos(h)).normalize(); left.set(Math.cos(h), slopeAt(h + Math.PI / 2), -Math.sin(h)).normalize(); up.crossVectors(fwd, left).normalize(); left.crossVectors(up, fwd);
    mat.makeBasis(left, up, fwd).scale(new THREE.Vector3(1.12, 1.12, 1.12)).setPosition(pos); fwd.set(Math.sin(r.dir), 0, Math.cos(r.dir));
  }
  /** この走りを録り、ゴールしたら、これまででいちばん速いときだけゴーストとして残す */
  function tape() {
    if (state !== 'ride' || practice || !r.started || taped || paused) return;
    rec.add(r.time, { x: pos.x, y: pos.y - bump, z: pos.z, p: r.p, dir: r.dir, beta: r.beta, lean: r.lean, tuck: r.tuck, air: r.mode === 'ride' ? r.air : -1, gr: tiltG, bk: tiltB });
    if (r.done) { taped = true; const g = loadGhost(course.id, board); if (!g || r.time < g.time) saveGhost(course.id, board, rec.done(r.time)); }
  }
  /** ゴーストとの差をいつも出す。区間を通った直後だけは区間タイムを見せる */
  function live(dt) {
    if ((note -= dt) > 0 || (hudAt -= dt) > 0 || practice || r.done) return; hudAt = 0.1; const g = P.ghost ? ghost.gap(r) : null, s = el('split');
    if (g != null) { s.textContent = `ゴースト ${g < 0 ? '−' : '+'}${Math.abs(g).toFixed(2)}`; s.className = g < 0 ? 'fast' : 'slow'; }
  }
  const hud = { t: el('time'), s: el('speed'), f: el('flow'), w: el('wob'), p: el('prog'), m: el('miss'), last: '' };
  let airT = 1, last = performance.now(), slow = 0, fast = 0;
  function tick(now) {
    requestAnimationFrame(tick); const raw = (now - last) / 1000; last = now; let dt = Math.min(0.05, Math.max(0, raw));
    if (raw < 0.2) { slow = raw > 0.024 ? slow + 1 : Math.max(0, slow - 1); if (slow > 90 && dpr > 0.8) { dpr = Math.max(0.75, dpr * 0.8); slow = 0; resize(); } }      // 重い端末では解像度を下げる
    const inp = readInput(); if (inp.start && !deckUI.shown && !skip()) state === 'ride' && !r.done ? setPause(!paused) : start(); if (paused) dt = 0;
    dt *= state === 'title' ? 0.85 : P.timeScale; if (state === 'ride' && !paused && !r.done) dt *= coach(r, inp, Math.min(0.2, raw)); else if (r.done) stopCoach(false);
    if (deckUI.shown) { if (deckUI.picking) (show3d ||= new Showcase(board)).draw(gl, el('pick-view'), calm ? 0 : Math.min(0.05, raw)); return; }      // 選ぶ画面では、走りは止めて板だけ描く
    airT += ((state === 'ride' && r.air > 0 && !r.done ? P.airSlow : 1) - airT) * Math.min(1, raw * 14); dt *= airT;
    const TP = tune(P, board); rider.limit = TP.slideTilt;
    const BP = state === 'title' || r.done ? { ...TP, noAssist: 0 } : TP;      // デモ走行は補助つきのまま
    if (dt > 0) { const n = Math.ceil(dt / (1 / 120)); for (let i = 0; i < n; i++) { const auto = state === 'title' || r.done, q = auto ? botInput(r, BP) : inp; if (r.done) { q.tuck = 0; q.brake = r.v > 3 ? 1 : 0; q.dig = 0; if (r.s > track.len - 45) { q.brake = 1; r.v *= Math.exp(-5 * dt / n); } } step(r, q, BP, dt / n, emit); }
      if (state === 'title' && r.done) demo(); }
    if (r.done && state !== 'title' && dt > 0) { r.goal = (r.goal || 0) + dt; if (r.goal > 0.6) r.v *= Math.exp(-2.2 * dt); if (r.goal > 1.8 && !r.air) { r.pose = true; r.v = 0; } }      // ゴールしたら止まり、板を掲げる
    pose(dt); rider.update(r, dt, mat); tape(); fx.update(r, pos, fwd, dt, P, calm); camera(dt); ghost.update(r.time, dt, pos, cam.position, P.ghost && state === 'ride' && r.started && !r.done); world.update(pos, fwd); world.tick?.(dt); updateAudio(r, P, !paused && state !== 'title');
    if (toast > 0 && (toast -= dt) <= 0) el('msg').classList.remove('show');
    if (state !== 'title') { hud.t.textContent = practice ? '練習' : fmt(r.time); hud.s.textContent = Math.round(r.v * 3.6); el('hud').classList.toggle('hot', r.mode === 'ride' && !r.done && overspeed(r, TP) > 0.5); hud.f.style.transform = `scaleX(${r.flow.toFixed(3)})`; hud.f.parentElement.classList.toggle('max', r.flow >= 1); el('hud').classList.toggle('wobble', r.wobble > 0.25); hud.w.style.transform = `scaleX(${r.wobble.toFixed(3)})`; hud.p.style.setProperty('--q', Math.min(1, Math.max(0, (r.p - START) / (track.finish - START)))); hud.m.textContent = r.misses ? `ミス ${r.misses}` : 'ノーミス'; }
    if (state === 'ride' && !paused) live(dt);
    tuner.update(r); const name = world.before?.(gl, scene, cam, r); if (name && state === 'ride' && !paused) say(name); body.classList.toggle('bright', !!world.bright?.()); gl.render(scene, cam);
  }
  resize(); show('title'); cards(); el('loading').remove();
  connect(COURSES.map(c => c.id), BOARD_LIST.map(b => b.id), () => { face(); if (state === 'title') cards(); });
  window.__game = { get board() { return board; }, get r() { return r; }, start, jump, P, gl, botInput, select, title, rebuild: id => { course = setCourse(id); world = buildScene(scene, 2048); face(); r = newRun(START + 40, 16); fx.setCourse(r); snap = true; cards(); }, setRun: s => { r = newRun(s, 20); snap = true; }, info: () => gl.info.render };
  requestAnimationFrame(t => { last = t; tick(t); });
}
boot().catch(e => { console.error(e); const l = el('loading'); if (l) l.textContent = '読み込みに失敗しました。ページを開き直してください。'; });

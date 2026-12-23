import './fonts.css';
import './style.css';
import interUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
import * as THREE from 'three';
import { createWorld, PAL, clamp01, smooth, easeInOut, mulberry32 } from './world.js';
import * as A from './audio.js';
import { drawCard, cardFontsReady } from './card.js';
import { drawStamp } from './stamp.js';
import { COMPANY, STEPS, INTRO, VISION, JOBS, PEOPLE, PEOPLE_TIP, QUESTIONS, QUESTION_NOTE, CLOSING } from './content.js';

// 最終面接の前に送る体験型サイト（試作）。6段階：はじめに → 目指す明日 → 仕事×3 → 人 → 問い → あなたのカード
// 街の絵は t と状態だけで決まる（world.update）。ここでは操作を状態に書き込み、カメラと UI を動かす。
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

{ const st = document.createElement('style'); st.textContent = `@font-face{font-family:"Inter Variable";src:url(${interUrl}) format("woff2");font-weight:100 900;font-display:swap}`; document.head.appendChild(st); }
// 紙の粒（決まった種で作る）
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), img = x.createImageData(256, 256), r = mulberry32(3);
  // 重ね方は普通のまま（multiply は WebGL の上で合成が崩れることがある）。暗い粒と明るい粒を透明度で混ぜる
  for (let i = 0; i < img.data.length; i += 4) { const v = r(), dark = v < 0.5; img.data[i] = img.data[i + 1] = img.data[i + 2] = dark ? 20 : 255; img.data[i + 3] = Math.round((dark ? 0.5 - v : v - 0.5) * 2 * (dark ? 22 : 16)); }
  x.putImageData(img, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}

// ---------- 描画 ----------
const coarse = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(dpr);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
$('stage').appendChild(renderer.domElement);
const world = createWorld({ shadowSize: coarse ? 1024 : 2048 });
const { scene, S } = world;
const camera = new THREE.PerspectiveCamera(26, 1, 1, 400);

// ---------- カメラ ----------
// 構図：見る場所（x,y,z）・向き（yaw,pitch）・横幅に収める広さ（fit）・画面のどこに置くか（縦長 p / 横長 l）
const SHOTS = {
  intro: { x: -0.6, y: 0, z: 0.4, yaw: 0.5, pitch: 0.8, fit: 26, p: [0.5, 0.74], l: [0.68, 0.52] },
  vision: { x: -0.6, y: 0, z: 0.4, yaw: 0.3, pitch: 0.7, fit: 24, p: [0.5, 0.6], l: [0.64, 0.5] },
  visionDone: { x: -0.2, y: 0, z: 0.4, yaw: 0.38, pitch: 0.62, fit: 25, p: [0.5, 0.76], l: [0.66, 0.5] },
  build: { x: -3.8, y: 0.6, z: 1.3, yaw: 0.18, pitch: 0.42, fit: 11, p: [0.5, 0.5], l: [0.64, 0.5] },
  connect: { x: 5.9, y: 0.6, z: -2.4, yaw: 0.12, pitch: 0.82, fit: 12.5, p: [0.5, 0.5], l: [0.64, 0.5] },
  support: { x: 1.6, y: 0, z: 0.0, yaw: 0.18, pitch: 0.95, fit: 17, p: [0.5, 0.5], l: [0.64, 0.5] },
  people: { x: 2.1, y: 0.75, z: 4.4, yaw: 0.08, pitch: 0.22, fit: 4.6, p: [0.5, 0.42], l: [0.64, 0.5] },
  questions: { x: 2.6, y: 0, z: 2.2, yaw: 0.6, pitch: 0.78, fit: 18, p: [0.5, 0.42], l: [0.68, 0.5] },
  card: { x: -0.6, y: 0, z: 0.4, yaw: 0.55, pitch: 0.95, fit: 24, p: [0.5, 1.14], l: [0.68, 0.5] },
};
const SHEET_LIFT = 0.17;   // 下から紙が出ている間は、街を上へ寄せる
const shotPose = (key, lift = 0) => { const s = SHOTS[key]; return { ...s, px: s.p[0], py: s.p[1] - lift, lx: s.l[0], ly: s.l[1] }; };
const cam = { from: shotPose('intro'), to: 'intro', t0: -10, lift: 0, liftFrom: 0, liftTo: 0, liftT0: -10, pose: shotPose('intro'), shakeAt: -10 };
const KEYS = ['x', 'y', 'z', 'yaw', 'pitch', 'fit', 'px', 'py', 'lx', 'ly'];
function camTo(key, dur = 1.7) { cam.from = { ...cam.pose }; cam.to = key; cam.t0 = t; cam.dur = dur; }
function setLift(on) { const v = on ? SHEET_LIFT : 0; if (v === cam.liftTo) return; cam.liftFrom = currentLift(); cam.liftTo = v; cam.liftT0 = t; }
const currentLift = () => cam.liftFrom + (cam.liftTo - cam.liftFrom) * easeInOut(clamp01((t - cam.liftT0) / 0.5));

function updateCamera() {
  const k = easeInOut(clamp01((t - cam.t0) / (cam.dur ?? 1.7)));
  const to = shotPose(cam.to);
  const p = {}; for (const key of KEYS) p[key] = cam.from[key] + (to[key] - cam.from[key]) * k;
  cam.pose = p;
  const lift = currentLift();
  const W = innerWidth, H = innerHeight, land = W / H > 1.05;
  const drift = app.mode === 'card' ? (t - cam.t0) * 0.05 : Math.sin(t * 0.17) * 0.035;
  const yaw = p.yaw + drift, pitch = p.pitch;
  const vf = THREE.MathUtils.degToRad(camera.fov);
  const hf = 2 * Math.atan((Math.tan(vf / 2) * W * (land ? 0.56 : 1)) / H);
  const dist = Math.max(p.fit / 2 / Math.tan(hf / 2), (p.fit * 0.5) / 2 / Math.tan(vf / 2));
  camera.position.set(p.x, p.y, p.z).add(V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist));
  camera.lookAt(p.x, p.y, p.z);
  const sk = t - cam.shakeAt;
  if (sk < 0.35) camera.position.y += Math.sin(sk * 60) * 0.12 * (1 - sk / 0.35);
  camera.aspect = W / H;
  const fx = land ? p.lx : p.px, fy = land ? p.ly : p.py - lift;
  camera.setViewOffset(W, H, (0.5 - fx) * W, (0.5 - fy) * H, W, H);
  camera.updateProjectionMatrix();
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); }
addEventListener('resize', resize); resize();

// 3D の点 → 画面の座標（CSS px）
const toScreen = (v) => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, behind: p.z > 1 }; };
const ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), 0);
function groundAt(cx, cy, h = 0) {
  ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  plane.constant = -h;
  return ray.ray.intersectPlane(plane, new THREE.Vector3());
}

// ---------- 状態 ----------
let t = 0, prevT = 0;
const app = {
  step: 0, mode: 'intro', name: '', liked: new Set(), answers: [], seen: new Set(), qi: 0, panel: 'intro',
  vision: { done: false, panelAt: Infinity }, jobDoneAt: Infinity, job: 0,
  nightAt: Infinity, dayAt: Infinity, flicks: [], nextFlickAt: Infinity, cardReady: false,
};
const queue = [];
const later = (d, fn) => queue.push({ at: t + d, fn });

// 見出しは1行ずつ下から出す（行ごとに少し遅らせる）。差し替えると新しい行がまた出てくる
function lines(el, text) {
  el.replaceChildren(...String(text).split('\n').map((l, i) => { const s = document.createElement('span'); s.className = 'ln'; s.style.setProperty('--i', i); s.append(...phrases(l)); return s; }));
}
// 見出しを文節ごとのまとまりにして、まとまりの途中では折り返さない（「良くす／る」を防ぐ）。
// 単語に分け、助詞などの短いひらがな・句読点・かっこの閉じは前の語にくっつける
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
function phrases(text) {
  if (!seg) return [text];
  const out = [];
  for (const { segment: w } of seg.segment(text)) {
    const glue = out.length && (/^[\u3041-\u309f]{1,3}$/.test(w) || /^[、。，．・！？」』）〜ー…]+$/.test(w) || /[「『（]$/.test(out[out.length - 1]));
    if (glue) out[out.length - 1] += w; else out.push(w);
  }
  return out.map((w) => { const s = document.createElement('span'); s.className = 'ph'; s.textContent = w; return s; });
}
// 章が変わるとき、大きな番号と章の名前を一瞬だけ出す（操作はさえぎらない）
function chapter(i, label) {
  const c = $('chapter');
  $('chNo').textContent = `0${i + 1}`; $('chName').textContent = label;
  c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
}
function setStep(i, label) {
  if (i > 0 && !jumping) chapter(i, label ?? STEPS[i]);
  app.step = i;
  $('stepNo').textContent = `0${i + 1} / 06`;
  $('stepName').textContent = label ?? STEPS[i];
}
function show(id) {
  app.panel = id;
  for (const el of document.querySelectorAll('.panel, .sheet')) el.classList.toggle('on', el.id === id);
  setLift(!!id && document.getElementById(id)?.classList.contains('sheet'));
}

// 操作の案内
const hint = { on: false, verb: '', count: '', target: null };
function setHint(verb, count, target) { Object.assign(hint, { on: true, verb, count, target }); $('hint').querySelector('.verb').textContent = verb; $('hint').querySelector('.count').textContent = count; }
function hideHint() { hint.on = false; }
function updateHint() {
  const el = $('hint');
  const tgt = typeof hint.target === 'function' ? hint.target() : hint.target;
  const on = hint.on && tgt && t - cam.t0 > 1.2;
  el.classList.toggle('on', !!on);
  if (!on) return;
  const s = toScreen(tgt);
  const x = Math.min(innerWidth - 48, Math.max(48, s.x)), y = Math.min(innerHeight - 24, Math.max(120, s.y));
  el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  el.querySelector('.count').textContent = hint.count;
}

// ---------- 段階1：はじめに ----------
$('introCompany').textContent = COMPANY.en;
$('introKicker').textContent = INTRO.kicker;
lines($('introTitle'), INTRO.title);
$('introBody').textContent = INTRO.body;
$('name').placeholder = INTRO.namePlaceholder;
$('startSound').textContent = INTRO.startSound;
$('startMute').textContent = INTRO.startMute;
$('fictional').textContent = `※ ${COMPANY.legal}は${COMPANY.fictional}`;
lines($('visionTitle'), VISION.title);
$('visionBody').textContent = VISION.body;
$('qNote').textContent = QUESTION_NOTE;
$('save').textContent = CLOSING.save;
$('replay').textContent = CLOSING.replay;

function start(sound) {
  app.name = $('name').value.trim().slice(0, 12);
  $('name').blur();
  A.initAudio(sound);
  updateSoundBtn();
  goVision();
}
$('startSound').onclick = () => start(true);
$('startMute').onclick = () => start(false);
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') start(true); });
function updateSoundBtn() { $('sound').textContent = A.soundOn() ? '音あり' : '音なし'; }
$('sound').onclick = () => { if (A.audioInfo().state === 'none') A.initAudio(true); else A.setSound(!A.soundOn()); updateSoundBtn(); };

// ---------- 段階2：目指す明日（なぞると街が立ち上がる） ----------
const ISLAND_CENTER = V(-0.6, 0, 0.4);
function goVision() {
  setStep(1); show(null); camTo('vision'); app.mode = 'vision';
  A.setLayer(1); A.rustle();
  setHint(VISION.verb, '0%', ISLAND_CENTER);
}
let lastSweep = null;
function sweep(p) {
  const pts = [p];
  if (lastSweep) { const n = Math.ceil(lastSweep.distanceTo(p) / 0.5); for (let i = 1; i < n; i++) pts.push(lastSweep.clone().lerp(p, i / n)); }
  lastSweep = p.clone();
  for (const q of pts) for (const b of world.visionSet) {
    if (b.activeAt !== Infinity) continue;
    if (Math.hypot(b.x - q.x, b.z - q.z) < 1.9) b.activeAt = t + 0.02 + Math.hypot(b.x - q.x, b.z - q.z) * 0.05;
  }
}
function updateVision() {
  const n = world.visionSet.filter((b) => b.activeAt !== Infinity).length, ratio = n / world.visionSet.length;
  hint.count = `${Math.round(ratio * 100)}%`;
  if (!app.vision.done && ratio >= 0.8) {
    app.vision.done = true; hideHint(); S.aliveAt = t + 1.4;
    const from = lastSweep ?? ISLAND_CENTER;
    for (const b of world.visionSet) if (b.activeAt === Infinity) b.activeAt = t + 0.15 + Math.hypot(b.x - from.x, b.z - from.z) * 0.06;
    app.vision.panelAt = t + 1.6;
  }
  if (t >= app.vision.panelAt && app.panel !== 'vision') { show('vision'); camTo('visionDone', 1.4); app.vision.panelAt = Infinity; }
}
$('visionNext').onclick = () => goWork(0);

// ---------- 段階3：仕事（つくる・つなぐ・支える） ----------
function goWork(j) {
  app.job = j; app.mode = JOBS[j].key; app.jobDoneAt = Infinity;
  setStep(2, `${STEPS[2]} ${j + 1}/3`); show(null); camTo(JOBS[j].key); A.rustle();
  A.setLayer(j === 2 ? 1 : 2);
  if (j === 0) S.beam.show = true;
  if (j === 0) setHint(JOBS[0].verb, '0 / 3', () => { const g = world.beams[Math.min(2, S.beam.placed.length)]; return V(g.userData.x, 0.9, world.BRIDGE.z); });
  if (j === 1) setHint(JOBS[1].verb, '0 / 3', () => (S.drag ? world.hubTop : (() => { const i = S.links.findIndex((l) => l.at === Infinity); return i < 0 ? null : world.flagTop(world.flagged[i]); })()));
  if (j === 2) {
    app.nightAt = t; app.dayAt = Infinity; app.nextFlickAt = t + 1.6;
    // 点滅させる5つ：街のあちこちから（決まった種で選ぶ）
    const r = mulberry32(42), pool = world.visionSet.filter((b) => b.winMat && b.kind !== 'hub' && Math.hypot(b.x - 1.6, b.z) < 5.6);
    const picks = [];
    for (let s = 0; s < 5; s++) {
      const a0 = (s / 5) * Math.PI * 2 + 0.6, a1 = a0 + (Math.PI * 2) / 5;
      const inSector = pool.filter((b) => { let a = Math.atan2(b.z, b.x - 1.6); if (a < a0) a += Math.PI * 2; return a >= a0 && a < a1 && !picks.includes(b); });
      const list = inSector.length ? inSector : pool.filter((b) => !picks.includes(b));
      picks.push(list[Math.floor(r() * list.length)]);
    }
    app.flicks = picks;
    setHint(JOBS[2].verb, '0 / 5', () => (S.flicker ? V(S.flicker.b.x, S.flicker.b.h + 0.3, S.flicker.b.z) : null));
  }
}
function updateWork() {
  const j = app.job;
  if (j === 0) {
    const B = S.beam;
    if (B.held) B.charge = clamp01((t - B.holdAt) / 1.0);
    else if (B.releaseAt !== undefined) B.charge = B.releaseCharge * (1 - clamp01((t - B.releaseAt) / 0.3));
    hint.count = `${B.placed.length} / 3`;
  }
  if (j === 1) hint.count = `${S.links.filter((l) => l.at !== Infinity).length} / 3`;
  if (j === 2) {
    hint.count = `${S.fixed.length} / 5`;
    if (!S.flicker && S.fixed.length < 5 && t >= app.nextFlickAt) { S.flicker = { b: app.flicks[S.fixed.length], t0: t }; A.tick(); }
  }
  if (t >= app.jobDoneAt) { app.jobDoneAt = Infinity; openJob(j); }
}
function pressWork(e, p) {
  const j = app.job;
  if (app.panel === 'job') return;
  if (j === 0 && S.beam.placed.length < 3) {
    Object.assign(S.beam, { held: true, holdAt: t, releaseAt: undefined });
    A.chargeStart();
  }
  if (j === 1) {
    let best = -1, bd = coarse ? 72 : 56;
    world.flagged.forEach((b, i) => {
      if (S.links[i].at !== Infinity) return;
      const s = toScreen(V(b.x, b.h * 0.6, b.z)), d = Math.hypot(s.x - e.clientX, s.y - e.clientY);
      if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) { const g = groundAt(e.clientX, e.clientY, 0.3); S.drag = { i: best, x: g.x, y: 0.3, z: g.z }; S.retract = null; A.tick(); }
  }
  if (j === 2 && S.flicker) {
    const b = S.flicker.b, s = toScreen(V(b.x, b.h * 0.55, b.z));
    if (Math.hypot(s.x - e.clientX, s.y - e.clientY) < (coarse ? 72 : 56)) {
      S.fixed.push({ b, t0: t }); S.bounce.set(b, t); world.burst(t, b.x, b.h, b.z, PAL.glow); A.chime(S.fixed.length); buzz(14);
      S.flicker = null; app.nextFlickAt = t + 0.55;
      if (S.fixed.length === 5) { app.dayAt = t + 0.9; app.jobDoneAt = t + 2.4; hideHint(); }
    }
  }
}
function moveWork(e) {
  if (app.job === 1 && S.drag) { const g = groundAt(e.clientX, e.clientY, 0.3); if (g) Object.assign(S.drag, { x: g.x, z: g.z }); }
}
function releaseWork(e) {
  const j = app.job;
  if (j === 0 && S.beam.held) {
    const B = S.beam; B.held = false; A.chargeStop();
    if (B.charge >= 1) {
      const k = B.placed.length, x = world.beams[k].userData.x;
      B.placed.push(t); B.charge = 0; B.releaseAt = undefined;
      cam.shakeAt = t + 0.05; A.thunk(k); buzz(24); world.burst(t + 0.05, x, 0.1, world.BRIDGE.z, PAL.paper);
      if (B.placed.length === 3) { S.bridgeDoneAt = t; app.jobDoneAt = t + 3.9; hideHint(); }
    } else { B.releaseAt = t; B.releaseCharge = B.charge; }
  }
  if (j === 1 && S.drag) {
    const { i } = S.drag, h = toScreen(world.hubTop), hb = toScreen(V(world.hub.x, 0.5, world.hub.z));
    const near = Math.min(Math.hypot(h.x - e.clientX, h.y - e.clientY), Math.hypot(hb.x - e.clientX, hb.y - e.clientY)) < (coarse ? 88 : 72)
      || Math.hypot(S.drag.x - world.hub.x, S.drag.z - world.hub.z) < 2.0;
    if (near) {
      S.links[i].at = t; world.flagged[i].linkAt = t; A.twang(i); buzz(16); world.burst(t, world.hubTop.x, world.hubTop.y, world.hubTop.z, PAL.paper);
      if (S.links.every((l) => l.at !== Infinity)) { app.jobDoneAt = t + 1.6; hideHint(); }
    } else S.retract = { i, from: V(S.drag.x, 0.3, S.drag.z), t0: t };
    S.drag = null;
  }
}
function openJob(j) {
  const J = JOBS[j];
  $('jobNo').textContent = `仕事 ${j + 1} / 3`;
  lines($('jobName'), J.name); $('jobRole').textContent = J.role;
  $('jobBody').textContent = J.body; $('jobJoy').textContent = J.joy; $('jobAsk').textContent = J.ask;
  $('like').setAttribute('aria-pressed', String(app.liked.has(J.key)));
  // はんこ：やり遂げた印。シートが出て少ししてから押される（音と振動も同じ瞬間）
  if (!app.stamps) app.stamps = JOBS.map((jj, i) => drawStamp(jj.name, i + 3));
  $('jobStamp').removeAttribute('src');
  requestAnimationFrame(() => { $('jobStamp').src = app.stamps[j].toDataURL(); });
  later(0.45, () => { A.thunk(j + 2); buzz(18); });
  show('job'); A.rustle();
}
$('like').onclick = () => {
  const k = JOBS[app.job].key;
  if (app.liked.has(k)) app.liked.delete(k); else { app.liked.add(k); A.pop(6); }
  $('like').setAttribute('aria-pressed', String(app.liked.has(k)));
};
$('jobNext').onclick = () => (app.job < 2 ? goWork(app.job + 1) : goPeople());

// ---------- 段階4：人 ----------
function goPeople() {
  setStep(3); show(null); camTo('people'); app.mode = 'people'; A.setLayer(1); A.rustle();
  world.figures.forEach((f, i) => { if (f.activeAt === Infinity) f.activeAt = t + 0.9 + i * 0.3; });
  setHint('タップ', `${app.seen.size} / 3`, () => { const i = [0, 1, 2].find((k) => !app.seen.has(k)); if (i === undefined || app.panel === 'person') return null; const f = world.figures[i]; return V(f.x, f.h + 0.1, f.z); });
}
function pressPeople(e) {
  let best = -1, bd = coarse ? 96 : 80;
  world.figures.forEach((f, i) => { const s = toScreen(V(f.x, f.h * 0.55, f.z)), d = Math.hypot(s.x - e.clientX, s.y - e.clientY); if (d < bd) { bd = d; best = i; } });
  if (best < 0) return;
  const P = PEOPLE[best];
  app.seen.add(best); S.bounce.set(world.figures[best], t); A.pop(best * 2 + 3);
  $('personMeta').textContent = `${P.role}　${P.year}`;
  lines($('personName'), P.name);
  // 紙人形の上半身を切り出して、シートの上のふちから顔をのぞかせる
  const f = world.figures[best];
  if (!f.faceUrl) { const c = document.createElement('canvas'); c.width = 320; c.height = 320; c.getContext('2d').drawImage(f.portrait, 0, 0, 320, 320, 0, 0, 320, 320); f.faceUrl = c.toDataURL(); }
  $('personFace').src = f.faceUrl;
  $('personQuote').textContent = P.quote;
  const all = app.seen.size === 3;
  $('personTip').textContent = all ? PEOPLE_TIP : `ほかの人もタップしてみてください（${app.seen.size} / 3）`;
  $('peopleRow').style.display = all ? '' : 'none';
  hint.count = `${app.seen.size} / 3`;
  show('person');
}
$('peopleNext').onclick = () => goQuestions();

// ---------- 段階5：問い ----------
function goQuestions() {
  setStep(4); hideHint(); camTo('questions'); app.mode = 'questions'; app.qi = 0; A.setLayer(1); A.rustle();
  renderQuestion();
}
function renderQuestion() {
  const Q = QUESTIONS[app.qi];
  $('qNo').textContent = `問い ${app.qi + 1} / 3`;
  lines($('qText'), Q.q);
  const box = $('qOptions'); box.textContent = '';
  Q.options.forEach((o) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.textContent = o.label;
    b.onclick = () => choose(o, b); box.appendChild(b);
  });
  show('question');
}
function choose(o, btn) {
  if (app.answers.length > app.qi) return;
  app.answers.push(o);
  btn.classList.add('picked');
  for (const b of $('qOptions').children) b.disabled = true;
  const y = world.yours[app.qi]; y.activeAt = t + 0.25;
  world.burst(t + 0.3, y.x, y.h * 0.8, y.z, PAL.orange);
  later(1.3, () => { app.qi++; if (app.qi < QUESTIONS.length) renderQuestion(); else goCard(); });
}

// ---------- 段階6：あなたのカード ----------
let snapshotCb = null;
function goCard() {
  setStep(5); show(null); camTo('card', 2.0); app.mode = 'card'; A.setLayer(2); A.rustle();
  later(2.1, () => { snapshotCb = makeCard; });
}
async function makeCard(snap) {
  await cardFontsReady();
  const c = drawCard({
    name: app.name,
    words: app.answers.map((a) => a.word),
    prompts: app.answers.map((a) => a.prompt),
    liked: JOBS.filter((j) => app.liked.has(j.key)).map((j) => j.key),
    stamps: app.stamps ?? JOBS.map((jj, i) => drawStamp(jj.name, i + 3)),
    snapshot: snap,
  });
  app.cardCanvas = c;
  $('cardImg').src = c.toDataURL('image/png');
  $('cardMsg').textContent = CLOSING.message(app.name);
  app.cardReady = true;
  show('card'); A.fanfare();
  for (let i = 0; i < 3; i++) { const y = world.yours[i]; world.burst(t + i * 0.12, y.x, y.h, y.z, i === 1 ? PAL.paper : PAL.orange); }
}
// 保存：claude.ai の中では downloads の仕組みで渡す（ページから直接のダウンロードは止められる）。ふつうのサイトでは <a download>
let downloads = null;
window.claude?.use?.('downloads').then((d) => { downloads = d; }).catch(() => {});
$('saveNote').textContent = coarse ? '画像を長押ししても保存できます。' : '';
$('save').onclick = async () => {
  const filename = `${COMPANY.en.toLowerCase()}-card.png`;
  if (!downloads && window.claude?.use) downloads = await window.claude.use('downloads').catch(() => null);
  if (downloads) {
    const blob = await new Promise((r) => app.cardCanvas.toBlob(r, 'image/png'));
    try { await downloads.save({ filename, data: blob }); } catch (e) { if (e?.code !== 'declined') $('saveNote').textContent = '保存できませんでした。画像を長押しするか、右クリックで保存してください。'; }
    return;
  }
  // claude.ai の中なのに保存の仕組みが使えない（共有リンクで開いた人など）：ページからのダウンロードは止められるので、手で保存してもらう
  if (window.claude?.use) { $('saveNote').textContent = 'ここでは保存ボタンが使えません。画像を長押しするか、右クリックで保存してください。'; return; }
  const a = document.createElement('a');
  a.download = filename; a.href = app.cardCanvas.toDataURL('image/png');
  document.body.appendChild(a); a.click(); a.remove();
};
$('replay').onclick = () => location.reload();

// ---------- 操作 ----------
const el = renderer.domElement;
// 手応え：指を置いた所にインクの輪。大事な瞬間はスマホを短く震わせる（対応する端末だけ）
const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* 震えない端末 */ } };
function tapMark(x, y) {
  const m = document.createElement('i'); m.className = 'tap'; m.style.left = `${x}px`; m.style.top = `${y}px`;
  document.body.appendChild(m); m.addEventListener('animationend', () => m.remove());
}
// どこを触っても何か起きる：課題に使われなかったタップは、触った建物を弾ませる
const bodies = world.buildings.map((b) => b.body);
function buildingAt(e) {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  const hit = ray.intersectObjects(bodies, false)[0];
  return hit && world.buildings.find((b) => b.body === hit.object && b.rise > 0.95);
}
function poke(e) {
  const b = buildingAt(e); if (!b) return;
  const bt = S.bounce.get(b); if (bt !== undefined && t - bt < 0.4) return;
  S.bounce.set(b, t); A.pop(Math.floor((b.x + 12) / 2.2)); buzz(6);
}
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  tapMark(e.clientX, e.clientY);
  const before = { drag: S.drag, fixed: S.fixed.length, seen: app.panel };
  if (app.mode === 'vision') { lastSweep = null; const g = groundAt(e.clientX, e.clientY); if (g) sweep(g); }
  if (['build', 'connect', 'support'].includes(app.mode)) pressWork(e);
  if (app.mode === 'people') pressPeople(e);
  const used = app.mode === 'build' || (app.mode === 'vision' && !app.vision.done) || S.drag !== before.drag || S.fixed.length !== before.fixed || app.panel !== before.seen;
  if (!used) poke(e);
});
el.addEventListener('pointermove', (e) => {
  if (app.mode === 'vision' && (e.buttons || e.pointerType === 'mouse')) { const g = groundAt(e.clientX, e.clientY); if (g) sweep(g); }
  if (app.mode === 'connect') moveWork(e);
  if (e.pointerType === 'mouse') el.style.cursor = cursorFor(e);
});
// パソコンのカーソル：触れる物の上では指の形
function cursorFor(e) {
  const near = (v, r) => { const s = toScreen(v); return Math.hypot(s.x - e.clientX, s.y - e.clientY) < r; };
  if (app.panel === 'job' || app.panel === 'person') return '';
  if (app.mode === 'vision' && !app.vision.done) return 'crosshair';
  if (app.mode === 'build') return S.beam.placed.length < 3 ? 'pointer' : '';
  if (app.mode === 'connect') return S.drag ? 'grabbing' : world.flagged.some((b, i) => S.links[i].at === Infinity && near(V(b.x, b.h * 0.6, b.z), 56)) ? 'grab' : '';
  if (app.mode === 'support' && S.flicker) return near(V(S.flicker.b.x, S.flicker.b.h * 0.55, S.flicker.b.z), 56) ? 'pointer' : '';
  if (app.mode === 'people') return world.figures.some((f) => near(V(f.x, f.h * 0.55, f.z), 80)) ? 'pointer' : '';
  return '';
}
const up = (e) => { if (['build', 'connect'].includes(app.mode)) releaseWork(e); lastSweep = null; };
el.addEventListener('pointerup', up);
el.addEventListener('pointercancel', up);

// ---------- 毎コマ ----------
let last = performance.now(), slow = 0, frames = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  prevT = t; t += dt;
  // 重さの自動調整：遅ければ解像度を1段ずつ下げる（上げ直さない）
  frames++; if (frames > 30 && frames < 150) { slow += dt > 1 / 28 ? 1 : 0; if (frames === 149 && slow > 60 && dpr > 1) { dpr = Math.max(1, dpr - 0.5); renderer.setPixelRatio(dpr); resize(); } }
  for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) { const q = queue.splice(i, 1)[0]; q.fn(); }
  S.night = smooth(0, 1.2, t - app.nightAt) * (1 - smooth(0, 1.4, t - app.dayAt));
  document.body.classList.toggle('night', S.night > 0.5);
  if (app.mode === 'vision') updateVision();
  if (['build', 'connect', 'support'].includes(app.mode)) updateWork();
  // 建物が立ち上がった瞬間に「ポン」（左から右へ音階）
  let pops = 0;
  for (const b of world.buildings) if (b.activeAt > prevT && b.activeAt <= t && pops < 3) { pops++; A.pop(Math.floor((b.x + 12) / 2.2) + (b.kind === 'yours' ? 3 : 0)); }
  S.birds = ['build', 'connect', 'support', 'people'].includes(app.mode);
  world.update(t);
  updateCamera();
  // カード用の1コマ：街を画面の真ん中に置いて撮る（そのあと同じコマで、ふだんの構図で描き直す）
  if (snapshotCb) {
    // カードの上の帯と同じ横長（1080×540）で、島全体が入るように撮る。撮ったら元の大きさに戻す
    const SW = 1080, SH = 540, p = cam.pose, vf = THREE.MathUtils.degToRad(camera.fov);
    renderer.setPixelRatio(1); renderer.setSize(SW, SH, false);
    camera.clearViewOffset(); camera.aspect = SW / SH;
    const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect), dist = Math.max(27 / 2 / Math.tan(hf / 2), 17 / 2 / Math.tan(vf / 2));
    const yaw = p.yaw + (t - cam.t0) * 0.05;
    camera.position.set(p.x, p.y, p.z).add(V(Math.sin(yaw) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(yaw) * Math.cos(p.pitch)).multiplyScalar(dist));
    camera.lookAt(p.x, p.y, p.z); camera.updateProjectionMatrix();
    world.ink.uPx.value = 1; renderer.render(scene, camera);
    const c = document.createElement('canvas'); c.width = SW; c.height = SH; c.getContext('2d').drawImage(el, 0, 0);
    renderer.setPixelRatio(dpr); resize(); updateCamera();
    const cb = snapshotCb; snapshotCb = null; cb(c);
  }
  world.ink.uPx.value = renderer.getPixelRatio();
  renderer.render(scene, camera);
  updateHint();
  requestAnimationFrame(frame);
}

// ---------- テスト・確認用 ----------
// ?at=vision|build|connect|support|people|questions|card で、その段階の手前まで済ませた状態から始める
let jumping = false;
function jump(key) {
  jumping = true;
  const order = ['vision', 'build', 'connect', 'support', 'people', 'questions', 'card'];
  const k = order.indexOf(key); if (k < 0) return;
  app.name = params.get('name') ?? '山田';
  A.initAudio(false); updateSoundBtn();
  if (k >= 1) { for (const b of world.visionSet) b.activeAt = -10; app.vision.done = true; S.aliveAt = -10; }
  if (k >= 2) { S.beam.show = true; S.beam.placed = [-10, -10, -10]; S.bridgeDoneAt = -20; app.liked.add('build'); }
  if (k >= 3) { S.links.forEach((l, i) => { l.at = -10; world.flagged[i].linkAt = -10; }); }
  if (k >= 5) { world.figures.forEach((f) => { f.activeAt = -10; }); [0, 1, 2].forEach((i) => app.seen.add(i)); }
  if (k >= 6) { app.answers = QUESTIONS.map((q, i) => q.options[i === 2 ? 1 : 0]); world.yours.forEach((y) => { y.activeAt = -10; }); }
  ({ vision: goVision, build: () => goWork(0), connect: () => goWork(1), support: () => goWork(2), people: goPeople, questions: goQuestions, card: goCard })[key]();
  cam.t0 = -10; cam.from = shotPose(cam.to);
  jumping = false;
}

window.__app = {
  state: () => ({
    t, step: app.step, mode: app.mode, panel: app.panel,
    ratio: world.visionSet.filter((b) => b.activeAt !== Infinity).length / world.visionSet.length,
    placed: S.beam.placed.length, charge: S.beam.charge, links: S.links.filter((l) => l.at !== Infinity).length,
    fixed: S.fixed.length, flicker: !!S.flicker, seen: app.seen.size, qi: app.qi, answers: app.answers.length,
    cardReady: app.cardReady, liked: [...app.liked], audio: A.audioInfo(), camSettled: t - cam.t0 > (cam.dur ?? 1.7) + 0.2, cam: camera.position.toArray().map((v) => +v.toFixed(2)), dpr,
  }),
  screenOf: (name) => {
    const b = world.buildings.find((x) => x.name === name);
    if (b) return toScreen(V(b.x, b.h * 0.55, b.z));
    if (name === 'hubTop') return toScreen(world.hubTop);
    if (name === 'flicker' && S.flicker) { const f = S.flicker.b; return toScreen(V(f.x, f.h * 0.55, f.z)); }
    if (name === 'island') return toScreen(ISLAND_CENTER);
    return null;
  },
  ground: (x, z) => toScreen(V(x, 0, z)),
};

setStep(0);
show('intro');
cam.t0 = -10;
// 開いてすぐ、目印の3つ（塔・駅・工場）だけ先に立ち上がる。残りは「なぞる」で
if (params.get('at')) jump(params.get('at'));
else [world.tower, world.hub, world.factory].forEach((b, i) => { b.activeAt = 1.5 + i * 0.25; });
requestAnimationFrame(frame);

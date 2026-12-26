import * as THREE from 'three';
import { createTown, smooth, clamp01, CROSS, PAL } from './town.js';
import { PSCALE, AMB, useRig } from './toon.js';
import { animatePeople } from './people.js';
import { loadPaint } from './paint.js';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { audio } from './audio.js';
import * as STORM from './storm.js';
import { MEMOS } from './memo.js';
import { PUT, paperPx } from './sheet.js';
import * as SE from './se.js';
import * as DEV from './dev.js';
import * as EI from './ei.js';
import * as DS from './ds.js';
import * as PM from './pm.js';
import * as QC from './qc.js';
import * as FIN from './fin.js';
import * as MIX from './mix.js';
import * as DELI from './deli.js';
import * as CHECK from './check.js';
import * as LOOK from './look.js';
import logoUrl from './assets/logo.svg';

// 体験型サイト「バトン」 — はじめ「大雨の夜」
// 場面の絵は「場面が始まってからの時間」と、押したボタンなどの状態だけで決まる。

const $ = (id) => document.getElementById(id);
for (const img of document.querySelectorAll('img.logo')) img.src = logoUrl;

// ---------- 描画の準備 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
// アニメの背景風：輪郭線を引く
const outline = new OutlineEffect(renderer, { defaultThickness: 0.006, defaultColor: [0.14, 0.15, 0.2], defaultAlpha: 1 });
$('stage').appendChild(renderer.domElement);
const paint = await loadPaint(), town = createTown(paint);
const cam = new THREE.PerspectiveCamera(32, 1, 1, 300);
useRig('town'); const voices = STORM.createVoices(town.scene), se = SE.createSe(town.scene), ei = EI.createEi(town.scene), fin = FIN.createFin(town.scene), deli = DELI.createDeli(town.scene);   // 町の場面（雲の影が付く）
const dev = DEV.createDev(paint), ds = DS.createDs(), pm = PM.createPm(), qc = QC.createQc(), mix = MIX.createMix(), look = LOOK.createLook();   // 部屋の場面（窓の光が付く）

// 軽くするための上限：描く細かさは画面の1.5倍まで、回数は毎秒30回まで（指で動かしている間だけ60回）。
// それでも遅い端末では、細かさを少しずつ下げる。文字とボタンはHTMLなので、ぼやけない。
let quality = 1.5;
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(quality, devicePixelRatio || 1);
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  cam.aspect = w / h; cam.updateProjectionMatrix();
  PSCALE.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
  town.sky.material.uniforms.uAspect.value = w / h;
}
addEventListener('resize', resize); resize();

// ---------- 状態 ----------
const q = new URLSearchParams(location.search || window.__review || '');   // window.__review：確認用の版（scripts/review-baton.mjs）が入れる、始める場面
const st = { phase: 'intro', t: 0, clock: performance.now() / 1000, passed: 0, wait: false, yaw: 0, lastIdx: -1, fired: new Set(), job: 1, leave: 40, town: { hear: [] }, ans: null, memo: 0, lab: { set: [], test: [] }, site: { hear: [], pull: 0, done: null }, plan: null };
const newAns = () => ({ pick: [], ok: [], miss: [], put: { pull: 0, done: null } }); st.ans = newAns();
const newPlan = () => ({ s0: null, dir: 0, trace: 0, traced: null, fit: [] }); st.plan = newPlan(); const newWeek = () => ({ plan: PM.emptyPlan(), run: [], call: null }); st.week = newWeek(); st.mix = MIX.newMix(); st.trip = DELI.newTrip(); st.chk = CHECK.newCheck(); st.look = LOOK.newLook();
const newExam = () => ({ hold: null, rel: null, ends: [], miss: null, stop: null }), newLast = () => ({ pull: 0, done: null, hear: [], pick: null }); st.exam = newExam(); st.last = newLast();
let drag = null, tap = null;
const now = () => performance.now() / 1000;
const local = () => st.t;   // 場面の時間。frame() の中で advance() が進める
function go(phase, skip = 0) {
  document.body.classList.remove('cont', 'relay', 'day'); $('cont').classList.remove('on'); $('cards').classList.remove('on'); $('lab').classList.remove('on'); $('fit').classList.remove('on'); for (const id of ['week', 'exam', 'press', 'choose', 'end', 'goods', 'memo', 'mix', 'deli', 'chk']) $(id).classList.remove('on'); [...callers, ...spots].forEach((b) => b.classList.remove('on')); $('hint').classList.remove('on'); marks.forEach((b) => b.classList.remove('on')); $('take').classList.remove('on'); $('say').classList.remove('on');
  if (!['next', 'deli', 'check'].includes(phase)) st.yaw = 0;   // 指で回した向きは、次の場面に持ちこまない（絵がつながる場面だけ残す）
  const fresh = (list) => list.forEach((b) => { b.classList.remove('heard'); b.disabled = false; });
  if (phase === 'storm' || phase === 'intro') { st.town = { hear: [] }; setRelay(0); fresh(callers); }
  if (phase === 'mix') { st.mix = MIX.newMix(); setRelay(2); drawMix(); }
  if (phase === 'deli') { st.trip = DELI.newTrip(); setRelay(3); drawTrip(); }
  if (phase === 'check') { st.chk = CHECK.newCheck(); setRelay(4); drawCheck(); }
  if (phase === 'look') { st.look = LOOK.newLook(); setRelay(6); fresh(spots); }
  if (phase === 'se') { st.ans = newAns(); setRelay(1); setGoods(); }
  if (phase === 'dev') { st.lab = { set: [], test: [] }; setRelay(2); }
  if (phase === 'ei') { st.site = { hear: [], pull: 0, done: null }; setRelay(3); fresh(marks); }
  if (phase === 'ds') { st.plan = newPlan(); setRelay(4); }
  if (phase === 'pm') { st.week = newWeek(); setRelay(5); drawWeek(); }
  if (phase === 'qc') { st.exam = newExam(); setRelay(6); }
  if (phase === 'fin') { st.last = newLast(); setRelay(7); fresh(callers); }
  if (['mix', 'dev', 'ei', 'ds', 'pm', 'look', 'qc', 'fin'].includes(phase)) { $('cut').classList.remove('on'); void $('cut').offsetWidth; $('cut').classList.add('on'); }   // 町と試験室のあいだは、白くとばして移る
  st.phase = phase; st.t = skip; st.clock = now(); st.passed = skip; st.wait = false; st.lastIdx = -1; st.fired.clear(); document.body.dataset.phase = phase;
}
// 上の帯：now 番目の仕事が、いま走っている
function setRelay(now) { document.querySelectorAll('#relay li').forEach((li, i) => { li.classList.toggle('now', i + 1 === now); li.classList.toggle('done', i + 1 < now); li.classList.toggle('memo', i + 1 < now && i + 1 !== st.memo); }); }

// ---------- 場面の時間：文が変わる手前で止まり、タップで進む ----------
const stopsOf = { storm: () => STORM.stops(st.town), se: () => SE.stops(st.ans), dev: () => DEV.stops(st.lab), ei: () => EI.stops(st.site), ds: () => DS.stops(st.plan), pm: () => PM.stops(st.week), qc: () => QC.stops(st.exam), fin: () => FIN.stops(st.last), mix: () => MIX.stops(st.mix), deli: () => DELI.stops(st.trip), check: () => CHECK.stops(st.chk), look: () => LOOK.stops(st.look) };
// 前半の場面が終わったら、つづきの場面へ
const thenOf = { mix: () => MIX.then(st.t, st.mix), ei: () => EI.then(st.t, st.site), ds: () => DS.then(st.t, st.plan), look: () => LOOK.then(st.t, st.look) };
const nextStop = () => (window.__hq ? Infinity : Math.min(Infinity, ...(stopsOf[st.phase]?.() ?? []).filter((x) => x > st.passed + 1e-6)));
function advance() {
  const c = now(), dt = $('memo').classList.contains('read') ? 0 : c - st.clock, stop = nextStop(); st.clock = c;
  let t = st.t + dt; if (st.t < st.passed) t = Math.min(st.t + dt * 5, Math.max(st.passed, t));   // 途中でタップしたら、次の文まで早送り
  st.wait = t >= stop - 0.02; st.t = st.wait ? Math.max(st.t, stop - 0.02) : t;
  $('next').classList.toggle('on', stop < Infinity && st.t > 0.7); $('next').classList.toggle('wait', st.wait);
}
function next() { const s = nextStop(); if (s < Infinity && st.t > 0.4) { st.passed = s; audio.tick(); } else if (st.phase === 'pm') st.passed = Math.max(st.passed, PM.skipTo(st.t, st.week)); }

// 仕事と仕事のあいだの画面（バトンを受けとった所）
const JOBS = {
  1: { kicker: '1 / 6　技術営業', title: '建設コンサルタントと<br>役所に、直し方を<br>提案する。', body: '建設コンサルタントは、道路や川の設計をする会社です。ここからは、あなたが技術営業です。', btn: '提案しに行く', to: 'se' },
  2: { kicker: '2 / 6　開発', title: '道のすぐ下に<br>置ける箱を、<br>考える。', body: '時間を、ずっと前へさかのぼります。ここからは、あなたが開発です。', btn: '試験室へ行く', to: 'mix' },
  3: { kicker: '3 / 6　営業', title: '工事を受け持つ<br>建設会社へ、<br>提案する。', body: '試験室から、今の町へ戻ります。ここからは、あなたが営業です。', btn: '今の町へ戻る', to: 'ei' },
  4: { kicker: '4 / 6　設計', title: 'この現場に合う<br>箱の図面を、<br>引く。', body: '注文書が、総合技術研究所に届きました。ここからは、あなたが設計です。', btn: '図面を引く', to: 'ds' },
  5: { kicker: '5 / 6　製造管理', title: '工場の計画を、<br>立てる。', body: '製品の図面が、工場に届きました。ここからは、あなたが製造管理です。', btn: '工場へ行く', to: 'pm' },
  6: { kicker: '6 / 6　品質管理', title: 'できた箱を、<br>確かめる。', body: 'できた箱が、出荷の前に検査場へ届きました。ここからは、あなたが品質管理です。', btn: '検査場へ行く', to: 'look' },
  7: { kicker: '6つの仕事が、つながった', title: 'あの町へ、<br>届ける。', body: '合格した3本をのせて、トラックが町へ向かいます。最後の1本は、あなたが入れてください。', btn: '町へ行く', to: 'fin' },
};
const FROM = { 1: 'storm', 2: 'se', 3: 'dev', 4: 'deli', 5: 'check', 6: 'pm', 7: 'qc' };   // その仕事のバトンを、どの場面で受けとったか
function receive(job, skip = 0) {
  st.job = job; const j = JOBS[job]; st.memo = job > 1 ? job - 1 : 0; save(job);
  $('contKicker').textContent = j.kicker; $('contTitle').innerHTML = j.title; $('contBody').textContent = j.body; $('goJob').textContent = j.btn;
  go('next', skip); setRelay(job); document.body.classList.toggle('day', job > 1);
}

// ---------- 仕事メモと、続きから ----------
function openMemo(i, read) {   // i：1〜6。read：上の帯から読み返す時（場面の時間は止める）
  const m = MEMOS[i - 1]; $('memoBar').style.background = m.c; $('memoNo').textContent = `仕事メモ　${i} / 6`; $('memoName').textContent = m.name;
  $('memoWho').textContent = m.who; $('memoDoes').textContent = m.does; $('memoHard').textContent = m.hard; $('memoVoice').textContent = m.voice; $('memoBy').textContent = `${m.by}\n採用サイトより`;
  $('memoOk').textContent = read ? 'とじる' : 'メモをもらう'; $('memo').classList.toggle('read', !!read); $('memo').classList.remove('fly'); $('memo').classList.add('on');
}
$('memoOk').onclick = () => {
  if ($('memo').classList.contains('fly')) return;
  if ($('memo').classList.contains('read')) { $('memo').classList.remove('on', 'read'); audio.tick(); return; }
  // もらったメモは小さくなって、上の帯のその仕事の所へ飛んでいく
  const a = document.querySelector('#memo article'), li = document.querySelectorAll('#relay li')[st.memo - 1], f = a.getBoundingClientRect(), g = li.getBoundingClientRect();
  a.style.setProperty('--dx', `${g.left + g.width / 2 - f.left - f.width / 2}px`); a.style.setProperty('--dy', `${g.top + g.height / 2 - f.top - f.height / 2}px`); $('memo').classList.add('fly'); audio.tick();
  setTimeout(() => { li.classList.add('memo'); st.memo = 0; $('memo').classList.remove('on', 'fly'); audio.ding(); }, 480);
};
document.querySelectorAll('#relay li').forEach((li, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = 'メモ'; b.setAttribute('aria-label', `${MEMOS[i].name}の仕事メモを読む`); b.onclick = (e) => { e.stopPropagation(); openMemo(i + 1, true); audio.tick(); }; li.append(b); });
// どこまで進んだかは、その人の端末の中だけに覚える（どこにも送らない）。使えない環境では、何もしない
function save(job) { if (window.__hq || window.__review) return; try { localStorage.setItem('baton', JSON.stringify({ job, sound: audio.on })); } catch { /* 覚えられない環境 */ } }
function saved() { try { return JSON.parse(localStorage.getItem('baton')) ?? {}; } catch { return {}; } }
function resumeAt(job) { preset(job); receive(job); st.memo = 0; setRelay(job); }

// ---------- カメラ ----------
const { T, FLASH } = STORM, ease = (x) => 1 - (1 - clamp01(x)) ** 3, INTRO = { night: 0, flash: 0, rain: 0, level: 0.08, crack: 0, fall: -1, flood: 0, stopCars: false, pad: 0.07, baton: 0 };
const V = new THREE.Vector3(), TGT = new THREE.Vector3(), FWD = new THREE.Vector3();
function fitDist() {
  const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), a = cam.aspect;
  return a < 0.8 ? Math.max(5.6 / (tv * a), 8 / tv) : Math.max(10.5 / (tv * a), 7.6 / tv);
}
function townCam(t, phase) {
  let yaw = 0.62 + Math.sin(t * 0.07) * 0.18, pitch = 0.86, dist = fitDist();
  TGT.set(0.4, -0.4, 0.3);
  if (phase !== 'intro') {
    const k = phase === 'next' ? 1 : smooth(T.crack - 1.2, T.fall + 0.6, t), back = phase === 'next' ? 1 : smooth(T.split - 0.5, T.ask + 1, t);
    yaw = THREE.MathUtils.lerp(yaw, 0.38, k);
    pitch = THREE.MathUtils.lerp(0.86, 0.6, k) + back * 0.12;
    dist *= THREE.MathUtils.lerp(1, 0.5, k) + back * 0.18;
    TGT.lerp(V.set(CROSS.x, -0.2, CROSS.z), k * (1 - back * 0.4));
    const ak = phase === 'storm' ? STORM.askCam(t, st.town) : 0, wide = cam.aspect >= 0.8;
    dist *= 1 + (wide ? 0.06 : 0.3) * ak; yaw += (wide ? 0 : 0.16) * ak; TGT.y += (wide ? 0.7 : 1.9) * ak; TGT.x -= (wide ? 1.3 : 0.5) * ak;
  }
  return { yaw, pitch, dist, x: TGT.x, y: TGT.y, z: TGT.z };
}
function camera(t, phase) {
  let p;
  if (phase === 'se') {   // 夜の町のカメラから、水路の正面へ
    const k = smooth(0.2, 4.0, t), a = townCam(30, 'next'), b = SE.camParams(t, st.ans, cam.aspect);
    p = Object.fromEntries(Object.keys(a).map((n) => [n, THREE.MathUtils.lerp(a[n], b[n], k)]));
  } else if (phase === 'dev') p = DEV.camParams(t, st.lab, cam.aspect);
  else if (phase === 'ei') p = EI.camParams(t, st.site, cam.aspect);
  else if (phase === 'ds') p = DS.camParams(t, st.plan, cam.aspect);
  else if (phase === 'pm') p = PM.camParams(t, st.week, cam.aspect);
  else if (phase === 'qc') p = QC.camParams(t, st.exam, cam.aspect);
  else if (phase === 'fin') p = FIN.camParams(t, st.last, cam.aspect);
  else if (phase === 'mix') p = MIX.camParams(t, st.mix, cam.aspect);
  else if (phase === 'deli') p = DELI.camParams(t, st.trip, cam.aspect);
  else if (phase === 'check') p = CHECK.camParams(t, st.chk, cam.aspect, st.plan);
  else if (phase === 'look') p = LOOK.camParams(t, st.look, cam.aspect);
  else p = townCam(t, phase);
  const { pitch, dist } = p, yaw = p.yaw + st.yaw;
  TGT.set(p.x, p.y, p.z);
  cam.position.set(TGT.x + Math.sin(yaw) * Math.cos(pitch) * dist, TGT.y + Math.sin(pitch) * dist, TGT.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  // 道路が落ちた瞬間のゆれ
  if (phase === 'storm' && t > T.fall) { const k = Math.exp(-(t - T.fall) * 5) * 0.18; cam.position.x += Math.sin(t * 61) * k; cam.position.y += Math.sin(t * 47 + 1) * k; }
  cam.lookAt(TGT); cam.updateMatrixWorld();
}

// ---------- 画面の文字 ----------
function show(title, sub, cls, who, pitch) {
  if (title.startsWith('「')) audio.talk(pitch ?? { 建設コンサルタント: 0.8, 建設会社の人: 0.72 }[who] ?? 1, title.length);   // 人が話す時は、声の代わりの音
  const say = $('say');
  $('sayWho').innerHTML = who ? `<span>${who}</span>` : '';
  say.classList.remove('on'); void say.offsetWidth;
  $('sayTitle').innerHTML = title.split('\n').map((l) => `<span>${l}</span>`).join('<br>'); $('saySub').innerHTML = `<span>${sub}</span>`; say.dataset.kind = cls ?? '';
  say.classList.add('on');
}

// 文と操作の箱が重ならないようにする。まず文字を少し小さく、それでも足りなければ箱を縮める（低い画面、ブラウザの拡大のため）
const OPS = ['lab', 'fit', 'week', 'choose', 'end', 'mix', 'deli', 'chk', 'goods', 'cards', 'exam', 'press', 'hint', 'next', 'take'].map($), sayBox = { r: 0, b: 0 }; let fitSig = '', frames = 0;
function fit() {
  frames++; const ops = OPS.filter((e) => e.classList.contains('on')), say = $('say'), sig = [st.phase, st.lastIdx, innerWidth, innerHeight, ...ops.map((e) => e.id)].join(); if (sig === fitSig) return; fitSig = sig;
  for (const e of OPS) e.style.zoom = ''; const low = ops.filter((e) => e.offsetLeft < say.offsetLeft + say.offsetWidth), top = Math.min(innerHeight, ...low.map((e) => e.offsetTop)) - 8, end = () => say.offsetTop + say.offsetHeight;
  for (const k of [1, 0.92, 0.84, 0.76, 0.7]) { say.style.setProperty('--k', k); if (!say.classList.contains('on') || (end() <= top && [...document.querySelectorAll('#sayTitle span')].every((e) => e.getClientRects().length < 2))) break; }
  if (say.classList.contains('on') && end() > top) for (const e of low) if (e.offsetHeight > 100) e.style.zoom = Math.max(0.6, (e.offsetTop + e.offsetHeight - end() - 8) / e.offsetHeight).toFixed(3);
  sayBox.r = say.classList.contains('on') ? Math.max(0, ...[...say.querySelectorAll('span')].map((e) => e.offsetLeft + e.offsetWidth)) + say.offsetLeft : 0; sayBox.b = end();
}

// カードを選ぶ：伝わったか、伝わらなかったかと、その時刻だけを覚える
function setCards(list, ask = 'どう答える？') { $('cards').firstElementChild.textContent = ask; document.querySelectorAll('#cards .card').forEach((b, i) => { b.innerHTML = list[i].t.split('|').map((w) => `<span>${w}</span>`).join(''); b.disabled = !!list[i].off; }); }
function answer(i) {
  if (st.phase === 'qc') { const t = local(); if (!QC.asking(t, st.exam)) return; if (QC.CARDS[i].ok) st.exam.stop = t; else if (st.exam.miss === null) st.exam.miss = t; return; }
  const t = local(), v = SE.view(t, st.ans); if (st.phase !== 'se' || v.q === undefined) return;
  if (SE.QS[v.q].cards[i].ok) { st.ans.ok.push(t); audio.ding(); } else if (!v.miss) { st.ans.miss.push({ q: v.q, t }); audio.hmm(); }
}

// 技術営業：この場所に合う製品を選ぶ。合わなかった物は、押せなくする
const ICON = ['<path d="M8 40V8h6l2 26h24v6z"/>', '<path fill-rule="evenodd" d="M6 8h36v32H6zM17 14l-5 5v10l5 5h14l5-5V19l-5-5z"/><path class="w" d="M12 27h24v2l-5 5H17l-5-5z"/>', '<path d="M8 12h7l2 20h14l2-20h7v28H8z"/><path class="w" d="M16.300 25h15.400L31 32H17z"/>'];
const goods = SE.GOODS.map((g, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'card good'; b.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[i]}</svg><span>${g.name}${g.kana ? `<em>${g.kana}</em>` : ''}<small>${g.use}</small></span>`; b.onclick = () => { const t = local(); if (st.phase !== 'se' || !SE.choosing(t, st.ans) || st.ans.pick.some((p) => p.i === i)) return; st.ans.pick.push({ i, t }); setGoods(); }; $('goods').append(b); return b; });
function setGoods() { goods.forEach((b, i) => { b.disabled = st.ans.pick.some((p) => p.i === i); }); }

// 試験室：箱の形を変える（壁の厚さ・鉄筋）、トラックを通す。変えた時刻だけを覚える
function setBox(key, i) {
  const t = local(), cur = DEV.now(st.lab); if (st.phase !== 'dev' || DEV.busy(t, st.lab) || cur[key] === i) return;
  st.lab.set.push({ t, th: cur.th, re: cur.re, [key]: i }); audio.tick(); drawLab();
}
function drawLab() {
  const cur = DEV.now(st.lab), heavy = DEV.judge(cur) === 'heavy';
  for (const key of ['th', 're']) document.querySelectorAll(`#lab [data-key="${key}"] button`).forEach((b, i) => { b.setAttribute('aria-pressed', i === cur[key]); });
  $('weightText').textContent = heavy ? '× 重すぎて、運べない' : '○ 運べる重さ'; $('weightText').classList.toggle('over', heavy);
}
for (const [key, names] of [['th', DEV.TH], ['re', DEV.RE]]) names.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = n; b.onclick = () => setBox(key, i); document.querySelector(`#lab [data-key="${key}"]`).append(b); });
$('runTest').onclick = () => { const t = local(); if (st.phase !== 'dev' || DEV.busy(t, st.lab)) return; const { th, re } = DEV.now(st.lab); st.lab.test.push({ t, th, re }); audio.tick(); };

// はじめと終わり：町の人の「！」を押して、話を聞く
const callers = STORM.VOICES.map((v, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn mark'; b.innerHTML = `<i>！</i>${v.name}`; b.onclick = () => { const t = local(), a = st.phase === 'fin' ? st.last : st.town; if (!(st.phase === 'fin' ? FIN.asking(t, a) : st.phase === 'storm' && STORM.asking(t, a)) || a.hear.some((h) => h.i === i)) return; a.hear.push({ i, t }); b.classList.add('heard'); b.disabled = true; }; $('marks').append(b); return b; });
// 営業：町の中の「？」を押して、困りごとを聞く
const marks = EI.MARKS.map((m, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn mark'; b.innerHTML = `<i>？</i>${m.name}`;
  b.onclick = () => { const t = local(); if (st.phase !== 'ei' || !EI.asking(t, st.site) || st.site.hear.some((h) => h.i === i)) return; st.site.hear.push({ i, t }); b.classList.add('heard'); b.disabled = true; audio.ding(); };
  $('marks').append(b); return b;
});
// 品質管理：箱の見る所
const spots = LOOK.SPOTS.map((p, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn mark'; b.innerHTML = `<i>？</i>${p.name}`; b.onclick = () => { const t = local(); if (st.phase !== 'look' || !LOOK.seeing(t, st.look) || st.look.see.some((x) => x.i === i)) return; st.look.see.push({ i, t }); b.classList.add('heard'); b.disabled = true; }; $('marks').append(b); return b; });
function placeMark(b, at) {   // 立体の場所を画面の場所に直す。画面の外へは出さず、左上の文と、ほかの札にも重ねない
  V.set(...at).project(cam); const w = b.offsetWidth / 2 + 8, h = b.offsetHeight, x = THREE.MathUtils.clamp((V.x * 0.5 + 0.5) * innerWidth, w, innerWidth - w); let y = (0.5 - V.y * 0.5) * innerHeight;
  if (x - w < sayBox.r && y - h < sayBox.b + 8) y = sayBox.b + 8 + h;
  if (placed.at !== frames) { placed.at = frames; placed.list = []; } for (const p of placed.list) if (Math.abs(p.x - x) < p.w + w - 12 && Math.abs(p.y - y) < h + 4) y = p.y + h + 4; placed.list.push({ x, y, w });
  b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
}
const placed = { at: -1, list: [] };
// 箱を引いた量（0〜1）。奥まで入ったら、その時刻を覚える（技術営業、営業、終わりの場面で使う）
const pullable = () => (st.phase === 'se' && SE.putting(local(), st.ans) ? st.ans.put : st.phase === 'ei' && EI.pulling(local(), st.site) ? st.site : st.phase === 'fin' && FIN.pulling(local(), st.last) ? st.last : st.phase === 'look' && LOOK.pulling(local(), st.look) ? st.look : null);
function pull(v) { const a = pullable(); if (!a) return; a.pull = clamp01(v); if (a.pull >= 0.97) { a.pull = 1; a.done = local(); drag = null; audio.baton(); } }
addEventListener('keydown', (e) => { const a = pullable(); if ((e.key === 'ArrowUp' || e.key === 'ArrowRight') && a) pull(a.pull + 0.08); });

// 品質管理：長押しで力をかける（ボタンでも、画面のどこでも）。終わり：バトンを1つ選ぶ
// 早めに押しはじめても、押せるようになった時から力がかかる（st.held：いま押している）
const hold = () => { st.held = true; QC.press(local(), st.exam); };
$('press').onpointerdown = (e) => { e.preventDefault(); hold(); };
$('press').oncontextmenu = (e) => e.preventDefault();
$('press').onkeydown = (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) hold(); };
for (const n of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(n, () => { st.held = false; QC.release(local(), st.exam); });
FIN.JOBS.forEach((j, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.innerHTML = `<i style="background:${j.c}"></i>${j.name}`; b.onclick = () => { if (st.phase !== 'fin' || !FIN.choosing(local(), st.last) || st.last.pick) return; st.last.pick = { i, t: local() }; audio.baton(); }; $('picks').append(b); });
$('other').onclick = () => { st.last.pick = null; audio.tick(); };
$('restart').onclick = () => go('intro');

// 設計：図面の線をなぞる（指の場所を、板の上の場所に直す）。3本目の長さを決める
function traceAt(e) { V.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position); DS.trace(st.plan, V.multiplyScalar(-cam.position.z / V.z).add(cam.position), local()); if (st.plan.traced !== null) { drag = null; audio.baton(); } }
for (const mm of DS.CUTS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = `${mm}mm`; b.onclick = () => { const t = local(); if (st.phase !== 'ds' || !DS.fitting(t, st.plan)) return; st.plan.fit.push({ mm, t }); audio.tick(); }; document.querySelector('#fit .seg').append(b); }
addEventListener('keydown', (e) => { const p = st.plan; if (e.key === 'ArrowRight' && st.phase === 'ds' && DS.tracing(local(), p)) { p.s0 ??= 0; p.dir ||= 1; p.trace = Math.min(1, p.trace + 0.08); if (p.trace === 1) { p.traced = local(); audio.baton(); } } });

// 製造管理：札を予定表にならべる。札を押すと、空いているいちばん早い日に入り、日を押すと戻る
const dayCells = Array.from({ length: 6 }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'cell'; b.onclick = () => { if (!canPlan() || st.week.plan[i] === 'other' || !st.week.plan[i]) return; st.week.plan[i] = null; audio.tick(); drawWeek(); }; $('days').append(b); return b; });
const cardBtns = Object.entries(PM.CARDS).filter(([, c]) => c.num).map(([k, c]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.onclick = () => { const i = st.week.plan.indexOf(null); if (!canPlan() || i < 0 || left(k) < 1) return; st.week.plan[i] = k; audio.tick(); drawWeek(); }; $('tray').append(b); return [k, c, b]; });
const canPlan = () => st.phase === 'pm' && PM.planning(local(), st.week), left = (k) => PM.CARDS[k].num - st.week.plan.filter((x) => x === k).length;
function drawWeek(mark = -1) {
  dayCells.forEach((b, i) => { const c = PM.CARDS[st.week.plan[i]]; b.innerHTML = `<small>${i + 1}日目</small>${c ? `<span>${c.a}</span><span>${c.b}</span>` : ''}`; b.className = `cell${c ? ' has' : ''}${st.week.plan[i] === 'other' ? ' fixed' : ''}${i === mark ? ' bad' : ''}`; });
  cardBtns.forEach(([k, c, b]) => { const n = left(k); b.textContent = `${c.a}${c.b.match(/\d/) ? ' ' : ''}${c.b}${c.num > 1 ? ` ×${n}` : ''}`; b.disabled = n < 1; });
  $('runPlan').disabled = st.week.plan.includes(null);
}
$('runPlan').onclick = () => { if (!canPlan() || st.week.plan.includes(null)) return; PM.start(local(), st.week); audio.tick(); drawWeek(); };

// 開発：水とセメントの量を変えて、まぜて試す
for (const key of ['w', 'c']) MIX.AMOUNT.forEach((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = n; b.onclick = () => { if (st.phase !== 'mix' || MIX.busy(local(), st.mix)) return; st.mix[key] = i; audio.tick(); drawMix(); }; document.querySelector(`#mix [data-key="${key}"]`).append(b); });
$('runMix').onclick = () => { const t = local(); if (st.phase !== 'mix' || MIX.busy(t, st.mix)) return; st.mix.run.push({ t, w: st.mix.w, c: st.mix.c }); audio.tick(); };
function drawMix(res) {
  for (const key of ['w', 'c']) document.querySelectorAll(`#mix [data-key="${key}"] button`).forEach((b, i) => b.setAttribute('aria-pressed', i === st.mix[key]));
  $('mixRes').innerHTML = [['strong', '強さ'], ['flow', '流しやすさ'], ['price', '値段']].map(([k, n]) => `<span class="${res ? (res[k] ? 'ok' : 'ng') : ''}">${n}<b>${res ? (res[k] ? '○' : '×') : '？'}</b></span>`).join('');
}

// 営業：建設会社と工場に連絡すると、使える時間の帯が出る。箱をおろす2時間を、帯が重なる所へ動かす
const PCT = (h) => ((h - DELI.H0) / (DELI.H1 - DELI.H0)) * 100;
const rows = DELI.CALLS.map((c, i) => {
  const d = document.createElement('div'); d.className = 'grp'; d.innerHTML = DELI.ROWS.filter((r) => r.i === i).map((r) => `<div class="line"><b>${r.name}</b><div class="track"><i style="left:${PCT(r.from)}%;width:${PCT(r.to) - PCT(r.from)}%"></i></div></div>`).join('') + `<button class="btn" type="button">${c.name}に連絡する</button>`;
  d.querySelector('button').onclick = () => { const t = local(); if (st.phase !== 'deli' || !DELI.calling(t, st.trip) || st.trip.call.some((x) => x.i === i)) return; st.trip.call.push({ i, t }); drawTrip(); }; $('lines').append(d); return d;
});
for (let h = DELI.H0; h <= DELI.H1; h += 2) { const e = document.createElement('span'); e.textContent = h; e.style.left = `${PCT(h)}%`; $('hours').append(e); }
$('hour').oninput = () => { if (st.phase !== 'deli' || !DELI.setting(local(), st.trip)) { $('hour').value = st.trip.at; return; } if (+$('hour').value !== st.trip.at) audio.tick(); st.trip.at = +$('hour').value; drawTrip(); };
$('runTrip').onclick = () => { const t = local(); if (st.phase !== 'deli' || !DELI.setting(t, st.trip)) return; st.trip.run.push({ t, at: st.trip.at }); audio.tick(); };
function drawTrip() { rows.forEach((d, i) => d.classList.toggle('open', st.trip.call.some((x) => x.i === i))); $('hour').value = st.trip.at; $('hourText').textContent = `${st.trip.at}時〜${st.trip.at + DELI.WORK}時`; }

// 設計：図面のまちがっている所を押す
const picks = [...document.querySelectorAll('#sheet .pick')], fixes = document.querySelectorAll('#sheet .fix'), rules = document.querySelectorAll('#rules li');
function check(i) { const t = local(), a = st.chk; if (st.phase !== 'check' || !CHECK.looking(t, a) || [...a.found, ...a.miss].some((x) => x.i === i)) return; (i < 3 ? a.found : a.miss).push({ i, t }); drawCheck(); }
picks.forEach((p, i) => { p.onclick = () => check(i); p.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); check(i); } }; });
function drawCheck(hint) {
  const got = (i) => st.chk.found.some((f) => f.i === i); fixes.forEach((g, i) => g.classList.toggle('on', got(i))); rules.forEach((li, i) => { li.classList.toggle('on', got(i)); li.classList.toggle('hint', hint === i); });
  picks.forEach((p, i) => { p.classList.toggle('got', got(i)); p.classList.toggle('fine', st.chk.miss.some((x) => x.i === i)); p.classList.toggle('hint', hint === i); }); $('chkNo').textContent = `${st.chk.found.length} / 3`;
}

// ---------- ボタン ----------
function setSound(on) { if (on) audio.start(); else audio.mute(true); $('sound').textContent = on ? '音：あり' : '音：なし'; }
function start(withSound) { setSound(withSound); go('storm'); }
$('resume').onclick = () => { const s = saved(); setSound(s.sound); resumeAt(s.job); };
$('startSound').onclick = () => start(true);
$('startMute').onclick = () => start(false);
$('sound').onclick = () => {
  if (!audio.on) { audio.start(); audio.mute(false); $('sound').textContent = '音：あり'; } else { audio.mute(true); $('sound').textContent = '音：なし'; }
};
$('take').onclick = () => { audio.baton(); st.leave = local();   // 押した瞬間の絵のまま、つぎへ渡す
  receive({ se: 2, dev: 3, deli: 4, check: 5, pm: 6, qc: 7 }[st.phase] ?? 1); };
$('goJob').onclick = () => { audio.tick(); go(JOBS[st.job].to); };
[...document.querySelectorAll('#cards .card')].forEach((b, i) => { b.onclick = () => answer(i); });
$('next').onclick = next;
addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && document.activeElement?.tagName !== 'BUTTON') next(); });
$('again').onclick = () => { go('storm'); };

// ドラッグで町を少しまわせる
renderer.domElement.addEventListener('pointerdown', (e) => {
  tap = { x: e.clientX, y: e.clientY };
  drag = { x: e.clientX, yaw: st.yaw };
  if (st.phase === 'ds' && DS.tracing(local(), st.plan)) { drag = { trace: true }; traceAt(e); }
  if (st.phase === 'qc') hold();
  if (pullable()) {   // 箱の道を画面にうつし、その向きに動いた分だけ箱を動かす
    const [a, b] = st.phase === 'se' ? [[0, 0], [0, -PUT * paperPx(innerWidth, innerHeight)]] : (st.phase === 'look' ? LOOK : EI).TRACK.map((p) => { V.copy(p).project(cam); return [V.x * innerWidth / 2, -V.y * innerHeight / 2]; }), d = [b[0] - a[0], b[1] - a[1]];
    drag = { box: true, x: e.clientX, y: e.clientY, d, n: d[0] ** 2 + d[1] ** 2, from: pullable().pull };
  }
});
addEventListener('pointermove', (e) => { if (drag?.trace) traceAt(e); else if (drag?.box) pull(drag.from + ((e.clientX - drag.x) * drag.d[0] + (e.clientY - drag.y) * drag.d[1]) / drag.n); else if (drag) st.yaw = THREE.MathUtils.clamp(drag.yaw + (e.clientX - drag.x) * 0.004, -0.9, 0.9); });
addEventListener('pointerup', (e) => { if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) next(); tap = drag = null; });   // 動かさずにはなしたら、タップ
addEventListener('pointercancel', () => { tap = drag = null; });

// ---------- 毎フレーム ----------
const BQ = new THREE.Quaternion(), BQ2 = new THREE.Quaternion(), E = new THREE.Euler();
// バトンの浮く所：場面ごとの位置と大きさ（big：浮いている時、end：手前へ飛んできた時）
const HOVER = { storm: { at: [CROSS.x, 2.2, CROSS.z], big: 2.4, end: 0.96, sway: 0.15 }, se: { at: [CROSS.x, 0.95, CROSS.z], big: 1.15, end: 0.92, sway: 0.06 }, dev: { at: DEV.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 }, ei: { at: [CROSS.x, 1.0, CROSS.z], big: 1.15, end: 0.92, sway: 0.06 }, ds: { at: DS.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 }, pm: { at: PM.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 }, qc: { at: QC.BATON.toArray(), big: 1.5, end: 0.9, sway: 0.06 } };
HOVER.deli = HOVER.ei; HOVER.check = HOVER.ds;
function hoverBaton(s, t, from) {
  const h = HOVER[from]; s.batonPos = new THREE.Vector3(...h.at); s.batonPos.y += Math.sin(t * 1.6) * h.sway; s.batonScale = h.big;
  s.batonQuat = cam.quaternion.clone().multiply(BQ.setFromEuler(E.set(t * 1.2, 0, 0.22 + Math.sin(t * 0.9) * 0.08)));
}
// 場面の状態と絵（受けとったあとの画面でも、押した瞬間の時刻で同じ絵を描く）
const stateOf = { storm: (t) => STORM.state(t, st.town), se: (t) => SE.state(t, st.ans), dev: (t) => DEV.state(t, st.lab), ei: (t) => EI.state(t, st.site), ds: (t) => DS.state(t, st.plan), pm: (t) => PM.state(t, st.week), qc: (t) => QC.state(t, st.exam), deli: (t) => DELI.state(t, st.trip), check: (t) => CHECK.state(t, st.chk) };
function draw(scene, t, clock, s) {
  animatePeople(clock);
  if (scene === 'dev') { dev.update(t, st.lab, s); outline.render(dev.scene, cam); return; }
  if (scene === 'qc') { qc.update(t, st.exam, s); outline.render(qc.scene, cam); return; }
  if (scene === 'pm') { pm.update(t, st.week, s); outline.render(pm.scene, cam); return; }
  if (scene === 'ds' || scene === 'check') { ds.update(scene === 'check' ? DS.readyAt(st.plan) : t, st.plan, s, cam); outline.render(ds.scene, cam); return; }
  if (scene === 'mix') { mix.update(t, st.mix); outline.render(mix.scene, cam); return; }
  if (scene === 'look') { look.update(t, st.look); outline.render(look.scene, cam); return; }
  voices.update(scene === 'storm', t, st.town); se.update(scene === 'se', t, st.ans, cam); ei.update(scene === 'ei', t, st.site, cam); fin.update(scene === 'fin', t, st.last, cam); deli.update(scene === 'deli', t, st.trip); town.update(clock, s); outline.render(town.scene, cam);
}
// iPhone は、画面のいちばん下（ホームバーの所）に絵を置けず、ページの地の色が出ることがある。
// そこが白い帯に見えないよう、絵の下端の色を1秒に1回だけ読んで、地の色を合わせる
const gl = renderer.getContext(), edge = new Uint8Array(4); let toned = -1e9, toneOf = '';
function tone(at) {
  if (at - toned < 1000 && toneOf === st.phase) return; toned = at; toneOf = st.phase;
  const N = 9, row = []; for (let i = 0; i < N; i++) { gl.readPixels(Math.floor(((i + 0.5) / N) * gl.drawingBufferWidth), 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, edge); row.push([edge[0], edge[1], edge[2]]); }
  const c = row.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2])[N >> 1];   // 平均だと手前の物の色がまざるので、明るさの順で真ん中の色を使う
  const veil = st.phase === 'intro' || (st.phase === 'next' && document.body.classList.contains('day')) ? [255, 0.94] : st.phase === 'next' ? [18, 0.9] : [0, 0];   // 表紙と幕間は、上に重ねた幕の色に寄せる
  document.documentElement.style.background = document.body.style.background = `rgb(${c.map((v) => Math.round(v * (1 - veil[1]) + veil[0] * veil[1])).join(',')})`;
}
let drawn = 0, slow = 0;
function frame(at) {
  requestAnimationFrame(frame);
  const gap = at - drawn, busy = drag || (st.phase === 'next' && local() < 1.6);
  if (gap < (busy ? 12 : 29)) return;
  drawn = at;
  if (gap < 1000 && !window.__hq) { slow = gap > 48 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 20 && quality > 0.75) { quality -= 0.25; slow = 0; resize(); } }   // 毎秒20回を下回りつづけたら
  advance(); const nx = thenOf[st.phase]?.(); if (nx) go(nx); const clock = now(), t = local(); AMB.value = clock;
  let s = INTRO, flash = 0;
  if (st.phase === 'storm') {
    camera(t, 'storm');
    s = STORM.state(t, st.town); hoverBaton(s, t, 'storm');
    const v = STORM.view(t, st.town), ask = STORM.asking(t, st.town);
    if (v.key !== st.lastIdx) { st.lastIdx = v.key; if (v.title) show(v.title, v.sub, v.cls, v.who, v.pitch); else $('say').classList.remove('on'); if (v.good) audio.ding(); }
    callers.forEach((b, i) => { b.classList.toggle('on', t >= T.ask + 0.6 && st.town.hear.length < 3); b.classList.toggle('wait', !ask); const [x, , z] = STORM.VOICES[i].at; placeMark(b, [x, 2.2, z]); });
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint && t > T.ask + 0.6);
    document.body.classList.toggle('relay', !!v.relay); $('take').classList.toggle('on', !!v.take); $('take').textContent = '最初のバトンを受けとる';
    // 一度だけ鳴らす音
    const once = (k, at, fn) => { if (t >= at && !st.fired.has(k)) { st.fired.add(k); if (t - at < 0.5) fn(); } };
    FLASH.forEach((f, i) => once('th' + i, f, () => audio.thunder(i === 2 ? 0.05 : 0.35, i === 2 ? 0.6 : 1)));
    once('crack', T.crack + 0.3, () => audio.crack(7, T.fall - T.crack - 0.5));
    once('crash', T.fall, () => audio.crash());
    for (const f of FLASH) if (t > f) flash += Math.exp(-(t - f) * 7) * (0.7 + 0.3 * Math.sin((t - f) * 60));
    s.flash = clamp01(flash);
  } else if (st.phase === 'next') {
    const from = FROM[st.job], h = HOVER[from], tl = st.leave;   // 受けとる前の場面の、最後の絵のまま
    s = { ...stateOf[from](tl), flash: 0, baton: 1 };
    // バトンが手前（カメラ）へ飛んでくる
    const e = ease(t / 1.1);
    camera(tl, from === 'storm' ? 'next' : from);
    FWD.set(0, 0, -1).applyQuaternion(cam.quaternion);
    s.batonPos = new THREE.Vector3(...h.at).lerp(TGT.copy(cam.position).addScaledVector(FWD, 4).add(new THREE.Vector3(0, -0.4, 0)), e);
    const q0 = cam.quaternion.clone().multiply(BQ.setFromEuler(E.set(t * 1.2, 0, 0.22)));
    s.batonQuat = q0.slerp(cam.quaternion.clone().multiply(BQ2.setFromEuler(E.set(t * 1.2 + 2, 0, 0.5))), e);
    s.batonScale = THREE.MathUtils.lerp(h.big, h.end, e);
    s.baton = 1 - smooth(1.0, 1.5, t);
    if (t > 1.2 && st.memo && !$('memo').classList.contains('on')) { openMemo(st.memo); audio.ding(); }   // 終わった仕事のメモを、先にもらう
    $('cont').classList.toggle('on', t > 1.2 && !st.memo); document.body.classList.toggle('cont', t > 1.0);
  }
  if (st.phase === 'intro') camera(clock, 'intro');
  if (st.phase === 'se') {
    camera(t, 'se'); s = SE.state(t, st.ans); hoverBaton(s, t, 'se');
    const v = SE.view(t, st.ans);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.key === 'e1' || v.good) audio.ding(); if (v.bad) audio.hmm();
      if (v.q !== undefined) { setCards(SE.QS[v.q].cards.map((c) => ({ ...c, off: v.miss && !c.ok }))); }
    }
    $('goods').classList.toggle('on', !!v.goods); $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = v.hint ? 'grab' : '';
    $('cards').classList.toggle('on', v.q !== undefined); $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.toggle('day', s.day > 0.5); document.body.classList.add('relay');
  }
  if (st.phase === 'dev') {
    camera(t, 'dev'); s = DEV.state(t, st.lab); hoverBaton(s, t, 'dev');
    const v = DEV.view(t, st.lab), l = st.lab.test.at(-1);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.kind) (v.kind === 'rebar' || v.kind === 'thick' ? audio.ding : audio.hmm)();
      if (v.key === 'q' || v.kind) drawLab();
    }
    const crackAt = l ? (DEV.judge(l).startsWith('crack') ? l.t + 1.2 : Infinity) : DEV.CRACK;   // ひびの音
    if (t >= crackAt && t < crackAt + 0.5 && !st.fired.has(crackAt)) { st.fired.add(crackAt); audio.crack(6, 0.8); }
    $('lab').classList.toggle('on', !!v.panel); $('lab').classList.toggle('busy', !!v.busy); $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'ei') {
    camera(t, 'ei'); s = EI.state(t, st.site); hoverBaton(s, t, 'ei');
    const v = EI.view(t, st.site);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.key === 'i1' || v.key === 'e2' || v.key === 'e3') audio.ding();
    }
    const ask = EI.asking(t, st.site);
    marks.forEach((b, i) => { b.classList.toggle('on', ask); if (ask) placeMark(b, EI.MARKS[i].at); });
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = EI.pulling(t, st.site) ? 'grab' : '';
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'ds') {
    camera(t, 'ds'); s = DS.state(t, st.plan); hoverBaton(s, t, 'ds');
    const v = DS.view(t, st.plan);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.good || v.key === 'e1') audio.ding(); if (v.bad || v.key === 'l') audio.hmm();
    }
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = v.hint ? 'crosshair' : '';
    $('fit').classList.toggle('on', !!v.panel); $('fit').classList.toggle('busy', !!v.busy);
    document.querySelectorAll('#fit button').forEach((b, i) => b.setAttribute('aria-pressed', DS.CUTS[i] === st.plan.fit.at(-1)?.mm));
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'pm') {
    camera(t, 'pm'); s = PM.state(t, st.week); hoverBaton(s, t, 'pm');
    const v = PM.view(t, st.week);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.good || v.key === 'e1') audio.ding(); else if (v.bad !== undefined) audio.hmm(); else if (v.busy) audio.tick();
      drawWeek(v.bad); if (v.ring) audio.ring();
    }
    const d = PM.today(t, st.week); dayCells.forEach((b, i) => b.classList.toggle('now', i === d));
    $('week').classList.toggle('on', !!v.panel); $('week').classList.toggle('busy', !!v.busy);
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'qc') {
    if (st.held) QC.press(t, st.exam); if (QC.step(t, st.exam) >= 0) { st.held = false; audio.crack(5, 0.25); }
    camera(t, 'qc'); s = QC.state(t, st.exam); hoverBaton(s, t, 'qc');
    const v = QC.view(t, st.exam);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who); else $('say').classList.remove('on');
      if (v.good || v.key === 'e1') audio.ding(); if (v.bad) audio.hmm();
      if (v.cards) setCards(QC.CARDS.map((c) => ({ ...c, off: st.exam.miss !== null && !c.ok })), 'どうする？');
    }
    const tb = QC.table(t, st.exam), nd = QC.days(t, st.exam), tk = tb + '/' + nd; if (st.examKey !== tk) { st.examKey = tk; $('exam').classList.toggle('many', nd > 0); $('exam').innerHTML = nd ? '<p>合格した日</p>' + '<i></i>'.repeat(nd) : tb.map(([n, r, c]) => `<div class="${c}"><span>${n}</span><b>${r}</b></div>`).join(''); }
    $('exam').classList.toggle('on', /^[qb]|^e[01]/.test(v.key));
    $('press').classList.toggle('on', !!v.press); $('cards').classList.toggle('on', !!v.cards);
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '3本を、町へ送り出す';
    document.body.classList.add('relay', 'day');
  }
  if (st.phase === 'fin') {
    camera(t, 'fin'); s = FIN.state(t, st.last);
    const v = FIN.view(t, st.last);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key;
      if (v.title) show(v.title, v.sub, '', v.who, v.pitch); else $('say').classList.remove('on');
      if (v.good) audio.ding();
    }
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = pullable() ? 'grab' : '';
    const ask = FIN.asking(t, st.last); callers.forEach((b, i) => { const show = v.key[0] === 'v' && st.last.hear.length < 3 && (ask || b.classList.contains('on')); b.classList.toggle('on', show); b.classList.toggle('wait', !ask); if (show) placeMark(b, [FIN.VOICES[i].at[0], [0.78, 1.3, 0.88][i], FIN.VOICES[i].at[2]]); });
    $('choose').classList.toggle('on', !!v.choose && FIN.choosing(t, st.last)); $('end').classList.toggle('on', !!v.end);
    document.body.classList.add('relay', 'day');
  }
  // 足した場面（開発の前半、営業の後半、設計の後半、品質管理の前半）：文字、音、操作の箱の出し入れ
  const X = { mix: [MIX, st.mix], deli: [DELI, st.trip], check: [CHECK, st.chk], look: [LOOK, st.look] }[st.phase];
  if (X) {
    const [M, a] = X, v = M.view(t, a); camera(t, st.phase); s = M.state(t, a); if (HOVER[st.phase]) hoverBaton(s, t, st.phase);
    if (v.key !== st.lastIdx) {
      st.lastIdx = v.key; if (v.title) show(v.title, v.sub, '', v.who, v.pitch); else $('say').classList.remove('on');
      if (v.good) audio.ding(); if (v.bad) audio.hmm();
      if (st.phase === 'mix') drawMix(v.res);
    }
    for (const [id, p] of [['mix', 'mix'], ['deli', 'deli'], ['chk', 'check']]) { $(id).classList.toggle('on', st.phase === p && !!v.panel); $(id).classList.toggle('busy', !!v.busy); }
    if (st.phase === 'deli') $('deli').classList.toggle('ready', st.trip.call.length === DELI.CALLS.length && (DELI.setting(t, a) || !!v.busy));
    if (st.phase === 'check') { $('chk').classList.toggle('okd', CHECK.done(t, a)); if (st.tip !== v.tip) { st.tip = v.tip; drawCheck(v.tip); } }
    const ask = st.phase === 'look' && LOOK.seeing(t, a); spots.forEach((b, i) => { b.classList.toggle('on', ask); if (ask) placeMark(b, LOOK.SPOTS[i].at); });
    $('hint').textContent = v.hint || $('hint').textContent; $('hint').classList.toggle('on', !!v.hint); renderer.domElement.style.cursor = pullable() ? 'grab' : '';
    $('take').classList.toggle('on', !!v.take); $('take').textContent = '次のバトンを受けとる'; document.body.classList.add('relay', 'day');
  }
  fit(); audio.set(s);
  draw(st.phase === 'next' ? FROM[st.job] : st.phase, st.phase === 'next' ? st.leave : t, clock, s); tone(at);
}

// 途中から始める時に、その手前の場面を「やり終えた形」にする（受けとる画面のうしろに見える絵）
function preset(job) {
  const plan = ['mat', 'other', 'bar', 'long', 'long', 'short']; st.leave = 60;
  if (job === 1) st.town = { hear: [16.8, 20, 23].map((t, i) => ({ i, t })) };
  if (job === 2) st.ans = { pick: [{ i: 1, t: 5 }], ok: [10, 15, 20], miss: [], put: { pull: 1, done: 26 } };
  if (job === 3) st.lab = { set: [{ t: 15, th: 1, re: 1 }], test: [{ t: 16, th: 1, re: 1 }] };
  if (job === 4) st.site = { hear: [0, 1, 2].map((i) => ({ i, t: 11 + i * 3 })), pull: 1, done: 26 }; if (job === 4) st.trip = { call: [0, 1].map((i) => ({ i, t: 6 + i * 4 })), at: 10, run: [{ t: 20, at: 10 }] };
  if (job === 5) st.chk = { found: [0, 1, 2].map((i) => ({ i, t: 6 + i * 4 })), miss: [] };
  if (job === 5) st.plan = { s0: 0, dir: 1, trace: 1, traced: 8, fit: [{ mm: 10, t: 21 }] };
  if (job === 6) st.week = { plan, run: [{ t: 14, plan }], call: 1 };
  if (job === 7) st.exam = { hold: null, rel: null, ends: [12, 16, 20], miss: null, stop: 27 };
}
// ---------- 撮影・確認用（?at=storm&skip=9 など） ----------
const at = q.get('at');
if (at === 'storm') { go('storm', +(q.get('skip') ?? 0)); (q.get('hear') ?? '').split(',').filter(Boolean).forEach((t, i) => { st.town.hear.push({ i, t: +t }); callers[i].classList.add('heard'); callers[i].disabled = true; }); }   // hear=17,20,23（話を聞いた時刻）
else if (at === 'next') { const j = +(q.get('job') ?? 1); preset(j); receive(j, +(q.get('skip') ?? 0)); if (!q.has('memo')) { st.memo = 0; setRelay(j); } }   // memo=1：メモをもらう所から
else if (at === 'se') { go('se', +(q.get('skip') ?? 0)); const n = (k) => (q.get(k) ?? '').split(',').filter(Boolean).map(Number), pt = q.has('put') ? +q.get('put') : null; st.ans = { pick: (q.get('pick') ?? '').split(',').filter(Boolean).map((x) => { const [i, t] = x.split('-').map(Number); return { i, t }; }), ok: n('ok'), miss: n('miss').map((t) => ({ q: n('ok').filter((x) => x < t).length, t })), put: { pull: pt === null ? +(q.get('pull') ?? 0) : 1, done: pt } }; setGoods(); }   // pick=0-5,1-7（製品-選んだ時刻） ok=10,15（伝わった時刻） miss=9 pull=0.4 put=26
else if (at === 'dev') { go('dev', +(q.get('skip') ?? 0)); for (const x of (q.get('test') ?? '').split(',').filter(Boolean)) { const [t, th, re] = x.split('-').map(Number); st.lab.set.push({ t: t - 1, th, re }); st.lab.test.push({ t, th, re }); } drawLab(); }   // test=16-1-0,21-1-1（時刻-壁-鉄筋）
else if (at === 'ei') { go('ei', +(q.get('skip') ?? 0)); const h = (q.get('hear') ?? '').split(',').filter(Boolean).map(Number); st.site = { hear: h.map((t, i) => ({ i, t })), pull: +(q.get('pull') ?? 0), done: q.has('done') ? +q.get('done') : null }; if (st.site.done !== null) st.site.pull = 1; h.forEach((_, i) => { marks[i].classList.add('heard'); marks[i].disabled = true; }); }   // hear=11,14,17（聞いた時刻） pull=0.5 done=26
else if (at === 'ds') { go('ds', +(q.get('skip') ?? 0)); st.plan = { s0: 0.05, dir: 1, trace: +(q.get('trace') ?? 0), traced: q.has('traced') ? +q.get('traced') : null, fit: (q.get('fit') ?? '').split(',').filter(Boolean).map((x) => { const [t, mm] = x.split('-').map(Number); return { t, mm }; }) }; if (st.plan.traced !== null) st.plan.trace = 1; else if (!st.plan.trace) st.plan = newPlan(); }   // trace=0.6 traced=8 fit=21-5,24-10（時刻-短くした長さ）
else if (at === 'pm') { go('pm', +(q.get('skip') ?? 0)); const p = (q.get('plan') ?? '').split(',').filter(Boolean).map((x) => (x === '-' ? null : x)); if (p.length) st.week.plan = p; if (q.has('call')) { st.week.call = +q.get('call'); if (!p.length) st.week.plan = PM.emptyPlan(1); } if (q.has('run')) st.week.run = [{ t: +q.get('run'), plan: [...p] }]; drawWeek(); }   // plan=mat,bar,other,long,long,short（空きは -） run=14
else if (at === 'qc') { go('qc', +(q.get('skip') ?? 0)); st.exam = { ...newExam(), hold: q.has('hold') ? +q.get('hold') : null, ends: (q.get('ends') ?? '').split(',').filter(Boolean).map(Number), stop: q.has('stop') ? +q.get('stop') : null }; }   // ends=12,16（見本が割れた時刻） hold=18 stop=27
else if (at === 'fin') { go('fin', +(q.get('skip') ?? 0)); st.last = { hear: (q.get('hear') ?? '').split(',').filter(Boolean).map((t, i) => ({ i, t: +t })), pull: +(q.get('pull') ?? 0), done: q.has('done') ? +q.get('done') : null, pick: q.has('pick') ? { i: +q.get('pick').split('-')[0], t: +q.get('pick').split('-')[1] } : null }; if (st.last.done !== null) st.last.pull = 1; }   // pull=0.4 done=14 pick=3-33
else if (at === 'mix') { go('mix', +(q.get('skip') ?? 0)); st.mix.run = (q.get('run') ?? '').split(',').filter(Boolean).map((x) => { const [t, w, c] = x.split('-').map(Number); return { t, w, c }; }); Object.assign(st.mix, st.mix.run.length ? { w: st.mix.run.at(-1).w, c: st.mix.run.at(-1).c } : {}); drawMix(); }   // run=12-2-0,17-1-1（時刻-水-セメント）
else if (at === 'deli') { preset(4); go('deli', +(q.get('skip') ?? 0)); st.trip.call = (q.get('call') ?? '').split(',').filter(Boolean).map((t, i) => ({ i, t: +t })); st.trip.run = (q.get('run') ?? '').split(',').filter(Boolean).map((x) => { const [t, h] = x.split('-').map(Number); return { t, at: h }; }); st.trip.at = st.trip.run.at(-1)?.at ?? 7; drawTrip(); }   // call=6,10,14 run=20-10（時刻-何時）
else if (at === 'check') { preset(5); go('check', +(q.get('skip') ?? 0)); st.chk.found = (q.get('found') ?? '').split(',').filter(Boolean).map((t, i) => ({ i, t: +t })); drawCheck(); }   // found=6,10,14
else if (at === 'look') { go('look', +(q.get('skip') ?? 0)); st.look = { pull: +(q.get('pull') ?? 0), done: q.has('done') ? +q.get('done') : null, see: (q.get('see') ?? '').split(',').filter(Boolean).map((t, i) => ({ i, t: +t })) }; st.look.see.forEach((x) => { spots[x.i].classList.add('heard'); }); }   // pull=0.5 done=8 see=13,17,21
else go('intro');
{ const s = saved(); if (s.job > 1 && s.job < 8 && !window.__hq && !window.__review) { $('resume').hidden = false; $('resume').textContent = `続きから（${s.job === 7 ? '町へ届ける' : MEMOS[s.job - 1].name}）`; } }
// 確認用の版だけ：上の帯の仕事名を押すと、その場面へ飛ぶ
if (window.__review) { document.body.classList.add('review'); ['se', 'mix', 'ei', 'ds', 'pm', 'look'].forEach((p, i) => { document.querySelectorAll('#relay li')[i].onclick = () => go(p); }); }
window.__app = { state: () => ({ phase: st.phase, t: local(), pull: st.site.pull, trace: st.plan.trace, put: st.ans.put.pull, heard: st.town.hear.length, memo: st.memo, wait: st.wait, done: st.last.done, ends: st.exam.ends.length, tape: st.look.pull, call: st.week.call }), info: renderer.info, gfx: { renderer, outline, cam, town, dev, ds, pm, qc, mix, look, deli } };
requestAnimationFrame(frame);

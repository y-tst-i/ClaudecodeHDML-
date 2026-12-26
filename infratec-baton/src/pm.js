import * as THREE from 'three';
import { useRig, AMB, toon, noOutline } from './toon.js';
import { smooth, clamp01, PAL } from './town.js';
import { boxGeo, boxPoints, makeTruck, stroke } from './box.js';
import { person, label } from './se.js';
import { createBaton } from './baton.js';

// 5つ目の仕事「製造管理」：6日間の予定表に仕事をならべて、工場を動かす。
// 絵は「場面が始まってからの時間 t」と a だけで決まる。
//   a = { plan: [6日ぶんの札（空きは null）], run: [{ t: 動かした時刻, plan }], call: 電話が鳴った時刻 | null }

// 別の町の注文でうまっている日：はじめは3日目、電話のあとは2日目
// 札：num は使える枚数。long / short は、流す箱の長さ
export const CARDS = { mat: { a: '材料を', b: '頼む', num: 1 }, bar: { a: '鉄筋を', b: '組む', num: 1 }, long: { a: '型に流す', b: '2,000', num: 2 }, short: { a: '型に流す', b: '1,990', num: 1 }, other: { a: '別の', b: '注文', num: 0 } };
export const emptyPlan = (busy = 2) => Array.from({ length: 6 }, (_, i) => (i === busy ? 'other' : null));
const ASK = 10.0, I1 = 4.8, DAY = 2.1, DONE = 4.4, KEY = 5.0, RING = 3.4, TALK = 5.2;

// 予定表を先頭から見て、工場が止まる日と理由をさがす
export function judge(plan) {
  for (let d = 0; d < plan.length; d++) {
    const had = (k) => plan.slice(0, d).includes(k), c = plan[d];
    if (c === 'bar' && !had('mat')) return { day: d, why: 'mat' };
    if ((c === 'long' || c === 'short') && !had('mat')) return { day: d, why: 'mat' };
    if ((c === 'long' || c === 'short') && !had('bar')) return { day: d, why: 'bar' };
    if (c === 'long' && had('short')) return { day: d, why: 'mold' };
  }
  return { day: plan.length, why: null };
}
const last = (a) => a.run.at(-1);
const endOf = (r) => { const j = judge(r.plan); return r.t + (j.why ? j.day * DAY + 1.1 : 6 * DAY); };   // 工場が止まる（または全部終わる）時刻
const okAt = (a) => { const r = last(a); return r && !judge(r.plan).why ? endOf(r) : Infinity; };
// 動かすボタン：はじめて正しく組めた時は、動かす前に電話が鳴る
export function start(t, a) { if (a.call === null && !judge(a.plan).why) { a.call = t; a.plan = emptyPlan(1); return 'call'; } a.run.push({ t, plan: [...a.plan] }); return 'run'; }
export const planning = (t, a) => t >= ASK && (a.call === null || t >= a.call + RING + TALK || (last(a) && last(a).t > a.call)) && okAt(a) === Infinity && (!last(a) || t >= endOf(last(a)));
export const skipTo = (t, a) => (last(a) && t < endOf(last(a)) ? endOf(last(a)) : 0);   // 工場が動いている間のタップは、終わりまで早送り
export const today = (t, a) => { const r = last(a); return r && t < endOf(r) ? Math.min(5, Math.floor((t - r.t) / DAY)) : -1; };
export const stops = (a) => [I1, ASK, ...(a.call === null ? [] : [a.call + RING, a.call + RING + TALK]), ...(okAt(a) < Infinity ? [okAt(a) + DONE, okAt(a) + DONE + KEY] : [])];

const DO = { mat: ['材料が、届いた。', '鉄筋、砂、砂利、セメント。'], bar: ['鉄筋を、組んだ。', '3本ぶん、先に組んでおく。'], other: ['別の町の注文を、\nつくる日。', '工場は、いくつもの町の分を同時に進めている。'], long: ['型に流して、\n1本できた。', '固まったら、型から出す。'], short: ['型の長さを直して、\n最後の1本。', 'この1本だけ、1,990mm。'] };
const NG = { mat: ['材料が、\nまだ届いていない。', '工場が止まった。先に頼んでおく物がある。'], bar: ['鉄筋が、\nまだ組めていない。', '型に流す前に、鉄筋を中に入れておく。'], mold: ['また型を、\n直すことに。', '長さのちがう1本は、いつ流すといい？'] };
export function view(t, a) {
  if (t < 0.7) return { key: '-' };
  if (t < I1) return { key: 'i0', who: '工場', title: '製品の図面が、\n工場に届いた。', sub: 'つくるのは3本。納める日まで、あと6日。' };
  if (t < ASK) return { key: 'i1', title: '型は、1つ。\nつくれるのは、\n1日に1本。', sub: '流して、固まるのを待って、型から出す。' };
  const r = last(a), n = a.run.length, e = t - okAt(a);
  if (e >= DONE + KEY) return { key: 'e2', title: 'つくった箱は、\n出す前に確かめる。', sub: '次のバトンは、品質管理へ。', take: e > DONE + KEY + 0.8 };
  if (e >= DONE) return { key: 'e1', title: '予定が変わっても、\n約束は守る。', sub: '営業と工場の間に立って、計画を組み直す仕事。' };
  if (e >= 0) return { key: 'e0', title: '3本、そろった。', sub: '約束の日に、間に合う。', good: 1 };
  if (r && t < endOf(r)) { const d = today(t, a), c = r.plan[d], j = judge(r.plan); if (d < j.day || !j.why) return { key: `d${n}-${d}`, who: `${d + 1}日目`, title: DO[c][0], sub: DO[c][1], panel: 1, busy: 1 }; return { key: `d${n}-${d}`, who: `${d + 1}日目`, title: '……。', sub: '工場の手が、止まった。', panel: 1, busy: 1 }; }
  const c = a.call === null ? -1 : t - a.call;
  if (c >= 0 && !(r && r.t > a.call)) {
    if (c < RING) return { key: 'c0', title: 'これで、いける。', sub: 'そう思った時、電話が鳴った。', ring: 1 };
    if (c < RING + TALK) return { key: 'c1', who: '営業からの電話', title: '「別の町の注文、\n1日早くできる？」', sub: 'むこうの町も、水路がこわれて困っている。' };
    return { key: 'c2', title: '予定を、\n組み直す。', sub: '2日目が、別の町の注文になった。', panel: 1 };
  }
  if (r) { const j = judge(r.plan); return { key: 'n' + n, who: `${j.day + 1}日目`, title: NG[j.why][0], sub: NG[j.why][1], panel: 1, bad: j.day }; }
  return { key: 'a', title: 'いつ、何をする？', sub: '札を押して、予定表にならべる。', panel: 1 };
}
export const BATON = new THREE.Vector3(0, 2.5, 1.2);
export const state = (t, a) => ({ night: 0, day: 1, flash: 0, rain: 0, level: 0, flood: 0, pad: 0.05, work: 1, baton: smooth(-0.2, 1.2, t - okAt(a) - DONE - KEY), batonTint: 5 });

export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, dist = Math.max(5.7 / (tv * aspect), 10.6), w = dist * tv * aspect, k = smooth(0, 3, t), low = smooth(ASK - 0.8, ASK + 0.4, t) * (1 - smooth(0, 1.2, t - okAt(a)));   // スマホ：予定表が出ている間は、絵を上へよける
  return { yaw: 0.12 + 0.04 * Math.sin(AMB.value * 0.17), pitch: 0.36 + 0.1 * (1 - k), dist: dist * (1 + 0.2 * (1 - k)), x: wide ? -w * 0.17 : 0, y: wide ? 1.35 : 1.6 - 1.7 * low, z: 0 };
}

export function createPm() {
  useRig('room'); const scene = new THREE.Scene(), SKY = new THREE.Color('#dfe8ec'), NIGHT = new THREE.Color('#33415f'); scene.background = SKY.clone();
  const amb = new THREE.AmbientLight('#dfe7f5', 1.25), sun = new THREE.DirectionalLight('#fff1d6', 2.0); sun.position.set(-5, 9, 8); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -4, near: 1, far: 30 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; scene.add(amb, sun);
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), add = (geo, col, p, parent = scene) => { const m = new THREE.Mesh(geo, toon({ color: col })); m.position.set(...p); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  // ---------- 工場の建物：床の線、波板の壁、高い窓、柱と天井クレーン ----------
  noOutline(add(new THREE.PlaneGeometry(60, 30).rotateX(-Math.PI / 2), '#b9bfc4', [0, 0, 0]).material);
  noOutline(add(new THREE.PlaneGeometry(60, 20), '#e3e6e4', [0, 10, -4.4]).material);
  const ribs = new THREE.InstancedMesh(B(0.05, 9, 0.05), noOutline(toon({ color: '#cfd5d6' })), 60), o = new THREE.Object3D(); for (let i = 0; i < 60; i++) { o.position.set(-12 + i * 0.4, 4.5, -4.36); o.updateMatrix(); ribs.setMatrixAt(i, o.matrix); } scene.add(ribs);
  add(B(60, 0.7, 0.08), PAL.blue, [0, 0.35, -4.34]);
  const glass = noOutline(new THREE.MeshBasicMaterial({ color: '#a9d5ee' })); for (let i = -3; i <= 3; i++) { add(B(2.2, 1.3, 0.08), '#ffffff', [i * 2.7, 5.0, -4.32]); const w = new THREE.Mesh(B(2.0, 1.1, 0.1), glass); w.position.set(i * 2.7, 5.0, -4.3); scene.add(w); add(B(0.05, 1.1, 0.12), '#ffffff', [i * 2.7, 5.0, -4.28]); }
  for (const x of [-7.2, -3.6, 3.6, 7.2]) add(B(0.22, 7, 0.22), '#7d8a94', [x, 3.5, -4.1]);
  for (let i = -5; i <= 5; i++) noOutline(add(B(0.02, 0.004, 16), '#a3a39d', [i * 2.2, 0.002, 4]).material); for (const z of [-1.2, 3.4, 5.8]) noOutline(add(B(30, 0.004, 0.02), '#a3a39d', [0, 0.002, z]).material);
  // 手前の置き場（スマホの縦長の画面で、床の下半分に見える）：できあがった側溝と、鉄筋の束
  const yard = new THREE.Group(); scene.add(yard); for (const [x, z] of [[1.25, 4.7], [1.25, 5.75]]) { add(B(1.3, 0.12, 0.8), '#b98d5a', [x, 0.08, z], yard); const m = add(boxGeo(0.5, 0.42, 0.08, 0.05, 1.05), '#cfccc3', [x, 0.14, z], yard); m.rotation.y = Math.PI / 2; }
  for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8).rotateX(Math.PI / 2), '#8a5a3c', [-1.45 + (i % 4) * 0.08 + (i > 3 ? 0.04 : 0), 0.13 + (i > 3 ? 0.07 : 0), 5.3], yard); for (const z of [4.7, 5.9]) add(B(0.6, 0.09, 0.1), '#b98d5a', [-1.32, 0.045, z], yard);
  for (const z of [1.15, -3.4]) noOutline(add(B(30, 0.012, 0.08), PAL.y, [0, 0.007, z]).material);
  // 安全第一の幕、奥に積んだ製品、床のしま模様
  { const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const paint = () => { g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, 1024, 192); g.fillStyle = '#1f8a4c'; g.fillRect(74, 62, 128, 68); g.fillRect(104, 32, 68, 128); g.fillStyle = '#1f2a24'; g.font = '900 124px "Noto Sans JP", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '40px'; g.fillText('安全第一', 640, 102); tex.needsUpdate = true; }; paint(); document.fonts?.load('900 124px "Noto Sans JP"', '安全第一').then(paint, () => {}); const m = add(B(1.86, 0.35, 0.05), '#ffffff', [1.0, 2.42, -4.3]); m.material = [0, 1, 2, 3, 4, 5].map((i) => toon(i === 4 ? { map: tex } : { color: '#fbfbf7' })); }
  for (const [x, n] of [[-5.6, 3], [-4.35, 2], [5.3, 3], [6.55, 2]]) for (let i = 0; i < n; i++) { const m = add(boxGeo(1.05, 0.62, 0.1, 0.07, 0.9), '#cfccc3', [x, 0.08 + i * 0.7, -3.2]); add(B(0.95, 0.07, 0.1), '#b98d5a', [x, 0.04 + i * 0.7, -2.9]); m.rotation.y = i % 2 ? 0.02 : -0.02; }
  { const n = 30, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.17).rotateX(-Math.PI / 2), noOutline(toon({ color: '#ffffff' })), n * 2), c = new THREE.Color(), q = new THREE.Object3D(); for (let i = 0; i < n * 2; i++) { const k = i % n; q.position.set(-1.95 + k * 0.13, 0.009, i < n ? -0.98 : 0.98); q.updateMatrix(); m.setMatrixAt(i, q.matrix); m.setColorAt(i, c.set(k % 2 ? '#2b2f36' : PAL.y)); } m.receiveShadow = true; scene.add(m); }
  const crane = new THREE.Group(); scene.add(crane); add(B(18, 0.24, 0.2), PAL.o, [0, 3.75, 0], crane); const troll = add(B(0.4, 0.2, 0.36), '#3b4048', [0, 3.58, 0], crane), wire = add(B(0.03, 1, 0.03), '#23262b', [0, 3, 0], crane);
  // ---------- 型：左右と手前の板が開く ----------
  const S = 0.5, BW = 2.1, BH = 1.5, BT = 0.24, W = BW * S, H = BH * S, LEN = 0.95, SHORT = 0.8;
  const mold = new THREE.Group(); mold.position.y = 0.14; scene.add(mold); add(B(W + 0.7, 0.14, LEN + 0.5), '#46525e', [0, -0.07, 0], mold);
  const panel = (w, h, d) => { const g = new THREE.Group(); mold.add(g); add(B(w, h, d), '#5c89b5', [0, h / 2, 0], g); return g; };
  const side = [-1, 1].map((x) => { const g = panel(0.08, H + 0.1, LEN + 0.1); for (const z of [-0.3, 0, 0.3]) add(B(0.07, H + 0.02, 0.06), '#41688f', [x * 0.07, H / 2, z], g); return g; }), front = panel(W + 0.02, H + 0.1, 0.08); for (const x of [-0.35, 0, 0.35]) add(B(0.06, H + 0.02, 0.07), '#41688f', [x, H / 2, 0.07], front);
  const hopper = new THREE.Group(); scene.add(hopper); add(new THREE.CylinderGeometry(0.34, 0.12, 0.44, 20), PAL.y, [0, 0.36, 0], hopper); add(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 16), '#3b4048', [0, 0.08, 0], hopper); const flow = add(new THREE.CylinderGeometry(0.06, 0.08, 1, 14), '#a9a69d', [0, 0, 0]);
  // ---------- できた物：箱3本、別の町の側溝 ----------
  const geo = boxGeo(BW, BH, BT, 0.17, 1), boxes = [0, 1, 2].map(() => add(geo, '#d4d1c8', [0, 0, 0])), SLOT = [[-1.55, -2.5], [0, -2.5], [1.55, -2.5]];
  add(B(5.0, 0.3, 1.5), '#8c98a3', [0, 0.15, -2.5]);
  const u = new THREE.Shape([[-0.4, 0], [0.4, 0], [0.4, 0.5], [0.27, 0.5], [0.23, 0.13], [-0.23, 0.13], [-0.27, 0.5], [-0.4, 0.5]].map((p) => new THREE.Vector2(...p))), ugeo = new THREE.ExtrudeGeometry(u, { depth: 0.8, bevelEnabled: false }).translate(0, 0, -0.4), gutter = add(ugeo, '#c4c8c6', [0, 0, 0]);
  // ---------- 材料：鉄筋の束、砂と砂利の山、セメントの袋。運んでくるトラック ----------
  const mat = new THREE.Group(); mat.position.set(-2.15, 0, 0.1); scene.add(mat);
  add(new THREE.ConeGeometry(0.42, 0.42, 24), '#d9bd8b', [-0.15, 0.21, -0.55], mat); add(new THREE.ConeGeometry(0.36, 0.34, 24), '#9aa0a5', [0.5, 0.17, -0.62], mat);
  for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 8).rotateZ(Math.PI / 2), '#c4521f', [0.1, 0.05 + Math.floor(i / 3) * 0.06, 0.28 + (i % 3) * 0.07], mat);
  for (let i = 0; i < 6; i++) add(B(0.3, 0.1, 0.2), '#f2efe4', [-0.25 + (i % 2) * 0.33, 0.05 + Math.floor(i / 2) * 0.1, -0.02], mat);
  const truck = makeTruck(PAL.g); truck.scale.setScalar(1.9); scene.add(truck);
  // 鉄筋のかご（箱の形に組んだ物）
  const pts = boxPoints(BW * S - 0.08, BH * S - 0.08, BT * S - 0.04, 0.09), segs = []; for (const c of [pts.outer, pts.inner]) c.forEach(([x0, y0], i) => { const [x1, y1] = c[(i + 1) % c.length]; for (const z of [-0.4, -0.13, 0.13, 0.4]) segs.push([[x0, y0, z], [x1, y1, z]]); segs.push([[x0, y0, -0.4], [x0, y0, 0.4]]); });
  const steel = noOutline(new THREE.MeshBasicMaterial({ color: '#c4521f' })), cages = [0, 1, 2].map(() => { const m = new THREE.InstancedMesh(B(1, 1, 1), steel, segs.length); m.frustumCulled = false; segs.forEach((s, i) => stroke(m, i, s, 1, 0.022)); scene.add(m); return m; });
  // ---------- 止まった時の赤い灯、人 ----------
  add(B(0.06, 0.7, 0.06), '#3b4048', [1.05, 0.35, 0.75]); const lampMat = noOutline(new THREE.MeshBasicMaterial({ color: '#5b626c' })), lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), lampMat); lamp.position.set(1.05, 0.78, 0.75); scene.add(lamp);
  const you = person({ coat: PAL.o, pants: '#2b3040', helmet: '#ffffff' }), hand = person({ coat: '#5c7fa3', pants: '#3d4654', helmet: PAL.y }), hand2 = person({ coat: '#5c7fa3', pants: '#3d4654', helmet: PAL.y });
  const PLACE = [[you, -1.35, 2.0, 2.6], [hand, 1.5, 1.9, -2.5], [hand2, -1.05, 0.55, 1.2]], ty = label('あなた', true), th = label('工場の人');
  for (const [p, x, z, ry] of PLACE) { p.g.position.set(x, 0, z); p.g.rotation.y = ry; p.g.scale.setScalar(1.35); scene.add(p.g); } for (const [s, i] of [[ty, 0], [th, 1]]) { s.scale.multiplyScalar(1.25); s.position.set(PLACE[i][1], 1.18, PLACE[i][2]); scene.add(s); }
  const baton = createBaton(); scene.add(baton.group);

  const lerp = THREE.MathUtils.lerp;
  function update(t, a, s) {
    const r = last(a), j = r ? judge(r.plan) : null, tr = r ? Math.min(t, endOf(r)) - r.t : -1, stopT = r && j.why ? j.day * DAY + 0.35 : Infinity;   // 止まる日は、少しだけ動いて止まる
    const day = tr < 0 ? -1 : Math.min(5, Math.floor(tr / DAY)), u0 = tr < 0 ? 0 : clamp01((tr - day * DAY) / DAY), halted = tr >= stopT, c = day < 0 || halted ? null : r.plan[day], u1 = u0;
    const doneDays = r ? r.plan.slice(0, tr >= 6 * DAY ? 6 : Math.max(0, day)) : [], did = (k) => doneDays.includes(k), prog = (k) => (did(k) ? 1 : c === k ? u1 : 0);
    // 日ごとに、夜が一度くる
    const nightK = tr < 0 || halted || tr >= 6 * DAY ? 0 : smooth(0.8, 0.94, u0) * (1 - smooth(0.98, 1, u0)) + (day > 0 ? 1 - smooth(0, 0.1, u0) : 0), dark = Math.min(1, nightK);
    amb.intensity = lerp(1.25, 0.75, dark); sun.intensity = lerp(2.0, 0.5, dark); glass.color.set('#a9d5ee').lerp(NIGHT, dark); scene.background.copy(SKY).lerp(NIGHT, dark * 0.5);
    // ---------- 材料と鉄筋 ----------
    const m = prog('mat'), pop = (k) => (k <= 0 ? 1e-3 : 1 + 0.16 * Math.sin(k * Math.PI)) * clamp01(k * 3 + 1e-3); mat.visible = m > 0.45; mat.scale.setScalar(pop(clamp01((m - 0.45) / 0.25)));
    truck.visible = c === 'mat'; truck.position.set(m < 0.6 ? lerp(-8, -2.2, 1 - (1 - clamp01(m / 0.4)) ** 3) : lerp(-2.2, -9, clamp01((m - 0.62) / 0.36) ** 2), 0.012 * Math.abs(Math.sin(t * 22)), 0.95);
    const b = prog('bar'), pours = r ? r.plan.map((k, i) => (k === 'long' || k === 'short' ? i : -1)).filter((i) => i >= 0) : [];
    cages.forEach((g, i) => { const used = pours[i] !== undefined && (doneDays.length > pours[i] || (day === pours[i] && !halted)), up = clamp01(b * 3.4 - i * 1.1), into = used && doneDays.length <= pours[i] ? smooth(0.02, 0.2, u1) : 0; g.visible = up > 0 && !(used && doneDays.length > pours[i]) && into < 1; g.scale.set(1, Math.max(1e-3, up), 1); const x0 = 2.2, y0 = 0.02 + (i === 0 ? 0 : i === 1 ? 0.78 : 0), z0 = i === 2 ? -0.75 : 0.3; g.position.set(lerp(x0, 0, into), lerp(y0, 0.16, into) + 1.2 * Math.sin(into * Math.PI), lerp(z0, 0, into)); });
    // ---------- 型：かごを入れて閉じる → 流す → 開いて、クレーンで運ぶ ----------
    const pour = c === 'long' || c === 'short' || c === 'other', close = pour ? smooth(0.18, 0.28, u1) * (1 - smooth(0.56, 0.66, u1)) : 0, len = c === 'short' ? SHORT : LEN;
    side.forEach((g, i) => { g.position.x = (i ? 1 : -1) * (W / 2 + 0.05 + 0.24 * (1 - close)); }); front.position.z = len / 2 + 0.05 + 0.3 * (1 - close); front.rotation.x = 1.25 * (1 - close);
    const fl = pour ? smooth(0.26, 0.32, u1) * (1 - smooth(0.5, 0.56, u1)) : 0; hopper.position.set(0, 1.35 + 1.2 * (1 - (pour ? smooth(0.18, 0.28, u1) * (1 - smooth(0.54, 0.64, u1)) : 0)), 0); flow.visible = fl > 0.01; flow.scale.set(fl, 0.5, fl); flow.position.set(0, 1.12, 0);
    let hx = 0, hz = 0, hy = 2.2, lifting = false;
    const carry = (mesh, k, x, z, y1, live) => { const up = smooth(0, 0.35, k), go = smooth(0.25, 0.8, k), dn = smooth(0.75, 1, k); mesh.position.set(lerp(0, x, go), 0.14 + 1.05 * up * (1 - dn) + y1 * dn, lerp(0, z, go)); if (live && k > 0 && k < 1) { lifting = true; hx = mesh.position.x; hz = mesh.position.z; hy = mesh.position.y + H; } };
    boxes.forEach((g, i) => { const d = pours[i], fin = d !== undefined && doneDays.length > d, live = day === d && pour && !fin; g.visible = fin || (live && u1 > 0.5); const short = d !== undefined && r.plan[d] === 'short'; g.scale.set(S, S, short ? SHORT : LEN); carry(g, fin ? 1 : clamp01((u1 - 0.66) / 0.32), SLOT[i][0], SLOT[i][1], 0.16, live); });
    const gd = did('other'), gl = c === 'other'; gutter.visible = gd || (gl && u1 > 0.5); if (gutter.visible) carry(gutter, gd ? 1 : clamp01((u1 - 0.66) / 0.32), 3.3, -1.7, -0.14, gl);
    crane.position.z = lifting ? hz : 0; troll.position.x = wire.position.x = lifting ? hx : 0; const wl = 3.5 - hy; wire.scale.y = wl; wire.position.y = 3.5 - wl / 2;
    // ---------- 灯と人 ----------
    const bad = halted && t < endOf(r) + 60, joy = t - okAt(a) >= 0 && t - okAt(a) < 2.2 ? Math.abs(Math.sin((t - okAt(a)) * 5.4)) * (1 - (t - okAt(a)) / 2.2) : 0;
    lampMat.color.set(bad ? (Math.sin(AMB.value * 9) > -0.2 ? '#ff3b20' : '#7a2418') : tr >= 0 ? '#3fbf5a' : '#5b626c');
    PLACE.forEach(([p, x, z], i) => { const work = tr >= 0 && !halted && t < endOf(r) && i; p.g.position.y = 0.16 * joy; p.head.rotation.z = bad ? 0.3 * (i % 2 ? -1 : 1) : 0; p.head.rotation.x = 0.03 * Math.sin(AMB.value * 1.4 + i * 2); const tel = !i && a.call !== null && t - a.call > 1 && t - a.call < RING + TALK ? 1 : 0; p.armR.rotation.set(-2.6 * joy - 2.45 * tel - (work ? 1.1 + 0.5 * Math.sin(t * 9 + i) : 0), 0, 0.16); p.armL.rotation.set(-2.6 * joy - (work ? 1.1 - 0.5 * Math.sin(t * 9 + i) : 0), 0, -0.16); });
    baton.update(s, 1);
  }
  return { scene, update };
}

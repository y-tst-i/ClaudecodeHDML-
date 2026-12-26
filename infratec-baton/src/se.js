import * as THREE from 'three';
import { AMB, toon, noOutline } from './toon.js';
import { smooth, clamp01, CROSS, RX0, RX1, RFLOOR, AZ0, AZ1, PAL } from './town.js';
import { designSheet } from './sheet.js';
import { boxPoints, boxGeo, makeTruck, stroke } from './box.js';

// 1つ目の仕事「技術営業」：雨上がりの朝、建設コンサルタントと町の役所に、直し方を提案する。
// 絵は「場面が始まってからの時間 t」と「いつ、どのカードを選んだか a」だけで決まる。
//   a = { pick: [{ i: 選んだ製品, t: 時刻 }], ok: [伝わった時刻 ×0〜3], miss: [{ q: 何問目, t: 時刻 }], put: { pull: 製品を設計図へ動かした量 0〜1, done: はまった時刻 | null } }

const OFFICE = '町の役所の人', CONSUL = '建設コンサルタント';
// この場所に合う製品を選ぶ
export const GOODS = [
  { name: '擁壁', kana: 'ようへき', use: '土がくずれないように、おさえる壁', re: '「土は止まるけれど、\n上を車が通れないね。」', sub: '擁壁は、坂やがけの土をおさえる製品。' },
  { name: 'ボックスカルバート', kana: '', use: '道の下で水を通す、箱の形の製品', ok: 1, re: '「水を通して、\n上は車が通れる。\nここに合うね。」', sub: '水の通り道と、道の土台を、1つで受け持つ。' },
  { name: '側溝', kana: 'そっこう', use: '道のはしで、雨水を集めるみぞ', re: '「川の水を通すには、\n小さすぎるかな。」', sub: '側溝は、道に降った雨を集めて流す製品。' },
];
// カードの | は、折り返してよい所
export const QS = [
  { who: OFFICE, title: '「早く、直せる？」', sub: '毎日使う道だから、長くは止められない。',
    cards: [
      { t: 'プレキャストなので、|工期の短縮が可能です。', re: '「プレ…キャスト？」', sub: 'はじめて聞く言葉では、伝わらなかった。' },
      { t: '工場で完成させて、|現場では置くだけ。|だから、|早く直せます。', ok: 1, re: '「それなら、\n早く通れるね。」', sub: '工場で前もってつくる製品を、プレキャストという。' },
    ] },
  { who: CONSUL, title: '「丈夫だと、\nどうして言える？」', sub: '工事の設計図に入れるには、理由がいる。',
    cards: [
      { t: '重いトラックが通っても|こわれないか、|設計が計算して、|確かめてあります。', ok: 1, re: '「これなら、\n設計図に入れられる。」', sub: '技術営業のうしろで、設計も走っている。' },
      { t: 'うちの製品は丈夫です。信じてください。', re: '「信じたいけれど、\n理由が知りたい。」', sub: '気持ちだけでは、決められない。' },
    ] },
  { who: OFFICE, title: '「困る所は、ない？」', sub: '良い話ばかりだと、少し心配になる。',
    cards: [
      { t: 'ありません。良いことばかりです。', re: '「本当に？」', sub: 'かえって、心配にさせてしまった。' },
      { t: '重くて大きいので、|運ぶ道とクレーンの場所を、|先に決めておきます。', ok: 1, re: '「先に言ってくれて、\n助かるよ。」', sub: '大変な所を伝えて、準備までするのが提案。' },
    ] },
];
const P0 = 4.6, REACT = 4.2, SHEET = 4.4, THIN = 6.0;
const fitAt = (a) => a.pick.find((p) => GOODS[p.i].ok)?.t ?? Infinity;   // 合う製品を選べた時刻
export const choosing = (t, a) => t >= P0 && fitAt(a) === Infinity;
export const qStart = (a, i) => (i === 0 ? fitAt(a) : a.ok[i - 1]) + REACT;
const endAt = (a) => (a.ok.length === 3 ? a.ok[2] + REACT : Infinity);
const thinAt = (a) => (a.put.done === null ? Infinity : a.put.done + SHEET);   // 「重さは大丈夫？」と聞かれる時刻
export const putting = (t, a) => a.put.done === null && t >= endAt(a) + 0.9;
export const batonAt = (a) => thinAt(a) + THIN;

// 止まる所：文が変わる手前で、次のタップを待つ
export const stops = (a) => [P0, ...[fitAt(a), ...a.ok].filter((t) => t < Infinity).map((t) => t + REACT), ...(a.put.done === null ? [] : [thinAt(a), batonAt(a)])];
// いま出す文字とカード
export function view(t, a) {
  const n = a.ok.length;
  if (t < 0.6) return { key: '-' };
  if (t < P0) return { key: 'i', title: '朝、雨が上がった。', sub: '町の役所の人と、建設コンサルタントが待っている。' };
  if (fitAt(a) === Infinity) {
    const p = a.pick.at(-1), g = p && GOODS[p.i];
    return g ? { key: 'ngp' + p.i, who: CONSUL, title: g.re, sub: g.sub, goods: 1, bad: 1 } : { key: 'p', who: CONSUL, title: '「ここに合う製品は、\nどれだろう？」', sub: '下に川の水を通して、上を車が通る所。', goods: 1 };
  }
  if (t < qStart(a, 0)) { const g = GOODS[1]; return { key: 'okp', who: CONSUL, title: g.re, sub: g.sub, good: 1 }; }
  const e = t - endAt(a), th = t - thinAt(a);
  if (th >= THIN) return { key: 'e3', title: 'そこに置ける箱を、\nずっと前から\n考えていた人がいる。', sub: '次のバトンは、開発へ。', take: th > THIN + 0.8 };
  if (th >= 0) return { key: 'e2', who: CONSUL, title: '「道のすぐ下に\n置く箱ですね。\n重さは大丈夫？」', sub: '上の土がうすいほど、車の重さがじかにかかる。' };
  if (e >= 0) return a.put.done === null ? { key: 'e0', title: '設計図の空いた所に、\n製品を入れる。', sub: '設計図に入ってはじめて、工事で使ってもらえる。', hint: e > 0.9 ? '製品を、上へ動かす' : '' } : { key: 'e1', title: '工事の設計図に、\n製品が入った。', sub: '技術営業が目指す、大事なゴール。' };
  const i = n < 3 && t >= qStart(a, n) ? n : n - 1, Q = QS[i];
  if (i < n) { const c = Q.cards.find((x) => x.ok); return { key: 'ok' + i, who: Q.who, title: c.re, sub: c.sub }; }
  const miss = a.miss.some((m) => m.q === i);
  const c = Q.cards.find((x) => !x.ok);
  return miss ? { key: 'ng' + i, who: Q.who, title: c.re, sub: c.sub, q: i, miss } : { key: 'q' + i, who: Q.who, title: Q.title, sub: Q.sub, q: i, miss };
}

// 町の状態：夜明け。水が引き、雨が上がる
export function state(t, a) {
  const e = t - thinAt(a), day = smooth(0.2, 3.6, t);
  return {
    night: 1, day, bird: day, flash: 0, rain: 0.45 * (1 - smooth(0, 2.4, t)), level: 0.7 * (1 - smooth(0.3, 4, t)), crack: 1, fall: 60,
    flood: 4.8 * (1 - smooth(0.2, 4.2, t)), stopCars: true, carBack: 2.4 * smooth(0, 2.4, t),
    pad: 0.05, baton: smooth(THIN - 0.2, THIN + 1.2, e), batonTint: 1,
  };
}

// カメラ：水路の正面から、箱の口が見える高さで。パソコンでは文字の分だけ右に寄せる
export function camParams(t, a, aspect) {
  const wide = aspect >= 0.8, tv = 0.5735, k = smooth(0, 2.2, t - thinAt(a));
  const dist = Math.max(3.9 / (tv * aspect), 7.8) * (1 - 0.1 * k), yaw = 0.1 + Math.sin(AMB.value * 0.13) * 0.05, w = dist * tv * aspect;
  return { yaw, pitch: 0.46 - 0.06 * k, dist, x: (wide ? 1.75 - w * 0.17 : 1.26) + 0.3 * k, y: wide ? 0.35 : aspect < 0.52 ? 0.2 : 0.7, z: 1.0 + 0.9 * k };   // 短い画面のスマホは、人を文の下まで下げる
}

// ---------- 立体 ----------
export function label(txt, dark) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const font = '700 44px "Noto Sans JP", sans-serif', w = 32 + txt.length * 44; c.width = w; c.height = 72;
  const draw = () => { g.fillStyle = dark ? '#000' : '#fff'; g.fillRect(0, 0, w, 72); g.fillStyle = dark ? '#fff' : '#000'; g.font = font; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(txt, w / 2, 38); tex.needsUpdate = true; };
  draw(); document.fonts?.load(font, txt).then(draw, () => {});
  const s = new THREE.Sprite(noOutline(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })));
  s.scale.set((w / 72) * 0.2, 0.2, 1); s.renderOrder = 20; return s;
}
export function person({ coat, pants, helmet, skin = '#f3cdae' }) {
  const g = new THREE.Group(), add = (geo, col, p, parent = g) => { const m = new THREE.Mesh(geo, toon({ color: col })); m.position.set(...p); m.castShadow = true; parent.add(m); return m; };
  for (const x of [-0.042, 0.042]) add(new THREE.CapsuleGeometry(0.036, 0.16, 4, 12), pants, [x, 0.115, 0]);
  add(new THREE.CylinderGeometry(0.068, 0.1, 0.24, 20), coat, [0, 0.34, 0]); add(new THREE.SphereGeometry(0.068, 20, 12), coat, [0, 0.46, 0]);
  const arm = (x) => { const a = new THREE.Group(); a.position.set(x, 0.45, 0); g.add(a); add(new THREE.CapsuleGeometry(0.028, 0.16, 4, 10), coat, [0, -0.09, 0], a); add(new THREE.SphereGeometry(0.03, 12, 8), skin, [0, -0.2, 0], a); return a; };
  const armL = arm(-0.095), armR = arm(0.095);
  const head = new THREE.Group(); head.position.y = 0.53; g.add(head);
  add(new THREE.SphereGeometry(0.088, 24, 16), skin, [0, 0.07, 0], head);
  if (helmet) { add(new THREE.SphereGeometry(0.1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), helmet, [0, 0.088, 0], head); add(new THREE.CylinderGeometry(0.112, 0.112, 0.016, 24), helmet, [0, 0.092, 0.014], head); }
  else add(new THREE.SphereGeometry(0.096, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#3a3230', [0, 0.082, -0.01], head);
  return { g, head, armL, armR };
}
export function createSe(scene) {
  const root = new THREE.Group(); scene.add(root);
  // ---------- 人（顔は描かない） ----------
  const office = person({ coat: '#3b4c6e', pants: '#2b3040' }), consul = person({ coat: '#c08a4a', pants: '#4a4640', helmet: '#ffffff' }), you = person({ coat: PAL.c, pants: '#2b3040', helmet: '#ffffff' });
  const BIG = 1.3, PLACE = [[office, 0.42, 0.45, 0.8], [consul, 0.0, 1.05, 1.2], [you, 0.98, 1.08, -1.7]];
  for (const [p, x, z, ry] of PLACE) { p.g.position.set(x, 0, z); p.g.rotation.y = ry; p.g.scale.setScalar(BIG); root.add(p.g); }
  const tags = { office: label('役所の人'), consul: label('コンサルタント'), you: label('あなた', true), q: label('？') };
  for (const s of Object.values(tags)) root.add(s);

  // ---------- 提案する製品（青い線の箱） ----------
  const W = RX1 - RX0, H = -RFLOOR, L = AZ1 - AZ0, T = 0.12, line = noOutline(new THREE.MeshBasicMaterial({ color: '#0a86c4', depthTest: false, transparent: true }));
  const box = new THREE.Group(); root.add(box);
  // 実物と同じ形：内側の四すみは斜め。3つの箱を、奥へつないである
  const segs = [], NU = 3, pts = boxPoints(W, H, T, 0.1), zs = Array.from({ length: NU + 1 }, (_, i) => L / 2 - (i * L) / NU);
  for (const c of [pts.outer, pts.inner]) c.forEach(([x0, a0], i) => { const [x1, a1] = c[(i + 1) % c.length]; for (const z of zs) segs.push([[x0, a0, z], [x1, a1, z]]); segs.push([[x0, a0, L / 2], [x0, a0, -L / 2]]); });
  const bar = new THREE.BoxGeometry(1, 1, 1), edges = new THREE.InstancedMesh(bar, line, segs.length); edges.frustumCulled = false; edges.renderOrder = 12; box.add(edges);
  const fillMat = noOutline(new THREE.MeshBasicMaterial({ color: '#7fd3f2', transparent: true, opacity: 0, depthTest: false }));
  const fill = new THREE.Mesh(boxGeo(W, H, T, 0.1, L), fillMat); fill.renderOrder = 11; box.add(fill);
  // 寸法線（図面）と、上を通る重いトラック（計算）
  const dims = [[[-W / 2, -0.14, L / 2], [W / 2, -0.14, L / 2]], [[-W / 2, -0.2, L / 2], [-W / 2, -0.08, L / 2]], [[W / 2, -0.2, L / 2], [W / 2, -0.08, L / 2]], [[W / 2 + 0.14, 0, L / 2], [W / 2 + 0.14, H, L / 2]], [[W / 2 + 0.08, 0, L / 2], [W / 2 + 0.2, 0, L / 2]], [[W / 2 + 0.08, H, L / 2], [W / 2 + 0.2, H, L / 2]]];
  const dimMat = noOutline(new THREE.MeshBasicMaterial({ color: '#26344a', depthTest: false, transparent: true })), dim = new THREE.InstancedMesh(bar, dimMat, dims.length); dim.frustumCulled = false; dim.renderOrder = 13; box.add(dim);
  const truck = makeTruck(PAL.r); box.add(truck);
  truck.traverse((m) => { if (m.isMesh) { m.material.transparent = true; m.renderOrder = 14; } });   // 青い箱の上に描く
  // 車の重さの矢印
  const push = new THREE.InstancedMesh(new THREE.ConeGeometry(0.075, 0.2, 18).rotateX(Math.PI), noOutline(new THREE.MeshBasicMaterial({ color: '#e2452c', depthTest: false, transparent: true })), 5); push.frustumCulled = false; push.renderOrder = 14; box.add(push);
  // 運ぶ道（点線）と、クレーンの場所
  const NR = 16, route = new THREE.InstancedMesh(bar, noOutline(new THREE.MeshBasicMaterial({ color: '#0a86c4' })), NR); route.frustumCulled = false; root.add(route);
  const CX = 4.1, crane = [[[CX, 0, 1], [CX, 1.5, 1]], [[CX + 0.5, 1.28, 1], [CROSS.x, 2.2, 1]], [[CROSS.x, 2.2, 1], [CROSS.x, 0, 1]], [[CX - 0.32, 0.04, 0.68], [CX + 0.32, 0.04, 0.68]], [[CX - 0.32, 0.04, 1.32], [CX + 0.32, 0.04, 1.32]], [[CX - 0.32, 0.04, 0.68], [CX - 0.32, 0.04, 1.32]], [[CX + 0.32, 0.04, 0.68], [CX + 0.32, 0.04, 1.32]]];
  const cr = new THREE.InstancedMesh(bar, line, crane.length); cr.frustumCulled = false; cr.renderOrder = 12; root.add(cr);

  // 合わない製品も、その場に青い線で出して見せる：擁壁（川岸の壁）と、側溝（道のはしのみぞ）
  const holo = (pts, len, turn, pos) => {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2); if (turn) geo.rotateY(Math.PI / 2);
    const e = new THREE.EdgesGeometry(geo, 20).attributes.position, S = Array.from({ length: e.count / 2 }, (_, i) => [[e.getX(i * 2), e.getY(i * 2), e.getZ(i * 2)], [e.getX(i * 2 + 1), e.getY(i * 2 + 1), e.getZ(i * 2 + 1)]]);
    const g = new THREE.Group(), f = new THREE.Mesh(geo, fillMat.clone()), l = new THREE.InstancedMesh(bar, line, S.length); f.renderOrder = 11; l.renderOrder = 12; l.frustumCulled = false; g.add(f, l); g.position.set(...pos); root.add(g);
    return (k) => { g.visible = k > 0; if (k <= 0) return; f.material.opacity = 0.34 * k; g.position.y = pos[1] + 0.35 * (1 - k); S.forEach((q, i) => stroke(l, i, q, clamp01(k * 1.6 - (i / S.length) * 0.6), 0.028)); l.instanceMatrix.needsUpdate = true; };
  };
  const wrong = { 0: holo([[0, 0], [0.62, 0], [0.62, 0.12], [0.14, 0.14], [0.1, 1.0], [0, 1.0]], L, 0, [RX0 + 0.02, RFLOOR + 0.04, CROSS.z]), 2: holo([[-0.2, 0], [0.2, 0], [0.2, 0.34], [0.12, 0.34], [0.1, 0.09], [-0.1, 0.09], [-0.12, 0.34], [-0.2, 0.34]], W + 0.5, 1, [CROSS.x, -0.3, AZ1 - 0.1]) };

  const sheet = designSheet(); scene.add(sheet.grp);

  const o = new THREE.Object3D();

  function update(on, t, a, cam) {
    root.visible = on; if (!on) { sheet.grp.visible = false; return; }
    const since = (i) => (a.ok[i] === undefined ? -1 : t - a.ok[i]), k0 = Math.max(-1, t - fitAt(a)), last = a.pick.at(-1), k1 = since(0), k2 = since(1), k3 = since(2), e = t - endAt(a), th = t - thinAt(a), v = view(t, a);
    // ---------- 人の動き ----------
    const come = smooth(0.4, 2.6, t);
    for (const [i, [p, x, z, ry]] of PLACE.entries()) {
      const who = [OFFICE, CONSUL, null][i], talk = who && v.who === who, miss = talk && v.key.startsWith('ng'), okT = i < 2 ? Math.max(i === 1 ? k0 : -1, ...a.ok.map((s, j) => (QS[j].who === who && t >= s ? t - s : -1))) : -1;
      p.g.position.set(x - (1 - come) * 1.8, 0.02 * Math.abs(Math.sin(t * 9 + i)) * (1 - come), z); p.g.rotation.y = ry;
      const lastMiss = Math.min(99, ...[...a.miss, ...a.pick].map((m) => t - m.t).filter((x) => x >= 0));
      p.head.rotation.z = miss ? 0.42 * smooth(0, 0.35, lastMiss) : 0;                                   // 首をかしげる
      p.head.rotation.x = okT >= 0 && okT < 1.4 ? 0.4 * Math.sin(okT * 11) ** 2 * (1 - okT / 1.4) : 0.03 * Math.sin(AMB.value * 1.3 + i * 2);   // うなずく
      const ex = i === 2 ? Math.max(0, ...[...a.ok, ...a.miss.map((m) => m.t), ...a.pick.map((m) => m.t)].map((s) => (t >= s ? smooth(0, 0.3, t - s) * (1 - smooth(2.2, 2.8, t - s)) : 0))) : talk && !miss && okT < 0 ? 0.5 + 0.2 * Math.sin(t * 3) : 0;
      p.armR.rotation.set(-1.5 * ex, 0, 0.16 + 0.1 * ex); p.armL.rotation.set(-0.5 * ex, 0, -0.16);
    }
    const tag = (s, vis, p, dy) => { s.visible = vis; if (vis) s.position.set(p.g.position.x, dy + 0.012 * Math.sin(t * 3), p.g.position.z); };
    tag(tags.office, v.who === OFFICE, office, 1.12); tag(tags.consul, v.who === CONSUL && e < 0, consul, 1.12); tag(tags.you, come > 0.9 && e < 0, you, 1.1);
    const m = v.key.startsWith('ng'), mp = v.who === OFFICE ? office : consul; tag(tags.q, m, mp, 1.36);

    // ---------- 製品：1問ごとに出来上がる ----------
    for (const [i, f] of Object.entries(wrong)) f(last?.i === +i && k0 < 0 ? smooth(0.1, 1.2, t - last.t) : 0);
    const p1 = k0 < 0 ? 0 : smooth(0.2, 2.2, k0), hop = k1 < 0 || k1 > 1.6 ? 0 : Math.abs(Math.sin(k1 * 3.93)) * 0.32 * (1 - k1 / 1.6), p2 = k2 < 0 ? 0 : smooth(0.2, 1.4, k2), p3 = k3 < 0 ? 0 : smooth(0.9, 2.6, k3);
    box.visible = p1 > 0;
    if (box.visible) {
      box.position.set(CROSS.x, THREE.MathUtils.lerp(0.62 + Math.sin(t * 1.5) * 0.04 + hop, RFLOOR, p3), CROSS.z);
      segs.forEach((s, i) => stroke(edges, i, s, clamp01(p1 * 1.8 - (i / segs.length) * 0.8), 0.028)); edges.instanceMatrix.needsUpdate = true;
      fillMat.opacity = 0.12 * p1 + 0.14 * smooth(0, 0.6, k1) + 0.2 * p2 + 0.14 * p3;   // 1問めは「置くだけ」：ぽんと置いて見せる
      const d = p2 * (1 - p3); dim.visible = d > 0.01; dimMat.opacity = d; dims.forEach((s, i) => stroke(dim, i, s, p2, 0.02)); dim.instanceMatrix.needsUpdate = true;
      // トラックが左から来て、箱のまん中で止まる（重さで、ほんの少し沈む）
      const again = th > 0.5, kt = again ? th - 0.5 : k2 - 0.5, tk = k2 < 0 ? 0 : 1 - (1 - clamp01(kt / 1.6)) ** 3, ts = again ? smooth(-0.1, 0.2, kt) * (1 - smooth(THIN - 1.2, THIN - 0.7, kt)) : smooth(0.4, 0.7, k2) * (1 - smooth(0.2, 0.7, k3));   // 最後にもう一度、埋めた箱の上を通る
      truck.visible = ts > 0.01; truck.scale.setScalar(Math.max(1e-3, ts * 1.25)); truck.position.set(-1.1 + 1.1 * tk, H + 0.01 - 0.012 * Math.sin(Math.min(kt + 0.5, 6) * 9) * Math.exp(-Math.max(0, kt - 1.1) * 2) * tk, 0.3);
      const w = again ? smooth(1.0, 1.7, kt) * (1 - smooth(THIN - 1.2, THIN - 0.7, kt)) : 0; push.visible = w > 0.01;
      if (push.visible) for (let i = 0; i < 5; i++) { o.quaternion.identity(); o.position.set((i - 2) * 0.24, H - 0.3 + 0.03 * Math.sin(t * 7 + i), L / 2 + 0.03); o.scale.setScalar(w); o.updateMatrix(); push.setMatrixAt(i, o.matrix); push.instanceMatrix.needsUpdate = true; }
    }
    const r = k3 < 0 ? 0 : clamp01(k3 / 1.2);
    route.visible = cr.visible = r > 0;
    if (r > 0) {
      for (let i = 0; i < NR; i++) { const x = -7.7 + i * 0.56, kk = clamp01(r * NR - i); o.position.set(x, 0.015, 0.99); o.quaternion.identity(); o.scale.set(0.34 * kk + 1e-4, 0.012, 0.1); o.updateMatrix(); route.setMatrixAt(i, o.matrix); }
      crane.forEach((s, i) => { const q = i === 2 ? [s[0], [CROSS.x, box.position.y + H, 1]] : s; stroke(cr, i, q, smooth(0.1, 0.9, k3 - i * 0.08), i < 3 ? 0.034 : 0.026); });
      route.instanceMatrix.needsUpdate = cr.instanceMatrix.needsUpdate = true;
    }

    // ---------- 工事の設計図 ----------
    sheet.place(e < 0 ? 0 : smooth(0, 0.7, e) * (1 - smooth(-0.5, 0, th)), smooth(0.5, 1.0, e), cam, a.put.done === null ? a.put.pull : 1);
  }
  return { update };
}

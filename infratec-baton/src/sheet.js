import * as THREE from 'three';
import { AMB, noOutline } from './toon.js';
import { PAL } from './town.js';

// 画面の手前に出す紙。下の紙（base）と、あとからのせる物（top）の2枚で1組
export const PUT = 0.36;   // はめる物を動かす長さ（紙の幅を1として）
export const paperPx = (w, h) => (w / h >= 0.8 ? Math.min(w * 0.5, h * 0.98) : w * 0.88);
const W = 1200, H = 860, FONT = '"Noto Sans JP", sans-serif';
function sheet(title, drawBase, drawTop, chars) {
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const base = mk(), top = mk(), g = base.getContext('2d'), p = top.getContext('2d');
  const tb = new THREE.CanvasTexture(base), tp = new THREE.CanvasTexture(top); tb.colorSpace = tp.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    g.fillStyle = '#fdfcf7'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#d7e4ee'; g.lineWidth = 2; for (let x = 40; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 30; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = '#26344a'; g.lineWidth = 6; g.strokeRect(24, 24, W - 48, H - 48);
    g.fillStyle = '#26344a'; g.font = `900 52px ${FONT}`; g.textBaseline = 'middle'; g.fillText(title, 72, 96);
    p.clearRect(0, 0, W, H); drawBase(g); drawTop(p); tb.needsUpdate = tp.needsUpdate = true;
  };
  draw(); document.fonts?.load(`900 52px ${FONT}`, title + chars).then(draw, () => {});
  const mat = (map) => noOutline(new THREE.MeshBasicMaterial({ map, transparent: true }));
  const grp = new THREE.Group(), geo = new THREE.PlaneGeometry(1, H / W); grp.visible = false;
  const sh = new THREE.Mesh(geo, noOutline(new THREE.MeshBasicMaterial({ color: '#0a1428', transparent: true, opacity: 0.25, depthWrite: false }))); sh.position.set(0.02, -0.025, -0.01); sh.renderOrder = 30;
  const b = new THREE.Mesh(geo, mat(tb)); b.renderOrder = 31; const q = new THREE.Mesh(geo, mat(tp)); q.renderOrder = 32;
  grp.add(sh, b, q);
  const F = new THREE.Vector3();
  // show 0〜1：紙が下から出てくる、k 0〜1：上の物がのる
  // put を渡すと、上の物は下の外から指で動かして、はめる（0〜1）
  function place(show, k, cam, put) {
    grp.visible = show > 0.001; if (!grp.visible) return;
    const D = 4, vh = 2 * D * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), vw = vh * cam.aspect, wide = cam.aspect >= 0.8, w = wide ? Math.min(vw * 0.5, vh * 0.98) : vw * 0.88;
    F.set(wide ? vw * 0.19 : 0, (wide ? -0.02 : -0.1) * vh - (1 - show) * vh * 0.9, -D).applyQuaternion(cam.quaternion);
    grp.position.copy(cam.position).add(F); grp.quaternion.copy(cam.quaternion); grp.rotateZ(-0.03 * show); grp.scale.setScalar(w);
    q.material.opacity = k; q.position.set(0, put === undefined ? 0.35 * (1 - k) : -PUT * (1 - put) + (put > 0 ? 0 : 0.014 * Math.max(0, Math.sin(AMB.value * 4))), 0.01);
  }
  return { grp, place };
}

// 工事の設計図：製品の所だけ、あとから入る
export const designSheet = () => sheet('工事の設計図', (g) => {
    // 土と道路の断面、まん中に水路
    g.fillStyle = '#e9e0cc'; g.fillRect(72, 330, 260, 420); g.fillRect(868, 330, 260, 420); g.fillRect(332, 690, 536, 60);
    g.lineWidth = 5; g.beginPath(); g.moveTo(72, 330); g.lineTo(332, 330); g.lineTo(332, 690); g.lineTo(868, 690); g.lineTo(868, 330); g.lineTo(1128, 330); g.stroke();
    g.fillStyle = '#97a0aa'; g.fillRect(72, 300, 260, 28); g.fillRect(868, 300, 260, 28);
    g.lineWidth = 3; for (let i = 0; i < 9; i++) for (const x0 of [72, 868]) { const y = 380 + i * 40; g.beginPath(); g.moveTo(x0 + 20 + (i % 2) * 40, y + 24); g.lineTo(x0 + 60 + (i % 2) * 40, y - 8); g.moveTo(x0 + 140 + (i % 2) * 40, y + 24); g.lineTo(x0 + 180 + (i % 2) * 40, y - 8); g.stroke(); }
    // 寸法線
    g.lineWidth = 4; g.beginPath(); g.moveTo(332, 800); g.lineTo(868, 800); g.moveTo(332, 780); g.lineTo(332, 820); g.moveTo(868, 780); g.lineTo(868, 820); g.stroke();
}, (p) => {
    // 製品：箱の形と、その上の道路
    p.fillStyle = '#97a0aa'; p.fillRect(332, 300, 536, 28);
    p.fillStyle = PAL.c; p.fillRect(338, 332, 524, 352);
    const inner = () => { p.beginPath(); [[438, 392], [762, 392], [802, 432], [802, 584], [762, 624], [438, 624], [398, 584], [398, 432]].forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](...q)); p.closePath(); };
    p.save(); inner(); p.clip(); p.clearRect(398, 392, 404, 232); p.fillStyle = '#cfeaf6'; p.fillRect(398, 540, 404, 84); p.restore();
    p.strokeStyle = '#0b5f86'; p.lineWidth = 8; p.strokeRect(338, 332, 524, 352); inner(); p.stroke();
}, '');

// 注文書：聞いた困りごとが、そのまま条件になる。判は、あとから押す
const ROWS = [['品名', 'ボックスカルバート'], ['数', '3本'], ['入れ方', '手前に降ろして、奥へすべらせる'], ['運ぶ時間', '通学の時間をさける']];
export const orderSheet = () => sheet('注文書', (g) => {
  ROWS.forEach(([a, b], i) => {
    const y = 252 + i * 128;
    g.fillStyle = '#26344a'; g.font = `700 36px ${FONT}`; g.fillText(a, 88, y); g.font = `900 44px ${FONT}`; g.fillText(b, 296, y);
    g.strokeStyle = '#26344a'; g.lineWidth = 3; g.beginPath(); g.moveTo(72, y + 60); g.lineTo(W - 72, y + 60); g.stroke();
  });
}, (p) => {
  p.save(); p.translate(980, 240); p.rotate(-0.12); p.strokeStyle = p.fillStyle = '#d8321e'; p.lineWidth = 12; p.beginPath(); p.arc(0, 0, 104, 0, Math.PI * 2); p.stroke();
  p.font = `900 68px ${FONT}`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText('決定', 0, 6); p.restore();
}, ROWS.flat().join('') + '決定');

// 製品の図面：断面と、3本の並び。最後の1本だけ、つなぎ目の分（5mm×2）短い
export const productSheet = () => sheet('製品の図面', (g) => {
  g.strokeStyle = '#26344a'; g.fillStyle = '#d4d1c8'; g.lineWidth = 6; g.fillRect(96, 208, 368, 256); g.strokeRect(96, 208, 368, 256);
  g.beginPath(); [[176, 248], [384, 248], [424, 288], [424, 384], [384, 424], [176, 424], [136, 384], [136, 288]].forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); g.closePath(); g.fillStyle = '#fdfcf7'; g.fill(); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(96, 504); g.lineTo(464, 504); g.moveTo(96, 488); g.lineTo(96, 520); g.moveTo(464, 488); g.lineTo(464, 520); g.stroke();
  g.textAlign = 'center'; [['2,000', 96, 320], ['2,000', 432, 320], ['1,990', 768, 272]].forEach(([n, x, w], i) => {
    g.fillStyle = '#d4d1c8'; g.lineWidth = 6; g.fillRect(x, 576, w, 128); g.strokeRect(x, 576, w, 128);
    g.fillStyle = i === 2 ? '#d8321e' : '#26344a'; g.font = `900 52px ${FONT}`; g.fillText(n, x + w / 2, 644);
  });
  g.fillStyle = '#26344a'; g.font = `700 32px ${FONT}`; g.fillText('つなぎ目 5', 424, 756); g.fillText('つなぎ目 5', 760, 756); g.textAlign = 'left';
}, (p) => {
  p.save(); p.translate(936, 312); p.rotate(-0.12); p.strokeStyle = p.fillStyle = '#d8321e'; p.lineWidth = 12; p.beginPath(); p.arc(0, 0, 104, 0, Math.PI * 2); p.stroke();
  p.font = `900 68px ${FONT}`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText('確認', 0, 6); p.restore();
}, '2,0193 つなぎ目 5 確認');

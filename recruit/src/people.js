import { PAL } from './world.js';

// 社員の「紙人形」の絵。人物を描いて、まわりに白い紙のふち＋インクの切り口をつける（ステッカーのように切り抜いた紙）。
// 表は人物、裏は紙だけ。絵を画像に差し替えるときは drawPerson の中身だけ変えればいい（大きさ W×H、足元が下の中央）。
export const FIG_W = 320, FIG_H = 640;
const SKIN = '#F1CDAE', CHEEK = 'rgba(255,72,27,0.28)';

export function figureCanvases(kind) {
  const P = canvas(), x = P.getContext('2d');
  x.lineJoin = x.lineCap = 'round';
  drawPerson(x, kind);
  return { front: cutOut(P, true), back: cutOut(P, false) };
}

function canvas() { const c = document.createElement('canvas'); c.width = FIG_W; c.height = FIG_H; return c; }

// 紙のふち：人物の形をずらして何度も押し、外側からインク → 紙の順に重ねる（形を太らせる）
function cutOut(P, front) {
  const S = canvas(), s = S.getContext('2d');
  const sil = (color) => { const c = canvas(), g = c.getContext('2d'); g.drawImage(P, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, FIG_W, FIG_H); return c; };
  const ink = sil(PAL.ink), paper = sil(PAL.paper);
  const stamp = (img, r) => { for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; s.drawImage(img, Math.cos(a) * r, Math.sin(a) * r); } };
  stamp(ink, 17); stamp(paper, 13); s.drawImage(paper, 0, 0);
  if (front) s.drawImage(P, 0, 0);
  return S;
}

// 形を描く小さな道具：塗ってからインクの線で縁取る
function shape(x, fill, path, line = 5) {
  x.beginPath(); path(); x.closePath();
  if (fill) { x.fillStyle = fill; x.fill(); }
  x.strokeStyle = PAL.ink; x.lineWidth = line; x.stroke();
}
const ellipse = (x, cx, cy, rx, ry) => () => x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);

function face(x, cx, cy, { glasses = false } = {}) {
  // 頬・目・口
  x.fillStyle = CHEEK;
  for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 38, cy + 22, 13, 8, 0, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = PAL.ink;
  for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 24, cy + 4, 6, 8, 0, 0, Math.PI * 2); x.fill(); }
  x.strokeStyle = PAL.ink; x.lineWidth = 4;
  x.beginPath(); x.arc(cx, cy + 20, 11, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
  if (glasses) {
    x.lineWidth = 4;
    for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * 24, cy + 4, 17, 0, Math.PI * 2); x.stroke(); }
    x.beginPath(); x.moveTo(cx - 7, cy + 2); x.quadraticCurveTo(cx, cy - 3, cx + 7, cy + 2); x.stroke();
  }
}

function legs(x, cx, top, bottom, color) {
  for (const s of [-1, 1]) shape(x, color, () => { x.rect(cx + s * 22 - 15, top, 30, bottom - top); });
  for (const s of [-1, 1]) shape(x, PAL.ink, ellipse(x, cx + s * 24, bottom + 4, 24, 12), 3);
}

function drawPerson(x, kind) {
  const cx = FIG_W / 2, hy = 150, hr = 74;
  if (kind === 0) {
    // 佐伯 ひなた（エンジニア）：ボブ、丸めがね、パーカー、ノートパソコン
    legs(x, cx, 470, 590, PAL.roofInk);
    shape(x, SKIN, () => { x.rect(cx - 18, 200, 36, 80); }, 4);
    shape(x, PAL.roofInk, () => { x.moveTo(cx - 74, 480); x.lineTo(cx - 64, 270); x.quadraticCurveTo(cx, 240, cx + 64, 270); x.lineTo(cx + 74, 480); });
    shape(x, PAL.paper, () => { x.moveTo(cx - 26, 262); x.lineTo(cx, 300); x.lineTo(cx + 26, 262); });
    x.strokeStyle = PAL.orange; x.lineWidth = 5; x.beginPath(); x.moveTo(cx - 20, 266); x.lineTo(cx, 360); x.lineTo(cx + 20, 266); x.stroke();
    shape(x, PAL.orange, () => { x.rect(cx - 13, 356, 26, 32); }, 3);
    // 腕とパソコン
    shape(x, PAL.kraftDark, () => { x.moveTo(cx - 92, 410); x.lineTo(cx + 92, 410); x.lineTo(cx + 80, 470); x.lineTo(cx - 80, 470); });
    shape(x, PAL.paper, () => { x.rect(cx - 66, 420, 132, 38); }, 3);
    for (const s of [-1, 1]) shape(x, SKIN, ellipse(x, cx + s * 78, 420, 18, 16), 4);
    shape(x, SKIN, ellipse(x, cx, hy, hr, hr * 0.96));
    shape(x, PAL.ink, () => { x.moveTo(cx - hr - 8, hy + 52); x.quadraticCurveTo(cx - hr - 16, hy - 70, cx, hy - hr - 10); x.quadraticCurveTo(cx + hr + 16, hy - 70, cx + hr + 8, hy + 52); x.lineTo(cx + hr - 14, hy + 52); x.quadraticCurveTo(cx + hr - 8, hy - 8, cx + 30, hy - 22); x.quadraticCurveTo(cx - 10, hy - 34, cx - hr + 16, hy - 6); x.quadraticCurveTo(cx - hr + 4, hy + 20, cx - hr + 14, hy + 52); });
    face(x, cx, hy + 6, { glasses: true });
  } else if (kind === 1) {
    // 森 大地（営業・企画）：短髪、ジャケット、ネクタイ、書類カバン
    legs(x, cx, 470, 590, PAL.ink);
    shape(x, SKIN, () => { x.rect(cx - 18, 200, 36, 80); }, 4);
    shape(x, PAL.kraftDark, () => { x.moveTo(cx - 80, 486); x.lineTo(cx - 72, 272); x.quadraticCurveTo(cx, 246, cx + 72, 272); x.lineTo(cx + 80, 486); });
    shape(x, PAL.paper, () => { x.moveTo(cx - 30, 262); x.lineTo(cx, 380); x.lineTo(cx + 30, 262); });
    shape(x, PAL.roofInk, () => { x.moveTo(cx - 9, 272); x.lineTo(cx + 9, 272); x.lineTo(cx + 12, 350); x.lineTo(cx, 366); x.lineTo(cx - 12, 350); }, 3);
    x.strokeStyle = PAL.ink; x.lineWidth = 4; x.beginPath(); x.moveTo(cx - 30, 262); x.lineTo(cx - 6, 400); x.moveTo(cx + 30, 262); x.lineTo(cx + 6, 400); x.stroke();
    shape(x, PAL.kraftDark, () => { x.moveTo(cx + 74, 290); x.lineTo(cx + 96, 420); x.lineTo(cx + 72, 424); x.lineTo(cx + 60, 320); });
    shape(x, PAL.roofInk, () => { x.rect(cx + 62, 430, 76, 58); });
    x.strokeStyle = PAL.ink; x.lineWidth = 5; x.beginPath(); x.moveTo(cx + 86, 430); x.quadraticCurveTo(cx + 100, 410, cx + 114, 430); x.stroke();
    shape(x, SKIN, ellipse(x, cx + 86, 424, 16, 15), 4);
    shape(x, SKIN, ellipse(x, cx, hy, hr, hr * 0.98));
    shape(x, SKIN, ellipse(x, cx - hr + 2, hy + 12, 13, 18), 4);
    shape(x, PAL.ink, () => { x.moveTo(cx - hr + 4, hy + 6); x.quadraticCurveTo(cx - hr - 6, hy - hr + 4, cx - 10, hy - hr - 6); x.quadraticCurveTo(cx + hr, hy - hr - 4, cx + hr + 2, hy - 2); x.quadraticCurveTo(cx + 30, hy - 40, cx - 26, hy - 30); x.quadraticCurveTo(cx - 52, hy - 22, cx - hr + 4, hy + 6); });
    face(x, cx + 4, hy + 8);
  } else {
    // 高橋 りん（運用・保守）：おだんご、ヘッドセット、作業ベスト、懐中電灯
    legs(x, cx, 470, 590, PAL.kraftDark);
    shape(x, SKIN, () => { x.rect(cx - 18, 200, 36, 80); }, 4);
    shape(x, PAL.paper, () => { x.moveTo(cx - 72, 480); x.lineTo(cx - 64, 270); x.quadraticCurveTo(cx, 246, cx + 64, 270); x.lineTo(cx + 72, 480); });
    shape(x, PAL.roofInk, () => { x.moveTo(cx - 70, 470); x.lineTo(cx - 62, 276); x.lineTo(cx - 24, 262); x.lineTo(cx - 20, 470); });
    shape(x, PAL.roofInk, () => { x.moveTo(cx + 70, 470); x.lineTo(cx + 62, 276); x.lineTo(cx + 24, 262); x.lineTo(cx + 20, 470); });
    for (const yy of [370, 410]) { x.fillStyle = PAL.glow; x.fillRect(cx - 66, yy, 44, 12); x.fillRect(cx + 22, yy, 44, 12); }
    shape(x, PAL.kraft, () => { x.moveTo(cx - 70, 300); x.lineTo(cx - 100, 400); x.lineTo(cx - 80, 408); x.lineTo(cx - 56, 330); });
    shape(x, PAL.roofInk, () => { x.moveTo(cx - 104, 394); x.lineTo(cx - 74, 386); x.lineTo(cx - 70, 444); x.lineTo(cx - 92, 448); });
    shape(x, PAL.glow, ellipse(x, cx - 84, 452, 14, 7), 3);
    shape(x, SKIN, ellipse(x, cx - 84, 396, 15, 14), 4);
    shape(x, PAL.ink, ellipse(x, cx + 48, hy - hr + 6, 34, 32));
    shape(x, SKIN, ellipse(x, cx, hy, hr, hr * 0.97));
    shape(x, PAL.ink, () => { x.moveTo(cx - hr, hy + 14); x.quadraticCurveTo(cx - hr - 4, hy - hr - 6, cx + 6, hy - hr - 4); x.quadraticCurveTo(cx + hr + 6, hy - hr + 6, cx + hr, hy + 10); x.quadraticCurveTo(cx + 40, hy - 36, cx, hy - 34); x.quadraticCurveTo(cx - 44, hy - 30, cx - hr, hy + 14); });
    x.strokeStyle = PAL.ink; x.lineWidth = 9; x.beginPath(); x.arc(cx, hy - 4, hr + 6, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
    shape(x, PAL.roofInk, ellipse(x, cx + hr + 2, hy + 6, 14, 22), 4);
    x.strokeStyle = PAL.ink; x.lineWidth = 5; x.beginPath(); x.moveTo(cx + hr + 2, hy + 24); x.quadraticCurveTo(cx + hr - 6, hy + 62, cx + 34, hy + 56); x.stroke();
    face(x, cx - 2, hy + 8);
  }
}

import { PAL, mulberry32 } from './world.js';

// はんこ：二重の丸の中に仕事の名前。朱肉のかすれ（ところどころ抜ける）を種から作るので毎回同じ
export function drawStamp(label, seed = 1, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), r = mulberry32(seed), m = size / 2;
  x.save(); x.translate(m, m); x.rotate(-0.14 + (r() - 0.5) * 0.08);
  x.strokeStyle = x.fillStyle = PAL.orange;
  x.lineWidth = size * 0.045; x.beginPath(); x.arc(0, 0, m * 0.86, 0, Math.PI * 2); x.stroke();
  x.lineWidth = size * 0.014; x.beginPath(); x.arc(0, 0, m * 0.7, 0, Math.PI * 2); x.stroke();
  x.font = `700 ${size * 0.2}px "Zen Maru Gothic", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(label, 0, size * 0.01);
  x.font = `700 ${size * 0.065}px "Zen Kaku Gothic New", sans-serif`;
  x.fillText('NOKISHITA', 0, -size * 0.22);
  x.fillText('体験済み', 0, size * 0.22);
  x.restore();
  // かすれ：小さな点と、ひとつ大きめの抜け
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { x.globalAlpha = 0.3 + r() * 0.7; x.beginPath(); x.arc(r() * size, r() * size, r() * size * 0.012, 0, Math.PI * 2); x.fill(); }
  const a = r() * Math.PI * 2; x.globalAlpha = 0.35;
  x.beginPath(); x.ellipse(m + Math.cos(a) * m * 0.5, m + Math.sin(a) * m * 0.5, m * 0.32, m * 0.12, a, 0, Math.PI * 2); x.fill();
  return c;
}

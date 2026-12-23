import { PAL, mulberry32 } from './world.js';
import { COMPANY, CLOSING, JOBS } from './content.js';

// あなたのカード（1080×1440）。上半分に街の1コマ、下半分に答えの言葉と「面接で話してみてほしいこと」。
// 端末の中だけで描く（どこにも送らない）。
export const JP = '"Zen Kaku Gothic New", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", YuGothic, Meiryo, sans-serif';
const EN = '"Zen Kaku Gothic New", system-ui, sans-serif';
const MARU = `"Zen Maru Gothic", ${JP}`;
// カードに使う書体を読み込み終えてから描く（読み込み前だと端末の書体で刷られてしまう）
export const cardFontsReady = () => Promise.all(['700 76px "Zen Maru Gothic"', '500 36px "Zen Kaku Gothic New"', '700 34px "Zen Kaku Gothic New"', '400 24px "Zen Kaku Gothic New"']
  .map((f) => document.fonts.load(f, 'あ明日'))).catch(() => {});

function wrap(ctx, text, maxW) {
  const lines = []; let cur = '';
  for (const ch of text) {
    if (ctx.measureText(cur + ch).width > maxW && cur) {
      // 句読点・閉じかっこは行頭に置かない
      if ('、。」）'.includes(ch)) { cur += ch; continue; }
      lines.push(cur); cur = ch;
    } else cur += ch;
  }
  if (cur) lines.push(cur);
  // 最後の行が2文字以下にならないよう、前の行から移す（「と。」だけの行を作らない）
  if (lines.length > 1 && [...lines[lines.length - 1]].length <= 2) {
    const prev = [...lines[lines.length - 2]], move = prev.splice(prev.length - 3, 3).join('');
    lines[lines.length - 2] = prev.join(''); lines[lines.length - 1] = move + lines[lines.length - 1];
  }
  return lines;
}

export function drawCard({ name, words, prompts, liked, stamps = [], snapshot }) {
  // 中身の量で高さが変わる（最低 1440＝3:4）。いったん高い紙に描いて、使った分だけ切り出す
  const W = 1080, P = 72;
  let H = 1900;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = PAL.paper; x.fillRect(0, 0, W, H);

  // 上：街の1コマ（真ん中を切り出す）
  const top = 540;   // 街の1コマ（1080×540）をそのまま置く
  x.fillStyle = PAL.orange; x.fillRect(0, 0, W, top);
  if (snapshot) {
    const sw = snapshot.width, sh = snapshot.height, k = Math.max(W / sw, top / sh);
    const cw = W / k, ch = top / k;
    x.drawImage(snapshot, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, top);
  }
  x.fillStyle = PAL.ink;
  x.fillRect(0, top, W, 4);
  x.font = `700 28px ${EN}`; x.textBaseline = 'top';
  x.fillText(COMPANY.en, P, P - 8);
  x.font = `700 26px ${JP}`;
  x.fillText('最終面接の前に', P, P + 32);

  // 名前
  let y = top + 64;
  x.font = `700 76px ${MARU}`;
  for (const line of CLOSING.title(name).split('\n')) { x.fillText(line, P, y); y += 96; }

  // 3つの言葉
  y += 32;
  const colW = (W - P * 2) / 3;
  words.forEach((w, i) => {
    const cx = P + i * colW;
    x.font = `700 24px ${EN}`; x.fillStyle = PAL.kraftDark; x.fillText(`0${i + 1}`, cx, y);
    x.font = `700 ${w.length > 3 ? 64 : 72}px ${MARU}`; x.fillStyle = PAL.ink; x.fillText(w, cx, y + 36);
  });
  y += 136;

  // 気になった仕事
  x.fillStyle = PAL.ink; x.fillRect(P, y, W - P * 2, 2);
  y += 24;
  x.font = `700 28px ${JP}`; x.fillStyle = PAL.kraftDark; x.fillText(CLOSING.jobsHead, P, y);
  x.fillStyle = PAL.ink; x.font = `700 34px ${JP}`;
  const likedText = liked.length ? liked.map((k) => { const j = JOBS.find((jj) => jj.key === k); return `${j.name}（${j.role}）`; }).join('　') : 'これから見つける';
  x.fillText(likedText, P + 216, y - 3);
  y += 72;

  // 面接で話してみてほしいこと
  x.font = `700 28px ${JP}`; x.fillStyle = PAL.kraftDark; x.fillText(CLOSING.promptsHead, P, y);
  y += 52;
  x.fillStyle = PAL.ink;
  prompts.forEach((p, i) => {
    x.font = `700 30px ${EN}`; x.fillText(`${i + 1}`, P, y + 4);
    x.font = `500 36px ${JP}`;
    for (const line of wrap(x, p, W - P * 2 - 56)) { x.fillText(line, P + 56, y); y += 52; }
    y += 8;
  });

  // はんこ：体験した3つの仕事。少しずつ重ねて、傾きを変えて押す
  if (stamps.length) {
    y += 24;
    stamps.forEach((st, i) => {
      x.save(); x.translate(P + 88 + i * 150, y + 88); x.rotate([-0.08, 0.06, -0.03][i] ?? 0);
      x.globalAlpha = 0.92; x.drawImage(st, -88, -88, 176, 176); x.restore();
    });
    y += 176;
  }

  // 下：一言
  H = Math.max(1440, y + 64 + 24 + P);
  x.font = `500 24px ${JP}`; x.fillStyle = PAL.kraftDark;
  x.fillText(CLOSING.privacy, P, H - P - 24);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  out.getContext('2d').drawImage(c, 0, 0);
  return grain(out);
}

function grain(c) {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  // 紙の粒（決まった種で毎回同じ）
  const r = mulberry32(5);
  for (let i = 0; i < 6 * W * H / 1000; i++) {
    x.fillStyle = r() < 0.5 ? 'rgba(26,22,20,0.05)' : 'rgba(255,255,255,0.09)';
    x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  return c;
}

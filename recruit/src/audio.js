// 音はすべてその場で合成する（ファイルなし＝軽い）。96BPM、Dメジャー。
// 効果音は次の16分音符まで待って鳴らす（雑に触っても曲にハマる）。音程は今のコードの音から選ぶ。

const BPM = 96, BEAT = 60 / BPM, SIX = BEAT / 4, BAR = BEAT * 4;
const CHORDS = [
  { pad: [62, 66, 69, 73, 76], bass: 50, arp: [62, 66, 69, 73, 74, 78] },   // Dmaj9
  { pad: [59, 62, 66, 69, 73], bass: 47, arp: [59, 62, 66, 69, 71, 74] },   // Bm9
  { pad: [55, 59, 62, 66, 69], bass: 43, arp: [55, 59, 62, 66, 67, 71] },   // Gmaj9
  { pad: [57, 61, 64, 66, 71], bass: 45, arp: [57, 61, 64, 66, 69, 73] },   // A6/9
];
const PENTA = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

let ctx = null, master = null, music = null, fx = null, noise = null, t0 = 0, timer = 0, nextStep = 0, layer = 0, on = false;

export function initAudio(enabled) {
  on = enabled;
  if (ctx) { setSound(enabled); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ctx.createGain(); master.gain.value = enabled ? 0.9 : 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);
  music = ctx.createGain(); music.gain.value = 0.55; music.connect(master);
  fx = ctx.createGain(); fx.gain.value = 0.8; fx.connect(master);
  // 少しだけ響き（短いノイズの残響）
  const verb = ctx.createConvolver(), len = ctx.sampleRate * 1.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let s = 12345 + c; for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = ((s / 2147483647) * 2 - 1) * (1 - i / len) ** 3; } }
  verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.22; verb.connect(wet).connect(master);
  music.connect(verb); fx.connect(verb);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  { const d = noise.getChannelData(0); let s = 777; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } }
  ctx.resume();
  t0 = ctx.currentTime + 0.1; nextStep = 0;
  timer = setInterval(schedule, 25);
}
export function setSound(enabled) { on = enabled; if (master) master.gain.setTargetAtTime(enabled ? 0.9 : 0, ctx.currentTime, 0.05); if (enabled && ctx) ctx.resume(); }
export function soundOn() { return on; }
export function setLayer(n) { layer = n; }
export function audioInfo() { return { state: ctx?.state ?? 'none', layer, on }; }

const chordAt = (step) => CHORDS[Math.floor(step / 16) % 4];
// 次の16分音符の時刻（音の時計）
function nextSix() { const s = Math.ceil((ctx.currentTime + 0.02 - t0) / SIX); return { at: t0 + s * SIX, step: s }; }

function env(g, at, a, peak, d) { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + a + d); }
function tone(dest, { f, at, type = 'sine', a = 0.005, peak = 0.3, d = 0.4, glide = 0, detune = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, at); if (glide) o.frequency.exponentialRampToValueAtTime(glide, at + a + d); o.detune.value = detune;
  env(g, at, a, peak, d); o.connect(g).connect(dest); o.start(at); o.stop(at + a + d + 0.05);
  return o;
}
function hiss(dest, { at, d = 0.1, peak = 0.1, type = 'highpass', freq = 6000, q = 0.7, sweep = 0 }) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type; f.frequency.setValueAtTime(freq, at); if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, at + d); f.Q.value = q;
  env(g, at, 0.004, peak, d); s.connect(f).connect(g).connect(dest); s.start(at, (at * 7.3) % 0.5); s.stop(at + d + 0.05);
}
// 木琴とカリンバの間くらいの、紙っぽい丸い音
function pluck(dest, m, at, peak = 0.16, d = 0.5) {
  tone(dest, { f: hz(m), at, type: 'sine', peak, d });
  tone(dest, { f: hz(m) * 2, at, type: 'sine', peak: peak * 0.35, d: d * 0.35 });
  tone(dest, { f: hz(m) * 3.01, at, type: 'triangle', peak: peak * 0.08, d: 0.06 });
}

function schedule() {
  if (!ctx) return;
  while (t0 + nextStep * SIX < ctx.currentTime + 0.15) {
    const at = t0 + nextStep * SIX, s = nextStep % 16, ch = chordAt(nextStep);
    if (s === 0) {   // パッド：小節の頭でコードをふわっと
      for (const m of ch.pad) tone(music, { f: hz(m), at, type: 'triangle', a: 0.5, peak: 0.028, d: BAR * 0.95, detune: (m % 3 - 1) * 6 });
    }
    if (layer >= 1 && [0, 3, 6, 8, 11, 14].includes(s)) pluck(music, ch.arp[(s * 5 + Math.floor(nextStep / 16)) % ch.arp.length] + 12, at, 0.06, 0.35);
    if (layer >= 2) {
      if (s === 0 || s === 8) tone(music, { f: 120, glide: 42, at, peak: 0.5, d: 0.28 });
      if (s === 0 || s === 10) { tone(music, { f: hz(ch.bass), at, type: 'triangle', peak: 0.16, d: 0.45 }); tone(music, { f: hz(ch.bass) / 2, at, peak: 0.2, d: 0.5 }); }
      if (s % 4 === 2) hiss(music, { at, d: 0.05, peak: 0.035 });
      if (s === 4 || s === 12) hiss(music, { at, d: 0.14, peak: 0.06, type: 'bandpass', freq: 1800, q: 0.9 });
    }
    nextStep++;
  }
}

// ---------- 効果音 ----------
// 建物が立つ「ポン」。i で音程（ペンタトニック）。同じ16分に重ならないように少しずつずらす
const usedAt = new Map();
export function pop(i = 0) {
  if (!ctx || !on) return;
  let { at } = nextSix();
  const k = Math.round(at * 1000);
  const n = usedAt.get(k) ?? 0; if (n > 2) return; usedAt.set(k, n + 1);
  if (usedAt.size > 64) usedAt.clear();
  pluck(fx, PENTA[((i % PENTA.length) + PENTA.length) % PENTA.length], at + n * 0.012, 0.13, 0.4);
  hiss(fx, { at, d: 0.03, peak: 0.05, type: 'bandpass', freq: 3000, q: 1.2 });
}
export function tick() { if (!ctx || !on) return; hiss(fx, { at: ctx.currentTime, d: 0.025, peak: 0.08, type: 'bandpass', freq: 4200, q: 2 }); }
export function rustle() { if (!ctx || !on) return; hiss(fx, { at: ctx.currentTime, d: 0.5, peak: 0.07, type: 'bandpass', freq: 600, sweep: 4000, q: 0.6 }); }
// 溜め：長押しの間、音程が上がっていく
let chargeOsc = null, chargeGain = null;
export function chargeStart() {
  if (!ctx || !on || chargeOsc) return;
  chargeOsc = ctx.createOscillator(); chargeGain = ctx.createGain();
  chargeOsc.type = 'triangle'; chargeOsc.frequency.setValueAtTime(hz(50), ctx.currentTime); chargeOsc.frequency.exponentialRampToValueAtTime(hz(74), ctx.currentTime + 1.0);
  chargeGain.gain.setValueAtTime(0.0001, ctx.currentTime); chargeGain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.3);
  chargeOsc.connect(chargeGain).connect(fx); chargeOsc.start();
}
export function chargeStop() {
  if (!chargeOsc) return;
  const t = ctx.currentTime; chargeGain.gain.setTargetAtTime(0.0001, t, 0.03); chargeOsc.stop(t + 0.2); chargeOsc = null;
}
// 橋げたが落ちる「ドン」（拍の頭に合わせる）
export function thunk(i = 0) {
  if (!ctx || !on) return;
  const { at } = nextSix();
  tone(fx, { f: 150, glide: 48, at, peak: 0.7, d: 0.32 });
  tone(fx, { f: hz(CHORDS[0].pad[i % 5] - 12), at, type: 'triangle', peak: 0.12, d: 0.6 });
  hiss(fx, { at, d: 0.22, peak: 0.14, type: 'lowpass', freq: 1400 });
}
// 糸がつながる「ピン」：弦をはじく音（Karplus-Strong）
export function twang(i = 0) {
  if (!ctx || !on) return;
  const { at } = nextSix();
  const f = hz([66, 69, 74][i % 3]), n = Math.round(ctx.sampleRate / f), len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let s = 99 + i; for (let k = 0; k < n; k++) { s = (s * 16807) % 2147483647; d[k] = (s / 2147483647) * 2 - 1; }
  for (let k = n; k < len; k++) d[k] = (d[k - n] + d[k - n + 1]) * 0.498;
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = 0.35;
  src.connect(g).connect(fx); src.start(at);
  pluck(fx, [78, 81, 86][i % 3], at + SIX, 0.08, 0.5);
}
// 明かりが戻る「キラッ」
export function chime(i = 0) {
  if (!ctx || !on) return;
  const { at } = nextSix();
  [0, 2, 4].forEach((k, j) => pluck(fx, PENTA[(i + k) % PENTA.length] + 12, at + j * SIX * 0.5, 0.09, 0.7));
}
// 締めくくり：カードができた
export function fanfare() {
  if (!ctx || !on) return;
  const { at } = nextSix();
  [62, 66, 69, 74, 78].forEach((m, j) => pluck(fx, m, at + j * SIX, 0.12, 1.4));
  tone(fx, { f: 110, glide: 40, at, peak: 0.5, d: 0.4 });
}

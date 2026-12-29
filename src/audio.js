// 音は全部ノイズ合成。風・ウィール・スライド
let ctx, out, wind, roll, slide;
export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, f, q) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(0, Math.random() * 2); return { b, g }; };
  wind = loop('bandpass', 400, 0.6); roll = loop('lowpass', 160, 1.2); slide = loop('bandpass', 1500, 2.2);
}
const to = (p, v, t = 0.06) => p.setTargetAtTime(v, ctx.currentTime, t);
export function updateAudio(r, P, on) {
  if (!ctx) return; const ride = r.mode === 'ride' ? 1 : 0.2, s = Math.min(1.3, r.v / 32);
  to(out.gain, on ? P.volume : 0, 0.12); to(wind.g.gain, s * s * 0.5 * (1 - r.tuck * 0.25)); to(wind.b.frequency, 260 + s * 900 + Math.sin(ctx.currentTime * 1.7) * 60 * s);
  to(roll.g.gain, Math.min(1, r.v / 12) * 0.55 * ride * (r.air > 0 ? 0 : 1)); to(roll.b.frequency, 90 + s * 260 + (r.off ? 250 : 0));
  const b = Math.abs(Math.sin(r.beta)); to(slide.g.gain, r.v > 3 ? b * 0.5 * ride * Math.min(1, r.v / 14) : 0, 0.03); to(slide.b.frequency, 700 + r.v * 38 + b * 300);
}
function blip(freq, to_, dur, vol, type = 'sine') { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to_, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur); }
export const sfx = {
  near: () => { blip(520, 1040, 0.22, 0.22); blip(780, 1560, 0.3, 0.12); }, scrape: () => { blip(300, 90, 0.25, 0.4, 'sawtooth'); blip(1900, 700, 0.16, 0.14, 'square'); }, cone: () => blip(240, 80, 0.18, 0.5, 'triangle'),
  trick: k => k === 'flip' ? blip(420, 1500, 0.2, 0.2, 'triangle') : blip(300, 760, 0.16, 0.2, 'triangle'), trickOk: () => { blip(660, 1320, 0.2, 0.24); blip(990, 1980, 0.26, 0.12); }, trickMiss: () => blip(260, 110, 0.2, 0.3, 'sawtooth'),
  jump: () => blip(180, 420, 0.16, 0.2), land: () => { blip(170, 55, 0.16, 0.7, 'triangle'); blip(900, 200, 0.05, 0.12, 'square'); }, step: (k = 1) => { blip(150 + Math.random() * 50, 48, 0.09, 0.25 + 0.4 * k, 'triangle'); blip(760 + Math.random() * 240, 180, 0.03, 0.05 + 0.09 * k, 'square'); },
  bail: () => { blip(150, 40, 0.5, 0.8, 'triangle'); blip(420, 60, 0.35, 0.25, 'sawtooth'); }, split: () => { blip(660, 662, 0.18, 0.22); setTimeout(() => blip(990, 992, 0.3, 0.22), 110); }, finish: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, f * 1.002, 0.6, 0.25), i * 120)),
};

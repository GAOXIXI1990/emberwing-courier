// Synthesized WebAudio: engine hum, ring chime, crash thud. No assets.
let ctx = null, engine = null, engineGain = null;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
  } catch { ctx = null; }
}

export function engineSound(speed, throttle, flying) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(52 + throttle * 68 + speed * 0.22, t, 0.08);
  engineGain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.03 : 0, t, 0.15);
}

function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  const t = ctx.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur);
}

export const sfx = {
  ring(combo) { tone(660 + combo * 60, 0.28, 'sine', 0.18); tone(990 + combo * 60, 0.4, 'sine', 0.12); },
  miss() { tone(220, 0.3, 'triangle', 0.14, -90); },
  crash() { tone(90, 0.8, 'sawtooth', 0.25, -55); tone(55, 1.0, 'square', 0.16, -25); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.45, 'sine', 0.16), i * 130)); },
  click() { tone(880, 0.08, 'sine', 0.1); },
};

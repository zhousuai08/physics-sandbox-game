// Wreckwright — synthesized sound effects with the Web Audio API. No audio
// files: every sound is an oscillator or a burst of filtered noise built at
// run time, so the game stays a handful of static files.
export function createAudio() {
  return { ctx: null, master: null, muted: false, lastPlay: {} };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.35;
    audio.master.connect(audio.ctx.destination);
  } catch {
    audio.ctx = null;
  }
  return audio.ctx;
}

/** Call from the first user gesture: browsers block audio before one. */
export function unlockAudio(audio) {
  const ctx = ensure(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function throttle(audio, name, ms) {
  const now = performance.now();
  if (now - (audio.lastPlay[name] ?? -1e9) < ms) return false;
  audio.lastPlay[name] = now;
  return true;
}

function noiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function playNoise(audio, { duration, frequency, type = 'lowpass', gain = 0.5, slideTo = null }) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, duration);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, ctx.currentTime);
  if (slideTo !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + duration);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  source.connect(filter).connect(amp).connect(audio.master);
  source.start();
  source.stop(ctx.currentTime + duration);
}

function playTone(audio, { frequency, endFrequency = null, duration, type = 'sine', gain = 0.3, delay = 0 }) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  if (endFrequency !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(amp).connect(audio.master);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

// ---- the game's sounds ----

export function soundClick(audio) {
  if (!throttle(audio, 'click', 60)) return;
  playTone(audio, { frequency: 660, duration: 0.06, type: 'triangle', gain: 0.18 });
}

export function soundThud(audio, power = 0.5) {
  if (!throttle(audio, 'thud', 90)) return;
  playNoise(audio, { duration: 0.12, frequency: 300 + power * 300, gain: 0.25 + power * 0.4 });
}

export function soundSnap(audio) {
  if (!throttle(audio, 'snap', 70)) return;
  playNoise(audio, { duration: 0.09, frequency: 1800, type: 'bandpass', gain: 0.4 });
  playTone(audio, { frequency: 220, endFrequency: 90, duration: 0.09, type: 'triangle', gain: 0.25 });
}

export function soundPop(audio) {
  if (!throttle(audio, 'pop', 120)) return;
  playTone(audio, { frequency: 320, endFrequency: 900, duration: 0.12, type: 'sine', gain: 0.3 });
}

export function soundBoom(audio) {
  playNoise(audio, { duration: 0.7, frequency: 900, slideTo: 60, gain: 0.8 });
  playTone(audio, { frequency: 120, endFrequency: 30, duration: 0.6, type: 'sine', gain: 0.6 });
}

export function soundWin(audio) {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => playTone(audio, { frequency: f, duration: 0.22, type: 'triangle', gain: 0.25, delay: i * 0.11 }));
}


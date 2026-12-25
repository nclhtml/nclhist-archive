const SOUND_KEY = 'trialHome.sound';

let context = null;

export function loadSoundEnabled() {
  try {
    return globalThis.localStorage?.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveSoundEnabled(enabled) {
  try {
    globalThis.localStorage?.setItem(SOUND_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage failures; the toggle still works for this visit.
  }
}

function audio() {
  if (typeof window === 'undefined') return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  context ||= new AudioContext();
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(ctx, { freq, start = 0, duration = 0.15, type = 'sine', gain = 0.15, slideTo }) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const t0 = ctx.currentTime + start;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);

  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

function noiseBurst(ctx, { start = 0, duration = 0.4, gain = 0.12 }) {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);

  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(400, ctx.currentTime + start);
  filter.frequency.exponentialRampToValueAtTime(3000, ctx.currentTime + start + duration);
  amp.gain.value = gain;

  source.buffer = buffer;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(ctx.currentTime + start);
}

const SOUNDS = {
  tap: ctx => tone(ctx, { freq: 520, duration: 0.06, type: 'triangle', gain: 0.08 }),
  open: ctx => tone(ctx, { freq: 300, slideTo: 600, duration: 0.18, type: 'triangle', gain: 0.1 }),
  xp: ctx => {
    tone(ctx, { freq: 660, duration: 0.1, type: 'square', gain: 0.05 });
    tone(ctx, { freq: 990, start: 0.08, duration: 0.14, type: 'square', gain: 0.05 });
  },
  order: ctx => [523, 659, 784].forEach((freq, i) =>
    tone(ctx, { freq, start: i * 0.09, duration: 0.2, type: 'triangle', gain: 0.12 })
  ),
  medal: ctx => {
    [1318, 1760, 2093].forEach((freq, i) =>
      tone(ctx, { freq, start: i * 0.07, duration: 0.6, type: 'sine', gain: 0.08 })
    );
  },
  levelUp: ctx => [392, 523, 659, 784, 1046].forEach((freq, i) =>
    tone(ctx, { freq, start: i * 0.11, duration: i === 4 ? 0.6 : 0.18, type: 'sawtooth', gain: 0.06 })
  ),
  crate: ctx => {
    noiseBurst(ctx, { duration: 0.5 });
    [784, 988, 1175, 1568].forEach((freq, i) =>
      tone(ctx, { freq, start: 0.35 + i * 0.07, duration: 0.4, type: 'sine', gain: 0.08 })
    );
  },
  correct: ctx => {
    tone(ctx, { freq: 784, duration: 0.12, type: 'triangle', gain: 0.12 });
    tone(ctx, { freq: 1175, start: 0.09, duration: 0.22, type: 'triangle', gain: 0.12 });
  },
  wrong: ctx => {
    tone(ctx, { freq: 220, slideTo: 140, duration: 0.32, type: 'sawtooth', gain: 0.07 });
  },
  combo: ctx => [880, 1108, 1318, 1760].forEach((freq, i) =>
    tone(ctx, { freq, start: i * 0.06, duration: 0.18, type: 'square', gain: 0.045 })
  ),
  stamp: ctx => noiseBurst(ctx, { duration: 0.18, gain: 0.2 })
};

export function playSound(name, enabled) {
  if (!enabled) return;
  try {
    const ctx = audio();
    if (ctx) SOUNDS[name]?.(ctx);
  } catch {
    // Audio is decorative; never break the page for it.
  }
}

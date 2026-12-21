/** 零外部音频资源：用 Web Audio 合成提示音 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  audioCtx ??= new window.AudioContext();
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  return audioCtx;
}

function tone(ctx: AudioContext, freq: number, start: number, duration: number, type: OscillatorType, peak: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** 「点对了！」的上行三连音 */
export function playSuccess(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  tone(ctx, 523.25, now, 0.28, 'triangle', 0.2);
  tone(ctx, 659.25, now + 0.1, 0.28, 'triangle', 0.2);
  tone(ctx, 783.99, now + 0.2, 0.4, 'triangle', 0.2);
}

/** 点错时的柔和低音，只提示「不是这里」，不制造挫败感 */
export function playGentle(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  tone(ctx, 261.63, ctx.currentTime, 0.2, 'sine', 0.12);
}

/** 长辈来电时的一声温和提示音 */
export function playRing(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  tone(ctx, 659.25, now, 0.35, 'sine', 0.14);
  tone(ctx, 880, now + 0.22, 0.5, 'sine', 0.12);
}

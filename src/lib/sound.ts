import { useSettings } from '@/state/settings';
import { haptic } from './native';

let ctx: AudioContext | null = null;
function tone(freqs: number[], dur = 0.12, type: OscillatorType = 'sine', gain = 0.05) {
  if (!useSettings.getState().sound || typeof window === 'undefined') return;
  try {
    ctx = ctx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    let t = ctx.currentTime;
    for (const f of freqs) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
      t += dur * 0.7;
    }
  } catch { /* audio unavailable */ }
}
export const sfx = {
  correct: () => { tone([660, 880], 0.11, 'sine'); void haptic('success'); },
  wrong: () => { tone([220, 180], 0.16, 'triangle', 0.04); void haptic('error'); },
  finish: () => tone([523, 659, 784, 1046], 0.13, 'sine'),
  unlock: () => { tone([784, 988, 1175], 0.14, 'triangle', 0.05); void haptic('light'); },
};

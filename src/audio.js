import { opt } from './input.js';
let ac = null;
export function unlock() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch { ac = null; } }
function tone(f0, f1, dur, type = 'square', vol = 0.08, delay = 0) {
  if (!ac || !opt.sound) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, freq, vol = 0.12) {
  if (!ac || !opt.sound) return;
  const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start();
}
export const sfx = {
  shot: () => { noise(0.22, 1500, 0.5); tone(170, 45, 0.2, 'square', 0.14); },
  slash: () => noise(0.12, 2600, 0.2), hit: () => { noise(0.1, 700, 0.35); tone(180, 60, 0.12, 'square', 0.1); },
  hurt: () => tone(240, 70, 0.25, 'sawtooth', 0.12), dash: () => noise(0.18, 1200, 0.16), jump: () => tone(220, 380, 0.1, 'triangle', 0.07),
  bat: () => { noise(0.3, 900, 0.2); tone(300, 900, 0.25, 'triangle', 0.08); }, flap: () => noise(0.09, 350, 0.09),
  grab: () => tone(160, 110, 0.15, 'square', 0.08), gulp: () => tone(130, 70, 0.14, 'sine', 0.25),
  scream: () => { tone(700, 1100, 0.16, 'sawtooth', 0.05); tone(1100, 600, 0.35, 'sawtooth', 0.05, 0.16); },
  alert: () => { tone(520, 520, 0.08, 'square', 0.06); tone(780, 780, 0.14, 'square', 0.06, 0.09); },
  cross: () => tone(1500, 1450, 0.12, 'sine', 0.05), burn: () => noise(0.2, 3000, 0.08), heart: () => { tone(60, 40, 0.12, 'sine', 0.3); tone(55, 38, 0.12, 'sine', 0.22, 0.18); },
  bell: (n = 1) => { for (let i = 0; i < n; i++) { tone(392, 388, 1.6, 'sine', 0.12, i * 0.7); tone(787, 780, 0.9, 'sine', 0.05, i * 0.7); } },
  win: () => [294, 349, 440, 587].forEach((f, i) => tone(f, f, 0.35, 'triangle', 0.1, i * 0.13)), lose: () => [330, 277, 220, 147].forEach((f, i) => tone(f, f * 0.97, 0.4, 'triangle', 0.1, i * 0.18)),
};
export const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* */ } };

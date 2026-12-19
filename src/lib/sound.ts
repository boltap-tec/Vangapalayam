// Temple-bell sounds made in code with the Web Audio API: no sound files to
// download, works offline and inside the Android app. Each sound is short
// (about 1.5 s) and quiet, and plays only after the user taps something.

const KEY = "vg-sound";

export function soundOn(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) !== "off";
}

export function setSoundOn(on: boolean) {
  localStorage.setItem(KEY, on ? "on" : "off");
}

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Call inside a tap handler (before any await) so phones allow the sound later. */
export function primeAudio() {
  if (soundOn()) audio();
}

// A bell's overtones are not whole-number multiples; these ratios and decay
// times give a bright brass temple-bell ring rather than a plain beep.
const PARTIALS: [ratio: number, gain: number, decay: number][] = [
  [0.5, 0.35, 1.6],
  [1, 1, 1.3],
  [1.19, 0.45, 1.0],
  [1.51, 0.35, 0.8],
  [2, 0.3, 0.7],
  [2.74, 0.18, 0.5],
  [3.76, 0.1, 0.35],
];

export function strike(ac: BaseAudioContext, at: number, freq: number, volume: number) {
  const out = ac.createGain();
  out.gain.value = volume;
  out.connect(ac.destination);

  for (const [ratio, g, decay] of PARTIALS) {
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq * ratio;
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(g, at + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }

  // Tiny metallic "tink" of the striker.
  const len = Math.floor(ac.sampleRate * 0.03);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const noise = ac.createBufferSource();
  noise.buffer = buf;
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 3000;
  const ng = ac.createGain();
  ng.gain.value = 0.25;
  noise.connect(hp).connect(ng).connect(out);
  noise.start(at);
}

function vibrate(pattern: number[]) {
  const cap = (globalThis as { Capacitor?: { Plugins?: { Haptics?: { vibrate?: (o: { duration: number }) => Promise<void> } } } }).Capacitor;
  const h = cap?.Plugins?.Haptics;
  if (h?.vibrate) {
    // Android app: play the on/off pattern through the native Haptics plugin.
    let at = 0;
    pattern.forEach((ms, i) => {
      if (i % 2 === 0) setTimeout(() => void h.vibrate!({ duration: ms }).catch(() => {}), at);
      at += ms;
    });
    return;
  }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
}

/** One temple-bell ring: receipt saved. */
export function playBell() {
  vibrate([70, 40, 110]);
  if (!soundOn()) return;
  const ac = audio();
  if (!ac) return;
  strike(ac, ac.currentTime + 0.02, 740, 0.22);
}

/** Two happy rings, second one higher: member is now fully paid. */
export function playCelebration() {
  vibrate([70, 50, 70, 50, 160]);
  if (!soundOn()) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  strike(ac, t, 740, 0.2);
  strike(ac, t + 0.24, 988, 0.2);
}

/** Low soft "tuk" for errors (wrong entry, duplicate receipt). */
export function playError() {
  vibrate([40, 30, 40]);
  if (!soundOn()) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const osc = ac.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.15);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.25);
}

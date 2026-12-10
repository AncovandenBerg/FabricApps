/**
 * Booth sounds, synthesised so there are no audio files to ship.
 *
 * Off by default would hide the feature and on by default is rude, so it
 * starts on and the choice is remembered. Every call is a no-op when muted,
 * when the browser has no Web Audio, or before the first user gesture (the
 * context is created lazily, on the first sound).
 */
const KEY = 'ghost-rows-sound';

let ctx: AudioContext | null = null;

export function isMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === 'off';
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean): void {
  try {
    localStorage.setItem(KEY, muted ? 'off' : 'on');
  } catch {
    /* storage unavailable: the choice just lasts until reload */
  }
}

function audio(): AudioContext | null {
  if (isMuted() || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(
  type: OscillatorType,
  from: number,
  to: number,
  seconds: number,
  gain: number
): void {
  const c = audio();
  if (!c) return;
  const osc = c.createOscillator();
  const amp = c.createGain();
  const now = c.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), now + seconds);
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  osc.connect(amp).connect(c.destination);
  osc.start(now);
  osc.stop(now + seconds);
}

/** A rubber stamp hitting paper: a short, low thump. */
export const thud = () => tone('square', 140, 40, 0.14, 0.18);
/** A citation or a refusal: the booth buzzer. */
export const buzz = () => tone('sawtooth', 110, 90, 0.35, 0.12);
/** A question leaving the desk: a typewriter key. */
export const tick = () => tone('square', 900, 400, 0.04, 0.05);
/** A footstep on the floorboards. */
export const step = () => tone('square', 190, 70, 0.05, 0.07);
/** A chair taking someone's weight. */
export const creak = () => tone('sawtooth', 230, 150, 0.22, 0.06);
/** A fist on the desk: two heavy thumps, close together. */
export const slam = () => {
  tone('square', 110, 28, 0.32, 0.4);
  setTimeout(() => tone('square', 80, 24, 0.25, 0.25), 70);
};

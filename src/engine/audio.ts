// Small Web Audio synth for note sound and the metronome click.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const voices = new Map<number, { osc: OscillatorNode; gain: GainNode }>();

function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return { ctx, master: master! };
}

export function setVolume(v: number) {
  audio().master.gain.value = Math.max(0, Math.min(1, v));
}

const freq = (note: number) => 440 * Math.pow(2, (note - 69) / 12);

/** Start a sustained note (stopped by stopNote). */
export function startNote(note: number, velocity = 100) {
  stopNote(note);
  const { ctx, master } = audio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq(note);
  const peak = 0.25 * (velocity / 127);
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(peak, ctx.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(peak * 0.3, ctx.currentTime + 1.2); // piano-ish decay
  osc.connect(gain).connect(master);
  osc.start();
  voices.set(note, { osc, gain });
}

export function stopNote(note: number) {
  const v = voices.get(note);
  if (!v || !ctx) return;
  voices.delete(note);
  v.gain.gain.cancelScheduledValues(ctx.currentTime);
  v.gain.gain.setValueAtTime(v.gain.gain.value, ctx.currentTime);
  v.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
  v.osc.stop(ctx.currentTime + 0.2);
}

/** Fire-and-forget note of a fixed length in seconds. */
export function playNote(note: number, seconds: number, velocity = 80) {
  const { ctx, master } = audio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq(note);
  const t = ctx.currentTime;
  const peak = 0.2 * (velocity / 127);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(peak, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.15, seconds));
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.05);
}

export function click(accent: boolean) {
  const { ctx, master } = audio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = accent ? 1600 : 1000;
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.06);
}

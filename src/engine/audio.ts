// Small Web Audio synth for note sound and the metronome click.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** A sounding note: whatever source nodes it uses, plus its envelope gain. */
interface Voice {
  sources: AudioScheduledSourceNode[];
  gain: GainNode;
}
const voices = new Map<number, Voice>();

// ---- Instruments -----------------------------------------------------------

export type InstrumentId = 'grand' | 'soft-grand' | 'electric' | 'simple';
export const INSTRUMENTS: { id: InstrumentId; name: string }[] = [
  { id: 'grand', name: 'Grand piano' },
  { id: 'soft-grand', name: 'Soft grand' },
  { id: 'electric', name: 'Electric piano' },
  { id: 'simple', name: 'Simple tone' },
];
let instrument: InstrumentId = 'grand';

/**
 * Salamander Grand Piano samples (Alexander Holm, CC BY 3.0), bundled in
 * public/samples/grand: every A, C, D# and F#, so any note is at most 1.5
 * semitones from a recording and is pitch-shifted the rest of the way.
 */
const SAMPLE_NAMES = ['C', 'Ds', 'Fs', 'A'];
const SAMPLE_PCS = [0, 3, 6, 9];
const samples = new Map<number, AudioBuffer>();
let samplesLoading: Promise<void> | null = null;

function loadSamples() {
  if (samplesLoading) return samplesLoading;
  const { ctx } = audio();
  const jobs: Promise<void>[] = [];
  for (let midi = 21; midi <= 108; midi++) {
    const i = SAMPLE_PCS.indexOf(midi % 12);
    if (i < 0) continue;
    const octave = Math.floor(midi / 12) - 1;
    const url = `./samples/grand/${SAMPLE_NAMES[i]}${octave}v8.mp3`;
    jobs.push(
      readFile(url)
        .then((b) => ctx.decodeAudioData(b))
        .then((buf) => void samples.set(midi, buf))
        .catch(() => undefined), // a missing file just means that range falls back to its neighbours
    );
  }
  samplesLoading = Promise.all(jobs).then(() => undefined);
  return samplesLoading;
}

/** XHR rather than fetch: fetch refuses file:// URLs, which is how the packaged app loads. */
function readFile(url: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.onload = () => (x.status === 200 || (x.status === 0 && x.response) ? resolve(x.response) : reject(new Error(url)));
    x.onerror = () => reject(new Error(url));
    x.send();
  });
}

function nearestSample(note: number): [number, AudioBuffer] | null {
  let best: [number, AudioBuffer] | null = null;
  for (const [m, buf] of samples) if (!best || Math.abs(m - note) < Math.abs(best[0] - note)) best = [m, buf];
  return best;
}

export function setInstrument(id: InstrumentId) {
  instrument = INSTRUMENTS.some((i) => i.id === id) ? id : 'grand';
  if (instrument === 'grand' || instrument === 'soft-grand') void loadSamples();
}

/**
 * Builds the sound for one note and returns its voice. `seconds` is set for
 * fire-and-forget notes (autoplay); otherwise the note sustains until stopNote.
 */
function makeVoice(note: number, velocity: number, seconds?: number): Voice {
  const { ctx, master } = audio();
  const t = ctx.currentTime;
  const v = velocity / 127;
  const gain = ctx.createGain();
  const sources: AudioScheduledSourceNode[] = [];
  let out: AudioNode = gain;

  const sample = (instrument === 'grand' || instrument === 'soft-grand') && nearestSample(note);
  if (sample) {
    const src = ctx.createBufferSource();
    src.buffer = sample[1];
    src.playbackRate.value = Math.pow(2, (note - sample[0]) / 12);
    let node: AudioNode = src;
    if (instrument === 'soft-grand') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900 + 2500 * v;
      node = src.connect(lp);
    }
    node.connect(gain);
    const peak = (instrument === 'soft-grand' ? 0.55 : 0.6) * (0.25 + 0.75 * v);
    gain.gain.setValueAtTime(peak, t);
    src.start(t); // must come before stop(), which throws otherwise
    if (seconds !== undefined) {
      gain.gain.setValueAtTime(peak, t + seconds);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.4);
      src.stop(t + seconds + 0.45);
    }
    sources.push(src);
  } else if (instrument === 'electric') {
    // Two-operator FM: a sine carrier with a decaying modulator gives the bell-like Rhodes attack.
    const f = freq(note);
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    car.frequency.value = f;
    mod.frequency.value = f;
    modGain.gain.setValueAtTime(f * (1.5 + 2 * v), t);
    modGain.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.6);
    mod.connect(modGain).connect(car.frequency);
    car.connect(gain);
    const peak = 0.3 * (0.3 + 0.7 * v);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(peak * 0.35, t + 1.5);
    gain.gain.exponentialRampToValueAtTime(peak * 0.1, t + 6);
    if (seconds !== undefined) {
      gain.gain.setValueAtTime(peak * 0.35, t + seconds);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.25);
    }
    for (const o of [car, mod]) {
      o.start(t);
      if (seconds !== undefined) o.stop(t + seconds + 0.3);
      sources.push(o);
    }
  } else {
    // Simple tone (also used while the piano samples are still loading).
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq(note);
    osc.connect(gain);
    const peak = 0.25 * v;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.01);
    if (seconds !== undefined) {
      gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.15, seconds));
    } else gain.gain.exponentialRampToValueAtTime(Math.max(peak * 0.3, 0.0001), t + 1.2);
    osc.start(t);
    if (seconds !== undefined) osc.stop(t + seconds + 0.05);
    sources.push(osc);
  }
  out.connect(master);
  return { sources, gain };
}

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
  try {
    voices.set(note, makeVoice(note, Math.max(1, velocity)));
  } catch (e) {
    console.warn('startNote failed', e); // a sound glitch must never block note input
  }
}

export function stopNote(note: number) {
  const v = voices.get(note);
  if (!v || !ctx) return;
  voices.delete(note);
  const release = instrument === 'grand' || instrument === 'soft-grand' ? 0.35 : 0.15;
  v.gain.gain.cancelScheduledValues(ctx.currentTime);
  v.gain.gain.setValueAtTime(Math.max(v.gain.gain.value, 0.0002), ctx.currentTime);
  v.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + release);
  for (const s of v.sources) s.stop(ctx.currentTime + release + 0.05);
}

/** Fire-and-forget note of a fixed length in seconds. */
export function playNote(note: number, seconds: number, velocity = 80) {
  try {
    makeVoice(note, velocity, seconds);
  } catch (e) {
    console.warn('playNote failed', e); // a sound glitch must never stop practice
  }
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

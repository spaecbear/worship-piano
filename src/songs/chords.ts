// Chord symbols: parsing, spelling, transposing, and voicing for chord-chart mode.

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Keys (major or minor) conventionally spelled with flats. */
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

export function pitchClass(name: string): number | null {
  const m = /^([A-G])([#b]?)$/.exec(name);
  if (!m) return null;
  return (STEP_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

export const pcName = (pc: number, flats: boolean) => (flats ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];

export const prefersFlats = (key?: string) => !!key && FLAT_KEYS.has(key);

export interface ParsedChord {
  root: number; // pitch class
  quality: string; // the suffix as written, e.g. "m7", "sus4"
  bass: number | null; // slash bass pitch class
  intervals: number[]; // semitones above the root
}

const CHORD_RE = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/;

export function parseChord(symbol: string): ParsedChord | null {
  const m = CHORD_RE.exec(symbol.trim());
  if (!m) return null;
  const root = pitchClass(m[1]);
  if (root === null) return null;
  const quality = m[2];
  const bass = m[3] ? pitchClass(m[3]) : null;
  const q = quality.replace(/[()]/g, '').toLowerCase();

  let triad = [0, 4, 7];
  if (/^(m(?!aj)|min|-)/.test(quality.replace(/[()]/g, ''))) triad = [0, 3, 7];
  if (/dim|°|o(?!.)/.test(q)) triad = [0, 3, 6];
  if (/aug|\+/.test(q)) triad = [0, 4, 8];
  if (/sus2/.test(q)) triad = [0, 2, 7];
  else if (/sus/.test(q)) triad = [0, 5, 7];
  if (q === '5') triad = [0, 7];
  if (/m7b5|ø/.test(q)) triad = [0, 3, 6];

  const ext: number[] = [];
  if (/maj7|ma7|Δ/.test(q)) ext.push(11);
  else if (/dim7|°7/.test(q)) ext.push(9);
  else if (/7|11|13/.test(q) || (/9/.test(q) && !/add/.test(q))) ext.push(10);
  if (/6/.test(q) && !/m7b5/.test(q)) ext.push(9);
  if (/add9|add2|9/.test(q) || (/(^|[^0-9])2$/.test(q) && !/sus2/.test(q))) ext.push(14);

  return { root, quality, bass, intervals: [...triad, ...ext] };
}

/** Shifts a chord symbol by semitones, re-spelling roots for the target key. */
export function transposeChord(symbol: string, semitones: number, flats: boolean): string {
  const m = CHORD_RE.exec(symbol.trim());
  if (!m) return symbol;
  const shift = (n: string) => pcName((pitchClass(n) ?? 0) + semitones, flats);
  return shift(m[1]) + m[2] + (m[3] ? '/' + shift(m[3]) : '');
}

export function transposeKey(key: string, semitones: number): string {
  const minor = key.endsWith('m');
  const pc = pitchClass(minor ? key.slice(0, -1) : key);
  if (pc === null) return key;
  const flat = pcName(pc + semitones, true) + (minor ? 'm' : '');
  return FLAT_KEYS.has(flat) ? flat : pcName(pc + semitones, false) + (minor ? 'm' : '');
}

export interface Voicing {
  right: number[]; // close-position chord tones (MIDI notes)
  bass: number; // left-hand bass note
}

const RH_LOW = 59; // B3: lowest note for the bottom of a right-hand voicing
const RH_HIGH = 70; // A#4
const BASS_LOW = 48; // C3, bottom of the 48-key range

/**
 * Close-position right-hand voicing that moves as little as possible from the
 * previous one (so G -> C -> D -> Em uses inversions, as in lesson 5).
 */
export function voiceChord(chord: ParsedChord, prev: number[] | null): Voicing {
  // pitch classes, at most 4, dropping the 5th first if crowded
  let pcs = [...new Set(chord.intervals.map((i) => (chord.root + i) % 12))];
  if (pcs.length > 4) pcs = pcs.filter((pc) => pc !== (chord.root + 7) % 12).slice(0, 4);
  pcs.sort((a, b) => ((a - chord.root + 12) % 12) - ((b - chord.root + 12) % 12)); // close order above the root

  const candidates: number[][] = [];
  for (let inv = 0; inv < pcs.length; inv++) {
    const order = [...pcs.slice(inv), ...pcs.slice(0, inv)];
    for (let base = RH_LOW; base <= RH_HIGH; base++) {
      if (base % 12 !== order[0]) continue;
      const notes = [base];
      for (const pc of order.slice(1)) {
        let n = notes[notes.length - 1] + 1;
        while (n % 12 !== pc) n++;
        notes.push(n);
      }
      candidates.push(notes);
    }
  }
  const center = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;
  const cost = (ns: number[]) =>
    prev
      ? ns.length === prev.length
        ? ns.reduce((s, n, i) => s + Math.abs(n - prev[i]), 0)
        : Math.abs(center(ns) - center(prev)) * ns.length
      : Math.abs(center(ns) - 66) + (ns[0] % 12 === chord.root ? 0 : 3); // first chord: root position near E4/F#4
  candidates.sort((a, b) => cost(a) - cost(b));
  const right = candidates[0] ?? pcs.map((pc) => 60 + pc);

  const bassPc = chord.bass ?? chord.root;
  return { right, bass: BASS_LOW + ((bassPc - BASS_LOW % 12 + 12) % 12) };
}

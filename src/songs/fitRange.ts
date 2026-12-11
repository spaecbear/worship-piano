import type { Song, SongNote } from './types';

export interface FitResult {
  song: Song;
  /** Whole-song octave shift applied, in semitones (a multiple of 12). */
  shift: number;
  /** Notes that were still outside and moved by octaves into range. */
  folded: number;
}

/**
 * Makes a song playable on a keyboard of `low`..`high` (inclusive):
 * 1. shift the whole song by octaves to fit as many notes as possible (keeps its shape),
 * 2. move any notes still outside the range up or down by octaves into it,
 * 3. drop exact duplicates that folding can create.
 */
export function fitToRange(song: Song, low: number, high: number): FitResult {
  if (!song.notes.length || high - low < 11) return { song, shift: 0, folded: 0 };
  const inRange = (p: number) => p >= low && p <= high;

  let shift = 0;
  let best = -1;
  for (const s of [0, -12, 12, -24, 24, -36, 36, -48, 48]) {
    const count = song.notes.filter((n) => inRange(n.pitch + s)).length;
    if (count > best) {
      best = count;
      shift = s;
    }
  }

  let folded = 0;
  const seen = new Set<string>();
  const notes: SongNote[] = [];
  for (const n of song.notes) {
    let pitch = n.pitch + shift;
    if (!inRange(pitch)) {
      folded++;
      while (pitch < low) pitch += 12;
      while (pitch > high) pitch -= 12;
    }
    const key = `${pitch}:${n.startBeat}:${n.hand}`;
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push(pitch === n.pitch ? n : { ...n, pitch });
  }
  if (!shift && !folded) return { song, shift: 0, folded: 0 };
  return { song: { ...song, notes }, shift, folded };
}

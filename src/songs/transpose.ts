import { prefersFlats, transposeChord, transposeKey } from './chords';
import type { Song } from './types';

export function transposeSong(song: Song, semitones: number): Song {
  if (!semitones) return song;
  const key = song.key ? transposeKey(song.key, semitones) : undefined;
  const flats = key ? prefersFlats(key) : semitones < 0;
  const tc = (name: string) => transposeChord(name, semitones, flats);
  return {
    ...song,
    key,
    notes: song.notes.map((n) => ({ ...n, pitch: n.pitch + semitones })),
    chords: song.chords?.map((c) => ({ ...c, name: tc(c.name) })),
    chart: song.chart?.map((line) => ({ ...line, chords: line.chords.map((c) => ({ ...c, name: tc(c.name) })) })),
  };
}

/** Semitone shift from one key to another, picking the smaller move (-6..+5). */
export function semitonesBetween(fromKey: string, toKey: string): number {
  for (let s = -6; s <= 5; s++) if (transposeKey(fromKey, s) === toKey) return s;
  return 0;
}

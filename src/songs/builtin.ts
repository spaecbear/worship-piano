// Built-in public-domain songs. Pitches use MIDI numbers (60 = middle C).
import type { ChordSymbol, Song, SongNote } from './types';

const P: Record<string, number> = {
  C3: 48, D3: 50, E3: 52, G3: 55, A3: 57, B3: 59,
  D4: 62, E4: 64, 'F#4': 66, G4: 67, A4: 69, B4: 71, D5: 74,
};

/** Builds notes from [pitch, beats] pairs laid end to end. */
function line(startBeat: number, items: [string, number][], hand: 'R' | 'L'): SongNote[] {
  let beat = startBeat;
  return items.map(([p, len]) => {
    const n = { pitch: P[p], startBeat: beat, lengthBeats: len, hand };
    beat += len;
    return n;
  });
}

// Amazing Grace (John Newton / NEW BRITAIN), key of G, 3/4, one-beat pickup.
const agMelody: [string, number][] = [
  ['D4', 1],
  ['G4', 2], ['B4', 0.5], ['G4', 0.5],
  ['B4', 2], ['A4', 1],
  ['G4', 2], ['E4', 1],
  ['D4', 2], ['D4', 1],
  ['G4', 2], ['B4', 0.5], ['G4', 0.5],
  ['B4', 2], ['A4', 1],
  ['D5', 3],
  ['D5', 2], ['B4', 1],
  ['D5', 2], ['B4', 0.5], ['G4', 0.5],
  ['B4', 2], ['A4', 1],
  ['G4', 2], ['E4', 1],
  ['D4', 2], ['D4', 1],
  ['G4', 2], ['B4', 0.5], ['G4', 0.5],
  ['B4', 2], ['A4', 1],
  ['G4', 3],
];
const agChords = ['G', 'G', 'C', 'G', 'G', 'D', 'D', 'D', 'G', 'G', 'C', 'G', 'G', 'D', 'G'];
const ROOT: Record<string, string> = { G: 'G3', C: 'C3', D: 'D3', Em: 'E3' };

function chordsAndRoots(chords: string[], firstBeat: number, beatsPerMeasure: number) {
  const symbols: ChordSymbol[] = [];
  const roots: SongNote[] = [];
  chords.forEach((c, i) => {
    const beat = firstBeat + i * beatsPerMeasure;
    if (i === 0 || chords[i - 1] !== c) symbols.push({ beat, name: c });
    roots.push({ pitch: P[ROOT[c]], startBeat: beat, lengthBeats: beatsPerMeasure, hand: 'L' });
  });
  return { symbols, roots };
}

const ag = chordsAndRoots(agChords, 1, 3);

export const BUILTIN_SONGS: Song[] = [
  {
    id: 'builtin-amazing-grace',
    title: 'Amazing Grace',
    source: 'builtin',
    bpm: 80,
    beatsPerMeasure: 3,
    firstMeasureBeat: 1,
    key: 'G',
    notes: [...line(0, agMelody, 'R'), ...ag.roots].sort((a, b) => a.startBeat - b.startBeat),
    chords: ag.symbols,
    addedAt: '2026-12-10T00:00:00.000Z',
  },
];

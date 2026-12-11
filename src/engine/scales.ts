// Scales for the Improvise tab.
import { pcName, prefersFlats } from '../songs/chords';

export interface ScaleType {
  id: string;
  name: string;
  intervals: number[];
  minor: boolean;
  tip: string;
}

export const SCALES: ScaleType[] = [
  { id: 'major', name: 'Major', intervals: [0, 2, 4, 5, 7, 9, 11], minor: false, tip: 'All seven notes of the key. Most worship songs live here.' },
  { id: 'major-pent', name: 'Major pentatonic', intervals: [0, 2, 4, 7, 9], minor: false, tip: 'Five notes with no clashes: almost anything you play sounds good. Great for starting out.' },
  { id: 'minor', name: 'Natural minor', intervals: [0, 2, 3, 5, 7, 8, 10], minor: true, tip: 'The minor key: darker and more reflective.' },
  { id: 'minor-pent', name: 'Minor pentatonic', intervals: [0, 3, 5, 7, 10], minor: true, tip: 'Five minor notes that always fit together.' },
];

export const ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Pitch classes of a scale. */
export const scalePcs = (root: number, scale: ScaleType) => scale.intervals.map((i) => (root + i) % 12);

/** Key name, e.g. "G" or "Am". */
export const keyName = (root: number, scale: ScaleType) =>
  pcName(root, prefersFlats(pcName(root, true) + (scale.minor ? 'm' : ''))) + (scale.minor ? 'm' : '');

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];

/**
 * Note names of the scale, spelled for the key: each letter once, as written on a
 * staff (F# major has E#, not F). Pentatonics take their names from the full scale.
 */
export function scaleNoteNames(root: number, scale: ScaleType) {
  const rootName = keyName(root, scale).replace(/m$/, '');
  const full = scale.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const start = LETTERS.indexOf(rootName[0]);
  const names = full.map((interval, i) => {
    const li = (start + i) % 7;
    const target = (root + interval) % 12;
    let diff = (target - LETTER_PC[li] + 12) % 12;
    if (diff > 6) diff -= 12;
    return LETTERS[li] + (diff > 0 ? '#'.repeat(diff) : 'b'.repeat(-diff));
  });
  return scale.intervals.map((i) => names[full.indexOf(i)]);
}

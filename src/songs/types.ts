export type Hand = 'R' | 'L';

export interface SongNote {
  pitch: number; // MIDI note number
  startBeat: number; // in quarter-note beats from the song start
  lengthBeats: number;
  hand: Hand;
  /** Suggested finger, 1 = thumb .. 5 = pinky (shown on screen). */
  finger?: number;
  /** 'hold' = this key is shared with the previous chord: the finger stays put. */
  tag?: 'hold';
}

export interface ChordSymbol {
  beat: number;
  name: string; // e.g. "G", "D/F#", "Em"
  /** Optional display text instead of the name, e.g. "G (1)" or "Every C". */
  label?: string;
}

/** A chord chart line for display: lyric text with chords placed at character columns. */
export interface ChartLine {
  heading?: string;
  lyric: string;
  /** index = position in song.chords, so the current chord can be highlighted */
  chords: { name: string; col: number; index: number }[];
}

export type SongSource = 'builtin' | 'midi' | 'musicxml' | 'chordpro' | 'recorded';

export interface Song {
  id: string;
  title: string;
  source: SongSource;
  bpm: number;
  beatsPerMeasure: number;
  /** Beat at which measure 1 starts (non-zero when there is a pickup). */
  firstMeasureBeat: number;
  key?: string;
  notes: SongNote[];
  chords?: ChordSymbol[];
  chart?: ChartLine[];
  /** For imported songs: hand assigned to each source track, so it can be re-edited. */
  trackHands?: (Hand | null)[];
  /** Authors, tune and source, for built-in songs. */
  credit?: string;
  addedAt: string;
}

export const songLengthBeats = (s: Song) =>
  s.notes.reduce((m, n) => Math.max(m, n.startBeat + n.lengthBeats), 0);

/** Beat where a 1-based measure starts. Measure 0 is the pickup, if any. */
export const measureStartBeat = (s: Song, measure: number) =>
  s.firstMeasureBeat + (measure - 1) * s.beatsPerMeasure;

export const measureAtBeat = (s: Song, beat: number) =>
  Math.floor((beat - s.firstMeasureBeat) / s.beatsPerMeasure) + 1;

export const measureCount = (s: Song) => Math.max(1, measureAtBeat(s, songLengthBeats(s) - 0.001));

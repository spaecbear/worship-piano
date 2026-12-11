// Record mode: capture what is played into a Song.
import type { Song, SongNote } from './types';

export interface RecordedNote {
  pitch: number;
  start: number; // beats from the end of the count-in
  end: number | null; // null while held
}

export type Grid = 0 | 0.5 | 0.25; // off, eighth notes, sixteenth notes

export class Recorder {
  notes: RecordedNote[] = [];
  private open = new Map<number, RecordedNote>();

  constructor(
    private t0: number, // performance.now() when beat 0 (after the count-in) happens
    private bpm: number,
  ) {}

  beatAt(time: number) {
    return ((time - this.t0) * this.bpm) / 60000;
  }

  noteOn(pitch: number, time: number) {
    this.noteOff(pitch, time); // re-strike closes the previous one
    const n = { pitch, start: this.beatAt(time), end: null };
    this.open.set(pitch, n);
    this.notes.push(n);
  }

  noteOff(pitch: number, time: number) {
    const n = this.open.get(pitch);
    if (!n) return;
    n.end = this.beatAt(time);
    this.open.delete(pitch);
  }

  stop(time: number) {
    for (const p of [...this.open.keys()]) this.noteOff(p, time);
  }
}

export interface RecordOptions {
  title: string;
  bpm: number;
  beatsPerMeasure: number;
  grid: Grid;
  /** Notes at or above this pitch go to the right hand. */
  splitAt: number;
  key?: string;
}

const snap = (x: number, grid: Grid) => (grid ? Math.round(x / grid) * grid : x);

/** Turns a recording into a library song: quantized, split into hands, trimmed to the first measure played. */
export function recordingToSong(notes: RecordedNote[], o: RecordOptions): Song | null {
  const played = notes.filter((n) => n.end !== null && n.start > -1); // allow slightly early first notes
  if (!played.length) return null;
  let out: SongNote[] = played.map((n) => {
    const start = snap(n.start, o.grid);
    const end = Math.max(snap(n.end!, o.grid), start + (o.grid || 0.05));
    return { pitch: n.pitch, startBeat: start, lengthBeats: end - start, hand: n.pitch >= o.splitAt ? 'R' : 'L' };
  });
  // Start the song at the measure of the first note.
  const first = Math.min(...out.map((n) => n.startBeat));
  const shift = Math.floor(first / o.beatsPerMeasure) * o.beatsPerMeasure;
  out = out
    .map((n) => ({ ...n, startBeat: Math.max(0, n.startBeat - shift) }))
    .sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch);
  return {
    id: `recorded-${Date.now().toString(36)}`,
    title: o.title.trim() || 'My recording',
    source: 'recorded',
    bpm: o.bpm,
    beatsPerMeasure: o.beatsPerMeasure,
    firstMeasureBeat: 0,
    key: o.key || undefined,
    notes: out,
    addedAt: new Date().toISOString(),
  };
}

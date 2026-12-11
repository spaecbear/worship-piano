import type { ChartLine, ChordSymbol, Hand, Song, SongNote, SongSource } from './types';

/** What an importer produces before the user maps tracks to hands. */
export interface ImportDraft {
  source: Exclude<SongSource, 'builtin' | 'recorded'>;
  title: string;
  bpm: number;
  beatsPerMeasure: number;
  firstMeasureBeat: number;
  key?: string;
  tracks: ImportedTrack[];
  trackNotes: Omit<SongNote, 'hand'>[][];
  /** Suggested hand per track. */
  defaultHands: HandChoice[];
  chords?: ChordSymbol[];
  chart?: ChartLine[];
}

export interface ImportedTrack {
  name: string;
  detail: string; // e.g. "ch 1" or "staff 2"
  noteCount: number;
  lowest: number;
  highest: number;
}

export type HandChoice = Hand | 'split' | null;

export function describeTracks(lists: Omit<SongNote, 'hand'>[][], names: string[], details: string[]): ImportedTrack[] {
  return lists.map((notes, i) => {
    const pitches = notes.map((n) => n.pitch);
    return {
      name: names[i],
      detail: details[i],
      noteCount: notes.length,
      lowest: Math.min(...pitches),
      highest: Math.max(...pitches),
    };
  });
}

/** Design-doc default: track 1 right, track 2 left; a single track splits at middle C. */
export function guessHands(trackCount: number): HandChoice[] {
  if (trackCount === 1) return ['split'];
  return Array.from({ length: trackCount }, (_, i) => (i === 0 ? 'R' : i === 1 ? 'L' : null));
}

export function buildSong(draft: ImportDraft, hands: HandChoice[], title: string, key?: string): Song {
  const notes: SongNote[] = [];
  draft.trackNotes.forEach((list, i) => {
    const h = hands[i];
    if (!h) return;
    for (const n of list) notes.push({ ...n, hand: h === 'split' ? (n.pitch >= 60 ? 'R' : 'L') : h });
  });
  notes.sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch);

  // Trim leading empty measures (common in MIDI exports).
  let shift = 0;
  if (draft.source === 'midi' && notes.length) {
    shift = Math.floor(notes[0].startBeat / draft.beatsPerMeasure) * draft.beatsPerMeasure;
    for (const n of notes) n.startBeat -= shift;
  }

  return {
    id: `${draft.source}-${Date.now().toString(36)}`,
    title,
    source: draft.source,
    bpm: draft.bpm,
    beatsPerMeasure: draft.beatsPerMeasure,
    firstMeasureBeat: draft.firstMeasureBeat,
    key: key || draft.key,
    notes,
    chords: draft.chords?.map((c) => ({ ...c, beat: c.beat - shift })),
    chart: draft.chart,
    trackHands: hands.map((h) => (h === 'split' ? null : h)),
    addedAt: new Date().toISOString(),
  };
}

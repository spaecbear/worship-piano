import { Midi } from '@tonejs/midi';
import type { Hand, Song, SongNote } from './types';

export interface ImportedTrack {
  index: number;
  name: string;
  noteCount: number;
  lowest: number;
  highest: number;
  channel: number;
}

export interface MidiDraft {
  title: string;
  bpm: number;
  beatsPerMeasure: number;
  tracks: ImportedTrack[];
  /** notes per track, beats relative to song start */
  trackNotes: Omit<SongNote, 'hand'>[][];
}

export function parseMidi(buffer: ArrayBuffer, fileName: string): MidiDraft {
  const midi = new Midi(buffer);
  const ppq = midi.header.ppq;
  const ts = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
  // Convert the time signature to quarter-note beats per measure (6/8 -> 3).
  const beatsPerMeasure = (ts[0] * 4) / ts[1];
  const bpm = Math.round(midi.header.tempos[0]?.bpm ?? 100);

  const withNotes = midi.tracks.filter((t) => t.notes.length > 0 && t.instrument.percussion !== true);
  const tracks: ImportedTrack[] = withNotes.map((t, i) => {
    const pitches = t.notes.map((n) => n.midi);
    return {
      index: i,
      name: t.name || t.instrument.name || `Track ${i + 1}`,
      noteCount: t.notes.length,
      lowest: Math.min(...pitches),
      highest: Math.max(...pitches),
      channel: t.channel + 1,
    };
  });
  const trackNotes = withNotes.map((t) =>
    t.notes.map((n) => ({
      pitch: n.midi,
      startBeat: n.ticks / ppq,
      lengthBeats: Math.max(n.durationTicks / ppq, 0.05),
    })),
  );

  return {
    title: midi.name?.trim() || fileName.replace(/\.(mid|midi)$/i, ''),
    bpm,
    beatsPerMeasure,
    tracks,
    trackNotes,
  };
}

/**
 * Default hand mapping from the design doc: track 1 right, track 2 left, rest ignored.
 * A single track is split at middle C instead (marked 'split').
 */
export function defaultHands(draft: MidiDraft): (Hand | 'split' | null)[] {
  if (draft.tracks.length === 1) return ['split'];
  return draft.tracks.map((_, i) => (i === 0 ? 'R' : i === 1 ? 'L' : null));
}

export function buildSong(draft: MidiDraft, hands: (Hand | 'split' | null)[], title: string): Song {
  const notes: SongNote[] = [];
  draft.trackNotes.forEach((list, i) => {
    const h = hands[i];
    if (!h) return;
    for (const n of list) notes.push({ ...n, hand: h === 'split' ? (n.pitch >= 60 ? 'R' : 'L') : h });
  });
  notes.sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch);
  // Trim leading silence to the start of the measure containing the first note.
  const first = notes[0]?.startBeat ?? 0;
  const shift = Math.floor(first / draft.beatsPerMeasure) * draft.beatsPerMeasure;
  for (const n of notes) n.startBeat -= shift;

  return {
    id: `midi-${Date.now().toString(36)}`,
    title,
    source: 'midi',
    bpm: draft.bpm,
    beatsPerMeasure: draft.beatsPerMeasure,
    firstMeasureBeat: 0,
    notes,
    trackHands: hands.map((h) => (h === 'split' ? null : h)),
    addedAt: new Date().toISOString(),
  };
}

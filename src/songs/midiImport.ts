import { Midi } from '@tonejs/midi';
import { describeTracks, guessHands, type ImportDraft } from './draft';

export function parseMidi(buffer: ArrayBuffer, fileName: string): ImportDraft {
  const midi = new Midi(buffer);
  const ppq = midi.header.ppq;
  const ts = midi.header.timeSignatures[0]?.timeSignature ?? [4, 4];
  // Time signature in quarter-note beats per measure (6/8 -> 3).
  const beatsPerMeasure = (ts[0] * 4) / ts[1];
  const withNotes = midi.tracks.filter((t) => t.notes.length > 0 && !t.instrument.percussion);
  const trackNotes = withNotes.map((t) =>
    t.notes.map((n) => ({
      pitch: n.midi,
      startBeat: n.ticks / ppq,
      lengthBeats: Math.max(n.durationTicks / ppq, 0.05),
    })),
  );
  return {
    source: 'midi',
    title: midi.name?.trim() || fileName.replace(/\.(mid|midi)$/i, ''),
    bpm: Math.round(midi.header.tempos[0]?.bpm ?? 100),
    beatsPerMeasure,
    firstMeasureBeat: 0,
    tracks: describeTracks(
      trackNotes,
      withNotes.map((t, i) => t.name || t.instrument.name || `Track ${i + 1}`),
      withNotes.map((t) => `ch ${t.channel + 1}`),
    ),
    trackNotes,
    defaultHands: guessHands(withNotes.length),
  };
}

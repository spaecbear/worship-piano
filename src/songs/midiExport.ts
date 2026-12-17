import { Midi } from '@tonejs/midi';
import type { Song } from './types';

/** Song -> standard MIDI file: track 1 right hand, track 2 left hand (the app's import default). */
export function songToMidi(song: Song): Uint8Array {
  const midi = new Midi();
  midi.name = song.title;
  const ppq = midi.header.ppq;
  midi.header.setTempo(song.bpm);
  const num = Number.isInteger(song.beatsPerMeasure) ? song.beatsPerMeasure : song.beatsPerMeasure * 2;
  const den = Number.isInteger(song.beatsPerMeasure) ? 4 : 8;
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [num, den] });
  for (const [hand, name] of [['R', 'Right hand'], ['L', 'Left hand']] as const) {
    const track = midi.addTrack();
    track.name = name;
    for (const n of song.notes.filter((x) => x.hand === hand))
      track.addNote({
        midi: n.pitch,
        ticks: Math.round(n.startBeat * ppq),
        durationTicks: Math.max(1, Math.round(n.lengthBeats * ppq)),
        velocity: 0.8,
      });
  }
  return midi.toArray();
}

export function downloadMidi(song: Song) {
  const blob = new Blob([new Uint8Array(songToMidi(song))], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${song.title.replace(/[\\/:*?"<>|]+/g, '').trim() || 'song'}.mid`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

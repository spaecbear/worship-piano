import { parseChord, voiceChord } from './chords';
import type { Song, SongNote } from './types';
import { songLengthBeats } from './types';

export type ChartStyle = 'pad' | 'pulse';

/**
 * Chord-chart mode: replace the song's notes with a chord shape per chord symbol —
 * right-hand close voicing (blue) plus left-hand bass (green).
 * pad = hold each chord; pulse = re-strike the right hand on every beat.
 */
export function chordChartSong(song: Song, style: ChartStyle = 'pad'): Song {
  const chords = song.chords ?? [];
  const end = Math.max(
    songLengthBeats(song),
    (chords[chords.length - 1]?.beat ?? 0) + song.beatsPerMeasure,
  );
  const notes: SongNote[] = [];
  let prev: number[] | null = null;
  chords.forEach((c, i) => {
    const parsed = parseChord(c.name);
    if (!parsed) return;
    const until = chords[i + 1]?.beat ?? end;
    const len = Math.max(0.5, until - c.beat);
    const v = voiceChord(parsed, prev);
    prev = v.right;
    notes.push({ pitch: v.bass, startBeat: c.beat, lengthBeats: len, hand: 'L' });
    if (style === 'pad') {
      for (const p of v.right) notes.push({ pitch: p, startBeat: c.beat, lengthBeats: len, hand: 'R' });
    } else {
      for (let b = c.beat; b < until - 1e-6; b += 1)
        for (const p of v.right) notes.push({ pitch: p, startBeat: b, lengthBeats: Math.min(0.9, until - b), hand: 'R' });
    }
  });
  notes.sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch);
  return { ...song, notes };
}

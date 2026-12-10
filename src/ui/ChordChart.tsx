import { useEffect, useRef } from 'react';
import type { Song } from '../songs/types';

/**
 * Lead-sheet display. Uses the song's chart (chords over lyrics) when it has one;
 * otherwise a strip of chord symbols per measure. The current chord is highlighted.
 */
export function ChordChart({ song, current }: { song: Song; current: number }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.querySelector('.chord.now')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [current]);

  if (song.chart?.length) {
    return (
      <div className="chart" ref={box}>
        {song.chart.map((line, i) => (
          <div key={i} className="chart-line">
            {line.heading && <div className="chart-heading">{line.heading}</div>}
            {line.chords.length > 0 && (
              <div className="chord-row">
                {line.chords.map((c) => (
                  <span key={c.index} className={`chord ${c.index === current ? 'now' : ''}`} style={{ left: `${c.col}ch` }}>
                    {c.name}
                  </span>
                ))}
              </div>
            )}
            <div className="lyric">{line.lyric || ' '}</div>
          </div>
        ))}
      </div>
    );
  }

  const chords = song.chords ?? [];
  return (
    <div className="chart strip" ref={box}>
      {chords.map((c, i) => (
        <span key={i} className={`chord ${i === current ? 'now' : ''}`}>
          {c.label ?? c.name}
        </span>
      ))}
    </div>
  );
}

/** Index of the chord sounding at the given beat (-1 before the first). */
export function chordIndexAt(song: Song, beat: number): number {
  const chords = song.chords ?? [];
  let idx = -1;
  for (let i = 0; i < chords.length && chords[i].beat <= beat + 1e-3; i++) idx = i;
  return idx;
}

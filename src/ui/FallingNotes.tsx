import { forwardRef, useImperativeHandle, useRef } from 'react';
import type { PracticeEngine } from '../engine/PracticeEngine';
import { keyLayout } from './keyLayout';
import { isBlackKey } from '../midi/messages';

export interface FallingNotesHandle {
  draw(engine: PracticeEngine): void;
}

interface Props {
  startNote: number;
  keyCount?: number;
  height?: number;
  pxPerBeat?: number;
}

const COLORS = { R: '#5b9dff', L: '#4cc38a' };

/** Canvas of notes falling toward the keyboard. The bottom edge is "now". */
export const FallingNotes = forwardRef<FallingNotesHandle, Props>(function FallingNotes(
  { startNote, keyCount = 48, height = 300, pxPerBeat = 70 },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layout = keyLayout(startNote, keyCount);

  useImperativeHandle(ref, () => ({
    draw(engine) {
      const c = canvas.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      if (c.width !== layout.width * dpr) {
        c.width = layout.width * dpr;
        c.height = height * dpr;
      }
      const g = c.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, layout.width, height);

      // lanes for black keys and measure lines
      g.fillStyle = 'rgba(255,255,255,0.025)';
      for (const n of layout.notes) if (isBlackKey(n)) g.fillRect(layout.x(n), 0, layout.w(n), height);
      const song = engine.song;
      const pos = engine.position;
      const topBeat = pos + height / pxPerBeat;
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.font = '10px system-ui';
      for (let m = 1, b = song.firstMeasureBeat; b <= topBeat; m++, b += song.beatsPerMeasure) {
        if (b < pos - 0.01) continue;
        const y = height - (b - pos) * pxPerBeat;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(layout.width, y);
        g.stroke();
        g.fillText(String(m), 3, y - 3);
      }
      // chord symbols
      g.fillStyle = '#ffe27a';
      g.font = 'bold 13px system-ui';
      for (const ch of song.chords ?? []) {
        if (ch.beat < pos - 0.5 || ch.beat > topBeat) continue;
        g.fillText(ch.name, layout.width - 40, height - (ch.beat - pos) * pxPerBeat - 4);
      }
      // loop range shading
      if (engine.options.loop) {
        const yEnd = height - (engine.rangeEnd - pos) * pxPerBeat;
        if (yEnd > 0) {
          g.fillStyle = 'rgba(0,0,0,0.45)';
          g.fillRect(0, 0, layout.width, yEnd);
        }
      }
      // notes
      for (const n of song.notes) {
        if (n.startBeat > topBeat || n.startBeat + n.lengthBeats < pos - 0.1) continue;
        if (!layout.contains(n.pitch)) continue;
        const active = engine.isActiveHand(n.hand);
        const y1 = height - (n.startBeat - pos) * pxPerBeat;
        const h = Math.max(6, n.lengthBeats * pxPerBeat - 2);
        g.globalAlpha = active ? (engine.wasHit(n) ? 0.35 : 1) : 0.25;
        g.fillStyle = COLORS[n.hand];
        roundRect(g, layout.x(n.pitch) + 2, y1 - h, layout.w(n.pitch) - 4, h, 4);
      }
      g.globalAlpha = 1;
    },
  }));

  return (
    <div className="keyboard-scroll">
      <canvas ref={canvas} className="falling" style={{ width: layout.width, height }} />
    </div>
  );
});

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

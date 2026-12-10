import { isBlackKey, noteName } from '../midi/messages';
import { keyLayout } from './keyLayout';

/** Highlight kinds: R/L = upcoming note for that hand, lit = LED on (test bench). */
export type KeyMark = 'R' | 'L' | 'lit';

interface Props {
  startNote: number;
  keyCount?: number;
  pressed: ReadonlySet<number>;
  marks?: ReadonlyMap<number, KeyMark>;
  fingers?: ReadonlyMap<number, string>;
  onKeyDown?: (note: number) => void;
  onKeyUp?: (note: number) => void;
}

export function Keyboard({ startNote, keyCount = 48, pressed, marks, fingers, onKeyDown, onKeyUp }: Props) {
  const layout = keyLayout(startNote, keyCount);

  const cls = (n: number) =>
    ['key', isBlackKey(n) ? 'black' : 'white', pressed.has(n) && 'pressed', marks?.get(n) && `mark-${marks.get(n)}`]
      .filter(Boolean)
      .join(' ');

  return (
    <div className="keyboard-scroll">
      <div className="keyboard" style={{ width: layout.width }}>
        {layout.notes.map((n) => (
          <button
            key={n}
            className={cls(n)}
            style={{ left: layout.x(n), width: layout.w(n) }}
            title={`${noteName(n)} (${n})`}
            onPointerDown={() => onKeyDown?.(n)}
            onPointerUp={() => onKeyUp?.(n)}
            onPointerLeave={(e) => e.buttons && onKeyUp?.(n)}
          >
            {fingers?.get(n) && <span className="finger">{fingers.get(n)}</span>}
            {!isBlackKey(n) && n % 12 === 0 && <span className="label">{noteName(n)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

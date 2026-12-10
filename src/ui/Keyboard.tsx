import { isBlackKey, noteName } from '../midi/messages';

interface Props {
  startNote: number;
  keyCount?: number;
  pressed: ReadonlySet<number>;
  lit?: ReadonlySet<number>;
  onKeyClick?: (note: number) => void;
}

const WHITE_W = 28;
const BLACK_W = 18;

/** On-screen keyboard. Pressed keys are highlighted; lit keys show an LED dot. */
export function Keyboard({ startNote, keyCount = 48, pressed, lit, onKeyClick }: Props) {
  const notes = Array.from({ length: keyCount }, (_, i) => startNote + i);
  const whites = notes.filter((n) => !isBlackKey(n));
  const width = whites.length * WHITE_W;

  // x position of each white key, used to place black keys between them
  let whiteIndex = 0;
  const pos = new Map<number, number>();
  for (const n of notes) {
    if (isBlackKey(n)) pos.set(n, whiteIndex * WHITE_W - BLACK_W / 2);
    else pos.set(n, whiteIndex++ * WHITE_W);
  }

  const cls = (n: number) =>
    ['key', isBlackKey(n) ? 'black' : 'white', pressed.has(n) && 'pressed', lit?.has(n) && 'lit']
      .filter(Boolean)
      .join(' ');

  return (
    <div className="keyboard-scroll">
      <div className="keyboard" style={{ width }}>
        {notes.map((n) => (
          <button
            key={n}
            className={cls(n)}
            style={{ left: pos.get(n), width: isBlackKey(n) ? BLACK_W : WHITE_W }}
            title={`${noteName(n)} (${n})`}
            onClick={() => onKeyClick?.(n)}
          >
            {!isBlackKey(n) && n % 12 === 0 && <span className="label">{noteName(n)}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

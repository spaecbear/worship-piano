import { isBlackKey } from '../midi/messages';

export const WHITE_W = 28;
export const BLACK_W = 18;

export interface KeyLayout {
  width: number;
  notes: number[];
  x(note: number): number;
  w(note: number): number;
  contains(note: number): boolean;
}

/** Shared geometry so the falling-notes view lines up with the keyboard. */
export function keyLayout(startNote: number, keyCount = 48): KeyLayout {
  const notes = Array.from({ length: keyCount }, (_, i) => startNote + i);
  const pos = new Map<number, number>();
  let whiteIndex = 0;
  for (const n of notes) {
    if (isBlackKey(n)) pos.set(n, whiteIndex * WHITE_W - BLACK_W / 2);
    else pos.set(n, whiteIndex++ * WHITE_W);
  }
  return {
    width: whiteIndex * WHITE_W,
    notes,
    x: (n) => pos.get(n) ?? -100,
    w: (n) => (isBlackKey(n) ? BLACK_W : WHITE_W),
    contains: (n) => pos.has(n),
  };
}

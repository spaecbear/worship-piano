// Play with the computer keyboard when no piano is connected (GarageBand-style
// "musical typing"):
//   home row  A S D F G H J K L ; '   = white keys, C up to the F an octave and a half higher
//   row above W E   T Y U   O P       = black keys in between
//   Z / X                             = shift the range down / up an octave
//   Split on: number keys 1-8         = left-hand white keys C3..C4
// Keys are matched by physical position (KeyboardEvent.code), so other layouts work too.

/** [code, label, semitones above the base C] */
const MAIN: [string, string, number][] = [
  ['KeyA', 'A', 0], ['KeyW', 'W', 1], ['KeyS', 'S', 2], ['KeyE', 'E', 3], ['KeyD', 'D', 4],
  ['KeyF', 'F', 5], ['KeyT', 'T', 6], ['KeyG', 'G', 7], ['KeyY', 'Y', 8], ['KeyH', 'H', 9],
  ['KeyU', 'U', 10], ['KeyJ', 'J', 11], ['KeyK', 'K', 12], ['KeyO', 'O', 13], ['KeyL', 'L', 14],
  ['KeyP', 'P', 15], ['Semicolon', ';', 16], ['Quote', "'", 17],
];

/** Split mode: C3 D3 E3 F3 G3 A3 B3 C4 */
const SPLIT: [string, string, number][] = [
  ['Digit1', '1', 48], ['Digit2', '2', 50], ['Digit3', '3', 52], ['Digit4', '4', 53],
  ['Digit5', '5', 55], ['Digit6', '6', 57], ['Digit7', '7', 59], ['Digit8', '8', 60],
];

export const MIN_BASE = 36; // C2
export const MAX_BASE = 84; // C6

export interface KeyMap {
  notes: Map<string, number>; // key code -> MIDI note
  labels: Map<number, string>; // MIDI note -> key label (for the on-screen keyboard)
}

export function computerKeyMap(base: number, split: boolean): KeyMap {
  const notes = new Map<string, number>();
  const labels = new Map<number, string>();
  if (split) {
    for (const [code, label, note] of SPLIT) {
      notes.set(code, note);
      labels.set(note, label);
    }
  }
  for (const [code, label, offset] of MAIN) {
    const note = base + offset;
    notes.set(code, note);
    // When the ranges overlap, both labels show on the key.
    labels.set(note, labels.has(note) ? `${labels.get(note)}/${label}` : label);
  }
  return { notes, labels };
}

/**
 * Calls onNote(note, on) for key down/up, and onShift(+1/-1) for X/Z.
 * Ignores typing in form fields. Returns a cleanup fn.
 */
export function listenComputerKeyboard(
  onNote: (note: number, on: boolean) => void,
  getMap: () => KeyMap,
  onShift: (octaves: number) => void,
  /** Computer keys are off while this returns false (e.g. a real piano is connected). */
  isEnabled: () => boolean = () => true,
) {
  const held = new Map<string, number>();
  const isField = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');

  const down = (e: KeyboardEvent) => {
    if (!isEnabled() || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isField(e.target)) return;
    if (e.code === 'KeyZ' || e.code === 'KeyX') {
      onShift(e.code === 'KeyZ' ? -1 : 1);
      return;
    }
    const n = getMap().notes.get(e.code);
    if (n === undefined || held.has(e.code)) return;
    e.preventDefault(); // stop ' and / from opening browser quick-find
    held.set(e.code, n);
    onNote(n, true);
  };
  const up = (e: KeyboardEvent) => {
    const n = held.get(e.code);
    if (n === undefined) return;
    held.delete(e.code);
    onNote(n, false);
  };
  // Release everything if the window loses focus mid-press.
  const blur = () => {
    for (const n of held.values()) onNote(n, false);
    held.clear();
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', blur);
  };
}

// Lets you play with the computer keyboard when no piano is connected.
// Bottom row = C3..C4 (left hand), top row = C4..E5 (right hand).

const LOWER = ['z', 's', 'x', 'd', 'c', 'v', 'g', 'b', 'h', 'n', 'j', 'm', ','];
const UPPER = ['q', '2', 'w', '3', 'e', 'r', '5', 't', '6', 'y', '7', 'u', 'i', '9', 'o', '0', 'p'];

export function keyToNote(key: string, octaveShift = 0): number | null {
  const k = key.toLowerCase();
  let i = UPPER.indexOf(k);
  if (i >= 0) return 60 + i + octaveShift * 12;
  i = LOWER.indexOf(k);
  if (i >= 0) return 48 + i + octaveShift * 12;
  return null;
}

/** Calls onNote(note, on) for key down/up. Ignores typing in form fields. Returns a cleanup fn. */
export function listenComputerKeyboard(onNote: (note: number, on: boolean) => void, getShift: () => number) {
  const held = new Map<string, number>();
  const isField = (t: EventTarget | null) =>
    t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  const down = (e: KeyboardEvent) => {
    if (e.repeat || e.metaKey || e.ctrlKey || isField(e.target)) return;
    const n = keyToNote(e.key, getShift());
    if (n === null || held.has(e.key.toLowerCase())) return;
    held.set(e.key.toLowerCase(), n);
    onNote(n, true);
  };
  const up = (e: KeyboardEvent) => {
    const n = held.get(e.key.toLowerCase());
    if (n === undefined) return;
    held.delete(e.key.toLowerCase());
    onNote(n, false);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

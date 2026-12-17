// Pure helpers for building and describing MIDI messages.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** MIDI note number -> name, with middle C (60) = C4. */
export function noteName(note: number): string {
  return `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}

export function isBlackKey(note: number): boolean {
  return [1, 3, 6, 8, 10].includes(note % 12);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/** channel is 1-16 */
export function noteOn(channel: number, note: number, velocity: number): number[] {
  return [0x90 | (clamp(channel, 1, 16) - 1), clamp(note, 0, 127), clamp(velocity, 0, 127)];
}

export function noteOff(channel: number, note: number): number[] {
  return [0x80 | (clamp(channel, 1, 16) - 1), clamp(note, 0, 127), 0];
}

export function toHex(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}

/** Parses "90 3C 7F" / "0x90,0x3c,0x7f" / "903C7F" into bytes. Throws on bad input. */
export function parseHex(text: string): number[] {
  const cleaned = text.replace(/0x/gi, '').replace(/[,\s]+/g, ' ').trim();
  if (!cleaned) throw new Error('Enter some hex bytes');
  const tokens = cleaned.includes(' ') ? cleaned.split(' ') : cleaned.match(/.{1,2}/g) ?? [];
  return tokens.map((t) => {
    if (!/^[0-9a-f]{1,2}$/i.test(t)) throw new Error(`Not a hex byte: "${t}"`);
    return parseInt(t, 16);
  });
}

/** Human-readable description of a short MIDI message. */
export function describe(bytes: ArrayLike<number>): string {
  const status = bytes[0];
  if (status === 0xf0) {
    const ascii = Array.from(bytes)
      .slice(1, -1)
      .map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '·'))
      .join('');
    return `SysEx (${bytes.length} bytes) "${ascii}"`;
  }
  if (status >= 0xf8) return 'Realtime';
  const type = status & 0xf0;
  const ch = (status & 0x0f) + 1;
  switch (type) {
    case 0x90:
      return bytes[2] === 0
        ? `Note off ch${ch} ${noteName(bytes[1])}`
        : `Note on ch${ch} ${noteName(bytes[1])} vel ${bytes[2]}`;
    case 0x80:
      return `Note off ch${ch} ${noteName(bytes[1])}`;
    case 0xa0:
      return `Aftertouch ch${ch} ${noteName(bytes[1])} ${bytes[2]}`;
    case 0xb0:
      return `CC ch${ch} #${bytes[1]} = ${bytes[2]}`;
    case 0xc0:
      return `Program ch${ch} ${bytes[1]}`;
    case 0xd0:
      return `Channel pressure ch${ch} ${bytes[1]}`;
    case 0xe0:
      return `Pitch bend ch${ch} ${(bytes[2] << 7) | bytes[1]}`;
    default:
      return 'System';
  }
}

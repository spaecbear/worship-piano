import { noteOff, noteOn } from '../midi/messages';
import type { LightColor, LightDriver, MidiSender } from './LightDriver';

/**
 * Hypothesis 1 from the design doc: keys light on a plain note-on sent to the
 * keyboard. Color is ignored (no known color mapping yet).
 */
export type LightProtocol = 'noteon' | 'poppiano';

/**
 * Lights keys either with plain note-on (hypothesis 1) or with the POP Piano
 * SysEx used by GZUT-MIDI keyboards (Vangoa, PianoProdigy…):
 *   light: F0 4D 4C 4E 45 <note> 02 F7   ("MLNE")
 *   off:   F0 4D 4C 4E 45 <note> 00 F7
 *   all off: F0 50 00 00 00 00 00 F7
 * Source: github.com/bondimachine/open-pop-piano (community reverse-engineering).
 */
export class NoteOnDriver implements LightDriver {
  protocol: LightProtocol = 'noteon';
  get name() {
    return this.protocol === 'poppiano' ? 'POP Piano SysEx' : 'Note-on';
  }
  private lit = new Set<number>();

  constructor(
    private send: MidiSender,
    public channel = 1,
    public velocity = 127,
  ) {}

  lightKey(note: number, _color?: LightColor): void {
    if (this.protocol === 'poppiano') this.send([0xf0, 0x4d, 0x4c, 0x4e, 0x45, note, 0x02, 0xf7]);
    else this.send(noteOn(this.channel, note, this.velocity));
    this.lit.add(note);
  }

  clearKey(note: number): void {
    if (this.protocol === 'poppiano') this.send([0xf0, 0x4d, 0x4c, 0x4e, 0x45, note, 0x00, 0xf7]);
    else this.send(noteOff(this.channel, note));
    this.lit.delete(note);
  }

  clearAll(): void {
    for (const n of [...this.lit]) this.clearKey(n);
    // Also send All Notes Off (CC 123) in case the device tracked something we didn't.
    if (this.protocol === 'poppiano') this.send([0xf0, 0x50, 0, 0, 0, 0, 0, 0xf7]);
    else this.send([0xb0 | (this.channel - 1), 123, 0]);
  }

  get litKeys(): ReadonlySet<number> {
    return this.lit;
  }
}

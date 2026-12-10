import { noteOff, noteOn } from '../midi/messages';
import type { LightColor, LightDriver, MidiSender } from './LightDriver';

/**
 * Hypothesis 1 from the design doc: keys light on a plain note-on sent to the
 * keyboard. Color is ignored (no known color mapping yet).
 */
export class NoteOnDriver implements LightDriver {
  readonly name = 'Note-on';
  private lit = new Set<number>();

  constructor(
    private send: MidiSender,
    public channel = 1,
    public velocity = 127,
  ) {}

  lightKey(note: number, _color?: LightColor): void {
    this.send(noteOn(this.channel, note, this.velocity));
    this.lit.add(note);
  }

  clearKey(note: number): void {
    this.send(noteOff(this.channel, note));
    this.lit.delete(note);
  }

  clearAll(): void {
    for (const n of [...this.lit]) this.clearKey(n);
    // Also send All Notes Off (CC 123) in case the device tracked something we didn't.
    this.send([0xb0 | (this.channel - 1), 123, 0]);
  }

  get litKeys(): ReadonlySet<number> {
    return this.lit;
  }
}

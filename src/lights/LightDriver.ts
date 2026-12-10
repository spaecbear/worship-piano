// Every light output goes through a LightDriver, so the protocol can be
// swapped once the real one for the GPP-101 is confirmed (see lights.md).

export type LightColor = 'blue' | 'green' | 'white' | 'red' | string;

export interface LightDriver {
  readonly name: string;
  lightKey(note: number, color?: LightColor): void;
  clearKey(note: number): void;
  clearAll(): void;
}

/** Sends raw bytes to the selected MIDI output. */
export type MidiSender = (bytes: number[]) => void;

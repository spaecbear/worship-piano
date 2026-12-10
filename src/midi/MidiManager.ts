// Device discovery, input events, output send, and reconnect on unplug.

export interface PortInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export interface MidiEvent {
  data: Uint8Array;
  /** performance.now()-based timestamp in ms */
  timeStamp: number;
}

type Listener<T> = (v: T) => void;

export class MidiManager {
  private access: MIDIAccess | null = null;
  private input: MIDIInput | null = null;
  private output: MIDIOutput | null = null;
  private wantedInput: { id: string | null; name: string | null } = { id: null, name: null };
  private wantedOutput: { id: string | null; name: string | null } = { id: null, name: null };

  private messageListeners = new Set<Listener<MidiEvent>>();
  private changeListeners = new Set<Listener<void>>();

  sysexEnabled = false;

  async init(): Promise<void> {
    if (!navigator.requestMIDIAccess) throw new Error('Web MIDI is not available in this environment');
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: true });
      this.sysexEnabled = true;
    } catch {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.sysexEnabled = false;
    }
    this.access.onstatechange = () => this.reconcile();
    this.reconcile();
  }

  listInputs(): PortInfo[] {
    return this.access ? [...this.access.inputs.values()].map(info) : [];
  }

  listOutputs(): PortInfo[] {
    return this.access ? [...this.access.outputs.values()].map(info) : [];
  }

  get currentInputId() {
    return this.input?.state === 'connected' ? this.input.id : null;
  }

  get currentOutputId() {
    return this.output?.state === 'connected' ? this.output.id : null;
  }

  get hasOutput() {
    return this.currentOutputId !== null;
  }

  selectInput(id: string | null, name: string | null = null) {
    this.wantedInput = { id, name };
    this.reconcile();
  }

  selectOutput(id: string | null, name: string | null = null) {
    this.wantedOutput = { id, name };
    this.reconcile();
  }

  send(bytes: number[]): void {
    if (!this.output || this.output.state !== 'connected') throw new Error('No MIDI output connected');
    if (bytes[0] === 0xf0 && !this.sysexEnabled) throw new Error('SysEx permission was not granted');
    this.output.send(bytes);
  }

  onMessage(fn: Listener<MidiEvent>) {
    this.messageListeners.add(fn);
    return () => this.messageListeners.delete(fn);
  }

  /** Fires when ports appear/disappear or the selected port changes. */
  onChange(fn: Listener<void>) {
    this.changeListeners.add(fn);
    return () => this.changeListeners.delete(fn);
  }

  /**
   * Re-binds to the wanted ports. Matches by id first, then by name, since some
   * OSes hand out a new id when a USB device is replugged.
   */
  private reconcile() {
    if (!this.access) return;
    const nextIn = findPort([...this.access.inputs.values()], this.wantedInput);
    if (nextIn !== this.input) {
      if (this.input) this.input.onmidimessage = null;
      this.input = nextIn;
      if (this.input) {
        this.input.onmidimessage = (e) => {
          if (!e.data) return;
          const evt = { data: e.data, timeStamp: e.timeStamp };
          this.messageListeners.forEach((l) => l(evt));
        };
      }
    }
    this.output = findPort([...this.access.outputs.values()], this.wantedOutput);
    this.changeListeners.forEach((l) => l());
  }
}

function info(p: MIDIPort): PortInfo {
  return { id: p.id, name: p.name ?? '(unnamed)', manufacturer: p.manufacturer ?? '', state: p.state };
}

function findPort<T extends MIDIPort>(
  ports: T[],
  wanted: { id: string | null; name: string | null },
): T | null {
  const live = ports.filter((p) => p.state === 'connected');
  if (wanted.id) {
    const byId = live.find((p) => p.id === wanted.id);
    if (byId) return byId;
  }
  if (wanted.name) {
    const byName = live.find((p) => p.name === wanted.name);
    if (byName) return byName;
  }
  return null;
}

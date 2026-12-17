import type { PortInfo } from '../midi/MidiManager';
import { noteName } from '../midi/messages';

interface Props {
  inputs: PortInfo[];
  outputs: PortInfo[];
  inputId: string | null;
  outputId: string | null;
  wantedInputName: string | null;
  wantedOutputName: string | null;
  startNote: number;
  octaves: number;
  sysexEnabled: boolean;
  onInput(p: PortInfo | null): void;
  onOutput(p: PortInfo | null): void;
  onStartNote(n: number): void;
  onOctaves(o: number): void;
}

export function DevicePanel(p: Props) {
  const pick = (list: PortInfo[], id: string) => list.find((x) => x.id === id) ?? null;
  return (
    <section className="panel">
      <h2>Connect</h2>
      <label>
        Input
        <select value={p.inputId ?? ''} onChange={(e) => p.onInput(pick(p.inputs, e.target.value))}>
          <option value="">— none —</option>
          {p.inputs.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <Status connected={!!p.inputId} wanted={p.wantedInputName} />
      </label>
      <label>
        Output
        <select value={p.outputId ?? ''} onChange={(e) => p.onOutput(pick(p.outputs, e.target.value))}>
          <option value="">— none —</option>
          {p.outputs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <Status connected={!!p.outputId} wanted={p.wantedOutputName} />
      </label>
      <label>
        Keys
        <select value={p.octaves} onChange={(e) => p.onOctaves(Number(e.target.value))}>
          {[2, 3, 4, 5, 6, 7].map((o) => (
            <option key={o} value={o}>
              {o} octaves ({o * 12} keys){o === 2 ? ': one GPP-101' : o === 4 ? ': two linked GPP-101s' : ''}
            </option>
          ))}
        </select>
      </label>
      <label>
        Lowest key
        <select value={p.startNote} onChange={(e) => p.onStartNote(Number(e.target.value))}>
          {Array.from({ length: 8 }, (_, i) => 12 + i * 12).map((n) => (
            <option key={n} value={n}>
              {noteName(n)} ({n})
            </option>
          ))}
        </select>
      </label>
      <p className="hint">
        {p.inputs.length} input(s), {p.outputs.length} output(s) found. SysEx {p.sysexEnabled ? 'enabled' : 'not granted'}.
        Range: {noteName(p.startNote)}–{noteName(p.startNote + p.octaves * 12 - 1)}. Songs and lessons that need more keys are fitted to this range.
        Selection is remembered and reconnects automatically when the keyboard is replugged.
      </p>
    </section>
  );
}

function Status({ connected, wanted }: { connected: boolean; wanted: string | null }) {
  if (connected) return <span className="status ok">connected</span>;
  if (wanted) return <span className="status wait">waiting for “{wanted}”</span>;
  return null;
}

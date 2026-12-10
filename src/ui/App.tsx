import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MidiManager, type PortInfo } from '../midi/MidiManager';
import { NoteOnDriver } from '../lights/NoteOnDriver';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../store/settings';
import { Keyboard } from './Keyboard';
import { DevicePanel } from './DevicePanel';
import { MidiMonitor, type LogEntry } from './MidiMonitor';
import { LightBench } from './LightBench';

const MAX_LOG = 300;

export function App() {
  const midi = useMemo(() => new MidiManager(), []);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ports, setPorts] = useState<{ inputs: PortInfo[]; outputs: PortInfo[] }>({ inputs: [], outputs: [] });
  const [current, setCurrent] = useState<{ in: string | null; out: string | null }>({ in: null, out: null });
  const [pressed, setPressed] = useState<Set<number>>(new Set());
  const [log, setLog] = useState<LogEntry[]>([]);
  const [litVersion, setLitVersion] = useState(0);
  const logId = useRef(0);

  const addLog = useCallback((dir: 'in' | 'out', bytes: number[], time = performance.now()) => {
    setLog((l) => [{ id: logId.current++, time, dir, bytes }, ...l].slice(0, MAX_LOG));
  }, []);

  const send = useCallback(
    (bytes: number[]) => {
      midi.send(bytes);
      addLog('out', bytes);
    },
    [midi, addLog],
  );

  const driver = useMemo(() => new NoteOnDriver(send), [send]);

  // Startup: load settings, open MIDI, bind remembered ports.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = await loadSettings();
      if (cancelled) return;
      setSettings(s);
      driver.channel = s.lightChannel;
      driver.velocity = s.lightVelocity;
      try {
        await midi.init();
        midi.selectInput(s.inputId, s.inputName);
        midi.selectOutput(s.outputId, s.outputName);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [midi, driver]);

  useEffect(() => {
    const offChange = midi.onChange(() => {
      setPorts({ inputs: midi.listInputs(), outputs: midi.listOutputs() });
      setCurrent({ in: midi.currentInputId, out: midi.currentOutputId });
      if (!midi.currentInputId) setPressed(new Set());
    });
    const offMsg = midi.onMessage(({ data, timeStamp }) => {
      const bytes = Array.from(data);
      if (bytes[0] < 0xf8) addLog('in', bytes, timeStamp); // skip clock/active-sensing noise
      const type = bytes[0] & 0xf0;
      if (type === 0x90 || type === 0x80) {
        const on = type === 0x90 && bytes[2] > 0;
        setPressed((prev) => {
          const next = new Set(prev);
          on ? next.add(bytes[1]) : next.delete(bytes[1]);
          return next;
        });
      }
    });
    return () => {
      offChange();
      offMsg();
    };
  }, [midi, addLog]);

  const update = (patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...(s ?? DEFAULT_SETTINGS), ...patch };
      saveSettings(next);
      return next;
    });
  };

  const toggleLight = (note: number) => {
    if (!midi.hasOutput) return;
    try {
      driver.litKeys.has(note) ? driver.clearKey(note) : driver.lightKey(note);
      setLitVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!settings) return <div className="loading">Loading…</div>;

  return (
    <div className="app">
      <header>
        <h1>Worship Piano Trainer</h1>
        {error && <span className="warn">{error}</span>}
      </header>

      <Keyboard
        startNote={settings.startNote}
        pressed={pressed}
        lit={new Set(driver.litKeys)}
        onKeyClick={toggleLight}
        key={litVersion /* re-render on light changes */}
      />

      <div className="columns">
        <div className="col">
          <DevicePanel
            inputs={ports.inputs}
            outputs={ports.outputs}
            inputId={current.in}
            outputId={current.out}
            wantedInputName={settings.inputName}
            wantedOutputName={settings.outputName}
            startNote={settings.startNote}
            sysexEnabled={midi.sysexEnabled}
            onInput={(p) => {
              midi.selectInput(p?.id ?? null, p?.name ?? null);
              update({ inputId: p?.id ?? null, inputName: p?.name ?? null });
            }}
            onOutput={(p) => {
              midi.selectOutput(p?.id ?? null, p?.name ?? null);
              update({ outputId: p?.id ?? null, outputName: p?.name ?? null });
            }}
            onStartNote={(n) => update({ startNote: n })}
          />
          <LightBench
            driver={driver}
            startNote={settings.startNote}
            connected={!!current.out}
            send={(b) => {
              send(b);
            }}
            onLitChange={() => {
              setLitVersion((v) => v + 1);
              if (driver.channel !== settings.lightChannel || driver.velocity !== settings.lightVelocity)
                update({ lightChannel: driver.channel, lightVelocity: driver.velocity });
            }}
          />
        </div>
        <div className="col">
          <MidiMonitor log={log} onClear={() => setLog([])} />
        </div>
      </div>
    </div>
  );
}

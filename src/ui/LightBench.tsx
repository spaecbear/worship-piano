import { useEffect, useRef, useState } from 'react';
import { noteName, noteOff, noteOn, parseHex } from '../midi/messages';
import type { LightProtocol, NoteOnDriver } from '../lights/NoteOnDriver';

interface Props {
  driver: NoteOnDriver;
  startNote: number;
  keyCount: number;
  connected: boolean;
  send(bytes: number[]): void;
  onLitChange(): void;
}

export function LightBench({ driver, startNote, keyCount, connected, send, onLitChange }: Props) {
  const [note, setNote] = useState(startNote + 12);
  const [channel, setChannel] = useState(driver.channel);
  const [velocity, setVelocity] = useState(driver.velocity);
  const [protocol, setProtocol] = useState<LightProtocol>(driver.protocol);
  const [hex, setHex] = useState('90 3C 7F');
  const [error, setError] = useState<string | null>(null);
  const [sweepMs, setSweepMs] = useState(250);
  const [sweeping, setSweeping] = useState(false);
  const sweepTimer = useRef<number | null>(null);

  useEffect(() => {
    driver.channel = channel;
    driver.velocity = velocity;
    if (driver.protocol !== protocol) {
      driver.clearAll();
      driver.protocol = protocol;
      onLitChange();
    }
  }, [driver, channel, velocity, protocol]);

  useEffect(() => () => stopSweep(), []);

  const run = (fn: () => void) => {
    try {
      setError(null);
      fn();
      onLitChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  function stopSweep() {
    if (sweepTimer.current !== null) clearInterval(sweepTimer.current);
    sweepTimer.current = null;
    setSweeping(false);
  }

  function startSweep() {
    stopSweep();
    let i = 0;
    setSweeping(true);
    sweepTimer.current = window.setInterval(() => {
      run(() => {
        if (i > 0) driver.clearKey(startNote + i - 1);
        if (i >= keyCount) {
          stopSweep();
          return;
        }
        driver.lightKey(startNote + i);
        i++;
      });
    }, sweepMs);
  }

  /** Sweep the first key on every channel 1-16 — the design doc's first light test. */
  function channelScan() {
    run(() => {
      for (let ch = 1; ch <= 16; ch++) send(noteOn(ch, note, velocity));
    });
    setTimeout(() => run(() => { for (let ch = 1; ch <= 16; ch++) send(noteOff(ch, note)); }), 1500);
  }

  return (
    <section className="panel">
      <h2>Light test bench</h2>
      {!connected && <p className="warn">Select an output to send messages.</p>}
      <div className="grid">
        <label>
          Light protocol
          <select value={protocol} onChange={(e) => setProtocol(e.target.value as LightProtocol)}>
            <option value="noteon">Note-on (channel + velocity)</option>
            <option value="poppiano">POP Piano SysEx (PianoProdigy, Vangoa…)</option>
          </select>
        </label>
        <label>
          Key
          <input type="number" min={0} max={127} value={note} onChange={(e) => setNote(Number(e.target.value))} />
          <span className="hint">{noteName(note)}</span>
        </label>
        <label>
          Channel
          <select value={channel} onChange={(e) => setChannel(Number(e.target.value))}>
            {Array.from({ length: 16 }, (_, i) => i + 1).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Velocity
          <input type="number" min={0} max={127} value={velocity} onChange={(e) => setVelocity(Number(e.target.value))} />
        </label>
      </div>
      <div className="buttons">
        <button disabled={!connected} onClick={() => run(() => driver.lightKey(note))}>Light key</button>
        <button disabled={!connected} onClick={() => run(() => driver.clearKey(note))}>Unlight key</button>
        <button disabled={!connected} onClick={() => run(() => driver.clearAll())}>Clear all</button>
        <button disabled={!connected} onClick={channelScan} title="Note-on on channels 1–16 for 1.5 s">
          Try all channels
        </button>
      </div>
      <div className="buttons">
        <label className="inline">
          Sweep step (ms)
          <input type="number" min={30} max={2000} value={sweepMs} onChange={(e) => setSweepMs(Number(e.target.value))} />
        </label>
        {sweeping ? (
          <button onClick={() => { stopSweep(); run(() => driver.clearAll()); }}>Stop sweep</button>
        ) : (
          <button disabled={!connected} onClick={startSweep}>Sweep {keyCount} keys{protocol === 'noteon' ? ` on ch ${channel}` : ''}</button>
        )}
      </div>
      <label>
        Raw hex (SysEx allowed, e.g. F0 7E 7F 06 01 F7)
        <div className="buttons">
          <input className="hex-input" value={hex} onChange={(e) => setHex(e.target.value)} />
          <button disabled={!connected} onClick={() => run(() => send(parseHex(hex)))}>Send</button>
        </div>
      </label>
      {error && <p className="warn">{error}</p>}
      <p className="hint">Click any on-screen key to toggle its light through the current driver ({driver.name}).</p>
    </section>
  );
}

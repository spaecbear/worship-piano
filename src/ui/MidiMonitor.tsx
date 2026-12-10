import { describe, toHex } from '../midi/messages';

export interface LogEntry {
  id: number;
  time: number;
  dir: 'in' | 'out';
  bytes: number[];
}

export function MidiMonitor({ log, onClear }: { log: LogEntry[]; onClear(): void }) {
  return (
    <section className="panel monitor">
      <h2>
        MIDI monitor <button onClick={onClear}>Clear</button>
      </h2>
      <div className="log">
        {log.length === 0 && <div className="hint">Press a key on the keyboard…</div>}
        {log.map((e) => (
          <div key={e.id} className={`row ${e.dir}`}>
            <span className="t">{(e.time / 1000).toFixed(3)}s</span>
            <span className="d">{e.dir === 'in' ? '◀ in ' : '▶ out'}</span>
            <span className="hex">{toHex(e.bytes)}</span>
            <span className="desc">{describe(e.bytes)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

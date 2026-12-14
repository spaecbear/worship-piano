import { useState } from 'react';
import { describe, toHex } from '../midi/messages';

export interface LogEntry {
  id: number;
  time: number;
  dir: 'in' | 'out';
  bytes: number[];
}

/** Plain-text log, oldest first, ready to paste into a chat or issue. */
export function logText(log: LogEntry[], header: string): string {
  const rows = [...log]
    .reverse()
    .map((e) => `${(e.time / 1000).toFixed(3)}s  ${e.dir === 'in' ? 'in ' : 'out'}  ${toHex(e.bytes)}  ${describe(e.bytes)}`);
  return [header, `${log.length} messages`, '', ...rows].join('\n');
}

export function MidiMonitor({ log, onClear, header }: { log: LogEntry[]; onClear(): void; header: string }) {
  const [status, setStatus] = useState('');
  const flash = (msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus(''), 2000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(logText(log, header));
      flash('Copied');
    } catch {
      flash('Copy failed, use Save');
    }
  };
  const save = () => {
    const blob = new Blob([logText(log, header)], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `midi-log-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    flash('Saved');
  };
  return (
    <section className="panel monitor">
      <h2>
        MIDI monitor <button onClick={copy} disabled={!log.length}>Copy</button>{' '}
        <button onClick={save} disabled={!log.length}>Save .txt</button>{' '}
        <button onClick={onClear}>Clear</button> <span className="hint">{status}</span>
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

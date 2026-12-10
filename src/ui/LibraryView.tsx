import { useRef, useState } from 'react';
import type { RunRecord } from '../store/library';
import { buildSong, defaultHands, parseMidi, type MidiDraft } from '../songs/midiImport';
import type { Hand, Song } from '../songs/types';
import { noteName } from '../midi/messages';

interface Props {
  songs: Song[];
  history: RunRecord[];
  onOpen(song: Song): void;
  onAdd(song: Song): void;
  onDelete(song: Song): void;
}

export function LibraryView({ songs, history, onOpen, onAdd, onDelete }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<MidiDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      setDraft(parseMidi(await f.arrayBuffer(), f.name));
    } catch (e) {
      setError(`Could not read ${f.name}: ${(e as Error).message}`);
    }
    if (fileInput.current) fileInput.current.value = '';
  }

  return (
    <div className="library">
      <div className="toolbar">
        <h2>Song library</h2>
        <button className="primary" onClick={() => fileInput.current?.click()}>Import MIDI…</button>
        <input ref={fileInput} type="file" accept=".mid,.midi" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        {error && <span className="warn">{error}</span>}
      </div>
      {draft && (
        <ImportDialog
          draft={draft}
          onCancel={() => setDraft(null)}
          onSave={(song) => {
            onAdd(song);
            setDraft(null);
          }}
        />
      )}
      <table className="songs">
        <thead>
          <tr>
            <th>Song</th>
            <th>Key</th>
            <th>Tempo</th>
            <th>Last practiced</th>
            <th>Best</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {songs.map((s) => {
            const runs = history.filter((r) => r.songId === s.id);
            const last = runs[runs.length - 1];
            const best = runs.reduce((m, r) => Math.max(m, r.accuracy), 0);
            return (
              <tr key={s.id}>
                <td>
                  <button className="link" onClick={() => onOpen(s)}>{s.title}</button>
                  {s.source === 'builtin' && <span className="tag">built in</span>}
                </td>
                <td>{s.key ?? '—'}</td>
                <td>{s.bpm} bpm</td>
                <td>{last ? new Date(last.date).toLocaleDateString() : '—'}</td>
                <td>{runs.length ? `${Math.round(best * 100)}%` : '—'}</td>
                <td className="actions">
                  <button onClick={() => onOpen(s)}>Practice</button>
                  {s.source !== 'builtin' && (
                    <button onClick={() => confirm(`Delete "${s.title}"?`) && onDelete(s)}>Delete</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db'];

function ImportDialog({ draft, onCancel, onSave }: { draft: MidiDraft; onCancel(): void; onSave(s: Song): void }) {
  const [title, setTitle] = useState(draft.title);
  const [key, setKey] = useState('');
  const [hands, setHands] = useState(defaultHands(draft));
  const anyAssigned = hands.some(Boolean);

  return (
    <section className="panel dialog">
      <h2>Import “{draft.title}”</h2>
      <div className="grid">
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Key
          <select value={key} onChange={(e) => setKey(e.target.value)}>
            <option value="">—</option>
            {KEYS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Tempo
          <span>{draft.bpm} bpm, {draft.beatsPerMeasure} beats/measure</span>
        </label>
      </div>
      <table className="songs">
        <thead>
          <tr>
            <th>Track</th>
            <th>Notes</th>
            <th>Range</th>
            <th>Hand</th>
          </tr>
        </thead>
        <tbody>
          {draft.tracks.map((t, i) => (
            <tr key={i}>
              <td>{t.name} <span className="hint">ch {t.channel}</span></td>
              <td>{t.noteCount}</td>
              <td>{noteName(t.lowest)}–{noteName(t.highest)}</td>
              <td>
                <select
                  value={hands[i] ?? ''}
                  onChange={(e) => {
                    const next = [...hands];
                    next[i] = (e.target.value || null) as Hand | 'split' | null;
                    setHands(next);
                  }}
                >
                  <option value="R">Right hand</option>
                  <option value="L">Left hand</option>
                  <option value="split">Split at middle C</option>
                  <option value="">Ignore</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="buttons">
        <button
          className="primary"
          disabled={!anyAssigned || !title.trim()}
          onClick={() => onSave({ ...buildSong(draft, hands, title.trim()), key: key || undefined })}
        >
          Add to library
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </section>
  );
}

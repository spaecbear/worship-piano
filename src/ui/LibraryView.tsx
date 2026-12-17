import { useRef, useState } from 'react';
import type { RunRecord } from '../store/library';
import { buildSong, type HandChoice, type ImportDraft } from '../songs/draft';
import { IMPORT_ACCEPT, importFile } from '../songs/importFile';
import type { Song } from '../songs/types';
import { noteName } from '../midi/messages';
import { downloadMidi } from '../songs/midiExport';

interface Props {
  songs: Song[];
  history: RunRecord[];
  onOpen(song: Song): void;
  onAdd(song: Song): void;
  onDelete(song: Song): void;
}

export function LibraryView({ songs, history, onOpen, onAdd, onDelete }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      setDraft(await importFile(f));
    } catch (e) {
      setError(`Could not read ${f.name}: ${(e as Error).message}`);
    }
    if (fileInput.current) fileInput.current.value = '';
  }

  return (
    <div className="library">
      <div className="toolbar">
        <h2>Song library</h2>
        <button className="primary" onClick={() => fileInput.current?.click()}>Import song…</button>
        <input ref={fileInput} type="file" accept={IMPORT_ACCEPT} hidden onChange={(e) => onFile(e.target.files?.[0])} />
        <span className="hint">MIDI, MusicXML (.musicxml/.mxl) or chord chart (ChordPro .cho / chords-over-lyrics .txt)</span>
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
                  <span className="tag">{SOURCE_LABEL[s.source]}</span>
                </td>
                <td>{s.key ?? '—'}</td>
                <td>{s.bpm} bpm</td>
                <td>{last ? new Date(last.date).toLocaleDateString() : '—'}</td>
                <td>{runs.length ? `${Math.round(best * 100)}%` : '—'}</td>
                <td className="actions">
                  <button onClick={() => onOpen(s)}>Practice</button>
                  <button onClick={() => downloadMidi(s)} title="Download as a MIDI file">.mid</button>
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

const SOURCE_LABEL: Record<Song['source'], string> = {
  builtin: 'built in',
  midi: 'MIDI',
  musicxml: 'MusicXML',
  chordpro: 'chord chart',
  recorded: 'recorded',
};

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Am', 'Em', 'Bm', 'Dm', 'Gm', 'F#m'];

function ImportDialog({ draft, onCancel, onSave }: { draft: ImportDraft; onCancel(): void; onSave(s: Song): void }) {
  const [title, setTitle] = useState(draft.title);
  const [key, setKey] = useState(draft.key ?? '');
  const [hands, setHands] = useState<HandChoice[]>(draft.defaultHands);
  const canSave = hands.some(Boolean) || !!draft.chords?.length;
  const keyOptions = draft.key && !KEYS.includes(draft.key) ? [draft.key, ...KEYS] : KEYS;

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
            {keyOptions.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Tempo
          <span>{draft.bpm} bpm, {draft.beatsPerMeasure} beats/measure</span>
        </label>
        {!!draft.chords?.length && (
          <label>
            Chord symbols
            <span>{draft.chords.length} ({[...new Set(draft.chords.map((c) => c.name))].slice(0, 8).join(' ')}…)</span>
          </label>
        )}
      </div>
      {draft.source === 'chordpro' && (
        <p className="hint">
          Chord charts have no melody or timing: each chord gets one measure and plays in chord-chart mode. Add
          {' {beats_per_chord: 2}'} to the file to change that.
        </p>
      )}
      {draft.tracks.length > 0 && <table className="songs">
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
              <td>{t.name} <span className="hint">{t.detail}</span></td>
              <td>{t.noteCount}</td>
              <td>{noteName(t.lowest)}–{noteName(t.highest)}</td>
              <td>
                <select
                  value={hands[i] ?? ''}
                  onChange={(e) => {
                    const next = [...hands];
                    next[i] = (e.target.value || null) as HandChoice;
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
      </table>}
      <div className="buttons">
        <button
          className="primary"
          disabled={!canSave || !title.trim()}
          onClick={() => onSave(buildSong(draft, hands, title.trim(), key || undefined))}
        >
          Add to library
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { click, playNote } from '../engine/audio';
import { noteName } from '../midi/messages';
import { downloadMidi } from '../songs/midiExport';
import { Recorder, recordingToSong, type Grid, type RecordedNote } from '../songs/record';
import { measureCount, type Song } from '../songs/types';
import { Keyboard } from './Keyboard';

interface Props {
  startNote: number;
  keyCount: number;
  pressed: ReadonlySet<number>;
  subscribeNotes(fn: (note: number, on: boolean) => void): () => void;
  onKeyDown(note: number): void;
  onKeyUp(note: number): void;
  keyLabels?: ReadonlyMap<number, string>;
  soundOn: boolean;
  onSave(song: Song): void;
}

type Phase = 'setup' | 'countin' | 'recording' | 'review';
const KEYS = ['', 'C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab', 'Am', 'Em', 'Bm', 'Dm'];

export function RecordView(p: Props) {
  const [phase, setPhase] = useState<Phase>('setup');
  const [title, setTitle] = useState('');
  const [bpm, setBpm] = useState(72);
  const [beatsPerMeasure, setBeatsPerMeasure] = useState(4);
  const [metronome, setMetronome] = useState(true);
  const [grid, setGrid] = useState<Grid>(0.5);
  const [splitAt, setSplitAt] = useState(60);
  const [key, setKey] = useState('');
  const [position, setPosition] = useState(0);
  const [notes, setNotes] = useState<RecordedNote[]>([]);
  const [saved, setSaved] = useState(false);
  const recorder = useRef<Recorder | null>(null);
  const cfg = useRef({ metronome, beatsPerMeasure });
  cfg.current = { metronome, beatsPerMeasure };

  // Feed key presses into the recorder while counting in or recording.
  useEffect(
    () =>
      p.subscribeNotes((note, on) => {
        const r = recorder.current;
        if (!r) return;
        on ? r.noteOn(note, performance.now()) : r.noteOff(note, performance.now());
      }),
    [p.subscribeNotes],
  );

  // Clock: count-in, metronome clicks, position display.
  useEffect(() => {
    if (phase !== 'countin' && phase !== 'recording') return;
    let raf = 0;
    let lastBeat = -Infinity;
    const tick = () => {
      const r = recorder.current;
      if (!r) return;
      const beat = r.beatAt(performance.now());
      const whole = Math.floor(beat);
      if (whole > lastBeat) {
        lastBeat = whole;
        const inMeasure = ((whole % cfg.current.beatsPerMeasure) + cfg.current.beatsPerMeasure) % cfg.current.beatsPerMeasure;
        if (whole < 0 || cfg.current.metronome) click(inMeasure === 0);
        if (whole >= 0) setPhase('recording');
      }
      setPosition(beat);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const start = () => {
    const countIn = beatsPerMeasure; // one measure
    recorder.current = new Recorder(performance.now() + (countIn * 60000) / bpm, bpm);
    setNotes([]);
    setSaved(false);
    setPhase('countin');
  };

  const stop = () => {
    const r = recorder.current;
    if (!r) return;
    r.stop(performance.now());
    setNotes([...r.notes]);
    recorder.current = null;
    setPhase('review');
  };

  // Recomputed live, so snapping and the hand split can be changed after recording.
  const song = useMemo(
    () => (phase === 'review' ? recordingToSong(notes, { title, bpm, beatsPerMeasure, grid, splitAt, key }) : null),
    [phase, notes, title, bpm, beatsPerMeasure, grid, splitAt, key],
  );

  const playback = () => {
    if (!song) return;
    const spb = 60 / song.bpm;
    for (const n of song.notes) setTimeout(() => playNote(n.pitch, n.lengthBeats * spb, 80), n.startBeat * spb * 1000);
  };

  const recording = phase === 'countin' || phase === 'recording';
  const measure = Math.floor(position / beatsPerMeasure) + 1;
  const beatInMeasure = Math.floor(((position % beatsPerMeasure) + beatsPerMeasure) % beatsPerMeasure) + 1;

  return (
    <div className="record">
      <div className="toolbar">
        <h2>Record a song</h2>
        <span className="hint">Play a song and save it to your library, the quickest way to add your own arrangements.</span>
      </div>

      <section className="panel">
        <div className="grid wrap">
          <label>
            Title
            <input value={title} placeholder="My recording" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            Tempo (bpm)
            <input type="number" min={30} max={200} value={bpm} disabled={recording} onChange={(e) => setBpm(Math.max(30, Math.min(200, Number(e.target.value) || 72)))} />
          </label>
          <label>
            Time
            <select value={beatsPerMeasure} disabled={recording} onChange={(e) => setBeatsPerMeasure(Number(e.target.value))}>
              <option value={4}>4/4</option>
              <option value={3}>3/4</option>
              <option value={2}>2/4</option>
              <option value={6}>6/4</option>
            </select>
          </label>
          <label>
            Key
            <select value={key} onChange={(e) => setKey(e.target.value)}>
              {KEYS.map((k) => (
                <option key={k} value={k}>{k || '—'}</option>
              ))}
            </select>
          </label>
          <label>
            Snap to
            <select value={grid} onChange={(e) => setGrid(Number(e.target.value) as Grid)}>
              <option value={0}>Off (exactly as played)</option>
              <option value={0.5}>Eighth notes</option>
              <option value={0.25}>Sixteenth notes</option>
            </select>
          </label>
          <label>
            Right hand from
            <select value={splitAt} onChange={(e) => setSplitAt(Number(e.target.value))}>
              {[53, 55, 57, 59, 60, 62, 64].map((n) => (
                <option key={n} value={n}>{noteName(n)}{n === 60 ? ' (middle C)' : ''}</option>
              ))}
            </select>
          </label>
          <label className="inline">
            <input type="checkbox" checked={metronome} onChange={(e) => setMetronome(e.target.checked)} /> Metronome while recording
          </label>
        </div>

        <div className="buttons record-buttons">
          {!recording && (
            <button className="primary rec" onClick={start}>
              ● {phase === 'review' ? 'Record again' : 'Record'}
            </button>
          )}
          {recording && <button className="primary rec on" onClick={stop}>■ Stop</button>}
          {phase === 'countin' && <span className="big">Count-in: {Math.ceil(-position)}…</span>}
          {phase === 'recording' && (
            <span className="big">
              <span className="rec-dot" /> Measure {measure}, beat {beatInMeasure}
            </span>
          )}
          {phase === 'setup' && <span className="hint">You get one measure of count-in. Play, then press Stop.</span>}
        </div>
      </section>

      <Keyboard startNote={p.startNote} keyCount={p.keyCount} pressed={p.pressed} keyLabels={p.keyLabels} onKeyDown={p.onKeyDown} onKeyUp={p.onKeyUp} />

      {phase === 'review' && (
        <section className="panel">
          {song ? (
            <>
              <h2>Your recording</h2>
              <p>
                {song.notes.length} notes over {measureCount(song)} measures:{' '}
                {song.notes.filter((n) => n.hand === 'R').length} right hand, {song.notes.filter((n) => n.hand === 'L').length} left hand.
                You can still change Snap to and Right hand from above.
              </p>
              <div className="buttons">
                <button onClick={playback}>▶ Play back</button>
                <button
                  className="primary"
                  disabled={saved}
                  onClick={() => {
                    p.onSave(song);
                    setSaved(true);
                  }}
                >
                  {saved ? 'Saved ✓' : 'Save to library'}
                </button>
                <button onClick={() => downloadMidi(song)}>Download .mid</button>
                <button onClick={() => setPhase('setup')}>Discard</button>
              </div>
            </>
          ) : (
            <p className="warn">Nothing was recorded. Check the keyboard is connected (or use the computer keys) and try again.</p>
          )}
        </section>
      )}
    </div>
  );
}

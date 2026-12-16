import { useEffect, useMemo, useRef, useState } from 'react';
import { PracticeEngine, type PracticeOptions, type RunResult } from '../engine/PracticeEngine';
import { click, playNote } from '../engine/audio';
import type { LightDriver } from '../lights/LightDriver';
import type { RunRecord } from '../store/library';
import { measureCount, type Song } from '../songs/types';
import { transposeSong, semitonesBetween } from '../songs/transpose';
import { chordChartSong, type ChartStyle } from '../songs/chordChart';
import { transposeKey } from '../songs/chords';
import { ChordChart, chordIndexAt } from './ChordChart';
import { fitToRange } from '../songs/fitRange';
import type { Lesson } from '../course/lessons';
import { FallingNotes, type FallingNotesHandle } from './FallingNotes';
import { Keyboard, type KeyMark } from './Keyboard';

interface Props {
  song: Song;
  startNote: number;
  keyCount: number;
  pressed: ReadonlySet<number>;
  subscribeNotes(fn: (note: number, on: boolean) => void): () => void;
  onKeyDown(note: number): void;
  onKeyUp(note: number): void;
  driver: LightDriver;
  hasOutput: boolean;
  soundOn: boolean;
  history: RunRecord[];
  onRun(record: RunRecord): void;
  onBack(): void;
  backLabel?: string;
  /** Computer-keyboard letters to print on the keys (when no piano is connected). */
  keyLabels?: ReadonlyMap<number, string>;
  /** When set, the view runs a course lesson: options are fixed and extra guidance is shown. */
  lesson?: Lesson;
  /** Whether the lesson's flashing keys are still on (first few runs). */
  flashOn?: boolean;
}

const DEFAULT_OPTS: PracticeOptions = { mode: 'wait', hands: 'right', tempo: 70, loop: null };

const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

/** How long a repeated key goes dark (at least; longer while it is still held) before lighting again. */
const REPEAT_BLINK_MS = 250;
/** Advanced mode: how long a correct key stays lit (at least; longer while held), a wrong key shows red, and a hint shows. */
const OK_MS = 350;
const WRONG_MS = 350;
const HINT_MS = 2000;

function loadAdvanced(): boolean {
  try {
    return localStorage.getItem('practice.advanced') === '1';
  } catch {
    return false;
  }
}

export function PracticeView(p: Props) {
  const hasChords = !!p.song.chords?.length;
  const chartOnly = p.song.notes.length === 0;
  const [transpose, setTranspose] = useState(0);
  const [chartMode, setChartMode] = useState(chartOnly);
  const lesson = p.lesson;
  const [chartStyle, setChartStyle] = useState<ChartStyle>('pad');
  const [chordIdx, setChordIdx] = useState(-1);
  // Transpose, optionally switch to chord-chart notes, then fit to the keys this keyboard has.
  const fit = useMemo(() => {
    const t = transposeSong(p.song, transpose);
    const s = chartMode && hasChords ? chordChartSong(t, chartStyle) : t;
    return fitToRange(s, p.startNote, p.startNote + p.keyCount - 1);
  }, [p.song, transpose, chartMode, chartStyle, hasChords, p.startNote, p.keyCount]);
  const song = fit.song;

  const [opts, setOpts] = useState<PracticeOptions>(lesson?.options ?? DEFAULT_OPTS);
  const [playing, setPlaying] = useState(false);
  const [metronome, setMetronome] = useState(!!lesson?.metronome);
  const [fingers, setFingers] = useState<Map<number, string>>(new Map());
  const [loopOn, setLoopOn] = useState(false);
  const [loopFrom, setLoopFrom] = useState(1);
  const [loopTo, setLoopTo] = useState(Math.min(4, measureCount(song)));
  const [marks, setMarks] = useState<Map<number, KeyMark>>(new Map());
  // Advanced: no lights for what's next; keys light only to confirm a correct note.
  const [advanced, setAdvancedState] = useState(loadAdvanced);
  const setAdvanced = (on: boolean) => {
    setAdvancedState(on);
    try {
      localStorage.setItem('practice.advanced', on ? '1' : '0');
    } catch {
      /* ignore */
    }
  };
  const [showNotes, setShowNotes] = useState(false);
  const [hints, setHints] = useState(0);
  const advancedRef = useRef(advanced);
  advancedRef.current = advanced;
  const hintsRef = useRef(0);
  hintsRef.current = hints;
  const okUntil = useRef(new Map<number, number>());
  const wrongUntil = useRef(new Map<number, number>());
  const hintUntil = useRef(0);
  const showHint = () => {
    hintUntil.current = performance.now() + HINT_MS;
    setHints((h) => h + 1);
  };
  const [live, setLive] = useState<RunResult>({ accuracy: 0, hits: 0, misses: 0, wrong: 0 });
  const [lastRun, setLastRun] = useState<RunResult | null>(null);
  const canvas = useRef<FallingNotesHandle>(null);

  // Refs so the animation loop and engine callbacks always see current values.
  const cfg = useRef({ metronome, soundOn: p.soundOn, opts, onRun: p.onRun, isLesson: false });
  cfg.current = { metronome, soundOn: p.soundOn, opts, onRun: p.onRun, isLesson: !!lesson };

  const engine = useMemo(
    () =>
      new PracticeEngine(song, cfg.current.opts, {
        onBeat: (b) => cfg.current.metronome && click(b === 0),
        onAutoplay: (n) =>
          cfg.current.soundOn && playNote(n.pitch, (n.lengthBeats * 60) / (song.bpm * (cfg.current.opts.tempo / 100)), 60),
        onRunComplete: (r) => {
          setLastRun(r);
          const o = cfg.current.opts;
          cfg.current.onRun({
            songId: p.song.id,
            date: new Date().toISOString(),
            accuracy: r.accuracy,
            hands: o.hands,
            mode: o.mode,
            tempo: o.tempo,
            ...(advancedRef.current ? { advanced: true, hints: hintsRef.current } : {}),
          });
          setHints(0);
          // A song stops at the end (back at the start, ready to go again). Loops and
          // course lessons keep repeating, since they're meant to be run several times.
          if (!o.loop && !cfg.current.isLesson) {
            engine.playing = false;
            setPlaying(false);
          }
        },
      }),
    [song],
  );

  useEffect(() => {
    engine.setOptions(opts);
    lit.current = new Map(); // forces the next frame to redraw marks and lights from scratch
    if (p.hasOutput) {
      try {
        p.driver.clearAll();
      } catch {
        /* ignore */
      }
    }
  }, [engine, opts]);

  useEffect(() => {
    setOpts((o) => ({ ...o, loop: loopOn ? { from: Math.min(loopFrom, loopTo), to: Math.max(loopFrom, loopTo) } : null }));
  }, [loopOn, loopFrom, loopTo]);

  useEffect(
    () =>
      p.subscribeNotes((note, on) => {
        if (!on) return;
        const r = engine.noteOn(note);
        if (!advancedRef.current || !r) return;
        const now = performance.now();
        if (r === 'hit') okUntil.current.set(note, now + OK_MS);
        else wrongUntil.current.set(note, now + WRONG_MS);
      }),
    [engine, p.subscribeNotes],
  );

  // Animation loop: advance engine, draw, and sync the upcoming-key lights.
  const lit = useRef(new Map<number, KeyMark>());
  const litStart = useRef(new Map<number, number>());
  const pressedRef = useRef(p.pressed);
  pressedRef.current = p.pressed;
  const blinkUntil = useRef(new Map<number, number>());
  const previewBeats = lesson?.previewBeats ?? 0;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let frame = 0;
    const loop = (now: number) => {
      engine.tick(Math.min(now - last, 100));
      last = now;
      canvas.current?.draw(engine);

      const up = engine.upcoming();
      const next = new Map<number, KeyMark>();
      const starts = new Map<number, number>();
      if (previewBeats)
        for (const n of engine.preview(previewBeats)) {
          next.set(n.pitch, 'preview');
          starts.set(n.pitch, n.startBeat);
        }
      for (const n of up) {
        next.set(n.pitch, n.tag === 'hold' ? 'hold' : n.hand);
        starts.set(n.pitch, n.startBeat);
      }
      // Same key needed again (a repeated note, e.g. a left-hand drone): blink it
      // off briefly so it's clear it must be pressed again. 'hold' keys stay down
      // on purpose, so they don't blink.
      for (const [k, start] of starts) {
        const prev = litStart.current.get(k);
        if (prev !== undefined && prev !== start && next.get(k) !== 'hold' && !blinkUntil.current.has(k))
          blinkUntil.current.set(k, now + REPEAT_BLINK_MS);
      }
      for (const [k, until] of blinkUntil.current) {
        // Stay dark while the key is still held from the last press, so the
        // relight is visible when the finger lifts.
        if (now >= until && !pressedRef.current.has(k)) blinkUntil.current.delete(k);
        else {
          next.delete(k);
          starts.delete(k);
        }
      }
      litStart.current = starts;

      if (advancedRef.current && now >= hintUntil.current) {
        // Hide what's next: only confirm correct keys (lit) and flag wrong ones (screen only).
        next.clear();
        for (const [k, until] of okUntil.current) {
          if (now < until || pressedRef.current.has(k)) next.set(k, 'ok');
          else okUntil.current.delete(k);
        }
        for (const [k, until] of wrongUntil.current) {
          if (now < until) next.has(k) || next.set(k, 'wrong');
          else wrongUntil.current.delete(k);
        }
      }
      if (!sameMap(next, lit.current)) {
        if (p.hasOutput) {
          try {
            for (const k of lit.current.keys()) if (!next.has(k)) p.driver.clearKey(k);
            for (const k of lit.current.keys()) if (next.get(k) === 'wrong' && lit.current.get(k) !== 'wrong') p.driver.clearKey(k);
            for (const [k, m] of next) if (m !== 'wrong' && lit.current.get(k) !== m) p.driver.lightKey(k, LIGHT_COLOR[m]);
          } catch {
            /* output went away; the Device tab shows status */
          }
        }
        lit.current = next;
        setMarks(new Map(next));
        setFingers(advancedRef.current && now >= hintUntil.current ? new Map() : new Map(up.filter((n) => n.finger).map((n) => [n.pitch, String(n.finger)])));
      }
      if (++frame % 10 === 0) setLive(engine.score);
      setChordIdx(chordIndexAt(engine.song, engine.position));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      if (p.hasOutput) {
        try {
          p.driver.clearAll();
        } catch {
          /* ignore */
        }
      }
      lit.current = new Map();
      litStart.current = new Map();
      blinkUntil.current = new Map();
    };
  }, [engine, p.driver, p.hasOutput]);

  const toggle = () => {
    engine.playing = !engine.playing;
    setPlaying(engine.playing);
  };
  const restart = () => {
    engine.restart();
    setLastRun(null);
    setHints(0);
  };

  // space = play/pause
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (e.code === 'Slash' && advancedRef.current) {
        e.preventDefault();
        showHint();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const measures = measureCount(song);
  const effectiveBpm = Math.round((song.bpm * opts.tempo) / 100);
  const keyList = p.song.key?.endsWith('m') ? MINOR_KEYS : MAJOR_KEYS;
  const runs = p.history.filter((r) => r.songId === p.song.id).slice(-5).reverse();

  return (
    <div className="practice">
      <div className="toolbar">
        <button onClick={p.onBack}>← {p.backLabel ?? 'Library'}</button>
        <strong className="song-title">{p.song.title}{song.key ? ` (${song.key})` : ''}</strong>
        <button className="primary" onClick={toggle}>{playing ? 'Pause' : 'Play'} (space)</button>
        <button onClick={restart}>Restart</button>
        {!lesson && <><Seg
          value={opts.hands}
          options={[['right', 'Right'], ['left', 'Left'], ['both', 'Both']]}
          onChange={(hands) => setOpts({ ...opts, hands })}
        />
        <Seg
          value={opts.mode}
          options={[['wait', 'Wait'], ['follow', 'Follow']]}
          onChange={(mode) => setOpts({ ...opts, mode })}
        /></>}
        {lesson && (
          <span className="hint">
            {opts.hands === 'both' ? 'Both hands' : opts.hands === 'right' ? 'Right hand' : 'Left hand'} ·{' '}
            {opts.mode === 'wait' ? 'waits for you' : 'keeps time'}
          </span>
        )}
      </div>
      <div className="toolbar">
        <label className="inline">
          Tempo {opts.tempo}% ({effectiveBpm} bpm)
          <input type="range" min={20} max={150} step={5} value={opts.tempo} onChange={(e) => setOpts({ ...opts, tempo: Number(e.target.value) })} />
        </label>
        <Seg
          value={advanced ? 'advanced' : 'guided'}
          options={[['guided', 'Guided'], ['advanced', 'Advanced']]}
          onChange={(v) => setAdvanced(v === 'advanced')}
        />
        {advanced && (
          <>
            <button onClick={showHint} title="Light the next notes for 2 seconds (shortcut: /)">Hint (/)</button>
            <label className="inline">
              <input type="checkbox" checked={showNotes} onChange={(e) => setShowNotes(e.target.checked)} /> Show falling notes
            </label>
          </>
        )}
        <label className="inline">
          <input type="checkbox" checked={metronome} onChange={(e) => setMetronome(e.target.checked)} /> Metronome
        </label>
        <label className="inline">
          <input type="checkbox" checked={loopOn} onChange={(e) => setLoopOn(e.target.checked)} /> Loop measures
          <input type="number" min={1} max={measures} value={loopFrom} onChange={(e) => setLoopFrom(clampInt(e.target.value, 1, measures))} />
          to
          <input type="number" min={1} max={measures} value={loopTo} onChange={(e) => setLoopTo(clampInt(e.target.value, 1, measures))} />
          <span className="hint">of {measures}</span>
        </label>
      </div>

      {!lesson && <div className="toolbar">
        <label className="inline">
          Transpose
          <button onClick={() => setTranspose((t) => Math.max(-11, t - 1))}>−</button>
          <span className="mono">{transpose > 0 ? `+${transpose}` : transpose}</span>
          <button onClick={() => setTranspose((t) => Math.min(11, t + 1))}>+</button>
        </label>
        {p.song.key && (
          <label className="inline">
            Key {p.song.key} →
            <select
              value={song.key ?? ''}
              onChange={(e) => setTranspose(semitonesBetween(p.song.key!, e.target.value))}
            >
              {keyList.map((k) => (
                <option key={k} value={transposeKey(k, 0)}>{k}</option>
              ))}
            </select>
          </label>
        )}
        {hasChords && (
          <>
            <label className="inline">
              <input type="checkbox" checked={chartMode} disabled={chartOnly} onChange={(e) => setChartMode(e.target.checked)} />
              Chord-chart mode
            </label>
            {chartMode && (
              <Seg<ChartStyle>
                value={chartStyle}
                options={[['pad', 'Hold chords'], ['pulse', 'Play on each beat']] as [ChartStyle, string][]}
                onChange={setChartStyle}
              />
            )}
          </>
        )}
      </div>}

      {hasChords && (chartMode || p.song.chart || lesson) && <ChordChart song={song} current={chordIdx} />}

      {!lesson && (fit.shift !== 0 || fit.folded > 0) && (
        <p className="hint fit-note">
          Fitted to your {p.keyCount}-key keyboard:
          {fit.shift !== 0 && ` played ${Math.abs(fit.shift / 12)} octave${Math.abs(fit.shift) > 12 ? 's' : ''} ${fit.shift > 0 ? 'higher' : 'lower'}`}
          {fit.shift !== 0 && fit.folded > 0 && ','}
          {fit.folded > 0 && ` ${fit.folded} note${fit.folded > 1 ? 's' : ''} moved by an octave to stay on the keys`}.
          {' '}Change the lowest key or number of octaves in Keyboard setup.
        </p>
      )}

      {advanced && (
        <p className="hint advanced-note">
          Advanced: nothing lights up ahead of time. A key lights green when you play it correctly and flashes red on screen when
          it's wrong. Stuck? Press Hint (/) to see the next notes for 2 seconds.
        </p>
      )}
      {(!advanced || showNotes) && <FallingNotes ref={canvas} startNote={p.startNote} keyCount={p.keyCount} />}
      <Keyboard
        startNote={p.startNote}
        keyCount={p.keyCount}
        pressed={p.pressed}
        marks={marks}
        fingers={advanced ? fingers : new Map([...Object.entries(lesson?.staticFingers ?? {}).map(([k, v]) => [Number(k) + fit.shift, v] as [number, string]), ...fingers])}
        flash={!advanced && p.flashOn && lesson?.flash ? new Set(lesson.flash.map((n) => n + fit.shift)) : undefined}
        keyLabels={p.keyLabels}
        onKeyDown={p.onKeyDown}
        onKeyUp={p.onKeyUp}
      />

      <div className="score-row">
        <span>
          This run: <b>{pct(live.accuracy)}</b> · {live.hits} hit · {live.misses} missed · {live.wrong} wrong
          {advanced && ` · ${hints} hint${hints === 1 ? '' : 's'}`}
        </span>
        {lastRun && <span className="ok">Last run: {pct(lastRun.accuracy)}</span>}
        {runs.length > 0 && (
          <span className="hint">
            Recent: {runs.map((r) => `${pct(r.accuracy)} (${r.hands[0].toUpperCase()}, ${r.tempo}%${r.advanced ? ', advanced' : ''})`).join(' · ')}
          </span>
        )}
      </div>
      {p.song.credit && <p className="hint credit">{p.song.credit}</p>}
      <p className="hint">
        No keyboard? Play with the computer keys printed on the piano: home row A–' = white keys, W E T Y U O P = black keys,
        Z / X = octave down / up. Turn on Split for left-hand notes on 1–8. Blue = right hand, green = left hand.
      </p>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange(v: T): void }) {
  return (
    <div className="seg">
      {options.map(([v, label]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

const LIGHT_COLOR: Record<KeyMark, string> = { R: 'blue', L: 'green', hold: 'blue', preview: 'white', lit: 'white', scale: 'white', root: 'blue', ok: 'green', wrong: 'red' };

const pct = (x: number) => `${Math.round(x * 100)}%`;
const clampInt = (s: string, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(s) || lo)));
function sameMap<K, V>(a: Map<K, V>, b: Map<K, V>) {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

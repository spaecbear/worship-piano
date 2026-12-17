import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MidiManager, type PortInfo } from '../midi/MidiManager';
import { computerKeyMap, listenComputerKeyboard, MAX_BASE, MIN_BASE, type KeyMap } from '../midi/computerKeyboard';
import { noteName } from '../midi/messages';
import { NoteOnDriver } from '../lights/NoteOnDriver';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../store/settings';
import { loadHistory, loadLibrary, saveHistory, saveLibrary, type RunRecord } from '../store/library';
import { BUILTIN_SONGS } from '../songs/builtin';
import type { Song } from '../songs/types';
import { INSTRUMENTS, setInstrument, setVolume, startNote, stopNote, type InstrumentId } from '../engine/audio';
import { Keyboard, type KeyMark } from './Keyboard';
import { DevicePanel } from './DevicePanel';
import { MidiMonitor, type LogEntry } from './MidiMonitor';
import { LightBench } from './LightBench';
import { LibraryView } from './LibraryView';
import { PracticeView } from './PracticeView';
import { CourseView } from './CourseView';
import { LessonView } from './LessonView';
import { RecordView } from './RecordView';
import { ImproviseView } from './ImproviseView';
import type { Lesson } from '../course/lessons';
import { loadCourse, recordLessonRun, saveCourse, type CourseProgress } from '../store/course';

const MAX_LOG = 2000;

/** Lowest key, moved down by whole octaves until the whole keyboard fits in MIDI's 0-127. */
function fitStart(start: number, octaves: number) {
  let s = start;
  while (s + octaves * 12 > 128 && s >= 12) s -= 12;
  return s;
}
type Tab = 'course' | 'lesson' | 'library' | 'practice' | 'improvise' | 'record' | 'device';
type NoteListener = (note: number, on: boolean) => void;

export function App() {
  const midi = useMemo(() => new MidiManager(), []);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ports, setPorts] = useState<{ inputs: PortInfo[]; outputs: PortInfo[] }>({ inputs: [], outputs: [] });
  const [current, setCurrent] = useState<{ in: string | null; out: string | null }>({ in: null, out: null });
  const [pressed, setPressed] = useState<Set<number>>(new Set());
  const [log, setLog] = useState<LogEntry[]>([]);
  const [litVersion, setLitVersion] = useState(0);
  const [tab, setTabState] = useState<Tab>('course');
  const [course, setCourse] = useState<CourseProgress>({});
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [library, setLibrary] = useState<Song[]>([]);
  const [history, setHistory] = useState<RunRecord[]>([]);
  const [song, setSong] = useState<Song | null>(null);
  // Turn every light off before switching tabs, so keys lit by the old tab don't
  // linger. Done here (not in an effect) so it runs before the new tab lights its keys.
  const setTab = useCallback((t: Tab) => {
    try {
      driverRef.current?.clearAll();
    } catch {
      /* no output */
    }
    setLitVersion((v) => v + 1);
    setTabState(t);
  }, []);
  const logId = useRef(0);
  const driverRef = useRef<NoteOnDriver | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const addLog = useCallback((dir: 'in' | 'out', bytes: number[], time = performance.now()) => {
    // The PianoProdigy sends this heartbeat every ~2 s; it would bury everything else.
    if (dir === 'in' && bytes.join() === [0xf0, 0x0d, 0x4d, 0x4c, 0x64, 0x4e, 0xf7].join()) return;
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
  driverRef.current = driver;

  // --- Note input bus: MIDI keyboard, computer keyboard, and on-screen clicks all feed here.
  const listeners = useRef(new Set<NoteListener>());
  const subscribeNotes = useCallback((fn: NoteListener) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);
  const emitNote = useCallback((note: number, on: boolean, velocity = 100) => {
    setPressed((prev) => {
      if (prev.has(note) === on) return prev;
      const next = new Set(prev);
      on ? next.add(note) : next.delete(note);
      return next;
    });
    if (settingsRef.current?.soundOn) on ? startNote(note, velocity) : stopNote(note);
    else stopNote(note);
    listeners.current.forEach((l) => l(note, on));
  }, []);

  // Startup: load settings, library, history; open MIDI and bind remembered ports.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [s, lib, hist, crs] = await Promise.all([loadSettings(), loadLibrary(), loadHistory(), loadCourse()]);
      if (cancelled) return;
      setCourse(crs);
      setSettings(s);
      setLibrary(lib);
      setHistory(hist);
      setVolume(s.volume);
      setInstrument(s.instrument);
      driver.channel = s.lightChannel;
      driver.velocity = s.lightVelocity;
      driver.protocol = s.lightProtocol ?? 'noteon';
      try {
        await midi.init();
        midi.selectInput(s.inputId, s.inputName);
        midi.selectOutput(s.outputId, s.outputName);
      } catch (e) {
        setError(`MIDI unavailable: ${(e as Error).message}`);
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
    });
    const offMsg = midi.onMessage(({ data, timeStamp }) => {
      const bytes = Array.from(data);
      if (bytes[0] < 0xf8) addLog('in', bytes, timeStamp); // skip clock/active-sensing noise
      const type = bytes[0] & 0xf0;
      if (type === 0x90 || type === 0x80) emitNote(bytes[1], type === 0x90 && bytes[2] > 0, bytes[2]);
    });
    const offKeys = listenComputerKeyboard(
      (n, on) => emitNote(n, on),
      () => keyMapRef.current,
      (octaves) => shiftOctaveRef.current(octaves),
      () => !midi.currentInputId, // off while a piano is connected
    );
    return () => {
      offChange();
      offMsg();
      offKeys();
    };
  }, [midi, addLog, emitNote]);

  const update = (patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...(s ?? DEFAULT_SETTINGS), ...patch };
      saveSettings(next);
      return next;
    });
  };

  const keyMap = useMemo<KeyMap>(
    () => computerKeyMap(settings?.kbBase ?? 60, settings?.kbSplit ?? false),
    [settings?.kbBase, settings?.kbSplit],
  );
  const keyMapRef = useRef(keyMap);
  keyMapRef.current = keyMap;
  const shiftOctave = (octaves: number) => {
    const base = settingsRef.current?.kbBase ?? 60;
    const next = Math.max(MIN_BASE, Math.min(MAX_BASE, base + octaves * 12));
    if (next !== base) update({ kbBase: next });
  };
  const shiftOctaveRef = useRef(shiftOctave);
  shiftOctaveRef.current = shiftOctave;

  const songs = useMemo(() => [...BUILTIN_SONGS, ...library], [library]);

  const addRun = useCallback((r: RunRecord) => {
    setHistory((h) => {
      const next = [...h, r].slice(-2000);
      saveHistory(next);
      return next;
    });
  }, []);

  const addLessonRun = useCallback((lessonId: string, accuracy: number) => {
    setCourse((c) => {
      const next = recordLessonRun(c, lessonId, accuracy);
      saveCourse(next);
      return next;
    });
  }, []);

  const openLesson = (l: Lesson) => {
    setLesson(l);
    setTab('lesson');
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

  const litMarks = new Map<number, KeyMark>([...driver.litKeys].map((n) => [n, 'lit']));

  return (
    <div className="app">
      <header>
        <h1>Worship Piano Trainer</h1>
        <nav className="seg">
          <button className={tab === 'course' || tab === 'lesson' ? 'on' : ''} onClick={() => setTab(lesson && tab !== 'lesson' ? 'lesson' : 'course')}>Course</button>
          <button className={tab === 'library' ? 'on' : ''} onClick={() => setTab('library')}>Library</button>
          <button className={tab === 'practice' ? 'on' : ''} disabled={!song} onClick={() => setTab('practice')}>Practice</button>
          <button className={tab === 'improvise' ? 'on' : ''} onClick={() => setTab('improvise')}>Improvise</button>
          <button className={tab === 'record' ? 'on' : ''} onClick={() => setTab('record')}>Record</button>
          <button className={tab === 'device' ? 'on' : ''} onClick={() => setTab('device')}>Keyboard setup</button>
        </nav>
        <span className={`status ${current.in ? 'ok' : 'wait'}`}>{current.in ? 'Keyboard connected' : 'No keyboard'}</span>
        {!current.in && <span className="kbd-controls" title="Home row A–' plays white keys, W E T Y U O P black keys. Z / X shift the octave.">
          Computer keys {noteName(settings.kbBase)}–{noteName(settings.kbBase + 17)}
          <button onClick={() => shiftOctave(-1)} title="Octave down (Z)">Z −</button>
          <button onClick={() => shiftOctave(1)} title="Octave up (X)">X +</button>
          <label className="inline">
            <input type="checkbox" checked={settings.kbSplit} onChange={(e) => update({ kbSplit: e.target.checked })} />
            Split (1–8 = C3–C4)
          </label>
        </span>}
        <label className="inline">
          <input type="checkbox" checked={settings.soundOn} onChange={(e) => update({ soundOn: e.target.checked })} /> Sound
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.volume}
          title="Volume"
          onChange={(e) => {
            const v = Number(e.target.value);
            setVolume(v);
            update({ volume: v });
          }}
        />
        <select
          value={settings.instrument}
          title="Sound"
          onChange={(e) => {
            const id = e.target.value as InstrumentId;
            setInstrument(id);
            update({ instrument: id });
          }}
        >
          {INSTRUMENTS.map((i) => (
            <option key={i.id} value={i.id}>{i.name}</option>
          ))}
        </select>
        {error && <span className="warn">{error}</span>}
      </header>

      {tab === 'course' && <CourseView progress={course} onOpen={openLesson} />}

      {tab === 'lesson' && lesson && (
        <LessonView
          lesson={lesson}
          progress={course}
          onLessonRun={addLessonRun}
          onOpen={openLesson}
          onBack={() => setTab('course')}
          startNote={settings.startNote}
          keyCount={settings.octaves * 12}
          pressed={pressed}
          subscribeNotes={subscribeNotes}
          onKeyDown={(n) => emitNote(n, true)}
          onKeyUp={(n) => emitNote(n, false)}
          driver={driver}
          hasOutput={!!current.out}
          soundOn={settings.soundOn}
          keyLabels={current.in ? undefined : keyMap.labels}
        />
      )}

      {tab === 'library' && (
        <LibraryView
          songs={songs}
          history={history}
          onOpen={(s) => {
            setSong(s);
            setTab('practice');
          }}
          onAdd={(s) => {
            const next = [...library, s];
            setLibrary(next);
            saveLibrary(next);
          }}
          onDelete={(s) => {
            const next = library.filter((x) => x.id !== s.id);
            setLibrary(next);
            saveLibrary(next);
            if (song?.id === s.id) setSong(null);
          }}
        />
      )}

      {tab === 'practice' && song && (
        <PracticeView
          key={song.id}
          song={song}
          startNote={settings.startNote}
          keyCount={settings.octaves * 12}
          pressed={pressed}
          subscribeNotes={subscribeNotes}
          onKeyDown={(n) => emitNote(n, true)}
          onKeyUp={(n) => emitNote(n, false)}
          driver={driver}
          hasOutput={!!current.out}
          soundOn={settings.soundOn}
          keyLabels={current.in ? undefined : keyMap.labels}
          history={history}
          onRun={addRun}
          onBack={() => setTab('library')}
        />
      )}

      {tab === 'improvise' && (
        <ImproviseView
          startNote={settings.startNote}
          keyCount={settings.octaves * 12}
          pressed={pressed}
          subscribeNotes={subscribeNotes}
          onKeyDown={(n) => emitNote(n, true)}
          onKeyUp={(n) => emitNote(n, false)}
          keyLabels={current.in ? undefined : keyMap.labels}
          driver={driver}
          hasOutput={!!current.out}
        />
      )}

      {tab === 'record' && (
        <RecordView
          startNote={settings.startNote}
          keyCount={settings.octaves * 12}
          pressed={pressed}
          subscribeNotes={subscribeNotes}
          onKeyDown={(n) => emitNote(n, true)}
          onKeyUp={(n) => emitNote(n, false)}
          keyLabels={current.in ? undefined : keyMap.labels}
          soundOn={settings.soundOn}
          onSave={(s) => {
            setLibrary((lib) => {
              const next = [...lib, s];
              saveLibrary(next);
              return next;
            });
          }}
        />
      )}

      {tab === 'device' && (
        <>
          <Keyboard
            key={litVersion}
            startNote={settings.startNote}
            keyCount={settings.octaves * 12}
            pressed={pressed}
            marks={litMarks}
            keyLabels={current.in ? undefined : keyMap.labels}
            onKeyDown={toggleLight}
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
                octaves={settings.octaves}
                sysexEnabled={midi.sysexEnabled}
                onInput={(p) => {
                  midi.selectInput(p?.id ?? null, p?.name ?? null);
                  update({ inputId: p?.id ?? null, inputName: p?.name ?? null });
                }}
                onOutput={(p) => {
                  midi.selectOutput(p?.id ?? null, p?.name ?? null);
                  update({ outputId: p?.id ?? null, outputName: p?.name ?? null });
                }}
                onStartNote={(n) => update({ startNote: fitStart(n, settings.octaves) })}
                onOctaves={(o) => update({ octaves: o, startNote: fitStart(settings.startNote, o) })}
              />
              <LightBench
                driver={driver}
                startNote={settings.startNote}
                keyCount={settings.octaves * 12}
                connected={!!current.out}
                send={send}
                onLitChange={() => {
                  setLitVersion((v) => v + 1);
                  if (
                    driver.channel !== settings.lightChannel ||
                    driver.velocity !== settings.lightVelocity ||
                    driver.protocol !== settings.lightProtocol
                  )
                    update({ lightChannel: driver.channel, lightVelocity: driver.velocity, lightProtocol: driver.protocol });
                }}
              />
            </div>
            <div className="col">
              <MidiMonitor
                log={log}
                onClear={() => setLog([])}
                header={`Worship Piano Trainer MIDI log, ${new Date().toISOString()}\nInput: ${settings.inputName ?? 'none'}\nOutput: ${settings.outputName ?? 'none'}\nLight channel ${settings.lightChannel}, velocity ${settings.lightVelocity}`}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

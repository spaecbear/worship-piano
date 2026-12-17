import { useEffect, useMemo, useRef, useState } from 'react';
import { keyName, ROOTS, SCALES, scaleNoteNames, scalePcs } from '../engine/scales';
import type { LightDriver } from '../lights/LightDriver';
import { Keyboard, type KeyMark } from './Keyboard';

interface Props {
  startNote: number;
  keyCount: number;
  pressed: ReadonlySet<number>;
  subscribeNotes(fn: (note: number, on: boolean) => void): () => void;
  onKeyDown(note: number): void;
  onKeyUp(note: number): void;
  keyLabels?: ReadonlyMap<number, string>;
  driver: LightDriver;
  hasOutput: boolean;
}

/** LED colors, if the keyboard supports color: roots stand out from the other scale notes. */
const LIGHT = { root: 'blue', scale: 'white' } as const;

/**
 * How roots show on the keyboard. Single-colour keyboards (like the PianoProdigy)
 * can only turn a key on or off, so roots stand out by blinking or by being the
 * only keys lit.
 */
type RootStyle = 'blink' | 'only' | 'steady';
const ROOT_STYLES: { id: RootStyle; label: string; hint: string }[] = [
  { id: 'blink', label: 'Blink roots', hint: 'Scale keys stay lit; roots blink.' },
  { id: 'only', label: 'Roots only', hint: 'Only the roots are lit: find the rest by ear.' },
  { id: 'steady', label: 'All steady', hint: 'Every scale key lit the same way.' },
];
const BLINK_MS = 450;

function loadRootStyle(): RootStyle {
  try {
    const v = localStorage.getItem('improvise.rootStyle');
    if (v === 'blink' || v === 'only' || v === 'steady') return v;
  } catch {
    /* storage unavailable */
  }
  return 'blink';
}

export function ImproviseView(p: Props) {
  const [root, setRoot] = useState(7); // G
  const [scaleId, setScaleId] = useState('major');
  const [inKey, setInKey] = useState(0);
  const [outside, setOutside] = useState(0);
  const [rootStyle, setRootStyleState] = useState<RootStyle>(loadRootStyle);
  const setRootStyle = (s: RootStyle) => {
    setRootStyleState(s);
    try {
      localStorage.setItem('improvise.rootStyle', s);
    } catch {
      /* ignore */
    }
  };
  const scale = SCALES.find((s) => s.id === scaleId)!;
  const pcs = useMemo(() => new Set(scalePcs(root, scale)), [root, scale]);

  // On-screen marks: every scale note, roots in their own color.
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    for (let n = p.startNote; n < p.startNote + p.keyCount; n++) {
      if (n % 12 === root) m.set(n, 'root');
      else if (pcs.has(n % 12)) m.set(n, 'scale');
    }
    return m;
  }, [p.startNote, p.keyCount, root, pcs]);

  // Keyboard lights follow the marks; cleared when leaving the tab.
  useEffect(() => {
    if (!p.hasOutput) return;
    const roots = [...marks].filter(([, m]) => m === 'root').map(([n]) => n);
    let timer: number | undefined;
    try {
      p.driver.clearAll();
      for (const [n, m] of marks) {
        if (m === 'root') p.driver.lightKey(n, LIGHT.root);
        else if (rootStyle !== 'only') p.driver.lightKey(n, LIGHT.scale);
      }
      if (rootStyle === 'blink') {
        let on = true;
        timer = window.setInterval(() => {
          on = !on;
          try {
            for (const n of roots) on ? p.driver.lightKey(n, LIGHT.root) : p.driver.clearKey(n);
          } catch {
            /* output went away */
          }
        }, BLINK_MS);
      }
    } catch {
      /* output went away */
    }
    return () => {
      if (timer !== undefined) clearInterval(timer);
      try {
        p.driver.clearAll();
      } catch {
        /* ignore */
      }
    };
  }, [marks, p.driver, p.hasOutput, rootStyle]);

  // Count in-key vs outside notes, just for feedback.
  const pcsRef = useRef(pcs);
  pcsRef.current = pcs;
  useEffect(
    () =>
      p.subscribeNotes((note, on) => {
        if (!on) return;
        if (pcsRef.current.has(note % 12)) setInKey((c) => c + 1);
        else setOutside((c) => c + 1);
      }),
    [p.subscribeNotes],
  );
  useEffect(() => {
    setInKey(0);
    setOutside(0);
  }, [root, scaleId]);

  const key = keyName(root, scale);
  const names = scaleNoteNames(root, scale);

  return (
    <div className="improvise">
      <div className="toolbar">
        <h2>Improvise</h2>
        <span className="hint">Pick a key and play freely: every lit key belongs to it.</span>
      </div>

      <section className="panel">
        <div className="toolbar">
          <label className="inline">
            Key
            <select value={root} onChange={(e) => setRoot(Number(e.target.value))}>
              {ROOTS.map((r, i) => (
                <option key={r} value={i}>{keyName(i, scale)}</option>
              ))}
            </select>
          </label>
          <div className="seg">
            {SCALES.map((s) => (
              <button key={s.id} className={s.id === scaleId ? 'on' : ''} onClick={() => setScaleId(s.id)}>
                {s.name}
              </button>
            ))}
          </div>
          <span className="quick-keys">
            Quick:
            {[['G', 7, 'major'], ['C', 0, 'major'], ['D', 2, 'major'], ['Am', 9, 'minor'], ['Em', 4, 'minor']].map(([label, r, sid]) => (
              <button
                key={label as string}
                className={root === r && scale.minor === (sid === 'minor') ? 'on' : ''}
                onClick={() => {
                  setRoot(r as number);
                  // keep pentatonic if chosen, just switch major/minor flavour
                  const pent = scaleId.endsWith('pent');
                  setScaleId(sid === 'minor' ? (pent ? 'minor-pent' : 'minor') : pent ? 'major-pent' : 'major');
                }}
              >
                {label}
              </button>
            ))}
          </span>
        </div>
        <p className="improv-key">
          <span className="big">{key} {scale.name.toLowerCase()}</span>: {names.map((n, i) => (
            <span key={n} className={i === 0 ? 'root-name' : ''}>{n}{i < names.length - 1 ? ' · ' : ''}</span>
          ))}
        </p>
        <div className="toolbar">
          <span className="hint">Roots on the piano:</span>
          <div className="seg">
            {ROOT_STYLES.map((s) => (
              <button key={s.id} className={s.id === rootStyle ? 'on' : ''} title={s.hint} onClick={() => setRootStyle(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          <span className="hint">{ROOT_STYLES.find((s) => s.id === rootStyle)!.hint}</span>
        </div>
        <p className="hint">
          {scale.tip} The <span className="root-name">{names[0]}</span> keys (orange) are the root: end your phrase there and it
          sounds finished.
        </p>
      </section>

      <Keyboard
        startNote={p.startNote}
        keyCount={p.keyCount}
        pressed={p.pressed}
        marks={marks}
        keyLabels={p.keyLabels}
        onKeyDown={p.onKeyDown}
        onKeyUp={p.onKeyUp}
      />

      <div className="score-row">
        <span>
          In key: <b>{inKey}</b> · Outside: <b>{outside}</b>
        </span>
        <span className="hint">Outside notes flash red. They're not wrong, just spicy. Resolve them to a lit key.</span>
        {!p.hasOutput && <span className="hint">Connect the keyboard to light these keys on the piano too.</span>}
      </div>
    </div>
  );
}

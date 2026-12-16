import type { Hand, Song, SongNote } from '../songs/types';
import { measureStartBeat, songLengthBeats } from '../songs/types';

export type PracticeMode = 'wait' | 'follow';
export type HandSelection = 'right' | 'left' | 'both';

export interface PracticeOptions {
  mode: PracticeMode;
  hands: HandSelection;
  /** Percent of the song's own tempo, e.g. 50 = half speed. */
  tempo: number;
  /** 1-based inclusive measure range, or null for the whole song. */
  loop: { from: number; to: number } | null;
}

export interface RunResult {
  accuracy: number;
  hits: number;
  misses: number;
  wrong: number;
}

/** Notes that start together (within a small tolerance) and must be played together. */
interface Step {
  beat: number;
  notes: SongNote[];
  remaining: Set<number>;
}

const FOLLOW_WINDOW = 0.35; // beats either side of a note's start that count as on time
const CHORD_TOLERANCE = 0.06; // beats

export interface EngineEvents {
  /** A note of the hand you're not practicing reached the playhead (for accompaniment). */
  onAutoplay?(note: SongNote): void;
  onBeat?(beatInMeasure: number): void;
  onRunComplete?(result: RunResult): void;
}

export class PracticeEngine {
  position: number;
  playing = false;
  private steps: Step[] = [];
  private others: SongNote[] = [];
  private stepIndex = 0;
  private otherIndex = 0;
  private hitNotes = new Set<SongNote>();
  private hits = 0;
  private misses = 0;
  private wrong = 0;
  private lastBeat = -Infinity;

  constructor(
    public readonly song: Song,
    private opts: PracticeOptions,
    private events: EngineEvents = {},
  ) {
    this.position = this.rangeStart - 1; // one beat of lead-in
    this.rebuild();
  }

  get options() {
    return this.opts;
  }

  setOptions(patch: Partial<PracticeOptions>) {
    const restart = 'hands' in patch || 'loop' in patch || 'mode' in patch;
    this.opts = { ...this.opts, ...patch };
    if (restart) this.restart();
  }

  get rangeStart() {
    return this.opts.loop ? measureStartBeat(this.song, this.opts.loop.from) : 0;
  }

  get rangeEnd() {
    return this.opts.loop
      ? measureStartBeat(this.song, this.opts.loop.to + 1)
      : songLengthBeats(this.song) + 0.5;
  }

  isActiveHand(h: Hand) {
    return this.opts.hands === 'both' || (this.opts.hands === 'right') === (h === 'R');
  }

  restart() {
    this.position = this.rangeStart - 1;
    this.rebuild();
  }

  /** Advance time. dtMs is wall-clock milliseconds since the last frame. */
  tick(dtMs: number) {
    if (!this.playing) return;
    const beatsPerMs = (this.song.bpm * (this.opts.tempo / 100)) / 60000;
    let next = this.position + dtMs * beatsPerMs;

    if (this.opts.mode === 'wait') {
      const step = this.steps[this.stepIndex];
      if (step && next > step.beat) next = step.beat; // hold at the next unplayed step
    }

    this.emitBeats(next);
    this.position = next;
    this.emitAutoplay();
    if (this.opts.mode === 'follow') this.expireMisses();

    if (this.position >= this.rangeEnd - 1e-6 && (this.opts.mode === 'follow' || this.stepIndex >= this.steps.length)) {
      this.finishRun();
    }
  }

  /** Feed a key press from the keyboard. Returns whether it was a correct note. */
  noteOn(pitch: number): 'hit' | 'wrong' | null {
    if (!this.playing) return null;
    if (this.opts.mode === 'wait') {
      const step = this.steps[this.stepIndex];
      if (step?.remaining.has(pitch)) {
        step.remaining.delete(pitch);
        if (step.remaining.size === 0) {
          this.hits += step.notes.length;
          step.notes.forEach((n) => this.hitNotes.add(n));
          this.stepIndex++;
        }
        return 'hit';
      }
      this.wrong++;
      return 'wrong';
    }
    // follow mode: match the nearest unhit note of this pitch inside the timing window
    const candidates = this.steps
      .flatMap((s) => s.notes)
      .filter((n) => n.pitch === pitch && !this.hitNotes.has(n) && Math.abs(n.startBeat - this.position) <= FOLLOW_WINDOW);
    if (candidates.length) {
      this.hitNotes.add(candidates[0]);
      this.hits++;
      return 'hit';
    }
    this.wrong++;
    return 'wrong';
  }

  /** Pitches to light now: the next step in wait mode, notes about to start in follow mode. */
  upcoming(): SongNote[] {
    if (this.opts.mode === 'wait') {
      const step = this.steps[this.stepIndex];
      return step ? step.notes.filter((n) => step.remaining.has(n.pitch)) : [];
    }
    return this.steps
      .flatMap((s) => s.notes)
      .filter((n) => !this.hitNotes.has(n) && n.startBeat - this.position <= 1 && n.startBeat - this.position > -FOLLOW_WINDOW);
  }

  /** Notes of the practiced hand(s) starting within the next `beats` beats, after the current step. */
  preview(beats: number): SongNote[] {
    const current = new Set(this.upcoming());
    const from = this.opts.mode === 'wait' ? (this.steps[this.stepIndex]?.beat ?? this.position) : this.position;
    const out: SongNote[] = [];
    for (let i = this.stepIndex; i < this.steps.length; i++) {
      const s = this.steps[i];
      if (s.beat > from + beats) break;
      if (s.beat > from + 1e-6) for (const n of s.notes) if (!current.has(n)) out.push(n);
    }
    return out;
  }

  wasHit(n: SongNote) {
    return this.hitNotes.has(n);
  }

  get score(): RunResult {
    const total = this.hits + this.misses + this.wrong;
    return { accuracy: total ? this.hits / total : 0, hits: this.hits, misses: this.misses, wrong: this.wrong };
  }

  private rebuild() {
    const start = this.rangeStart;
    const end = this.rangeEnd;
    const inRange = this.song.notes.filter((n) => n.startBeat >= start - 1e-6 && n.startBeat < end - 1e-6);
    const active = inRange.filter((n) => this.isActiveHand(n.hand));
    this.others = inRange.filter((n) => !this.isActiveHand(n.hand));

    this.steps = [];
    for (const n of active) {
      const last = this.steps[this.steps.length - 1];
      if (last && n.startBeat - last.beat < CHORD_TOLERANCE) {
        last.notes.push(n);
        last.remaining.add(n.pitch);
      } else {
        this.steps.push({ beat: n.startBeat, notes: [n], remaining: new Set([n.pitch]) });
      }
    }
    this.stepIndex = 0;
    this.otherIndex = 0;
    this.hitNotes.clear();
    this.hits = this.misses = this.wrong = 0;
    this.lastBeat = Math.floor(this.position);
  }

  private emitBeats(next: number) {
    const b = Math.floor(next + 1e-9);
    if (b > this.lastBeat) {
      this.lastBeat = b;
      const inMeasure = (((b - this.song.firstMeasureBeat) % this.song.beatsPerMeasure) + this.song.beatsPerMeasure) % this.song.beatsPerMeasure;
      this.events.onBeat?.(inMeasure);
    }
  }

  private emitAutoplay() {
    while (this.otherIndex < this.others.length && this.others[this.otherIndex].startBeat <= this.position + 1e-6) {
      this.events.onAutoplay?.(this.others[this.otherIndex++]);
    }
  }

  private expireMisses() {
    while (this.stepIndex < this.steps.length && this.steps[this.stepIndex].beat < this.position - FOLLOW_WINDOW) {
      for (const n of this.steps[this.stepIndex].notes) if (!this.hitNotes.has(n)) this.misses++;
      this.stepIndex++;
    }
  }

  private finishRun() {
    const result = this.score;
    const hadNotes = this.steps.length > 0;
    this.restart(); // loops back to the start of the range
    if (hadNotes) this.events.onRunComplete?.(result);
  }
}

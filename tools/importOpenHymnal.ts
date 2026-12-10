/*
 * Converts public-domain hymns from the Open Hymnal Project (openhymnal.org) into
 * built-in songs (src/songs/hymns.generated.ts).
 *
 *   npm run import-hymns -- <folder with the .mid and .abc files>
 *
 * Download OpenHymnal<edition>-midi.zip and -abc.zip from openhymnal.org and unzip
 * both into one folder. For each hymn in HYMNS below this:
 *   - finds verse 1 in the MIDI (which plays the organ intro first) using the ABC
 *     source's !sintro!/!eintro! markers and the soprano line's length,
 *   - takes the soprano as the right-hand melody,
 *   - names one chord per measure (3/4) or half measure (4/4, 2/2) from the
 *     four-part harmony, and gives the left hand that chord's root (or slash bass),
 *   - reads verse 1's lyrics and the pickup length from the ABC source,
 *   - optionally transposes to a beginner-friendly key.
 */
import { Midi } from '@tonejs/midi';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseChord, pcName, prefersFlats, transposeKey, voiceChord } from '../src/songs/chords';
import type { ChartLine, ChordSymbol, Song, SongNote } from '../src/songs/types';

interface HymnSpec {
  number: string; // Open Hymnal file prefix, e.g. "219"
  id: string;
  title: string;
  transpose: number; // semitones from the hymnal's key
}

const HYMNS: HymnSpec[] = [
  { number: '219', id: 'builtin-amazing-grace', title: 'Amazing Grace', transpose: 0 },
  { number: '255', id: 'builtin-be-thou-my-vision', title: 'Be Thou My Vision', transpose: -1 }, // Eb -> D
  { number: '148', id: 'builtin-holy-holy-holy', title: 'Holy, Holy, Holy', transpose: 0 }, // D
  { number: '256', id: 'builtin-come-thou-fount', title: 'Come Thou Fount', transpose: -1 }, // Eb -> D
  { number: '225', id: 'builtin-it-is-well', title: 'It Is Well with My Soul', transpose: -1 }, // Db -> C
  { number: '321', id: 'builtin-how-firm-a-foundation', title: 'How Firm a Foundation', transpose: -1 }, // Ab -> G
];

type Raw = { pitch: number; start: number; len: number };
const round = (x: number) => Math.round(x * 48) / 48;

// ---------- ABC helpers ----------
function abcHeader(abc: string, field: string) {
  return new RegExp(`^${field}:\\s*([^%\\n]*)`, 'm').exec(abc)?.[1].trim() ?? '';
}

/** Total length (in quarter beats) of the soprano's first bar, to detect a pickup. */
function pickupBeats(abc: string, unit: number, measure: number) {
  const line = abc.split('\n').find((l) => l.startsWith('[V: S1V1]'))!;
  const firstBar = line.replace(/\[[^\]]*\]/g, '').replace(/![^!]*!/g, '').replace(/"[^"]*"/g, '').split('|')[0];
  let total = 0;
  for (const m of firstBar.matchAll(/[_^=]*[A-Ga-gz][,']*(\d*)(\/*)(\d*)/g)) {
    const num = m[1] ? Number(m[1]) : 1;
    const den = m[3] ? Number(m[3]) : 2 ** m[2].length;
    total += (num / den) * unit;
  }
  return total > 0 && total < measure - 1e-6 ? total : 0;
}

/** Verse-1 syllables, one entry per soprano note: string, or null for no new syllable. */
function verseOneSyllables(abc: string): (string | null)[] {
  const lines = abc.split('\n');
  const out: (string | null)[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('[V: S1V1]')) continue;
    const w = lines.slice(i + 1).find((l) => l.startsWith('w:') || l.startsWith('[V:'));
    if (!w?.startsWith('w:')) continue;
    const text = w.slice(2).replace(/%.*$/, '').replace(/^\s*\d+\.~?\s*/, '');
    for (const token of text.trim().split(/\s+/)) {
      if (token === '|' || token === '') continue;
      if (token === '*' || token === '_') {
        out.push(null);
        continue;
      }
      // "pre-cious" -> "pre-", "cious"
      for (const piece of token.match(/[^-]+-?|-/g) ?? []) out.push(piece === '-' ? null : piece.replace(/~/g, ' '));
    }
  }
  return out;
}

// ---------- ABC soprano timing ----------
/**
 * Walks the soprano voice (S1V1) and returns the verse length and where the organ
 * intro (between !sintro! and !eintro!) sits inside it, all in quarter beats.
 * Handles note lengths (2, /, 3/2), broken rhythm (> <), rests, ties, grace notes.
 */
function sopranoTiming(abc: string, unit: number) {
  const body = abc
    .split('\n')
    .filter((l) => l.startsWith('[V: S1V1]'))
    .map((l) => l.replace('[V: S1V1]', '').replace(/%.*$/, ''))
    .join(' ')
    .replace(/\[[A-Za-z]:[^\]]*\]/g, ' ') // inline fields like [Q:1/4=100]
    .replace(/\{[^}]*\}/g, ' ') // grace notes
    .replace(/"[^"]*"/g, ' ');
  let t = 0;
  let introStart: number | null = null;
  let introEnd: number | null = null;
  let pendingFactor = 1;
  let last: { len: number } | null = null;
  // One entry per sounding note: true if it continues a tie (MIDI merges those into one note).
  const tieContinuations: boolean[] = [];
  let tieOpen = false;
  const re = /!([a-z]+)!|([<>]+)|([_^=]*[A-Ga-gzx][,']*)(\d*)(\/*)(\d*)\.?(-?)/g;
  for (const m of body.matchAll(re)) {
    if (m[1]) {
      if (m[1] === 'sintro') introStart = t;
      if (m[1] === 'eintro') introEnd = t;
      continue;
    }
    if (m[2]) {
      // A>B: A dotted, B halved (and the reverse for <)
      const dot = m[2][0] === '>' ? 1.5 : 0.5;
      if (last) {
        t += last.len * (dot - 1);
        last.len *= dot;
      }
      pendingFactor = 2 - dot;
      continue;
    }
    const num = m[4] ? Number(m[4]) : 1;
    const den = m[6] ? Number(m[6]) : 2 ** m[5].length;
    const len = (num / den) * unit * pendingFactor;
    pendingFactor = 1;
    last = { len };
    t += len;
    if (!/[zx]/.test(m[3])) {
      tieContinuations.push(tieOpen);
      tieOpen = m[7] === '-';
    }
  }
  if (introStart === null || introEnd === null) throw new Error('No !sintro!/!eintro! markers in the ABC');
  return { verseLength: round(t), introLength: round(introEnd - introStart), tieContinuations };
}

// ---------- harmony -> chord names ----------
const TEMPLATES: { suffix: string; intervals: number[]; penalty: number }[] = [
  { suffix: '', intervals: [0, 4, 7], penalty: 0 },
  { suffix: 'm', intervals: [0, 3, 7], penalty: 0.05 },
  { suffix: '7', intervals: [0, 4, 7, 10], penalty: 0.35 },
  { suffix: 'dim', intervals: [0, 3, 6], penalty: 0.6 },
  { suffix: 'sus4', intervals: [0, 5, 7], penalty: 0.7 },
];
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

function nameChords(voices: Raw[][], keyPc: number, flats: boolean, from: number, to: number, window: number): ChordSymbol[] {
  const chords: ChordSymbol[] = [];
  const bassVoice = voices[voices.length - 1];
  for (let t = from; t < to - 1e-6; t += window) {
    const end = Math.min(t + window, to);
    const weight = new Array(12).fill(0);
    for (const v of voices)
      for (const n of v) {
        const overlap = Math.min(n.start + n.len, end) - Math.max(n.start, t);
        if (overlap > 0) weight[n.pitch % 12] += overlap;
      }
    const bassNote = bassVoice.find((n) => n.start <= t + 1e-3 && n.start + n.len > t + 1e-3) ?? bassVoice.find((n) => n.start >= t && n.start < end);
    if (!bassNote) continue;
    const bassPc = bassNote.pitch % 12;
    const bassHeld = Math.min(bassNote.start + bassNote.len, end) - Math.max(bassNote.start, t);
    const total = weight.reduce((a, b) => a + b, 0);

    let best = { score: -Infinity, name: '' };
    for (let root = 0; root < 12; root++) {
      if (!weight[root]) continue;
      for (const tpl of TEMPLATES) {
        const tones = tpl.intervals.map((i) => (root + i) % 12);
        const inChord = tones.reduce((s, pc) => s + weight[pc], 0);
        const missing = tones.filter((pc) => !weight[pc]).length;
        let score = (2 * inChord - total) / total - tpl.penalty - missing * 0.25;
        if (bassPc === root) score += 0.3;
        if (MAJOR_SCALE.includes((root - keyPc + 12) % 12)) score += 0.15;
        if (score > best.score) {
          // Keep only "third in the bass" slash chords (G/B, D/F#): the ones a pianist plays on purpose.
          const third = (root + tpl.intervals[1]) % 12;
          const slash = bassPc === third && tpl.intervals.length >= 3 && bassHeld >= window / 2 ? `/${pcName(bassPc, flats)}` : '';
          best = { score, name: pcName(root, flats) + tpl.suffix + slash };
        }
      }
    }
    if (best.name && chords[chords.length - 1]?.name !== best.name) chords.push({ beat: round(t), name: best.name });
  }
  return chords;
}

// ---------- chart (lyrics with chords) ----------
/**
 * Lines break at four-measure phrases (the pickup belongs to the line it leads into),
 * and long phrases also break after punctuation.
 */
function buildChart(
  melody: Raw[],
  syllables: (string | null)[],
  chords: ChordSymbol[],
  phraseBeats: number,
): ChartLine[] | undefined {
  if (syllables.length !== melody.length) return undefined;
  type Placed = { line: number; col: number; start: number };
  const lines: string[] = [''];
  const placed: Placed[] = [];
  let nextPhrase = phraseBeats;
  let midWord = false;
  melody.forEach((n, i) => {
    const s = syllables[i];
    if (s === null) return;
    while (n.start >= nextPhrase - 1e-3) {
      const cur = lines[lines.length - 1].trimEnd();
      // Break at a phrase boundary only where it reads naturally.
      if (cur && !midWord && (/[,;:.!?]$/.test(cur) || cur.length >= 24)) lines.push('');
      nextPhrase += phraseBeats;
    }
    const text = s.endsWith('-') ? s.slice(0, -1) : s;
    placed.push({ line: lines.length - 1, col: lines[lines.length - 1].length, start: n.start });
    midWord = s.endsWith('-');
    lines[lines.length - 1] += text + (midWord ? '' : ' ');
    const cur = lines[lines.length - 1];
    if (!midWord && /[,;:.!?]$/.test(text) && cur.length >= 30) lines.push('');
  });
  const chart: ChartLine[] = lines.filter((l) => l.trim()).map((l) => ({ lyric: l.trimEnd(), chords: [] }));
  // Each line starts with the chord that is sounding, so you never have to look back.
  chart.forEach((line, li) => {
    const first = placed.find((p) => p.line === li);
    if (!first) return;
    let index = -1;
    chords.forEach((c, ci) => {
      if (c.beat <= first.start + 1e-3) index = ci;
    });
    if (index >= 0 && chords[index].beat < first.start - 1e-3) line.chords.push({ name: chords[index].name, col: 0, index });
  });
  chords.forEach((c, index) => {
    const at = placed.find((p) => p.start >= c.beat - 1e-3) ?? placed[placed.length - 1];
    const line = chart[at.line];
    if (!line || line.chords.some((c) => c.index === index)) return;
    const prev = line.chords[line.chords.length - 1];
    const col = prev ? Math.max(at.col, prev.col + prev.name.length + 1) : at.col;
    line.chords.push({ name: c.name, col, index });
  });
  return chart;
}

// ---------- main ----------
function convert(dir: string, spec: HymnSpec): Song {
  const files = readdirSync(dir);
  const midiFile = files.find((f) => f.startsWith(`${spec.number}.`) && f.endsWith('.mid'));
  const abcFile = files.find((f) => f.startsWith(`${spec.number}.`) && f.endsWith('.abc'));
  if (!midiFile || !abcFile) throw new Error(`Missing ${spec.number}.*.mid or .abc in ${dir}`);
  const abc = readFileSync(join(dir, abcFile), 'utf8');
  const midi = new Midi(readFileSync(join(dir, midiFile)));
  const ppq = midi.header.ppq;
  const voices = midi.tracks
    .filter((t) => t.notes.length)
    .map((t) => t.notes.map((n) => ({ pitch: n.midi + spec.transpose, start: round(n.ticks / ppq), len: round(n.durationTicks / ppq) })));
  if (voices.length < 2) throw new Error(`${midiFile}: expected separate voice tracks`);

  const [num, den] = abcHeader(abc, 'M').split('/').map(Number);
  const beatsPerMeasure = (num * 4) / den;
  const unit = (() => {
    const [a, b] = abcHeader(abc, 'L').split('/').map(Number);
    return (a / b) * 4;
  })();
  const keyName = transposeKey(abcHeader(abc, 'K').split(/\s/)[0], spec.transpose);
  const keyPc = (parseChord(keyName.replace(/m$/, ''))?.root ?? 0);
  const flats = prefersFlats(keyName);
  const bpm = Number(/Q:\s*1\/4\s*=\s*(\d+)/.exec(abc)?.[1] ?? 90);

  // The MIDI plays the intro first, then each verse in turn.
  const timing = sopranoTiming(abc, unit);
  const verse = { start: timing.introLength, length: timing.verseLength };
  const inVerse = (v: Raw[]) =>
    v
      .filter((n) => n.start >= verse.start - 1e-3 && n.start < verse.start + verse.length - 1e-3)
      .map((n) => ({ ...n, start: round(n.start - verse.start), len: Math.min(n.len, round(verse.start + verse.length - n.start)) }));
  const vv = voices.map(inVerse);
  const melody = vv[0];

  const pickup = pickupBeats(abc, unit, beatsPerMeasure);
  const window = beatsPerMeasure === 3 ? 3 : 2;
  const chords = nameChords(vv, keyPc, flats, pickup, verse.length, window);

  const notes: SongNote[] = melody.map((n) => ({ pitch: n.pitch, startBeat: n.start, lengthBeats: n.len, hand: 'R' }));
  chords.forEach((c, i) => {
    const v = voiceChord(parseChord(c.name)!, null);
    const until = chords[i + 1]?.beat ?? verse.length;
    notes.push({ pitch: v.bass, startBeat: c.beat, lengthBeats: round(until - c.beat), hand: 'L' });
  });
  notes.sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch);

  // ABC lyrics have an entry (usually "*") for the second half of a tied note; MIDI doesn't.
  const syllables = verseOneSyllables(abc).filter((_, i) => !timing.tieContinuations[i]);
  const chart = buildChart(melody, syllables, chords, 4 * beatsPerMeasure);
  const credit = abc.split('\n').filter((l) => /^C:\s*(Words|Music)/.test(l)).map((l) => l.slice(2).trim()).join(' ');

  console.log(`\n== ${spec.title} (${keyName}, ${num}/${den}, ${bpm} bpm) verse at beat ${verse.start}, ${verse.length} beats, pickup ${pickup}`);
  console.log('   melody notes', melody.length, 'syllables', syllables.length, chart ? '(lyrics OK)' : '(lyrics skipped: count mismatch)');
  console.log('   chords', chords.map((c) => c.name).join(' '));
  if (chart) for (const l of chart) console.log('   ' + l.chords.reduce((s, c) => s.padEnd(c.col) + c.name + ' ', '').trimEnd() + '\n   ' + l.lyric);

  return {
    id: spec.id,
    title: spec.title,
    source: 'builtin',
    bpm,
    beatsPerMeasure,
    firstMeasureBeat: pickup,
    key: keyName,
    notes,
    chords,
    chart,
    credit: `${credit} Arrangement for this app from the Open Hymnal Project (public domain).`,
    addedAt: '2026-12-10T00:00:00.000Z',
  } as Song;
}

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: npm run import-hymns -- <folder with Open Hymnal .mid and .abc files>');
  process.exit(1);
}
const songs = HYMNS.map((h) => convert(dir, h));
const out =
  '// Generated by tools/importOpenHymnal.ts from the Open Hymnal Project (openhymnal.org).\n' +
  '// All tunes and texts are in the public domain. Do not edit by hand; re-run `npm run import-hymns`.\n' +
  "import type { Song } from './types';\n\n" +
  `export const HYMNS: Song[] = ${JSON.stringify(songs)};\n`;
writeFileSync(join(process.cwd(), 'src/songs/hymns.generated.ts'), out);
console.log(`\nWrote ${songs.length} hymns to src/songs/hymns.generated.ts`);

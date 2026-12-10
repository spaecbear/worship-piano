// ChordPro (.cho/.chordpro/.chopro) and plain chord-over-lyrics (.txt) charts -> ImportDraft.
// There is no melody or timing in a chord chart, so each chord gets one measure
// (override with {beats_per_chord: 2} or similar). Lines without chords are kept as lyrics.
import { parseChord } from './chords';
import type { ImportDraft } from './draft';
import type { ChartLine, ChordSymbol } from './types';

const DIRECTIVE = /^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i;
const isChordToken = (t: string) => !!parseChord(t.replace(/^\(|\)$/g, '')) || t === '|' || t === '-' || t === '%';

function isChordLine(line: string) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  return tokens.length > 0 && tokens.every(isChordToken) && tokens.some((t) => parseChord(t));
}

export function parseChordPro(text: string, fileName: string): ImportDraft {
  let title = fileName.replace(/\.(cho|chordpro|chopro|crd|pro|txt)$/i, '');
  let key: string | undefined;
  let bpm = 72;
  let beatsPerMeasure = 4;
  let beatsPerChord: number | null = null;
  let heading: string | undefined;

  const pending: { lyric: string; chords: { name: string; col: number }[]; heading?: string }[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/\t/g, '    ');
    const line = raw.trimEnd();
    const d = DIRECTIVE.exec(line.trim());
    if (d) {
      const [name, value = ''] = [d[1].toLowerCase(), d[2] ?? ''];
      if (name === 'title' || name === 't') title = value;
      else if (name === 'key') key = value;
      else if (name === 'tempo') bpm = Number(value) || bpm;
      else if (name === 'time') {
        const [a, b] = value.split('/').map(Number);
        if (a && b) beatsPerMeasure = (a * 4) / b;
      } else if (name === 'beats_per_chord') beatsPerChord = Number(value) || null;
      else if (['comment', 'c', 'ci', 'comment_italic'].includes(name)) heading = value;
      else if (name.startsWith('start_of_') || name.startsWith('so')) heading = value || name.replace(/^start_of_|^so/, '').replace(/^c$/, 'chorus');
      continue;
    }
    if (line.trim().startsWith('#')) continue;
    if (!line.trim()) {
      continue;
    }
    // Section labels like "Verse 1:" or "[Chorus]" on their own line
    const label = /^\s*(\[?)((verse|chorus|bridge|intro|outro|pre-?chorus|tag|interlude|instrumental|ending)[^\]:]*)\]?:?\s*$/i.exec(line);
    if (label) {
      heading = label[2].trim();
      continue;
    }

    if (/\[[^\]]+\]/.test(line)) {
      // Inline ChordPro: "[G]Amazing [C]grace"
      const chords: { name: string; col: number }[] = [];
      let lyric = '';
      const re = /\[([^\]]+)\]/g;
      let last = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(line))) {
        lyric += line.slice(last, m.index);
        if (parseChord(m[1])) chords.push({ name: m[1], col: lyric.length });
        last = m.index + m[0].length;
      }
      lyric += line.slice(last);
      pending.push({ lyric, chords, heading });
      heading = undefined;
    } else if (isChordLine(line)) {
      // Chord-over-lyrics: the next line is the lyric, if it isn't chords itself.
      const chords: { name: string; col: number }[] = [];
      const re = /\S+/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(line))) if (parseChord(m[0])) chords.push({ name: m[0], col: m.index });
      const next = lines[i + 1];
      const hasLyric = next !== undefined && next.trim() !== '' && !isChordLine(next) && !DIRECTIVE.test(next.trim());
      pending.push({ lyric: hasLyric ? next.trimEnd() : '', chords, heading });
      heading = undefined;
      if (hasLyric) i++;
    } else {
      pending.push({ lyric: line, chords: [], heading });
      heading = undefined;
    }
  }

  const step = beatsPerChord ?? beatsPerMeasure;
  const chords: ChordSymbol[] = [];
  const chart: ChartLine[] = pending.map((p) => ({
    heading: p.heading,
    lyric: p.lyric,
    chords: p.chords.map((c) => {
      chords.push({ beat: chords.length * step, name: c.name });
      return { ...c, index: chords.length - 1 };
    }),
  }));
  if (!chords.length) throw new Error('No chord symbols found');

  return {
    source: 'chordpro',
    title,
    bpm,
    beatsPerMeasure,
    firstMeasureBeat: 0,
    key: key ?? /^([A-G][#b]?)(m(?!aj))?/.exec(chords[0].name)?.slice(1).join('') ?? undefined,
    tracks: [],
    trackNotes: [],
    defaultHands: [],
    chords,
    chart,
  };
}

// MusicXML (.musicxml/.xml and compressed .mxl) -> ImportDraft.
// Handles parts, staves (staff 1 = right, staff 2 = left by default), chords,
// backup/forward, ties, pickup measures, tempo, key, and chord symbols (<harmony>).
// Repeats and voltas are not expanded: the score is read straight through.
import { unzipSync, strFromU8 } from 'fflate';
import { describeTracks, guessHands, type HandChoice, type ImportDraft } from './draft';
import type { ChordSymbol, SongNote } from './types';

const STEP_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MAJOR_KEYS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const MINOR_KEYS = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
const KIND_SUFFIX: Record<string, string> = {
  major: '', minor: 'm', augmented: 'aug', diminished: 'dim', dominant: '7',
  'major-seventh': 'maj7', 'minor-seventh': 'm7', 'diminished-seventh': 'dim7',
  'augmented-seventh': 'aug7', 'half-diminished': 'm7b5', 'major-minor': 'm(maj7)',
  'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9',
  'minor-ninth': 'm9', 'dominant-11th': '11', 'dominant-13th': '13',
  'suspended-second': 'sus2', 'suspended-fourth': 'sus4', power: '5',
};

export function readMxl(buffer: ArrayBuffer): string {
  const files = unzipSync(new Uint8Array(buffer));
  const container = files['META-INF/container.xml'];
  if (container) {
    const doc = new DOMParser().parseFromString(strFromU8(container), 'application/xml');
    const path = doc.querySelector('rootfile')?.getAttribute('full-path');
    if (path && files[path]) return strFromU8(files[path]);
  }
  const name = Object.keys(files).find((f) => !f.startsWith('META-INF') && /\.(xml|musicxml)$/i.test(f));
  if (!name) throw new Error('No MusicXML score found inside the .mxl file');
  return strFromU8(files[name]);
}

const num = (el: Element | null | undefined, sel: string, fallback = 0) => {
  const t = el?.querySelector(sel)?.textContent;
  return t != null && t.trim() !== '' ? Number(t) : fallback;
};
const kids = (el: Element) => Array.from(el.children);

export function parseMusicXml(xml: string, fileName: string): ImportDraft {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Not valid XML');
  const score = doc.querySelector('score-partwise');
  if (!score) throw new Error(doc.querySelector('score-timewise') ? 'Timewise MusicXML is not supported' : 'Not a MusicXML score');

  const title =
    score.querySelector('work > work-title')?.textContent?.trim() ||
    score.querySelector('movement-title')?.textContent?.trim() ||
    fileName.replace(/\.(musicxml|xml|mxl)$/i, '');
  const partNames = new Map(
    Array.from(score.querySelectorAll('part-list > score-part')).map((sp) => [
      sp.getAttribute('id') ?? '',
      sp.querySelector('part-name')?.textContent?.trim() || 'Part',
    ]),
  );

  let bpm: number | null = null;
  let key: string | undefined;
  let beatsPerMeasure: number | null = null;
  let firstMeasureBeat: number | null = null;
  let chords: ChordSymbol[] | null = null;

  const trackNotes: Omit<SongNote, 'hand'>[][] = [];
  const trackNames: string[] = [];
  const trackDetails: string[] = [];
  const hands: HandChoice[] = [];

  Array.from(score.querySelectorAll(':scope > part')).forEach((part, partIndex) => {
    const partName = partNames.get(part.getAttribute('id') ?? '') ?? `Part ${partIndex + 1}`;
    const byStaff = new Map<number, Omit<SongNote, 'hand'>[]>();
    const partChords: ChordSymbol[] = [];
    const openTies = new Map<string, Omit<SongNote, 'hand'>>();
    let divisions = 1;
    let measureStart = 0; // in quarter beats
    let measureLen = 4;

    kids(part).forEach((measure, mIndex) => {
      if (measure.tagName !== 'measure') return;
      let cursor = 0; // divisions from measure start
      let maxCursor = 0;
      let lastStart = 0;
      const beat = (div: number) => measureStart + div / divisions;

      for (const el of kids(measure)) {
        switch (el.tagName) {
          case 'attributes': {
            divisions = num(el, 'divisions', divisions);
            const time = el.querySelector('time');
            if (time) {
              measureLen = (num(time, 'beats', 4) * 4) / num(time, 'beat-type', 4);
              beatsPerMeasure ??= measureLen;
            }
            const k = el.querySelector('key');
            if (k && key === undefined) {
              const fifths = num(k, 'fifths', 0) + 7;
              key = k.querySelector('mode')?.textContent === 'minor' ? `${MINOR_KEYS[fifths]}m` : MAJOR_KEYS[fifths];
            }
            break;
          }
          case 'direction':
          case 'sound': {
            const s = el.tagName === 'sound' ? el : el.querySelector('sound');
            const t = s?.getAttribute('tempo');
            if (t && bpm === null) bpm = Math.round(Number(t));
            if (bpm === null && el.tagName === 'direction') {
              const pm = el.querySelector('metronome per-minute')?.textContent;
              if (pm) bpm = Math.round(Number(pm));
            }
            break;
          }
          case 'harmony': {
            const step = el.querySelector('root > root-step')?.textContent;
            if (!step) break;
            const alter = num(el, 'root > root-alter', 0);
            const kindEl = el.querySelector('kind');
            const suffix = kindEl?.getAttribute('text') ?? KIND_SUFFIX[kindEl?.textContent?.trim() ?? 'major'] ?? '';
            const bassStep = el.querySelector('bass > bass-step')?.textContent;
            const acc = (a: number) => (a > 0 ? '#' : a < 0 ? 'b' : '');
            const name =
              step + acc(alter) + suffix + (bassStep ? `/${bassStep}${acc(num(el, 'bass > bass-alter', 0))}` : '');
            partChords.push({ beat: beat(cursor + num(el, 'offset', 0)), name });
            break;
          }
          case 'backup':
            cursor -= num(el, 'duration');
            break;
          case 'forward':
            cursor += num(el, 'duration');
            maxCursor = Math.max(maxCursor, cursor);
            break;
          case 'note': {
            if (el.querySelector('grace')) break;
            const dur = num(el, 'duration');
            const isChord = !!el.querySelector('chord');
            const start = isChord ? lastStart : cursor;
            if (!isChord) {
              lastStart = cursor;
              cursor += dur;
              maxCursor = Math.max(maxCursor, cursor);
            }
            const pitch = el.querySelector('pitch');
            if (!pitch || el.querySelector('rest')) break;
            const midi =
              (num(pitch, 'octave', 4) + 1) * 12 +
              STEP_PC[pitch.querySelector('step')?.textContent ?? 'C'] +
              num(pitch, 'alter', 0);
            const staff = num(el, 'staff', 1);
            const ties = Array.from(el.querySelectorAll(':scope > tie')).map((t) => t.getAttribute('type'));
            const tieKey = `${staff}:${midi}`;
            const len = dur / divisions;
            if (ties.includes('stop') && openTies.has(tieKey)) {
              const n = openTies.get(tieKey)!;
              n.lengthBeats += len;
              if (!ties.includes('start')) openTies.delete(tieKey);
              break;
            }
            const note = { pitch: midi, startBeat: beat(start), lengthBeats: Math.max(len, 0.05) };
            if (!byStaff.has(staff)) byStaff.set(staff, []);
            byStaff.get(staff)!.push(note);
            if (ties.includes('start')) openTies.set(tieKey, note);
            break;
          }
        }
      }
      const thisLen = Math.max(maxCursor / divisions, 0);
      // A short first measure (or implicit="yes") is a pickup.
      if (mIndex === 0 || firstMeasureBeat === null) {
        const pickup = measure.getAttribute('implicit') === 'yes' || (thisLen > 0 && thisLen < measureLen - 1e-6);
        firstMeasureBeat ??= pickup ? thisLen : 0;
      }
      measureStart += measure.getAttribute('implicit') === 'yes' || mIndex === 0 ? thisLen || measureLen : measureLen;
    });

    if (!chords && partChords.length) chords = partChords;
    const staves = [...byStaff.keys()].sort();
    for (const s of staves) {
      trackNotes.push(byStaff.get(s)!.sort((a, b) => a.startBeat - b.startBeat));
      trackNames.push(partName);
      trackDetails.push(staves.length > 1 ? `staff ${s}` : 'single staff');
      // Piano grand staff: staff 1 right, staff 2 left.
      hands.push(partIndex === 0 && staves.length > 1 ? (s === 1 ? 'R' : s === 2 ? 'L' : null) : null);
    }
  });

  if (!trackNotes.length && !chords) throw new Error('The score has no notes');
  const defaults = hands.some(Boolean) ? hands : guessHands(trackNotes.length);

  return {
    source: 'musicxml',
    title,
    bpm: bpm ?? 90,
    beatsPerMeasure: beatsPerMeasure ?? 4,
    firstMeasureBeat: firstMeasureBeat ?? 0,
    key,
    tracks: describeTracks(trackNotes, trackNames, trackDetails),
    trackNotes,
    defaultHands: defaults,
    chords: chords ?? undefined,
  };
}

// The nine-lesson introduction course. Each lesson is a short generated "song"
// run by the practice engine, plus settings for how it is shown and lit.
import type { PracticeOptions } from '../engine/PracticeEngine';
import { parseChord, voiceChord } from '../songs/chords';
import { BUILTIN_SONGS } from '../songs/builtin';
import type { ChordSymbol, Hand, Song, SongNote } from '../songs/types';

export interface Lesson {
  id: string;
  number: number;
  title: string;
  goal: string;
  instructions: string[];
  /** The reasoning: why this skill matters and why it comes at this point in the course. */
  why: string[];
  song: Song;
  options: PracticeOptions;
  metronome?: boolean;
  /** Finger numbers always shown on these keys. */
  staticFingers?: Record<number, string>;
  /** Pitches that flash for the first `flashRuns` runs. */
  flash?: number[];
  flashRuns?: number;
  /** Light the practiced hand's next notes this many beats early. */
  previewBeats?: number;
}

/** Each lesson passes when the average of its latest three runs is at least 90%. */
export const PASS_ACCURACY = 0.9;
export const PASS_RUNS = 3;

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const midi = (name: string) => {
  const m = /^([A-G]#?)(\d)$/.exec(name)!;
  return (Number(m[2]) + 1) * 12 + NAMES.indexOf(m[1]);
};

function song(id: string, title: string, notes: SongNote[], chords: ChordSymbol[] = [], bpm = 60, beatsPerMeasure = 4): Song {
  return {
    id: `lesson-${id}`,
    title,
    source: 'builtin',
    bpm,
    beatsPerMeasure,
    firstMeasureBeat: 0,
    notes: notes.sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch),
    chords,
    addedAt: '2026-12-10T00:00:00.000Z',
  };
}

const WAIT_R: PracticeOptions = { mode: 'wait', hands: 'right', tempo: 100, loop: null };
const WAIT_BOTH: PracticeOptions = { mode: 'wait', hands: 'both', tempo: 100, loop: null };

/** Notes in sequence, one per `len` beats: [noteName, finger]. */
function melody(start: number, items: [string, number][], len = 1, hand: Hand = 'R'): SongNote[] {
  return items.map(([n, f], i) => ({ pitch: midi(n), startBeat: start + i * len, lengthBeats: len, hand, finger: f }));
}

function chordNotes(beat: number, pitches: number[], len: number, hand: Hand, fingers?: number[], prev?: number[]): SongNote[] {
  return pitches.map((p, i) => ({
    pitch: p,
    startBeat: beat,
    lengthBeats: len,
    hand,
    finger: fingers?.[i],
    tag: prev?.includes(p) ? 'hold' : undefined,
  }));
}

// ---- 1. Keyboard map -------------------------------------------------------
function lesson1(): Lesson {
  // Every copy from C1 to B7; the practice view folds these onto the keys you actually have
  // (and drops duplicates), so each round lights exactly the notes on your keyboard.
  const all = Array.from({ length: 84 }, (_, i) => 24 + i);
  const rounds: [string, number][] = [
    ['Every C', 0], ['Every F', 5], ['Every D', 2], ['Every G', 7], ['Every E', 4], ['Every A', 9], ['Every B', 11],
    ['Every F# (sharp: the black key just right of F)', 6], ['Every Bb (flat: the black key just left of B)', 10],
  ];
  const notes: SongNote[] = [];
  const chords: ChordSymbol[] = [];
  rounds.forEach(([label, pc], r) => {
    const beat = r * 2;
    chords.push({ beat, name: NAMES[pc], label });
    for (const p of all.filter((n) => n % 12 === pc)) notes.push({ pitch: p, startBeat: beat, lengthBeats: 1, hand: 'R' });
  });
  return {
    id: 'keyboard-map',
    number: 1,
    title: 'Keyboard map',
    goal: 'Find C by the groups of two black keys; learn note names, sharps and flats.',
    why: [
      "Why C first? It's the easiest key to find by eye: always just left of the two black keys. Once you can find C instantly, every other note is a step or two away from a landmark you already know.",
      "C is also home base for music theory. The C major scale uses only white keys, so the letters A–G map directly onto the keyboard with no sharps or flats in the way. Musicians count from C, and middle C (C4) is the reference point that sheet music, the lesson positions and your hands are placed around.",
      "Why not learn A, B, C… in order? Because the alphabet starts on A but the keyboard's pattern doesn't. The black keys are the map: C and F sit at the left edge of each group, D is in the middle of the two. Learning notes by landmark is faster and sticks better than counting up from A.",
      "Why every copy at once? The same pattern repeats each octave. Seeing every C light together teaches you that the keyboard is one 12-key pattern copied over and over, so learning one octave means learning them all."
    ],
    instructions: [
      'Black keys come in groups of two and three. C is the white key just left of each group of two.',
      'The lit keys are every copy of one note across the keyboard. Press each one; it clears when you do. Any order is fine.',
      'Then F (left of the group of three), D (between the two), and the rest of the white keys.',
      'A sharp (#) is the key just above; a flat (b) is the key just below. F# and Bb are both black keys.',
    ],
    song: song('keyboard-map', 'Keyboard map', notes, chords),
    options: WAIT_R,
  };
}

// ---- 2. Finger numbers and hand position ----------------------------------
function lesson2(): Lesson {
  const up: [string, number][] = [['C4', 1], ['D4', 2], ['E4', 3], ['F4', 4], ['G4', 5]];
  const down: [string, number][] = [['F4', 4], ['E4', 3], ['D4', 2], ['C4', 1]];
  const pattern = [...up, ...down];
  return {
    id: 'finger-numbers',
    number: 2,
    title: 'Finger numbers and hand position',
    goal: 'Put thumb (1) to pinky (5) on C D E F G and play up and down.',
    why: [
      "Why finger numbers? Every chord shape, scale and song in this course tells you which finger to use. Without a shared numbering you would have to work out fingering from scratch each time; with it, a single number tells your hand what to do.",
      "Why C position? Five fingers on five neighbouring white keys is the most natural resting shape for a hand, and starting on middle C keeps you near the centre where both hands will meet later.",
      "Why keep the hand still? Moving only the fingers builds independence: each finger learns to press on its own. That control is what lets you hold some notes of a chord while moving others in later lessons."
    ],
    instructions: [
      'Fingers are numbered 1 (thumb) to 5 (pinky) on both hands.',
      'Rest your right thumb on middle C (C4) and one finger on each white key up to G. This is C position.',
      'Play the lit key with the finger shown on it. Keep your hand still: only the fingers move.',
    ],
    song: song('finger-numbers', 'C position', [...melody(0, pattern), ...melody(pattern.length + 1, pattern)]),
    options: WAIT_R,
    staticFingers: { 60: '1', 62: '2', 64: '3', 65: '4', 67: '5' },
  };
}

// ---- 3. G major scale -----------------------------------------------------
function lesson3(): Lesson {
  const up: [string, number][] = [['G4', 1], ['A4', 2], ['B4', 3], ['C5', 1], ['D5', 2], ['E5', 3], ['F#5', 4], ['G5', 5]];
  const down: [string, number][] = [['F#5', 4], ['E5', 3], ['D5', 2], ['C5', 1], ['B4', 3], ['A4', 2], ['G4', 1]];
  return {
    id: 'g-scale',
    number: 3,
    title: 'G major scale',
    goal: 'Play the G scale with its F# and thumb-under fingering.',
    why: [
      "Why G instead of C? Most worship songs are written in guitar-friendly keys, and G is the most common of them. Learning it early means the chords and songs that follow will already feel familiar.",
      "Why a scale before chords? A key's chords are built from its scale. Knowing that G major has one sharp, F#, tells you which notes belong in every G-key song, and that is how you'll know Em has a G and B in it and D has an F#.",
      "Why thumb-under? Five fingers can't cover eight notes. Tucking the thumb is the standard way to keep going smoothly without jumping, and it's the same move you'll use for every scale and melody that runs longer than five notes."
    ],
    instructions: [
      'The G major scale is G A B C D E F# G. Its one black key is F#, which flashes for your first few runs.',
      'Going up: 1 2 3, then tuck your thumb under to play C with 1, then 2 3 4 5.',
      'Coming down: 5 4 3 2 1, then cross finger 3 over your thumb onto B, then 2 1.',
    ],
    song: song('g-scale', 'G major scale', melody(0, [...up, ...down])),
    options: WAIT_R,
    flash: [midi('F#5'), midi('F#4')],
    flashRuns: 3,
  };
}

// ---- 4. Building a chord --------------------------------------------------
function lesson4(): Lesson {
  const shapes: [string, string[]][] = [
    ['G', ['G4', 'B4', 'D5']],
    ['D', ['D4', 'F#4', 'A4']],
    ['Em', ['E4', 'G4', 'B4']],
    ['C', ['C4', 'E4', 'G4']],
  ];
  const notes: SongNote[] = [];
  const chords: ChordSymbol[] = [];
  let beat = 0;
  for (const [name, names] of shapes) {
    const [r, t, f] = names.map(midi);
    chords.push({ beat, name, label: `${name}: root, third, fifth, then together` });
    notes.push({ pitch: r, startBeat: beat, lengthBeats: 1, hand: 'R', finger: 1 });
    notes.push({ pitch: t, startBeat: beat + 1, lengthBeats: 1, hand: 'R', finger: 3 });
    notes.push({ pitch: f, startBeat: beat + 2, lengthBeats: 1, hand: 'R', finger: 5 });
    notes.push(...chordNotes(beat + 3, [r, t, f], 2, 'R', [1, 3, 5]));
    beat += 6;
  }
  return {
    id: 'building-chords',
    number: 4,
    title: 'Building a chord',
    goal: 'Build root, third and fifth; play G, D, Em and C in root position.',
    why: [
      "Why every other note? Stacking scale notes with a gap between them (root, third, fifth) is how almost every chord in pop and worship music is built. Learn the recipe once and you can build any chord from its scale.",
      "Why G, D, Em and C? They are chords 1, 5, 6 and 4 in the key of G, the four that do most of the work in modern worship music. With just these you can already play the chords of hundreds of songs.",
      "Why one note at a time first? Feeling which finger plays the root, third and fifth teaches the shape before you have to grab all three at once."
    ],
    instructions: [
      'A chord stacks every other note: root, skip one, third, skip one, fifth.',
      'Each chord lights the root first (thumb), then the third (finger 3), then the fifth (finger 5), then all three together.',
      'These four chords, G, D, Em and C, play a huge number of worship songs.',
    ],
    song: song('building-chords', 'G D Em C', notes, chords),
    options: WAIT_R,
  };
}

// ---- 5. Inversions --------------------------------------------------------
const CLOSE: [string, string[], number[]][] = [
  ['C', ['C4', 'E4', 'G4'], [1, 3, 5]],
  ['G/B', ['B3', 'D4', 'G4'], [1, 2, 5]],
  ['Em', ['B3', 'E4', 'G4'], [1, 3, 5]],
  ['D', ['A3', 'D4', 'F#4'], [1, 3, 5]],
];

function lesson5(): Lesson {
  const notes: SongNote[] = [];
  const chords: ChordSymbol[] = [];
  let prev: number[] | undefined;
  let beat = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const [name, names, fingers] of CLOSE) {
      const ps = names.map(midi);
      chords.push({ beat, name });
      notes.push(...chordNotes(beat, ps, 2, 'R', fingers, prev));
      prev = ps;
      beat += 2;
    }
  }
  return {
    id: 'inversions',
    number: 5,
    title: 'Inversions',
    goal: 'Play C, G/B, Em, D in close positions so the hand barely moves.',
    why: [
      "Why inversions? Jumping your whole hand from one root-position chord to the next is slow and sounds choppy. Rearranging the same notes so the hand barely moves is how keyboard players make chord changes smooth and connected.",
      "Why now? You needed to know which three notes make each chord (lesson 4) before you could rearrange them. Inversions are the same chords, just reordered.",
      "Why G/B specifically? Slash chords like G/B show up constantly in worship charts. They make the bass walk smoothly from C down to B to A, which is a big part of that sound."
    ],
    instructions: [
      'An inversion is the same chord with a different note on the bottom. G/B is a G chord with B lowest.',
      'Purple keys are shared with the previous chord: keep those fingers down and move only the others.',
      'Notice how little your hand travels compared with jumping between root positions.',
    ],
    song: song('inversions', 'C G/B Em D', notes, chords),
    options: WAIT_R,
  };
}

// ---- 6. Left hand roots ---------------------------------------------------
function lesson6(): Lesson {
  const prog: [string, number[], string][] = [
    ['G', [62, 67, 71], 'G3'],
    ['D', [62, 66, 69], 'D3'],
    ['Em', [64, 67, 71], 'E3'],
    ['C', [64, 67, 72], 'C3'],
  ];
  const notes: SongNote[] = [];
  const chords: ChordSymbol[] = [];
  let beat = 0;
  for (const [name, rh, root] of prog) {
    chords.push({ beat, name, label: `${name}: chord + root` });
    notes.push(...chordNotes(beat, rh, 4, 'R'));
    notes.push({ pitch: midi(root), startBeat: beat, lengthBeats: 4, hand: 'L', finger: 5 });
    beat += 4;
  }
  for (const [name, rh, root] of prog) {
    chords.push({ beat, name, label: `${name}: chord + octave` });
    notes.push(...chordNotes(beat, rh.map((p) => p + 12), 4, 'R')); // right hand moves up to make room
    notes.push({ pitch: midi(root), startBeat: beat, lengthBeats: 4, hand: 'L', finger: 5 });
    notes.push({ pitch: midi(root) + 12, startBeat: beat, lengthBeats: 4, hand: 'L', finger: 1 });
    beat += 4;
  }
  return {
    id: 'left-hand-roots',
    number: 6,
    title: 'Left hand roots',
    goal: 'Right hand holds the chord while the left hand plays the root, then octaves.',
    why: [
      "Why the left hand only plays roots? It's the simplest job that gives a full sound: the bass note anchors the chord and fills the low end that a band's bass player would usually cover.",
      "Why after inversions? Your right hand can now hold chords without thinking. That frees your attention for coordinating the second hand, which is the hardest new skill in this course.",
      "Why octaves? Root plus the same note an octave up (pinky and thumb) sounds bigger and fuller, and it's the most common left-hand pattern in worship piano."
    ],
    instructions: [
      'Blue keys are the right-hand chord; green is the left-hand bass.',
      'First the left hand plays just the root with finger 5.',
      'Then the left hand plays the root in octaves (pinky and thumb) while the right hand moves up an octave.',
    ],
    song: song('left-hand-roots', 'Chords with bass', notes, chords),
    options: WAIT_BOTH,
  };
}

// ---- 7. Rhythm patterns ---------------------------------------------------
function lesson7(): Lesson {
  const prog: [string, number[], string][] = [
    ['G', [62, 67, 71], 'G3'],
    ['C', [64, 67, 72], 'C3'],
    ['D', [62, 66, 69], 'D3'],
    ['G', [62, 67, 71], 'G3'],
  ];
  const notes: SongNote[] = [];
  const chords: ChordSymbol[] = [];
  let beat = 4; // one measure of count-in
  const labels = ['whole-note pads', 'quarter-note pulse', 'eighth-note pattern'];
  labels.forEach((label, part) => {
    for (const [name, rh, root] of prog) {
      chords.push({ beat, name, label: `${name}: ${label}` });
      notes.push({ pitch: midi(root), startBeat: beat, lengthBeats: part === 2 ? 2 : 4, hand: 'L' });
      if (part === 2) notes.push({ pitch: midi(root), startBeat: beat + 2, lengthBeats: 2, hand: 'L' });
      const step = part === 0 ? 4 : part === 1 ? 1 : 0.5;
      for (let b = 0; b < 4; b += step) notes.push(...chordNotes(beat + b, rh, step * 0.9, 'R'));
      beat += 4;
    }
  });
  return {
    id: 'rhythm',
    number: 7,
    title: 'Rhythm patterns',
    goal: 'Whole-note pads, quarter-note pulse, then an eighth-note pattern with the metronome.',
    why: [
      "Why does the music stop waiting? Every lesson so far waited for you. Real songs don't: the band and the congregation keep going. This lesson trains you to stay in time, even if that means missing a note.",
      "Why pads, then quarters, then eighths? Each pattern adds energy. Pads suit quiet verses, quarter notes a steady build, and eighths a full chorus. Knowing all three lets you match the moment of a service.",
      "Why chords you already know? So all your attention goes to the rhythm, not to finding notes."
    ],
    instructions: [
      'This lesson keeps time: the music does not wait for you. Listen to the metronome and play on the click.',
      'Part 1: hold each chord for four beats (pads). Part 2: play the chord on every beat. Part 3: play it twice per beat while the left hand plays on beats 1 and 3.',
      'Slow the tempo down if you need to; accuracy matters more than speed.',
    ],
    song: song('rhythm', 'G C D G rhythms', notes, chords, 70),
    options: { mode: 'follow', hands: 'both', tempo: 80, loop: null },
    metronome: true,
  };
}

// ---- 8. Number system -----------------------------------------------------
function lesson8(): Lesson {
  const keys: [string, string[]][] = [
    ['G', ['G', 'D', 'Em', 'C']],
    ['C', ['C', 'G', 'Am', 'F']],
    ['D', ['D', 'A', 'Bm', 'G']],
  ];
  const numbers = ['1', '5', '6', '4'];
  const notes: SongNote[] = [];
  const chords: ChordSymbol[] = [];
  let beat = 0;
  for (const [key, names] of keys) {
    let prev: number[] | null = null;
    for (let rep = 0; rep < 2; rep++) {
      names.forEach((name, i) => {
        const v = voiceChord(parseChord(name)!, prev);
        prev = v.right;
        chords.push({ beat, name, label: `${name} (${numbers[i]}) in ${key}` });
        notes.push(...chordNotes(beat, v.right, 2, 'R'));
        notes.push({ pitch: v.bass, startBeat: beat, lengthBeats: 2, hand: 'L' });
        beat += 2;
      });
    }
    beat += 2; // breath before the key change
  }
  return {
    id: 'number-system',
    number: 8,
    title: 'Number system',
    goal: 'Play 1-5-6-4 in G, then transpose it to C and D.',
    why: [
      "Why numbers instead of letters? Worship leaders often change a song's key to suit a singer or the congregation. Thinking '1-5-6-4' instead of 'G-D-Em-C' means you can play the song in any key without relearning it.",
      "Why 1-5-6-4? It's the most common progression in modern worship (and pop) music. Recognise it once and you'll hear it everywhere.",
      "Why G, C and D? They're the keys you're most likely to be asked to play in, and they share most of their chords, so moving between them is a small step."
    ],
    instructions: [
      'Musicians number chords by scale degree. In G: 1 = G, 5 = D, 6 = Em, 4 = C.',
      'The same 1-5-6-4 in C is C G Am F, and in D it is D A Bm G. The pattern stays; only the key changes.',
      'After each key change the new progression lights up. Say the numbers out loud as you play.',
    ],
    song: song('number-system', '1-5-6-4 in G, C, D', notes, chords),
    options: WAIT_BOTH,
  };
}

// ---- 9. Capstone ----------------------------------------------------------
function lesson9(): Lesson {
  const ag = BUILTIN_SONGS.find((s) => s.id === 'builtin-amazing-grace')!;
  return {
    id: 'capstone',
    number: 9,
    title: 'Capstone: Amazing Grace',
    goal: 'Play the hymn in G with melody, left-hand roots and the chord changes.',
    why: [
      "Why a real hymn? It pulls every skill together: reading the next note, melody in the right hand, bass roots in the left, chord changes and keeping time, in a song you can play on a Sunday.",
      "Why Amazing Grace? It's widely known, slow, and uses mostly the G, C and D chords you've practised, so the challenge is coordination rather than new notes."
    ],
    instructions: [
      'Right hand plays the melody; left hand plays the bass note of each chord: mostly G, C and D, plus E for Em and B for G/B.',
      'The next left-hand change lights up a beat early (yellow edge) so you can get there in time.',
      'When you pass, try it in the Library with chord-chart mode, or transposed to another key.',
    ],
    song: { ...ag, id: 'lesson-capstone', title: 'Amazing Grace (capstone)' },
    options: WAIT_BOTH,
    previewBeats: 1,
  };
}

export const LESSONS: Lesson[] = [lesson1(), lesson2(), lesson3(), lesson4(), lesson5(), lesson6(), lesson7(), lesson8(), lesson9()];

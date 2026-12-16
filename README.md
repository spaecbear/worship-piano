# Worship Piano Trainer

Personal desktop app that teaches worship songs on two linked Gemini PianoProdigy GPP-101 keyboards (48 keys), lighting the next keys to press. Design: `Worship piano trainer.pdf`.

**Status:** all seven milestones are built: Connect, Light test bench (protocol still unconfirmed), Play a song, Practice tools, Library, Worship extras, Introduction course. Also built: record mode. Still to do: confirm the light protocol once the keyboard arrives, and add Joseph's own song.

## Setup

You need [Node.js](https://nodejs.org) 20 or newer (LTS installer).

### Windows
1. Install Node.js LTS from nodejs.org (accept the defaults).
2. Plug the keyboard in by USB-C. Windows installs the class-compliant MIDI driver on its own.
3. In PowerShell, from this folder:
   ```
   npm install
   npm run dev
   ```
   Note: on Windows only one app can open a MIDI port at a time. Close POP Piano, DAWs, etc. first.

### macOS
1. Install Node.js LTS (nodejs.org installer or `brew install node`).
2. Plug the keyboard in by USB-C. It should show up in **Audio MIDI Setup → Window → Show MIDI Studio**.
3. In Terminal, from this folder:
   ```
   npm install
   npm run dev
   ```

### Other commands
- `npm run build` then `npm start` — run the production build without the dev server.
- `npm run typecheck` — TypeScript check only.

## Using it
The app has six tabs: **Course**, **Library**, **Practice**, **Improvise**, **Record** and **Keyboard setup**.

### Without a keyboard
You can practice before the keyboard arrives by playing with the computer keys, laid out like GarageBand's Musical Typing. The letters print on the on-screen keys whenever no piano is connected.

- Home row `A S D F G H J K L ; '` = white keys, from C up to the F an octave and a half higher (C4–F5 by default).
- `W E` `T Y U` `O P` = the black keys in between.
- `Z` / `X` = shift the range down / up an octave. There are buttons in the header too.
- **Split** (header checkbox): number keys `1`–`8` play left-hand white keys C3–C4, so you can play bass notes and right-hand chords together.

You can also click the on-screen keys. The **Sound** checkbox plays notes through the computer speakers. Many laptop keyboards can't register more than 3–6 keys at once, so big chords may drop a note.

### Course
Nine guided lessons, from finding middle C to playing Amazing Grace with left-hand roots and chord changes:

1. Keyboard map: light every C (then F, D, …, F#, Bb); each key clears as you press it.
2. Finger numbers: C position, C to G up and down, with finger numbers on the keys.
3. G major scale with thumb-under fingering; F# flashes for the first three runs.
4. Building a chord: root, third, fifth, then the whole G, D, Em and C shapes.
5. Inversions: C, G/B, Em, D in close position. Purple keys are shared with the previous chord, so those fingers stay put.
6. Left hand roots: right-hand chord (blue) with left-hand root (green), then octaves.
7. Rhythm patterns: pads, quarter-note pulse, eighth notes. Follow mode with the metronome on.
8. Number system: 1-5-6-4 in G, then C, then D.
9. Capstone: Amazing Grace in G, with the next left-hand change lit one beat early.

A lesson passes when your last three runs average 90% or better, which unlocks the next one. Progress is saved in `course.json`.

### Library
- Built-in hymns: Amazing Grace (G), Be Thou My Vision (D), Holy, Holy, Holy (D), Come Thou Fount (D), It Is Well with My Soul (C) and How Firm a Foundation (G), each with verse 1's words and chords. Plus your imported songs.
- **Import song…** accepts:
  - **MIDI** (`.mid`): assign each track to right hand, left hand, split at middle C, or ignore. By default track 1 is the right hand and track 2 the left; a single track is split at middle C.
  - **MusicXML** (`.musicxml`, `.xml`, `.mxl`): a piano grand staff maps staff 1 to the right hand and staff 2 to the left. Tempo, key, pickup measure, ties and chord symbols are read. Repeats are not expanded; the score is read straight through.
  - **Chord charts**: ChordPro (`.cho`, `[G]inline` chords, `{title:}`, `{key:}`, `{tempo:}`, `{time:}`) or plain chords-over-lyrics `.txt`. There's no timing in a chord chart, so each chord gets one measure; add `{beats_per_chord: 2}` to change that.
  - PDF sheet music: convert it first with MuseScore's PDF import (or Audiveris), then export MusicXML.
- Shows last practiced date and best accuracy per song. Songs are saved in `library.json` and runs in `history.json`, next to `settings.json`.

### Practice
- Falling notes (blue = right hand, green = left hand) with measure numbers and chord symbols, and the upcoming keys highlighted on screen and sent to the light driver.
- **Wait** mode stops until you play the right notes. **Follow** mode keeps tempo and scores hits within about a third of a beat.
- Right / Left / Both hands. The hand you aren't practicing plays automatically if sound is on.
- Tempo slider (20–150%), metronome, and loop a measure range. Space bar plays and pauses.
- **Transpose** by semitone or pick a target key. Notes, chord symbols and the chart all move.
- **Chord-chart mode** (for any song with chord symbols): plays a chord shape per chord symbol, right-hand close voicing (blue) plus left-hand bass (green). Voicings use inversions so the hand moves as little as possible. *Hold chords* or *Play on each beat*. The chart shows lyrics with the current chord highlighted.
- Accuracy = hits ÷ (hits + missed + wrong notes). Each completed run (or loop pass) is saved.

### Improvise
Pick a key (quick buttons for G, C, D, Am, Em, or any of the 12) and a scale: major, major pentatonic, natural minor or minor pentatonic. Every in-key note lights up on screen and on the keyboard. The **root** has its own color (orange on screen; blue LEDs vs white for the other notes, if the keyboard supports color) so you know where to end a phrase. Notes outside the key flash red, and a counter shows in-key vs outside notes.

### Record
The quickest way to add your own arrangements: play a song and save it.

- Set the title, tempo, time signature and (optionally) key, then press **Record**. You get one measure of count-in clicks, and the metronome can keep clicking while you play.
- Press **Stop** to review. **Snap to** (eighth or sixteenth notes, or off) tidies the timing, and **Right hand from** sets the hand split (middle C by default). You can change both after recording.
- **Play back**, **Save to library**, or **Download .mid**. Any library song can also be downloaded as MIDI with its **.mid** button (track 1 right hand, track 2 left), e.g. to tidy it up in MuseScore.

### Keyboard setup
- **Connect:** pick the keyboard's input and output. The choice is saved to `settings.json` in the app's user-data folder (`%APPDATA%\worship-piano-trainer` on Windows, `~/Library/Application Support/worship-piano-trainer` on macOS) and the app reconnects automatically when the keyboard is unplugged and replugged (matched by id, then by name).
- **Keys:** how many octaves your keyboard has (2–7; default 4, two linked GPP-101s). Songs and lessons that need more keys are fitted to your range: the whole song moves by octaves if that helps, and any notes still out of range fold in by an octave. Practice shows a short notice when this happens.
- **On-screen keyboard:** one key per real key, from the chosen lowest key (default C3). Pressed keys turn blue; keys lit by the app show a yellow dot. Click a key to toggle its light.
- **MIDI monitor:** every incoming (and sent) message, hex plus a decoded description, with timestamps.
- **Light test bench:** note-on/off for any key, channel and velocity; *Try all channels* (note-on on channels 1–16 at once — the design doc's first test); a sweep across all your keys on one channel; and a raw hex box that accepts SysEx.

## Finding the light protocol
Follow the steps in the design doc and record what you learn in `lights.md`. When it's known, add a driver in `src/lights/` that implements `LightDriver` (`lightKey`, `clearKey`, `clearAll`) and swap it in for `NoteOnDriver` in `src/ui/App.tsx`.

## Built-in hymns
The hymns come from the [Open Hymnal Project](https://openhymnal.org), whose tunes and texts are public domain. `tools/importOpenHymnal.ts` converts them:

- The melody is verse 1's soprano line, taken from the Open Hymnal MIDI file.
- Chords are named from the four-part harmony, one per measure in 3/4 or per half measure in 4/4. The left hand plays each chord's root, or its bass note for G/B-style chords. These come from the hymnal's harmony, so they're sometimes richer than a typical guitar chart (an Em or A/C# here and there).
- The words and pickup length come from the ABC source.
- Hymns in flat keys are moved to beginner-friendly ones (E♭→D, D♭→C, A♭→G).

To add more, download `OpenHymnal<edition>-midi.zip` and `-abc.zip` from openhymnal.org, unzip both into one folder, add the hymn to `HYMNS` in the script, and run:

```
npm run import-hymns -- path/to/folder
```

## Code layout
| Folder | Job |
| --- | --- |
| `electron/` | Main process: window, Web MIDI + SysEx permissions, settings file I/O |
| `src/midi/` | Port discovery, input events, output send, reconnect; message helpers |
| `src/lights/` | `LightDriver` interface and `NoteOnDriver` |
| `src/ui/` | React components |
| `src/store/` | Settings persistence |
| `src/songs/` | Song format, importers, chords, transpose, built-in hymns |
| `src/engine/` | Practice engine and audio |
| `src/course/` | The nine lessons |
| `tools/` | Hymn importer (dev only) |

## Sounds
The sound menu in the header picks the instrument used for your playing, autoplay and playback: **Grand piano** (sampled), **Soft grand** (the same samples, mellower), **Electric piano** (synthesized) and **Simple tone**.

Piano samples: [Salamander Grand Piano V3](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), via the `@audio-samples/piano-mp3-velocity8` package. They are bundled in `public/samples/grand` so they work offline.

## Advanced mode
Practice and lessons have a **Guided / Advanced** switch. In Advanced nothing lights up ahead of time: no key lights, finger numbers or falling notes (you can turn falling notes back on). A key lights when you play it correctly, and a wrong key flashes red on screen. **Hint** (or `/`) shows the next notes for 2 seconds. Advanced runs, and the hints used, are marked in your recent runs.

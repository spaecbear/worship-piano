# Worship Piano Trainer

Personal desktop app that teaches worship songs on two linked Gemini PianoProdigy GPP-101 keyboards (48 keys), lighting the next keys to press. Design: `Worship piano trainer.pdf`.

**Status:** milestones 1–5 are built: Connect, Light test bench (protocol still unconfirmed), Play a song, Practice tools, Library. Next: 6 (chord charts, transpose, MusicXML) and 7 (introduction course).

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
The app has three tabs: **Library**, **Practice** and **Keyboard setup**.

### Without a keyboard
You can practice before the keyboard arrives. Play with the computer keys: the bottom row `Z S X D C V G B H N J M ,` is C3–C4, and the top row `Q 2 W 3 E R 5 T 6 Y 7 U I 9 O 0 P` is C4–E5. You can also click the on-screen keys. The **Sound** checkbox plays notes through the computer speakers.

### Library
- Built-in songs (Amazing Grace for now) plus your imported MIDI files.
- **Import MIDI…** lets you set the title and key and assign each track to right hand, left hand, split at middle C, or ignore. By default track 1 is the right hand and track 2 the left; a single track is split at middle C.
- Shows last practiced date and best accuracy per song. Songs are saved in `library.json` and runs in `history.json`, next to `settings.json`.

### Practice
- Falling notes (blue = right hand, green = left hand) with measure numbers and chord symbols, and the upcoming keys highlighted on screen and sent to the light driver.
- **Wait** mode stops until you play the right notes. **Follow** mode keeps tempo and scores hits within about a third of a beat.
- Right / Left / Both hands. The hand you aren't practicing plays automatically if sound is on.
- Tempo slider (20–150%), metronome, and loop a measure range. Space bar plays and pauses.
- Accuracy = hits ÷ (hits + missed + wrong notes). Each completed run (or loop pass) is saved.

### Keyboard setup
- **Connect:** pick the keyboard's input and output. The choice is saved to `settings.json` in the app's user-data folder (`%APPDATA%\worship-piano-trainer` on Windows, `~/Library/Application Support/worship-piano-trainer` on macOS) and the app reconnects automatically when the keyboard is unplugged and replugged (matched by id, then by name).
- **On-screen keyboard:** 48 keys from the chosen lowest key (default C3). Pressed keys turn blue; keys lit by the app show a yellow dot. Click a key to toggle its light.
- **MIDI monitor:** every incoming (and sent) message, hex plus a decoded description, with timestamps.
- **Light test bench:** note-on/off for any key, channel and velocity; *Try all channels* (note-on on channels 1–16 at once — the design doc's first test); a 48-key sweep on one channel; and a raw hex box that accepts SysEx.

## Finding the light protocol
Follow the steps in the design doc and record what you learn in `lights.md`. When it's known, add a driver in `src/lights/` that implements `LightDriver` (`lightKey`, `clearKey`, `clearAll`) and swap it in for `NoteOnDriver` in `src/ui/App.tsx`.

## Code layout
| Folder | Job |
| --- | --- |
| `electron/` | Main process: window, Web MIDI + SysEx permissions, settings file I/O |
| `src/midi/` | Port discovery, input events, output send, reconnect; message helpers |
| `src/lights/` | `LightDriver` interface and `NoteOnDriver` |
| `src/ui/` | React components |
| `src/store/` | Settings persistence |
| `src/songs/`, `src/engine/` | Stubs with TODOs for milestones 3–4 |

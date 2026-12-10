# Worship Piano Trainer

Personal desktop app that teaches worship songs on two linked Gemini PianoProdigy GPP-101 keyboards (48 keys), lighting the next keys to press. Design: `Worship piano trainer.pdf`.

**Status:** milestones 1 (Connect) and 2 (Light test bench) are built.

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

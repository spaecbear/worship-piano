# songs/ — TODO (milestone 3+)

- Internal format: `{ pitch, startBeat, lengthBeats, hand: 'L' | 'R' }[]` plus tempo map, time signature, key, measures.
- MIDI import with `@tonejs/midi`; hand mapping from tracks/channels (track 1 = right, track 2 = left by default, editable on import).
- Later: MusicXML (.musicxml/.mxl, staves → hands, chord symbols) and ChordPro (.cho/.txt) for chord-chart mode.
- Record mode: capture keyboard input and save as MIDI.

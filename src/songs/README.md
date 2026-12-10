# songs/

- `types.ts`: internal song format (notes with pitch, start beat, length, hand; chord symbols; chart lines).
- Importers produce an `ImportDraft` (`draft.ts`) that the import dialog maps to hands: `midiImport.ts`, `musicXmlImport.ts`, `chordProImport.ts`; `importFile.ts` picks by extension.
- `chords.ts`: chord symbol parsing, transposing, voicing. `chordChart.ts`: chord-chart mode notes. `transpose.ts`.
- `builtin.ts`: public-domain songs that ship with the app.

TODO: the other built-in hymns, record mode (play a song on the keyboard and save it as MIDI), expanding MusicXML repeats.

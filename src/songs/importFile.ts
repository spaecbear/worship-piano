import { parseChordPro } from './chordProImport';
import type { ImportDraft } from './draft';
import { parseMidi } from './midiImport';
import { parseMusicXml, readMxl } from './musicXmlImport';

export const IMPORT_ACCEPT = '.mid,.midi,.musicxml,.xml,.mxl,.cho,.chordpro,.chopro,.crd,.pro,.txt';

export async function importFile(file: File): Promise<ImportDraft> {
  const name = file.name;
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'mid' || ext === 'midi') return parseMidi(await file.arrayBuffer(), name);
  if (ext === 'mxl') return parseMusicXml(readMxl(await file.arrayBuffer()), name);
  if (ext === 'musicxml' || ext === 'xml') return parseMusicXml(await file.text(), name);
  return parseChordPro(await file.text(), name);
}

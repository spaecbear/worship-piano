import { loadJson, saveJson } from './jsonStore';

export interface Settings {
  inputId: string | null;
  inputName: string | null;
  outputId: string | null;
  outputName: string | null;
  /** MIDI note number of the leftmost on-screen key. Default C3 = 48. */
  startNote: number;
  /** Channel (1-16) used by the NoteOnDriver. */
  lightChannel: number;
  lightVelocity: number;
  /** Play notes through the computer's speakers (in case the keyboard is silent). */
  soundOn: boolean;
  volume: number;
  /** Lowest note (a C) of the computer-keyboard home row. */
  kbBase: number;
  /** Number keys 1-8 play left-hand C3..C4. */
  kbSplit: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  inputId: null,
  inputName: null,
  outputId: null,
  outputName: null,
  startNote: 48,
  lightChannel: 1,
  lightVelocity: 127,
  soundOn: true,
  volume: 0.5,
  kbBase: 60,
  kbSplit: false,
};

export async function loadSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...((await loadJson<Partial<Settings>>('settings')) ?? {}) };
}

export const saveSettings = (s: Settings) => saveJson('settings', s);

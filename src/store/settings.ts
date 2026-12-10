// Settings persisted to a local JSON file via the Electron preload bridge.
// Falls back to localStorage when running in a plain browser (vite dev without Electron).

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
}

export const DEFAULT_SETTINGS: Settings = {
  inputId: null,
  inputName: null,
  outputId: null,
  outputName: null,
  startNote: 48,
  lightChannel: 1,
  lightVelocity: 127,
};

interface SettingsApi {
  load(): Promise<Partial<Settings> | null>;
  save(data: Settings): Promise<boolean>;
}

declare global {
  interface Window {
    settingsApi?: SettingsApi;
  }
}

const LS_KEY = 'worship-piano-settings';

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = window.settingsApi
      ? await window.settingsApi.load()
      : JSON.parse(localStorage.getItem(LS_KEY) ?? 'null');
    return { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  try {
    if (window.settingsApi) await window.settingsApi.save(s);
    else localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch (err) {
    console.error('Failed to save settings', err);
  }
}

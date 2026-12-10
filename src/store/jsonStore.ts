// Thin wrapper over the Electron preload bridge. Falls back to localStorage in a
// plain browser so the UI can still be developed with `vite` alone.

export type StoreName = 'settings' | 'library' | 'history' | 'course';

interface StoreApi {
  load(name: StoreName): Promise<unknown>;
  save(name: StoreName, data: unknown): Promise<boolean>;
}

declare global {
  interface Window {
    storeApi?: StoreApi;
  }
}

const lsKey = (name: StoreName) => `worship-piano-${name}`;

export async function loadJson<T>(name: StoreName): Promise<T | null> {
  try {
    if (window.storeApi) return (await window.storeApi.load(name)) as T | null;
    return JSON.parse(localStorage.getItem(lsKey(name)) ?? 'null');
  } catch {
    return null;
  }
}

export async function saveJson(name: StoreName, data: unknown): Promise<void> {
  try {
    if (window.storeApi) await window.storeApi.save(name, data);
    else localStorage.setItem(lsKey(name), JSON.stringify(data));
  } catch (err) {
    console.error(`Failed to save ${name}`, err);
  }
}

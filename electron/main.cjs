// Electron main process: creates the window, grants Web MIDI permissions,
// and persists settings as a local JSON file in the user data folder.
const { app, BrowserWindow, session, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

// Local JSON files in the user-data folder: settings, song library, practice history.
const STORE_NAMES = new Set(['settings', 'library', 'history', 'course']);
const storePath = (name) => {
  if (!STORE_NAMES.has(name)) throw new Error(`Unknown store: ${name}`);
  return path.join(app.getPath('userData'), `${name}.json`);
};

ipcMain.handle('store:load', (_e, name) => {
  try {
    return JSON.parse(fs.readFileSync(storePath(name), 'utf8'));
  } catch {
    return null;
  }
});

ipcMain.handle('store:save', (_e, name, data) => {
  const file = storePath(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
  fs.renameSync(file + '.tmp', file);
  return true;
});

const MIDI_PERMISSIONS = new Set(['clipboard-sanitized-write', 'midi', 'midiSysex']);

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    title: 'Worship Piano Trainer',
    backgroundColor: '#14161c',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) win.loadURL(devUrl);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(MIDI_PERMISSIONS.has(permission));
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) =>
    MIDI_PERMISSIONS.has(permission),
  );
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

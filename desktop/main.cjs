// The Windows and Mac app: a locked-down window around the same screens the phones use.
const { app, BrowserWindow, ipcMain, Menu, net, protocol, session, shell, systemPreferences } = require('electron');
const { existsSync, statSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WEB = path.join(app.isPackaged ? process.resourcesPath : __dirname, 'web');
const ORIGIN = 'app://dast-e-kher';
const SCHEME = 'dastekher';
let win = null;
let finishSignIn = null;

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
if (app.isPackaged) app.setAsDefaultProtocolClient(SCHEME);
else app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(__dirname)]);

/** Google or Apple has sent the person back: dastekher://auth?code=... */
function receive(url) {
  if (!url?.startsWith(`${SCHEME}://auth`)) return;
  finishSignIn?.(url);
  if (win?.isMinimized()) win.restore();
  win?.focus();
}

function openOutside(url) {
  if (/^(https|mailto):/i.test(url)) shell.openExternal(url);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 800, minWidth: 380, minHeight: 600, backgroundColor: '#FFFFFF', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(`${ORIGIN}/`)) return;
    event.preventDefault();
    openOutside(url);
  });
  win.on('closed', () => (win = null));
  win.loadURL(`${ORIGIN}/`);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_event, argv) => receive(argv.find((a) => a.startsWith(`${SCHEME}://`)))); // Windows
  app.on('open-url', (event, url) => {
    event.preventDefault();
    receive(url); // Mac
  });

  app.whenReady().then(() => {
    protocol.handle('app', (request) => {
      const wanted = path.normalize(path.join(WEB, decodeURIComponent(new URL(request.url).pathname)));
      const inside = wanted.startsWith(WEB + path.sep) && existsSync(wanted) && statSync(wanted).isFile();
      return net.fetch(pathToFileURL(inside ? wanted : path.join(WEB, 'index.html')).toString());
    });
    // Our own screens may use the location, the microphone (voice messages, never the camera) and full-screen video.
    session.defaultSession.setPermissionRequestHandler(async (contents, permission, allow, details) => {
      if (!(details?.requestingUrl || contents.getURL()).startsWith(ORIGIN)) return allow(false);
      if (permission !== 'media') return allow(['geolocation', 'fullscreen'].includes(permission));
      const kinds = details.mediaTypes ?? [];
      if (!kinds.length || kinds.some((kind) => kind !== 'audio')) return allow(false);
      allow(process.platform !== 'darwin' || (await systemPreferences.askForMediaAccess('microphone')));
    });

    // The map's owner asks every app to say who it is.
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://tile.openstreetmap.org/*'] }, ({ requestHeaders }, send) => {
      send({ requestHeaders: { ...requestHeaders, 'User-Agent': 'Dast-e-kher/1.0 (+https://dastekher.vercel.app)' } });
    });

    ipcMain.handle('sign-in', (_event, url) => {
      if (typeof url !== 'string' || !url.startsWith('https://')) return null;
      finishSignIn?.(null);
      return new Promise((resolve) => {
        const timer = setTimeout(() => finishSignIn?.(null), 5 * 60_000);
        finishSignIn = (result) => {
          clearTimeout(timer);
          finishSignIn = null;
          resolve(result);
        };
        shell.openExternal(url);
      });
    });

    ipcMain.handle('read-version', async (_event, url) => {
      if (typeof url !== 'string' || !/^https:\/\/github\.com\/[^?#]+\/version(-mac)?\.txt$/.test(url)) throw new Error('bad address');
      const res = await net.fetch(url, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`network ${res.status}`);
      return (await res.text()).slice(0, 20);
    });

    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    createWindow();
    app.on('activate', () => win ?? createWindow());
  });
  app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
}

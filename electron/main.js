const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  shell,
  screen,
  nativeImage
} = require('electron');
const http = require('http');
const crypto = require('crypto');
const os = require('os');
const fs = require('fs');
const path = require('path');

const isSmokeTest = process.argv.includes('--smoke-test') || process.env.VITALDECK_SMOKE_TEST === '1';
const SYNC_PORT = 18421;
const MAX_PAYLOAD_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
const DIST_INDEX = path.join(__dirname, '..', 'dist', 'index.html');
const PRELOAD_PATH = path.join(__dirname, 'preload.js');
const ICON_PATH = path.join(__dirname, '..', 'assets', 'icon.png');
const ICON_ICO_PATH = path.join(__dirname, '..', 'assets', 'icon.ico');

const dataDir = path.join(app.getPath('userData'), 'data');
const datasetFile = path.join(dataDir, 'dataset.json');
const syncConfigFile = path.join(dataDir, 'sync.json');

let mainWindow = null;
let syncServer = null;
let syncToken = loadOrCreateToken();
const syncAuthFails = new Map(); // remoteAddress -> { count, resetAt }

function ensureDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

function loadOrCreateToken() {
  try {
    if (fs.existsSync(syncConfigFile)) {
      const cfg = JSON.parse(fs.readFileSync(syncConfigFile, 'utf8'));
      if (typeof cfg.token === 'string' && cfg.token.length >= 6) return cfg.token;
    }
  } catch {}
  ensureDir();
  const tok = String(crypto.randomInt(100000, 999999));
  try {
    fs.writeFileSync(syncConfigFile, JSON.stringify({ token: tok }, null, 2));
  } catch {}
  return tok;
}

function listCandidateUrls() {
  const urls = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const addr of ifaces[name] || []) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      // Highlight Tailscale (100.64.0.0/10) and private LAN addresses
      urls.push(`http://${addr.address}:${SYNC_PORT}`);
    }
  }
  urls.sort((a, b) => {
    const ta = a.includes('://100.') ? 0 : 1;
    const tb = b.includes('://100.') ? 0 : 1;
    return ta - tb;
  });
  return urls.length ? urls : [`http://127.0.0.1:${SYNC_PORT}`];
}

function loadDatasetDisk() {
  try {
    if (fs.existsSync(datasetFile)) {
      return JSON.parse(fs.readFileSync(datasetFile, 'utf8'));
    }
  } catch {}
  return null;
}

function saveDatasetDisk(ds) {
  ensureDir();
  const tmpFile = `${datasetFile}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(ds), 'utf8');
  fs.renameSync(tmpFile, datasetFile);
}

function startSyncServer() {
  if (syncServer) return Promise.resolve(getSyncStatus());
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      // Minimal safe CORS only for paired native Android WebView origin
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-VitalDeck-Token');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ app: 'VitalDeck', status: 'ok', port: SYNC_PORT }));
        return;
      }

      if (req.method === 'POST' && req.url.split('?')[0] === '/api/sync') {
        const ip = req.socket?.remoteAddress || 'unknown';
        const now = Date.now();
        const rec = syncAuthFails.get(ip);
        if (rec && now < rec.resetAt && rec.count >= 10) {
          res.writeHead(429, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Too many failed pairing attempts. Try again in 60s.' }));
          return;
        }
        const provided = String(req.headers['x-vitaldeck-token'] || '');
        if (!provided || provided.length !== syncToken.length ||
          !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(syncToken))) {
          const nextRec = (!rec || now >= rec.resetAt) ? { count: 1, resetAt: now + 60000 } : { count: rec.count + 1, resetAt: rec.resetAt };
          syncAuthFails.set(ip, nextRec);
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid pairing token' }));
          return;
        }
        syncAuthFails.delete(ip);
        let bytes = 0;
        let tooLarge = false;
        const chunks = [];
        req.on('data', (chunk) => {
          if (tooLarge) return;
          bytes += chunk.length;
          if (bytes > MAX_PAYLOAD_BYTES) {
            tooLarge = true;
            chunks.length = 0;
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Payload too large' }));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', () => {
          if (tooLarge) return;
          try {
            const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            if (!payload || typeof payload !== 'object') {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Invalid JSON object' }));
              return;
            }
            saveDatasetDisk(payload);
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('sync:received', payload);
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              ok: true,
              receivedDays: Array.isArray(payload.dailyMetrics) ? payload.dailyMetrics.length : 0,
              receivedSleeps: Array.isArray(payload.sleepSessions) ? payload.sleepSessions.length : 0
            }));
          } catch (e) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: e.message }));
          }
        });
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    });

    server.on('error', reject);
    server.listen(SYNC_PORT, '0.0.0.0', () => {
      syncServer = server;
      resolve(getSyncStatus());
    });
  });
}

function stopSyncServer() {
  return new Promise((resolve) => {
    if (!syncServer) return resolve(getSyncStatus());
    syncServer.close(() => {
      syncServer = null;
      resolve(getSyncStatus());
    });
  });
}

function getSyncStatus() {
  return {
    running: Boolean(syncServer),
    port: SYNC_PORT,
    token: syncToken,
    urls: listCandidateUrls()
  };
}

/** RFC 8252 loopback OAuth 2.0 PKCE flow for user-supplied Google Cloud Client ID */
async function startGoogleOAuthPkce(clientId) {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('hex');

  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    const finish = (fn, arg, server) => {
      if (settled) return;
      settled = true;
      if (timer) { clearTimeout(timer); timer = null; }
      if (server) { try { server.close(); } catch {} }
      fn(arg);
    };
    const server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url || '/', 'http://127.0.0.1');
        if (u.pathname !== '/callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const code = u.searchParams.get('code');
        const retState = u.searchParams.get('state');
        const err = u.searchParams.get('error');
        if (err || !code || retState !== state) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h2>VitalDeck OAuth iptal edildi veya başarısız oldu.</h2>');
          return finish(reject, new Error(err || 'OAuth state/code mismatch'), server);
        }
        const port = server.address().port;
        const redirectUri = `http://127.0.0.1:${port}/callback`;
        const tokResp = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            code,
            code_verifier: verifier,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri
          })
        });
        const tokJson = await tokResp.json();
        if (!tokResp.ok || !tokJson.access_token) {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h2>Token alınamadı. Google Cloud Client tipinin Desktop App olduğundan emin olun.</h2>');
          return finish(reject, new Error(tokJson.error_description || tokJson.error || 'Token exchange failed'), server);
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h2>VitalDeck bağlantısı tamamlandı! Bu pencereyi kapatabilirsiniz.</h2>');
        finish(resolve, { accessToken: tokJson.access_token, expiresIn: tokJson.expires_in }, server);
      } catch (e) {
        finish(reject, e, server);
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      const redirectUri = `http://127.0.0.1:${port}/callback`;
      const scopes = [
        'https://www.googleapis.com/auth/fitness.activity.read',
        'https://www.googleapis.com/auth/fitness.heart_rate.read',
        'https://www.googleapis.com/auth/fitness.sleep.read',
        'https://www.googleapis.com/auth/fitness.body.read',
        'https://www.googleapis.com/auth/fitness.oxygen_saturation.read'
      ].join(' ');
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', scopes);
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('access_type', 'offline');
      shell.openExternal(authUrl.toString()).catch((e) => finish(reject, e, server));
    });

    timer = setTimeout(() => {
      finish(reject, new Error('OAuth timeout (180s)'), server);
    }, 180000);
  });
}

const settingsFile = path.join(dataDir, 'window-prefs.json');

function loadWindowPrefs() {
  try {
    if (fs.existsSync(settingsFile)) return JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  } catch {}
  return { theme: 'dark' };
}

function buildAppMenu() {
  const isMac = process.platform === 'darwin';
  if (!isMac) return;
  const template = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  const prefs = loadWindowPrefs();
  const isMac = process.platform === 'darwin';
  const icon = !isMac && fs.existsSync(ICON_ICO_PATH)
    ? nativeImage.createFromPath(ICON_ICO_PATH)
    : (fs.existsSync(ICON_PATH) ? nativeImage.createFromPath(ICON_PATH) : nativeImage.createEmpty());

  if (isMac && app.dock && fs.existsSync(ICON_PATH)) {
    try { app.dock.setIcon(ICON_PATH); } catch {}
  }

  mainWindow = new BrowserWindow({
    width: Math.min(wa.width, 1380),
    height: Math.min(wa.height, 900),
    minWidth: 920,
    minHeight: 620,
    frame: isMac,
    backgroundColor: prefs.theme === 'light' || prefs.theme === 'broadsheet' ? '#f3f5f8' : '#0b0f14',
    title: 'VitalDeck',
    icon,
    show: false,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (!isSmokeTest) mainWindow.show();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(DIST_INDEX);
  }
}

const gotLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    buildAppMenu();
    createWindow();
    ipcMain.handle('sync:info', () => getSyncStatus());
    ipcMain.handle('sync:toggle', (_e, enable) => (enable ? startSyncServer() : stopSyncServer()));
    ipcMain.handle('data:load', () => loadDatasetDisk());
    ipcMain.handle('data:save', (_e, ds) => {
      saveDatasetDisk(ds);
      return true;
    });
    ipcMain.handle('prefs:theme', (_e, theme) => {
      try {
        ensureDir();
        const t = theme === 'light' || theme === 'broadsheet' ? 'light' : 'dark';
        fs.writeFileSync(settingsFile, JSON.stringify({ theme: t }), 'utf8');
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setBackgroundColor(t === 'light' ? '#f3f5f8' : '#0b0f14');
        }
      } catch {}
      return true;
    });
    ipcMain.handle('oauth:google', (_e, clientId) => startGoogleOAuthPkce(clientId));
    ipcMain.handle('window:control', (_e, action) => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (action === 'min') mainWindow.minimize();
      else if (action === 'max') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
      else if (action === 'close') mainWindow.close();
    });

    if (isSmokeTest) {
      const errors = [];
      mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
        errors.push(`did-fail-load ${code}: ${desc}`);
      });
      mainWindow.webContents.on('preload-error', (_e, _p, err) => {
        errors.push(`preload-error: ${err?.message || err}`);
      });
      setTimeout(() => {
        console.log('VITALDECK_SMOKE_REPORT=' + JSON.stringify({ smokeOk: errors.length === 0, errors }));
        app.exit(errors.length === 0 ? 0 : 1);
      }, 4000);
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.on('before-quit', () => {
    if (syncServer) {
      try { syncServer.close(); } catch {}
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' || isSmokeTest) {
      if (syncServer) {
        try { syncServer.close(); } catch {}
      }
      app.quit();
    }
  });
}

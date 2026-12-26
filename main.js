const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const path = require('path');
const os = require('os');
const { createStore } = require('./main/db');
const { registerIpc } = require('./main/ipc');

const isSmokeTest = process.argv.includes('--smoke-test');

if (isSmokeTest) {
  app.setPath('userData', path.join(os.tmpdir(), 'duevia-smoke-' + Date.now()));
}

let mainWindow = null;
let splashWindow = null;
let store = null;

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 460,
    height: 350,
    frame: false,
    resizable: false,
    maximizable: false,
    show: false,
    backgroundColor: '#0b1526',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  splashWindow.loadFile(path.join(__dirname, 'renderer', 'splash.html'));
  splashWindow.once('ready-to-show', function () {
    if (splashWindow) splashWindow.show();
  });
  splashWindow.on('closed', function () {
    splashWindow = null;
  });
}

function hardenWindow(win) {
  win.webContents.setWindowOpenHandler(function (details) {
    if (/^https?:\/\//i.test(details.url)) {
      shell.openExternal(details.url);
    }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', function (event, url) {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
}

function createMainWindow(showWhenReady) {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: '#f4f6fb',
    title: 'Duevia',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'renderer', 'assets', 'logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  hardenWindow(mainWindow);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', function () {
    if (showWhenReady && mainWindow) mainWindow.show();
  });

  mainWindow.on('closed', function () {
    mainWindow = null;
  });

  return mainWindow;
}

function runSmokeTest() {
  const win = createMainWindow(false);
  win.webContents.once('did-finish-load', async function () {
    try {
      const result = await win.webContents.executeJavaScript(`
        (async function () {
          const waitFor = function (fn, label, timeout) {
            const limit = timeout || 8000;
            return new Promise(function (resolve, reject) {
              const started = Date.now();
              const timer = setInterval(function () {
                try {
                  if (fn()) {
                    clearInterval(timer);
                    resolve(true);
                  } else if (Date.now() - started > limit) {
                    clearInterval(timer);
                    reject(new Error('Timed out waiting for ' + label));
                  }
                } catch (err) {
                  clearInterval(timer);
                  reject(err);
                }
              }, 60);
            });
          };

          await waitFor(function () {
            return document.querySelector('#authView') &&
              !document.querySelector('#authView').classList.contains('hidden');
          }, 'login screen');

          const bridge = window.duevia;
          if (!bridge) throw new Error('Preload bridge missing');
          if (typeof window.DueviaApp.reload !== 'function') throw new Error('App reload missing');

          const badLogin = await bridge.login({ email: 'demo@duevia.app', password: 'wrong-pass' });
          if (badLogin.ok) throw new Error('Invalid login was accepted');

          const login = await bridge.login({ email: 'demo@duevia.app', password: 'Duevia@123' });
          if (!login.ok) throw new Error('Demo login failed: ' + login.error);

          await window.DueviaApp.reload();
          await waitFor(function () {
            return document.querySelectorAll('.stat-card').length === 4 &&
              document.querySelector('#appView') &&
              !document.querySelector('#appView').classList.contains('hidden');
          }, 'dashboard cards');

          const cards = Array.from(document.querySelectorAll('.stat-card .stat-value'))
            .map(function (el) { return el.textContent.trim(); });

          window.DueviaApp.navigate('deadlines');
          await waitFor(function () {
            return document.querySelectorAll('#deadlineTableBody tr[data-id]').length > 0;
          }, 'deadline rows');
          const rowCount = document.querySelectorAll('#deadlineTableBody tr[data-id]').length;

          const search = document.querySelector('#deadlineSearch');
          search.value = 'passport';
          search.dispatchEvent(new Event('input', { bubbles: true }));
          await waitFor(function () {
            const rows = document.querySelectorAll('#deadlineTableBody tr[data-id]');
            return rows.length > 0 && rows.length < rowCount;
          }, 'search results');
          const filteredCount = document.querySelectorAll('#deadlineTableBody tr[data-id]').length;
          search.value = '';
          search.dispatchEvent(new Event('input', { bubbles: true }));

          window.DueviaApp.navigate('reminders');
          await waitFor(function () {
            return document.querySelector('#remindersView') &&
              !document.querySelector('#remindersView').classList.contains('hidden');
          }, 'reminders view');

          window.DueviaApp.navigate('profile');
          await waitFor(function () {
            return document.querySelector('#profileName') &&
              document.querySelector('#profileName').value.length > 0;
          }, 'profile form');

          const created = await bridge.createDeadline({
            department: 'Smoke Test Department',
            service: 'Smoke Test Service',
            category: 'Other',
            applicationDate: window.DueviaDomain.todayISO(),
            deadlineDate: window.DueviaDomain.addDays(window.DueviaDomain.todayISO(), 4),
            priority: 'Low'
          });
          if (!created.ok) throw new Error('Create deadline failed: ' + created.error);
          const removed = await bridge.deleteDeadline({ id: created.deadline.id });
          if (!removed.ok) throw new Error('Delete deadline failed: ' + removed.error);

          return {
            ok: true,
            cards: cards,
            rowCount: rowCount,
            filteredCount: filteredCount,
            user: login.user.email
          };
        })()
      `);
      console.log('SMOKE_RESULT ' + JSON.stringify(result));
      app.exit(result && result.ok ? 0 : 1);
    } catch (err) {
      console.error('SMOKE_ERROR', err);
      app.exit(1);
    }
  });
}

app.whenReady().then(function () {
  Menu.setApplicationMenu(null);
  store = createStore(app.getPath('userData'));
  store.load();
  store.seedDemo();
  registerIpc(ipcMain, store);

  if (isSmokeTest) {
    runSmokeTest();
    return;
  }

  createSplashWindow();
  const main = createMainWindow(false);

  const splashDelay = new Promise(function (resolve) {
    setTimeout(resolve, 1500);
  });

  Promise.all([
    splashDelay,
    new Promise(function (resolve) {
      main.webContents.once('did-finish-load', resolve);
    })
  ]).then(function () {
    if (!mainWindow) return;
    mainWindow.show();
    if (splashWindow) {
      splashWindow.close();
      splashWindow = null;
    }
  });

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow(true);
    }
  });
});

app.on('window-all-closed', function () {
  app.quit();
});

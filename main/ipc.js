/* Registers all IPC handlers between the Electron main process and the renderer. */
function registerIpc(ipcMain, store) {
  function handle(channel, fn) {
    ipcMain.handle(channel, async function (event, payload) {
      try {
        return fn(payload);
      } catch (err) {
        console.error('[Duevia] IPC error on ' + channel + ':', err);
        return { ok: false, error: 'Something went wrong. Please try again.' };
      }
    });
  }

  handle('session:get', function () {
    return { ok: true, user: store.session() };
  });
  handle('auth:register', function (payload) {
    return store.register(payload);
  });
  handle('auth:login', function (payload) {
    return store.login(payload);
  });
  handle('auth:logout', function () {
    return store.logout();
  });
  handle('data:get', function () {
    return store.getData();
  });
  handle('deadline:create', function (payload) {
    return store.createDeadline(payload);
  });
  handle('deadline:update', function (payload) {
    const record = payload || {};
    return store.updateDeadline(record.id, record);
  });
  handle('deadline:toggle', function (payload) {
    return store.toggleDeadline(payload && payload.id);
  });
  handle('deadline:delete', function (payload) {
    return store.deleteDeadline(payload && payload.id);
  });
  handle('profile:update', function (payload) {
    return store.updateProfile(payload);
  });
  handle('settings:update', function (payload) {
    return store.updateSettings(payload);
  });
  handle('samples:load', function () {
    return store.loadSampleDeadlines();
  });
}

module.exports = { registerIpc: registerIpc };

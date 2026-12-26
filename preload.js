/*
 * Preload script: exposes a small, explicit API to the app UI.
 * No Node.js access is handed to the renderer directly.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('duevia', {
  session: function () {
    return ipcRenderer.invoke('session:get');
  },
  register: function (payload) {
    return ipcRenderer.invoke('auth:register', payload);
  },
  login: function (payload) {
    return ipcRenderer.invoke('auth:login', payload);
  },
  logout: function () {
    return ipcRenderer.invoke('auth:logout');
  },
  getData: function () {
    return ipcRenderer.invoke('data:get');
  },
  createDeadline: function (payload) {
    return ipcRenderer.invoke('deadline:create', payload);
  },
  updateDeadline: function (payload) {
    return ipcRenderer.invoke('deadline:update', payload);
  },
  toggleDeadline: function (payload) {
    return ipcRenderer.invoke('deadline:toggle', payload);
  },
  deleteDeadline: function (payload) {
    return ipcRenderer.invoke('deadline:delete', payload);
  },
  updateProfile: function (payload) {
    return ipcRenderer.invoke('profile:update', payload);
  },
  updateSettings: function (payload) {
    return ipcRenderer.invoke('settings:update', payload);
  },
  loadSamples: function () {
    return ipcRenderer.invoke('samples:load');
  }
});

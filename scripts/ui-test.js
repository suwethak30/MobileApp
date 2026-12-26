/*
 * Duevia end-to-end UI test (drives the real rendered app in Electron).
 * Uses a temporary user-data folder so real user data is never touched.
 *
 * Run with: npm run ui-test
 * Screenshots are written to the system temp folder: <temp>/duevia-ui-shots
 */
const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { createStore } = require('../main/db');
const { registerIpc } = require('../main/ipc');

const ROOT = path.join(__dirname, '..');
const SHOTS_DIR = path.join(os.tmpdir(), 'duevia-ui-shots');
app.setPath('userData', path.join(os.tmpdir(), 'duevia-ui-test-' + Date.now()));

let win = null;
let store = null;
let passed = 0;
let failed = 0;

const PRELUDE = `
  window.__t = {
    sleep: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
    waitFor: function (fn, label, timeout) {
      var limit = timeout || 8000;
      return new Promise(function (resolve, reject) {
        var start = Date.now();
        var timer = setInterval(function () {
          var ok = false;
          try { ok = !!fn(); } catch (e) { ok = false; }
          if (ok) { clearInterval(timer); resolve(true); }
          else if (Date.now() - start > limit) { clearInterval(timer); reject(new Error('Timed out waiting for: ' + label)); }
        }, 40);
      });
    },
    setVal: function (sel, value) {
      var el = document.querySelector(sel);
      if (!el) throw new Error('Missing element: ' + sel);
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    click: function (sel) {
      var el = document.querySelector(sel);
      if (!el) throw new Error('Missing element: ' + sel);
      el.click();
    },
    text: function (sel) {
      var el = document.querySelector(sel);
      return el ? el.textContent.trim() : '';
    },
    rows: function () { return Array.prototype.slice.call(document.querySelectorAll('#deadlineTableBody tr[data-id]')); },
    rowByText: function (text) {
      return this.rows().find(function (tr) { return tr.textContent.indexOf(text) !== -1; }) || null;
    },
    statValues: function () {
      return Array.prototype.map.call(document.querySelectorAll('.stat-card .stat-value'), function (el) { return el.textContent.trim(); });
    },
    waitModalClosed: function () {
      return this.waitFor(function () { return document.getElementById('modalRoot').classList.contains('hidden'); }, 'modal closed');
    },
    waitModalOpen: function () {
      return this.waitFor(function () { return !document.getElementById('modalRoot').classList.contains('hidden'); }, 'modal open');
    }
  };
`;

function assert(condition, message) {
  if (!condition) throw new Error('Assertion failed: ' + message);
}

async function run(code) {
  return win.webContents.executeJavaScript('(async function () { var t = window.__t; ' + code + ' })()', true);
}

async function installPrelude() {
  await win.webContents.executeJavaScript('(function () { ' + PRELUDE + ' })(); true;', true);
}

async function capture(name) {
  if (!fs.existsSync(SHOTS_DIR)) fs.mkdirSync(SHOTS_DIR, { recursive: true });
  await new Promise(function (resolve) { setTimeout(resolve, 320); });
  const image = await win.webContents.capturePage();
  const file = path.join(SHOTS_DIR, name + '.png');
  fs.writeFileSync(file, image.toPNG());
  return file;
}

async function step(name, fn) {
  try {
    const result = await fn();
    passed += 1;
    console.log('  PASS  ' + name + (result !== undefined ? '  ' + JSON.stringify(result) : ''));
  } catch (err) {
    failed += 1;
    console.error('  FAIL  ' + name);
    console.error('        ' + (err && err.message ? err.message : err));
    try { await capture('FAILED-' + name.replace(/[^a-z0-9]+/gi, '-')); } catch (e) { /* ignore */ }
  }
}

async function main() {
  Menu.setApplicationMenu(null);
  store = createStore(app.getPath('userData'));
  store.load();
  store.seedDemo();
  registerIpc(ipcMain, store);

  win = new BrowserWindow({
    width: 1360,
    height: 900,
    show: false,
    backgroundColor: '#f4f6fb',
    title: 'Duevia',
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false
    }
  });

  const consoleErrors = [];
  win.webContents.on('console-message', function (event, level, message) {
    if (level >= 2) consoleErrors.push(message);
  });

  await win.loadFile(path.join(ROOT, 'renderer', 'index.html'));
  if (fs.existsSync(SHOTS_DIR)) {
    fs.readdirSync(SHOTS_DIR).forEach(function (name) { fs.unlinkSync(path.join(SHOTS_DIR, name)); });
  }
  win.showInactive();
  win.focus();
  await installPrelude();

  await step('login screen renders', async function () {
    const res = await run(`
      await t.waitFor(function () { return document.querySelector('#authView') && !document.querySelector('#authView').classList.contains('hidden'); }, 'auth visible');
      return { title: document.title, brand: t.text('.auth-brand .brand-row span') };
    `);
    assert(res.brand === 'Duevia', 'brand text');
    await capture('01-login');
    return res;
  });

  await step('login empty validation + register validation', async function () {
    const res = await run(`
      t.click('#loginSubmit');
      await t.sleep(80);
      var loginErrors = Array.prototype.map.call(document.querySelectorAll('#loginForm .field-error'), function (e) { return e.textContent; }).filter(Boolean);

      t.click('[data-auth-tab="register"]');
      await t.waitFor(function () { return !document.querySelector('#registerForm').classList.contains('hidden'); }, 'register tab');

      t.setVal('#registerName', 'T');
      t.setVal('#registerEmail', 'not-an-email');
      t.setVal('#registerPassword', 'short');
      t.setVal('#registerConfirm', 'short');
      t.click('#registerSubmit');
      await t.sleep(100);
      var regErrors = Array.prototype.map.call(document.querySelectorAll('#registerForm .field-error'), function (e) { return e.textContent; }).filter(Boolean);

      t.setVal('#registerName', 'Taylor Reed');
      t.setVal('#registerEmail', 'taylor@example.com');
      t.setVal('#registerPassword', 'Taylor123');
      t.setVal('#registerConfirm', 'Taylor124');
      t.click('#registerSubmit');
      await t.sleep(100);
      var mismatch = t.text('#registerForm [data-error-for="confirmPassword"]');
      return { loginErrors: loginErrors, regErrors: regErrors, mismatch: mismatch };
    `);
    assert(res.loginErrors.length === 2, 'two login empty errors');
    assert(res.regErrors.length === 3, 'three register validation errors, got ' + JSON.stringify(res.regErrors));
    assert(res.mismatch === 'Passwords do not match.', 'confirm mismatch error');
    await capture('02-register-validation');
    return res;
  });

  await step('register succeeds and opens empty dashboard', async function () {
    const res = await run(`
      t.setVal('#registerConfirm', 'Taylor123');
      t.click('#registerSubmit');
      await t.waitFor(function () { return document.querySelector('#appView') && !document.querySelector('#appView').classList.contains('hidden'); }, 'app view');
      await t.waitFor(function () { return t.statValues().length === 4; }, 'stat cards');
      return {
        sidebarName: t.text('#sidebarName'),
        sidebarEmail: t.text('#sidebarEmail'),
        title: t.text('#topbarTitle'),
        stats: t.statValues(),
        empty: !!document.querySelector('#dashboardView .empty'),
        date: t.text('#topbarDate')
      };
    `);
    assert(res.sidebarName === 'Taylor Reed', 'sidebar name');
    assert(res.sidebarEmail === 'taylor@example.com', 'sidebar email');
    assert(JSON.stringify(res.stats) === JSON.stringify(['0', '0', '0', '0']), 'stats zero: ' + JSON.stringify(res.stats));
    assert(res.empty, 'empty state shown');
    await capture('03-dashboard-empty');
    return res;
  });

  await step('deadlines view empty state + load samples', async function () {
    const res = await run(`
      t.click('#mainNav [data-view="deadlines"]');
      await t.waitFor(function () { return document.querySelector('#deadlinesView') && !document.querySelector('#deadlinesView').classList.contains('hidden'); }, 'deadlines view');
      await t.sleep(60);
      var emptyText = t.text('#deadlineTableBody');
      var hasSamplesBtn = !!document.querySelector('[data-empty-action="samples"]');
      return { emptyText: emptyText.slice(0, 80), hasSamplesBtn: hasSamplesBtn };
    `);
    assert(res.hasSamplesBtn, 'sample button present');
    await capture('04-deadlines-empty');
    return res;
  });

  await step('sample deadlines load into table', async function () {
    const res = await run(`
      t.click('[data-empty-action="samples"]');
      await t.waitFor(function () { return t.rows().length === 12; }, '12 sample rows');
      await t.sleep(120);
      return {
        rows: t.rows().length,
        count: t.text('#deadlineResultCount'),
        navCount: t.text('#navCountDeadlines'),
        firstService: t.text('#deadlineTableBody tr[data-id] .cell-service strong')
      };
    `);
    assert(res.rows === 12, '12 rows');
    assert(res.navCount === '12', 'sidebar count');
    await capture('05-deadlines-loaded');
    return res;
  });

  await step('dashboard stats + charts render', async function () {
    const res = await run(`
      t.click('#mainNav [data-view="dashboard"]');
      await t.waitFor(function () { return document.querySelector('#dashboardView') && !document.querySelector('#dashboardView').classList.contains('hidden'); }, 'dashboard visible');
      await t.sleep(150);
      function paintedPixels(id) {
        var c = document.getElementById(id);
        if (!c || !c.width || !c.height) return 0;
        var data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        var count = 0;
        for (var i = 3; i < data.length; i += 4) { if (data[i] > 0) count++; }
        return count;
      }
      return {
        stats: t.statValues(),
        donutPixels: paintedPixels('statusDonut'),
        barPixels: paintedPixels('categoryBars'),
        legend: Array.prototype.map.call(document.querySelectorAll('.legend-item'), function (el) { return el.textContent.replace(/\\s+/g, ' ').trim(); }),
        upcoming: document.querySelectorAll('#dashboardView .list-item').length,
        reminders: document.querySelectorAll('#dashboardView .reminder-mini').length,
        reminderBadge: t.text('#navBadgeReminders'),
        greeting: t.text('#dashboardView .welcome h2')
      };
    `);
    assert(JSON.stringify(res.stats) === JSON.stringify(['12', '8', '2', '2']), 'dashboard stats: ' + JSON.stringify(res.stats));
    assert(res.donutPixels > 2000, 'donut painted');
    assert(res.barPixels > 2000, 'bars painted');
    assert(res.upcoming === 5, 'five upcoming items');
    assert(res.reminders > 0, 'reminders shown');
    await capture('06-dashboard');
    return res;
  });

  await step('new deadline modal validation + create', async function () {
    const res = await run(`
      t.click('#topbarAddBtn');
      await t.waitModalOpen();
      t.click('#saveDeadlineBtn');
      await t.sleep(100);
      var emptyErrors = Array.prototype.map.call(document.querySelectorAll('#deadlineForm .field-error'), function (e) { return e.textContent; }).filter(Boolean);

      var today = window.DueviaDomain.todayISO();
      t.setVal('#fDepartment', 'City Housing Authority');
      t.setVal('#fService', 'Housing Assistance Application');
      t.setVal('#fReference', 'HSG-2026-77');
      t.setVal('#fCategory', 'Other');
      t.setVal('#fPriority', 'High');
      t.setVal('#fApplicationDate', today);
      t.setVal('#fDeadlineDate', window.DueviaDomain.addDays(today, -2));
      t.setVal('#fWebsite', 'not-a-url');
      t.setVal('#fDescription', 'Apply for the municipal housing assistance program.');
      t.setVal('#fNotes', 'Bring proof of income and lease agreement.');
      t.click('#saveDeadlineBtn');
      await t.sleep(100);
      var invalidDate = t.text('#deadlineForm [data-error-for="deadlineDate"]');
      var invalidSite = t.text('#deadlineForm [data-error-for="website"]');
      var modalStillOpen = !document.getElementById('modalRoot').classList.contains('hidden');
      return { emptyErrors: emptyErrors, invalidDate: invalidDate, invalidSite: invalidSite, modalStillOpen: modalStillOpen };
    `);
    assert(res.emptyErrors.length >= 2, 'empty errors shown');
    assert(res.invalidDate.indexOf('before the application date') !== -1, 'invalid date error');
    assert(res.invalidSite.indexOf('http') !== -1, 'invalid website error');
    assert(res.modalStillOpen, 'modal stays open on invalid input');
    await capture('07-add-modal-errors');

    const created = await run(`
      var today = window.DueviaDomain.todayISO();
      t.setVal('#fDeadlineDate', window.DueviaDomain.addDays(today, 6));
      t.setVal('#fWebsite', 'https://housing.example.gov');
      t.click('#saveDeadlineBtn');
      await t.waitModalClosed();
      await t.waitFor(function () { return t.statValues()[0] === '13'; }, 'total becomes 13');
      return { stats: t.statValues(), modalHidden: document.getElementById('modalRoot').classList.contains('hidden') };
    `);
    assert(created.stats[0] === '13', 'total incremented to 13');
    await capture('08-dashboard-after-add');
    return created;
  });

  await step('search, filters, sort and reset on table', async function () {
    const res = await run(`
      t.click('#mainNav [data-view="deadlines"]');
      await t.waitFor(function () { return t.rows().length === 13; }, '13 rows');
      var out = {};

      t.setVal('#deadlineSearch', 'housing');
      await t.sleep(80);
      out.searchRows = t.rows().length;
      out.searchFirst = t.text('#deadlineTableBody tr[data-id] .cell-service strong');

      t.setVal('#deadlineSearch', '');
      await t.sleep(80);
      t.setVal('#filterCategory', 'Education');
      await t.sleep(80);
      out.education = t.rows().length;

      t.setVal('#filterCategory', 'all');
      t.setVal('#filterPriority', 'High');
      await t.sleep(80);
      out.high = t.rows().length;

      t.setVal('#filterPriority', 'all');
      t.setVal('#filterStatus', 'overdue');
      await t.sleep(80);
      out.overdue = t.rows().length;
      out.overdueAllRed = t.rows().every(function (tr) { return !!tr.querySelector('.status-overdue'); });

      t.setVal('#filterStatus', 'all');
      t.setVal('#filterSort', 'deadline-desc');
      await t.sleep(80);
      out.descFirst = t.text('#deadlineTableBody tr[data-id] .cell-service strong');

      t.setVal('#filterCategory', 'Employment');
      t.setVal('#deadlineSearch', 'no-such-service-xyz');
      await t.sleep(80);
      out.noMatchEmpty = t.text('#deadlineTableBody').indexOf('No matching deadlines') !== -1;
      await t.sleep(10);
      return out;
    `);
    assert(res.searchRows === 1 && res.searchFirst === 'Housing Assistance Application', 'search filters to new record: ' + JSON.stringify(res));
    assert(res.education === 2, 'education filter -> 2');
    assert(res.high === 5, 'high priority -> 5, got ' + res.high);
    assert(res.overdue === 2 && res.overdueAllRed, 'overdue -> 2');
    assert(res.descFirst === 'Property Tax Payment', 'deadline desc first');
    assert(res.noMatchEmpty, 'no-match empty state');
    await capture('09-deadlines-filtered-empty');

    const reset = await run(`
      t.click('#clearFiltersBtn');
      await t.waitFor(function () { return t.rows().length === 13; }, 'reset to 13 rows');
      return { rows: t.rows().length, searchValue: document.querySelector('#deadlineSearch').value };
    `);
    assert(reset.rows === 13 && reset.searchValue === '', 'reset works');
    await capture('10-deadlines-full');
    return res;
  });

  await step('row opens detail modal with all fields', async function () {
    const res = await run(`
      var row = t.rowByText('Housing Assistance Application');
      if (!row) throw new Error('housing row missing');
      row.querySelector('.cell-service').click();
      await t.waitModalOpen();
      await t.sleep(80);
      var modal = document.querySelector('#modalRoot .modal');
      var link = modal.querySelector('.detail-item a');
      var out = {
        title: modal.querySelector('.modal-head h2').textContent.trim(),
        gridLabels: Array.prototype.map.call(modal.querySelectorAll('.detail-item dt'), function (el) { return el.textContent.trim(); }),
        website: link ? link.getAttribute('href') : null,
        hasEdit: !!modal.querySelector('[data-detail="edit"]'),
        hasDelete: !!modal.querySelector('[data-detail="delete"]'),
        hasToggle: !!modal.querySelector('[data-detail="toggle"]')
      };
      return out;
    `);
    assert(res.title === 'Deadline details', 'detail title');
    ['Reference number', 'Application date', 'Deadline date', 'Remaining time', 'Official website', 'Description', 'Notes'].forEach(function (label) {
      assert(res.gridLabels.indexOf(label) !== -1, 'missing detail field ' + label);
    });
    assert(res.website === 'https://housing.example.gov', 'website link');
    assert(res.hasEdit && res.hasDelete && res.hasToggle, 'detail actions present');
    await capture('11-detail-modal');
    return res;
  });

  await step('edit modal prefilled, saves changes', async function () {
    const res = await run(`
      document.querySelector('#modalRoot .modal [data-detail="edit"]').click();
      await t.waitModalOpen();
      await t.sleep(80);
      var before = {
        title: t.text('#modalRoot .modal-head h2'),
        service: document.querySelector('#fService').value,
        department: document.querySelector('#fDepartment').value,
        category: document.querySelector('#fCategory').value,
        priority: document.querySelector('#fPriority').value,
        website: document.querySelector('#fWebsite').value
      };
      return before;
    `);
    assert(res.title === 'Edit deadline', 'edit modal title');
    assert(res.service === 'Housing Assistance Application', 'prefilled service');
    assert(res.priority === 'High' && res.category === 'Other', 'prefilled selects');
    await capture('12-edit-modal');

    const saved = await run(`
      t.setVal('#fService', 'Housing Assistance Appeal');
      t.setVal('#fPriority', 'Critical');
      t.setVal('#fNotes', 'Appeal submitted after review. Include the income certificate.');
      t.click('#saveDeadlineBtn');
      await t.waitModalClosed();
      await t.waitFor(function () { return !!t.rowByText('Housing Assistance Appeal'); }, 'updated service in table');
      var row = t.rowByText('Housing Assistance Appeal');
      return { service: row.querySelector('.cell-service strong').textContent.trim(), prio: row.querySelector('.prio').textContent.trim(), stillOld: !!t.rowByText('Housing Assistance Application') };
    `);
    assert(saved.service === 'Housing Assistance Appeal' && saved.prio === 'Critical' && !saved.stillOld, 'edit persisted');
    return saved;
  });

  await step('mark completed and reopen from table', async function () {
    const res = await run(`
      var row = t.rowByText('Housing Assistance Appeal');
      row.querySelector('[data-action="toggle"]').click();
      await t.waitFor(function () { var r = t.rowByText('Housing Assistance Appeal'); return r && r.classList.contains('row-completed'); }, 'row completed');
      await t.sleep(120);
      var completedText = t.rowByText('Housing Assistance Appeal').querySelector('.status').textContent.trim();
      var completedRows = t.rows().filter(function (tr) { return tr.classList.contains('row-completed'); }).length;

      t.setVal('#filterStatus', 'completed');
      await t.sleep(80);
      var filteredCompleted = t.rows().length;
      t.setVal('#filterStatus', 'all');
      await t.sleep(80);

      t.rowByText('Housing Assistance Appeal').querySelector('[data-action="toggle"]').click();
      await t.waitFor(function () { var r = t.rowByText('Housing Assistance Appeal'); return r && !r.classList.contains('row-completed'); }, 'row reopened');
      await t.sleep(120);
      var reopenedText = t.rowByText('Housing Assistance Appeal').querySelector('.status').textContent.trim();
      return { completedText: completedText, completedRows: completedRows, filteredCompleted: filteredCompleted, reopenedText: reopenedText };
    `);
    assert(res.completedText === 'Completed', 'status completed');
    assert(res.completedRows === 3, 'three completed rows');
    assert(res.filteredCompleted === 3, 'completed filter shows 3');
    assert(res.reopenedText === 'Upcoming', 'reopened is upcoming');
    return res;
  });

  await step('delete with confirmation removes record', async function () {
    const res = await run(`
      t.rowByText('Housing Assistance Appeal').querySelector('[data-action="delete"]').click();
      await t.waitModalOpen();
      await t.sleep(80);
      var confirmText = t.text('#modalRoot .modal');
      var hasCancel = !!document.querySelector('[data-confirm="cancel"]');
      var hasOk = !!document.querySelector('[data-confirm="ok"]');
      return { confirmText: confirmText, hasCancel: hasCancel, hasOk: hasOk };
    `);
    assert(res.confirmText.indexOf('Delete this deadline?') !== -1 && res.hasCancel && res.hasOk, 'confirm dialog shown');
    await capture('13-confirm-delete');

    const removed = await run(`
      document.querySelector('[data-confirm="ok"]').click();
      await t.waitFor(function () { return t.rows().length === 12 && !t.rowByText('Housing Assistance Appeal'); }, 'row deleted');
      await t.sleep(100);
      return { rows: t.rows().length, navCount: t.text('#navCountDeadlines') };
    `);
    assert(removed.rows === 12 && removed.navCount === '12', 'record deleted');
    return removed;
  });

  await step('reminders view lists approaching + overdue and completes item', async function () {
    const res = await run(`
      t.click('#mainNav [data-view="reminders"]');
      await t.waitFor(function () { return document.querySelector('#remindersView') && !document.querySelector('#remindersView').classList.contains('hidden'); }, 'reminders view');
      await t.waitFor(function () { return document.querySelectorAll('#remindersView .reminder-card').length > 0; }, 'reminder cards');
      await t.sleep(100);
      var out = {
        summaryPills: Array.prototype.map.call(document.querySelectorAll('.summary-pill'), function (el) { return el.textContent.replace(/\\s+/g, ' ').trim(); }),
        soonCount: document.querySelectorAll('#remindersView .reminder-card.soon').length,
        overdueCount: document.querySelectorAll('#remindersView .reminder-card.overdue').length,
        firstSoon: document.querySelector('#remindersView .reminder-card.soon .item-title').textContent.trim()
      };
      return out;
    `);
    assert(res.soonCount > 0 && res.overdueCount === 2, 'reminder groups');
    await capture('14-reminders');
    const after = await run(`
      var before = document.querySelectorAll('#remindersView .reminder-card').length;
      document.querySelector('#remindersView .reminder-card [data-action="complete"]').click();
      await t.waitFor(function () { return document.querySelectorAll('#remindersView .reminder-card').length === before - 1; }, 'reminder completed removes card');
      await t.sleep(120);
      return {
        before: before,
        after: document.querySelectorAll('#remindersView .reminder-card').length,
        badge: t.text('#navBadgeReminders'),
        toast: t.text('#toastHost')
      };
    `);
    assert(after.after === after.before - 1, 'reminder card count decreased');
    await capture('15-reminders-after');
    return { before: res, after: after };
  });

  await step('profile update, settings persist, password change validation', async function () {
    const res = await run(`
      t.click('#mainNav [data-view="profile"]');
      await t.waitFor(function () { return document.querySelector('#profileName'); }, 'profile form');
      await t.sleep(100);
      return {
        name: document.querySelector('#profileName').value,
        email: document.querySelector('#profileEmail').value,
        reminderDays: document.querySelector('#settingReminderDays').value,
        confirmDelete: document.querySelector('#settingConfirmDelete').checked,
        addBtnHidden: document.getElementById('topbarAddBtn').style.display === 'none'
      };
    `);
    assert(res.name === 'Taylor Reed' && res.email === 'taylor@example.com', 'profile prefilled');
    assert(res.reminderDays === '7' && res.confirmDelete === true, 'default settings shown');
    assert(res.addBtnHidden, 'add button hidden on profile');
    await capture('16-profile');

    const updated = await run(`
      t.setVal('#profileName', 'Taylor R. Reed');
      t.click('#saveProfileBtn');
      await t.waitFor(function () { return t.text('#sidebarName') === 'Taylor R. Reed'; }, 'sidebar name updated');
      await t.sleep(120);
      return { sidebarName: t.text('#sidebarName'), avatar: t.text('#sidebarAvatar') };
    `);
    assert(updated.sidebarName === 'Taylor R. Reed', 'name update');
    assert(updated.avatar === 'TR', 'initials updated');

    const pref = await run(`
      t.setVal('#settingReminderDays', '14');
      await t.waitFor(function () { return document.querySelector('#settingReminderDays') && document.querySelector('#settingReminderDays').value === '14' && t.text('#toastHost').indexOf('14 days') !== -1; }, 'reminder window saved');
      await t.sleep(130);
      var checkbox = document.querySelector('#settingConfirmDelete');
      checkbox.click();
      await t.waitFor(function () { return document.querySelector('#settingConfirmDelete') && document.querySelector('#settingConfirmDelete').checked === false && t.text('#toastHost').indexOf('Delete confirmation disabled') !== -1; }, 'confirm delete disabled');
      await t.sleep(130);
      return {
        reminderDays: document.querySelector('#settingReminderDays').value,
        confirmDelete: document.querySelector('#settingConfirmDelete').checked,
        badge: t.text('#navBadgeReminders')
      };
    `);
    assert(pref.reminderDays === '14' && pref.confirmDelete === false, 'settings updated and re-rendered');

    const pwd = await run(`
      t.setVal('#currentPassword', 'wrong-pass');
      t.setVal('#newPassword', 'NewTaylor123');
      t.setVal('#confirmPassword', 'NewTaylor123');
      t.click('#saveProfileBtn');
      await t.waitModalClosed();
      await t.waitFor(function () { var el = document.querySelector('#profileView [data-error-for="currentPassword"]'); return el && el.textContent.indexOf('incorrect') !== -1; }, 'wrong current password error');
      var wrongError = t.text('#profileView [data-error-for="currentPassword"]');

      var mismatchRes = '';
      t.setVal('#currentPassword', 'Taylor123');
      t.setVal('#confirmPassword', 'Different123');
      t.click('#saveProfileBtn');
      await t.sleep(100);
      mismatchRes = t.text('#profileView [data-error-for="confirmPassword"]');

      t.setVal('#confirmPassword', 'NewTaylor123');
      t.click('#saveProfileBtn');
      await t.waitFor(function () { var el = document.querySelector('#currentPassword'); return el && el.value === '' && !t.text('#profileView [data-error-for="currentPassword"]'); }, 'password changed and form reset');
      return { wrongError: wrongError, mismatchRes: mismatchRes };
    `);
    assert(pwd.mismatchRes === 'Passwords do not match.', 'password mismatch caught');
    return { profile: res, updated: updated, prefs: pref, pwd: pwd };
  });

  await step('logout, old password rejected, new password works', async function () {
    const res = await run(`
      t.click('#logoutBtn');
      await t.waitFor(function () { return !document.querySelector('#authView').classList.contains('hidden'); }, 'auth view after logout');
      await t.sleep(100);
      t.setVal('#loginEmail', 'taylor@example.com');
      t.setVal('#loginPassword', 'Taylor123');
      t.click('#loginSubmit');
      await t.waitFor(function () { return t.text('#loginForm .form-error').indexOf('Incorrect') !== -1; }, 'old password rejected');
      var error = t.text('#loginForm .form-error');
      return { error: error, emailValue: document.querySelector('#loginEmail').value };
    `);
    assert(res.error.indexOf('Incorrect') !== -1, 'invalid login error');
    await capture('17-login-error');

    const ok = await run(`
      t.setVal('#loginPassword', 'NewTaylor123');
      t.click('#loginSubmit');
      await t.waitFor(function () { return document.querySelector('#appView') && !document.querySelector('#appView').classList.contains('hidden'); }, 'app view after login');
      await t.waitFor(function () { return t.statValues().length === 4; }, 'stats after login');
      await t.sleep(120);
      return { name: t.text('#sidebarName'), stats: t.statValues() };
    `);
    assert(ok.name === 'Taylor R. Reed', 'logged in user');
    return ok;
  });

  await step('session and data survive a full window reload', async function () {
    win.webContents.reload();
    await new Promise(function (resolve) { win.webContents.once('did-finish-load', resolve); });
    await installPrelude();
    const res = await run(`
      await t.waitFor(function () { return document.querySelector('#appView') && !document.querySelector('#appView').classList.contains('hidden'); }, 'app visible after reload', 10000);
      await t.waitFor(function () { return t.statValues().length === 4; }, 'stats after reload');
      await t.sleep(150);
      return { stats: t.statValues(), name: t.text('#sidebarName') };
    `);
    assert(res.name === 'Taylor R. Reed', 'session persisted');
    assert(res.stats[0] === '12', 'records persisted: ' + JSON.stringify(res.stats));
    await capture('18-after-reload');
    return res;
  });

  await step('duplicate email registration blocked, demo login works', async function () {
    const dup = await run(`
      t.click('#logoutBtn');
      await t.waitFor(function () { return !document.querySelector('#authView').classList.contains('hidden'); }, 'auth visible');
      await t.sleep(100);
      t.click('[data-auth-tab="register"]');
      await t.waitFor(function () { return !document.querySelector('#registerForm').classList.contains('hidden'); }, 'register tab');
      t.setVal('#registerName', 'Demo Copy');
      t.setVal('#registerEmail', 'demo@duevia.app');
      t.setVal('#registerPassword', 'Password1');
      t.setVal('#registerConfirm', 'Password1');
      t.click('#registerSubmit');
      await t.waitFor(function () { var el = document.querySelector('#registerForm [data-error-for="email"]'); return el && el.textContent.indexOf('already') !== -1; }, 'duplicate email error');
      return { error: t.text('#registerForm [data-error-for="email"]') };
    `);
    assert(dup.error.indexOf('already') !== -1, 'duplicate error shown');

    const demo = await run(`
      t.click('[data-auth-tab="login"]');
      await t.waitFor(function () { return !document.querySelector('#loginForm').classList.contains('hidden'); }, 'login tab');
      t.click('#useDemoBtn');
      await t.waitFor(function () { return document.querySelector('#appView') && !document.querySelector('#appView').classList.contains('hidden'); }, 'demo dashboard');
      await t.waitFor(function () { return t.statValues().length === 4; }, 'demo stats');
      await t.sleep(150);
      return { name: t.text('#sidebarName'), email: t.text('#sidebarEmail'), stats: t.statValues(), title: t.text('#topbarTitle') };
    `);
    assert(demo.email === 'demo@duevia.app', 'demo user signed in');
    assert(demo.stats[0] === '12', 'demo has 12 records');
    await capture('19-demo-dashboard');
    return demo;
  });

  await step('narrow laptop window collapses sidebar to icon rail', async function () {
    win.setSize(1024, 740);
    await new Promise(function (r) { setTimeout(r, 500); });
    const res = await run(`
      await t.sleep(200);
      return {
        width: window.innerWidth,
        brandTextDisplay: getComputedStyle(document.querySelector('.brand-text')).display,
        navLabelDisplay: getComputedStyle(document.querySelector('.nav-label')).display,
        shellColumns: getComputedStyle(document.querySelector('.shell')).gridTemplateColumns
      };
    `);
    assert(res.navLabelDisplay === 'none', 'nav labels hidden at narrow width');
    assert(res.shellColumns.indexOf('76px') === 0, 'rail column applied: ' + res.shellColumns);
    await capture('20-dashboard-narrow');
    win.setSize(1360, 900);
    return res;
  });

  console.log('\nConsole errors captured: ' + consoleErrors.length);
  consoleErrors.slice(0, 10).forEach(function (msg) { console.log('  [console] ' + msg); });

  console.log('\n----------------------------------------');
  console.log('UI steps passed: ' + passed + ', failed: ' + failed);
  console.log('Screenshots: ' + SHOTS_DIR);
  app.exit(failed === 0 && consoleErrors.length === 0 ? 0 : 1);
}

app.whenReady().then(function () {
  main().catch(function (err) {
    console.error('UI TEST CRASHED', err);
    app.exit(1);
  });
});

app.on('window-all-closed', function () {
  app.quit();
});

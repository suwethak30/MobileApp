/*
 * Duevia core tests (no Electron needed).
 * Run with: npm test
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const D = require('../shared/domain');
const { createStore } = require('../main/db');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  PASS  ' + name);
  } catch (err) {
    failed += 1;
    console.error('  FAIL  ' + name);
    console.error('        ' + (err && err.message ? err.message : err));
  }
}

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'duevia-test-'));
}

function sampleDeadline(overrides) {
  return Object.assign({
    department: 'Ministry of Testing',
    service: 'Test Application',
    reference: 'TST-001',
    description: 'A test record',
    category: 'Education',
    applicationDate: '2026-12-01',
    deadlineDate: '2026-12-31',
    priority: 'Medium',
    notes: 'Some notes',
    website: 'https://example.gov'
  }, overrides || {});
}

console.log('\nDomain: dates and status');

test('daysUntil counts calendar days across months and years', () => {
  assert.strictEqual(D.daysUntil('2026-12-31', '2026-12-21'), 10);
  assert.strictEqual(D.daysUntil('2027-01-05', '2026-12-21'), 15);
  assert.strictEqual(D.daysUntil('2026-12-21', '2026-12-21'), 0);
  assert.strictEqual(D.daysUntil('2026-12-18', '2026-12-21'), -3);
});

test('addDays handles month and year boundaries', () => {
  assert.strictEqual(D.addDays('2026-12-25', 10), '2027-01-04');
  assert.strictEqual(D.addDays('2026-02-28', 1), '2026-03-01');
  assert.strictEqual(D.addDays('2026-01-01', -1), '2025-12-31');
});

test('isISODate rejects impossible dates and bad formats', () => {
  assert.strictEqual(D.isISODate('2026-12-21'), true);
  assert.strictEqual(D.isISODate('2026-02-30'), false);
  assert.strictEqual(D.isISODate('21-12-2026'), false);
  assert.strictEqual(D.isISODate(''), false);
  assert.strictEqual(D.isISODate(null), false);
});

test('getStatus returns completed, overdue or upcoming', () => {
  const today = '2026-12-21';
  assert.strictEqual(D.getStatus({ deadlineDate: '2026-12-20', completed: false }, today), 'overdue');
  assert.strictEqual(D.getStatus({ deadlineDate: '2026-12-21', completed: false }, today), 'upcoming');
  assert.strictEqual(D.getStatus({ deadlineDate: '2026-12-25', completed: false }, today), 'upcoming');
  assert.strictEqual(D.getStatus({ deadlineDate: '2026-12-01', completed: true }, today), 'completed');
});

test('remainingLabel produces friendly labels', () => {
  const today = '2026-12-21';
  assert.strictEqual(D.remainingLabel({ deadlineDate: '2026-12-21', completed: false }, today), 'Due today');
  assert.strictEqual(D.remainingLabel({ deadlineDate: '2026-12-22', completed: false }, today), '1 day left');
  assert.strictEqual(D.remainingLabel({ deadlineDate: '2026-12-26', completed: false }, today), '5 days left');
  assert.strictEqual(D.remainingLabel({ deadlineDate: '2026-12-20', completed: false }, today), '1 day overdue');
  assert.strictEqual(D.remainingLabel({ deadlineDate: '2026-12-16', completed: false }, today), '5 days overdue');
  assert.strictEqual(D.remainingLabel({ deadlineDate: '2026-12-16', completed: true }, today), 'Completed');
});

test('summarize counts statuses and completion rate', () => {
  const today = '2026-12-21';
  const list = [
    { deadlineDate: '2026-12-25', completed: false },
    { deadlineDate: '2026-12-21', completed: false },
    { deadlineDate: '2026-12-10', completed: false },
    { deadlineDate: '2026-12-01', completed: true }
  ];
  const s = D.summarize(list, today);
  assert.deepStrictEqual(s, { total: 4, upcoming: 2, overdue: 1, completed: 1, completionRate: 25 });
  assert.deepStrictEqual(D.summarize([], today), { total: 0, upcoming: 0, overdue: 0, completed: 0, completionRate: 0 });
});

console.log('\nDomain: reminders and lists');

test('upcomingWithin returns open deadlines inside the window sorted by date', () => {
  const today = '2026-12-21';
  const list = [
    { id: 'a', deadlineDate: '2026-12-28', completed: false },
    { id: 'b', deadlineDate: '2026-12-22', completed: false },
    { id: 'c', deadlineDate: '2027-01-30', completed: false },
    { id: 'd', deadlineDate: '2026-12-23', completed: true },
    { id: 'e', deadlineDate: '2026-12-21', completed: false }
  ];
  const result = D.upcomingWithin(list, 7, today).map(function (x) { return x.id; });
  assert.deepStrictEqual(result, ['e', 'b', 'a']);
  assert.deepStrictEqual(D.upcomingWithin(list, 7, today, 2).map(function (x) { return x.id; }), ['e', 'b']);
});

test('overdueList returns overdue open deadlines, oldest first', () => {
  const today = '2026-12-21';
  const list = [
    { id: 'a', deadlineDate: '2026-12-19', completed: false },
    { id: 'b', deadlineDate: '2026-12-10', completed: false },
    { id: 'c', deadlineDate: '2026-12-15', completed: true },
    { id: 'd', deadlineDate: '2026-12-25', completed: false }
  ];
  assert.deepStrictEqual(D.overdueList(list, today).map(function (x) { return x.id; }), ['b', 'a']);
});

test('buildReminders lists approaching first, then overdue, excluding completed', () => {
  const today = '2026-12-21';
  const list = [
    { id: 'late', deadlineDate: '2026-12-18', completed: false },
    { id: 'soon', deadlineDate: '2026-12-23', completed: false },
    { id: 'later', deadlineDate: '2027-02-01', completed: false },
    { id: 'done', deadlineDate: '2026-12-22', completed: true }
  ];
  const reminders = D.buildReminders(list, 7, today);
  assert.deepStrictEqual(reminders.map(function (r) { return r.deadline.id; }), ['soon', 'late']);
  assert.strictEqual(reminders[0].kind, 'soon');
  assert.strictEqual(reminders[0].daysLeft, 2);
  assert.strictEqual(reminders[1].kind, 'overdue');
  assert.strictEqual(reminders[1].daysLeft, -3);
});

console.log('\nDomain: search, filter, sort');

test('filterDeadlines searches department and service case-insensitively', () => {
  const list = [
    { id: '1', department: 'Ministry of Education', service: 'Scholarship Renewal', category: 'Education', priority: 'High', deadlineDate: '2026-12-30', completed: false },
    { id: '2', department: 'Passport Office', service: 'Passport Application', category: 'Identity Documents', priority: 'Medium', deadlineDate: '2027-01-05', completed: false },
    { id: '3', department: 'National Tax Office', service: 'Annual Tax Filing', category: 'Financial Services', priority: 'Critical', deadlineDate: '2026-12-10', completed: false },
    { id: '4', department: 'Passport Office', service: 'Birth Certificate Copy', category: 'Identity Documents', priority: 'Low', deadlineDate: '2026-12-15', completed: true }
  ];
  assert.deepStrictEqual(D.filterDeadlines(list, { q: 'passport' }, '2026-12-21').map(function (x) { return x.id; }), ['4', '2']);
  assert.deepStrictEqual(D.filterDeadlines(list, { q: 'TAX office' }, '2026-12-21').map(function (x) { return x.id; }), ['3']);
  assert.deepStrictEqual(D.filterDeadlines(list, { q: 'scholarship' }, '2026-12-21').map(function (x) { return x.id; }), ['1']);
  assert.deepStrictEqual(D.filterDeadlines(list, { q: 'zzz' }, '2026-12-21'), []);
});

test('filterDeadlines filters by category, priority and status', () => {
  const today = '2026-12-21';
  const list = [
    { id: '1', department: 'A', service: 'One', category: 'Education', priority: 'High', deadlineDate: '2026-12-30', completed: false },
    { id: '2', department: 'B', service: 'Two', category: 'Identity Documents', priority: 'Medium', deadlineDate: '2027-01-05', completed: false },
    { id: '3', department: 'C', service: 'Three', category: 'Financial Services', priority: 'Critical', deadlineDate: '2026-12-10', completed: false },
    { id: '4', department: 'D', service: 'Four', category: 'Identity Documents', priority: 'Low', deadlineDate: '2026-12-15', completed: true }
  ];
  assert.deepStrictEqual(D.filterDeadlines(list, { category: 'Identity Documents' }, today).map(function (x) { return x.id; }), ['4', '2']);
  assert.deepStrictEqual(D.filterDeadlines(list, { priority: 'Critical' }, today).map(function (x) { return x.id; }), ['3']);
  assert.deepStrictEqual(D.filterDeadlines(list, { status: 'overdue' }, today).map(function (x) { return x.id; }), ['3']);
  assert.deepStrictEqual(D.filterDeadlines(list, { status: 'completed' }, today).map(function (x) { return x.id; }), ['4']);
  assert.deepStrictEqual(D.filterDeadlines(list, { status: 'upcoming' }, today).map(function (x) { return x.id; }), ['1', '2']);
  assert.deepStrictEqual(D.filterDeadlines(list, { category: 'Identity Documents', status: 'upcoming' }, today).map(function (x) { return x.id; }), ['2']);
});

test('filterDeadlines sorts by deadline, priority and recency', () => {
  const today = '2026-12-21';
  const list = [
    { id: '1', department: 'A', service: 'One', category: 'Education', priority: 'Low', deadlineDate: '2026-12-30', completed: false, createdAt: '2026-12-01T10:00:00.000Z' },
    { id: '2', department: 'B', service: 'Two', category: 'Education', priority: 'Critical', deadlineDate: '2027-01-05', completed: false, createdAt: '2026-12-03T10:00:00.000Z' },
    { id: '3', department: 'C', service: 'Three', category: 'Education', priority: 'High', deadlineDate: '2026-12-25', completed: false, createdAt: '2026-12-02T10:00:00.000Z' }
  ];
  assert.deepStrictEqual(D.filterDeadlines(list, {}, today).map(function (x) { return x.id; }), ['3', '1', '2']);
  assert.deepStrictEqual(D.filterDeadlines(list, { sort: 'deadline-desc' }, today).map(function (x) { return x.id; }), ['2', '1', '3']);
  assert.deepStrictEqual(D.filterDeadlines(list, { sort: 'priority-desc' }, today).map(function (x) { return x.id; }), ['2', '3', '1']);
  assert.deepStrictEqual(D.filterDeadlines(list, { sort: 'created-desc' }, today).map(function (x) { return x.id; }), ['2', '3', '1']);
});

console.log('\nDomain: validation');

test('validateDeadline accepts a complete valid record and trims text', () => {
  const res = D.validateDeadline(sampleDeadline({ department: '  Ministry of Health  ', service: ' Enrollment ' }));
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.value.department, 'Ministry of Health');
  assert.strictEqual(res.value.service, 'Enrollment');
  assert.deepStrictEqual(res.errors, {});
});

test('validateDeadline rejects missing or invalid fields', () => {
  let res = D.validateDeadline({});
  assert.strictEqual(res.ok, false);
  ['department', 'service', 'category', 'priority', 'applicationDate', 'deadlineDate'].forEach(function (key) {
    assert.ok(res.errors[key], 'expected error for ' + key);
  });

  res = D.validateDeadline(sampleDeadline({ category: 'Unknown', priority: 'Urgent' }));
  assert.ok(res.errors.category);
  assert.ok(res.errors.priority);

  res = D.validateDeadline(sampleDeadline({ applicationDate: '2026-02-30' }));
  assert.ok(res.errors.applicationDate);

  res = D.validateDeadline(sampleDeadline({ applicationDate: '2026-12-20', deadlineDate: '2026-12-10' }));
  assert.ok(res.errors.deadlineDate);

  res = D.validateDeadline(sampleDeadline({ deadlineDate: '2026-12-20' }));
  assert.strictEqual(res.ok, true, 'same-day deadline is allowed');

  res = D.validateDeadline(sampleDeadline({ website: 'ftp://example.gov' }));
  assert.ok(res.errors.website);
  res = D.validateDeadline(sampleDeadline({ website: 'javascript:alert(1)' }));
  assert.ok(res.errors.website);
  res = D.validateDeadline(sampleDeadline({ website: 'https://example.gov/form' }));
  assert.strictEqual(res.ok, true);
  res = D.validateDeadline(sampleDeadline({ website: '' }));
  assert.strictEqual(res.ok, true, 'website is optional');
});

test('validateRegistration checks name, email and password strength', () => {
  assert.strictEqual(D.validateRegistration({ name: 'Jo', email: 'jo@example.com', password: 'secret123' }).ok, true);
  assert.ok(D.validateRegistration({ name: 'J', email: 'jo@example.com', password: 'secret123' }).errors.name);
  assert.ok(D.validateRegistration({ name: 'Jo', email: 'not-an-email', password: 'secret123' }).errors.email);
  assert.ok(D.validateRegistration({ name: 'Jo', email: 'jo@example.com', password: 'short1' }).errors.password);
  assert.ok(D.validateRegistration({ name: 'Jo', email: 'jo@example.com', password: 'onlyletters' }).errors.password);
  assert.ok(D.validateRegistration({ name: 'Jo', email: 'jo@example.com', password: '12345678' }).errors.password);
});

test('validateSettings only allows supported reminder windows', () => {
  assert.strictEqual(D.validateSettings({ reminderDays: 7, confirmDelete: true }).ok, true);
  assert.strictEqual(D.validateSettings({ reminderDays: 30, confirmDelete: false }).value.confirmDelete, false);
  assert.strictEqual(D.validateSettings({ reminderDays: 5 }).ok, false);
  assert.strictEqual(D.validateSettings({ reminderDays: 'abc' }).ok, false);
});

console.log('\nStore: authentication');

test('demo seeding, login, session and logout', () => {
  const dir = tempDir();
  const store = createStore(dir);
  const demo = store.seedDemo();
  assert.strictEqual(store.session(), null, 'seeding must not sign anyone in');
  assert.ok(demo.passwordHash, 'password is hashed');

  const bad = store.login({ email: 'demo@duevia.app', password: 'wrong' });
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(store.session(), null);

  const ok = store.login({ email: 'DEMO@duevia.app', password: 'Duevia@123' });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.user.email, 'demo@duevia.app');
  assert.strictEqual(ok.user.passwordHash, undefined, 'hash is never exposed');
  assert.strictEqual(ok.user.salt, undefined, 'salt is never exposed');

  const session = store.session();
  assert.strictEqual(session.email, 'demo@duevia.app');

  store.logout();
  assert.strictEqual(store.session(), null);
  assert.strictEqual(store.getData().ok, false);
});

test('registration validates input, prevents duplicate emails and signs in', () => {
  const dir = tempDir();
  const store = createStore(dir);
  store.seedDemo();

  const invalid = store.register({ name: 'A', email: 'bad', password: '123' });
  assert.strictEqual(invalid.ok, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.email);
  assert.ok(invalid.errors.password);

  const dup = store.register({ name: 'Copy Cat', email: 'demo@duevia.app', password: 'Password1' });
  assert.strictEqual(dup.ok, false);

  const ok = store.register({ name: 'Jordan Lee', email: 'Jordan@Example.com', password: 'Password1' });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.user.email, 'jordan@example.com');
  assert.strictEqual(store.session().email, 'jordan@example.com', 'registration signs the user in');

  const data = store.getData();
  assert.strictEqual(data.deadlines.length, 0, 'new accounts start empty');

  store.logout();
  assert.strictEqual(store.login({ email: 'jordan@example.com', password: 'Password1' }).ok, true);
});

test('store survives reload from disk (persistence)', () => {
  const dir = tempDir();
  const store = createStore(dir);
  store.seedDemo();
  store.login({ email: 'demo@duevia.app', password: 'Duevia@123' });
  const created = store.createDeadline(sampleDeadline({ service: 'Persisted Service' }));
  assert.strictEqual(created.ok, true);

  const store2 = createStore(dir);
  store2.load();
  assert.strictEqual(store2.session().email, 'demo@duevia.app', 'session persists');
  const data = store2.getData();
  assert.ok(data.deadlines.some(function (d) { return d.id === created.deadline.id && d.service === 'Persisted Service'; }));
  assert.strictEqual(store2.login({ email: 'demo@duevia.app', password: 'Duevia@123' }).ok, true);
});

console.log('\nStore: deadlines CRUD and samples');

test('seed data covers upcoming, overdue and completed states', () => {
  const dir = tempDir();
  const store = createStore(dir);
  store.seedDemo();
  store.login({ email: 'demo@duevia.app', password: 'Duevia@123' });
  const data = store.getData();
  assert.strictEqual(data.deadlines.length, 12);
  const today = D.todayISO();
  const s = D.summarize(data.deadlines, today);
  assert.ok(s.upcoming > 0, 'expected upcoming samples');
  assert.ok(s.overdue > 0, 'expected overdue samples');
  assert.ok(s.completed > 0, 'expected completed samples');
  assert.strictEqual(s.total, 12);
  const cats = D.countBy(data.deadlines, 'category');
  assert.ok(cats.Education > 0 && cats.Employment > 0 && cats['Identity Documents'] > 0 && cats['Financial Services'] > 0 && cats.Other > 0);
});

test('deadline create, toggle, update and delete work with validation', () => {
  const dir = tempDir();
  const store = createStore(dir);
  const reg = store.register({ name: 'Test User', email: 'test@example.com', password: 'Password1' });
  assert.strictEqual(reg.ok, true);

  const bad = store.createDeadline(sampleDeadline({ department: '' }));
  assert.strictEqual(bad.ok, false);
  assert.ok(bad.errors.department);

  const created = store.createDeadline(sampleDeadline());
  assert.strictEqual(created.ok, true);
  const id = created.deadline.id;
  assert.strictEqual(created.deadline.completed, false);
  assert.strictEqual(created.deadline.completedAt, null);
  assert.ok(created.deadline.createdAt);

  const toggled = store.toggleDeadline(id);
  assert.strictEqual(toggled.ok, true);
  assert.strictEqual(toggled.deadline.completed, true);
  assert.ok(toggled.deadline.completedAt);
  assert.strictEqual(store.toggleDeadline(id).deadline.completed, false);

  const updated = store.updateDeadline(id, sampleDeadline({ service: 'Renamed Service', priority: 'Critical', notes: 'Updated' }));
  assert.strictEqual(updated.ok, true);
  assert.strictEqual(updated.deadline.service, 'Renamed Service');
  assert.strictEqual(updated.deadline.priority, 'Critical');
  const afterUpdate = store.getData().deadlines.find(function (d) { return d.id === id; });
  assert.strictEqual(afterUpdate.notes, 'Updated');

  const badUpdate = store.updateDeadline(id, sampleDeadline({ applicationDate: '2026-12-30', deadlineDate: '2026-12-01' }));
  assert.strictEqual(badUpdate.ok, false);
  assert.ok(badUpdate.errors.deadlineDate);

  assert.strictEqual(store.updateDeadline('missing-id', sampleDeadline()).ok, false);
  assert.strictEqual(store.deleteDeadline('missing-id').ok, false);

  const removed = store.deleteDeadline(id);
  assert.strictEqual(removed.ok, true);
  assert.strictEqual(store.getData().deadlines.length, 0);
});

test('sample loader adds only missing records', () => {
  const dir = tempDir();
  const store = createStore(dir);
  store.register({ name: 'Sample User', email: 'samples@example.com', password: 'Password1' });

  const first = store.loadSampleDeadlines();
  assert.strictEqual(first.ok, true);
  assert.strictEqual(first.added, 12);
  assert.strictEqual(store.getData().deadlines.length, 12);

  const second = store.loadSampleDeadlines();
  assert.strictEqual(second.added, 0);
  assert.strictEqual(store.getData().deadlines.length, 12);
});

test('actions require a signed-in user', () => {
  const dir = tempDir();
  const store = createStore(dir);
  assert.strictEqual(store.getData().ok, false);
  assert.strictEqual(store.createDeadline(sampleDeadline()).ok, false);
  assert.strictEqual(store.toggleDeadline('x').ok, false);
  assert.strictEqual(store.deleteDeadline('x').ok, false);
  assert.strictEqual(store.updateProfile({ name: 'No One', email: 'no@example.com' }).ok, false);
  assert.strictEqual(store.updateSettings({ reminderDays: 7 }).ok, false);
  assert.strictEqual(store.loadSampleDeadlines().ok, false);
});

console.log('\nStore: profile and settings');

test('profile update validates, enforces unique email and changes password', () => {
  const dir = tempDir();
  const store = createStore(dir);
  store.seedDemo();
  store.register({ name: 'Second User', email: 'second@example.com', password: 'Password2' });
  store.logout();
  store.login({ email: 'second@example.com', password: 'Password2' });

  const bad = store.updateProfile({ name: 'X', email: 'nope' });
  assert.strictEqual(bad.ok, false);
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.email);

  const taken = store.updateProfile({ name: 'Second User', email: 'demo@duevia.app' });
  assert.strictEqual(taken.ok, false);
  assert.ok(taken.errors.email);

  const ok = store.updateProfile({ name: 'Second User Updated', email: 'second2@example.com' });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.user.name, 'Second User Updated');
  assert.strictEqual(ok.user.email, 'second2@example.com');

  const wrongCurrent = store.updateProfile({ name: 'Second User Updated', email: 'second2@example.com', currentPassword: 'wrong', newPassword: 'NewPassword2' });
  assert.strictEqual(wrongCurrent.ok, false);
  assert.ok(wrongCurrent.errors.currentPassword);

  const weak = store.updateProfile({ name: 'Second User Updated', email: 'second2@example.com', currentPassword: 'Password2', newPassword: 'short' });
  assert.strictEqual(weak.ok, false);
  assert.ok(weak.errors.newPassword);

  const changed = store.updateProfile({ name: 'Second User Updated', email: 'second2@example.com', currentPassword: 'Password2', newPassword: 'NewPassword2' });
  assert.strictEqual(changed.ok, true);
  store.logout();
  assert.strictEqual(store.login({ email: 'second2@example.com', password: 'Password2' }).ok, false, 'old password no longer works');
  assert.strictEqual(store.login({ email: 'second2@example.com', password: 'NewPassword2' }).ok, true, 'new password works');
});

test('settings update validates and persists', () => {
  const dir = tempDir();
  const store = createStore(dir);
  store.seedDemo();
  store.login({ email: 'demo@duevia.app', password: 'Duevia@123' });

  const data = store.getData();
  assert.strictEqual(data.settings.reminderDays, 7);
  assert.strictEqual(data.settings.confirmDelete, true);

  const bad = store.updateSettings({ reminderDays: 99 });
  assert.strictEqual(bad.ok, false);
  assert.strictEqual(store.getData().settings.reminderDays, 7, 'invalid settings are not saved');

  const ok = store.updateSettings({ reminderDays: 14, confirmDelete: false });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(store.getData().settings.reminderDays, 14);
  assert.strictEqual(store.getData().settings.confirmDelete, false);

  const store2 = createStore(dir);
  store2.login({ email: 'demo@duevia.app', password: 'Duevia@123' });
  assert.strictEqual(store2.getData().settings.reminderDays, 14, 'settings persist across restarts');
});

test('corrupt data file is backed up and replaced safely', () => {
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'duevia-data.json'), '{ this is not valid json', 'utf8');
  const store = createStore(dir);
  store.load();
  assert.strictEqual(store.session(), null);
  store.seedDemo();
  assert.strictEqual(store.login({ email: 'demo@duevia.app', password: 'Duevia@123' }).ok, true);
  const backups = fs.readdirSync(dir).filter(function (name) { return name.indexOf('.corrupt-') !== -1; });
  assert.ok(backups.length >= 1, 'corrupt file should be backed up');
});

console.log('\n----------------------------------------');
console.log('Tests passed: ' + passed + ', failed: ' + failed);
if (failed > 0) process.exit(1);

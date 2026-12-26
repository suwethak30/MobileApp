/*
 * Duevia local data store.
 * Everything is saved to a single JSON file inside the app's user-data folder,
 * so records survive app restarts. Passwords are hashed with scrypt.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const domain = require('../shared/domain');

const DB_VERSION = 1;

function nowISO() {
  return new Date().toISOString();
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function defaultSettings() {
  return { reminderDays: 7, confirmDelete: true };
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
    settings: Object.assign(defaultSettings(), user.settings || {})
  };
}

function makeDeadline(record) {
  const stamp = nowISO();
  return {
    id: crypto.randomUUID(),
    department: record.department,
    service: record.service,
    reference: record.reference || '',
    description: record.description || '',
    category: record.category,
    applicationDate: record.applicationDate,
    deadlineDate: record.deadlineDate,
    priority: record.priority,
    notes: record.notes || '',
    website: record.website || '',
    completed: !!record.completed,
    completedAt: record.completed ? stamp : null,
    createdAt: stamp,
    updatedAt: stamp
  };
}

/* Sample deadlines with dates relative to today, so the demo always looks current. */
function sampleDeadlines(reference) {
  const today = reference || domain.todayISO();
  const rows = [
    {
      department: 'Ministry of Education',
      service: 'Scholarship Renewal',
      reference: 'EDU-2026-0142',
      description: 'Renew the annual merit scholarship for the spring semester.',
      category: 'Education',
      applicationDate: domain.addDays(today, -20),
      deadlineDate: domain.addDays(today, 5),
      priority: 'High',
      notes: 'Attach the latest transcript and proof of enrollment.',
      website: 'https://www.education.gov'
    },
    {
      department: 'Department of Motor Vehicles',
      service: "Driver's License Renewal",
      reference: 'DMV-DL-88213',
      description: 'Renew the standard driving license before it expires.',
      category: 'Identity Documents',
      applicationDate: domain.addDays(today, -12),
      deadlineDate: domain.addDays(today, 12),
      priority: 'Medium',
      notes: 'Book a vision test at the local DMV office.',
      website: 'https://www.dmv.gov'
    },
    {
      department: 'National Tax Office',
      service: 'Annual Tax Filing',
      reference: 'TAX-2026-77301',
      description: 'Submit the yearly income tax declaration.',
      category: 'Financial Services',
      applicationDate: domain.addDays(today, -30),
      deadlineDate: domain.addDays(today, -3),
      priority: 'Critical',
      notes: 'Missing one receipt from the employer.',
      website: 'https://www.taxoffice.gov'
    },
    {
      department: 'Ministry of Labour',
      service: 'Work Permit Renewal',
      reference: 'LAB-WP-44120',
      description: 'Renew the work permit for the coming year.',
      category: 'Employment',
      applicationDate: domain.addDays(today, -8),
      deadlineDate: domain.addDays(today, 25),
      priority: 'High',
      notes: 'Employer letter already uploaded to the portal.',
      website: 'https://www.labour.gov'
    },
    {
      department: 'Passport Office',
      service: 'Passport Application',
      reference: 'PP-2026-5510',
      description: 'First-time passport application for international travel.',
      category: 'Identity Documents',
      applicationDate: domain.addDays(today, -5),
      deadlineDate: domain.addDays(today, 40),
      priority: 'Medium',
      notes: 'Photo and birth certificate required at the appointment.',
      website: 'https://www.passport.gov'
    },
    {
      department: 'Ministry of Education',
      service: 'University Admission Documents',
      reference: 'EDU-ADM-2025-900',
      description: 'Upload certified copies of the admission documents.',
      category: 'Education',
      applicationDate: domain.addDays(today, -45),
      deadlineDate: domain.addDays(today, -10),
      priority: 'Medium',
      notes: 'Completed and confirmed by the admissions office.',
      website: 'https://www.education.gov',
      completed: true
    },
    {
      department: 'Social Security Office',
      service: 'Benefits Claim',
      reference: 'SS-2026-3321',
      description: 'File the family benefits claim for the new year.',
      category: 'Financial Services',
      applicationDate: domain.addDays(today, -3),
      deadlineDate: domain.addDays(today, 8),
      priority: 'Low',
      notes: 'Waiting for the bank statement copy.',
      website: 'https://www.socialsecurity.gov'
    },
    {
      department: 'Municipal Office',
      service: 'Business License Renewal',
      reference: 'MUN-BL-7781',
      description: 'Renew the small business operating license.',
      category: 'Other',
      applicationDate: domain.addDays(today, -15),
      deadlineDate: domain.addDays(today, 2),
      priority: 'High',
      notes: 'Pay the renewal fee at the municipal counter.',
      website: 'https://www.municipal.gov'
    },
    {
      department: 'Ministry of Health',
      service: 'Health Insurance Enrollment',
      reference: 'HLT-2026-1204',
      description: 'Enroll in the public health insurance program.',
      category: 'Other',
      applicationDate: domain.addDays(today, -10),
      deadlineDate: domain.addDays(today, 18),
      priority: 'Medium',
      notes: '',
      website: 'https://www.health.gov'
    },
    {
      department: 'Employment Agency',
      service: 'Unemployment Benefit Review',
      reference: 'EMP-UB-6642',
      description: 'Attend the quarterly unemployment benefit review.',
      category: 'Employment',
      applicationDate: domain.addDays(today, -22),
      deadlineDate: domain.addDays(today, -1),
      priority: 'High',
      notes: 'Reschedule if the advisor is unavailable.',
      website: 'https://www.employment.gov'
    },
    {
      department: 'Department of Revenue',
      service: 'Property Tax Payment',
      reference: 'REV-PT-2026-88',
      description: 'Pay the annual property tax installment.',
      category: 'Financial Services',
      applicationDate: domain.addDays(today, -2),
      deadlineDate: domain.addDays(today, 60),
      priority: 'Low',
      notes: '',
      website: 'https://www.revenue.gov'
    },
    {
      department: 'Passport Office',
      service: 'Birth Certificate Copy',
      reference: 'PP-BC-2026-117',
      description: 'Request a certified copy of the birth certificate.',
      category: 'Identity Documents',
      applicationDate: domain.addDays(today, -1),
      deadlineDate: domain.addDays(today, 3),
      priority: 'Medium',
      notes: 'Needed for the passport application file.',
      website: 'https://www.passport.gov',
      completed: true
    }
  ];
  return rows.map(makeDeadline);
}

function createStore(dataDir) {
  const dir = dataDir;
  const file = path.join(dir, 'duevia-data.json');
  let db = null;

  function emptyDB() {
    return { version: DB_VERSION, currentUserId: null, users: [] };
  }

  function normalize(raw) {
    const data = raw && typeof raw === 'object' ? raw : emptyDB();
    if (!Array.isArray(data.users)) data.users = [];
    data.users = data.users.filter(function (u) {
      return u && typeof u.id === 'string' && typeof u.email === 'string';
    });
    data.users.forEach(function (u) {
      if (!Array.isArray(u.deadlines)) u.deadlines = [];
      u.settings = Object.assign(defaultSettings(), u.settings || {});
    });
    if (!data.users.some(function (u) { return u.id === data.currentUserId; })) {
      data.currentUserId = null;
    }
    data.version = DB_VERSION;
    return data;
  }

  function load() {
    try {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(file)) {
        db = emptyDB();
        save();
        return db;
      }
      const text = fs.readFileSync(file, 'utf8');
      db = normalize(JSON.parse(text));
      return db;
    } catch (err) {
      try {
        if (fs.existsSync(file)) {
          fs.copyFileSync(file, file + '.corrupt-' + Date.now() + '.bak');
        }
      } catch (copyErr) {
        /* ignore backup failure */
      }
      db = emptyDB();
      save();
      return db;
    }
  }

  function save() {
    if (!db) return;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  }

  function ensureLoaded() {
    if (!db) load();
    return db;
  }

  function findUserByEmail(email) {
    const wanted = String(email || '').trim().toLowerCase();
    return ensureLoaded().users.find(function (u) {
      return u.email.toLowerCase() === wanted;
    });
  }

  function currentUser() {
    const data = ensureLoaded();
    if (!data.currentUserId) return null;
    return data.users.find(function (u) { return u.id === data.currentUserId; }) || null;
  }

  function findUserById(id) {
    return ensureLoaded().users.find(function (u) { return u.id === id; }) || null;
  }

  function authError(message) {
    return { ok: false, error: message };
  }

  function register(input) {
    const checked = domain.validateRegistration(input);
    if (!checked.ok) {
      return { ok: false, error: 'Please check the highlighted fields.', errors: checked.errors };
    }
    const { name, email, password } = checked.value;
    if (findUserByEmail(email)) {
      return { ok: false, error: 'An account with this email already exists.', errors: { email: 'Email already registered.' } };
    }
    const salt = makeSalt();
    const user = {
      id: crypto.randomUUID(),
      name: name,
      email: email,
      passwordHash: hashPassword(password, salt),
      salt: salt,
      createdAt: nowISO(),
      settings: defaultSettings(),
      deadlines: []
    };
    const data = ensureLoaded();
    data.users.push(user);
    data.currentUserId = user.id;
    save();
    return { ok: true, user: publicUser(user) };
  }

  function login(input) {
    const email = String((input && input.email) || '').trim().toLowerCase();
    const password = String((input && input.password) || '');
    const user = findUserByEmail(email);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      return authError('Incorrect email or password.');
    }
    const data = ensureLoaded();
    data.currentUserId = user.id;
    save();
    return { ok: true, user: publicUser(user) };
  }

  function logout() {
    const data = ensureLoaded();
    data.currentUserId = null;
    save();
    return { ok: true };
  }

  function session() {
    const user = currentUser();
    return user ? publicUser(user) : null;
  }

  function getData() {
    const user = currentUser();
    if (!user) return { ok: false, error: 'Not signed in.' };
    return {
      ok: true,
      user: publicUser(user),
      deadlines: user.deadlines.slice(),
      settings: Object.assign(defaultSettings(), user.settings || {})
    };
  }

  function requireUser() {
    const user = currentUser();
    return user || null;
  }

  function validateOwnedInput(input) {
    const checked = domain.validateDeadline(input);
    if (!checked.ok) {
      return { ok: false, error: 'Please check the highlighted fields.', errors: checked.errors };
    }
    return { ok: true, value: checked.value };
  }

  function createDeadline(input) {
    const user = requireUser();
    if (!user) return authError('Not signed in.');
    const checked = validateOwnedInput(input);
    if (!checked.ok) return checked;
    const record = makeDeadline(checked.value);
    user.deadlines.push(record);
    save();
    return { ok: true, deadline: record };
  }

  function updateDeadline(id, input) {
    const user = requireUser();
    if (!user) return authError('Not signed in.');
    const record = user.deadlines.find(function (d) { return d.id === id; });
    if (!record) return { ok: false, error: 'Deadline not found.' };
    const checked = validateOwnedInput(input);
    if (!checked.ok) return checked;
    Object.assign(record, checked.value, { updatedAt: nowISO() });
    save();
    return { ok: true, deadline: record };
  }

  function toggleDeadline(id) {
    const user = requireUser();
    if (!user) return authError('Not signed in.');
    const record = user.deadlines.find(function (d) { return d.id === id; });
    if (!record) return { ok: false, error: 'Deadline not found.' };
    record.completed = !record.completed;
    record.completedAt = record.completed ? nowISO() : null;
    record.updatedAt = nowISO();
    save();
    return { ok: true, deadline: record };
  }

  function deleteDeadline(id) {
    const user = requireUser();
    if (!user) return authError('Not signed in.');
    const before = user.deadlines.length;
    user.deadlines = user.deadlines.filter(function (d) { return d.id !== id; });
    if (user.deadlines.length === before) return { ok: false, error: 'Deadline not found.' };
    save();
    return { ok: true };
  }

  function updateProfile(input) {
    const user = requireUser();
    if (!user) return authError('Not signed in.');
    const checked = domain.validateProfile(input);
    if (!checked.ok) {
      return { ok: false, error: 'Please check the highlighted fields.', errors: checked.errors };
    }
    const { name, email } = checked.value;
    const existing = findUserByEmail(email);
    if (existing && existing.id !== user.id) {
      return { ok: false, error: 'That email is already used by another account.', errors: { email: 'Email already registered.' } };
    }

    const raw = input || {};
    const newPassword = typeof raw.newPassword === 'string' ? raw.newPassword : '';
    if (newPassword) {
      if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
        return {
          ok: false,
          error: 'New password must be 8+ characters with a letter and a number.',
          errors: { newPassword: 'Use at least 8 characters with a letter and a number.' }
        };
      }
      if (!verifyPassword(String(raw.currentPassword || ''), user.salt, user.passwordHash)) {
        return {
          ok: false,
          error: 'Current password is incorrect.',
          errors: { currentPassword: 'Current password is incorrect.' }
        };
      }
      user.salt = makeSalt();
      user.passwordHash = hashPassword(newPassword, user.salt);
    }

    user.name = name;
    user.email = email;
    save();
    return { ok: true, user: publicUser(user) };
  }

  function updateSettings(patch) {
    const user = requireUser();
    if (!user) return authError('Not signed in.');
    const checked = domain.validateSettings(Object.assign({}, user.settings, patch));
    if (!checked.ok) return { ok: false, error: 'Invalid settings.', errors: checked.errors };
    user.settings = checked.value;
    save();
    return { ok: true, settings: user.settings };
  }

  function loadSampleDeadlines() {
    const user = requireUser();
    if (!user) return authError('Not signed in.');
    const existingKeys = new Set(
      user.deadlines.map(function (d) { return d.department + '|' + d.service; })
    );
    let added = 0;
    sampleDeadlines().forEach(function (record) {
      const key = record.department + '|' + record.service;
      if (!existingKeys.has(key)) {
        user.deadlines.push(record);
        existingKeys.add(key);
        added += 1;
      }
    });
    if (added > 0) save();
    return { ok: true, added: added };
  }

  function seedDemo() {
    ensureLoaded();
    const existing = findUserByEmail('demo@duevia.app');
    if (existing) return existing;
    const salt = makeSalt();
    const user = {
      id: crypto.randomUUID(),
      name: 'Alex Morgan',
      email: 'demo@duevia.app',
      passwordHash: hashPassword('Duevia@123', salt),
      salt: salt,
      createdAt: nowISO(),
      settings: defaultSettings(),
      deadlines: sampleDeadlines()
    };
    db.users.push(user);
    save();
    return user;
  }

  function resetForTests() {
    db = emptyDB();
    save();
  }

  return {
    file: file,
    load: load,
    save: save,
    register: register,
    login: login,
    logout: logout,
    session: session,
    getData: getData,
    createDeadline: createDeadline,
    updateDeadline: updateDeadline,
    toggleDeadline: toggleDeadline,
    deleteDeadline: deleteDeadline,
    updateProfile: updateProfile,
    updateSettings: updateSettings,
    loadSampleDeadlines: loadSampleDeadlines,
    seedDemo: seedDemo,
    findUserByEmail: findUserByEmail,
    resetForTests: resetForTests,
    _hashPassword: hashPassword,
    _makeSalt: makeSalt,
    _sampleDeadlines: sampleDeadlines
  };
}

module.exports = {
  createStore: createStore,
  sampleDeadlines: sampleDeadlines
};

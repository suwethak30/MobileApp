/*
 * Duevia shared domain logic.
 * Loaded by the Electron main process (via require) and by the renderer (via <script>).
 * Keep this file dependency-free so both sides can use it.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.DueviaDomain = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CATEGORIES = [
    'Education',
    'Employment',
    'Identity Documents',
    'Financial Services',
    'Other'
  ];

  const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

  const STATUSES = ['upcoming', 'overdue', 'completed'];

  const SORT_OPTIONS = [
    { value: 'deadline-asc', label: 'Deadline: soonest first' },
    { value: 'deadline-desc', label: 'Deadline: latest first' },
    { value: 'created-desc', label: 'Recently added' },
    { value: 'priority-desc', label: 'Priority: highest first' }
  ];

  const PRIORITY_WEIGHT = { Low: 1, Medium: 2, High: 3, Critical: 4 };

  const LIMITS = {
    name: 60,
    department: 120,
    service: 160,
    reference: 60,
    description: 500,
    notes: 1000,
    website: 300
  };

  /* ---------- Date helpers (calendar days, timezone-safe) ---------- */

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function toISODate(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function isISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parts = value.split('-').map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return (
      d.getUTCFullYear() === parts[0] &&
      d.getUTCMonth() === parts[1] - 1 &&
      d.getUTCDate() === parts[2]
    );
  }

  function isoToUTC(iso) {
    const parts = iso.split('-').map(Number);
    return Date.UTC(parts[0], parts[1] - 1, parts[2]);
  }

  function addDays(iso, amount) {
    const ms = isoToUTC(iso) + amount * 86400000;
    const d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  /* Whole calendar days between an ISO date and a reference date (default today). */
  function daysUntil(iso, reference) {
    const ref = reference || todayISO();
    return Math.round((isoToUTC(iso) - isoToUTC(ref)) / 86400000);
  }

  /* ---------- Status & summaries ---------- */

  function getStatus(deadline, reference) {
    if (deadline.completed) return 'completed';
    return daysUntil(deadline.deadlineDate, reference) < 0 ? 'overdue' : 'upcoming';
  }

  function isDueSoon(deadline, days, reference) {
    if (deadline.completed) return false;
    const left = daysUntil(deadline.deadlineDate, reference);
    return left >= 0 && left <= days;
  }

  function remainingLabel(deadline, reference) {
    if (deadline.completed) return 'Completed';
    const left = daysUntil(deadline.deadlineDate, reference);
    if (left === 0) return 'Due today';
    if (left === 1) return '1 day left';
    if (left > 1) return left + ' days left';
    if (left === -1) return '1 day overdue';
    return Math.abs(left) + ' days overdue';
  }

  function summarize(deadlines, reference) {
    const counts = { total: deadlines.length, upcoming: 0, overdue: 0, completed: 0 };
    for (const d of deadlines) {
      counts[getStatus(d, reference)] += 1;
    }
    counts.completionRate = counts.total
      ? Math.round((counts.completed / counts.total) * 100)
      : 0;
    return counts;
  }

  function byDeadlineAsc(a, b) {
    return a.deadlineDate.localeCompare(b.deadlineDate);
  }

  /* Open deadlines sorted by deadline, limited to the next `days` days. */
  function upcomingWithin(deadlines, days, reference, limit) {
    const list = deadlines
      .filter(function (d) {
        if (d.completed) return false;
        const left = daysUntil(d.deadlineDate, reference);
        return left >= 0 && left <= days;
      })
      .sort(byDeadlineAsc);
    return typeof limit === 'number' ? list.slice(0, limit) : list;
  }

  /* Overdue (not completed) deadlines, most overdue first. */
  function overdueList(deadlines, reference, limit) {
    const list = deadlines
      .filter(function (d) {
        return !d.completed && daysUntil(d.deadlineDate, reference) < 0;
      })
      .sort(function (a, b) {
        return a.deadlineDate.localeCompare(b.deadlineDate);
      });
    return typeof limit === 'number' ? list.slice(0, limit) : list;
  }

  /* Approaching + overdue reminders, approaching first. */
  function buildReminders(deadlines, days, reference) {
    const soon = upcomingWithin(deadlines, days, reference).map(function (d) {
      return { deadline: d, daysLeft: daysUntil(d.deadlineDate, reference), kind: 'soon' };
    });
    const late = overdueList(deadlines, reference).map(function (d) {
      return { deadline: d, daysLeft: daysUntil(d.deadlineDate, reference), kind: 'overdue' };
    });
    return soon.concat(late);
  }

  function countBy(deadlines, key) {
    const map = {};
    for (const d of deadlines) {
      const k = d[key] || 'Unknown';
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }

  /* ---------- Search / filter / sort ---------- */

  function filterDeadlines(deadlines, options, reference) {
    const opts = options || {};
    const q = String(opts.q || '').trim().toLowerCase();
    const category = opts.category || 'all';
    const priority = opts.priority || 'all';
    const status = opts.status || 'all';
    const sort = opts.sort || 'deadline-asc';

    const result = deadlines.filter(function (d) {
      if (q) {
        const haystack = (d.department + ' ' + d.service).toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (category !== 'all' && d.category !== category) return false;
      if (priority !== 'all' && d.priority !== priority) return false;
      if (status !== 'all' && getStatus(d, reference) !== status) return false;
      return true;
    });

    result.sort(function (a, b) {
      if (sort === 'deadline-desc') return b.deadlineDate.localeCompare(a.deadlineDate);
      if (sort === 'created-desc') return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      if (sort === 'priority-desc') {
        const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
        return diff !== 0 ? diff : byDeadlineAsc(a, b);
      }
      return byDeadlineAsc(a, b);
    });

    return result;
  }

  /* ---------- Validation ---------- */

  function cleanText(value, max) {
    const text = typeof value === 'string' ? value.trim() : '';
    return text.slice(0, max);
  }

  function isHttpUrl(value) {
    if (!/^https?:\/\/\S+$/i.test(value)) return false;
    try {
      const url = new URL(value);
      return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname;
    } catch (e) {
      return false;
    }
  }

  /* Returns { ok, errors, value } where value is the cleaned record. */
  function validateDeadline(input) {
    const raw = input || {};
    const errors = {};
    const value = {
      department: cleanText(raw.department, LIMITS.department),
      service: cleanText(raw.service, LIMITS.service),
      reference: cleanText(raw.reference, LIMITS.reference),
      description: cleanText(raw.description, LIMITS.description),
      category: cleanText(raw.category, 40),
      applicationDate: cleanText(raw.applicationDate, 10),
      deadlineDate: cleanText(raw.deadlineDate, 10),
      priority: cleanText(raw.priority, 20),
      notes: cleanText(raw.notes, LIMITS.notes),
      website: cleanText(raw.website, LIMITS.website)
    };

    if (!value.department) errors.department = 'Government department is required.';
    if (!value.service) errors.service = 'Service or application name is required.';
    if (CATEGORIES.indexOf(value.category) === -1) errors.category = 'Choose a valid category.';
    if (PRIORITIES.indexOf(value.priority) === -1) errors.priority = 'Choose a valid priority.';

    if (!isISODate(value.applicationDate)) {
      errors.applicationDate = 'Enter a valid application date.';
    }
    if (!isISODate(value.deadlineDate)) {
      errors.deadlineDate = 'Enter a valid deadline date.';
    } else if (isISODate(value.applicationDate) && value.deadlineDate < value.applicationDate) {
      errors.deadlineDate = 'Deadline date cannot be before the application date.';
    }

    if (value.website && !isHttpUrl(value.website)) {
      errors.website = 'Website must start with http:// or https://';
    }

    return { ok: Object.keys(errors).length === 0, errors: errors, value: value };
  }

  function validateRegistration(input) {
    const raw = input || {};
    const errors = {};
    const name = cleanText(raw.name, LIMITS.name);
    const email = cleanText(raw.email, 120).toLowerCase();
    const password = typeof raw.password === 'string' ? raw.password : '';

    if (name.length < 2) errors.name = 'Name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address.';
    if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Password needs at least one letter and one number.';
    }

    return {
      ok: Object.keys(errors).length === 0,
      errors: errors,
      value: { name: name, email: email, password: password }
    };
  }

  function validateProfile(input) {
    const raw = input || {};
    const errors = {};
    const name = cleanText(raw.name, LIMITS.name);
    const email = cleanText(raw.email, 120).toLowerCase();
    if (name.length < 2) errors.name = 'Name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address.';
    return { ok: Object.keys(errors).length === 0, errors: errors, value: { name: name, email: email } };
  }

  function validateSettings(input) {
    const raw = input || {};
    const reminderDays = Number(raw.reminderDays);
    const confirmDelete = raw.confirmDelete !== false;
    if ([3, 7, 14, 30].indexOf(reminderDays) === -1) {
      return { ok: false, errors: { reminderDays: 'Choose a reminder window.' } };
    }
    return { ok: true, errors: {}, value: { reminderDays: reminderDays, confirmDelete: confirmDelete } };
  }

  return {
    CATEGORIES: CATEGORIES,
    PRIORITIES: PRIORITIES,
    STATUSES: STATUSES,
    SORT_OPTIONS: SORT_OPTIONS,
    PRIORITY_WEIGHT: PRIORITY_WEIGHT,
    toISODate: toISODate,
    todayISO: todayISO,
    isISODate: isISODate,
    addDays: addDays,
    daysUntil: daysUntil,
    getStatus: getStatus,
    isDueSoon: isDueSoon,
    remainingLabel: remainingLabel,
    summarize: summarize,
    upcomingWithin: upcomingWithin,
    overdueList: overdueList,
    buildReminders: buildReminders,
    countBy: countBy,
    filterDeadlines: filterDeadlines,
    validateDeadline: validateDeadline,
    validateRegistration: validateRegistration,
    validateProfile: validateProfile,
    validateSettings: validateSettings
  };
});

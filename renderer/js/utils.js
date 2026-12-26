/* Duevia UI helpers: icons, escaping, formatting, toasts and modals. */
window.DueviaUtils = (function () {
  'use strict';

  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    search: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    rotateCcw: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    alertCircle: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>',
    inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z"/>',
    chevronRight: '<polyline points="9 18 15 12 9 6"/>',
    arrowUpRight: '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><polyline points="9 12 11 14 15 10"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z"/>',
    filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>'
  };

  const CATEGORY_STYLES = {
    Education: { color: '#2f6fed', soft: '#e9f0ff' },
    Employment: { color: '#0d9488', soft: '#e1f6f3' },
    'Identity Documents': { color: '#7c3aed', soft: '#f0e9ff' },
    'Financial Services': { color: '#d97706', soft: '#fdf1df' },
    Other: { color: '#64748b', soft: '#eef1f6' }
  };

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function icon(name, cls) {
    const body = ICONS[name] || '';
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseISODate(iso) {
    const parts = String(iso).split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatDate(iso, style) {
    if (!iso) return '—';
    const d = parseISODate(iso);
    if (style === 'long') {
      return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_LONG[d.getMonth()] + ' ' + d.getFullYear();
    }
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  function formatTimestamp(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '—';
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + ' ' + d.getFullYear();
  }

  function todayLong() {
    const d = new Date();
    return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_LONG[d.getMonth()] + ' ' + d.getFullYear();
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function debounce(fn, wait) {
    let timer = null;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(null, args); }, wait);
    };
  }

  function categoryStyle(category) {
    return CATEGORY_STYLES[category] || CATEGORY_STYLES.Other;
  }

  function categoryTag(category) {
    const style = categoryStyle(category);
    return '<span class="category-tag" style="--cat-color:' + style.color + '">' + escapeHtml(category) + '</span>';
  }

  function priorityBadge(priority) {
    const cls = 'prio-' + String(priority || 'low').toLowerCase();
    return '<span class="prio ' + cls + '">' + escapeHtml(priority) + '</span>';
  }

  function statusBadge(status) {
    const label = status.charAt(0).toUpperCase() + status.slice(1);
    return '<span class="status status-' + status + '">' + label + '</span>';
  }

  function remainingChip(deadline, today) {
    const D = window.DueviaDomain;
    const label = D.remainingLabel(deadline, today);
    if (deadline.completed) return '<span class="chip chip-green">' + escapeHtml(label) + '</span>';
    const left = D.daysUntil(deadline.deadlineDate, today);
    const cls = left < 0 ? 'chip-red' : left <= 7 ? 'chip-amber' : 'chip-blue';
    return '<span class="chip ' + cls + '">' + escapeHtml(label) + '</span>';
  }

  function emptyState(options) {
    const opts = options || {};
    return (
      '<div class="empty">' +
        '<div class="empty-icon">' + icon(opts.icon || 'inbox', 'icon-lg') + '</div>' +
        '<h3>' + escapeHtml(opts.title || 'Nothing here yet') + '</h3>' +
        '<p>' + escapeHtml(opts.text || '') + '</p>' +
        (opts.actionsHtml ? '<div class="empty-actions">' + opts.actionsHtml + '</div>' : '') +
      '</div>'
    );
  }

  /* ---------- Toasts ---------- */

  function toast(message, type) {
    const host = document.getElementById('toastHost');
    if (!host) return;
    const kind = type || 'info';
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.setAttribute('role', 'status');
    el.innerHTML = icon(kind === 'success' ? 'checkCircle' : kind === 'error' ? 'alertCircle' : 'info') +
      '<span>' + escapeHtml(message) + '</span>';
    host.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transition = 'opacity .2s ease';
      setTimeout(function () { el.remove(); }, 220);
    }, 3200);
  }

  /* ---------- Modals ---------- */

  let modalState = null;

  function openModal(options) {
    const opts = options || {};
    const root = document.getElementById('modalRoot');
    const sizeClass = opts.size === 'lg' ? 'modal-lg' : opts.size === 'sm' ? 'modal-sm' : '';
    const footerHtml = opts.footer ? '<div class="modal-foot">' + opts.footer + '</div>' : '';
    root.innerHTML =
      '<div class="modal-backdrop" data-modal-close></div>' +
      '<div class="modal ' + sizeClass + '" role="dialog" aria-modal="true" aria-label="' + escapeHtml(opts.title || 'Dialog') + '">' +
        '<div class="modal-head">' +
          '<div><h2>' + escapeHtml(opts.title || '') + '</h2>' +
          (opts.subtitle ? '<p>' + escapeHtml(opts.subtitle) + '</p>' : '') +
          '</div>' +
          '<button type="button" class="icon-btn" data-modal-close aria-label="Close dialog">' + icon('x') + '</button>' +
        '</div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        footerHtml +
      '</div>';
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    modalState = { onClose: typeof opts.onClose === 'function' ? opts.onClose : null };
    root.querySelectorAll('[data-modal-close]').forEach(function (el) {
      el.addEventListener('click', closeModal);
    });
    const modal = root.querySelector('.modal');
    if (typeof opts.onMount === 'function') opts.onMount(modal);
    const focusTarget = modal.querySelector('input:not([type=hidden]), select, textarea, button.btn-primary, button[data-modal-close]');
    if (focusTarget && typeof focusTarget.focus === 'function') {
      setTimeout(function () { try { focusTarget.focus(); } catch (e) { /* noop */ } }, 30);
    }
    return modal;
  }

  function closeModal() {
    const root = document.getElementById('modalRoot');
    if (!root || root.classList.contains('hidden')) return;
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
    const state = modalState;
    modalState = null;
    if (state && state.onClose) state.onClose();
  }

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeModal();
  });

  /* message is trusted HTML; callers must escape any user text inside it. */
  function confirmDialog(options) {
    const opts = options || {};
    return new Promise(function (resolve) {
      let decided = false;
      function finish(value) {
        if (decided) return;
        decided = true;
        resolve(value);
      }
      openModal({
        title: opts.title || 'Are you sure?',
        size: 'sm',
        body: '<div class="confirm-body">' + (opts.message || '') + '</div>',
        footer:
          '<button type="button" class="btn btn-ghost" data-confirm="cancel">' + escapeHtml(opts.cancelLabel || 'Cancel') + '</button>' +
          '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-confirm="ok">' + escapeHtml(opts.confirmLabel || 'Confirm') + '</button>',
        onClose: function () { finish(false); },
        onMount: function (modal) {
          modal.querySelector('[data-confirm="cancel"]').addEventListener('click', function () {
            finish(false);
            closeModal();
          });
          modal.querySelector('[data-confirm="ok"]').addEventListener('click', function () {
            finish(true);
            closeModal();
          });
        }
      });
    });
  }

  /* ---------- Form error helpers ---------- */

  function clearErrors(scope) {
    if (!scope) return;
    scope.querySelectorAll('[data-error-for]').forEach(function (el) { el.textContent = ''; });
    scope.querySelectorAll('.input.invalid').forEach(function (el) { el.classList.remove('invalid'); });
    scope.querySelectorAll('.form-error').forEach(function (el) {
      el.textContent = '';
      el.classList.add('hidden');
    });
  }

  function applyErrors(scope, errors, fallback) {
    if (!scope) return;
    scope.querySelectorAll('[data-error-for]').forEach(function (el) { el.textContent = ''; });
    scope.querySelectorAll('.input.invalid').forEach(function (el) { el.classList.remove('invalid'); });
    let matched = false;
    Object.keys(errors || {}).forEach(function (key) {
      const errorEl = scope.querySelector('[data-error-for="' + key + '"]');
      const input = scope.querySelector('[data-field="' + key + '"]');
      if (errorEl) {
        errorEl.textContent = errors[key];
        if (errors[key]) matched = true;
      }
      if (input && errors[key]) input.classList.add('invalid');
    });
    const general = scope.querySelector('.form-error');
    if (general) {
      if (!matched && fallback) {
        general.textContent = fallback;
        general.classList.remove('hidden');
      } else if (matched) {
        general.textContent = '';
        general.classList.add('hidden');
      }
    }
  }

  return {
    icon: icon,
    escapeHtml: escapeHtml,
    formatDate: formatDate,
    formatTimestamp: formatTimestamp,
    todayLong: todayLong,
    initials: initials,
    greeting: greeting,
    debounce: debounce,
    categoryStyle: categoryStyle,
    categoryTag: categoryTag,
    priorityBadge: priorityBadge,
    statusBadge: statusBadge,
    remainingChip: remainingChip,
    emptyState: emptyState,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    confirmDialog: confirmDialog,
    clearErrors: clearErrors,
    applyErrors: applyErrors,
    CATEGORY_STYLES: CATEGORY_STYLES
  };
})();

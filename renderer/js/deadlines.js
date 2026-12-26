/* Duevia deadlines view: search, filters, sorting, CRUD, detail modal. */
window.DueviaDeadlines = (function () {
  'use strict';

  const U = window.DueviaUtils;
  const D = window.DueviaDomain;

  const filters = { q: '', category: 'all', priority: 'all', status: 'all', sort: 'deadline-asc' };
  let currentState = null;

  function reset() {
    filters.q = '';
    filters.category = 'all';
    filters.priority = 'all';
    filters.status = 'all';
    filters.sort = 'deadline-asc';
  }

  function setStatus(status) {
    reset();
    filters.status = status || 'all';
  }

  function optionsHtml(items, selected) {
    return items.map(function (item) {
      return '<option value="' + U.escapeHtml(item.value) + '"' + (item.value === selected ? ' selected' : '') + '>' + U.escapeHtml(item.label) + '</option>';
    }).join('');
  }

  function render(container, state) {
    currentState = state;

    const categoryOptions = optionsHtml([{ value: 'all', label: 'All categories' }].concat(
      D.CATEGORIES.map(function (c) { return { value: c, label: c }; })
    ), filters.category);
    const priorityOptions = optionsHtml([{ value: 'all', label: 'All priorities' }].concat(
      D.PRIORITIES.map(function (p) { return { value: p, label: p }; })
    ), filters.priority);
    const statusOptions = optionsHtml([
      { value: 'all', label: 'All statuses' },
      { value: 'upcoming', label: 'Upcoming' },
      { value: 'overdue', label: 'Overdue' },
      { value: 'completed', label: 'Completed' }
    ], filters.status);
    const sortOptions = optionsHtml(D.SORT_OPTIONS, filters.sort);

    container.innerHTML =
      '<div class="toolbar card">' +
        '<div class="search-box">' +
          U.icon('search') +
          '<input id="deadlineSearch" class="input" type="search" placeholder="Search by department or service…" aria-label="Search deadlines" autocomplete="off" value="' + U.escapeHtml(filters.q) + '">' +
        '</div>' +
        '<div class="filters">' +
          '<select id="filterCategory" class="input' + (filters.category !== 'all' ? ' active-filter' : '') + '" aria-label="Filter by category">' + categoryOptions + '</select>' +
          '<select id="filterPriority" class="input' + (filters.priority !== 'all' ? ' active-filter' : '') + '" aria-label="Filter by priority">' + priorityOptions + '</select>' +
          '<select id="filterStatus" class="input' + (filters.status !== 'all' ? ' active-filter' : '') + '" aria-label="Filter by status">' + statusOptions + '</select>' +
          '<select id="filterSort" class="input" aria-label="Sort deadlines">' + sortOptions + '</select>' +
          '<button type="button" id="clearFiltersBtn" class="btn btn-ghost btn-sm">' + U.icon('refresh', 'icon icon-sm') + ' Reset</button>' +
        '</div>' +
      '</div>' +
      '<div class="card table-card">' +
        '<div class="table-meta">' +
          '<span id="deadlineResultCount"></span>' +
          '<span>' + U.icon('info', 'icon icon-sm') + ' Click a row to view full details</span>' +
        '</div>' +
        '<div class="table-wrap">' +
          '<table class="data-table" aria-label="Deadline records">' +
            '<thead><tr>' +
              '<th>Service / Department</th>' +
              '<th>Category</th>' +
              '<th>Deadline</th>' +
              '<th>Remaining</th>' +
              '<th>Priority</th>' +
              '<th>Status</th>' +
              '<th class="right">Actions</th>' +
            '</tr></thead>' +
            '<tbody id="deadlineTableBody"></tbody>' +
          '</table>' +
        '</div>' +
      '</div>';

    const search = container.querySelector('#deadlineSearch');
    search.addEventListener('input', function () {
      filters.q = search.value;
      renderRows(container);
    });

    const selectMap = [
      ['#filterCategory', 'category', true],
      ['#filterPriority', 'priority', true],
      ['#filterStatus', 'status', true],
      ['#filterSort', 'sort', false]
    ];
    selectMap.forEach(function (entry) {
      const el = container.querySelector(entry[0]);
      el.addEventListener('change', function () {
        filters[entry[1]] = el.value;
        if (entry[2]) el.classList.toggle('active-filter', el.value !== 'all');
        renderRows(container);
      });
    });

    container.querySelector('#clearFiltersBtn').addEventListener('click', function () {
      reset();
      render(container, currentState);
    });

    const tbody = container.querySelector('#deadlineTableBody');
    tbody.addEventListener('click', function (event) {
      const emptyAction = event.target.closest('[data-empty-action]');
      if (emptyAction) {
        handleEmptyAction(emptyAction.dataset.emptyAction, container);
        return;
      }
      const row = event.target.closest('tr[data-id]');
      if (!row) return;
      const actionBtn = event.target.closest('[data-action]');
      if (actionBtn) {
        event.stopPropagation();
        handleRowAction(actionBtn.dataset.action, row.dataset.id);
        return;
      }
      openDetail(row.dataset.id);
    });
    tbody.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (event.target.matches('button')) return;
      const row = event.target.closest('tr[data-id]');
      if (!row) return;
      event.preventDefault();
      openDetail(row.dataset.id);
    });

    renderRows(container);
  }

  function handleEmptyAction(action, container) {
    if (action === 'add') {
      openForm(null);
    } else if (action === 'samples') {
      loadSamples();
    } else if (action === 'reset') {
      reset();
      render(container, currentState);
    }
  }

  async function loadSamples() {
    const res = await window.duevia.loadSamples();
    if (!res.ok) {
      U.toast(res.error || 'Could not load sample deadlines.', 'error');
      return;
    }
    U.toast(res.added > 0 ? res.added + ' sample deadline' + (res.added === 1 ? '' : 's') + ' added.' : 'Sample deadlines are already loaded.', res.added > 0 ? 'success' : 'info');
    await window.DueviaApp.refresh();
  }

  function rowHtml(d, today) {
    const status = D.getStatus(d, today);
    const cat = U.categoryStyle(d.category);
    const left = D.daysUntil(d.deadlineDate, today);
    let chipClass = 'chip-blue';
    if (status === 'completed') chipClass = 'chip-green';
    else if (left < 0) chipClass = 'chip-red';
    else if (left <= 7) chipClass = 'chip-amber';

    const toggleLabel = d.completed ? 'Reopen deadline' : 'Mark as completed';
    const sub = U.escapeHtml(d.department) + (d.reference ? ' &middot; ' + U.escapeHtml(d.reference) : '');

    return '<tr data-id="' + U.escapeHtml(d.id) + '" tabindex="0" class="' + (status === 'completed' ? 'row-completed' : '') + '">' +
      '<td class="cell-service"><strong>' + U.escapeHtml(d.service) + '</strong><span class="cell-sub">' + sub + '</span></td>' +
      '<td>' + U.categoryTag(d.category) + '</td>' +
      '<td class="cell-date">' + U.formatDate(d.deadlineDate) + '</td>' +
      '<td><span class="chip ' + chipClass + '">' + U.escapeHtml(D.remainingLabel(d, today)) + '</span></td>' +
      '<td>' + U.priorityBadge(d.priority) + '</td>' +
      '<td>' + U.statusBadge(status) + '</td>' +
      '<td><div class="actions">' +
        '<button type="button" class="icon-btn success" data-action="toggle" title="' + toggleLabel + '" aria-label="' + toggleLabel + '">' + U.icon(d.completed ? 'rotateCcw' : 'check') + '</button>' +
        '<button type="button" class="icon-btn accent" data-action="edit" title="Edit deadline" aria-label="Edit deadline">' + U.icon('edit') + '</button>' +
        '<button type="button" class="icon-btn danger" data-action="delete" title="Delete deadline" aria-label="Delete deadline">' + U.icon('trash') + '</button>' +
      '</div></td>' +
    '</tr>';
  }

  function renderRows(container) {
    const tbody = container.querySelector('#deadlineTableBody');
    if (!tbody || !currentState) return;
    const today = D.todayISO();
    const all = currentState.deadlines;
    const list = D.filterDeadlines(all, filters, today);
    const countEl = container.querySelector('#deadlineResultCount');
    if (countEl) {
      countEl.innerHTML = 'Showing <strong>' + list.length + '</strong> of <strong>' + all.length + '</strong> deadline' + (all.length === 1 ? '' : 's');
    }

    if (all.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">' + U.emptyState({
        icon: 'inbox',
        title: 'No deadlines yet',
        text: 'Add your first government service deadline, or load sample records to explore Duevia.',
        actionsHtml:
          '<button type="button" class="btn btn-primary btn-sm" data-empty-action="add">' + U.icon('plus', 'icon icon-sm') + ' Add deadline</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-empty-action="samples">Load sample deadlines</button>'
      }) + '</td></tr>';
      return;
    }

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">' + U.emptyState({
        icon: 'search',
        title: 'No matching deadlines',
        text: 'Try a different search term or clear the filters to see all records.',
        actionsHtml: '<button type="button" class="btn btn-ghost btn-sm" data-empty-action="reset">Reset filters</button>'
      }) + '</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (d) { return rowHtml(d, today); }).join('');
  }

  async function handleRowAction(action, id) {
    const state = window.DueviaApp.state;
    const record = state && state.deadlines.find(function (d) { return d.id === id; });
    if (!record) {
      U.toast('That deadline no longer exists.', 'error');
      await window.DueviaApp.refresh();
      return;
    }

    if (action === 'edit') {
      openForm(record);
      return;
    }

    if (action === 'toggle') {
      const res = await window.duevia.toggleDeadline({ id: id });
      if (!res.ok) {
        U.toast(res.error || 'Could not update the deadline.', 'error');
        return;
      }
      U.toast(res.deadline.completed ? 'Deadline marked as completed.' : 'Deadline reopened.', 'success');
      await window.DueviaApp.refresh();
      return;
    }

    if (action === 'delete') {
      const confirmed = await confirmRemove(record);
      if (!confirmed) return;
      const res = await window.duevia.deleteDeadline({ id: id });
      if (!res.ok) {
        U.toast(res.error || 'Could not delete the deadline.', 'error');
        return;
      }
      U.toast('Deadline deleted.', 'success');
      await window.DueviaApp.refresh();
    }
  }

  async function confirmRemove(record) {
    const settings = (window.DueviaApp.state && window.DueviaApp.state.settings) || {};
    if (settings.confirmDelete === false) return true;
    return U.confirmDialog({
      title: 'Delete this deadline?',
      message: 'Delete <strong>' + U.escapeHtml(record.service) + '</strong> from ' + U.escapeHtml(record.department) + '? This cannot be undone.',
      confirmLabel: 'Delete deadline',
      cancelLabel: 'Keep it',
      danger: true
    });
  }

  function openForm(deadline) {
    const isEdit = !!(deadline && deadline.id);
    const today = D.todayISO();
    const d = isEdit ? deadline : {
      department: '',
      service: '',
      reference: '',
      description: '',
      category: 'Education',
      applicationDate: today,
      deadlineDate: D.addDays(today, 14),
      priority: 'Medium',
      notes: '',
      website: ''
    };

    const categoryOptions = D.CATEGORIES.map(function (c) {
      return '<option value="' + U.escapeHtml(c) + '"' + (c === d.category ? ' selected' : '') + '>' + U.escapeHtml(c) + '</option>';
    }).join('');
    const priorityOptions = D.PRIORITIES.map(function (p) {
      return '<option value="' + U.escapeHtml(p) + '"' + (p === d.priority ? ' selected' : '') + '>' + U.escapeHtml(p) + '</option>';
    }).join('');

    const body =
      '<form id="deadlineForm" novalidate>' +
        '<p class="form-error hidden" role="alert"></p>' +
        '<div class="form-grid-modal">' +
          '<label class="field span-2"><span>Government department <em class="req">*</em></span>' +
            '<input class="input" id="fDepartment" data-field="department" maxlength="120" placeholder="e.g. Ministry of Education" autocomplete="off" value="' + U.escapeHtml(d.department) + '">' +
            '<p class="field-error" data-error-for="department"></p></label>' +
          '<label class="field span-2"><span>Service / application name <em class="req">*</em></span>' +
            '<input class="input" id="fService" data-field="service" maxlength="160" placeholder="e.g. Scholarship Renewal" autocomplete="off" value="' + U.escapeHtml(d.service) + '">' +
            '<p class="field-error" data-error-for="service"></p></label>' +
          '<label class="field"><span>Reference number <small>Optional</small></span>' +
            '<input class="input" id="fReference" data-field="reference" maxlength="60" placeholder="e.g. EDU-2026-0142" autocomplete="off" value="' + U.escapeHtml(d.reference) + '">' +
            '<p class="field-error" data-error-for="reference"></p></label>' +
          '<label class="field"><span>Category <em class="req">*</em></span>' +
            '<select class="input" id="fCategory" data-field="category">' + categoryOptions + '</select>' +
            '<p class="field-error" data-error-for="category"></p></label>' +
          '<label class="field"><span>Application date <em class="req">*</em></span>' +
            '<input class="input" id="fApplicationDate" data-field="applicationDate" type="date" value="' + U.escapeHtml(d.applicationDate) + '">' +
            '<p class="field-error" data-error-for="applicationDate"></p></label>' +
          '<label class="field"><span>Deadline date <em class="req">*</em></span>' +
            '<input class="input" id="fDeadlineDate" data-field="deadlineDate" type="date" value="' + U.escapeHtml(d.deadlineDate) + '">' +
            '<p class="field-error" data-error-for="deadlineDate"></p></label>' +
          '<label class="field"><span>Priority <em class="req">*</em></span>' +
            '<select class="input" id="fPriority" data-field="priority">' + priorityOptions + '</select>' +
            '<p class="field-error" data-error-for="priority"></p></label>' +
          '<label class="field"><span>Official website URL <small>Optional</small></span>' +
            '<input class="input" id="fWebsite" data-field="website" type="url" maxlength="300" placeholder="https://…" autocomplete="off" value="' + U.escapeHtml(d.website) + '">' +
            '<p class="field-error" data-error-for="website"></p></label>' +
          '<label class="field span-2"><span>Description <small>Optional</small></span>' +
            '<textarea class="input" id="fDescription" data-field="description" maxlength="500" rows="2" placeholder="Short summary of the procedure or application">' + U.escapeHtml(d.description) + '</textarea>' +
            '<p class="field-error" data-error-for="description"></p></label>' +
          '<label class="field span-2"><span>Notes <small>Optional</small></span>' +
            '<textarea class="input" id="fNotes" data-field="notes" maxlength="1000" rows="3" placeholder="Documents required, office location, appointment details…">' + U.escapeHtml(d.notes) + '</textarea>' +
            '<p class="field-error" data-error-for="notes"></p></label>' +
        '</div>' +
      '</form>';

    const footer =
      '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>' +
      '<button type="submit" form="deadlineForm" class="btn btn-primary" id="saveDeadlineBtn">' +
        U.icon(isEdit ? 'check' : 'plus', 'icon icon-sm') + (isEdit ? 'Save changes' : 'Add deadline') +
      '</button>';

    U.openModal({
      title: isEdit ? 'Edit deadline' : 'New deadline',
      subtitle: isEdit ? 'Update the record to keep your tracking accurate.' : 'Track a government service or application deadline.',
      size: 'lg',
      body: body,
      footer: footer,
      onMount: function (modal) {
        const form = modal.querySelector('#deadlineForm');
        form.addEventListener('submit', async function (event) {
          event.preventDefault();
          U.clearErrors(modal);
          const val = function (id) { return modal.querySelector('#' + id).value; };
          const payload = {
            department: val('fDepartment'),
            service: val('fService'),
            reference: val('fReference'),
            description: val('fDescription'),
            category: val('fCategory'),
            applicationDate: val('fApplicationDate'),
            deadlineDate: val('fDeadlineDate'),
            priority: val('fPriority'),
            notes: val('fNotes'),
            website: val('fWebsite')
          };

          const btn = modal.querySelector('#saveDeadlineBtn');
          btn.disabled = true;
          try {
            const res = isEdit
              ? await window.duevia.updateDeadline(Object.assign({ id: deadline.id }, payload))
              : await window.duevia.createDeadline(payload);
            if (!res.ok) {
              U.applyErrors(modal, res.errors, res.error || 'Could not save the deadline.');
              return;
            }
            U.closeModal();
            U.toast(isEdit ? 'Deadline updated.' : 'Deadline added.', 'success');
            await window.DueviaApp.refresh();
          } finally {
            btn.disabled = false;
          }
        });
      }
    });
  }

  function openDetail(id) {
    const App = window.DueviaApp;
    const state = App.state;
    if (!state) return;
    const d = state.deadlines.find(function (x) { return x.id === id; });
    if (!d) {
      U.toast('That deadline no longer exists.', 'error');
      return;
    }

    const today = D.todayISO();
    const status = D.getStatus(d, today);
    const cat = U.categoryStyle(d.category);
    const website = d.website
      ? '<a href="' + U.escapeHtml(d.website) + '" target="_blank" rel="noopener noreferrer">' + U.icon('external', 'icon icon-sm') + ' ' + U.escapeHtml(d.website) + '</a>'
      : '—';

    const body =
      '<div class="detail-hero">' +
        '<span class="item-icon" style="--cat-color:' + cat.color + ';--cat-soft:' + cat.soft + '">' + U.icon('fileText') + '</span>' +
        '<div>' +
          '<h3>' + U.escapeHtml(d.service) + '</h3>' +
          '<p>' + U.escapeHtml(d.department) + '</p>' +
          '<div class="detail-badges">' + U.statusBadge(status) + U.priorityBadge(d.priority) + U.remainingChip(d, today) + U.categoryTag(d.category) + '</div>' +
        '</div>' +
      '</div>' +
      '<dl class="detail-grid">' +
        '<div class="detail-item"><dt>Reference number</dt><dd>' + (d.reference ? U.escapeHtml(d.reference) : '—') + '</dd></div>' +
        '<div class="detail-item"><dt>Application date</dt><dd>' + U.formatDate(d.applicationDate, 'long') + '</dd></div>' +
        '<div class="detail-item"><dt>Deadline date</dt><dd>' + U.formatDate(d.deadlineDate, 'long') + '</dd></div>' +
        '<div class="detail-item"><dt>Remaining time</dt><dd>' + U.escapeHtml(D.remainingLabel(d, today)) + '</dd></div>' +
        '<div class="detail-item span-2"><dt>Official website</dt><dd>' + website + '</dd></div>' +
        '<div class="detail-divider"></div>' +
        '<div class="detail-item span-2"><dt>Description</dt><dd class="pre">' + (d.description ? U.escapeHtml(d.description) : '—') + '</dd></div>' +
        '<div class="detail-item span-2"><dt>Notes</dt><dd class="pre">' + (d.notes ? U.escapeHtml(d.notes) : '—') + '</dd></div>' +
        '<div class="detail-item"><dt>Added on</dt><dd>' + U.formatTimestamp(d.createdAt) + '</dd></div>' +
        '<div class="detail-item"><dt>Last updated</dt><dd>' + U.formatTimestamp(d.updatedAt) + '</dd></div>' +
        (d.completedAt ? '<div class="detail-item"><dt>Completed on</dt><dd>' + U.formatTimestamp(d.completedAt) + '</dd></div>' : '') +
      '</dl>';

    const footer =
      '<div class="foot-left"><button type="button" class="btn btn-danger-soft btn-sm" data-detail="delete">' + U.icon('trash', 'icon icon-sm') + ' Delete</button></div>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-detail="toggle">' + U.icon(d.completed ? 'rotateCcw' : 'check', 'icon icon-sm') + (d.completed ? 'Reopen deadline' : 'Mark completed') + '</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-detail="edit">' + U.icon('edit', 'icon icon-sm') + ' Edit deadline</button>';

    U.openModal({
      title: 'Deadline details',
      subtitle: d.service + ' · ' + d.department,
      size: 'lg',
      body: body,
      footer: footer,
      onMount: function (modal) {
        modal.querySelector('[data-detail="edit"]').addEventListener('click', function () {
          U.closeModal();
          openForm(d);
        });

        modal.querySelector('[data-detail="toggle"]').addEventListener('click', async function () {
          const res = await window.duevia.toggleDeadline({ id: d.id });
          if (!res.ok) {
            U.toast(res.error || 'Could not update the deadline.', 'error');
            return;
          }
          U.closeModal();
          U.toast(res.deadline.completed ? 'Deadline marked as completed.' : 'Deadline reopened.', 'success');
          await App.refresh();
        });

        modal.querySelector('[data-detail="delete"]').addEventListener('click', async function () {
          const confirmed = await confirmRemove(d);
          if (!confirmed) return;
          const res = await window.duevia.deleteDeadline({ id: d.id });
          if (!res.ok) {
            U.toast(res.error || 'Could not delete the deadline.', 'error');
            return;
          }
          U.closeModal();
          U.toast('Deadline deleted.', 'success');
          await App.refresh();
        });
      }
    });
  }

  return {
    render: render,
    reset: reset,
    setStatus: setStatus,
    openForm: openForm,
    openDetail: openDetail,
    loadSamples: loadSamples
  };
})();

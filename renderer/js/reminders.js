/* Duevia reminders view: approaching and overdue deadlines. */
window.DueviaReminders = (function () {
  'use strict';

  const U = window.DueviaUtils;
  const D = window.DueviaDomain;

  function reminderCard(d, kind, today) {
    const cat = U.categoryStyle(d.category);
    return '<article class="reminder-card ' + kind + '" data-id="' + U.escapeHtml(d.id) + '">' +
      '<span class="item-icon" style="--cat-color:' + cat.color + ';--cat-soft:' + cat.soft + '">' + U.icon('fileText') + '</span>' +
      '<div class="reminder-body">' +
        '<div class="reminder-body-top">' +
          '<strong class="item-title" data-open="' + U.escapeHtml(d.id) + '">' + U.escapeHtml(d.service) + '</strong>' +
          U.priorityBadge(d.priority) +
        '</div>' +
        '<span class="item-sub">' + U.escapeHtml(d.department) + (d.reference ? ' &middot; ' + U.escapeHtml(d.reference) : '') + '</span>' +
        '<div class="reminder-meta">' +
          U.remainingChip(d, today) +
          '<span class="muted" style="font-size:12.5px">Deadline: ' + U.formatDate(d.deadlineDate) + '</span>' +
          U.categoryTag(d.category) +
        '</div>' +
      '</div>' +
      '<div class="reminder-actions">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="view" data-id="' + U.escapeHtml(d.id) + '">View</button>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="complete" data-id="' + U.escapeHtml(d.id) + '">' + U.icon('check', 'icon icon-sm') + ' Complete</button>' +
      '</div>' +
    '</article>';
  }

  function section(title, tone, count, innerHtml) {
    return '<section>' +
      '<h3 class="section-head ' + tone + '">' + title + ' <span class="count-pill">' + count + '</span></h3>' +
      innerHtml +
    '</section>';
  }

  function render(container, state) {
    const today = D.todayISO();
    const days = (state.settings && state.settings.reminderDays) || 7;
    const soon = D.upcomingWithin(state.deadlines, days, today);
    const late = D.overdueList(state.deadlines, today);

    const soonHtml = soon.length
      ? '<div class="reminder-list">' + soon.map(function (d) { return reminderCard(d, 'soon', today); }).join('') + '</div>'
      : '<div class="card">' + U.emptyState({
          icon: 'bell',
          title: 'Nothing due soon',
          text: 'No open deadlines fall within the next ' + days + ' days. You can change the reminder window in Profile & Settings.'
        }) + '</div>';

    const lateHtml = late.length
      ? '<div class="reminder-list">' + late.map(function (d) { return reminderCard(d, 'overdue', today); }).join('') + '</div>'
      : '<div class="card">' + U.emptyState({
          icon: 'checkCircle',
          title: 'No overdue deadlines',
          text: 'Every deadline that has passed is marked as completed. Keep it up.'
        }) + '</div>';

    container.innerHTML =
      '<div class="reminders-summary">' +
        '<div>' +
          '<h2>Deadline reminders</h2>' +
          '<p>Approaching deadlines within ' + days + ' days, plus anything already overdue.</p>' +
        '</div>' +
        '<div class="summary-pills">' +
          '<span class="summary-pill warn">' + U.icon('bell', 'icon icon-sm') + ' <strong>' + soon.length + '</strong> due soon</span>' +
          '<span class="summary-pill danger">' + U.icon('alert', 'icon icon-sm') + ' <strong>' + late.length + '</strong> overdue</span>' +
        '</div>' +
      '</div>' +
      section('Approaching deadlines', 'warn', soon.length, soonHtml) +
      section('Overdue deadlines', 'danger', late.length, lateHtml);

    container.onclick = async function (event) {
      const completeBtn = event.target.closest('[data-action="complete"]');
      if (completeBtn) {
        const res = await window.duevia.toggleDeadline({ id: completeBtn.dataset.id });
        if (!res.ok) {
          U.toast(res.error || 'Could not update the deadline.', 'error');
          return;
        }
        U.toast('Deadline marked as completed.', 'success');
        await window.DueviaApp.refresh();
        return;
      }
      const viewBtn = event.target.closest('[data-action="view"]');
      if (viewBtn) {
        window.DueviaDeadlines.openDetail(viewBtn.dataset.id);
        return;
      }
      const openEl = event.target.closest('[data-open]');
      if (openEl) {
        window.DueviaDeadlines.openDetail(openEl.dataset.open);
      }
    };
  }

  return { render: render };
})();

/* Duevia dashboard: summary cards, charts, upcoming deadlines and reminders. */
window.DueviaDashboard = (function () {
  'use strict';

  const U = window.DueviaUtils;
  const D = window.DueviaDomain;

  const STATUS_COLORS = { upcoming: '#2f6fed', overdue: '#dc2626', completed: '#16a34a' };

  function statCard(options) {
    return '<button type="button" class="stat-card ' + options.tone + '" data-stat-status="' + options.status + '" title="' + options.title + '">' +
      '<div class="stat-top">' +
        '<span class="stat-label">' + options.label + '</span>' +
        '<span class="stat-icon">' + U.icon(options.icon) + '</span>' +
      '</div>' +
      '<div class="stat-value">' + options.value + '</div>' +
      '<div class="stat-foot"><span>' + options.foot + '</span>' + U.icon('arrowUpRight', 'icon-sm') + '</div>' +
    '</button>';
  }

  function upcomingRow(d, today) {
    const cat = U.categoryStyle(d.category);
    return '<div class="list-item" role="button" tabindex="0" data-open-id="' + U.escapeHtml(d.id) + '">' +
      '<span class="item-icon" style="--cat-color:' + cat.color + ';--cat-soft:' + cat.soft + '">' + U.icon('fileText') + '</span>' +
      '<span class="item-main">' +
        '<span class="item-title">' + U.escapeHtml(d.service) + '</span>' +
        '<span class="item-sub">' + U.escapeHtml(d.department) + ' &middot; ' + U.formatDate(d.deadlineDate) + '</span>' +
      '</span>' +
      '<span class="item-side">' + U.remainingChip(d, today) + '<small>' + U.escapeHtml(d.category) + '</small></span>' +
    '</div>';
  }

  function reminderRow(item, today) {
    const d = item.deadline;
    const kind = item.kind;
    return '<div class="reminder-mini" role="button" tabindex="0" data-open-id="' + U.escapeHtml(d.id) + '">' +
      '<span class="dot-wrap ' + kind + '">' + U.icon(kind === 'overdue' ? 'alert' : 'bell') + '</span>' +
      '<span class="item-main">' +
        '<span class="item-title">' + U.escapeHtml(d.service) + '</span>' +
        '<span class="item-sub">' + U.escapeHtml(D.remainingLabel(d, today)) + ' &middot; ' + U.escapeHtml(d.department) + '</span>' +
      '</span>' +
      '<span class="item-side"><span class="chip ' + (kind === 'overdue' ? 'chip-red' : 'chip-amber') + '">' + (kind === 'overdue' ? 'Overdue' : 'Due soon') + '</span></span>' +
    '</div>';
  }

  function render(container, state) {
    const today = D.todayISO();
    const list = state.deadlines;
    const s = D.summarize(list, today);
    const settings = state.settings || {};
    const remindDays = settings.reminderDays || 7;
    const firstName = String(state.user.name || 'there').trim().split(/\s+/)[0];

    const upcoming = D.upcomingWithin(list, 36500, today, 5);
    const reminders = D.buildReminders(list, remindDays, today).slice(0, 4);

    let summaryLine;
    if (s.total === 0) {
      summaryLine = 'Add your first deadline to start tracking government services.';
    } else if (s.overdue > 0) {
      summaryLine = s.overdue + ' deadline' + (s.overdue === 1 ? ' is' : 's are') + ' overdue — review ' + (s.overdue === 1 ? 'it' : 'them') + ' below.';
    } else if (upcoming.length > 0) {
      summaryLine = 'Next up: ' + upcoming[0].service + ' — ' + D.remainingLabel(upcoming[0], today).toLowerCase() + '.';
    } else {
      summaryLine = 'All of your deadlines are completed. Nicely done.';
    }

    const upcomingHtml = upcoming.length
      ? '<div class="list">' + upcoming.map(function (d) { return upcomingRow(d, today); }).join('') + '</div>'
      : U.emptyState({
          icon: 'calendar',
          title: 'No upcoming deadlines',
          text: 'You have no open future deadlines. Add one to keep your schedule on track.',
          actionsHtml: '<button type="button" class="btn btn-primary btn-sm" data-action="go-add">' + U.icon('plus', 'icon icon-sm') + ' Add deadline</button>'
        });

    const reminderHtml = reminders.length
      ? '<div class="list">' + reminders.map(function (item) { return reminderRow(item, today); }).join('') + '</div>'
      : U.emptyState({
          icon: 'bell',
          title: 'No reminders',
          text: 'No open deadlines fall within the next ' + remindDays + ' days.'
        });

    const donutSegments = [
      { label: 'Upcoming', value: s.upcoming, color: STATUS_COLORS.upcoming },
      { label: 'Overdue', value: s.overdue, color: STATUS_COLORS.overdue },
      { label: 'Completed', value: s.completed, color: STATUS_COLORS.completed }
    ];

    const legendHtml = donutSegments.map(function (seg) {
      const pct = s.total ? Math.round((seg.value / s.total) * 100) : 0;
      return '<div class="legend-item">' +
        '<span class="legend-dot" style="background:' + seg.color + '"></span>' +
        '<span class="legend-label">' + seg.label + '</span>' +
        '<strong>' + seg.value + ' <span class="muted" style="font-weight:500;font-size:12px">(' + pct + '%)</span></strong>' +
      '</div>';
    }).join('');

    const categories = D.CATEGORIES.map(function (cat) {
      return { label: cat, value: D.countBy(list, 'category')[cat] || 0, color: U.categoryStyle(cat).color };
    });

    container.innerHTML =
      '<div class="welcome">' +
        '<div>' +
          '<h2>' + U.greeting() + ', ' + U.escapeHtml(firstName) + '</h2>' +
          '<p>' + U.escapeHtml(summaryLine) + '</p>' +
        '</div>' +
        '<div class="welcome-stats">' +
          '<button type="button" class="btn btn-soft btn-sm" data-action="go-add">' + U.icon('plus', 'icon icon-sm') + ' Add deadline</button>' +
        '</div>' +
      '</div>' +

      '<div class="stats-grid">' +
        statCard({ tone: 'tile-indigo', status: 'all', label: 'Total deadlines', value: s.total, icon: 'calendar', foot: 'Across all categories', title: 'View all deadlines' }) +
        statCard({ tone: 'tile-blue', status: 'upcoming', label: 'Upcoming', value: s.upcoming, icon: 'clock', foot: 'Open and not yet due', title: 'View upcoming deadlines' }) +
        statCard({ tone: 'tile-red', status: 'overdue', label: 'Overdue', value: s.overdue, icon: 'alert', foot: 'Past the deadline date', title: 'View overdue deadlines' }) +
        statCard({ tone: 'tile-green', status: 'completed', label: 'Completed', value: s.completed, icon: 'checkCircle', foot: s.completionRate + '% completion rate', title: 'View completed deadlines' }) +
      '</div>' +

      '<div class="charts-grid">' +
        '<div class="card">' +
          '<div class="card-head">' +
            '<div><h3 class="card-title">Status overview</h3><p class="card-sub">Distribution of all tracked deadlines</p></div>' +
            '<span class="chip chip-slate">' + s.total + ' total</span>' +
          '</div>' +
          '<div class="donut-layout">' +
            '<canvas id="statusDonut" class="chart-canvas" aria-label="Deadline status donut chart"></canvas>' +
            '<div class="chart-legend">' +
              legendHtml +
              '<div class="legend-foot">Completion rate <strong>' + s.completionRate + '%</strong> &middot; ' + s.completed + ' of ' + s.total + ' done</div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-head">' +
            '<div><h3 class="card-title">Deadlines by category</h3><p class="card-sub">Where your government procedures are concentrated</p></div>' +
            '<span class="chip chip-blue">' + D.CATEGORIES.length + ' categories</span>' +
          '</div>' +
          '<canvas id="categoryBars" class="chart-canvas" aria-label="Deadlines by category bar chart"></canvas>' +
        '</div>' +
      '</div>' +

      '<div class="split-grid">' +
        '<div class="card">' +
          '<div class="card-head">' +
            '<div><h3 class="card-title">Upcoming deadlines</h3><p class="card-sub">Your next five open deadlines, soonest first</p></div>' +
            '<button type="button" class="link-btn" data-action="go-deadlines">View all ' + U.icon('chevronRight', 'icon icon-sm') + '</button>' +
          '</div>' +
          upcomingHtml +
        '</div>' +

        '<div class="card">' +
          '<div class="card-head">' +
            '<div><h3 class="card-title">Reminders</h3><p class="card-sub">Approaching and overdue items</p></div>' +
            '<span class="chip chip-amber">' + remindDays + '-day window</span>' +
          '</div>' +
          reminderHtml +
          '<div class="reminder-foot">' +
            '<span>Showing ' + reminders.length + ' of ' + D.buildReminders(list, remindDays, today).length + ' reminder' + (D.buildReminders(list, remindDays, today).length === 1 ? '' : 's') + '</span>' +
            '<button type="button" class="link-btn" data-action="go-reminders">All reminders ' + U.icon('chevronRight', 'icon icon-sm') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    // Charts
    const donutCanvas = container.querySelector('#statusDonut');
    const barsCanvas = container.querySelector('#categoryBars');
    if (window.DueviaCharts) {
      window.DueviaCharts.donut(donutCanvas, donutSegments, 'Deadlines');
      window.DueviaCharts.bars(barsCanvas, categories);
    }

    // Interactions
    container.querySelectorAll('[data-stat-status]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.DueviaApp.navigate('deadlines', { status: btn.dataset.statStatus });
      });
    });

    container.querySelectorAll('[data-open-id]').forEach(function (el) {
      el.addEventListener('click', function () {
        window.DueviaDeadlines.openDetail(el.dataset.openId);
      });
      el.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          window.DueviaDeadlines.openDetail(el.dataset.openId);
        }
      });
    });

    container.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.dataset.action;
        if (action === 'go-add') window.DueviaDeadlines.openForm(null);
        else if (action === 'go-deadlines') window.DueviaApp.navigate('deadlines');
        else if (action === 'go-reminders') window.DueviaApp.navigate('reminders');
      });
    });
  }

  return { render: render };
})();

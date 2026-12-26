/* Duevia profile and settings view. */
window.DueviaProfile = (function () {
  'use strict';

  const U = window.DueviaUtils;
  const D = window.DueviaDomain;

  function render(container, state) {
    const user = state.user;
    const settings = state.settings || {};
    const remindDays = settings.reminderDays || 7;

    const reminderOptions = [3, 7, 14, 30].map(function (days) {
      return '<option value="' + days + '"' + (days === remindDays ? ' selected' : '') + '>Next ' + days + ' days</option>';
    }).join('');

    container.innerHTML =
      '<div class="profile-grid">' +
        '<div class="card">' +
          '<div class="profile-head">' +
            '<span class="avatar avatar-lg">' + U.escapeHtml(U.initials(user.name)) + '</span>' +
            '<div>' +
              '<h2>' + U.escapeHtml(user.name) + '</h2>' +
              '<p>' + U.escapeHtml(user.email) + '</p>' +
              '<div class="profile-tags">' +
                '<span class="chip chip-blue">' + U.icon('shield', 'icon icon-sm') + ' Local account</span>' +
                '<span class="chip chip-slate">Member since ' + U.formatTimestamp(user.createdAt) + '</span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<form id="profileForm" novalidate>' +
            '<p class="form-error hidden" role="alert"></p>' +
            '<div class="form-grid">' +
              '<label class="field"><span>Full name <em class="req">*</em></span>' +
                '<input class="input" id="profileName" data-field="name" maxlength="60" autocomplete="name" value="' + U.escapeHtml(user.name) + '">' +
                '<p class="field-error" data-error-for="name"></p></label>' +
              '<label class="field"><span>Email address <em class="req">*</em></span>' +
                '<input class="input" id="profileEmail" data-field="email" type="email" maxlength="120" autocomplete="email" value="' + U.escapeHtml(user.email) + '">' +
                '<p class="field-error" data-error-for="email"></p></label>' +
            '</div>' +

            '<div class="form-section-title">' + U.icon('lock', 'icon icon-sm') + ' Change password <span class="muted" style="font-weight:500">(optional)</span></div>' +
            '<div class="form-grid">' +
              '<label class="field span-2"><span>Current password</span>' +
                '<input class="input" id="currentPassword" data-field="currentPassword" type="password" autocomplete="current-password" placeholder="Required only when setting a new password">' +
                '<p class="field-error" data-error-for="currentPassword"></p></label>' +
              '<label class="field"><span>New password</span>' +
                '<input class="input" id="newPassword" data-field="newPassword" type="password" autocomplete="new-password" placeholder="At least 8 characters">' +
                '<p class="field-error" data-error-for="newPassword"></p></label>' +
              '<label class="field"><span>Confirm new password</span>' +
                '<input class="input" id="confirmPassword" data-field="confirmPassword" type="password" autocomplete="new-password" placeholder="Repeat new password">' +
                '<p class="field-error" data-error-for="confirmPassword"></p></label>' +
            '</div>' +

            '<div class="form-actions">' +
              '<button type="submit" class="btn btn-primary" id="saveProfileBtn">' + U.icon('check', 'icon icon-sm') + ' Save changes</button>' +
            '</div>' +
          '</form>' +
        '</div>' +

        '<div class="profile-stack">' +
          '<div class="card">' +
            '<div class="card-head">' +
              '<div><h3 class="card-title">Reminder preferences</h3><p class="card-sub">Applied to your dashboard and reminders view.</p></div>' +
            '</div>' +
            '<div class="settings-row">' +
              '<div><strong>Reminder window</strong><span>Show deadlines due within this many days.</span></div>' +
              '<select class="input" id="settingReminderDays" aria-label="Reminder window">' + reminderOptions + '</select>' +
            '</div>' +
            '<div class="settings-row">' +
              '<div><strong>Confirm before deleting</strong><span>Ask for confirmation before a deadline is removed.</span></div>' +
              '<input type="checkbox" class="switch" id="settingConfirmDelete" aria-label="Confirm before deleting"' + (settings.confirmDelete !== false ? ' checked' : '') + '>' +
            '</div>' +
          '</div>' +

          '<div class="card">' +
            '<div class="card-head">' +
              '<div><h3 class="card-title">Sample data</h3><p class="card-sub">Add realistic example records to explore Duevia.</p></div>' +
            '</div>' +
            '<p class="muted" style="font-size:13px;margin-bottom:12px">Sample deadlines are dated relative to today, so they always show a mix of upcoming, overdue, and completed items. Existing records are kept.</p>' +
            '<button type="button" class="btn btn-ghost btn-block" id="loadSamplesBtn">' + U.icon('plus', 'icon icon-sm') + ' Load sample deadlines</button>' +
          '</div>' +

          '<div class="card">' +
            '<div class="card-head">' +
              '<div><h3 class="card-title">About Duevia</h3></div>' +
              '<span class="chip chip-slate">v1.0.0</span>' +
            '</div>' +
            '<div class="info-list">' +
              '<div class="info-row"><span>Storage</span><strong>Local JSON on this laptop</strong></div>' +
              '<div class="info-row"><span>Records saved</span><strong>' + state.deadlines.length + ' deadline' + (state.deadlines.length === 1 ? '' : 's') + '</strong></div>' +
              '<div class="info-row"><span>Reminder window</span><strong>' + remindDays + ' days</strong></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    bindProfileForm(container);
    bindSettings(container);
  }

  function bindProfileForm(container) {
    const form = container.querySelector('#profileForm');
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      U.clearErrors(container);

      const name = container.querySelector('#profileName').value;
      const email = container.querySelector('#profileEmail').value;
      const currentPassword = container.querySelector('#currentPassword').value;
      const newPassword = container.querySelector('#newPassword').value;
      const confirmPassword = container.querySelector('#confirmPassword').value;

      const errors = {};
      const checked = D.validateProfile({ name: name, email: email });
      Object.assign(errors, checked.errors);

      if (currentPassword || newPassword || confirmPassword) {
        if (!currentPassword) errors.currentPassword = 'Enter your current password to set a new one.';
        if (!newPassword) {
          errors.newPassword = 'Enter a new password.';
        } else if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
          errors.newPassword = 'Use at least 8 characters with a letter and a number.';
        }
        if (confirmPassword !== newPassword) errors.confirmPassword = 'Passwords do not match.';
      }

      if (Object.keys(errors).length) {
        U.applyErrors(container, errors, 'Please check the highlighted fields.');
        return;
      }

      const btn = container.querySelector('#saveProfileBtn');
      btn.disabled = true;
      try {
        const res = await window.duevia.updateProfile({
          name: name,
          email: email,
          currentPassword: currentPassword,
          newPassword: newPassword
        });
        if (!res.ok) {
          U.applyErrors(container, res.errors, res.error || 'Could not update your profile.');
          return;
        }
        U.toast('Profile updated.', 'success');
        await window.DueviaApp.refresh();
      } finally {
        btn.disabled = false;
      }
    });
  }

  function bindSettings(container) {
    const daysSelect = container.querySelector('#settingReminderDays');
    const confirmToggle = container.querySelector('#settingConfirmDelete');

    async function saveSettings(patch, successMessage) {
      const res = await window.duevia.updateSettings(patch);
      if (!res.ok) {
        U.toast(res.error || 'Could not save settings.', 'error');
        await window.DueviaApp.refresh();
        return;
      }
      U.toast(successMessage, 'success');
      await window.DueviaApp.refresh();
    }

    daysSelect.addEventListener('change', function () {
      const days = Number(daysSelect.value);
      saveSettings({ reminderDays: days, confirmDelete: confirmToggle.checked }, 'Reminders now show deadlines within ' + days + ' days.');
    });

    confirmToggle.addEventListener('change', function () {
      saveSettings({ reminderDays: Number(daysSelect.value), confirmDelete: confirmToggle.checked },
        confirmToggle.checked ? 'Delete confirmation enabled.' : 'Delete confirmation disabled.');
    });

    const samplesBtn = container.querySelector('#loadSamplesBtn');
    samplesBtn.addEventListener('click', async function () {
      samplesBtn.disabled = true;
      const res = await window.duevia.loadSamples();
      if (!res.ok) {
        samplesBtn.disabled = false;
        U.toast(res.error || 'Could not load sample deadlines.', 'error');
        return;
      }
      if (res.added > 0) U.toast(res.added + ' sample deadline' + (res.added === 1 ? '' : 's') + ' added.', 'success');
      else U.toast('Sample deadlines are already loaded.', 'info');
      await window.DueviaApp.refresh();
    });
  }

  return { render: render };
})();

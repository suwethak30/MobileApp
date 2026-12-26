/* Duevia app controller: shell, navigation, authentication, view switching. */
window.DueviaApp = (function () {
  'use strict';

  const U = window.DueviaUtils;
  const D = window.DueviaDomain;

  const VIEWS = ['dashboard', 'deadlines', 'reminders', 'profile'];
  const TITLES = {
    dashboard: 'Dashboard',
    deadlines: 'All deadlines',
    reminders: 'Reminders',
    profile: 'Profile & Settings'
  };

  const App = {
    state: null,
    view: 'dashboard',

    async init() {
      this.bindShell();
      this.bindAuth();
      const session = await window.duevia.session();
      if (session && session.ok && session.user) {
        const ok = await this.loadData();
        if (ok) {
          this.showApp();
          return;
        }
      }
      this.showAuth();
    },

    async loadData() {
      const res = await window.duevia.getData();
      if (!res || !res.ok) {
        this.state = null;
        return false;
      }
      this.state = { user: res.user, deadlines: res.deadlines, settings: res.settings };
      return true;
    },

    async reload() {
      const session = await window.duevia.session();
      if (!session || !session.ok || !session.user) {
        this.state = null;
        this.showAuth();
        return;
      }
      const ok = await this.loadData();
      if (!ok) {
        this.showAuth();
        return;
      }
      this.showApp();
    },

    async refresh() {
      const ok = await this.loadData();
      if (!ok) {
        this.showAuth();
        return;
      }
      this.renderShell();
      this.renderView();
    },

    navigate(view, options) {
      if (!this.state || VIEWS.indexOf(view) === -1) return;
      const opts = options || {};
      if (view === 'deadlines') {
        if (opts.status) window.DueviaDeadlines.setStatus(opts.status);
        else if (!opts.keepFilters) window.DueviaDeadlines.reset();
      }
      this.view = view;
      this.renderShell();
      this.renderView();
      window.scrollTo(0, 0);
    },

    showApp() {
      document.getElementById('authView').classList.add('hidden');
      document.getElementById('appView').classList.remove('hidden');
      this.renderShell();
      this.renderView();
      window.scrollTo(0, 0);
    },

    showAuth() {
      U.closeModal();
      document.getElementById('appView').classList.add('hidden');
      document.getElementById('authView').classList.remove('hidden');
      switchAuthTab('login');
      U.clearErrors(document.getElementById('loginForm'));
      U.clearErrors(document.getElementById('registerForm'));
      window.scrollTo(0, 0);
    },

    renderShell() {
      const state = this.state;
      if (!state) return;
      const user = state.user;
      const settings = state.settings || {};

      document.getElementById('sidebarAvatar').textContent = U.initials(user.name);
      document.getElementById('sidebarName').textContent = user.name;
      document.getElementById('sidebarEmail').textContent = user.email;

      const today = D.todayISO();
      const reminderCount = D.buildReminders(state.deadlines, settings.reminderDays || 7, today).length;
      document.getElementById('navCountDeadlines').textContent = String(state.deadlines.length);
      document.getElementById('navBadgeReminders').textContent = reminderCount > 0 ? String(reminderCount) : '';

      document.querySelectorAll('#mainNav .nav-item').forEach(function (btn) {
        const active = btn.dataset.view === this.view;
        btn.classList.toggle('active', active);
        if (active) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      }, this);

      document.getElementById('topbarTitle').textContent = TITLES[this.view] || 'Dashboard';
      document.getElementById('topbarDate').textContent = U.todayLong();
      document.getElementById('topbarAddBtn').style.display = this.view === 'profile' ? 'none' : '';

      VIEWS.forEach(function (view) {
        const section = document.getElementById(view + 'View');
        if (section) section.classList.toggle('hidden', view !== this.view);
      }, this);
    },

    renderView() {
      if (!this.state) return;
      const container = document.getElementById(this.view + 'View');
      if (!container) return;
      if (this.view === 'dashboard') window.DueviaDashboard.render(container, this.state);
      else if (this.view === 'deadlines') window.DueviaDeadlines.render(container, this.state);
      else if (this.view === 'reminders') window.DueviaReminders.render(container, this.state);
      else if (this.view === 'profile') window.DueviaProfile.render(container, this.state);
    },

    bindShell() {
      document.querySelectorAll('#mainNav .nav-item').forEach(function (btn) {
        btn.addEventListener('click', function () {
          App.navigate(btn.dataset.view);
        });
      });

      document.getElementById('topbarAddBtn').addEventListener('click', function () {
        window.DueviaDeadlines.openForm(null);
      });

      document.getElementById('logoutBtn').addEventListener('click', async function () {
        await window.duevia.logout();
        App.state = null;
        App.view = 'dashboard';
        window.DueviaDeadlines.reset();
        App.showAuth();
        U.toast('You have been signed out.', 'info');
      });
    },

    bindAuth() {
      document.querySelectorAll('[data-auth-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          switchAuthTab(btn.dataset.authTab);
        });
      });

      document.getElementById('loginForm').addEventListener('submit', handleLogin);
      document.getElementById('registerForm').addEventListener('submit', handleRegister);
      document.getElementById('useDemoBtn').addEventListener('click', function () {
        document.getElementById('loginEmail').value = 'demo@duevia.app';
        document.getElementById('loginPassword').value = 'Duevia@123';
        document.getElementById('loginForm').requestSubmit();
      });
    }
  };

  function switchAuthTab(tab) {
    document.querySelectorAll('[data-auth-tab]').forEach(function (btn) {
      const active = btn.dataset.authTab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    loginForm.classList.toggle('hidden', tab !== 'login');
    registerForm.classList.toggle('hidden', tab !== 'register');
    U.clearErrors(loginForm);
    U.clearErrors(registerForm);
    const focusEl = tab === 'login' ? document.getElementById('loginEmail') : document.getElementById('registerName');
    if (focusEl) setTimeout(function () { try { focusEl.focus(); } catch (e) { /* noop */ } }, 30);
  }

  async function handleLogin(event) {
    event.preventDefault();
    const form = document.getElementById('loginForm');
    U.clearErrors(form);

    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errors = {};
    if (!email) errors.email = 'Enter your email address.';
    if (!password) errors.password = 'Enter your password.';
    if (Object.keys(errors).length) {
      U.applyErrors(form, errors, 'Please check the highlighted fields.');
      return;
    }

    const btn = document.getElementById('loginSubmit');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Signing in…';
    try {
      const res = await window.duevia.login({ email: email, password: password });
      if (!res.ok) {
        U.applyErrors(form, res.errors || {}, res.error || 'Could not sign in.');
        return;
      }
      form.reset();
      await App.reload();
      U.toast('Welcome back, ' + String(res.user.name).split(/\s+/)[0] + '!', 'success');
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    const form = document.getElementById('registerForm');
    U.clearErrors(form);

    const name = document.getElementById('registerName').value;
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('registerConfirm').value;

    const errors = {};
    const checked = D.validateRegistration({ name: name, email: email, password: password });
    Object.assign(errors, checked.errors);
    if (confirmPassword !== password) errors.confirmPassword = 'Passwords do not match.';
    if (Object.keys(errors).length) {
      U.applyErrors(form, errors, 'Please check the highlighted fields.');
      return;
    }

    const btn = document.getElementById('registerSubmit');
    const original = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Creating account…';
    try {
      const res = await window.duevia.register({ name: name, email: email, password: password });
      if (!res.ok) {
        U.applyErrors(form, res.errors || {}, res.error || 'Could not create the account.');
        return;
      }
      form.reset();
      await App.reload();
      U.toast('Account created. Welcome to Duevia!', 'success');
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }

  function boot() {
    App.init().catch(function (err) {
      console.error('Duevia failed to start:', err);
      const host = document.getElementById('toastHost');
      if (host) {
        const el = document.createElement('div');
        el.className = 'toast error';
        el.textContent = 'Duevia could not start correctly. Please restart the app.';
        host.appendChild(el);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return App;
})();

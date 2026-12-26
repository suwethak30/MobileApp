# Duevia — Government Service Deadline Tracker

Duevia is a laptop/desktop application for Windows 11 that helps you organize government-related procedures, track important deadlines, and monitor application status. It runs locally, stores everything on your laptop, and uses no paid APIs or online services.

Built with **Electron** (desktop shell) + **plain HTML, CSS, and JavaScript** (no framework, no build step) + a local **JSON** data store.

---

## How to run on Windows 11

Open **PowerShell** or **Command Prompt** and run:

```powershell
cd D:\MobileApp
npm start
```

Dependencies are already installed in this folder. If you move the project to another PC or `node_modules` is missing, run this once first:

```powershell
cd D:\MobileApp
npm install
npm start
```

> Requires Node.js (v18 or newer). This machine already has Node.js v24.

### Demo sign-in

A demo account is created automatically on first launch with 12 sample deadlines:

| Email | Password |
| --- | --- |
| `demo@duevia.app` | `Duevia@123` |

You can also click **Use demo account** on the sign-in screen, or create your own account with **Create account**. New accounts start empty; use **Load sample deadlines** from an empty Deadlines screen or from **Profile & Settings**.

---

## What you get

1. **Splash screen** — Duevia logo and name with a simple loading animation before the main window opens.
2. **Login and registration** — Local accounts with hashed passwords (scrypt), persistent session, and logout.
3. **Dashboard** — Cards for total, upcoming, overdue, and completed deadlines; a status donut chart; a category bar chart; the next five upcoming deadlines; and a reminders panel.
4. **Deadline management** — Add, view, edit, delete, complete/reopen records with all fields:
   government department, service/application name, reference number, description, category, application date, deadline date, priority, notes, official website URL. Remaining days and status (Upcoming / Overdue / Completed) are calculated automatically.
5. **Search and filters** — Search by department or service, filter by category, priority, or status, and sort by deadline date (plus recent and priority sorting).
6. **Categories** — Education, Employment, Identity Documents, Financial Services, Other.
7. **Reminders** — Approaching deadlines (within your reminder window) and overdue items, with quick Complete and View actions. The sidebar shows a live count badge.
8. **Profile and settings** — Update name/email, change password, choose the reminder window (3 / 7 / 14 / 30 days), toggle delete confirmation, and load sample data.

### Where is my data stored?

Everything is saved locally in:

```
%APPDATA%\Duevia\duevia-data.json
```

(e.g. `C:\Users\<you>\AppData\Roaming\Duevia\duevia-data.json`)

- Records survive closing and reopening the app.
- Passwords are stored only as salted scrypt hashes, never as plain text.
- If the file is ever corrupted, Duevia backs it up as `duevia-data.json.corrupt-<timestamp>.bak` and starts fresh instead of crashing.

---

## Project structure

```
D:\MobileApp
├─ package.json            Project metadata and scripts
├─ main.js                 Electron main process: windows, splash screen, launch flow
├─ preload.js              Secure bridge exposed to the UI as window.duevia
├─ main/
│  ├─ db.js                Local JSON store: users, auth, deadlines, samples, settings
│  └─ ipc.js               IPC handlers connecting the UI to the store
├─ shared/
│  └─ domain.js            Shared logic: date math, status, search/filter/sort, validation
├─ renderer/
│  ├─ index.html           Auth screen + application shell
│  ├─ splash.html          Splash screen
│  ├─ styles.css           Full responsive stylesheet
│  ├─ assets/              logo.svg, logo.png
│  └─ js/
│     ├─ utils.js          Icons, formatting, toasts, modals, form error helpers
│     ├─ charts.js         Lightweight canvas donut and bar charts (no libraries)
│     ├─ dashboard.js      Dashboard view
│     ├─ deadlines.js      Deadlines table, filters, add/edit/detail modals
│     ├─ reminders.js      Reminders view
│     ├─ profile.js        Profile and settings view
│     └─ app.js            App controller: auth, navigation, view switching
└─ scripts/
   ├─ test-core.js         Unit tests for domain logic and the data store
   ├─ ui-test.js           End-to-end UI test in Electron + screenshots
   └─ make-icon.js         Regenerates renderer/assets/logo.png (optional)
```

---

## Tests

```powershell
cd D:\MobileApp

npm test          # 26 core tests: dates, status, search/filter/sort, validation, store
npm run smoke     # Quick Electron smoke test (temporary data folder)
npm run ui-test   # Full UI walkthrough in Electron; screenshots in %TEMP%\duevia-ui-shots
```

The UI test uses a temporary user-data folder and never touches your real Duevia data.

---

## Design notes

- **Palette:** deep navy sidebar, royal blue primary accent, teal highlights, with amber / red / green for deadline states.
- **Layout:** sticky sidebar navigation, top bar with page title and primary action, card-based content.
- **Responsive:** below ~1040 px wide, the sidebar collapses to an icon rail so the app stays comfortable on smaller laptop screens.
- **No frameworks or chart libraries:** charts are drawn on `<canvas>`; icons are inline SVG; fonts are the system Segoe UI family, so the app works fully offline.
- **Desktop only:** no Flutter, Android, or mobile files are included.

### Troubleshooting

- **`npm start` says electron is not recognized / missing** — run `npm install` inside `D:\MobileApp` first.
- **Nothing appears on launch** — wait a moment for the splash screen (about 1.5 seconds) before the sign-in window appears.
- **Forgot password** — accounts are local; register a new account or delete `%APPDATA%\Duevia\duevia-data.json` to reset all local data (this erases all accounts and deadlines).

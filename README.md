# My Progress Tracker

A personal ticket tracker. It has a NestJS + SQLite API (`src/`) and an Electron desktop app (`electron/`).
You can add tickets by hand or import them from Jira.

## Quick start (Makefile)

```bash
make install   # dependencies + Electron binary
make env       # create .env for Jira (optional)
make app       # build and launch the desktop app
make install-desktop   # add "Progress Tracker" to the app menu, so you can start it without a terminal
make           # list all targets
```

When `node` isn't on `PATH`, the Makefile uses the newest nvm install.

## Setup

```bash
npm install
cp .env.example .env   # optional: only needed for Jira sync
```

npm 11 blocks install scripts by default. `sqlite3` and `electron` are allowed in `package.json` (`allowScripts`).
If the Electron binary is still missing, run `node node_modules/electron/install.js`.

## Run the desktop app

```bash
npm run app        # builds the API, then opens the app
npm run app:dev    # opens the app without rebuilding
```

The app starts the API (`node dist/main.js`) on `127.0.0.1:PORT` (default **47821**, chosen to stay clear of the usual 3000/8080 dev ports) and stops it when you quit.
If our API is already running there (for example `npm run start:dev`), the app uses it; if another program owns the port, the app says so and you set a different `PORT` in `.env`.
The API runs on the system `node` (found on `PATH`, else the newest nvm install, else `NODE_BINARY`).

### Installation file (.deb)

`make deb` builds `build/my-progress-tracker_<version>_amd64.deb`; install it with `sudo apt install ./build/my-progress-tracker_*.deb`. It needs no Node.js or checkout.
The installed app keeps `tickets.db`, `.env` and `.mcp-token` in `~/.local/share/my-progress-tracker`. To move over from a checkout, quit the app, copy those three files there, then run `make uninstall-desktop` so the app menu opens the installed app.

### App menu and tray

- `make install-desktop` adds **Progress Tracker** to the app menu (`~/.local/share/applications`). `make uninstall-desktop` removes it.
- On Ubuntu 24.04+ it also installs a small AppArmor profile (`make apparmor`, asks for sudo). Without it, Ubuntu blocks Electron's sandbox and an app-menu launch quits at once with "The SUID sandbox helper binary was found, but is not configured correctly" in `journalctl --user`. Chrome, VS Code and Slack ship the same kind of profile. To remove it: `sudo apparmor_parser -R /etc/apparmor.d/my-progress-tracker` and delete that file.
- While it runs, the app has an icon in the top bar (tray) with **Open**, **Sync Jira now**, **Log activity…**, **Theme**, **Start at login** and **Quit**.
- Closing the window keeps the app in the tray, so background Jira syncs continue. Use **Quit** to exit. Starting it again while it runs just shows the window.
- **Start at login** starts it hidden in the tray (`~/.config/autostart`).

### How ticket statuses stay up to date

The API syncs in the background every `JIRA_AUTO_SYNC_MINUTES` (default 60) while the app runs, and ~15 s after it starts if the last sync is older than that.
Each background sync (and **Sync Jira now** / "Changes since last sync") fetches your issues **updated since the previous one**, with a day of overlap, so status changes, title edits and logged time all come in.
The first one refreshes every imported ticket. The top bar shows "Synced 5 min ago" (hover for details and the next sync time), and the list reloads when a sync finishes.
Limits: issues that stop matching `JIRA_JQL` (for example reassigned to someone else) stop updating, and a sync overwrites local edits to Jira tickets (status changes go to Jira, so they stay).

### Features

- **Manual entry**: add, edit and delete tickets (type, status, ticket no, title, link, description).
- **Jira sync**: **Sync Jira** imports your issues updated in a chosen time period (last 24 hours to last year) or since a chosen date. Tickets whose Ticket No matches an issue key are updated; the rest are created with source `jira`.
- Statuses: the built-in ones plus every status used in your Jira projects, colour-coded.
- **Time** column: time logged in Jira (sub-tasks included), shown Jira-style (`2w 1d 1h`). Sortable, shown in the details panel and exported to CSV.
- Live search, plus filters for type, status and source (manual / jira). Click a column header to sort (default: newest first).
- Click a row to see its details, reporter and Jira-formatted description on the right, and change its status there. For a Jira ticket the list offers the moves its workflow allows, and the change is made in Jira first; if Jira refuses, nothing changes here either. Double-click to edit. Click a ticket number to open its link.
- Multi-select (click, Ctrl/Shift-click or checkboxes). Export the selected rows, or all rows, to CSV.
- Keyboard: `/` search, `N` new, `E`/`Enter` edit, `↑`/`↓` move, `Del` delete, `Esc` clear, `F5` refresh.
- **Activity** tab (Ctrl+2): log work that isn't a ticket, such as meetings, code reviews, learning, support, documentation, planning and interviews, or a category you type yourself. Each entry has a date, time spent written like in Jira (`45m`, `1h 30m`, `1.5h`, `2d`, `1d 4h`, `1w`, where 1d = 8h and 1w = 5d), notes and an optional link. Entries are grouped by day with daily totals, plus time per category for the chosen period (today, this/last week, this/last month, all time). Click a category chip to filter by it. Export to CSV.
- Theme: System, Light or Dark, from the top-bar button or the tray menu. Remembered across restarts.

## Project structure

```
src/ticket/          tickets: entity, CRUD, filters, statuses
src/jira/            Jira sync: config, HTTP client, issue -> ticket mapping
src/activity/        non-ticket activity log: entity, CRUD, categories
electron/main/       Electron main process: API process, window, tray, theme, IPC, app-menu entry
electron/assets/     app and tray icons
electron/preload.js  window.desktop bridge
electron/renderer/   UI: index.html, styles/, js/ (plain ES modules, no framework)
```

More detail for contributors (and Claude Code) is in `CLAUDE.md`, `src/CLAUDE.md` and `electron/CLAUDE.md`.

## AI tools (MCP)

The API serves MCP at `http://127.0.0.1:47821/mcp`. Every request needs the access token, sent as `Authorization: Bearer <token>`. The API creates the token in `.mcp-token` in the repo root on first start (mode 0600, git-ignored). Open **AI tools** in the app to see the URL and token and copy ready-made configs. Regenerating the token there stops the old one working at once.

Connect Claude Code (replace `<token>` with the token from the dialog):

```bash
claude mcp add --transport http --scope user progress-tracker http://127.0.0.1:47821/mcp --header "Authorization: Bearer <token>"
```

If you registered it before the token existed, remove the old entry first, then add it again:

```bash
claude mcp remove progress-tracker --scope user
claude mcp add --transport http --scope user progress-tracker http://127.0.0.1:47821/mcp --header "Authorization: Bearer <token>"
```

Besides its tools (tickets, activity, days off, hours, Jira), the server offers:

- **Prompts** you start yourself, in Claude Code as `/mcp__progress-tracker__daily_standup`, `weekly_report` and `log_my_day`. The first two only read; `log_my_day` turns your notes into activity entries and saves them only after you approve.
- **Ticket resources**, `progress://tickets/<id>`, which Claude Code lets you attach with `@` (the 50 newest are listed).

Deleting an activity or a day off over MCP needs a second call with `confirmed: true`, after Claude has shown you the entry.

## Jira configuration (`.env`)

| Variable | Required | Default |
| --- | --- | --- |
| `JIRA_BASE_URL` | yes | e.g. `https://your-domain.atlassian.net` |
| `JIRA_EMAIL` | yes | your Atlassian account email |
| `JIRA_API_TOKEN` | yes | [create one](https://id.atlassian.com/manage-profile/security/api-tokens) |
| `JIRA_JQL` | no | Base filter, default `assignee = currentUser()`. The sync adds the chosen time period |
| `JIRA_CLOUD_ID` | no | Only for API tokens "with scopes": sends calls through `api.atlassian.com` |
| `JIRA_SPRINT_FIELD` | no | `customfield_10020`. Issues in a sprint get type `sprint`, others `operation` |
| `JIRA_MAX_ISSUES` | no | `200`. If a sync matches more, the least recently updated ones are left out and the top bar says "Synced in part" until you raise it |
| `JIRA_AUTO_SYNC_MINUTES` | no | `60`. Minutes between background syncs; `0` turns them off |
| `PORT` | no | `47821`. Local API port |

Restart the app after you change `.env`. The sync dialog only asks for the time period.
Only Jira Cloud is supported (REST API v3).

Jira's own statuses are kept, written as keys (for example "Ready for QA" → `ready_for_qa`).
Changing the status of a Jira ticket in the app also changes it in Jira, so the token needs permission to transition issues (scoped tokens: `write:jira-work`).

## API

| Method | Path | |
| --- | --- | --- |
| GET | `/tickets` | all tickets |
| GET | `/tickets/filter?search=&type=&status=&source=` | filtered |
| GET / PATCH / DELETE | `/tickets/:id` | one ticket. A new `status` on a Jira ticket is changed in Jira first |
| POST | `/tickets` | create |
| GET | `/jira/issues/:key/next-statuses` | statuses the issue can move to now |
| GET | `/health` | `{ app: "my-progress-tracker", ok: true }`, used by the desktop app |
| GET | `/jira/status` | configured, syncing, background-sync interval and next run, last sync, last error |
| POST | `/jira/sync` | `{ "days": 1–365 }`, `{ "since": "YYYY-MM-DD" }`, or `{}` for changes since the last sync |
| GET | `/activities?from=&to=&category=&search=` | activity entries, newest day first (dates `YYYY-MM-DD`, inclusive) |
| GET | `/activities/categories` | suggested + used categories |
| POST | `/activities` | create: `{ date, category, title, duration_minutes?, notes?, link? }` |
| PATCH / DELETE | `/activities/:id` | update / delete one entry |

```bash
npm run start:dev   # API only, watch mode
npm test
```

## Author and contact

**Majid Ali**, Full Stack Web Developer (Islamabad, Pakistan).

- Email: [majidaliqau@gmail.com](mailto:majidaliqau@gmail.com)
- Portfolio: [majidev.netlify.app](https://majidev.netlify.app)
- LinkedIn: [majid-ali-074b97245](https://www.linkedin.com/in/majid-ali-074b97245/)
- GitHub: [@Majid-Ali-Watto](https://github.com/Majid-Ali-Watto)

Bug reports and ideas: [open an issue](https://github.com/Majid-Ali-Watto/my-progress-tracker/issues).

---
name: run-my-progress-tracker
description: Build, run, and drive the Progress Tracker desktop app (Electron + NestJS API). Use when asked to start or run the app, take a screenshot of its UI, click through it, check a UI or Jira-sync change in the real app, or run its tests.
---

Progress Tracker is an Electron window (`electron/renderer/`) over a NestJS + SQLite API (`dist/main.js`). An agent drives it with `.claude/skills/run-my-progress-tracker/driver.cjs`. The driver is an Electron main script. It starts its own API on port 47829 using a **copy** of `tickets.db`, loads the real renderer and preload in an **invisible offscreen window**, then runs commands piped on stdin.

All paths are relative to the repo root.

## Prerequisites

- A display session (`DISPLAY` or `WAYLAND_DISPLAY` set). The offscreen window is never shown on screen, but Electron still needs a display to render (see Gotchas).
- The system `node` must be on `PATH` (verified with Node v24.21.0 via nvm; Electron is v45.7.0). In non-login shells nvm is not loaded, so do this first:

```bash
export PATH="$(ls -d $HOME/.nvm/versions/node/*/bin | sort | tail -1):$PATH"
```

## Build

The API must be built. The renderer has no build step: edits to `electron/renderer/*` apply on the next driver launch.

```bash
npm run build
```

## Run (agent path)

Pipe commands into the driver. It prints `ready (...)`, echoes each command as `> cmd`, then its output, and quits when stdin closes.

```bash
timeout 120 node_modules/electron/dist/electron --no-sandbox .claude/skills/run-my-progress-tracker/driver.cjs 2>/dev/null <<'EOF'
ss 01-list
row 2
text #panel-no
key ArrowDown
text #panel-no
row 4 shift
text #panel-multi-title
key Escape
type #search IBAN
text #count
key Escape
key Escape
key n
eval document.querySelector('#form-dialog').open
type #f-title Driver smoke ticket
click #form-submit
wait 500
text #toast
click #btn-export
ss 02-after
EOF
```

Expected output includes the two newest ticket keys (the arrow key moved the selection) (arrow key moved the selection), `2 tickets selected`, `8 tickets`, `true`, `Ticket created`, and `[csv] /tmp/progress-tracker-shots/tickets.csv`. **Open the PNGs with Read and look at them.**

Screenshots and CSV exports (`tickets.csv`, `activity.csv`) go to `/tmp/progress-tracker-shots/`. The DB copy, `api.log` and the driver's own localStorage go to `/tmp/progress-tracker-run/`.

| command | what it does |
|---|---|
| `ss [name]` | screenshot to `$SHOT_DIR/<name>.png` |
| `row <n> [shift\|ctrl]` | click the n-th table row (1-based); modifiers select several |
| `click <css> [shift\|ctrl]` / `dblclick <css>` | dispatch a click on the first match (selector may contain spaces) |
| `key <Key> [shift\|ctrl]` | real keyboard input: `ArrowDown`, `Escape`, `n`, `e`, `Delete`, `F5`… |
| `type <css> <text…>` / `select <css> <value>` | set value and fire `input`+`change` (waits 400 ms for the debounced search); here the selector must not contain spaces |
| `text <css>` | print textContent of all matches (selector may contain spaces) |
| `eval <js>` | run JS in the page, print the JSON result |
| `api <METHOD> <path> [json]` | call the API directly, e.g. `api GET /tickets/statuses` |
| `command <name>` | send a tray-menu action to the renderer: `reload` or `log-activity` |
| `wait <ms>`, `reload`, `help`, `quit` | |

Env options: `THEME=dark|system` (default light; the top-bar theme button works and logs `[theme] …`), `FRESH_DB=1` (empty DB, shows the "No tickets yet" state), `AUTO_SYNC=<minutes>` (background Jira sync; off by default so runs stay deterministic), `PORT`, `SHOT_DIR`, `WORK_DIR`, `WIDTH`/`HEIGHT`, `NODE_BINARY`.

Jira sync and time spent (calls real Jira read-only, writes only the DB copy). `{}` is an incremental sync; the first one refreshes every imported ticket:

```bash
timeout 240 node_modules/electron/dist/electron --no-sandbox .claude/skills/run-my-progress-tracker/driver.cjs 2>/dev/null <<'EOF'
api POST /jira/sync {}
reload
text #jira-state
click th[data-sort="time_spent_minutes"]
row 1
text #panel-time
command log-activity
eval document.querySelector('#activity-dialog').open
EOF
```

Expected: `{"fetched":188,"created":0,"updated":188}` (counts change over time), `Synced just now`, the most-logged ticket's time (e.g. `89h`), `true`.

```bash
THEME=dark FRESH_DB=1 timeout 120 node_modules/electron/dist/electron --no-sandbox .claude/skills/run-my-progress-tracker/driver.cjs 2>/dev/null <<'EOF'
text #empty-title
ss dark-empty
EOF
```

The **Activity** section (non-ticket work) is a second tab. Switch with `key 2 ctrl` and back with `key 1 ctrl`. The driver starts on Tickets each run because its localStorage is fresh:

```bash
timeout 150 node_modules/electron/dist/electron --no-sandbox .claude/skills/run-my-progress-tracker/driver.cjs 2>/dev/null <<'EOF'
key 2 ctrl
text #activity-empty-title
key n
type #a-title Sprint planning
type #a-duration 1h 30m
click #activity-submit
wait 600
text #toast
text #activity-summary
text .day-head
click #activity-export
ss act-list
EOF
```

Expected: `Nothing logged this week`, `Activity logged`, `This week: 1h 30m· 1 entryMeeting1h 30m`, a `Today…1h 30m` day heading, and `[csv] /tmp/progress-tracker-shots/activity.csv`.

Activity selectors: `[data-view-tab="activities"]`, `#btn-log-activity`, `#activity-search`, `#activity-period` (`today|yesterday|week|last_week|month|last_month|year|all|last|custom`; `last` shows `#activity-period-range .range-n` / `.range-unit`, `custom` shows `.range-from` / `.range-to`; set those with `eval` and dispatch `change`), `#activity-category-filter`, `#activity-summary .chip`, `#activity-list .entry`, `.day-head`, `#activity-form`, `#a-title`, `#a-category`, `#a-date`, `#a-duration`, `#activity-submit`, `#activity-delete` (click twice), `#activity-count`.

Hours selectors (`key 3 ctrl`): `#hours-daily` (set value + dispatch `input`), `#hours-workdays label:nth-child(n) input` (Mon = 1 … Sun = 7), `#hours-period` (same options as activity minus `all`, extra inputs under `#hours-period-range`), `#hours-summary`, `#hours-progress-label`, `#hours-table tbody tr`, `#hours-count`. Ticket time there comes from `GET /jira/worklogs`, filled by a Jira sync (`api POST /jira/sync {}` first on a fresh DB copy).

Ticket selectors: `#tickets tbody tr[data-id]`, `#panel` / `#panel-no` / `#panel-status` (detail panel), `#search`, `#filter-status`, `#filter-period` (created date: `all|24h|today|…|last|custom`, same extra inputs under `#filter-period-range`), `#btn-add`, `#btn-jira`, `#jira-days`, `#jira-date`, `#ticket-form`, `#f-title`, `#form-submit`, `#toast`, `#count`, `#empty-title`.

**Jira sync really calls Jira** (credentials come from the copied `.env`), but it writes only to the DB copy:

```bash
timeout 120 node_modules/electron/dist/electron --no-sandbox .claude/skills/run-my-progress-tracker/driver.cjs 2>/dev/null <<'EOF'
api POST /jira/sync {"days":7}
EOF
```

## Run (human path)

```bash
npm run app   # builds the API, opens the window and tray icon; PORT from .env (47821). Quit from the tray menu.
make install-desktop   # app-menu entry, so the user can start it without a terminal
```

## Test

```bash
npm test   # API unit tests (health; Jira sync: time mapping, incremental periods, failed runs); there is no UI test suite
```

## Gotchas

- **The user often has the real app open** (maybe only in the tray) on port 47821, against the real `tickets.db`. Never launch `npm run app` or `electron .` to test, and never kill that process: the single-instance lock makes a second launch quit and pop up the user's window. The driver avoids it: port 47829, a DB copy, its own userData.
- **To test the main process itself** (tray, `--hidden`, port probe), copy `electron/ dist/ package.json .env tickets.db` to a scratch dir, symlink `node_modules`, and run `XDG_CONFIG_HOME=<scratch>/cfg PORT=47833 ./node_modules/electron/dist/electron . --hidden &` there (its own config dir means its own single-instance lock). List tray items with `gdbus call --session --dest org.kde.StatusNotifierWatcher --object-path /StatusNotifierWatcher --method org.freedesktop.DBus.Properties.Get org.kde.StatusNotifierWatcher RegisteredStatusNotifierItems`. Stop it with `kill <its $! pid>` and wait a few seconds. Never `pkill -f` / `pgrep -f` with the command line: it matches your own shell and kills it.
- **`--ozone-platform=headless` does not work:** every capture is a blank 1×1 PNG, with or without `offscreen`/`--disable-gpu`. The driver needs a real display. On a machine without one you'd need xvfb, which hasn't been tried with this driver.
- **Electron key names differ from DOM key names.** `sendInputEvent` wants `Down`, not `ArrowDown`. The driver translates the arrow keys; other keys are passed through.
- **Keys go to the focused element.** After `type #search …`, `key n` types "n" into the search box instead of opening the form. In the search box the first `key Escape` clears the search and the second one leaves the box; only then do shortcut keys work.
- **The API uses the system Node, not Electron's,** because sqlite3 is a native module built for system Node. The driver looks for `node` on `PATH`, then falls back to the newest `~/.nvm` install.
- **The API reads `./tickets.db` and `./.env` from its working directory,** which is why the driver copies both into `WORK_DIR` and starts the API there.
- **Jira tokens "with scopes"** only work through `api.atlassian.com`, which needs `JIRA_CLOUD_ID` in `.env`. Without it, Jira returns 401 and sync fails with "Jira authentication failed".

## Troubleshooting

- **`ERROR dist/main.js missing`**: run `npm run build`.
- **`bash: node: command not found` / `npx: command not found`**: nvm isn't loaded in this shell. Run the `export PATH=…` line from Prerequisites.
- **`key n` didn't open the form, and a later `click #btn-export` toasted "Nothing to export"**: the "n" went into the focused search box, so the search became "IBANn" and matched nothing. Send `key Escape` twice before shortcut keys.
- **The driver prints nothing and exits 1** (the output is hidden by `2>/dev/null`). Without it you see `Authorization required, but no authorization protocol specified` / `Missing X server or $DISPLAY`. The shell has `DISPLAY` but no `XAUTHORITY`, which happens in stripped environments such as `env -i`. Pass `XAUTHORITY` through (here it is `/run/user/1000/.mutter-Xwaylandauth.*`).

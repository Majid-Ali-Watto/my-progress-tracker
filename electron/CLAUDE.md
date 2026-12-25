# Desktop app (Electron)

## Main process (`main/`, CommonJS)

- `index.js`: lifecycle only. Single-instance lock (a second launch shows the window), `--hidden` starts in the tray, SIGTERM/SIGINT quit cleanly.
- `install.js`: tells a checkout from the installed .deb and gives its data folder (`DATA_DIR`: `tickets.db`, `.env`, `.mcp-token`).
- `config.js`: loads `.env`; `PORT` (default 47821), `APP_ID`, paths and icons.
- `api-server.js`: probes `GET /health` on `PORT`. Reuses our API, refuses a port owned by another program, otherwise spawns `dist/main.js` (system Node, or the app's own binary when installed) and stops it on quit.
- `node-binary.js`: finds the system Node (`NODE_BINARY`, `PATH`, newest nvm). App-menu launches have no shell profile, so nvm's node is not on `PATH`. The run driver reuses it.
- `api-client.js`: `apiRequest()` for the main process (IPC proxy and tray).
- `window.js`: the one BrowserWindow (`contextIsolation`, `sandbox`, no Node in the renderer). Closing hides it; `sendCommand()` passes tray actions to the renderer. `openExternal` allows only http(s) URLs.
- `tray.js`: top-bar icon and menu: Open, Sync Jira now (`POST /jira/sync {}` plus a desktop notification), Log activity, Theme, Start at login, Quit.
- `theme.js`: `nativeTheme.themeSource` (system / light / dark), saved in `userData/settings.json`. The renderer's CSS follows it through `prefers-color-scheme`.
- `desktop-entry.js`: the `.desktop` file for the app menu and XDG autostart, and the AppArmor profile (`make apparmor`) that Ubuntu 24.04+ needs before Electron's sandbox starts outside a terminal. Launches from VS Code's terminal work without it, so test app-menu launches through `journalctl --user`. Also a CLI for `make install-desktop`.
- `mcp-token.js`: reads, creates and regenerates `.mcp-token` (the MCP bearer token, same rules as `src/mcp/mcp-token.ts`).
- `ipc.js`: the only bridge: `api:request`, `shell:open`, `csv:save`, `theme:get` / `theme:set`, `mcp:token` / `mcp:regenerate`. Main-to-renderer events: `theme:changed`, `app:command` (`reload`, `log-activity`). `preload.js` exposes all of it as `window.desktop`.

## Renderer (`renderer/`, plain ES modules, no framework, no build)

React or Vue was considered and rejected. The UI is three sections (a ticket table with a side panel, a day-grouped activity log, and an Hours report) plus four dialogs, and plain modules with a small store keep it simple with no bundler. Reconsider only if the screens grow a lot more complex.

```
index.html           markup for every view and dialog; CSP is self-only, so no inline scripts or styles
styles/main.css      @imports theme (CSS variables, light + dark) → base → layout → table → panel → activity → dialogs
js/main.js           entry: init components, initial load, tray commands
js/core/
  store.js           single state object + event bus: 'view' | 'tickets' | 'selection' | 'statuses' | 'filters' |
                     'activities' | 'activityCategories' | 'showHours' | 'hours'
  api.js             ticketsApi / jiraApi / activitiesApi / daysOffApi / appApi / desktop: the only code that touches window.desktop
  dom.js, format.js  helpers ($, el, fillSelect) and display formatting (label, statusTone, dates)
js/services/         data loading (tickets.js, activities.js) and CSV export
js/components/       one module per UI area; each exports init*() and its open*() actions
                     adf.js: Jira's formatted description as DOM nodes (never HTML; only http(s) links are clickable)
                     view-nav.js shows elements whose data-view matches state.view (Tickets / Activity tabs)
                     date-range.js: the shared date filter control (presets, "Last N", custom from–to)
                     ai-tools.js: "AI tools" dialog (MCP URL, access token with Regenerate, setup configs that include the token) and a 4 s poll of GET /changes that reloads data after MCP writes
                     days-off.js: Leaves & holidays dialog on the Hours tab (add a day or range, list, remove)
                     hours-report.js: daily target × working days vs Jira worklogs + meetings (activity category `meeting`) + other activity, per day
js/keyboard.js       global shortcuts, per section (state.view); Ctrl+1 / 2 / 3 switch sections
```

Data flow: components call services or the API, then update the **store** (`setTickets`, `patchTicket`, selection helpers). They re-render by subscribing to store events. Don't keep ticket data in component modules, and don't call another component's render.

Sections: wrap a section's toolbar, content and status-bar text in elements with `data-view="<name>"`, add a `data-view-tab` button, and add the name to `VIEWS` in `store.js`.

When adding UI: put markup in `index.html` and styles in the matching `styles/*.css`, using theme variables rather than raw colours so dark mode works. Add a component module with `initX()` and call it from `main.js`.

## Checking changes

`renderer.test.mjs` (part of `npm test`) covers pure modules only. Drive the UI with the run skill (`/run-my-progress-tracker`): its driver loads this renderer and preload in a hidden window against a DB copy on port 47829, and takes screenshots. It mirrors the IPC handlers in `main/ipc.js`, so add new channels there too. After editing, grep that every `$('#id')` used in `js/` exists in `index.html`.

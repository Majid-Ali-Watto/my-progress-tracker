# My Progress Tracker

Personal progress tracker. A NestJS + SQLite API (`src/`) behind an Electron desktop app (`electron/`). It has two sections: **Tickets** (added by hand or imported from Jira Cloud) and **Activity** (a log of non-ticket work such as meetings, reviews and learning, with time spent).

## Commands

`node`/`npm` come from nvm and are often missing from non-login shells. Load them first:

```bash
export PATH="$(ls -d $HOME/.nvm/versions/node/*/bin | sort | tail -1):$PATH"
```

| Task | Command |
|---|---|
| Build API (`dist/`) | `npm run build` |
| Unit tests | `npm test` |
| Lint / format API | `npm run lint` · `npm run format` |
| Typecheck | `node_modules/.bin/tsc --noEmit -p tsconfig.json` |
| Run / screenshot the app | use the `/run-my-progress-tracker` skill (`.claude/skills/run-my-progress-tracker/`) |
| Installation file (`build/*.deb`) | `make deb` |
| Add to the app menu | `make install-desktop` (`make uninstall-desktop` removes it and autostart) |

## Layout

```
src/                       NestJS API (see src/CLAUDE.md)
  main.ts                  bootstrap, loads .env, global ValidationPipe
  ticket/                  Ticket entity, CRUD, filters, statuses
  jira/                    Jira Cloud sync (config, HTTP client, mapping)
  activity/                non-ticket activity log (entity, CRUD, categories, Meet import)
  day-off/                 leaves and holidays
  mcp/                     MCP server at /mcp for AI tools (wraps the services above)
electron/                  desktop app (see electron/CLAUDE.md)
  main/                    main process: API process, window, IPC
  preload.js               window.desktop bridge
  renderer/                UI: index.html, styles/, js/ (plain ES modules)
.claude/skills/run-my-progress-tracker/   driver to launch and drive the app headlessly
```

## Rules

- **Don't touch the user's running app.** It usually runs (often hidden in the tray) on port 47821 against the real `tickets.db`, with settings in `~/.config/my-progress-tracker`. Test through the run skill's driver (port 47829, DB copy). Never kill that process or run `npm run app` / `electron .` to test: the single-instance lock would just pop up the user's window. To test the main process, see the run skill's Gotchas.
- **`tickets.db` is real user data.** Copy it before experiments; don't write to it from scripts.
- **`.env` holds a live Jira token.** Never print it, commit it or send it anywhere except Jira.
- **`.mcp-token` is the bearer secret for `/mcp`.** Never print, log, commit or paste it into docs; the app shows it only in the AI tools dialog.
- **The renderer has no framework or bundler on purpose.** Keep plain ES modules unless the UI outgrows them (see electron/CLAUDE.md).
- **The API runs on the system Node** in a checkout; the installed app (`/opt/my-progress-tracker`) runs it with its own binary (`ELECTRON_RUN_AS_NODE`).
- **Data folder:** the repo root in a checkout, `~/.local/share/my-progress-tracker` in the installed app (`electron/main/install.js`). The rules above cover both.
- **Restart after changes:** the API needs `npm run build` and an app restart. Renderer changes only need an app reload or restart.

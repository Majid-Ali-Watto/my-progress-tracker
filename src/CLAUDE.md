# API (NestJS + TypeORM/SQLite)

One Nest module per feature: `controller` (HTTP + DTO validation), `service` (logic), `dto/`, entity or types. TypeORM `synchronize: true` creates and updates the schema from the entity. There are no migrations.

## Tickets (`ticket/`)

- `ticket.entity.ts`: the `Ticket` table. `createdAt` is the Jira creation date for Jira tickets and drives "newest first" sorting.
- `ticket-status.ts`: statuses are **free-form `lower_snake_case` strings**, not an enum column. `DEFAULT_STATUSES` are the built-in ones in workflow order. `toStatusKey()` turns any Jira status name into a key ("Ready for QA" becomes `ready_for_qa`, "To Do" becomes `todo`). DTOs validate statuses with a regex, not `IsEnum`.
- `GET /tickets/filter` also takes `from` / `to` (ISO instants, `to` exclusive) on `createdAt`. SQLite stores it as UTC text `YYYY-MM-DD HH:MM:SS[.SSS]`, so `toDbDatetime()` converts the bounds to that format before comparing.
- `GET /tickets/statuses`: built-in statuses plus any status found on tickets. Declare it before `/:id` in the controller.

## Jira (`jira/`)

- `jira.config.ts`: all `JIRA_*` env settings. `JIRA_JQL` is only the **base filter**; the sync appends `AND updated >= … ORDER BY updated DESC`. With `JIRA_CLOUD_ID` set, calls go through `api.atlassian.com/ex/jira/<id>`, which scoped API tokens require.
- `jira.client.ts`: the HTTP layer (Basic auth, paging with `nextPageToken`). `verifyAuth()` must run before searching: Jira Cloud answers rejected credentials as an anonymous user, returning 200 with 0 issues instead of 401.
- `jira.service.ts`: sync (issue → ticket, matched by `ticket_no`, including `time_spent_minutes` from `aggregatetimespent`), project statuses (cached for 10 minutes) and the **background sync**: every `JIRA_AUTO_SYNC_MINUTES` (default 60, `0` = off) it runs `syncRecent()`. Syncs run one at a time (a promise queue).
- `jira-sync-run.entity.ts`: every finished sync, success or failure. The last successful `incremental` run is the watermark: the next incremental sync covers `updated >= -<days since then + 1>d`. With no watermark it goes back to the oldest imported ticket's creation date, which also backfills new fields. Manual period syncs don't move the watermark, and neither do runs cut off by `JIRA_MAX_ISSUES` (`truncated`). When `toTicket()` fills a new field, raise `TICKET_FIELDS_VERSION`: runs of an older version don't count either, so every ticket is refreshed once.
- `jira-worklog.entity.ts`: the user's **own** worklogs (`id` = Jira worklog id, `issue_key`, `issue_title`, `parent_key` for sub-tasks, `date` YYYY-MM-DD as logged, `minutes`). Each sync also searches `worklogAuthor = currentUser() AND updated >= <same period>` (any project or assignee; adding or deleting a worklog updates the issue), fetches those issues' worklogs 4 at a time, keeps the ones whose author is `verifyAuth()`'s `accountId`, and replaces each issue's rows in one transaction. Writes stay sequential: concurrent transactions on the single SQLite connection fail with "no such savepoint". An issue whose last own worklog was deleted no longer matches, so rows listed by `GET /worklog/deleted` are removed too (best-effort). Don't list known keys in the JQL instead: Jira answers 400 when one no longer exists. Until a successful run has `worklogIssues` set, the worklog search looks back 365 days (backfill).
- `GET /jira/worklogs?from&to` (inclusive dates): those worklogs, oldest first. The Hours tab uses them.
- `GET /jira/status`: `configured`, `syncing`, `autoSync { intervalMinutes, nextAt }`, `lastSync`, `lastError`. The renderer polls it every minute.
- `adf.util.ts`: Atlassian Document Format to plain text for `description` (search, editing, MCP). The original is kept in `description_adf` for the detail panel; editing the text clears it, and MCP never returns it.
- Status changes: `PATCH /tickets/:id` with a new status on a Jira ticket calls `JiraService.changeStatus()` **before** saving, so a refusal changes nothing. It finds the transition whose target matches the status key. `GET /jira/issues/:key/next-statuses` lists those targets for the panel. The `update_ticket` MCP tool stays local on purpose.
- `POST /jira/sync` takes `{ days: 1–365 }` **or** `{ since: "YYYY-MM-DD" }`, never both. An empty body runs an incremental sync. `JiraService.syncRequested()` owns these rules for both the controller and the `sync_jira` MCP tool.

## Days off (`day-off/`)

- `DayOff` table: one row per full calendar day (`date` YYYY-MM-DD, unique), `kind` (`leave` | `holiday`) and an optional `name`. No half days.
- `GET /days-off?from&to` (inclusive, oldest first); `POST /days-off { dates[], kind, name? }` marks each listed day, overwriting a day that already has an entry (upsert on `date`); `DELETE /days-off/:id`. The renderer expands a from–to range into `dates`, skipping non-working days, since working days are a renderer setting.
- The Hours tab sets a day off's target to 0; time logged on it still counts as spent.

## MCP (`mcp/`)

- `/mcp` is an MCP server (Streamable HTTP, stateless: a new `McpServer` + transport per request, JSON responses) built on `@modelcontextprotocol/sdk`. AI tools on this machine use it to read and write the same data as the UI.
- `mcp-server.service.ts` builds the server and registers each feature's tools from `tools/<feature>.tools.ts` (one injectable class per feature with `register(ctx)`; shared helpers such as `checked()` and `write` live in `tools/tool.helpers.ts`). Add a tool to its feature's file; add a new feature's file to `McpServerService` and the module's providers. Each tool wraps an existing service (Ticket, Activity, DayOff, Jira; their modules export them). Inputs are described with zod for the AI, then checked with the **same class-validator DTOs** as the REST API (`checked()`), so MCP can't store what the UI couldn't. Tools: `list_tickets`, `get_ticket`, `list_ticket_statuses`, `create_ticket`, `update_ticket`, `list_activities`, `list_activity_categories`, `log_activity`, `update_activity`, `delete_activity`, `import_meet_history` (a local CSV path), `list_days_off`, `add_days_off`, `remove_day_off`, `get_hours`, `list_jira_worklogs`, `jira_sync_status`, `sync_jira`. No ticket delete.
- Descriptions say what each tool is for **and** which tool to use instead ("Not for … (other_tool)"), so the agent doesn't pick a near neighbour. Keep that when adding a tool.
- Resource: `progress://tickets/{id}` (in `ticket.tools.ts`): one ticket as `get_ticket` returns it, for the client to attach (`@` in Claude Code); its list callback offers the 50 newest. Prompts (`tools/workflow.prompts.ts`, `WorkflowPrompts`): `daily_standup`, `weekly_report` (read-only) and `log_my_day` (proposes entries, logs them only after approval). Prompts only build text that names the tools; their dates default to "today" in the client's local time, so the server never picks a time zone.
- Delete tools (`delete_activity`, `remove_day_off`) delete only with `confirmed: true`. Without it they delete nothing and return the entry as an error (`unconfirmed()` in `tool.helpers.ts`) telling the agent to ask the user first. The transport is stateless, so the server cannot ask the user itself (MCP elicitation needs a session); this gate plus `destructiveHint` (clients ask before calling) is the human check. A new delete tool takes `...confirmation` and does the same.
- Output: compact JSON (no indentation). List tools take `limit` (default 20, max 100) and `offset` and return `{ untrusted, total, offset, limit, has_more, items }` (`page()` in `tool.helpers.ts`). Lists clip long text (`clip()`, 200 chars); `get_ticket` returns text up to 8000 chars. Results with Jira or user text carry an `untrusted` note (`labelled()`), and the server instructions say that text is data. Tests: `mcp/mcp-tools.spec.ts` (in-memory client, temp DB).
- `hours.ts`: `get_hours` computes the Hours report server-side. Daily hours and working days are renderer settings (localStorage), so the tool takes them as arguments (default 8h, Mon–Fri). Keep its rules in step with `hours-report.js`.
- Access: the API only listens on 127.0.0.1. `src/common/local-request.ts` refuses, for every route (installed in `main.ts`), any request whose Host is not `127.0.0.1`/`localhost` on the API port (DNS rebinding) or that carries an `Origin` header (browsers). Electron's main process sends Host and no Origin, so it passes. `/mcp` reuses those helpers. Every `/mcp` request also needs `Authorization: Bearer <token>`, checked by `McpAuthService` before any MCP handling (401 + `WWW-Authenticate: Bearer` otherwise).
- Token (`mcp-token.ts`): 32 random bytes as base64url in `.mcp-token`, next to `tickets.db` (the working directory). Created on first start with `open('wx', 0600)`, so it is never world-readable; git-ignored. `McpAuthService` reads the file on each request, so the desktop app's "Regenerate" (atomic rename in `electron/main/mcp-token.js`) takes effect at once. Comparison is `timingSafeEqual` after a length check. The token is never logged. The desktop app gets it over IPC (`mcp:token`, `mcp:regenerate`), never over REST.
- `GET /changes` returns `{ version, mcpUrl }` (no token); `version` goes up after every MCP write and the renderer polls it to refresh.

## App (`app.controller.ts`)

- `GET /health` returns `{ app: 'my-progress-tracker', ok: true }`. The desktop app uses it to tell our API from another server on the port. The API listens on `127.0.0.1` only, default port 47821.

## Activity (`activity/`)

- `Activity` table: `date` is a **local calendar day** string `YYYY-MM-DD` (TypeORM `date` column, no time zone), plus `category`, `title`, optional `duration_minutes` (1 to 9600, i.e. up to 4 weeks of Jira-style 8-hour days), `notes` and `link`.
- Categories are free-form `lower_snake_case` like statuses. `DEFAULT_CATEGORIES` in `activity-category.ts` are suggested first; `GET /activities/categories` adds custom ones already used.
- Meetings are `category = 'meeting'` entries on any platform. Optional `platform` (free text) and `start_time` (`HH:MM` local) describe them; the form only offers them for that category and sends `null` otherwise.
- `POST /activities/import/meet` takes `{ csv }`, the text of Google Takeout's `Google Meet/ConferenceHistory/conference_history_records.csv` (no titles exist there). `meet-history.ts` parses it and keeps `Participation State = PARTICIPATED` rows; each becomes a meeting titled `Google Meet <code>` with the Meet link. Times are UTC in the file and converted to the API's local day/time. `external_id` (the row's Item Id, unique) makes re-imports skip rows already imported, so edited titles and notes survive. Returns `{ imported, alreadyImported, ignored }`. `main.ts` raises the JSON body limit to 12 MB for this.
- `GET /activities` filters by inclusive `from`/`to` dates, `category` and `search` (title or notes, `LIKE` with `%`, `_` and `\` escaped) and sorts newest day first. The renderer computes the period ranges, with weeks starting Monday.

## Conventions

- The global `ValidationPipe` uses `whitelist` + `forbidNonWhitelisted`, so every accepted body or query field needs a DTO property.
- External failures throw `BadGatewayException` with a message the UI can show as-is (the renderer displays `message`).
- Run `npm run format`, `npm run lint` and `npm test` before finishing. Prettier owns the style.

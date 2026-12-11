# API (NestJS + TypeORM/SQLite)

One Nest module per feature: `controller` (HTTP + DTO validation), `service` (logic), `dto/`, entity or types. TypeORM `synchronize: true` creates and updates the schema from the entity. There are no migrations.

## Tickets (`ticket/`)

- `ticket.entity.ts`: the `Ticket` table. `createdAt` is the Jira creation date for Jira tickets and drives "newest first" sorting.
- `ticket-status.ts`: statuses are **free-form `lower_snake_case` strings**, not an enum column. `DEFAULT_STATUSES` are the built-in ones in workflow order. `toStatusKey()` turns any Jira status name into a key ("Ready for QA" becomes `ready_for_qa`, "To Do" becomes `todo`). DTOs validate statuses with a regex, not `IsEnum`.
- `GET /tickets/statuses`: built-in statuses plus any status found on tickets. Declare it before `/:id` in the controller.

## Jira (`jira/`)

- `jira.config.ts`: all `JIRA_*` env settings. `JIRA_JQL` is only the **base filter**; the sync appends `AND updated >= … ORDER BY updated DESC`. With `JIRA_CLOUD_ID` set, calls go through `api.atlassian.com/ex/jira/<id>`, which scoped API tokens require.
- `jira.client.ts`: the HTTP layer (Basic auth, paging with `nextPageToken`). `verifyAuth()` must run before searching: Jira Cloud answers rejected credentials as an anonymous user, returning 200 with 0 issues instead of 401.
- `jira.service.ts`: sync (issue → ticket, matched by `ticket_no`, including `time_spent_minutes` from `aggregatetimespent`), project statuses (cached for 10 minutes) and the **background sync**: every `JIRA_AUTO_SYNC_MINUTES` (default 60, `0` = off) it runs `syncRecent()`. Syncs run one at a time (a promise queue).
- `jira-sync-run.entity.ts`: every finished sync, success or failure. The last successful `incremental` run is the watermark: the next incremental sync covers `updated >= -<days since then + 1>d`. With no watermark it goes back to the oldest imported ticket's creation date, which also backfills new fields. Manual period syncs don't move the watermark.
- `GET /jira/status`: `configured`, `syncing`, `autoSync { intervalMinutes, nextAt }`, `lastSync`, `lastError`. The renderer polls it every minute.
- `adf.util.ts`: Atlassian Document Format to plain text for descriptions.
- `POST /jira/sync` takes `{ days: 1–365 }` **or** `{ since: "YYYY-MM-DD" }`, never both. An empty body runs an incremental sync.

## App (`app.controller.ts`)

- `GET /health` returns `{ app: 'my-progress-tracker', ok: true }`. The desktop app uses it to tell our API from another server on the port. The API listens on `127.0.0.1` only, default port 47821.

## Activity (`activity/`)

- `Activity` table: `date` is a **local calendar day** string `YYYY-MM-DD` (TypeORM `date` column, no time zone), plus `category`, `title`, optional `duration_minutes` (1 to 9600, i.e. up to 4 weeks of Jira-style 8-hour days), `notes` and `link`.
- Categories are free-form `lower_snake_case` like statuses. `DEFAULT_CATEGORIES` in `activity-category.ts` are suggested first; `GET /activities/categories` adds custom ones already used.
- `GET /activities` filters by inclusive `from`/`to` dates, `category` and `search` (title or notes, `LIKE` with `%`, `_` and `\` escaped) and sorts newest day first. The renderer computes the period ranges, with weeks starting Monday.

## Conventions

- The global `ValidationPipe` uses `whitelist` + `forbidNonWhitelisted`, so every accepted body or query field needs a DTO property.
- External failures throw `BadGatewayException` with a message the UI can show as-is (the renderer displays `message`).
- Run `npm run format`, `npm run lint` and `npm test` before finishing. Prettier owns the style.

import {
  BadRequestException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  FindOptionsWhere,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThanOrEqual,
  Not,
  Repository,
} from 'typeorm';
import { Ticket, TicketSource, TicketType } from '../ticket/ticket.entity';
import { TicketStatus, toStatusKey } from '../ticket/ticket-status';
import { adfToText } from './adf.util';
import { SyncJiraDto } from './dto/sync-jira.dto';
import { JiraClient } from './jira.client';
import {
  DEFAULT_SYNC_DAYS,
  isConfigured,
  JiraConfig,
  readJiraConfig,
} from './jira.config';
import { JiraSyncRun, SyncTrigger } from './jira-sync-run.entity';
import { JiraWorklog } from './jira-worklog.entity';
import { JiraIssue, JiraSyncResult } from './jira.types';

const STATUS_CACHE_MS = 10 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const MAX_DAYS = 365;
/** Raise it when toTicket() fills a new ticket field: the next incremental sync then refreshes every ticket once. */
const TICKET_FIELDS_VERSION = 1;
/** Delay before the first background sync, so startup stays fast. */
const FIRST_AUTO_SYNC_MS = 15_000;
/** Parallel worklog requests per sync. */
const WORKLOG_CONCURRENCY = 4;

@Injectable()
export class JiraService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(JiraService.name);
  private statusCache?: { at: number; keys: string[] };
  /** Syncs run one at a time; each waits for the previous one. */
  private queue: Promise<unknown> = Promise.resolve();
  private running = 0;
  private timer?: NodeJS.Timeout;
  private nextAutoSyncAt?: Date;

  constructor(
    @InjectRepository(Ticket)
    private readonly repo: Repository<Ticket>,
    @InjectRepository(JiraSyncRun)
    private readonly runs: Repository<JiraSyncRun>,
    @InjectRepository(JiraWorklog)
    private readonly worklogs: Repository<JiraWorklog>,
    private readonly jira: JiraClient,
  ) {}

  // ---------- Background sync ----------

  async onApplicationBootstrap() {
    const cfg = readJiraConfig();
    if (!isConfigured(cfg) || !cfg.autoSyncMinutes) return;
    const last = await this.lastIncremental();
    const due = last
      ? last.startedAt.getTime() + cfg.autoSyncMinutes * 60_000 - Date.now()
      : 0;
    this.scheduleAutoSync(Math.max(FIRST_AUTO_SYNC_MS, due));
    this.logger.log(`Auto-sync every ${cfg.autoSyncMinutes} min`);
  }

  onApplicationShutdown() {
    clearTimeout(this.timer);
  }

  private scheduleAutoSync(delayMs: number) {
    clearTimeout(this.timer);
    this.nextAutoSyncAt = new Date(Date.now() + delayMs);
    this.timer = setTimeout(() => {
      this.syncRecent('auto')
        .catch(() => undefined) // recorded as a failed run
        .finally(() =>
          this.scheduleAutoSync(readJiraConfig().autoSyncMinutes * 60_000),
        );
    }, delayMs);
    this.timer.unref();
  }

  // ---------- Status ----------

  async status() {
    const cfg = readJiraConfig();
    const configured = isConfigured(cfg);
    const [lastOk, latest] = await Promise.all([
      this.runs.findOne({ where: { error: IsNull() }, order: { id: 'DESC' } }),
      this.runs.findOne({ where: {}, order: { id: 'DESC' } }),
    ]);
    return {
      configured,
      baseUrl: cfg.baseUrl,
      syncing: this.running > 0,
      autoSync: {
        intervalMinutes: configured ? cfg.autoSyncMinutes : 0,
        nextAt: configured && cfg.autoSyncMinutes ? this.nextAutoSyncAt : null,
      },
      lastSync: lastOk && {
        at: lastOk.finishedAt,
        trigger: lastOk.trigger,
        fetched: lastOk.fetched,
        created: lastOk.created,
        updated: lastOk.updated,
        truncated: lastOk.truncated,
      },
      lastError: latest?.error
        ? { at: latest.finishedAt, message: latest.error }
        : null,
    };
  }

  /**
   * Statuses of the Jira projects the synced tickets belong to (e.g. PROJ-12 -> PROJ).
   * Best-effort and cached: returns [] if Jira is unavailable.
   */
  async statuses(): Promise<string[]> {
    if (!isConfigured(readJiraConfig())) return [];
    if (
      this.statusCache &&
      Date.now() - this.statusCache.at < STATUS_CACHE_MS
    ) {
      return this.statusCache.keys;
    }

    const keys = new Set<string>();
    await Promise.all(
      (await this.syncedProjectKeys()).map(async (project) => {
        try {
          for (const name of await this.jira.projectStatusNames(project)) {
            const key = toStatusKey(name);
            if (key) keys.add(key);
          }
        } catch (err) {
          this.logger.warn(
            `Cannot load statuses of ${project}: ${(err as Error).message}`,
          );
        }
      }),
    );

    const sorted = [...keys].sort();
    if (sorted.length) this.statusCache = { at: Date.now(), keys: sorted };
    return sorted;
  }

  // ---------- Workflow ----------

  /** Where Jira lets the user move an issue now, as status keys. */
  async nextStatuses(key: string): Promise<string[]> {
    this.requireConfig();
    const { transitions = [] } = await this.jira.workflowState(key);
    return [
      ...new Set(transitions.map((t) => toStatusKey(t.to?.name ?? ''))),
    ].filter(Boolean);
  }

  /** Changes an issue's status in Jira, through the transition that leads there. */
  async changeStatus(key: string, status: string): Promise<void> {
    this.requireConfig();
    const { fields, transitions = [] } = await this.jira.workflowState(key);
    const current = fields.status?.name ?? '';
    if (toStatusKey(current) === status) return; // only our copy was behind
    const step = transitions.find(
      (t) => toStatusKey(t.to?.name ?? '') === status,
    );
    if (!step) {
      const names = [...new Set(transitions.map((t) => t.to?.name))].join(', ');
      throw new BadRequestException(
        `Jira doesn't let you move ${key} from "${current}" to that status. ` +
          (names ? `From here it can go to: ${names}.` : 'It allows no moves.'),
      );
    }
    await this.jira.transition(key, step.id);
    this.logger.log(`${key}: ${current} -> ${step.to?.name}`);
  }

  private requireConfig(): JiraConfig {
    const cfg = readJiraConfig();
    if (!isConfigured(cfg)) {
      throw new BadRequestException(
        'Jira is not configured. Set JIRA_BASE_URL, JIRA_EMAIL and JIRA_API_TOKEN in .env and restart.',
      );
    }
    return cfg;
  }

  // ---------- Sync ----------

  /**
   * Syncs everything updated since the last incremental sync (one day of overlap
   * absorbs time-zone differences). The first one refreshes every imported ticket.
   */
  async syncRecent(trigger: SyncTrigger): Promise<JiraSyncResult> {
    const last = await this.lastIncremental();
    let period: number | string;
    if (last) {
      const days = Math.ceil((Date.now() - last.startedAt.getTime()) / DAY_MS);
      period = Math.min(MAX_DAYS, days + 1);
    } else {
      period = (await this.oldestJiraTicketDate()) ?? DEFAULT_SYNC_DAYS;
    }
    return this.sync(period, trigger, true);
  }

  /**
   * A sync someone asked for (POST /jira/sync, the sync_jira MCP tool): `days` back or
   * `since` a date, never both. With neither, everything changed since the last sync.
   */
  syncRequested({ days, since }: SyncJiraDto): Promise<JiraSyncResult> {
    if (days !== undefined && since !== undefined) {
      throw new BadRequestException('Send either days or since, not both');
    }
    if (since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
      throw new BadRequestException('since must be a date like 2026-11-01');
    }
    const period = since ?? days;
    return period === undefined ? this.syncRecent('manual') : this.sync(period);
  }

  /** period: number of days back, or a YYYY-MM-DD date to sync from. */
  sync(
    period: number | string = DEFAULT_SYNC_DAYS,
    trigger: SyncTrigger = 'manual',
    incremental = false,
  ): Promise<JiraSyncResult> {
    const cfg = this.requireConfig();
    const jqlPeriod = typeof period === 'number' ? `-${period}d` : period;
    const run = this.queue.then(() =>
      this.recordRun({ trigger, incremental, period: jqlPeriod }, () =>
        this.importIssues(cfg, jqlPeriod),
      ),
    );
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async recordRun(
    run: Pick<JiraSyncRun, 'trigger' | 'incremental' | 'period'>,
    work: () => Promise<JiraSyncResult>,
  ): Promise<JiraSyncResult> {
    const startedAt = new Date();
    this.running++;
    try {
      const result = await work();
      await this.runs.save(
        this.runs.create({
          ...run,
          ...result,
          fieldsVersion: TICKET_FIELDS_VERSION,
          startedAt,
          finishedAt: new Date(),
        }),
      );
      this.logger.log(`Jira sync (${run.trigger}): ${JSON.stringify(result)}`);
      return result;
    } catch (err) {
      const error = (err as Error).message;
      await this.runs.save(
        this.runs.create({ ...run, startedAt, finishedAt: new Date(), error }),
      );
      this.logger.warn(`Jira sync (${run.trigger}) failed: ${error}`);
      throw err;
    } finally {
      this.running--;
    }
  }

  /** The user's own worklogs between two days (inclusive), oldest first. */
  listWorklogs(from?: string, to?: string) {
    const where: FindOptionsWhere<JiraWorklog> = {};
    if (from && to) where.date = Between(from, to);
    else if (from) where.date = MoreThanOrEqual(from);
    else if (to) where.date = LessThanOrEqual(to);
    return this.worklogs.find({ where, order: { date: 'ASC', id: 'ASC' } });
  }

  private async importIssues(
    cfg: JiraConfig,
    jqlPeriod: string,
  ): Promise<JiraSyncResult> {
    const me = await this.jira.verifyAuth();
    const from = jqlPeriod.startsWith('-') ? jqlPeriod : `"${jqlPeriod}"`;
    const { issues, more } = await this.jira.searchIssues(
      `(${cfg.filter}) AND updated >= ${from} ORDER BY updated DESC`,
      [
        'summary',
        'description',
        'status',
        'reporter',
        'created',
        'timespent',
        'aggregatetimespent',
        cfg.sprintField,
      ],
    );

    const result: JiraSyncResult = {
      fetched: issues.length,
      created: 0,
      updated: 0,
    };
    for (const issue of issues) {
      const data = toTicket(issue, cfg);
      const existing = await this.repo.findOneBy({ ticket_no: issue.key });
      if (existing) {
        await this.repo.update(existing.id, data);
        result.updated++;
      } else {
        await this.repo.save(this.repo.create(data));
        result.created++;
      }
    }

    const worklogs = await this.importWorklogs(me.accountId, from);
    result.worklogIssues = worklogs.issues;
    if (more || worklogs.more) {
      result.truncated = true;
      this.logger.warn(
        `More than ${cfg.maxIssues} issues matched; raise JIRA_MAX_ISSUES to import them all`,
      );
    }
    this.statusCache = undefined; // new projects may have been imported
    return result;
  }

  /**
   * Refreshes the user's worklogs on every issue they logged time on that changed in the
   * period (adding or deleting a worklog updates the issue), on any project or assignee.
   * An issue whose last worklog of the user was deleted no longer matches: forgetDeleted().
   * The first run after worklogs were introduced looks back a full year.
   */
  private async importWorklogs(accountId: string, from: string) {
    const synced = await this.runs.exists({
      where: { worklogIssues: Not(IsNull()), error: IsNull() },
    });
    const since = synced ? from : `-${MAX_DAYS}d`;
    const { issues, more } = await this.jira.searchIssues(
      `worklogAuthor = currentUser() AND updated >= ${since} ORDER BY updated DESC`,
      ['summary', 'parent'],
    );

    // Fetch in parallel; write one issue at a time (SQLite has one connection, so
    // concurrent transactions would collide on savepoints).
    const fetched = new Map<string, JiraWorklog[]>();
    const queue = [...issues];
    const worker = async () => {
      for (let issue = queue.shift(); issue; issue = queue.shift()) {
        const title = issue.fields.summary ?? issue.key;
        const parent = (issue.fields.parent as { key?: string } | undefined)
          ?.key;
        const mine = (await this.jira.issueWorklogs(issue.key)).filter(
          (w) => w.author?.accountId === accountId && w.timeSpentSeconds > 0,
        );
        fetched.set(
          issue.key,
          mine.map((w) => ({
            id: String(w.id),
            issue_key: issue.key,
            issue_title: title,
            parent_key: parent ?? null,
            // The author's local day, as Jira shows it
            date: w.started.slice(0, 10),
            minutes: Math.round(w.timeSpentSeconds / 60),
          })),
        );
      }
    };
    await Promise.all(Array.from({ length: WORKLOG_CONCURRENCY }, worker));

    await this.worklogs.manager.transaction(async (tx) => {
      for (const [key, rows] of fetched) {
        await tx.delete(JiraWorklog, { issue_key: key });
        if (rows.length) await tx.insert(JiraWorklog, rows);
      }
    });
    if (synced) await this.forgetDeleted(from);
    return { issues: issues.length, more };
  }

  /** Drops stored worklogs that were deleted in Jira. A token that may not read the list only costs this step. */
  private async forgetDeleted(from: string) {
    const since = from.startsWith('-')
      ? Date.now() - parseInt(from.slice(1), 10) * DAY_MS
      : Date.parse(from.replaceAll('"', ''));
    try {
      const ids = await this.jira.deletedWorklogIds(since);
      for (let i = 0; i < ids.length; i += 500)
        await this.worklogs.delete({ id: In(ids.slice(i, i + 500)) });
    } catch (err) {
      this.logger.warn(
        `Cannot check for deleted worklogs: ${(err as Error).message}`,
      );
    }
  }

  private lastIncremental() {
    return this.runs.findOne({
      where: {
        incremental: true,
        error: IsNull(),
        fieldsVersion: TICKET_FIELDS_VERSION,
        truncated: false, // what it left out still has to come in
      },
      order: { id: 'DESC' },
    });
  }

  /** YYYY-MM-DD of the oldest imported Jira ticket, or null if there are none. */
  private async oldestJiraTicketDate(): Promise<string | null> {
    const oldest = await this.repo.findOne({
      where: { source: TicketSource.JIRA },
      order: { createdAt: 'ASC' },
    });
    return oldest ? oldest.createdAt.toISOString().slice(0, 10) : null;
  }

  private async syncedProjectKeys(): Promise<string[]> {
    const rows = await this.repo
      .createQueryBuilder('t')
      .select('DISTINCT t.ticket_no', 'ticket_no')
      .where('t.source = :source', { source: TicketSource.JIRA })
      .getRawMany<{ ticket_no: string | null }>();
    const keys = rows
      .map((r) => /^([A-Z][A-Z0-9_]*)-\d+$/.exec(r.ticket_no ?? '')?.[1])
      .filter((k): k is string => Boolean(k));
    return [...new Set(keys)];
  }
}

/** Map a Jira issue onto the ticket fields a sync owns. */
function toTicket(issue: JiraIssue, cfg: JiraConfig): Partial<Ticket> {
  const sprint = issue.fields[cfg.sprintField];
  const inSprint = Array.isArray(sprint) ? sprint.length > 0 : Boolean(sprint);
  return {
    ticket_no: issue.key,
    title: issue.fields.summary ?? issue.key,
    link: `${cfg.baseUrl}/browse/${issue.key}`,
    description: adfToText(issue.fields.description).trim(),
    description_adf: (issue.fields.description as object | null) ?? null,
    reporter: issue.fields.reporter?.displayName ?? null,
    // Keep Jira's own status, e.g. "Ready for QA" -> ready_for_qa
    status: toStatusKey(issue.fields.status?.name ?? '') || TicketStatus.TODO,
    type: inSprint ? TicketType.SPRINT : TicketType.OPERATION,
    time_spent_minutes: toMinutes(
      issue.fields.aggregatetimespent ?? issue.fields.timespent,
    ),
    source: TicketSource.JIRA,
    // Jira's creation date, so tickets sort new -> old.
    ...(issue.fields.created
      ? { createdAt: new Date(issue.fields.created) }
      : {}),
  };
}

/** Jira time tracking is in seconds; null when nothing is logged. */
function toMinutes(seconds: unknown): number | null {
  return typeof seconds === 'number' && seconds > 0
    ? Math.round(seconds / 60)
    : null;
}

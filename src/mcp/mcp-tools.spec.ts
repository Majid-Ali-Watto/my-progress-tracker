/* Tool output is parsed JSON whose shape each test asserts, so member access on it is intended. */
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Repository } from 'typeorm';
import { Activity } from '../activity/activity.entity';
import { ActivityService } from '../activity/activity.service';
import { DayOff } from '../day-off/day-off.entity';
import { DayOffService } from '../day-off/day-off.service';
import { JiraSyncRun } from '../jira/jira-sync-run.entity';
import { JiraWorklog } from '../jira/jira-worklog.entity';
import { Ticket, TicketSource } from '../ticket/ticket.entity';
import { TicketService } from '../ticket/ticket.service';
import { MCP_TOKEN_FILE } from './mcp-auth.service';
import { McpModule } from './mcp.module';
import { McpServerService } from './mcp-server.service';
import {
  FULL_TEXT_MAX,
  LIST_TEXT_MAX,
  UNTRUSTED_NOTE,
} from './tools/tool.helpers';

type ToolResult = {
  isError?: boolean;
  content: { type: 'text'; text: string }[];
};

describe('MCP tools (temp database)', () => {
  let dir: string;
  let app: INestApplication;
  let client: Client;
  let tickets: TicketService;
  let activities: ActivityService;
  let daysOff: DayOffService;
  const onChange = jest.fn();

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'mcp-tools-'));
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: join(dir, 'test.db'),
          entities: [Ticket, Activity, JiraSyncRun, JiraWorklog, DayOff],
          synchronize: true,
        }),
        McpModule,
      ],
    })
      .overrideProvider(MCP_TOKEN_FILE)
      .useValue(join(dir, '.mcp-token'))
      .compile();
    app = moduleRef.createNestApplication();
    // Not init(): that would start Jira's background sync and create the token file.

    tickets = moduleRef.get(TicketService);
    activities = moduleRef.get(ActivityService);
    daysOff = moduleRef.get(DayOffService);

    const server = moduleRef.get(McpServerService).createServer(onChange);
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'test', version: '1.0.0' });
    await server.connect(serverSide);
    await client.connect(clientSide);
  });

  afterAll(async () => {
    await client.close();
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** Calls a tool and returns the raw text plus the parsed JSON. */
  async function call(name: string, args: Record<string, unknown> = {}) {
    const res = (await client.callTool({
      name,
      arguments: args,
    })) as ToolResult;
    const text = res.content[0].text;
    const isError = Boolean(res.isError);
    // Errors come back as plain text; successful results are JSON.
    return { isError, text, data: isError ? null : JSON.parse(text) };
  }

  it('lists paged tickets: default 20, has_more, offset and total', async () => {
    for (let i = 0; i < 45; i++) {
      await tickets.create({
        title: `Ticket ${i}`,
        type: 'operation' as Ticket['type'],
        status: 'todo',
        source: TicketSource.MANUAL,
        description: 'x'.repeat(1000),
      } as Partial<Ticket> as never);
    }
    const first = await call('list_tickets');
    expect(first.data.total).toBe(45);
    expect(first.data.items).toHaveLength(20);
    expect(first.data.has_more).toBe(true);
    expect(first.data.offset).toBe(0);
    expect(first.data.limit).toBe(20);

    const last = await call('list_tickets', { limit: 100, offset: 40 });
    expect(last.data.items).toHaveLength(5);
    expect(last.data.has_more).toBe(false);
  });

  it('refuses a limit above 100 or a negative offset', async () => {
    expect((await call('list_tickets', { limit: 500 })).isError).toBe(true);
    expect((await call('list_tickets', { offset: -1 })).isError).toBe(true);
  });

  it('clips long text in lists and returns compact JSON', async () => {
    const first = await call('list_tickets', { limit: 1 });
    const description = first.data.items[0].description as string;
    expect(description.length).toBeLessThan(1000);
    expect(description.startsWith('x'.repeat(LIST_TEXT_MAX))).toBe(true);
    expect(description).toContain('[+800 chars]');
    expect(first.text).not.toContain('\n');
  });

  it('labels results that carry Jira or user text as untrusted data', async () => {
    const list = await call('list_tickets', { limit: 1 });
    expect(list.data.untrusted).toBe(UNTRUSTED_NOTE);
    const created = await call('create_ticket', {
      title: 'Created',
      type: 'operation',
      status: 'todo',
    });
    expect(created.data.untrusted).toBe(UNTRUSTED_NOTE);
  });

  it('get_ticket returns the full text up to the cap, then clips', async () => {
    const big = await tickets.create({
      title: 'Big',
      type: 'operation' as Ticket['type'],
      status: 'todo',
      source: TicketSource.JIRA,
      description: 'y'.repeat(FULL_TEXT_MAX + 500),
      description_adf: { type: 'doc' },
    } as never);
    const one = await call('get_ticket', { id: big.id });
    expect(
      (one.data.description as string).startsWith('y'.repeat(FULL_TEXT_MAX)),
    ).toBe(true);
    expect(one.data.description).toContain('[+500 chars]');
    expect(one.data).not.toHaveProperty('description_adf');
    expect(one.data.untrusted).toBe(UNTRUSTED_NOTE);

    const missing = await call('get_ticket', { id: 999_999 });
    expect(missing.isError).toBe(true);
  });

  it('marks tools that overwrite data as destructive', async () => {
    const { tools } = await client.listTools();
    const hint = (name: string) =>
      tools.find((t) => t.name === name)?.annotations?.destructiveHint;
    // Jira sync overwrites update_ticket's changes; add_days_off replaces a day's kind and name.
    expect(hint('update_ticket')).toBe(true);
    expect(hint('add_days_off')).toBe(true);
    expect(hint('create_ticket')).toBe(false);
  });

  it('notifies the app of a write even when it fails part-way', async () => {
    const realCreate = tickets.create.bind(tickets) as typeof tickets.create;
    jest.spyOn(tickets, 'create').mockImplementationOnce(async (dto) => {
      await realCreate(dto); // the row is saved...
      throw new Error('boom'); // ...then the tool fails
    });
    onChange.mockClear();
    const res = await call('create_ticket', {
      title: 'Half written',
      type: 'operation',
      status: 'todo',
    });
    expect(res.isError).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });

  it('pages and clips activities', async () => {
    for (let i = 0; i < 25; i++) {
      await activities.create({
        date: '2026-12-01',
        category: 'learning',
        title: `Session ${i}`,
        duration_minutes: 30,
        notes: 'n'.repeat(500),
      } as never);
    }
    const page1 = await call('list_activities', { category: 'learning' });
    expect(page1.data.total).toBe(25);
    expect(page1.data.items).toHaveLength(20);
    expect(page1.data.items[0].notes).toContain('[+300 chars]');
    expect(page1.data.untrusted).toBe(UNTRUSTED_NOTE);

    const page2 = await call('list_activities', {
      category: 'learning',
      offset: 20,
    });
    expect(page2.data.items).toHaveLength(5);
    expect(page2.data.has_more).toBe(false);
  });

  it('pages Jira worklogs and clips their titles', async () => {
    const repo = app.get<Repository<JiraWorklog>>(
      getRepositoryToken(JiraWorklog),
    );
    await repo.insert(
      Array.from({ length: 3 }, (_, i) => ({
        id: `w${i}`,
        issue_key: 'PROJ-1',
        issue_title: 't'.repeat(400),
        parent_key: null,
        date: '2026-12-02',
        minutes: 60,
      })),
    );
    const res = await call('list_jira_worklogs', { limit: 2 });
    expect(res.data.total).toBe(3);
    expect(res.data.items).toHaveLength(2);
    expect(res.data.items[0].issue_title).toContain('[+200 chars]');
    expect(res.data.untrusted).toBe(UNTRUSTED_NOTE);
  });

  it('pages leaves and holidays', async () => {
    await daysOff.create({
      dates: ['2026-11-02', '2026-11-03', '2026-11-04'],
      kind: 'leave',
      name: 'Trip',
    });
    const res = await call('list_days_off', { limit: 2 });
    expect(res.data.total).toBe(3);
    expect(res.data.items).toHaveLength(2);
    expect(res.data.has_more).toBe(true);
    expect(res.data.untrusted).toBe(UNTRUSTED_NOTE);
  });

  it('add_days_off reports the entries it overwrote', async () => {
    await daysOff.create({
      dates: ['2026-10-10'],
      kind: 'leave',
      name: 'Old entry',
    });
    const res = await call('add_days_off', {
      dates: ['2026-10-10', '2026-10-12'],
      kind: 'holiday',
      name: 'New',
    });
    expect(res.data.marked).toBe(2);
    expect(res.data.replaced).toEqual([
      { date: '2026-10-10', kind: 'leave', name: 'Old entry' },
    ]);
    const after = await daysOff.list({ from: '2026-10-10', to: '2026-10-10' });
    expect(after[0].kind).toBe('holiday');
  });

  it('get_hours pages days and keeps totals for the whole range', async () => {
    const res = await call('get_hours', {
      from: '2026-12-07',
      to: '2026-12-13',
      limit: 3,
    });
    expect(res.data.totals.working_days).toBe(5);
    expect(res.data.days.total).toBe(7);
    expect(res.data.days.items).toHaveLength(3);
    expect(res.data.days.has_more).toBe(true);
    expect(res.data.untrusted).toBe(UNTRUSTED_NOTE);
  });

  it('log_activity returns a compact, labelled entry', async () => {
    const res = await call('log_activity', {
      date: '2026-12-03',
      category: 'meeting',
      title: 'Standup',
      duration_minutes: 15,
    });
    expect(res.data.title).toBe('Standup');
    expect(res.data.untrusted).toBe(UNTRUSTED_NOTE);
    expect(res.text).not.toContain('\n');
  });

  it('delete_activity deletes only with confirmed: true', async () => {
    const entry = await activities.create({
      date: '2026-12-04',
      category: 'meeting',
      title: 'Retro',
    } as never);
    for (const args of [{ id: entry.id }, { id: entry.id, confirmed: false }]) {
      const res = await call('delete_activity', args);
      expect(res.isError).toBe(true);
      expect(res.text).toContain('Not deleted');
      expect(res.text).toContain('Retro');
      expect(await activities.findOne(entry.id)).not.toBeNull();
    }
    const done = await call('delete_activity', {
      id: entry.id,
      confirmed: true,
    });
    expect(done.data).toEqual({ deleted: entry.id });
    expect(await activities.findOne(entry.id)).toBeNull();
    expect((await call('delete_activity', { id: entry.id })).text).toContain(
      'not found',
    );
  });

  it('ticket resources: listed newest first, read like get_ticket', async () => {
    const ticket = await tickets.create({
      title: 'Resource ticket',
      ticket_no: 'RES-1',
      type: 'operation' as Ticket['type'],
      status: 'todo',
      source: TicketSource.MANUAL,
      description: 'Full text',
    } as Partial<Ticket> as never);
    const uri = `progress://tickets/${ticket.id}`;

    const { resources } = await client.listResources();
    expect(resources[0]).toMatchObject({ uri, name: 'RES-1 Resource ticket' });
    expect(resources.length).toBeLessThanOrEqual(50);
    const templates = await client.listResourceTemplates();
    expect(templates.resourceTemplates.map((t) => t.uriTemplate)).toEqual([
      'progress://tickets/{id}',
    ]);

    const read = await client.readResource({ uri });
    const data = JSON.parse((read.contents[0] as { text: string }).text);
    expect(data).toMatchObject({ id: ticket.id, description: 'Full text' });
    expect(data.untrusted).toBe(UNTRUSTED_NOTE);

    await expect(
      client.readResource({ uri: 'progress://tickets/999999' }),
    ).rejects.toThrow('not found');
    await expect(
      client.readResource({ uri: 'progress://tickets/abc' }),
    ).rejects.toThrow('not found');
  });

  it('prompts: standup and report only read, log_my_day waits for approval', async () => {
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual([
      'daily_standup',
      'log_my_day',
      'weekly_report',
    ]);
    const text = async (name: string, args: Record<string, string> = {}) => {
      const r = await client.getPrompt({ name, arguments: args });
      return (r.messages[0].content as { text: string }).text;
    };

    const standup = await text('daily_standup', { date: '2026-12-21' });
    expect(standup).toContain('2026-12-21');
    expect(standup).toContain("don't create, change or delete");
    expect(await text('weekly_report')).toContain('this Monday');
    const log = await text('log_my_day', { notes: 'Standup 15 min' });
    expect(log).toContain('Standup 15 min');
    expect(log).toContain('Wait for my approval, then call log_activity');

    await expect(
      client.getPrompt({
        name: 'daily_standup',
        arguments: { date: 'monday' },
      }),
    ).rejects.toThrow();
    await expect(
      client.getPrompt({ name: 'log_my_day', arguments: {} }),
    ).rejects.toThrow();
  });

  it('remove_day_off deletes only with confirmed: true', async () => {
    const [day] = await daysOff.create({
      dates: ['2026-11-20'],
      kind: 'leave',
      name: 'Trip',
    });
    const asked = await call('remove_day_off', { id: day.id });
    expect(asked.isError).toBe(true);
    expect(asked.text).toContain('Trip');
    expect(await daysOff.findOne(day.id)).not.toBeNull();
    const done = await call('remove_day_off', { id: day.id, confirmed: true });
    expect(done.data).toEqual({ deleted: day.id });
    expect(await daysOff.findOne(day.id)).toBeNull();
  });
});

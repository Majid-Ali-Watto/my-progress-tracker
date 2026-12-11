import { JiraClient } from './jira.client';
import { JiraSyncRun } from './jira-sync-run.entity';
import { JiraService } from './jira.service';
import { Ticket } from '../ticket/ticket.entity';
import { Repository } from 'typeorm';

const DAY = 24 * 60 * 60_000;

function setup({
  lastIncremental = null as Partial<JiraSyncRun> | null,
  oldestTicket = null as Partial<Ticket> | null,
} = {}) {
  const saved: Partial<Ticket>[] = [];
  const tickets = {
    findOne: jest.fn().mockResolvedValue(oldestTicket),
    findOneBy: jest.fn().mockResolvedValue(null),
    create: jest.fn((d: Partial<Ticket>) => d),
    save: jest.fn((d: Partial<Ticket>) => saved.push(d)),
    update: jest.fn(),
  };
  const runs = {
    findOne: jest.fn().mockResolvedValue(lastIncremental),
    create: jest.fn((d: Partial<JiraSyncRun>) => d),
    save: jest.fn(),
  };
  const client = {
    verifyAuth: jest.fn(),
    searchIssues: jest.fn().mockResolvedValue([
      {
        key: 'PROJ-1',
        fields: { summary: 'A', timespent: 3600, aggregatetimespent: 5400 },
      },
      { key: 'PROJ-2', fields: { summary: 'B', timespent: null } },
    ]),
  };
  const service = new JiraService(
    tickets as unknown as Repository<Ticket>,
    runs as unknown as Repository<JiraSyncRun>,
    client as unknown as JiraClient,
  );
  return { service, client, runs, saved };
}

describe('JiraService', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = {
      ...env,
      JIRA_BASE_URL: 'https://x.atlassian.net',
      JIRA_EMAIL: 'me@example.com',
      JIRA_API_TOKEN: 'token',
      JIRA_JQL: 'assignee = currentUser()',
    };
  });
  afterAll(() => (process.env = env));

  it('maps Jira time tracking (sub-tasks included) to minutes', async () => {
    const { service, saved } = setup();
    await service.sync(7);
    expect(saved.map((t) => [t.ticket_no, t.time_spent_minutes])).toEqual([
      ['PROJ-1', 90],
      ['PROJ-2', null],
    ]);
  });

  it('first incremental sync refreshes every imported ticket', async () => {
    const { service, client, runs } = setup({
      oldestTicket: { createdAt: new Date('2025-06-03T10:00:00Z') },
    });
    await service.syncRecent('auto');
    expect(client.searchIssues).toHaveBeenCalledWith(
      expect.stringContaining('updated >= "2025-06-03"'),
      expect.anything(),
    );
    expect(runs.save).toHaveBeenCalledWith(
      expect.objectContaining({ incremental: true, trigger: 'auto' }),
    );
  });

  it('next incremental syncs start a day before the last one', async () => {
    const { service, client } = setup({
      lastIncremental: { startedAt: new Date(Date.now() - 2.5 * DAY) },
    });
    await service.syncRecent('manual');
    expect(client.searchIssues).toHaveBeenCalledWith(
      expect.stringContaining('updated >= -4d'),
      expect.anything(),
    );
  });

  it('records failed runs and rethrows', async () => {
    const { service, client, runs } = setup();
    client.verifyAuth.mockRejectedValue(new Error('401'));
    await expect(service.sync(7)).rejects.toThrow('401');
    expect(runs.save).toHaveBeenCalledWith(
      expect.objectContaining({ error: '401' }),
    );
  });
});

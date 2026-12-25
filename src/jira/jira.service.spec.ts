import { JiraClient } from './jira.client';
import { JiraSyncRun } from './jira-sync-run.entity';
import { JiraWorklog } from './jira-worklog.entity';
import { JiraService } from './jira.service';
import { Ticket } from '../ticket/ticket.entity';
import { In, IsNull, Repository } from 'typeorm';

const DAY = 24 * 60 * 60_000;
const ADF = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }],
};

function setup({
  lastIncremental = null as Partial<JiraSyncRun> | null,
  oldestTicket = null as Partial<Ticket> | null,
  worklogsSynced = true,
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
    exists: jest.fn().mockResolvedValue(worklogsSynced),
    create: jest.fn((d: Partial<JiraSyncRun>) => d),
    save: jest.fn(),
  };
  const tx = { delete: jest.fn(), insert: jest.fn() };
  const worklogs = {
    delete: jest.fn(),
    manager: {
      transaction: jest.fn((work: (t: typeof tx) => unknown) => work(tx)),
    },
  };
  const client = {
    verifyAuth: jest.fn().mockResolvedValue({ accountId: 'me' }),
    issueWorklogs: jest.fn().mockResolvedValue([
      {
        id: 1,
        author: { accountId: 'me' },
        started: '2026-12-02T23:30:00.000+0300',
        timeSpentSeconds: 5400,
      },
      {
        id: 2,
        author: { accountId: 'someone' },
        started: '2026-12-02T09:00:00.000+0300',
        timeSpentSeconds: 3600,
      },
    ]),
    searchIssues: jest.fn().mockResolvedValue({
      issues: [
        {
          key: 'PROJ-1',
          fields: {
            summary: 'A',
            timespent: 3600,
            aggregatetimespent: 5400,
            reporter: { displayName: 'Sara N' },
            description: ADF,
          },
        },
        { key: 'PROJ-2', fields: { summary: 'B', timespent: null } },
      ],
      more: false,
    }),
    deletedWorklogIds: jest.fn().mockResolvedValue([]),
    workflowState: jest.fn().mockResolvedValue({
      fields: { status: { name: 'To Do' } },
      transitions: [
        { id: '11', to: { name: 'In Progress' } },
        { id: '21', to: { name: 'Ready for QA' } },
      ],
    }),
    transition: jest.fn(),
  };
  const service = new JiraService(
    tickets as unknown as Repository<Ticket>,
    runs as unknown as Repository<JiraSyncRun>,
    worklogs as unknown as Repository<JiraWorklog>,
    client as unknown as JiraClient,
  );
  return { service, client, runs, saved, tx, worklogs };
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

  it('keeps the reporter and the description both as text and as Jira formatted it', async () => {
    const { service, client, saved } = setup();
    await service.sync(7);
    expect(client.searchIssues).toHaveBeenCalledWith(
      expect.anything(),
      expect.arrayContaining(['reporter']),
    );
    expect(saved[0]).toMatchObject({
      reporter: 'Sara N',
      description: 'Hello',
      description_adf: ADF,
    });
    expect(saved[1]).toMatchObject({ reporter: null, description_adf: null });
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

  it("replaces each issue's worklogs with the user's own, by the day they were logged", async () => {
    const { service, client, tx } = setup();
    const result = await service.sync(7);
    expect(client.searchIssues).toHaveBeenLastCalledWith(
      expect.stringContaining(
        'worklogAuthor = currentUser() AND updated >= -7d',
      ),
      ['summary', 'parent'],
    );
    expect(result.worklogIssues).toBe(2);
    expect(tx.delete).toHaveBeenCalledWith(JiraWorklog, {
      issue_key: 'PROJ-1',
    });
    expect(tx.insert).toHaveBeenCalledWith(JiraWorklog, [
      {
        id: '1',
        issue_key: 'PROJ-1',
        issue_title: 'A',
        parent_key: null,
        date: '2026-12-02',
        minutes: 90,
      },
    ]);
  });

  it('drops worklogs deleted in Jira, and only warns if it may not ask', async () => {
    const { service, client, worklogs } = setup();
    client.deletedWorklogIds.mockResolvedValueOnce(['8', '9']);
    await service.sync(7);
    const [[since]] = client.deletedWorklogIds.mock.calls as number[][];
    expect(Math.abs(Date.now() - 7 * DAY - since)).toBeLessThan(5000);
    expect(worklogs.delete).toHaveBeenCalledWith({ id: In(['8', '9']) });

    client.deletedWorklogIds.mockRejectedValueOnce(new Error('403'));
    await expect(service.sync(7)).resolves.toMatchObject({ fetched: 2 });
  });

  it('imports what fits under the cap, and does not count that run as complete', async () => {
    const { service, client, runs, saved } = setup();
    client.searchIssues.mockResolvedValueOnce({
      issues: [{ key: 'PROJ-1', fields: {} }],
      more: true,
    });
    await expect(service.syncRecent('auto')).resolves.toMatchObject({
      truncated: true,
    });
    expect(saved).toHaveLength(1);
    expect(runs.save).toHaveBeenCalledWith(
      expect.objectContaining({ truncated: true, fieldsVersion: 1 }),
    );
    // The next sync starts from the last complete run by code that fills the same fields.
    expect(runs.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          incremental: true,
          error: IsNull(),
          truncated: false,
          fieldsVersion: 1,
        },
      }),
    );
  });

  describe('status changes', () => {
    it('offers the statuses Jira allows next', async () => {
      const { service } = setup();
      expect(await service.nextStatuses('PROJ-1')).toEqual([
        'in_progress',
        'ready_for_qa',
      ]);
    });

    it('takes the transition that leads to the status', async () => {
      const { service, client } = setup();
      await service.changeStatus('PROJ-1', 'ready_for_qa');
      expect(client.transition).toHaveBeenCalledWith('PROJ-1', '21');
    });

    it('does nothing when Jira is already there', async () => {
      const { service, client } = setup();
      await service.changeStatus('PROJ-1', 'todo');
      expect(client.transition).not.toHaveBeenCalled();
    });

    it('names the allowed statuses when the workflow has no such step', async () => {
      const { service, client } = setup();
      await expect(service.changeStatus('PROJ-1', 'done')).rejects.toThrow(
        'From here it can go to: In Progress, Ready for QA.',
      );
      expect(client.transition).not.toHaveBeenCalled();
    });
  });

  it('the first worklog sync looks back a year', async () => {
    const { service, client } = setup({ worklogsSynced: false });
    await service.sync(7);
    expect(client.searchIssues).toHaveBeenLastCalledWith(
      expect.stringContaining('updated >= -365d'),
      ['summary', 'parent'],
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

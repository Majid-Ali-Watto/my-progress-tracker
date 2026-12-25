import { BadGatewayException } from '@nestjs/common';
import { JIRA_REQUEST_TIMEOUT_MS, JiraClient } from './jira.client';

describe('JiraClient.searchIssues cap', () => {
  const env = process.env;
  const page = (keys: string[], isLast: boolean) => ({
    ok: true,
    status: 200,
    json: () =>
      Promise.resolve({
        issues: keys.map((key) => ({ key, fields: {} })),
        nextPageToken: isLast ? undefined : 'next',
        isLast,
      }),
  });
  beforeEach(() => {
    process.env = {
      ...env,
      JIRA_BASE_URL: 'https://x.atlassian.net',
      JIRA_EMAIL: 'me@example.com',
      JIRA_API_TOKEN: 'token',
      JIRA_MAX_ISSUES: '2',
    };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    process.env = env;
  });
  afterAll(() => (process.env = env));

  it.each([
    ['more', false],
    ['nothing more', true],
  ])('stops at the cap and says there is %s', async (_, isLast) => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(page(['A-1', 'A-2'], isLast) as Response);
    const found = await new JiraClient().searchIssues('x', []);
    expect(found.issues.map((i) => i.key)).toEqual(['A-1', 'A-2']);
    expect(found.more).toBe(!isLast);
  });

  it('follows the pages of deleted worklogs', async () => {
    const fetch = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          values: [{ worklogId: 1 }],
          until: 200,
          lastPage: false,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          values: [{ worklogId: 2 }],
          until: 300,
          lastPage: true,
        }),
      );
    expect(await new JiraClient().deletedWorklogIds(100)).toEqual(['1', '2']);
    expect(
      fetch.mock.calls.map(([url]) => (url as string).split('?')[1]),
    ).toEqual(['since=100', 'since=200']);
  });

  it("shows Jira's own words when it refuses a transition", async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json(
        {
          errorMessages: [],
          errors: { resolution: 'Resolution is required.' },
        },
        { status: 400 },
      ),
    );
    await expect(new JiraClient().transition('A-1', '5')).rejects.toThrow(
      'Jira responded 400: Resolution is required.',
    );
  });
});

describe('JiraClient timeout', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = {
      ...env,
      JIRA_BASE_URL: 'https://x.atlassian.net',
      JIRA_EMAIL: 'me@example.com',
      JIRA_API_TOKEN: 'token',
    };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    process.env = env;
  });
  afterAll(() => (process.env = env));

  it('aborts a Jira call that never answers, so the sync queue cannot hang', async () => {
    const controller = new AbortController();
    const timeout = jest
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(controller.signal);
    jest.spyOn(globalThis, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new Error('The operation was aborted due to timeout')),
          );
        }),
    );

    const pending = new JiraClient().verifyAuth();
    expect(timeout).toHaveBeenCalledWith(JIRA_REQUEST_TIMEOUT_MS);
    controller.abort();

    await expect(pending).rejects.toThrow(BadGatewayException);
    await expect(pending).rejects.toThrow(
      'Cannot reach Jira: The operation was aborted due to timeout',
    );
  });
});

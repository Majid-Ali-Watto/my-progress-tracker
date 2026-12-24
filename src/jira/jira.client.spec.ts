import { BadGatewayException } from '@nestjs/common';
import { JIRA_REQUEST_TIMEOUT_MS, JiraClient } from './jira.client';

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

import { BadGatewayException, Injectable } from '@nestjs/common';
import { JiraConfig, readJiraConfig } from './jira.config';
import {
  JiraDeletedWorklogs,
  JiraIssue,
  JiraProjectStatuses,
  JiraSearchResponse,
  JiraWorkflowState,
  JiraWorklogPage,
} from './jira.types';

/** A Jira call that hangs would block the sync queue (and the auto-sync timer) for good. */
export const JIRA_REQUEST_TIMEOUT_MS = 30_000;

/** Thin HTTP client for the Jira Cloud REST API v3. */
@Injectable()
export class JiraClient {
  private get config(): JiraConfig {
    return readJiraConfig();
  }

  /**
   * Jira Cloud treats rejected Basic-auth credentials as anonymous and still
   * answers searches with 200 + no issues, so check the login explicitly.
   */
  async verifyAuth(): Promise<{ accountId: string }> {
    const res = await this.request('/rest/api/3/myself');
    if (res.status === 401 || res.status === 403) {
      throw new BadGatewayException(
        `Jira authentication failed (${res.status}) for ${this.config.email}. Check JIRA_EMAIL and JIRA_API_TOKEN in .env and restart.`,
      );
    }
    await this.ensureOk(res);
    return (await res.json()) as { accountId: string };
  }

  /** Every worklog on an issue (all authors), following startAt paging. */
  async issueWorklogs(key: string): Promise<JiraWorklogPage['worklogs']> {
    const worklogs: JiraWorklogPage['worklogs'] = [];
    let page: JiraWorklogPage;
    do {
      const res = await this.request(
        `/rest/api/3/issue/${encodeURIComponent(key)}/worklog?startAt=${worklogs.length}&maxResults=5000`,
      );
      await this.ensureOk(res);
      page = (await res.json()) as JiraWorklogPage;
      worklogs.push(...page.worklogs);
    } while (page.worklogs.length && worklogs.length < page.total);
    return worklogs;
  }

  /** Issues matching the JQL, up to JIRA_MAX_ISSUES, following nextPageToken; `more`: others matched too. */
  async searchIssues(
    jql: string,
    fields: string[],
  ): Promise<{ issues: JiraIssue[]; more: boolean }> {
    const { maxIssues } = this.config;
    const issues: JiraIssue[] = [];
    let nextPageToken: string | undefined;

    do {
      const res = await this.request('/rest/api/3/search/jql', {
        method: 'POST',
        body: JSON.stringify({
          jql,
          maxResults: Math.min(100, maxIssues - issues.length),
          fields,
          nextPageToken,
        }),
      });
      await this.ensureOk(res);
      const page = (await res.json()) as JiraSearchResponse;
      issues.push(...page.issues);
      nextPageToken = page.isLast ? undefined : page.nextPageToken;
    } while (nextPageToken && issues.length < maxIssues);

    return { issues, more: Boolean(nextPageToken) };
  }

  /** Ids of every worklog deleted since then (epoch milliseconds), whoever's it was. */
  async deletedWorklogIds(since: number): Promise<string[]> {
    const ids: string[] = [];
    let page: JiraDeletedWorklogs;
    do {
      const res = await this.request(
        `/rest/api/3/worklog/deleted?since=${since}`,
      );
      await this.ensureOk(res);
      page = (await res.json()) as JiraDeletedWorklogs;
      ids.push(...page.values.map((v) => String(v.worklogId)));
      if (page.until <= since) break; // no progress: never loop on one page
      since = page.until;
    } while (!page.lastPage);
    return ids;
  }

  async workflowState(key: string): Promise<JiraWorkflowState> {
    const res = await this.request(
      `/rest/api/3/issue/${encodeURIComponent(key)}?fields=status&expand=transitions`,
    );
    await this.ensureOk(res);
    return (await res.json()) as JiraWorkflowState;
  }

  /** Moves an issue along its workflow: a real change in Jira. */
  async transition(key: string, transitionId: string): Promise<void> {
    const res = await this.request(
      `/rest/api/3/issue/${encodeURIComponent(key)}/transitions`,
      {
        method: 'POST',
        body: JSON.stringify({ transition: { id: transitionId } }),
      },
    );
    await this.ensureOk(res);
  }

  /** Status names used by a project's workflows (all issue types). */
  async projectStatusNames(projectKey: string): Promise<string[]> {
    const res = await this.request(
      `/rest/api/3/project/${encodeURIComponent(projectKey)}/statuses`,
    );
    await this.ensureOk(res);
    const types = (await res.json()) as JiraProjectStatuses;
    return types.flatMap((t) => (t.statuses ?? []).map((s) => s.name ?? ''));
  }

  private request(path: string, init: RequestInit = {}): Promise<Response> {
    const { apiUrl, email, token } = this.config;
    return fetch(`${apiUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(JIRA_REQUEST_TIMEOUT_MS),
      headers: {
        Authorization: `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`,
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    }).catch((err: Error) => {
      throw new BadGatewayException(`Cannot reach Jira: ${err.message}`);
    });
  }

  private async ensureOk(res: Response): Promise<void> {
    if (res.ok) return;
    const body = await res.text();
    throw new BadGatewayException(
      `Jira responded ${res.status}: ${errorText(body).slice(0, 500)}`,
    );
  }
}

/** Jira's own words from an error body: { errorMessages: [], errors: { field: message } }. */
function errorText(body: string): string {
  try {
    const { errorMessages = [], errors = {} } = JSON.parse(body) as {
      errorMessages?: string[];
      errors?: Record<string, string>;
    };
    return [...errorMessages, ...Object.values(errors)].join(' ') || body;
  } catch {
    return body;
  }
}

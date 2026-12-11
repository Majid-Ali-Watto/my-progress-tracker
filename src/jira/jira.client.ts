import { BadGatewayException, Injectable } from '@nestjs/common';
import { JiraConfig, readJiraConfig } from './jira.config';
import {
  JiraIssue,
  JiraProjectStatuses,
  JiraSearchResponse,
} from './jira.types';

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
  async verifyAuth(): Promise<void> {
    const res = await this.request('/rest/api/3/myself');
    if (res.status === 401 || res.status === 403) {
      throw new BadGatewayException(
        `Jira authentication failed (${res.status}) for ${this.config.email}. Check JIRA_EMAIL and JIRA_API_TOKEN in .env and restart.`,
      );
    }
    await this.ensureOk(res);
  }

  /** All issues matching the JQL, up to JIRA_MAX_ISSUES, following nextPageToken. */
  async searchIssues(jql: string, fields: string[]): Promise<JiraIssue[]> {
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

    return issues;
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
      `Jira responded ${res.status}: ${body.slice(0, 500)}`,
    );
  }
}

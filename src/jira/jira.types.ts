export interface JiraIssue {
  key: string;
  fields: {
    summary?: string;
    created?: string;
    description?: unknown;
    status?: { name?: string };
    [field: string]: unknown;
  };
}

export interface JiraSearchResponse {
  issues: JiraIssue[];
  nextPageToken?: string;
  isLast?: boolean;
}

/** GET /project/{key}/statuses: one entry per issue type. */
export type JiraProjectStatuses = { statuses?: { name?: string }[] }[];

export interface JiraSyncResult {
  fetched: number;
  created: number;
  updated: number;
  /** Issues whose worklogs were refreshed. */
  worklogIssues?: number;
}

/** GET /issue/{key}/worklog */
export interface JiraWorklogPage {
  startAt: number;
  maxResults: number;
  total: number;
  worklogs: {
    id: string;
    author?: { accountId?: string };
    /** e.g. 2026-12-02T09:00:00.000+0300 */
    started: string;
    timeSpentSeconds: number;
  }[];
}

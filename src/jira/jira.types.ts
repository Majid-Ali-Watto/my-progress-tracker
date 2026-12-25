export interface JiraIssue {
  key: string;
  fields: {
    summary?: string;
    created?: string;
    description?: unknown;
    status?: { name?: string };
    reporter?: { displayName?: string } | null;
    [field: string]: unknown;
  };
}

/** An issue's status and where its workflow lets the user move it from there. */
export interface JiraWorkflowState {
  fields: { status?: { name?: string } };
  transitions?: { id: string; to?: { name?: string } }[];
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
  /** Set when more matched than JIRA_MAX_ISSUES: only the most recently updated ones were read. */
  truncated?: boolean;
}

/** GET /worklog/deleted */
export interface JiraDeletedWorklogs {
  values: { worklogId: number }[];
  until: number;
  lastPage: boolean;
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

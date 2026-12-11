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
}

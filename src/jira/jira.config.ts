/** Jira settings, read from the environment (.env) on every call so a restart is the only reload needed. */
export interface JiraConfig {
  /** Site URL, used for browse links, e.g. https://your-domain.atlassian.net */
  baseUrl: string;
  /** Where REST calls go: the site, or the api.atlassian.com gateway for scoped tokens. */
  apiUrl: string;
  email: string;
  token: string;
  /** Base JQL filter; the sync adds the time period and ordering. */
  filter: string;
  sprintField: string;
  maxIssues: number;
  /** Minutes between background syncs; 0 turns them off. */
  autoSyncMinutes: number;
}

export const DEFAULT_FILTER = 'assignee = currentUser()';
export const DEFAULT_SYNC_DAYS = 30;
export const DEFAULT_AUTO_SYNC_MINUTES = 60;

export function readJiraConfig(
  env: NodeJS.ProcessEnv = process.env,
): JiraConfig {
  const baseUrl = (env.JIRA_BASE_URL ?? '').replace(/\/+$/, '');
  const cloudId = (env.JIRA_CLOUD_ID ?? '').trim();
  return {
    baseUrl,
    // Scoped API tokens only work through the api.atlassian.com gateway.
    apiUrl: cloudId ? `https://api.atlassian.com/ex/jira/${cloudId}` : baseUrl,
    email: env.JIRA_EMAIL ?? '',
    token: env.JIRA_API_TOKEN ?? '',
    filter: env.JIRA_JQL?.trim() || DEFAULT_FILTER,
    sprintField: env.JIRA_SPRINT_FIELD || 'customfield_10020',
    maxIssues: Number(env.JIRA_MAX_ISSUES) || 200,
    autoSyncMinutes: env.JIRA_AUTO_SYNC_MINUTES?.trim()
      ? Math.max(0, Number(env.JIRA_AUTO_SYNC_MINUTES) || 0)
      : DEFAULT_AUTO_SYNC_MINUTES,
  };
}

export function isConfigured(cfg: JiraConfig): boolean {
  return Boolean(cfg.baseUrl && cfg.email && cfg.token);
}

// The only way the renderer reaches the outside world: window.desktop (electron/preload.js).

async function request(method, path, body) {
  const res = await window.desktop.request(method, path, body);
  if (!res.ok) throw new Error(res.error || `Request failed (${res.status})`);
  return res.data;
}

export const ticketsApi = {
  /** query: { search?, type?, status?, source? } */
  list(query = {}) {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
    return request('GET', qs ? `/tickets/filter?${qs}` : '/tickets');
  },
  statuses: () => request('GET', '/tickets/statuses'),
  create: (data) => request('POST', '/tickets', data),
  update: (id, data) => request('PATCH', `/tickets/${id}`, data),
  remove: (id) => request('DELETE', `/tickets/${id}`),
};

export const jiraApi = {
  status: () => request('GET', '/jira/status'),
  statuses: () => request('GET', '/jira/statuses'),
  /** body: { days }, { since: 'YYYY-MM-DD' }, or {} for everything changed since the last sync */
  sync: (body) => request('POST', '/jira/sync', body),
};

export const activitiesApi = {
  /** query: { from?, to?, category?, search? } (dates YYYY-MM-DD, inclusive) */
  list(query = {}) {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
    return request('GET', qs ? `/activities?${qs}` : '/activities');
  },
  categories: () => request('GET', '/activities/categories'),
  create: (data) => request('POST', '/activities', data),
  update: (id, data) => request('PATCH', `/activities/${id}`, data),
  remove: (id) => request('DELETE', `/activities/${id}`),
};

export const desktop = {
  openExternal: (url) => window.desktop.openExternal(url),
  /** name: file name prefix ('tickets' -> tickets-2026-12-12.csv). Returns the saved path, or null when cancelled. */
  saveCsv: (content, name) => window.desktop.saveCsv(content, name),
  /** 'system' | 'light' | 'dark' */
  getTheme: () => window.desktop.getTheme(),
  setTheme: (theme) => window.desktop.setTheme(theme),
  onThemeChange: (fn) => window.desktop.onThemeChange(fn),
  /** Tray menu actions: 'reload' | 'log-activity' */
  onCommand: (fn) => window.desktop.onCommand(fn),
};

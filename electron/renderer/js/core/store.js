// App state plus a tiny event bus. Components subscribe; nothing else holds ticket data.
//
// Events: 'view' (section switched), 'tickets' (list or sort changed), 'selection', 'statuses', 'filters',
//         'activities' (activity list changed), 'activityCategories', 'showHours', 'hours' (Hours report data).

export const TYPES = ['operation', 'sprint'];
export const SOURCES = ['manual', 'jira'];
export const BUILT_IN_STATUSES = ['todo', 'in_progress', 'code_review', 'qa', 'ready_for_prod', 'verify_on_prod', 'done'];

export const VIEWS = ['tickets', 'activities', 'hours'];
export const DEFAULT_CATEGORIES = ['meeting', 'code_review', 'learning', 'support', 'documentation', 'planning', 'interview', 'other'];

import { defaultDateFilter } from './format.js';

function savedActivityDate() {
  try {
    const saved = JSON.parse(localStorage.getItem('activityDate'));
    if (saved?.period) return { ...defaultDateFilter(), ...saved };
  } catch {
    // fall through
  }
  return defaultDateFilter(localStorage.getItem('activityPeriod') || 'week');
}

function savedHoursSettings() {
  const defaults = { dailyHours: 8, workDays: [1, 2, 3, 4, 5], date: defaultDateFilter('month') };
  try {
    const saved = JSON.parse(localStorage.getItem('hoursSettings'));
    if (saved) return { ...defaults, ...saved, date: { ...defaults.date, ...saved.date } };
  } catch {
    // fall through
  }
  return defaults;
}

const DEFAULT_SORT = { key: 'createdAt', dir: 'desc' };

function savedSort() {
  const saved = JSON.parse(localStorage.getItem('sort') || 'null');
  return !saved || saved.key === 'type' ? DEFAULT_SORT : saved; // the Type column is gone
}

export const state = {
  /** Visible section: 'tickets' | 'activities'. */
  view: VIEWS.includes(localStorage.getItem('view')) ? localStorage.getItem('view') : 'tickets',
  loaded: false,
  /** Current (filtered) tickets, kept sorted by `sort`. */
  tickets: [],
  /** Built-in statuses, then the ones found on tickets and in Jira. */
  statuses: [...BUILT_IN_STATUSES],
  /** `date` filters on the created date (see defaultDateFilter in format.js). */
  filters: { search: '', type: '', status: '', source: '', date: defaultDateFilter() },
  sort: savedSort(),
  selected: new Set(),
  /** Last clicked / keyboard-focused ticket id: Shift ranges and arrow keys start here. */
  anchorId: null,
  /** "Total in hours": time totals also show plain hours, e.g. "2d 4h (20h)". Shared by both sections. */
  showHours: (localStorage.getItem('showHours') ?? localStorage.getItem('activityShowHours')) === '1',
  /** GET /jira/status: configured, baseUrl, syncing, autoSync, lastSync, lastError */
  jira: { configured: false, baseUrl: '' },
  activity: {
    loaded: false,
    /** Activities in the current period / filters, newest day first. */
    items: [],
    /** Suggested categories, then custom ones already used. */
    categories: [...DEFAULT_CATEGORIES],
    filters: { date: savedActivityDate(), category: '', search: '' },
  },
  hours: {
    /** dailyHours: target per working day; workDays: getDay() numbers (0 = Sunday); date: the range. */
    settings: savedHoursSettings(),
    /** GET /jira/worklogs and GET /activities for the range. */
    worklogs: [],
    activities: [],
    /** GET /days-off for the range: leaves and holidays, which take the day's target to 0. */
    daysOff: [],
  },
};

// ---------- Events ----------
const listeners = new Map();

export function subscribe(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
}

export function emit(event) {
  listeners.get(event)?.forEach((handler) => handler(state));
}

// ---------- Sections ----------
export function setView(view) {
  if (!VIEWS.includes(view) || view === state.view) return;
  state.view = view;
  localStorage.setItem('view', view);
  emit('view');
}

export function setShowHours(on) {
  state.showHours = on;
  localStorage.setItem('showHours', on ? '1' : '0');
  emit('showHours');
}

// ---------- Hours ----------
export function setHoursData({ worklogs, activities, daysOff }) {
  Object.assign(state.hours, { worklogs, activities, daysOff });
  emit('hours');
}

export function saveHoursSettings() {
  localStorage.setItem('hoursSettings', JSON.stringify(state.hours.settings));
}

// ---------- Activity ----------
export function setActivities(items) {
  state.activity.items = items;
  state.activity.loaded = true;
  emit('activities');
}

export function setActivityCategories(categories) {
  const custom = [...new Set(categories)].filter((c) => !DEFAULT_CATEGORIES.includes(c)).sort();
  state.activity.categories = [...DEFAULT_CATEGORIES, ...custom];
  emit('activityCategories');
}

// ---------- Tickets & sort ----------
function compare(a, b) {
  const { key, dir } = state.sort;
  let r;
  if (key === 'createdAt') {
    r = new Date(a.createdAt) - new Date(b.createdAt) || a.id - b.id;
  } else if (key === 'time_spent_minutes') {
    r = (a.time_spent_minutes ?? -1) - (b.time_spent_minutes ?? -1) || a.id - b.id;
  } else if (key === 'status') {
    const rank = (s) => (state.statuses.includes(s) ? state.statuses.indexOf(s) : state.statuses.length);
    r = rank(a.status) - rank(b.status) || String(a.status).localeCompare(String(b.status));
  } else {
    r = String(a[key] ?? '').localeCompare(String(b[key] ?? ''), undefined, { numeric: true, sensitivity: 'base' });
  }
  return dir === 'asc' ? r : -r;
}

export function setTickets(tickets) {
  state.tickets = [...tickets].sort(compare);
  state.loaded = true;
  for (const id of [...state.selected]) if (!state.tickets.some((t) => t.id === id)) state.selected.delete(id);
  emit('tickets');
  emit('selection');
}

/** Columns that start sorted high to low: newest date, most time. */
const NEWEST_FIRST_KEYS = ['createdAt', 'time_spent_minutes'];

/** Click on a column: toggle direction, or switch column (dates and time default to high → low). */
export function toggleSort(key) {
  const { sort } = state;
  state.sort = sort.key === key
    ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' }
    : { key, dir: NEWEST_FIRST_KEYS.includes(key) ? 'desc' : 'asc' };
  localStorage.setItem('sort', JSON.stringify(state.sort));
  setTickets(state.tickets);
}

/** Apply a local change to a ticket (after the API accepted it). */
export function patchTicket(id, changes) {
  const ticket = state.tickets.find((t) => t.id === id);
  if (ticket) Object.assign(ticket, changes);
  setTickets(state.tickets);
}

export function setStatuses(extra) {
  const rest = [...new Set(extra)].filter((s) => !BUILT_IN_STATUSES.includes(s)).sort();
  state.statuses = [...BUILT_IN_STATUSES, ...rest];
  emit('statuses');
}

export const hasActiveFilters = () =>
  ['search', 'type', 'status', 'source'].some((key) => state.filters[key]) || state.filters.date.period !== 'all';

// ---------- Selection ----------
export const selectedTickets = () => state.tickets.filter((t) => state.selected.has(t.id));
const indexOf = (id) => state.tickets.findIndex((t) => t.id === id);

/** Row click semantics: plain = only this, Ctrl/Cmd = toggle, Shift = range from the anchor. */
export function clickSelect(id, { shift = false, toggle = false } = {}) {
  const { selected } = state;
  if (shift && state.anchorId !== null && indexOf(state.anchorId) >= 0) {
    const [a, b] = [indexOf(state.anchorId), indexOf(id)].sort((x, y) => x - y);
    if (!toggle) selected.clear();
    for (let i = a; i <= b; i++) selected.add(state.tickets[i].id);
  } else if (toggle) {
    selected.has(id) ? selected.delete(id) : selected.add(id);
    state.anchorId = id;
  } else {
    selected.clear();
    selected.add(id);
    state.anchorId = id;
  }
  emit('selection');
}

export function setChecked(id, on) {
  on ? state.selected.add(id) : state.selected.delete(id);
  state.anchorId = id;
  emit('selection');
}

export function selectOnly(id) {
  state.selected.clear();
  if (id != null) state.selected.add(id);
  state.anchorId = id ?? null;
  emit('selection');
}

export function selectAll(on) {
  state.selected.clear();
  if (on) state.tickets.forEach((t) => state.selected.add(t.id));
  emit('selection');
}

/** Arrow keys: move the anchor by `step`; with `extend` (Shift) keep the existing selection. */
export function moveSelection(step, extend) {
  if (!state.tickets.length) return null;
  const from = indexOf(state.anchorId);
  const next = Math.min(state.tickets.length - 1, Math.max(0, from < 0 ? 0 : from + step));
  const { id } = state.tickets[next];
  if (!extend) state.selected.clear();
  state.selected.add(id);
  state.anchorId = id;
  emit('selection');
  return id;
}

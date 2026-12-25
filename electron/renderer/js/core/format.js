// Display formatting: labels, status colours, dates.

const ACRONYMS = { qa: 'QA', qc: 'QC', uat: 'UAT', ui: 'UI', ux: 'UX', prod: 'Prod' };

/** in_progress -> "In progress", ready_for_qa -> "Ready for QA" */
export function label(value) {
  return String(value || '')
    .split('_')
    .filter(Boolean)
    .map((w, i) => ACRONYMS[w] ?? (i === 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/** plural(2, 'ticket') -> '2 tickets'; pass the plural for irregular words: plural(2, 'entry', 'entries') */
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** Colour family for any status key, including Jira's custom ones (matches .tone-* in CSS). */
export function statusTone(s = '') {
  if (/(^|_)(cancel+ed|invalid|rejected|not_a_bug|unable_to_reproduce|deferred|auto_closed)/.test(s)) return 'muted';
  if (/(done|closed|resolved|complete)/.test(s)) return 'green';
  if (/(hold|blocked|paused|reopen|re_opened|revisit|bug_fixing)/.test(s)) return 'red';
  if (/^(todo|to_do|backlog|open|new|refinement|selected_for|assigned_to_dev|in_sprint|ready_for_(pickup|grooming|development|design))/.test(s)) return 'grey';
  if (/(prod|release|uat|verify|configure)/.test(s)) return 'orange';
  if (/(qa|qc|test)/.test(s)) return 'yellow';
  if (/(review|approval|business)/.test(s)) return 'purple';
  return 'blue';
}

const dayMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const dayMonthYear = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** "Dec 2, 2026, 4:07 PM" */
export const fullDate = (value) => dateTime.format(new Date(value));

/** "Today", "Yesterday", "3 days ago", "Dec 2", "Sep 25, 2025" */
export function relativeDate(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const startOfDay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days > 1 && days < 7) return `${days} days ago`;
  return (d.getFullYear() === now.getFullYear() ? dayMonth : dayMonthYear).format(d);
}

/** "just now", "5 min ago", "3 h ago", then relativeDate */
export function timeAgo(value) {
  const mins = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return relativeDate(value).toLowerCase();
}

/** Local date as YYYY-MM-DD (toISOString would shift it to UTC). */
export function isoDate(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** "Code Review" -> "code_review" (inverse of label for typed names). */
export function toKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// ---------- Activity ----------

const CATEGORY_TONES = {
  meeting: 'blue',
  code_review: 'purple',
  learning: 'green',
  support: 'orange',
  documentation: 'yellow',
  planning: 'grey',
  interview: 'red',
  other: 'grey',
};
const CUSTOM_TONES = ['blue', 'purple', 'green', 'orange', 'yellow', 'red'];

/** Stable colour per category; custom categories get one from a hash of their name. */
export function categoryTone(category = '') {
  if (CATEGORY_TONES[category]) return CATEGORY_TONES[category];
  let hash = 0;
  for (const ch of category) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return CUSTOM_TONES[hash % CUSTOM_TONES.length];
}

// Jira's time units: a day is 8 working hours, a week 5 days.
export const MINUTES_PER = { w: 5 * 8 * 60, d: 8 * 60, h: 60, m: 1 };
/** Longest activity entry: 4 weeks (matches the API's limit). */
export const MAX_DURATION_MINUTES = 4 * MINUTES_PER.w;

const UNIT = /(\d+(?:\.\d+)?)\s*(w|wks?|weeks?|d|days?|h|hrs?|hours?|m|mins?|minutes?)(?![a-z])/g;

/**
 * Minutes from Jira-style text: "2d 4h", "1.5d", "1w", "1h 30m", "1.5h", "90m", plus "90" (minutes) and
 * "1:30". 1d = 8h, 1w = 5d. '' -> null, unreadable -> NaN.
 */
export function parseDuration(text) {
  const s = String(text || '').trim().toLowerCase();
  if (!s) return null;
  let m;
  if ((m = /^(\d+)$/.exec(s))) return Number(m[1]);
  if ((m = /^(\d+):([0-5]\d)$/.exec(s))) return Number(m[1]) * 60 + Number(m[2]);
  // "1h30" means 1h 30m
  const text2 = s.replace(/(\d\s*(?:h|hrs?|hours?))\s*(\d+)$/, '$1 $2m');
  let total = 0;
  const rest = text2.replace(UNIT, (_, n, unit) => {
    total += Number(n) * MINUTES_PER[unit[0]];
    return ' ';
  });
  return rest.replace(/[\s,]+/g, '') || text2 === rest ? NaN : Math.round(total);
}

/** Jira style: 90 -> "1h 30m", 480 -> "1d", 5340 -> "2w 1d 1h", null -> "" */
export function formatDuration(minutes) {
  if (!minutes) return '';
  let left = Math.round(minutes);
  const parts = [];
  for (const unit of ['w', 'd', 'h', 'm']) {
    const n = Math.floor(left / MINUTES_PER[unit]);
    left -= n * MINUTES_PER[unit];
    if (n) parts.push(`${n}${unit}`);
  }
  return parts.join(' ');
}

/** Plain hours: 90 -> "1.5h", 1200 -> "20h", null -> "0h" */
export function formatHours(minutes) {
  return `${Math.round(((minutes || 0) / 60) * 10) / 10}h`;
}

/** Jira-style total, plus plain hours when asked and it spans days: "2d 4h (20h)". 0 -> `empty`. */
export function formatTotal(minutes, showHours, empty = '') {
  const text = formatDuration(minutes);
  if (!text) return empty;
  return showHours && minutes >= MINUTES_PER.d ? `${text} (${formatHours(minutes)})` : text;
}

/** Sum of a time field over a list. */
export const sumMinutes = (items, key) => items.reduce((total, x) => total + (x[key] || 0), 0);

/** 'YYYY-MM-DD' -> local Date at midnight. */
export function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const weekdayDate = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const weekdayDateYear = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' });

/** Heading for a day group: { name: 'Today' | 'Yesterday' | 'Monday', date: 'Mon, Dec 8' } */
export function dayLabel(key) {
  const d = dateFromKey(key);
  const today = isoDate(new Date());
  const yesterday = isoDate(new Date(Date.now() - 86_400_000));
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return {
    name: key === today ? 'Today' : key === yesterday ? 'Yesterday' : weekdayLong.format(d),
    date: (sameYear ? weekdayDate : weekdayDateYear).format(d),
  };
}

/**
 * A date filter, shared by both sections:
 *   { period, n, unit, from, to }
 *   period: 'all' | 'today' | 'yesterday' | 'week' | 'last_week' | 'month' | 'last_month' | 'year' | '24h'
 *           | 'last' (the last `n` hours / days / weeks / months, today included)
 *           | 'custom' (`from` to `to`, YYYY-MM-DD, inclusive, either may be empty)
 */
export const defaultDateFilter = (period = 'all') => ({ period, n: '7', unit: 'days', from: '', to: '' });

const RANGE_UNITS = { hours: 'hour', days: 'day', weeks: 'week', months: 'month' };
const lastCount = (n) => Math.min(999, Math.max(1, Math.floor(Number(n)) || 1));

/** { start, end } as local Dates, end exclusive; a missing side is unbounded. Weeks start on Monday. */
export function periodBounds({ period, n, unit, from, to } = {}, now = new Date()) {
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const at = (yy, mm, dd) => new Date(yy, mm, dd);
  const monday = d - ((now.getDay() + 6) % 7);
  switch (period) {
    case 'today':
      return { start: at(y, m, d), end: at(y, m, d + 1) };
    case 'yesterday':
      return { start: at(y, m, d - 1), end: at(y, m, d) };
    case 'week':
      return { start: at(y, m, monday), end: at(y, m, monday + 7) };
    case 'last_week':
      return { start: at(y, m, monday - 7), end: at(y, m, monday) };
    case 'month':
      return { start: at(y, m, 1), end: at(y, m + 1, 1) };
    case 'last_month':
      return { start: at(y, m - 1, 1), end: at(y, m, 1) };
    case 'year':
      return { start: at(y, 0, 1), end: at(y + 1, 0, 1) };
    case '24h':
      return { start: new Date(now.getTime() - 24 * 3_600_000) };
    case 'last': {
      const count = lastCount(n);
      if (unit === 'hours') return { start: new Date(now.getTime() - count * 3_600_000) };
      // Months: the day after the same date last month, clamped to that month's length (31 Mar -> 1 Mar).
      const daysIn = (mm) => new Date(y, mm + 1, 0).getDate();
      const start = unit === 'months'
        ? at(y, m - count, Math.min(d, daysIn(m - count)) + 1)
        : at(y, m, d + 1 - count * (unit === 'weeks' ? 7 : 1));
      return { start, end: at(y, m, d + 1) };
    }
    case 'custom': {
      const end = to ? dateFromKey(to) : null;
      return { start: from ? dateFromKey(from) : null, end: end && at(end.getFullYear(), end.getMonth(), end.getDate() + 1) };
    }
    default:
      return {};
  }
}

/** Inclusive { from, to } as YYYY-MM-DD, for the activity API. All time -> {} */
export function periodRange(filter, now = new Date()) {
  const { start, end } = periodBounds(filter, now);
  return { from: start ? isoDate(start) : '', to: end ? isoDate(new Date(end.getTime() - 1)) : '' };
}

/** { from, to } as ISO instants (to exclusive), for the tickets API. All time -> {} */
export function periodInstants(filter, now = new Date()) {
  const { start, end } = periodBounds(filter, now);
  return { from: start ? start.toISOString() : '', to: end ? end.toISOString() : '' };
}

const PERIOD_NAMES = {
  all: 'All time',
  today: 'Today',
  yesterday: 'Yesterday',
  week: 'This week',
  last_week: 'Last week',
  month: 'This month',
  last_month: 'Last month',
  year: 'This year',
  '24h': 'Last 24 hours',
};

/** "This week", "Last 3 days", "Dec 1 – Dec 18", "Since Dec 1" */
export function periodLabel(filter) {
  const { period, n, unit, from, to } = filter;
  if (period === 'last') return `Last ${plural(lastCount(n), RANGE_UNITS[unit] ?? 'day')}`;
  if (period === 'custom') {
    const short = (key) => relativeDate(dateFromKey(key));
    if (from && to) return from === to ? short(from) : `${short(from)} – ${short(to)}`;
    if (from) return `Since ${short(from)}`;
    if (to) return `Until ${short(to)}`;
    return PERIOD_NAMES.all;
  }
  return PERIOD_NAMES[period] ?? PERIOD_NAMES.all;
}

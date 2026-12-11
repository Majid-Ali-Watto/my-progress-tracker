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

/** Inclusive { from, to } (YYYY-MM-DD) for a period; weeks start on Monday. 'all' -> {} */
export function periodRange(period, now = new Date()) {
  const day = (y, m, d) => isoDate(new Date(y, m, d));
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const monday = d - ((now.getDay() + 6) % 7);
  switch (period) {
    case 'today':
      return { from: day(y, m, d), to: day(y, m, d) };
    case 'week':
      return { from: day(y, m, monday), to: day(y, m, monday + 6) };
    case 'last_week':
      return { from: day(y, m, monday - 7), to: day(y, m, monday - 1) };
    case 'month':
      return { from: day(y, m, 1), to: day(y, m + 1, 0) };
    case 'last_month':
      return { from: day(y, m - 1, 1), to: day(y, m, 0) };
    default:
      return {};
  }
}

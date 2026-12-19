// Hours section: daily target and working days, a date range, then hours needed vs spent
// (Jira worklogs + activity), as summary tiles and one row per day.
import { $, $$, el, on } from '../core/dom.js';
import { dayLabel, formatHours, label, isoDate, periodBounds, periodLabel, plural } from '../core/format.js';
import { saveHoursSettings, state, subscribe } from '../core/store.js';
import { loadHours } from '../services/hours.js';
import { initDateRange } from './date-range.js';

const WEEKDAYS = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]];

const hours = (minutes) => formatHours(minutes);
const cell = (minutes) => (minutes ? hours(minutes) : '—');
const signed = (minutes) => `${minutes > 0 ? '+' : minutes < 0 ? '−' : ''}${hours(Math.abs(minutes))}`;

/** Every day of the range (oldest first) with its target and time spent. */
function computeDays() {
  const { settings, worklogs, activities, daysOff } = state.hours;
  const { start, end } = periodBounds(settings.date);
  if (!start || !end) return [];
  const daily = Math.round(Number(settings.dailyHours) * 60) || 0;
  const add = (map, key, minutes) => map.set(key, (map.get(key) || 0) + (minutes || 0));

  const tickets = new Map();
  const issues = new Map(); // date -> ["KEY 2h", …] for the tooltip
  for (const w of worklogs) {
    add(tickets, w.date, w.minutes);
    if (!issues.has(w.date)) issues.set(w.date, []);
    const key = w.parent_key ? `${w.issue_key} (${w.parent_key})` : w.issue_key;
    issues.get(w.date).push(`${key} ${hours(w.minutes)}  ${w.issue_title}`);
  }
  const meetings = new Map();
  const activity = new Map();
  for (const a of activities) add(a.category === 'meeting' ? meetings : activity, a.date, a.duration_minutes);

  const off = new Map(daysOff.map((d) => [d.date, d]));
  const today = isoDate(new Date());
  const days = [];
  for (let d = new Date(start); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const key = isoDate(d);
    const dayOff = off.get(key) || null;
    const workday = settings.workDays.includes(d.getDay());
    const working = workday && !dayOff;
    const t = tickets.get(key) || 0;
    const m = meetings.get(key) || 0;
    const a = activity.get(key) || 0;
    days.push({
      key, working, dayOff, offWorkday: workday && Boolean(dayOff), past: key <= today, isToday: key === today,
      needed: working ? daily : 0, tickets: t, meetings: m, activity: a, spent: t + m + a, issues: issues.get(key) || [],
    });
  }
  return days;
}

function tile(title, value, sub, tone = '') {
  return el('div', { className: `hours-tile${tone ? ` tone-text-${tone}` : ''}` }, [
    el('div', { className: 'hours-tile-title', textContent: title }),
    el('div', { className: 'hours-tile-value', textContent: value }),
    el('div', { className: 'hours-tile-sub', textContent: sub }),
  ]);
}

function renderSummary(days) {
  const sum = (list, key) => list.reduce((total, d) => total + d[key], 0);
  const workingDays = days.filter((d) => d.working);
  const offDays = days.filter((d) => d.offWorkday).length;
  const needed = sum(days, 'needed');
  const spent = sum(days, 'spent');
  const neededSoFar = sum(days.filter((d) => d.past), 'needed');
  const balance = spent - neededSoFar;
  const remaining = Math.max(0, needed - spent);
  // Working days still ahead, today included
  const daysLeft = workingDays.filter((d) => d.key >= isoDate(new Date())).length;
  const pct = needed ? Math.min(100, Math.round((spent / needed) * 100)) : 0;
  const daily = Number(state.hours.settings.dailyHours) || 0;

  $('#hours-summary').replaceChildren(
    tile('Needed', hours(needed), `${plural(workingDays.length, 'working day')} × ${daily}h${offDays ? ` · ${plural(offDays, 'day')} off` : ''}`),
    tile('Spent', hours(spent), `tickets ${hours(sum(days, 'tickets'))} · meetings ${hours(sum(days, 'meetings'))} · activity ${hours(sum(days, 'activity'))}`),
    tile(
      balance >= 0 ? 'Ahead' : 'Behind',
      signed(balance),
      `vs ${hours(neededSoFar)} needed by today`,
      balance >= 0 ? 'green' : 'red',
    ),
    tile(
      'Remaining',
      hours(remaining),
      remaining && daysLeft ? `≈ ${hours(remaining / daysLeft)} a day for ${plural(daysLeft, 'working day')}` : remaining ? 'no working days left' : 'target reached',
    ),
  );
  $('#hours-progress-bar').style.width = `${pct}%`;
  $('#hours-progress-bar').classList.toggle('done', needed > 0 && spent >= needed);
  $('#hours-progress-label').textContent = `${periodLabel(state.hours.settings.date)}: ${hours(spent)} of ${hours(needed)} (${pct}%)`;
  $('#hours-count').textContent = `${plural(workingDays.length, 'working day')} · ${hours(needed)} needed · ${hours(spent)} spent`;
}

function renderTable(days) {
  // Days up to today, newest first; non-working days only when time was logged.
  const rows = days.filter((d) => d.past && (d.working || d.spent || d.offWorkday)).reverse();
  $('#hours-table tbody').replaceChildren(
    ...rows.map((d) => {
      const { name, date } = dayLabel(d.key);
      const balance = d.spent - d.needed;
      return el('tr', { className: d.working ? '' : 'off-day' }, [
        el('td', {}, [
          el('span', { className: 'day-name', textContent: name }),
          el('span', { className: 'day-date', textContent: ` ${date}` }),
          ...(d.dayOff ? [el('span', { className: `badge plain day-off-tag ${d.dayOff.kind}`, textContent: d.dayOff.name || label(d.dayOff.kind), title: label(d.dayOff.kind) })] : []),
        ]),
        el('td', { className: 'num', textContent: cell(d.needed) }),
        el('td', { className: 'num', textContent: cell(d.tickets), title: d.issues.join('\n') }),
        el('td', { className: 'num', textContent: cell(d.meetings) }),
        el('td', { className: 'num', textContent: cell(d.activity) }),
        el('td', { className: 'num strong', textContent: cell(d.spent) }),
        el('td', {
          className: `num ${balance > 0 ? 'tone-text-green' : balance < 0 && !d.isToday ? 'tone-text-red' : 'muted'}`,
          textContent: d.needed || d.spent ? signed(balance) : '—',
        }),
      ]);
    }),
  );
  $('#hours-empty').hidden = rows.length > 0;
}

function render() {
  const days = computeDays();
  renderSummary(days);
  renderTable(days);
}

function renderSettings() {
  const { dailyHours, workDays } = state.hours.settings;
  $('#hours-daily').value = dailyHours;
  $$('#hours-workdays input').forEach((box) => (box.checked = workDays.includes(Number(box.value))));
}

function onSettingsChange(reload) {
  saveHoursSettings();
  if (reload) loadHours();
  else render();
}

export function initHoursReport() {
  $('#hours-workdays').replaceChildren(
    ...WEEKDAYS.map(([name, day]) =>
      el('label', { className: 'day-toggle' }, [el('input', { type: 'checkbox', value: String(day) }), el('span', { textContent: name })]),
    ),
  );
  renderSettings();

  on('#hours-daily', 'input', (e) => {
    const value = Number(e.target.value);
    if (!(value > 0 && value <= 24)) return;
    state.hours.settings.dailyHours = value;
    onSettingsChange(false);
  });
  $$('#hours-workdays input').forEach((box) =>
    box.addEventListener('change', () => {
      state.hours.settings.workDays = $$('#hours-workdays input:checked').map((b) => Number(b.value));
      onSettingsChange(false);
    }),
  );
  initDateRange($('#hours-period-range'), () => state.hours.settings.date, () => onSettingsChange(true));

  subscribe('hours', render);
  // Fresh numbers whenever the section is opened (activity or a Jira sync may have changed them).
  subscribe('view', () => state.view === 'hours' && loadHours());
  render();
}

// CSV export of tickets or activity, saved through the desktop save dialog.
import { desktop } from '../core/api.js';
import { formatDuration, label, plural } from '../core/format.js';
import { selectedTickets, state } from '../core/store.js';
import { toast } from '../components/toast.js';

/** A text a spreadsheet would run as a formula (Jira titles come from other people) gets a ' in front. */
export const escapeCell = (value) => {
  const s = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** columns: [header, (row) => value][] */
function toCsv(columns, rows) {
  return [
    columns.map(([header]) => header).join(','),
    ...rows.map((row) => columns.map(([, value]) => escapeCell(value(row))).join(',')),
  ].join('\n');
}

async function save(columns, rows, name, [one, many]) {
  if (!rows.length) return toast('Nothing to export');
  const file = await desktop.saveCsv(toCsv(columns, rows), name);
  if (file) toast(`Exported ${plural(rows.length, one, many)} to ${file}`, 'success');
}

const TICKET_COLUMNS = [
  ['Ticket_No', (t) => t.ticket_no],
  ['Title', (t) => t.title],
  ['Type', (t) => t.type],
  ['Status', (t) => label(t.status)],
  ['Source', (t) => t.source],
  ['Reporter', (t) => t.reporter],
  ['Time_Spent_Minutes', (t) => t.time_spent_minutes ?? ''],
  ['Time_Spent', (t) => formatDuration(t.time_spent_minutes)],
  ['Created', (t) => t.createdAt],
  ['Link', (t) => t.link],
];

const ACTIVITY_COLUMNS = [
  ['Date', (a) => a.date],
  ['Category', (a) => label(a.category)],
  ['Title', (a) => a.title],
  ['Minutes', (a) => a.duration_minutes ?? ''],
  ['Duration', (a) => formatDuration(a.duration_minutes)],
  ['Notes', (a) => a.notes],
  ['Link', (a) => a.link],
];

/** Exports the selection if there is one, otherwise every listed ticket. */
export function exportCsv(onlySelected = state.selected.size > 0) {
  const rows = onlySelected ? selectedTickets() : state.tickets;
  return save(TICKET_COLUMNS, rows, 'tickets', ['ticket', 'tickets']);
}

/** Exports the activity entries currently listed (period + filters). */
export function exportActivitiesCsv() {
  return save(ACTIVITY_COLUMNS, state.activity.items, 'activity', ['entry', 'entries']);
}

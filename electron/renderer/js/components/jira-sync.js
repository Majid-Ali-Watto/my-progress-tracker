// "Sync Jira": sync state in the top bar and the sync dialog. Syncs also run in the
// background on the API (every JIRA_AUTO_SYNC_MINUTES), so the state comes from the server
// and is polled; when a background sync finishes, the ticket list reloads.
import { jiraApi } from '../core/api.js';
import { $, on } from '../core/dom.js';
import { fullDate, isoDate, plural, timeAgo } from '../core/format.js';
import { state } from '../core/store.js';
import { loadHours } from '../services/hours.js';
import { loadStatuses, loadTickets } from '../services/tickets.js';
import { toast } from './toast.js';

const KEYS = { days: 'jiraSyncDays', date: 'jiraSyncDate' };
const POLL_MS = 60_000;
let syncingHere = false; // a sync started from this window (the button shows progress)

function toggleDateField() {
  const byDate = $('#jira-days').value === 'date';
  $('#jira-date-row').hidden = !byDate;
  $('#jira-date').required = byDate;
}

const TRUNCATED =
  'More issues matched than JIRA_MAX_ISSUES allows, so the least recently updated ones were left out. Raise it in .env and restart.';

function clock(iso) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function autoSyncText({ autoSync }) {
  if (!autoSync?.intervalMinutes) return 'Background sync is off (JIRA_AUTO_SYNC_MINUTES=0).';
  const every = autoSync.intervalMinutes % 60
    ? plural(autoSync.intervalMinutes, 'minute')
    : plural(autoSync.intervalMinutes / 60, 'hour');
  return `Syncs changes in the background every ${every.replace(/^1 /, '')} while the app runs${
    autoSync.nextAt ? `, next at ${clock(autoSync.nextAt)}` : ''
  }.`;
}

function renderState() {
  const node = $('#jira-state');
  const jira = state.jira;
  if (!jira.configured) {
    node.textContent = 'Jira not configured';
    node.title = 'Set JIRA_BASE_URL, JIRA_EMAIL and JIRA_API_TOKEN in .env, then restart';
    node.className = 'jira-state off';
    return;
  }
  const { lastSync, lastError } = jira;
  const failed = lastError && (!lastSync || new Date(lastError.at) > new Date(lastSync.at));
  if (jira.syncing || syncingHere) node.textContent = 'Syncing…';
  else if (failed) node.textContent = 'Last sync failed';
  else if (lastSync?.truncated) node.textContent = 'Synced in part';
  else node.textContent = lastSync ? `Synced ${timeAgo(lastSync.at)}` : 'Not synced yet';
  node.className = `jira-state${failed ? ' failed' : ''}`;
  node.title = [
    jira.baseUrl,
    lastSync && `Last sync: ${fullDate(lastSync.at)} (${lastSync.trigger === 'auto' ? 'background' : 'manual'})`,
    failed && `Failed ${fullDate(lastError.at)}: ${lastError.message}`,
    lastSync?.truncated && TRUNCATED,
    autoSyncText(jira),
  ]
    .filter(Boolean)
    .join('\n');
}

/** Loads the sync state; reloads tickets when a sync finished since the last check. */
export async function loadJiraStatus() {
  const previous = state.jira.lastSync?.at;
  try {
    state.jira = await jiraApi.status();
  } catch {
    state.jira = { configured: false, baseUrl: '' };
  }
  renderState();
  const latest = state.jira.lastSync?.at;
  if (previous && latest && latest !== previous && !syncingHere) {
    await Promise.all([loadStatuses(), loadTickets(), loadHours()]);
  }
}

export function openJiraDialog() {
  if (!state.jira.configured) {
    return toast(
      'Jira is not configured.\nCopy .env.example to .env, set JIRA_BASE_URL, JIRA_EMAIL and JIRA_API_TOKEN, then restart the app.',
      'error',
    );
  }
  const saved = localStorage.getItem(KEYS.days);
  if (saved && $(`#jira-days option[value="${saved}"]`)) $('#jira-days').value = saved;
  const today = new Date();
  const monthAgo = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate());
  $('#jira-date').max = isoDate(today);
  $('#jira-date').value = localStorage.getItem(KEYS.date) || isoDate(monthAgo);
  toggleDateField();
  $('#jira-auto-note').textContent = autoSyncText(state.jira);
  $('#jira-dialog').showModal();
  $('#jira-days').focus();
}

/** Request body from the dialog: {} (since last sync), { days } or { since }; null if the date is missing. */
function readPeriod() {
  const choice = $('#jira-days').value;
  localStorage.setItem(KEYS.days, choice);
  if (choice === 'recent') return {};
  if (choice !== 'date') return { days: Number(choice) };
  const since = $('#jira-date').value;
  if (!since) return null;
  localStorage.setItem(KEYS.date, since);
  return { since };
}

async function runSync(e) {
  e.preventDefault();
  const body = readPeriod();
  if (!body) return $('#jira-date').reportValidity();

  // Close the dialog right away; the top-bar button shows progress.
  $('#jira-dialog').close();
  const button = $('#btn-jira');
  button.disabled = true;
  button.classList.add('loading');
  syncingHere = true;
  renderState();
  try {
    const r = await jiraApi.sync(body);
    const parts = [r.created && `${r.created} new`, r.updated && `${r.updated} updated`].filter(Boolean);
    if (r.truncated) toast(TRUNCATED, 'error');
    toast(r.fetched ? `Jira sync done: ${parts.join(', ')}` : 'Jira sync done: no issues in that period', 'success');
    await Promise.all([loadStatuses(), loadTickets(), loadHours()]);
  } catch (err) {
    toast(`Jira sync failed:\n${err.message}`, 'error');
  } finally {
    button.disabled = false;
    button.classList.remove('loading');
    syncingHere = false;
    await loadJiraStatus();
  }
}

export function initJiraSync() {
  on('#btn-jira', 'click', openJiraDialog);
  on('#jira-form', 'submit', runSync);
  on('#jira-days', 'change', toggleDateField);
  setInterval(loadJiraStatus, POLL_MS); // picks up background syncs, keeps "Synced 5 min ago" fresh
}

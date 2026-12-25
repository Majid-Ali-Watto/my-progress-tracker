// Right-hand panel: details of one selected ticket, or a summary of several.
import { jiraApi, ticketsApi } from '../core/api.js';
import { $, el, ensureOption, fillSelect, on } from '../core/dom.js';
import { formatDuration, fullDate, label, relativeDate } from '../core/format.js';
import { patchTicket, selectAll, selectedTickets, state, subscribe } from '../core/store.js';
import { exportCsv } from '../services/export-csv.js';
import { render as renderAdf } from './adf.js';
import { openDeleteDialog } from './delete-dialog.js';
import { linkify, sourceBadge, ticketNoButton } from './ticket-bits.js';
import { editSelected } from './ticket-form.js';
import { toast } from './toast.js';

/** Where Jira lets an issue go from its status: `${ticket_no}:${status}` -> status keys. */
const nextStatuses = new Map();
let nextTimer;

function fillStatus(t) {
  const select = $('#panel-status');
  const next = nextStatuses.get(`${t.ticket_no}:${t.status}`);
  fillSelect(select, next ? [...new Set([t.status, ...next])] : state.statuses);
  ensureOption(select, t.status);
  select.value = t.status;
}

/** Offers only the moves Jira allows; until they are known (or if Jira can't say) every status is listed. */
function loadNextStatuses(t) {
  clearTimeout(nextTimer);
  const key = `${t.ticket_no}:${t.status}`;
  if (t.source !== 'jira' || !state.jira.configured || nextStatuses.has(key)) return;
  // Waits a moment, so arrowing through the list doesn't ask Jira about every row.
  nextTimer = setTimeout(async () => {
    const next = await jiraApi.nextStatuses(t.ticket_no).catch(() => null);
    if (!next) return;
    nextStatuses.set(key, next);
    const [current, ...others] = selectedTickets();
    // Not while the user has the list open.
    if (current?.id === t.id && !others.length && document.activeElement !== $('#panel-status')) fillStatus(current);
  }, 250);
}

function renderDescription(t) {
  const desc = $('#panel-desc');
  desc.replaceChildren(...[t.description_adf ? renderAdf(t.description_adf) : linkify(t.description?.trim() ?? '')].flat());
  const empty = !desc.textContent.trim();
  if (empty) desc.textContent = 'No description';
  desc.classList.toggle('empty-desc', empty);
}

function renderSingle(t) {
  $('#panel-no').replaceWith(Object.assign(ticketNoButton(t), { id: 'panel-no' }));
  $('#panel-title').textContent = t.title;
  fillStatus(t);
  loadNextStatuses(t);
  $('#panel-reporter').textContent = t.reporter || '—';
  $('#panel-type').replaceChildren(label(t.type));
  $('#panel-source').replaceChildren(sourceBadge(t.source));
  $('#panel-time').textContent =
    formatDuration(t.time_spent_minutes) || (t.source === 'jira' ? 'Nothing logged' : '—');
  $('#panel-created').textContent = fullDate(t.createdAt);
  $('#panel-created').title = relativeDate(t.createdAt);
  $('#panel-jira-note').hidden = t.source !== 'jira';
  renderDescription(t);
}

function renderMulti(list) {
  $('#panel-multi-title').textContent = `${list.length} tickets selected`;
  $('#panel-multi-list').replaceChildren(
    ...list.map((t) => el('li', { title: t.title }, [el('code', { textContent: t.ticket_no || '—' }), t.title])),
  );
}

function render() {
  const list = selectedTickets();
  $('#panel').hidden = list.length === 0;
  $('#panel-single').hidden = list.length !== 1;
  $('#panel-multi').hidden = list.length < 2;
  if (list.length === 1) renderSingle(list[0]);
  else if (list.length > 1) renderMulti(list);
}

async function changeStatus(e) {
  const [t] = selectedTickets();
  const select = e.target;
  const status = select.value;
  if (!t || status === t.status) return;
  select.disabled = true; // Jira takes a moment
  try {
    await ticketsApi.update(t.id, { status });
    patchTicket(t.id, { status });
    toast(`${t.ticket_no || 'Ticket'} → ${label(status)}${t.source === 'jira' ? ' (in Jira too)' : ''}`, 'success');
  } catch (err) {
    nextStatuses.delete(`${t.ticket_no}:${t.status}`); // it may be out of date
    render();
    toast(`Couldn't change status:\n${err.message}`, 'error');
  } finally {
    select.disabled = false;
  }
}

export function initDetailPanel() {
  subscribe('statuses', render);
  subscribe('selection', render);

  on('#panel-status', 'change', changeStatus);
  on('#panel-close', 'click', () => selectAll(false));
  on('#panel-multi-close', 'click', () => selectAll(false));
  on('#panel-edit', 'click', editSelected);
  on('#panel-delete', 'click', openDeleteDialog);
  on('#panel-multi-delete', 'click', openDeleteDialog);
  on('#panel-multi-export', 'click', () => exportCsv(true));
}

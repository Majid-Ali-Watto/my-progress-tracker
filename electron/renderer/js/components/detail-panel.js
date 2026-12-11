// Right-hand panel: details of one selected ticket, or a summary of several.
import { ticketsApi } from '../core/api.js';
import { $, el, ensureOption, fillSelect, on } from '../core/dom.js';
import { formatDuration, fullDate, label, relativeDate } from '../core/format.js';
import { patchTicket, selectAll, selectedTickets, state, subscribe } from '../core/store.js';
import { exportCsv } from '../services/export-csv.js';
import { openDeleteDialog } from './delete-dialog.js';
import { linkify, sourceBadge, ticketNoButton } from './ticket-bits.js';
import { editSelected } from './ticket-form.js';
import { toast } from './toast.js';

function renderSingle(t) {
  $('#panel-no').replaceWith(Object.assign(ticketNoButton(t), { id: 'panel-no' }));
  $('#panel-title').textContent = t.title;
  const status = $('#panel-status');
  ensureOption(status, t.status);
  status.value = t.status;
  $('#panel-type').replaceChildren(label(t.type));
  $('#panel-source').replaceChildren(sourceBadge(t.source));
  $('#panel-time').textContent =
    formatDuration(t.time_spent_minutes) || (t.source === 'jira' ? 'Nothing logged' : '—');
  $('#panel-created').textContent = fullDate(t.createdAt);
  $('#panel-created').title = relativeDate(t.createdAt);
  $('#panel-jira-note').hidden = t.source !== 'jira';
  const text = t.description?.trim();
  const desc = $('#panel-desc');
  desc.replaceChildren(...(text ? linkify(text) : ['No description']));
  desc.classList.toggle('empty-desc', !text);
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
  const status = e.target.value;
  if (!t || status === t.status) return;
  try {
    await ticketsApi.update(t.id, { status });
    patchTicket(t.id, { status });
    toast(`${t.ticket_no || 'Ticket'} → ${label(status)}`, 'success');
  } catch (err) {
    e.target.value = t.status;
    toast(`Couldn't change status:\n${err.message}`, 'error');
  }
}

export function initDetailPanel() {
  fillSelect($('#panel-status'), state.statuses);
  subscribe('statuses', () => {
    fillSelect($('#panel-status'), state.statuses);
    render();
  });
  subscribe('selection', render);

  on('#panel-status', 'change', changeStatus);
  on('#panel-close', 'click', () => selectAll(false));
  on('#panel-multi-close', 'click', () => selectAll(false));
  on('#panel-edit', 'click', editSelected);
  on('#panel-delete', 'click', openDeleteDialog);
  on('#panel-multi-delete', 'click', openDeleteDialog);
  on('#panel-multi-export', 'click', () => exportCsv(true));
}

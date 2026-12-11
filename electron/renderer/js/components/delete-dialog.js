// Delete confirmation for the selected tickets.
import { ticketsApi } from '../core/api.js';
import { $, el, on } from '../core/dom.js';
import { plural } from '../core/format.js';
import { selectedTickets, state } from '../core/store.js';
import { loadTickets } from '../services/tickets.js';
import { toast } from './toast.js';

const MAX_LISTED = 20;

export function openDeleteDialog() {
  const list = selectedTickets();
  if (!list.length) return toast('Select a ticket first');
  $('#delete-title').textContent = `Delete ${plural(list.length, 'ticket')}?`;
  $('#delete-list').replaceChildren(
    ...list.slice(0, MAX_LISTED).map((t) => el('li', { textContent: [t.ticket_no, t.title].filter(Boolean).join(' — ') })),
    ...(list.length > MAX_LISTED ? [el('li', { className: 'muted', textContent: `…and ${list.length - MAX_LISTED} more` })] : []),
  );
  $('#delete-jira-note').hidden = !list.some((t) => t.source === 'jira');
  $('#delete-dialog').showModal();
  $('#delete-confirm').focus();
}

async function confirmDelete(e) {
  e.preventDefault();
  const list = selectedTickets();
  const button = $('#delete-confirm');
  button.disabled = true;
  const results = await Promise.allSettled(list.map((t) => ticketsApi.remove(t.id)));
  button.disabled = false;

  const failed = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') state.selected.delete(list[i].id);
    else failed.push(`${list[i].ticket_no || list[i].id}: ${r.reason.message}`);
  });
  $('#delete-dialog').close();
  failed.length
    ? toast(`Some deletes failed:\n${failed.join('\n')}`, 'error')
    : toast(`Deleted ${plural(list.length, 'ticket')}`, 'success');
  await loadTickets();
}

export function initDeleteDialog() {
  on('#delete-dialog form', 'submit', confirmDelete);
}

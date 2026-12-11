// New / edit ticket dialog.
import { ticketsApi } from '../core/api.js';
import { $, ensureOption, fillSelect, on } from '../core/dom.js';
import { selectedTickets, selectOnly, state, subscribe, TYPES } from '../core/store.js';
import { loadStatuses, loadTickets } from '../services/tickets.js';
import { toast } from './toast.js';

const EDITABLE = ['type', 'status', 'ticket_no', 'title', 'link', 'description'];
let editingId = null;

/** ticket = null for a new one. */
export function openTicketForm(ticket) {
  editingId = ticket ? ticket.id : null;
  const form = $('#ticket-form');
  form.reset();
  ensureOption($('#f-status'), ticket?.status);
  for (const field of EDITABLE) form.elements[field].value = ticket?.[field] ?? '';
  if (!ticket) {
    form.elements.type.value = 'operation';
    form.elements.status.value = 'todo';
  }
  $('#form-title').textContent = ticket ? `Edit ${ticket.ticket_no || 'ticket'}` : 'New ticket';
  $('#form-submit').textContent = ticket ? 'Save changes' : 'Create';
  $('#form-note').hidden = ticket?.source !== 'jira';
  $('#form-dialog').showModal();
  form.elements.title.focus();
}

export function editSelected() {
  const list = selectedTickets();
  if (list.length === 1) openTicketForm(list[0]);
  else toast(list.length ? 'Select a single ticket to edit' : 'Select a ticket first');
}

async function submit(e) {
  e.preventDefault();
  const form = $('#ticket-form');
  if (!$('#form-dialog').open || !form.reportValidity()) return;
  const data = Object.fromEntries(EDITABLE.map((f) => [f, form.elements[f].value.trim()]));
  const button = $('#form-submit');
  button.disabled = true;
  try {
    if (editingId) {
      await ticketsApi.update(editingId, data);
      toast('Changes saved', 'success');
    } else {
      const created = await ticketsApi.create(data);
      selectOnly(created?.id); // select the new ticket once the list reloads
      toast('Ticket created', 'success');
    }
    $('#form-dialog').close();
    await Promise.all([loadTickets(), loadStatuses()]);
  } catch (err) {
    toast(`Couldn't save the ticket:\n${err.message}`, 'error');
  } finally {
    button.disabled = false;
  }
}

export function initTicketForm() {
  fillSelect($('#f-type'), TYPES);
  fillSelect($('#f-status'), state.statuses);
  subscribe('statuses', () => fillSelect($('#f-status'), state.statuses));
  on('#ticket-form', 'submit', submit);
  on('#ticket-form', 'keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit(e);
  });
}

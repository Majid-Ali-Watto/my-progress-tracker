// Global keyboard shortcuts (listed in the status bar). Section-specific keys follow state.view.
import { moveSelection, selectAll, setView, state } from './core/store.js';
import { openActivityForm } from './components/activity-form.js';
import { focusActivitySearch } from './components/activity-log.js';
import { openDeleteDialog } from './components/delete-dialog.js';
import { focusSearch } from './components/filter-bar.js';
import { editSelected, openTicketForm } from './components/ticket-form.js';
import { scrollToTicket } from './components/ticket-table.js';

function ticketKeys(e, target, mod) {
  if (e.key === 'Escape') {
    if (state.selected.size) selectAll(false);
  } else if (e.key === '/' || (mod && e.key === 'f')) {
    e.preventDefault();
    focusSearch();
  } else if (mod && e.key === 'a') {
    e.preventDefault();
    selectAll(true);
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const id = moveSelection(e.key === 'ArrowDown' ? 1 : -1, e.shiftKey);
    if (id != null) scrollToTicket(id);
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (state.selected.size) openDeleteDialog();
  } else if (!mod && (e.key === 'n' || e.key === 'N')) {
    e.preventDefault();
    openTicketForm(null);
  } else if (!mod && (e.key === 'e' || (e.key === 'Enter' && !target.matches('button')))) {
    if (state.selected.size === 1) {
      e.preventDefault();
      editSelected();
    }
  }
}

function activityKeys(e, mod) {
  if (e.key === '/' || (mod && e.key === 'f')) {
    e.preventDefault();
    focusActivitySearch();
  } else if (!mod && (e.key === 'n' || e.key === 'N')) {
    e.preventDefault();
    openActivityForm(null);
  }
}

function onKeyDown(e, refresh) {
  if (document.querySelector('dialog[open]')) return; // dialogs handle their own keys
  const target = e.target instanceof Element ? e.target : document.body;
  const typing = target.matches('input:not([type="checkbox"]), textarea, select');
  const mod = e.ctrlKey || e.metaKey;

  if (e.key === 'F5' || (mod && e.key === 'r')) {
    e.preventDefault();
    return refresh();
  }
  if (mod && ['1', '2', '3'].includes(e.key)) {
    e.preventDefault();
    return setView({ 1: 'tickets', 2: 'activities', 3: 'hours' }[e.key]);
  }
  if (typing && e.key !== 'Escape') return;
  if (state.view === 'activities') activityKeys(e, mod);
  else if (state.view === 'tickets') ticketKeys(e, target, mod);
}

/** refresh: reloads everything (F5 / Ctrl+R). */
export function initKeyboard(refresh) {
  document.addEventListener('keydown', (e) => onKeyDown(e, refresh));
}

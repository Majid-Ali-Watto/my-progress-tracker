// Renderer entry point: wires components to the store and loads the initial data.
import { desktop } from './core/api.js';
import { $$, on } from './core/dom.js';
import { setView } from './core/store.js';
import { initActivityForm, openActivityForm } from './components/activity-form.js';
import { initActivityLog } from './components/activity-log.js';
import { initDeleteDialog } from './components/delete-dialog.js';
import { initDetailPanel } from './components/detail-panel.js';
import { initFilterBar } from './components/filter-bar.js';
import { initJiraSync, loadJiraStatus } from './components/jira-sync.js';
import { initTicketForm, openTicketForm } from './components/ticket-form.js';
import { initThemeSwitch } from './components/theme-switch.js';
import { initTicketTable } from './components/ticket-table.js';
import { initToast } from './components/toast.js';
import { initViewNav } from './components/view-nav.js';
import { initKeyboard } from './keyboard.js';
import { loadActivities, loadActivityCategories } from './services/activities.js';
import { exportCsv } from './services/export-csv.js';
import { loadStatuses, loadTickets } from './services/tickets.js';

const refresh = () =>
  Promise.all([loadTickets(), loadStatuses(), loadJiraStatus(), loadActivities(), loadActivityCategories()]);

initToast();
initViewNav();
initThemeSwitch();
// Tickets
initFilterBar();
initTicketTable();
initDetailPanel();
initTicketForm();
initDeleteDialog();
initJiraSync();
// Activity
initActivityLog();
initActivityForm();

initKeyboard(refresh);

on('#btn-add', 'click', () => openTicketForm(null));
on('#btn-refresh', 'click', refresh);
on('#btn-export', 'click', () => exportCsv());
// Tray menu actions
desktop.onCommand((command) => {
  if (command === 'reload') refresh();
  else if (command === 'log-activity' && !document.querySelector('dialog[open]')) {
    setView('activities');
    openActivityForm(null);
  }
});
$$('[data-close]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));

refresh();

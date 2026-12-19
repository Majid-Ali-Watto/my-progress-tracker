// "Total in hours" checkboxes (one per section, one shared setting) and the status bar's grand total:
// listed tickets' time plus listed activity time.
import { $, $$ } from '../core/dom.js';
import { formatTotal, sumMinutes } from '../core/format.js';
import { setShowHours, state, subscribe } from '../core/store.js';

function renderCheckboxes() {
  $$('.show-hours').forEach((box) => (box.checked = state.showHours));
}

function renderGrandTotal() {
  const fmt = (minutes) => formatTotal(minutes, state.showHours, '0h');
  const tickets = sumMinutes(state.tickets, 'time_spent_minutes');
  const activity = sumMinutes(state.activity.items, 'duration_minutes');
  const node = $('#grand-total');
  node.textContent = `Tickets + activity: ${fmt(tickets + activity)}`;
  node.title = `Tickets ${fmt(tickets)} (all time logged in Jira on the listed tickets)\n`
    + `Activity ${fmt(activity)} (current period and filters)`;
}

export function initTimeTotals() {
  $$('.show-hours').forEach((box) => box.addEventListener('change', (e) => setShowHours(e.target.checked)));
  subscribe('showHours', renderCheckboxes);
  ['tickets', 'activities', 'showHours'].forEach((event) => subscribe(event, renderGrandTotal));
  const placeGrandTotal = () => ($('#grand-total').hidden = state.view === 'hours');
  subscribe('view', placeGrandTotal);
  placeGrandTotal();
  renderCheckboxes();
  renderGrandTotal();
}

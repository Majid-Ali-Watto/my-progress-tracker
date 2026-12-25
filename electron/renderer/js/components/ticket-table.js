// The ticket list: rows, sortable headers, checkboxes, empty / loading states, status bar count.
import { $, $$, el, on } from '../core/dom.js';
import { formatDuration, formatTotal, fullDate, plural, relativeDate, sumMinutes } from '../core/format.js';
import { clickSelect, hasActiveFilters, selectAll, setChecked, state, subscribe, toggleSort } from '../core/store.js';
import { clearFilters } from './filter-bar.js';
import { openJiraDialog } from './jira-sync.js';
import { sourceBadge, statusBadge, ticketNoButton } from './ticket-bits.js';
import { openTicketForm } from './ticket-form.js';

function renderSkeleton() {
  const row = () => el('tr', { className: 'skeleton' }, Array.from({ length: 8 }, () => el('td')));
  $('#tickets tbody').replaceChildren(...Array.from({ length: 8 }, row));
}

function renderRow(t) {
  const check = el('input', { type: 'checkbox', ariaLabel: 'Select' });
  check.addEventListener('click', (e) => {
    e.stopPropagation(); // the row click would replace the selection
    setChecked(t.id, check.checked);
  });

  const created = el('td', { className: 'date', textContent: relativeDate(t.createdAt), title: fullDate(t.createdAt) });
  const row = el('tr', {}, [
    el('td', { className: 'col-check' }, [check]),
    el('td', {}, [ticketNoButton(t)]),
    el('td', { className: 'title', textContent: t.title, title: t.title }),
    el('td', {}, [statusBadge(t.status)]),
    el('td', { className: 'reporter', textContent: t.reporter || '—', title: t.reporter || '' }),
    el('td', {}, [sourceBadge(t.source)]),
    el('td', { className: 'time', textContent: formatDuration(t.time_spent_minutes) || '—' }),
    created,
  ]);
  row.dataset.id = t.id;
  row.addEventListener('click', (e) => clickSelect(t.id, { shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey }));
  row.addEventListener('dblclick', () => openTicketForm(t));
  return row;
}

function renderEmpty() {
  const empty = $('#empty');
  empty.hidden = state.tickets.length > 0;
  if (empty.hidden) return;

  const filtered = hasActiveFilters();
  $('#empty-title').textContent = filtered ? 'No matching tickets' : 'No tickets yet';
  $('#empty-text').textContent = filtered
    ? 'Try a different search or clear the filters.'
    : 'Import your Jira issues or add a ticket by hand.';
  const actions = filtered
    ? [['Clear filters', 'btn', clearFilters]]
    : [['Sync Jira', 'btn btn-jira', openJiraDialog], ['New ticket', 'btn btn-primary', () => openTicketForm(null)]];
  $('#empty-actions').replaceChildren(
    ...actions.map(([text, className, handler]) => {
      const button = el('button', { className, textContent: text });
      button.addEventListener('click', handler);
      return button;
    }),
  );
}

function render() {
  const { key, dir } = state.sort;
  $$('th.sortable').forEach((th) => {
    th.classList.toggle('sort-asc', th.dataset.sort === key && dir === 'asc');
    th.classList.toggle('sort-desc', th.dataset.sort === key && dir === 'desc');
  });
  $('#tickets tbody').replaceChildren(...state.tickets.map(renderRow));
  renderEmpty();
}

function renderSelection() {
  const { selected, tickets, anchorId } = state;
  const n = selected.size;
  $$('#tickets tbody tr[data-id]').forEach((row) => {
    const id = Number(row.dataset.id);
    row.classList.toggle('selected', selected.has(id));
    row.classList.toggle('focused', id === anchorId && selected.has(id));
    row.querySelector('input').checked = selected.has(id);
  });
  const all = $('#check-all');
  all.checked = n > 0 && n === tickets.length;
  all.indeterminate = n > 0 && n < tickets.length;
  const logged = formatTotal(sumMinutes(tickets, 'time_spent_minutes'), state.showHours, '0h');
  $('#count').textContent = `${plural(tickets.length, 'ticket')} · ${logged} logged${n ? ` · ${n} selected` : ''}`;
  $('#btn-export').title = n
    ? `Export ${plural(n, 'selected ticket')} to CSV`
    : `Export ${plural(tickets.length, 'ticket')} to CSV`;
}

export function scrollToTicket(id) {
  $(`#tickets tbody tr[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
}

export function initTicketTable() {
  renderSkeleton();
  subscribe('tickets', render);
  subscribe('selection', renderSelection);
  subscribe('showHours', renderSelection);
  on('#check-all', 'change', (e) => selectAll(e.target.checked));
  $$('th.sortable').forEach((th) => th.addEventListener('click', () => toggleSort(th.dataset.sort)));
}

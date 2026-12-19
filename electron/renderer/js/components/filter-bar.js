// Search box, type / status / source filters and the created-date range.
import { $, fillSelect, on } from '../core/dom.js';
import { defaultDateFilter } from '../core/format.js';
import { emit, hasActiveFilters, SOURCES, state, subscribe, TYPES } from '../core/store.js';
import { loadTickets } from '../services/tickets.js';
import { initDateRange } from './date-range.js';

const SELECTS = [
  ['type', '#filter-type', 'All types', () => TYPES],
  ['status', '#filter-status', 'All statuses', () => state.statuses],
  ['source', '#filter-source', 'All sources', () => SOURCES],
];

let searchTimer;
let syncDateRange = () => {};

function readFilters() {
  state.filters.search = $('#search').value.trim();
  for (const [key, sel] of SELECTS) state.filters[key] = $(sel).value;
  render();
  emit('filters');
}

function render() {
  for (const [key, sel] of SELECTS) $(sel).classList.toggle('active', Boolean(state.filters[key]));
  $('#btn-clear-filters').hidden = !hasActiveFilters();
}

function onSearchInput() {
  readFilters();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadTickets, 200);
}

export function clearFilters() {
  $('#search').value = '';
  for (const [, sel] of SELECTS) $(sel).value = '';
  state.filters.date = defaultDateFilter();
  syncDateRange();
  readFilters();
  loadTickets();
}

export function focusSearch() {
  $('#search').focus();
  $('#search').select();
}

export function initFilterBar() {
  for (const [, sel, allLabel, values] of SELECTS) {
    fillSelect($(sel), values(), allLabel);
    on(sel, 'change', () => {
      readFilters();
      loadTickets();
    });
  }
  subscribe('statuses', () => fillSelect($('#filter-status'), state.statuses, 'All statuses'));

  on('#search', 'input', onSearchInput);
  on('#search', 'search', onSearchInput); // the field's own clear button
  on('#search', 'keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Escape clears the search first, a second Escape leaves the box.
    e.preventDefault();
    e.stopPropagation();
    if (!$('#search').value) return $('#search').blur();
    $('#search').value = '';
    onSearchInput();
  });
  syncDateRange = initDateRange($('#filter-period-range'), () => state.filters.date, () => {
    render();
    emit('filters');
    loadTickets();
  }, 'all');
  on('#btn-clear-filters', 'click', clearFilters);
}

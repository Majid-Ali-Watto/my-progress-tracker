// Activity section: filters, time summary per category, and entries grouped by day.
import { desktop } from '../core/api.js';
import { $, el, fillSelect, on } from '../core/dom.js';
import { categoryTone, dayLabel, formatDuration, formatTotal, label, periodLabel, plural, sumMinutes } from '../core/format.js';
import { state, subscribe } from '../core/store.js';
import { importMeetHistory, loadActivities } from '../services/activities.js';
import { exportActivitiesCsv } from '../services/export-csv.js';
import { openActivityForm } from './activity-form.js';
import { initDateRange } from './date-range.js';

let searchTimer;
const sum = (items) => sumMinutes(items, 'duration_minutes');
const total = (minutes, empty) => formatTotal(minutes, state.showHours, empty);
const hasFilters = () => Boolean(state.activity.filters.category || state.activity.filters.search);

function categoryBadge(category) {
  return el('span', { className: `badge dot tone-${categoryTone(category)}`, textContent: label(category) });
}

// ---------- Filters ----------
function setFilter(key, value) {
  state.activity.filters[key] = value;
  syncFilterInputs();
  loadActivities();
}

function syncFilterInputs() {
  const { category, search } = state.activity.filters;
  $('#activity-category-filter').value = category;
  $('#activity-category-filter').classList.toggle('active', Boolean(category));
  if ($('#activity-search').value.trim() !== search) $('#activity-search').value = search;
  $('#activity-clear-filters').hidden = !hasFilters();
}

export function clearActivityFilters() {
  state.activity.filters.category = '';
  state.activity.filters.search = '';
  $('#activity-search').value = '';
  syncFilterInputs();
  loadActivities();
}

export function focusActivitySearch() {
  $('#activity-search').focus();
  $('#activity-search').select();
}

// ---------- Summary ----------
function renderSummary() {
  const { items, filters } = state.activity;
  const byCategory = new Map();
  for (const a of items) byCategory.set(a.category, (byCategory.get(a.category) || 0) + (a.duration_minutes || 0));

  const summaryTotal = el('span', { className: 'summary-total' }, [
    `${periodLabel(filters.date)}: ${total(sum(items), '0h')}`,
    el('span', { className: 'muted', textContent: `· ${plural(items.length, 'entry', 'entries')}` }),
  ]);
  const chips = [...byCategory]
    .sort((a, b) => b[1] - a[1])
    .map(([category, minutes]) => {
      const active = filters.category === category;
      const chip = el('button', {
        className: `chip tone-${categoryTone(category)}${active ? ' active' : ''}`,
        title: active ? 'Show all categories' : `Show only ${label(category)}`,
      }, [label(category), ...(minutes ? [el('b', { textContent: total(minutes) })] : [])]);
      chip.addEventListener('click', () => setFilter('category', active ? '' : category));
      return chip;
    });
  $('#activity-summary').replaceChildren(summaryTotal, ...chips);
}

// ---------- List ----------
function renderEntry(a) {
  const item = el('li', { className: 'entry', tabIndex: 0, title: 'Click to edit' }, [
    categoryBadge(a.category),
    el('div', { className: 'entry-main' }, [
      el('div', { className: 'entry-title', textContent: a.title }),
      ...(meetingMeta(a) ? [el('div', { className: 'entry-notes', textContent: meetingMeta(a) })] : []),
      ...(a.notes?.trim() ? [el('div', { className: 'entry-notes', textContent: a.notes.trim().split('\n')[0] })] : []),
    ]),
    a.link ? linkButton(a.link) : el('span'),
    el('span', { className: 'entry-duration', textContent: formatDuration(a.duration_minutes) || '—' }),
  ]);
  item.dataset.id = a.id;
  item.addEventListener('click', () => openActivityForm(a));
  item.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') openActivityForm(a);
  });
  return item;
}

/** "10:19 · Google Meet" for meetings that have a start time or platform. */
function meetingMeta(a) {
  return [a.start_time, a.platform].filter(Boolean).join(' · ');
}

function linkButton(url) {
  const button = el('button', { className: 'entry-link', textContent: 'Link ↗', title: url });
  button.addEventListener('click', (e) => {
    e.stopPropagation(); // don't open the editor
    desktop.openExternal(url);
  });
  return button;
}

function renderList() {
  const days = new Map();
  for (const a of state.activity.items) {
    if (!days.has(a.date)) days.set(a.date, []);
    days.get(a.date).push(a);
  }
  $('#activity-list').replaceChildren(
    ...[...days].map(([date, items]) => {
      const { name, date: dateText } = dayLabel(date);
      return el('section', { className: 'day' }, [
        el('header', { className: 'day-head' }, [
          el('span', { className: 'day-name', textContent: name }),
          el('span', { className: 'day-date', textContent: dateText }),
          el('span', { className: 'day-total', textContent: total(sum(items)) }),
        ]),
        el('ul', { className: 'entries' }, items.map(renderEntry)),
      ]);
    }),
  );
}

function renderEmpty() {
  const empty = $('#activity-empty');
  empty.hidden = state.activity.items.length > 0;
  if (empty.hidden) return;
  const filtered = hasFilters();
  const { date } = state.activity.filters;
  const when = date.period === 'all' ? 'yet'
    : ['last', 'custom'].includes(date.period) ? 'in this period'
      : periodLabel(date).toLowerCase();
  $('#activity-empty-title').textContent = filtered ? 'No matching activity' : `Nothing logged ${when}`;
  $('#activity-empty-text').textContent = filtered
    ? 'Try a different search or clear the filters.'
    : 'Record meetings, code reviews, learning, support and other work that isn’t a ticket.';
  const button = filtered
    ? el('button', { className: 'btn', textContent: 'Clear filters' })
    : el('button', { className: 'btn btn-primary', textContent: '＋ Log activity' });
  button.addEventListener('click', filtered ? clearActivityFilters : () => openActivityForm(null));
  $('#activity-empty-actions').replaceChildren(button);
}

function render() {
  renderSummary();
  renderList();
  renderEmpty();
  const { items } = state.activity;
  $('#activity-count').textContent = `${plural(items.length, 'entry', 'entries')} · ${total(sum(items), '0h')} logged`;
}

export function initActivityLog() {
  fillSelect($('#activity-category-filter'), state.activity.categories, 'All categories');
  subscribe('activityCategories', () => {
    fillSelect($('#activity-category-filter'), state.activity.categories, 'All categories');
    syncFilterInputs();
  });
  subscribe('activities', render);
  syncFilterInputs();
  subscribe('showHours', render);
  initDateRange($('#activity-period-range'), () => state.activity.filters.date, () => {
    localStorage.setItem('activityDate', JSON.stringify(state.activity.filters.date));
    loadActivities();
  });
  on('#activity-category-filter', 'change', (e) => setFilter('category', e.target.value));
  on('#activity-search', 'input', (e) => {
    state.activity.filters.search = e.target.value.trim();
    $('#activity-clear-filters').hidden = !hasFilters();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadActivities, 200);
  });
  on('#activity-search', 'keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Escape clears the search first, a second Escape leaves the box.
    e.preventDefault();
    e.stopPropagation();
    if (!e.target.value) return e.target.blur();
    e.target.value = '';
    state.activity.filters.search = '';
    syncFilterInputs();
    loadActivities();
  });
  on('#activity-clear-filters', 'click', clearActivityFilters);
  on('#activity-export', 'click', exportActivitiesCsv);
  on('#activity-import-meet', 'click', () => $('#activity-import-file').click());
  on('#activity-import-file', 'change', (e) => {
    const [file] = e.target.files;
    e.target.value = ''; // so picking the same file again still fires
    if (file) importMeetHistory(file);
  });
  on('#btn-log-activity', 'click', () => openActivityForm(null));
}

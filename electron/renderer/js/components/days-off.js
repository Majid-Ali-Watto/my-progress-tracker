// Leaves & holidays dialog: add a day or a range, list and remove them. Hours reads them via the store.
import { daysOffApi } from '../core/api.js';
import { $, el, on } from '../core/dom.js';
import { dateFromKey, dayLabel, isoDate, label, plural } from '../core/format.js';
import { state } from '../core/store.js';
import { loadHours } from '../services/hours.js';
import { toast } from './toast.js';

let items = [];

async function refreshList() {
  try {
    items = (await daysOffApi.list()).reverse(); // newest first
  } catch (err) {
    toast(`Couldn't load days off:\n${err.message}`, 'error');
  }
  $('#daysoff-empty').hidden = items.length > 0;
  $('#daysoff-list').replaceChildren(...items.map(renderItem));
}

function renderItem(d) {
  const { date } = dayLabel(d.date);
  const remove = el('button', { type: 'button', className: 'btn btn-ghost', textContent: '✕', title: 'Remove' });
  remove.addEventListener('click', async () => {
    try {
      await daysOffApi.remove(d.id);
      await Promise.all([refreshList(), loadHours()]);
    } catch (err) {
      toast(`Couldn't remove it:\n${err.message}`, 'error');
    }
  });
  return el('li', {}, [
    el('span', { className: `badge plain day-off-tag ${d.kind}`, textContent: label(d.kind) }),
    el('span', { textContent: date }),
    el('span', { className: 'muted', textContent: d.name || '' }),
    remove,
  ]);
}

/** Every date from..to (inclusive); a range skips days that aren't working days. */
function datesIn(from, to) {
  if (from === to) return [from];
  const dates = [];
  for (let d = dateFromKey(from); isoDate(d) <= to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (state.hours.settings.workDays.includes(d.getDay())) dates.push(isoDate(d));
  }
  return dates;
}

async function submit(e) {
  e.preventDefault();
  const from = $('#do-from').value;
  const to = $('#do-to').value;
  if (to < from) return toast('"To" must not be before "From"');
  const dates = datesIn(from, to);
  if (!dates.length) return toast('That range has no working days');
  const button = $('#daysoff-add');
  button.disabled = true;
  try {
    await daysOffApi.create({ dates, kind: $('#do-kind').value, name: $('#do-name').value.trim() });
    toast(`Added ${plural(dates.length, 'day')} off`, 'success');
    $('#do-name').value = '';
    await Promise.all([refreshList(), loadHours()]);
  } catch (err) {
    toast(`Couldn't add the days off:\n${err.message}`, 'error');
  } finally {
    button.disabled = false;
  }
}

export function openDaysOff() {
  const today = isoDate(new Date());
  $('#do-from').value = today;
  $('#do-to').value = today;
  $('#do-name').value = '';
  refreshList();
  $('#daysoff-dialog').showModal();
}

export function initDaysOff() {
  on('#hours-days-off', 'click', openDaysOff);
  on('#daysoff-form', 'submit', submit);
  // Keep "To" in step when "From" moves past it.
  on('#do-from', 'change', () => {
    if ($('#do-to').value < $('#do-from').value) $('#do-to').value = $('#do-from').value;
  });
}

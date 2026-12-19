// Log / edit activity dialog (with delete for existing entries).
import { activitiesApi } from '../core/api.js';
import { $, el, on } from '../core/dom.js';
import { formatDuration, isoDate, label, MAX_DURATION_MINUTES, parseDuration, toKey } from '../core/format.js';
import { state, subscribe } from '../core/store.js';
import { loadActivities, loadActivityCategories } from '../services/activities.js';
import { toast } from './toast.js';

let editing = null; // the activity being edited, null for a new one
let deleteArmed = false;

function fillCategories() {
  $('#activity-categories').replaceChildren(...state.activity.categories.map((c) => el('option', { value: label(c) })));
}

/** activity = null to log a new one (defaults: today, last used category). */
export function openActivityForm(activity) {
  editing = activity;
  const form = $('#activity-form');
  form.reset();
  $('#a-title').value = activity?.title ?? '';
  $('#a-category').value = label(activity?.category ?? localStorage.getItem('lastActivityCategory') ?? 'meeting');
  $('#a-date').value = activity?.date ?? isoDate(new Date());
  $('#a-duration').value = formatDuration(activity?.duration_minutes);
  $('#a-platform').value = activity?.platform ?? '';
  $('#a-start').value = activity?.start_time ?? '';
  $('#a-link').value = activity?.link ?? '';
  $('#a-notes').value = activity?.notes ?? '';
  $('#a-duration').setCustomValidity('');
  $('#activity-form-title').textContent = activity ? 'Edit activity' : 'Log activity';
  $('#activity-submit').textContent = activity ? 'Save changes' : 'Save';
  $('#activity-delete').hidden = !activity;
  showMeetingFields();
  resetDelete();
  $('#activity-dialog').showModal();
  $('#a-title').focus();
}

/** Platform and start time only make sense for meetings. */
function showMeetingFields() {
  $('#a-meeting-fields').hidden = toKey($('#a-category').value) !== 'meeting';
}

function resetDelete() {
  deleteArmed = false;
  $('#activity-delete').textContent = 'Delete';
}

/** Form values as an API body, or null if the duration can't be read. */
function readForm() {
  const minutes = parseDuration($('#a-duration').value);
  const durationInput = $('#a-duration');
  durationInput.setCustomValidity(
    Number.isNaN(minutes) ? 'Use a time like 45m, 1h 30m, 1.5h, 2d or 1d 4h (1d = 8h, 1w = 5d)'
      : minutes !== null && (minutes < 1 || minutes > MAX_DURATION_MINUTES)
        ? `Time must be between 1 minute and ${formatDuration(MAX_DURATION_MINUTES)}`
        : '',
  );
  if (!$('#activity-form').reportValidity()) return null;
  return {
    title: $('#a-title').value.trim(),
    category: toKey($('#a-category').value) || 'other',
    date: $('#a-date').value,
    duration_minutes: minutes,
    ...meetingFields(),
    link: $('#a-link').value.trim(),
    notes: $('#a-notes').value.trim(),
  };
}

/** Cleared (null) when the category isn't meeting or the box is empty, so the API drops old values. */
function meetingFields() {
  const meeting = toKey($('#a-category').value) === 'meeting';
  return {
    platform: (meeting && $('#a-platform').value.trim()) || null,
    start_time: (meeting && $('#a-start').value) || null,
  };
}

async function submit(e) {
  e.preventDefault();
  if (!$('#activity-dialog').open) return;
  const data = readForm();
  if (!data) return;
  const button = $('#activity-submit');
  button.disabled = true;
  try {
    if (editing) await activitiesApi.update(editing.id, data);
    else await activitiesApi.create(data);
    localStorage.setItem('lastActivityCategory', data.category);
    toast(editing ? 'Activity updated' : 'Activity logged', 'success');
    $('#activity-dialog').close();
    await Promise.all([loadActivities(), loadActivityCategories()]);
  } catch (err) {
    toast(`Couldn't save the activity:\n${err.message}`, 'error');
  } finally {
    button.disabled = false;
  }
}

/** First click arms, second click deletes (no extra dialog on top of this one). */
async function onDelete() {
  if (!editing) return;
  if (!deleteArmed) {
    deleteArmed = true;
    $('#activity-delete').textContent = 'Click again to delete';
    return;
  }
  try {
    await activitiesApi.remove(editing.id);
    toast('Activity deleted', 'success');
    $('#activity-dialog').close();
    await Promise.all([loadActivities(), loadActivityCategories()]);
  } catch (err) {
    toast(`Couldn't delete the activity:\n${err.message}`, 'error');
    resetDelete();
  }
}

export function initActivityForm() {
  fillCategories();
  subscribe('activityCategories', fillCategories);
  on('#activity-form', 'submit', submit);
  on('#activity-form', 'keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit(e);
  });
  on('#a-category', 'input', showMeetingFields);
  on('#a-duration', 'input', () => $('#a-duration').setCustomValidity(''));
  on('#activity-delete', 'click', onDelete);
  on('#activity-delete', 'blur', resetDelete);
}

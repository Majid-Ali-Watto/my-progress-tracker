// Loading activity entries and categories into the store.
import { activitiesApi } from '../core/api.js';
import { periodRange, plural } from '../core/format.js';
import { setActivities, setActivityCategories, state } from '../core/store.js';
import { toast } from '../components/toast.js';

let loadSeq = 0;

/** Fetch entries for the current period, category and search. Stale responses are dropped. */
export async function loadActivities() {
  const seq = ++loadSeq;
  const { date, category, search } = state.activity.filters;
  try {
    const items = await activitiesApi.list({ ...periodRange(date), category, search });
    if (seq === loadSeq) setActivities(items);
  } catch (err) {
    if (seq === loadSeq) toast(`Couldn't load activity:\n${err.message}`, 'error');
  }
}

export async function loadActivityCategories() {
  try {
    setActivityCategories(await activitiesApi.categories());
  } catch {
    // keep the suggested categories
  }
}

/** Import a Google Takeout Meet history file as meeting entries, then refresh what shows them. */
export async function importMeetHistory(file) {
  try {
    const { imported, alreadyImported, ignored } = await activitiesApi.importMeet(await file.text());
    const parts = [`Imported ${plural(imported, 'meeting')}`];
    if (alreadyImported) parts.push(`${alreadyImported} already imported`);
    if (ignored) parts.push(`${ignored} not joined, skipped`);
    toast(parts.join(' · '), 'success');
    await Promise.all([loadActivities(), loadActivityCategories()]);
  } catch (err) {
    toast(`Couldn't import the Meet history:\n${err.message}`, 'error');
  }
}

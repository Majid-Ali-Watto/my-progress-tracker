// Loading activity entries and categories into the store.
import { activitiesApi } from '../core/api.js';
import { periodRange } from '../core/format.js';
import { setActivities, setActivityCategories, state } from '../core/store.js';
import { toast } from '../components/toast.js';

let loadSeq = 0;

/** Fetch entries for the current period, category and search. Stale responses are dropped. */
export async function loadActivities() {
  const seq = ++loadSeq;
  const { period, category, search } = state.activity.filters;
  try {
    const items = await activitiesApi.list({ ...periodRange(period), category, search });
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

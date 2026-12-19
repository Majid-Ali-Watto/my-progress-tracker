// Loading the Hours report: Jira worklogs, activity entries and days off for the selected range.
import { activitiesApi, daysOffApi, jiraApi } from '../core/api.js';
import { periodRange } from '../core/format.js';
import { setHoursData, state } from '../core/store.js';
import { toast } from '../components/toast.js';

let loadSeq = 0;

export async function loadHours() {
  const seq = ++loadSeq;
  const range = periodRange(state.hours.settings.date);
  try {
    const [worklogs, activities, daysOff] = await Promise.all([
      jiraApi.worklogs(range),
      activitiesApi.list(range),
      daysOffApi.list(range),
    ]);
    if (seq === loadSeq) setHoursData({ worklogs, activities, daysOff });
  } catch (err) {
    if (seq === loadSeq) toast(`Couldn't load hours:\n${err.message}`, 'error');
  }
}

// Loading tickets and statuses into the store.
import { jiraApi, ticketsApi } from '../core/api.js';
import { periodInstants } from '../core/format.js';
import { setStatuses, setTickets, state } from '../core/store.js';
import { toast } from '../components/toast.js';

let loadSeq = 0;

/** Fetch tickets for the current filters. Stale responses (an older request finishing last) are dropped. */
export async function loadTickets() {
  const seq = ++loadSeq;
  try {
    const { date, ...filters } = state.filters;
    const tickets = await ticketsApi.list({ ...filters, ...periodInstants(date) });
    if (seq === loadSeq) setTickets(tickets);
  } catch (err) {
    if (seq === loadSeq) toast(`Couldn't load tickets:\n${err.message}`, 'error');
  }
}

/** Statuses on local tickets plus those of the Jira projects (best-effort). */
export async function loadStatuses() {
  const results = await Promise.allSettled([ticketsApi.statuses(), jiraApi.statuses()]);
  setStatuses(results.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])));
}

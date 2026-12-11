// Section tabs (Tickets / Activity). Shows elements whose data-view matches the current view.
import { $$ } from '../core/dom.js';
import { setView, state, subscribe } from '../core/store.js';

function render() {
  $$('[data-view]').forEach((node) => (node.hidden = node.dataset.view !== state.view));
  $$('[data-view-tab]').forEach((tab) => {
    const active = tab.dataset.viewTab === state.view;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-current', active ? 'page' : 'false');
  });
}

export function initViewNav() {
  $$('[data-view-tab]').forEach((tab) => tab.addEventListener('click', () => setView(tab.dataset.viewTab)));
  subscribe('view', render);
  render();
}

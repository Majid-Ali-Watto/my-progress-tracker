// Small pieces shared by the table and the detail panel.
import { desktop } from '../core/api.js';
import { el } from '../core/dom.js';
import { label, statusTone } from '../core/format.js';

export function statusBadge(status) {
  return el('span', { className: `badge dot tone-${statusTone(status)}`, textContent: label(status) });
}

export function sourceBadge(source = 'manual') {
  return el('span', { className: `badge plain source-${source}`, textContent: label(source) });
}

/** Ticket number that opens the ticket's link in the browser. */
export function ticketNoButton(ticket) {
  const btn = el('button', {
    className: `ticket-no-link${ticket.link ? ' has-link' : ''}`,
    textContent: ticket.ticket_no || '—',
    title: ticket.link ? `Open ${ticket.link}` : '',
    disabled: !ticket.link,
  });
  btn.addEventListener('click', (e) => {
    e.stopPropagation(); // don't select the row
    if (ticket.link) desktop.openExternal(ticket.link);
  });
  btn.addEventListener('dblclick', (e) => e.stopPropagation()); // don't open the editor
  return btn;
}

/** Text with clickable http(s) links (opened in the browser). */
export function linkify(text) {
  return text.split(/(https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?])/g).map((part, i) => {
    if (i % 2 === 0) return part;
    const link = el('button', { className: 'link', textContent: part, title: 'Open in browser' });
    link.addEventListener('click', () => desktop.openExternal(part));
    return link;
  });
}

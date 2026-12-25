// Jira's formatted text (Atlassian Document Format) as DOM nodes. Built node by node, never as HTML: the text is untrusted.
import { desktop } from '../core/api.js';
import { el } from '../core/dom.js';
import { linkify } from './ticket-bits.js';

const PANELS = ['info', 'note', 'success', 'warning', 'error'];
const MARKS = { strong: 'strong', em: 'em', underline: 'u', strike: 's', code: 'code' };

const kids = (node) => (node.content ?? []).flatMap(render);

/** Only http(s) links are clickable: nothing else may be opened from here. */
function link(url, children) {
  if (!/^https?:\/\//i.test(url ?? '')) return el('span', {}, children);
  const button = el('button', { type: 'button', className: 'link', title: url }, children);
  button.addEventListener('click', () => desktop.openExternal(url));
  return button;
}

function text(node) {
  const marks = node.marks ?? [];
  const plain = !marks.some((m) => m.type === 'link' || m.type === 'code');
  return marks.reduce(
    (inner, { type, attrs }) => {
      if (type === 'link') return [link(attrs?.href, inner)];
      if (type === 'subsup') return [el(attrs?.type === 'sup' ? 'sup' : 'sub', {}, inner)];
      return Object.hasOwn(MARKS, type) ? [el(MARKS[type], {}, inner)] : inner;
    },
    plain ? linkify(node.text ?? '') : [node.text ?? ''],
  );
}

const cell = (tag) => (n) =>
  el(tag, { colSpan: Number(n.attrs?.colspan) || 1, rowSpan: Number(n.attrs?.rowspan) || 1 }, kids(n));
const card = (n) => link(n.attrs?.url, [n.attrs?.url ?? 'Link']);
const media = (n) => el('span', { className: 'adf-media', textContent: `📎 ${n.attrs?.alt || 'Attachment'} (open in Jira)` });
const expand = (n) => el('details', { open: true }, [el('summary', { textContent: n.attrs?.title || 'Details' }), ...kids(n)]);

const NODES = {
  text,
  paragraph: (n) => el('p', {}, kids(n)),
  // The panel's own headings are h2 and h3, so the text's start below them.
  heading: (n) => el(`h${Math.min(6, (Number(n.attrs?.level) || 1) + 3)}`, {}, kids(n)),
  bulletList: (n) => el('ul', {}, kids(n)),
  orderedList: (n) => el('ol', { start: Number(n.attrs?.order ?? 1) }, kids(n)),
  listItem: (n) => el('li', {}, kids(n)),
  taskList: (n) => el('ul', { className: 'adf-tasks' }, kids(n)),
  taskItem: (n) => el('li', {}, [n.attrs?.state === 'DONE' ? '☑ ' : '☐ ', ...kids(n)]),
  decisionList: (n) => el('ul', {}, kids(n)),
  decisionItem: (n) => el('li', {}, kids(n)),
  blockquote: (n) => el('blockquote', {}, kids(n)),
  codeBlock: (n) => el('pre', {}, [el('code', { textContent: (n.content ?? []).map((c) => c.text ?? '').join('') })]),
  panel: (n) =>
    el('div', { className: `adf-panel ${PANELS.includes(n.attrs?.panelType) ? n.attrs.panelType : 'info'}` }, kids(n)),
  expand,
  nestedExpand: expand,
  rule: () => el('hr'),
  table: (n) => el('div', { className: 'adf-table' }, [el('table', {}, [el('tbody', {}, kids(n))])]),
  tableRow: (n) => el('tr', {}, kids(n)),
  tableHeader: cell('th'),
  tableCell: cell('td'),
  hardBreak: () => el('br'),
  mention: (n) => el('span', { className: 'adf-mention', textContent: n.attrs?.text ?? '@someone' }),
  emoji: (n) => n.attrs?.text || n.attrs?.shortName || '',
  status: (n) => el('span', { className: 'badge', textContent: n.attrs?.text ?? '' }),
  date: (n) => {
    const day = new Date(Number(n.attrs?.timestamp));
    return Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
  },
  inlineCard: card,
  blockCard: card,
  embedCard: card,
  media,
  mediaInline: media,
};

/** DOM nodes for an ADF node; one of an unknown type shows its content. */
export function render(node) {
  return Object.hasOwn(NODES, node?.type) ? NODES[node.type](node) : kids(node ?? {});
}

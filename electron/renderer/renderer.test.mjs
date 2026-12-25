// Renderer checks without a bundler: run by `npm test` with Node's built-in test runner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { periodRange } from './js/core/format.js';

const at = (y, m, d) => new Date(y, m - 1, d, 12);
const lastMonths = (now) => periodRange({ period: 'last', n: '1', unit: 'months' }, now);

test('last month starts the day after the same date last month, clamped to the month length', () => {
  assert.deepEqual(lastMonths(at(2026, 3, 31)), { from: '2026-03-01', to: '2026-03-31' });
  assert.deepEqual(lastMonths(at(2026, 12, 31)), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(lastMonths(at(2026, 3, 15)), { from: '2026-02-16', to: '2026-03-15' });
  assert.deepEqual(lastMonths(at(2028, 3, 31)), { from: '2028-03-01', to: '2028-03-31' });
});

test('search boxes have an accessible name', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const id of ['search', 'activity-search']) {
    assert.match(html, new RegExp(`<input id="${id}"[^>]*aria-label=`));
  }
});

/** The few DOM calls el() makes; html() shows the tree they built. */
class Node {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  addEventListener(_event, handler) {
    this.onclick = handler;
  }
}
const html = (n) =>
  Array.isArray(n)
    ? n.map(html).join('')
    : typeof n === 'string'
      ? n
      : `<${n.tag}${n.className ? ` .${n.className}` : ''}>${n.textContent ?? html(n.children)}</${n.tag}>`;

test('formatted Jira text becomes elements, and only http(s) links can be opened', async () => {
  globalThis.document = { createElement: (tag) => new Node(tag) };
  const { render } = await import('./js/components/adf.js');
  const words = (text, ...marks) => ({ type: 'text', text, marks });
  const linkTo = (href) => ({ type: 'link', attrs: { href } });
  const p = (...content) => ({ type: 'paragraph', content });
  const doc = (...content) => html([render({ type: 'doc', content })].flat());

  assert.equal(doc({ type: 'heading', attrs: { level: 1 }, content: [words('Goal')] }), '<h4>Goal</h4>');
  assert.equal(doc(p(words('bold', { type: 'strong' }, { type: 'em' }))), '<p><em><strong>bold</strong></em></p>');
  assert.equal(
    doc({ type: 'bulletList', content: [{ type: 'listItem', content: [p(words('one'))] }] }),
    '<ul><li><p>one</p></li></ul>',
  );
  assert.equal(
    doc({ type: 'taskList', content: [{ type: 'taskItem', attrs: { state: 'DONE' }, content: [words('ship')] }] }),
    '<ul .adf-tasks><li>☑ ship</li></ul>',
  );
  assert.equal(doc({ type: 'codeBlock', content: [words('a < b')] }), '<pre><code>a < b</code></pre>');
  assert.equal(doc(p(words('site', linkTo('https://x.dev')))), '<p><button .link>site</button></p>');
  assert.equal(doc(p(words('bad', linkTo('javascript:alert(1)')))), '<p><span>bad</span></p>');
  assert.equal(doc({ type: 'panel', attrs: { panelType: 'x y' }, content: [] }), '<div .adf-panel info></div>');
  // Unknown types show their content; broken nodes don't throw.
  assert.equal(doc({ type: 'somethingNew', content: [p(words('kept'))] }, { type: 'constructor' }, null), '<p>kept</p>');
});

test('exported text can not run as a spreadsheet formula', async () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const { escapeCell } = await import('./js/services/export-csv.js');
  assert.equal(escapeCell('=HYPERLINK("http://x","y")'), `"'=HYPERLINK(""http://x"",""y"")"`);
  for (const text of ['+1', '-1', '@SUM(A1)', '\tx']) assert.equal(escapeCell(text), `'${text}`);
  assert.equal(escapeCell('\r=1'), `"'\r=1"`);
  assert.deepEqual(['Plain - text', -5, null].map(escapeCell), ['Plain - text', '-5', '']);
});

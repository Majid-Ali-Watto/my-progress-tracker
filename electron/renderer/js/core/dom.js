// Tiny DOM helpers (no framework).
import { label } from './format.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** el('td', { className: 'x', textContent: 'y' }, [child, 'text']) */
export function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function on(target, event, handler) {
  (typeof target === 'string' ? $(target) : target).addEventListener(event, handler);
}

/** Replace a <select>'s options, keeping the current value when it still exists. */
export function fillSelect(select, values, allLabel) {
  const options = values.map((v) => new Option(label(v), v));
  if (allLabel) options.unshift(new Option(allLabel, ''));
  const current = select.value;
  select.replaceChildren(...options);
  if (current && values.includes(current)) select.value = current;
}

/** Add an option for a value that isn't in the list (e.g. an old status). */
export function ensureOption(select, value) {
  if (value && ![...select.options].some((o) => o.value === value)) select.add(new Option(label(value), value));
}

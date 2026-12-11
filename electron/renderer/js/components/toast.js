// Bottom-centre notification. Click to dismiss.
import { $, on } from '../core/dom.js';

let timer;

export function toast(message, kind = '') {
  const node = $('#toast');
  node.textContent = message;
  node.className = `toast ${kind}`;
  node.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (node.hidden = true), kind === 'error' ? 8000 : 3000);
}

export function initToast() {
  on('#toast', 'click', () => ($('#toast').hidden = true));
}

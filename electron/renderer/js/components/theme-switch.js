// Top-bar theme button: cycles System → Light → Dark. The main process applies and saves
// the theme (nativeTheme), so CSS only follows prefers-color-scheme; the tray menu can change it too.
import { desktop } from '../core/api.js';
import { $, on } from '../core/dom.js';

const THEMES = {
  system: { icon: '', name: 'System', next: 'light' }, // half-filled circle drawn in CSS
  light: { icon: '☀', name: 'Light', next: 'dark' },
  dark: { icon: '☾', name: 'Dark', next: 'system' },
};

function render(theme) {
  const t = THEMES[theme] ?? THEMES.system;
  const button = $('#btn-theme');
  button.textContent = t.icon;
  button.title = `Theme: ${t.name} (click for ${THEMES[t.next].name})`;
  button.dataset.theme = theme;
}

export async function initThemeSwitch() {
  on('#btn-theme', 'click', async () => {
    const next = THEMES[$('#btn-theme').dataset.theme]?.next ?? 'system';
    render(await desktop.setTheme(next));
  });
  desktop.onThemeChange(render);
  render(await desktop.getTheme());
}

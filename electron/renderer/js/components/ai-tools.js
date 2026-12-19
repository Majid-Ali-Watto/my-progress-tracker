// MCP: the "AI tools" dialog (how to connect, with the access token) and refreshing the data
// when an AI tool changed it.
import { appApi, desktop } from '../core/api.js';
import { $, $$, on } from '../core/dom.js';
import { toast } from './toast.js';

const POLL_MS = 4000;
const SERVER_NAME = 'progress-tracker';
let version = null;

/** Every config shows the real token, so the user can paste it straight into a tool. */
function fill(url, token) {
  const auth = `Authorization: Bearer ${token}`;
  $('#ai-url').value = url;
  $('#ai-token').value = token;
  $('#ai-claude-code').value = `claude mcp add --transport http --scope user ${SERVER_NAME} ${url} --header "${auth}"`;
  $('#ai-http-json').value = JSON.stringify(
    { mcpServers: { [SERVER_NAME]: { type: 'http', url, headers: { Authorization: `Bearer ${token}` } } } },
    null,
    2,
  );
  $('#ai-stdio').value = JSON.stringify(
    { mcpServers: { [SERVER_NAME]: { command: 'npx', args: ['-y', 'mcp-remote', url, '--header', auth] } } },
    null,
    2,
  );
}

async function openAiTools() {
  try {
    const [{ mcpUrl }, token] = await Promise.all([appApi.changes(), desktop.mcpToken()]);
    fill(mcpUrl, token);
  } catch (err) {
    return toast(`Couldn't reach the API:\n${err.message}`, 'error');
  }
  $('#ai-dialog').showModal();
}

async function regenerateToken() {
  try {
    const token = await desktop.regenerateMcpToken();
    fill($('#ai-url').value, token);
    toast('New token created. Update AI tools that use the old one.', 'success');
  } catch (err) {
    toast(`Couldn't create a new token:\n${err.message}`, 'error');
  }
}

async function copy(selector) {
  const field = $(selector);
  try {
    await navigator.clipboard.writeText(field.value);
    toast('Copied', 'success');
  } catch {
    field.select(); // let the user copy it themselves
  }
}

/** Poll the API's change counter; reload everything when an AI tool wrote something. */
export function initAiTools(refresh) {
  on('#btn-ai-tools', 'click', openAiTools);
  on('#ai-regenerate', 'click', regenerateToken);
  $$('#ai-dialog [data-copy]').forEach((button) => button.addEventListener('click', () => copy(button.dataset.copy)));
  setInterval(async () => {
    if (document.hidden) return;
    try {
      const { version: latest } = await appApi.changes();
      if (version !== null && latest !== version) refresh();
      version = latest;
    } catch {
      // API restarting; try again next tick
    }
  }, POLL_MS);
}
